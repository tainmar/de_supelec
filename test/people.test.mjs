// What the browser needs to draw the people of the campus, and the ways they follow. What they do is up to the server:
// crates/server/tests/campus.rs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { ACTS, LOOKS } from '../shared/campus.js';
import { readClips } from '../tools/characters/fold.mjs';
import { World } from '../shared/collision.js';
import { parseMap } from '../shared/mapdata.js';
import { amid, lawn } from '../tools/map/lawn.mjs';

const assets = new URL('../client/assets/', import.meta.url);

test('each act has its clip', () => {
  const clips = new Set(['moves.glb', 'gestures.glb'].flatMap((f) => readClips(new URL('models/players/' + f, assets)).map((c) => c.name)));
  for (const a of ACTS) assert.ok(clips.has(a), a);
});

test('every character one can choose has its files', () => {
  for (const [name] of LOOKS) for (const file of [`models/players/${name}.glb`, `models/players/${name}.webp`, `models/players/${name}_n.webp`, 'looks.webp']) assert.ok(fs.existsSync(new URL(file, assets)), file);
});

test('whoever steps aside for a player finds the room that the ways promise', () => {
  const read = (file) => fs.readFileSync(new URL(`../maps/${file}`, import.meta.url)), world = new World(parseMap(read('campus.dsm')));
  const legs = new Map(Object.values(JSON.parse(read('campus.paths.json')).routes).flatMap((way) => way.slice(1).map((b, i) => [`${way[i]} ${b}`, [way[i], b]])));
  let looked = 0;
  const walls = [];
  for (const [a, b] of legs.values()) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 8);
    for (let j = 0; j <= n && l; j++) {
      const [x, y, z, room] = a.map((v, k) => v + ((b[k] - v) * j) / n), aside = Math.min(room - 2, 34); // `follow` and `most` of crates/server/src/people.rs
      if (aside <= 0) continue;
      looked++;
      const free = (side) => [19, 9, 1].some((up) => {
        const h = z + 36 + up, t = world.playerTrace([x, y, h], [x - ((b[1] - a[1]) / l) * aside * side, y + ((b[0] - a[0]) / l) * aside * side, h], 0);
        return !t.startsolid && t.fraction === 1;
      });
      if (!free(1) || !free(-1)) walls.push([x, y, z].map(Math.round));
    }
  }
  assert.ok(looked > 50_000, `${looked}`);
  // the room is counted in steps of 16 units along the walls: a few corners remain. It was 6 % when only the ends of a leg told it
  assert.ok(walls.length < looked * 0.01, `${walls.length} of ${looked}, such as ${walls.slice(0, 3).join(' / ')}`);
});

// Passers-by went through the groups that stood right where everybody walks, as between the doors of the south entrance.
test('those who stop to talk leave the way to those who go elsewhere', () => {
  for (const map of ['campus', 'rennes']) {
    const { places, routes } = JSON.parse(fs.readFileSync(new URL(`../maps/${map}.paths.json`, import.meta.url)));
    // how far from there that way passes, on the same floor
    const aside = (way, [x, y, z]) => Math.min(...way.slice(1).map((b, i) => {
      const a = way[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return Math.min(a[2], b[2]) > z + 40 || Math.max(a[2], b[2]) < z - 40 ? Infinity : Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y);
    }));
    for (const { name, spots } of places) for (const spot of spots) {
      if (name === 'Stand pizza') continue; // its only one: they wait for their pizza
      const many = Object.values(routes).filter((way) => aside(way, spot.at(-1)) < 24).length;
      assert.ok(many < places.length, `${name}: ${many} ways go through those who stand at ${spot.at(-1)}; see tools/map/paths.mjs`);
    }
  }
});

// Up to 21 units in the air on the stairs of the south, where everybody arrives, and a step is 7 high.
test('on every staircase, those who walk have their feet on the steps', async () => {
  registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
  globalThis.Path2D ??= class {};
  const [{ footing }, { groundOf }] = [await import('../client/people.js'), await import('../client/render/evening.js')];
  for (const map of ['campus', 'rennes']) {
    const read = (file) => fs.readFileSync(new URL(`../maps/${map}.${file}`, import.meta.url)), world = new World(parseMap(read('dsm'))), ground = groundOf(world);
    const legs = new Map(Object.values(JSON.parse(read('paths.json')).routes).flatMap((way) => way.slice(1).map((b, i) => [`${way[i]} ${b}`, [way[i], b]])));
    let looked = 0;
    const high = [];
    for (const [a, b] of legs.values()) for (const [from, to] of [[a, b], [b, a]]) {
      if (Math.abs(a[2] - b[2]) < 20) continue;
      const l = Math.hypot(to[0] - from[0], to[1] - from[1]), dt = 1 / 30, n = Math.ceil(l / (64 * dt));
      let drop;
      for (let i = 0; i <= n; i++) {
        const at = from.map((v, k) => v + (to[k] - v) * i / n);
        drop = footing(drop, ground, at, dt);
        const t = world.traceLine([at[0] + 0.03, at[1] + 0.03, at[2] + 12], [at[0] + 0.03, at[1] + 0.03, at[2] - 40]);
        if (t.startsolid || t.fraction === 1) continue; // along the face of a wall or of a step
        looked++;
        if (Math.abs(at[2] + drop - t.endpos[2]) > 8) high.push([...at.map(Math.round), (at[2] + drop - t.endpos[2]).toFixed(1)]);
      }
    }
    assert.ok(looked > 500, `${map}: ${looked}`);
    // in Rennes, one way leaves three steps by their side; it was one point out of three everywhere
    assert.ok(high.length <= looked * (map === 'rennes' ? 0.02 : 0), `${map}: ${high.length} of ${looked}, such as ${high.slice(0, 3).join(' / ')}`);
  }
});

test('on a lawn one stops on the grass, not on the path nor on the road', () => {
  const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url)), grass = lawn(parseMap(read('maps/campus.dsm')));
  const lawns = JSON.parse(read('places/gif/people.json')).spots.map(([name]) => name).filter((name) => name.startsWith('Pelouse')), { places } = JSON.parse(read('maps/campus.paths.json'));
  assert.ok(lawns.length >= 7);
  for (const name of lawns) {
    const { spots } = places.find((p) => p.name === name);
    assert.ok(spots.length >= 3, `${name}: ${spots.length} spots`);
    assert.deepEqual([spots[0][0], ...spots.map((way) => way.at(-1))].filter((at) => !amid(grass, at)).map((at) => at.slice(0, 2).join()), [], name);
  }
});
