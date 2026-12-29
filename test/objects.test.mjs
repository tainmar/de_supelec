// The furniture, where a face left out to save triangles could show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const { books } = await import('../client/objects/small.js');

test('books that do not stand against anything have a rear', () => {
  const rows = (how) => { const hidden = []; books({ use() {}, block: (a, b, r, o) => hidden.push(o.hidden) }, () => 0.5, 0, 20, 0, 0, 11, how); return hidden; };
  assert.ok(rows().length > 5);
  assert.ok(rows().every((h) => !h.includes('+y')));
  assert.ok(rows({ against: true }).every((h) => h.includes('+y')));
});
