// The disorder of the furniture: natural, the same for everybody, and never in the way or in a wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openMap } from './map-tools.mjs';
import { readSources } from '../tools/map/compile.mjs';
import { readMap } from '../tools/map/mapfile.mjs';
import { MAPS } from '../shared/maps.js';
import { settle, LOOSE, ROWS, corners, overlap } from '../tools/map/settle.mjs';

const { map, world } = openMap('campus');
const placed = readSources('campus').flatMap(({ file, text }) => readMap(text, file)).filter((e) => e.keys.classname === 'env_prop' && !MAPS.campus.drop.groups.includes(e.keys._tb_name)).map((e) => e.keys);
const yawOf = (keys) => Number((keys.angles ?? '0 0 0').split(' ')[1] ?? 0), at = (keys) => keys.origin.split(' ').map(Number);
const apart = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

test('the mess is the same each time, and what must stay where it is does', () => {
  const chair = { classname: 'env_prop', kind: 'seat', origin: '100 200 18', angles: '0 90 0' };
  assert.deepEqual(settle({ ...chair }), settle({ ...chair }));
  assert.notDeepEqual(settle({ ...chair }), chair);
  assert.notEqual(apart(yawOf(settle({ ...chair })), 90), apart(yawOf(settle({ ...chair, origin: '130 200 18' })), 90), 'two neighbours differ');
  assert.deepEqual(settle({ ...chair, still: '1' }), { ...chair, still: '1' });
  assert.deepEqual(settle({ ...chair, kind: 'radiator' }), { ...chair, kind: 'radiator' });
});

test('things move by little: whoever sits, leans or walks there still can', () => {
  for (const keys of placed) {
    const rule = LOOSE[keys.kind];
    if (!rule) continue;
    const now = settle({ ...keys }), [x, y, z] = at(keys), [i, j, k] = at(now), moved = Math.hypot(i - x, j - y);
    const most = Math.hypot(rule.slide ?? 0, (rule.out ?? 0) + (rule.width ?? 0) * Math.sin((rule.turn ?? 0) * Math.PI / 180));
    assert.ok(moved <= most + 0.02, `${keys.kind} at ${keys.origin} moves by ${moved.toFixed(1)}`);
    assert.equal(k, z, `${keys.kind} at ${keys.origin} leaves the floor`);
    if (!rule.round) assert.ok(apart(yawOf(now), yawOf(keys)) <= (rule.turn ?? 0) * (rule.wild ? 3 : 1) + 0.02, `${keys.kind} at ${keys.origin} turns too far`);
  }
});

test('nothing is pushed through a wall', () => {
  const through = placed.filter((keys) => {
    const a = at(keys), b = at(settle({ ...keys })), up = 6 + Number(keys.height ?? 0);
    a[2] += up; b[2] += up;
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.01) return false;
    const t = world.traceLine(a, b);
    return !t.startsolid && t.fraction < 1;
  });
  assert.deepEqual(through.map((k) => `${k.kind} at ${k.origin}`), []);
});

test('rooms do not look drawn with a ruler', () => {
  const props = map.entities.filter((e) => e.classname === 'env_prop'), straight = (e, by) => { const off = yawOf(e) % 90; return Math.min(off, 90 - off) < by; };
  // a row of tables is hardly turned, but no two are quite in line; a chair is where somebody left it
  for (const [kind, by, most] of [['seat', 0.5, 0.1], ['chair', 0.5, 0.1], ['bin', 0.5, 0.05], ['plant', 0.5, 0.05], ['lecture', 0.01, 0.03], ['canteen', 0.01, 0.03]]) {
    const all = props.filter((e) => e.kind === kind), ruled = all.filter((e) => straight(e, by));
    assert.ok(all.length && ruled.length <= all.length * most, `${kind}: ${ruled.length} of ${all.length} at right angles`);
  }
});

test('in a row of tables, no two neighbours line up again', () => {
  const props = map.entities.filter((e) => e.classname === 'env_prop'), seeds = new Map(map.entities.map((e, i) => [e, i % 4])); // DRAWS of client/objects/index.js
  // the nearest table of the same kind, and how far their angles are
  const neighbour = (all, e) => {
    const [x, y, z] = at(e), [, o] = all.filter((t) => t !== e).map((t) => [Math.hypot(at(t)[0] - x, at(t)[1] - y, at(t)[2] - z), t]).sort((a, b) => a[0] - b[0])[0];
    return [o, apart(yawOf(e), yawOf(o)) % 180];
  };
  const lecture = props.filter((e) => e.kind === 'lecture'), canteen = props.filter((e) => e.kind === 'canteen');
  const alike = lecture.filter((e) => neighbour(lecture, e)[1] < 0.3);
  assert.ok(lecture.length > 100 && alike.length < 20, `${alike.length} of ${lecture.length} tables of the lecture theatres at the angle of their neighbour`);
  for (const e of canteen) {
    const [o, by] = neighbour(canteen, e), same = (e.look ?? 'servie') === (o.look ?? 'servie') && seeds.get(e) === seeds.get(o);
    assert.ok(by >= 0.3 || !same, `two tables of the restaurant alike at ${e.origin} and ${o.origin}`);
  }
});

test('the tables drawn again stay within their rule, out of the walls and out of each other', () => {
  const props = map.entities.filter((e) => e.classname === 'env_prop');
  assert.deepEqual(props.map((e) => e.kind), placed.map((k) => k.kind), 'the map has the props of its sources, in order');
  const rows = props.map((now, i) => [placed[i], now]).filter(([keys]) => ROWS.has(keys.kind));
  for (const [keys, now] of rows) {
    const rule = LOOSE[keys.kind], [x, y, z] = at(keys), [i, j, k] = at(now), turned = apart(yawOf(now), yawOf(keys));
    assert.ok(Math.hypot(i - x, j - y) <= rule.slide + 0.02 && k === z, `${keys.kind} at ${keys.origin} moves to ${now.origin}`);
    assert.ok(turned <= rule.turn + 0.02 && turned >= rule.least - 0.02, `${keys.kind} at ${keys.origin} turns by ${turned.toFixed(2)}`);
    const t = world.traceLine([x, y, z + 6], [i, j, z + 6]);
    assert.ok(t.startsolid || t.fraction === 1, `${keys.kind} at ${keys.origin} goes through a wall`);
  }
  const tables = rows.map(([, now]) => now);
  for (let a = 0; a < tables.length; a++) for (let b = a + 1; b < tables.length; b++) {
    const by = overlap(corners(tables[a]), corners(tables[b]));
    assert.ok(by <= 0.05, `the tables at ${tables[a].origin} and ${tables[b].origin} go ${by.toFixed(2)} into each other`);
  }
});
