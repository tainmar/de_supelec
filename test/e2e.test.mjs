// End-to-end: spawn the real server, connect WebSocket bots, play a bit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { existsSync } from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';
import { BTN } from '../shared/constants.js';
import { ROOT, SERVER } from './server.mjs';

const PORT = 7000 + Math.floor(Math.random() * 2000); // fetch refuses some ports between 5000 and 6999

function startServer() {
  const proc = spawn(SERVER, { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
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

test('the lobby lists the games one can join, and only those with someone in them', { timeout: 20000 }, async () => {
  const srv = await startServer();
  const rooms = async () => (await fetch(`http://localhost:${PORT}/rooms`)).json();
  const matches = async () => (await (await fetch(`http://localhost:${PORT}/health`)).json()).matches;
  try {
    assert.deepEqual(await rooms(), []);
    const [a, b] = [new Bot('Alice'), new Bot('Bob')];
    await Promise.all([a.connect(), b.connect()]);
    a.send({ t: 'create', name: 'Alice', map: 'residences' });
    const { code } = await a.waitFor((m) => m.t === 'welcome');
    const alone = { code, map: 'residences', host: 'Alice', players: 1, max: 12, phase: 'warmup', round: 0, score: [0, 0], rounds: 16 };
    assert.deepEqual(await rooms(), [alone]);
    b.send({ t: 'join', name: 'Bob', code });
    await b.waitFor((m) => m.t === 'welcome');
    assert.deepEqual(await rooms(), [{ ...alone, players: 2 }]);
    assert.equal(await matches(), 1, 'a deployment waits for them');
    a.ws.close();
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(await rooms(), [{ ...alone, host: 'Bob' }]);
    b.ws.close();
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(await rooms(), []);
    const [c, d] = [new Bot('Carol'), new Bot('Dan')];
    await Promise.all([c.connect(), d.connect()]);
    c.send({ t: 'create', name: 'Carol', private: true });
    const secret = await c.waitFor((m) => m.t === 'welcome');
    assert.deepEqual(await rooms(), [], 'a private game is not listed');
    assert.equal(await matches(), 1, 'but a deployment waits for it too');
    d.send({ t: 'join', name: 'Dan', code: secret.code });
    assert.equal((await d.waitFor((m) => m.t === 'welcome')).code, secret.code, 'but its code still works');
    c.ws.close(); d.ws.close();
    assert.equal(srv.stderr(), '');
  } finally {
    srv.proc.removeAllListeners('exit');
    srv.proc.kill();
    await new Promise((r) => srv.proc.on('close', r));
  }
});

test('creating a game tells everyone in the other rooms, unless it is private', { timeout: 20000 }, async () => {
  const srv = await startServer();
  const all = [], isNew = (m) => m.t === 'newgame';
  const enter = async (name, msg) => {
    const bot = new Bot(name);
    all.push(bot);
    await bot.connect();
    bot.send({ name, ...msg });
    bot.code = (await bot.waitFor((m) => m.t === 'welcome')).code;
    return bot;
  };
  try {
    const walker = await enter('Walker', { t: 'campus' });
    const secret = await enter('Secret', { t: 'create', private: true });
    const alice = await enter('Alice<b>', { t: 'create', map: 'residences' });
    for (const bot of [walker, secret]) assert.deepEqual(await bot.waitFor(isNew), { t: 'newgame', code: alice.code, n: 'Aliceb', map: 'residences' });
    assert.ok(!alice.msgs.some(isNew), 'not the one who creates it');
    for (let i = 0; i < 9; i++) await enter('x', { t: 'create' });
    await new Promise((r) => setTimeout(r, 200));
    const told = walker.msgs.filter(isNew).length;
    assert.ok(told >= 5 && told <= 6, `a flood of games is not announced one by one (${told})`);
    assert.equal(srv.stderr(), '');
  } finally {
    for (const bot of all) bot.ws.close();
    srv.proc.removeAllListeners('exit');
    srv.proc.kill();
    await new Promise((r) => srv.proc.on('close', r));
  }
});

test('a room is created on the chosen map, and tells it before one joins', { timeout: 20000 }, async () => {
  const srv = await startServer();
  try {
    for (const [asked, got] of [['residences', 'residences'], ['campus', 'campus'], ['constructor', 'ecole'], [undefined, 'ecole']]) {
      const bot = new Bot(String(asked));
      await bot.connect();
      bot.send({ t: 'create', name: 'x', map: asked });
      const w = await bot.waitFor((m) => m.t === 'welcome');
      assert.equal(w.map, got);
      const room = await fetch(`http://localhost:${PORT}/room?code=${w.code}`);
      assert.deepEqual(await room.json(), { map: got });
      bot.ws.close();
    }
    assert.equal((await fetch(`http://localhost:${PORT}/room?code=ZZZZZ`)).status, 404);
    assert.equal(srv.stderr(), '');
  } finally {
    srv.proc.removeAllListeners('exit');
    srv.proc.kill();
    await new Promise((r) => srv.proc.on('close', r));
  }
});

test('everyone walks on the same campus, which is not listed among the games', { timeout: 20000 }, async () => {
  const srv = await startServer();
  try {
    const [a, b] = [new Bot('Alice'), new Bot('Bob')];
    await Promise.all([a.connect(), b.connect()]);
    a.send({ t: 'campus', name: 'Alice' });
    const first = await a.waitFor((m) => m.t === 'welcome');
    b.send({ t: 'campus', name: 'Bob', at: 'pc' });
    const second = await b.waitFor((m) => m.t === 'welcome');
    assert.equal(second.code, first.code);
    const { players, matches } = await (await fetch(`http://localhost:${PORT}/health`)).json();
    assert.deepEqual([players, matches], [2, 0], 'a deployment does not wait for people walking');
    assert.equal(first.map, 'campus');
    assert.ok(first.people.length > 20, 'the students and teachers are introduced');
    assert.deepEqual(await (await fetch(`http://localhost:${PORT}/rooms`)).json(), []);
    // to the match and back: the client opens a new connection each time
    const visit = async (msg) => {
      const bot = new Bot('Bob');
      await bot.connect();
      bot.send({ name: 'Bob', ...msg });
      const w = await bot.waitFor((m) => m.t === 'welcome');
      bot.ws.close();
      return w;
    };
    b.ws.close();
    assert.equal((await visit({ t: 'create' })).map, 'ecole');
    assert.equal((await visit({ t: 'campus', at: 'pc' })).code, first.code, 'back on the same campus');
    a.ws.close();
    assert.equal(srv.stderr(), '');
  } finally {
    srv.proc.removeAllListeners('exit');
    srv.proc.kill();
    await new Promise((r) => srv.proc.on('close', r));
  }
});

test('bots create, join by code, play rounds over WebSocket', { timeout: 60000 }, async (t) => {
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

    t.diagnostic(`10 s of play (snapshots, last ack) ${bots.map((b) => `${b.name} (${b.snaps}, ${b.last?.ack})`).join(', ')}`);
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

test('the shared weapon library is available through the production proxy with gzip and cache validation', async () => {
  const srv = await startServer();
  try {
    const url = `http://localhost:${PORT}/weapons.bin`;
    const headers = { 'x-forwarded-for': '192.0.2.1', 'accept-encoding': 'gzip' };
    const res = await fetch(url, { headers });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-encoding'), 'gzip');
    const data = Buffer.from(await res.arrayBuffer());
    assert.ok(JSON.parse(data.toString('utf8', 4, data.readUInt32LE(0))).models.ak47.v);
    const plain = await fetch(url, { headers: { 'accept-encoding': 'identity' } });
    assert.equal(plain.status, 200);
    assert.equal(plain.headers.get('content-encoding'), null);
    assert.ok(data.equals(Buffer.from(await plain.arrayBuffer())));
    const etag = res.headers.get('etag');
    assert.ok(etag);
    assert.equal((await fetch(url, { headers: { ...headers, 'if-none-match': etag } })).status, 304);
  } finally {
    srv.proc.kill();
  }
});

test('personal weapon packs stay outside static files and require a same-origin local browser', async () => {
  const srv = await startServer();
  try {
    const probe = (host, headers = '') => raw('HEAD /local-models.bin HTTP/1.1\r\nHost: ' + host + '\r\n' + headers + 'Connection: close\r\n\r\n');
    const same = 'Sec-Fetch-Site: same-origin\r\n';
    assert.match(await probe('localhost'), /^HTTP\/1\.1 204/);
    assert.match(await probe('localhost', 'Sec-Fetch-Site: cross-site\r\n'), /^HTTP\/1\.1 204/);
    assert.match(await probe('example.org', same), /^HTTP\/1\.1 204/);
    assert.match(await probe('localhost', same + 'X-Forwarded-For: 192.0.2.1\r\n'), /^HTTP\/1\.1 204/);
    assert.equal((await fetch(`http://localhost:${PORT}/.local/models.bin`, { method: 'HEAD' })).status, 404);
    const expected = existsSync(path.join(ROOT, '.local', 'models.bin')) ? 200 : 204;
    assert.ok((await probe('localhost:' + PORT, same)).startsWith('HTTP/1.1 ' + expected));
  } finally {
    srv.proc.kill();
  }
});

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
