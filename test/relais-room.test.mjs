// Those who watch the « Trophée Ricard » (client/games/relais/spectators.js), without the picture: who they are, and how
// each of them takes the race. The room itself is looked at in a browser: `room` in tools/check/scenarios.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
const { SPECTATORS, LATE, LOUD, hands, heightOf, mood, onTheWay, shown, turnOf } = await import('../client/games/relais/spectators.js');
const { outfit } = await import('../client/render/looks.js');

const DIR = new URL('../client/games/relais/', import.meta.url);
const race = (more = {}) => ({ pace: 0, first: 0, handover: null, end: null, since: 0, ...more });
const unlike = (values, what) => assert.equal(new Set(values).size, values.length, `two have the same ${what}: ${values}`);

test('nobody watches like their neighbour, and never fewer than the row of before', () => {
  for (const low of [false, true]) {
    const all = shown(low);
    assert.ok(all.length >= 8, `${all.length} watch${low ? ' in low quality' : ''}`);
    unlike(all.map((s) => s.id), 'number');
    unlike(all.map((s) => heightOf(s).toFixed(3)), 'height');
    unlike(all.map((s) => turnOf(s).toFixed(2)), 'direction');
    unlike(all.map((s) => s.lag), 'delay');
    unlike(all.map((s) => s.clap.join()), 'way to clap');
    unlike(all.map((s) => outfit(s.id, 'etudiant1', [0.5, 0.5, 0.5]).map((c) => c?.getHexString()).join()), 'clothes');
    for (const role of ['bar', 'film', 'glass']) assert.ok(all.some((s) => s.role === role), `nobody is the one of « ${role} »`);
    assert.ok(all.some((s) => s.side === 1) && all.filter((s) => s.side === 0).length > all.length / 2, 'each team has its own');
    assert.ok(new Set(all.map((s) => s.cheer)).size >= 3, 'they do not all cheer the same way');
  }
  assert.ok(shown(false).length > shown(true).length && shown(false).some((s) => s.role === 'late'));
  // some are early, some late; the two who talk talk to each other
  assert.ok(SPECTATORS.some((s) => s.lag < 0) && SPECTATORS.some((s) => s.lag > 8));
  for (const [i, s] of SPECTATORS.entries()) if (s.mate !== undefined) assert.equal(SPECTATORS[s.mate].mate, i);
});

test('they stand around the table, not in it nor in each other', () => {
  for (const [i, a] of SPECTATORS.entries()) {
    assert.ok(Math.abs(a.at[0]) > 58 || Math.abs(a.at[1]) > 36, `${a.role} stands where one drinks, at ${a.at}`);
    for (const b of SPECTATORS.slice(i + 1)) assert.ok(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) > 18, `${a.role} and ${b.role} stand in each other`);
  }
});

test('the room gets louder with the speed of the team', () => {
  for (const spec of SPECTATORS.filter((s) => s.from < 1)) {
    const heats = LOUD.map((l, pace) => mood(spec, race({ pace }), 1000).heat);
    for (let i = 1; i < heats.length; i++) assert.ok(heats[i] > heats[i - 1], `${spec.role} ${spec.id}: ${heats}`);
    assert.ok(heats[0] < spec.from || spec.from < 0.2, `${spec.role} ${spec.id} claps when nothing happens`);
    assert.ok(heats.at(-1) > spec.from, `${spec.role} ${spec.id} never claps`);
  }
  // at the slowest, few clap; at the fastest, all those who ever do
  const clapping = (pace) => SPECTATORS.filter((s) => mood(s, race({ pace }), 1000).heat > s.from).length;
  assert.ok(clapping(0) <= 3 && clapping(5) >= 9 && clapping(2) > clapping(0) && clapping(5) > clapping(2), `${[0, 2, 5].map(clapping)}`);
});

