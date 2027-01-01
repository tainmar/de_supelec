// « La poly », the party hall between the school and the halls of residence: the way in, each of its rooms, the two stairs and
// the mezzanine; what stays shut; and nothing of it in a match.
import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openMap, stroll, near, assertNoHole } from './map-tools.mjs';
import { PLACES, placeAt } from '../shared/places.js';
import { QUESTS } from '../shared/quests.js';
import { ACTS } from '../shared/campus.js';
import { Doors } from '../shared/doors.js';

globalThis.Path2D ??= class {};
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) }); // the addresses of the page
const { Radar } = await import('../client/radar.js'), { PLACE } = await import('../client/games/relais/index.js'), { TABLE } = await import('../client/games/relais/table.js'), { ChaseCamera } = await import('../client/chase.js');

const campus = openMap('campus'), { world } = campus;
const X = -5432, Y = 3450, FLOOR = 64, UP = 200; // the middle of the building, and its two floors
const at = (x, y, feet = FLOOR) => [X + x, Y + y, feet + 37];
const PATH = [X - 24, Y - 1130, 110];

// Everywhere one can go from the path in front of it, on foot, jumping or falling: [x, y, feet], from the middle of the building.
const walk = (() => {
  const G = 16, seen = new Map(), queue = [];
  const push = (x, y, z) => {
    if (Math.abs(x - X) > 1100 || Math.abs(y - Y) > 1200) return;
    const t = world.playerTrace([x, y, z], [x, y, z - 400], 0), key = `${x},${y},${Math.round(t.endpos[2] / 8)}`;
    if (t.startsolid || t.fraction === 1 || seen.has(key)) return;
    seen.set(key, [x, y, t.endpos[2]]); queue.push([x, y, t.endpos[2]]);
  };
  push(...PATH);
  while (queue.length) {
    const [x, y, z] = queue.pop();
    for (const [dx, dy] of [[G, 0], [-G, 0], [0, G], [0, -G]]) for (const up of [0.1, 18, 44]) {
      const a = [x, y, z + up];
      if (world.playerTrace([x, y, z], a, 0).fraction < 1) break;
      if (world.playerTrace(a, [x + dx, y + dy, a[2]], 0).fraction === 1) { push(x + dx, y + dy, a[2]); break; }
    }
  }
  return [...seen.values()];
})();
const places = walk.map(([x, y, z]) => [x - X, y - Y, z - 36]);
const reached = (x, y, feet) => places.some((p) => Math.hypot(p[0] - x, p[1] - y) < 26 && Math.abs(p[2] - feet) < 8);
const under = ([x, y]) => Math.abs(x) + Math.abs(y) < 832 || Math.max(Math.abs(x), Math.abs(y)) < 600; // under one of its two roofs

const HALL = at(-172, -360), LEFT = at(-170, -90);

test('from the path through the entrance hall to the big room, on both sides of the cabin', () => {
  near(stroll(campus, PATH, at(-50, -640), HALL, LEFT, at(0, 420)), FLOOR);
  near(stroll(campus, PATH, at(68, -640), at(172, -360), at(172, -230), at(160, -90), at(0, 420)), FLOOR);
});

test('up one stair, along the mezzanine and down the other, and back', () => {
  const floor = [at(0, 400), at(-240, 400)], foot = at(-290, 460), top = at(-585, 160, UP), left = [at(-300, -110, UP), at(-150, -230, UP)], right = [at(150, -230, UP), at(280, -220, UP), at(352, -147, UP), at(427, -57, UP)]; // behind the decks
  const way = [...floor, foot, top, ...left, ...right, at(585, 160, UP), at(290, 460), at(240, 400), floor[0]];
  near(stroll(campus, ...way.slice(0, 4)), UP);
  near(stroll(campus, ...way), FLOOR);
  near(stroll(campus, ...way.toReversed()), FLOOR);
});

