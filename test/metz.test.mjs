// Checks on the campus of Metz: its map is up to date, one can walk through it, nothing is open on the void.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLACES, RENNES, placesOf, placeAt } from '../shared/places.js';
import { openMap, assertUpToDate, assertNoHole, reachable } from './map-tools.mjs';

const METZ = placesOf('metz'), metz = openMap('metz'), walk = reachable(metz, 24);
const plan = (x, y) => [40 * x - 65000, 40 * y]; // from the metres of the plan
const props = (kind) => metz.map.entities.filter((e) => e.kind === kind).map((e) => e.origin.split(' ').map(Number));

test('the map of Metz is up to date with maps/src', () => assertUpToDate(metz));

test('from the forecourt, one reaches every place of Metz that has a name', () => {
  const been = new Set(walk.map(([x, y, z]) => placeAt(METZ, x, y, z - 36)));
  assert.deepEqual(METZ.map(([name]) => name).filter((name) => !been.has(name)), []);
});

test('the furniture leaves room to walk in: from the door, one goes around each room that is open', () => {
  for (const [name, x0, y0, x1, y1] of METZ.filter(([name]) => /^(Salle|Hall|Amphi|Caf|Rest|Bibl|Diam|Gym|Grand)/.test(name))) {
    const there = walk.filter(([x, y, z]) => x > x0 && x < x1 && y > y0 && y < y1 && placeAt(METZ, x, y, z - 36) === name);
    const wide = Math.max(...there.map(([x]) => x)) - Math.min(...there.map(([x]) => x)), deep = Math.max(...there.map(([, y]) => y)) - Math.min(...there.map(([, y]) => y));
    assert.ok(wide > (x1 - x0) * 0.6 && deep > (y1 - y0) * 0.6, `${name}: one walks over ${wide} x ${deep} of ${x1 - x0} x ${y1 - y0}`);
  }
});

test('the two levels are joined by the stairs of the hall and of the cafeteria, each of them', () => {
  const on = ([x0, y0, x1, y1], low, high) => walk.some(([x, y, z]) => x > x0 && x < x1 && y > y0 && y < y1 && z - 36 > low && z - 36 < high);
  const flights = { 'hall, north': [-14.5, 1.6, -12.4, 6.9], 'hall, south': [-14.5, -6.9, -12.4, -1.6], 'cafeteria, north': [-20.5, -29.3, -13.8, -27.8], 'cafeteria, south': [-20.5, -35.7, -13.8, -34.1] };
  for (const [name, [x0, y0, x1, y1]] of Object.entries(flights)) for (const low of [30, 80, 130]) assert.ok(on([...plan(x0, y0), ...plan(x1, y1)], low, low + 45), `${name}: nobody at ${low}`);
});

test('the steps of the lecture theatre are climbed from the stage to the upper door', () => {
  const at = (x, y, z) => walk.some(([a, b, c]) => Math.hypot(a - plan(x, y)[0], b - plan(x, y)[1]) < 60 && Math.abs(c - 36 - z) < 20);
  assert.ok(at(-29, 36, 17), 'the stage'); assert.ok(at(-17.2, 30, 185), 'the upper door');
});

test('the seats stand on a floor, and none is reached through a wall', () => {
  const floor = (x, y, z) => metz.world.traceLine([x, y, z + 20], [x, y, z - 60]).endpos[2];
  const wrong = props('seat').filter(([x, y, z]) => Math.abs(floor(x, y, z) - z) > 2 || !walk.some(([a, b, c]) => Math.abs(c - 36 - z) < 20 && Math.hypot(a - x, b - y) < 75));
  assert.deepEqual(wrong.map(([x, y, z]) => [(x + 65000) / 40, y / 40, z]), []);
});

test('the basketball hoops hang at 3.05 m', () => {
  const hoops = props('hoop');
  assert.equal(hoops.length, 4);
  for (const [x, y, z] of hoops) {
    const before = x - Math.sign(x - plan(-26.7, 0)[0]) * 40, floor = metz.world.traceLine([before, y, z + 4], [before, y, z - 400]).endpos[2];
    assert.ok(Math.abs((z - floor) / 39.37 - 3.05) < 0.05, `the rim at ${x} ${y} is ${((z - floor) / 39.37).toFixed(2)} m above the floor`);
  }
});

test('nobody falls out of Metz, and nothing is open on the void', () => {
  assert.ok(walk.every(([, , z]) => z > -340), 'under the ground');
  assertNoHole(metz, walk);
});

test('Metz is far from Gif and from Rennes', () => {
  const west = Math.min(...PLACES.concat(RENNES).map(([, x0]) => x0));
  assert.ok(METZ.every(([, , , x1]) => x1 < west - 5000));
});
