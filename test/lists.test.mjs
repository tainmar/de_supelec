// The student lists on the walls of the school: the data, where the panels hang, and what one looks at.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { LISTS, PANELS, PANEL_HEAD, SCREEN, YEARS, WATCH_REACH, listsOf, watchable, yearsOf } from '../shared/lists.js';
import { placeAt, PLACES } from '../shared/places.js';
import { ROOT, SERVER } from './server.mjs';
import { openMap } from './map-tools.mjs';

test('every year from 1993 to 2017, each list once, each logo in its file', () => {
  assert.deepEqual(YEARS.map((y) => y.year), Array.from({ length: 25 }, (_, i) => 1993 + i));
  assert.deepEqual(YEARS.flatMap(listsOf).toSorted(), Object.keys(LISTS).toSorted());
  const files = fs.readdirSync(path.join(ROOT, 'client/assets/listes')).map((f) => f.replace('.webp', '')).toSorted();
  assert.deepEqual(files, Object.keys(LISTS).filter((id) => LISTS[id].logo).toSorted());
  const videos = Object.values(LISTS).flatMap((l) => l.videos ?? []).map(([id]) => id);
  assert.equal(new Set(videos).size, videos.length);
  for (const id of videos) assert.match(id, /^[\w-]{11}$/);
  assert.deepEqual(PANELS.flatMap(yearsOf), YEARS);
});

test('the panels hang on bare walls: solid behind, free in front', () => {
  const { map, world } = openMap('campus');
  for (const { x, n, y: [y0, y1], z: [z0, z1] } of [...PANELS, SCREEN]) {
    for (let y = y0; y <= y1; y += 4) for (let z = z0; z <= z1; z += 4) {
      assert.equal(world.traceLine([x + n * 2, y, z], [x + n * 60, y, z]).fraction, 1, `free in front of ${x} ${y} ${z}`);
      assert.ok(world.traceLine([x + n * 2, y, z], [x - n * 2, y, z]).fraction < 1, `a wall behind ${x} ${y} ${z}`);
    }
    // nothing already hangs there
    const { verts } = map;
    for (let v = 0; v < verts.length; v += 3) {
      const out = (verts[v] - x) * n;
      assert.ok(!(out > 0.1 && out < 6 && verts[v + 1] > y0 && verts[v + 1] < y1 && verts[v + 2] > z0 && verts[v + 2] < z1), `something hangs at ${verts.slice(v, v + 3)}`);
    }
  }
});

test('one looks at a year by facing its place on the panel, at the lipdub by facing its screen', () => {
  const eye = 237 + 64;
  for (const p of PANELS) {
    const w = p.y[1] - p.y[0], h = p.z[1] - p.z[0] - PANEL_HEAD;
    yearsOf(p).forEach(({ year }, i) => {
      const u = (i % p.cols + 0.5) / p.cols * w, v = PANEL_HEAD + (Math.floor(i / p.cols) + 0.5) / p.rows * h;
      const at = [p.x + p.n * 90, (p.y[0] + p.y[1]) / 2, eye], to = [p.x, p.n > 0 ? p.y[0] + u : p.y[1] - u, p.z[1] - v];
      const yaw = Math.atan2(to[1] - at[1], to[0] - at[0]) * 180 / Math.PI, pitch = -Math.atan2(to[2] - at[2], Math.hypot(to[0] - at[0], to[1] - at[1])) * 180 / Math.PI;
      // u runs to the right of whoever faces the wall
      assert.equal(watchable(at, yaw, pitch)?.year, year);
    });
    assert.equal(placeAt(PLACES, p.x + p.n * 20, (p.y[0] + p.y[1]) / 2, 237), 'Couloir des assos');
    const mid = (p.y[0] + p.y[1]) / 2, facing = p.n > 0 ? 180 : 0;
    assert.equal(watchable([p.x + p.n * (WATCH_REACH + 5), mid, eye], facing, 0), null, 'too far');
    assert.equal(watchable([p.x + p.n * 60, mid, 62 + 64], facing, 0), null, 'the floor below');
  }
  assert.deepEqual(watchable([SCREEN.x + 80, 118, eye], 180, 0), { lipdub: true });
  assert.equal(watchable([SCREEN.x + 80, 118, eye], 0, 0), null);
});

test('the page may show the player of YouTube, and no other site', async () => {
  const port = 9100 + Math.floor(Math.random() * 800), server = spawn(SERVER, { env: { ...process.env, PORT: String(port) } });
  try {
    await new Promise((resolve, reject) => { server.stdout.on('data', (d) => String(d).includes('listening') && resolve()); server.on('exit', reject); });
    const policy = (await fetch(`http://localhost:${port}/`)).headers.get('content-security-policy');
    assert.match(policy, /frame-src https:\/\/www\.youtube-nocookie\.com$/);
    assert.match(policy, /script-src 'self'/);
  } finally { server.kill(); }
});
