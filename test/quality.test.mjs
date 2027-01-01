// The quality of the picture: chosen by itself, lighter after a visit that a phone closed for lack of memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { Quality, Resolution, Sharpness, PARTS, cutArrivals } from '../client/quality.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
const THREE = await import('../vendor/three.module.js');
const { OutputPass } = await import('../vendor/jsm/postprocessing/OutputPass.js');
const { develop } = await import('../client/render/evening.js');

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const storage = (m = new Map()) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, m });

test('by itself: high on a computer, medium on a phone, low when the browser says it has little memory', () => {
  assert.equal(new Quality({ store: storage() }).level, 'high');
  assert.equal(new Quality({ store: storage(), phone: true }).level, 'medium');
  assert.equal(new Quality({ store: storage(), phone: true, memory: 2 }).level, 'low');
  assert.equal(new Quality({ store: storage(), phone: true, memory: 4 }).level, 'medium');
  assert.equal(new Quality({ store: null, phone: true }).level, 'medium', 'without any storage');
});

test('a visit closed while it arrives makes the next ones lighter, for a week', () => {
  const store = storage(), now = 1e12, day = 24 * 3600 * 1000;
  new Quality({ store, phone: true, now }).arrive(); // and nothing more: closed
  const next = new Quality({ store, phone: true, now: now + 1000 });
  assert.ok(next.ended);
  assert.equal(next.level, 'low');
  assert.equal(next.photo, 256);
  next.arrive();
  for (let i = 0; i < 30; i++) next.second();
  const later = new Quality({ store, phone: true, now: now + 2 * day });
  assert.ok(!later.ended, 'it held this time');
  assert.equal(later.level, 'low', 'still careful two days later');
  assert.equal(new Quality({ store, phone: true, now: now + 8 * day }).level, 'medium');
});

test('a visit that goes well, that one leaves, or that is out of sight leaves no mark', () => {
  for (const end of [(q) => { for (let i = 0; i < 25; i++) q.second(); }, (q) => q.leave(), (q) => q.show(false)]) {
    const store = storage(), q = new Quality({ store, phone: true });
    q.arrive(); q.second(); end(q);
    assert.ok(!new Quality({ store, phone: true }).ended);
  }
  const computer = storage();
  new Quality({ store: computer }).arrive();
  assert.ok(!new Quality({ store: computer }).ended, 'a tab closed on a computer means nothing');
  const store = storage(), q = new Quality({ store, phone: true });
  q.arrive(); q.show(false); q.show(true);
  assert.ok(new Quality({ store, phone: true }).ended, 'back in sight, it counts again');
});

// The locks of a browser, held by its windows: close(window) gives back those of one, as when its page is gone.
// answers: milliseconds before it says which are held.
function browser({ answers = 0, store = storage() } = {}) {
  const held = [];
  const locks = (w) => ({ query: async () => { await wait(answers); return { held: held.map(({ name }) => ({ name })) }; }, request: async (name, work) => { const one = { name, w }; held.push(one); await work(); held.splice(held.indexOf(one), 1); } });
  const open = async (w, own = store) => new Quality({ store: own, phone: true, locks: locks(w), cut: await cutArrivals(own, locks(w)) });
  return { open, close: (w) => { for (const one of held.filter((h) => h.w === w)) held.splice(held.indexOf(one), 1); } };
}

test('a second window opened while the first one arrives is not a crash', async () => {
  const { open } = browser(), first = await open(1);
  first.arrive();
  const second = await open(2);
  assert.ok(!second.ended);
  assert.equal(second.level, 'medium');
  second.arrive();
  for (let i = 0; i < 30; i++) { first.second(); second.second(); }
  await null;
  const third = await open(3);
  assert.ok(!third.ended && !third.tight, 'and both went well');
});

test('a crash is still noticed, by the same window or by another one, whatever the others do', async () => {
  const { open, close } = browser(), first = await open(1), second = await open(2);
  first.arrive(); second.arrive();
  close(1); // its page is gone
  const again = await open(1);
  assert.ok(again.ended);
  assert.equal(again.level, 'low');
  assert.ok(!(await open(3)).ended, 'told once, and the second window still arrives');
  close(2);
  assert.ok((await open(2)).ended, 'its own mark had stayed');
});

