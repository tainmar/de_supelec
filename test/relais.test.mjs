// The « Trophée Ricard » in the browser, without the picture: its clock, what the page says of a tap before the server does, and
// two pages in the same race over a slow network, with the real server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket as Socket } from 'ws';
import { ROOT, SERVER } from './server.mjs';
import { Clock } from '../client/games/relais/clock.js';
import { CHOKED, GOOD, PERFECT, POOR, STRAY, ahead, beatOf, isDone, isLast, missed, read, swipe, tap } from '../client/games/relais/rules.js';

const PORT = 3179, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// numbers for these tests only: those of the game come from the server
const RULES = { rate: 60, paces: [60, 40], windows: [2, 5, 9], sips: [10, 6, 4, 2], glass: 20, drinkers: [0, 1], gap: 2 };
const TEAM = { glass: 0, left: 20, pace: 0, choked: false, beat: 100, perfect: 0, kept: 0, drinker: 0, told: null };

test('the clock follows the server without a jump, whatever the network does', () => {
  let seed = 7;
  const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, clock = new Clock(60), news = [];
  let last = null, worst = 0, step = 0;
  for (let ms = 0; ms < 20000; ms += 100) news.push([ms + 40 + chance() * 60 + (chance() < 0.03 ? 300 : 0), ms * 0.06]); // when it arrives, what it says
  news.sort((a, b) => a[0] - b[0]);
  for (let now = 0; now < 20000; now += 1000 / 60) {
    while (news.length && news[0][0] <= now) { const [at, tick] = news.shift(); clock.hear(tick, at); }
    if (!clock.running) continue;
    const tick = clock.at(now);
    if (last !== null) { assert.ok(tick >= last, 'time goes back'); step = Math.max(step, tick - last); }
    last = tick;
    if (now > 4000) worst = Math.max(worst, Math.abs(tick - (now - 40) * 0.06 + 0.5));
  }
  assert.ok(step < 1.5, `one picture is ${step} ticks after the other`);
  assert.ok(worst < 1.2, `${worst} ticks away from the server`);
});

test('the clock starts again when the server has stopped, not for one late word', () => {
  const clock = new Clock(60);
  for (let i = 0; i < 20; i++) clock.hear(i * 6, i * 100);
  const before = clock.at(2000);
  clock.hear(60, 2000);
  assert.ok(clock.at(2016) >= before);
  for (let i = 0; i < 6; i++) clock.hear(61 + i * 6, 2100 + i * 100);
  assert.ok(Math.abs(clock.at(2600) - 91) < 2);
  assert.ok(clock.when(2600) <= 91, 'a tap is never ahead of the server');
});

test('a tap is worth what its distance from the beat says, and the second one chokes', () => {
  const worth = (tick) => tap(RULES, TEAM, tick, 0).told.verdict;
  assert.deepEqual([100, 98, 105, 91, 88, 129].map(worth), [PERFECT, PERFECT, GOOD, POOR, STRAY, STRAY]);
  assert.equal(tap(RULES, TEAM, 60, 0), TEAM, 'before the first beat nothing counts');
  assert.deepEqual([69, 70, 129, 130].map((t) => beatOf(RULES, TEAM, t)), [null, 100, 100, 160]);
  const full = { ...TEAM, left: 30 }, once = tap(RULES, full, 101, 0), twice = tap(RULES, once, 110, 0), next = tap(RULES, twice, 160, 0);
  assert.deepEqual([once.left, twice.left, next.left], [20, 20, 18]);
  assert.deepEqual([twice.told.verdict, next.told.verdict], [CHOKED, STRAY]);
  assert.equal(tap(RULES, next, 150, 0), next, 'nobody taps in the past');
});

test('the last sip hands over: up with a swipe on the beat, back to the start otherwise', () => {
  const last = { ...TEAM, left: 10, pace: 1, beat: 100 };
  assert.ok(isLast(RULES, last) && !isLast(RULES, TEAM));
  assert.deepEqual(tap(RULES, last, 101, 1), { ...last, glass: 1, left: 20, pace: 1, kept: 1, perfect: 1, beat: 180, told: { tick: 101, verdict: PERFECT, passed: true } });
  for (const [tick, way, why] of [[101, 0, 'tap'], [105, 0, 'tap'], [107, 1, 'late'], [93, 1, 'early']]) {
    const after = tap(RULES, last, tick, way);
    assert.deepEqual([after.glass, after.pace, after.kept, after.beat, after.told.passed], [1, 0, 0, 220, false]);
    assert.equal(missed(RULES, last, after.told), why, `${tick} ${way}`);
  }
  const done = tap(RULES, { ...last, glass: 1 }, 100, 1);
  assert.ok(isDone(RULES, done) && done.left === 0);
  assert.equal(tap(RULES, done, 140, 0), done);
});

