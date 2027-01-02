// The ways of the players of the computer, maps/<map>.ways.json: see tools/map/ways.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAPS } from '../shared/maps.js';
import { openMap } from './map-tools.mjs';
import { walks } from '../tools/map/ways.mjs';

for (const [id, { stroll }] of Object.entries(MAPS)) {
  if (stroll) continue;
  test(`${id}: the computer walks everywhere on its ways, from each spawn to each bomb site and back`, () => {
    const { world } = openMap(id), stale = 'the map has changed: node tools/map/ways.mjs';
    const { points, ways, sites } = JSON.parse(fs.readFileSync(new URL(`../maps/${id}.ways.json`, import.meta.url)));
    for (const [a, to] of ways.entries()) for (const b of to) {
      assert.ok(ways[b].includes(a), `${a} and ${b}: there and back`);
      assert.ok(walks(world, points[a], points[b]), `no way from ${points[a]} to ${points[b]}; ${stale}`);
    }
    const seen = new Set([0]);
    for (const a of seen) for (const b of ways[a]) seen.add(b);
    assert.equal(seen.size, points.length, 'every point leads to every other');
    for (const { origin } of [...world.spawns[1], ...world.spawns[2]]) {
      const floor = world.playerTrace([origin[0], origin[1], origin[2] + 1], [origin[0], origin[1], origin[2] - 200], 0).endpos;
      assert.ok(points.some((p) => Math.hypot(p[0] - floor[0], p[1] - floor[1]) < 200 && walks(world, floor, p)), `from the spawn at ${origin}; ${stale}`);
    }
    assert.equal(sites.length, 2);
    for (const [i, site] of sites.entries()) {
      assert.ok(site.length > 5, `site ${i} has places to plant`);
      for (const p of site) assert.equal(world.inBombTarget(points[p]), world.bombTargets[i]);
    }
  });
}
