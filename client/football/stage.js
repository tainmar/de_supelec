// The match in the picture: goals on the court of the gym, the ball, the players, the camera.
import * as THREE from '/vendor/three.module.js';
import { mergeGeometries } from '/vendor/jsm/utils/BufferGeometryUtils.js';
import { CharacterModel, dressed, footShadow, loadPlayers, visitorReady } from '../render/players.js';
import { dressBody } from '../render/evening.js';
import { BALL_LOOKS, ball, canvas, dressPlayer } from './kit.js';
import { Bits, PAPER, Wake, arrow, mark, target } from './effects.js';
import { Floor, PITCH } from './floor.js';
import { ACT, PHASE } from './match.js';

const { unit: U } = PITCH, DEG = Math.PI / 180;
export const TEAMS = [{ name: 'Bleus', color: '#2f74ff' }, { name: 'Rouges', color: '#f0402f' }];
// Along the west wall, leaning over the pitch enough to take away the gallery and the ceiling in front of the camera.
const WEST = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, -0.62, -1).normalize(), new THREE.Vector3(0, 0, 12.4 * U)), cut = new THREE.Plane();

// The centre of the pitch is the origin of the group: x along it, y up, z towards the camera.
const place = (x, y, z = 0, out = new THREE.Vector3()) => out.set(x * U, z * U, -y * U);

// Both of them: the bars in one mesh, the nets in another.
function goals() {
  const [gx, gy, gz] = PITCH.goal, bars = [], nets = [], deep = 0.95;
  const bar = (a, b, r = 0.05) => {
    const from = place(...a), to = place(...b), geo = new THREE.CylinderGeometry(r * U, r * U, from.distanceTo(to), 10), middle = from.clone().lerp(to, 0.5);
    bars.push(geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize())).translate(...middle));
  };
  const face = (w, h, ...corners) => {
    // in small pieces: a ball that comes in pushes them
    const geo = new THREE.PlaneGeometry(1, 1, 12, 8), [a, b, c, d] = corners.map((p) => place(...p)), { position, uv } = geo.attributes, free = [], at = new THREE.Vector3(), top = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      position.setXYZ(i, ...at.lerpVectors(a, b, u).lerp(top.lerpVectors(d, c, u), v));
      free.push(Math.sin(u * Math.PI) * Math.sin(v * Math.PI)); // held by the bars all around
      uv.setXY(i, u * w / 0.12, v * h / 0.12);
    }
    geo.setAttribute('free', new THREE.Float32BufferAttribute(free, 1));
    nets.push(geo);
  };
  for (const s of [-1, 1]) {
    const X = s * gx, B = s * (gx + deep), y = gy + 0.05, z = gz + 0.05;
    bar([X, -y, 0], [X, -y, z]); bar([X, y, 0], [X, y, z]); bar([X, -y, z], [X, y, z]);
    for (const e of [-y, y]) { bar([X, e, z], [B, e, z * 0.92], 0.025); bar([B, e, 0], [B, e, z * 0.92], 0.025); }
    bar([B, -y, z * 0.92], [B, y, z * 0.92], 0.025);
    face(2 * y, z, [B, -y, 0], [B, y, 0], [B, y, z * 0.92], [B, -y, z * 0.92]);
    face(2 * y, deep, [X, -y, z], [X, y, z], [B, y, z * 0.92], [B, -y, z * 0.92]);
    for (const e of [-y, y]) face(deep, z, [X, e, 0], [B, e, 0], [B, e, z * 0.92], [X, e, z]);
  }
  const mesh = canvas(128, 128, (c) => { c.strokeStyle = '#fff'; c.lineWidth = 9; c.strokeRect(0, 0, 128, 128); });
  mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
  const net = new THREE.MeshBasicMaterial({ map: mesh, color: '#dfe4ea', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }), hit = { value: new THREE.Vector4(0, 0, 0, 0) };
  net.onBeforeCompile = (shader) => {
    shader.uniforms.hit = hit;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float free;\nuniform vec4 hit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sign(position.x) * hit.w * free * exp(-dot(position - hit.xyz, position - hit.xyz) / 2600.0);');
  };
  return [new THREE.Mesh(mergeGeometries(bars), new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.45 })), new THREE.Mesh(mergeGeometries(nets), net), hit];
}

function nameTag(text, color) {
  const map = canvas(512, 96, (c) => {
    c.font = '800 54px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 12; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,.75)'; c.strokeText(text, 256, 50, 500);
    c.fillStyle = color; c.fillText(text, 256, 50, 500);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, toneMapped: false }));
  s.scale.set(2.9 * U, 0.545 * U, 1);
  s.renderOrder = 5;
  return s;
}

