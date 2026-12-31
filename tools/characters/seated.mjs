// What people do on a chair and the library lacks: writing, typing, eating, dozing on the desk... Each is a seated clip
// of the library whose back, head and arms are moved: the hands are brought to a place, the elbows follow.
// Centimetres, from the floor under the hips: x to their left, y up, z ahead. A desk is 73.7 high and begins DESK ahead.
import * as THREE from 'three';

export const DESK = 25;
const TOP = 73.7, FLAT = TOP + 3.6; // the wrist of a hand laid on the desk
const DEG = Math.PI / 180, RATE = 12;
const v = (x, y, z) => new THREE.Vector3(x, y, z), q = () => new THREE.Quaternion();
const wave = (t, seconds, at = 0) => Math.sin((t / seconds + at) * Math.PI * 2);
const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const during = (t, from, to, ease = 0.6) => smooth(from - ease, from, t) * (1 - smooth(to, to + ease, t));
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);

// The directions of a hand: where its fingers point, and where its palm looks.
const DOWN = [0, -1, 0];

// base: the clip of the library to start from (only its pose at the time still, when given), seconds: the length. at(t): what is changed at that time. lean, side, twist: of the
// back, in degrees, forward, to their left, and turned to their left; head: [down, turned to the left, tilted to the left];
// L, R: [place of the wrist, fingers, palm, elbow]; curl: how closed the fingers are, 0 to 1.
export const SEATED = {
  write: { base: 'm_sit_table_idle_neutral_01', seconds: 15, curl: { R: 0.55, L: 0.12 }, at: (t) => {
    const up = during(t, 9.2, 11.6), line = (t % 3.4) / 3.4, x = line < 0.88 ? line / 0.88 : 1 - (line - 0.88) / 0.12, pen = 1 - up;
    return { lean: 15 - up * 6, side: 3, twist: 5, head: [24 - up * 30, 6 * (1 - up) - 4 * (x - 0.5) * pen, 5],
      R: [[-15 + (x - 0.5) * 9 * pen, FLAT - 0.4 + Math.abs(wave(t, 0.42)) * 0.7 * pen, 41 + wave(t, 0.31) * 0.6 * pen], [0.45, -0.35, 1], [0.75, -0.6, -0.2]],
      L: [[17, FLAT - 0.6, 41], [-0.85, -0.05, 0.55], DOWN] };
  } },
  type: { base: 'm_sit_table_idle_neutral_01', seconds: 14, curl: { R: 0.3, L: 0.3 }, at: (t) => {
    const stop = during(t, 6.2, 8.4), go = 1 - stop, tap = (s, at) => Math.max(0, wave(t, s, at)) * 1.3 * go;
    return { lean: 9 + wave(t, 11), head: [17 - stop * 9, wave(t, 6.3) * 4, 0],
      R: [[-9 + wave(t, 1.9) * 1.6 * go, FLAT + 1.6 + tap(0.37, 0) + tap(0.53, 0.3), 38], [0.12, -0.12, 1], DOWN],
      L: [[9 + wave(t, 2.3) * 1.4 * go, FLAT + 1.6 + tap(0.43, 0.5) + tap(0.31, 0.1), 38], [-0.12, -0.12, 1], DOWN] };
  } },
  // hands under the edge of the desk, so as not to be seen by the teacher
  under: { base: 'm_sit_chair_idle_neutral_01', seconds: 12, curl: { R: 0.6, L: 0.6 }, at: (t) => ({
    lean: 6, head: [36 - during(t, 7, 8.6, 0.4) * 34, during(t, 7, 8.6, 0.4) * 14, 0],
    R: [[-6, 68 + wave(t, 0.9) * 0.3, 19], [0.45, 0.25, 1], [0.6, 0.75, -0.3]],
    L: [[6, 68, 19 + wave(t, 1.3) * 0.3], [-0.45, 0.25, 1], [-0.6, 0.75, -0.3]] }) },
  // the head on the arms
  doze: { base: 'm_sit_table_idle_neutral_01', still: 3, seconds: 9, curl: { R: 0.25, L: 0.25 }, at: (t) => {
    const breath = wave(t, 4.5);
    return { lean: 64 + breath * 0.9, bend: [0.42, 0.34, 0.24], head: [26, 30, 40],
      R: [[13, FLAT, 52], [1, 0, 0.15], DOWN, [-1, -0.35, 0.1]], L: [[-12, FLAT + 5, 47], [-1, -0.05, 0.25], DOWN, [1, -0.35, 0.1]] };
  } },
  // the back against the chair, the arms crossed
  back: { base: 'm_sit_chair_idle_neutral_01', seconds: 14, curl: { R: 0.35, L: 0.35 }, at: (t) => ({
    lean: -7 + wave(t, 4.3) * 0.5, side: 2, head: [2 + during(t, 8, 10.5) * 8, 8 * wave(t, 13), 4],
    R: [[7, 91, 15], [1, 0.25, -0.35], [-0.35, -0.2, -1], [-0.8, -0.7, 0.1]], L: [[-7, 86, 19], [-1, 0.1, -0.45], [0.45, -0.1, -1], [0.8, -0.7, 0.1]] }) },
  // turned to the neighbour on their left, an elbow on the desk
  aside: { base: 'm_sit_table_idle_neutral_02', seconds: 14, curl: { R: 0.3, L: 0.2 }, at: (t) => {
    const point = Math.max(during(t, 2, 3.4, 0.4), during(t, 7.5, 9.6, 0.5)), nod = during(t, 5, 6, 0.3) * Math.abs(wave(t, 1)) * 8;
    return { lean: 9, twist: 24, head: [4 + nod, 34, -5],
      R: [mix([-2, FLAT, 41], [6, 90 + wave(t, 0.8) * 2, 40], point), mix([0.75, 0, 0.7], [0.8, 0.5, 0.5], point), mix(DOWN, [0.3, 0.2, -1], point)],
      L: [[24, FLAT, 36], [-0.55, 0, 0.8], DOWN] };
  } },
  eat: { base: 'm_sit_table_idle_neutral_01', seconds: 13, curl: { R: 0.6, L: 0.45 }, at: (t) => {
    const bite = Math.max(during(t, 2.2, 2.7, 0.7), during(t, 6.4, 6.9, 0.7), during(t, 10.8, 11.3, 0.7)), cut = (1 - bite) * wave(t, 0.7);
    return { lean: 13 + bite * 4, head: [24 - bite * 12, 0, 0],
      R: [mix([-12 + cut, FLAT + 2, 36 + cut * 1.4], [-9, 101, 33], bite), mix([0.4, -0.35, 1], [0.75, 0.45, -0.1], bite), mix([0.7, -0.7, -0.2], [0.2, -0.4, -1], bite)],
      L: [[15, FLAT + 1, 36], [-0.45, -0.25, 1], [-0.7, -0.7, 0]] };
  } },
  read: { base: 'm_sit_table_idle_neutral_01', seconds: 14, curl: { R: 0.15, L: 0.15 }, at: (t) => {
    const page = during(t, 10.4, 11, 0.5);
    return { lean: 17, side: -3, head: [29 + wave(t, 7) * 3, 5 * wave(t, 3.7), -4],
      R: [mix([-17, FLAT, 38], [2, FLAT + 5, 43], page), mix([0.75, 0, 0.7], [0.4, 0.1, 0.9], page), DOWN], L: [[15, FLAT, 40], [-0.8, 0, 0.6], DOWN] };
  } },
};

