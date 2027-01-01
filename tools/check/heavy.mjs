// What `npm run check:heavy` adds, on the machine with the big graphics card: a full campus, and an evening on one phone.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { BTN } from '../../shared/constants.js';
import { openMap } from '../../test/map-tools.mjs';
import { Phone, launch, sleep, startServer } from './browser.mjs';

// One heavy job at a time on the graphics card, whoever started it. The one before may have ended without a word.
export async function alone(work) {
  const file = path.join(os.homedir(), '.cache/de_supelec/gpu.lock');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (let told = false; ;) {
    try { fs.writeFileSync(file, String(process.pid), { flag: 'wx' }); break; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const holder = Number(fs.readFileSync(file, 'utf8').trim() || 0);
    if (!runs(holder)) { fs.rmSync(file, { force: true }); continue; }
    if (!told) console.log(`the graphics card is taken by the process ${holder}: waiting for it`);
    told = true;
    await sleep(2000);
  }
  const free = () => fs.rmSync(file, { force: true });
  process.once('exit', free);
  try { return await work(); } finally { free(); process.off('exit', free); }
}
function runs(pid) { try { process.kill(pid, 0); return pid > 0; } catch (e) { return e.code === 'EPERM'; } }

const PEOPLE = 80, MATCHES = 2, SECONDS = 40; // an address may open 100 connections
const busy = (pid) => { const f = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return (Number(f[11]) + Number(f[12])) / Number(execFileSync('getconf', ['CLK_TCK'])); };

// Players who walk, jump and turn at random, as fast as real ones send it.
class Walker {
  constructor(url, first, later = []) {
    Object.assign(this, { gaps: [], last: 0, seq: 0, tm: 0, yaw: Math.random() * 360, buttons: BTN.FORWARD, closed: false });
    this.ws = new WebSocket(url.replace('http', 'ws') + '/ws');
    this.ws.on('open', () => this.ws.send(JSON.stringify(first)));
    this.ws.on('error', () => { this.closed = true; });
    this.ws.on('close', () => { this.closed = true; });
    this.ws.on('message', (d) => {
      const text = String(d);
      if (text.includes('"t":"welcome"')) { this.in = JSON.parse(text); for (const m of later) this.ws.send(JSON.stringify(m)); return; }
      if (!text.includes('"tm":')) return;
      const now = performance.now(), m = JSON.parse(text);
      if (m.t !== 's') return;
      if (this.last) this.gaps.push(now - this.last);
      this.last = now; this.tm = m.tm;
    });
    this.timer = setInterval(() => {
      if (this.ws.readyState !== 1 || !this.last) return;
      if (Math.random() < 0.05) { this.yaw = Math.random() * 360; this.buttons = [BTN.FORWARD, BTN.FORWARD | BTN.SPRINT, BTN.FORWARD | BTN.JUMP, BTN.LEFT, 0][Math.floor(Math.random() * 5)]; }
      this.ws.send(JSON.stringify({ t: 'c', c: [0, 1].map(() => [++this.seq, 0, this.yaw, this.buttons, 0, this.tm - 100]) }));
    }, 1000 / 32);
  }
  leave() { clearInterval(this.timer); this.ws.close(); }
}

export const STEPS = {
  // Does the server keep its rhythm with that many people? The websites of friends have one processor, not thirty.
  async crowd() {
    const server = await startServer({ seed: null }), people = [];
    try {
      for (let i = 0; i < PEOPLE; i++) { people.push(new Walker(server.url, { t: 'campus', name: `Marcheur ${i}` })); await sleep(25); }
      for (let m = 0; m < MATCHES; m++) {
        const host = new Walker(server.url, { t: 'create', name: `Hôte ${m}`, map: 'ecole' }, [{ t: 'team', team: 'T' }]);
        people.push(host);
        for (let t = 0; t < 100 && !host.in; t++) await sleep(50);
        assert.ok(host.in, 'a match can be created');
        for (let i = 0; i < 7; i++) people.push(new Walker(server.url, { t: 'join', code: host.in.code, name: `Joueur ${m}${i}` }, [{ t: 'team', team: 'AUTO' }]));
      }
      await sleep(4000);
      for (const p of people) p.gaps.length = 0;
      const health = await (await fetch(server.url + '/health')).json(), before = busy(server.pid), began = Date.now();
      await sleep(SECONDS * 1000);
      const load = (busy(server.pid) - before) / ((Date.now() - began) / 1000), memory = Number(/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${server.pid}/status`, 'utf8'))[1]) / 1024;
      assert.deepEqual(people.filter((p) => p.closed).length, 0, 'nobody is sent away');
      const gaps = people.flatMap((p) => p.gaps).sort((a, b) => a - b), usual = gaps[gaps.length >> 1], late = gaps[Math.floor(gaps.length * 0.999)];
      assert.ok(gaps.length > people.length * SECONDS * 10, `only ${gaps.length} states received`);
      assert.ok(late < usual * 3, `one state in a thousand comes ${late.toFixed(0)} ms after the one before, instead of ${usual.toFixed(0)}`);
      assert.ok(load < 0.8, `${load.toFixed(2)} processors: too much for a small server`);
      return `${people.length} players (${health.players ?? '?'} counted), a state every ${usual.toFixed(0)} ms, ${late.toFixed(0)} at worst once in a thousand, ${(load * 100).toFixed(0)} % of a processor, ${memory.toFixed(0)} MB`;
    } finally { for (const p of people) p.leave(); server.stop(); }
  },

  // A phone goes round and round: campus, football, back. What it holds in memory must stop growing.
  async evening() {
    const server = await startServer(), browser = await launch({ gpu: true });
    try {
      const phone = await Phone.open(browser, server), held = [];
      await phone.enter('Nocturne');
      await phone.settle();
      for (let turn = 0; turn < 6; turn++) {
        for (const [at, yaw] of [[[96, -2480, 70], 90], [[780, -420, 237], 195], [[300, 1400, 16], 110], [[1180, 5300, 181], -90]]) { await phone.stand(at, yaw, 0); await phone.frames(12, 16, { drawn: true }); }
        await phone.page.evaluate(() => { window.__S.foot.play(); });
        await phone.until(() => window.__S.foot.playing && window.__S.foot.last, { seconds: 30 });
        await phone.frames(20, 33, { drawn: true });
        await phone.tap('#footMenu'); await phone.tap('#footLeave');
        await phone.until(() => !window.__S.foot.playing, { seconds: 20 });
        await phone.frames(20, 16, { drawn: true });
        await phone.cdp.send('HeapProfiler.collectGarbage');
        const { usedSize } = await phone.cdp.send('Runtime.getHeapUsage'), { textures, buffers, programs } = await phone.page.evaluate(() => ({ ...window.__check.count(), programs: window.__S.renderer.info.programs.length }));
        held.push({ textures, buffers, programs, script: usedSize });
      }
      assert.deepEqual(phone.problems.filter((p) => !p.includes('AudioContext')), []);
      const [, first] = held, last = held.at(-1);
      for (const [k, most] of [['textures', 1.01], ['buffers', 1.01], ['programs', 1], ['script', 1.05]]) assert.ok(last[k] <= first[k] * most, `${k} grow from ${first[k]} to ${last[k]} in four turns`);
      return `textures ${(last.textures / 1e6).toFixed(0)} MB, geometry ${(last.buffers / 1e6).toFixed(0)} MB, script ${(last.script / 1e6).toFixed(0)} MB, the same after six turns`;
    } finally { await browser.close(); server.stop(); }
  },

  // What a phone draws from everywhere on the campus, in eight directions, seen from behind as one plays: on all the ways that
  // people take, and on the lawns. Some minutes.
  async everywhere() {
    const limits = JSON.parse(fs.readFileSync(new URL('./budgets.json', import.meta.url), 'utf8')), CELL = 250, LAWN = 480, WINDOWS = 4;
    const { world } = openMap('campus'), { routes } = JSON.parse(fs.readFileSync(new URL('../../maps/campus.paths.json', import.meta.url), 'utf8')), spots = new Map();
    // Somebody standing there, one for each cell
    const add = (x, y, above, below) => {
      const t = world.playerTrace([x, y, above], [x, y, below], 0), feet = t.endpos[2] - 36, key = [x / CELL, y / CELL, feet / 100].map(Math.round).join();
      if (!t.startsolid && t.fraction < 1 && !spots.has(key)) spots.set(key, [x, y, feet + 3]);
    };
    for (const way of Object.values(routes)) for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1], way[i]], n = Math.max(1, Math.floor(Math.hypot(a[0] - b[0], a[1] - b[1]) / (CELL * 0.6)));
      for (let k = 0; k <= n; k++) { const [x, y, z] = a.map((v, j) => v + ((b[j] - v) * k) / n); add(x, y, z + 50, z - 60); }
    }
    for (let x = -11800; x < 3600; x += LAWN) for (let y = -4200; y < 6200; y += LAWN) add(x, y, 700, -200);
    const list = [...spots.values()], seen = [], servers = [], browser = await launch({ gpu: true });
    try {
      await Promise.all(Array.from({ length: WINDOWS }, async (_, window) => {
        const server = await startServer(); // each on its own campus: they would stand in each other's pictures
        servers.push(server);
        const phone = await Phone.open(browser, server);
        await phone.enter('Arpenteur');
        await phone.settle();
        await phone.frames(2, 16, { drawn: true });
        for (let i = window; i < list.length; i += WINDOWS) {
          await phone.ask({ to: list[i] });
          for (let yaw = 11; yaw < 360; yaw += 45) seen.push({ at: list[i].map(Math.round), yaw, ...await phone.turn(yaw) });
        }
      }));
    } finally { await browser.close(); for (const server of servers) server.stop(); }
    assert.ok(seen.length > 5000, `only ${seen.length} views`);
    const worst = (what) => seen.toSorted((a, b) => b[what] - a[what]), over = seen.filter((v) => v.draws > limits.draws.limit || v.triangles > limits.triangles.limit);
    const tell = ({ at, yaw, draws, triangles }) => `${at}, looking to ${yaw}: ${draws} draws, ${triangles} triangles`;
    assert.equal(over.length, 0, `${over.length} views of ${seen.length} over the limits:\n${worst('triangles').filter((v) => over.includes(v)).slice(0, 20).map(tell).join('\n')}`);
    return `${seen.length} views; the most triangles at ${tell(worst('triangles')[0])}; the most draws at ${tell(worst('draws')[0])}`;
  },
};
