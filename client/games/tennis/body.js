// Somebody with a racket. The legs play the strides of the campus; the back, the head and the arms go from one pose to the next.
// A pose is told for a right-handed player who faces the net, in inches: x to their right, y up, -z ahead. The left-handed one
// plays the same poses in a mirror.
import * as THREE from '/vendor/three.module.js';
import { CharacterModel, footShadow } from '../../render/players.js';

const vec = (...a) => new THREE.Vector3(...a);
const X = vec(1, 0, 0), Y = vec(0, 1, 0), Z = vec(0, 0, 1);
const q = new THREE.Quaternion(), q0 = new THREE.Quaternion(), still = new THREE.Quaternion(), m = new THREE.Matrix4(), v = vec();
const FREE = { fingers: vec(-0.1, 0.75, -0.65), thumb: vec(0.6, 0.6, 0.2), elbow: vec(-0.8, -1, 0.3) };
const FIST = { fingers: vec(0.35, 0.9, 0.1), thumb: vec(0.2, 0.2, 0.9), elbow: vec(-0.7, -1, -0.2) };
const HOLDS = { fingers: vec(0.3, 0.1, -1), thumb: vec(0.2, 0.9, 0.1), elbow: vec(-0.8, -1, 0.2) };
const GRIP = { fingers: vec(-0.42, -0.05, -1), thumb: vec(-0.25, 1, 0.1) };

// at: the hand; up: from the hand to the strings; hit: where the palm looks; elbow; free: the other hand, and what it does;
// turn: of the chest, to the left (rad); bow: ahead; low: bent knees; look: up with the head; tilt: the whole body to the right
export const POSES = {
  ready: { at: [3, 39, -15], up: [-0.45, 0.6, -0.65], hit: [-1, 0, 0], free: [-4, 47, -19], how: HOLDS, bow: 0.3, low: 0.55 },
  serve: { at: [5, 40, -15], up: [-0.35, 0.45, -0.8], hit: [-1, 0, 0], free: [-1, 43, -17], how: HOLDS, bow: 0.1, low: 0.1, turn: -0.35 },
  trophy: { at: [13, 61, 5], up: [0.05, 0.96, 0.25], hit: [-0.1, 0.1, -1], elbow: [1, -0.4, 0.5], free: [-3, 84, -13], how: FREE, bow: -0.16, low: 0.45, turn: -0.75, look: 0.5 },
  drop: { at: [12, 66, 6], up: [0.1, -0.95, 0.3], hit: [1, 0.1, 0.2], elbow: [1, 0.4, -0.2], free: [-8, 60, -11], how: FREE, bow: -0.2, low: 0.1, turn: -0.5, look: 0.55 },
  smash: { at: [7, 82, -9], up: [-0.05, 0.98, -0.18], hit: [0, -0.2, -1], elbow: [1, 0.1, 0.2], free: [-6, 44, -8], how: FREE, bow: 0.12, low: 0, turn: 0.25, look: 0.4 },
  through: { at: [-9, 34, -13], up: [-0.55, -0.7, 0.2], hit: [-0.3, 0, 0.9], free: [-9, 42, 2], how: FREE, bow: 0.5, low: 0.25, turn: 0.6 },
  fore: { at: [17, 40, 3], up: [0.65, 0.6, 0.4], hit: [0.2, 0, -1], elbow: [0.4, -0.6, 1], free: [2, 46, -15], how: FREE, bow: 0.2, low: 0.5, turn: -0.7 },
  back: { at: [-12, 40, -4], up: [-0.6, 0.65, 0.4], hit: [0.2, 0, 1], elbow: [0.3, -0.8, -0.6], free: [-15, 41, -4], how: HOLDS, bow: 0.2, low: 0.5, turn: 0.8 },
  finish: { at: [-7, 60, -9], up: [-0.4, 0.55, 0.7], hit: [-0.9, 0, 0.3], elbow: [0.8, 0.2, -1], free: [-10, 48, -4], how: FREE, bow: 0.1, low: 0.2, turn: 0.7 },
  fist: { at: [13, 32, -4], up: [0.1, -0.45, -0.9], hit: [-1, 0, 0], free: [-9, 57, -13], how: FIST, bow: 0.22, low: 0.35, turn: 0.15 },
  cheer: { at: [14, 80, -4], up: [0.15, 1, 0], hit: [-0.6, 0, -0.8], free: [-13, 80, -4], how: FREE, bow: -0.1, low: 0, look: 0.25 },
  sorry: { at: [11, 30, -5], up: [0.05, -0.8, -0.55], hit: [-1, 0, 0], free: [-11, 38, 0], how: FREE, bow: 0.28, low: 0.1, look: -0.55 },
  // what the star does before each point, always in the same order
  shorts: { at: [10, 33, -6], up: [0.1, -0.5, -0.85], hit: [-1, 0, 0], free: [-1.6, 30.2, 6.6], shut: 0.6, how: { fingers: vec(0.75, -0.65, 0.1), thumb: vec(0.3, 0.6, 0.6), elbow: vec(-1, 0.2, 0.7) }, bow: 0.2, low: 0.2, turn: -0.3 },
  shoulder: { at: [10, 33, -6], up: [0.1, -0.5, -0.85], hit: [-1, 0, 0], free: [6.5, 56.5, -7.5], how: FIST, bow: 0.05, low: 0.08 },
  sleeve: { at: [10, 33, -6], up: [0.1, -0.5, -0.85], hit: [-1, 0, 0], free: [-7.5, 57.5, -3.5], how: FIST, bow: 0.05, low: 0.08 },
  nose: { at: [10, 33, -6], up: [0.1, -0.5, -0.85], hit: [-1, 0, 0], free: [-1.4, 62.5, -8.5], how: FIST, bow: 0.05, low: 0.08, look: -0.15 },
  ear: { at: [10, 33, -6], up: [0.1, -0.5, -0.85], hit: [-1, 0, 0], free: [-5.6, 64, -2.5], how: FIST, bow: 0.05, low: 0.08, look: -0.1 },
  far: { at: [10, 33, -6], up: [0.1, -0.5, -0.85], hit: [-1, 0, 0], free: [2.4, 63, -5.6], how: { fingers: vec(0.85, 0.5, 0.35), thumb: vec(0, 0.7, 0.7), elbow: vec(-0.5, -1, -0.5) }, bow: 0.05, low: 0.08, look: -0.1 },
  lasso: { at: [3, 76, -3], up: [-0.55, 0.25, 0.8], hit: [-0.6, 0.5, 0.3], elbow: [1, 0.3, -0.5], free: [-10, 46, -6], how: FREE, bow: -0.08, low: 0.25, turn: 0.55 },
  rest: { at: [10, 32, -6], up: [0.1, -0.5, -0.85], hit: [-1, 0, 0], free: [-9, 31, -2], how: FREE, bow: 0.03, low: 0.04 },
};
// The habits of the star, in the order everybody knows: the shorts, one shoulder, the other, an ear, the nose, the other ear, the nose
// again. Nothing once they are over.
const HABITS = [['shorts', 1.15], ['shoulder', 0.28], ['sleeve', 0.28], ['far', 0.34], ['nose', 0.28], ['ear', 0.34], ['nose', 0.3]];
export const ITCH = HABITS[0][1];
export const habit = (t) => { for (const [name, long] of HABITS) { if (t < long) return POSES[name]; t -= long; } return null; };
const BENT = ['Spine1', 'Spine2', 'Neck', 'Head', ...['L', 'R'].flatMap((s) => ['UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot'].map((b) => `${s}_${b}`))];

