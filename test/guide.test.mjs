// The first minute of a newcomer: who gets it, and which gesture is shown when.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) }); // the addresses of the page
const { Lesson, isNewcomer } = await import('../client/guide.js');

const store = (kept = {}) => ({ getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } });

test('the first minute is for those who have never been here, and came for no other reason', () => {
  assert.ok(isNewcomer(store(), { name: '', progress: {} }));
  assert.ok(isNewcomer(store(), { name: '', progress: { places: {}, exam: false } }), 'nothing done yet');
  for (const [why, is] of Object.entries({
    'they gave a name another time': { name: 'Zoé', progress: {} },
    'they have been somewhere': { name: '', progress: { places: { bde: true } } },
    'the phone is being measured': { name: '', progress: {}, measuring: true },
  })) assert.ok(!isNewcomer(store(), is), why);
  assert.ok(!isNewcomer(store({ 'desupelec.guide': 'over' }), { name: '', progress: {} }), 'it never comes back');
  assert.ok(!isNewcomer(null, { name: '', progress: {} }), 'it would come back each time');
  assert.ok(!isNewcomer({ getItem() { throw new Error('private'); } }, { name: '', progress: {} }));
});

// Plays the same thing for a while, ten pictures a second. at: moves from the picture before, turn: degrees per second.
function live(lesson, seconds, { speed = 0, turn = 0, away = 200, waits = false, line = false, beyond = false, action = null } = {}) {
  const me = lesson.me ??= { pos: [0, 0, 0], yaw: 0 }, seen = [];
  for (let t = 0; t < seconds; t += 0.1) {
    me.pos[0] += speed * 0.1; me.yaw = (me.yaw + turn * 0.1 + 360) % 360;
    const g = lesson.step(0.1, { ...me, speed, away, waits, line, beyond, action });
    if (seen.at(-1) !== g) seen.push(g);
  }
  return seen;
}

test('one gesture at a time, only when it is of use, and gone once made', () => {
  const l = new Lesson();
  assert.deepEqual(live(l, 3), [null, 'walk'], 'not at once: they look at the campus first');
  assert.deepEqual(live(l, 3, { speed: 190 }), ['walk', null, 'look'], 'well done for a moment, then the next one');
  assert.ok(l.made.has('walk') && !l.made.has('look'));
  l.stage = 'meet';
  assert.equal(live(l, 2, { away: null }).at(-1), 'look', 'nobody to go to as long as one cannot see them');
  assert.deepEqual(live(l, 2, { away: 60, action: 'talk' }).at(-1), 'talk', 'somebody speaks to them: first things first');
  l.stage = 'lead';
  assert.equal(live(l, 3, { away: 100 }).at(-1), 'look');
  assert.equal(live(l, 3, { turn: 90, away: 100 }).at(-1), null, 'they know: silence');
  assert.equal(live(l, 3, { away: 500 }).at(-1), 'follow', 'the guide is far');
  assert.equal(live(l, 1, { away: 100 }).at(-1), null);
  assert.equal(live(l, 1.5, { away: 350, waits: true }).at(-1), null, 'they stop for a moment');
  assert.equal(live(l, 1, { away: 350, waits: true }).at(-1), 'follow', 'the guide waits for them');
  assert.equal(live(l, 1, { away: 340 }).at(-1), null, 'on their way again');
});

test('while the way to the guide shows on the floor, that is all there is to say', () => {
  const l = new Lesson();
  l.stage = 'lead';
  assert.equal(live(l, 1, { line: true }).at(-1), 'line', 'even to somebody who has never looked round');
  l.stage = 'run';
  assert.deepEqual(live(l, 1, { line: true }), ['line']);
  assert.equal(live(l, 1).at(-1), 'run', 'they see each other again');
});

test('the line lies on every step of the stairs, from the one who follows it to its end, and stays when either walks on', async () => {
  const { laid, walked } = await import('../client/render/trail.js'), stairs = (x) => -Math.floor(Math.min(Math.round(x), 119) / 12) * 8;
  const way = [[0, 0, 0], [120, 0, -80], [120, 60, -80]], line = laid(way, stairs);
  assert.equal(line.length, 18);
  assert.deepEqual(line.at(-1), [120, 60, stairs(119), 0, 0]);
  assert.ok(line.every(([x, , z]) => z === stairs(x)), 'on the floor and not on the slope between its two ends');
  for (let i = 1; i < line.length; i++) assert.equal(line[i - 1][3] - line[i][3], 10, 'the same distance from one point to the next, round the corner too');
  const later = laid([[33, 0, -22], ...way.slice(1)], stairs);
  assert.deepEqual(later.map((p) => p.map(Math.round)), line.slice(-later.length).map((p) => p.map(Math.round)), 'measured from its end: the strokes do not jump when it is told again');
  // the guide goes 37 further
  const next = [[20, 0, -14], ...way.slice(1), [120, 97, -80]], moved = walked(line, next), then = laid(next, stairs, moved);
  assert.ok(Math.abs(moved - 37) < 0.01, `${moved}`);
  const stroke = (all, x, y) => all.find((p) => Math.hypot(p[0] - x, p[1] - y) < 0.01)?.[4];
  for (const [x, y] of [[40, 0], [110, 0], [120, 30], [120, 60]]) assert.ok(Math.abs(stroke(then, x, y) - stroke(line, x, y)) < 0.01, `a stroke jumps at ${x} ${y}: ${stroke(line, x, y)}, then ${stroke(then, x, y)}`);
});

