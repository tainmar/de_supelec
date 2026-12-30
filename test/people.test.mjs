// What the browser needs to draw the people of the campus, and the ways they follow. What they do is up to the server:
// crates/server/tests/campus.rs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ACTS, LOOKS } from '../shared/campus.js';
import { readClips } from '../tools/characters/fold.mjs';
import { World } from '../shared/collision.js';
import { parseMap } from '../shared/mapdata.js';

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