export class Player {
  // hand: 1 right, -1 left. look: whose body
  constructor(look, racket, hand = 1) {
    Object.assign(this, { look, hand, racket, now: null, face: 0, tilt: 0, hop: 0 });
    this.model = new CharacterModel(1, 0, look);
    this.standIn = this.model.standIn;
    this.model.setWeapon(null);
    this.model.gun.add(racket);
    this.root = new THREE.Group();
    this.lean = new THREE.Group();
    this.lean.add(this.model.root);
    this.root.add(this.lean, this.spot = footShadow());
    this.arm = hand > 0 ? 'R' : 'L'; this.other = hand > 0 ? 'L' : 'R';
    this.kept = BENT.map((n) => this.model.bones[n]).filter(Boolean).map((b) => [b, b.quaternion.clone()]);
    this.palm = vec();
  }

  dispose() {
    this.root.removeFromParent();
    this.model.mixer.stopAllAction();
    this.root.traverse((o) => { o.skeleton?.dispose(); if (!o.isMesh) return; for (const one of [o.material].flat()) { if (o.parent === this.racket) one.map?.dispose(); one.dispose(); } if (o.parent === this.racket || o === this.spot || o.userData.own) o.geometry.dispose(); });
  }

  bend(name, axis, angle) {
    const { model } = this, bone = model.bones[name];
    if (bone && angle) model.setTurn(bone, q.setFromAxisAngle(axis, angle).multiply(model.turnOf(bone, q0)).clone());
  }

