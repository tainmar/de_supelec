// Per-command player simulation (movement + weapons), shared by server and client prediction.
// Everything here must be deterministic given (state, cmd, ctx).

import { BTN, WEAPONS, TICK_DT, AWP_ZOOM, MOVE, RULES, GRENADES, THROW_WINDUP, THROW_RECOVERY, SHIELD_TIME } from './constants.js';
import { CAMPUS } from './campus.js';
import { newPlayerState, copyMoveState, playerMove, moveFromButtons, angleVectors } from './pmove.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shotRng(seed, seq) {
  return mulberry32((seed ^ Math.imul(seq | 0, 0x9E3779B1)) >>> 0);
}

const INITIAL_ACCURACY = { glock: 0.9, usp: 0.92, deagle: 0.9, mp5: 0, ak47: 0.2, m4a1: 0.2, awp: 0 };

export function newSimState() {
  const s = newPlayerState();
  s.time = 0;
  s.weapon = 'knife';
  s.lastWeapon = 'knife';
  s.slots = { 1: null, 2: null, 3: { id: 'knife' }, 4: null, 5: null };
  s.pin = 0;
  s.released = false;
  s.thrown = 0;
  s.shieldUp = false;
  s.shieldTime = 0;
  s.nextAttack = 0;
  s.nextAttack2 = 0;
  s.reloadEnd = 0;
  s.deployEnd = 0;
  s.shotsFired = 0;
  s.decreaseShotsFired = 0;
  s.accuracy = 0;
  s.lastFire = 0;
  s.direction = 0;
  s.zoom = 0;
  s.resumeZoom = 0;
  s.prevButtons = 0;
  s.plantStart = 0;
  s.defusing = false;
  s.burstLeft = 0;   // three-round burst: rounds still to fire
  s.burstNext = 0;   // time of the next burst round
  s.silEnd = 0;      // end of the silencer attach/detach animation
  return s;
}

export function copySlots(slots) {
  const result = {};
  for (const k of [1, 2, 3, 4, 5]) result[k] = slots[k] ? { ...slots[k] } : null;
  if (result[4]) result[4].counts = { ...slots[4].counts };
  return result;
}

export function hasShield(s) { return s.slots[1]?.id === 'shield'; }
export function shieldActive(s) { return s.shieldUp && s.time >= s.shieldTime - SHIELD_TIME * 0.25; }

export function cloneSimState(s) {
  const d = copyMoveState(s);
  d.time = s.time;
  d.weapon = s.weapon;
  d.lastWeapon = s.lastWeapon;
  d.slots = copySlots(s.slots);
  d.pin = s.pin; d.released = s.released; d.thrown = s.thrown;
  d.shieldUp = s.shieldUp; d.shieldTime = s.shieldTime;
  d.nextAttack = s.nextAttack; d.nextAttack2 = s.nextAttack2; d.reloadEnd = s.reloadEnd; d.deployEnd = s.deployEnd;
  d.shotsFired = s.shotsFired; d.decreaseShotsFired = s.decreaseShotsFired; d.accuracy = s.accuracy; d.lastFire = s.lastFire;
  d.direction = s.direction; d.zoom = s.zoom; d.resumeZoom = s.resumeZoom; d.prevButtons = s.prevButtons;
  d.plantStart = s.plantStart; d.defusing = s.defusing;
  d.burstLeft = s.burstLeft; d.burstNext = s.burstNext; d.silEnd = s.silEnd;
  return d;
}

export function giveWeapon(s, id, full = true) {
  const def = WEAPONS[id];
  if (def.slot === 4) {
    const bag = s.slots[4] ??= { id, counts: {} };
    bag.counts[id] = Math.min(def.limit, (bag.counts[id] || 0) + 1);
    return bag;
  }
  const item = { id };
  if (def.clip) { item.clip = def.clip; item.reserve = full ? def.reserve : 0; }
  s.slots[def.slot] = item;
  return item;
}

export function bestWeapon(s) {
  if (s.slots[1] && !hasShield(s)) return s.slots[1].id;
  if (s.slots[2]) return s.slots[2].id;
  return 'knife';
}

export function currentItem(s) {
  const def = WEAPONS[s.weapon];
  return def ? s.slots[def.slot] : null;
}

