// What hides a piece of wall without touching its light: a skirting, a poster, a socket, the back of a cupboard. A sample of
// light behind it is in the dark, and would draw a dark halo around it. bake.mjs leaves such samples out, and finish.py
// gives them the light of what is beside them.
import fs from 'node:fs';
import path from 'node:path';

const SIDE = 16, OUT = 4; // of the cells where triangles are looked for; how far from the wall they may be (map units)
const key = (x, y, z) => ((Math.floor(x / SIDE) + 4096) * 8192 + Math.floor(y / SIDE) + 4096) * 512 + Math.floor(z / SIDE) + 64;
const less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The triangle [a, b, c] is ahead of p, which looks towards n, by less than OUT.
function before(p, n, [a, b, c]) {
  const e = less(b, a), f = less(c, a), h = cross(n, f), det = dot(e, h);
  if (Math.abs(det) < 1e-6) return false;
  const s = less(p, a), u = dot(s, h) / det, q = cross(s, e), v = dot(n, q) / det, d = dot(f, q) / det;
  return u >= 0 && v >= 0 && u + v <= 1 && d > 0.1 && d < OUT;
}

// triangles: [a, b, c] each, axes of the map. Tells whether one of them covers a point of a wall that looks towards n.
export function cover(triangles) {
  const cubes = new Map();
  for (const t of triangles) {
    const [lo, hi] = [Math.min, Math.max].map((most) => [0, 1, 2].map((c) => most(t[0][c], t[1][c], t[2][c])));
    for (let x = Math.floor(lo[0] / SIDE) * SIDE; x <= hi[0]; x += SIDE) for (let y = Math.floor(lo[1] / SIDE) * SIDE; y <= hi[1]; y += SIDE) for (let z = Math.floor(lo[2] / SIDE) * SIDE; z <= hi[2]; z += SIDE) {
      const k = key(x, y, z);
      if (cubes.has(k)) cubes.get(k).push(t); else cubes.set(k, [t]);
    }
  }
  return (p, n) => [...new Set([0, OUT].map((d) => key(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d)))].some((k) => cubes.get(k)?.some((t) => before(p, n, t)));
}

// Of the trims (client/render/trim.js).
export function* ofTrims({ squares }) {
  for (const { pos, idx, afar } of squares) for (let i = afar; i < idx.length; i += 3) yield [0, 1, 2].map((k) => pos.subarray(idx[i + k] * 3, idx[i + k] * 3 + 3));
}

// Of all that is drawn, in a folder written by export.mjs: what stands up like a wall, but for the smallest pieces.
export function* ofScene(folder) {
  const { meshes } = JSON.parse(fs.readFileSync(path.join(folder, 'scene.json'))), file = fs.readFileSync(path.join(folder, 'scene.bin'));
  const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  let o = 0;
  for (const m of meshes) {
    const pos = new Float32Array(data, o, m.position), idx = new Uint32Array(data, o + (m.position + m.uv + m.light + m.normal) * 4, m.index);
    o += (m.position + m.uv + m.light + m.normal + m.index) * 4;
    if (m.what === 'tree' || m.glass) continue;
    for (let i = 0; i < idx.length; i += 3) {
      const t = [0, 1, 2].map((k) => { const v = idx[i + k] * 3; return [pos[v], -pos[v + 2], pos[v + 1]]; }), n = cross(less(t[1], t[0]), less(t[2], t[0])), twice = Math.hypot(...n);
      if (twice > 4 && Math.abs(n[2]) < twice * 0.1) yield t;
    }
  }
}
