// Checks on the open campus: the way out by the south door, the halls of residence, no hole outdoors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLACES, amphiAction, placeAt } from '../shared/places.js';
import { Doors } from '../shared/doors.js';
import { BTN, MOVE } from '../shared/constants.js';
import { newSimState, simulateCmd } from '../shared/sim.js';
import { StepSmoother } from '../client/feel.js';
import { openMap, assertUpToDate, reachable, stroll, near, assertNoHole, assertBareCorners } from './map-tools.mjs';

const campus = openMap('campus');

test('the campus map is up to date with maps/src', () => assertUpToDate(campus));

test('only the four exam rooms offer the exam action, even though Janet has a roof too', () => {
  const action = (origin) => amphiAction(campus.world, { origin, usehull: 0 });
  assert.equal(action([-976, 5056, 129]), 'projection');
  assert.equal(action([1366, -1984, 271]), null);
  for (const pos of [[-1392, -1088, 302], [-768, -1568, 302], [672, -1808, 302], [1696, -1536, 302]]) {
    assert.equal(action(pos), 'exam');
  }
});

test('under the small plan, a place of the school under a roof is never « Extérieur »', async () => {
  const { inSchool } = await import('../client/render/area.js');
  const nameless = [], outdoors = [];
  let covered = 0;
  for (const [x, y, z] of reachable(campus, 48)) {
    if (!inSchool(x)) continue; // the halls of residence and the poly are not the school
    if (x > 1619 && x < 3800 && y > 3400 && y < 3990) continue; // the way to La fosse: see docs/progress/la-fosse-way.md
    const up = campus.world.traceLine([x, y, z + 40], [x, y, z + 1200]);
    if (up.fraction >= 1 || up.sky) { if (placeAt(PLACES, x, y, z - 36) === 'Sous-sol') outdoors.push([x, y, z - 36].map(Math.round).join(' ')); continue; }
    covered++;
    if (!placeAt(PLACES, x, y, z - 36)) nameless.push([x, y, z - 36].map(Math.round).join(' '));
  }
  assert.ok(covered > 5000, `${covered} places under a roof`);
  assert.deepEqual(nameless, []);
  assert.deepEqual(outdoors, [], 'the lawn is not the floor under it');
  // the floor of the RU goes on under the school; the lawn along its west front stays outdoors
  for (const [x, y, feet, name] of [[-662, 822, 17, 'Sous-sol'], [-512, 822, 17, 'Sous-sol'], [-1584, 1500, 60, undefined], [-150, -1820, 237, 'Entrée sud'], [200, -1820, 237, 'Entrée sud'], [24, -2060, 145, 'Parvis'], [24, -2560, 70, 'Parvis']]) {
    assert.equal(placeAt(PLACES, x, y, feet), name, `${x} ${y} ${feet}`);
  }
});

test('from the hall, through the south door, to the halls of residence and back', () => {
  const way = [[49, -1300, 274], [130, -1492, 274], [49, -1640, 274], [49, -1820, 274], [49, -2200, 159], [0, -3450, 108], [-1000, -3480, 108], [-2190, -3270, 100], [-2725, -2800, 98], [-3130, -2100, 98], [-3340, -1600, 120], [-3440, -1150, 160], [-3500, -980, 150], [-4000, -915, 110], [-4650, -900, 98], [-5450, -890, 98], [-6950, -880, 98], [-6950, -1510, 98], [-7400, -1510, 98], [-9000, -1510, 98]];
  near(stroll(campus, ...way), 62);
  near(stroll(campus, ...way.toReversed()), 237);
  // the other arm, up to the hedge, and the short way to the running track
  const east = [[49, -2200, 159], [300, -2900, 108], [1000, -3450, 108], [1950, -3200, 108], [2700, -2500, 180], [3200, -1900, 230], [3600, -1530, 272]];
  near(stroll(campus, ...east), 235);
  near(stroll(campus, ...east.toReversed()), 124); // on the slope, under the steps
  near(stroll(campus, [-2725, -2800, 98], [-3000, -3050, 98], [-3200, -3100, 98]), 62);
});

