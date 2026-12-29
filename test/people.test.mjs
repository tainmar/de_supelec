// The open campus: its people, the computer that starts Counter-Strike, and the fact that nobody is armed there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openMap } from './map-tools.mjs';
import { Campus } from '../server/campus.js';
import { PATHS } from '../server/people.js';
import { LINES } from '../server/lines.js';
import { ACTS, CAMPUS, LOOKS, findPc } from '../shared/campus.js';
import { PLACES } from '../shared/places.js';
import { BTN } from '../shared/constants.js';

const { map, world } = openMap('campus');
const socket = () => ({ readyState: 1, bufferedAmount: 0, got: [], send(m) { this.got.push(JSON.parse(m)); } });
const room = () => new Campus('TEST', map, { mapId: 'campus' });
const run = (r, ticks) => { for (let i = 0; i < ticks; i++) r.step(); };
const place = (p, x, y, z) => { p.sim.origin = [x, y, z + 36]; p.sim.velocity = [0, 0, 0]; };
const spoken = (ws) => ws.got.flatMap((m) => m.ev ?? []).filter((e) => e.e === 'say');

test('the ways of the people fit the map: floor under their feet, room for a body', () => {
  const wrong = [], look = (name, way) => {
    for (let i = 0; i < way.length; i++) {
      const [x, y, z] = way[i], [px, py, pz] = way[Math.max(0, i - 1)], n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 64));
      for (let k = 1; k <= n; k++) {
        const q = [px + ((x - px) * k) / n, py + ((y - py) * k) / n, pz + ((z - pz) * k) / n + 36];
        // up to a step above or below the straight line between two points; lifted less under a low lintel
        const stands = [19, 9, 1].some((up) => { const t = world.playerTrace([q[0], q[1], q[2] + up], [q[0], q[1], q[2] - 22], 0); return !t.startsolid && t.fraction < 1; });
        if (!stands) wrong.push(`${name}: ${q.map(Math.round)}`);
      }
    }
  };
  for (const p of PATHS.places) p.spots.forEach((w) => look(p.name, w));
  for (const [k, w] of Object.entries(PATHS.routes)) look(k.split('-').map((i) => PATHS.places[i].name).join(' > '), w);
  assert.deepEqual([...new Set(wrong)].slice(0, 10), [], 'run node tools/map/paths.mjs');
});

test('everyone is somewhere, walks smoothly, and stays out of the walls', () => {
  const r = room();
  r.addPlayer(socket(), 'Alice');
  const { all } = r.people;
  assert.ok(all.length >= 40);
  const from = all.map((p) => [p.x, p.y]);
  let inside = 0, looked = 0;
  for (let i = 0; i < 64 * 120; i++) {
    const before = all.map((p) => [p.x, p.y]);
    r.step();
    all.forEach((p, k) => assert.ok(Math.hypot(p.x - before[k][0], p.y - before[k][1]) < 16, `${p.name} jumps`));
    if (i % 32 === 0) for (const p of all) if (!p.seated) { looked++; if (world.pointContents([p.x, p.y, p.z + 40]) !== world.pointContents([30, -2150, 280])) inside++; }
  }
  assert.ok(inside / looked < 0.002, `${inside} of ${looked} positions are inside a wall`);
  assert.ok(all.filter((p, k) => Math.hypot(p.x - from[k][0], p.y - from[k][1]) > 300).length > 15, 'most went somewhere');
});

test('one speaks to somebody close, who stops, turns round and answers; not to somebody far away', () => {
  const r = room(), ws = socket(), a = r.addPlayer(ws, 'Alice');
  const p = r.people.all.find((q) => q.job === 'student' && q.way && !q.seated);
  place(a, p.x + 60, p.y, p.z);
  r.onMessage(a, { t: 'talk', n: p.id });
  run(r, 32);
  assert.equal(spoken(ws).filter((e) => e.n === p.id).length, 1);
  assert.equal(p.act, 'talk');
  const [x, y] = [p.x, p.y];
  run(r, 64);
  assert.ok(Math.hypot(p.x - x, p.y - y) < 30, 'they stay to answer');
  place(a, p.x + 900, p.y, p.z);
  run(r, 64);
  r.onMessage(a, { t: 'talk', n: p.id });
  for (const n of [0, -1, 9999, 'x', null, 1e99]) r.onMessage(a, { t: 'talk', n });
  run(r, 4);
  assert.equal(spoken(ws).filter((e) => e.n === p.id).length, 1);
});

