// What the walls and the floors of the school are made of: the same from one side of a corridor to the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
const { FACE_INTS, FACE_FLOATS } = await import('../shared/mapdata.js');
const { lookOf, inSports } = await import('../client/render/interior.js');
globalThis.Path2D ??= class {}; // drawn textures are described with it
const { PHOTO, inLight } = await import('../client/render/materials.js');
const { map } = openMap('campus');

// The large faces seen from the middle of a corridor, on one side then on the other.
function* faces() {
  const { faceInts: I, faceFloats: F, verts } = map, { firstface, numfaces } = map.models[0];
  for (let fi = firstface; fi < firstface + numfaces; fi++) {
    const o = fi * FACE_INTS, pts = Array.from({ length: I[o + 1] }, (_, k) => verts.subarray((I[o] + k) * 3, (I[o] + k) * 3 + 3));
    const [lo, hi] = [Math.min, Math.max].map((f) => [0, 1, 2].map((c) => f(...pts.map((p) => p[c]))));
    yield { name: map.textures[I[o + 2]].name.toLowerCase(), n: [...F.subarray(fi * FACE_FLOATS, fi * FACE_FLOATS + 3)], lo, hi };
  }
}
const all = [...faces()], look = (f) => lookOf(f.name, f.lo, f.hi, f.n, true)?.look ?? f.name;
const plain = new Set(['fifties_wall03', 'murblanc', 'generic99', 'enjoy', 'enjoymirror', 'enjoyblak', 'enjoyblakmirror']); // every white plaster of the school in the sources

test('switching materials keeps the same courses on the boards and the projector in Janet', () => {
  const boards = all.filter((f) => f.name === 'chalkboard');
  for (const fine of [false, true]) {
    const names = boards.map((f) => lookOf(f.name, f.lo, f.hi, f.n, fine)?.look ?? f.name);
    assert.deepEqual(names.filter((name) => name !== 'chalkboard').sort(), ['board_analog', 'board_solid', 'board_ss2', 'janet_screen']);
    assert.equal(names[boards.findIndex((f) => f.lo[1] > 4100)], 'janet_screen');
  }
});

test('the plaster of a corridor is the same on both sides', () => {
  for (const [x0, y0, x1, y1] of [[-1168, -246, -963, 481], [1061, -245, 1266, 481], [981, 1234, 1163, 3026]]) {
    const across = x1 - x0 < y1 - y0 ? 0 : 1, sides = [new Set(), new Set()];
    for (const f of all) {
      if (Math.abs(f.n[across]) < 0.9 || !plain.has(f.name) || f.lo[2] < 230 || f.hi[2] > 420) continue;
      if (f.hi[0] < x0 - 4 || f.lo[0] > x1 + 4 || f.hi[1] < y0 || f.lo[1] > y1) continue;
      sides[f.n[across] > 0 ? 0 : 1].add(look(f));
    }
    assert.deepEqual([...sides[0]], [...sides[1]], `the corridor at ${x0} ${y0}`);
    assert.equal(sides[0].size, 1, `one paint only at ${x0} ${y0}: ${[...sides[0]]}`);
  }
});

test('white walls have the same paint everywhere in the school, but in the gym', () => {
  const other = all.filter((f) => plain.has(f.name) && f.lo[0] > -2100 && Math.abs(f.n[2]) < 0.1 && !inSports(f.lo, f.hi, f.n) && look(f) !== 'hall_wall');
  assert.deepEqual([...new Set(other.map((f) => `${f.name} ${look(f)}`))], []);
});

test('the path to the school is of red concrete, and the floors of pale stone', () => {
  const looks = (name) => new Set(all.filter((f) => f.name === name && f.n[2] > 0.9 && f.lo[0] > -2200).map(look));
  assert.deepEqual([...looks('red_concrete')], ['forecourt']);
  assert.deepEqual([...looks('tnnl_crt1b')], ['hall_floor']);
});

// Their light is not the one of the campus: a tint chosen under the latter makes the orange panels of the school salmon pink.
test('a match shows the drawn materials in their own colour', () => {
  const drawn = ['murrouge', 'murorange', 'murvert', 'tnnl_crt1b', 'c1a1_flr2c', 'tk_fabricblu'];
  for (const name of drawn) assert.deepEqual(inLight(PHOTO[name], null).tint, [1, 1, 1], name);
  assert.deepEqual(inLight(PHOTO.inox, null).tint, [1, 1, 1]);
  assert.notDeepEqual(inLight(PHOTO.murrouge, {}).tint, [1, 1, 1], 'the campus has its own');
  assert.equal(inLight(undefined, {}), undefined);
});