test('a door opens from right in its middle too, where one sees daylight between its two leaves', () => {
  const doors = new Doors(campus.world);
  let seen = 0;
  for (const door of doors.all.values()) {
    const across = door.max[0] - door.min[0] < door.max[1] - door.min[1] ? 0 : 1, middle = [0, 1, 2].map((k) => (door.min[k] + door.max[k]) / 2);
    for (const side of [-1, 1]) for (const aside of [-0.6, -0.3, 0, 0.3, 0.6]) for (const turn of [-0.8, -0.4, 0, 0.4, 0.8]) {
      const origin = [...middle];
      origin[across] -= side * 34; origin[1 - across] += aside; origin[2] = door.min[2] + 36;
      const st = { origin, viewOfs: 28 }, yaw = across ? 90 * side : side > 0 ? 0 : 180;
      assert.equal(doors.facing(st, { pitch: 6, yaw: yaw + turn })?.name, door.name, `${door.name}, ${aside} aside, ${turn} degrees`);
      seen++;
    }
  }
  assert.ok(seen > 500);
});

test('north entrance: out of the hall, down the flights of stairs, along the long forecourt to the car park, and back', () => {
  const way = [[1181, 3800, 274], [1181, 4060, 274], [940, 4080, 274], [940, 4580, 274], [1181, 4750, 250], [1181, 4950, 218], [1181, 5450, 205], [1181, 5740, 162], [-1300, 5740, 162], [-1760, 5740, 99], [-1920, 5740, 98], [-1920, 5200, 98], [-3370, 5200, 98], [-3420, 4640, 98]];
  near(stroll(campus, ...way), 61);
  near(stroll(campus, ...way.toReversed()), 237);
  // the third flight, the road of the bus and the pavement of the main road
  const bus = [[1181, 5740, 162], [1181, 6220, 99], [1181, 6360, 98], [1190, 6700, 99], [1190, 7075, 99]];
  near(stroll(campus, ...bus), 62);
  near(stroll(campus, ...bus.toReversed()), 125);
});

test('north entrance: the stairs before the doors go down to the road that passes under the forecourt, and one comes up again', () => {
  const way = [[1181, 4060, 274], [1181, 4200, 240], [1181, 4560, 98], [300, 4550, 98], [-104, 4560, 98], [-700, 5380, 98], [-1920, 5388, 98]];
  near(stroll(campus, ...way), 61);
  near(stroll(campus, ...way.toReversed()), 237);
  near(stroll(campus, [1181, 4560, 98], [1840, 4550, 98], [1840, 4080, 98]), 61); // the yard along the wing
});

// Down or up a flight, as the browser does it: whether the feet left the ground, and the largest move of the view in a tick.
function flight(way, speed, unarmed) {
  const s = newSimState(), cam = new StepSmoother(), seen = { flying: 0, drop: 0, view: 0, ticks: 0 };
  const go = (buttons, yaw) => simulateCmd(s, { seq: 1, buttons, yaw, pitch: 0, slot: 0 }, { world: campus.world, boxes: [], unarmed });
  s.origin = [...way[0]];
  for (let i = 0; i < 40; i++) go(0, 0);
  for (const [x, y] of way.slice(1)) while (Math.hypot(x - s.origin[0], y - s.origin[1]) > 12) {
    assert.ok(seen.ticks++ < 3000, `stuck at ${s.origin.map(Math.round)}`);
    const z = s.origin[2], ground = s.onground !== -1, eye = z + cam.offset;
    go(BTN.FORWARD | speed, Math.atan2(y - s.origin[1], x - s.origin[0]) * 180 / Math.PI);
    if (s.onground === -1) seen.flying++;
    cam.tick(s.origin[2] - z, ground && s.onground !== -1);
    seen.drop = Math.max(seen.drop, z - s.origin[2]);
    seen.view = Math.max(seen.view, Math.abs(s.origin[2] + cam.offset - eye));
  }
  return { ...seen, feet: s.origin[2] };
}
const FLIGHTS = {
  RU: [[610, -1130, 274], [610, -620, 54]],
  'north entrance': [[1181, 4620, 274], [1181, 4950, 218], [1181, 5300, 218], [1181, 5740, 162], [1181, 6220, 99]],
  'under the north forecourt': [[1181, 4100, 274], [1181, 4560, 98]],
  'south entrance': [[49, -1810, 274], [49, -2200, 159], [49, -2700, 107]],
  fosse: [[2193, 3580, 274], [2193, 3840, 160]],
};

