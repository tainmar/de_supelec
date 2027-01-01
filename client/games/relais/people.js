// Who is around the table: the six who drink, and those who watch them (crowd.js). The legs play a clip of the campus, the rest is
// posed here, exact on the beat. The space of a body: origin at the feet, facing -z, y up, its right hand towards +x.
import * as THREE from '/vendor/three.module.js';
import { Person } from '../../render/players.js';
import { GLASS } from './table.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), still = new THREE.Quaternion();
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

// How a hand is held: where the fingers and the thumb point, and where the elbow goes.
const vec = (...a) => new THREE.Vector3(...a);
const GRIP = { fingers: vec(-0.42, -0.05, -1), thumb: vec(-0.25, 1, 0.1), elbow: vec() };                      // around a glass, in the space of the glass
const ELBOW = [vec(1, -0.8, 0.45), vec(0.75, -1, -0.35), vec(1, -0.15, 0.1)];                                    // below the chest, at the mouth, over the head
const CLAP = {
  R: { fingers: vec(-0.12, 0.75, -0.7), thumb: vec(-0.2, 0.5, 0.8), elbow: vec(0.8, -1, 0.1) },
  L: { fingers: vec(0.12, 0.6, -0.8), thumb: vec(0.2, 0.6, 0.7), elbow: vec(-0.8, -1, 0.1) },
};
const FLAT = { fingers: vec(0.25, -0.05, -1), thumb: vec(1, 0.1, -0.3), elbow: vec(-1, 0.1, 0.6) };           // the left hand on the table
const WIPE = { fingers: vec(-1, 0.15, -0.2), thumb: vec(0.1, 1, 0.1), elbow: vec(1, -0.1, -0.2) };            // the back of the hand on the mouth
const HIGH = { R: { fingers: vec(-0.1, 1, -0.1), thumb: vec(-0.6, 0.2, 0.6), elbow: vec(1, -0.1, -0.1) }, L: { fingers: vec(0.1, 1, -0.1), thumb: vec(0.6, 0.2, 0.6), elbow: vec(-1, -0.1, -0.1) } };

export const clamp = (k, a = 0, b = 1) => Math.max(a, Math.min(b, k));
export const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };

export class Body extends Person {
  // own: somebody who plays, in the clothes they have on the campus; the others get colours from their number
  constructor(look, id, own = false) {
    super(look, id);
    this.look = look;
    if (own) this.inner.scale.setScalar(1 / 2.54); else super.colour();
    this.ease = { reach: 0, clap: 0, lean: 0, table: 0, up: 0, wipe: 0, droop: 0, yaw: 0, hop: 0 }; // from one pose to the next, never at once
    this.carry(new THREE.Group()); // measures the bones; what the right hand holds
    this.head = { mouth: new THREE.Vector3(), top: new THREE.Vector3() };
    this.headHigh = this.placeOf(this.bones.Head, v0).y; // standing straight; `tall` is a share, of Person
    const arms = ['L', 'R'].flatMap((s) => [`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`]);
    this.kept = ['Spine1', 'Spine2', 'Neck', 'Head', ...arms].map((n) => [this.bones[n], this.bones[n].quaternion.clone()]);
    this.do('idle', 0);
  }

  colour() {} // Person asks for it before one knows whose clothes they are

  // Called by Person.carry, which measures: the rest is done by `pose`.
  update() {}

  // Turns a bone, in the space of the body.
  bend(name, axis, angle) {
    const bone = this.bones[name];
    this.setTurn(bone, q0.setFromAxisAngle(axis, angle).multiply(this.turnOf(bone, q1)).clone());
  }

  // Takes an arm from the clip to a place, w of the way. How far the fingers are closed: shut.
  arm(s, w, how, point, turn, shut) {
    for (const [bone, closed, open] of this.rest[s].fingers) bone.quaternion.copy(open).slerp(closed, 0.22 + (shut - 0.22) * w);
    if (w < 0.001) return;
    const arm = this.rest[s], bones = [arm.upper, arm.fore, arm.hand].map((n) => this.bones[n]), was = bones.map((b) => b.quaternion.clone());
    this.hand(s, how, point, turn);
    bones.forEach((b, i) => { q2.copy(b.quaternion); b.quaternion.copy(was[i]).slerp(q2, w); });
  }