// Puts the weapon in hand away. Its cooldown stays with it (item.na, on this player's clock), so it neither blocks
// the next weapon nor disappears by switching back and forth. A silencer half screwed on or off is back as it was.
export function holster(s) {
  const item = currentItem(s);
  if (item && item.id === s.weapon) {
    if (s.silEnd > s.time) item.sil = item.sil ? 0 : 1;
    else if (s.nextAttack > s.time) item.na = s.nextAttack;
  }
  s.nextAttack = s.time;
  s.silEnd = 0;
}

export function deploy(s, id) {
  holster(s);
  if (id === 'shield') id = bestWeapon(s);
  s.pin = s.thrown = s.shieldTime = 0;
  s.shieldUp = s.released = false;
  if (s.weapon !== id) s.lastWeapon = s.weapon;
  s.weapon = id;
  const def = WEAPONS[id];
  s.deployEnd = s.time + (def.deploy || 0.75);
  const item = currentItem(s);
  s.nextAttack = s.nextAttack2 = Math.max((item && item.na) || 0, s.time);
  if (item) delete item.na;
  s.reloadEnd = 0;
  s.zoom = 0;
  s.resumeZoom = 0;
  s.shotsFired = 0;
  s.accuracy = INITIAL_ACCURACY[def.profile || id] ?? 0;
  s.lastFire = 0;
  s.plantStart = 0;
  s.burstLeft = 0;
}

export function maxSpeedFor(s) {
  const def = WEAPONS[s.weapon] || WEAPONS.knife;
  if (s.shieldUp) return WEAPONS.shield.speed;
  if (def.scopedSpeed && s.zoom > 0) return def.scopedSpeed;
  return def.speed;
}

function kickBack(s, rng, upBase, latBase, upMod, latMod, upMax, latMax, dirChange) {
  let front, side;
  if (s.shotsFired === 1) { front = upBase; side = latBase; }
  else { front = s.shotsFired * upMod + upBase; side = s.shotsFired * latMod + latBase; }
  s.punch[0] -= front;
  if (s.punch[0] < -upMax) s.punch[0] = -upMax;
  if (s.direction === 1) {
    s.punch[1] += side;
    if (s.punch[1] > latMax) s.punch[1] = latMax;
  } else {
    s.punch[1] -= side;
    if (s.punch[1] < -latMax) s.punch[1] = -latMax;
  }
  if (Math.floor(rng() * (dirChange + 1)) === 0) s.direction = s.direction ? 0 : 1;
}

