// The fingers on the screen of a phone, one by one: client/touch.js without a browser.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({ resolve: (name, context, next) => next(/^\/shared\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
const { TouchControls, clickAlways } = await import('../client/touch.js'), { BTN } = await import('../shared/constants.js');

function phone(watching = () => false) {
  const listeners = {}, listen = (type, f) => { (listeners[type] ??= []).push(f); };
  const element = (role, zone = false) => {
    const el = { dataset: { t: role }, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: (c) => zone && c === 'tzone' }, addEventListener: listen, closest: () => el };
    return el;
  };
  const pad = Object.assign(element('pad'), { querySelectorAll: () => ['fire', 'jump', 'sprint', 'duck'].map((b) => element(b)) });
  const parts = { touchZones: element('zones'), touchPad: pad, tStick: element('stick'), tKnob: element('knob') };
  globalThis.document = { getElementById: (id) => parts[id], addEventListener: listen };
  const seen = { looks: [], taps: 0 };
  const touch = new TouchControls({ onLook: (dx, dy) => seen.looks.push([dx, dy]), onPress() {}, onRelease() {}, onTap: () => { seen.taps++; }, watching });
  const send = (method, pointerId, clientX, clientY, timeStamp, target) => touch[method]({ pointerId, clientX, clientY, timeStamp, target, cancelable: true, preventDefault() {} });
  const touched = (...fingers) => listeners.touchstart.forEach((f) => f({ touches: fingers, cancelable: false }));
  return { seen, touch, touched, down: (id, role, x, y, t) => send('down', id, x, y, t, element(role, role === 'look' || role === 'move')), move: (id, x, y, t) => send('move', id, x, y, t), up: (id, x, y, t) => send('up', id, x, y, t) };
}

test('a thumb that rolls on the fire button does not turn the view because another finger taps', () => {
  const p = phone();
  p.down(1, 'fire', 700, 300, 0);
  p.move(1, 706, 300, 50); // it rolls, less than what aims
  p.down(2, 'look', 500, 150, 100);
  p.up(2, 500, 150, 180);
  assert.equal(p.seen.taps, 1);
  p.move(1, 707, 300, 200);
  assert.deepEqual(p.seen.looks, [], 'the thumb has hardly moved');
  p.move(1, 712, 300, 220); // now it aims, from where it is
  p.move(1, 715, 300, 240);
  assert.deepEqual(p.seen.looks.filter(([dx]) => dx), [[3, 0]]);
});

test('two fingers at once, while somebody else is followed, are one touch', () => {
  const p = phone(() => true);
  p.down(1, 'look', 600, 200, 0);
  p.down(2, 'move', 200, 200, 10);
  p.up(1, 600, 200, 100);
  p.up(2, 200, 200, 120);
  assert.equal(p.seen.taps, 1);
});

test('a thumb that stays on the stick while somebody speaks, or under a menu, walks on afterwards', () => {
  const p = phone(), forward = BTN.FORWARD;
  p.down(1, 'move', 100, 300, 0);
  p.move(1, 100, 250, 20);
  p.down(2, 'sprint', 700, 300, 30); p.up(2, 700, 300, 60);
  assert.ok(p.touch.take() & forward && p.touch.sprint);
  p.touch.rest();
  assert.ok(!p.touch.sprint && !p.touch.engaged && !p.touch.fingers.size);
  p.move(1, 100, 251, 500); // it trembles meanwhile
  assert.ok(p.touch.take() & forward, 'without having been lifted');
  p.down(2, 'sprint', 700, 300, 900);
  assert.ok(p.touch.sprint, 'and the button starts to run, as before');
  p.up(2, 700, 300, 950); p.up(1, 100, 251, 1000);
  assert.ok(!(p.touch.take() & forward) && !p.touch.sprint);
  p.down(1, 'move', 100, 300, 2000); p.move(1, 100, 250, 2020);
  p.touch.rest(); p.up(1, 100, 250, 2100);
  assert.ok(!(p.touch.take() & forward), 'lifted meanwhile, it stops');
});

test('nobody walks alone: neither after the background, nor when the phone forgot to tell that a thumb left', () => {
  for (const after of [(p) => p.touch.reset(), (p) => { p.touch.rest(); p.touched({}); }]) {
    const p = phone();
    p.down(1, 'move', 100, 300, 0); p.move(1, 100, 250, 20);
    after(p);
    assert.equal(p.touch.take() & BTN.FORWARD, 0);
  }
  const p = phone();
  p.down(1, 'move', 100, 300, 0); p.move(1, 100, 250, 20);
  p.touch.rest(); p.touched({}, {}); // the other thumb, on the way out
  assert.ok(p.touch.take() & BTN.FORWARD);
});

// A page with two buttons and the stick, and what a browser says of fingers. Each one: [name, where].
function page() {
  const listeners = {}, clicks = [];
  const thing = (name) => { const el = { name, closest: () => (name === 'stick' ? null : el), contains: (o) => o === el, dispatchEvent: (e) => clicks.push([name, e.clientX, e.clientY]) }; return el; };
  const things = { stick: thing('stick'), bye: thing('bye'), other: thing('other') }, on = new Map();
  globalThis.window = null;
  globalThis.MouseEvent = class { constructor(type, init) { Object.assign(this, init, { type }); } };
  globalThis.document = { addEventListener: (type, f) => { (listeners[type] ??= []).push(f); }, elementFromPoint: (x) => (x < 300 ? things.stick : x < 600 ? things.bye : things.other) };
  clickAlways();
  const send = (type, touches, more = {}) => {
    const e = { type, target: touches[0].target, touches: [...on.values()], changedTouches: touches, cancelable: true, defaultPrevented: false, preventDefault() { e.defaultPrevented = true; }, ...more };
    listeners[type].forEach((f) => f(e));
    return e.defaultPrevented;
  };
  return {
    clicks,
    down(id, name, x, more) { const t = { identifier: id, target: things[name], clientX: x, clientY: 50 }; on.set(id, t); send('touchstart', [t], more); },
    // named: every finger that leaves is named in each event, as some browsers do
    up(ids, { named = false, to } = {}) {
      const gone = ids.map((id) => { const t = on.get(id); on.delete(id); return { ...t, clientX: to ?? t.clientX }; });
      return gone.map((t) => send('touchend', named ? [t, ...gone.filter((o) => o !== t)] : [t]));
    },
  };
}

test('a button answers once with a thumb on the stick, whichever finger leaves first, and says where it was touched', () => {
  const ways = [[[2], [1]], [[1], [2]], [[1, 2]], [[2, 1]]];
  for (const way of ways) for (const named of [false, true]) {
    const p = page();
    p.down(1, 'stick', 100); p.down(2, 'bye', 400);
    for (const ids of way) p.up(ids, { named });
    assert.deepEqual(p.clicks, [['bye', 400, 50]], `lifted ${JSON.stringify(way)}`);
  }
});

test('a finger alone, one that slides off and a button that answers by itself are left to the browser', () => {
  const p = page();
  p.down(1, 'bye', 400);
  assert.deepEqual(p.up([1]), [false], 'the browser makes its own click');
  p.down(1, 'stick', 100); p.down(2, 'bye', 400);
  p.up([2], { to: 700 });
  p.down(2, 'other', 700, { defaultPrevented: true }); // football: it clicks when the finger leaves
  p.up([2]); p.up([1]);
  assert.deepEqual(p.clicks, []);
  p.down(1, 'bye', 400);
  assert.deepEqual(p.up([1]), [false], 'alone again');
  assert.deepEqual(p.clicks, []);
});
