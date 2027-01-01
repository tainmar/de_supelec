// Checks on the compiled map: it matches its sources, has no hole, and every part of it can be reached.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../shared/collision.js';
import { openMap, assertUpToDate, reachable, stroll, near, assertNoHole, assertBareCorners } from './map-tools.mjs';

const school = openMap('ecole');

const walk = reachable(school);

test('the compiled map is up to date with maps/src', () => assertUpToDate(school));

test('the stairs are walked up and down', () => {
  const ways = {
    'RU east': [[610, -620, 54], [610, -1130, 274]],
    'RU west': [[-600, -620, 54], [-600, -1130, 274]],
    'gym south, west flight': [[50, 860, 54], [50, 1095, 157], [-90, 1095, 157], [-90, 840, 274]],
    'gym south, east flight': [[50, 860, 54], [50, 1095, 157], [190, 1095, 157], [190, 840, 274]],
    'gym north': [[-60, 3365, 54], [175, 3365, 166], [175, 3260, 166], [-50, 3260, 275]],
  };
  for (const w of Object.values(ways)) {
    near(stroll(school, ...w), w[w.length - 1][2] - 37);
    near(stroll(school, ...w.toReversed()), 17);
  }
});

test('the library and the Janet theatre are open, from the blue hall and from the gym gallery', () => {
  const stage = [[-1120, 3150, 274], [-1120, 3300, 274], [-1360, 3900, 274], [-1360, 4150, 274], [-1360, 4990, 113], [-1330, 5040, 113], [-1123, 5090, 129]];
  const fromHall = [[-940, 1150, 274], [-940, 1340, 274], [-1070, 1340, 274], [-1070, 3140, 274], ...stage];
  near(stroll(school, ...fromHall), 93);
  near(stroll(school, ...fromHall.toReversed()), 237);
  const fromGallery = [[-660, 3440, 274], [-1000, 3440, 274], [-886, 3900, 274], [-886, 4150, 274], [-886, 5040, 113]];
  near(stroll(school, ...fromGallery), 77);
  near(stroll(school, ...fromGallery.toReversed()), 237);
});

test('under the library: the weight room from the gym and from the corridor, the three classrooms, the corridor round to the gym', () => {
  const gym = [-500, 2255, 54], room = [gym, [-662, 2270, 54], [-662, 2385, 55], [-715, 2425, 55], [-715, 2571, 55], [-840, 2571, 55], [-950, 2571, 54]];
  near(stroll(school, ...room), 16);
  near(stroll(school, ...room.toReversed()), 16);
  near(stroll(school, [-715, 2425, 55], [-708, 2571, 55], [-708, 2923, 55], [-830, 2923, 55], [-830, 2571, 55], [-715, 2571, 55]), 17);
  // the large doors still lead from the gym to the corridor, which comes back to the gym by its north-west door
  const corridor = [gym, [-690, 2255, 54], [-820, 2255, 54], [-950, 2300, 54], [-950, 3510, 54], [-700, 3510, 54], [-540, 3500, 54]];
  near(stroll(school, ...corridor), 16);
  near(stroll(school, ...corridor.toReversed()), 16);
  // each door is beside the board, which hangs on the south wall of the even rooms and on the north wall of the odd ones
  for (let k = 0; k < 3; k++) {
    const y = (o) => 2336 + k * 327 + (k % 2 ? 311 - o : o);
    const way = [[-950, y(52), 54], [-1110, y(52), 54], [-1110, y(286), 54], [-1455, y(286), 54]];
    near(stroll(school, ...way), 16);
    near(stroll(school, ...way.toReversed()), 16);
  }
});

test('cafeteria: each display case has its own breakable glass and the service aisle stays open', () => {
  const { world, map } = school;
  const cases = map.entities.filter(e => e.kind === 'pastryCase');
  assert.equal(cases.length, 2);
  const broken = new Set();
  for (const display of cases) {
    const [x, y, z] = display.origin.split(' ').map(Number);
    const from = [x, y + 40, z + 21], to = [x, y - 50, z + 21];
    const hit = world.traceLine(from, to, broken);
    const pane = world.brushEnts[hit.ent - 100000];
    assert.ok(pane?.breakable && hit.normal[2] > 0);
    broken.add(pane.index);
    assert.equal(world.traceLine(from, to, broken).fraction, 1);
  }
  assert.equal(broken.size, 2);
  near(stroll(school, [78, -456, 274], [482, -456, 274]), 237);
  near(stroll(school, [402, -620, 274], [90, -620, 274]), 237);
});

test('cafeteria: no vaulting the counter, even with broken cases, but shots can pass over it', () => {
  const world = new World(school.map);
  for (const b of world.brushEnts) if (b.breakable) b.broken = true;
  for (const x of [87, 199, 264, 357, 420]) {
    const a = [x, -485, 316], b = [x, -620, 316];
    assert.ok(world.playerTrace(a, b, 1).fraction < 1, 'jump at x=' + x);
    assert.ok(world.playerTrace(b, a, 1).fraction < 1);
    assert.equal(world.traceLine(a, b).fraction, 1);
  }
  assert.ok(world.playerTrace([505, -628, 274], [395, -628, 274], 0).fraction < 1);
});

