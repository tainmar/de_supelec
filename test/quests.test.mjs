// The quests as the page sees them. Exams and matches are up to the server: crates/server/tests/quests.rs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import { EXAMS, EXAM_QUESTIONS, EXAM_POINTS, QUESTS, cleanProgress, passed, questDone, questState } from '../shared/quests.js';
import { ROOT, SERVER, listening } from './server.mjs';

test('the page and the server have the same subjects, and an exam is out of 20', () => {
  const pools = JSON.parse(fs.readFileSync(path.join(ROOT, 'crates/server/data/exams.json')));
  assert.deepEqual(Object.keys(pools), Object.keys(EXAMS));
  assert.equal(EXAM_QUESTIONS * EXAM_POINTS, 20);
  assert.deepEqual([10, 11].map(passed), [false, true]);
});

// ------------------------------------------------------------------ progress kept by the browser

test('a quest is done with every exam above 10; what the browser kept is never trusted blindly', () => {
  const [cs, foot, relais, exams] = QUESTS, all = (g) => ({ exams: Object.fromEntries(Object.keys(EXAMS).map((s) => [s, g])) });
  assert.equal(questDone(exams, all(12)), true);
  assert.equal(questDone(exams, all(10)), false);
  assert.equal(questDone(exams, { exams: { ...all(20).exams, maths: 8 } }), false);
  assert.equal(questDone(cs, { cs: true }), true);
  assert.deepEqual(cleanProgress({ foot: true }), { foot: true, exams: {} });
  assert.deepEqual([questState(foot, {}), questState(foot, { foot: true })], ['–', '✓']);
  assert.deepEqual([questState(relais, { foot: true }), questState(relais, cleanProgress({ relais: true }))], ['–', '✓']);
  assert.deepEqual([{}, { exams: { maths: 12, signal: 10 } }, all(12)].map((p) => questState(exams, p)), ['0/8', '1/8', '✓']);
  for (const x of [null, 3, 'a', [], { cs: 'oui', exams: 4 }, { exams: { maths: 'x', poterie: 20 } }]) assert.deepEqual(cleanProgress(x), { exams: {} });
});

// ------------------------------------------------------------------ over the network

let server, port;
before(async () => {
  port = 9100 + Math.floor(Math.random() * 800);
  server = spawn(SERVER, { env: { ...process.env, PORT: String(port), NODE_ENV: 'production' } });
  await listening(server);
});
after(() => server.kill());

test('the questions and their answers cannot be downloaded', async () => {
  for (const url of ['/crates/server/data/exams.json', '/server/exams.json', '/client/../server/exams.json', '/shared/%2e%2e/server/exams.json', '/exams.json']) {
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
