// Where the lips of a body are, read on its own mesh: no two of them have the mouth at the same place, and a glass that is an
// inch too high is in the nose. Offsets from the bone of the head, at rest, facing -z, y up.
import * as THREE from '/vendor/three.module.js';

const ABOUT = { nose: [2.45, -5.4], lips: [1, -4.7] }; // [y, z] for a face that cannot be read
const STEP = 0.1, known = new Map();

// points: [x, y, z] of the skin of the head. Down the middle of the face, from the tip of the nose: in under the nose, out at
// the upper lip, in where the lips meet, out at the lower lip.
export function read(points) {
  const front = new Map();
  for (const [x, y, z] of points) { const k = Math.round(y / STEP); if (Math.abs(x) < 0.3 && y > -0.6 && y < 4 && !(front.get(k) <= z)) front.set(k, z); }
  const line = [...front].sort((a, b) => b[0] - a[0]).map(([k, z]) => [k * STEP, z]);
  const nose = line.reduce((best, p) => (p[0] > 1.8 && p[0] < 3.4 && p[1] < best[1] ? p : best), [0, Infinity]);
  if (nose[1] === Infinity) return ABOUT;
  const mouth = line.filter(([y]) => y < nose[0] - 0.95 && y > nose[0] - 2.05); // both lips, whatever the face
  if (mouth.length < 3) return ABOUT;
  const upper = mouth.reduce((a, b) => (b[1] < a[1] && b[0] > nose[0] - 1.35 ? b : a)), under = mouth.filter(([y]) => y < upper[0] - 0.15);
  if (!under.length) return ABOUT;
  const lower = under.reduce((a, b) => (b[1] < a[1] - 0.005 ? b : a));
  return { nose, lips: [(upper[0] + lower[0]) / 2, Math.max(upper[1], lower[1])] };
}

// body: a Person whose bones are at rest. What is read is kept for the next one who wears that body.
export function faceOf(body) {
  const { mesh, inner, root } = body, name = mesh.geometry.uuid, { scale } = inner;
  if (!known.has(name)) {
    root.updateMatrixWorld(true);
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes, bone = mesh.skeleton.bones.indexOf(body.bones.Head), points = [], v = new THREE.Vector3(), head = body.placeOf(body.bones.Head, new THREE.Vector3());
    for (let i = 0; i < position.count; i++) {
      let share = 0;
      for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === bone) share += skinWeight.getComponent(i, k);
      if (share < 0.5) continue;
      root.worldToLocal(mesh.localToWorld(mesh.applyBoneTransform(i, v.fromBufferAttribute(position, i)))).sub(head);
      points.push([v.x / scale.x, v.y / scale.y, v.z / scale.z]);
    }
    known.set(name, read(points.map(([x, y, z]) => [x / 2.54, y / 2.54, z / 2.54])));
  }
  const at = ([y, z]) => new THREE.Vector3(0, y * 2.54 * scale.y, z * 2.54 * scale.z), { nose, lips } = known.get(name);
  return { nose: at(nose), lips: at(lips) };
}