// clip: of the library, already sampled. scene: the bare skeleton, at rest.
export function seated(name, { seconds, still, curl, at }, clip, scene) {
  const bones = {}, resting = new Map();
  scene.traverse((o) => { if (o.name.startsWith('Bip01')) { bones[o.name.replace('Bip01_', '')] = o; resting.set(o, [o.position.clone(), o.quaternion.clone()]); } });
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clip).setLoop(THREE.LoopPingPong, Infinity).play();
  const place = (b) => b.getWorldPosition(v()), turnOf = (b) => b.getWorldQuaternion(q());
  const setTurn = (b, to) => { b.quaternion.copy(turnOf(b.parent).invert().multiply(to)); b.updateMatrixWorld(true); };
  const turn = (b, by) => setTurn(b, by.multiply(turnOf(b)));
  const euler = (x, y, z) => q().setFromEuler(new THREE.Euler(x * DEG, y * DEG, z * DEG, 'YXZ'));
  const axes = (fingers, palm) => { const f = fingers.clone().normalize(), p = palm.clone().addScaledVector(f, -palm.dot(f)).normalize(); return q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, p, v().crossVectors(f, p))); };

  const reach = (s, [to, fingers, palm, elbow]) => {
    const [upper, fore, hand] = ['UpperArm', 'Forearm', 'Hand'].map((n) => bones[`${s}_${n}`]), out = s === 'L' ? 1 : -1;
    const a = place(upper), b = place(fore), c = place(hand), l1 = a.distanceTo(b), l2 = b.distanceTo(c);
    const way = v(...to).sub(a), d = Math.min(l1 + l2 - 0.3, way.length());
    way.normalize();
    const pole = elbow ? v(...elbow) : v(out * 0.55, -1, -0.25);
    pole.addScaledVector(way, -pole.dot(way)).normalize();
    const cos = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
    const bend = a.clone().addScaledVector(way, l1 * cos).addScaledVector(pole, l1 * Math.sqrt(1 - cos * cos)), end = a.clone().addScaledVector(way, d);
    turn(upper, q().setFromUnitVectors(b.sub(a).normalize(), bend.clone().sub(a).normalize()));
    const along = end.clone().sub(bend).normalize();
    turn(fore, q().setFromUnitVectors(place(hand).sub(place(fore)).normalize(), along));
    const now = () => { const w = place(hand), f = place(bones[`${s}_Finger2`]).sub(w), thumb = place(bones[`${s}_Finger0`]).sub(w); return axes(f, v().crossVectors(f, thumb).multiplyScalar(out)); };
    const want = axes(v(...fingers), v(...palm)), by = want.clone().multiply(now().invert());
    let twist = 2 * Math.atan2(v(by.x, by.y, by.z).dot(along), by.w); // half of it for the forearm
    if (twist > Math.PI) twist -= 2 * Math.PI; else if (twist < -Math.PI) twist += 2 * Math.PI;
    turn(fore, q().setFromAxisAngle(along, twist * 0.5));
    turn(hand, want.clone().multiply(now().invert()));
  };

  const n = seconds * RATE, times = [], moves = new Map(clip.tracks.map((t) => [t.name.split('.')[0], []])), hips = [];
  for (let i = 0; i <= n; i++) {
    const t = i / RATE;
    for (const [b, [p, r]] of resting) { b.position.copy(p); b.quaternion.copy(r); }
    mixer.setTime(still === undefined ? t : still + t * 0.01); scene.updateMatrixWorld(true);
    const { lean = 0, side = 0, twist = 0, head = [0, 0, 0], bend = [0.3, 0.35, 0.35], L, R } = at(t);
    ['Spine', 'Spine1', 'Spine2'].forEach((b, k) => turn(bones[b], euler(lean * bend[k], twist * bend[k], -side * bend[k])));
    // the head keeps looking where it did, whatever the back does, but for what is asked
    for (const [b, k] of [['Neck', 0.45], ['Head', 0.55]]) turn(bones[b], euler((head[0] - lean * 0.45) * k, (head[1] - twist * 0.4) * k, -head[2] * k));
    if (L) reach('L', L);
    if (R) reach('R', R);
    times.push(t);
    for (const [b, list] of moves) { const o = b === 'Bip01' ? bones.Bip01 : bones[b.replace('Bip01_', '')]; list.push(o.quaternion.clone()); }
    hips.push(...bones.Bip01.position.toArray());
  }
  const tracks = [...moves].map(([b, list]) => {
    for (let i = 1; i < list.length; i++) if (list[i].dot(list[i - 1]) < 0) list[i].set(-list[i].x, -list[i].y, -list[i].z, -list[i].w);
    return new THREE.QuaternionKeyframeTrack(b + '.quaternion', times, list.flatMap((x) => x.toArray()));
  });
  tracks.push(new THREE.VectorKeyframeTrack('Bip01.position', times, hips));
  for (const s of ['L', 'R']) if (curl?.[s]) for (let k = 0; k <= 4; k++) for (const end of ['', '1']) {
    const b = bones[`${s}_Finger${k}${end}`], by = (k ? 1.45 : 0.8) * curl[s] * (end ? 1.15 : 1), axis = k || end ? v(0, 0, 1) : v(0, s === 'L' ? 1 : -1, 0.3).normalize(); // the thumb closes sideways
    if (b) tracks.push(new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', [0], resting.get(b)[1].clone().multiply(q().setFromAxisAngle(axis, by)).toArray()));
  }
  mixer.uncacheRoot(scene);
  for (const [b, [p, r]] of resting) { b.position.copy(p); b.quaternion.copy(r); }
  return new THREE.AnimationClip(name, seconds, tracks);
}