test('behind the counter of the pizza stand, through the gap on its right', () => {
  const way = [[49, -1300, 274], [17, -1150, 274], [17, -1040, 274], [-60, -920, 274], [-250, -920, 274]];
  near(stroll(school, ...way), 237);
  near(stroll(school, ...way.toReversed()), 237);
});

test('the four lecture theatres by the south entrance: in from the hall, down the aisle to the last row, on to the next one', () => {
  const ways = {
    'Ferrie': [[-463, -1300, 274], [-463, -1500, 274], [-505, -1540, 274], [-505, -2080, 274]],
    'Blondel': [[561, -1300, 274], [561, -1500, 274], [603, -1540, 274], [603, -2080, 274]],
    'Mesny': [[-1010, -1175, 274], [-1060, -1152, 274], [-1100, -1138, 274], [-1220, -1130, 274], [-1225, -1227, 274], [-1300, -1227, 274], [-1810, -1227, 274]],
    'Boucherot': [[1160, -1174, 274], [1350, -1174, 274], [1360, -1258, 274], [1435, -1258, 274], [1950, -1258, 274]],
  };
  for (const w of Object.values(ways)) {
    near(stroll(school, ...w), 237);
    near(stroll(school, ...w.toReversed()), 237);
  }
  near(stroll(school, [-1040, -1500, 274], [-1040, -1710, 274], [-1200, -1710, 274]), 237);
  near(stroll(school, [1138, -1500, 274], [1138, -1710, 274], [1340, -1710, 274]), 237);
});

test('the rooms of the student clubs, the offices south of the gym and the rooms east of it: in by the door, out again', () => {
  const ways = [
    ...[-164, 76, 316].flatMap((y) => [[[-1066, y, 274], [-1300, y + 22, 274]], [[-1066, y, 274], [-845, y + 14, 274]]]),
    ...[-391, -193, 6, 205, 403].map((x) => [[x, 800, 274], [x, 672, 274]]),
    ...[0, 1, 2, 3, 4, 5].map((k) => [[1100, 1301 + k * 322, 274], [1260, 1301 + k * 322, 274]]),
  ];
  for (const w of ways) {
    near(stroll(school, ...w), 237);
    near(stroll(school, ...w.toReversed()), 237);
  }
  // doors between neighbours: these rooms are not dead ends
  near(stroll(school, [-1442, 290, 274], [-1442, 215, 274]), 237);
  near(stroll(school, [1537, 1520, 274], [1537, 1600, 274]), 237);
});

test('the doors at the foot of the east stairs of the RU are wide open', () => {
  for (const x of [625, 656, 690]) near(stroll(school, [x, -600, 54], [x, -480, 54]), 17);
});

test('the university restaurant: along the line to the till, behind the counters, between the tables, out by the west stairs', () => {
  const ways = [
    [[600, -600, 54], [350, -600, 54], [330, -470, 54], [-170, -470, 54], [-280, -480, 54], [-280, -660, 54], [-420, -660, 54]],
    [[330, -470, 54], [325, -330, 54], [-160, -330, 54], [-285, -330, 54], [-285, -480, 54]],
    [[40, -640, 54], [40, -760, 54], [8, -870, 54], [8, -1130, 54], [40, -1204, 54]],
    ...[-805, -935, -1065, -1195, -1318].map((y) => [[-265, y, 54], [360, y, 54]]),
    [[360, -640, 54], [360, -1290, 54]],
  ];
  for (const w of ways) {
    near(stroll(school, ...w), 17);
    near(stroll(school, ...w.toReversed()), 17);
  }
});

test('sliding along a wall never catches on the joint between two brushes', () => {
  const box = (x0, x1) => [1, 0, 0, x1, -1, 0, 0, -x0, 0, 1, 0, 0, 0, -1, 0, 32, 0, 0, 1, 100, 0, 0, -1, 0]; // wall behind y = 0
  const wall = new World({
    entities: [], models: [{ mins: [0, -32, 0], maxs: [200, 0, 100], firstbrush: 0, numbrushes: 2 }],
    planes: Float32Array.from([...box(0, 100), ...box(100, 200)]), brushes: Int32Array.from([0, 6, 6, -2, 6, 6, 6, -2]),
    brushBounds: Float32Array.from([0, -32, 0, 100, 0, 100, 100, -32, 0, 200, 0, 100]),
  });
  // resting against the wall, drifting towards it by a hair while moving past the joint at x = 100
  assert.equal(wall.playerTrace([50, 16.031, 50], [60, 16.0305, 50], 0).fraction, 1);
  assert.equal(wall.playerTrace([80, 16.031, 50], [90, 16.0305, 50], 0).fraction, 1);
  assert.ok(wall.playerTrace([50, 20, 50], [50, 10, 50], 0).fraction < 0.5);
});

test('no hole: whatever a player looks at is drawn', () => assertNoHole(school, walk));

test('the south and north doors are shut: a match stays inside the school', () => {
  const out = walk.filter(([x, y]) => (y > 3990 && x > -200) || y < -2120 || (y < -1790 && x > -320 && x < 420) || (x < -1530 && y > -1000 && y < 3900));
  assert.deepEqual(out.slice(0, 5), []);
});

test('beside the lecture theatres, outdoors, there is neither a canopy nor a terrace', () => assertBareCorners(school));
