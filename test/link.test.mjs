// The connection of the page, with a network and a clock made by hand.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { CLOSE_AGAIN, CLOSE_IDLE } from '../shared/constants.js';
import { Link } from '../client/link.js';

const real = {}, KEY = 'a key';
let now, timers, sockets, said;

class Socket {
  constructor(url) { Object.assign(this, { url, readyState: 0, sent: [], closed: null }); sockets.push(this); }
  send(m) { this.sent.push(typeof m === 'string' ? JSON.parse(m) : m); }
  close(code = 1005) { if (this.closed === null) { this.closed = code; this.readyState = 2; } }
  // what the network does
  open() { this.readyState = 1; this.onopen(); }
  say(m) { this.onmessage({ data: typeof m === 'string' || m instanceof ArrayBuffer ? m : JSON.stringify(m) }); }
  cut(code = 1006) { this.readyState = 3; this.onclose({ code }); }
}

beforeEach(() => {
  for (const name of ['WebSocket', 'location', 'performance', 'setInterval', 'clearInterval']) real[name] = Object.getOwnPropertyDescriptor(globalThis, name);
  [now, timers, sockets, said] = [1000, new Set(), [], []];
  const put = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  put('WebSocket', Socket);
  put('location', { protocol: 'https:', host: 'here' });
  put('performance', { now: () => now });
  put('setInterval', (f, ms) => { const t = { f, ms, at: now + ms }; timers.add(t); return t; });
  put('clearInterval', (t) => timers.delete(t));
});
afterEach(() => { for (const [name, was] of Object.entries(real)) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name]; });

// Lets time pass. each: what arrives meanwhile, twice a second.
function pass(ms, each = () => {}) {
  for (const end = now + ms; now < end;) {
    now += 100;
    if (now % 500 === 0) each();
    for (const t of timers) if (t.at <= now) { t.at = now + t.ms; t.f(); }
  }
}
function enter(hello = { t: 'campus' }) {
  const on = { message: (m) => said.push(m.t ?? 'state'), lost: (l) => said.push(l ? 'lost' : 'found'), over: (code, gone) => said.push(`over ${code}${gone ? ' gone' : ''}`) };
  const link = new Link('/ws', hello, on);
  sockets[0].open();
  sockets[0].say({ t: 'welcome', code: 'ABCDE', key: KEY });
  return link;
}
const heard = () => said.splice(0);

test('a connection that breaks is replaced at once, and the same player goes on', () => {
  const link = enter();
  assert.equal(sockets[0].url, 'wss://here/ws');
  assert.deepEqual(sockets[0].sent, [{ t: 'campus' }]);
  pass(60000, () => sockets[0].say({ t: 's' }));
  heard();
  sockets[0].cut();
  assert.deepEqual(heard(), ['lost']);
  link.send({ t: 'chat' }); // nobody hears it, and nothing breaks
  assert.equal(sockets.length, 2);
  sockets[1].open();
  assert.deepEqual(sockets[1].sent, [{ t: 'back', code: 'ABCDE', key: KEY }]);
  sockets[1].say({ t: 'welcome', code: 'ABCDE', key: KEY, back: 1 });
  assert.deepEqual(heard(), ['found', 'welcome']);
  link.send({ t: 'chat' }); link.send(new ArrayBuffer(7));
  assert.equal(sockets[1].sent.length, 3);
  pass(60000, () => sockets[1].say(new ArrayBuffer(4)));
  assert.equal(new Set(heard()).size, 1, 'and nothing else happens');
  assert.equal(sockets.length, 2);
  // the next cut is one like the first
  sockets[1].cut();
  assert.equal(sockets.length, 3);
});

test('when nothing arrives for three seconds one is told, and three seconds later another way is tried', () => {
  enter();
  heard();
  pass(2900);
  assert.deepEqual(heard(), []);
  pass(700);
  assert.deepEqual(heard(), ['lost']);
  pass(1500);
  assert.equal(sockets.length, 1, 'the first one may only be slow');
  sockets[0].say({ t: 's' });
  assert.deepEqual(heard(), ['found', 's']);

  pass(7000);
  assert.deepEqual(heard(), ['lost']);
  assert.equal(sockets.length, 2);
  sockets[1].open();
  sockets[0].say({ t: 's' }); // too late: the server already gives the place to the other
  assert.deepEqual(heard(), ['found', 's']);
  sockets[0].cut(CLOSE_AGAIN);
  assert.deepEqual(heard(), ['lost']);
  assert.equal(sockets.length, 2, 'one try at a time');
  sockets[1].say({ t: 'welcome', code: 'ABCDE', key: KEY, back: 1 });
  assert.deepEqual(heard(), ['found', 'welcome']);
});

