// The light of the campus is computed for its map: client/render/fine-layout.js says where each face lies in its pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
const { parseMap } = await import('../shared/mapdata.js');
const { fineLayout, finePoints, WIDTH } = await import('../client/render/fine-layout.js');
const { LIGHT } = await import('../client/render/area.js');
const { PLACES } = await import('../shared/places.js');
const { PRINT } = await import('../client/render/fine-print.js');

const map = parseMap(fs.readFileSync(new URL('../maps/campus.dsm', import.meta.url)));
const layout = fineLayout(map);
// width and height of a WebP picture
const size = (name) => {
  const b = fs.readFileSync(new URL(`../client/assets/light/${name}.webp`, import.meta.url)), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
};

test('the light of the campus was computed for the faces that the map has now', () => {
  assert.equal(PRINT, layout.print, 'the map of the campus has changed: npm run light, with Blender');
  assert.deepEqual(size('walls'), [WIDTH, layout.height]);
  assert.deepEqual(size('sun'), [WIDTH, layout.height]);
  const [nx, ny, nz] = finePoints().map((a) => a.length);
  assert.deepEqual(size('air'), [nx * 3, ny * nz]);
});

test('each face of the campus has its own place in the light, and nothing leaves the picture', () => {
  const taken = new Uint8Array(WIDTH * layout.height);
  for (const { fi, x, y, w, h, e } of layout.faces.values()) {
    assert.ok(x >= e && y >= e && x + w + e <= WIDTH && y + h + e <= layout.height, `face ${fi}`);
    for (let j = y - e; j < y + h + e; j++) for (let i = x - e; i < x + w + e; i++) {
      assert.equal(taken[j * WIDTH + i], 0, `face ${fi} over another one at ${i}, ${j}`);
      taken[j * WIDTH + i] = 1;
    }
  }
  assert.ok(layout.faces.size > 20000);
});

test('the page reads the light with the scale it was written with', () => {
  const [written, read] = ['../tools/scene/finish.py', '../client/render/fine.js'].map((f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
  const values = (text) => Object.fromEntries([...text.matchAll(/\b(DIM|RANGE|TINT|STEEP)\b(?:, (RANGE))? = ([\d.]+)(?:, ([\d.]+))?/g)].flatMap(([, a, b, x, y]) => (b ? [[a, Number(x)], [b, Number(y)]] : [[a, Number(x)]])));
  assert.deepEqual(values(read), values(written));
  assert.equal(Object.keys(values(read)).length, 4);
});

test('the light in the air is known in every place of the school, for the furniture and the people there', () => {
  const [xs, ys] = finePoints();
  for (const [name, x0, y0, x1, y1] of PLACES) if (x0 > LIGHT.school) assert.ok(x0 >= xs[0] && x1 <= xs.at(-1) && y0 >= ys[0] && y1 <= ys.at(-1), `${name}: the light of somewhere else`);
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
