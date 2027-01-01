import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { passed, whileMoving } from '../tools/check/progress.mjs';
import { listening } from './server.mjs';

test('only the Node summary gives the number of successes', () => {
  assert.equal(passed('ok 1 - a slow match can pass 90 seconds\n# pass 214\r\n# fail 0'), 214);
  assert.equal(passed('✔ a slow match can pass 90 seconds\nℹ pass 214\nℹ fail 0'), 214);
  assert.throws(() => passed('✔ a slow match can pass 90 seconds'), /Missing pass count/);
});

// The second one would replace the first without a word, and a whole scenario would no longer be played: it happened to the first minute.
test('no two scenarios have the same name', () => {
  const names = [...readFileSync(new URL('../tools/check/scenarios.mjs', import.meta.url), 'utf8').matchAll(/^ {2}async '?([\w-]+)'?\(/gm)].map(([, name]) => name);
  assert.ok(names.length > 40, `${names.length} scenarios found`);
  assert.deepEqual(names.filter((name, i) => names.indexOf(name) < i), []);
});

// The clock that watches the game is independent of the ticks inside the page.
function clock(t) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  return async (seconds) => {
    for (let i = 0; i < seconds; i += 5) { t.mock.timers.tick(5000); await Promise.resolve(); }
  };
}

test('a slow match can pass 90 seconds, then finish without another poll', async (t) => {
  const wait = clock(t), game = Promise.withResolvers();
  let ticks = 0;
  const watched = whileMoving(game.promise, { evaluate: () => ({ ticks: ++ticks, frames: ticks }) }, 90);
  await wait(210);
  game.resolve('full time');
  assert.equal(await watched, 'full time');
  const end = ticks;
  await wait(100);
  assert.equal(ticks, end);
});

test('a stalled game reports its last tick and position even if pictures keep coming', async (t) => {
  const wait = clock(t);
  let frames = 0;
  const page = { evaluate: () => ({ ticks: 28, frames: ++frames, at: [4, 5, 6], phase: 'Play' }) };
  const stopped = assert.rejects(whileMoving(new Promise(() => {}), page, 90), /90 s: tick 28, frame \d+, at 4,5,6, Play/);
  await wait(100);
  await stopped;
});

test('a frozen page cannot hang the deadline or queue a second reading', async (t) => {
  const wait = clock(t);
  let requests = 0;
  const page = { evaluate() { requests++; return new Promise(() => {}); } };
  const stopped = assert.rejects(whileMoving(new Promise(() => {}), page, 90), /no game progress for 90 s: the page has not answered/);
  await wait(90);
  await stopped;
  assert.equal(requests, 1);
});

test('a scenario that plays in a second page moves, though the first one stays at the door', async (t) => {
  const wait = clock(t), game = Promise.withResolvers(), door = { evaluate: () => ({ ticks: 0, frames: 0 }) }, open = [door];
  let ticks = 0;
  const watched = whileMoving(game.promise, () => open, 90);
  await wait(30);
  open.push({ evaluate: () => ({ ticks: Math.min(++ticks, 40), frames: ticks }) });
  await wait(200);
  assert.ok(ticks >= 40, `${ticks} looks at the second page`);
  const stopped = assert.rejects(watched, /90 s: tick 0, frame 0; page 2: tick 40/);
  await wait(95);
  await stopped;
});

test('a second page in real time, whose ticks nobody counts, has four times as long, and no more', async (t) => {
  const wait = clock(t), door = { evaluate: () => ({ ticks: 0, frames: 0 }) }, network = { evaluate: () => ({ real: true, ticks: 0, frames: 0, at: [1, 2, 3] }) };
  const game = Promise.withResolvers(), watched = whileMoving(game.promise, () => [door, network], 90);
  await wait(260);
  game.resolve('back');
  assert.equal(await watched, 'back');
  const stuck = assert.rejects(whileMoving(new Promise(() => {}), () => [door, network], 90), /90 s: tick 0, frame 0; page 2: in real time, at 1,2,3/);
  await wait(370);
  await stuck;
});

test('a scenario failure is reported immediately', async () => {
  const error = new Error('missed a turn');
  await assert.rejects(whileMoving(Promise.reject(error), {}, 90), (e) => e === error);
});

test('the quests tell how to build a missing server', async () => {
  await assert.rejects(listening(spawn('target/does-not-exist/server')), /cargo build -p server/);
});

test('the listening message can arrive in pieces and a silent server cannot hang the tests', async (t) => {
  const wait = clock(t), server = Object.assign(new EventEmitter(), { stdout: new EventEmitter() });
  const ready = listening(server);
  server.stdout.emit('data', 'server listen');
  server.stdout.emit('data', 'ing on port');
  await ready;
  assert.equal(server.stdout.listenerCount('data'), 0);
  const stopped = assert.rejects(listening(server), /still not listening/);
  await wait(30);
  await stopped;
  assert.equal(server.listenerCount('exit'), 0);
  assert.equal(server.listenerCount('error'), 0);
  assert.equal(server.stdout.listenerCount('data'), 0);
});
