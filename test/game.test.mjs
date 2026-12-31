// The rules the browser predicts with, and what it draws. The server has its own copy in Rust, tested in crates/; the test
// crates/sim/tests/parity.rs holds the two together.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMap, FACE_INTS } from '../shared/mapdata.js';
import { World } from '../shared/collision.js';
import { BTN, TICK_DT, WEAPONS } from '../shared/constants.js';
import { currentSpread, newSimState, simulateCmd, cloneSimState, giveWeapon, deploy, packSimState, unpackSimState, eyePosition, shieldActive } from '../shared/sim.js';
import { StepSmoother, LandingDip } from '../client/feel.js';
import { newPlayerState, playerMove, moveFromButtons } from '../shared/pmove.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const map = parseMap(fs.readFileSync(path.join(ROOT, 'maps', 'de_supelec.dsm')));

// A player standing at the T spawn with a drawn pistol.
function standing(pistol = 'glock') {
  const world = new World(map), s = newSimState();
  s.origin = [...world.spawns[1][0].origin];
  s.time = 10;
  giveWeapon(s, 'knife'); giveWeapon(s, pistol);
  deploy(s, pistol);
  return { world, s };
}

// The same with this weapon, ready to fire, driven by commands.
function simAt(weapon, { world, s } = standing()) {
  giveWeapon(s, weapon); deploy(s, weapon);
  const ctx = { world, boxes: [], frozen: false, seed: 1234, inBombTarget: null, bomb: null };
  let seq = 0;
  const run = (buttons, n = 1) => {
    const evs = [];
    for (let i = 0; i < n; i++) evs.push(...simulateCmd(s, { seq: ++seq, buttons, pitch: 0, yaw: 90, slot: 0 }, ctx));
    return evs;
  };
  run(0, 80); // finish deploying
  return { s, run, ctx };
}
const fires = (evs) => evs.filter((e) => e.type === 'fire');

test('the compiled map loads and every face has its light', () => {
  const I = map.faceInts;
  assert.ok(I.length / FACE_INTS > 5000);
  let end = 0;
  for (let i = 0; i < I.length; i += FACE_INTS) {
    if (I[i + 3] < 0) { assert.equal(map.textures[I[i + 2]].name.toLowerCase(), 'sky'); continue; }
    assert.equal(I[i + 3], end);
    end += I[i + 4] * I[i + 5] * 3;
  }
  assert.equal(end, map.lighting.length);
});