test('where the browser has no locks, or never answers, a mark means a crash as before', async () => {
  for (const locks of [undefined, { query: () => new Promise(() => {}) }, { query: () => Promise.reject(new Error('refused')) }]) {
    const store = storage();
    assert.deepEqual(await cutArrivals(store, locks), [], 'no mark, nothing to ask');
    new Quality({ store, phone: true }).arrive();
    const cut = await cutArrivals(store, locks);
    assert.equal(cut.length, 1);
    assert.ok(new Quality({ store, phone: true, cut }).ended);
  }
  assert.ok(new Quality({ store: storage(new Map([['desupelec.arriving', 'k3x9']])), phone: true }).ended, 'the mark of a visit from before: one for all the windows');
});

test('a browser too busy to answer at once is waited for, when there is a mark to judge', async () => {
  const { open, close } = browser({ answers: 1200 }), first = await open(1);
  first.arrive();
  const second = await open(2);
  assert.ok(!second.ended, 'the first window still arrives');
  close(1);
  assert.ok((await open(2)).ended, 'and it is told once its page is gone');
});

test('a window that starts to arrive while another one asks is not a crash either', async () => {
  const shared = storage(), { open } = browser({ store: shared }), first = await open(1);
  first.arrive();
  const second = open(2), third = new Quality({ store: shared, phone: true });
  await null;
  first.leave(); third.arrive();
  assert.ok(!(await second).ended);
});

test('two windows side by side, that are hidden or come back at the same instant, leave no mark behind', async () => {
  // each has its own copy of the storage, and hears a moment later of what the other one wrote: whichever writes last wins
  for (let run = 0; run < 81; run++) {
    const common = new Map(), { open } = browser({ store: storage(common) }), copies = [new Map(), new Map()], ways = [1, 3, 9, 27].map((n) => Math.floor(run / n) % 3);
    const windows = [await open(1, storage(copies[0])), await open(2, storage(copies[1]))];
    const step = (who, act) => { // these windows, in the order in which what they write is heard of
      const before = new Map(common);
      for (const w of who) { copies[w].clear(); for (const [k, v] of before) copies[w].set(k, v); act(windows[w]); }
      for (const m of who.map((w) => copies[w])) for (const k of new Set([...before.keys(), ...m.keys()])) if (m.get(k) !== before.get(k)) { if (m.has(k)) common.set(k, m.get(k)); else common.delete(k); }
    };
    const both = (way, act) => { if (way === 2) { step([0], act); step([1], act); } else step(way ? [1, 0] : [0, 1], act); }; // one after the other, or together
    both(ways[0], (q) => q.arrive());
    both(ways[1], (q) => q.show(false));
    assert.ok(![...common.keys()].some((key) => key.startsWith('desupelec.arriving')), `hidden, run ${run}: ${[...common].join()}`);
    both(ways[2], (q) => q.show(true));
    for (let i = 0; i < 25; i++) both(ways[3], (q) => q.second());
    assert.ok(!(await open(3)).ended, `run ${run}: ${[...common].join()}`);
  }
});

test('once the graphics card was taken back, nothing the page does before it loads again takes the mark away', () => {
  const store = storage(), now = 1e12, q = new Quality({ store, phone: true, now });
  q.arrive();
  q.failed(now);
  q.leave(); // the connection ends first
  assert.ok(new Quality({ store, phone: true, now }).ended);
});

test('a graphics card taken back from a page on show, on a phone, counts as a visit closed', () => {
  const store = storage(), now = 1e12;
  const q = new Quality({ store, phone: true, now });
  q.choose('high');
  q.arrive();
  q.failed(now);
  q.show(false); // the page reloads
  const next = new Quality({ store, phone: true, now });
  assert.ok(next.ended);
  assert.equal(next.level, 'low');
});

test('a graphics card lost while the page was away, or on a computer, changes nothing', () => {
  for (const [phone, level] of [[true, 'medium'], [false, 'high']]) {
    const store = storage(), now = 1e12, q = new Quality({ store, phone, now });
    q.arrive();
    for (let i = 0; i < 30; i++) q.second();
    if (phone) { q.show(false, now); q.show(true, now + 60_000); }
    q.failed(now + 60_100); // a page that was frozen only hears of it once back
    const next = new Quality({ store, phone, now: now + 61_000 });
    assert.ok(!next.ended);
    assert.equal(next.level, level);
  }
});

