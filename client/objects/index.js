// The library of objects: furniture, belongings, cars. Everything is modelled in code, nothing is downloaded. Browse it at
// /client/objets.html.
//
// The map only says "this object, here, turned like that" (env_prop entities: kind, origin, angles, whose last one tilts it to
// its side and the first one to its back (a car on a slope), look, and height above
// its origin for what stands on a counter: the origin stays on the floor, which gives its light), over invisible
// blocks for the collisions. Redrawing an object changes it everywhere, without compiling the maps again.
//
// Each card:  name: shown in the catalogue;  looks: its variants (colour, size), the first one by default;
// on: what its origin is on: 'floor', 'wall' (on the floor, its back to a wall at +y), 'hung' (on that wall), 'ceiling';
// afar: from how far a phone draws it with fewer triangles still, for what has many and is seen from afar; m.afar is then true;
// part: with it, the side of the part of the map whose objects are drawn together, smaller than SIDE for the heaviest ones.
// draw(m, r, look): models it with the tools of shape.js. x to its right, y to its back, z up, in game units (an inch).
// r() draws random numbers, always the same for the same place.
import { Mesher, rng } from './shape.js';
import seats from './seats.js';
import tables from './tables.js';
import storage from './storage.js';
import textiles from './textiles.js';
import decor from './decor.js';
import belongings from './belongings.js';
import cars from './car.js';
import school from './school.js';
import cafeteria from './cafeteria.js';
import pizza from './pizza.js';
import hall from './hall.js';
import canteen from './canteen.js';
import outdoors from './outdoors.js';
import oldPc from './old-pc.js';
import weights from './weights.js';
import lab from './lab.js';
import poly from './poly.js';

export const FAMILIES = { 'Assises': seats, 'Tables': tables, 'Rangements et cuisine': storage, 'Textiles': textiles, 'Déco et lumières': decor, 'Affaires': belongings, 'École': school, 'Vieux PC': oldPc, 'Extérieur': outdoors, 'Cafétéria': cafeteria, 'Pizzeria et tables': pizza, 'Restaurant universitaire': canteen, 'Halls et gymnase': hall, 'Musculation': weights, 'La fosse': lab, 'La poly': poly, 'Dehors': cars };
export const CATALOG = {};
for (const [kind, card] of Object.values(FAMILIES).flatMap(Object.entries)) {
  if (CATALOG[kind]) throw new Error(`two objects are called ${kind}`);
  CATALOG[kind] = card;
}

// How far around an object to look for the light that falls on it.
const REACH = { car: 62, sectors: 36, foosball: 36, bed: 36, table: 60, rug: 70, sofa: 36, lecture: 30, reading: 66, stack: 40, counter: 45, bench: 30, bistro: 28, coffeeBar: 45, oven: 66, prep: 40, bar: 60, slices: 50, till: 40, board: 30, stall: 40, lecturer: 40, podium: 36, crate: 36, lockers: 30, gymbench: 30, balls: 30, canteen: 66, selfCounter: 52, trayStand: 34, cashDesk: 26, trayReturn: 76, trolley: 20, range: 76, benchPress: 40, legPress: 46, pecDeck: 44, chestPress: 44, legExtension: 44, labbench: 44, labmotors: 36, labboard: 20, lablight: 16, coopebar: 60, lightrig: 60, stage: 44, barrier: 44, cubicle: 44, urinals: 40, basins: 50, foldtable: 40, drape: 48, djdecks: 50, radiodesk: 54, projscreen: 48, lowseat: 44, drumkit: 40 };

// The random draws of an object: the same few everywhere, so that each is modelled only once.
const DRAWS = 4, MORE = { seat: 23, bin: 7, posters: 9, frame: 9, lecture: 7, stack: 7 }; // more of what one sees rows of
const SIDE = 500, HIGH = 110; // of the part of the map whose objects are drawn together: those of the floor below are not seen from here

export const seedOf = (kind, i) => i % (MORE[kind] ?? DRAWS); // i: place of the object among the entities of the map

