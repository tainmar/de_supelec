// « La fosse » (B1-57), the electrical laboratory: the way there from the hall, down the stairs, around the gallery, between
// the benches; and nothing of it in a match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openMap, reachable, stroll, near, assertNoHole } from './map-tools.mjs';
import { PLACES, placeAt } from '../shared/places.js';

const campus = openMap('campus');
const HALL = [1480, 3580, 274], LANDING = [2193, 3860];
const stairs = [[2193, 3580, 274], [2193, 3840, 160], LANDING.concat(160), [2295, 3860, 160], [2295, 3600, 54]];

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
  // between two groups of benches, from the aisle beside them: they do not stand in line, there is just room for one
  const { world } = campus;
  for (const y of [3176, 3336, 3519, 3700, 3856]) for (const [aisle, x] of [[3930, 4032], [4262, 4148], [4262, 4376], [4595, 4492]]) {
    const way = Array.from({ length: 41 }, (_, i) => y + i - 20).some((at) => world.playerTrace([aisle, at, 60], [x, at, 60], 0).fraction === 1);
    assert.ok(way, `between two groups of benches, at ${x} ${y}`);
  }
  assert.ok(!walk.some(([, y]) => y > 4244), 'nobody in the offices behind the windows');
  assert.ok(!walk.some(([x, y, z]) => x > 3916 && x < 4609 && y > 3032 && y < 4128 && z > 180), 'nobody walks on air over the lab');
  assertNoHole(campus, walk, 30000);
});

test('the corridor is closed: from its middle, nothing shows past its walls and its ceiling but the stairs', () => {
  const past = [];
  for (let x = 1650.5; x <= 3770; x += 5) for (let k = 0; k <= 24; k++) {
    const a = (k / 24) * Math.PI, up = Math.sin(a) * 2, eye = [x, 3580, 301]; // to one side, up, to the other
    const { endpos: [px, py, pz], fraction } = campus.world.sets[0].trace(eye, [x + (k % 3 - 1) * 60, 3580 + Math.cos(a) * 900, 301 + up * 450], null);
    if (px > 2144 && px < 2344 && py > 3640) continue;
    if (fraction === 1 || Math.abs(py - 3580) > 62 || pz > 364) past.push([px, py, pz].map(Math.round).join());
  }
  assert.deepEqual(past.slice(0, 10), [], `${past.length} rays get out`);
});

test('whatever one looks at in the corridors and on the stairs is drawn', () => {
  const wing = reachable(campus, 24).filter(([x, y]) => x > 1640 && x < 3790 && y > 3500 && y < 3900);
  assertNoHole(campus, wing, 30000);
  assertNoHole(campus, wing.filter(([x, y]) => x > 2140 && x < 2350 && y > 3630), 30000);
});

test('two people pass each other between the benches, from one side of the lab to the other', () => {
  for (let x = 3920; x <= 4600; x += 10) {
    const side = (to) => campus.world.playerTrace([x, 3519, 60], [x, 3519 + to, 60], 0).endpos[1], wide = side(80) - side(-80) + 32;
    assert.ok(wide >= 88, `${Math.round(wide)} wide at ${x}`);
  }
});

test('two people pass each other on the stairs', () => {
  const { world } = campus, narrow = [];
  for (const [x, up] of [[2193, 1], [2295, -1]]) for (let y = 3664; y < 3812; y += 6) {
    const step = Math.ceil((y - 3659.9) / 12), feet = up > 0 ? 237 - step * (220 / 28) : 17 + step * (220 / 28);
    const z = feet + 37 + 16, side = (to) => world.playerTrace([x, y, z], [x + to, y, z], 0).endpos[0], wide = side(80) - side(-80) + 32; // the body leans on the next step: a little above
    if (!(wide >= 88)) narrow.push([x, y, Math.round(wide)].join());
  }
  assert.deepEqual(narrow, []);
});

test('the front of the north entrance is closed, seen from outside, up to the corner where two wings meet', () => {
  const out = reachable(campus, 48).filter(([x, y]) => x > 700 && x < 1960 && y > 4004 && y < 5400);
  assert.ok(out.length > 200, `${out.length} places`);
  assertNoHole(campus, out, 30000, [[600, 3985, 60], [1985, 4110, 660]]);
  assertNoHole(campus, out, 10000, [[1950, 3985, 270], [1985, 4010, 372]]); // the corner: too thin for rays sent anywhere
});

test('in a match, the wing is a front with nothing behind it', () => {
  const walk = reachable(openMap('ecole'), 48);
  assert.ok(walk.some(([x, y]) => Math.hypot(x - HALL[0], y - HALL[1]) < 60), 'its foot in the hall is reached');
  assert.ok(!walk.some(([x, y]) => x > 1640 && y > 2900), 'and nothing further');
});
