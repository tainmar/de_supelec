// What the people of the campus say is on screen: it is written as in a book.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const texts = (x) => (typeof x === 'string' ? [x] : Object.values(x).flatMap(texts));

test('every line has its apostrophes, its accents and its last full stop', () => {
  const lines = texts(JSON.parse(fs.readFileSync(new URL('../crates/server/data/lines.json', import.meta.url))));
  assert.ok(lines.length > 200);
  const wrong = lines.filter((l) => /['"]|\.\.\.| {2}|\bCa\b|\bparait\b/.test(l) || l !== l.trim() || !/([.!?…]|[.!?…] ?»)$/.test(l));
  assert.deepEqual(wrong, []);
});