test('through every door: the coopé, its back room, the toilets, and the five rooms upstairs', () => {
  for (const [name, x, y, feet] of [
    ['the coopé', -400, -260, FLOOR], ['its far end', -700, 40, FLOOR], ['behind the bar', -330, -410, FLOOR], ['the barrels', -340, -530, FLOOR],
    ['the toilets', 400, -450, FLOOR], ['their far end', 660, 60, FLOOR], ['the tip of the big room', 0, 720, FLOOR], ['the recess by the toilets', 540, 110, FLOOR],
    ['the storage of the projector', -620, -60, UP], ['the radio', -300, -330, UP], ['the stu', 0, -580, UP], ['the storage of the sound', 260, -380, UP], ['the tables and chairs', 620, -30, UP],
  ]) assert.ok(reached(x, y, feet), name);
  assert.ok(reached(-690, -400, 61), 'outside, by the door of the coopé');
});

test('the cabin and the cupboard under the stairs stay shut', () => {
  assert.ok(!places.some(([x, y, z]) => Math.abs(x) < 110 && y > -294 && y < -180 && z < 150), 'nobody in the cabin');
  assert.ok(!places.some(([x, y, z]) => { const u = y - Math.abs(x), v = y + Math.abs(x); return u > -350 && u < 60 && v > 690 && v < 810 && z < 66; }), 'nobody under the stairs');
});

test('nobody drops between two objects where one can only jump out', () => {
  const ways = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4) * 40, Math.sin(k * Math.PI / 4) * 40]), traps = [];
  for (const feet of [FLOOR, UP]) for (let x = -830; x <= 830; x += 4) for (let y = -830; y <= 830; y += 4) {
    const p = at(x, y, feet), cabin = Math.abs(x) < 110 && y > -294 && y < -180;
    if (cabin || !under([x, y]) || world.playerTrace(p, p, 0).startsolid) continue;
    const free = (up) => { // to step aside from there, once lifted that much
      const a = [p[0], p[1], p[2] + up], lift = world.playerTrace(p, a, 0);
      return !lift.startsolid && lift.fraction === 1 && ways.some(([dx, dy]) => world.playerTrace(a, [a[0] + dx, a[1] + dy, a[2]], 0).fraction === 1);
    };
    if (!free(1) && !free(17) && (free(40) || free(60))) traps.push([x, y, feet]); // walking does not get one out, but one came from above
  }
  assert.deepEqual(traps.slice(0, 5), []);
});

test('nobody on its roofs, on air over the big room, or on a railing', () => {
  assert.deepEqual(places.filter((p) => p[2] > 300 && under(p)).slice(0, 5), [], 'on the high roof');
  assert.deepEqual(places.filter((p) => p[2] > 150 && under(p) && Math.abs(p[0]) + Math.abs(p[1]) > 850).slice(0, 5), [], 'on the low one');
  assert.deepEqual(places.filter(([x, y, z]) => z > 150 && Math.abs(x) - y < 340 && Math.abs(x) + y < 650 && y > -160).slice(0, 5), [], 'at the height of the mezzanine, over the room');
});

test('beside the stage one stands on the loudspeaker or on the flight case, not on air above them', () => {
  const pocket = places.filter(([x, y]) => x > 160 && x < 270 && y > 495 && y < 575);
  assert.ok(pocket.some((p) => p[2] > 120), 'one climbs there from the stage');
  assert.deepEqual(pocket.filter((p) => p[2] > 131).map((p) => p.map(Math.round).join(' ')), []);
});

