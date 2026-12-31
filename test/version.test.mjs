// A page left open during a deployment, client/version.js.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Version } from '../client/version.js';

const drawer = () => { const kept = new Map(); return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }; };

test('a page is old when the server runs something else than when it was opened', async () => {
  let server = 'a', time = 0;
  const page = new Version(drawer(), async () => server, () => time);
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
  assert.equal(first.renewed, false);
  time = 60000;
  assert.equal(await first.old(), true);
  first.renew();
  const second = new Version(store, ask, () => time);
  assert.equal(second.renewed, true);
  time += 5000;
  assert.equal(await second.old(), false);
  assert.equal(new Version(store, ask, () => time).renewed, false);
});