const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), q0 = new THREE.Quaternion(), lying = new THREE.Quaternion();

class Body {
  constructor(p, look) {
    this.p = p;
    this.look = look;
    this.model = new CharacterModel(1, p, look);
    this.standIn = this.model.standIn;
    this.model.setWeapon(null);
    this.colour = dressPlayer(this.model.inner, p);
    this.tilt = new THREE.Group(); // falls and dives bend the whole body
    this.tilt.add(this.model.root);
    this.root = new THREE.Group();
    this.root.add(this.tilt, this.spot = footShadow());
    this.face = null;
    this.lie = new THREE.Quaternion(); this.up = 0;
  }

  // What it made for itself: its bones as a picture, its cloth, the shadow at its feet. The shape of the body belongs to all.
  dispose() {
    this.root.removeFromParent();
    this.root.traverse((o) => { o.skeleton?.dispose(); o.material?.dispose(); if (o === this.spot) o.geometry.dispose(); });
  }

  // Turns a bone, in the space of the model: right, up, towards the back.
  bend(bone, axis, angle) {
    const { model: m } = this, b = m.bones[bone];
    m.setTurn(b, q.setFromAxisAngle(axis, angle).multiply(m.turnOf(b, q0)).clone());
  }

  // cheer: their team has just scored
  draw(s, dt, cheer) {
    const deg = s.face / DEG;
    this.face = this.face === null ? deg : this.face + ((((deg - this.face) % 360) + 540) % 360 - 180) * (1 - Math.exp(-dt * 20));
    place(s.x, s.y, 0, this.root.position);
    this.root.rotation.y = (this.face - 90) * DEG;
    const { act, t } = s, still = act === ACT.SLIDE || act === ACT.FALL || act === ACT.DIVE;
    const step = this.model.stroll(0, still ? [0, 0] : [s.vx * U, s.vy * U], this.face, this.face, 0, dt, true);
    const want = lying.identity(); // not q, which `bend` uses
    let up = 0, spin = 0;
    if (act === ACT.KICK) {
      const k = Math.sin(Math.min(1, (t + 0.07) / 0.36) * Math.PI);
      this.bend('R_Thigh', X, 1.15 * k); this.bend('R_Calf', X, -0.35 * k); this.bend('L_UpperArm', X, 0.7 * k); this.bend('R_UpperArm', X, -0.6 * k);
    } else if (act === ACT.TACKLE) {
      const k = Math.sin(Math.min(1, t / 0.5) * Math.PI);
      this.bend('R_Thigh', X, 0.95 * k); this.bend('L_Calf', X, -0.5 * k); this.bend('Spine1', X, -0.3 * k);
    } else if (act === ACT.SLIDE) {
      const k = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.35);
      this.bend('L_Calf', X, -1.3 * k); this.bend('L_Thigh', X, 0.5 * k); this.bend('Spine1', X, -0.5 * k);
      want.setFromAxisAngle(X, 1.25 * k); up = 5 * k;
    } else if (act === ACT.FALL) {
      const k = t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35);
      this.bend('L_UpperArm', X, 1.6 * k); this.bend('R_UpperArm', X, 1.6 * k);
      want.setFromAxisAngle(X, -1.4 * k); up = 6 * k;
    } else if (act === ACT.DIVE) {
      const k = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.35), side = Math.sign(s.right) || 1;
      for (const arm of ['L_UpperArm', 'R_UpperArm']) this.bend(arm, Z, (arm[0] === 'R' ? 1 : -1) * 2.1 * k);
      want.setFromAxisAngle(Z, -side * 1.35 * k);
      up = Math.max(5, (s.extra * U - 8) * Math.sin(Math.min(1, t / 0.6) * Math.PI)) * k;
    } else if (act === ACT.HOLD) {
      for (const arm of ['L_UpperArm', 'R_UpperArm']) this.bend(arm, X, 0.7);
      for (const arm of ['L_Forearm', 'R_Forearm']) this.bend(arm, X, 0.7);
    } else if (act === ACT.STUMBLE) want.setFromAxisAngle(X, -0.35 * Math.sin(Math.min(1, t / 0.45) * Math.PI));
    else if (act === ACT.BEATEN) { // the weight on the wrong foot, looking for the ball
      const k = Math.sin(Math.min(1, t / 0.8) * Math.PI);
      for (const arm of ['L_UpperArm', 'R_UpperArm']) this.bend(arm, Z, (arm[0] === 'R' ? 1 : -1) * 1.1 * k);
      this.bend('L_Thigh', X, 0.7 * k); this.bend('L_Calf', X, -0.9 * k);
      want.setFromAxisAngle(X, 0.38 * k);
    } else if (act === ACT.ROULETTE) {
      const k = Math.min(1, t / 0.55);
      spin = -Math.sign(s.right || 1) * 2 * Math.PI * k;
      this.bend('R_Thigh', X, 0.8 * Math.sin(k * Math.PI)); this.bend('R_Calf', X, -0.8 * Math.sin(k * Math.PI));
    } else if (act === ACT.ELASTICO || act === ACT.NUTMEG) {
      const k = Math.sin(Math.min(1, t / 0.36) * Math.PI);
      this.bend('R_Thigh', X, 0.75 * k); this.bend('R_Thigh', Z, 0.5 * k); this.bend('Spine1', X, -0.25 * k);
      want.setFromAxisAngle(Z, (act === ACT.ELASTICO ? 0.3 : 0.12) * Math.sign(s.right || 1) * k);
    } else if (act === ACT.FLICK) {
      const k = Math.sin(Math.min(1, t / 0.4) * Math.PI);
      this.bend('R_Calf', X, -1.5 * k); this.bend('R_Thigh', X, -0.4 * k); this.bend('Spine1', X, -0.3 * k);
    }
    if (cheer && act === ACT.NONE) {
      for (const arm of ['L_UpperArm', 'R_UpperArm']) this.bend(arm, Z, (arm[0] === 'R' ? 1 : -1) * 2.3);
      up = 9 * Math.abs(Math.sin(performance.now() / 210 + this.p));
    }
    const ease = 1 - Math.exp(-dt * 16);
    this.lie.slerp(want, ease);
    this.up += (up - this.up) * ease;
    this.tilt.quaternion.copy(this.lie);
    this.tilt.position.y = this.up;
    this.tilt.rotateY(spin);
    return step;
  }
}