test('two people pass each other in the doors, on the stairs and along the mezzanine', () => {
  const wide = (from, [dx, dy], reach = 200) => { // the free width across a way
    const l = Math.hypot(dx, dy), end = (s) => world.playerTrace(from, [from[0] + (dx / l) * reach * s, from[1] + (dy / l) * reach * s, from[2]], 0).fraction * reach;
    assert.ok(!world.playerTrace(from, from, 0).startsolid, `${from}: nobody fits`);
    return end(1) + end(-1) + 32 * (dx && dy ? Math.SQRT2 : 1); // a body is a square that does not turn
  };
  const E = [1, 0], N = [0, 1], A = [1, 1], B = [1, -1];
  const narrow = [
    ['the left way in', at(-170, -175), E], ['the right way in', at(170, -300), E], ['beside the cabin', at(-170, -240), E],
    ['the way to the barrels', at(-377, -463), E], ['behind the bar', at(-330, -410), N],
    ['the left stairs', at(-460, 300, 148), B], ['the right stairs', at(460, 300, 148), A],
    ['by the left column', at(-460, 10, UP), A], ['by the right column', at(460, 10, UP), B],
    ['between the left corner of the railing and the column', at(-215, -210, UP), N], ['the same on the right', at(215, -210, UP), N],
  ].map(([name, from, across]) => [name, Math.round(wide(from, across))]).filter((w) => w[1] < 90);
  assert.deepEqual(narrow, []);
});

test('one walks straight through each door, and a door at an angle shuts again in front of whoever stands by it, not on somebody', () => {
  const doors = new Doors(world), all = [...doors.all.values()].filter((d) => d.name.startsWith('poly_'));
  assert.deepEqual([all.length, all.filter((d) => d.slant).length], [12, 6]);
  for (const door of all) {
    const [a, b] = door.leaves.map((l) => l.pivot), long = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (a[1] - b[1]) / long, ny = (b[0] - a[0]) / long;
    const spot = (d) => [(door.min[0] + door.max[0]) / 2 + nx * d, (door.min[1] + door.max[1]) / 2 + ny * d, door.min[2] + 37];
    const now = 10000, stand = (o) => ({ alive: true, sim: { origin: o, usehull: 0 } }), view = (from, to) => { const [x, y, z] = to.map((v, k) => v - from[k] - (k === 2 ? 28 : 0)); return { pitch: -Math.atan2(z, Math.hypot(x, y)) * 180 / Math.PI, yaw: Math.atan2(y, x) * 180 / Math.PI }; };
    for (const side of [-45, 45]) {
      const from = spot(side), middle = spot(0); middle[2] += 20;
      doors.state = {}; doors.move(now);
      assert.ok(doors.use({ origin: from, viewOfs: 28 }, view(from, middle), now, new Map([[1, stand(from)]])), `${door.name} does not open`);
      doors.move(now + 1000);
      assert.equal(world.playerTrace(from, spot(-side), 0).fraction, 1, `${door.name}: something stands in the way`);
    }
    const leaf = door.leaves[0], open = [0, 1, 2].map((k) => (leaf.mins[k] + leaf.maxs[k]) / 2); // on one side of the wall: whoever stands there reaches it
    const from = spot(45 * Math.sign(nx * (open[0] - spot(0)[0]) + ny * (open[1] - spot(0)[1]))), st = { origin: from, viewOfs: 28 };
    assert.ok(!doors.use(st, view(from, open), now + 2000, new Map([[1, stand(from)], [2, stand(spot(0))]])), `${door.name} shut on somebody`);
    assert.ok(doors.use(st, view(from, open), now + 3000, new Map([[1, stand(from)]])), `${door.name} does not shut`);
  }
  doors.state = {}; for (const { leaves } of doors.all.values()) for (const leaf of leaves) world.turn(leaf, Number(leaf.keys.distance)); // as openMap leaves them
});

