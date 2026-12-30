// Reflections: which panoramas each place of the campus uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
const { ProbeField, CELL, LEAST, REACH } = await import('../client/render/probes.js');

test('reflections slide from one panorama to the next: a cell leaves out none that counts in it', () => {
  const { map, world } = openMap('campus'), field = new ProbeField(map, world.sets[0], 96);
  while (!field.filling.next().done);
  const cells = field.grid.image.data, min = field.uniforms.gridMin.value, size = field.uniforms.gridSize.value;
  // how far a panorama is from a point, as in probeSpot
  const far = ({ at, lo, hi, open }, p) => {
    const off = [0, 1, 2].map((c) => Math.max(0, Math.max(lo[c] - p[c], p[c] - hi[c]) - (c === 2 ? 40 : 0)));
    return Math.hypot(p[0] - at[0], p[1] - at[1], 2 * (p[2] - at[2])) + 4 * (off[0] + off[1] + 2 * off[2]) + (open ? 500 : 0);
  };
  const { places, routes } = JSON.parse(fs.readFileSync(new URL('../maps/campus.paths.json', import.meta.url))), spots = [...Object.values(routes).flat(), ...places.flatMap(({ spots }) => spots.flat())];
  let bad = 0, count = 0, worst = 0, where = null;
  spots.forEach(([x, y, z], n) => {
    for (const up of [6, 64, 110]) {
      const p = [x + (n * 37.7 % 60) - 30, y + (n * 23.3 % 60) - 30, z + up], at = [p[0], p[2], -p[1]], [i, j, k] = [min.x, min.y, min.z].map((m, c) => Math.max(0, Math.min(size.getComponent(c) - 1, Math.floor((at[c] - m) / CELL[[0, 2, 1][c]]))));
      const cell = (k * size.y * size.x + j * size.x + i) * 4, held = new Set(cells.subarray(cell, cell + 4)), all = field.probes.map((q) => far(q, p)), least = Math.min(...all);
      const share = all.map((d) => Math.max(0, 1 - ((d + LEAST) / (least + LEAST) - 1) / REACH) ** 2), total = share.reduce((a, b) => a + b), left = share.reduce((a, b, id) => a + (held.has(id) ? 0 : b), 0) / total;
      count++;
      if (left > 0.05) bad++;
      if (left > worst) { worst = left; where = p.map(Math.round); }
    }
  });
  assert.ok(count > 5000);
  assert.ok(bad < count / 100, `${bad} places of ${count} miss more than a twentieth of their reflection; at ${where}, ${(worst * 100).toFixed(0)} %`);
});
