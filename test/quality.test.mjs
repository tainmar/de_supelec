// The quality of the picture: chosen by itself, lighter after a visit that a phone closed for lack of memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Quality } from '../client/quality.js';

const storage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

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

test('a graphics card taken back from a page on show makes the next visit lighter', () => {
  const store = storage(), q = new Quality({ store, phone: true });
  q.arrive(); q.failed(); q.show(false); // the page starts over by itself
  const next = new Quality({ store, phone: true });
  assert.equal(next.level, 'low');
  assert.equal(next.automatic, 'low');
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
