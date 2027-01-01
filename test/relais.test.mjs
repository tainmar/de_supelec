// The « Trophée Ricard » in the browser, without the picture: its clock, what the page says of a tap before the server does, and
// two pages in the same race over a slow network, with the real server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket as Socket } from 'ws';
import { ROOT, SERVER } from './server.mjs';
import { Clock } from '../client/games/relais/clock.js';
import { CHOKED, DOWN, GOOD, PERFECT, POOR, STRAY, UP, ahead, beatOf, held, isDone, isLast, missed, overdue, read, tap } from '../client/games/relais/rules.js';

const PORT = 3179, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// numbers for these tests only: those of the game come from the server
const RULES = { rate: 60, paces: [60, 40], windows: [2, 5, 9], sips: [10, 6, 4, 2], glass: 20, drinkers: [0, 1], gap: 2, release: 4, glotte: 9, block: 3 };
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
  const worth = (tick) => tap(RULES, TEAM, tick, DOWN).told.verdict;
  assert.deepEqual([100, 98, 105, 91, 88, 129].map(worth), [PERFECT, PERFECT, GOOD, POOR, STRAY, STRAY]);
  assert.equal(tap(RULES, TEAM, 60, DOWN), TEAM, 'before the first beat nothing counts');
  assert.deepEqual([69, 70, 129, 130].map((t) => beatOf(RULES, TEAM, t)), [null, 100, 100, 160]);
  const full = { ...TEAM, left: 30 }, once = tap(RULES, full, 101, DOWN), twice = tap(RULES, once, 110, DOWN), next = tap(RULES, twice, 160, DOWN);
  assert.deepEqual([once.left, twice.left, next.left], [20, 20, 18]);
  assert.deepEqual([twice.told.verdict, next.told.verdict], [CHOKED, STRAY]);
  assert.equal(tap(RULES, next, 150, DOWN), next, 'nobody taps in the past');
});

test('the end of a glass is a finger kept down: up on the beat hands over, anything else goes back to the start', () => {
  const last = { ...TEAM, left: 10, pace: 1, beat: 100 };
  assert.ok(isLast(RULES, last) && !isLast(RULES, TEAM));
  const down = tap(RULES, last, 101, DOWN);
  assert.deepEqual(down, { ...last, perfect: 1, told: { tick: 101, verdict: PERFECT, passed: null, held: true } }, 'nothing is drunk before the finger leaves');
  assert.deepEqual(held(RULES, down), { verdict: PERFECT, until: 140 });
  assert.equal(tap(RULES, down, 120, DOWN), down, 'a second finger changes nothing');
  assert.equal(tap(RULES, last, 101, UP), last, 'nor one that leaves when none was down');
  assert.deepEqual(tap(RULES, down, 142, UP), { ...down, glass: 1, left: 20, pace: 1, kept: 1, beat: 220, told: { tick: 142, verdict: PERFECT, passed: true, held: false } });
  for (const [start, up, why, at] of [[101, 130, 'early', 130], [101, 150, 'late', 145], [101, 400, 'late', 145], [108, 140, 'start', 140]]) {
    const before = tap(RULES, last, start, DOWN), after = tap(RULES, before, up, UP);
    assert.deepEqual([after.glass, after.pace, after.kept, after.beat, after.told.passed, after.told.tick], [1, 0, 0, 260, false, at], `${start} ${up}: too early wins no time, too late is all the same`);
    assert.equal(missed(RULES, before, after.told), why, `${start} ${up}`);
  }
  assert.deepEqual([144, 145].map((t) => overdue(RULES, down, t)), [false, true]);
  assert.equal(overdue(RULES, last, 500), false);
  const done = tap(RULES, tap(RULES, { ...last, glass: 1 }, 100, DOWN), 140, UP);
  assert.ok(isDone(RULES, done) && done.left === 0);
  assert.equal(tap(RULES, done, 200, DOWN), done);
});

