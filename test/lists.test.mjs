// The student lists on the walls of the school: the data, where the panels hang, and what one looks at.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { registerHooks } from 'node:module';
import { LISTS, PANELS, PANEL_HEAD, SCREEN, YEARS, WATCH_REACH, listsOf, watchable, yearsOf } from '../shared/lists.js';
import { placeAt, PLACES } from '../shared/places.js';
import { ROOT, SERVER } from './server.mjs';
import { openMap } from './map-tools.mjs';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });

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
    const page = await fetch(`http://localhost:${port}/`), policy = page.headers.get('content-security-policy'), html = await page.text();
    assert.match(policy, /frame-src https:\/\/www\.youtube-nocookie\.com$/);
    assert.match(policy, /script-src 'self'/);
    // the count of visitors is the one script from elsewhere: allowed to come and to answer, and after the game, which never waits for it
    const scripts = [...html.matchAll(/<script[^>]* src="([^"]+)"/g)].map((m) => m[1]), away = scripts.filter((s) => s.startsWith('http'));
    assert.deepEqual(away, scripts.slice(-1));
    const { origin } = new URL(away[0]), allowed = (kind) => policy.match(new RegExp(`${kind}-src ([^;]+)`))[1].split(' ').filter((w) => w.startsWith('http'));
    assert.deepEqual([allowed('script'), allowed('connect')], [[origin], [origin]]);
  } finally { server.kill(); }
});

test('a logo that a cut keeps from coming is asked for again, and one that is wrong is told', async (t) => {
  const { hangLists } = await import('../client/render/lists.js'), THREE = await import('/vendor/three.module.js');
  const pen = new Proxy({}, { get: () => () => ({ width: 1, addColorStop() {} }), set: () => true }), asked = [], told = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'info', () => {});
  t.mock.method(console, 'warn', (...m) => told.push(m.join(' ')));
  let network = 'cut';
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => pen }) }, createImageBitmap: async () => ({ width: 10, height: 10 }) });
  t.mock.method(globalThis, 'fetch', async (url) => {
    asked.push(url);
    if (network === 'cut') throw new TypeError('Failed to fetch');
    return network === 'wrong' ? { ok: false, status: 404 } : { ok: true, blob: async () => ({}) };
  });
  const settle = () => new Promise((r) => setImmediate(r)), all = Object.values(LISTS).filter((l) => l.logo).length;
  const look = async (load) => { for (const { x, y, z } of PANELS) load({ x, y: z[0], z: -(y[0] + y[1]) / 2 }); await settle(); };
  const load = hangLists(new THREE.Group(), 1, true);
  await look(load);
  assert.equal(new Set(asked).size, all);
  asked.length = 0;
  network = 'well';
  await look(load);
  assert.equal(asked.length, 0, 'not at each frame');
  t.mock.timers.tick(5000);
  await look(load);
  assert.equal(new Set(asked).size, all, 'the network is back');
  assert.deepEqual(told, []);
  asked.length = 0;
  t.mock.timers.tick(60000);
  await look(load);
  assert.equal(asked.length, 0, 'once they are there');
  network = 'wrong';
  await look(hangLists(new THREE.Group(), 1, true));
  assert.ok(told.length && told[0].includes('404'));
});