test('run into somebody: they protest, then run away', () => {
  const r = room(), ws = socket(), a = r.addPlayer(ws, 'Alice');
  const p = r.people.all.find((q) => !q.way && !q.seated && q.job === 'student');
  p.until = 1e9;
  const charge = () => { for (let i = 0; i < 8; i++) { place(a, p.x + 40, p.y, p.z); a.sim.velocity = [-280, 0, 0]; r.step(); } };
  charge();
  assert.ok(LINES.bump.includes(p.said.at(-1)));
  a.sim.origin[0] += 3000;
  run(r, 64 * 3);
  charge();
  assert.ok(LINES.flee.includes(p.said.at(-1)));
  a.sim.origin[0] += 3000;
  run(r, 64);
  assert.equal(p.act, 'run');
  run(r, 64 * 9);
  assert.notEqual(p.act, 'run', 'and calm down');
});

test('they open the doors on their way, which shut again behind them; a door opened by a player stays open', () => {
  const r = room(), a = r.addPlayer(socket(), 'Alice'), { doors } = r;
  const crossing = (p) => [...doors.all.values()].find((d) => !d.leaves[0].moving && d.leaves[0].angle === 0 && [0, 1].every((k) => [p.x, p.y][k] > d.min[k] - 4 && [p.x, p.y][k] < d.max[k] + 4) && p.z + 60 > d.min[2] && p.z < d.max[2]);
  let opened = 0, shut = 0;
  const was = new Map();
  place(a, 30, -2500, 237);
  for (let i = 0; i < 64 * 240; i++) {
    r.step();
    if (i > 64) for (const p of r.people.all) if (p.way) assert.equal(crossing(p)?.name, undefined, `${p.name} walks through a shut door`);
    for (const { name } of doors.all.values()) { const open = !!doors.state[name]?.open; if (open && !was.get(name)) opened++; if (!open && was.get(name)) shut++; was.set(name, open); }
  }
  assert.ok(opened > 0 && shut > 0, `${opened} opened, ${shut} shut`);
  doors.state = { amphi_4: { open: true, at: r.time } };
  run(r, 64 * 20);
  assert.ok(doors.state.amphi_4.open);
});

test('unarmed: no weapon, no shop, no team, no wound; walking and running', () => {
  const r = room(), a = r.addPlayer(socket(), 'Alice'), b = r.addPlayer(socket(), 'Bob');
  assert.deepEqual([a.sim.slots[1], a.sim.slots[2]], [null, null]);
  r.onMessage(a, { t: 'buy', i: 'ak47' });
  r.onMessage(a, { t: 'team', team: 'CT' });
  assert.deepEqual([a.sim.slots[1], a.team], [null, b.team]);
  place(b, 30, -2500, 237); place(a, 30, -2460, 237);
  const go = (buttons, n = 64) => { const y = a.sim.origin[1]; for (let i = 0; i < n; i++) { r.handleCmds(a, [[a.lastSeq + 1, 0, 270, buttons, 0, 0]]); r.step(); } return Math.abs(a.sim.origin[1] - y); };
  go(BTN.ATTACK); go(BTN.ATTACK2);
  assert.equal(b.health, 100);
  assert.ok(!r.events.some((e) => e.e === 'snd'));
  place(b, 400, -2400, 237);
  const walk = go(BTN.FORWARD | BTN.WALK), jog = go(BTN.FORWARD);
  place(a, 30, -2300, 237);
  const sprint = go(BTN.FORWARD | BTN.SPRINT);
  assert.ok(walk > 45 && walk < 90 && jog > 150 && jog < 200 && sprint > 290, `${walk}, ${jog} and ${sprint} in a second`);
});

