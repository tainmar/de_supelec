import assert from 'node:assert/strict';
import test from 'node:test';
import { joins } from '../tools/scene/joins.mjs';

// Walls in the plane y = at, of 4 samples by 4, 8 units apart, from x and z: their light side by side in a picture 32 wide.
const WIDTH = 32;
function walls(...list) {
  const faces = new Map(), pixels = [], corners = [];
  list.forEach(({ x, z = 0, at = 0, back = false }, n) => {
    faces.set(n, { x: 1 + n * 6, y: 1, w: 4, h: 4 });
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      pixels.push((1 + j) * WIDTH + 1 + n * 6 + i);
      const square = [[0, 0], [8, 0], [8, 8], [0, 8]].map(([a, b]) => [x + i * 8 + a, at, z + j * 8 + b]);
      for (const p of back ? square.reverse() : square) corners.push(...p);
    }
  });
  return [{ faces, WIDTH, height: 6 }, Uint32Array.from(pixels), Float32Array.from(corners)];
}
const pairs = (list, clear = () => true) => { const out = joins(...walls(...list), clear); return Array.from({ length: out.length / 2 }, (_, i) => [out[i * 2], out[i * 2 + 1]]); };

test('the samples on both sides of a cut in a wall are found, each with the one in front of it', () => {
  const found = pairs([{ x: 0 }, { x: 32 }]);
  assert.equal(found.length, 8);
  for (const [a, b] of found) {
    assert.equal(Math.floor(a / WIDTH), Math.floor(b / WIDTH), 'at the same height');
    assert.deepEqual([a % WIDTH, b % WIDTH].sort((p, q) => p - q), [4, 7], 'the last column of one, the first of the other');
  }
  assert.equal(pairs([{ x: 0 }, { x: 0, z: 32 }]).length, 8, 'one above the other');
});

test('nothing joins two walls that do not touch, are not in line, look the other way, or have something between them', () => {
  assert.equal(pairs([{ x: 0 }, { x: 48 }]).length, 0);
  assert.equal(pairs([{ x: 0 }, { x: 32, at: 1 }]).length, 0);
  assert.equal(pairs([{ x: 0 }, { x: 32, back: true }]).length, 0);
  assert.equal(pairs([{ x: 0 }, { x: 32 }], () => false).length, 0);
});