// Computes spread, applies accuracy bookkeeping and recoil. Must be called with shotsFired already incremented.
// item carries the weapon's own modes: sil (silencer on), burst (three-round burst mode).
function weaponSpreadAndKick(s, rng, prevShots, item) {
  const speed2d = Math.hypot(s.velocity[0], s.velocity[1]);
  const air = s.onground === -1;
  const duck = s.ducking;
  const def = WEAPONS[s.weapon];
  const w = def.profile || s.weapon;
  let spread = 0;
  const pistolAcc = (decay, mult, lo, hi) => {
    if (s.lastFire !== 0) {
      s.accuracy -= (decay - (s.time - s.lastFire)) * mult;
      if (s.accuracy > hi) s.accuracy = hi;
      else if (s.accuracy < lo) s.accuracy = lo;
    }
    s.lastFire = s.time;
  };
  switch (w) {
    case 'glock': {
      const a = 1 - s.accuracy;
      spread = item && item.burst
        ? (air ? 1.2 * a : speed2d > 0 ? 0.185 * a : duck ? 0.095 * a : 0.3 * a)
        : (air ? 1.0 * a : speed2d > 0 ? 0.165 * a : duck ? 0.075 * a : 0.1 * a);
      pistolAcc(0.325, 0.275, 0.6, 0.9);
      s.punch[0] -= 2;
      break;
    }
    case 'usp': {
      const a = 1 - s.accuracy;
      spread = item && item.sil
        ? (air ? 1.3 * a : speed2d > 0 ? 0.25 * a : duck ? 0.125 * a : 0.15 * a)
        : (air ? 1.2 * a : speed2d > 0 ? 0.225 * a : duck ? 0.08 * a : 0.1 * a);
      pistolAcc(0.3, 0.275, 0.6, 0.92);
      s.punch[0] -= 2;
      break;
    }
    case 'deagle': {
      const a = 1 - s.accuracy;
      spread = air ? 1.5 * a : speed2d > 0 ? 0.25 * a : duck ? 0.115 * a : 0.13 * a;
      pistolAcc(0.4, 0.35, 0.55, 0.9);
      s.punch[0] -= 2;
      break;
    }
    case 'mp5': {
      const acc = prevShots === 0 ? INITIAL_ACCURACY.mp5 : Math.min(0.75, (prevShots * prevShots) / 220.1 + 0.45);
      spread = air ? 0.2 * acc : 0.04 * acc;
      if (air) kickBack(s, rng, 0.9, 0.475, 0.35, 0.0425, 5.0, 3.0, 6);
      else if (speed2d > 0) kickBack(s, rng, 0.5, 0.275, 0.2, 0.03, 3.0, 2.0, 10);
      else if (duck) kickBack(s, rng, 0.225, 0.15, 0.1, 0.015, 2.0, 1.0, 10);
      else kickBack(s, rng, 0.25, 0.175, 0.125, 0.02, 2.25, 1.25, 10);
      break;
    }
    case 'ak47': {
      const acc = prevShots === 0 ? INITIAL_ACCURACY.ak47 : Math.min(1.25, (prevShots ** 3) / 200 + 0.35);
      spread = air ? 0.04 + 0.4 * acc : speed2d > 140 ? 0.04 + 0.07 * acc : 0.0275 * acc;
      if (speed2d > 0) kickBack(s, rng, 1.5, 0.45, 0.225, 0.05, 6.5, 2.5, 7);
      else if (air) kickBack(s, rng, 2.0, 1.0, 0.5, 0.35, 9.0, 6.0, 5);
      else if (duck) kickBack(s, rng, 0.9, 0.35, 0.15, 0.025, 5.5, 1.5, 9);
      else kickBack(s, rng, 1.0, 0.375, 0.175, 0.0375, 5.75, 1.75, 8);
      break;
    }
    case 'm4a1': {
      const acc = prevShots === 0 ? INITIAL_ACCURACY.m4a1 : Math.min(1.0, (prevShots ** 3) / 220 + 0.3);
      spread = air ? 0.035 + 0.4 * acc : speed2d > 140 ? 0.035 + 0.07 * acc : (item && item.sil ? 0.025 : 0.02) * acc;
      if (speed2d > 0) kickBack(s, rng, 1.0, 0.45, 0.28, 0.045, 3.75, 3.0, 7);
      else if (air) kickBack(s, rng, 1.2, 0.5, 0.23, 0.15, 5.5, 3.5, 6);
      else if (duck) kickBack(s, rng, 0.6, 0.3, 0.2, 0.0125, 3.25, 2.0, 7);
      else kickBack(s, rng, 0.65, 0.35, 0.25, 0.015, 3.5, 2.25, 7);
      break;
    }
    case 'shotgun':
      spread = air ? 0.15 : speed2d > 140 ? 0.095 : 0.0675;
      s.punch[0] -= def.auto ? 2 : 4;
      break;
    case 'awp': {
      spread = air ? 0.85 : speed2d > 140 ? 0.25 : speed2d > 10 ? 0.1 : duck ? 0 : 0.001;
      if (s.zoom === 0) spread += 0.08;
      s.punch[0] -= 2;
      break;
    }
    default: break;
  }
  return def.optic && s.zoom ? spread * 0.65 : spread;
}

// Spread of a bullet fired right now, for the crosshair. Works on a copy: neither the accuracy nor the recoil change.
export function currentSpread(s) {
  return weaponSpreadAndKick(cloneSimState(s), () => 0.5, s.shotsFired, currentItem(s));
}

