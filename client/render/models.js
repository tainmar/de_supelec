// Procedural low-poly player models, weapon models (world + first person), items.
// Model space: three.js units == Quake units; y up. Player group origin = feet.

import * as THREE from '/vendor/three.module.js';
import { gunMesh, assetsReady } from './character.js';

const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, ...opts });
    matCache.set(key, m);
  }
  return m;
}

function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y, z);
  return m;
}

function cyl(r, h, color, x = 0, y = 0, z = 0, seg = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat(color));
  m.position.set(x, y, z);
  return m;
}

// ------------------------------------------------------------------ weapons
// Weapon meshes point along -z (forward), grip at origin.

export function weaponMesh(id) {
  const g = new THREE.Group();
  switch (id) {
    case 'ak47': {
      g.add(box(1.6, 2.2, 18, '#2b2b2b', 0, 0.6, -6));         // receiver + barrel shroud
      g.add(box(1.8, 2.0, 7, '#6b3d1f', 0, 0.2, -11));          // wooden handguard
      g.add(cyl(0.35, 8, '#1d1d1d', 0, 1.0, -19).rotateX(Math.PI / 2));
      g.add(box(1.4, 6, 2.6, '#2a2a2a', 0, -3.2, -4).rotateX(-0.35)); // curved mag
      g.add(box(1.4, 3.6, 1.8, '#5a3219', 0, -2.2, 1.2).rotateX(0.25)); // grip
      g.add(box(1.6, 2.6, 8, '#6b3d1f', 0, -0.3, 6));            // stock
      break;
    }
    case 'm4a1': {
      g.add(box(1.6, 2.4, 16, '#1e1f20', 0, 0.6, -5));
      g.add(box(2.0, 2.2, 7, '#2a2b2c', 0, 0.4, -10));
      g.add(cyl(0.35, 9, '#151515', 0, 0.9, -18).rotateX(Math.PI / 2));
      g.add(box(0.8, 1.6, 4, '#151515', 0, 2.4, -3));            // carry handle
      g.add(box(1.4, 5, 2.4, '#202020', 0, -2.8, -4).rotateX(-0.15));
      g.add(box(1.4, 3.6, 1.8, '#1a1a1a', 0, -2.2, 1.2).rotateX(0.25));
      g.add(box(1.6, 2.6, 7, '#1e1f20', 0, -0.2, 5.5));
      break;
    }
    case 'awp': {
      g.add(box(1.8, 2.6, 18, '#3e5a3a', 0, 0.4, -4));
      g.add(cyl(0.45, 14, '#1a1a1a', 0, 0.9, -19).rotateX(Math.PI / 2));
      g.add(cyl(1.0, 9, '#111', 0, 3.2, -4).rotateX(Math.PI / 2));  // scope
      g.add(box(1.4, 4, 2.6, '#222', 0, -2.4, -2));
      g.add(box(1.8, 3.4, 9, '#3e5a3a', 0, -0.8, 8));
      break;
    }
    case 'mp5': {
      g.add(box(1.6, 2.4, 12, '#1c1c1c', 0, 0.5, -3));
      g.add(cyl(0.4, 4, '#111', 0, 0.8, -10.5).rotateX(Math.PI / 2));
      g.add(box(1.2, 6, 1.6, '#202020', 0, -3.2, -4).rotateX(-0.25));
      g.add(box(1.4, 3.4, 1.8, '#1a1a1a', 0, -2.0, 1.5).rotateX(0.25));
      g.add(box(1.2, 1.2, 6, '#1a1a1a', 0, 0.4, 5.5));
      break;
    }
    case 'deagle': {
      g.add(box(1.4, 2.4, 9, '#9a9a96', 0, 0.8, -2.5));
      g.add(box(1.4, 4, 2.2, '#2a2a2a', 0, -1.6, 0.6).rotateX(0.25));
      break;
    }
    case 'usp':
    case 'glock': {
      const c = id === 'usp' ? '#2c2c2c' : '#262626';
      g.add(box(1.3, 2.0, 7, c, 0, 0.7, -2));
      g.add(box(1.3, 3.6, 2.0, '#1d1d1d', 0, -1.4, 0.6).rotateX(0.25));
      break;
    }
    case 'knife': {
      g.add(box(0.6, 1.6, 8, '#c8ccd0', 0, 0.4, -5.5, { emissive: '#111' }));
      g.add(box(1.0, 1.8, 4, '#1b1b1b', 0, 0, 0.5));
      break;
    }
    case 'c4': {
      g.add(box(4.5, 2.4, 7, '#5f5a3d', 0, 0, 0));
      g.add(box(2.6, 0.4, 2, '#0e2a0e', 0, 1.3, -1));
      const led = box(0.5, 0.5, 0.5, '#ff2020', 1.3, 1.4, 1.8, { emissive: '#ff0000' });
      led.name = 'led';
      g.add(led);
      g.add(box(4.6, 0.5, 0.5, '#c22', 0, 0.2, 2.5));
      break;
    }
    default:
      g.add(box(1, 1, 6, '#333'));
  }
  return g;
}

