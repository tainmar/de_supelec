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
globalThis.Path2D ??= class {}; // what the objects are drawn with
const { PeopleView } = await import('../client/people.js'), { ACTS } = await import('../shared/campus.js');
const THREE = await import('/vendor/three.module.js');

const world = new World(parseMap(fs.readFileSync(new URL('../maps/campus.dsm', import.meta.url)))), campus = world;
const { places, routes } = JSON.parse(fs.readFileSync(new URL('../maps/campus.paths.json', import.meta.url)));

const near = 2, tall = near * Math.tan(37 * Math.PI / 180), wide = tall * 19.5 / 9; // of the game: main.js
function throughWall(at, pitch, yaw, world = campus) {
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
    const t = (yaw + n % 100 - 50) * Math.PI / 180, low = chase.place(world, eye, pitch, yaw, 1, 0, [x + Math.cos(t) * 60, y + Math.sin(t) * 60, z]); // speaking to somebody who sits
    views++;
    if (throughWall(low, pitch + chase.tilt, yaw)) bad.push(['low', x, y, z, yaw, pitch].map((v) => (v === 'low' ? v : Math.round(v))).join(' '));
  });
  assert.ok(views > 2000, `${views} views`);
  assert.ok(bad.length < views / 1000, `${bad.length} of ${views} views go through a wall: ${bad.slice(0, 5).join('; ')}`);
});

test('the back of the player does not hide somebody who sits, and to whom they speak', () => {
  const open = { traceLine: () => ({ fraction: 1 }) }, chase = new ChaseCamera();
  for (let bearing = -50; bearing <= 50; bearing += 5) for (const far of [50, 70, 95]) {
    chase.reset();
    const t = bearing * Math.PI / 180, to = [Math.cos(t) * far, Math.sin(t) * far, 0];
    let at;
    for (let i = 0; i < 90; i++) at = chase.place(open, [0, 0, 64], 6, 0, 1 / 60, 0, to);
    const side = (p) => Math.atan2(p[1] - at[1], p[0] - at[0]) * 180 / Math.PI, body = side([0, 0]), them = side(to), half = Math.atan2(12, Math.hypot(at[0], at[1])) * 180 / Math.PI;
    assert.ok(Math.abs(body - them) > half, `${bearing}° at ${far}: ${Math.abs(body - them).toFixed(0)}° from a back ${half.toFixed(0)}° wide`);
    assert.ok(Math.abs(them) < 36, `${bearing}° at ${far}: they are ${them.toFixed(0)}° aside, out of the picture`);
  }
  for (let i = 0; i < 200; i++) chase.place(open, [0, 0, 64], 6, 0, 1 / 60);
  assert.ok(chase.far > 103 && chase.tilt < 0.1, 'and it goes back behind them');
});