test('the choice of the player is kept, except the one that closed the page', () => {
  const store = storage();
  new Quality({ store, phone: true }).choose('high');
  const again = new Quality({ store, phone: true });
  assert.equal(again.level, 'high');
  again.arrive();
  const after = new Quality({ store, phone: true });
  assert.equal(after.chosen, 'auto');
  assert.equal(after.level, 'low');
  after.choose('medium');
  assert.equal(new Quality({ store, phone: true }).level, 'medium', 'chosen on purpose: no longer careful');
});

test('the two levels of before become the matching ones', () => {
  assert.equal(new Quality({ store: storage(), phone: true, before: 'low' }).chosen, 'auto');
  const store = storage();
  assert.equal(new Quality({ store, phone: true, before: 'high' }).chosen, 'high');
  assert.equal(new Quality({ store, phone: true }).chosen, 'high', 'kept once translated');
  assert.equal(new Quality({ store: storage(), before: 'low' }).chosen, 'medium');
  assert.equal(new Quality({ store: storage(), before: 'high' }).chosen, 'auto');
});

test('a slow computer goes one step down, once, and only when nothing was chosen', () => {
  const q = new Quality({ store: storage() });
  assert.ok(q.lower());
  assert.equal(q.level, 'medium');
  assert.ok(!q.lower());
  const chosen = new Quality({ store: storage() });
  chosen.choose('high');
  assert.ok(!chosen.lower());
});

test('the setting of before is translated once: neither a crash nor a choice brings it back', () => {
  const store = storage(), open = () => new Quality({ store, phone: true, before: 'high' });
  open().arrive(); // closed
  for (let visit = 0; visit < 4; visit++) {
    const q = open();
    assert.equal(q.level, 'low', `visit ${visit}`);
    q.arrive(); // closed again
  }
  const other = storage();
  new Quality({ store: other, phone: true, before: 'high' }).choose('auto');
  assert.equal(new Quality({ store: other, phone: true, before: 'high' }).level, 'medium');
  const computer = storage();
  new Quality({ store: computer, before: 'low' }).choose('auto');
  assert.equal(new Quality({ store: computer, before: 'low' }).level, 'high');
});

test('high quality is made of parts, which can be left out one by one; the mirror reflects in every quality', () => {
  const drawn = (q) => PARTS.filter((part) => q.fine[part]);
  const q = new Quality({ store: storage(), phone: true });
  for (const [level, parts] of [['low', []], ['medium', []], ['high', PARTS]]) {
    q.choose(level);
    assert.deepEqual(drawn(q), parts, level);
    assert.equal(q.fine.mirror, true, level);
  }
  q.without = new Set(['air', 'glow']);
  assert.deepEqual(drawn(q), PARTS.filter((part) => part !== 'air' && part !== 'glow'));
  assert.equal(q.sharpness(3), 2);
  q.sharpest = 1.5;
  assert.equal(q.sharpness(3), 1.5);
});

test('after a visit closed by the phone, the entrance screen says what will really load', () => {
  const store = storage();
  new Quality({ store, phone: true }).arrive(); // closed
  const next = new Quality({ store, phone: true });
  for (const [level, light] of [['auto', true], ['medium', false], ['high', false], ['low', true]]) {
    next.choose(level);
    assert.equal(/version légère/.test(next.notice), light, level);
    assert.match(next.notice, /a coupé la dernière visite/);
  }
});

test('a slow phone draws fewer pixels, but not for what it takes before the mirror', () => {
  const run = (r, n, fps, mirror = false) => { let changes = 0; for (let i = 0; i < n; i++) changes += r.second(fps(r.scale), mirror); return changes; };
  const heavy = (scale) => 35 / scale ** 2, stuck = () => 30;
  let r = new Resolution();
  assert.equal(run(r, 12, heavy), 1);
  assert.equal(r.scale, 0.8, 'it helped: kept');
  r = new Resolution();
  assert.equal(run(r, 20, stuck), 2);
  assert.equal(r.scale, 1, 'it did not: back, for good');
  r = new Resolution();
  assert.equal(run(r, 30, heavy, true) + run(r, 30, () => 60), 0, 'before the mirror, then elsewhere');
  run(r, 3, heavy); run(r, 5, heavy, true); run(r, 3, heavy);
  assert.equal(r.scale, 1, 'the seconds on either side do not add up');
  run(r, 1, heavy); run(r, 10, () => 15, true); run(r, 4, heavy);
  assert.equal(r.scale, 0.8, 'the mirror does not spoil the comparison');
});