// Bullet direction: view + punch, then shared-random spread (FireBullets3).
function shotDirection(punch, cmd, rng, spread) {
  const ang = angleVectors(cmd.pitch + punch[0], cmd.yaw + punch[1]);
  let x, y, z;
  do {
    x = (rng() - 0.5) + (rng() - 0.5);
    y = (rng() - 0.5) + (rng() - 0.5);
    z = x * x + y * y;
  } while (z > 1);
  const dir = [
    ang.forward[0] + x * spread * ang.right[0] + y * spread * ang.up[0],
    ang.forward[1] + x * spread * ang.right[1] + y * spread * ang.up[1],
    ang.forward[2] + x * spread * ang.right[2] + y * spread * ang.up[2],
  ];
  const l = Math.hypot(dir[0], dir[1], dir[2]);
  dir[0] /= l; dir[1] /= l; dir[2] /= l;
  return dir;
}

// Keep the grenade selected through the follow-through, even for the last one.
// The server starts its timer only at release. The pin can be held indefinitely.
function grenadeStep(s, cmd, buttons, canAct, events) {
  const bag = s.slots[4];
  const id = s.weapon;
  if (s.thrown) {
    if (s.time < s.thrown + THROW_RECOVERY) return;
    if (!bag.counts[id]) {
      bag.id = GRENADES.find(k => bag.counts[k]);
      if (!bag.id) s.slots[4] = null;
      deploy(s, bestWeapon(s));
    } else {
      deploy(s, id);
    }
    events.push({ type: 'switch', weapon: s.weapon });
    return;
  }
  if (!canAct || s.time < s.nextAttack) return;
  if (!s.pin && (buttons & BTN.ATTACK) && bag.counts[id]) {
    s.pin = s.time;
    events.push({ type: 'pin', weapon: id });
  }
  if (!s.pin) return;
  if (!(buttons & BTN.ATTACK)) s.released = true;
  if (!s.released || s.time < s.pin + THROW_WINDUP) return;
  bag.counts[id]--;
  s.thrown = s.time;
  s.pin = 0;
  s.released = false;
  events.push({ type: 'throw', weapon: id, eye: eyePosition(s), seq: cmd.seq });
}