test('a handover on the beat is cheered, a spoilt one is not, each in their own time', () => {
  const peaks = [];
  for (const spec of SPECTATORS) {
    const kept = (tick) => mood(spec, race({ pace: 2, handover: { tick: 500, kept: true } }), tick), missed = (tick) => mood(spec, race({ pace: 2, handover: { tick: 500, kept: false } }), tick);
    const calm = mood(spec, race({ pace: 2 }), 520 + spec.lag).heat;
    assert.ok(kept(520 + spec.lag).cheer > 0.9 && kept(520 + spec.lag).heat > calm + 0.3);
    assert.ok(missed(520 + spec.lag).groan > 0.9 && missed(520 + spec.lag).heat < calm && missed(520 + spec.lag).cheer === 0);
    assert.equal(kept(499 + spec.lag).cheer, 0, 'nobody cheers before the glass is down');
    assert.ok(kept(600 + spec.lag).cheer === 0 && missed(640 + spec.lag).groan === 0, 'and they calm down');
    let first = 480; while (kept(first).cheer < 0.5) first++;
    peaks.push(first);
  }
  unlike(peaks, 'moment to cheer');
  assert.ok(Math.max(...peaks) - Math.min(...peaks) >= 15, 'the room reacts as one');
});

test('at the end, each side takes it its own way', () => {
  for (const spec of SPECTATORS) {
    const won = mood(spec, race({ end: true, since: 900 }), 960), lost = mood(spec, race({ end: false, since: 900 }), 960);
    assert.deepEqual([won.heat, won.cheer, won.groan], [1, 1, 0]);
    assert.ok(lost.heat < 0.2 && lost.cheer === 0 && lost.groan === 1);
  }
});

test('hands meet on the beat, and not all at each clap', () => {
  for (const spec of SPECTATORS.filter((s) => s.from < 1)) {
    assert.equal(hands(spec, 0), 0, 'closed on the loud clap');
    assert.ok(hands(spec, -0.25) > 0.5 || spec.clap[2] === 1);
    assert.equal(hands(spec, 0.5) < 0.01, spec.clap[2] === 1, 'only some take the quiet clap');
  }
});

test('who comes in late walks from the door to their place, without a jump', () => {
  for (const spec of SPECTATORS.filter((s) => s.way)) {
    let before = onTheWay(spec, 0), walked = 0;
    assert.deepEqual(before.at, spec.way[0]);
    for (let gone = LATE.speed; ; gone += LATE.speed) {
      const now = onTheWay(spec, gone);
      if (!now) break;
      const step = Math.hypot(now.at[0] - before.at[0], now.at[1] - before.at[1]);
      assert.ok(step <= LATE.speed + 1e-6 && now.left < before.left, `${spec.role} jumps ${step}`);
      // along the bar and around the table, never across it
      assert.ok(Math.abs(now.at[0]) > 58 || Math.abs(now.at[1]) > 36, `${spec.role} walks through the table at ${now.at}`);
      walked += step; before = now;
      assert.ok(walked < 1000);
    }
    assert.ok(Math.hypot(before.at[0] - spec.at[0], before.at[1] - spec.at[1]) <= LATE.speed + 1e-6 && before.left <= LATE.speed + 1e-6);
  }
  assert.ok(SPECTATORS.filter((s) => s.low && !s.way).length >= 3, 'some are there from the start');
});

test('everybody sees the same room: nothing of it is drawn by chance or by the clock of the page', () => {
  for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith('.js'))) {
    const source = fs.readFileSync(new URL(file, DIR), 'utf8');
    assert.ok(!/Math\.random/.test(source), file);
    if (/^(spectators|crowd|people|table)\.js$/.test(file)) assert.ok(!/Date\.now|performance\.now/.test(source), file);
  }
});

test('while one drinks, the people of the campus rest', async () => {
  const source = fs.readFileSync(new URL('index.js', DIR), 'utf8');
  assert.match(source, /clears\(\) \{ return this\.playing; \}/);
});
