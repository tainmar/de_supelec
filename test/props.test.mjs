// What hangs on the walls of the school, and what grows outside.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const { hangProps } = await import('../client/render/props.js');
const { grow, KINDS } = await import('../client/render/trees.js');
const { CATALOG, furnish } = await import('../client/objects/index.js');

test('posters, extinguishers and switches hang in rooms, not out in the open air', () => {
  const { map, world } = openMap('campus'), hung = [], put = (fi, at) => hung.push(at), free = (a, b) => world.traceLine(a, b).fraction === 1;
  hangProps(map, { picture: put, box: put, disc: put, clear: free, taken: [], colors: {} });
  const outside = hung.filter(([x, y, z]) => free([x, y, z + 1], [x, y, z + 500]));
  assert.ok(hung.length > 1000, `${hung.length}`);
  // the signs over the doors that lead out are not in a room
  assert.ok(outside.length < hung.length / 100, `${outside.length} of ${hung.length}, as at ${outside[0]?.map(Math.round)}`);
});

// At nine points of each of them, seen from the front, something solid behind. The balloons of the poly are tied to the railing by their strings.
test('the boards, the flyers and the extinguishers hang on a wall, and never over a door or in the air', () => {
  for (const id of ['campus', 'metz']) { // Rennes: see docs/progress/boards-on-walls.md
    const { map, world } = openMap(id), bad = [];
    let all = 0;
    for (const e of map.entities) {
      if (e.classname !== 'env_prop' || CATALOG[e.kind]?.on !== 'hung' || ['balloons', 'hoop'].includes(e.kind)) continue;
      const [x, y] = e.origin.split(' ').map(Number), a = (Number(e.angles?.split(' ')[1] ?? 0) + 90) * Math.PI / 180, into = [Math.cos(a), Math.sin(a)], along = [into[1], -into[0]];
      let [l, r, b, t] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const { pos } of [...furnish([e], () => [0, 0], false)].filter(Boolean)) for (let i = 0; i < pos.length; i += 3) {
        const s = (pos[i] - x) * along[0] + (-pos[i + 2] - y) * along[1];
        l = Math.min(l, s); r = Math.max(r, s); b = Math.min(b, pos[i + 1]); t = Math.max(t, pos[i + 1]);
      }
      const at = (s, h, d) => [x + along[0] * s + into[0] * d, y + along[1] * s + into[1] * d, h];
      if ([l + 1, (l + r) / 2, r - 1].some((s) => [b + 1, (b + t) / 2, t - 1].some((h) => world.traceLine(at(s, h, -3), at(s, h, 6)).fraction === 1))) bad.push(`${e.kind} at ${e.origin}`);
      all++;
    }
    assert.ok(all > 30, `${id}: ${all}`);
    assert.deepEqual(bad, [], id);
  }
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