test('a tap beside the beat says on which side, and the end says it again to whoever is always there', async () => {
  const { advice, wordFor } = await import('../client/games/relais/screen.js');
  const team = { glass: 0, left: 60, pace: 0, choked: false, beat: 100, perfect: 0, kept: 0, told: null }, say = (tick, before = team) => wordFor(RULES, before, tap(RULES, before, tick, 0).told);
  const [perfect, good, poor] = RULES.windows;
  assert.deepEqual([0, perfect, -good, -poor, poor, -poor - 1, poor + 1].map((d) => say(100 + d)), ['Parfait', 'Parfait', 'Bien', 'Un peu tôt', 'Un peu tard', 'Trop tôt', 'Trop tard']);
  const once = tap(RULES, team, 100, 0);
  assert.equal(say(103, once), 'Fausse route !');
  assert.equal(say(100 + RULES.paces[0], tap(RULES, once, 103, 0)), 'Petite gorgée', 'on the beat: neither early nor late');
  const late = Array(20).fill(poor), mixed = late.map((d, i) => (i % 2 ? d : -d));
  assert.match(advice(RULES, late), /trop tard/); assert.match(advice(RULES, late.map((d) => -d)), /trop tôt/);
  for (const offs of [mixed, [], late.map(() => 1), [...Array(30).fill(0), ...late.slice(0, 7)]]) assert.equal(advice(RULES, offs), '');
  assert.equal(advice(RULES, [], 'Touche l’écran'), 'Touche l’écran', 'to whoever has not touched it at all');
  assert.equal(advice(RULES, [0], 'Touche l’écran'), '');
  assert.match(advice(RULES, late, '', ['tap', 'late']), /glisse le doigt/, 'a handover missed for want of a swipe comes first');
  assert.match(advice(RULES, late, '', ['tap'], true), /flèche du bas/);
  assert.match(advice(RULES, [0], '', ['late', 'early']), /pile dans le rond/);
  assert.match(advice(RULES, late, '', ['late']), /trop tard/, 'one handover missed by a little is not worth a word');
});

test('a swipe is a finger that has moved, whichever way', () => {
  assert.deepEqual([swipe(10, 5), swipe(0, 0), swipe(-12, 12)], [0, 0, 0], 'the finger has hardly moved');
  assert.deepEqual([swipe(0, 40), swipe(3, 26), swipe(-40, 5), swipe(20, -30)], [1, 1, 1, 1]);
});

test('what is owed is known before it is due: the sips left in the glass, the slam, and the glass after it', () => {
  const rules = { ...RULES, glass: 40, drinkers: [0, 1, 1] }, team = { ...TEAM, left: 40 }, far = 400, marks = (t, tick) => ahead(rules, t, tick, far).map((n) => `${n.tick}${n.slam ? '!' : ''}/${n.glass}`);
  // three sips of ten, the slam, then two beats of the faster pace before the next glass
  assert.deepEqual(marks(team, 0), ['100/0', '160/0', '220/0', '280!/0', '360/1', '400/1']);
  assert.deepEqual(marks(team, 125), ['100/0', '160/0', '220/0', '280!/0', '360/1', '400/1', '440/1', '480!/1'], 'a beat gone by untapped is still owed, as long as it can be tapped');
  assert.deepEqual(marks(team, 131).slice(0, 4), ['160/0', '220/0', '280/0', '340!/0'], 'then it is lost, and the slam is a beat further');
  const once = tap(rules, team, 100, 0);
  assert.deepEqual(marks(once, 102).slice(0, 3), ['160/0', '220/0', '280!/0'], 'a beat tapped on is not owed any more');
  const small = tap(rules, team, 108, 0);
  assert.deepEqual([small.told.verdict, small.left], [POOR, 36]);
  assert.deepEqual(marks(small, 110).slice(0, 4), ['160/0', '220/0', '280/0', '340!/0'], 'a small sip costs a sip more');
  const choked = tap(rules, once, 110, 0);
  assert.deepEqual(marks(choked, 112).slice(0, 4), ['160/0', '220/0', '280/0', '340!/0'], 'and so does the sip after a choke');
  // whatever the glass, the tap that `ahead` calls a slam is the one `tap` hands over on, and the next glass starts where it says
  let t = team, tick = 0;
  for (let i = 0; i < 12 && !isDone(rules, t); i++) {
    const [next, ...rest] = ahead(rules, t, tick, far), glass = t.glass;
    assert.equal(next.slam, isLast(rules, t));
    t = tap(rules, t, next.tick, next.slam ? 1 : 0); tick = next.tick + 1;
    assert.equal(t.told.passed, next.slam ? true : null);
    if (next.slam && !isDone(rules, t)) assert.deepEqual([rest[0].tick, rest[0].glass], [t.beat, glass + 1]);
  }
  assert.ok(isDone(rules, t));
  assert.deepEqual(ahead(rules, t, tick, far), []);
  assert.deepEqual(marks({ ...team, glass: 2, left: 10 }, 0), ['100!/2'], 'nothing after the last glass');
});