test('down the stairs of the campus, the feet are on every step and the view goes down as gently as up', () => {
  for (const [name, down] of Object.entries(FLIGHTS)) for (const [speed, gentle] of [[BTN.WALK, 2], [0, 3.5], [BTN.SPRINT, 8]]) {
    const there = flight(down, speed, true), back = flight(down.toReversed(), speed, true), what = `${name}, buttons ${speed}`;
    assert.equal(there.flying, 0, `${what}: ${there.flying} ticks in the air out of ${there.ticks}`);
    assert.equal(back.flying, 0, what);
    assert.ok(there.drop <= MOVE.stepsize, `${what}: ${there.drop} in a tick`);
    assert.ok(there.view < gentle, `${what}: the view goes down by ${there.view} in a tick, ${back.view} on the way up`);
  }
});

test('in a match, one still falls from each step to the next, as in CS 1.6', () => {
  assert.ok(flight(FLIGHTS.RU, 0, false).flying > 50);
});

test('without a weapon, one still falls off the stage of the Janet theatre, and jumps as high as in a match', () => {
  const off = flight([[-940, 5136, 160], [-820, 5136, 130]], 0, true);
  assert.ok(off.flying > 10, `${off.flying} ticks in the air`);
  const top = (unarmed) => {
    const s = newSimState(), go = (buttons) => simulateCmd(s, { seq: 1, buttons, yaw: 0, pitch: 0, slot: 0 }, { world: campus.world, boxes: [], unarmed });
    s.origin = [1181, 3800, 274];
    for (let i = 0; i < 40; i++) go(0);
    const from = s.origin[2];
    return Math.max(...Array.from({ length: 40 }, (_, i) => { go(i < 2 ? BTN.JUMP : 0); return s.origin[2] - from; }));
  };
  assert.ok(top(true) > 40);
  assert.equal(top(true), top(false));
});

test('the wood lies three metres down: its bank is walked down and up again', () => {
  const down = [[-6500, 762, 98], [-6500, 300, 40], [-6500, -100, -20]];
  near(stroll(campus, ...down), -58);
  near(stroll(campus, ...down.toReversed()), 61);
});

test('residence C: in from the wood by the door between the two blocks, through the hall and the landing, into a living room', () => {
  const x = -4824, y = -1606; // middle of the eastern block
  near(stroll(campus, [-5432, y + 700, 98], [-5432, y, 98], [x - 30, y, 98], [x - 30, y + 112, 98], [x - 48, y + 170, 98], [x, y + 171, 98], [x + 240, y + 171, 98]), 62);
});

test('nothing catches a player who slides along the wall of a residence corridor, past its closed doors', () => {
  near(stroll(campus, [-7400, -1510, 98], [-8200, -1510, 98], [-8600, -1300, 98]), 62);
});

test('the rugby pitch behind residence I: one walks to it and between its posts, and nothing grows on it', () => {
  near(stroll(campus, [-9000, -3400, 98], [-10300, -3400, 98], [-11700, -3600, 98], [-11700, -5600, 98]), 60);
  const props = campus.map.entities.filter((e) => e.classname === 'env_prop').map((e) => ({ kind: e.kind, at: e.origin.split(' ').map(Number), yaw: Number(e.angles?.split(' ')[1] ?? 0) }));
  const posts = props.filter((p) => p.kind === 'rugbyPosts').map((p) => p.at), lines = props.filter((p) => p.kind === 'pitchLine').map((p) => p.at);
  assert.equal(posts.length, 2);
  assert.ok(Math.abs(Math.abs(posts[0][1] - posts[1][1]) / 39.37 - 95.5) < 1, 'as far apart as on the photos from above');
  for (const [x, y] of posts) for (const side of [-110, 110]) {
    const hit = campus.world.playerTrace([x + side, y - 60, 96], [x + side, y + 60, 96], 0);
    assert.ok(hit.fraction < 1, `a player goes through the upright at ${x + side} ${y}`);
  }
  for (const { at: [x, y], yaw } of props.filter((p) => p.kind === 'smallGoal')) for (const side of [-118, 118]) for (const behind of [0, 20]) { // the frame, and its stay, which goes down behind it
    const [c, s] = [Math.cos(yaw * Math.PI / 180), Math.sin(yaw * Math.PI / 180)], at = (along) => [x + c * along - s * behind, y + s * along + c * behind, 98], out = side + Math.sign(side) * 60;
    assert.ok(campus.world.playerTrace(at(out), at(side - Math.sign(side) * 60), 0).fraction < 1, `a player goes through the goal at ${x} ${y}, ${behind} behind its frame`);
  }
  const [west, east] = [Math.min, Math.max].map((f) => f(...lines.map(([x]) => x))), [south, north] = [Math.min, Math.max].map((f) => f(...lines.map(([, y]) => y)));
  const on = campus.map.entities.filter((e) => e.classname === 'env_tree').map((e) => e.origin.split(' ').map(Number)).filter(([x, y]) => x > west - 40 && x < east + 40 && y > south - 40 && y < north + 40);
  assert.deepEqual(on, [], 'a tree stands on the pitch');
  for (const [x, y] of lines) assert.equal(placeAt(PLACES, x, y, 60), 'Terrain de rugby');
});