// Ticks the player's simulation by one command.
// cmd: { seq, buttons, pitch, yaw, slot }
// ctx: { world, boxes, frozen, seed, inBombTarget(origin)->bool, canDefuse(state)->bool, team }
// Returns an array of events.
export function simulateCmd(s, cmd, ctx) {
  const events = [];
  s.time += TICK_DT;
  let buttons = cmd.buttons | 0;
  const pressed = buttons & ~s.prevButtons;

  // Weapon switch (slot request)
  const locked = s.pin || s.thrown || s.plantStart;
  if (cmd.slot && s.slots[cmd.slot] && !locked) {
    const slot = s.slots[cmd.slot];
    if (cmd.slot === 4 && slot.id === s.weapon) {
      const owned = GRENADES.filter(id => slot.counts[id]);
      slot.id = owned[(owned.indexOf(slot.id) + 1) % owned.length];
    }
    const next = slot.id === 'shield' ? bestWeapon(s) : slot.id;
    if (next !== s.weapon) {
      deploy(s, next);
      events.push({ type: 'switch', weapon: s.weapon });
    }
  }

  // Drop current weapon (G)
  if ((pressed & BTN.DROP) && !ctx.frozen && !locked) {
    const def = hasShield(s) && s.weapon !== 'c4' ? WEAPONS.shield : WEAPONS[s.weapon];
    if (def && (def.slot === 1 || def.slot === 2 || def.slot === 5) && s.slots[def.slot]) {
      const item = s.slots[def.slot];
      holster(s);
      s.slots[def.slot] = null;
      events.push({ type: 'drop', item: { ...item } });
      deploy(s, bestWeapon(s));
      events.push({ type: 'switch', weapon: s.weapon });
    }
  }

  // Movement restrictions
  const planting = s.weapon === 'c4' && (buttons & BTN.ATTACK) && s.onground !== -1 && !ctx.frozen && ctx.inBombTarget && ctx.inBombTarget(s.origin);
  s.defusing = !ctx.frozen && !!(ctx.bomb && canDefuseAt(s, cmd, ctx.bomb));
  let maxspeed = ctx.unarmed ? (buttons & BTN.WALK ? CAMPUS.walk : buttons & BTN.SPRINT ? CAMPUS.sprint : CAMPUS.speed) : maxSpeedFor(s);
  let moveButtons = ctx.unarmed ? buttons & ~BTN.WALK : buttons; // already in the speed
  if (ctx.frozen || planting || s.defusing) {
    maxspeed = 0;
    moveButtons &= ~(BTN.JUMP | BTN.FORWARD | BTN.BACK | BTN.LEFT | BTN.RIGHT);
  }
  const mv = moveFromButtons(moveButtons, maxspeed);
  const mres = playerMove(s, { buttons: moveButtons, fmove: mv.fmove, smove: mv.smove, pitch: cmd.pitch, yaw: cmd.yaw }, ctx.world, { maxspeed: ctx.unarmed ? maxspeed : Math.min(maxspeed, MOVE.maxspeed), boxes: ctx.boxes, follows: ctx.unarmed });
  if (mres.jumped) events.push({ type: 'jump' });
  if (mres.landed) events.push({ type: 'land', vel: mres.landed });

  if (ctx.unarmed) { // on the campus, hands are empty
    s.prevButtons = buttons;
    return events;
  }

  // --- weapons ---
  const def = WEAPONS[s.weapon] || WEAPONS.knife;
  const item = currentItem(s);

  // Shots-fired decay (CS ItemPostFrame)
  if (!(buttons & BTN.ATTACK)) {
    if (def.kind === 'pistol') s.shotsFired = 0;
    else if (s.shotsFired > 0 && s.time > s.decreaseShotsFired) {
      if (s.shotsFired > 15) s.shotsFired = 15;
      s.decreaseShotsFired = s.time + 0.0225;
      s.shotsFired--;
    }
  } else {
    s.decreaseShotsFired = s.time + 0.4;
  }

  // Reload completion
  if (s.reloadEnd && s.time >= s.reloadEnd) {
    s.reloadEnd = 0;
    if (item && def.clip) {
      const need = def.clip - item.clip;
      const take = Math.min(need, item.reserve);
      item.clip += take;
      item.reserve -= take;
    }
  }

  // AWP auto re-zoom after the bolt cycles
  if (s.resumeZoom && s.time >= s.nextAttack) {
    s.zoom = s.resumeZoom;
    s.resumeZoom = 0;
  }

  const shield = hasShield(s) && s.weapon !== 'c4';
  const ready = !ctx.frozen && s.time >= s.deployEnd && s.time >= s.shieldTime;
  if (shield && ready && (pressed & BTN.ATTACK2) && !s.pin && !s.thrown && !s.reloadEnd && !s.defusing && s.time >= s.nextAttack) {
    s.shieldUp = !s.shieldUp;
    s.shieldTime = s.time + SHIELD_TIME;
    s.burstLeft = 0;
    events.push({ type: 'shield', up: s.shieldUp });
  }
  const canAct = ready && !s.shieldUp && s.time >= s.shieldTime;
  if (def.slot === 4) grenadeStep(s, cmd, buttons, canAct, events);
  const startReload = () => {
    if (item && def.clip && !s.reloadEnd && s.time >= s.silEnd && item.clip < def.clip && item.reserve > 0) {
      s.reloadEnd = s.time + def.reload;
      s.zoom = 0;
      s.resumeZoom = 0;
      s.shotsFired = 0;
      s.burstLeft = 0;
      events.push({ type: 'reload', weapon: s.weapon });
    }
  };

  if (canAct && (pressed & BTN.RELOAD)) startReload();

  // Integrated optics toggle one level. Sniper scopes cycle two levels.
  if (canAct && (pressed & BTN.ATTACK2) && def.scopedSpeed && !s.reloadEnd && s.time >= s.nextAttack2) {
    s.zoom = (s.zoom + 1) % (def.optic ? 2 : AWP_ZOOM.length);
    s.resumeZoom = 0;
    s.nextAttack2 = s.time + 0.3;
    events.push({ type: 'zoom', zoom: s.zoom });
  }

  // Right click on the USP / M4A1 screws the silencer on or off; on the Glock and FAMAS it toggles burst mode.
  // Both are kept on the weapon itself, so a dropped weapon keeps them (as in CS).
  if (!shield && canAct && (pressed & BTN.ATTACK2) && item && !s.reloadEnd && s.time >= s.nextAttack2) {
    if (def.silencer) {
      item.sil = item.sil ? 0 : 1;
      s.silEnd = s.time + def.silencer.time;
      s.nextAttack = Math.max(s.nextAttack, s.silEnd);
      s.nextAttack2 = s.silEnd;
      s.burstLeft = 0;
      events.push({ type: 'silencer', weapon: def.id, on: !!item.sil });
    } else if (def.burst) {
      item.burst = item.burst ? 0 : 1;
      s.nextAttack2 = s.time + 0.3;
      events.push({ type: 'mode', weapon: def.id, burst: !!item.burst });
    }
  }

  // C4 planting
  if (s.weapon === 'c4') {
    if (planting) {
      if (!s.plantStart) { s.plantStart = s.time; events.push({ type: 'plantStart' }); }
      else if (s.time - s.plantStart >= RULES.plantTime) {
        s.plantStart = 0;
        s.slots[5] = null;
        events.push({ type: 'plant', origin: [s.origin[0], s.origin[1], s.origin[2]] });
        deploy(s, bestWeapon(s));
        events.push({ type: 'switch', weapon: s.weapon });
      }
    } else if (s.plantStart) {
      s.plantStart = 0;
      events.push({ type: 'plantAbort' });
    }
  }

  // Knife
  if (canAct && def.id === 'knife') {
    let kind = null;
    if ((buttons & BTN.ATTACK) && s.time >= s.nextAttack) { kind = 'slash'; s.nextAttack = s.time + 0.4; s.nextAttack2 = s.time + 0.5; }
    else if (!shield && (buttons & BTN.ATTACK2) && s.time >= s.nextAttack2) { kind = 'stab'; s.nextAttack = s.time + 1.1; s.nextAttack2 = s.time + 1.1; }
    if (kind) {
      const eye = [s.origin[0], s.origin[1], s.origin[2] + s.viewOfs];
      const { forward } = angleVectors(cmd.pitch, cmd.yaw);
      events.push({ type: 'knife', kind, eye, dir: forward, seq: cmd.seq });
    }
  }

  // Guns
  if (canAct && def.clip && (buttons & BTN.ATTACK) && !s.reloadEnd && s.time >= s.nextAttack) {
    const burst = def.burst && item.burst ? def.burst : null;
    // Semi-automatic weapons need a new click. Burst modes repeat while held.
    const semiBlocked = !def.auto && !burst && (s.prevButtons & BTN.ATTACK);
    if (item.clip <= 0) {
      if (!(s.prevButtons & BTN.ATTACK)) {
        events.push({ type: 'dry' });
        s.nextAttack = s.time + 0.2;
        startReload();
      }
    } else if (!semiBlocked) {
      const prevShots = s.shotsFired;
      s.shotsFired++;
      item.clip--;
      const rng = shotRng(ctx.seed, cmd.seq);
      // As in CS 1.6, the bullet leaves before the gun kicks: only the recoil of the shots before moves it.
      const punch = [...s.punch];
      const spread = weaponSpreadAndKick(s, rng, prevShots, item);
      s.nextAttack = s.time + (burst ? burst.cycle : def.cycle);
      if (burst) { s.burstLeft = burst.count - 1; s.burstNext = s.time + burst.gap; }
      if ((def.id === 'awp' || def.id === 'scout') && s.zoom > 0) { s.resumeZoom = s.zoom; s.zoom = 0; }
      const dir = shotDirection(punch, cmd, rng, spread);
      const eye = [s.origin[0], s.origin[1], s.origin[2] + s.viewOfs];
      const sil = def.silencer && item.sil ? def.silencer : null;
      events.push({
        type: 'fire', weapon: def.id, eye, dir, seq: cmd.seq, spread,
        dmg: sil ? sil.dmg : def.dmg, range: sil ? sil.range : def.range, sil: !!sil || !!def.suppressed,
        pellets: def.pellets ? Array.from({ length: def.pellets - 1 }, () => shotDirection(punch, cmd, rng, spread)) : undefined,
      });
    }
  } else if (s.burstLeft > 0 && s.time >= s.burstNext) {
    // rest of a three-round burst (CS FireRemaining): fixed small spread, lower damage, no extra recoil
    if (!def.burst || !item || item.clip <= 0 || s.reloadEnd || ctx.frozen) s.burstLeft = 0;
    else {
      item.clip--;
      s.burstLeft--;
      s.burstNext = s.time + def.burst.gap;
      const dir = shotDirection(s.punch, cmd, shotRng(ctx.seed, cmd.seq), def.burst.spread);
      const eye = [s.origin[0], s.origin[1], s.origin[2] + s.viewOfs];
      events.push({ type: 'fire', weapon: def.id, eye, dir, seq: cmd.seq, spread: def.burst.spread, dmg: def.burst.dmg, range: def.burst.range, sil: false, burst: true });
    }
  }
  if (canAct && def.clip && item && item.clip === 0 && item.reserve > 0 && !s.reloadEnd && s.time >= s.nextAttack && !(buttons & BTN.ATTACK)) startReload();

  s.prevButtons = buttons;
  return events;
}

