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

test('the trunks go into the ground: on a slope, nobody sees under them', () => {
  for (const kind of Object.keys(KINDS)) for (const thin of [1, 6]) {
    const [, wood] = grow(kind, KINDS[kind], 0, thin), { position } = wood.attributes;
    let foot = Infinity;
    for (let i = 0; i < position.count; i++) foot = Math.min(foot, position.getY(i));
    assert.ok(foot < -0.05, `${kind}: ${foot}`);
  }
});
