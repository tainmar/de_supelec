// « La fosse » (B1-57), the electrical laboratory: the way there from the hall, down the stairs, around the gallery, between
// the benches; and nothing of it in a match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openMap, reachable, stroll, near, assertNoHole } from './map-tools.mjs';
import { PLACES, placeAt } from '../shared/places.js';

const campus = openMap('campus');
const HALL = [1480, 3580, 274], LANDING = [2232, 3860];
const stairs = [[2232, 3580, 274], [2232, 3840, 160], LANDING.concat(160), [2308, 3860, 160], [2308, 3600, 54]];

test('from the hall to the gallery, and all around it', () => {
  const ring = [[3848, 3580, 274], [3848, 2964, 274], [4677, 2964, 274], [4677, 4196, 274], [3848, 4196, 274], [3848, 3580, 274]];
  near(stroll(campus, HALL, ...ring), 237);
  near(stroll(campus, ring[0], HALL), 237);
});

test('down the stairs to the floor of the lab, up the central aisle to the board, and back', () => {
  const way = [HALL, ...stairs, [3860, 3580, 54], [3930, 3520, 54], [4262, 3520, 54], [4262, 4000, 54]];
  near(stroll(campus, ...way), 17);
  near(stroll(campus, ...way.toReversed()), 237);
});

test('the lab has its name on both storeys, and the hall keeps its own', () => {
  for (const feet of [17, 237]) assert.equal(placeAt(PLACES, 4262, 3580, feet), 'La fosse');
  assert.equal(placeAt(PLACES, 1480, 3580, 237), 'Grand hall');
});

test('one goes between the benches, behind the partitions, and nowhere else: the offices stay shut', () => {
  const walk = reachable(campus, 24).filter(([x, y]) => x > 3780 && x < 5000 && y > 2700 && y < 4500), floor = walk.filter(([, , z]) => z < 70);
  const reached = (x, y, what) => assert.ok(floor.some((p) => Math.hypot(p[0] - x, p[1] - y) < 40), `${what}, at ${x} ${y}`);
  for (const y of [3120, 3440, 3760, 3920]) for (const [x, what] of [[4262, 'the central aisle'], [3930, 'the west side'], [4595, 'the east side']]) reached(x, y, what);
  for (const y of [3200, 3360, 3520, 3680, 3840]) for (const x of [4032, 4148, 4376, 4492]) reached(x, y, 'between two groups of benches');
  assert.ok(!walk.some(([, y]) => y > 4244), 'nobody in the offices behind the windows');
  assert.ok(!walk.some(([x, y, z]) => x > 3916 && x < 4609 && y > 3032 && y < 4128 && z > 180), 'nobody walks on air over the lab');
  assertNoHole(campus, walk, 30000);
});

test('in a match, the wing is a front with nothing behind it', () => {
  const walk = reachable(openMap('ecole'), 48);
  assert.ok(walk.some(([x, y]) => Math.hypot(x - HALL[0], y - HALL[1]) < 60), 'its foot in the hall is reached');
  assert.ok(!walk.some(([x, y]) => x > 1640 && y > 2900), 'and nothing further');
});
