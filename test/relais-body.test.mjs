// How one drinks at the « Trophée Ricard », without the picture: where the lips of a face are, how far a finger closes, and how
// far a glass is tilted for what is left in it. The bodies themselves are measured in a browser: `drink` in tools/check/scenarios.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
const { read } = await import('../client/games/relais/face.js');
const { closing } = await import('../client/games/relais/hold.js');
const { tiltFor } = await import('../client/games/relais/level.js');

// the skin down the middle of a face: [height, how far forward], and what is beside it, which must not be read
const face = (line) => line.flatMap(([y, z]) => [[0, y, -z], [0.1, y, -z + 0.02], [1.4, y, -z - 2]]);

test('the lips are where the two of them meet, whatever the nose', () => {
  const small = read(face([[3.4, 4.6], [2.9, 5], [2.5, 5.5], [2.1, 5.1], [1.8, 4.6], [1.5, 4.75], [1.3, 4.9], [1.1, 4.65], [0.9, 4.85], [0.6, 4.5], [0.2, 4.6], [-0.3, 4.5]]));
  assert.ok(Math.abs(small.nose[0] - 2.5) < 0.06, `the nose is at ${small.nose}`);
  assert.ok(small.lips[0] > 0.9 && small.lips[0] < 1.3, `the lips are at ${small.lips}`);
  assert.ok(small.lips[1] < -4.6 && small.lips[1] > -5, 'a glass rests on them, not in them');
  const long = read(face([[3.4, 4.8], [3, 5.2], [2.7, 5.9], [2.3, 5.4], [2, 4.9], [1.7, 5], [1.5, 5.15], [1.3, 4.9], [1.1, 5.1], [0.8, 4.8], [0.3, 5]]));
  assert.ok(long.lips[0] > small.lips[0] && long.lips[1] < small.lips[1], 'the lips of another face are elsewhere');
});

test('a face that cannot be read has lips all the same', () => {
  for (const points of [[], face([[2.5, 5.5]]), face([[0, 4], [0.5, 4]])]) {
    const { lips } = read(points);
    assert.ok(lips[0] > 0.5 && lips[0] < 1.6 && lips[1] < -4 && lips[1] > -6, `${lips}`);
  }
});

test('a finger closes until it touches, and no further', () => {
  assert.ok(Math.abs(closing((s) => s < 0.5) - 0.48) < 0.03);
  assert.equal(closing(() => false), 0, 'it touches already');
  assert.ok(closing(() => true, 1) <= 1, 'there is nothing to touch: it closes as far as it can');
});

test('the emptier the glass, the further it is tilted, and it never pours over the edge', () => {
  let before = Infinity;
  for (let left = 0; left <= 1.0001; left += 0.05) {
    const tilt = tiltFor(left);
    assert.ok(tilt < before, `${left.toFixed(2)} left: ${tilt} is not less than ${before}`);
    before = tilt;
  }
  assert.ok(tiltFor(1) > 0.05 && tiltFor(1) < 0.6, `a full glass is hardly tilted: ${tiltFor(1)}`);
  assert.ok(tiltFor(0) > 1.2 && tiltFor(0) < 1.75, `an empty one lies: ${tiltFor(0)}`);
});
