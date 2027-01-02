// The shadow of a body lies on what is under it: client/render/evening.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
const { flatShadow, JOINTS, lay, castShadow, layShadow, liftShadow, poseShadow } = await import('../client/render/evening.js');

const LONG = 200, away = [1, 0];
// ground: the height of the floor at a place of the map, null where there is none
const on = (floor) => (x, y, from, to) => { const h = floor(x, y); return h !== null && h <= from && h >= to ? h : null; };
const points = (out, feet) => Array.from({ length: out.length / 3 }, (_, i) => {
  const strip = i >= 13, [across, up, t] = out.subarray(i * 3, i * 3 + 3), along = strip ? t * LONG : t;
  return { strip, x: feet[0] + away[0] * along + away[1] * across, y: feet[1] + away[1] * along - away[0] * across, z: feet[2] + up };
});
const laid = (floor, feet) => { const out = flatShadow(), how = lay(out, on(floor), feet, away, LONG); return { high: how?.high ?? null, level: how?.level, all: points(out, feet) }; };

test('on a level floor the shadow is whole, and flat', () => {
  const { high, level, all } = laid(() => 10, [0, 0, 10]);
  assert.deepEqual([high, level], [0, true]);
  assert.ok(all.every((p) => p.z === 10));
  assert.ok(Math.max(...all.map((p) => p.x)) === LONG && Math.max(...all.filter((p) => !p.strip).map((p) => Math.hypot(p.x, p.y))) > 21.9);
});

