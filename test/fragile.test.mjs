// Bottles and cups that bullets break: only what the bullet goes through disappears, and it comes back at the next round.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { parseMap } from '../shared/mapdata.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const THREE = await import('../vendor/three.module.js');
const { furnish } = await import('../client/objects/index.js');
const { Fragile, letGoOfIndexes } = await import('../client/render/fragile.js');
const { sentOnce } = await import('../client/render/memory.js');
const { Surfaces, surfaceOf } = await import('../client/render/marks.js');

// A turned table, as world.js draws it. sent: what the graphics card holds.
function room() {
  const entities = [{ classname: 'env_prop', kind: 'coffee', origin: '100 200 17', angles: '0 30 0' }, { classname: 'env_prop', kind: 'coffee', origin: '300 200 17' }];
  const fragile = new Fragile(), meshes = [...furnish(entities, () => [0, 0], 2)].filter(Boolean).map((b) => {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(b.pos, 3)).setIndex(new THREE.BufferAttribute(b.idx, 1));
    sentOnce(g);
    const sent = g.index.array.slice();
    g.index.onUploadCallback(); // the card has it: the page lets go
    fragile.add(g.index, b.breaks);
    return { index: g.index, sent, was: sent.slice(), pos: b.pos };
  });
  const draw = () => { for (const m of meshes) { for (const { start, count } of m.index.updateRanges) m.sent.set(m.index.array.subarray(start, start + count), start); m.index.clearUpdateRanges(); } letGoOfIndexes(); };
  return { fragile, meshes, draw };
}
const gone = (m) => { const at = []; for (let i = 0; i < m.was.length; i++) if (m.sent[i] !== m.was[i]) at.push(m.was[i]); return at; };

test('a bullet breaks what it goes through, and nothing around it', () => {
  const { fragile, meshes, draw } = room();
  assert.ok(fragile.things.size >= 4, 'cups and bottles on both tables');
  const [key, { base, top, r }] = [...fragile.things].find(([, t]) => t.look !== 'cup'), z = (base[2] + top[2]) / 2;
  assert.deepEqual(fragile.onRay([base[0] - 50, base[1], top[2] + 5], [base[0] + 50, base[1], top[2] + 5]), [], 'over it');
  assert.ok(!fragile.onRay([base[0], base[1] - 50, z], [base[0], base[1] - 5, z]).some((h) => h.key === key), 'stopped before it');
  assert.ok(fragile.onRay([base[0], base[1], top[2] + 90], [base[0], base[1], base[2]]).some((h) => h.key === key), 'from straight above');
  assert.ok(fragile.onRay([base[0] - 3, base[1] - 3, z], [base[0] + 3, base[1] + 3, z]).some((h) => h.key === key));
  fragile.smash(key);
  draw();
  const points = meshes.flatMap((m) => gone(m).map((v) => [m.pos[v * 3], -m.pos[v * 3 + 2], m.pos[v * 3 + 1]]));
  assert.ok(points.length > 20, 'it disappears');
  for (const [x, y, h] of points) assert.ok(Math.hypot(x - base[0], y - base[1]) < r + 0.1 && h > base[2] - 0.1 && h < top[2] + 0.1, 'and nothing else');
  assert.ok(!fragile.onRay([base[0] - 3, base[1] - 3, z], [base[0] + 3, base[1] + 3, z]).some((h) => h.key === key), 'once');
  assert.ok(meshes.every((m) => !m.index.array.length), 'the page keeps no copy of the furniture');
  fragile.mend();
  draw();
  assert.ok(meshes.every((m) => !gone(m).length), 'whole again at the next round');
});

test('broken things stay broken in the other version of the furniture', () => {
  const { fragile } = room(), [key] = fragile.things.keys();
  fragile.smash(key);
  const index = new THREE.BufferAttribute(new Uint16Array([1, 2, 3, 4, 5, 6]), 1), { base, top, r, look } = fragile.things.get(key);
  fragile.add(index, [{ key, base, top, r, look, from: 3, triangles: index.array.slice(3, 6) }]);
  assert.deepEqual([...index.array], [1, 2, 3, 0, 0, 0]);
});

test('a bullet knows what it met', () => {
  for (const [name, kind] of [['murblanc', 'plaster'], ['C1A1_DR1B', 'wood'], ['inox', 'metal'], ['vitres_nord', 'glass'], ['grass', 'soft'], ['sign_entrees', 'metal'], ['{treeline', 'soft'], ['c1a4_silo2b', 'plaster']]) assert.equal(surfaceOf(name), kind, name);
  const map = parseMap(fs.readFileSync(new URL('../maps/de_supelec.dsm', import.meta.url))), surfaces = new Surfaces(map);
  let known = 0;
  const { firstface, numfaces } = map.models[0];
  for (let fi = firstface; fi < firstface + numfaces; fi += 50) {
    const v = map.faceInts[fi * 6], n = map.faceInts[fi * 6 + 1], p = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < n; i++) s += map.verts[(v + i) * 3 + k]; return s / n; });
    if (surfaces.at(0, p, [...map.faceFloats.subarray(fi * 19, fi * 19 + 3)])) known++;
  }
  const board = map.entities.find((e) => e.kind === 'board' && e.look?.startsWith('70x69x28 fabric')), o = board.origin.split(' ').map(Number), a = Number(board.angles.split(' ')[1]) * Math.PI / 180;
  const { at, normal } = surfaces.onBoard([o[0] - Math.sin(a) * 3, o[1] + Math.cos(a) * 3, o[2] + 60]);
  assert.ok(Math.abs(Math.hypot(at[0] - o[0], at[1] - o[1]) - 1.4) < 0.01 && normal[0] * (at[0] - o[0]) + normal[1] * (at[1] - o[1]) > 0, 'on the cloth of a display board, on the side it came from');
  assert.equal(surfaces.onBoard([o[0], o[1], o[2] + 10]), null, 'not between its feet');
  assert.ok(known >= Math.ceil(numfaces / 50) * 0.99, `${known} faces found`);
});