// A phone that takes work(part, second) milliseconds to draw a picture, on a screen that shows one every 16.7.
function walk(sharpness, seconds, work) {
  const turn = 1000 / 60, shown = [];
  for (let now = 0, ready = 0, last = 0; now < seconds * 1000;) {
    ready = Math.max(ready, now) + work(sharpness.part, now / 1000); // the card finishes the ones asked before
    now = Math.max(now + turn, Math.ceil(ready / turn - 1) * turn);
    shown.push({ ms: now - last, part: sharpness.part, at: now / 1000 });
    sharpness.shown(now - last);
    last = now;
  }
  return shown;
}
const late = (pictures) => pictures.filter((p) => p.ms > 25).length / pictures.length;

test('a place too heavy for a phone is drawn a little smaller, until its pictures are all on time', () => {
  const s = new Sharpness(), heavy = (part) => 5 + 14 * part ** 2, all = walk(s, 20, heavy);
  assert.ok(late(walk({ part: 1, shown() {} }, 20, heavy)) > 0.1, 'it was');
  assert.ok(late(all.filter((p) => p.at > 2)) < 0.02, `${late(all.filter((p) => p.at > 2))} late`);
  assert.ok(Math.min(...all.map((p) => p.part)) > 0.8, 'no smaller than it takes');
});

test('the full size comes back in the next place, and never leaves where nothing is late', () => {
  const s = new Sharpness();
  const all = walk(s, 30, (part, at) => (at < 8 ? 5 + 16 * part ** 2 : 3 + 7 * part ** 2));
  assert.ok(all.some((p) => p.part < 0.9));
  assert.equal(s.part, 1);
  assert.ok(walk(new Sharpness(), 30, (part, at) => (Math.floor(at) % 5 === 0 && at % 1 < 0.02 ? 60 : 9)).every((p) => p.part === 1), 'a hitch now and then says nothing');
});

test('a phone that is slow for another reason keeps the full size', () => {
  const s = new Sharpness();
  walk(s, 12, () => 33); // low power mode
  assert.equal(s.part, 1);
  const back = new Sharpness();
  walk(back, 5, (part) => 40 * part ** 2);
  assert.ok(back.part < 0.7, 'one that it helps keeps the small one');
});

test('after a smooth place, one so heavy that the smallest size is still late keeps it: the full size is worse', () => {
  const s = new Sharpness(), cost = (part, at) => (at < 6 ? 9 : 10 + 32 * part ** 2); // 42 ms at full size, 21.5 at the smallest
  const all = walk(s, 40, cost), there = all.filter((p) => p.at > 12);
  assert.ok(there.filter((p) => p.part < 0.7).length > there.length * 0.9, `${there.filter((p) => p.part < 0.7).length} of ${there.length} at the smallest size`);
  walk(s, 30, () => 9);
  assert.equal(s.part, 1, 'and the full size comes back afterwards');
});

test('low power mode after a heavy place: the full size comes back, although every picture is late', () => {
  const s = new Sharpness();
  walk(s, 25, (part, at) => (at < 10 ? 9 : 10 + 32 * part ** 2));
  assert.ok(s.part < 0.7, 'small in the heavy place');
  walk(s, 40, () => 33); // light places, but the phone shows 30 pictures a second at most
  assert.equal(s.part, 1);
});

test('the last pass of a match: only reads what is drawn, with words that its shader knows', () => {
  const pass = new OutputPass();
  develop(pass, new THREE.PerspectiveCamera());
  const { fragmentShader, vertexShader, uniforms, isRawShaderMaterial, glslVersion } = pass.material;
  assert.ok(isRawShaderMaterial && glslVersion !== THREE.GLSL3, 'three.js still writes it for the first WebGL');
  assert.match(fragmentShader, /texture2D\( tDiffuse, min\( vUv, last \) \)/);
  assert.match(vertexShader, /vUv = uv \* part;/);
  assert.doesNotMatch(fragmentShader + vertexShader, /textureSize|textureLod|texelFetch/, 'a black screen');
  for (const [, name] of (fragmentShader + vertexShader).matchAll(/uniform vec2 (\w+);/g)) assert.ok(uniforms[name], name + ' has a value');
});