test('an open door is shut from either side: its leaves, folded on one of them, are seen and reached through the doorway from the other', () => {
  const doors = new Doors(world), out = [];
  let sides = 0;
  for (const door of doors.all.values()) {
    if (door.leaves.some((l) => Math.abs(l.keys.distance) !== 90)) continue; // flat against the wall: hidden from the other side
    const middle = ({ mins, maxs }) => mins.map((v, k) => (v + maxs[k]) / 2), shut = door.leaves.map((l) => middle(l.shut));
    const [px, py] = door.leaves[0].pivot, long = Math.hypot(shut[0][0] - px, shut[0][1] - py), nx = (py - shut[0][1]) / long, ny = (shut[0][0] - px) / long;
    const way = [0, 1, 2].map((k) => shut.reduce((sum, v) => sum + v[k], 0) / shut.length);
    doors.state = { [door.name]: { open: true, at: 0 } }; doors.move(5000);
    for (const side of [-55, 55]) {
      const st = { origin: [way[0] + nx * side, way[1] + ny * side, door.min[2] + 37], viewOfs: 28 };
      const offered = door.leaves.some((leaf) => { const m = middle(leaf); return doors.action(st, { pitch: 5, yaw: Math.atan2(m[1] - st.origin[1], m[0] - st.origin[0]) * 180 / Math.PI }, 9000) === 'close'; });
      sides++;
      if (!offered) out.push(`${door.name} from ${side}`);
    }
  }
  doors.state = {}; for (const { leaves } of doors.all.values()) for (const leaf of leaves) world.turn(leaf, Number(leaf.keys.distance)); // as openMap leaves them
  assert.ok(sides > 50, `${sides} sides`);
  assert.deepEqual(out, []);
});

test('the middle of the coopé is free, but for the table with three people on each side', () => {
  for (let a = 0; a < 16; a++) for (const r of [50, 75, 100]) {
    const x = -410 + Math.cos(a * Math.PI / 8) * r, y = -185 + Math.sin(a * Math.PI / 8) * r;
    if (Math.abs(x + 410) < TABLE.long / 2 + 16 && Math.abs(y + 185) < TABLE.deep / 2 + 16) continue; // against the table
    assert.ok(!world.playerTrace(at(x, y), at(x, y), 0).startsolid, `something stands at ${Math.round(x)} ${Math.round(y)}`);
  }
});

test('whatever one looks at is drawn, from inside and from the lawns around', () => {
  assertNoHole(campus, walk.filter((_, i) => under(places[i])), 40000);
  assertNoHole(campus, walk.filter((_, i) => !under(places[i])), 40000);
});

test('what stands upstairs is drawn from everywhere inside, and not from the lawns, even under the corner that overhangs the door', () => {
  const props = campus.map.entities.filter((e) => e.classname === 'env_prop' && e.seenfrom), rooms = props[0].seenfrom.split(',').map((b) => b.trim().split(' ').map(Number));
  assert.ok(props.length > 50 && props.every((e) => Number(e.origin.split(' ')[2]) === UP && e.seenfrom === props[0].seenfrom));
  const drawn = ([x, y, z]) => rooms.some((b) => x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]);
  walk.forEach((p, i) => {
    const [x, y, feet] = places[i], inside = feet > UP - 8 || (feet > FLOOR - 1 && under(places[i]) && y > -598), eyes = [28, 46, 64, 92].map((up) => drawn([p[0], p[1], p[2] + up - 36]));
    if (inside) assert.ok(eyes.every(Boolean), `hidden from ${Math.round(x)} ${Math.round(y)} ${Math.round(feet)}`);
    else if (y < -602 || Math.abs(x) > 832) assert.ok(!eyes.some(Boolean), `drawn from ${Math.round(x)} ${Math.round(y)} ${Math.round(feet)}`);
  });
});

test('each place has its name, and the storage rooms have none of their own', () => {
  for (const [name, x, y, feet] of [
    ['La poly', 0, -450, FLOOR], ['La poly', 0, 300, FLOOR], ['La poly', -300, -110, UP], ['La poly', 500, 60, FLOOR], ['La poly', -560, 130, UP],
    ['La coopé', -400, -200, FLOOR], ['La coopé', -340, -530, FLOOR], ['La coopé', -760, 0, FLOOR], ['Toilettes', 400, -450, FLOOR], ['Toilettes', 640, 120, FLOOR],
    ['Le stu', 0, -640, UP], ['Le stu', -200, -580, UP], ['La radio', -300, -330, UP], ['La poly', -620, -60, UP], ['La poly', 330, -330, UP],
    [undefined, 0, -900, 61],
  ]) assert.equal(placeAt(PLACES, X + x, Y + y, feet), name, `at ${x} ${y} ${feet}`);
});

