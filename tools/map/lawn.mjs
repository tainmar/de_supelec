// Where the floor of a map is grass.
import { FACE_INTS, FACE_FLOATS } from '../../shared/mapdata.js';

const CELL = 128, key = (x, y) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL);

// Gives a function: whether the floor closest to this height, at this point, is grass.
export function lawn(map) {
  const { faceInts: I, faceFloats: F, verts, textures } = map, world = map.models[0], cells = new Map();
  for (let fi = world.firstface; fi < world.firstface + world.numfaces; fi++) {
    const io = fi * FACE_INTS, fo = fi * FACE_FLOATS;
    if (F[fo + 2] < 0.7) continue;
    const pts = Array.from({ length: I[io + 1] }, (_, k) => verts.slice((I[io] + k) * 3, (I[io] + k) * 3 + 3));
    const face = { pts, n: F.slice(fo, fo + 3), grass: textures[I[io + 2]].name.toLowerCase() === 'grass' };
    const [x0, x1, y0, y1] = [0, 1].flatMap((c) => [Math.min(...pts.map((p) => p[c])), Math.max(...pts.map((p) => p[c]))]);
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let y = Math.floor(y0 / CELL); y <= Math.floor(y1 / CELL); y++) {
      const k = x + ',' + y;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(face);
    }
  }
  return (x, y, z) => {
    let best = null, least = 24;
    for (const f of cells.get(key(x, y)) ?? []) {
      const { pts, n } = f, off = Math.abs(pts[0][2] - (n[0] * (x - pts[0][0]) + n[1] * (y - pts[0][1])) / n[2] - z);
      if (off >= least) continue;
      const side = pts.map((p, k) => { const q = pts[(k + 1) % pts.length]; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]); });
      if (side.every((s) => s > -0.05) || side.every((s) => s < 0.05)) { best = f; least = off; }
    }
    return !!best?.grass;
  };
}

// The same for a small group that sits in a ring: grass under it and all around.
export const amid = (grass, [x, y, z], reach = 72) => grass(x, y, z) && [0, 1, 2, 3, 4, 5, 6, 7].every((k) => grass(x + Math.cos(k * Math.PI / 4) * reach, y + Math.sin(k * Math.PI / 4) * reach, z));
