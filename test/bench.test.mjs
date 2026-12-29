// The walk that measures how smoothly a phone draws the campus, and what is made of its measures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Walk, summary, phoneName, SPEED } from '../client/bench.js';
import { Quality } from '../client/quality.js';
import { openMap, stroll, near } from './map-tools.mjs';

test('the walk goes where a player can go', () => {
  const way = new Walk().route.map(([x, y, z]) => [x, y, z + 37]);
  near(stroll(openMap('campus'), ...way), new Walk().route.at(-1)[2]);
});

test('the walk lasts less than a minute, at a steady speed and without a jump of the view', () => {
  const walk = new Walk();
  assert.ok(walk.seconds > 30 && walk.seconds < 60, `${walk.seconds} s`);
  let before = walk.pose(0);
  for (let t = 1 / 60; t < walk.seconds + 1; t += 1 / 60) {
    const here = walk.pose(t);
    assert.ok([...here.eye, here.yaw].every(Number.isFinite));
    assert.ok(Math.hypot(...here.eye.map((v, i) => v - before.eye[i])) <= SPEED / 60 + 0.01);
    const turn = Math.abs(((here.yaw - before.yaw + 540) % 360) - 180);
    assert.ok(turn < 12, `turns by ${turn} degrees in one picture, at ${t} s`);
    before = here;
  }
});

test('the average counts the time, and the slowest hundredth shows the jolts that it hides', () => {
  const times = [...Array(990).fill(16), ...Array(10).fill(100)];
  assert.deepEqual(summary(times), { average: 59.4, slowest: 10, worst: 100, pictures: 1000 });
  assert.equal(summary([20]).average, 50);
});

test('the phone is named from what its browser tells', async () => {
  assert.equal(await phoneName({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1' }), 'iPhone, iOS 18.3, Safari 18.3');
  assert.equal(await phoneName({ userAgent: 'Mozilla/5.0 (Linux; Android 10; K) Chrome/140', userAgentData: { getHighEntropyValues: async () => ({ model: 'Pixel 7', platform: 'Android', platformVersion: '15.0.0' }) } }), 'Pixel 7, Android 15');
  assert.equal(await phoneName({ userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-A546B) Firefox/140' }), 'SM-A546B');
});

test('a level asked for one measure changes nothing for the next visits, even when the phone does not stand it', () => {
  const kept = new Map(), store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const bench = new Quality({ store, phone: true, asked: 'high' });
  assert.equal(bench.level, 'high');
  assert.equal(bench.start, 'high');
  bench.arrive(); // and nothing more: closed
  assert.equal(new Quality({ store, phone: true }).level, 'medium');
  assert.equal(new Quality({ store, phone: true, asked: 'nonsense' }).level, 'medium');
});