test('no hole outdoors: whatever a player looks at is drawn', () => {
  const walk = reachable(campus, 48);
  assert.ok(walk.some(([x, y]) => x < -11000 && y > 4000), 'the far corner can be reached');
  assertNoHole(campus, walk);
  // over the Janet theatre, the wall of the north front goes down to the roof: a strip was missing, over its second door
  const park = walk.filter(([x, y]) => x > -1900 && x < 1900 && y > 4300 && y < 7000);
  assertNoHole(campus, park, 60000, [[-941, 3985, 370], [-831, 3992, 394]]);
  // and under its wall, from one corner of the school to the gym, slits of three to eight units let the sky through
  assertNoHole(campus, park, 60000, [[-1521, 3955, 200], [-745, 3992, 214]]);
  // from far away, the top of the walls behind the roofs: that of the gym from the car park, those of the hall from the track
  assertNoHole(campus, walk.filter(([x, y]) => x > -5000 && x < 3800 && y > 5500), 30000, [[-745, 3002, 485], [-455, 3007, 531]]);
  assertNoHole(campus, walk.filter(([x, y]) => x > -4200 && x < 0 && y < -3000), 30000, [[-645, -260, 640], [-120, 120, 700]]);
});

test('at both ends of the main road, leaves close what is left between the trees: no sky down to the ground', () => {
  const shrubs = campus.map.entities.filter((e) => e.classname === 'env_shrub').map((e) => ({ at: e.origin.split(' ').map(Number), h: Number(e.height) })), bare = [];
  for (const [eye, end] of [[-4111, -5190], [1956, 3700]]) for (let from = 6860; from <= 7060; from += 50) for (let y = 6710; y < 6800; y += 10) for (let z = 75; z < 240; z += 15) {
    const a = [eye, from, 126], b = [end, y, z], t = campus.world.traceLine(a, b.map((v, c) => a[c] + (v - a[c]) * 1.2));
    if (!t.sky) continue;
    const hidden = shrubs.some(({ at, h }) => { const k = (at[0] - a[0]) / (b[0] - a[0]), up = a[2] + (b[2] - a[2]) * k; return Math.abs(a[1] + (b[1] - a[1]) * k - at[1]) < h * 0.25 && up > at[2] + h * 0.2 && up < at[2] + h * 0.8; });
    if (!hidden) bare.push(`${a} -> ${b}`);
  }
  assert.deepEqual(bare.slice(0, 5), []);
});

test('the roof of the gym meets its wall, without a slit for the sun', () => {
  const gym = reachable(campus, 48).filter(([x, y]) => x > -570 && x < 670 && y > 1148 && y < 3240);
  assertNoHole(campus, gym, 60000, [[540, 1146, 450], [542, 2988, 470]]);
  assertNoHole(campus, gym, 30000, [[500, 1146, 440], [680, 2988, 475]]);
});

test('beside the lecture theatres, outdoors, there is neither a canopy nor a terrace', () => assertBareCorners(campus));
