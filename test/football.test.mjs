// Two pages in the same football match, over a slow network: the real server and the real code of the browser, without the picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket as Socket } from 'ws';
import { ROOT, SERVER } from './server.mjs';

const PORT = 3177, LATE = 60; // ms each way
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// what the page has and Node has not
globalThis.location = { protocol: 'http:', host: `localhost:${PORT}` };
globalThis.fetch = async (url) => ({ ok: true, arrayBuffer: async () => fs.readFileSync(path.join(ROOT, url)) });
globalThis.WebSocket = class {
  constructor(url) {
    this.ws = new Socket(url);
    this.ws.binaryType = 'arraybuffer';
    this.ws.on('open', () => this.onopen());
    this.ws.on('message', (data, binary) => { const d = binary ? data : Buffer.from(data).toString(); setTimeout(() => this.onmessage({ data: d }), LATE); });
    this.ws.on('close', (code) => this.onclose({ code }));
  }
  get readyState() { return this.ws.readyState; }
  send(d) { setTimeout(() => { if (this.ws.readyState === 1) this.ws.send(d); }, LATE); }
  close() { this.ws.close(); }
};
const { FootballMatch, PHASE } = await import('../client/football/match.js');

test('two pages play the same match, each ahead of the network', { timeout: 40000 }, async (t) => {
  const server = spawn(SERVER, { cwd: ROOT, env: { ...process.env, PORT } });
  t.after(() => server.kill());
  await once(server.stdout, 'data');
  const enter = async (name) => {
    const page = { texts: [], hand: { x: 0, y: 0, buttons: 0 } };
    page.match = await FootballMatch.open({ t: 'play', name }, { text: (m) => page.texts.push(m), event() {}, close() {} });
    return page;
  };
  const a = await enter('Alice');
  while (!a.texts.length) await sleep(20);
  const b = await enter('Bob');
  t.after(() => { a.match.close(); b.match.close(); });

  // Alice runs up and down, at 60 pictures a second. How far is she put back when the server answers?
  const fixes = [], start = performance.now();
  let last = start, moved = 0, was = null;
  while (performance.now() - start < 6000) {
    await sleep(8);
    const now = performance.now(), dt = (now - last) / 1000;
    last = now;
    a.hand.y = Math.floor((now - start) / 700) % 2 ? 1 : -1;
    if (a.match.ready) {
      const me = a.match.scene().me, i = 3 + me * 2;
      const before = [a.match.slide[i], a.match.slide[i + 1]];
      a.match.catchUp();
      if (now - start > 1500) fixes.push(Math.hypot(a.match.slide[i] - before[0], a.match.slide[i + 1] - before[1]));
    }
    for (const p of [a, b]) p.match.update(dt, () => p.hand);
    if (a.match.ready) {
      const s = a.match.scene(), y = s.players[s.me].y;
      if (was !== null) moved += Math.abs(y - was);
      was = y;
    }
  }
  assert.equal(a.match.code, b.match.code);
  assert.equal(a.match.scene().phase, PHASE.WARMUP);
  assert.ok(moved > 8, `Alice ran ${moved.toFixed(1)} m`);
  fixes.sort((x, y) => x - y);
  const usual = fixes[Math.floor(fixes.length * 0.9)];
  t.diagnostic(`put back: ${(usual * 100).toFixed(1)} cm nine times out of ten, ${(fixes.at(-1) * 100).toFixed(0)} cm at worst; ran ${moved.toFixed(0)} m; ${a.match.pending.length} inputs ahead`);
  assert.ok(usual < 0.15, `put back by ${usual} m`);
  assert.ok(a.match.pending.length < 20, 'the server uses the inputs as they come');

  // and both see the same picture
  const [one, two] = [a, b].map((p) => p.match.scene().players);
  const apart = Math.max(...one.map((p, i) => Math.hypot(p.x - two[i].x, p.y - two[i].y)));
  assert.ok(apart < 1.5, `a player is ${apart.toFixed(2)} m away on the other page`);
  const roster = b.texts.filter((m) => m.t === 'roster').at(-1);
  assert.deepEqual(roster.humans.map((h) => h.name).sort(), ['Alice', 'Bob']);
});