export function eyePosition(s) {
  return [s.origin[0], s.origin[1], s.origin[2] + s.viewOfs];
}

// Serialization for network (local player authoritative state)
export function packSimState(s) {
  return {
    o: s.origin, v: s.velocity, uh: s.usehull, dk: s.ducking ? 1 : 0, id: s.inDuck ? 1 : 0, dt: s.duckTime, vo: s.viewOfs,
    og: s.onground, ob: s.oldButtons, st: s.stamina, fv: s.fallVelocity, mt: s.movetype, pu: s.punch,
    pin: s.pin, rel: +s.released, th: s.thrown, sh: +s.shieldUp, sht: s.shieldTime,
    t: s.time, w: s.weapon, lw: s.lastWeapon, sl: s.slots, na: s.nextAttack, na2: s.nextAttack2, re: s.reloadEnd, de: s.deployEnd,
    sf: s.shotsFired, dsf: s.decreaseShotsFired, ac: s.accuracy, lf: s.lastFire, dr: s.direction, zm: s.zoom, rz: s.resumeZoom,
    pb: s.prevButtons, ps: s.plantStart, df: s.defusing ? 1 : 0, bl: s.burstLeft, bn: s.burstNext, se: s.silEnd,
  };
}

export function unpackSimState(p, s = newSimState()) {
  s.origin = [p.o[0], p.o[1], p.o[2]]; s.velocity = [p.v[0], p.v[1], p.v[2]];
  s.usehull = p.uh; s.ducking = !!p.dk; s.inDuck = !!p.id; s.duckTime = p.dt; s.viewOfs = p.vo;
  s.onground = p.og; s.oldButtons = p.ob; s.stamina = p.st; s.fallVelocity = p.fv; s.movetype = p.mt; s.punch = [p.pu[0], p.pu[1], p.pu[2]];
  s.time = p.t; s.weapon = p.w; s.lastWeapon = p.lw;
  s.slots = copySlots(p.sl);
  s.pin = p.pin || 0; s.released = !!p.rel; s.thrown = p.th || 0;
  s.shieldUp = !!p.sh; s.shieldTime = p.sht || 0;
  s.nextAttack = p.na; s.nextAttack2 = p.na2; s.reloadEnd = p.re; s.deployEnd = p.de; s.shotsFired = p.sf; s.decreaseShotsFired = p.dsf;
  s.accuracy = p.ac; s.lastFire = p.lf; s.direction = p.dr; s.zoom = p.zm; s.resumeZoom = p.rz; s.prevButtons = p.pb; s.plantStart = p.ps; s.defusing = !!p.df;
  s.burstLeft = p.bl || 0; s.burstNext = p.bn || 0; s.silEnd = p.se || 0;
  return s;
}

// CT defuse condition: holding USE, on ground, close to the planted bomb and roughly facing it.
export function canDefuseAt(s, cmd, bombPos) {
  if (!(cmd.buttons & BTN.USE) || s.onground === -1) return false;
  const eye = [s.origin[0], s.origin[1], s.origin[2] + s.viewOfs];
  const d = [bombPos[0] - eye[0], bombPos[1] - eye[1], bombPos[2] - eye[2]];
  const dist = Math.hypot(d[0], d[1], d[2]);
  if (dist > RULES.defuseRange) return false;
  if (dist < 24) return true;
  const { forward } = angleVectors(cmd.pitch, cmd.yaw);
  return (forward[0] * d[0] + forward[1] * d[1] + forward[2] * d[2]) / dist > 0.55;
}
