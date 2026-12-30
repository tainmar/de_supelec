// The camera behind the player, on the campus: it never looks through a wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
const { parseMap } = await import('../shared/mapdata.js');
const { World } = await import('../shared/collision.js');
const { angleVectors } = await import('../shared/pmove.js');
const { ChaseCamera } = await import('../client/chase.js');
const THREE = await import('/vendor/three.module.js');

const world = new World(parseMap(fs.readFileSync(new URL('../maps/campus.dsm', import.meta.url))));
const { places, routes } = JSON.parse(fs.readFileSync(new URL('../maps/campus.paths.json', import.meta.url)));

test('the camera behind the player does not see through walls, pillars and ceilings', () => {
  const near = 2, tall = near * Math.tan(37 * Math.PI / 180), wide = tall * 19.5 / 9; // of the game: main.js
  const spots = [...Object.values(routes).flat(), ...places.flatMap(({ spots }) => spots.flat())], bad = [], chase = new ChaseCamera();
  let views = 0;
  spots.forEach(([x, y, z], n) => {
    const eye = [x + 0.3, y + 0.3, z + 64], yaw = n * 137.5 % 360, pitch = n * 0.7548 % 1 * 70 - 20;
    chase.reset();
    const at = chase.place(world, eye, pitch, yaw, 1, n % 2), { forward, right } = angleVectors(pitch, yaw), over = new THREE.Vector3(...right).cross(new THREE.Vector3(...forward)).toArray();
    views++;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const corner = at.map((v, i) => v + forward[i] * near + right[i] * wide * a + over[i] * tall * b);
      if (world.traceLine(at, corner).fraction < 1) { bad.push([x, y, z, yaw, pitch].map(Math.round).join(' ')); break; }
    }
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
