// What can be seen of a campus from where the player is, computed ahead by tools/map/sight.mjs: rooms behind a wall are
// not drawn at all. Space is cut in boxes; for each one where eyes can be, a list of bits says which others are seen.
// Map units.
import { FACE_INTS } from '/shared/mapdata.js';
import { areaOf } from './area.js';

const LAYERS = 7; // the last one has no top

// Where they are, and the number of each one that holds a piece of wall or floor: -1 in the others, which are not looked at.
export function boxesOf(map) {
  const { faceInts: I, verts, textures, models } = map, { firstface, numfaces } = models[0], { size, floor } = areaOf(map).sight, faces = [], low = [Infinity, Infinity, Infinity], high = low.map((v) => -v);
  for (let f = firstface * FACE_INTS; f < (firstface + numfaces) * FACE_INTS; f += FACE_INTS) {
    if (textures[I[f + 2]].name === 'sky') continue;
    const lo = [Infinity, Infinity, Infinity], hi = lo.map((v) => -v);
    for (let v = I[f] * 3; v < (I[f] + I[f + 1]) * 3; v++) { const k = v % 3; low[k] = Math.min(low[k], lo[k] = Math.min(lo[k], verts[v])); high[k] = Math.max(high[k], hi[k] = Math.max(hi[k], verts[v])); }
    faces.push([lo, hi]);
  }
  const from = [Math.floor(low[0] / size[0]) * size[0] - size[0], Math.floor(low[1] / size[1]) * size[1] - size[1], floor - size[2]], n = [0, 1].map((k) => Math.ceil((high[k] - from[k]) / size[k]) + 1).concat(LAYERS);
  const boxes = { from, size, n, number: new Int32Array(n[0] * n[1] * n[2]).fill(-1), count: 0 };
  for (const [lo, hi] of faces) for (const k of touched(boxes, lo, hi)) boxes.number[k] = 0;
  boxes.number.forEach((v, k) => { if (!v) boxes.number[k] = boxes.count++; });
  return boxes;
}
const place = ({ from, size, n }, v, k) => Math.min(n[k] - 1, Math.max(0, Math.floor((v - from[k]) / size[k])));
// The boxes that a volume touches.
function touched(boxes, lo, hi) {
  const [i0, j0, h0] = lo.map((v, k) => place(boxes, v - 1, k)), [i1, j1, h1] = hi.map((v, k) => place(boxes, v + 1, k)), { n } = boxes, list = [];
  for (let h = h0; h <= h1; h++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) list.push(i + n[0] * (j + n[1] * h));
  return list;
}

// Changes with the walls.
export function sightPrint(map) {
  let h = 0x811c9dc5;
  for (const v of map.verts) h = Math.imul(h ^ Math.round(v * 4), 0x01000193);
  return h >>> 0;
}

export const sightFile = (id) => (id === 'campus' ? 'sight.bin.gz' : `sight-${id}.bin.gz`); // in client/assets

export class Sight {
  // null: none, or one computed for other walls; everything is then drawn. map: a promise of the map; id: its name in shared/maps.js
  static async load(map, id) {
    try {
      const name = sightFile(id), file = fetch(`/client/assets/${name}`).then((r) => { if (!r.ok) throw new Error(`${r.status} ${name}`); return r.arrayBuffer(); });
      file.catch(() => {});
      const known = await map, data = await file;
      if (new Uint32Array(data, 8, 1)[0] !== sightPrint(known)) throw new Error('the walls have moved since what is seen was computed: npm run sight');
      return new Sight(boxesOf(known), data);
    } catch (e) { console.warn(e.message); return null; }
  }

  constructor(boxes, data) {
    this.boxes = boxes;
    // places that see almost the same share a row: how many places and rows, the print, the box of each place, its row, then the rows
    const [places, count] = new Uint32Array(data, 0, 2), bytes = Math.ceil(boxes.count / 8), at = new Uint16Array(data, 12, places * 2), rows = [];
    for (let i = 0; i < count; i++) {
      const row = new Uint8Array(data, 12 + places * 4 + i * bytes, bytes), before = rows[i - 1];
      if (before) for (let k = 0; k < bytes; k++) row[k] ^= before[k]; // only what changes from one to the next is written
      rows.push(row);
    }
    this.rows = new Map(Array.from({ length: places }, (_, i) => [at[i], rows[at[places + i]]]));
  }

  // What is seen from a point: a row for sees(). null when nobody should be there: everything is then drawn.
  from(x, y, z) {
    const { boxes, rows } = this, { n } = boxes, at = (dx, dy) => { const [i, j, h] = [x + dx, y + dy, z].map((v, k) => place(boxes, v, k)); return rows.get(i + n[0] * (j + n[1] * h)); };
    return at(0, 0) ?? at(20, 0) ?? at(-20, 0) ?? at(0, 20) ?? at(0, -20) ?? null; // against a wall, the eyes can be a hair inside the next box
  }
  // The numbers of the boxes that a volume touches, for sees(). null: it is somewhere that is not known, and always seen.
  touched(lo, hi) { const list = touched(this.boxes, lo, hi).map((k) => this.boxes.number[k]).filter((k) => k >= 0); return list.length ? list : null; }
}
// What is seen from one place or another: the same row for the same two, which is what tells that nothing has changed.
const pairs = new WeakMap();
export function both(a, b) {
  if (!b) return null;
  if (!pairs.has(a)) pairs.set(a, new Map());
  if (!pairs.get(a).has(b)) pairs.get(a).set(b, a.map((v, k) => v | b[k]));
  return pairs.get(a).get(b);
}
export const sees = (row, list) => !row || !list || list.some((k) => row[k >> 3] >> (k & 7) & 1);