test('a handover says what it brought, or why it was missed and what that cost', async () => {
  const { handover } = await import('../client/games/relais/screen.js');
  const rules = { ...RULES, paces: [60, 50, 40], drinkers: [0, 1, 1] }, last = { ...TEAM, left: 10, pace: 1 };
  const say = (before, tick, way, keys) => handover(rules, before, tap(rules, before, tick, way), keys);
  assert.deepEqual(say(last, 100, 1), ['Relais !', 'Élan ×3 : ça accélère', 'kept']);
  assert.deepEqual(say(last, 100, 0), ['Relais raté', 'Glisse le doigt pour claquer le verre · élan perdu', 'missed']);
  assert.deepEqual(say(last, 100, 0, true), ['Relais raté', 'Flèche du bas pour claquer le verre · élan perdu', 'missed']);
  assert.deepEqual(say(last, 108, 1), ['Relais raté', 'Verre claqué trop tard · élan perdu', 'missed']);
  assert.deepEqual(say({ ...last, pace: 0 }, 92, 1), ['Relais raté', 'Verre claqué trop tôt', 'missed'], 'nothing was lost that they did not have');
  assert.equal(say({ ...last, glass: 2 }, 100, 1)[0], 'Cul sec !');
  assert.equal(handover(rules, null, tap(rules, last, 100, 0))[1], 'Glisse le doigt pour claquer le verre', 'when the server says so after the fact');
});

test('the lesson teaches three things in under twelve seconds: the tap, the swipe, what it brings', async () => {
  globalThis.performance ??= (await import('node:perf_hooks')).performance;
  const { Lesson, TEXTS } = await import('../client/games/relais/lesson.js');
  const said = [], lesson = new Lesson({ told: (side, told) => said.push(told), missed: () => said.push('again') }), { rules } = lesson;
  assert.equal(TEXTS.length, 3);
  for (const t of TEXTS.flat()) assert.ok(t.length <= 82, `too long to read while drinking: ${t}`);
  assert.match(TEXTS[0][0], /rond/); assert.match(TEXTS[1][0], /glisse/); assert.match(TEXTS[1][1], /flèche du bas/); assert.match(TEXTS[2][0], /élan/);
  const at = (tick) => lesson.from + tick / rules.rate * 1000, steps = [];
  let first = null;
  for (let tick = 0; tick < 12 * rules.rate; tick++) {
    if (lesson.step(at(tick))) { first = tick; break; }
    const [next] = ahead(rules, lesson.mine, tick, 300);
    if (lesson.myTurn && next?.tick === tick) {
      steps.push(lesson.teaches);
      if (next.slam && !said.includes('again')) { assert.equal(lesson.tap(at(tick), 0), null); assert.equal(said.at(-1), 'again', 'a tap where a swipe was due is forgiven once, and said'); }
      else lesson.tap(at(tick), next.slam ? 1 : 0);
    }
  }
  assert.deepEqual(steps, [0, 0, 0, 1, 1]);
  assert.ok(lesson.mine.glass >= 1 && lesson.mine.pace === 1 && lesson.teaches === 2, 'the glass was handed over, and the neighbour drinks faster');
  assert.ok(first !== null && first / rules.rate < 12, `${first} ticks`);
});

