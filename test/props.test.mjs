// What hangs on the walls of the school, and what grows outside.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const { hangProps } = await import('../client/render/props.js');
const { grow, KINDS } = await import('../client/render/trees.js');

test('posters, extinguishers and switches hang in rooms, not out in the open air', () => {
  const { map, world } = openMap('campus'), hung = [], put = (fi, at) => hung.push(at), free = (a, b) => world.traceLine(a, b).fraction === 1;
  hangProps(map, { picture: put, box: put, disc: put, clear: free, taken: [], colors: {} });
  const outside = hung.filter(([x, y, z]) => free([x, y, z + 1], [x, y, z + 500]));
  assert.ok(hung.length > 1000, `${hung.length}`);
  // the signs over the doors that lead out are not in a room
  assert.ok(outside.length < hung.length / 100, `${outside.length} of ${hung.length}, as at ${outside[0]?.map(Math.round)}`);
});

test('an exit sign is lit only where one gets out, and the two entrances have theirs', () => {
  const { map, world } = openMap('campus'), signs = [], free = (a, b) => world.traceLine(a, b).fraction === 1;
  hangProps(map, { picture: (fi, at, w, h, axes, uv, lit) => lit && signs.push([at, axes[2]]), box: () => {}, disc: () => {}, clear: free, taken: [], colors: {} });
  const ahead = ([[x, y, z], n], far) => [x - n[0] * far, y - n[1] * far, z - 60];
  for (const sign of signs) {
    assert.ok(free(ahead(sign, -40), ahead(sign, 300)), `nobody gets through under the sign at ${sign[0].map(Math.round)}`);
    assert.ok([60, 180, 300].some((d) => { const p = ahead(sign, d); return free(p, [p[0], p[1], p[2] + 600]); }), `the sign at ${sign[0].map(Math.round)} does not lead out`);
  }
  for (const [name, x, y] of [['north', 1184, 3956], ['south', 51, -1768]]) assert.ok(signs.some(([at]) => Math.hypot(at[0] - x, at[1] - y) < 20), name);
});

test('the trunks go into the ground: on a slope, nobody sees under them', () => {
  for (const kind of Object.keys(KINDS)) for (const thin of [1, 6]) {
    const [, wood] = grow(kind, KINDS[kind], 0, thin), { position } = wood.attributes;
    let foot = Infinity;
    for (let i = 0; i < position.count; i++) foot = Math.min(foot, position.getY(i));
    assert.ok(foot < -0.05, `${kind}: ${foot}`);
  }
});

test('a tree a hundred metres away takes less than half the triangles, and has the same shape', () => {
  const triangles = (parts) => parts.reduce((n, g) => n + g.index.count / 3, 0);
  for (const kind of Object.keys(KINDS)) for (let v = 0; v < KINDS[kind].variants; v++) {
    const [near, far] = [6, 18].map((thin) => grow(kind, KINDS[kind], v, thin));
    assert.ok(triangles(far) < triangles(near) * 0.5, `${kind}: ${triangles(far)} of ${triangles(near)}`);
    // the end of each limb is where it was: nothing moves when one version takes the place of the other
    const ends = ([, wood]) => { const { array } = wood.attributes.position, y = array.filter((_, i) => i % 3 === 1); return [Math.min(...y), Math.max(...y)]; };
    ends(near).forEach((y, i) => assert.ok(Math.abs(y - ends(far)[i]) < 0.02, `${kind} ${v}: ${ends(near)} then ${ends(far)}`));
    const size = ([leaves]) => { leaves.computeBoundingBox(); return leaves.boundingBox.getSize(leaves.boundingBox.min.clone()).toArray(); };
    size(near).forEach((s, i) => assert.ok(Math.abs(size(far)[i] / s - 1) < 0.2, `${kind} ${v}: ${size(near)} then ${size(far)}`));
  }
});