  // What they do, for one picture. All shares go from 0 to 1.
  //   clip: of the legs and the rest; clap: how far apart the hands are, null when they do not clap; look: where the head turns (rad)
  //   reach: the right hand is on the glass; glass: { at, turn } in the space of the body, or a function that places it once the head is
  //   back: the head thrown back (rad); lean: over the table (rad); nod: of the head, on the beat (rad)
  //   table: the left hand is on it; up: arms in the air; wipe: the mouth, from 0 to 1 along it; droop: beaten
  //   speed: of the clip, for who walks; style: { wide, high } of their claps; only: the one arm that goes up, 'L' or 'R';
  //   rest: where the left hand lies when it is not on the table of the race; high: how much higher the arms go up
  pose(dt, { clip = 'idle', clap = null, look = 0, reach = 0, glass = null, back = 0, lean = 0, nod = 0, table = 0, up = 0, wipe = null, droop = 0, hop = 0, at = 0, quick = 9, speed = 0, style = null, only = null, rest = null, high = 0 }) {
    const e = this.ease, to = (k, want, speed) => (e[k] += (want - e[k]) * (1 - Math.exp(-dt * speed)));
    to('reach', reach, 16); to('clap', clap === null ? 0 : 1, 7); to('lean', lean, quick); to('table', table, 7); to('up', up, 9); to('wipe', wipe === null ? 0 : 1, 12);
    to('droop', droop, 4); to('yaw', look, 6); to('hop', hop, 8);
    Object.assign(this, { style, only, high, wave: at });
    this.do(clip, speed);
    for (const [bone, was] of this.kept) bone.quaternion.copy(was); // the clip only writes what it changes
    this.mixer.update(dt);
    for (const [bone, was] of this.kept) was.copy(bone.quaternion);
    this.root.position.y = 6 * e.hop * Math.abs(Math.sin(at));

    const down = -(e.lean + e.droop * 0.16), turn = clamp(e.yaw, -0.3, 0.3) * 0.5;
    for (const [bone, k] of [['Spine1', 0.5], ['Spine2', 0.5]]) { this.bend(bone, X, (down + back * 0.25) * k); if (turn) this.bend(bone, Y, turn); }
    for (const [bone, k] of [['Neck', 0.45], ['Head', 0.55]]) { this.bend(bone, Y, (clamp(e.yaw, -1.1, 1.1) - turn * 2) * k); this.bend(bone, X, (back * 0.75 - down * 0.5 - nod - e.droop * 0.75) * k); }

    // where the mouth and the top of the head are now
    const head = this.placeOf(this.bones.Head, v0), way = this.turnOf(this.bones.Head, q1).multiply(q2.copy(this.rest.Head).invert());
    this.head.mouth.copy(MOUTH).applyQuaternion(way).add(head);
    this.head.top.copy(TOP).applyQuaternion(way).add(head);

    const placed = typeof glass === 'function' ? glass(this.head) : glass, hold = this.gun.position;
    if (e.wipe > 0.01 && !(e.reach > 0.5 && reach)) {
      hold.set(0, 0, 0);
      this.arm('R', e.wipe, WIPE, v1.copy(this.head.mouth).add(v2.set(6 - 5.5 * (wipe ?? 1), -0.2, -2.1)), still, 0.45);
    } else if (placed && e.reach > 0.001) {
      const up = clamp((placed.at.y - 38) / 12), over = clamp((placed.at.y - this.head.mouth.y - 3) / 6); // how high the glass is
      GRIP.elbow.lerpVectors(ELBOW[0], ELBOW[1], up).lerp(ELBOW[2], over);
      hold.copy(placed.at);
      this.arm('R', e.reach, GRIP, v1.copy(PALM), placed.turn, 0.62);
    } else this.clapping('R', clap);
    if (e.table > 0.02) { hold.set(0, 0, 0); this.arm('L', e.table, FLAT, rest ? v1.copy(rest) : v1.set(-8.5, 30.4, -10), still, 0.12); } else this.clapping('L', clap);
    this.gun.position.set(0, 0, 0);
  }

  clapping(s, apart) {
    const e = this.ease, side = s === 'R' ? 1 : -1, hold = this.gun.position.set(0, 0, 0);
    const chest = this.placeOf(this.bones.Spine2, v0);
    const { style, only } = this;
    if (e.up > 0.02 && (e.up > e.clap || only) && (!only || only === s)) { this.arm(s, e.up, HIGH[s], v1.set(side * 11, chest.y + 24 + this.high + 1.5 * Math.sin(this.wave * 1.15 + side), chest.z - 3), still, only ? 0.8 : 0.12); return hold; }
    const open = (apart ?? 0.6) * (style?.wide ?? 1);
    this.arm(s, e.clap, CLAP[s], v1.set(side * (0.55 + 5.6 * open) - 0.8, chest.y + 1.5 + (style?.high ?? 0) - 1.2 * open, chest.z - 10.5 + 0.8 * open), still, 0.1);
    return hold;
  }

  // Person leaves its bones as a picture on the graphics card, and the shadow at the feet.
  dispose() {
    this.root.removeFromParent();
    this.mixer.stopAllAction();
    this.root.traverse((o) => { o.skeleton?.dispose(); if (o.isMesh && (o.isSkinnedMesh || o.parent === this.root)) { o.material.dispose(); if (!o.isSkinnedMesh) o.geometry.dispose(); } });
  }
}

const MOUTH = vec(0, 2.3, -4.2), TOP = vec(0, 7.2, -0.6); // from the bone of the head, at rest
const PALM = vec(GLASS.narrow + 0.75, GLASS.high * 0.46, 0.35); // from the foot of the glass

// Where a glass is when one drinks: the edge at the mouth, tilted by that much (rad).
export function atMouth(mouth, tilt, out) {
  out.turn.setFromAxisAngle(X, tilt);
  out.at.copy(mouth).sub(v2.set(0, GLASS.high - 0.35, GLASS.wide * 0.7).applyQuaternion(out.turn));
  return out;
}
