// Who is around the table: the six who drink, and those who watch them (crowd.js). The legs play a clip of the campus, the rest is
// posed here, exact on the beat. The space of a body: origin at the feet, facing -z, y up, its right hand towards +x.
import * as THREE from '/vendor/three.module.js';
import { Person } from '../../render/players.js';
import { GLASS } from './level.js';
import { EMPTY, FULL, TABLE } from './table.js';
import { faceOf } from './face.js';
import { flatOf, holdOf } from './hold.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), still = new THREE.Quaternion();
const m4 = new THREE.Matrix4(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();

// How a hand is held: where the fingers and the thumb point, and where the elbow goes.
const vec = (...a) => new THREE.Vector3(...a);
// Around a glass, in its space: the palm comes from the front right, as far round as AROUND (rad), at that height, the thumb up.
const AROUND = 0.75, HOLD = GLASS.high * 0.4, THICK = 0.9;                                                      // THICK: from the bones of a hand to its skin, about: hold.js measures it
const OUT = vec(Math.cos(AROUND), 0, -Math.sin(AROUND)), GRIP = { fingers: vec(-Math.sin(AROUND), 0, -Math.cos(AROUND)), thumb: vec(0, 1, 0), elbow: vec() };
// Where a wrist is at ease: the forearm comes a little from the back of the hand, and from below.
const EASE = { back: 0.3, below: 0.55, heavy: 3 }; // heavy: how much lower than that the elbow hangs, in units
const LEAN = 0.3;                                  // rad: what the chest adds to the hips over the table
const LEGS = ['L', 'R'].map((s) => [`${s}_Thigh`, `${s}_Calf`, `${s}_Foot`]);
const CLAP = {
  R: { fingers: vec(-0.12, 0.75, -0.7), thumb: vec(-0.2, 0.5, 0.8), elbow: vec(0.8, -1, 0.1) },
  L: { fingers: vec(0.12, 0.6, -0.8), thumb: vec(0.2, 0.6, 0.7), elbow: vec(-0.8, -1, 0.1) },
};
const FLAT = { fingers: vec(0.25, 0.1, -1), thumb: vec(1, 0.02, -0.3), elbow: vec(-1, 0.1, 0.6), shut: 0.05 }; // the left hand on the table
export const LEFT = vec(-8.5, TABLE.high, -11);                                                                   // where it lies
// What the left hand does of who drinks: it hangs, or it is on the hip.
const HANG = { fingers: vec(0.1, -1, -0.2), thumb: vec(0.35, -0.1, -1), elbow: vec(-0.5, 0, 1) }, HIP = { fingers: vec(0.12, -0.62, -0.78), thumb: vec(0, 0.7, -0.4), elbow: vec(-1, 0.05, 0.9) };
// A phone held up, in its space: its screen faces whoever holds it, the fingers are behind it and the thumb on its edge.
export const PHONE = { wide: 2.7, high: 5.2, thick: 0.4, palm: vec(0.9, -0.7, -0.85), fingers: vec(-1, 0.22, -0.05), thumb: vec(0.15, 1, 0.25), elbow: vec(0.5, -1, 0.2) };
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
    this.inner.scale.setScalar(this.inner.scale.y); // as broad as they are tall: stretched one way only, a hand changes with where it points, and goes through what it holds
    this.ease = { reach: 0, clap: 0, lean: 0, stoop: 0, table: 0, free: 0, up: 0, wipe: 0, droop: 0, yaw: 0, hop: 0 }; // from one pose to the next, never at once
    this.carry(new THREE.Group()); // measures the bones; what the right hand holds
    this.face = faceOf(this); // and where the lips are
    this.head = { mouth: new THREE.Vector3(), top: new THREE.Vector3(), middle: new THREE.Vector3(), turn: new THREE.Quaternion() };
    this.held = holdOf(this, GLASS, GRIP, PALM, OUT); // and how the right hand closes on a glass
    this.flat = flatOf(this, FLAT, FLAT.shut); // how high the left palm is over the table
    this.headHigh = this.placeOf(this.bones.Head, v0).y; // standing straight; `tall` is a share, of Person
    this.bow = this.reaching();
    const arms = ['L', 'R'].flatMap((s) => [`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`]);
    this.kept = ['Pelvis', 'Spine1', 'Spine2', 'Neck', 'Head', ...arms, ...LEGS.flat()].map((n) => [this.bones[n], this.bones[n].quaternion.clone()]);
    this.hips = this.bones.Bip01.position.clone();
    this.do('idle', 0);
  }

  colour() {} // Person asks for it before one knows whose clothes they are

  // Called by Person.carry, which measures: the rest is done by `pose`.
  update() {}

  // A turn that is not quite of length 1 makes what it turns larger, and twice as much at each bone of the arm: the hand grew
  // by 5 % and went into the glass.
  setTurn(bone, q) {
    super.setTurn(bone, q);
    bone.quaternion.normalize();
  }

  // Turns a bone, in the space of the body.
  bend(name, axis, angle) {
    const bone = this.bones[name];
    this.setTurn(bone, q0.setFromAxisAngle(axis, angle).multiply(this.turnOf(bone, q1)).clone());
  }

  // How far they have to bend at the hips for both hands to be on the table, with arms that are not quite straight: the tall ones
  // and those with short arms more than the others.
  reaching() {
    const at = (n) => this.placeOf(this.bones[n], new THREE.Vector3()), { R, L } = this.rest, hips = at('Pelvis'), waist = at('Spine1').sub(hips);
    const far = [[R, wristAt(this.held.palm, FULL[1])], [R, wristAt(this.held.palm, EMPTY[0])], [L, v1.copy(LEFT).setY(LEFT.y + this.flat).addScaledVector(v2.copy(FLAT.fingers).normalize(), -WRIST).clone()]].map(([arm, to]) => [at(arm.upper).sub(hips).sub(waist), to, (arm.l1 + arm.l2) * 0.95]);
    let bow = 0.2;
    for (const [shoulder, to, arm] of far) for (; bow < 0.9; bow += 0.02) {
      const back = v0.copy(shoulder).applyAxisAngle(X, -LEAN).add(waist).applyAxisAngle(X, -bow).add(hips).add(sag(bow));
      if (back.distanceTo(to) < arm) break;
    }
    return bow;
  }

  // Bends at the hips, as one does over a table: the bottom goes back, the knees give, the feet stay where they are.
  stoop(k) {
    const { bones } = this, top = bones.Bip01, bow = k * this.bow, legs = LEGS.map(([thigh, calf, foot]) => ({ thigh: bones[thigh], calf: bones[calf], foot: bones[foot], at: this.placeOf(bones[foot], new THREE.Vector3()), turn: this.turnOf(bones[foot], new THREE.Quaternion()), knee: this.placeOf(bones[calf], new THREE.Vector3()).sub(this.placeOf(bones[thigh], v0)) }));
    const to = this.placeOf(top, v0).add(sag(bow));
    m4.identity();
    for (let p = top.parent; p && p !== this.root; p = p.parent) { p.updateMatrix(); m4.premultiply(p.matrix); }
    top.position.copy(to.applyMatrix4(m4.invert()));
    this.bend('Pelvis', X, -bow);
    for (const leg of legs) {
      const hip = this.placeOf(leg.thigh, v0).clone(), knee = this.placeOf(leg.calf, v1).clone(), foot = this.placeOf(leg.foot, v2).clone(), l1 = hip.distanceTo(knee), l2 = knee.distanceTo(foot);
      const way = leg.at.clone().sub(hip), d = Math.min(l1 + l2 - 0.02, way.length()), cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
      way.normalize();
      const pole = leg.knee.clone().setZ(leg.knee.z - 3).addScaledVector(way, -leg.knee.dot(way) + 3 * way.z).normalize(); // the knee stays on its side, and goes forward
      const want = way.multiplyScalar(cos).addScaledVector(pole, Math.sqrt(1 - cos * cos));
      this.setTurn(leg.thigh, q0.setFromUnitVectors(v1.copy(knee).sub(hip).normalize(), want).multiply(this.turnOf(leg.thigh, q1)).clone());
      const bent = this.placeOf(leg.calf, v1), now = this.placeOf(leg.foot, v2).sub(bent).normalize();
      this.setTurn(leg.calf, q0.setFromUnitVectors(now, v4.copy(leg.at).sub(bent).normalize()).multiply(this.turnOf(leg.calf, q1)).clone());
      this.setTurn(leg.foot, leg.turn);
    }
  }

  // Takes an arm from the clip to a place, w of the way. shut: how far the fingers are closed, or how each of their bones turns.
  arm(s, w, how, point, turn, shut) {
    if (w < 0.001) return;
    for (const [bone, closed, open] of this.rest[s].fingers) bone.quaternion.slerp(shut.get?.(bone) ?? q2.copy(open).slerp(closed, shut.get ? 0.5 : shut), w);
    const arm = this.rest[s], bones = [arm.upper, arm.fore, arm.hand].map((n) => this.bones[n]), was = bones.map((b) => b.quaternion.clone());
    // The clips make some arms a little longer or shorter than at rest: what the first try misses by, the second one corrects.
    const to = point.clone(), wrist = point.clone().applyQuaternion(turn).add(this.gun.position).addScaledVector(v3.copy(how.fingers).normalize().applyQuaternion(turn), -WRIST);
    this.hand(s, how, to, turn);
    this.gun.position.add(wrist.sub(this.placeOf(bones[2], v3)));
    this.hand(s, how, to, turn);
    bones.forEach((b, i) => { q2.copy(b.quaternion); b.quaternion.copy(was[i]).slerp(q2, w); });
  }

  // What they do, for one picture. All shares go from 0 to 1.
  //   clip: of the legs and the rest; clap: how far apart the hands are, null when they do not clap; look: where the head turns (rad)
  //   reach: the right hand is on the glass; glass: { at, turn } in the space of the body (phone: it is one), or a function that places it once the head is
  //   stoop: bent at the hips over the table; back: the head thrown back (rad); lean: of the chest, forward (rad); nod: of the head, on the beat (rad)
  //   table: the left hand is on it; free: it waits for the end of the glass; up: arms in the air; wipe: the mouth, from 0 to 1 along it; droop: beaten
  //   speed: of the clip, for who walks; style: { wide, high } of their claps; only: the one arm that goes up, 'L' or 'R'; fist: closed, and it beats the air;
  //   which: the number of the glass: from one to the next the hand slides; rest: where the left hand lies when it is not on the table of the race; high: how much higher the arms go up
  pose(dt, { clip = 'idle', clap = null, look = 0, reach = 0, glass = null, back = 0, lean = 0, stoop = 0, nod = 0, table = 0, free = 0, up = 0, wipe = null, droop = 0, hop = 0, at = 0, quick = 9, speed = 0, style = null, only = null, fist = false, rest = null, high = 0, which = null }) {
    const e = this.ease, to = (k, want, speed) => (e[k] += (want - e[k]) * (1 - Math.exp(-dt * speed)));
    to('reach', reach, reach ? 16 : 8); to('clap', clap === null ? 0 : 1, 7); to('lean', lean + stoop * LEAN, quick); to('stoop', stoop, quick); to('table', table, table ? 9 : 14); to('free', free, 9); to('up', up, up ? 9 : 5); to('wipe', wipe === null ? 0 : 1, 12);
    to('droop', droop, 4); to('yaw', look, 6); to('hop', hop, 8);
    if (up || e.up < 0.02) Object.assign(this, { only, fist, high }); // the arms come down as they went up
    if (clap !== null) this.apart = clap; // who stops clapping leaves their hands as they are
    Object.assign(this, { style, wave: at });
    this.do(clip, speed);
    const { hips, bones: { Bip01 } } = this;
    for (const [bone, was] of this.kept) bone.quaternion.copy(was); // the clip only writes what it changes
    Bip01.position.copy(hips);
    this.mixer.update(dt);
    for (const [bone, was] of this.kept) was.copy(bone.quaternion);
    hips.copy(Bip01.position);
    if (e.stoop > 0.003) this.stoop(e.stoop);
    this.root.position.y = 6 * e.hop * Math.abs(Math.sin(at));

    const down = -(e.lean + e.droop * 0.16), turn = clamp(e.yaw, -0.3, 0.3) * 0.5;
    for (const [bone, k] of [['Spine1', 0.5], ['Spine2', 0.5]]) { this.bend(bone, X, (down + back * 0.25) * k); if (turn) this.bend(bone, Y, turn); }
    for (const [bone, k] of [['Neck', 0.45], ['Head', 0.55]]) { this.bend(bone, Y, (clamp(e.yaw, -1.1, 1.1) - turn * 2) * k); this.bend(bone, X, (back * 0.75 - down * 0.5 + e.stoop * this.bow * 0.7 - nod - e.droop * 0.75) * k); }

    // where the mouth and the top of the head are now
    const head = this.placeOf(this.bones.Head, v0), way = this.turnOf(this.bones.Head, q1).multiply(q2.copy(this.rest.Head).invert());
    this.head.turn.copy(way);
    this.head.mouth.copy(this.face.lips).applyQuaternion(way).add(head);
    this.head.top.copy(TOP).applyQuaternion(way).add(head);
    this.head.middle.set(0, (TOP.y + this.face.lips.y) / 2, TOP.z).applyQuaternion(way).add(head);

    // the right arm, then the left one: one gesture over the other, so that they go from one to the next
    const placed = this.holding(typeof glass === 'function' ? glass(this.head) : glass, which, dt), hold = this.gun.position, reached = smooth(e.reach); // a hand sets off gently
    for (const arm of ['L', 'R']) for (const [bone, closed, open] of this.rest[arm].fingers) bone.quaternion.copy(open).slerp(closed, 0.22);
    this.clapping('R');
    if (e.wipe > 0.01 && !(e.reach > 0.5 && reach)) {
      hold.set(0, 0, 0);
      this.raise('R', smooth(e.wipe), WIPE, v1.copy(this.head.mouth).add(v2.set(6 - 5.5 * (wipe ?? 1), -0.2, -2.1)).clone(), 0.45);
    }
    if (placed && e.reach > 0.001) {
      hold.copy(placed.at);
      if (placed.phone) this.arm('R', reached, PHONE, v1.copy(PHONE.palm), placed.turn, 0.16); else this.grasp(reached, placed);
    }
    this.clapping('L');
    if (e.free > 0.01) this.waiting(smooth(e.free));
    if (e.table > 0.01) { hold.set(0, 0, 0); this.arm('L', smooth(e.table), FLAT, v1.copy(rest ?? LEFT).add(v2.set(0, this.flat, 0)), still, FLAT.shut); }
    this.gun.position.set(0, 0, 0);
  }

  // What the right hand is on. It lets go little by little of what it held, where that was, and slides from one glass to the next.
  holding(placed, which, dt) {
    const { was } = this;
    if (!placed) return was;
    if (was && which !== this.which && this.ease.reach > 0.3) this.slide = { off: was.at.clone().sub(placed.at), left: 1 };
    this.which = which;
    this.was = { ...placed, at: placed.at.clone(), turn: placed.turn.clone() };
    if (!this.slide) return placed;
    this.slide.left -= dt * SLIDE;
    if (this.slide.left <= 0) { this.slide = null; return placed; }
    return { ...placed, at: placed.at.clone().addScaledVector(this.slide.off, smooth(this.slide.left)) };
  }

  // The right hand around a glass. The elbow goes where the wrist is at ease, as far as the arm lets it.
  grasp(w, { at, turn }) {
    const { upper, l2 } = this.rest.R, wrist = v0.copy(this.held.palm).addScaledVector(GRIP.fingers, -WRIST).applyQuaternion(turn).add(at);
    const fore = v1.copy(GRIP.fingers).addScaledVector(OUT, -EASE.back).addScaledVector(Y, EASE.below).normalize().applyQuaternion(turn);
    GRIP.elbow.copy(wrist).addScaledVector(fore, -l2).sub(this.placeOf(this.bones[upper], v2)).y -= EASE.heavy;
    this.arm('R', w, GRIP, v1.copy(this.held.palm), turn, this.held.bones);
  }

  // The left arm of who drinks. The chest that tips back does not take it along.
  waiting(w) {
    const { upper, l1, l2 } = this.rest.L, hip = this.place % 3 === 1;
    this.gun.position.set(0, 0, 0);
    if (hip) this.arm('L', w, HIP, this.placeOf(this.bones.Pelvis, v1).add(v2.set(-7.4, 4.6, 0.4)), still, 0.5);
    else this.arm('L', w, HANG, this.placeOf(this.bones[upper], v1).add(v2.set(-2.6, -(l1 + l2) * 0.96 - WRIST, 1.2)), still, 0.45);
  }

  clapping(s) {
    const e = this.ease, side = s === 'R' ? 1 : -1, hold = this.gun.position.set(0, 0, 0);
    const chest = this.placeOf(this.bones.Spine2, v0);
    const { style, only, fist } = this, open = (this.apart ?? 0.6) * (style?.wide ?? 1);
    this.arm(s, smooth(e.clap), CLAP[s], v1.set(side * (0.55 + 5.6 * open) - 0.8, chest.y + 1.5 + (style?.high ?? 0) - 1.2 * open, chest.z - 10.5 + 0.8 * open), still, 0.1);
    if (e.up > 0.005 && (!only || only === s)) {
      const beat = Math.sin(this.wave * (fist ? 1.9 : 1.15) + side * (fist ? 0.2 : 1));
      this.raise(s, smooth(e.up), HIGH[s], v1.set(side * (fist ? 9.5 : 11), chest.y + 24 + this.high + (fist ? -5 + 6 * Math.abs(beat) : 1.5 * beat), chest.z - (fist ? 6 : 3)).clone(), fist || only ? 1 : 0.12);
    }
    return hold;
  }

  // An arm goes up, or comes back: the hand goes through the air in front of them, from wherever it is now. Joint by joint, as
  // arm() does between two poses that are close, both arms went out like those of a scarecrow on the way.
  raise(s, k, how, palm, shut) {
    this.gun.position.set(0, 0, 0);
    const arm = this.rest[s], bones = [arm.upper, arm.fore, arm.hand].map((n) => this.bones[n]), from = this.placeOf(bones[2], new THREE.Vector3()), elbow = this.placeOf(bones[1], new THREE.Vector3()).sub(this.placeOf(bones[0], v2)).normalize();
    const was = this.turnOf(bones[2], new THREE.Quaternion()), fingers = v3.copy(how.fingers).normalize().clone(), to = palm.clone().addScaledVector(fingers, -WRIST);
    this.hand(s, how, palm, still); // how the hand is turned there
    const aim = was.multiply(this.turnOf(bones[2], q2).invert()).slerp(still, k).clone(), at = from.lerp(to, k);
    at.z -= 7 * Math.sin(Math.PI * k);
    at.add(fingers.applyQuaternion(aim).multiplyScalar(WRIST)).applyQuaternion(q2.copy(aim).invert()); // hand() turns the point as well
    this.hand(s, { ...how, elbow: elbow.lerp(v2.copy(how.elbow).normalize(), k) }, at, aim);
    for (const [bone, closed, open] of arm.fingers) bone.quaternion.slerp(q2.copy(open).slerp(closed, shut), k);
  }

  // Person leaves its bones as a picture on the graphics card, and the shadow at the feet.
  dispose() {
    this.root.removeFromParent();
    this.mixer.stopAllAction();
    this.root.traverse((o) => { o.skeleton?.dispose(); if (o.isMesh && (o.isSkinnedMesh || o.parent === this.root)) { o.material.dispose(); if (!o.isSkinnedMesh) o.geometry.dispose(); } });
  }
}