test('every spawn point drops onto solid ground and is not stuck', () => {
  const w = new World(map);
  for (const team of [1, 2]) {
    assert.ok(w.spawns[team].length >= 5);
    for (const sp of w.spawns[team]) {
      const ps = newPlayerState();
      ps.origin = [sp.origin[0], sp.origin[1], sp.origin[2] + 1];
      for (let i = 0; i < 100; i++) playerMove(ps, { buttons: 0, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, w, { maxspeed: 250 });
      assert.notEqual(ps.onground, -1, `spawn ${sp.origin} lands`);
      assert.equal(w.playerTrace(ps.origin, ps.origin, 0).startsolid, false);
    }
  }
  assert.equal(w.bombTargets.length, 2);
});

test('movement: walls block, max speed is respected, ducking lowers the hull', () => {
  const w = new World(map);
  const sp = w.spawns[2][0];
  const ps = newPlayerState();
  ps.origin = [...sp.origin];
  let maxSpeed = 0;
  for (let i = 0; i < 64 * 20; i++) {
    const b = BTN.FORWARD;
    const m = moveFromButtons(b, 250);
    playerMove(ps, { buttons: b, ...m, pitch: 0, yaw: (i * 0.7) % 360 }, w, { maxspeed: 250 });
    if (ps.onground !== -1) maxSpeed = Math.max(maxSpeed, Math.hypot(ps.velocity[0], ps.velocity[1]));
    // never inside solid
    assert.equal(w.playerTrace(ps.origin, ps.origin, ps.usehull).startsolid, false);
  }
  assert.ok(maxSpeed > 240 && maxSpeed < 275, 'ground speed ~250, got ' + maxSpeed);
  const z = ps.origin[2];
  for (let i = 0; i < 40; i++) playerMove(ps, { buttons: BTN.DUCK, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, w, { maxspeed: 250 });
  assert.equal(ps.usehull, 1);
  assert.ok(Math.abs(ps.origin[2] - (z - 18)) < 0.5, 'origin lowered by 18 when ducked');
  for (let i = 0; i < 10; i++) playerMove(ps, { buttons: 0, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, w, { maxspeed: 250 });
  assert.equal(ps.usehull, 0);
});

test('drifting slowly against a wall never slips into it', () => {
  const w = new World(map);
  const from = w.spawns[1][0].origin;
  let tried = 0;
  for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const wall = w.playerTrace(from, [from[0] + dir[0] * 4000, from[1] + dir[1] * 4000, from[2]], 0);
    if (wall.startsolid || Math.abs(wall.normal[0] * dir[0] + wall.normal[1] * dir[1]) < 0.99) continue;
    // closer to the wall than the tolerance, moving by less than that per tick
    for (const gap of [0.001, 0.01, 0.02]) {
      tried++;
      const o = wall.endpos.map((v, k) => v + (dir[k] ?? 0) * (0.03125 - gap));
      const tr = w.playerTrace(o, [o[0] + dir[0] * gap * 1.5, o[1] + dir[1] * gap * 1.5, o[2]], 0);
      assert.ok(!tr.startsolid, 'starts outside');
      assert.equal(tr.fraction, 0, `stopped by the wall at ${gap}`);
    }
  }
  assert.ok(tried >= 3);
});

test('jumping reaches ~45 units and lands', () => {
  const w = new World(map);
  const sp = w.spawns[1][0];
  const ps = newPlayerState();
  ps.origin = [...sp.origin];
  for (let i = 0; i < 64; i++) playerMove(ps, { buttons: 0, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, w, { maxspeed: 250 });
  const z0 = ps.origin[2];
  let zmax = z0;
  for (let i = 0; i < 64; i++) {
    playerMove(ps, { buttons: i < 2 ? BTN.JUMP : 0, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, w, { maxspeed: 250 });
    zmax = Math.max(zmax, ps.origin[2]);
  }
  assert.ok(zmax - z0 > 40 && zmax - z0 < 50, 'jump height ' + (zmax - z0));
  assert.notEqual(ps.onground, -1);
  assert.ok(Math.abs(ps.origin[2] - z0) < 0.1);
});

test('a ray grazing the top of a bank hits its slope, not the hidden vertical joint', () => {
  const world = new World(map);
  // At y = -775 this ray is just above z = 60. The slope drops 118 over 150.
  const hit = world.traceLine([-7584, -816, 125.43125], [-7734.752, -734.0625, -5.309]);
  assert.ok(hit.fraction < 1);
  assert.ok(hit.normal[2] > 0.75 && hit.normal[1] > 0.6, hit.normal.join(','));
});

test('prediction: from what the server sends of a state, the same commands lead to exactly the same place', () => {
  const { world, s } = standing(), ctx = { world, boxes: [], frozen: false, seed: 5, inBombTarget: (o) => !!world.inBombTarget(o), bomb: null };
  giveWeapon(s, 'm4a1'); deploy(s, 'm4a1');
  simulateCmd(s, { seq: 1, buttons: 0, pitch: 0, yaw: 0, slot: 0 }, ctx);
  const copy = unpackSimState(JSON.parse(JSON.stringify(packSimState(s))));
  for (let i = 0; i < 300; i++) {
    const buttons = (i % 50 < 30 ? BTN.FORWARD : BTN.LEFT) | (i % 40 === 5 ? BTN.JUMP : 0) | (i > 100 && i < 140 ? BTN.ATTACK : 0) | (i > 200 && i < 230 ? BTN.DUCK : 0);
    for (const state of [s, copy]) simulateCmd(state, { seq: i + 2, buttons, pitch: 5 + Math.sin(i / 10) * 10, yaw: (180 + i * 1.3) % 360, slot: 0 }, ctx);
  }
  assert.ok(s.slots[1].clip < WEAPONS.m4a1.clip);
  assert.deepEqual(packSimState(copy), packSimState(s));
});

test('Glock: right click toggles burst mode; bursts fire 3 rounds and repeat while held', () => {
  const { s, run } = simAt('glock');
  // semi-automatic: holding fires once
  assert.equal(fires(run(BTN.ATTACK, 64)).length, 1);
  run(0, 40);
  const mode = run(BTN.ATTACK2).find((e) => e.type === 'mode');
  assert.ok(mode && mode.burst, 'switched to burst');
  assert.equal(s.slots[2].burst, 1);
  run(0, 40);
  const clip = s.slots[2].clip;
  const first = fires(run(BTN.ATTACK, 32));
  assert.equal(first.length, 3, 'one burst in 0.5 s');
  assert.deepEqual(first.map((e) => e.dmg), [25, 18, 18]);
  assert.equal(fires(run(BTN.ATTACK, 32)).length, 3, 'holding fires the next burst');
  assert.equal(s.slots[2].clip, clip - 6);
  // right click again: back to semi-automatic
  run(0, 40);
  assert.equal(run(BTN.ATTACK2).find((e) => e.type === 'mode').burst, false);
  assert.equal(fires(run(BTN.ATTACK, 64)).length, 1);
});

test('Glock burst replays identically from a packed mid-burst state (prediction)', () => {
  const { s, run, ctx } = simAt('glock');
  run(BTN.ATTACK2); run(0, 40);
  run(BTN.ATTACK, 3); // first round fired, two pending
  assert.equal(s.burstLeft, 2);
  const copy = unpackSimState(JSON.parse(JSON.stringify(packSimState(s))));
  const evA = [], evB = [];
  for (let i = 0; i < 20; i++) {
    const c = { seq: 1000 + i, buttons: 0, pitch: 3, yaw: 95, slot: 0 };
    evA.push(...simulateCmd(s, c, ctx));
    evB.push(...simulateCmd(copy, c, ctx));
  }
  assert.equal(fires(evA).length, 2);
  assert.deepEqual(fires(evB).map((e) => e.dir), fires(evA).map((e) => e.dir));
  assert.equal(copy.slots[2].clip, s.slots[2].clip);
});

test('USP and M4A1: right click screws the silencer on, blocks firing meanwhile, changes damage', () => {
  for (const [id, slot, time, dmgOff, dmgOn] of [['usp', 2, 3.0, 34, 30], ['m4a1', 1, 2.0, 32, 33]]) {
    const { s, run } = simAt(id);
    assert.equal(fires(run(BTN.ATTACK))[0].dmg, dmgOff);
    assert.equal(fires(run(BTN.ATTACK))[0]?.sil ?? false, false);
    run(0, 40);
    const ev = run(BTN.ATTACK2).find((e) => e.type === 'silencer');
    assert.ok(ev && ev.on, id + ' silencer on');
    assert.equal(s.slots[slot].sil, 1);
    // firing and reloading are blocked while screwing it on
    assert.equal(fires(run(BTN.ATTACK, Math.floor(time * 64) - 4)).length, 0, id + ' cannot fire while attaching');
    run(0, 10);
    const shot = fires(run(BTN.ATTACK))[0];
    assert.ok(shot && shot.sil, id + ' fires silenced');
    assert.equal(shot.dmg, dmgOn);
  }
});

test('the 24 firearms fire, are sent whole and are reloaded', () => {
  const guns = Object.values(WEAPONS).filter((w) => w.clip);
  assert.equal(guns.length, 24);
  for (const def of guns) {
    const { s, run } = simAt(def.id);
    run(0, 40);
    const [shot] = fires(run(BTN.ATTACK));
    assert.equal(shot?.weapon, def.id);
    assert.ok(shot.dir.every(Number.isFinite));
    assert.equal(s.slots[def.slot].clip, def.clip - 1);
    assert.equal(!!shot.sil, !!def.suppressed);
    run(0, 110);
    run(BTN.RELOAD);
    run(0, 330);
    assert.equal(s.slots[def.slot].clip, def.clip, def.id);
    assert.equal(s.slots[def.slot].reserve, def.reserve - 1);
    const copy = unpackSimState(packSimState(s));
    assert.equal(copy.weapon, def.id);
  }
});

test('Shotgun pellets use deterministic distinct rays', () => {
  for (const id of ['m3', 'xm1014']) {
    const shoot = () => fires(simAt(id).run(BTN.ATTACK));
    const shots = shoot();
    assert.equal(shots.length, 1);
    assert.deepEqual(shots, shoot());
    assert.equal(new Set([shots[0].dir, ...shots[0].pellets].map(String)).size, WEAPONS[id].pellets);
  }
});

test('FAMAS burst consumes three rounds, rifle optics cycle once, sniper scopes twice', () => {
  const { run } = simAt('famas');
  run(BTN.ATTACK2);
  run(0, 40);
  assert.equal(fires(run(BTN.ATTACK, 24)).length, 3);
  for (const id of ['aug', 'sg552', 'sg550', 'scout', 'g3sg1']) {
    const sim = simAt(id);
    for (const level of WEAPONS[id].optic ? [1, 0] : [1, 2, 0]) {
      sim.run(BTN.ATTACK2);
      assert.equal(sim.s.zoom, level, id);
      sim.run(0, 40);
    }
  }
});

test('the same key cycles through the grenades, and a copy of a state has its own', () => {
  const { world, s } = standing(), kinds = ['hegrenade', 'flashbang', 'smokegrenade'];
  for (const id of ['hegrenade', 'flashbang', 'flashbang', 'smokegrenade']) giveWeapon(s, id);
  assert.deepEqual(s.slots[4].counts, { hegrenade: 1, flashbang: 2, smokegrenade: 1 });
  [...kinds, kinds[0]].forEach((id, seq) => {
    simulateCmd(s, { seq, buttons: 0, pitch: 0, yaw: 0, slot: 4 }, { world, boxes: [], seed: 1 });
    assert.equal(s.weapon, id);
  });
  for (const copy of [cloneSimState(s), unpackSimState(packSimState(s))]) {
    copy.slots[4].counts.flashbang--;
    assert.equal(s.slots[4].counts.flashbang, 2);
  }
});

test('holding a pin never cooks the grenade, a tap waits for the windup, the second flash stays equipped', () => {
  const { s, run, ctx } = simAt('flashbang');
  giveWeapon(s, 'flashbang');
  assert.deepEqual(run(BTN.ATTACK, 160).map(e => e.type), ['pin']);
  const copy = unpackSimState(packSimState(s));
  const release = { seq: 241, buttons: BTN.DROP, pitch: 0, yaw: 90, slot: 2 };
  const events = simulateCmd(s, release, ctx);
  assert.deepEqual(events, simulateCmd(copy, release, ctx));
  assert.deepEqual(events.map(e => e.type), ['throw']);
  assert.equal(s.slots[4].counts.flashbang, 1);
  run(0, 80);
  assert.equal(s.weapon, 'flashbang');
  run(BTN.ATTACK);
  assert.equal(run(0, 31).length, 0);
  assert.equal(run(0)[0].type, 'throw');
  run(0, 34);
  assert.equal(s.slots[4], null);
  assert.equal(s.weapon, 'glock');
});

test('the shield replaces the second trigger, and lowers before one fires', () => {
  const player = standing('usp');
  giveWeapon(player.s, 'shield');
  const { s, run } = simAt('usp', player);
  assert.equal(run(BTN.ATTACK2)[0].type, 'shield');
  assert.ok(!shieldActive(s));
  assert.equal(fires(run(BTN.ATTACK, 40)).length, 0);
  assert.ok(shieldActive(unpackSimState(packSimState(s))));
  assert.equal(s.silEnd, 0);
  run(BTN.ATTACK2);
  run(0, 28);
  assert.equal(fires(run(BTN.ATTACK)).length, 1);
  assert.equal(run(BTN.DROP)[0].item.id, 'shield');
  assert.equal(s.weapon, 'usp');
});

test('a cooldown stays with its weapon: it neither blocks the next one nor goes away by switching', () => {
  const world = new World(map);
  const s = newSimState();
  s.origin = [...world.spawns[1][0].origin];
  s.time = 10;
  giveWeapon(s, 'usp'); giveWeapon(s, 'awp');
  deploy(s, 'awp');
  let seq = 0;
  const run = (n, c = {}) => {
    const evs = [];
    for (let i = 0; i < n; i++) evs.push(...simulateCmd(s, { seq: ++seq, buttons: 0, pitch: 0, yaw: 0, slot: 0, ...c }, { world, boxes: [], frozen: false, seed: 1 }));
    return evs;
  };
  const ticks = (sec) => Math.ceil(sec / TICK_DT) + 1;
  const until = (type, c, max = 400) => { for (let i = 1; i <= max; i++) if (run(1, c).some((e) => e.type === type)) return i * TICK_DT; return Infinity; };
  run(ticks(WEAPONS.awp.deploy));

  // the pistol fires as soon as it is drawn after an AWP shot
  const shotAt = s.time;
  assert.ok(run(1, { buttons: BTN.ATTACK }).some((e) => e.type === 'fire'));
  run(1, { slot: 2 });
  run(ticks(WEAPONS.usp.deploy));
  assert.ok(run(1, { buttons: BTN.ATTACK }).some((e) => e.type === 'fire'), 'USP ready');
  assert.ok(s.time - shotAt < WEAPONS.awp.cycle);

  // switching away and back does not shorten the bolt cycle
  run(1, { slot: 1 });
  run(ticks(2));
  assert.ok(run(1, { buttons: BTN.ATTACK }).some((e) => e.type === 'fire'));
  const second = s.time;
  run(1, { slot: 3 }); run(1, { slot: 1 });
  let on = 0;
  while (!run(1, { buttons: on++ % 2 ? BTN.ATTACK : 0 }).some((e) => e.type === 'fire')) assert.ok(on < 400);
  assert.ok(s.time - second >= WEAPONS.awp.cycle, 'AWP cycle kept');

  // leaving while screwing the silencer: the knife is usable, and the silencer is not on
  run(1, { slot: 2 }); run(ticks(1));
  assert.ok(run(1, { buttons: BTN.ATTACK2 }).some((e) => e.type === 'silencer'));
  run(1, { slot: 3 });
  assert.ok(until('knife', { buttons: BTN.ATTACK }) <= WEAPONS.knife.deploy + 2 * TICK_DT, 'knife ready');
  assert.ok(!s.slots[2].sil);
});

test('the crosshair shows the spread of the next bullet, without changing it', () => {
  for (const weapon of ['glock', 'usp', 'deagle', 'mp5', 'ak47', 'm4a1', 'awp']) {
    const { world, s } = standing();
    giveWeapon(s, weapon); deploy(s, weapon);
    s.nextAttack = s.deployEnd = 0;
    let shots = 0;
    for (let i = 0; i < 120; i++) {
      // the trigger is released from time to time for the guns that are not automatic
      const c = { seq: i + 1, pitch: 0, yaw: 0, buttons: (i % 20 < 14 ? BTN.ATTACK : 0) | (i > 60 ? BTN.LEFT : 0), slot: 0, rt: 0 };
      const probe = cloneSimState(s);
      assert.equal(currentSpread(s), currentSpread(probe));
      assert.deepEqual(packSimState(s), packSimState(probe), weapon + ': the state is untouched');
      // the shot is computed after the movement of the same command
      const moved = cloneSimState(s);
      const evs = simulateCmd(s, c, { world: world, seed: 1 });
      const fire = evs.find((e) => e.type === 'fire');
      if (!fire) continue;
      shots++;
      simulateCmd(moved, { ...c, buttons: c.buttons & ~BTN.ATTACK }, { world: world, seed: 1 });
      moved.shotsFired = s.shotsFired - 1;
      if (i % 20 < 14 && moved.zoom === s.zoom) assert.ok(Math.abs(currentSpread(moved) - fire.spread) < 0.02, `${weapon}: ${currentSpread(moved)} / ${fire.spread}`);
    }
    assert.ok(shots > 1, weapon + ' fired');
  }
});

test('the camera climbs stairs smoothly and comes back to the eye', () => {
  const cam = new StepSmoother();
  let z = 0, last = 0, jump = 0;
  for (let i = 0; i < 200; i++) {
    const rise = i < 64 && i % 7 % 4 === 0 ? 8.5 : 0; // 18 steps at running speed
    z += rise;
    cam.tick(rise, true);
    jump = Math.max(jump, Math.abs(z + cam.offset - last));
    assert.ok(Math.abs(cam.offset) <= 10, 'near the real eye, bullets leave from there');
    last = z + cam.offset;
  }
  assert.ok(jump < 4, `largest move in a tick: ${jump}`);
  assert.equal(cam.offset, 0);
});

test('landing lowers the camera for a moment, more after a high fall', () => {
  const depth = (speed) => {
    const dip = new LandingDip();
    dip.land(speed);
    let low = 0;
    for (let t = 0; t < 1; t += 1 / 60) low = Math.min(low, dip.update(1 / 60));
    assert.ok(Math.abs(dip.update(1 / 60)) < 0.01, 'over after a second');
    return Math.abs(low);
  };
  assert.equal(depth(100), 0);
  assert.ok(depth(270) > 1.5 && depth(270) < 3);
  assert.ok(depth(1000) > depth(270) && depth(1000) <= 6);
});

test('the published weapon library covers the playable inventory, including hands and action sequences', () => {
  const data = gunzipSync(fs.readFileSync(path.join(ROOT, 'models/weapons.bin.gz')));
  const pack = JSON.parse(data.toString('utf8', 4, data.readUInt32LE(0)));
  assert.equal(pack.version, 1);
  for (const [id, def] of Object.entries(WEAPONS)) {
    if (id === 'shield') continue; // the custom shield is paired with the current sidearm
    const model = pack.models[id];
    for (const kind of ['v', 'p', 'w']) assert.ok(model?.[kind]?.indices[1] > 0, kind + '_' + id);
    const { groups, clips } = model.v;
    for (const texture of ['view_glove.bmp', 'view_skin.bmp', 'view_finger.bmp']) {
      assert.ok(groups.some(g => g.name === texture && pack.textures[g.texture]), id + ' ' + texture);
    }
    const names = clips.map(c => c.name);
    const actions = id === 'c4' ? ['pressbutton'] : id === 'knife' ? ['stab', 'midslash']
      : def.kind === 'grenade' ? ['pullpin', 'throw']
      : def.kind === 'shotgun' ? ['shoot', 'start_reload', 'insert', 'after_reload']
      : ['shoot', 'reload'];
    if (def.silencer) actions.push('add_silencer', 'detach_silencer');
    for (const action of actions) assert.ok(names.some(name => name.startsWith(action)), id + ' ' + action);
  }
});

test('a bullet leaves where the crosshair is: the recoil of a shot only moves the next one, as in CS 1.6', () => {
  for (const [weapon, def] of Object.entries(WEAPONS).filter(([, w]) => w.clip)) {
    const { s, run } = simAt(weapon);
    let up = 0;
    const shots = 200;
    for (let i = 0; i < shots; i++) {
      // each shot starts from a gun at rest, held still
      Object.assign(s, { punch: [0, 0, 0], shotsFired: 0, lastFire: 0, accuracy: 0.99, nextAttack: 0, burstLeft: 0, reloadEnd: 0, resumeZoom: 0, prevButtons: 0 });
      s.slots[def.slot].clip = def.clip;
      const [fire] = fires(run(BTN.ATTACK));
      const bullets = [fire.dir, ...(fire.pellets ?? [])];
      for (const dir of bullets) up += Math.asin(dir[2]) * 180 / Math.PI / shots / bullets.length;
      assert.ok(s.punch[0] < 0, weapon + ' kicks for the next shot');
    }
    // What is left is chance. The recoil of the shot itself put a pistol 2 degrees too high.
    assert.ok(Math.abs(up) < 0.2, `${weapon} shoots ${up.toFixed(2)} degrees above the crosshair`);
  }
  // the recoil left by the shots before does move the bullet, with the view
  const { s, run } = simAt('usp');
  Object.assign(s, { punch: [-4, 0, 0], accuracy: 1 });
  const [fire] = fires(run(BTN.ATTACK));
  assert.ok(Math.asin(fire.dir[2]) * 180 / Math.PI > 3);
});
