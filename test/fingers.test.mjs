// The fingers on the screen of a phone, one by one: client/touch.js without a browser.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({ resolve: (name, context, next) => next(/^\/shared\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
const { TouchControls } = await import('../client/touch.js');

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
  return { seen, down: (id, role, x, y, t) => send('down', id, x, y, t, element(role, role === 'look' || role === 'move')), move: (id, x, y, t) => send('move', id, x, y, t), up: (id, x, y, t) => send('up', id, x, y, t) };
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