// What an object holds for whoever sits there, as [what, x, y] in its own axes. Nothing is modelled.
export function whatIsOn(kind, look, seed) {
  const notes = [], does = { note: (...n) => { notes.push(n); }, fragile: (...f) => f.at(-1)() }; // what breaks draws at random too
  const m = new Proxy({}, { get: (_, name) => does[name] ?? (() => {}) });
  CATALOG[kind].draw(m, rng(seed * 7919 + 13), look);
  return notes;
}

// One object alone, around the origin: a list of triangles per material.
export function drawObject(kind, look, seed, coarse) {
  const m = new Mesher(coarse);
  CATALOG[kind].draw(m, rng(seed * 7919 + 13), look);
  const breaks = (material) => m.breaks.flatMap((b, n) => b.parts.filter((p) => p.material === material).map(({ from, to }) => ({ n, base: b.base, h: b.h, r: b.r, look: b.look, from, to })));
  return Array.from(m.batches.values(), ({ material, pos, nrm, uv, idx }) => ({ material, pos: pos.done(), nrm: nrm.done(), uv: uv.done(), idx: idx.done(), breaks: breaks(material) }));
}

// "seenfrom": where the eye has to be to see an object, "x0 y0 z0 x1 y1 z1", or several boxes separated by commas.
const roomsOf = (text) => text?.split(',').map((box) => box.trim().split(/\s+/).map(Number)) ?? null;

// entities: those of the map; lightAt(x, y, z, reach): place in the lightmap of the light around an object.
// Gives the triangles of all of them, by material and by part of the map. Those marked far can be seen from afar, unlike
// what stands in a room; from: the boxes of space from which they can be seen, null for anywhere. Gives null after each object
// modelled: this takes time, and the caller can pause there.
// coarse: see shape.js. simpler: a batch also has what to draw of it from further than its afar. It holds what has an afar as it is,
// then all the rest, then what has an afar made simpler: near and beyond say which of its indices to draw, from where and how many.
export function* furnish(entities, lightAt, coarse, simpler = false) {
  const models = new Map(), batches = new Map();
  for (const [i, e] of entities.entries()) {
    const card = e.classname === 'env_prop' && CATALOG[e.kind];
    if (!card) continue;
    const look = e.look || card.looks[0], seed = seedOf(e.kind, i), name = `${e.kind} ${look} ${seed}`, far = e.kind === 'car' || !!card.far;
    if (!models.has(name)) { models.set(name, { parts: drawObject(e.kind, look, seed, coarse), afar: () => drawObject(e.kind, look, seed, 3) }); yield null; }
    const o = e.origin.split(/\s+/).map(Number), place = placeOf(e, i, o, lightAt(o[0], o[1], o[2], REACH[e.kind] ?? 24));
    const model = models.get(name);
    const side = simpler && card.part || SIDE; // smaller parts: only the nearest ones have to be whole
    for (const part of model.parts) {
      const key = `${part.material} ${side} ${Math.floor(o[0] / side)} ${Math.floor(o[1] / side)} ${Math.floor(o[2] / HIGH)} ${far} ${e.seenfrom ?? ''}`;
      let b = batches.get(key);
      if (!b) batches.set(key, b = { material: part.material, far, from: roomsOf(e.seenfrom), afar: 0, parts: [] });
      b.parts.push([part, place, simpler && card.afar ? model : null]);
      if (simpler && card.afar) b.afar = Math.max(b.afar, card.afar);
    }
  }
  for (const b of batches.values()) {
    if (!b.afar) { yield gather(b); continue; }
    const whole = b.parts.filter(([, , model]) => model), rest = b.parts.filter(([, , model]) => !model), simple = [];
    for (const [{ material }, place, model] of whole) {
      if (typeof model.afar === 'function') { model.afar = model.afar(); yield null; }
      const part = model.afar.find((p) => p.material === material);
      if (part) simple.push([part, place]);
    }
    const [w, r, s] = [whole, rest, simple].map((parts) => parts.reduce((sum, [part]) => sum + part.idx.length, 0));
    yield { ...gather({ ...b, parts: [...whole, ...rest, ...simple] }), afar: b.afar, near: [0, w + r], beyond: [w, r + s] };
  }
}