test('whoever turns their back, or steps aside, while somebody who sits still speaks: the camera makes up its mind once', () => {
  const open = { traceLine: () => ({ fraction: 1 }) }, still = [0, 0, 64], dt = 1 / 60;
  // stopped in any direction, with a thumb that is never quite still
  for (const pitch of [-40, 6]) for (const far of [40, 80, 100]) for (let yaw = 0; yaw < 360; yaw += 5) {
    const chase = new ChaseCamera(), to = [far, 0, 0];
    for (let i = 0; i < 30; i++) chase.place(open, still, 6, 0, dt, 0, to);
    for (let i = 0; i < 90; i++) chase.place(open, still, pitch, yaw + (i % 2), dt, 0, to); // the time to step back, once
    let last = chase.place(open, still, pitch, yaw, dt, 0, to);
    for (let i = 0; i < 60; i++) {
      const at = chase.place(open, still, pitch, yaw + (i % 2), dt, 0, to), moved = Math.hypot(...at.map((v, k) => v - last[k]));
      assert.ok(moved < 2.5, `turned by ${yaw}°, ${far} away: it moves by ${moved.toFixed(1)} in a frame`);
      last = at;
    }
  }
  // once it is over, over either shoulder, it goes back in one glide: each picture moves less than the one before
  for (const side of [-40, 40]) {
    const chase = new ChaseCamera();
    for (let i = 0; i < 120; i++) chase.place(open, still, 6, 0, dt, 0, [60, side, 0]);
    let last = chase.place(open, still, 6, 0, dt, 0, [60, side, 0]), before = Infinity;
    for (let i = 0; i < 240; i++) {
      const at = chase.place(open, still, 6, 0, dt), moved = Math.hypot(...at.map((v, k) => v - last[k]));
      assert.ok(moved < before + 0.15, `${side > 0 ? 'left' : 'right'}: ${moved.toFixed(2)} after ${before.toFixed(2)}, ${i} pictures later`);
      [last, before] = [at, moved];
    }
  }
  const people = { talking: () => true, mine: { two: [7] }, all: new Map([[7, { pos: [1, 2, 3], act: ACTS.indexOf('ground'), shown: false }]]) };
  assert.deepEqual(PeopleView.prototype.talkingLow.call(people, 0), [1, 2, 3], 'whether the camera sees them or not');
  // a step to either side, without turning: they stay beside the player in the picture
  for (const way of [-1, 1]) for (const far of [60, 80]) {
    const chase = new ChaseCamera(), to = [far, 0, 0];
    let at, eye = still;
    for (let i = 0; i < 180; i++) { eye = [0, way * Math.min(Math.max(i - 60, 0), 40), 64]; at = chase.place(open, eye, 6, 0, dt, 0, to); }
    const side = (p) => Math.atan2(p[1] - at[1], p[0] - at[0]) * 180 / Math.PI, half = Math.atan2(12, Math.hypot(at[0] - eye[0], at[1] - eye[1])) * 180 / Math.PI;
    assert.ok(Math.abs(side(eye) - side(to)) > half + 8, `${way > 0 ? 'left' : 'right'}, ${far} away: ${Math.abs(side(eye) - side(to)).toFixed(0)}° from the back`);
    assert.ok(Math.abs(side(to)) < 36, 'and in the picture');
  }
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

test('whoever did it may run on: the camera neither goes back into the body nor jumps', () => {
  const dt = 1 / 30, inside = [], jumps = [], bad = [];
  let views = 0;
  for (const map of ['campus', 'de_supelec', 'residences']) {
    const world = map === 'campus' ? campus : new World(parseMap(fs.readFileSync(new URL(`../maps/${map}.dsm`, import.meta.url))));
    // beside a wall, in the stairs and against a building: where the camera went back into the body
    const spots = { campus: places.flatMap(({ spots }) => spots.flat()).filter((_, n) => n % 12 === 0), de_supelec: [[-944, 3940, 238], [-307, 919, 238], [-382, -961, 18]], residences: [[-6624, 1536, 63]] }[map];
    const ways = map === 'campus' ? 1 : 24; // from every side
    spots.flatMap((at, n) => Array.from({ length: ways }, (_, k) => [at, n * 2.4 + k * Math.PI * 2 / ways])).forEach(([[x, y, z], a]) => {
      const body = [x + 0.3, y + 0.3, z + 36];
      // across, towards the body and over it, away
      for (const run of [90, 170, 0]) {
        const way = a + run * Math.PI / 180, fallen = new DeathCamera();
        let last = null;
        for (let t = 0; t < 2; t += dt) {
          const by = [body[0] + 250 * Math.cos(a) + 250 * t * Math.cos(way), body[1] + 250 * Math.sin(a) + 250 * t * Math.sin(way), body[2]];
          const { at, pitch, yaw } = fallen.place(world, body, by, 0, dt), here = [map, run, ...[x, y, z, a * 180 / Math.PI].map(Math.round), t.toFixed(2)].join(' ');
          views++;
          if (Math.hypot(...at.map((v, i) => v - body[i])) < 40) inside.push(here);
          if (last && Math.hypot(...at.map((v, i) => v - last[i])) > 30) jumps.push(here);
          if (throughWall(at, pitch, yaw, world)) bad.push(here);
          last = at;
        }
      }
    });
  }
  assert.ok(views > 20000, `${views} views`);
  assert.deepEqual([inside.length, inside.slice(0, 5)], [0, []]);
  assert.deepEqual([jumps.length, jumps.slice(0, 5)], [0, []]);
  assert.ok(bad.length < views / 1000, `${bad.length} of ${views} views go through a wall: ${bad.slice(0, 5).join('; ')}`);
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
