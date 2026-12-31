// The walk that measures how smoothly a phone draws the campus, and what is made of its measures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bench, Walk, Details, usual, summary, phoneName, slowedDown, passages, course, longest, SPEED } from '../client/bench.js';
import { Quality, PARTS, PHONE_PARTS } from '../client/quality.js';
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

test('the details leave out each part of high quality in turn, wait until it is so, and put everything back', () => {
  const asked = [];
  let ready = true, now = 0, slow = 0;
  const details = new Details((without, sharp) => asked.push([[...without], sharp]), () => ready);
  const show = () => { const last = asked.at(-1), time = (last?.[0].includes('glow') ? 20 : 40) * details.repeat; details.shown(time, now += time); };
  show();
  assert.deepEqual(asked, [[[], Infinity]], 'everything first');
  ready = false; // the furniture is being modelled: nothing is measured
  for (let i = 0; i < 200; i++) show();
  assert.equal(asked.length, 1);
  ready = true;
  while (!details.over && slow++ < 1e5) show();
  assert.ok(details.over);
  for (const part of PARTS) assert.equal(asked.filter(([without]) => without.length === 1 && without[0] === part).length, 2, `${part}, in the two places`);
  assert.deepEqual(asked.at(-1), [[], Infinity], 'everything is back at the end');
  const [first, second] = details.text.split('\n');
  assert.match(first, /^Parvis.*tout 40 ; .*sans halo 20 ; .*rien de tout ça 20$/);
  assert.match(second, /^Cafétéria/);
  assert.ok(details.seconds < 60);
  const phone = new Details(() => {}, () => true, 'medium'), at = (name) => phone.steps.filter(({ spot }) => phone.lines[spot][0] === name);
  for (const place of ['Grand hall', 'Cafétéria']) for (const part of PHONE_PARTS) assert.equal(at(place).filter(({ without }) => without.length === 1 && without[0] === part).length, 1, `${part}, ${place}`);
  assert.deepEqual(at('Parvis').map(({ name }) => name), ['tout', 'sans arbres']);
  const [end] = at('Grand hall à la fin');
  assert.deepEqual([phone.steps.at(-1), end.pose, end.without], [end, phone.steps[0].pose, []], 'the same as at the start: is the phone hot?');
  assert.ok(phone.seconds < 60);
});

test('one jolt does not change what a part costs', () => {
  assert.equal(usual([...Array(30).fill(33), 900]), 33);
  assert.equal(usual([25]), 25);
});

// As the page does, with a page that only holds what is written in it.
test('both measures go to their result, whatever comes from the address of the page, and start again when the phone was held upright', async () => {
  const elements = new Map(), element = (id) => {
    if (!elements.has(id)) elements.set(id, { dataset: {}, classList: { add() {}, remove() {} }, addEventListener() {}, remove() {} });
    return elements.get(id);
  };
  const page = {
    document: { hidden: true, documentElement: element('html'), body: { insertAdjacentHTML() {} }, getElementById: element, addEventListener() {} },
    location: { href: '/?bench' }, screen: { width: 390, height: 844 }, devicePixelRatio: 3, innerWidth: 844, innerHeight: 390,
  };
  const before = Object.keys(page).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  for (const [k, value] of Object.entries(page)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  try {
    const renderer = { getContext: () => ({ getExtension: () => null, getParameter: () => 'a graphics card', drawingBufferWidth: 1266, drawingBufferHeight: 585 }), info: { memory: { textures: 1, geometries: 1 }, programs: [] } };
    for (const [details, result] of [[false, /^60 images\/s en moyenne, 60 pour/], [undefined, /^60 images/], [() => {}, /^Grand hall, en ms par image : tout 4,2 ;/]]) {
      elements.clear();
      const bench = new Bench({ renderer, quality: new Quality({ phone: true }), ready: () => true, enter() {}, details });
      let now = 1000;
      const draw = (until) => { for (; !bench.result && now < until; now += 1000 / 60) assert.ok([...bench.frame(now).eye].every(Number.isFinite)); };
      draw(30_000);
      const whole = Number(element('benchNote').textContent.match(/encore (\d+) s/)[1]);
      globalThis.innerWidth = 390; globalThis.innerHeight = 844;
      draw(90_000);
      assert.ok(!bench.result, 'nothing is measured on a phone held upright');
      globalThis.innerWidth = 844; globalThis.innerHeight = 390;
      draw(95_000);
      assert.ok(Number(element('benchNote').textContent.match(/encore (\d+) s/)[1]) > whole, 'everything again');
      draw(200_000);
      for (let i = 0; i < 20 && !element('bench').dataset.result; i++) await null; // the name of the phone
      assert.match(element('benchText').textContent, result);
      assert.match(element('benchText').textContent, /Qualité moyenne \(automatique\), image 1266 × 585/);
    }
  } finally {
    for (const [k, was] of before) if (was) Object.defineProperty(globalThis, k, was); else delete globalThis[k];
  }
});

test('a measure over plain http says that it cannot be trusted', () => {
  assert.match(slowedDown({ isSecureContext: false }).join(), /https/);
  assert.deepEqual(slowedDown({ isSecureContext: true }), []);
});

test('the longest pictures tell when they were, what the page did and what it sent for the first time', () => {
  const memory = { textures: 40, geometries: 200 }, programs = Array(30), said = {};
  const bench = Object.assign(Object.create(Bench.prototype), { renderer: { info: { memory, programs } }, walk: new Walk(), ready: () => true, note: said, steps: [], did: [], fresh: {}, long: [], times: [], parts: [], work: [], working: 0, start: 1000, last: 1000 });
  const before = globalThis.innerWidth;
  Object.assign(globalThis, { innerWidth: 844, innerHeight: 390 });
  try {
    let now = 1000;
    const picture = (long, ...steps) => { bench.frame(now); steps.forEach(([name, ms]) => bench.steps.push([name, ms])); bench.worked(steps.reduce((n, [, ms]) => n + ms, 0)); now += long; };
    for (let i = 0; i < 90; i++) picture(20, ['gens', 1], ['dessin', 3]);
    memory.textures += 2; programs.length++;
    picture(504, ['gens', 0.4], ['décor', 12.4], ['dessin', 480]);
    for (let i = 0; i < 9; i++) picture(20 + i, ['gens', 1], ['dessin', 3]);
    bench.frame(now);
    assert.deepEqual(longest(bench.long), ['504 ms à 1,8 s, calcul 493 (décor 12, dessin 480), +2 textures, +1 programmes', '28 ms à 2,5 s, calcul 4 (gens 1, dessin 3)', '27 ms à 2,5 s, calcul 4 (gens 1, dessin 3)']);
  } finally { globalThis.innerWidth = before; }
});

test('the slowest passages of the walk come first, with when they were', () => {
  const times = [...Array(300).fill(10), ...Array(100).fill(30), ...Array(150).fill(20), ...Array(50).fill(60), 5];
  assert.deepEqual(passages(times), [[9, 60], [3, 30], [6, 20]]);
  assert.deepEqual(passages([]), []);
});

test('the whole walk, three seconds at a time: what a picture takes, what the page takes of it, and its size', () => {
  const times = [...Array(200).fill(15), ...Array(90).fill(40)], work = [...Array(200).fill(4), ...Array(90).fill(6)], parts = [...Array(200).fill(1), ...Array(90).fill(0.6)];
  assert.deepEqual(course(times, work, parts), [[15, 4, 100], [40, 6, 60], [40, 6, 60]]);
  assert.deepEqual(course([], [], []), []);
});
