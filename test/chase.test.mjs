// The cameras behind somebody: they never look through a wall, nor from inside a body.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
const { parseMap } = await import('../shared/mapdata.js');
const { World } = await import('../shared/collision.js');
const { angleVectors } = await import('../shared/pmove.js');
const { ChaseCamera, DeathCamera } = await import('../client/chase.js');
const THREE = await import('/vendor/three.module.js');

const world = new World(parseMap(fs.readFileSync(new URL('../maps/campus.dsm', import.meta.url))));
const { places, routes } = JSON.parse(fs.readFileSync(new URL('../maps/campus.paths.json', import.meta.url)));

const near = 2, tall = near * Math.tan(37 * Math.PI / 180), wide = tall * 19.5 / 9; // of the game: main.js
function throughWall(at, pitch, yaw) {
  const { forward, right } = angleVectors(pitch, yaw), over = new THREE.Vector3(...right).cross(new THREE.Vector3(...forward)).toArray();
  return [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => world.traceLine(at, at.map((v, i) => v + forward[i] * near + right[i] * wide * a + over[i] * tall * b)).fraction < 1);
}

test('the camera behind the player does not see through walls, pillars and ceilings', () => {
  const spots = [...Object.values(routes).flat(), ...places.flatMap(({ spots }) => spots.flat())], bad = [], chase = new ChaseCamera();
  let views = 0;
  spots.forEach(([x, y, z], n) => {
    const eye = [x + 0.3, y + 0.3, z + 64], yaw = n * 137.5 % 360, pitch = n * 0.7548 % 1 * 70 - 20;
    chase.reset();
    const at = chase.place(world, eye, pitch, yaw, 1, n % 2);
    views++;
    if (throughWall(at, pitch, yaw)) bad.push([x, y, z, yaw, pitch].map(Math.round).join(' '));
  });
  assert.ok(views > 2000, `${views} views`);
  assert.ok(bad.length < views / 1000, `${bad.length} of ${views} views go through a wall: ${bad.slice(0, 5).join('; ')}`);
});

test('nothing beside the head brings the camera to the neck while the way behind is free', () => {
  // the top of a door beside the shoulder, as when one jumps next to it: it is not in the way
  const box = { lo: [-6, -40, 75], hi: [6, -16.5, 90] };
  const traceLine = (from, to) => {
    let enter = 0, leave = 1;
    for (let c = 0; c < 3; c++) {
      const d = to[c] - from[c];
      if (Math.abs(d) < 1e-9) { if (from[c] <= box.lo[c] || from[c] >= box.hi[c]) return { fraction: 1 }; continue; }
      const [s, t] = [(box.lo[c] - from[c]) / d, (box.hi[c] - from[c]) / d].sort((p, q) => p - q);
      enter = Math.max(enter, s); leave = Math.min(leave, t);
    }
    return { fraction: enter < leave ? enter : 1 };
  };
  const chase = new ChaseCamera(), far = [];
  for (let height = 50; height < 80; height += 0.5) { chase.reset(); chase.place({ traceLine }, [0, 0, height], 0, 0, 1); far.push(chase.far); }
  assert.ok(Math.min(...far) > 90, `${Math.min(...far)} behind the player`);
});

test('whoever is put out sees the room from behind their body, never from inside it', () => {
  const spots = [...Object.values(routes).flat(), ...places.flatMap(({ spots }) => spots.flat())].filter((_, n) => n % 10 === 0), inside = [], bad = [], far = [];
  let views = 0;
  spots.forEach(([x, y, z], n) => {
    const body = [x + 0.3, y + 0.3, z + 36], by = n % 5 ? [x + 300 * Math.cos(n), y + 300 * Math.sin(n), z + 36] : null, fallen = new DeathCamera(), dt = 0.2;
    for (let t = 0; t < 2; t += dt) {
      const { at, pitch, yaw } = fallen.place(world, body, by, n * 137.5 % 360, dt), here = [x, y, z, yaw, pitch].map(Math.round).join(' ');
      views++;
      if (Math.hypot(...at.map((v, i) => v - body[i])) < 40) inside.push(here);
      if (throughWall(at, pitch, yaw)) bad.push(here);
    }
    far.push(fallen.far);
  });
  far.sort((a, b) => a - b);
  assert.ok(views > 10000, `${views} views`);
  assert.deepEqual(inside, []);
  assert.ok(bad.length < views / 1000, `${bad.length} of ${views} views go through a wall: ${bad.slice(0, 5).join('; ')}`);
  assert.ok(far[far.length >> 1] > 150, `${far[far.length >> 1]} away in the middle`);
});

test('the camera of whoever is put out looks at who did it, and turns with them', () => {
  const open = { traceLine: () => ({ fraction: 1 }) }, fallen = new DeathCamera(), body = [0, 0, 36];
  let view = fallen.place(open, body, [300, 0, 36], 200, 1 / 60);
  assert.deepEqual([view.yaw, view.at.map(Math.round)], [0, [-64, 0, 53]]);
  for (let i = 0; i < 120; i++) view = fallen.place(open, body, [0, 300, 36], 200, 1 / 60);
  assert.ok(Math.abs(view.yaw - 90) < 0.01 && view.at[1] < -160, `${view.yaw}, ${view.at}`);
  fallen.reset();
  view = fallen.place(open, body, null, 200, 1 / 60);
  assert.ok(view.yaw === 200 && view.pitch === 30, 'nobody did it: down on the body, where one looked');
});