test('in a match it is a white box, shut, and the plan does not name it', () => {
  const match = openMap('residences'), names = new Set(['La poly', 'La coopé', 'Toilettes', 'Le stu', 'La radio']);
  assert.ok(match.world.playerTrace(at(0, -900), at(0, -500), 0).fraction < 1, 'its front is a wall');
  assert.ok(!match.map.entities.some((e) => e.classname === 'env_prop' && Math.hypot(e.origin.split(' ')[0] - X, e.origin.split(' ')[1] - Y) < 850), 'nothing of its furniture');
  for (const id of ['ecole', 'residences', 'campus']) {
    const radar = new Radar(null, null, null, 4);
    radar.setMap(id === 'campus' ? campus.map : match.map, [], id);
    assert.equal(radar.places.filter(([name]) => names.has(name)).length, id === 'campus' ? 5 : 0, id);
  }
});

test('the quest of the « Trophée Ricard » says where its table is', () => {
  const { where, at } = QUESTS.find((q) => q.id === 'relais');
  assert.deepEqual([where, at], [placeAt(PLACES, ...PLACE.at), [placeAt(PLACES, ...PLACE.at)]]);
});

test('the table of the « Trophée Ricard » is as solid as it looks: one walks around it, or jumps on it', () => {
  const [x, y, floor] = PLACE.at, z = floor + 37, side = 16, stopped = (from, to) => world.playerTrace(from, to, 0).endpos;
  assert.equal(PLACE.yaw % 180, 0, 'along x');
  for (const way of [-1, 1]) {
    const across = stopped([x, y + way * 60, z], [x, y - way * 60, z])[1], along = stopped([x + way * 100, y, z], [x - way * 100, y, z])[0];
    assert.ok(Math.abs(Math.abs(across - y) - TABLE.deep / 2 - side) < 1, `one stops at its long side: ${across}`);
    assert.ok(Math.abs(Math.abs(along - x) - TABLE.long / 2 - side) < 1, `and at its short side: ${along}`);
  }
  assert.ok(Math.abs(stopped([x, y, z + 40], [x, y, z])[2] - 36 - floor - TABLE.high) < 1, 'and on top');
});

// The knight hides in the reserve behind the bar of the coopé, beside the racks and the crates: one finds him by going round the bar.
test('the knight of the reserve is found by whoever goes behind the bar, and seen by nobody in front of it', async () => {
  const fs = await import('node:fs'), { TALK_REACH } = await import('../shared/campus.js');
  const cast = JSON.parse(fs.readFileSync(new URL('../crates/server/data/characters.json', import.meta.url)));
  const [x, y, feet] = cast.find((c) => c.costume === 'knight').at, chest = [x, y, feet + 46];
  assert.equal(placeAt(PLACES, x, y, feet), 'La coopé');
  const stands = (px, py) => { const t = world.playerTrace([px, py, FLOOR + 60], [px, py, FLOOR - 40], 0); return !t.startsolid && t.fraction < 1 && Math.abs(t.endpos[2] - 36 - FLOOR) < 6; };
  assert.ok(stands(x, y), 'on the floor, in no keg and no crate');
  // round the west end of the bar, through the opening under the shelf of glasses, and back: the way is as wide as a visitor at least
  const way = [[-5880, 3200], [-5910, 3050], [-5800, 3050], [-5800, 2990], [-5800, 2930], [-5745, 2920]].map(([px, py]) => [px, py, FLOOR + 37]);
  near(stroll(campus, ...way), FLOOR);
  near(stroll(campus, ...way.toReversed()), FLOOR);
  const end = way.at(-1);
  assert.ok(Math.hypot(end[0] - x, end[1] - y) < TALK_REACH && world.traceLine([end[0], end[1], FLOOR + 64], chest).fraction > 0.999, 'seen and within reach once inside');
  // The picture of whoever stands in front of the bar or comes in by the door is taken from behind them, which sees round corners
  // that they do not. Nothing of him is in it, whichever way they look: the two high piles of crates hide what the wall does not.
  // They are furniture, which no line of sight of the map stops at.
  const piles = campus.map.entities.filter((e) => e.kind === 'bottlecrate' && /^7 /.test(e.look)).map((e) => e.origin.split(' ').map(Number));
  assert.equal(piles.length, 2);
  const [low, high] = [[-6, -8, 0], [6, 8, 11.4 * 6 + 11]].map((by, k) => by.map((v, i) => Math[k ? 'max' : 'min'](...piles.map((o) => o[i] + v))));
  const clear = (from, to) => {
    let enter = 0, leave = 1;
    for (let i = 0; i < 3; i++) { const t = [low[i], high[i]].map((v) => (v - from[i]) / (to[i] - from[i])).sort((m, n) => m - n); enter = Math.max(enter, t[0]); leave = Math.min(leave, t[1]); }
    return enter > leave && world.traceLine(from, to).fraction > 0.999;
  };
  let floor = 0;
  for (let px = -5940; px <= -5650; px += 15) for (let py = 3110; py <= 3400; py += 15) {
    if (!stands(px, py)) continue;
    floor++;
    for (let yaw = 0; yaw < 360; yaw += 15) {
      const eye = new ChaseCamera().place(world, [px, py, FLOOR + 64], 0, yaw, 1 / 60), dx = x - eye[0], dy = y - eye[1], d = Math.hypot(dx, dy);
      if (Math.cos(Math.atan2(dy, dx) - yaw * Math.PI / 180) < 0.6) continue; // out of the picture
      for (const h of [12, 46, 70]) for (const side of [-15, 0, 15]) assert.ok(!clear(eye, [x - (side * dy) / d, y + (side * dx) / d, feet + h]), `seen from ${px} ${py}, looking to ${yaw}`);
    }
  }
  assert.ok(floor > 150, `${floor} places for a customer`);
});

