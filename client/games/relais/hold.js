// How the hands of a body touch things, read on its own skin: no two hands are as thick, and a finger that is posed
// by its bones alone goes through the glass. The space of the glass: origin at its foot, y up.
import * as THREE from '/vendor/three.module.js';

const FLESH = 0.07;                            // what gives way where the hand presses on the glass, in units
const STEP = 0.04, SHUT = 1.35, SWING = 1.5;   // how finely a finger is closed, how far; how far the thumb can move aside (rad)
const known = new Map(), still = new THREE.Quaternion();
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), v0 = new THREE.Vector3();

// Closes something from 0 until it touches: the last step where `free` is still true.
export function closing(free, most = SHUT, step = STEP) {
  let s = 0;
  while (s + step <= most && free(s + step)) s += step;
  return s;
}

// body: a Person whose bones are at rest. how: { fingers, thumb, elbow } of the hand, palm: where it is in the space of the glass,
// out: from the axis of the glass to the palm. Gives { palm, bones: Map bone → how it turns }.
export function holdOf(body, glass, how, palm, out) {
  const { mesh, inner } = body, arm = body.rest.R, name = `${mesh.geometry.uuid} ${inner.scale.x.toFixed(3)}`; // who is tall has larger hands
  if (!known.has(name)) known.set(name, close(body, glass, how, palm, out));
  const { off, turns } = known.get(name);
  return { palm: palm.clone().addScaledVector(out, off), bones: new Map(arm.fingers.map(([bone]) => [bone, turns.get(bone.name)])) };
}

// The points of the skin, by the bone that moves them most.
function skinOf(mesh) {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes, skin = new Map();
  for (let i = 0; i < position.count; i++) {
    let m = 0;
    for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, m)) m = k;
    const bone = mesh.skeleton.bones[skinIndex.getComponent(i, m)];
    if (skin.has(bone)) skin.get(bone).push(i); else skin.set(bone, [i]);
  }
  return skin;
}

// How high the left palm is over what the hand lies flat on, for its skin to touch it. how: as above, shut: how far the fingers are closed.
export function flatOf(body, how, shut) {
  const { mesh, root, inner, bones, gun } = body, arm = body.rest.L, name = `flat ${mesh.geometry.uuid} ${inner.scale.x.toFixed(3)}`;
  if (known.has(name)) return known.get(name);
  const moved = [arm.upper, arm.fore, arm.hand].map((n) => bones[n]).concat(arm.fingers.map(([bone]) => bone)), was = moved.map((bone) => bone.quaternion.clone());
  const at = body.placeOf(bones[arm.upper], new THREE.Vector3()).add(v0.set(-2, -12, -8));
  gun.position.set(0, 0, 0);
  for (const [bone, closed, open] of arm.fingers) bone.quaternion.copy(open).slerp(closed, shut);
  body.hand('L', how, at.clone(), still);
  root.updateMatrixWorld(true);
  const { position } = mesh.geometry.attributes, skin = skinOf(mesh);
  let low = Infinity;
  for (const bone of [bones[arm.hand], ...arm.fingers.map(([b]) => b)]) for (const i of skin.get(bone) ?? []) low = Math.min(low, root.worldToLocal(mesh.localToWorld(mesh.applyBoneTransform(i, v0.fromBufferAttribute(position, i)))).y);
  moved.forEach((bone, k) => bone.quaternion.copy(was[k]));
  known.set(name, at.y - low - FLESH);
  return known.get(name);
}

function close(body, glass, how, palm, out) {
  const { mesh, root, bones, gun } = body, arm = body.rest.R, upper = bones[arm.upper], was = [arm.upper, arm.fore, arm.hand].map((n) => [bones[n], bones[n].quaternion.clone()]);
  const at = gun.position.copy(body.placeOf(upper, v0)).add(v0.set(-4, -6, -9)).clone(); // near enough for the arm to reach it
  body.hand('R', { ...how, elbow: new THREE.Vector3(1, -1, 0) }, palm.clone(), still);
  root.updateMatrixWorld(true);
  const { position } = mesh.geometry.attributes, skin = skinOf(mesh);
  // how far the skin of these bones is from the glass; less than 0 in it
  const off = (...of) => {
    let least = 9;
    for (const bone of of) for (const i of skin.get(bone) ?? []) {
      root.worldToLocal(mesh.localToWorld(mesh.applyBoneTransform(i, v0.fromBufferAttribute(position, i)))).sub(at);
      if (v0.y > -0.1 && v0.y < glass.high + 0.1) least = Math.min(least, Math.hypot(v0.x, v0.z) - glass.narrow - (glass.wide - glass.narrow) * (v0.y / glass.high));
    }
    return least;
  };
  let moved = 0;
  for (let k = 0; k < 4; k++) { const d = off(bones[arm.hand]) + FLESH * 2; at.addScaledVector(out, d); moved -= d; }
  const turns = new Map();
  for (let k = 0; k < arm.fingers.length; k += 2) {
    const [a, aShut, aOpen] = arm.fingers[k], [b, bShut, bOpen] = arm.fingers[k + 1] ?? [];
    if (!b) continue;
    const bend = (s, t) => { a.quaternion.copy(aOpen).slerp(aShut, s); b.quaternion.copy(bOpen).slerp(bShut, t); a.updateMatrixWorld(true); };
    const clear = (...of) => off(...of) > -FLESH;
    if (/Finger0$/.test(a.name)) { // the thumb moves aside first, around the way the fingers point, then closes
      const aside = (w) => { bend(0, 0); body.setTurn(a, q0.setFromAxisAngle(how.fingers, w).multiply(body.turnOf(a, q1)).clone()); a.updateMatrixWorld(true); };
      let best = 0, room = -Infinity;
      for (const way of [1, -1]) for (let w = 0; w <= SWING; w += STEP) { aside(way * w); const r = Math.min(0, off(a, b) + FLESH); if (r > room + 0.01 || (r > room - 0.001 && w < Math.abs(best))) { room = r; best = way * w; } }
      aside(best);
      const t = closing((t) => { b.quaternion.copy(bOpen).slerp(bShut, t); a.updateMatrixWorld(true); return clear(b); }, 2);
      b.quaternion.copy(bOpen).slerp(bShut, t);
    } else {
      const s = closing((s) => { bend(s, s); return clear(a, b); });     // all of it, until it touches
      const t = s + closing((t) => { bend(s, s + t); return clear(b); }); // then what can still close
      bend(s, t);
    }
    turns.set(a.name, a.quaternion.clone()); turns.set(b.name, b.quaternion.clone());
    a.quaternion.copy(aOpen); b.quaternion.copy(bOpen);
  }
  for (const [bone, q] of was) bone.quaternion.copy(q);
  gun.position.set(0, 0, 0);
  return { off: moved, turns };
}
