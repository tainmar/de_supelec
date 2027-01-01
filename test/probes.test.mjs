// Reflections: which panoramas each place of a campus uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
const { ProbeField, CELL, LEAST, REACH, MAX_PROBES, isOpen } = await import('../client/render/probes.js');
const { SHINES } = await import('../client/render/fine-print.js'), { shows, walked } = await import('../tools/scene/shines.mjs');
const open = (id) => { const { map, world } = openMap(id); return { map, solid: world.sets[0], ways: JSON.parse(fs.readFileSync(new URL(`../maps/${id}.paths.json`, import.meta.url))), shines: SHINES[id] ?? [] }; };
const { solid, ways } = open('campus');

for (const id of ['campus', 'rennes']) test(`${id}: reflections slide from one panorama to the next: a cell leaves out none that counts in it`, () => {
  const { map, solid, ways, shines } = open(id), field = new ProbeField(map, solid, 96, shines);
  while (!field.filling.next().done);
  const cells = field.grid.image.data, min = field.uniforms.gridMin.value, size = field.uniforms.gridSize.value;
  // how far a panorama is from a point, as in probeSpot
  const far = ({ at, lo, hi, open }, p) => {
    const off = [0, 1, 2].map((c) => Math.max(0, Math.max(lo[c] - p[c], p[c] - hi[c]) - (c === 2 ? 40 : 0)));
    return Math.hypot(p[0] - at[0], p[1] - at[1], 2 * (p[2] - at[2])) + 4 * (off[0] + off[1] + 2 * off[2]) + (open ? 500 : 0);
  };
  const { places, routes } = ways, spots = [...Object.values(routes).flat(), ...places.flatMap(({ spots }) => spots.flat())];
  let bad = 0, count = 0, worst = 0, where = null;
  spots.forEach(([x, y, z], n) => {
    for (const up of [6, 64, 110]) {
      const p = [x + (n * 37.7 % 60) - 30, y + (n * 23.3 % 60) - 30, z + up], at = [p[0], p[2], -p[1]], [i, j, k] = [min.x, min.y, min.z].map((m, c) => Math.max(0, Math.min(size.getComponent(c) - 1, Math.floor((at[c] - m) / CELL[[0, 2, 1][c]]))));
      const cell = (k * size.y * size.x + j * size.x + i) * 4, held = new Set(cells.subarray(cell, cell + 4)), all = field.probes.map((q) => far(q, p)), least = Math.min(...all);
      const share = all.map((d) => Math.max(0, 1 - ((d + LEAST) / (least + LEAST) - 1) / REACH) ** 2), total = share.reduce((a, b) => a + b), left = share.reduce((a, b, id) => a + (held.has(id) ? 0 : b), 0) / total;
      count++;
      if (left > 0.05) bad++;
      if (left > worst) { worst = left; where = p.map(Math.round); }
    }
  });
  assert.ok(count > { campus: 5000, rennes: 1000 }[id], `${count} places`);
  assert.ok(bad < count * { campus: 0.01, rennes: 0.02 }[id], `${bad} places of ${count} miss more than a twentieth of their reflection; at ${where}, ${(worst * 100).toFixed(0)} %`);
});

test('the floors one walks on have their reflections, however large the rooms at the other end of the campus', () => {
  const rooms = ProbeField.at(SHINES.campus, solid);
  assert.ok(rooms.length <= MAX_PROBES && rooms.every(({ at, hi }) => hi[2] - at[2] > 40), 'each is taken in a room');
  const inside = (at) => !isOpen(solid.trace(at, [at[0], at[1], at[2] + 4000], null).fraction * 4000), shown = (at) => Math.max(...rooms.map((room) => (room.open ? 0 : shows(solid, room, at))));
  // under the stairs of the gym: the lab had taken it
  assert.ok(shown([120, 3240, 78]) > 0.5);
  // the ways from the south entrance
  const number = (name) => ways.places.findIndex((p) => p.name === name), from = number('Entrée sud');
  for (const to of ['Gymnase', 'Cafétéria', 'BDE', 'Grand hall', 'Bibliothèque', 'Restaurant U']) {
    const way = ways.routes[[from, number(to)].sort((a, b) => a - b).join('-')], all = walked({ places: [], routes: { way } }).filter(inside), dull = all.filter((at) => shown(at) < 0.1);
    assert.ok(all.length > 5 && dull.length <= all.length * 0.03, `${to}: nothing is reflected at ${dull.length} places of ${all.length}, such as ${dull[0]?.map(Math.round)}`);
  }
  // everywhere in the school
  const school = walked(ways).filter((at) => at[0] > -2400 && inside(at)), dull = school.filter((at) => !shown(at));
  assert.ok(school.length > 1000 && dull.length < school.length * 0.01, `${dull.length} of ${school.length}, such as ${dull[0]?.map(Math.round)}`);
});

test('rennes: the floors one walks on indoors have their reflections', () => {
  const { solid, ways, shines } = open('rennes'), rooms = ProbeField.at(shines, solid);
  assert.ok(rooms.length > 60 && rooms.length <= MAX_PROBES && rooms.every(({ at, hi }) => hi[2] - at[2] > 40), 'each is taken in a room');
  const inside = (at) => !isOpen(solid.trace(at, [at[0], at[1], at[2] + 4000], null).fraction * 4000), shown = (at) => Math.max(...rooms.map((room) => (room.open ? 0 : shows(solid, room, at))));
  const all = walked(ways).filter(inside), dull = all.filter((at) => !shown(at));
  assert.ok(all.length > 300 && dull.length < all.length * 0.02, `${dull.length} of ${all.length}, such as ${dull[0]?.map(Math.round)}`);
});
