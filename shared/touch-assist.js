// Helpers for touch-screen play: stick quantisation, auto-fire and aim assist.
// Pure geometry and timing (no DOM), so the tests can run them in Node. Only the client uses them:
// the server receives ordinary commands and stays authoritative.

import { BTN, TICK_DT, WEAPONS } from './constants.js';
import { currentItem } from './sim.js';
import { rayPlayer } from './hitzones.js';
import { angleVectors } from './pmove.js';

const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

// ------------------------------------------------------------------ stick

// The simulation takes movement keys, so the stick snaps to 8 directions (counter-clockwise from the right).
const SECTORS = [
  BTN.RIGHT, BTN.RIGHT | BTN.FORWARD, BTN.FORWARD, BTN.FORWARD | BTN.LEFT,
  BTN.LEFT, BTN.LEFT | BTN.BACK, BTN.BACK, BTN.BACK | BTN.RIGHT,
];
export const STICK = { radius: 52, dead: 10, run: 28 };

// dx, dy: thumb offset from the stick centre in CSS pixels (y down). prev: last sector or -1.
// The current direction is kept a little past its edge, so a thumb resting on a boundary does not flicker.
// Returns { sector, buttons }. A small push walks silently, a larger one runs.
export function readStick(dx, dy, prev = -1) {
  const dist = Math.hypot(dx, dy);
  if (dist < STICK.dead) return { sector: -1, buttons: 0 };
  const ang = Math.atan2(-dy, dx) / DEG;
  let sector = ((Math.round(ang / 45) % 8) + 8) % 8;
  if (prev >= 0 && Math.abs(wrap180(ang - prev * 45)) < 22.5 + 7) sector = prev;
  return { sector, buttons: SECTORS[sector] | (dist < STICK.run ? BTN.WALK : 0) };
}

// Slow drags aim finely; fast swipes turn further, so a half-turn does not take three swipes.
export function lookGain(pxPerMs) {
  return 1 + clamp((pxPerMs - 0.5) / 1.5, 0, 1);
}

// ------------------------------------------------------------------ line of fire

// See-through windows that any bullet breaks and passes through: they neither hide nor protect anyone.
export function glassPanes(world) {
  const weakestBullet = WEAPONS.glock.burst.dmg;
  return new Set(world.brushEnts.filter((b) => b.breakable && b.rendermode === 2 && b.health <= weakestBullet).map((b) => b.index));
}

// players: [{ id, pos, ducked, enemy }]. The enemy a bullet leaving `eye` along `dir` would hit, or null.
// Teammates stop bullets, so one standing in the way means no target.
export function targetOnRay(world, glass, eye, dir, players, maxDist = 4096) {
  let best = null;
  for (const p of players) {
    const h = rayPlayer(eye, dir, p.pos, p.ducked, best ? best.dist : maxDist);
    if (h) best = { id: p.id, enemy: p.enemy, dist: h.t, group: h.group };
  }
  if (!best || !best.enemy) return null;
  const end = [eye[0] + dir[0] * best.dist, eye[1] + dir[1] * best.dist, eye[2] + dir[2] * best.dist];
  return world.traceLine(eye, end, glass).fraction < 1 ? null : best;
}

// Where the next bullet starts and heads, before spread: recoil included, and one tick of movement ahead
// (the simulation moves the player before it fires).
export function nextShot(st, pitch, yaw) {
  const eye = [st.origin[0] + st.velocity[0] * TICK_DT, st.origin[1] + st.velocity[1] * TICK_DT, st.origin[2] + st.viewOfs];
  return { eye, dir: angleVectors(pitch + st.punch[0], yaw + st.punch[1]).forward };
}

// ------------------------------------------------------------------ auto-fire

// Seconds on target before the first shot: a mouse player still wins a clean duel. From afar a bullet goes where the
// crosshair is, so passing over somebody must not be enough: the thumb has to stay on them, longer with a sniper rifle.
const REACTION = 0.13, REACTION_FAR = 0.35, REACTION_SNIPER = 0.5;
const FAR = 900;
// Seconds off target after which that delay applies again, in delays: a thumb that follows a runner slips off now and then.
const FORGET = 2;
const KNIFE_REACH = 44;
const CLOSE = 250;       // point-blank: fire whatever the stance

// Pistols lose accuracy when fired faster than this (see weaponSpreadAndKick), so beyond point-blank they are tapped.
const PISTOL_PACE = { glock: 0.34, usp: 0.32, deagle: 0.42 };

// Rounds per burst for automatic weapons. Up close, recoil lifting the aim off the target is what stops the spray.
function burstLength(dist) { return dist < 500 ? Infinity : dist < 1000 ? 5 : 3; }

export function reactionTime(def, dist) {
  const far = def.kind === 'sniper' ? REACTION_SNIPER : REACTION_FAR;
  return REACTION + (far - REACTION) * clamp((dist - CLOSE) / (FAR - CLOSE), 0, 1);
}

