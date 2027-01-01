// What the people of the campus say is on screen: it is written as in a book.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const texts = (x) => (typeof x === 'string' ? [x] : Object.values(x).flatMap(texts));

test('every line has its apostrophes, its accents and its last full stop', () => {
  const places = new URL('../places/', import.meta.url), files = fs.readdirSync(places, { recursive: true }).filter((f) => f.endsWith('lines.json'));
  assert.ok(files.length >= 3, files.join());
  const lines = texts(files.map((f) => JSON.parse(fs.readFileSync(new URL(f, places)))));
  assert.ok(lines.length > 200);
  const wrong = lines.filter((l) => /['"]|\.\.\.| {2}|\bCa\b|\bparait\b/.test(l) || l !== l.trim() || !/([.!?…]|[.!?…] ?»)$/.test(l));
  assert.deepEqual(wrong, []);
});