test('who knows the gestures already is told nothing', () => {
  const l = new Lesson();
  assert.deepEqual(live(l, 0.4, { speed: 300, turn: 200 }), [null]);
  assert.deepEqual(live(l, 5, { speed: 300, turn: 20 }), [null]);
  l.stage = 'lead'; assert.deepEqual(live(l, 5, { speed: 190 }), [null]);
  l.stage = 'run'; assert.deepEqual(live(l, 5, { speed: 190 }), [null], 'they ran before being asked');
});

test('the door, the race and the pitch: what the button of the moment does decides', () => {
  const l = new Lesson();
  live(l, 2, { speed: 190, turn: 90 });
  l.stage = 'door';
  assert.equal(live(l, 3).at(-1), 'reach', 'still too far from the door');
  assert.equal(live(l, 1, { action: 'open' }).at(-1), 'door');
  l.stage = 'run';
  assert.deepEqual(live(l, 2), ['door', null, 'run'], 'the door is open: well done');
  live(l, 0.4, { speed: 400 });
  assert.ok(!l.made.has('run'), 'a start is not a race');
  assert.deepEqual(live(l, 3, { speed: 400 }), ['run', null]);
  l.stage = 'there';
  assert.equal(live(l, 3).at(-1), 'pitch');
  assert.equal(live(l, 1, { action: 'game' }).at(-1), 'play');
});

test('a door that shut between the two: one opens it, whatever else there was to say', () => {
  const l = new Lesson(), shut = { away: 500, beyond: true, action: 'open' };
  l.stage = 'run';
  assert.equal(live(l, 2).at(-1), 'run');
  assert.deepEqual(live(l, 1, shut), [null, 'open'], 'and not to run against it');
  assert.deepEqual(live(l, 1, { away: 500 }).at(-1), 'run', 'nobody is congratulated for that');
  assert.equal(live(l, 1, { ...shut, line: true }).at(-1), 'open', 'the light on the floor goes through it');
  assert.equal(live(l, 1, { ...shut, line: true, beyond: false }).at(-1), 'line', 'another door, beside them');
  l.stage = 'lead';
  assert.equal(live(l, 2, shut).at(-1), 'open');
});

test('the light on the floor comes and goes as one runs round the corners: what is written does not', () => {
  const l = new Lesson();
  live(l, 2, { speed: 190, turn: 90 });
  l.stage = 'run';
  assert.equal(live(l, 2).at(-1), 'run');
  for (const seconds of [0.3, 0.9, 1.3]) {
    assert.deepEqual(live(l, seconds, { line: true }), ['run'], `a light of ${seconds} s`);
    assert.deepEqual(live(l, 2), ['run']);
  }
  assert.deepEqual(live(l, 3, { line: true }), ['run', 'line'], 'the guide is out of sight for good; and never nothing in between');
  assert.deepEqual(live(l, 0.5), ['line']);
  assert.deepEqual(live(l, 2), ['line', 'run']);
});

test('coming back elsewhere, or north again, is neither a walk nor a look around', () => {
  const l = new Lesson();
  l.step(0.1, { pos: [0, 0, 0], yaw: 359, speed: 0 });
  l.step(0.1, { pos: [4000, 0, 0], yaw: 1, speed: 0 });
  assert.equal(l.made.size, 0);
  assert.ok(l.turned < 3, `${l.turned} degrees`);
});

test('everybody sees the ball under the arm of a guide, and their hands empty afterwards', async () => {
  globalThis.Path2D ??= class {};
  const { Scene, Group } = await import('../vendor/three.module.js'), { PeopleView, Room } = await import('../client/people.js');
  const scene = new Scene(), people = new PeopleView(scene, null, { room: new Room(8, 8), far: 3000, ball: () => 'ball' }), held = [], body = { root: new Group(), carry(thing) { held.push(thing); } };
  people.setRoster([[1, 'eleve1', 'Zoé'], [2, 'eleve2', 'Marc']]);
  for (const p of people.all.values()) p.body = body;
  scene.add(body.root);
  const at = (id, ...ball) => people.news(1000, [[id, 0, 0, 17, 0, 0, 0, ...ball]]);
  at(1); at(2);
  assert.deepEqual(held, []);
  at(1, 1); at(1, 1); at(2);
  assert.deepEqual(held, ['ball'], 'once, and only for the one who has it');
  at(1);
  assert.equal(people.all.get(1).body, null, 'drawn again without it');
  assert.ok(people.all.get(2).body);
});

test('two newcomers arrive together: the button speaks to the guide who came for this one, even behind the other', async () => {
  globalThis.Path2D ??= class {};
  const { PeopleView } = await import('../client/people.js');
  const person = (id, x, y, speaks = false) => [id, { id, pos: [x, y, 201], body: {}, act: 0, story: speaks ? { k: 0, lines: [{}] } : null }], at = [-190, -2600, 237], yaw = 23; // towards theirs
  const before = (expected, ...people) => PeopleView.prototype.nearest.call(Object.assign(Object.create(PeopleView.prototype), { expected, all: new Map(people), mine: null }), at, yaw, 1000)?.id;
  const mine = person(32, -133, -2576), other = person(33, -151, -2571, true);
  assert.equal(before(32, mine, other), 32);
  assert.equal(before(33, mine, other), 33);
  assert.equal(before(null, mine, other), 33, 'the nearest, for whoever has no guide');
  assert.equal(before(32, person(32, -190, -2545), person(5, -150, -2583)), 5, 'somebody else, when one looks at them');
});