test('the regulars are spoken to from around them, over the bar too, and not from the other side of a wall', async () => {
  const { hears } = await import('../client/people.js'), cast = JSON.parse(fs.readFileSync(new URL('../crates/server/data/characters.json', import.meta.url)));
  const idle = { act: ACTS.indexOf('idle') }, origin = (px, py, feet) => world.playerTrace([px, py, feet + 50], [px, py, feet - 20], 0);
  for (const { name, at: [x, y, z, yaw] } of cast) {
    let heard = 0;
    for (const far of [45, 60, 75, 90]) for (let turn = 0; turn < 360; turn += 20) {
      const a = (yaw + turn) * Math.PI / 180, t = origin(x + Math.cos(a) * far, y + Math.sin(a) * far, z);
      if (!t.startsolid && Math.abs(t.endpos[2] - 36 - z) < 12 && hears(world, t.endpos, { ...idle, pos: [x, y, z] })) heard++;
    }
    assert.ok(heard >= 8, `${name} is heard from ${heard} places`);
  }
  const knight = { ...idle, pos: cast.find((c) => c.costume === 'knight').at };
  let outside = 0;
  for (let px = -5860; px <= -5600; px += 10) for (const py of [2790, 2810, 2830]) { const t = origin(px, py, 62); if (!t.startsolid) { outside++; assert.ok(!hears(world, t.endpos, knight), `through the wall from ${px} ${py}`); } }
  assert.ok(outside > 20);
});

test('no door swings through somebody who always stands at the same place', () => {
  const cast = JSON.parse(fs.readFileSync(new URL('../crates/server/data/characters.json', import.meta.url))), leaves = [...new Doors(world).all.values()].flatMap((d) => d.leaves);
  for (const { name, at: [x, y, z] } of cast) for (const { pivot, mins, maxs } of leaves) {
    if (Math.abs(mins[2] - z) > 60) continue;
    const long = Math.hypot(maxs[0] - mins[0], maxs[1] - mins[1]), away = Math.hypot(x - pivot[0], y - pivot[1]);
    assert.ok(away > long + 16, `${name} stands ${Math.round(away)} from the hinge of a leaf of ${Math.round(long)}`);
  }
});
