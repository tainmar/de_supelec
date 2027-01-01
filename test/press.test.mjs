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
  assert.equal(offer.pressed(2700), 'close', 'read at last');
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

test('whoever sits down at a computer, past somebody to talk to, does too', () => {
  for (const menu of ['pc', 'projection', 'lists', 'lipdub']) {
    const offer = new Offer();
    offer.is('talk', 0);
    offer.is(menu, 3000);
    assert.equal(offer.pressed(3030), menu);
  }
});

test('however short an offer was, the one that takes its place is not pressed for it', () => {
  for (const [shown, after] of [[94, 30], [203, 60], [297, 30], [297, 120], [297, 250], [453, 60]]) {
    const offer = new Offer();
    offer.is(null, 0);
    offer.is('open', 2000); // one comes within reach of the door, and the thumb leaves
    offer.is('write', 2000 + shown); // somebody else opened it
    assert.equal(offer.pressed(2000 + shown + after), null, `seen for ${shown} ms, pressed ${after} ms later`);
  }
  const past = new Offer(); // one runs to the door past that visitor, who is there before
  past.is('write', 0); past.is('open', 2000); past.is('write', 2109);
  assert.equal(past.pressed(2139), null);
  assert.equal(past.pressed(2490), 'write');
  const offer = new Offer();
  offer.is('game', 0); offer.is('open', 3000); offer.is('game', 3328);
  assert.equal(offer.pressed(3478), null, 'the thumb left for the door');
  assert.equal(offer.pressed(3830), 'game');
});

test('whoever taps again and again on a door does not end up in the chat', () => {
  for (const every of [60, 150, 250, 340]) {
    const offer = new Offer();
    offer.is('open', 0); offer.is('write', 2000);
    for (let t = 2030; t < 5000; t += every) assert.equal(offer.pressed(t), null, `every ${every} ms, after ${t - 2000} ms`);
    assert.equal(offer.pressed(5400), 'write', 'once they have stopped');
  }
});
