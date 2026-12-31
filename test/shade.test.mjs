// The shadow of a body lies on what is under it: client/render/evening.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
const { flatShadow, lay } = await import('../client/render/evening.js');

const LONG = 200, away = [1, 0];
// ground: the height of the floor at a place of the map, null where there is none
const on = (floor) => (x, y, from, to) => { const h = floor(x, y); return h !== null && h <= from && h >= to ? h : null; };
const points = (out, feet) => Array.from({ length: out.length / 3 }, (_, i) => {
  const strip = i >= 25, [across, up, t] = out.subarray(i * 3, i * 3 + 3), along = strip ? t * LONG : t;
  return { strip, x: feet[0] + away[0] * along + away[1] * across, y: feet[1] + away[1] * along - away[0] * across, z: feet[2] + up };
});
const laid = (floor, feet) => { const out = flatShadow(), high = lay(out, on(floor), feet, away, LONG); return { high, all: points(out, feet) }; };

test('on a level floor the shadow is whole, and flat', () => {
  const { high, all } = laid(() => 10, [0, 0, 10]);
  assert.equal(high, 0);
  assert.ok(all.every((p) => p.z === 10));
  assert.ok(Math.max(...all.map((p) => p.x)) === LONG && Math.max(...all.filter((p) => !p.strip).map((p) => Math.hypot(p.x, p.y))) > 21.9);
});

test('on a table, it stops where the table does', () => {
  const table = (x, y) => (Math.abs(x) <= 55 && Math.abs(y) <= 16 ? 29 : 0);
  for (const feet of [[0, 0, 29], [30, 8, 29], [-50, -14, 29]]) {
    const { high, all } = laid(table, feet);
    assert.equal(high, 0);
    for (const p of all) assert.ok(p.z === 29 && Math.abs(p.x) <= 55.01 && Math.abs(p.y) <= 16.01, `a point in the air at ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    assert.ok(Math.max(...all.map((p) => p.x)) > 53, 'up to the edge');
  }
});

test('on stairs and slopes it follows them, and somebody who jumps leaves it on the ground', () => {
  const stairs = (x) => -8 * Math.floor(x / 14), slope = (x) => x * 0.2;
  for (const p of laid(stairs, [3, 0, 0]).all) assert.ok(Math.abs(p.z - stairs(p.x)) <= 8, `${p.z} over a step at ${stairs(p.x)}`);
  for (const p of laid(slope, [0, 0, 0]).all) assert.ok(Math.abs(p.z - slope(p.x)) < 0.01);
  const { high, all } = laid(() => 0, [0, 0, 45]);
  assert.equal(high, 45);
  assert.ok(all.every((p) => p.z === 0));
  assert.equal(laid(() => null, [0, 0, 500]).high, null, 'nothing below');
});

test('in front of a wall it stops', () => {
  const { all } = laid((x) => (x > 60 ? 1000 : 0), [0, 0, 0]);
  assert.ok(all.every((p) => p.z === 0 && p.x <= 60.01));
});

test('on a table of the cafeteria, on the steps of the south entrance and on the forecourt, no point of it is in the air', () => {
  const { map, world } = openMap('campus');
  const ground = (x, y, from, to) => { const t = world.traceLine([x, y, from], [x, y, to]); return t.startsolid || t.fraction === 1 ? null : t.endpos[2]; };
  const table = map.entities.find((e) => e.kind === 'bistro' || e.kind === 'table'), [tx, ty] = table.origin.split(' ').map(Number);
  let seen = 0;
  for (const [x, y, from] of [[tx, ty, 300], [0, -2090, 300], [60, -2110, 300], [-120, -2140, 300], [100, -2600, 300], [40, -700, 300]]) {
    const z = ground(x, y, from, from - 200);
    if (z === null) continue;
    seen++;
    const out = flatShadow(), feet = [x, y, z];
    assert.ok(Math.abs(lay(out, ground, feet, away, LONG)) < 0.1);
    for (const p of points(out, feet)) { // a little nearer: right on the face of a wall is inside it
      const h = ground(p.x + (feet[0] - p.x) * 0.02, p.y + (feet[1] - p.y) * 0.02, p.z + 14, p.z - 6);
      assert.ok(h !== null, `in the air at ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}, from ${feet.map(Math.round)}`);
    }
  }
  assert.ok(seen >= 5, `${seen} places`);
});
