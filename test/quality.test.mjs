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
