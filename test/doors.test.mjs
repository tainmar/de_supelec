// The swing doors of the school: they open on the campus walk, and stay as they are in a match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openMap } from './map-tools.mjs';
import { Room } from '../server/room.js';
import { Campus } from '../server/campus.js';
import { BTN } from '../shared/constants.js';

const { map } = openMap('campus');
const socket = () => ({ readyState: 1, bufferedAmount: 0, send() {} });
const steps = (room, n) => { for (let i = 0; i < n; i++) room.step(); };

function aimAt(from, to) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const yaw = ((Math.atan2(d[1], d[0]) * 180) / Math.PI + 360) % 360;
  const pitch = (-Math.atan2(d[2], Math.hypot(d[0], d[1])) * 180) / Math.PI;
  return { yaw, pitch };
}

// Two players on the campus, and nobody else to open doors.
function campus() {
  const room = new Campus('TEST', map, { mapId: 'campus' });
  room.people.all.length = 0;
  return { room, a: room.addPlayer(socket(), 'Alice'), b: room.addPlayer(socket(), 'Bob') };
}

let seqs = new Map();
function cmd(room, p, { buttons = 0, pitch = 0, yaw = 0, slot = 0, rt = null } = {}) {
  const s = (seqs.get(p) || 0) + 1;
  seqs.set(p, s);
  p.credit = 48;
  room.handleCmds(p, [[s, pitch, yaw, buttons, slot, rt ?? room.time]]);
}

test('a match has none: its routes do not depend on a door', () => {
  assert.equal(new Room('TEST', openMap('ecole').map).doors.all.size, 0);
});

test('every one starts shut, opens with USE from both sides for everybody, and shuts again', () => {
  const { room, a, b } = campus();
  assert.equal(room.doors.all.size, 14);
  b.sim.origin = [0, 0, 5000];
  const use = (p, yaw) => { cmd(room, p); cmd(room, p, { buttons: BTN.USE, yaw }); steps(room, 40); };
  for (const { name, min, max } of room.doors.all.values()) {
    const thin = max[0] - min[0] < max[1] - min[1] ? 0 : 1, mid = min.map((v, i) => (v + max[i]) / 2);
    // facing the middle of a leaf, on each side
    const spot = (d) => { const o = [mid[0], mid[1], min[2] + 37]; o[thin] += d; o[1 - thin] = min[1 - thin] + 24; return o; };
    const crossed = () => room.world.playerTrace(spot(-45), spot(45), 0).fraction === 1;
    const seen = () => { const [p, q] = [spot(-45), spot(45)]; p[1 - thin] = q[1 - thin] = mid[1 - thin] + 1; return room.world.traceLine(p, q).fraction === 1; };
    for (const d of [-45, 45]) {
      const yaw = (thin ? 90 : 0) + (d > 0 ? 180 : 0);
      a.sim.origin = spot(d); a.sim.velocity = [0, 0, 0];
      assert.ok(!crossed() && !seen(), `${name} is shut`);
      use(a, yaw + 180);
      assert.ok(!crossed(), `${name}: looking away`);
      use(a, yaw);
      assert.ok(crossed() && seen(), `${name} opens from ${d}`);
      const snap = room.doors.state[name];
      assert.equal(snap.open, true);
      room.doors.state = {}; steps(room, 1);
    }
  }
});

test('the open leaf shuts the door, not on somebody; nobody is held by a leaf; bullets stop on it', () => {
  const { room, a, b } = campus();
  const { world, doors } = room, leaf = doors.all.get('amphi_4').leaves[0];
  const south = [-455, -1420, 274], north = [-455, -1330, 274], inside = [-455, -1370, 274];
  const use = (p, view) => { cmd(room, p); cmd(room, p, { buttons: BTN.USE, ...view }); };
  const blocked = () => world.playerTrace(south, north, 0).fraction < 1;
  a.sim.origin = south.slice(); b.sim.origin = [0, 0, 5000];
  assert.equal(world.traceLine(south, north).ent, 100000 + leaf.index);
  use(a, { yaw: 90 });
  use(a, { yaw: 90 }); // pressed again while it swings
  steps(room, 40);
  assert.ok(!blocked());
  assert.equal(world.traceLine([-440, -1340, 290], [-420, -1340, 290]).ent, 100000 + leaf.index, 'the leaf stands along the wall');
  a.sim.origin = north.slice();
  const view = aimAt([north[0], north[1], north[2] + 17], [-429, -1345, 290]);
  b.sim.origin = inside.slice();
  use(a, view); steps(room, 40);
  assert.ok(!blocked(), 'somebody stands in the doorway');
  b.sim.origin = [0, 0, 5000];
  use(a, view); steps(room, 10);
  b.sim.origin = inside.slice(); // steps in while it shuts
  steps(room, 40);
  assert.ok(!blocked(), 'it opened again');
  b.sim.origin = [0, 0, 5000];
  use(a, view); steps(room, 40);
  assert.ok(blocked());
  assert.equal(world.playerTrace(inside, north, 0).fraction, 1, 'whoever is in the leaf walks out');
});
