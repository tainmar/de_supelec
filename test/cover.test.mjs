import assert from 'node:assert/strict';
import test from 'node:test';
import { cover } from '../tools/scene/cover.mjs';

// A square poster, 40 wide, whose front stands off the wall y = 0 that looks towards -y.
const poster = (off) => { const [a, b, c, d] = [[100, -off, 50], [140, -off, 50], [140, -off, 90], [100, -off, 90]]; return [[a, b, c], [a, c, d]]; };
const hidden = (triangles, x, z, n = [0, -1, 0]) => cover(triangles)([x, 0, z], n);

test('the light of a wall is not measured behind what lies against it', () => {
  assert.ok(hidden(poster(0.6), 120, 70));
  assert.ok(hidden(poster(3.5), 101, 51), 'a box, by its front');
  assert.ok(!hidden(poster(0.6), 145, 70), 'beside it');
  assert.ok(!hidden(poster(0.6), 120, 95), 'above it');
});

test('what stands away from the wall, or behind it, leaves its shadow', () => {
  assert.ok(!hidden(poster(12), 120, 70));
  assert.ok(!hidden(poster(0.6), 120, 70, [0, 1, 0]), 'on the other side');
});