test('on a table, it stops where the table does', () => {
  const table = (x, y) => (Math.abs(x) <= 55 && Math.abs(y) <= 16 ? 29 : 0);
  for (const feet of [[0, 0, 29], [30, 8, 29], [-50, -14, 29]]) {
    const { high, all } = laid(table, feet);
    assert.equal(high, 0);
    for (const p of all) assert.ok(p.z === 29 && Math.abs(p.x) <= 55.01 && Math.abs(p.y) <= 16.01, `a point in the air at ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    assert.ok(Math.max(...all.map((p) => p.x)) > 54, 'up to the edge');
  }
});

test('on stairs it is folded on each step, up and down, straight or askew', () => {
  for (const [name, stairs] of Object.entries({
    down: (x) => -8 * Math.floor(x / 14), up: (x) => 8 * Math.floor(x / 14), askew: (x, y) => 8 * Math.floor((x + y * 0.8) / 18), 'askew, down': (x, y) => -7 * Math.floor((x - y * 0.5) / 15), after: (x) => (x < 90 ? 0 : 8 * Math.floor((x - 76) / 14)),
  })) for (const feet of [[3, 0], [8, 5], [-20, 11]]) {
    const z = stairs(...feet), { high, all } = laid(stairs, [...feet, z]);
    assert.equal(high, 0);
    // on a step, or right at its edge
    for (const p of all) assert.ok([0, 0.1, -0.1].some((d) => Math.abs(p.z - stairs(p.x + d, p.y)) < 0.01), `${name}: ${p.z} at ${p.x.toFixed(1)} ${p.y.toFixed(1)}, a step at ${stairs(p.x, p.y)}`);
    // the middle of it is whole: from one point to the next, either along a step or straight up its front
    const middle = all.filter((p, i) => p.strip && (i - 13) % 3 === 1);
    for (const [i, q] of middle.slice(1).entries()) assert.ok(Math.abs(q.z - middle[i].z) < 0.01 || Math.hypot(q.x - middle[i].x, q.y - middle[i].y) < 0.11, `${name}: a slope between two steps`);
    assert.ok(middle.at(-1).x - feet[0] > 150, `${name}: it stops after ${(middle.at(-1).x - feet[0]).toFixed(0)}`);
  }
});

test('on a slope it lies along it, and somebody who jumps leaves it on the ground', () => {
  const slope = (x) => x * 0.2, { all: along } = laid(slope, [0, 0, 0]);
  for (const p of along) assert.ok(Math.abs(p.z - slope(p.x)) < 0.3, `${p.z} for ${slope(p.x)}`);
  assert.ok(Math.max(...along.map((p) => p.x)) > 199);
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
  for (const [x, y, from] of [[tx, ty, 300], [0, -2010, 180], [60, -2017, 180], [-120, -2042, 180], [100, -2600, 180], [40, -700, 300]]) {
    const z = ground(x, y, from, from - 200);
    if (z === null) continue;
    seen++;
    const out = flatShadow(), feet = [x, y, z];
    assert.ok(Math.abs(lay(out, ground, feet, away, LONG).high) < 0.1);
    for (const p of points(out, feet)) { // a little nearer: right on the face of a wall is inside it
      const h = ground(p.x + (feet[0] - p.x) * 0.02, p.y + (feet[1] - p.y) * 0.02, p.z + 14, p.z - 6);
      assert.ok(h !== null, `in the air at ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}, from ${feet.map(Math.round)}`);
    }
  }
  assert.ok(seen >= 5, `${seen} places`);
});

test('on the steps of the south entrance, it goes up them, one after the other', () => {
  const { world } = openMap('campus'), mesh = castShadow(), sun = mesh.material.uniforms.sunDir.value, was = sun.clone();
  sun.set(-0.5, 0.35, 0.6).normalize(); // low, in the back of whoever comes in
  for (const x of [-140, 0, 63, 180]) {
    assert.ok(layShadow(mesh, world, [x, -2017, 151.8]));
    const out = mesh.onGround.spots.value, heights = new Set(Array.from({ length: 24 }, (_, j) => Math.round(out[(13 + j * 3 + 1) * 3 + 1])));
    assert.ok(heights.size >= 4, `at ${x}: ${[...heights].join(', ')}`);
    assert.ok(!layShadow(mesh, world, [x + 0.5, -2017, 151.8]), 'not laid again for half a unit');
    assert.deepEqual(mesh.onGround.laid.value.toArray(), [x, 151.8, 2017, 1], 'and it stays on the steps meanwhile');
  }
  sun.copy(was);
});

test('it stays under whoever nobody lays it for: a player of football, somebody far away, even after the steps', () => {
  const { world } = openMap('campus'), mesh = castShadow(), { spots, high, laid } = mesh.onGround;
  const follows = () => laid.value.w === 0 && high.value === 0 && mesh.visible && spots.value.every((v, i) => v === flatShadow()[i]); // w: 1 where it was laid, 0 at the feet
  assert.ok(follows(), 'one that was never laid');
  layShadow(mesh, world, [0, -2017, 151.8]);
  assert.ok(!follows());
  liftShadow(mesh);
  assert.ok(follows(), 'once far away');
  assert.ok(layShadow(mesh, world, [0, -2017, 151.8]), 'and it is laid again when they come back');
});

test('on steps that go down, the front of a step is not drawn through the step for whoever looks from above', () => {
  const mesh = castShadow(), index = mesh.geometry.index.array, out = flatShadow();
  assert.equal(mesh.material.side, 0, 'one side only');
  lay(out, on((x) => -8 * Math.floor(x / 14)), [3, 0, 0], away, LONG);
  // as the vertex shader places them, the shadow leading to +x
  const place = (i) => [i < 13 ? out[i * 3 + 2] : out[i * 3 + 2] * LONG, out[i * 3 + 1], out[i * 3]], sub = (a, b) => a.map((x, k) => x - b[k]);
  let treads = 0, fronts = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => place(index[i + k])), u = sub(b, a), v = sub(c, a), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], size = Math.hypot(...n);
    if (size < 0.01) continue;
    if (n[1] / size > 0.5) treads++; else { fronts++; assert.ok(n[0] / size > 0.9, `a front that faces ${n.map((x) => (x / size).toFixed(1))}`); }
  }
  assert.ok(treads > 20 && fronts > 10, `${treads} on steps, ${fronts} in front of them`);
});

test('whoever sits on the grass has the shadow of somebody who sits, and lies, of somebody who lies', () => {
  const { world } = openMap('campus'), mesh = castShadow(), { posed, bones, box, tilt } = mesh.onGround, sun = mesh.material.uniforms.sunDir.value, was = sun.clone(), feet = [-4598, -2765, 60];
  sun.set(0.8, 0.36, 0.48).normalize(); // the shadow goes to -x and -z
  const throws = 70 * Math.hypot(0.8, 0.48) / 0.36, limbs = (head, neck, pelvis, ...rest) => [pelvis, neck, head, ...rest];
  const sits = limbs([0, 33, 0], [0, 28, 0], [0, 5, 0], [6, 20, 10], [-6, 20, 10], [6, 3, 20], [-6, 3, 20], [4, 14, 16], [-4, 14, 16]);
  assert.equal(sits.length, JOINTS.length);
  poseShadow(mesh, sits, world, feet);
  assert.equal(posed.value, 1);
  assert.deepEqual(bones.value[2].toArray().map(Math.round), [0, 33], 'the head is right over them: its shadow is as far as it is high');
  assert.ok(box.value.w < throws * 0.7 && box.value.w > throws * 0.45, `it ends ${box.value.w.toFixed(0)} units away, and that of somebody who stands ${throws.toFixed(0)}`);
  assert.ok(box.value.z < -10, 'the feet are on the side of the sun');
  assert.ok(Math.hypot(...tilt.value.toArray()) < 0.1, 'the lawn is nearly level');
  // head to the left of the light, feet to its right
  const [ax, az] = [-0.8, -0.48].map((v) => v / Math.hypot(0.8, 0.48)), along = (d, up) => [-az * d, up, ax * d];
  poseShadow(mesh, limbs(along(30, 5), along(24, 5), along(0, 5), along(-16, 12), along(-16, 12), along(-28, 2), along(-28, 2), along(32, 3), along(32, 3)), world, feet);
  assert.ok(box.value.y - box.value.x > 75 && box.value.w < throws * 0.4, `${box.value.toArray().map(Math.round)}: as long as they are, and short`);
  poseShadow(mesh, null, world, feet);
  assert.equal(posed.value, 0, 'on their feet again');
  sun.copy(was);
});