  // Towards a pose. quick: how fast (1/s), Infinity to be there at once. speed: of the feet, in/s; way: where they go, rad to the left
  // of the net. Everything is in the frame of whoever faces the net, whatever way the hips turn to run.
  pose(want, dt, { quick = 9, speed = 0, way = 0, tilt = 0, up = 0 } = {}) {
    const s = this.hand, flip = (a) => vec(a[0] * s, a[1], a[2]);
    const y = flip(want.up).normalize(), x = flip(want.hit).multiplyScalar(-s), z = vec().crossVectors(x, y).normalize(); x.crossVectors(y, z);
    const goal = { at: flip(want.at), turned: new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(x, y, z)), free: flip(want.free), elbow: flip(want.elbow ?? [0.8, -1, 0.2]), bow: want.bow ?? 0, low: want.low ?? 0, turn: (want.turn ?? 0) * s, look: want.look ?? 0, knee: want.knee ?? 0, shut: want.shut ?? (want.how === FIST ? 1 : want.how === HOLDS ? 0.55 : 0.2) };
    const n = this.now ??= { ...goal, at: goal.at.clone(), turned: goal.turned.clone(), free: goal.free.clone(), elbow: goal.elbow.clone() }, k = 1 - Math.exp(-dt * quick);
    n.at.lerp(goal.at, k); n.free.lerp(goal.free, k); n.elbow.lerp(goal.elbow, k); n.turned.slerp(goal.turned, k);
    for (const what of ['bow', 'low', 'turn', 'look', 'knee', 'shut']) n[what] += (goal[what] - n[what]) * k;
    const slow = 1 - Math.exp(-dt * 11);
    this.face += ((speed > 20 ? way : 0) - this.face) * slow;
    this.tilt += (tilt * s - this.tilt) * slow;
    this.hop = up;

    const { model } = this, { bones } = model;
    for (const [bone, was] of this.kept) bone.quaternion.copy(was); // the clip only writes what it changes
    const step = model.stroll(0, [speed, 0], 0, 0, 0, dt, true);
    for (const [bone, was] of this.kept) was.copy(bone.quaternion);
    this.root.rotation.y = this.face;
    this.lean.rotation.z = -this.tilt;

    const low = n.low * (speed > 60 ? 0.35 : 1);
    if (low > 0.01) for (const leg of ['L', 'R']) { this.bend(`${leg}_Thigh`, Z, (leg === 'R' ? 1 : -1) * 0.2 * low); this.bend(`${leg}_Thigh`, X, 0.75 * low); this.bend(`${leg}_Calf`, X, -1.35 * low); this.bend(`${leg}_Foot`, X, 0.6 * low); }
    if (n.knee > 0.01) { this.bend('L_Thigh', X, 1.25 * n.knee); this.bend('L_Calf', X, -1.5 * n.knee); }
    this.lean.position.y = up - 5.2 * low;
    for (const b of ['Spine1', 'Spine2']) { this.bend(b, X, -n.bow * 0.5); this.bend(b, Y, (n.turn - this.face) * 0.5); }
    for (const b of ['Neck', 'Head']) { this.bend(b, X, (n.look + n.bow) * 0.5); this.bend(b, Y, -n.turn * 0.45); }

    // the arms, once the shoulders are where they will be
    q0.setFromAxisAngle(Y, -this.face);
    const { gun } = model, down = 5.2 * low;
    gun.position.copy(n.at).applyQuaternion(q0); gun.position.y += down;
    gun.quaternion.copy(n.turned).premultiply(q0);
    const grip = GRIP, side = s > 0 ? 1 : -1;
    const how = { fingers: vec(grip.fingers.x * side, grip.fingers.y, grip.fingers.z), thumb: vec(grip.thumb.x * side, grip.thumb.y, grip.thumb.z), elbow: n.elbow.clone().applyQuaternion(q0) };
    this.close(this.arm, 0.85);
    model.hand(this.arm, how, vec(1.25 * side, 0, 0.3), gun.quaternion);
    this.follow(how, side);
    const pose = want.how, turn = q0.clone(), at = n.free.clone().applyQuaternion(turn); at.y += down;
    const mirrored = (a) => vec(a.x * s, a.y, a.z), keep = gun.position.clone();
    this.close(this.other, n.shut);
    gun.position.set(0, 0, 0);
    model.hand(this.other, { fingers: mirrored(pose.fingers).applyQuaternion(turn), thumb: mirrored(pose.thumb).applyQuaternion(turn), elbow: mirrored(pose.elbow).applyQuaternion(turn) }, at, still);
    gun.position.copy(keep);
    model.placeOf(bones[`${this.other}_Hand`], this.palm);
    return step;
  }

  // An arm that is too short leaves the racket behind: it goes to the hand.
  follow(how, side) {
    const { model } = this, { gun } = model, wrist = model.placeOf(model.bones[`${this.arm}_Hand`], v);
    const from = how.fingers.clone().normalize().multiplyScalar(-3.1).add(vec(1.25 * side, 0, 0.3)).applyQuaternion(gun.quaternion);
    gun.position.copy(wrist).sub(from);
  }

  close(s, k) { for (const [bone, closed, open] of this.model.rest[s].fingers) bone.quaternion.copy(open).slerp(closed, k); }
}