// ------------------------------------------------------------------ players

const TEAM_STYLE = {
  1: { body: '#7d6544', pants: '#4e4436', head: '#262626', accent: '#8b2a20', skin: '#b98c6a' },
  2: { body: '#2f3f63', pants: '#283246', head: '#3b4a37', accent: '#9aa7b8', skin: '#d0a582' },
};

export class PlayerModel {
  constructor(team) {
    const st = TEAM_STYLE[team] || TEAM_STYLE[2];
    this.root = new THREE.Group();
    this.team = team;

    // hips pivot at y = 32 (standing). Legs = thigh + shin so the crouch can fold them.
    this.hips = new THREE.Group();
    this.root.add(this.hips);

    const makeLeg = (x) => {
      const thigh = new THREE.Group();
      thigh.position.set(x, 0, 0);
      thigh.add(box(7.2, 16, 7.8, st.pants, 0, -8, 0));
      const knee = new THREE.Group();
      knee.position.set(0, -16, 0);
      knee.add(box(6.8, 16, 7.2, st.pants, 0, -8, 0));
      knee.add(box(7.5, 4, 10, '#1a1a1a', 0, -14, -1.5));
      thigh.add(knee);
      this.hips.add(thigh);
      return { thigh, knee };
    };
    this.legL = makeLeg(-4.6);
    this.legR = makeLeg(4.6);

    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    this.torso.add(box(19, 26, 11, st.body, 0, 13, 0));
    this.torso.add(box(19.5, 6, 11.5, st.accent, 0, 20, 0)); // vest/shoulders band
    if (team === 2) this.torso.add(box(14, 14, 3, '#3a4636', 0, 12, -6.5)); // CT armor plate
    else this.torso.add(box(12, 10, 3, '#5d4a30', 0, 10, -6.5));

    this.bombPack = box(9, 10, 4, '#5f5a3d', 0, 14, 7.5);
    this.bombPack.visible = false;
    this.torso.add(this.bombPack);
    this.kitPack = box(6, 5, 3, '#a0a020', 6, 2, 6);
    this.kitPack.visible = false;
    this.torso.add(this.kitPack);

    this.neck = new THREE.Group();
    this.neck.position.set(0, 26, 0);
    this.torso.add(this.neck);
    this.head = new THREE.Group();
    this.head.position.set(0, 6.5, 0);
    this.neck.add(this.head);
    this.head.add(box(11, 12, 11, team === 1 ? st.head : st.skin, 0, 0, 0));
    if (team === 2) {
      this.head.add(box(12.5, 5, 12.5, st.head, 0, 5, 0.5)); // helmet
      this.head.add(box(9, 2.2, 1, '#222', 0, 0.8, -5.6));   // goggles band
    } else {
      this.head.add(box(9, 2.6, 1, st.skin, 0, 1.2, -5.6));  // eye slit of balaclava
      this.head.add(box(6, 1, 1.2, '#111', 0, 1.2, -5.8));
    }

    // arms, holding the weapon forward
    this.arms = new THREE.Group();
    this.arms.position.set(0, 21, 0);
    this.torso.add(this.arms);
    this.arms.add(box(5, 5, 16, st.body, -6, -2, -7), box(5, 5, 16, st.body, 6, -2, -7));
    this.arms.add(box(4, 4, 4, st.skin, -4, -2, -15), box(4, 4, 4, st.skin, 4, -2, -15));
    this.weaponHolder = new THREE.Group();
    this.weaponHolder.position.set(2, -1, -14);
    this.arms.add(this.weaponHolder);
    this.weaponId = null;

    this.hips.position.y = 32;
    this.walkPhase = 0;
  }