export class AutoFire {
  constructor() { this.reset(); }

  reset() { this.onTarget = 0; this.offTarget = Infinity; this.delay = REACTION; this.target = null; this.resting = false; }

  // Call once per command. st: predicted state before the command; hit: targetOnRay() result.
  // Returns true when the trigger should be pulled for this command.
  update(st, hit) {
    const def = WEAPONS[st.weapon], item = currentItem(st);
    if (st.shotsFired === 0) this.resting = false;
    if (!hit) {
      this.offTarget += TICK_DT;
      if (this.offTarget > FORGET * this.delay) this.onTarget = 0;
      return false;
    }
    this.offTarget = 0;
    // The time spent on somebody does not count for another one far away.
    if (hit.id !== this.target) this.onTarget = Math.min(this.onTarget, REACTION);
    this.target = hit.id;
    this.onTarget += TICK_DT;
    if (!def) return false;
    this.delay = reactionTime(def, hit.dist);
    if (this.onTarget < this.delay) return false;
    if (def.id === 'knife') return hit.dist <= KNIFE_REACH;
    const time = st.time + TICK_DT; // the simulation advances its clock before looking at the trigger
    if (!def.clip || !item || item.clip <= 0 || st.reloadEnd || time < st.deployEnd || time < st.nextAttack) return false;
    if (hit.dist > CLOSE) {
      if (st.onground === -1) return false; // jumping: the bullets would go anywhere
      // a wasted AWP round costs 1.5 s: wait for the scope and a standstill
      if (def.kind === 'sniper' && (!st.zoom || Math.hypot(st.velocity[0], st.velocity[1]) > 10)) return false;
    }
    if (def.auto) {
      if (st.shotsFired >= burstLength(hit.dist)) this.resting = true;
      return !this.resting;
    }
    if (def.burst && item.burst) return true;
    // semi-automatic: a new click per shot
    if (st.prevButtons & BTN.ATTACK) return false;
    return def.kind === 'sniper' || hit.dist <= CLOSE || time - st.lastFire >= (PISTOL_PACE[def.id] ?? def.cycle);
  }
}

// Holding the on-screen fire button repeats semi-automatic pistols: lift the trigger for one command when the
// gun is ready again. (Not the AWP: a finger left on the button would waste rounds.)
export function repeatTrigger(st, buttons) {
  const def = WEAPONS[st.weapon], item = currentItem(st);
  if (!(buttons & BTN.ATTACK) || !(st.prevButtons & BTN.ATTACK) || !def || def.kind !== 'pistol' || (item && item.burst)) return buttons;
  return st.time + TICK_DT >= st.nextAttack ? buttons & ~BTN.ATTACK : buttons;
}

// ------------------------------------------------------------------ aim assist

// The enemy in sight closest to the crosshair, within a cone that narrows with distance.
// dyaw / dpitch: how far the view is from their body axis, anywhere between belt and head.
export function assistTarget(world, glass, eye, pitch, yaw, players, maxDist = 2500) {
  let best = null;
  for (const p of players) {
    if (!p.enemy) continue;
    const dx = p.pos[0] - eye[0], dy = p.pos[1] - eye[1];
    const flat = Math.hypot(dx, dy);
    if (flat < 1 || flat > maxDist) continue;
    const top = p.pos[2] + (p.ducked ? 25 : 29), low = p.pos[2];
    const pitchTop = -Math.atan2(top - eye[2], flat) / DEG, pitchLow = -Math.atan2(low - eye[2], flat) / DEG;
    const dyaw = wrap180(Math.atan2(dy, dx) / DEG - yaw);
    const dpitch = clamp(pitch, pitchTop, pitchLow) - pitch;
    const angle = Math.hypot(dyaw * Math.cos(pitch * DEG), dpitch);
    const cone = clamp(Math.atan2(60, flat) / DEG, 3, 10);
    if (angle > cone || (best && angle >= best.angle)) continue;
    const seen = (z) => world.traceLine(eye, [p.pos[0], p.pos[1], z], glass).fraction === 1;
    if (!seen(top) && !seen(low + 12)) continue;
    best = { id: p.id, dyaw, dpitch, angle, cone, halfWidth: Math.atan2(9, flat) / DEG };
  }
  return best;
}

// drag: factor for the finger's look speed (the view slows down near a target).
// dyaw / dpitch: gentle pull toward the body for this frame; none once the crosshair is on it.
export function assistStep(target, dt) {
  const near = 1 - target.angle / target.cone;
  const pull = (err, free, gain, max) => {
    const excess = Math.abs(err) - free;
    return excess > 0 ? Math.sign(err) * Math.min(excess, Math.min(excess * gain, max) * near * dt) : 0;
  };
  return {
    drag: 1 - 0.5 * Math.min(1, near * 1.5),
    dyaw: pull(target.dyaw, target.halfWidth * 0.5, 8, 40),
    dpitch: pull(target.dpitch, 0, 6, 20),
  };
}
