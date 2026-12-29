// The match in the picture: lines and goals over the real floor of the courtyard, the ball, the players in their bibs, the camera.
import * as THREE from '/vendor/three.module.js';
import { CharacterModel, footShadow, hasBody, loadPlayers, playersReady } from '../render/players.js';
import { ACT, PHASE } from './match.js';

// The courtyard on the map (units of the game, inches): its centre, its floor, and metres to units.
export const PITCH = { x: -27, y: 139, z: 237, unit: 39.37, wall: [14.7, 8.9], goal: [13.6, 1.5, 2] };
const { unit: U } = PITCH, DEG = Math.PI / 180;
export const TEAMS = [{ name: 'Bleus', color: '#2f74ff' }, { name: 'Rouges', color: '#f0402f' }];
const KEEPERS = ['#19c3b1', '#f5b81f'];
// Along the south wall, leaning over the pitch just enough to take away the railing of the roof.
const SOUTH = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, -0.1, -1).normalize(), new THREE.Vector3(0, PITCH.z, -PITCH.y + PITCH.wall[1] * U + 3)), cut = new THREE.Plane();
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

function lines() {
  const [wx, wy] = PITCH.wall, [gx, gy] = PITCH.goal, k = 68; // pixels per metre
  const map = canvas(2048, 1288, (c, w, h) => {
    c.translate(w / 2, h / 2);
    c.scale(k, k);
    // a darker edge: the ground is nearly white in the sun
    for (const [color, wide] of [['rgba(40,30,20,.45)', 0.2], ['#ffffff', 0.1]]) {
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = wide;
      const y = wy - 0.35;
      c.strokeRect(-gx, -y, 2 * gx, 2 * y);
      c.beginPath(); c.moveTo(0, -y); c.lineTo(0, y); c.stroke();
      c.beginPath(); c.arc(0, 0, 2.6, 0, 7); c.stroke();
      c.beginPath(); c.arc(0, 0, wide + 0.03, 0, 7); c.fill();
      for (const s of [-1, 1]) {
        c.beginPath(); c.arc(s * gx, s * gy, 3.6, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI : 0);
        c.arc(s * gx, -s * gy, 3.6, s > 0 ? Math.PI : 0, s > 0 ? 1.5 * Math.PI : Math.PI / 2); c.stroke();
        c.beginPath(); c.arc(s * (gx - 5.5), 0, wide, 0, 7); c.fill();
      }
    }
    // paint on old stone: worn in places
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 5000; i++) { c.globalAlpha = Math.random() * 0.5; c.fillRect((Math.random() - 0.5) * 2 * wx, (Math.random() - 0.5) * 2 * wy, Math.random() * 0.12, Math.random() * 0.12); }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2048 / k * U, 1288 / k * U).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }));
  m.position.y = 0.4;
  return m;
}

function goal(s) {
  const [gx, gy, gz] = PITCH.goal, g = new THREE.Group(), deep = 0.95;
  const paint = new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.45 });
  const bar = (a, b, r = 0.05) => {
    const from = place(...a), to = place(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(r * U, r * U, from.distanceTo(to), 10), paint);
    m.position.copy(from).lerp(to, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
    g.add(m);
  };
  const X = s * gx, B = s * (gx + deep), y = gy + 0.05, z = gz + 0.05;
  bar([X, -y, 0], [X, -y, z]); bar([X, y, 0], [X, y, z]); bar([X, -y, z], [X, y, z]);
  for (const e of [-y, y]) { bar([X, e, z], [B, e, z * 0.92], 0.025); bar([B, e, 0], [B, e, z * 0.92], 0.025); }
  bar([B, -y, z * 0.92], [B, y, z * 0.92], 0.025);
  const mesh = canvas(64, 64, (c) => { c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; c.strokeRect(0, 0, 64, 64); });
  mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
  const net = new THREE.MeshBasicMaterial({ map: mesh, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const face = (w, h, ...corners) => {
    const geo = new THREE.BufferGeometry(), [a, b, c, d] = corners.map((p) => place(...p));
    geo.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((p) => [p.x, p.y, p.z]), 3));
    const u = w / 0.14, v = h / 0.14;
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
    g.add(new THREE.Mesh(geo, net));
  };
  face(2 * y, z, [B, -y, 0], [B, y, 0], [B, y, z * 0.92], [B, -y, z * 0.92]);
  face(2 * y, deep, [X, -y, z], [X, y, z], [B, y, z * 0.92], [B, -y, z * 0.92]);
  for (const e of [-y, y]) face(deep, z, [X, e, 0], [B, e, 0], [B, e, z * 0.92], [X, e, z]);
  return g;
}

