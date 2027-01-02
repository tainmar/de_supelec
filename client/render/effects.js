// Short-lived visual effects: tracers, bullet holes, sparks, blood, glass shards, explosions.

import * as THREE from '/vendor/three.module.js';
import { paper } from './memory.js';
import { q2t } from './world.js';
import { Marks, CHIPS, rng } from './marks.js';

function dotTexture(inner, outer) {
  const ctx = paper(32, 32);
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, inner);
  g.addColorStop(0.55, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(ctx.canvas);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const PIECES = { wine: '#2f5a34', beer: '#6b3d17', cup: '#d8d2c4' }, MOST_PIECES = 240; // what bottles and cups leave
const Y_UP = new THREE.Vector3(0, 1, 0);

// The fire at the end of a barrel, from both sides of the gun.
let _flashTex = null;
export function flashTexture() {
  if (_flashTex) return _flashTex;
  const ctx = paper(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,230,1)');
  g.addColorStop(0.3, 'rgba(255,200,90,0.9)');
  g.addColorStop(1, 'rgba(255,120,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = i % 2 ? 12 : 32;
    ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  ctx.fill();
  _flashTex = new THREE.CanvasTexture(ctx.canvas);
  _flashTex.colorSpace = THREE.NoColorSpace;
  return _flashTex;
}

// What floats is drawn after the signs, the lines and the panes of the world, which would show through it; then the farthest first.
export const IN_THE_AIR = 4;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.decals = [];
    this.maxDecals = 200; // of blood
    this.marks = new Marks(scene);
    this.decalGeo = new THREE.PlaneGeometry(2.4, 2.4);
    this.bloodDecalMat = new THREE.MeshBasicMaterial({ map: dotTexture('rgba(110,0,0,0.85)', 'rgba(110,0,0,0)'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.sparkMat = new THREE.SpriteMaterial({ map: dotTexture('rgba(255,230,160,1)', 'rgba(255,160,40,0)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.dustMat = new THREE.SpriteMaterial({ map: dotTexture('rgba(170,160,140,0.6)', 'rgba(170,160,140,0)'), depthWrite: false, transparent: true });
    this.bloodMat = new THREE.SpriteMaterial({ map: dotTexture('rgba(150,0,0,0.9)', 'rgba(120,0,0,0)'), depthWrite: false, transparent: true });
    this.smokeMat = new THREE.SpriteMaterial({ map: dotTexture('rgba(60,58,55,0.7)', 'rgba(60,58,55,0)'), depthWrite: false, transparent: true });
    this.fireMat = new THREE.SpriteMaterial({ map: dotTexture('rgba(255,200,90,1)', 'rgba(255,80,0,0)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.flashMat = new THREE.SpriteMaterial({ map: flashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    // bullet streak: a thin tapered tube, bright at the head and fading to nothing at the tail
    const sg = new THREE.CylinderGeometry(1, 0.2, 1, 6, 1, true);
    sg.translate(0, -0.5, 0); // head at y = 0, tail at y = -1
    const sp = sg.attributes.position, col = [];
    for (let i = 0; i < sp.count; i++) { const k = sp.getY(i) > -0.5 ? 1 : 0; col.push(k, k * 0.88, k * 0.62); }
    sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.streakGeo = sg;
    this.streakMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#fff0c8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.chipMats = Object.fromEntries(Object.entries(CHIPS).map(([kind, color]) => [kind, new THREE.SpriteMaterial({ map: this.dustMat.map, color, depthWrite: false, transparent: true })]));
    this.glassMat = new THREE.MeshBasicMaterial({ color: '#a9c8e0', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    this.shardGeo = new THREE.BufferGeometry();
    this.shardGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 3, 0.5, 0, 1, 3, 0], 3));
    const piece = (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    this.pieceMats = Object.fromEntries(Object.entries(PIECES).map(([look, color]) => [look, piece(color)]));
    this.drinkMats = { wine: new THREE.SpriteMaterial({ map: this.dustMat.map, color: '#5a0f1c', depthWrite: false, transparent: true }), beer: new THREE.SpriteMaterial({ map: this.dustMat.map, color: '#d9a544', depthWrite: false, transparent: true }) };
    this.rubble = new THREE.InstancedMesh(this.shardGeo, piece('#ffffff'), MOST_PIECES);
    this.rubble.count = 0;
    this.rubble.frustumCulled = false;
    this.nextPiece = 0;
    scene.add(this.rubble);
  }

  add(obj, life, update) {
    obj.renderOrder = IN_THE_AIR;
    this.scene.add(obj);
    this.items.push({ obj, life, t: 0, update });
  }

  sprite(mat, posQ, size, life, vel = null, grav = 0, grow = 0) {
    const s = new THREE.Sprite(mat.clone());
    q2t(posQ, s.position);
    s.scale.set(size, size, size);
    const v = vel ? q2t(vel) : null;
    this.add(s, life, (it, dt) => {
      const k = 1 - it.t / it.life;
      s.material.opacity = k;
      if (v) {
        v.y -= grav * dt;
        s.position.addScaledVector(v, dt);
      }
      if (grow) { const sc = size * (1 + grow * it.t); s.scale.set(sc, sc, sc); }
    });
    return s;
  }

  // A bullet streak flying from the muzzle to the impact point.
  tracer(startQ, endQ) {
    const a = q2t(startQ, new THREE.Vector3());
    const dir = q2t(endQ, new THREE.Vector3()).sub(a);
    const dist = dir.length();
    if (dist < 4) return;
    dir.divideScalar(dist);
    const m = new THREE.Mesh(this.streakGeo, this.streakMat);
    m.quaternion.setFromUnitVectors(Y_UP, dir);
    const speed = 7000, maxLen = 120, r = 0.13, lead = 0.006; // lead: it has already left the barrel when drawn
    const place = (t) => {
      const head = Math.min(dist, (t + lead) * speed);
      const tail = Math.max(0, (t + lead) * speed - maxLen);
      m.visible = head - tail > 0.5;
      m.position.copy(a).addScaledVector(dir, head);
      m.scale.set(r, Math.max(0.5, head - tail), r);
    };
    place(0);
    this.add(m, (dist + maxLen) / speed, (it) => place(it.t));
  }

  muzzle(posQ) {
    const s = this.sprite(this.flashMat, posQ, 10, 0.05);
    s.material.rotation = Math.random() * Math.PI;
  }

  // onto: the object that carries the stain, when it moves (the leaf of a door)
  bloodSplat(posQ, normalQ, onto = null) {
    const m = new THREE.Mesh(this.decalGeo, this.bloodDecalMat);
    const n = q2t(normalQ).normalize();
    q2t(posQ, m.position).addScaledVector(n, 0.08);
    m.lookAt(m.position.clone().add(n));
    m.rotateZ(Math.random() * Math.PI);
    m.scale.setScalar(3 + Math.random() * 3);
    this.scene.add(m);
    if (onto) onto.attach(m);
    this.decals.push(m);
    if (this.decals.length > this.maxDecals) this.decals.shift().removeFromParent();
  }

  // kind: what was hit, see marks.js, or null for no mark. scale: how large the bullet is
  impact(posQ, normalQ, { sky = false, onto = null, kind = 'plaster', scale = 1 } = {}) {
    if (sky) return;
    const n = normalQ || [0, 0, 1];
    if (normalQ && kind) this.marks.add(kind, q2t(posQ, new THREE.Vector3()), q2t(normalQ, new THREE.Vector3()).normalize(), scale, onto);
    const chip = this.chipMats[kind ?? 'wood'];
    for (let i = 0; i < 5; i++) {
      const v = [n[0] * (40 + Math.random() * 70) + (Math.random() - 0.5) * 90, n[1] * (40 + Math.random() * 70) + (Math.random() - 0.5) * 90, n[2] * 60 + Math.random() * 90];
      this.sprite(chip, posQ, 0.7 + Math.random() * 0.8, 0.45 + Math.random() * 0.25, v, 500);
    }
    for (let i = 0; i < (kind === 'metal' ? 8 : kind === 'plaster' ? 2 : 0); i++) {
      const v = [n[0] * 60 + (Math.random() - 0.5) * 120, n[1] * 60 + (Math.random() - 0.5) * 120, n[2] * 60 + Math.random() * 80];
      this.sprite(this.sparkMat, posQ, 1.2, 0.15 + Math.random() * 0.1, v, 400);
    }
    this.sprite(this.dustMat, [posQ[0] + n[0] * 2, posQ[1] + n[1] * 2, posQ[2] + n[2] * 2], 6, 0.5, [n[0] * 20, n[1] * 20, n[2] * 20 + 10], 0, 1.5);
  }

  blood(posQ, dirQ) {
    for (let i = 0; i < 7; i++) {
      const v = [dirQ[0] * 80 + (Math.random() - 0.5) * 90, dirQ[1] * 80 + (Math.random() - 0.5) * 90, dirQ[2] * 80 + Math.random() * 60];
      this.sprite(this.bloodMat, posQ, 2.2 + Math.random() * 2, 0.35 + Math.random() * 0.2, v, 500);
    }
    this.sprite(this.bloodMat, posQ, 7, 0.25, null, 0, 1.2);
  }

  glass(mins, maxs) {
    const n = 26;
    for (let i = 0; i < n; i++) {
      const p = [mins[0] + Math.random() * (maxs[0] - mins[0]), mins[1] + Math.random() * (maxs[1] - mins[1]), mins[2] + Math.random() * (maxs[2] - mins[2])];
      const m = new THREE.Mesh(this.shardGeo, this.glassMat);
      q2t(p, m.position);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const sc = 0.6 + Math.random() * 1.6;
      m.scale.set(sc, sc, sc);
      const v = new THREE.Vector3((Math.random() - 0.5) * 120, Math.random() * 60, (Math.random() - 0.5) * 120);
      const spin = new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10);
      const floorY = m.position.y - (p[2] - mins[2]) - 2;
      this.add(m, 1.6 + Math.random() * 0.6, (it, dt) => {
        v.y -= 800 * dt;
        m.position.addScaledVector(v, dt);
        if (m.position.y < floorY) { m.position.y = floorY; v.set(0, 0, 0); spin.set(0, 0, 0); }
        m.rotation.x += spin.x * dt; m.rotation.y += spin.y * dt; m.rotation.z += spin.z * dt;
      });
    }
  }

  // A bottle or a cup in pieces, that stay where they fall until the next round. ground(p): height of what is under a point
  smash({ base, top, r, look }, dirQ, ground) {
    const color = new THREE.Color(PIECES[look]), wet = look !== 'cup', h = top[2] - base[2], chance = rng(Math.round(base[0] * 8) * 73856093 ^ Math.round(base[1] * 8) * 19349663);
    for (let i = 0; i < 14; i++) {
      const at = [base[0] + (chance() - 0.5) * r * 2, base[1] + (chance() - 0.5) * r * 2, base[2] + chance() * h];
      const v = [dirQ[0] * 45 + (chance() - 0.5) * 110, dirQ[1] * 45 + (chance() - 0.5) * 110, 20 + chance() * 90];
      const spin = [chance() * 14, chance() * 14], size = 0.35 + chance() * 0.55;
      const m = new THREE.Mesh(this.shardGeo, this.pieceMats[look]);
      m.scale.setScalar(size);
      q2t(at, m.position);
      let floor = null;
      this.add(m, 2, (it, dt) => {
        v[2] -= 700 * dt;
        for (let k = 0; k < 3; k++) at[k] += v[k] * dt;
        if (v[2] < 0) floor ??= ground([at[0], at[1], at[2] + 1]); // on the way down: the table, or past its edge
        m.rotation.x += spin[0] * dt; m.rotation.y += spin[1] * dt;
        q2t(at, m.position);
        if (floor !== null && at[2] <= floor + 0.15) {
          m.position.y = floor + 0.15;
          m.rotation.set(-Math.PI / 2 + (chance() - 0.5) * 0.5, 0, chance() * 6);
          this.lay(m, color);
          it.t = it.life;
        }
      });
    }
    const middle = [base[0], base[1], base[2] + h * 0.5];
    for (let i = 0; i < (wet ? 9 : 4); i++) this.sprite(wet ? this.drinkMats[look] : this.chipMats.plaster, middle, wet ? 1.6 : 1, 0.4 + Math.random() * 0.2, [dirQ[0] * 60 + (Math.random() - 0.5) * 100, dirQ[1] * 60 + (Math.random() - 0.5) * 100, Math.random() * 100], 520);
    if (wet) this.sprite(this.drinkMats[look], middle, 5, 0.22, null, 0, 2);
  }

  lay(piece, color) {
    piece.updateMatrix();
    this.rubble.setMatrixAt(this.nextPiece, piece.matrix);
    this.rubble.setColorAt(this.nextPiece, color);
    this.rubble.instanceMatrix.needsUpdate = this.rubble.instanceColor.needsUpdate = true;
    this.nextPiece = (this.nextPiece + 1) % MOST_PIECES;
    this.rubble.count = Math.max(this.rubble.count, this.nextPiece || MOST_PIECES);
  }

  grenadeBlast(at) {
    this.sprite(this.flashMat, at, 137, 0.13);
    for(let i=0;i<14;i++){
      const v=[Math.random()*172-86,Math.random()*172-86,Math.random()*132];
      this.sprite(this.fireMat,at,34+Math.random()*41,0.25+Math.random()*0.22,v,96,1.3);
      this.sprite(this.sparkMat,at,2.6,0.43,v.map(x=>x*2.7),580);
    }
    for(let i=0;i<9;i++){
      this.sprite(this.smokeMat,at,53,1.9,[Math.random()*98-49,Math.random()*98-49,Math.random()*71],-10,1.36);
    }
  }

  explosion(posQ) {
    for (let i = 0; i < 40; i++) {
      const v = [(Math.random() - 0.5) * 700, (Math.random() - 0.5) * 700, Math.random() * 600];
      this.sprite(this.fireMat, posQ, 30 + Math.random() * 40, 0.6 + Math.random() * 0.6, v, 200, 2);
    }
    for (let i = 0; i < 30; i++) {
      const v = [(Math.random() - 0.5) * 300, (Math.random() - 0.5) * 300, 80 + Math.random() * 200];
      this.sprite(this.smokeMat, posQ, 60 + Math.random() * 60, 2.5 + Math.random() * 1.5, v, -20, 1.5);
    }
    const light = new THREE.PointLight('#ffb060', 6, 1500, 1.2);
    q2t(posQ, light.position);
    this.add(light, 0.8, (it) => { light.intensity = 6 * (1 - it.t / it.life); });
  }

  // How many marks of bullets and stains of blood there are.
  get marked() { return this.decals.length + this.marks.count; }

  clearDecals() {
    this.marks.clear();
    this.rubble.count = 0;
    this.nextPiece = 0;
    for (const d of this.decals) d.removeFromParent();
    this.decals = [];
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      if (it.t >= it.life) {
        this.scene.remove(it.obj);
        if (it.obj.userData.dispose) it.obj.userData.dispose();
        if (it.obj.isSprite) it.obj.material.dispose();
        this.items.splice(i, 1);
        continue;
      }
      if (it.update) it.update(it, dt);
    }
  }
}