test('the old computer is within reach of the place where one comes back from a game', () => {
  const pc = findPc(map.entities), r = room();
  const a = r.addPlayer(socket(), 'Alice', 'pc');
  assert.deepEqual(a.sim.origin, pc.stand);
  assert.ok(!world.playerTrace(pc.stand, pc.stand, 0).startsolid);
  assert.ok(Math.hypot(pc.at[0] - pc.stand[0], pc.at[1] - pc.stand[1]) < 80);
  const b = r.addPlayer(socket(), 'Bob', 'pc');
  assert.ok(Math.hypot(b.sim.origin[0] - pc.stand[0], b.sim.origin[1] - pc.stand[1]) > 32, 'not inside one another');
});

test('the manager of the halls of residence stays in his office and lectures those who come in', () => {
  const r = room(), ws = socket(), a = r.addPlayer(ws, 'Alice'), boss = r.people.all.find((p) => p.job === 'manager');
  const [x, y] = [boss.x, boss.y], his = () => spoken(ws).filter((e) => e.n === boss.id).map((e) => e.s);
  const t = world.playerTrace([x, y, boss.z + 40], [x, y, boss.z + 30], 0);
  assert.ok(!t.startsolid && t.fraction < 1, 'he stands on the floor');
  run(r, 64);
  assert.deepEqual(his(), [], 'silent when alone');
  place(a, x - 90, y - 60, boss.z);
  run(r, 64);
  assert.ok(LINES.welcome.includes(his()[0]));
  assert.ok(Math.cos(((boss.yaw - (Math.atan2(-60, -90) * 180) / Math.PI) * Math.PI) / 180) > 0.95, 'he faces the visitor');
  run(r, 64 * 13);
  assert.ok(LINES.manager.includes(his()[1]));
  assert.deepEqual([boss.x, boss.y], [x, y]);
});

test('what is said fits in a bubble, and is said in places that exist', () => {
  const names = new Set(PLACES.map(([n]) => n));
  for (const n of Object.keys(LINES.places)) assert.ok(names.has(n), n);
  const all = [...LINES.student, ...LINES.teacher, ...LINES.cook, ...LINES.welcome, ...LINES.manager, ...LINES.chatter, ...LINES.bump, ...LINES.flee, ...Object.values(LINES.places).flat()];
  for (const t of all) assert.ok(t.length < 110, t);
  assert.equal(new Set(all).size, all.length);
});

test('each body of the cast has its files, and each act its clip', () => {
  const dir = new URL('../client/assets/models/players/', import.meta.url);
  for (const [, model] of room().people.roster()) for (const f of ['.glb', '.webp', '_n.webp']) assert.ok(fs.existsSync(new URL(model + f, dir)), model + f);
  const clips = new Set(['moves.glb', 'gestures.glb'].flatMap((f) => { const b = fs.readFileSync(new URL(f, dir)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))).animations.map((a) => a.name); }));
  for (const a of ACTS) assert.ok(clips.has(a), a);
  assert.equal(CAMPUS.map, 'campus');
});

test('one is the character one chose, for everyone, also when coming back from a match; a wrong name gives one of the list', () => {
  const r = room(), ws = socket(), look = LOOKS[7][0];
  const seen = () => new Map(ws.got.filter((m) => m.t === 'r').at(-1).l.map((p) => [p[1], p[9]]));
  r.addPlayer(ws, 'Alice', undefined, look);
  const b = r.addPlayer(socket(), 'Bob', undefined, LOOKS[3][0]);
  run(r, 4);
  assert.deepEqual([...seen()], [['Alice', look], ['Bob', LOOKS[3][0]]]);
  r.removePlayer(b.id);
  r.addPlayer(socket(), 'Bob', 'pc', LOOKS[3][0]); // another number, the same character
  for (const [name, wrong] of [['Eve', 'police1'], ['Mal', { a: 1 }], ['Old', undefined]]) r.addPlayer(socket(), name, undefined, wrong);
  run(r, 4);
  assert.equal(seen().get('Bob'), LOOKS[3][0]);
  for (const name of ['Eve', 'Mal', 'Old']) assert.ok(LOOKS.some(([l]) => l === seen().get(name)), name);
});

test('every character one can choose has its files', () => {
  for (const [name] of LOOKS) for (const file of [`models/players/${name}.glb`, `models/players/${name}.webp`, `models/players/${name}_n.webp`, `looks/${name}.webp`]) assert.ok(fs.existsSync(new URL('../client/assets/' + file, import.meta.url)), file);
});
