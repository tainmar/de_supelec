// The glass doors that stand open in the corridors of the school: what the page adds to the sheets of glass of the map.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { openMap } from './map-tools.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {};
const { frameLeaves, glassLeaves, PALETTE } = await import('../client/render/details.js');
const { world } = openMap('campus'), leaves = glassLeaves(world.brushEnts), parts = new Map(leaves.map((leaf) => [leaf, []])), steel = 3, aluminium = PALETTE.findIndex((c) => c[3] === 'aluminium');
frameLeaves(world.brushEnts, (leaf) => leaf, (leaf, c, half, axes, color) => {
  const reach = [0, 1, 2].map((k) => axes.reduce((sum, axis, a) => sum + Math.abs(axis[k]) * half[a], 0));
  parts.get(leaf).push({ color, c, half, lo: c.map((v, k) => v - reach[k]), hi: c.map((v, k) => v + reach[k]) });
}, (a, b) => world.traceLine(a, b).fraction < 1);
const where = (leaf) => leaf.mins.map(Math.round).join(), thin = (leaf) => (leaf.maxs[0] - leaf.mins[0] < 10 ? 0 : 1), middle = (leaf) => leaf.mins.map((v, c) => (v + leaf.maxs[c]) / 2);
const beside = (a, b) => a !== b && thin(a) === thin(b) && Math.hypot(...middle(a).map((v, c) => v - middle(b)[c])) < 14;
const pulls = (leaf) => parts.get(leaf).filter((p) => p.color === steel && p.hi[2] - p.lo[2] > 20);

test('each glass door of the corridors has its frame, all around and on both sides', () => {
  assert.equal(leaves.length, 28);
  for (const leaf of leaves) {
    const frame = parts.get(leaf).filter((p) => p.color === aluminium);
    assert.equal(frame.length, 8, `the one at ${where(leaf)}`);
    assert.ok(parts.get(leaf).every((p) => p.half.every((v) => v > 0)), `a part inside out at ${where(leaf)}`);
    for (let c = 0; c < 3; c++) {
      const [lo, hi] = [Math.min(...frame.map((p) => p.lo[c])), Math.max(...frame.map((p) => p.hi[c]))];
      assert.ok(lo <= leaf.mins[c] && lo > leaf.mins[c] - 1 && hi >= leaf.maxs[c] && hi < leaf.maxs[c] + 1, `the one at ${where(leaf)}: from ${lo} to ${hi}`);
    }
  }
});

test('one can pull each door, and nothing sticks out into the way', () => {
  for (const leaf of leaves) {
    assert.ok([leaf, ...leaves.filter((other) => beside(leaf, other))].some((l) => pulls(l).length), `nothing to pull at ${where(leaf)}`);
    for (const p of parts.get(leaf)) for (const c of [0, 1]) assert.ok(p.lo[c] > leaf.mins[c] - 4 && p.hi[c] < leaf.maxs[c] + 4, `something sticks out at ${where(leaf)}`);
  }
});

// the middle of each passage, on the plan
const PASSAGES = [[-750, 858], [-1064, 480], [1164, 480], [838, 857], [1050, 1230], [1070, 3218], [847, 3510]];
test('a door hangs from the side of its passage, and one pulls it by the other end', () => {
  const met = new Map(PASSAGES.map((p) => [p, 0])), far = ([x, y], p) => Math.hypot(x - p[0], y - p[1]);
  for (const leaf of leaves) {
    const along = 1 - thin(leaf), passage = PASSAGES.toSorted((p, q) => far(middle(leaf), p) - far(middle(leaf), q))[0];
    met.set(passage, met.get(passage) + 1);
    const ends = [leaf.mins, leaf.maxs].map((side) => { const p = middle(leaf); p[along] = side[along]; return p; }), hung = ends.toSorted((p, q) => far(p, passage) - far(q, passage))[0];
    for (const { c } of pulls(leaf)) assert.ok(Math.abs(c[along] - hung[along]) > 40, `at ${where(leaf)}: pulled at ${c.map(Math.round)}, hung at ${hung.map(Math.round)}`);
  }
  assert.ok([...met.values()].every((n) => n === 4), [...met.values()].join());
});

test('the windows, and the doors that open, stay as they are', () => {
  const seen = new Set(leaves);
  assert.ok(world.brushEnts.filter((e) => e.rendermode === 2 && !seen.has(e)).length > 100);
  assert.ok(leaves.every((e) => !e.pivot));
});