test('two pages race over a slow network: each knows its own taps at once, and both see the same table', { timeout: 60000 }, async (t) => {
  // what the page has and Node has not; what one says arrives late, more or less, and in order
  globalThis.location = { protocol: 'http:', host: `localhost:${PORT}` };
  const later = () => { const queue = []; let free = 0; return (work) => { free = Math.max(free, performance.now() + 40 + Math.random() * 40); queue.push(work); setTimeout(() => queue.shift()(), free - performance.now()); }; };
  globalThis.WebSocket = class {
    constructor(url) {
      const there = later(), back = later();
      this.ws = Object.assign(new Socket(url, { autoPong: false }), { binaryType: 'arraybuffer' });
      this.ws.on('ping', (d) => back(() => there(() => { if (this.ws.readyState === 1) this.ws.pong(d); }))); // the server measures the network with these
      this.send = (d) => there(() => { if (this.ws.readyState === 1) this.ws.send(d); });
      this.ws.on('open', () => this.onopen());
      this.ws.on('message', (data, binary) => { const d = binary ? data : Buffer.from(data).toString(); back(() => this.onmessage({ data: d })); });
      this.ws.on('close', (code) => this.onclose({ code }));
    }
    get readyState() { return this.ws.readyState; }
    close() { this.ws.close(); }
  };
  const { Race } = await import('../client/games/relais/race.js');
  const server = spawn(SERVER, { cwd: ROOT, env: { ...process.env, PORT } });
  t.after(() => server.kill());
  await once(server.stdout, 'data');
  const sit = async (name) => {
    const page = { said: [], changed: 0, starts: 0 };
    page.race = new Race({ t: 'play', name, level: 2 }, { text: () => {}, told: (side, told) => page.said.push([side, told.verdict]), changed: () => page.changed++, start: () => page.starts++, lost() {}, close() {} });
    while (!page.race.ready) await sleep(10);
    return page;
  };
  const a = await sit('Alice'), b = await sit('Bob');
  t.after(() => { a.race.close(); b.race.close(); });
  assert.deepEqual([a.race.side, b.race.side], [0, 1], 'against each other');
  await sleep(400);
  assert.equal(a.race.state.start, b.race.state.start, 'whoever comes early starts the race again for both');
  assert.ok(a.starts === 2 && b.starts >= 1);

  // Alice is good, Bob less so. Both tap once a beat, and hand over with a swipe.
  const tapped = new Map(), off = (page, beat) => Math.round((((beat * 7919) % 13) - 6) * (page === a ? 0.7 : 2.2));
  const end = performance.now() + 16000;
  let taps = 0;
  while (performance.now() < end) {
    await sleep(8);
    const now = performance.now();
    for (const page of [a, b]) {
      const { race } = page, tick = race.tick(now);
      if (!race.myTurn) continue;
      const beat = beatOf(race.rules, race.mine, Math.round(tick)) ?? race.mine.beat, key = race.side + ':' + beat;
      if (tick < beat + off(page, beat) || tick < race.mine.beat - 20 || tapped.has(key)) continue;
      tapped.set(key, true);
      taps++;
      race.tap(now, isLast(race.rules, race.mine) ? 1 : 0);
    }
  }
  await sleep(500);
  const seen = (page) => page.race.teams.map(({ glass, left, pace, beat, perfect, kept, told }) => ({ glass, left, pace, beat, perfect, kept, told }));
  assert.deepEqual(seen(a), seen(b), 'the same table on both screens');
  assert.ok(taps > 15 && a.race.mine.glass >= 1, `${taps} taps, ${a.race.mine.glass} glasses`);
  assert.ok(a.changed + b.changed <= 1, `the server says of each tap what the page had said, but for ${a.changed + b.changed}`); // one may be held up longer than the network ever was
  assert.equal(a.said.filter(([side]) => side === 0).length + b.said.filter(([side]) => side === 1).length, taps, 'each one told once');
});

test('once the last glass is down, the hands of the team are free, though the race goes on until the server ends it', async () => {
  const { Race } = await import('../client/games/relais/race.js');
  const team = { ...TEAM, glass: 1, drinker: 3 }, race = Object.assign(Object.create(Race.prototype), { rules: RULES, slot: 3, side: 1 });
  const at = (glass) => { race.teams = [TEAM, { ...team, glass }]; race.state = { over: false, teams: race.teams }; return race.myTurn; };
  assert.deepEqual([at(1), at(2)], [true, false], 'a finger that moves then has no glass to slam');
});

test('the bytes of a table that is over', () => {
  const v = new DataView(new ArrayBuffer(50));
  v.setUint32(0, 9, true); v.setUint32(4, 700, true); v.setUint32(8, 20, true); v.setUint8(12, 2); v.setUint8(13, 1);
  for (const at of [14, 32]) { v.setUint8(at, 5); v.setUint8(at + 11, 255); v.setUint8(at + 16, 255); }
  v.setUint8(32 + 16, 1); v.setUint8(32 + 17, 2); v.setUint8(32 + 11, 4); v.setUint32(32 + 12, 650, true);
  const s = read(v.buffer);
  assert.deepEqual([s.used, s.tick, s.start, s.over, s.won, s.level], [9, 700, 20, true, null, 1]);
  assert.deepEqual([s.teams[0].drinker, s.teams[0].told], [null, null]);
  assert.deepEqual([s.teams[1].drinker, s.teams[1].told], [4, { tick: 650, verdict: GOOD, passed: false }]);
});
