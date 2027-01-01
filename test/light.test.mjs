// The light of the campus is computed for its map: client/render/fine-layout.js says where each face lies in its pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
const { parseMap, FACE_INTS } = await import('../shared/mapdata.js');
const { fineLayout, finePoints, WIDTH } = await import('../client/render/fine-layout.js');
const { AREAS, areaOf, areaAt, inSchool } = await import('../client/render/area.js');
const { MAPS } = await import('../shared/maps.js');
const { PLACES, RENNES, placeAt } = await import('../shared/places.js');
const { PRINTS } = await import('../client/render/fine-print.js'), { folderOf, airAlong, AIR_GLSL } = await import('../client/render/fine.js');

const FINE = Object.keys(MAPS).filter((id) => MAPS[id].fine);
const maps = Object.fromEntries(FINE.map((id) => { const map = parseMap(fs.readFileSync(new URL(`../maps/${MAPS[id].file}.dsm`, import.meta.url))); return [id, { map, layout: fineLayout(map) }]; }));
// width and height of a WebP picture
const size = (name) => {
  const b = fs.readFileSync(new URL(`../client/assets/light/${name}.webp`, import.meta.url)), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
};

test('both campuses have their light', () => assert.deepEqual(FINE, ['campus', 'rennes']));

for (const [id, { map, layout }] of Object.entries(maps)) {
  test(`${id}: its light was computed for the faces that its map has now`, () => {
    const again = `the map has changed: ${id === 'campus' ? '' : `MAP=${id} `}npm run light, with Blender`, folder = folderOf(id);
    assert.equal(PRINTS[id], layout.print, again);
    assert.deepEqual(size(`${folder}walls`), [WIDTH, layout.height]);
    assert.deepEqual(size(`${folder}sun`), [WIDTH, layout.height]);
    const [nx, ny, nz] = finePoints(areaOf(map)).map((a) => a.length);
    assert.deepEqual(size(`${folder}air`), [nx * 3, ny * nz]);
  });

  test(`${id}: each face has its own place in the light, and nothing leaves the picture`, () => {
    const taken = new Uint8Array(WIDTH * layout.height);
    for (const { fi, x, y, w, h, e } of layout.faces.values()) {
      assert.ok(x >= e && y >= e && x + w + e <= WIDTH && y + h + e <= layout.height, `face ${fi}`);
      for (let j = y - e; j < y + h + e; j++) for (let i = x - e; i < x + w + e; i++) {
        assert.equal(taken[j * WIDTH + i], 0, `face ${fi} over another one at ${i}, ${j}`);
        taken[j * WIDTH + i] = 1;
      }
    }
    assert.ok(layout.faces.size > { campus: 20000, rennes: 10000 }[id]);
  });

  test(`${id}: the page finds the light in the air where it was computed`, () => {
    const { air } = areaOf(map), parts = airAlong(air), first = [0, 5, 8, 9];
    assert.ok(AIR_GLSL.includes(`uniform vec3 airAlong[${parts.length}];`));
    finePoints({ air }).forEach((points, axis) => points.forEach((v, i) => {
      const at = parts.slice(first[axis], first[axis + 1]).reduce((sum, { x, y, z }) => sum + Math.min(Math.max(v - x, 0), y) * z, 0); // as airPlace
      assert.ok(Math.abs(at - i) < 1e-6, `axis ${axis}: point ${i}, at ${v}, is read at ${at}`);
    }));
  });
}

test('at Rennes the thin bars of the windows draw whole shadows on the floors: the sun indoors comes with the light computed ahead', () => {
  const { map, layout } = maps.rennes, { shade: { x, y, z } } = areaOf(map), rooms = {};
  const shaded = (at) => assert.ok(at[0] > x[0] && at[0] < x[1] && at[1] > y[0] && at[1] < y[1] && at[2] < z, `what stands at ${at} is left out of the shadows of outdoors`);
  for (const { fi, sharp, outdoor } of layout.faces.values()) {
    const first = map.faceInts[fi * FACE_INTS] * 3, at = Array.from(map.verts.subarray(first, first + 3)), room = placeAt(RENNES, ...at);
    if (room) shaded(at);
    if (outdoor) continue;
    assert.ok(sharp, `face ${fi}, at ${at}`);
    if (room) rooms[room] = (rooms[room] ?? 0) + 1;
  }
  assert.ok(rooms['Bibliothèque'] > 20 && rooms['Cafétéria'] > 20, JSON.stringify(rooms));
  const trees = map.entities.filter((e) => e.classname === 'env_tree');
  assert.ok(trees.length > 100);
  for (const { origin } of trees) shaded(origin.split(' ').map(Number));
});

test('where a thing stands tells which campus it is on', () => {
  for (const [id, { map }] of Object.entries(maps)) {
    assert.equal(areaOf(map), AREAS[id]);
    for (let i = 0; i < map.verts.length; i += 3) assert.equal(areaAt(map.verts[i]), AREAS[id]);
  }
});

test('the page reads the light with the scale it was written with', () => {
  const [written, read] = ['../tools/scene/finish.py', '../client/render/fine.js'].map((f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
  const values = (text) => Object.fromEntries([...text.matchAll(/\b(DIM|RANGE|TINT|STEEP)\b(?:, (RANGE))? = ([\d.]+)(?:, ([\d.]+))?/g)].flatMap(([, a, b, x, y]) => (b ? [[a, Number(x)], [b, Number(y)]] : [[a, Number(x)]])));
  assert.deepEqual(values(read), values(written));
  assert.equal(Object.keys(values(read)).length, 4);
});

test('the light in the air is known in every place of the school, for the furniture and the people there', () => {
  for (const [area, places] of [[AREAS.campus, PLACES], [AREAS.rennes, RENNES]]) {
    const [xs, ys] = finePoints(area);
    for (const [name, x0, y0, x1, y1] of places) if (inSchool(x0)) assert.ok(x0 >= xs[0] && x1 <= xs.at(-1) && y0 >= ys[0] && y1 <= ys.at(-1), `${name}: the light of somewhere else`);
  }
  const [xs] = finePoints(AREAS.campus);
  const room = PLACES.find(([name]) => name === 'La fosse'), inside = xs.filter((x) => x > room[1] && x < room[3]);
  assert.ok(inside.length > 15, 'and closely in the lab, where the lamps hang low');
});

test('the page never takes the light of an older version that the browser has kept', async () => {
  const asked = [], { fetch } = globalThis;
  globalThis.fetch = async (url, how) => { asked.push([url, how?.cache]); return { ok: false, status: 404 }; };
  try {
    const { fetched } = await import('../client/render/fine.js');
    for (const name of ['walls', 'sun', 'air', 'shine']) await assert.rejects(fetched(name));
  } finally { globalThis.fetch = fetch; }
  assert.deepEqual(asked, ['walls', 'sun', 'air', 'shine'].map((name) => [`/client/assets/light/${name}.webp`, 'no-cache']));
});
