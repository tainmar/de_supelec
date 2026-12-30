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
    'a friend waits for them': { name: '', progress: {}, invited: true },
    'the phone is being measured': { name: '', progress: {}, measuring: true },
  })) assert.ok(!isNewcomer(store(), is), why);
  assert.ok(!isNewcomer(store({ 'desupelec.guide': 'over' }), { name: '', progress: {} }), 'it never comes back');
  assert.ok(!isNewcomer(null, { name: '', progress: {} }), 'it would come back each time');
  assert.ok(!isNewcomer({ getItem() { throw new Error('private'); } }, { name: '', progress: {} }));
});

// Plays the same thing for a while, ten pictures a second. at: moves from the picture before, turn: degrees per second.
function live(lesson, seconds, { speed = 0, turn = 0, away = 200, action = null } = {}) {
  const me = lesson.me ??= { pos: [0, 0, 0], yaw: 0 }, seen = [];
  for (let t = 0; t < seconds; t += 0.1) {
    me.pos[0] += speed * 0.1; me.yaw = (me.yaw + turn * 0.1 + 360) % 360;
    const g = lesson.step(0.1, { ...me, speed, away, action });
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
  assert.deepEqual(live(l, 2, { away: 60, action: 'talk' }).at(-1), 'talk', 'somebody speaks to them: first things first');
  l.stage = 'lead';
  assert.equal(live(l, 3, { away: 100 }).at(-1), 'look');
  assert.equal(live(l, 3, { turn: 90, away: 100 }).at(-1), null, 'they know: silence');
  assert.equal(live(l, 3, { away: 500 }).at(-1), 'follow', 'the guide is far');
  assert.equal(live(l, 1, { away: 100 }).at(-1), null);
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
  assert.equal(live(l, 1, { action: 'foot' }).at(-1), 'play');
});

test('coming back elsewhere, or north again, is neither a walk nor a look around', () => {
  const l = new Lesson();
  l.step(0.1, { pos: [0, 0, 0], yaw: 359, speed: 0 });
  l.step(0.1, { pos: [4000, 0, 0], yaw: 1, speed: 0 });
  assert.equal(l.made.size, 0);
  assert.ok(l.turned < 3, `${l.turned} degrees`);
});