  setWeapon(id) {
    if (id === this.weaponId) return;
    this.weaponId = id;
    this.weaponHolder.clear();
    if (id) this.weaponHolder.add(weaponMesh(id));
  }

  // duck: 0..1, speed: horizontal u/s, dt, pitch degrees.
  // Matches shared/hitbox.js: standing head centre 64.5 above the feet, ducked 30.
  pose(duck, speed, dt, pitch, onground) {
    const stride = Math.min(1, speed / 250);
    this.walkPhase += dt * (speed / 30);
    const swing = Math.sin(this.walkPhase) * 0.6 * stride * (onground ? 1 : 0);
    const L = THREE.MathUtils.lerp;
    const hipY = L(32, 6, duck);
    this.hips.position.set(0, hipY, L(0, 9, duck));
    const lean = L(0, 0.5, duck);
    this.torso.rotation.x = -lean;
    this.torso.scale.y = L(1, 0.8, duck);
    // Rotation about x: positive brings the knee forward (-z); the shin then folds back (negative).
    const thighA = L(0, 1.48, duck);
    const kneeY = hipY - 16 * Math.cos(thighA);
    const shinA = Math.acos(Math.max(-1, Math.min(1, kneeY / 16)));
    const air = onground ? 0 : 1;
    this.legL.thigh.rotation.x = thighA + swing * (1 - duck) + air * 0.5;
    this.legR.thigh.rotation.x = thighA - swing * (1 - duck) + air * 0.2;
    this.legL.knee.rotation.x = -(thighA + shinA) * duck - Math.max(0, -swing) * 0.7 - air * 0.8;
    this.legR.knee.rotation.x = -(thighA + shinA) * duck - Math.max(0, swing) * 0.7 - air * 0.4;
    const p = THREE.MathUtils.degToRad(pitch);
    this.arms.rotation.x = -p * 0.85 + lean;
    this.head.rotation.x = -p * 0.4 + lean;
  }
}

// ------------------------------------------------------------------ first-person viewmodel

const std = new Map();
function smat(color, rough = 0.75, metal = 0) {
  const k = color + rough + metal;
  if (!std.has(k)) std.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return std.get(k);
}
const SLEEVE = { 1: '#7c6a4c', 2: '#26324a' };

function glove(pos) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1.9, 12, 10), smat('#1b1b1d', 0.85));
  m.scale.set(1, 1.05, 1.35);
  m.position.copy(pos);
  return m;
}

// Capsule spanning two points (forearm).
function limb(a, b, r, color) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.1, len - r * 2), 4, 12), smat(color, 0.85));
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

