// The players: characters from Microsoft Rocketbox (MIT), converted by tools/characters/build.mjs.
// T are students and teachers, CT are police. Legs play motion-captured clips; the chest, the head and the arms are
// posed by the code, so that both hands hold the weapon and it points exactly where the player aims.
// The space of a model: origin at the feet, facing -z, y up, units of the game.

import * as THREE from '/vendor/three.module.js';
import { GLTFLoader } from '/vendor/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from '/vendor/jsm/geometries/RoundedBoxGeometry.js';
import * as SkeletonUtils from '/vendor/jsm/utils/SkeletonUtils.js';
import { gunMesh } from './character.js';

const CAST = {
  1: ['etudiant1', 'prof1', 'etudiante', 'prof2', 'etudiant2', 'prof3'],
  2: ['police1', 'police2'],
};
const SCALE = 1 / 2.54; // the library is in centimetres
const DEG = Math.PI / 180;

// Where the grip is held, from the right shoulder (right, up, back), and where the left hand goes on the gun.
const HOLD = {
  rifle: { grip: [-3.2, -1.2, -11.5], left: [0, 1, -10], blade: 32 },
  awp: { grip: [-3.2, -1.2, -12], left: [0, 0.8, -10], blade: 32 },
  smg: { grip: [-3.4, -1.4, -12], left: [0, 0.6, -8], blade: 26 },
  pistol: { grip: [-6.4, -1.2, -21], left: [-0.6, -1.6, 0.4], blade: 6, both: true },
  knife: { grip: [-3, -9, -14], left: null, blade: 18 },
};
const holdOf = (id) => HOLD[{ ak47: 'rifle', m4a1: 'rifle', awp: 'awp', mp5: 'smg', knife: 'knife' }[id] || 'pistol'];

const LOOPS = { idle: 1, walk: 140, run: 307, crouch: 1, crouchwalk: 95, jump: 1 }; // speed of the clip, cm/s

let cast = null;

export function playersReady() { return !!cast; }

