// HTTP static server + WebSocket game server with shareable room codes.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { propagation, ROOT_CONTEXT, SpanKind, trace } from '@opentelemetry/api';
import { WebSocketServer } from 'ws';
import { parseMap } from '../shared/mapdata.js';
import { MAPS, DEFAULT_MAP } from '../shared/maps.js';
import { CAMPUS } from '../shared/campus.js';
import { Room } from './room.js';
import { Campus } from './campus.js';
import { TICK_MS } from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const MAX_ROOMS = 300;
const MAX_LISTED = 50; // rooms shown in the lobby
const ROOM_IDLE_MS = 2 * 60 * 1000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const maps = Object.fromEntries(Object.entries(MAPS).map(([id, { file }]) => [id, parseMap(fs.readFileSync(path.join(ROOT, 'maps', `${file}.dsm`)))]));

// ------------------------------------------------------------------ static files

const STATIC = {
  '/': 'client/index.html',
  '/weapons.bin': 'models/weapons.bin.gz',
  '/vendor/three.module.js': 'node_modules/three/build/three.module.min.js',
  ...Object.fromEntries(Object.values(MAPS).map(({ file }) => [`/maps/${file}.dsm`, `maps/${file}.dsm`])),
};
const ALLOWED_DIRS = ['client', 'shared'];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.dsm': 'application/octet-stream', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json',
};
const NO_GZIP = new Set(['.jpg', '.png', '.webp']);
const JSM_ROOT = path.join(ROOT, 'node_modules', 'three', 'examples', 'jsm');
const cache = new Map();

function resolveStatic(urlPath) {
  if (STATIC[urlPath]) return path.join(ROOT, STATIC[urlPath]);
  if (urlPath.startsWith('/vendor/jsm/')) {
    // three.js add-ons, served with their bare 'three' import rewritten (no import map needed)
    const rel = path.posix.normalize(urlPath.slice('/vendor/jsm/'.length));
    if (rel.includes('..') || !rel.endsWith('.js')) return null;
    const full = path.join(JSM_ROOT, rel);
    return full.startsWith(JSM_ROOT + path.sep) ? full : null;
  }
  const clean = path.posix.normalize(urlPath).replace(/^\/+/, '');
  const top = clean.split('/')[0];
  if (!ALLOWED_DIRS.includes(top) || clean.includes('..')) return null;
  const full = path.join(ROOT, clean);
  if (!full.startsWith(path.join(ROOT, top) + path.sep)) return null;
  return full;
}