// Black pentagons where a real ball has them: at the corners of an icosahedron.
function ball() {
  const r = 0.11 * U * BALL_LOOKS, geo = new THREE.IcosahedronGeometry(r, 5), pos = geo.attributes.position, color = [], v = new THREE.Vector3();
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
    const m = o.material.clone();
    m.onBeforeCompile = (s) => {
      s.uniforms.bib = { value: new THREE.Color(color) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform vec3 bib;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        float wide = 21.0 - 5.0 * smoothstep(128.0, 146.0, vRest.y);
        float on = step(abs(vRest.x), wide) * step(94.0, vRest.y) * step(vRest.y, 146.0);
        float folds = clamp(0.75 + 0.5 * dot(diffuseColor.rgb, vec3(0.33)), 0.75, 1.1);
        diffuseColor.rgb = mix(diffuseColor.rgb, bib * folds, on);`);
    };
    m.customProgramCacheKey = () => 'bib';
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

// The painted lines and the goals: there even when nobody plays.
export function ground() {
  const g = new THREE.Group();
  g.position.set(PITCH.x, PITCH.z, -PITCH.y);
  g.add(lines(), goal(-1), goal(1));
  return g;
}

export class Stage {
  constructor(scene, phone) {
    Object.assign(this, { scene, phone, bodies: [], tags: new Map(), names: new Map(), looks: [], eye: null });
    const g = this.group = new THREE.Group();
    g.position.set(PITCH.x, PITCH.z, -PITCH.y);
    this.ball = ball();
    this.shadow = footShadow();
    this.shadow.scale.setScalar(0.42);
    this.mine = new THREE.Group();
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.17 * U, 0.26 * U, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffd23e', toneMapped: false, depthTest: false }));
    arrow.renderOrder = 6;
    this.arrow = arrow;
    this.mine.add(ring(0.42, 0.55, '#ffd23e', 0.95), arrow);
    this.next = ring(0.45, 0.53, '#ffffff', 0.7);
    // below the edge where the picture is cut (see `look`): a plain front instead of the rooms under the courtyard
    this.apron = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), new THREE.MeshBasicMaterial({ color: '#15181d' }));
    this.apron.position.set(0, -1500, PITCH.wall[1] * U + 1);
    this.apron.visible = false;
    g.add(this.ball, this.shadow, this.mine, this.next, this.apron);
    scene.add(g);
  }

  // looks: what each of the ten wears; people: Map of slot -> name
  setRoster(looks, people) {
    this.looks = looks;
    this.names = people;
    for (const t of this.tags.values()) { this.group.remove(t); t.material.map.dispose(); t.material.dispose(); }
    this.tags.clear();
    loadPlayers({ normals: !this.phone, teams: [1], looks, people: true, phone: this.phone }).catch((e) => console.warn('players of the match', e));
  }

  dress(p) {
    let b = this.bodies[p];
    const look = this.looks[p];
    if (b && b.look === look && !(b.standIn && hasBody(look))) return b;
    if (b) this.group.remove(b.root);
    b = this.bodies[p] = new Body(p, look);
    this.group.add(b.root);
    return b;
  }

  // playing: seen from the camera of the match. onStep(x, y): a foot lands
  draw(s, dt, playing, onStep) {
    if (this.looks.length && playersReady(1)) {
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

  // From the south side, above the roofs, as on television. It follows the ball and stays off the ends of the pitch.
  look(camera, s, dt) {
    const wide = Math.min(1, Math.max(0, (camera.aspect - 1.3) / 0.9)); // 0 on a square screen, 1 on a phone
    const me = s.me >= 0 ? s.players[s.me] : null;
    const x = me ? s.ball.x * 0.75 + me.x * 0.25 : s.ball.x, reach = 8.5 - 2 * wide;
    const calm = s.phase === PHASE.HALF_TIME || s.phase === PHASE.END;
    const right = reach + (this.phone ? 2.5 : 0), follow = this.phone && x > 0 ? 1 : 0.85; // the right thumb hides that corner
    const want = { x: calm ? 0 : Math.max(-reach, Math.min(right, x * follow)), y: calm ? 0 : s.ball.y * (0.3 + 0.15 * wide) };
    const e = this.eye ??= { ...want }, k = 1 - Math.exp(-dt * 3.2);
    e.x += (want.x - e.x) * k; e.y += (want.y - e.y) * k;
    const back = 17 + (calm ? 3 : 0), high = 11.5 + (calm ? 2 : 0);
    camera.position.copy(place(e.x * 0.9, e.y - back, high)).add(this.group.position);
    camera.up.set(0, 1, 0);
    camera.lookAt(place(e.x, e.y - 0.6, 0).add(this.group.position));
    const fov = 35 - 7 * wide;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // The camera is inside the south wing: its near plane is laid along the south wall, so that nothing on this side is drawn
    // (Lengyel, Oblique View Frustum Depth Projection and Clipping).
    const { normal: n, constant: w } = cut.copy(SOUTH).applyMatrix4(camera.matrixWorldInverse), m = camera.projectionMatrix.elements;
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
