import assert from 'node:assert/strict';
import test from 'node:test';
import { walls } from '../tools/scene/walls.mjs';

// Faces of a map, each one a list of corners and what it looks towards.
const INTS = 2, FLOATS = 3;
const mapOf = (faces) => ({
  verts: Float32Array.from(faces.flatMap(([corners]) => corners.flat())),
  faceInts: Int32Array.from(faces.flatMap(([corners], i) => [faces.slice(0, i).reduce((n, [c]) => n + c.length, 0), corners.length])),
  faceFloats: Float32Array.from(faces.flatMap(([, n]) => n)),
});
const goesOn = (faces) => walls(mapOf(faces), { FACE_INTS: INTS, FACE_FLOATS: FLOATS }, faces.map((_, i) => i));
// a ceiling at z = 100, cut aslant from one corner to the opposite one, and a step beside it
const down = [0, 0, -1], left = [[[0, 0, 100], [200, 200, 100], [0, 200, 100]], down], right = [[[0, 0, 100], [200, 0, 100], [200, 200, 100]], down];

test('over the edge of a face, its plane goes on where another face is, whatever the order of the corners', () => {
  for (const other of [right, [[...right[0]].reverse(), down]]) {
    const on = goesOn([left, other]);
    assert.ok(on([120, 110, 100], down, 0), 'a little further than the cut');
    assert.ok(on([199, 5, 100], down, 0), 'at its other end');
    assert.ok(!on([110, 120, 100], down, 0), 'on the face itself: it is not another one');
    assert.ok(on([110, 120, 100], down, 1), 'but it is for its neighbour');
    assert.ok(!on([210, 100, 100], down, 0), 'past the end of both');
    assert.ok(!on([100, -5, 100], down, 0));
  }
});

test('a face that is not in the same plane, or looks the other way, does not go on', () => {
  const lower = [right[0].map(([x, y]) => [x, y, 99]), down], up = [right[0], [0, 0, 1]];
  assert.ok(!goesOn([left, lower])([120, 110, 100], down, 0));
  assert.ok(!goesOn([left, up])([120, 110, 100], down, 0));
});