test('a tap beside the beat says on which side, and the end says it again to whoever is always there', async () => {
  const { advice, wordFor } = await import('../client/games/relais/screen.js');
  const team = { glass: 0, left: 60, pace: 0, choked: false, beat: 100, perfect: 0, kept: 0, told: null }, say = (tick, before = team) => wordFor(RULES, before, tap(RULES, before, tick, DOWN).told);
  const [perfect, good, poor] = RULES.windows;
  assert.deepEqual([0, perfect, -good, -poor, poor, -poor - 1, poor + 1].map((d) => say(100 + d)), ['Parfait', 'Parfait', 'Bien', 'Un peu tôt', 'Un peu tard', 'Trop tôt', 'Trop tard']);
  const once = tap(RULES, team, 100, DOWN);
  assert.equal(say(103, once), 'Fausse route !');
  assert.equal(say(100 + RULES.paces[0], tap(RULES, once, 103, DOWN)), 'Petite gorgée', 'on the beat: neither early nor late');
  const late = Array(20).fill(poor), mixed = late.map((d, i) => (i % 2 ? d : -d));
  assert.match(advice(RULES, late), /trop tard/); assert.match(advice(RULES, late.map((d) => -d)), /trop tôt/);
  for (const offs of [mixed, [], late.map(() => 1), [...Array(30).fill(0), ...late.slice(0, 7)]]) assert.equal(advice(RULES, offs), '');
  assert.equal(advice(RULES, [], 'Touche l’écran'), 'Touche l’écran', 'to whoever has not touched it at all');
  assert.equal(advice(RULES, [0], 'Touche l’écran'), '');
  assert.match(advice(RULES, late, '', ['early', 'late']), /garde le doigt jusqu/, 'handovers missed come first');
  assert.match(advice(RULES, late, '', ['early', 'early'], true), /espace enfoncée/);
  assert.match(advice(RULES, [0], '', ['late', 'late']), /lâche le doigt dès que/);
  assert.match(advice(RULES, [0], '', ['start', 'start', 'late']), /pile dans le rond/);
  assert.match(advice(RULES, late, '', ['late']), /trop tard/, 'one handover missed by a little is not worth a word');
});

test('what is owed is known before it is due: the sips left in the glass, the long gulp that ends it, and the glass after it', () => {
  const rules = { ...RULES, glass: 40, drinkers: [0, 1, 1] }, team = { ...TEAM, left: 40 }, far = 500, marks = (t, tick, r = rules) => ahead(r, t, tick, far).map((n) => `${n.tick}${n.long ? '+' + n.long : ''}/${n.glass}`);
  // three sips of ten, a finger down for one beat, then two beats of the faster pace before the next glass
  assert.deepEqual(marks(team, 0), ['100/0', '160/0', '220/0', '280+60/0', '420/1', '460/1', '500/1']);
  assert.deepEqual(marks(team, 125), ['100/0', '160/0', '220/0', '280+60/0', '420/1', '460/1', '500/1', '540+40/1'], 'a beat gone by untapped is still owed, as long as it can be tapped');
  assert.deepEqual(marks(team, 131).slice(0, 4), ['160/0', '220/0', '280/0', '340+60/0'], 'then it is lost, and the end is a beat further');
  const once = tap(rules, team, 100, DOWN);
  assert.deepEqual(marks(once, 102).slice(0, 3), ['160/0', '220/0', '280+60/0'], 'a beat tapped on is not owed any more');
  const small = tap(rules, team, 108, DOWN);
  assert.deepEqual([small.told.verdict, small.left], [POOR, 36]);
  assert.deepEqual(marks(small, 110).slice(0, 4), ['160/0', '220/0', '280/0', '340+60/0'], 'a small sip costs a sip more');
  const choked = tap(rules, once, 110, DOWN);
  assert.deepEqual(marks(choked, 112).slice(0, 4), ['160/0', '220/0', '280/0', '340+60/0'], 'and so does the sip after a choke');
  const holding = tap(rules, { ...team, left: 10 }, 103, DOWN), [bar] = ahead(rules, holding, 130, far);
  assert.deepEqual([bar.tick, bar.long, bar.down], [100, 60, true], 'while the finger is down, its gulp is owed until its end');
  // a team fast enough blocks its throat: the whole glass is one bar
  const fast = { ...rules, paces: [60, 50, 40], glotte: 1 };
  assert.deepEqual(marks(team, 0, fast), ['100/0', '160/0', '220/0', '280+60/0', '440+150/1']);
  assert.deepEqual(marks({ ...team, glass: 1, pace: 1 }, 0, fast), ['100+150/1', '330+120/2']);
  assert.ok(ahead(fast, { ...team, glass: 1, pace: 1 }, 0, far)[0].whole);
  // whatever the glass, what `ahead` calls long is what `tap` holds, it ends where it says, and the next glass starts where it says
  for (const r of [rules, fast]) {
    let t = team, tick = 0;
    for (let i = 0; i < 12 && !isDone(r, t); i++) {
      const [next, ...rest] = ahead(r, t, tick, far), glass = t.glass;
      assert.equal(!!next.long, isLast(r, t));
      t = tap(r, t, next.tick, DOWN); tick = next.tick + 1;
      assert.deepEqual([t.told.passed, t.told.held], [null, !!next.long]);
      if (!next.long) continue;
      assert.equal(held(r, t).until, next.tick + next.long);
      t = tap(r, t, next.tick + next.long, UP); tick = next.tick + next.long + 1;
      assert.equal(t.told.passed, true);
      if (!isDone(r, t)) assert.deepEqual([rest[0].tick, rest[0].glass], [t.beat, glass + 1]);
    }
    assert.ok(isDone(r, t));
    assert.deepEqual(ahead(r, t, tick, far), []);
  }
  assert.deepEqual(marks({ ...team, glass: 2, left: 10 }, 0), ['100+60/2'], 'nothing after the last glass');
});

