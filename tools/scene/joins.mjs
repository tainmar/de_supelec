// Where two faces of the same wall touch: which sample of light of one lies beside which of the other. finish.py makes them
// agree there: each face is cleaned alone, and the wall would show how the map cuts it.
import fs from 'node:fs';
import path from 'node:path';

const SIDE = 20; // of the cells where samples are looked for, in map units: more than between two of them

// faces, WIDTH: fine-layout.js. pixels, corners: see bake.mjs. clear(p, q): whether nothing stands between two points.
// Pairs of pixels, one after the other: each sample at the edge of a face, and the nearest one of another face.
export function joins({ faces, WIDTH, height }, pixels, corners, clear) {
  const owner = new Int32Array(WIDTH * height).fill(-1), list = [...faces.values()];
  list.forEach(({ x, y, w, h }, i) => { for (let j = y; j < y + h; j++) owner.fill(i, j * WIDTH + x, j * WIDTH + x + w); });
  const lit = new Uint8Array(WIDTH * height);
  for (const p of pixels) if (p < lit.length) lit[p] = 1;
  const same = (p, q) => owner[q] === owner[p] && lit[q], last = (p) => !(same(p, p - 1) && same(p, p + 1) && same(p, p - WIDTH) && same(p, p + WIDTH)), edge = [], cells = new Map();
  const near = (p) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = p + j * WIDTH + i; if (owner[q] === owner[p] && lit[q] && last(q)) return true; } return false; }; // those of one face go over the edge of the other
  const at = new Float32Array(pixels.length * 3), look = new Float32Array(pixels.length * 3), key = (x, y, z) => ((x + 2048) * 4096 + y + 2048) * 256 + z + 64;
  for (let i = 0; i < pixels.length; i++) {
    const p = pixels[i];
    if (p >= lit.length || !near(p)) continue;
    const c = i * 12, e = [0, 1, 2].map((a) => corners[c + 3 + a] - corners[c + a]), f = [0, 1, 2].map((a) => corners[c + 9 + a] - corners[c + a]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n);
    if (!l) continue;
    for (let a = 0; a < 3; a++) { at[i * 3 + a] = (corners[c + a] + corners[c + 3 + a] + corners[c + 6 + a] + corners[c + 9 + a]) / 4; look[i * 3 + a] = n[a] / l; }
    if (last(p)) edge.push(i);
    const k = key(...[0, 1, 2].map((a) => Math.floor(at[i * 3 + a] / SIDE)));
    if (cells.has(k)) cells.get(k).push(i); else cells.set(k, [i]);
  }
  const out = [], luxel = (i) => { const c = i * 12; return Math.max(Math.hypot(...[0, 1, 2].map((a) => corners[c + 3 + a] - corners[c + a])), Math.hypot(...[0, 1, 2].map((a) => corners[c + 9 + a] - corners[c + a]))); };
  for (const i of edge) {
    const o = i * 3, me = owner[pixels[i]], cell = [0, 1, 2].map((a) => Math.floor(at[o + a] / SIDE));
    let best = -1, least = SIDE;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const j of cells.get(key(cell[0] + x, cell[1] + y, cell[2] + z)) ?? []) {
      const q = j * 3;
      if (owner[pixels[j]] === me || look[o] * look[q] + look[o + 1] * look[q + 1] + look[o + 2] * look[q + 2] < 0.999) continue;
      const d = [at[q] - at[o], at[q + 1] - at[o + 1], at[q + 2] - at[o + 2]], far = Math.hypot(...d);
      if (far < least && Math.abs(d[0] * look[o] + d[1] * look[o + 1] + d[2] * look[o + 2]) < 0.3) { best = j; least = far; }
    }
    if (best < 0 || least > Math.max((luxel(i) + luxel(best)) * 0.8, 2)) continue; // at the very edge, they are tiny
    const off = (k) => [0, 1, 2].map((a) => at[k * 3 + a] + look[k * 3 + a]);
    if (clear(off(i), off(best))) out.push(pixels[i], pixels[best]);
  }
  return Uint32Array.from(out);
}

// Of samples already written in a folder by bake.mjs.
export function writeJoins(folder, layout, world) {
  const read = (name, Kind) => { const b = fs.readFileSync(path.join(folder, name)); return new Kind(b.buffer, b.byteOffset, b.byteLength / 4); };
  const clear = (p, q) => { const t = world.trace(p, q, null); return !t.startsolid && t.fraction === 1; };
  const pairs = joins(layout, read('pixels.bin', Uint32Array), read('corners.bin', Float32Array), clear);
  fs.writeFileSync(path.join(folder, 'joins.bin'), Buffer.from(pairs.buffer));
  return pairs.length / 2;
}