export class ViewModel {
  constructor() {
    this.root = new THREE.Group();
    this.holder = new THREE.Group();
    this.root.add(this.holder);
    this.id = null;
    this.kick = 0;
    this.swing = 0;
    this.reloadT = 0;
    this.deployT = 0;
    this.flash = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 7),
      new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, map: flashTexture(), toneMapped: false }),
    );
    this.flash.visible = false;
    this.root.add(this.flash);
    this.flashTime = 0;
    this.muzzle = new THREE.Vector3(0, 1, -20);
  }

  set(id, team, silenced = false) {
    const key = id + ':' + team + ':' + (assetsReady() ? 1 : 0) + ':' + (silenced ? 1 : 0);
    if (key === this.key) return;
    this.key = key;
    const sameGun = id === this.id;
    this.id = id;
    this.holder.clear();
    if (!id) return;
    const g = new THREE.Group();
    const sleeve = SLEEVE[team] || SLEEVE[2];
    const isPistol = id === 'glock' || id === 'usp' || id === 'deagle';
    // real gun model (normalised: barrel -z, grip at the origin), procedural fallback while loading
    const model = gunMesh(id, silenced);
    if (model) {
      // First-person guns are drawn a bit smaller than life so they sit in the corner like CS view models.
      model.scale.setScalar({ ak47: 0.62, m4a1: 0.64, awp: 0.55, mp5: 0.72, glock: 0.95, usp: 0.92, deagle: 0.85, knife: 0.9 }[id] || 0.7);
      if (id === 'knife') model.rotation.set(-0.25, 0.15, 0); // blade slightly up and inward
      g.add(model);
    } else {
      g.add(weaponMesh(id));
    }
    // muzzle: the model's own bore (or silencer tip); front-most point of the procedural fallback
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g.children[0]);
    if (model && model.userData.muzzle) {
      const m = model.userData.muzzle;
      this.muzzle = model.localToWorld(new THREE.Vector3(m[0], m[1], m[2]));
    } else {
      this.muzzle = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y - (box.max.y - box.min.y) * 0.25, box.min.z - 1);
    }
    // gloved hands and sleeved forearms, anchored on the weapon itself
    const gripPos = new THREE.Vector3(0.3, -1.8, 0.8);
    g.add(glove(gripPos));
    g.add(limb(gripPos, new THREE.Vector3(3.5, -9, 16), 2.3, sleeve));
    if (id !== 'knife' && id !== 'c4') {
      const t = isPistol ? 0.15 : 0.5;
      const sup = new THREE.Vector3().lerpVectors(gripPos, this.muzzle, t);
      sup.y = Math.min(sup.y, box.min.y + (box.max.y - box.min.y) * 0.35);
      if (isPistol) sup.add(new THREE.Vector3(-1.4, -0.4, 0.6));
      g.add(glove(sup));
      g.add(limb(sup, new THREE.Vector3(isPistol ? -5 : -9, -11, 14), 2.2, sleeve));
    }
    this.holder.add(g);
    if (!sameGun) { // a silencer change keeps the current lowering animation going
      this.deployT = 1;
      this.reloadT = 0;
    }
  }

  // silenced: no muzzle flash (as in CS)
  fire(silenced = false) {
    this.kick = 1;
    if (this.id !== 'knife' && this.id !== 'c4' && !silenced) {
      this.flashTime = 0.045;
      this.flash.rotation.z = Math.random() * Math.PI;
    }
  }

  slash() { this.swing = 1; }

  // Muzzle position in view-camera space (the view model camera sits at the origin looking down -z).
  muzzleView(out = new THREE.Vector3()) {
    this.holder.updateMatrix();
    return out.copy(this.muzzle).applyMatrix4(this.holder.matrix);
  }

  update(dt, { bobSpeed, time, reloading, scoped }) {
    this.root.visible = !scoped && !!this.id;
    this.kick = Math.max(0, this.kick - dt * 9);
    this.swing = Math.max(0, this.swing - dt * 3.5);
    this.deployT = Math.max(0, this.deployT - dt * 2.5);
    this.reloadT = reloading ? Math.min(1, this.reloadT + dt * 3) : Math.max(0, this.reloadT - dt * 3);
    const bob = Math.min(1, bobSpeed / 250);
    const bx = Math.sin(time * 8) * 0.35 * bob;
    const by = Math.abs(Math.cos(time * 8)) * 0.3 * bob;
    const base = this.id === 'knife' ? [6, -7, -12] : this.id === 'c4' ? [0, -7, -12] : (this.id === 'glock' || this.id === 'usp' || this.id === 'deagle') ? [5.5, -6.5, -13] : [6.5, -7.5, -14];
    this.holder.position.set(base[0] + bx, base[1] - by - this.deployT * 6 - this.reloadT * 4, base[2] + this.kick * 1.4);
    this.holder.rotation.set(this.kick * 0.06 + this.reloadT * 0.6, 0, this.reloadT * 0.25);
    if (this.id === 'knife' && this.swing > 0) {
      const s = Math.sin(this.swing * Math.PI);
      this.holder.rotation.set(-s * 0.6, s * 0.9, s * 0.4);
    }
    if (this.flashTime > 0) {
      this.flashTime -= dt;
      this.flash.visible = true;
      this.holder.updateMatrix();
      this.flash.position.copy(this.muzzle).applyMatrix4(this.holder.matrix);
    } else this.flash.visible = false;
  }
}

let _flashTex = null;
export function flashTexture() {
  if (_flashTex) return _flashTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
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
  _flashTex = new THREE.CanvasTexture(c);
  _flashTex.colorSpace = THREE.NoColorSpace;
  return _flashTex;
}
