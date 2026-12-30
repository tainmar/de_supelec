// The match in the picture: goals on the court of the gym, the ball, the players in their bibs, the camera.
import * as THREE from '/vendor/three.module.js';
import { mergeGeometries } from '/vendor/jsm/utils/BufferGeometryUtils.js';
import { CharacterModel, dressed, footShadow, hasBody, loadPlayers, playersReady } from '../render/players.js';
import { dressBody } from '../render/evening.js';
import { ACT, PHASE } from './match.js';

// The court on the map (units of the game): its centre, its floor, and metres to units, as in addCourtLines of world.js, which
// paints it. The pitch runs from the north goal to the south one, seen from the library.
export const PITCH = { x: 36, y: 2174, z: 16, unit: 48, wall: [21.3, 11.6], goal: [20, 1.6, 2.1] };
export const toMap = (x, y, z = 0) => [PITCH.x + y * PITCH.unit, PITCH.y - x * PITCH.unit, PITCH.z + z];
const { unit: U } = PITCH, DEG = Math.PI / 180;
export const TEAMS = [{ name: 'Bleus', color: '#2f74ff' }, { name: 'Rouges', color: '#f0402f' }];
const KEEPERS = ['#19c3b1', '#f5b81f'];
// Along the west wall, leaning over the pitch enough to take away the gallery and the ceiling in front of the camera.
const WEST = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, -0.62, -1).normalize(), new THREE.Vector3(0, 0, 12.4 * U)), cut = new THREE.Plane();
const BALL_LOOKS = 1.3; // drawn a little larger than it is, or it gets lost on a phone

// The centre of the pitch is the origin of the group: x along it, y up, z towards the camera.
const place = (x, y, z = 0, out = new THREE.Vector3()) => out.set(x * U, z * U, -y * U);

function canvas(w, h, draw) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Both of them: the bars in one mesh, the nets in another.
function goals() {
  const [gx, gy, gz] = PITCH.goal, bars = [], nets = [], deep = 0.95;
  const bar = (a, b, r = 0.05) => {
    const from = place(...a), to = place(...b), geo = new THREE.CylinderGeometry(r * U, r * U, from.distanceTo(to), 10), middle = from.clone().lerp(to, 0.5);
    bars.push(geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize())).translate(...middle));
  };
  const face = (w, h, ...corners) => {
    const geo = new THREE.BufferGeometry(), [a, b, c, d] = corners.map((p) => place(...p));
    geo.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((p) => [p.x, p.y, p.z]), 3));
    const u = w / 0.14, v = h / 0.14;
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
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
  const mesh = canvas(64, 64, (c) => { c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; c.strokeRect(0, 0, 64, 64); });
  mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
  return [
    new THREE.Mesh(mergeGeometries(bars), new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.45 })),
    new THREE.Mesh(mergeGeometries(nets), new THREE.MeshBasicMaterial({ map: mesh, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })),
  ];
}

// Black pentagons where a real ball has them: at the corners of an icosahedron.
export function ball(looks = BALL_LOOKS) {
  const r = 0.11 * U * looks, geo = new THREE.IcosahedronGeometry(r, 5), pos = geo.attributes.position, color = [], v = new THREE.Vector3();
  const corners = [], p = (1 + Math.sqrt(5)) / 2;
  for (const a of [-1, 1]) for (const b of [-p, p]) corners.push(new THREE.Vector3(0, a, b).normalize(), new THREE.Vector3(a, b, 0).normalize(), new THREE.Vector3(b, 0, a).normalize());
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const c = corners.some((k) => k.dot(v) > 0.93) ? 0.03 : 0.95;
    color.push(c, c, c);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.08 }));
}

