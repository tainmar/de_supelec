// The furniture, where a face left out to save triangles could show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const { books } = await import('../client/objects/small.js');
const { furnish } = await import('../client/objects/index.js');

test('books that do not stand against anything have a rear', () => {
  const rows = (how) => { const hidden = []; books({ use() {}, block: (a, b, r, o) => hidden.push(o.hidden) }, () => 0.5, 0, 20, 0, 0, 11, how); return hidden; };
  assert.ok(rows().length > 5);
  assert.ok(rows().every((h) => !h.includes('+y')));
  assert.ok(rows({ against: true }).every((h) => h.includes('+y')));
});

test('the furniture of one floor is not drawn with that of the floor below', () => {
  const entities = [18, 237].flatMap((z) => [100, 160].map((x) => ({ classname: 'env_prop', kind: 'table', origin: `${x} 100 ${z}` })));
  const batches = [...furnish(entities, () => [0, 0], false)].filter(Boolean);
  assert.ok(batches.length);
  for (const { material, pos } of batches) {
    const heights = pos.filter((_, i) => i % 3 === 1);
    assert.ok(Math.max(...heights) - Math.min(...heights) < 110, `${material}: two floors in one mesh are both drawn when either is seen`);
    assert.equal(pos.filter((_, i) => i % 3 === 0).some((x) => x < 130) && pos.filter((_, i) => i % 3 === 0).some((x) => x > 130), true, `${material}: neighbours are drawn together`);
  }
});