const settle = (g) => { g.position.set(PITCH.x, PITCH.z, -PITCH.y); g.rotation.y = -Math.PI / 2; g.updateMatrixWorld(); };

// The goals, with their nets, there even when nobody plays. They stand for the bare ones of the map, which are a little off the
// middle of the court (see buildModel in world.js).
export function ground() {
  const g = new THREE.Group();
  settle(g);
  const [bars, nets, hit] = goals();
  g.add(bars, nets);
  dressBody(bars);
  let age = 9;
  // A ball in the net: it gives way, then swings back.
  g.hit = (b) => { place(b.x, b.y, b.z, hit.value); age = 0; };
  g.swing = (dt) => { if (age < 2) hit.value.w = 30 * Math.exp(-3.2 * age) * Math.cos(9 * age) * Math.min(1, age * 12); else hit.value.w = 0; age += dt; };
  return g;
}

export class Stage {
  constructor(scene, renderer, phone) {
    Object.assign(this, { scene, renderer, phone, bodies: [], tags: new Map(), names: new Map(), looks: [], eye: null, cheering: -1, jolt: 0, near: 0 });
    const g = this.group = new THREE.Group();
    settle(g);
    this.ball = ball();
    this.shadow = footShadow();
    this.mine = new THREE.Group();
    this.arrow = arrow();
    this.arrow.material.color.set('#ffd23e');
    this.mine.add(this.ring = mark(0, '#ffd23e'), this.arrow);
    this.next = mark(1, '#ffffff');
    this.wave = mark(2, '#ffb84d');
    this.wave.scale.setScalar(1.8);
    this.wave.visible = false;
    this.mark = target(); // where the shot being held goes: seen through the net and the goalkeeper
    this.wake = new Wake();
    this.bits = new Bits();
    this.floor = new Floor(scene);
    // below the edge where the picture is cut (see `look`): a plain front instead of the rooms on this side
    this.apron = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), new THREE.MeshBasicMaterial({ color: '#15181d' }));
    this.apron.position.set(0, -1500, 12.4 * U - 2);
    this.apron.visible = false;
    this.from = new THREE.Vector3(); // the camera, in the group
    g.add(this.floor.group, this.ball, this.shadow, this.mine, this.next, this.wave, this.mark, this.wake.mesh, this.bits.mesh, this.apron);
    scene.add(g);
  }

  // A goal at that end: paper in the colours of the team, thrown from both sides of it.
  celebrate(team) {
    this.cheering = team;
    const s = team ? -1 : 1, colours = [TEAMS[team].color, '#ffffff', '#ffd23e'];
    for (const y of [-3.4, 3.4]) this.bits.burst({ x: s * 18.6, y, z: 0.6 }, { ...PAPER, colours, along: [-s * 2.2, -Math.sign(y) * 1.2] });
  }

  // A shot that nothing stops leaves.
  thunder({ x, y }) {
    this.jolt = 1;
    this.waved = 0;
    place(x, y, 0, this.wave.position).setY(0.8);
    this.bits.sparks({ x, y, z: 0.2 });
  }

  // looks: what each of the ten wears; people: Map of slot -> name
  setRoster(looks, people) {
    this.looks = looks;
    this.names = people;
    for (const t of this.tags.values()) { this.group.remove(t); t.material.map.dispose(); t.material.dispose(); }
    this.tags.clear();
    loadPlayers(this.renderer, { normals: !this.phone, teams: [], looks, people: true }).catch((e) => console.warn('players of the match', e));
  }

  dress(p) {
    let b = this.bodies[p];
    const look = this.looks[p];
    if (b && b.look === look && !(b.standIn && dressed(look))) return b;
    b?.dispose();
    b = this.bodies[p] = new Body(p, look);
    this.group.add(b.root);
    return b;
  }

  // playing: seen from the camera of the match. onStep(x, y): a foot lands
  draw(s, dt, playing, onStep) {
    const eye = { x: this.from.x / U, y: -this.from.z / U, z: this.from.y / U };
    if (this.looks.length) {
      let built = 0;
      s.players.forEach((p, i) => {
        const old = this.bodies[i];
        if (!old && (!visitorReady(this.looks[i], 0) || built++ > (this.phone ? 0 : 2))) return; // each new body takes a few ms
        if (this.dress(i).draw(p, dt, s.phase === PHASE.GOAL && this.cheering === (i < 5 ? 0 : 1) && i % 5 > 0)) onStep(p);
        this.bodies[i].spot.visible = !playing; // the floor of a match has better ones
        if (p.act === ACT.SLIDE && p.t < 0.6 && Math.hypot(p.vx, p.vy) > 2) this.bits.dust(p, 0.12);
      });
      this.floor.cast.draw(this.bodies, eye);
    }
    const { ball: b } = s;
    place(b.x, b.y, b.z + 0.11 * (BALL_LOOKS - 1), this.ball.position);
    place(b.x, b.y, 0, this.shadow.position);
    this.shadow.scale.setScalar(0.42 / (1 + b.z * 0.4));
    if (this.last) { // it rolls
      const dx = (b.x - this.last.x) * U, dy = (b.y - this.last.y) * U, d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 60) this.ball.quaternion.premultiply(q.setFromAxisAngle(new THREE.Vector3(-dy / d, 0, -dx / d), d / (0.11 * U * BALL_LOOKS)));
    }
    this.last = { x: b.x, y: b.y };
    this.wake.follow(b, s.fire, dt, this.from);
    this.bits.draw(dt);
    this.floor.update(eye, playing);
    this.waved = Math.min(1, (this.waved ?? 1) + dt * 2.2);
    this.wave.visible = this.waved < 1;
    this.wave.material.uniforms.time.value = this.waved;

    const me = playing && s.me >= 0 ? s.players[s.me] : null;
    this.mine.visible = !!me;
    if (me) { place(me.x, me.y, 0, this.mine.position); this.ring.rotation.y = this.bodies[s.me]?.root.rotation.y + Math.PI / 2 || 0; this.arrow.position.y = 2.3 * U + 2 * Math.sin(performance.now() / 160); }
    // whom the pass goes to, or would go to
    const goes = s.target >= 0 ? s.target : s.mate, to = playing && goes >= 0 && goes !== s.me ? s.players[goes] : null;
    this.next.visible = !!to;
    if (to) { place(to.x, to.y, 0, this.next.position).setY(0.8); this.next.material.uniforms.time.value = performance.now() / 1000 % 1000; }
    this.mark.visible = playing && !!s.mark;
    if (s.mark) { place((s.me < 5 ? 1 : -1) * PITCH.goal[0], s.mark.y, s.mark.z, this.mark.position); this.mark.material.color.set(s.style[s.me < 5 ? 0 : 1] >= 1 && s.charge >= 0.5 ? '#ff6a1a' : '#ffd23e'); }
    s.players.forEach((p, i) => {
      const name = this.names.get(p.human);
      if (p.human < 0 || i === s.me || !name) return; // whoever has just come in plays before the list of names is there
      if (!this.tags.has(p.human)) {
        const t = nameTag(name, i < 5 ? '#a9c6ff' : '#ffb3a8');
        this.tags.set(p.human, t);
        this.group.add(t);
      }
      place(p.x, p.y, 2.2, this.tags.get(p.human).position);
    });
    for (const [slot, t] of this.tags) t.visible = playing && s.players.some((p, i) => p.human === slot && i !== s.me);
  }

  // Above the centre of the pitch, on the map.
  middle() { return this.group.localToWorld(place(0, 0, 2)); }

  // From the west side, above the gallery, as on television. It follows the ball and stays off the ends of the pitch.
  look(camera, s, dt) {
    const wide = Math.min(1, Math.max(0, (camera.aspect - 1.3) / 0.9)); // 0 on a square screen, 1 on a phone
    const me = s.me >= 0 ? s.players[s.me] : null;
    // what matters is in front of whoever has the ball
    const way = s.me < 5 ? 1 : -1, ahead = me && s.owner === s.me ? 2 * way : 0;
    const x = (me ? s.ball.x * 0.75 + me.x * 0.25 : s.ball.x) + ahead, reach = 14.5 - 2 * wide;
    const scorer = s.phase === PHASE.GOAL ? s.players[s.touched] : null; // the camera goes to them
    const calm = s.phase === PHASE.HALF_TIME || s.phase === PHASE.END;
    const right = reach + (this.phone ? 2.5 : 0), follow = this.phone && x > 0 ? 1 : 0.85; // the right thumb hides that corner
    const want = { x: calm ? 0 : Math.max(-reach, Math.min(right, x * follow)), y: calm ? 0 : (s.ball.y * 0.75 + (me ?? s.ball).y * 0.25) * (0.5 + 0.25 * wide) };
    // In the far corners a beam and the gallery would come in front of a closer picture: the usual one stays.
    const close = scorer && !(Math.abs(scorer.x) > 14 && scorer.y > 7);
    if (close) Object.assign(want, { x: scorer.x, y: Math.min(8, scorer.y) });
    else if (scorer) Object.assign(want, { x: Math.max(-reach, Math.min(reach, scorer.x)), y: scorer.y * 0.7 });
    // aiming: both the shooter and the goal, whose far side the right thumb must not hide
    else if (me && s.mark) want.x = me.x + way * Math.min(6.5, (PITCH.goal[0] - me.x * way) / 2 + (this.phone && way > 0 ? 1.5 : 0));
    const e = this.eye ??= { ...want }, k = 1 - Math.exp(-dt * 3.2);
    e.x += (want.x - e.x) * k; e.y += (want.y - e.y) * k;
    const back = calm ? 20.5 : 16, high = calm ? 13.5 : 9.4; // low enough to see the feet, outside the plane that cuts the west wall
    camera.position.copy(this.group.localToWorld(place(e.x * 0.9, e.y - back, high)));
    camera.up.set(0, 1, 0);
    camera.lookAt(this.group.localToWorld(place(e.x, e.y - 0.6 + 1.6 * this.near, 0)));
    this.near += ((close ? 1 : 0) - this.near) * k;
    this.jolt *= Math.exp(-dt * 7);
    camera.rotateZ(Math.sin(performance.now() / 22) * 0.012 * this.jolt);
    camera.fov = (34 - 8 * wide) * (1 - 0.35 * this.near - 0.06 * this.jolt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.from.copy(this.group.worldToLocal(camera.getWorldPosition(this.from)));
    // The camera is beyond the ceiling and the west wall: its near plane is laid along them, so that nothing on this side is drawn
    // (Lengyel, Oblique View Frustum Depth Projection and Clipping).
    const { normal: n, constant: w } = cut.copy(WEST).applyMatrix4(this.group.matrixWorld).applyMatrix4(camera.matrixWorldInverse), m = camera.projectionMatrix.elements;
    const k2 = 2 / (n.x * (Math.sign(n.x) + m[8]) / m[0] + n.y * (Math.sign(n.y) + m[9]) / m[5] - n.z + w * (1 + m[10]) / m[14]);
    m[2] = n.x * k2; m[6] = n.y * k2; m[10] = n.z * k2 + 1; m[14] = w * k2;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  dispose() {
    this.floor.dispose(this.scene);
    this.scene.remove(this.group);
    for (const b of this.bodies) b?.dispose();
    this.group.traverse((o) => { o.material?.dispose(); if (o.isPoints || o.isMesh) o.geometry.dispose(); });
    for (const s of [this.arrow, this.mark, ...this.tags.values()]) s.material.map.dispose();
  }
}
