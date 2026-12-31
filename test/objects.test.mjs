// The furniture, where a face left out to save triangles could show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const { books } = await import('../client/objects/small.js');
const { furnish, drawObject } = await import('../client/objects/index.js');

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

test('what can only be seen from inside a building is apart from its neighbours, and says from where', () => {
  const entities = ['', '0 0 0 9 9 9, 0 0 9 5 5 20'].map((seenfrom, i) => ({ classname: 'env_prop', kind: 'table', origin: `${100 + i * 60} 100 18`, ...(seenfrom && { seenfrom }) }));
  const from = [...furnish(entities, () => [0, 0], false)].filter(Boolean).map((b) => b.from);
  assert.ok(from.includes(null));
  assert.deepEqual(from.find(Boolean), [[0, 0, 0, 9, 9, 9], [0, 0, 9, 5, 5, 20]]);
});

test('a jacket covers the top of the back of its chair, however few its triangles', () => {
  for (const coarse of [false, 1, 2]) {
    let worn = 0;
    for (let seed = 0; seed < 23; seed++) {
      const parts = drawObject('seat', 'oak', seed, coarse), shell = parts.find((p) => p.material === 'oak'), cloth = parts.filter((p) => p !== shell);
      const points = (p) => Array.from({ length: p.pos.length / 3 }, (_, i) => [p.pos[i * 3], p.pos[i * 3 + 2], p.pos[i * 3 + 1]]); // x, across, up
      const over = cloth.flatMap((p) => { const at = points(p); return Array.from({ length: p.idx.length / 3 }, (_, i) => [0, 1, 2].map((k) => at[p.idx[i * 3 + k]])); }).filter((t) => Math.max(...t.map((c) => c[2])) > 33.5);
      if (!over.length) continue; // no jacket on this one
      worn++;
      for (const [x, y, z] of points(shell)) {
        if (z < 33.7) continue;
        const covered = over.some(([a, b, c]) => {
          const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
          if (Math.abs(area) < 1e-6) return false;
          const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
          return u >= -1e-3 && v >= -1e-3 && u + v <= 1.001 && a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]) > z;
        });
        assert.ok(covered, `seed ${seed}, ${coarse}: the back pokes through at ${[x, y, z].map((n) => n.toFixed(1))}`);
      }
    }
    assert.ok(worn >= 3, `${worn} jackets`);
  }
});