function loadFile(full) {
  const isDev = process.env.NODE_ENV !== 'production';
  let entry = cache.get(full);
  if (entry && !isDev) return entry;
  let stat;
  try { stat = fs.statSync(full); } catch { return null; }
  if (!stat.isFile()) return null;
  if (entry && entry.mtime === stat.mtimeMs) return entry;
  let raw = fs.readFileSync(full);
  if (full.startsWith(JSM_ROOT)) {
    raw = Buffer.from(raw.toString('utf8').replace(/from\s*(['"])three\1/g, "from '/vendor/three.module.js'"));
  }
  // Large model packs are compressed at import time, outside the server's game loop.
  const ext = path.extname(full);
  let gz = null;
  if (ext === '.gz') {
    gz = raw;
    raw = zlib.gunzipSync(gz);
  } else if (!NO_GZIP.has(ext)) gz = zlib.gzipSync(raw, { level: 9 });
  const etag = '"' + crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16) + '"';
  entry = { raw, gz, etag, mtime: stat.mtimeMs, type: TYPES[ext] || 'application/octet-stream' };
  cache.set(full, entry);
  return entry;
}

// The request line comes from anyone: some, like "GET //", are not valid URLs. Returns null for those.
function parseUrl(req) {
  try { return new URL(req.url, 'http://localhost'); } catch { return null; }
}

const server = http.createServer((req, res) => {
  const url = parseUrl(req);
  if (!url) { res.writeHead(400, { 'content-type': 'text/plain' }); res.end('Bad request'); return; }
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, players: [...rooms.values()].reduce((n, r) => n + r.playerCount, 0),
      // what a deployment waits for (.github/workflows/wait-for-matches.yml): the campus walk does not count
      matches: [...rooms.values()].filter((r) => r.playerCount > 0 && !r.stroll).length }));
    return;
  }
  if (url.pathname === '/rooms') { // games one can join from the lobby
    const list = [...rooms.values()].filter((r) => r.playerCount > 0 && !r.hidden && !r.stroll).slice(0, MAX_LISTED).map((r) => r.summary());
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(list));
    return;
  }
  if (url.pathname === '/room') { // which map to load before joining
    const room = rooms.get(normalizeCode(url.searchParams.get('code')));
    res.writeHead(room ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ map: room?.mapId ?? null }));
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  // Optional personal models stay outside the public static tree. Only serve
  // a direct, same-origin loopback request, never a proxied/deployed client.
  if (url.pathname === '/local-models.bin') {
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    const host = /^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/i.test(req.headers.host || '');
    const allowed = local && host && !req.headers.forwarded && !req.headers['x-forwarded-for'] &&
      req.headers['sec-fetch-site'] === 'same-origin';
    const file = path.join(ROOT, '.local', 'models.bin');
    if (!allowed || !fs.existsSync(file)) { res.writeHead(204); res.end(); return; }
    res.writeHead(200, {
      'content-type': 'application/octet-stream',
      'cache-control': 'private, no-store',
      'cross-origin-resource-policy': 'same-origin',
    });
    if (req.method === 'HEAD') res.end();
    else fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
    return;
  }
  const full = resolveStatic(url.pathname);
  const f = full && loadFile(full);
  if (!f) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return; }
  const headers = {
    'content-type': f.type,
    etag: f.etag,
    // code always revalidates (ETag -> 304); heavy immutable-ish assets may be cached for an hour
    'cache-control': /\.(jpg|png|webp|glb|wav)$/.test(url.pathname) ? 'public, max-age=3600' : 'no-cache',
    'x-content-type-options': 'nosniff',
  };
  if (url.pathname === '/') {
    headers['content-security-policy'] = "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'";
  }
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, headers); res.end(); return; }
  const gzipOk = !!f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = gzipOk ? f.gz : f.raw;
  if (gzipOk) headers['content-encoding'] = 'gzip';
  headers['content-length'] = body.length;
  headers.vary = 'accept-encoding';
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
});

// ------------------------------------------------------------------ rooms

const rooms = new Map();

function newCode() {
  for (let attempt = 0; attempt < 50; attempt++) {
    let c = '';
    for (let i = 0; i < 5; i++) c += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
    if (!rooms.has(c)) return c;
  }
  return null;
}

function open(mapId, code, hidden) {
  const { stroll } = MAPS[mapId], room = new (stroll ? Campus : Room)(code, maps[mapId], { mapId, hidden });
  rooms.set(code, room);
  return room;
}

// Tells everyone connected, on the campus or in another match, that a game was just created.
// One allowance for all creators: a script creating rooms in a loop cannot flood every screen.
const ANNOUNCE_BURST = 5, ANNOUNCE_EVERY = 5000;
let announceTokens = ANNOUNCE_BURST, announcedAt = Date.now();

function announce(room, player) {
  const now = Date.now();
  announceTokens = Math.min(ANNOUNCE_BURST, announceTokens + (now - announcedAt) / ANNOUNCE_EVERY);
  announcedAt = now;
  if (announceTokens < 1) return;
  announceTokens -= 1;
  const out = JSON.stringify({ t: 'newgame', code: room.code, n: player.name, map: room.mapId });
  for (const r of rooms.values()) {
    if (r === room) continue;
    for (const p of r.players.values()) try { p.ws.send(out); } catch { /* socket closing */ }
  }
}

