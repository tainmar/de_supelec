// The button of the moment does what it said when the thumb went for it (client/press.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Offer } from '../client/press.js';

test('what slips under the thumb at the last moment is not what one pressed', () => {
  const offer = new Offer();
  offer.is('open', 0);
  assert.equal(offer.pressed(10), 'open', 'there was no button: what appears can be pressed at once');
  for (let t = 0; t <= 2000; t += 16) offer.is('open', t);
  assert.equal(offer.pressed(2000), 'open');
  offer.is('write', 2016); // somebody else opened the door, and stands there
  assert.equal(offer.pressed(2100), null, 'neither the door, which is open, nor the chat');
  offer.is('close', 2200);
  assert.equal(offer.pressed(2300), null, 'nor the door in their face');
  assert.equal(offer.pressed(2600), 'close', 'read at last');
});

test('an offer that comes back is pressed as if it had never left', () => {
  const offer = new Offer();
  offer.is('game', 0);
  offer.is(null, 3000); offer.is('write', 3050);
  assert.equal(offer.pressed(3100), null, 'the button went out for a blink');
  offer.is('game', 3150);
  assert.equal(offer.pressed(3160), 'game');
  offer.is(null, 5000); offer.is('write', 6000);
  assert.equal(offer.pressed(6010), 'write', 'a button that had been gone for a second');
});

test('whoever runs to a door, past somebody to talk to, opens it at the first touch', () => {
  const offer = new Offer();
  offer.is('talk', 0);
  offer.is('open', 3000);
  assert.equal(offer.pressed(3010), 'open');
});
