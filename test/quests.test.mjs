// The quests as the server sees them. This describes the protocol, whatever serves it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { parseMap } from '../shared/mapdata.js';
import { RULES, TICK_MS } from '../shared/constants.js';
import { EXAMS, EXAM_QUESTIONS, QUESTS, cleanProgress, questDone } from '../shared/quests.js';
import { Room } from '../server/room.js';
import { Campus } from '../server/campus.js';
import { ROUNDS_TO_WIN } from '../server/quests.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pools = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/exams.json')));
const load = (file) => parseMap(fs.readFileSync(path.join(ROOT, 'maps', `${file}.dsm`)));
const socket = () => ({ readyState: 1, bufferedAmount: 0, msgs: [], send(m) { this.msgs.push(JSON.parse(m)); }, close() {} });

// ------------------------------------------------------------------ the questions

test('every subject has more questions than an exam, each with four different answers and an explanation', () => {
  assert.deepEqual(Object.keys(pools), Object.keys(EXAMS));
  for (const [subject, pool] of Object.entries(pools)) {
    assert.ok(pool.length > EXAM_QUESTIONS, subject);
    assert.equal(new Set(pool.map(([q]) => q)).size, pool.length, subject);
    for (const row of pool) {
      assert.ok(row.length === 6 && row.every((x) => typeof x === 'string' && x), row[0]);
      assert.equal(new Set(row.slice(1, 5)).size, 4, row[0]);
    }
  }
});

// ------------------------------------------------------------------ exams

const campus = new Campus('TEST1', load('campus'));
function candidate(place = 'amphi') {
  const ws = socket(), p = campus.addPlayer(ws, 'Alice');
  if (place === 'amphi') p.sim.origin = [-700, -1700, 274]; // Amphi Ferrié
  const ask = (m) => { ws.msgs.length = 0; campus.onMessage(p, m); return ws.msgs.find((x) => x.t === 'exam' || x.t === 'grade'); };
  return { p, ask };
}
const answerOf = (subject, { q, c }) => c.indexOf(pools[subject].find(([x]) => x === q)[1]);

test('an exam: ten questions drawn from the subject, without the answers', () => {
  const { p, ask } = candidate(), m = ask({ t: 'exam', s: 'signal' });
  assert.deepEqual(Object.keys(m).sort(), ['q', 's', 't']);
  assert.equal(m.q.length, EXAM_QUESTIONS);
  assert.equal(new Set(m.q.map(({ q }) => q)).size, EXAM_QUESTIONS);
  for (const x of m.q) {
    assert.deepEqual(Object.keys(x).sort(), ['c', 'q']);
    const [, ...row] = pools.signal.find(([q]) => q === x.q);
    assert.deepEqual([...x.c].sort(), row.slice(0, 4).sort());
  }
  campus.removePlayer(p.id);
});

test('the right answer is not always in the same position', () => {
  const { p, ask } = candidate(), seen = new Set();
  for (let i = 0; i < 20; i++) for (const x of ask({ t: 'exam', s: 'maths' }).q) seen.add(answerOf('maths', x));
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3]);
  campus.removePlayer(p.id);
});

for (const [right, grade, ok] of [[10, 20, true], [6, 12, true], [5, 10, false], [0, 0, false]]) {
  test(`${right} right answers: ${grade}/20, ${ok ? 'passed' : 'failed'}`, () => {
    const { p, ask } = candidate(), { q } = ask({ t: 'exam', s: 'automatique' }), key = q.map((x) => answerOf('automatique', x));
    const m = ask({ t: 'answers', a: key.map((k, i) => (i < right ? k : i % 2 ? -1 : (k + 1) % 4)) });
    assert.deepEqual([m.s, m.g, m.ok, m.r], ['automatique', grade, ok, key]);
    assert.equal(m.w.length, EXAM_QUESTIONS);
    // the correction is known now: the same sheet cannot be handed in again
    assert.equal(ask({ t: 'answers', a: key }), undefined);
    campus.removePlayer(p.id);
  });
}

test('exams are sat in the five lecture theatres, not on the lawn along their windows', () => {
  const { p, ask } = candidate();
  for (const origin of [[-1392, -1088, 302], [-768, -1568, 302], [672, -1808, 302], [1696, -1536, 302], [-976, 5056, 129]]) {
    p.sim.origin = origin;
    assert.equal(ask({ t: 'exam', s: 'physique' }).no, undefined, origin);
  }
  p.sim.origin = [1366, -1984, 271]; // the plan says Amphi Boucherot there
  assert.equal(ask({ t: 'exam', s: 'physique' }).no, 'place');
  campus.removePlayer(p.id);
});

