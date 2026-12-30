import assert from 'node:assert/strict';
import test from 'node:test';
import { Controls } from '../client/football/controls.js';

// The menu has an SVG icon. Pressing the icon and releasing on its button is a tap.
function menu() {
  const controls = Object.assign(Object.create(Controls.prototype), { on: true, fingers: new Map() });
  let clicks = 0, under = null;
  const button = {
    click: () => clicks++,
    contains: (element) => element === button || element === icon,
    ownerDocument: { elementFromPoint: () => under },
  };
  const icon = { closest: (selector) => selector.includes(controls.on ? '.fmenu' : '.fpause button') ? button : null };
  const finger = { pointerId: 7, pointerType: 'touch', isPrimary: false, target: icon };
  const tap = (event = {}, type = 'pointerup', inside = true) => {
    const e = { ...finger, ...event };
    controls.down(e);
    under = inside ? button : null;
    controls.up({ ...e, type });
    return clicks;
  };
  return { controls, tap, finger };
}

test('a second thumb can use the football menu during play and during a pause', () => {
  const { controls, tap, finger } = menu();
  controls.fingers.set(1, { bit: 2 });
  assert.equal(tap(), 1);
  assert.deepEqual([...controls.fingers.keys()], [1]);
  controls.up({ ...finger, type: 'pointerup' });
  controls.on = false;
  assert.equal(tap(), 2);
});

test('a cancelled or misplaced touch does nothing, and primary taps and mouse clicks stay native', () => {
  const { controls, tap } = menu();
  assert.equal(tap({}, 'pointercancel'), 0);
  assert.equal(tap({}, 'pointerup', false), 0);
  assert.equal(tap({ isPrimary: true }), 0);
  assert.equal(tap({ pointerType: 'mouse', isPrimary: true }), 0);
  assert.equal(tap({ pointerType: 'pen' }), 0);
  assert.equal(controls.fingers.size, 0);
});