test('a handover says what it brought, or why it was missed and what that cost', async () => {
  const { handover } = await import('../client/games/relais/screen.js');
  const rules = { ...RULES, paces: [60, 50, 40], drinkers: [0, 1, 1] }, last = { ...TEAM, left: 10, pace: 1 };
  const say = (before, down, up, r = rules) => { const held = tap(r, before, down, DOWN); return handover(r, held, tap(r, held, up, UP)); };
  assert.deepEqual(say(last, 100, 150), ['Relais !', 'Élan ×3 : ça accélère', 'kept']);
  assert.deepEqual(say(last, 100, 150, { ...rules, glotte: 2 }), ['Relais !', 'Élan ×3 : glotte bloquée, le verre d’un trait', 'kept']);
  assert.deepEqual(say(last, 100, 130), ['Relais raté', 'Lâché trop tôt : le verre n’était pas vide · élan perdu', 'missed']);
  assert.deepEqual(say(last, 100, 170), ['Relais raté', 'Lâché trop tard · élan perdu', 'missed']);
  assert.deepEqual(say({ ...last, pace: 0 }, 108, 160), ['Relais raté', 'Longue gorgée partie à côté du rond', 'missed'], 'nothing was lost that they did not have');
  assert.equal(say({ ...last, glass: 2 }, 100, 150)[0], 'Cul sec !');
  const late = tap(rules, tap(rules, last, 100, DOWN), 170, UP);
  assert.equal(handover(rules, null, late)[1], 'Verre claqué hors du rythme', 'when the server says so after the fact');
});

test('the lesson teaches three things in under twelve seconds: the tap, the finger kept down, what it brings', async () => {
  globalThis.performance ??= (await import('node:perf_hooks')).performance;
  const { Lesson, TEXTS } = await import('../client/games/relais/lesson.js');
  const said = [], lesson = new Lesson({ told: (side, told) => said.push(told), missed: () => said.push('again') }), { rules } = lesson;
  assert.equal(TEXTS.length, 3);
  for (const t of TEXTS.flat()) assert.ok(t.length <= 82, `too long to read while drinking: ${t}`);
  assert.match(TEXTS[0][0], /rond/); assert.match(TEXTS[1][0], /garde le doigt, lâche/); assert.match(TEXTS[1][1], /espace enfoncée, lâche/); assert.match(TEXTS[2][0], /élan/);
  const at = (tick) => lesson.from + tick / rules.rate * 1000, steps = [];
  let first = null, lift = null;
  for (let tick = 0; tick < 12 * rules.rate; tick++) {
    if (lesson.step(at(tick))) { first = tick; break; }
    if (lift === tick) {
      const early = !said.includes('again');
      if (early) { assert.equal(lesson.tap(at(tick), UP), null); assert.equal(said.at(-1), 'again', 'a finger that leaves too early is forgiven once, and said'); }
      else assert.equal(lesson.tap(at(tick), UP).passed, true);
      continue;
    }
    const [next] = ahead(rules, lesson.mine, tick, 300);
    if (!lesson.myTurn || next?.tick !== tick || next.down) continue;
    steps.push(lesson.teaches);
    assert.equal(lesson.tap(at(tick), DOWN).held, !!next.long);
    if (next.long) lift = tick + (said.includes('again') ? next.long : 20);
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

  // Alice is good, Bob less so. Both tap once a beat, and keep the finger down on the long gulp.
  const tapped = new Map(), off = (page, beat) => Math.round((((beat * 7919) % 13) - 6) * (page === a ? 0.7 : 2.2));
  const end = performance.now() + 16000;
  let taps = 0;
  while (performance.now() < end) {
    await sleep(8);
    const now = performance.now();
    for (const page of [a, b]) {
      const { race } = page, tick = race.tick(now), down = race.myTurn && held(race.rules, race.mine);
      if (!race.myTurn) continue;
      if (down) { if (tick >= down.until + off(page, down.until)) { taps++; race.tap(now, UP); } continue; }
      const beat = beatOf(race.rules, race.mine, Math.round(tick)) ?? race.mine.beat, key = race.side + ':' + beat;
      if (tick < beat + off(page, beat) || tick < race.mine.beat - 20 || tapped.has(key)) continue;
      tapped.set(key, true);
      taps++;
      race.tap(now, DOWN);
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
  assert.deepEqual([s.teams[1].drinker, s.teams[1].told], [4, { tick: 650, verdict: GOOD, passed: false, held: false }]);
  v.setUint8(32 + 17, 3);
  assert.deepEqual(read(v.buffer).teams[1].told, { tick: 650, verdict: GOOD, passed: null, held: true }, 'a finger down for a long gulp');
});
