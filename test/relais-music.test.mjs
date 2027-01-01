// The music of the « Trophée Ricard » is written note by note: what it asks of the sound card can be read without ears.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Music, PIECES, STEPS, plan } from '../client/games/relais/music.js';

const PACES = [46, 42, 38, 34, 30, 26], names = Object.keys(PIECES);
const voices = (piece, pace, extra = {}) => new Set(plan(piece, { beat: 0, every: 40, pace, ...extra }, -1, 16 * 40 - 1).map((n) => n.v));
// A band that writes down what it is asked instead of playing it.
function deaf(piece) {
  const music = new Music({ currentTime: 0 }, null, piece), heard = [];
  music.play = (v, t, n) => heard.push({ v, t, n });
  return { music, heard };
}

test('every sip beat carries a note, and every note falls on a step of the beat', () => {
  for (const piece of names) for (const [pace, every] of PACES.entries()) {
    const beat = 100, notes = plan(piece, { beat, every, pace }, beat - 1, beat + 16 * every - 1);
    for (const n of notes) {
      const k = (n.tick - beat) / (every / STEPS);
      assert.ok(Math.abs(k - Math.round(k)) < 1e-6, `${piece}: a note at tick ${n.tick} is between two steps`);
      assert.equal(((Math.round(k) % STEPS) + STEPS) % STEPS, n.step);
      assert.ok(Math.abs(n.off) <= 0.006, `${piece}: ${n.v} is ${n.off} s off the step`);
      assert.ok(n.tick > beat - 1 && n.tick <= beat + 16 * every - 1);
    }
    for (let i = 0; i < 16; i++) assert.ok(notes.some((n) => n.tick === beat + i * every && n.step === 0), `${piece} at élan ${pace}: nothing on sip ${i}`);
  }
});

test('the beat is louder than what is between two beats', () => {
  for (const piece of names) for (const pace of [0, 2, 5]) {
    const notes = plan(piece, { beat: 0, every: 40, pace }, -1, 16 * 40 - 1), sum = (s) => notes.filter((n) => n.step === s).reduce((a, n) => a + n.g, 0);
    for (const s of [1, 3]) assert.ok(sum(0) > sum(s), `${piece} at élan ${pace}: step ${s} is as loud as the beat`);
  }
});

test('cut in pictures or asked at once, the same notes: none twice, none missing', () => {
  for (const piece of names) {
    const grid = { beat: 92, every: 46, pace: 0, start: 92 }, whole = deaf(piece), cut = deaf(piece), at = (t) => t / 60;
    whole.music.schedule(grid, 0, 600, at);
    for (let tick = 0; tick <= 600; tick++) { cut.music.ctx.currentTime = tick / 60; cut.music.follow({ ...grid, tick, rate: 60, until: 600 }); }
    const key = (h) => h.map((n) => `${n.v} ${n.n} ${n.t.toFixed(4)}`).sort();
    const a = key(whole.heard), b = key(cut.heard);
    assert.deepEqual(b, a);
  }
});

test('the tempo changes at the handover: the old beats stop there, the new ones start after, nothing twice', () => {
  for (const piece of names) {
    const { music, heard } = deaf(piece), slam = 92 + 11 * 46, then = slam + 2 * 38;
    for (let tick = 0; tick < 1100; tick++) {
      const grid = tick < slam ? { beat: 92, every: 46, pace: 0 } : { beat: then, every: 38, pace: 2 };
      music.ctx.currentTime = tick / 60;
      music.follow({ ...grid, tick, rate: 60, start: 92 });
    }
    // the clock follows the ticks, so a note's time is its tick in seconds, give or take the looseness of a hand
    const beats = heard.filter((n) => n.t > 0).map((n) => n.t * 60);
    const on = (tick) => beats.filter((t) => Math.abs(t - tick) < 0.5).length;
    const seen = new Set(heard.map((n) => `${n.v} ${n.n} ${n.t.toFixed(4)}`));
    assert.equal(seen.size, heard.length, `${piece}: a note was asked twice`);
    for (let i = 0; i < 10; i++) assert.ok(on(92 + i * 46) > 0, `${piece}: sip ${i} of the first glass has no note`);
    for (let i = 0; i < 10; i++) assert.ok(on(then + i * 38) > 0, `${piece}: sip ${i} of the second glass has no note`);
    // once the new beats are known, none of the old grid is played: the first old beat that would follow the slam is silent
    const stale = slam + 46 + 46;
    assert.ok(!Number.isInteger((stale - then) / (38 / STEPS)) && on(stale) === 0, `${piece}: a beat of the old tempo after the handover`);
  }
});

test('the same race gives the same notes, and nothing is left to chance', () => {
  for (const piece of names) {
    const grid = { beat: 37, every: 34, pace: 3, start: 0 };
    assert.deepEqual(plan(piece, grid, 0, 900), plan(piece, grid, 0, 900));
  }
  assert.doesNotMatch(fs.readFileSync(new URL('../client/games/relais/music.js', import.meta.url), 'utf8'), /Math\.random|Date\.now/);
});

test('the élan is heard: more voices and more notes as it grows, and the last glass of a close race above all', () => {
  for (const piece of names) {
    const count = (pace, extra) => plan(piece, { beat: 0, every: 40, pace, ...extra }, -1, 16 * 40 - 1).length;
    for (let pace = 1; pace <= 5; pace++) {
      assert.ok(voices(piece, pace).size >= voices(piece, pace - 1).size, `${piece}: fewer voices at élan ${pace}`);
      assert.ok(count(pace) >= count(pace - 1), `${piece}: fewer notes at élan ${pace}`);
    }
    assert.ok(voices(piece, 2).size > voices(piece, 0).size, `${piece}: the third élan has no more voices than the first`);
    assert.ok(voices(piece, 5).size > voices(piece, 2).size);
    assert.ok(count(5, { peak: true }) > count(5), `${piece}: the last glass is no fuller`);
  }
});

test('an élan that is lost leaves a hole: the wait for the next glass is nearly empty', () => {
  for (const piece of names) {
    const gap = (lost) => plan(piece, { beat: 400, every: 46, pace: 0, start: 0, lost }, 400 - 2 * 46, 399);
    assert.ok(gap(true).length <= 2 && gap(true).length < gap(false).length, `${piece}: ${gap(true).length} notes after a lost élan, ${gap(false).length} otherwise`);
  }
});

test('the three pieces are three pieces', () => {
  const sets = names.map((p) => voices(p, 3));
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) assert.ok([...sets[a]].filter((v) => sets[b].has(v)).length <= 2, `${names[a]} and ${names[b]} share their voices`);
});
