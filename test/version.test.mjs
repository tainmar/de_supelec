// A page left open during a deployment, client/version.js.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Version } from '../client/version.js';

const drawer = () => { const kept = new Map(); return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }; };

test('a page is old when the server runs something else than when it was opened', async () => {
  let server = 'a', time = 0;
  const page = new Version(drawer(), async () => server, () => time, 'a');
  time = 60000;
  assert.equal(await page.old(), false);
  server = 'b';
  assert.equal(await page.old(), true);
});

test('without news from the server, the page stays as it is', async () => {
  let time = 0, answer = async () => 'a';
  const page = new Version(null, () => answer(), () => time);
  time = 60000;
  for (answer of [async () => { throw new Error('no network'); }, async () => undefined]) assert.equal(await page.old(), false);
  // opened without a network: nobody knows which version it is
  const lost = new Version(null, () => answer(), () => time);
  answer = async () => 'b';
  time = 120000;
  assert.equal(await lost.old(), false);
});

test('a page that has just loaded itself again does not do it twice, and says once why it did', async () => {
  const store = drawer();
  let time = 0, server = 0;
  const ask = async () => ++server, first = new Version(store, ask, () => time); // the version never stays the same
  assert.ok(!first.renewed);
  time = 60000;
  assert.equal(await first.old(), true);
  first.renew({ map: 'residences', alone: true });
  const second = new Version(store, ask, () => time);
  assert.deepEqual(second.renewed, { map: 'residences', alone: true }, 'what had been chosen is not lost');
  time += 5000;
  assert.equal(await second.old(), false);
  assert.ok(!new Version(store, ask, () => time).renewed);
});

test('a tab that the browser had put away comes back with its old code: the page itself says so, from the first second', async () => {
  const store = drawer(), reopened = new Version(store, async () => 'b', () => 0, 'a');
  assert.equal(await reopened.old(), true);
  reopened.renew();
  // even if the cache answered once more
  assert.equal(await new Version(store, async () => 'b', () => 0, 'a').old(), false);
  assert.equal(await new Version(store, async () => 'b', () => 0, 'b').old(), false);
});
