// The map cuts a wall into many faces. At the edge of one, samples of light lie a little further, on the next one: they are
// measured there, as those of the next one are, and the light goes on from one to the other.
const SIDE = 64; // of the cells where faces are looked for, in map units

// list: indices of faces. goesOn(p, n, fi): whether a point of the plane of the face fi, that looks towards n, lies on another one.
export function walls({ faceInts: I, faceFloats: F, verts }, { FACE_INTS, FACE_FLOATS }, list) {
  const cells = new Map(), key = (x, y, z) => ((x + 4096) * 8192 + y + 4096) * 256 + z + 64;
  for (const fi of list) {
    const from = I[fi * FACE_INTS] * 3, V = verts.subarray(from, from + I[fi * FACE_INTS + 1] * 3), n = F.subarray(fi * FACE_FLOATS, fi * FACE_FLOATS + 3), face = { fi, n, V, turn: 0 };
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < V.length; i++) { lo[i % 3] = Math.min(lo[i % 3], V[i]); hi[i % 3] = Math.max(hi[i % 3], V[i]); }
    for (let i = 3; i + 3 < V.length; i += 3) face.turn += across(V, 0, i, V[i + 3], V[i + 4], V[i + 5], n);
    const [a, b] = [lo, hi].map((c, k) => c.map((v) => Math.floor((v + (k ? 1 : -1)) / SIDE)));
    for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) {
      const k = key(x, y, z);
      if (cells.has(k)) cells.get(k).push(face); else cells.set(k, [face]);
    }
  }
  return (p, n, fi) => (cells.get(key(...p.map((c) => Math.floor(c / SIDE)))) ?? []).some((face) => {
    const { n: m, V, turn } = face;
    if (face.fi === fi || m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0.9999 || Math.abs((p[0] - V[0]) * m[0] + (p[1] - V[1]) * m[1] + (p[2] - V[2]) * m[2]) > 0.1) return false;
    for (let i = 0; i < V.length; i += 3) {
      const j = (i + 3) % V.length, long = Math.hypot(V[j] - V[i], V[j + 1] - V[i + 1], V[j + 2] - V[i + 2]);
      if (long > 0.01 && across(V, i, j, ...p, m) * Math.sign(turn) < -0.05 * long) return false;
    }
    return true;
  });
}

// On which side of the line from the corner i to the corner j a point is, seen from n: its distance, times the length of the side.
function across(V, i, j, x, y, z, n) {
  const a = V[j] - V[i], b = V[j + 1] - V[i + 1], c = V[j + 2] - V[i + 2], d = x - V[i], e = y - V[i + 1], f = z - V[i + 2];
  return (b * f - c * e) * n[0] + (c * d - a * f) * n[1] + (a * e - b * d) * n[2];
}