// Where the wrist is when the hand is around the glass that stands there on the table.
const wristAt = (palm, [x, z]) => palm.clone().addScaledVector(GRIP.fingers, -WRIST).add(v0.set(x, TABLE.high + 0.1, z));
const sag = (bow) => v3.set(0, -3.2 * bow, 6 * bow); // where the hips go when one bends that much
const TOP = vec(0, 7.2, -0.6); // from the bone of the head, at rest
const SLIDE = 9;            // times a second: how fast it goes from one glass to the next
const WRIST = 3.1;           // from the wrist to the palm (players.js)
const PALM = vec(0, HOLD, 0).addScaledVector(OUT, GLASS.narrow + THICK).addScaledVector(GRIP.fingers, 0.3); // from the foot of the glass
export const RIM = vec(0, GLASS.high - 0.12, GLASS.wide - 0.05); // what the lips hold

// Where a glass is when one drinks: its rim between the lips, turned like the head, tilted by that much (rad).
export function atMouth({ mouth, turn }, tilt, out) {
  const ahead = v2.set(0, 0, -1).applyQuaternion(turn);
  out.turn.setFromAxisAngle(Y, Math.atan2(-ahead.x, -ahead.z)).multiply(q2.setFromAxisAngle(X, tilt));
  out.at.copy(mouth).sub(v2.copy(RIM).applyQuaternion(out.turn));
  return out;
}

