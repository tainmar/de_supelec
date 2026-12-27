// End-to-end: spawn the real server, connect WebSocket bots, play a bit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { BTN } from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3000 + Math.floor(Math.random() * 2000) + 2000;

function startServer() {
  const proc = spawn(process.execPath, [path.join(ROOT, 'server/index.js')], { env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (d) => { stderr += d; });
  return new Promise((resolve, reject) => {
    proc.stdout.on('data', (d) => { if (String(d).includes('listening')) resolve({ proc, stderr: () => stderr }); });
    proc.on('exit', (c) => reject(new Error('server exited ' + c + stderr)));
  });
}

class Bot {
  constructor(name) {
    this.name = name;
    this.msgs = [];
    this.snaps = 0;
    this.last = null;
    this.chat = [];
    this.seq = 0;
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
      this.ws.on('open', resolve);
      this.ws.on('error', reject);
      this.ws.on('message', (d) => {
        const m = JSON.parse(String(d));
        if (m.t === 's') { this.snaps++; this.last = m; }
        else if (m.t === 'chat') this.chat.push(m);
        else this.msgs.push(m);
      });
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  waitFor(pred, ms = 5000) {
    return new Promise((resolve, reject) => {
      const t0 = Date.now();
      const iv = setInterval(() => {
        const m = this.msgs.find(pred);
        if (m) { clearInterval(iv); resolve(m); } else if (Date.now() - t0 > ms) { clearInterval(iv); reject(new Error(this.name + ' timeout')); }
      }, 10);
    });
  }
  cmd(buttons, yaw, pitch = 0) {
    this.send({ t: 'c', c: [[++this.seq, pitch, yaw, buttons, 0, this.last ? this.last.tm - 100 : 0]] });
  }
}

test('bots create, join by code, play rounds over WebSocket', { timeout: 60000 }, async () => {
  const srv = await startServer();
  try {
    const host = new Bot('host');
    await host.connect();
    host.send({ t: 'create', name: 'Hôte<script>' });
    const w = await host.waitFor((m) => m.t === 'welcome');
    assert.match(w.code, /^[A-Z2-9]{5}$/);
    assert.equal(w.name, 'Hôtescript', 'name sanitized');

    const bad = new Bot('bad');
    await bad.connect();
    bad.send({ t: 'join', code: 'ZZZZZ', name: 'x' });
    const err = await bad.waitFor((m) => m.t === 'error');
    assert.equal(err.k, 'notfound');

    const bots = [host];
    for (const n of ['b1', 'b2', 'b3']) {
      const b = new Bot(n);
      await b.connect();
      b.send({ t: 'join', code: w.code.toLowerCase(), name: n });
      await b.waitFor((m) => m.t === 'welcome');
      bots.push(b);
    }
    bots[0].send({ t: 'team', team: 'T' });
    bots[1].send({ t: 'team', team: 'CT' });
    bots[2].send({ t: 'team', team: 'AUTO' });
    bots[3].send({ t: 'team', team: 'AUTO' });

    // play: run forward/strafe/jump at 64 Hz for 10 s
    const start = Date.now();
    let i = 0;
    await new Promise((resolve) => {
      const iv = setInterval(() => {
        i++;
        bots.forEach((b, k) => {
          const buttons = (i % 128 < 90 ? BTN.FORWARD : BTN.LEFT) | (i % 64 === k ? BTN.JUMP : 0) | (i % 20 < 3 ? BTN.ATTACK : 0);
          b.cmd(buttons, (k * 90 + i * 0.5) % 360);
        });
        if (Date.now() - start > 10000) { clearInterval(iv); resolve(); }
      }, 1000 / 64);
    });

    for (const b of bots) {
      assert.ok(b.snaps > 250, `${b.name} got ${b.snaps} snapshots in 10 s`);
      assert.ok(b.last.ack > 400, `${b.name} commands acknowledged (${b.last.ack})`);
    }
    const g = host.last.g;
    assert.ok(['freeze', 'live'].includes(g.ph), 'round started, phase ' + g.ph);
    assert.ok(host.last.pl.length >= 2, 'bodies replicated');
    assert.ok(host.last.me, 'host has an authoritative state');

    host.send({ t: 'chat', m: 'salut <b>tout le monde</b>\u0007' });
    await new Promise((r) => setTimeout(r, 300));
    for (const b of bots) assert.ok(b.chat.some((c) => c.m === 'salut <b>tout le monde</b>'), 'chat delivered (control chars stripped, HTML left as text)');

    // a flood of commands is rate limited, not simulated
    const before = host.last.me ? host.last.me.t : 0;
    const flood = [];
    for (let k = 0; k < 64; k++) flood.push([++host.seq, 0, 0, BTN.FORWARD, 0, 0]);
    host.send({ t: 'c', c: flood });
    await new Promise((r) => setTimeout(r, 120));
    const after = host.last.me ? host.last.me.t : 0;
    assert.ok(after - before < 1.0, 'speed hack capped (' + (after - before).toFixed(3) + ' s simulated)');

    for (const b of bots) b.ws.close();
    bad.ws.close();
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(srv.stderr(), '', 'no server errors');
  } finally {
    srv.proc.kill();
  }
});

// Sends raw bytes and returns what comes back (fetch would refuse to send an invalid address).
function raw(text) {
  return new Promise((resolve, reject) => {
    let out = '';
    const c = net.connect(PORT, 'localhost', () => c.write(text));
    c.on('data', (d) => { out += d; });
    c.on('close', () => resolve(out));
    c.on('error', reject);
  });
}

test('malformed requests and messages do not stop the server', { timeout: 20000 }, async () => {
  const srv = await startServer();
  try {
    assert.match(await raw('GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'), /^HTTP\/1\.1 400/);
    await raw('GET // HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');

    const evil = { toString: 1, valueOf: 1 };
    const bot = new Bot('evil');
    await bot.connect();
    bot.send({ t: 'join', code: evil });
    assert.equal((await bot.waitFor((m) => m.t === 'error')).k, 'notfound');
    bot.send({ t: 'create', name: evil });
    assert.equal((await bot.waitFor((m) => m.t === 'welcome')).name, 'Joueur');
    bot.send({ t: 'chat', m: evil });
    bot.send({ t: 'c', c: [[evil, evil, evil, evil, evil, evil]] });
    bot.send({ t: 'ping', c: 1 });
    await bot.waitFor((m) => m.t === 'pong');

    assert.equal((await fetch(`http://localhost:${PORT}/health`)).status, 200);
    bot.ws.close();
    assert.equal(srv.proc.exitCode, null);
    assert.equal(srv.stderr(), '');
  } finally {
    srv.proc.kill();
  }
});