test('of the words written during a cut, one knows which will not leave', () => {
  const link = enter(), say = (m) => ({ t: 'chat', m });
  sockets[0].cut();
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((n) => link.keep(say(n), 10)), [true, true, true, true, true, false, false], 'as many as the server hears at once');
  assert.ok(link.keep({ t: 'team', team: 'T' }, 10), 'the rest is not counted with them');
  sockets[1].open();
  sockets[1].say({ t: 'welcome', code: 'ABCDE', key: KEY, back: 1 });
  link.seen(10, 11);
  assert.equal(sockets[1].sent.filter((m) => m.t === 'chat').length, 5);
  assert.ok(link.keep(say(8), 12), 'and one speaks again');
});

test('what must arrive is said again by the next connection, unless the server had it', () => {
  const link = enter(), told = (n) => sockets[n].sent.filter((m) => m.t !== 'campus' && m.t !== 'back'), say = (m) => ({ t: 'chat', m });
  link.keep(say('one'), 10);
  link.seen(10, 12); // of the commands sent since, none has arrived: nothing is known of the word
  link.keep(say('two'), 12);
  link.seen(12, 14); // the first one was before the command 12
  assert.deepEqual(told(0), [say('one'), say('two')]);
  sockets[0].cut();
  link.keep(say('three'), 14);
  for (const team of ['T', 'CT']) link.keep({ t: 'team', team }, 14); // they changed their mind
  sockets[1].open();
  sockets[1].say({ t: 'welcome', code: 'ABCDE', key: KEY, back: 1 });
  assert.deepEqual(told(1), [], 'not before the server says what it had');
  link.seen(13, 14); // the word was before a command that it saw
  assert.deepEqual(told(1), [say('three'), { t: 'team', team: 'CT' }]);
  link.seen(14, 15); link.seen(15, 16);
  assert.equal(told(1).length, 2, 'once');
  // cut again: all of it had arrived
  sockets[1].cut();
  sockets[2].open();
  sockets[2].say({ t: 'welcome', code: 'ABCDE', key: KEY, back: 1 });
  link.seen(15, 20);
  assert.deepEqual(told(2), []);
  // silent, then it speaks again: only what was written meanwhile leaves
  link.keep(say('four'), 20);
  pass(4000);
  link.keep(say('five'), 20);
  assert.deepEqual(told(2), [say('four')]);
  sockets[2].say({ t: 'pong' });
  link.seen(22, 24);
  link.seen(23, 25);
  assert.deepEqual(told(2), [say('four'), say('five')]);
});

test('the connection that is replaced does not say goodbye', () => {
  enter();
  pass(7000);
  sockets[1].open();
  sockets[1].say({ t: 'welcome', code: 'ABCDE', key: KEY, back: 1 });
  assert.equal(sockets[0].closed, CLOSE_AGAIN);
  // nor a try that stays without an answer: the server may have heard it
  pass(7000);
  sockets[2].open();
  pass(11000);
  assert.equal(sockets[2].closed, CLOSE_AGAIN);
  assert.equal(sockets.length, 4);
});

test('a page that was asleep does not blame the network', () => {
  enter();
  heard();
  now += 40000; // loading the campus on a slow phone
  pass(600);
  assert.deepEqual(heard(), []);
  sockets[0].say({ t: 's' });
  pass(2000);
  assert.deepEqual(heard(), ['s']);
  assert.equal(sockets.length, 1);
});

test('the tries are spaced out, and end after a minute and a half', () => {
  enter();
  heard();
  sockets[0].cut();
  const at = [];
  for (let n = 1; n < 100 && !said.some((s) => s.startsWith('over')); pass(100)) if (sockets[n]) { at.push(now); sockets[n++].cut(); }
  const waits = at.slice(1).map((t, i) => t - at[i]);
  assert.ok(waits[0] <= 1500 && waits.slice(3).every((w) => w >= 4000 && w <= 4600), String(waits));
  assert.deepEqual(heard(), ['lost', 'over 0']);
  assert.ok(now - at[0] > 85000 && now - at[0] < 100000);
  assert.equal(timers.size, 0);
});

test('what is over stays over', () => {
  // the server no longer knows them
  enter();
  sockets[0].cut(); sockets[1].open(); sockets[1].say({ t: 'error', k: 'gone' });
  assert.deepEqual(heard(), ['welcome', 'lost', 'over 0 gone']);
  // sent away for doing nothing
  sockets.length = 0;
  enter();
  sockets[0].cut(CLOSE_IDLE);
  assert.deepEqual(heard(), ['welcome', `over ${CLOSE_IDLE}`]);
  // left on purpose
  sockets.length = 0;
  const link = enter();
  link.leave();
  assert.equal(sockets[0].closed, 1005);
  sockets[0].cut(1005);
  pass(20000);
  assert.deepEqual(heard(), ['welcome']);
  // never entered
  sockets.length = 0;
  new Link('/ws', { t: 'campus' }, { message: () => {}, lost: () => said.push('lost'), over: (code) => said.push(`over ${code}`) });
  sockets[0].cut();
  pass(20000);
  assert.deepEqual(heard(), ['over 1006']);
  assert.equal(sockets.length, 1);
  assert.equal(timers.size, 0);
});
