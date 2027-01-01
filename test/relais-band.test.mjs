// The brass band of the « Trophée Ricard »: each beat of the tune falls on a gulp, whatever the pace does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Band, LEAD, MARK, PACES, ROUND, startOf } from '../client/games/relais/band.js';

const param = (value = 0) => ({ value, calls: [], setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime(v, t) { this.calls.push([v, t]); } });
// A sound card that only writes down what it is asked. late: the silence that this browser leaves before a file
function card(late = 0.03) {
  const ctx = { currentTime: 10, sources: [], createBiquadFilter: () => ({ frequency: param(), connect() {}, disconnect() {} }), createGain: () => ({ gain: param(1), connect() {} }) };
  ctx.createBufferSource = () => { const s = { playbackRate: param(1), connect: (g) => g, start(at, from) { s.at = at; s.from = from; ctx.sources.push(s); }, stop(at) { s.until = at; } }; return s; };
  const read = async (name) => { const seconds = name === 'end' ? 8 : ROUND * name / 64 + 0.6, x = new Float32Array(32000 * 0.4); x[Math.round((late + MARK) * 32000)] = 0.9; return { name, seconds, sampleRate: 32000, getChannelData: () => x }; };
  return { ctx, read, late };
}
// The beat of the tune that is heard at that instant. One source stops for another in a tenth of a second.
function heard(ctx, t, late) {
  const [s, more] = ctx.sources.filter((v) => v.at <= t && (v.until ?? Infinity) > t + 0.101);
  assert.ok(!more, `two bands at once at ${t}`);
  if (!s || s.from + (t - s.at) * s.playbackRate.value > s.buffer.seconds) return null;
  return { s, beat: (s.from + (t - s.at) * s.playbackRate.value - late - MARK - LEAD) / (s.buffer.name / 64) };
}
const apart = (a, b) => { const d = (((a - b) % ROUND) + ROUND) % ROUND; return Math.min(d, ROUND - d); };

test('the tick at the start of a file tells where the music starts, whatever silence the browser leaves before', () => {
  for (const late of [0, 0.0353, 0.0724]) { const x = new Float32Array(32000); x[Math.round((late + MARK) * 32000)] = -0.8; assert.ok(Math.abs(startOf(x) - (late + MARK + LEAD)) < 1e-4); }
  assert.throws(() => startOf(new Float32Array(32000)));
});

const PLAN = [0, 1, 2, 3, 4, 5, 5, 5, 0, 1, 1, 0, 2, 3, 4];
for (const each of [1, 2, 7, 8, 9, 10, 63]) test(`a whole race, another pace every ${each} gulps: each gulp on a beat, the tune goes on, and comes round without a hole`, async () => {
  const { ctx, read, late } = card(), band = new Band(ctx, {}, read);
  await band.load();
  const gulps = [], between = [], first = ctx.currentTime + 3 * PACES[0] / 64 + 0.1;
  for (let at = first, i = 0; i < 150; i++) { const pace = PACES[PLAN[Math.floor(i / each) % PLAN.length]]; gulps.push({ at, pace, every: pace / 64 }); at += pace / 64; }
  let n = 0, was = null;
  for (let t = ctx.currentTime, k = 0; n < 150; t += [0.016, 0.017, 0.033, 0.15][k++ % 97 ? k % 3 : 3]) { // a picture comes late, now and then
    while (n < 150 && gulps[n].at <= t) {
      const h = heard(ctx, gulps[n].at, late);
      assert.ok(h, `gulp ${n}: silence`);
      assert.ok(Math.abs(h.beat - Math.round(h.beat)) * gulps[n].every < 0.026, `gulp ${n}: beat ${h.beat.toFixed(3)}`);
      assert.ok(was === null || apart(h.beat, was + 1) < 0.1, `gulp ${n}: beat ${h.beat.toFixed(2)} after ${was?.toFixed(2)}`);
      assert.ok(h.beat < ROUND + 0.5);
      if (!n) assert.ok(apart(h.beat, 0) < 0.1, 'the tune starts with the first gulp');
      const middle = gulps[n].at + gulps[n].every * 0.8;
      if (n && n < 149) between.push([n, middle]);
      was = h.beat; n++;
    }
    ctx.currentTime = t;
    const g = gulps[n]; if (g) band.follow({ at: g.at, every: g.every, pace: g.pace });
  }
  assert.ok(ctx.sources[0].at < first - 1.5, 'the band counts down to the first gulp');
  for (const [gulp, t] of between) assert.ok(heard(ctx, t, late), `silence after gulp ${gulp}`);
  assert.ok(ctx.sources.length < 8 + 2.2 * 150 / each, `${ctx.sources.length} times`);
});

test('won, the last bars come on the beat and nothing stops them; lost, it slows down and stops', async () => {
  for (const won of [true, false]) {
    const { ctx, read } = card(), band = new Band(ctx, {}, read);
    await band.load();
    band.follow({ at: 10.5, every: 26 / 64, pace: 26 });
    ctx.currentTime = 12;
    const [playing] = ctx.sources;
    band.finish(won); band.finish(won);
    ctx.currentTime = 12.1; band.follow(null);
    const last = ctx.sources.at(-1);
    if (won) { assert.equal(last.buffer.name, 'end'); assert.equal(last.until, undefined); assert.equal(ctx.sources.length, 2); } else { assert.equal(last, playing); assert.ok(playing.playbackRate.calls[0][0] < 0.6 && playing.until > 12.5); }
    band.again(); band.follow({ at: 13, every: 46 / 64, pace: 46 });
    assert.equal(ctx.sources.at(-1).buffer.name, '46', 'and another race has its music');
  }
});

test('a file for each pace of the rules, light enough for a phone', () => {
  const size = [...PACES, 'end'].reduce((n, name) => n + fs.statSync(new URL(`../client/assets/sfx/band/${name}.mp3`, import.meta.url)).size, 0);
  assert.ok(size < 1.8e6, `${size} bytes`);
  const rules = fs.readFileSync(new URL('../crates/relay/src/lib.rs', import.meta.url), 'utf8');
  for (const pace of PACES) assert.match(rules, new RegExp(`\\b${pace}\\b`));
});