// The triangles of what stands around a place of the map, [x, y, z], as three points each, in the axes of three.js: for who asks what
// hides what. The objects are looked for a little further, since the origin of a long one can be far from its end.
export function solidsAround(entities, [x, y, z], reach) {
  const parts = [];
  for (const [i, e] of entities.entries()) {
    if (e.classname !== 'env_prop' || !CATALOG[e.kind]) continue;
    const o = e.origin.split(/\s+/).map(Number);
    if (Math.hypot(o[0] - x, o[1] - y) > reach + 90 || Math.abs(o[2] - z) > HIGH) continue;
    const place = placeOf(e, i, o);
    for (const part of drawObject(e.kind, e.look || CATALOG[e.kind].looks[0], seedOf(e.kind, i), 3)) parts.push([part, place]);
  }
  const { pos, idx } = gather({ parts }), near = [];
  for (let k = 0; k < idx.length; k += 3) {
    const t = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3];
    const apart = [x, z, -y].some((c, j) => t.every((v) => pos[v + j] < c - reach) || t.every((v) => pos[v + j] > c + reach));
    if (!apart) for (const v of t) near.push(pos[v], pos[v + 1], pos[v + 2]);
  }
  return new Float32Array(near);
}

// Where an object of the map is and how it is turned. o: its origin.
function placeOf(e, i, o, light = [0, 0]) {
  const [lean = 0, a = 0, tilt = 0] = (e.angles ?? '').split(/\s+/).map((v) => (Number(v) * Math.PI) / 180);
  return { i, x: o[0], y: o[2] + Number(e.height ?? 0), z: -o[1], c: Math.cos(a), s: Math.sin(a), tc: Math.cos(tilt), ts: Math.sin(tilt), lc: Math.cos(lean), ls: Math.sin(lean), light };
}

// Copies the parts of a batch to their places.
function gather({ material, far, from, parts }) {
  const vertices = parts.reduce((sum, [part]) => sum + part.pos.length / 3, 0), indices = parts.reduce((sum, [part]) => sum + part.idx.length, 0);
  const out = { material, far, from, pos: new Float32Array(vertices * 3), nrm: new Float32Array(vertices * 3), uv: new Float32Array(vertices * 2), lm: new Float32Array(vertices * 2), idx: new (vertices > 65535 ? Uint32Array : Uint16Array)(indices), breaks: [] };
  let v = 0, k = 0;
  for (const [{ pos, nrm, uv, idx, breaks }, { i: object, x, y, z, c, s, tc, ts, lc, ls, light }] of parts) {
    const first = k;
    for (const i of idx) out.idx[k++] = i + v;
    for (const b of breaks) { // where it stands, in the units of the map, and its triangles
      const at = (h) => { const [p, q0, w0] = b.base, q = q0 + h, up = q * lc - w0 * ls, w = w0 * lc + q * ls, px = p * tc - up * ts; return [x + px * c + w * s, px * s - z - w * c, y + p * ts + up * tc]; };
      out.breaks.push({ key: `${object} ${b.n}`, base: at(0), top: at(b.h), r: b.r, look: b.look, from: first + b.from, triangles: out.idx.slice(first + b.from, first + b.to) });
    }
    out.uv.set(uv, v * 2);
    for (let i = 0; i < pos.length; i += 3, v++) {
      const j = v * 3;
      const up = pos[i + 1] * lc - pos[i + 2] * ls, w = pos[i + 2] * lc + pos[i + 1] * ls, nu = nrm[i + 1] * lc - nrm[i + 2] * ls, nw = nrm[i + 2] * lc + nrm[i + 1] * ls;
      const px = pos[i] * tc - up * ts, nx = nrm[i] * tc - nu * ts;
      out.pos[j] = x + px * c + w * s; out.pos[j + 1] = y + pos[i] * ts + up * tc; out.pos[j + 2] = z - px * s + w * c;
      out.nrm[j] = nx * c + nw * s; out.nrm[j + 1] = nrm[i] * ts + nu * tc; out.nrm[j + 2] = nw * c - nx * s;
      out.lm[v * 2] = light[0]; out.lm[v * 2 + 1] = light[1];
    }
  }
  return out;
}
