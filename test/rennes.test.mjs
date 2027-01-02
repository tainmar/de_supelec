// Checks on the campus of Rennes: its map is up to date, one can walk through it, nothing is open on the void.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GATES, atGate, facesGate } from '../shared/campus.js';
import { MAPS } from '../shared/maps.js';
import { PLACES, RENNES, placeAt } from '../shared/places.js';
import { openMap, assertUpToDate, assertNoHole, reachable } from './map-tools.mjs';

const rennes = openMap('rennes'), walk = reachable(rennes, 24);

test('the map of Rennes is up to date with maps/src', () => assertUpToDate(rennes));

test('from the car park, one reaches every place of Rennes that has a name', () => {
  const been = new Set(walk.map(([x, y, z]) => placeAt(RENNES, x, y, z - 36)));
  assert.deepEqual(RENNES.map(([name]) => name).filter((name) => !been.has(name)), []);
});

test('the furniture leaves room to walk in: from the door, one goes around each room that is open', () => {
  for (const [name, x0, y0, x1, y1] of RENNES.filter(([name]) => /^(Salle \d|Foyer|Hall$|Amphi|Caf|Rest|Bibl)/.test(name))) {
    const there = walk.filter(([x, y, z]) => placeAt(RENNES, x, y, z - 36) === name);
    const wide = Math.max(...there.map(([x]) => x)) - Math.min(...there.map(([x]) => x)), deep = Math.max(...there.map(([, y]) => y)) - Math.min(...there.map(([, y]) => y));
    assert.ok(wide > (x1 - x0) * 0.6 && deep > (y1 - y0) * 0.6, `${name}: one walks over ${wide} x ${deep} of ${x1 - x0} x ${y1 - y0}`);
  }
});

test('the basketball hoops hang at 3.05 m, not on the floor', () => {
  const hoops = rennes.map.entities.filter((e) => e.kind === 'hoop').map((e) => e.origin.split(' ').map(Number));
  assert.equal(hoops.length, 2);
  for (const [x, y, z] of hoops) {
    const before = x - Math.sign(x + 30690) * 40, floor = rennes.world.traceLine([before, y, z + 4], [before, y, z - 400]).endpos[2]; // the gym is centred on -30690
    assert.ok(Math.abs((z - floor) / 39.37 - 3.05) < 0.05, `the rim at ${x} ${y} is ${((z - floor) / 39.37).toFixed(2)} m above the floor`);
  }
});

test('nobody falls out of Rennes, and nothing is open on the void', () => {
  assert.ok(walk.every(([, , z]) => z > -40), 'under the ground');
  assertNoHole(rennes, walk);
});

test('one leaves the site of Rennes and comes back on either side of the white wall, and not past the woods', () => {
  // the middle of each lane at the height of the wall, and the street before it, in metres on the plan
  for (const [what, x, y] of [['the exit', 112.2, -108], ['the way in', 124.6, -99.8], ['the street', 129, -119.7]]) {
    const [u, v] = [x * 40 - 30000, y * 40 - 1600];
    assert.ok(walk.some(([p, q]) => Math.hypot(p - u, q - v) < 36), what);
  }
  assert.ok(walk.every(([x, y]) => x > -35600 && x < -23780 && y > -6740 && y < 5200));
});

test('a gate leads to a campus that has one back', () => {
  for (const [map, gates] of Object.entries(GATES)) for (const gate of gates) {
    assert.ok(MAPS[map].stroll);
    assert.equal(GATES[gate.to].filter(({ to }) => to === map).length, 1, `${gate.to}: one gate back to ${map}`);
    const [x, y, z] = gate.at, a = gate.yaw * Math.PI / 180, before = (far) => [x + Math.cos(a) * far, y + Math.sin(a) * far, z + 36];
    assert.equal(atGate(gates, before(40)), gate);
    assert.ok(!atGate(gates, before(120)) && !atGate(gates, [x, y, z + 256]));
    for (const other of gates) assert.ok(other === gate || Math.hypot(other.at[0] - x, other.at[1] - y) > 180, `${map}: two gates within reach at once`);
  }
  const [gate] = GATES.rennes, { at: [x, y, z] } = gate, before = [x + 60, y, z];
  assert.ok(facesGate(gate, before, 180) && !facesGate(gate, before, 0), 'the back turned to it, somebody else may be spoken to');
  assert.ok(!atGate(undefined, [0, 0, 0]), 'no gate in a match');
});

test('Rennes is far from everything the game does at Gif', () => {
  const west = Math.min(...PLACES.map(([, x0]) => x0));
  assert.ok(RENNES.every(([, , , x1]) => x1 < west - 5000));
});