// The empty glass goes from the lips to the top of the head, k from 0 to 1: away from the face, up around it, down on the hair.
// Straight there, it went through the nose and the eyes.
export function ontoHead(head, tilt, k, out) {
  const ahead = v2.set(0, 0, -1).applyQuaternion(head.turn).setY(0).normalize().clone(), { middle, top } = head;
  atMouth(head, tilt, out);
  const from = v0.set(0, GLASS.high / 2, 0).applyQuaternion(out.turn).add(out.at).sub(middle), x0 = from.dot(ahead), y0 = from.y, aside = from.clone().addScaledVector(ahead, -x0).setY(0);
  const to = v1.copy(top).sub(middle), x1 = to.dot(ahead), y1 = to.y + GLASS.high / 2 - 0.5;
  const away = smooth(k / 0.3), over = smooth((k - 0.1) / 0.7), down = smooth((k - 0.7) / 0.3), mix = (a, b, w) => a + (b - a) * w;
  const far = mix(mix(Math.hypot(x0, y0), AROUND_HEAD, away), Math.hypot(x1, y1), down), angle = mix(Math.atan2(y0, x0), Math.atan2(y1, x1), over);
  out.turn.setFromAxisAngle(Y, Math.atan2(-ahead.x, -ahead.z)).multiply(q2.setFromAxisAngle(X, mix(tilt, Math.PI, smooth(k / 0.85))));
  out.at.copy(middle).addScaledVector(ahead, far * Math.cos(angle)).addScaledVector(aside, 1 - over).add(v2.set(0, far * Math.sin(angle), 0)).sub(v2.set(0, GLASS.high / 2, 0).applyQuaternion(out.turn));
  return out;
}
const AROUND_HEAD = 11; // from the middle of the head to that of the glass, for it to pass the nose and the peak of a cap