test('no exam outside the lecture theatres, nor in an unknown subject; nonsense does no harm', () => {
  const out = candidate('hall');
  assert.equal(out.ask({ t: 'exam', s: 'maths' }).no, 'place');
  assert.equal(out.ask({ t: 'answers', a: [0] }), undefined);
  campus.removePlayer(out.p.id);
  const { p, ask } = candidate();
  for (const s of ['poterie', '__proto__', 'constructor', null, 3, ['maths']]) assert.equal(ask({ t: 'exam', s }).no, 'unknown');
  ask({ t: 'exam', s: 'maths' });
  for (const a of [undefined, null, 'abc', { length: 10 }]) assert.equal(ask({ t: 'answers', a }), undefined);
  assert.equal(ask({ t: 'answers', a: [null, '0', {}, 99, -5] }).g, 0);
  campus.removePlayer(p.id);
});

// ------------------------------------------------------------------ winning a match

function match(names = [['Alice', 'T'], ['Bob', 'CT']]) {
  const room = new Room('TEST2', load('de_supelec')), players = {};
  for (const [name, team] of names) {
    const ws = socket(), p = room.addPlayer(ws, name);
    room.setTeam(p, team);
    players[name] = { p, team: p.team, won: () => ws.msgs.flatMap((m) => m.pev || []).some((e) => e.e === 'quest' && e.q === 'cs') };
  }
  const until = (phase) => { for (let i = 0; room.phase !== phase && i < 60000 / TICK_MS; i++) room.step(); assert.equal(room.phase, phase); };
  const rounds = (n, winner) => { for (let i = 0; i < n; i++) { until('freeze'); room.endRound(winner, 'elim'); } };
  return { room, players, rounds, flush: () => { for (let i = 0; i < 4; i++) room.step(); } };
}

test('the winners of a match are told, the losers and the spectators are not', () => {
  const { players: { Alice, Bob, Carl }, rounds, flush } = match([['Alice', 'T'], ['Bob', 'CT'], ['Carl', 'SPEC']]);
  rounds(3, Bob.team);
  rounds(RULES.winRounds - 1, Alice.team);
  flush();
  assert.equal(Alice.won(), false); // one round is not a match
  rounds(1, Alice.team);
  flush();
  assert.deepEqual([Alice.won(), Bob.won(), Carl.won()], [true, false, false]);
});

test('joining the winners at the end is not winning', () => {
  const { room, players: { Alice, Bob, Carl }, rounds, flush } = match([['Alice', 'T'], ['Bob', 'CT'], ['Carl', 'CT']]);
  rounds(RULES.winRounds - ROUNDS_TO_WIN + 1, Alice.team);
  room.setTeam(Carl.p, 'T');
  rounds(ROUNDS_TO_WIN - 1, Alice.team);
  flush();
  assert.equal(room.phase, 'matchover');
  assert.deepEqual([Alice.won(), Bob.won(), Carl.won()], [true, false, false]);
});

test('rounds against nobody but absent players do not count', () => {
  const { players: { Alice, Bob }, rounds, flush, room } = match();
  Bob.p.lastInput = -RULES.awayAfter * 1000;
  room.checkIdle = () => { Bob.p.away = true; };
  rounds(RULES.winRounds, Alice.team);
  flush();
  assert.equal(room.phase, 'matchover');
  assert.equal(Alice.won(), false);
});

// ------------------------------------------------------------------ progress kept by the browser

test('a quest is done with every exam above 10; what the browser kept is never trusted blindly', () => {
  const [cs, exams] = QUESTS, all = (g) => ({ exams: Object.fromEntries(Object.keys(EXAMS).map((s) => [s, g])) });
  assert.equal(questDone(exams, all(12)), true);
  assert.equal(questDone(exams, all(10)), false);
  assert.equal(questDone(exams, { exams: { ...all(20).exams, maths: 8 } }), false);
  assert.equal(questDone(cs, { cs: true }), true);
  for (const x of [null, 3, 'a', [], { cs: 'oui', exams: 4 }, { exams: { maths: 'x', poterie: 20 } }]) assert.deepEqual(cleanProgress(x), { exams: {} });
});

// ------------------------------------------------------------------ over the network

let server, port;
before(async () => {
  port = 9100 + Math.floor(Math.random() * 800);
  server = spawn(process.execPath, [path.join(ROOT, 'server/index.js')], { env: { ...process.env, PORT: String(port), NODE_ENV: 'production' } });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => String(d).includes('listening') && resolve()); server.on('exit', reject); });
});
after(() => server.kill());

test('the questions and their answers cannot be downloaded', async () => {
  for (const url of ['/server/exams.json', '/client/../server/exams.json', '/shared/%2e%2e/server/exams.json', '/exams.json']) {
    assert.equal((await fetch(`http://localhost:${port}${url}`)).status, 404, url);
  }
});

test('over the network: refused in the hall where one arrives', async () => {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  await new Promise((r) => ws.on('open', r));
  const reply = new Promise((resolve) => ws.on('message', (d) => {
    const m = JSON.parse(String(d));
    if (m.t === 'welcome') ws.send(JSON.stringify({ t: 'exam', s: 'maths' }));
    if (m.t === 'exam') resolve(m);
  }));
  ws.send(JSON.stringify({ t: 'campus', name: 'Alice' }));
  assert.deepEqual(await reply, { t: 'exam', s: 'maths', no: 'place' });
  ws.close();
});
