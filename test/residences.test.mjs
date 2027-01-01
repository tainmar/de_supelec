// Checks on the match map of the halls of residence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openMap, assertUpToDate, reachable, assertNoHole, stroll, near } from './map-tools.mjs';

const res = openMap('residences');
const walk = reachable(res, 32);

test('the map is up to date with maps/src', () => assertUpToDate(res));

test('ten free spawns a side, both sites within reach of both teams, and nobody leaves the ground', () => {
  for (const team of [1, 2]) {
    assert.equal(res.world.spawns[team].length, 10);
    for (const { origin: o } of res.world.spawns[team]) {
      assert.ok(!res.world.playerTrace([o[0], o[1], o[2] + 1], [o[0], o[1], o[2] + 1], 0).startsolid, `spawn ${o}`);
      assert.ok(walk.some((p) => Math.hypot(p[0] - o[0], p[1] - o[1]) < 64), `spawn ${o} is cut off`);
    }
  }
  assert.equal(res.world.bombTargets.length, 2);
  for (const site of res.world.bombTargets) assert.ok(walk.some((p) => res.world.inBombTarget(p) === site));
  const out = walk.filter(([x, y]) => x < -10300 || x > -3230 || Math.abs(y) > 2700);
  assert.deepEqual(out.slice(0, 5), []);
});

test('no hole: whatever a player looks at is drawn', () => assertNoHole(res, walk));

// A, B and C: two twin blocks and their only door between them, on the side of the wood.
// at(u, v): along the pair from its middle, and towards the wood.
const HALLS = {
  A: (u, v, z = 98) => [-6792 + u, 1418 - v, z],
  B: (u, v, z = 98) => [-4648 - v, 698 + u, z],
  C: (u, v, z = 98) => [-5432 + u, -1606 + v, z],
};

test('halls A, B and C: one door, two halls, and from each landing two flats of five bedrooms', () => {
  for (const [name, at] of Object.entries(HALLS)) for (const s of [1, -1]) for (const t of [1, -1]) {
    const p = (x, y) => at(s * (608 - x * 0.8), t * y * 0.8); // the plan of a block: x towards the door, y towards the flat
    const landing = [at(0, 260), at(0, 160), at(0, 60), p(600, 0), p(38, 0), p(38, 140), p(60, 212)];
    for (const [room, ...way] of [
      ['bedroom 4', p(300, 214), p(300, 300)], ['bedroom 3', p(230, 214), p(300, 214), p(300, 300)],
      ['bedroom 2', p(0, 214), p(-300, 214), p(-300, 300)], ['bedroom 5', p(-60, 170), p(-150, 90), p(-230, 86), p(-420, 86), p(-520, 90)],
    ]) near(stroll(res, ...landing, ...way), 62, `${name} ${room}`);
    if (t < 0) continue;
    const up = (x, y) => at(s * (608 - x * 0.8), (name === 'A' ? -1 : 1) * y * 0.8); // all the stairs turn the same way
    near(stroll(res, at(0, 260), at(0, 60), p(600, 0), up(38, 0), up(38, 44), up(-70, 44), up(-118, 30), up(-125, -10), up(-108, -40), up(-70, -44), up(-26, -44)), 198, `${name} stairs`);
  }
});

test('halls A, B and C: with the windows whole, nobody gets in but by the door', () => {
  const inDoor = (p) => Object.values(HALLS).some((at) => { const [a, b] = [at(-60, 100), at(60, 130)]; return [0, 1].every((k) => p[k] > Math.min(a[k], b[k]) && p[k] < Math.max(a[k], b[k])); });
  const shut = { world: { spawns: res.world.spawns, playerTrace: (a, b, h) => { const t = res.world.playerTrace(a, b, h); return inDoor(t.endpos) ? { ...t, fraction: 0, startsolid: true } : t; } } };
  const inside = (w) => w.filter((q) => Object.values(HALLS).some((at) => [1, -1].some((s) => { const c = at(s * 608, 0); return Math.hypot(q[0] - c[0], q[1] - c[1]) < 380 && Math.abs(q[2] - 98) < 6; })));
  assert.ok(inside(walk).length > 500, `${inside(walk).length} places inside`);
  assert.deepEqual(inside(reachable(shut, 32)).slice(0, 5), []);
});

test('the plan of the match only names places that one sees there: the rugby pitch is on the campus alone', async () => {
  const { placeOf } = await import('../shared/maps.js'), { PLACES } = await import('../shared/places.js');
  const [from, to] = placeOf('residences').matches.residences.shows, named = PLACES.filter(([, , , x1]) => x1 >= from && x1 < to).map(([name]) => name);
  assert.ok(!named.includes('Terrain de rugby'));
  for (const name of ['Résidence A', 'Résidence B', 'Résidence C', 'Résidence I', 'Court de tennis']) assert.ok(named.includes(name), name);
});
