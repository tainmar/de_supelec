// The bots of tools/check/explore.mjs find what they look for, in rooms made for them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { packMap } from '../shared/mapdata.js';
import { build, faceLight, holdLight, keepLight } from '../tools/map/compile.mjs';
import { explore, staysAt } from '../tools/check/explore.mjs';

const textures = JSON.parse(fs.readFileSync(new URL('../maps/textures.json', import.meta.url), 'utf8')), PAINT = Object.keys(textures)[0];
const side = (...points) => `${points.map((p) => `( ${p.join(' ')} )`).join(' ')} ${PAINT} [ 1 0 0 0 ] [ 0 -1 0 0 ] 0 1 1`;
// more: other sides that cut the box
function box(lo, hi, ...more) {
  const sides = [0, 1, 2].flatMap((k) => [lo, hi].map((corner, high) => {
    const step = (axis) => corner.map((v, i) => (i === axis ? v + 1 : v)), a = step((k + 1) % 3), b = step((k + 2) % 3);
    return high ? side(corner, b, a) : side(corner, a, b);
  }));
  return `{\n${[...sides, ...more].join('\n')}\n}`;
}
// A closed room of 1000 by 1000, 300 high, its floor at 0.
function drawn(floor, ...things) {
  const walls = [box([-500, -500, 300], [500, 500, 320]), ...[[-520, -500, -500, 500], [500, -500, 520, 500], [-500, -520, 500, -500], [-500, 500, 500, 520]].map(([x0, y0, x1, y1]) => box([x0, y0, -200], [x1, y1, 320]))];
  const start = '{\n"classname" "info_player_start"\n"origin" "-300 -300 37"\n"angles" "0 0 0"\n}';
  return build([{ file: 'room.map', text: `{\n"classname" "worldspawn"\n${[...walls, ...floor, ...things].join('\n')}\n}\n${start}\n` }], textures);
}
function room(...parts) {
  const { entities, textures: names, models, ...arrays } = drawn(...parts);
  return packMap({ entities, textures: names, models }, arrays);
}
const FLAT = [box([-500, -500, -20], [500, 500, 0])];
const look = async (map) => (await explore({ map, bots: 4, minutes: 8, threads: 2 })).found.map((f) => f.kind);

test('nothing to say about an ordinary room, with a table one can climb', async () => {
  assert.deepEqual(await look(room(FLAT, box([100, 100, 0], [200, 200, 40]))), []);
});

test('a hole too deep to climb out of is found', async () => {
  const around = [box([-500, -500, -200], [100, 500, 0]), box([300, -500, -200], [500, 500, 0]), box([100, -500, -200], [300, 100, 0]), box([100, 300, -200], [300, 500, 0]), box([100, 100, -200], [300, 300, -180])];
  assert.deepEqual(await look(room(around)), ['no way back']);
});

test('a narrow staircase is a way out, wherever it falls between two steps of the survey', async () => {
  // a pit 200 deep, and stairs 40 wide between two walls to climb out of it
  const pit = [box([-500, -500, -220], [500, 500, -200]), box([-500, -500, -200], [0, 500, 0])];
  for (const y of [100, 112, 124, 136]) {
    const stairs = Array.from({ length: 19 }, (_, i) => box([i * 16, y, -200], [(i + 1) * 16, y + 40, -10 * i - 10]));
    const walls = [box([0, y - 8, -200], [320, y, 100]), box([0, y + 40, -200], [320, y + 48, 100])];
    assert.deepEqual(await look(room(pit, ...stairs, ...walls)), [], `stairs at ${y}`);
  }
});

test('a wall that leans is no way out of a hole', async () => {
  const pit = [box([-500, -500, -200], [100, 500, 0]), box([420, -500, -200], [500, 500, 0]), box([100, -500, -200], [420, 100, 0]), box([100, 300, -200], [420, 500, 0]), box([100, 100, -200], [420, 300, -180])];
  for (const [angle, found] of [[40, []], [55, ['no way back']], [75, ['no way back']]]) { // one can walk up the first
    const wide = 180 / Math.tan(angle * Math.PI / 180), slope = side([100, 0, 0], [100, 1, 0], [100 + wide, 0, -180]);
    const told = await look(room(pit, box([100, 100, -180], [100 + Math.round(wide), 300, 0], slope)));
    assert.deepEqual([...new Set(told)], found, `${angle} degrees`); // on the slope and at its foot: the same hole
  }
});

test('a slanted edge that holds a player against the wall is found', async () => {
  const slant = side([455, 0, 40], [455, 1, 40], [480, 0, -3]); // steeper than one can stand on
  assert.ok((await look(room(FLAT, box([300, -500, 0], [480, 500, 40], slant)))).includes('caught'));
});

test('nobody stays in the hollow of the sculpture of the hall, where one could fall crouched', () => {
  for (const map of ['campus', 'ecole']) for (const x of [896, 900, 902]) for (const z of [262, 275]) assert.equal(staysAt(map, [x, 3333.5, z], true), false, `${map}, at ${x}, ${z} high`);
});

test('nobody hangs between a parked car and the invisible wall behind it, at the edge of the halls of residence', () => {
  for (const [y, z] of [[229, 131], [261, 131], [293, 131], [929, 129], [961, 129], [993, 129]]) assert.equal(staysAt('residences', [-3246, y, z], true), false, `at ${y}`);
});

test('an invisible wall leaves the light of a map as it was, and nothing else does', () => {
  const invisible = (block) => block.replaceAll(` ${PAINT} [`, ' clip ['), table = box([100, 100, 0], [200, 200, 40]), was = drawn(FLAT, table);
  was.lighting.fill(77);
  const same = drawn(FLAT, table, invisible(box([300, 300, 0], [340, 340, 90])));
  assert.ok(same.brushes.length > was.brushes.length);
  keepLight(same, was);
  assert.equal(same.lighting, was.lighting);
  for (const other of [drawn(FLAT, table, box([300, 300, 0], [340, 340, 90])), drawn(FLAT, invisible(table)), drawn(FLAT, box([110, 100, 0], [210, 200, 40]))]) assert.throws(() => keepLight(other, was), /light has to be computed again/);
});

test('a face that hesitates between sky and lamp keeps the light it had, one that really changed does not', () => {
  const paint = (map, blue) => { for (let k = 0; k < map.lighting.length; k += 3) map.lighting.set([100, 100, blue], k); map.faceLight = faceLight(map); return map; };
  const was = paint(drawn(FLAT), 106), near = paint(drawn(FLAT), 107), far = paint(drawn(FLAT), 120);
  assert.notDeepEqual(near.faceLight, was.faceLight);
  assert.ok(holdLight(near, was) > 0);
  assert.deepEqual([faceLight(near), near.lighting], [was.faceLight, was.lighting]);
  assert.equal(holdLight(far, was), 0);
  assert.ok(far.lighting.includes(120));
});
