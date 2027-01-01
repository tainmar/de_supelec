// The light of a campus computed ahead: which faces of the map have it, and where each one lies in its picture. The
// browser draws with it and tools/scene/bake.mjs fills it, so it only depends on the map.
import { FACE_INTS, FACE_FLOATS, FACE_LIGHT } from '/shared/mapdata.js';
import { areaOf, inSchool } from './area.js';

export const WIDTH = 2048;
const edgeOf = (k) => (k > 1 ? 2 : 1); // luxels repeated around each face

// Units between two samples of the light of a face. own: those of the map. The sun outdoors has its own shadows (sun.js):
// what is left there varies slowly. Indoors, floors and walls show the shade of the furniture.
// lo, hi: bounds of the face; up: which way it looks; outdoor: lit by the sky.
function luxelOf({ box: [x0, y0, x1, y1], z, low, sunny }, own, name, lo, hi, up, outdoor) {
  if (hi[0] > x0 && lo[0] < x1 && hi[1] > y0 && lo[1] < y1 && hi[2] >= z[0] && lo[2] < z[1]) return name === 'grass' || hi[2] <= low || up < -0.7 ? 8 : 4;
  if (Math.abs(up) < 0.5 && sunny.some(([ax, ay, bx, by, from, to]) => lo[0] >= ax && hi[0] <= bx && lo[1] >= ay && hi[1] <= by && lo[2] >= from && hi[2] <= to)) return 4;
  return !outdoor && up > -0.7 && inSchool(lo[0]) ? Math.min(own, 8) : own;
}

// Every lit face of the world: { fi, x, y, w, h, e, k, sharp }, k samples for each one of the map, e of
// them repeated around. sharp: the shadows of the sun are taken from there too, for they are many, or for want of better (soft,
// in area.js). outdoor: lit by the sky.
// print: a number that changes with them. The light computed for others is not for these.
export function fineLayout(map) {
  const { faceInts: I, faceFloats: F, verts, textures, models, faceLight } = map, area = areaOf(map), list = [];
  let print = 0x811c9dc5;
  const mark = (v) => { print = Math.imul(print ^ Math.round(v * 16), 0x01000193) >>> 0; };
  for (let fi = models[0].firstface; fi < models[0].firstface + models[0].numfaces; fi++) {
    const o = fi * FACE_INTS, { name } = textures[I[o + 2]];
    if (I[o + 3] < 0 || name === 'bark') continue; // the trunks: see trees.js
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let k = I[o] * 3; k < (I[o] + I[o + 1]) * 3; k += 3) for (let a = 0; a < 3; a++) { const v = verts[k + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    const outdoor = !!(faceLight[fi] & FACE_LIGHT.SKY), own = Math.round(1 / Math.max(...F.subarray(fi * FACE_FLOATS + 11, fi * FACE_FLOATS + 14))), luxel = luxelOf(area, own, name, lo, hi, F[fi * FACE_FLOATS + 2], outdoor), k = own / luxel;
    for (let k = I[o] * 3; k < (I[o] + I[o + 1]) * 3; k++) mark(verts[k]);
    for (const v of [fi, k, I[o + 4], I[o + 5], ...F.subarray(fi * FACE_FLOATS + 11, fi * FACE_FLOATS + 19)]) mark(v);
    list.push({ fi, k, e: edgeOf(k), sharp: luxel === 4 || (!!area.soft && !outdoor), outdoor, w: Math.ceil((I[o + 4] - 1) * k) + 1, h: Math.ceil((I[o + 5] - 1) * k) + 1 });
  }
  list.sort((a, b) => b.h + 2 * b.e - a.h - 2 * a.e || b.w - a.w || a.fi - b.fi);
  let x = 0, y = 0, row = 0;
  for (const f of list) {
    const w = f.w + 2 * f.e, h = f.h + 2 * f.e;
    if (x + w > WIDTH) { x = 0; y += row; row = 0; }
    f.x = x + f.e; f.y = y + f.e;
    x += w; row = Math.max(row, h);
  }
  return { faces: new Map(list.map((f) => [f.fi, f])), height: Math.ceil((y + row) / 4) * 4, print };
}

// The places along each axis of the map where the light in the air is known: air, see area.js.
export const finePoints = ({ air }) => air.map((parts) => parts.flatMap(([from, to, step], i) => Array.from({ length: Math.round((to - from) / step) + (i ? 0 : 1) }, (_, k) => from + (i ? k + 1 : k) * step)));
