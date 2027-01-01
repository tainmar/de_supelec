// The files of places/ are what they must be: read the same way by the page and by the server, and whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import SITE from '../places/index.js';
import { AREAS, GATES, MAPS, areaAt, placeOf, placesOf } from '../shared/places.js';

const read = (name) => fs.readFileSync(new URL(`../places/${name}`, import.meta.url), 'utf8');

test('a place.js is « export default », strict JSON and a semicolon: the server reads it too', () => {
  for (const place of SITE) {
    const text = read(`${place.id}/place.js`).trim(), json = text.slice('export default'.length, -1);
    assert.ok(text.startsWith('export default') && text.endsWith(';'), `places/${place.id}/place.js`);
    try { assert.deepEqual(JSON.parse(json), place); } catch (e) { assert.fail(`places/${place.id}/place.js must be JSON after « export default »: no comment, no single quote, no comma at the end of a list, no name without quotes.\n${e.message}`); }
  }
});

test('every folder of places/ is served, or the page and the server do not agree on the list', () => {
  const folders = fs.readdirSync(new URL('../places/', import.meta.url), { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name);
  assert.deepEqual(SITE.map(({ id }) => id).sort(), folders.sort());
  for (const { id } of SITE) assert.ok(read('index.js').includes(`import ${id} from './${id}/place.js';\n`), `places/index.js: import ${id} from './${id}/place.js';`); // as crates/sim/build.rs reads it
});

test('each place has its part of space, and all that is its own lies in it', () => {
  for (const a of SITE) for (const b of SITE) assert.ok(a === b || a.space[1] <= b.space[0] || b.space[1] <= a.space[0], `${a.id} and ${b.id} overlap`);
  for (const { id, maps, space: [west, east], area } of SITE) {
    const walk = maps.filter((m) => m.stroll).map((m) => m.id);
    assert.equal(walk.length, 1, `${id}: one map to walk around in`);
    const xs = [...placesOf(walk[0]).flatMap(([, x0, , x1]) => [x0, x1]), ...area.air[0].flatMap(([x0, x1]) => [x0, x1]), GATES[walk[0]]?.at[0] ?? west];
    assert.ok(Math.min(...xs) >= west && Math.max(...xs) < east, id);
    for (const x of xs) assert.equal(areaAt(x), AREAS[walk[0]]);
  }
});

test('the maps of a place have their sources, and those of a match the names of its sites', () => {
  const ids = SITE.flatMap(({ maps }) => maps.map(({ id }) => id));
  assert.equal(new Set(ids).size, ids.length, 'an id for two maps');
  for (const [id, { zones, drop, stroll }] of Object.entries(MAPS)) {
    for (const zone of [...zones, ...(drop?.zones ?? [])]) assert.ok(fs.existsSync(new URL(`../maps/src/${zone}.map`, import.meta.url)), `${id}: no maps/src/${zone}.map`);
    assert.ok(stroll || placeOf(id).matches[id].sites.length, `${id}: « matches » says where its sites are`);
  }
});

test('the walls of a place are those of one that has a name', () => {
  for (const { id, places, outlines = [] } of SITE) for (const [name] of outlines) assert.ok(places.some(([n]) => n === name), `${id}: ${name}`);
});
