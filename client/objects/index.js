// The library of objects: furniture, belongings, cars. Everything is modelled in code, nothing is downloaded. Browse it at
// /client/objets.html.
//
// The map only says "this object, here, turned like that" (env_prop entities: kind, origin, angles, look), over invisible
// blocks for the collisions. Redrawing an object changes it everywhere, without compiling the maps again.
//
// Each card:  name: shown in the catalogue;  looks: its variants (colour, size), the first one by default;
// on: what its origin is on: 'floor', 'wall' (on the floor, its back to a wall at +y), 'hung' (on that wall), 'ceiling';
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

export const FAMILIES = { 'Assises': seats, 'Tables': tables, 'Rangements et cuisine': storage, 'Textiles': textiles, 'Déco et lumières': decor, 'Affaires': belongings, 'Dehors': cars };
export const CATALOG = Object.assign({}, ...Object.values(FAMILIES));

// How far around an object to look for the light that falls on it.
const REACH = { car: 62, bed: 36, table: 60, rug: 70, sofa: 36 };

// entities: those of the map; lightAt(x, y, z, reach): place in the lightmap of the light around an object.
// Lists marked far can be seen from afar, unlike what stands in a room. coarse: fewer triangles, for phones.
export function furnish(entities, lightAt, coarse) {
  const m = new Mesher(coarse);
  for (const [i, e] of entities.entries()) {
    const card = e.classname === 'env_prop' && CATALOG[e.kind];
    if (!card) continue;
    const o = e.origin.split(/\s+/).map(Number), yaw = Number(e.angles?.split(/\s+/)[1] ?? 0);
    m.begin(o, yaw, lightAt(o[0], o[1], o[2], REACH[e.kind] ?? 24), `${Math.floor(o[0] / 700)} ${Math.floor(o[1] / 700)} ${e.kind === 'car' ? 'far' : ''}`);
    card.draw(m, rng(i * 7919 + 13), e.look || card.looks[0]);
  }
  return [...m.batches.values()];
}

// One object alone, for the catalogue.
export function drawObject(kind, look, seed) {
  const m = new Mesher();
  m.begin([0, 0, 0], 0, [0, 0], '');
  CATALOG[kind].draw(m, rng(seed), look);
  return [...m.batches.values()];
}