function normalizeCode(c) {
  return (typeof c === 'string' ? c : '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

// Fixed-rate simulation for all rooms.
let last = performance.now();
let acc = 0;
setInterval(() => {
  const now = performance.now();
  acc += now - last;
  last = now;
  let steps = 0;
  while (acc >= TICK_MS && steps < 8) {
    for (const room of rooms.values()) {
      try { room.step(); } catch (e) { console.error(`room ${room.code} step failed`, e); }
    }
    acc -= TICK_MS;
    steps++;
  }
  if (acc > TICK_MS * 8) acc = 0; // server hiccup: do not try to catch up forever
}, 2);

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (room.playerCount === 0 && room.emptySince && now - room.emptySince > ROOM_IDLE_MS) rooms.delete(code);
  }
}, 10000);

// ------------------------------------------------------------------ websockets

const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024, perMessageDeflate: false });

server.on('upgrade', (req, socket, head) => {
  const url = parseUrl(req);
  if (!url || url.pathname !== '/ws') { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

// Does nothing unless server/tracing.js is loaded.
const tracer = trace.getTracer('de_supelec');

wss.on('connection', (ws, req) => {
  let room = null;
  let player = null;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  let tokens = 300;
  let lastRefill = Date.now();

  const send = (obj) => { try { ws.send(JSON.stringify(obj)); } catch { /* closed */ } };

  // Returns why the player cannot enter, or null.
  const enter = (msg) => {
    if (msg.t === 'create') {
      if (rooms.size >= MAX_ROOMS) return 'full';
      const code = newCode();
      if (!code) return 'full';
      const mapId = typeof msg.map === 'string' && Object.hasOwn(MAPS, msg.map) ? msg.map : DEFAULT_MAP;
      room = open(mapId, code, msg.private === true);
    } else if (msg.t === 'campus') { // the open world: the same for everyone, another one when it is full
      room = [...rooms.values()].find((r) => r.stroll && !r.hidden && r.playerCount < r.maxPlayers);
      if (!room) {
        const code = rooms.size < MAX_ROOMS && newCode();
        if (!code) return 'full';
        room = open(CAMPUS.map, code, false);
      }
    } else {
      room = rooms.get(normalizeCode(msg.code));
      if (!room) return 'notfound';
    }
    player = room.addPlayer(ws, msg.name, msg.at, msg.look);
    if (player) return null;
    room = null;
    return 'roomfull';
  };

  // One player's message must never stop the server, which holds everyone's games.
  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    try { onMessage(data); } catch (e) {
      console.error('message handler failed', e);
      ws.terminate();
    }
  });

  function onMessage(data) {
    const now = Date.now();
    tokens = Math.min(300, tokens + (now - lastRefill) * 0.2); // 200 msg/s sustained
    lastRefill = now;
    if (tokens < 1) return;
    tokens -= 1;
    let msg;
    try { msg = JSON.parse(data.toString()); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    if (!player) {
      if (msg.t !== 'create' && msg.t !== 'join' && msg.t !== 'campus') return;
      // The HTTP instrumentation does not see WebSockets: continue the trace of the upgrade
      // request here. Nothing is traced after that, at up to 200 messages/s per player.
      const span = tracer.startSpan(`room ${msg.t}`, { kind: SpanKind.SERVER }, propagation.extract(ROOT_CONTEXT, req.headers));
      const refused = enter(msg);
      if (refused) {
        span.setAttribute('game.refused', refused);
        send({ t: 'error', k: refused });
      } else {
        span.setAttribute('game.players', room.playerCount);
        send(room.welcome(player));
        if (msg.t === 'create' && !room.hidden && !room.stroll) announce(room, player);
      }
      span.end();
      return;
    }
    room.onMessage(player, msg);
  }

  ws.on('close', () => {
    if (room && player) room.removePlayer(player.id);
    room = null; player = null;
  });
  ws.on('error', () => { /* handled by close */ });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch { /* ignore */ }
  }
}, 15000);

server.listen(PORT, () => {
  console.log(`de_supelec server listening on http://localhost:${PORT}`);
});