export async function loadPlayers({ normals = true } = {}) {
  const gltf = new GLTFLoader(), images = new THREE.TextureLoader();
  const dir = '/client/assets/models/players/';
  const texture = async (file, srgb) => {
    const t = await images.loadAsync(dir + file);
    t.flipY = false;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const moves = gltf.loadAsync(dir + 'moves.glb');
  const load = async (name) => {
    const [body, map, normalMap] = await Promise.all([gltf.loadAsync(dir + name + '.glb'), texture(name + '.webp', true), normals ? texture(name + '_n.webp', false) : null]);
    const material = new THREE.MeshStandardMaterial({ map, normalMap, alphaTest: 0.5, roughness: 0.78, metalness: 0, envMapIntensity: 0.7 });
    body.scene.traverse((o) => { if (o.isMesh) { o.material = material; o.frustumCulled = false; } });
    return [name, body.scene];
  };
  const bodies = new Map(await Promise.all([...CAST[1], ...CAST[2]].map(load)));
  cast = { bodies, clips: new Map((await moves).animations.map((c) => [c.name, c])) };
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), aimQ = new THREE.Quaternion();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const m1 = new THREE.Matrix4();

// Rotation that takes the axes of a hand (fingers, thumb) to the given ones.
function frame(fingers, thumb, out) {
  const f = v1.copy(fingers).normalize(), side = v2.crossVectors(f, thumb).normalize(), t = v3.crossVectors(side, f);
  return out.setFromRotationMatrix(m1.makeBasis(f, t, side));
}

const HAND = {
  R: { side: -1, fingers: new THREE.Vector3(-0.12, -0.3, -1), thumb: new THREE.Vector3(-0.1, 1, -0.3) },
  L: { side: 1, fingers: new THREE.Vector3(0.62, 0.3, -0.75), thumb: new THREE.Vector3(-0.75, 0.25, -0.55) },
  Lpistol: { side: 1, fingers: new THREE.Vector3(0.5, -0.25, -0.8), thumb: new THREE.Vector3(0.1, 1, -0.4) },
  Lfree: { side: 1, fingers: new THREE.Vector3(0.45, 0.35, -0.8), thumb: new THREE.Vector3(0.3, 0.9, 0.2) },
};

const packMat = new THREE.MeshStandardMaterial({ color: '#4a4f3a', roughness: 0.9 });
const kitMat = new THREE.MeshStandardMaterial({ color: '#2d3a55', roughness: 0.8 });

export class CharacterModel {
  constructor(team, id = 0) {
    const names = CAST[team] || CAST[2];
    this.team = team;
    this.root = new THREE.Group();
    this.inner = SkeletonUtils.clone(cast.bodies.get(names[id % names.length]));
    this.inner.scale.setScalar(SCALE);
    this.inner.rotation.y = Math.PI; // the library faces +z
    this.root.add(this.inner);
    this.bones = {};
    this.inner.traverse((o) => { if (o.isBone) this.bones[o.name.replace('Bip01_', '')] = o; });
    this.measure();

    this.mixer = new THREE.AnimationMixer(this.inner);
    this.actions = {};
    for (const [name, clip] of cast.clips) this.actions[name] = this.mixer.clipAction(clip);
    this.actions.death.setLoop(THREE.LoopOnce, 1);
    this.actions.death.clampWhenFinished = true;
    this.move = null;
    this.play('idle', 0);
    this.actions.idle.time = (id * 1.7) % 8; // not all in step

    this.gun = new THREE.Group();
    this.root.add(this.gun);
    this.weapon = null;
    this.weaponKey = undefined;
    this.dead = false;
    this.legYaw = 0; this.backwards = false;
    this.kick = 0; this.flinch = 0; this.flinchSide = 1; this.reload = 0; this.crouched = 0;

    const pack = (w, h, d, mat, bone, at) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 1.4), mat);
      m.position.set(...at); this.root.add(m); this.root.updateMatrixWorld(true);
      this.bones[bone].attach(m);
      m.visible = false;
      return m;
    };
    this.bombPack = pack(11, 15, 6, packMat, 'Spine2', [0, 50, 7.5]);
    this.kitPack = pack(6, 5, 3.4, kitMat, 'Pelvis', [6.5, 37, 4]);
  }

  // Directions and lengths of the pose at rest, in the space of the model.
  measure() {
    this.root.updateMatrixWorld(true);
    const at = (n) => this.bones[n].getWorldPosition(new THREE.Vector3());
    const turn = (n) => this.bones[n].getWorldQuaternion(new THREE.Quaternion());
    this.rest = { Spine1: turn('Spine1'), Spine2: turn('Spine2'), Neck: turn('Neck'), Head: turn('Head') };
    for (const s of ['L', 'R']) {
      const p = { upper: `${s}_UpperArm`, fore: `${s}_Forearm`, hand: `${s}_Hand` };
      const a = at(p.upper), b = at(p.fore), c = at(p.hand), fingers = at(`${s}_Finger2`).sub(c), thumb = at(`${s}_Finger0`).sub(c);
      const arm = {
        ...p, l1: a.distanceTo(b), l2: b.distanceTo(c), d1: b.clone().sub(a).normalize(), d2: c.clone().sub(b).normalize(),
        q1: turn(p.upper), q2: turn(p.fore), qh: turn(p.hand), frame: frame(fingers, thumb, new THREE.Quaternion()).invert(),
      };
      // closed fingers: they turn from the fingers to the palm
      const f = fingers.clone().normalize(), palm = new THREE.Vector3().crossVectors(f, thumb).normalize().multiplyScalar(HAND[s].side);
      const axis = new THREE.Vector3().crossVectors(f, palm).normalize();
      const curl = (n, angle) => {
        const bone = this.bones[n];
        if (!bone) return null;
        const up = bone.parent.getWorldQuaternion(new THREE.Quaternion());
        return [bone, up.clone().invert().multiply(q1.setFromAxisAngle(axis, angle)).multiply(up).multiply(bone.quaternion)];
      };
      arm.fingers = [];
      for (let k = 1; k <= 4; k++) arm.fingers.push(curl(`${s}_Finger${k}`, 1.0), curl(`${s}_Finger${k}1`, 1.15));
      arm.fingers.push(curl(`${s}_Finger0`, 0.25), curl(`${s}_Finger01`, 0.45));
      arm.fingers = arm.fingers.filter(Boolean).map(([bone, q]) => [bone, q.clone(), bone.quaternion.clone()]);
      this.rest[s] = arm;
    }
  }

  play(name, fade = 0.18) {
    if (this.move === name) return;
    const next = this.actions[name], prev = this.move && this.actions[this.move];
    next.reset().play();
    if (prev && fade > 0) prev.crossFadeTo(next, fade, false);
    else if (prev) prev.stop();
    this.move = name;
  }

  setWeapon(id, silenced = false) {
    const key = id + (silenced ? ':sil' : '');
    if (key === this.weaponKey) return;
    this.weaponKey = key;
    this.weaponId = id;
    if (this.weapon) this.gun.remove(this.weapon);
    this.weapon = id && id !== 'c4' ? gunMesh(id, silenced) : null;
    if (this.weapon) this.gun.add(this.weapon);
  }

  // World position (three.js coords) of the held gun's muzzle, or null.
  muzzleWorld(out = new THREE.Vector3()) {
    if (!this.weapon || !this.weapon.userData.muzzle) return null;
    this.weapon.updateWorldMatrix(true, false);
    return this.weapon.localToWorld(out.fromArray(this.weapon.userData.muzzle));
  }

  fired() { this.kick = 1; }

  // A bullet touched them: the chest is thrown back.
  hurt() { this.flinch = 1; this.flinchSide = Math.random() < 0.5 ? -1 : 1; }

  // duck 0..1, horizontal speed, frame dt, view pitch (deg), on the ground, flags of the snapshot, and the direction
  // of the movement from the one of the view (rad, positive to the left)
  pose(duck, speed, dt, pitch, onground, flags = 0, heading = 0) {
    if (this.dead) { this.mixer.update(dt); return; }
    const moving = onground && speed > 15;
    // legs: turned towards the movement, played in reverse when going back
    const h = Math.atan2(Math.sin(heading), Math.cos(heading));
    if (moving) this.backwards = Math.abs(h) > (this.backwards ? 80 : 110) * DEG;
    let legs = !moving ? 0 : this.backwards ? h - Math.sign(h) * Math.PI : h;
    legs = Math.max(-62 * DEG, Math.min(62 * DEG, legs));
    this.legYaw += (legs - this.legYaw) * (1 - Math.exp(-dt * 11));
    const move = !onground ? 'jump' : duck > 0.5 ? (moving ? 'crouchwalk' : 'crouch') : !moving ? 'idle' : speed > 130 ? 'run' : 'walk';
    this.play(move, move === 'jump' ? 0.1 : 0.18);
    const a = this.actions[move];
    a.timeScale = LOOPS[move] === 1 ? 1 : Math.max(0.5, Math.min(1.7, speed / SCALE / LOOPS[move])) * (this.backwards ? -1 : 1);
    this.mixer.update(dt);
    this.inner.rotation.y = Math.PI + this.legYaw;

    this.kick *= Math.exp(-dt * 14);
    this.flinch *= Math.exp(-dt * 9);
    this.reload = flags & 4 ? this.reload + dt : 0;
    this.upper(pitch, holdOf(this.weaponId), !!this.weapon);
  }

  // Rotation of a bone in the space of the model.
  turnOf(bone, out) {
    out.copy(bone.quaternion);
    for (let p = bone.parent; p && p !== this.root; p = p.parent) out.premultiply(p.quaternion);
    return out;
  }

  setTurn(bone, q) { bone.quaternion.copy(this.turnOf(bone.parent, q3).invert().multiply(q)); }

  placeOf(bone, out) {
    out.set(0, 0, 0);
    for (let p = bone; p && p !== this.root; p = p.parent) { p.updateMatrix(); out.applyMatrix4(p.matrix); }
    return out;
  }

  upper(pitch, hold, armed) {
    const b = this.bones, r = this.rest;
    const lean = this.flinch * 16 * DEG;
    // chest: mostly the pose of the shooter, with a little of the movement of the clip
    const chest = (bone, share, keep) => {
      q1.setFromAxisAngle(Y, (armed ? -hold.blade * DEG : 0) * share + this.flinch * 0.15 * this.flinchSide);
      q2.setFromAxisAngle(X, -pitch * DEG * 0.55 * share + lean * share - (armed ? 5 * DEG : 0));
      aimQ.copy(q2).multiply(q1).multiply(r[bone]);
      this.setTurn(b[bone], this.turnOf(b[bone], q1).slerp(aimQ, keep));
    };
    chest('Spine1', 0.5, 0.65);
    chest('Spine2', 1, 0.85);
    // the head looks where the player aims, cheek on the stock
    q2.setFromAxisAngle(X, -pitch * DEG * 0.85 + lean * 0.6);
    aimQ.copy(q2).multiply(r.Neck);
    this.setTurn(b.Neck, this.turnOf(b.Neck, q1).slerp(aimQ, 0.6));
    aimQ.copy(q2).multiply(r.Head);
    if (armed && hold.blade > 20) aimQ.premultiply(q1.setFromAxisAngle(v1.set(0, 0, -1), 9 * DEG));
    this.setTurn(b.Head, aimQ);
    for (const s of ['L', 'R']) for (const [bone, closed, open] of r[s].fingers) bone.quaternion.copy(armed ? closed : open);
    if (!armed) return;

    // the weapon turns with the view around the right shoulder
    const reload = this.reload ? Math.min(1, this.reload * 5) : 0;
    aimQ.setFromAxisAngle(X, (-pitch + this.kick * 4 - reload * 14) * DEG);
    if (reload) aimQ.multiply(q1.setFromAxisAngle(v1.set(0, 0, 1), -reload * 18 * DEG));
    const shoulder = this.placeOf(b[r.R.upper], v4);
    const back = this.weaponId === 'knife' ? -7 : 1.6;
    this.gun.position.set(hold.grip[0], hold.grip[1], hold.grip[2] + this.kick * back).applyQuaternion(aimQ).add(shoulder);
    this.gun.quaternion.copy(aimQ);
    this.hand('R', HAND.R, v1.set(0, -1.2, 1.2), aimQ);
    if (!hold.left) this.hand('L', HAND.Lfree, v1.set(-9, -1, 1), aimQ);
    else {
      const p = v1.fromArray(hold.left);
      if (reload) { // the hand goes to the belt for a magazine and brings it to the gun, again and again
        const k = 0.5 - 0.5 * Math.cos(this.reload * 4.2);
        p.lerp(v2.set(-0.5, -3, -3), Math.min(1, this.reload * 4)).lerp(v2.set(-6, -15, 7), k);
      }
      this.hand('L', hold.both ? HAND.Lpistol : HAND.L, p, aimQ);
    }
  }

  // Brings the palm of a hand to a point of the gun: the arm bends at the elbow to follow.
  hand(s, pose, point, aim) {
    const b = this.bones, arm = this.rest[s];
    const fingers = v2.copy(pose.fingers).normalize().applyQuaternion(aim).clone();
    const wrist = point.clone().applyQuaternion(aim).add(this.gun.position).addScaledVector(fingers, -3.1);
    const from = this.placeOf(b[arm.upper], new THREE.Vector3());
    const to = wrist.sub(from), reach = arm.l1 + arm.l2 - 0.05, d = Math.min(reach, Math.max(2, to.length()));
    to.normalize();
    const cos = Math.max(-1, Math.min(1, (arm.l1 ** 2 + d ** 2 - arm.l2 ** 2) / (2 * arm.l1 * d)));
    const pole = v3.set(s === 'R' ? 0.75 : -0.35, -1, 0.15);
    pole.addScaledVector(to, -pole.dot(to)).normalize();
    const upper = to.clone().multiplyScalar(cos).addScaledVector(pole, Math.sqrt(1 - cos * cos));
    const fore = to.clone().multiplyScalar(d).addScaledVector(upper, -arm.l1).normalize();
    q2.setFromUnitVectors(arm.d1, upper).multiply(arm.q1);
    this.setTurn(b[arm.upper], q2);
    const turned = frame(pose.fingers, pose.thumb, new THREE.Quaternion()).premultiply(aim).multiply(arm.frame).multiply(arm.qh);
    // the forearm takes half of the twist of the wrist
    const straight = q2.setFromUnitVectors(arm.d2, fore).multiply(arm.q2).clone();
    const wristTurn = turned.clone().multiply(arm.qh.clone().invert()).multiply(arm.q2).multiply(straight.clone().invert());
    const along = v1.set(wristTurn.x, wristTurn.y, wristTurn.z).dot(fore);
    let twist = 2 * Math.atan2(along, wristTurn.w);
    if (twist > Math.PI) twist -= 2 * Math.PI; else if (twist < -Math.PI) twist += 2 * Math.PI;
    this.setTurn(b[arm.fore], straight.premultiply(q1.setFromAxisAngle(fore, twist * 0.5)));
    this.setTurn(b[arm.hand], turned);
  }

  die() {
    this.dead = true;
    this.setWeapon(null);
    this.mixer.stopAllAction();
    this.inner.rotation.y = Math.PI;
    this.actions.death.reset().play();
  }

  update(dt) { this.mixer.update(dt); }
}
