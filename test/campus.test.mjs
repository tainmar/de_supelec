// Checks on the open campus: the way out by the south door, the halls of residence, no hole outdoors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLACES, amphiAction, placeAt } from '../shared/places.js';
import { Doors } from '../shared/doors.js';
import { openMap, assertUpToDate, reachable, stroll, near, assertNoHole } from './map-tools.mjs';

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
  const { LIGHT } = await import('../client/render/area.js');
  const nameless = [], outdoors = [];
  let covered = 0;
  for (const [x, y, z] of reachable(campus, 48)) {
    if (x < LIGHT.school) continue; // the halls of residence and the poly are not the school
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
  for (const [x, y, feet, name] of [[-662, 822, 17, 'Sous-sol'], [-512, 822, 17, 'Sous-sol'], [-1584, 1500, 60, undefined], [-250, -2000, 237, 'Entrée sud'], [300, -2000, 237, 'Entrée sud']]) {
    assert.equal(placeAt(PLACES, x, y, feet), name, `${x} ${y} ${feet}`);
  }
});

test('from the hall, through the south door, to the halls of residence and back', () => {
  const way = [[49, -1300, 274], [130, -1492, 274], [49, -1640, 274], [49, -2300, 240], [49, -3870, 240], [-1200, -3230, 240], [-1590, -2420, 240], [-2350, -2010, 260], [-3120, -1230, 180], [-3500, -980, 180], [-4000, -915, 110], [-4650, -900, 98], [-5450, -890, 98], [-6950, -880, 98], [-6950, -1510, 98], [-7400, -1510, 98], [-9000, -1510, 98]];
  near(stroll(campus, ...way), 62);
  near(stroll(campus, ...way.toReversed()), 237);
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

test('north entrance: out of the hall, down both flights of stairs, along the Janet theatre to the car park, and back', () => {
  const way = [[1181, 3800, 274], [1181, 4060, 274], [1000, 4330, 274], [1181, 4500, 270], [1181, 4650, 225], [1181, 4850, 190], [1181, 5080, 134], [1181, 5390, 120], [0, 5390, 98], [-2590, 5391, 98], [-3200, 5020, 98], [-3420, 4640, 98]];
  near(stroll(campus, ...way), 61);
  near(stroll(campus, ...way.toReversed()), 237);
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

test('no hole outdoors: whatever a player looks at is drawn', () => {
  const walk = reachable(campus, 48);
  assert.ok(walk.some(([x, y]) => x < -11000 && y > 4000), 'the far corner can be reached');
  assertNoHole(campus, walk);
});