// A bib over the clothes: the chest of the body is painted, before it is bent by the bones. Heights in cm.
function bib(root, color) {
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const worn = o.material, m = worn.clone(); // which may have a light of its own: evening.js
    m.onBeforeCompile = (s) => {
      worn.onBeforeCompile(s);
      s.uniforms.bib = { value: new THREE.Color(color) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform vec3 bib;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        float wide = 21.0 - 5.0 * smoothstep(128.0, 146.0, vRest.y);
        float on = step(abs(vRest.x), wide) * step(94.0, vRest.y) * step(vRest.y, 146.0);
        float folds = clamp(0.75 + 0.5 * dot(diffuseColor.rgb, vec3(0.33)), 0.75, 1.1);
        diffuseColor.rgb = mix(diffuseColor.rgb, bib * folds, on);`);
    };
    m.customProgramCacheKey = () => `bib ${worn.customProgramCacheKey()}`;
    o.material = m;
  });
}

function ring(inner, outer, color, opacity) {
  const m = new THREE.Mesh(new THREE.RingGeometry(inner * U, outer * U, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  m.position.y = 0.8;
  m.renderOrder = 2;
  return m;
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

const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), q0 = new THREE.Quaternion();

class Body {
  constructor(p, look) {
    this.p = p;
    this.look = look;
    this.model = new CharacterModel(1, p, look);
    this.standIn = this.model.standIn;
    this.model.setWeapon(null);
    bib(this.model.inner, p % 5 ? TEAMS[p < 5 ? 0 : 1].color : KEEPERS[p < 5 ? 0 : 1]);
    this.tilt = new THREE.Group(); // falls and dives bend the whole body
    this.tilt.add(this.model.root);
    this.root = new THREE.Group();
    this.root.add(this.tilt, footShadow());
    this.face = null;
    this.lie = new THREE.Quaternion(); this.up = 0;
  }

  // Turns a bone, in the space of the model: right, up, towards the back.
  bend(bone, axis, angle) {
    const { model: m } = this, b = m.bones[bone];
    m.setTurn(b, q.setFromAxisAngle(axis, angle).multiply(m.turnOf(b, q0)).clone());
  }

  draw(s, dt) {
    const deg = s.face / DEG;
    this.face = this.face === null ? deg : this.face + ((((deg - this.face) % 360) + 540) % 360 - 180) * (1 - Math.exp(-dt * 20));
    place(s.x, s.y, 0, this.root.position);
    this.root.rotation.y = (this.face - 90) * DEG;
    const { act, t } = s, still = act === ACT.SLIDE || act === ACT.FALL || act === ACT.DIVE;
    const step = this.model.stroll(0, still ? [0, 0] : [s.vx * U, s.vy * U], this.face, this.face, 0, dt, true);
    const want = q.identity();
    let up = 0;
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
    const ease = 1 - Math.exp(-dt * 16);
    this.lie.slerp(want, ease);
    this.up += (up - this.up) * ease;
    this.tilt.quaternion.copy(this.lie);
    this.tilt.position.y = this.up;
    return step;
  }
}

const settle = (g) => { g.position.set(PITCH.x, PITCH.z, -PITCH.y); g.rotation.y = -Math.PI / 2; g.updateMatrixWorld(); };

// The goals, with their nets, there even when nobody plays. They stand for the bare ones of the map, which are a little off the
// middle of the court (see buildModel in world.js).
export function ground() {
  const g = new THREE.Group();
  settle(g);
  g.add(...goals());
  dressBody(g);
  return g;
}

export class Stage {
  constructor(scene, renderer, phone) {
    Object.assign(this, { scene, renderer, phone, bodies: [], tags: new Map(), names: new Map(), looks: [], eye: null });
    const g = this.group = new THREE.Group();
    settle(g);
    this.ball = ball();
    this.shadow = footShadow();
    this.shadow.scale.setScalar(0.42);
    this.mine = new THREE.Group();
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.17 * U, 0.26 * U, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffd23e', toneMapped: false, depthTest: false }));
    arrow.renderOrder = 6;
    this.arrow = arrow;
    this.mine.add(ring(0.42, 0.55, '#ffd23e', 0.95), arrow);
    this.next = ring(0.45, 0.53, '#ffffff', 0.7);
    // below the edge where the picture is cut (see `look`): a plain front instead of the rooms on this side
    this.apron = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), new THREE.MeshBasicMaterial({ color: '#15181d' }));
    this.apron.position.set(0, -1500, 12.4 * U - 2);
    this.apron.visible = false;
    g.add(this.ball, this.shadow, this.mine, this.next, this.apron);
    dressBody(this.ball);
    scene.add(g);
  }

  // looks: what each of the ten wears; people: Map of slot -> name
  setRoster(looks, people) {
    this.looks = looks;
    this.names = people;
    for (const t of this.tags.values()) { this.group.remove(t); t.material.map.dispose(); t.material.dispose(); }
    this.tags.clear();
    loadPlayers(this.renderer, { normals: !this.phone, teams: [1], looks, people: true, phone: this.phone }).catch((e) => console.warn('players of the match', e));
  }

  dress(p) {
    let b = this.bodies[p];
    const look = this.looks[p];
    if (b && b.look === look && !(b.standIn && dressed(look))) return b;
    if (b) this.group.remove(b.root);
    b = this.bodies[p] = new Body(p, look);
    this.group.add(b.root);
    return b;
  }

  // playing: seen from the camera of the match. onStep(x, y): a foot lands
  draw(s, dt, playing, onStep) {
    if (this.looks.length && playersReady(1, hasBody)) {
      let built = 0;
      s.players.forEach((p, i) => {
        const old = this.bodies[i];
        if (!old && built++ > (this.phone ? 0 : 2)) return; // each new body takes a few ms
        if (this.dress(i).draw(p, dt)) onStep(p);
      });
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

    const me = playing && s.me >= 0 ? s.players[s.me] : null;
    this.mine.visible = !!me;
    if (me) { place(me.x, me.y, 0, this.mine.position); this.arrow.position.y = 2.25 * U + 2 * Math.sin(performance.now() / 160); }
    const to = playing && s.target >= 0 && s.target !== s.me ? s.players[s.target] : null;
    this.next.visible = !!to;
    if (to) place(to.x, to.y, 0, this.next.position).setY(0.8);
    s.players.forEach((p, i) => {
      if (p.human < 0 || i === s.me) return;
      if (!this.tags.has(p.human)) {
        const t = nameTag(this.names.get(p.human) ?? '', i < 5 ? '#a9c6ff' : '#ffb3a8');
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
    const x = me ? s.ball.x * 0.75 + me.x * 0.25 : s.ball.x, reach = 14.5 - 2 * wide;
    const calm = s.phase === PHASE.HALF_TIME || s.phase === PHASE.END;
    const right = reach + (this.phone ? 2.5 : 0), follow = this.phone && x > 0 ? 1 : 0.85; // the right thumb hides that corner
    const want = { x: calm ? 0 : Math.max(-reach, Math.min(right, x * follow)), y: calm ? 0 : s.ball.y * (0.35 + 0.15 * wide) };
    const e = this.eye ??= { ...want }, k = 1 - Math.exp(-dt * 3.2);
    e.x += (want.x - e.x) * k; e.y += (want.y - e.y) * k;
    const back = 17.5 + (calm ? 3 : 0), high = 11.5 + (calm ? 2 : 0);
    camera.position.copy(this.group.localToWorld(place(e.x * 0.9, e.y - back, high)));
    camera.up.set(0, 1, 0);
    camera.lookAt(this.group.localToWorld(place(e.x, e.y - 0.6, 0)));
    const fov = 34 - 7 * wide;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // The camera is beyond the ceiling and the west wall: its near plane is laid along them, so that nothing on this side is drawn
    // (Lengyel, Oblique View Frustum Depth Projection and Clipping).
    const { normal: n, constant: w } = cut.copy(WEST).applyMatrix4(this.group.matrixWorld).applyMatrix4(camera.matrixWorldInverse), m = camera.projectionMatrix.elements;
    const k2 = 2 / (n.x * (Math.sign(n.x) + m[8]) / m[0] + n.y * (Math.sign(n.y) + m[9]) / m[5] - n.z + w * (1 + m[10]) / m[14]);
    m[2] = n.x * k2; m[6] = n.y * k2; m[10] = n.z * k2 + 1; m[14] = w * k2;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.isSkinnedMesh) { o.material.dispose(); return; } if (o.isMesh && !this.bodies.some((b) => b && b.root === o.parent)) o.geometry.dispose(); });
    for (const t of this.tags.values()) { t.material.map.dispose(); t.material.dispose(); }
  }
}
