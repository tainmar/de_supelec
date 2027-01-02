// The trees that the page draws: what they look like, and what they cost.
import { test } from 'node:test';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { openMap } from '../test/map-tools.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {};
const THREE = await import('../vendor/three.module.js');
const { grow, KINDS } = await import('../client/render/trees.js');
const triangles = (kind, thin) => grow(kind, KINDS[kind], 0, thin).reduce((n, g) => n + g.index.count / 3, 0);

test('an evergreen of the long forecourt is an egg closed down to the ground, and costs no more than a pine', () => {
  for (const thin of [1, 6, 18]) assert.ok(triangles('thuja', thin) <= triangles('pine', thin), `${thin}: ${triangles('thuja', thin)} triangles`);
  for (const thin of [1, 6]) for (let seed = 0; seed < KINDS.thuja.variants; seed++) {
    const at = grow('thuja', KINDS.thuja, seed, thin)[0].attributes.position, slices = Array.from({ length: 10 }, () => []);
    for (let i = 0; i < at.count; i++) slices[Math.min(9, Math.max(0, Math.floor(at.getY(i) * 10)))].push(Math.hypot(at.getX(i), at.getZ(i)));
    const wide = slices.map((list) => list.sort((a, b) => a - b)[Math.floor(list.length * 0.9)]), most = Math.max(...wide), what = `${thin}: ${wide.map((w) => w.toFixed(2)).join(' ')}`;
    assert.ok(wide[0] > 0.8 * most, `leaves down to the ground, ${what}`);
    assert.ok(wide[8] < 0.8 * most && wide[9] < wide[8], `the point of the egg is up, ${what}`);
  }
});

// Looked at from all around at the height of the foot: without two sprays in front of it, the trunk shows, and the daylight behind it.
test('the foot of an evergreen hides its trunk', () => {
  for (const thin of [1, 6]) for (let seed = 0; seed < KINDS.thuja.variants; seed++) {
    const { attributes: { position }, index } = grow('thuja', KINDS.thuja, seed, thin)[0], corner = (i) => new THREE.Vector3().fromBufferAttribute(position, index.array[i]), hit = new THREE.Vector3();
    const sprays = Array.from({ length: index.count / 3 }, (_, i) => [corner(i * 3), corner(i * 3 + 1), corner(i * 3 + 2)]);
    for (const h of [0.05, 0.1, 0.15]) {
      let open = 0;
      for (let a = 0; a < 36; a++) {
        const ray = new THREE.Ray(new THREE.Vector3(0, h, 0), new THREE.Vector3(Math.cos(a * Math.PI / 18), 0, Math.sin(a * Math.PI / 18)));
        if (sprays.filter((t) => ray.intersectTriangle(...t, false, hit)).length < 2) open++;
      }
      assert.ok(open <= 2, `version ${thin}, tree ${seed}, at ${h} of its height: seen through from ${open} sides of 36`);
    }
  }
});

test('along the forecourt, no evergreen is as high as the next one', () => {
  const row = openMap('campus').map.entities.filter((e) => e.kind === 'thuja').sort((a, b) => parseFloat(a.origin) - parseFloat(b.origin)).map((e) => Number(e.height));
  assert.ok(row.length >= 4);
  for (let i = 1; i < row.length; i++) assert.ok(Math.abs(row[i] - row[i - 1]) > 15, row.join(' '));
});
