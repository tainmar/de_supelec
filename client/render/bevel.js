// Rounds the sharp edges of the map. The map is made of blocks: where two faces meet at a salient angle, each gives
// up a thin strip along the edge. The strips meet a little inside the corner, and their normals turn from one face
// to the other: the edge catches the light as a real one does.
import { FACE_INTS, FACE_FLOATS } from '/shared/mapdata.js';
import { baseTextureName, isTransparentName, isLightName, isSky } from './textures.js';

const WIDTH = { rez_white: 3, acrotere: 3, rez1_facade: 3, rez1_end: 3, facade: 3, kerb: 2 };
const widest = (name) => (name.startsWith('car_') ? 5 : WIDTH[name] ?? 1.1);
const key = (p) => `${Math.round(p[0] * 8)},${Math.round(p[1] * 8)},${Math.round(p[2] * 8)}`;

// Faces of a model -> { outer, inner: the two ends of the strips, corner by corner; normals: per edge, or null }.
// pick: which faces.
export function bevels(map, model, pick = () => true) {
  const { faceInts: I, faceFloats: F, verts, textures } = map, { firstface, numfaces } = map.models[model];
  const faces = [], edges = new Map();
  for (let fi = firstface; fi < firstface + numfaces; fi++) {
    const o = fi * FACE_INTS, name = textures[I[o + 2]].name;
    if (isSky(name) || baseTextureName(name) === 'tnnl_flr1' /* cut in facets, sharp on purpose */ || isTransparentName(name) || isLightName(name)) continue;
    const pts = Array.from({ length: I[o + 1] }, (_, k) => [0, 1, 2].map((c) => verts[(I[o] + k) * 3 + c])), len = pts.length;
    if (!pick(baseTextureName(name), pts)) continue;
    const n = [0, 1, 2].map((c) => F[fi * FACE_FLOATS + c]);
    // inward direction of each edge, in the plane of the face
    const mid = [0, 1, 2].map((c) => pts.reduce((t, p) => t + p[c], 0) / len);
    let thin = Infinity;
    const sides = pts.map((p, k) => {
      const q = pts[(k + 1) % len], e = q.map((v, c) => v - p[c]), l = Math.hypot(...e) || 1;
      let d = [(n[1] * e[2] - n[2] * e[1]) / l, (n[2] * e[0] - n[0] * e[2]) / l, (n[0] * e[1] - n[1] * e[0]) / l];
      if (d.reduce((t, v, c) => t + v * (mid[c] - p[c]), 0) < 0) d = d.map((v) => -v);
      thin = Math.min(thin, Math.max(...pts.map((v) => d.reduce((t, x, c) => t + x * (v[c] - p[c]), 0))));
      return d;
    });
    const f = { fi, pts, n, mid, sides, keys: pts.map(key), room: Math.min(widest(baseTextureName(name)), thin * 0.18), width: new Float32Array(len), normals: Array(len).fill(null) };
    faces.push(f);
    f.keys.forEach((a, k) => {
      const b = f.keys[(k + 1) % len], id = a < b ? a + '|' + b : b + '|' + a;
      if (!edges.has(id)) edges.set(id, []);
      edges.get(id).push([f, k]);
    });
  }
  const corners = new Map(); // corner -> normals of the faces that recede there, and by how much
  for (const both of edges.values()) {
    if (both.length !== 2) continue;
    const [[A, i], [B, j]] = both, dot = A.n[0] * B.n[0] + A.n[1] * B.n[1] + A.n[2] * B.n[2];
    if (dot > 0.93 || dot < -0.5) continue;
    if (A.n.reduce((t, v, c) => t + v * (B.mid[c] - A.pts[i][c]), 0) > -0.01) continue; // an inner corner
    const w = Math.min(A.room, B.room);
    if (w < 0.2) continue;
    const l = Math.sqrt(2 + 2 * dot), m = A.n.map((v, c) => (v + B.n[c]) / l);
    A.width[i] = B.width[j] = w; A.normals[i] = B.normals[j] = m;
    for (const k of [A.keys[i], A.keys[(i + 1) % A.keys.length]]) {
      let c = corners.get(k);
      if (!c) corners.set(k, c = { w, ns: [] });
      c.w = Math.min(c.w, w);
      for (const n of [A.n, B.n]) if (!c.ns.some((q) => q[0] * n[0] + q[1] * n[1] + q[2] * n[2] > 0.99)) c.ns.push(n);
    }
  }
  const out = new Map();
  for (const f of faces) {
    const len = f.pts.length, touched = f.keys.map((k) => corners.get(k));
    if (!touched.some(Boolean)) continue;
    const outer = f.pts.map((p, k) => (touched[k] ? p.map((v, c) => v - touched[k].ns.reduce((t, n) => t + n[c], 0) * 0.29 * touched[k].w) : p));
    const inner = f.pts.map((p, k) => {
      const a = f.sides[(k + len - 1) % len], b = f.sides[k], wa = f.width[(k + len - 1) % len], wb = f.width[k];
      if (!wa && !wb) return p;
      const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], det = 1 - d * d;
      if (det < 0.02) return p.map((v, c) => v + (wa > wb ? a[c] * wa : b[c] * wb)); // point in the middle of an edge
      const x = (wa - wb * d) / det, y = (wb - wa * d) / det;
      return p.map((v, c) => v + a[c] * x + b[c] * y);
    });
    out.set(f.fi, { outer, inner, normals: f.normals });
  }
  return out;
}
