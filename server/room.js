// One game room: authoritative simulation of players, rounds, bomb and economy.

import crypto from 'node:crypto';
import { Cafeteria } from '../shared/cafeteria.js';
import { Doors } from '../shared/doors.js';
import { countRound, deservesWin } from './quests.js';
import { World } from '../shared/collision.js';
import {
  TICK_MS, SNAPSHOT_EVERY, BTN, RULES, WEAPONS, EQUIP, EQUIPMENT_FLAGS, TEAM, HITGROUP, HITGROUP_MULT, MAX_UNLAG_MS, WEAPON_INDEX, CLOSE_IDLE, equipPrice,
} from '../shared/constants.js';
import { copyMoveState, newPlayerState } from '../shared/pmove.js';
import { newSimState, simulateCmd, giveWeapon, deploy, holster, bestWeapon, packSimState, currentItem, copySlots, hasShield, shieldActive } from '../shared/sim.js';
import { GrenadeField, shieldHit } from './equipment.js';
import { rayPlayer, playerBox } from '../shared/hitzones.js';

const PHASE = { WARMUP: 'warmup', FREEZE: 'freeze', LIVE: 'live', OVER: 'over', MATCHOVER: 'matchover' };
const T = TEAM.T, CT = TEAM.CT, SPEC = TEAM.SPEC;
const ITEM_PICKUP_RADIUS = 36;
const MAX_CREDIT = 48;
// "Me débloquer": puts a player back where they were walking a moment ago. Never anywhere they have not been,
// so that it does not go through walls, and not in the middle of a fight.
const TRAIL_STEP = 48, TRAIL_MAX = 40, UNSTUCK_AWAY = 64;
const UNSTUCK_EVERY = 10000, UNSTUCK_AFTER_FIGHT = 5000, UNSTUCK_AGAIN = 60000;
const r2 = (v) => Math.round(v * 100) / 100;

function sanitizeName(raw) {
  let s = (typeof raw === 'string' ? raw : '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
  if (s.length > 20) s = s.slice(0, 20);
  return s || 'Joueur';
}

export class Room {
  constructor(code, map, { onEmpty, mapId = 'ecole', stroll = false, hidden = false } = {}) {
    this.code = code;
    this.mapId = mapId;
    this.stroll = stroll; // no rounds: the warmup never ends
    this.hidden = hidden; // private: joined by link or code only, never listed
    this.world = new World(map);
    this.cafe = new Cafeteria(this.world);
    this.doors = new Doors(this.world);
    this.players = new Map();
    this.maxPlayers = RULES.maxPlayers;
    this.nextId = 1;
    this.tick = 0;
    this.time = 0; // ms since room start (tick * TICK_MS)
    this.phase = PHASE.WARMUP;
    this.phaseEnd = 0;
    this.round = 0;
    this.score = { [T]: 0, [CT]: 0 };
    this.lossStreak = { [T]: 0, [CT]: 0 };
    this.buyEnd = 0;
    this.bomb = { state: 'none' };
    this.items = new Map();
    this.grenades = new GrenadeField(this);
    this.nextItemId = 1;
    this.worldVersion = 1;
    this.events = [];
    this.rosterDirty = true;
    this.lastRosterSent = -Infinity;
    this.onEmpty = onEmpty;
    this.emptySince = Date.now();
    this.roundTeams = { [T]: 0, [CT]: 0 };
    this.commencing = false;
    this.restoreBreakables();
  }

  // ---------------------------------------------------------------- players

  get playerCount() { return this.players.size; }

  // What the lobby shows of a game in progress. The host is whoever has been there the longest.
  summary() {
    const [host] = this.players.values();
    return { code: this.code, map: this.mapId, host: host?.name ?? '', players: this.players.size, max: this.maxPlayers, phase: this.phase, round: this.round, score: [this.score[CT], this.score[T]] };
  }

  addPlayer(ws, name) {
    if (this.players.size >= this.maxPlayers) return null;
    const id = this.nextId++;
    const p = {
      id, ws, name: sanitizeName(name), team: SPEC, alive: false,
      sim: newSimState(), health: 100, armor: 0, helmet: false, defuser: false,
      money: this.phase === PHASE.WARMUP ? RULES.warmupMoney : RULES.startMoney,
      kills: 0, deaths: 0, seed: crypto.randomInt(0, 2 ** 31), lastSeq: 0, credit: MAX_CREDIT,
      history: [], ping: 0, respawnAt: 0, pitch: 0, yaw: 0, events: [], lastWorldVersion: 0,
      lastChat: 0, chatTokens: 5, msgTokens: 400, lastMsgRefill: Date.now(), joinedAt: this.time,
      // last time a key, the mouse or the screen was touched, as told by the client. null: a page too old to tell it
      lastInput: null, away: false, warned: 0,
      rounds: 0, // played in this team against someone, see quests.js
      trail: [], unstuckAt: -Infinity, foughtAt: -Infinity,
    };
    this.players.set(id, p);
    this.rosterDirty = true;
    this.emptySince = 0;
    this.broadcastEvent({ e: 'info', k: 'join', n: p.name });
    return p;
  }

  // why: 'leave', or 'idle' when the room decided it
  removePlayer(id, why = 'leave') {
    const p = this.players.get(id);
    if (!p) return;
    if (p.alive) this.dropOnDeath(p);
    if (this.bomb.state === 'planted' && this.bomb.defuser === id) this.abortDefuse();
    this.players.delete(id);
    this.rosterDirty = true;
    this.broadcastEvent({ e: 'info', k: why, n: p.name });
    if (this.players.size === 0) this.emptySince = Date.now();
    this.checkTeamsForWarmup();
  }

  // Commands arrive all the time, even with nobody at the keyboard: only what the client reports as input counts.
  checkIdle() {
    for (const p of this.players.values()) {
      if (p.lastInput === null) continue;
      const idle = (this.time - p.lastInput) / 1000, left = RULES.idleKick - idle;
      if (left <= 0) {
        this.removePlayer(p.id, 'idle');
        try { p.ws.close(CLOSE_IDLE, 'idle'); } catch { /* already closed */ }
        continue;
      }
      const away = idle >= RULES.awayAfter;
      if (away !== p.away) { p.away = away; this.rosterDirty = true; }
      const warned = left <= RULES.idleWarning ? Math.ceil(left / 10) : 0; // again every 10 s
      if (warned !== p.warned) {
        p.warned = warned;
        if (warned) this.sendPrivate(p, { e: 'idle', s: warned * 10 });
      }
    }
  }

  teamCount(team) {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team) n++;
    return n;
  }

  aliveCount(team) {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team && p.alive) n++;
    return n;
  }

  setTeam(p, want) {
    let team = want === 'T' ? T : want === 'CT' ? CT : want === 'SPEC' ? SPEC : -1;
    if (team === -1) {
      const nt = this.teamCount(T) - (p.team === T ? 1 : 0), nct = this.teamCount(CT) - (p.team === CT ? 1 : 0);
      team = nt < nct ? T : nct < nt ? CT : (Math.random() < 0.5 ? T : CT);
    }
    if (team === p.team) return;
    if (team !== SPEC && this.teamCount(team) >= RULES.maxPerTeam) {
      this.sendPrivate(p, { e: 'info', k: 'teamfull' });
      return;
    }
    if (p.alive) {
      this.dropOnDeath(p);
      p.alive = false;
      p.deaths += team === SPEC ? 0 : 1;
      this.broadcastEvent({ e: 'kill', k: 0, v: p.id, w: 'world', hs: 0 });
    }
    p.team = team;
    p.rounds = 0;
    p.sim = newSimState();
    p.armor = 0; p.helmet = false; p.defuser = false;
    this.rosterDirty = true;
    this.broadcastEvent({ e: 'info', k: 'team', n: p.name, t: team });
    if (this.phase === PHASE.WARMUP && team !== SPEC) p.respawnAt = this.time + 500;
    else if (this.phase === PHASE.FREEZE && team !== SPEC) this.spawnPlayer(p, true);
    this.checkTeamsForWarmup();
  }

  // ---------------------------------------------------------------- spawning

  findSpawn(p, taken) {
    const spots = this.world.spawns[p.team];
    const order = [...spots.keys()].sort(() => Math.random() - 0.5);
    const free = (o) => {
      const tr = this.world.playerTrace(o, o, 0, null);
      if (tr.startsolid) return false;
      for (const q of taken) {
        if (Math.abs(q[0] - o[0]) < 33 && Math.abs(q[1] - o[1]) < 33 && Math.abs(q[2] - o[2]) < 73) return false;
      }
      return true;
    };
    for (const i of order) {
      const o = [spots[i].origin[0], spots[i].origin[1], spots[i].origin[2] + 1];
      if (free(o)) return { origin: o, yaw: spots[i].yaw };
    }
    for (const i of order) {
      for (const r of [48, 96]) for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const base = spots[i].origin;
        const o = [base[0] + Math.cos(ang) * r, base[1] + Math.sin(ang) * r, base[2] + 1];
        if (free(o)) {
          // make sure there is floor below and a clear path from the spawn point
          const tr = this.world.playerTrace([base[0], base[1], base[2] + 1], o, 0, null);
          if (tr.fraction === 1) return { origin: o, yaw: spots[i].yaw };
        }
      }
    }
    const s = spots[order[0]];
    return { origin: [s.origin[0], s.origin[1], s.origin[2] + 1], yaw: s.yaw };
  }

  spawnPlayer(p, keepWeapons, taken = null) {
    if (p.team !== T && p.team !== CT) return;
    if (!taken) {
      taken = [];
      for (const q of this.players.values()) if (q !== p && q.alive) taken.push(q.sim.origin);
    }
    const spot = this.findSpawn(p, taken);
    taken.push(spot.origin);
    const old = p.sim;
    const s = newSimState();
    if (keepWeapons && p.alive) {
      s.slots = copySlots(old.slots);
      s.slots[5] = null;
      for (const k of [1, 2]) if (s.slots[k]) delete s.slots[k].na; // the clock restarts from 0
    }
    if (!s.slots[2]) giveWeapon(s, p.team === T ? 'glock' : 'usp');
    s.origin = spot.origin;
    deploy(s, bestWeapon(s)); // also resets the accuracy
    s.lastWeapon = s.slots[2] ? s.slots[2].id : 'knife';
    s.deployEnd = 0; // ready at once
    p.sim = s;
    p.trail = [];
    if (!(keepWeapons && p.alive)) { p.armor = 0; p.helmet = false; p.defuser = false; }
    p.alive = true;
    p.health = 100;
    p.history = [];
    if (this.phase === PHASE.WARMUP) p.money = RULES.warmupMoney;
    p.respawnAt = 0;
    this.sendPrivate(p, { e: 'spawn', yaw: spot.yaw });
    this.rosterDirty = true;
  }

  // ---------------------------------------------------------------- stuck players

  // Remembers where the player walks, one point every few steps.
  leaveTrail(p) {
    const s = p.sim, last = p.trail.at(-1);
    if (s.onground === -1 || s.usehull !== 0) return;
    if (last && Math.hypot(s.origin[0] - last[0], s.origin[1] - last[1], s.origin[2] - last[2]) < TRAIL_STEP) return;
    p.trail.push([...s.origin]);
    if (p.trail.length > TRAIL_MAX) p.trail.shift();
  }

  // Back to the last free point of the trail that is far enough away, or to a spawn point when there is none, or
  // when the player asks again soon after: the trail may be inside the same trap.
  unstuck(p) {
    if (!p.alive) return;
    const ready = Math.max(p.unstuckAt + UNSTUCK_EVERY, p.foughtAt + UNSTUCK_AFTER_FIGHT);
    if (this.time < ready) {
      this.sendPrivate(p, { e: 'unstuck', ok: 0, s: Math.ceil((ready - this.time) / 1000) });
      return;
    }
    const s = p.sim, boxes = this.boxesFor(p);
    let to = null;
    if (this.time - p.unstuckAt > UNSTUCK_AGAIN) {
      while (!to && p.trail.length) {
        const o = p.trail.pop();
        const away = Math.hypot(o[0] - s.origin[0], o[1] - s.origin[1], o[2] - s.origin[2]);
        if (away >= UNSTUCK_AWAY && !this.world.playerTrace(o, o, 0, boxes).startsolid) to = o;
      }
    }
    if (!to) {
      const others = [...this.players.values()].filter((q) => q !== p && q.alive).map((q) => q.sim.origin);
      to = this.findSpawn(p, others).origin;
      p.trail = [];
    }
    copyMoveState({ ...newPlayerState(), origin: to }, s); // standing, at rest
    s.plantStart = 0;
    s.defusing = false;
    if (this.bomb.state === 'planted' && this.bomb.defuser === p.id) this.abortDefuse();
    p.history = [];
    p.unstuckAt = this.time;
    this.sendPrivate(p, { e: 'unstuck', ok: 1 });
  }

  // ---------------------------------------------------------------- rounds

  checkTeamsForWarmup() {
    if (this.stroll) return;
    const hasBoth = this.teamCount(T) > 0 && this.teamCount(CT) > 0;
    if (this.phase === PHASE.WARMUP) {
      if (hasBoth && !this.commencing) {
        this.commencing = true;
        this.phaseEnd = this.time + 3000;
        this.broadcastEvent({ e: 'msg', k: 'commencing' });
      } else if (!hasBoth) {
        this.commencing = false;
      }
    } else if (!hasBoth) {
      this.startWarmup();
    }
  }

  startWarmup() {
    this.phase = PHASE.WARMUP;
    this.commencing = false;
    this.phaseEnd = 0;
    this.bomb = { state: 'none' };
    this.restoreBreakables();
    this.clearItems();
    for (const p of this.players.values()) {
      p.money = RULES.warmupMoney;
      if (p.team !== SPEC && !p.alive) p.respawnAt = this.time + 1000;
    }
    this.broadcastEvent({ e: 'msg', k: 'warmup' });
  }

  restoreBreakables() {
    for (const b of this.world.brushEnts) {
      if (b.breakable) { b.broken = false; b.hp = b.health; }
    }
    this.worldVersion++;
  }

  clearItems() {
    this.grenades.clear();
    this.items.clear();
    this.worldVersion++;
  }

  resetMatch() {
    this.score = { [T]: 0, [CT]: 0 };
    this.lossStreak = { [T]: 0, [CT]: 0 };
    this.round = 0;
    for (const p of this.players.values()) {
      p.money = RULES.startMoney;
      p.kills = 0; p.deaths = 0; p.rounds = 0;
      p.alive = false;
      p.armor = 0; p.helmet = false; p.defuser = false;
      p.sim = newSimState();
    }
    this.rosterDirty = true;
  }

  startRound() {
    this.round++;
    this.cafe.state = {};
    this.cafe.move(this.time);
    this.restoreBreakables();
    this.clearItems();
    this.bomb = { state: 'none' };
    this.phase = PHASE.FREEZE;
    const taken = [];
    const ordered = [...this.players.values()].filter((p) => p.team === T || p.team === CT);
    for (const p of ordered) {
      const wasAlive = p.alive;
      this.spawnPlayer(p, wasAlive, taken);
    }
    this.roundTeams = { [T]: this.teamCount(T), [CT]: this.teamCount(CT) };
    // Hand the bomb to a random terrorist.
    const ts = ordered.filter((p) => p.team === T);
    if (ts.length) {
      const c = ts[crypto.randomInt(0, ts.length)];
      giveWeapon(c.sim, 'c4');
      this.bomb = { state: 'carried', carrier: c.id };
    }
    this.phase = PHASE.FREEZE;
    this.phaseEnd = this.time + RULES.freezeTime * 1000;
    this.buyEnd = this.time + RULES.buyTime * 1000;
    this.broadcastEvent({ e: 'round', n: this.round });
    this.rosterDirty = true;
  }

  endRound(winner, reason) {
    if (this.phase !== PHASE.LIVE && this.phase !== PHASE.FREEZE) return;
    this.phase = PHASE.OVER;
    this.phaseEnd = this.time + RULES.roundEndTime * 1000;
    this.score[winner]++;
    const loser = winner === T ? CT : T;
    const winMoney = reason === 'bombed' || reason === 'defused' ? RULES.winBomb : reason === 'time' ? RULES.winTime : RULES.winElim;
    const lossMoney = Math.min(RULES.lossMax, RULES.lossBase + RULES.lossStep * this.lossStreak[loser]);
    this.lossStreak[loser]++;
    this.lossStreak[winner] = 0;
    for (const p of this.players.values()) {
      if (p.team === winner) this.addMoney(p, winMoney);
      else if (p.team === loser) {
        this.addMoney(p, lossMoney);
        if (loser === T && this.bomb.planted) this.addMoney(p, RULES.plantBonus);
      }
    }
    this.broadcastEvent({ e: 'msg', k: reason, w: winner });
    this.rosterDirty = true;
    countRound([...this.players.values()]);
    if (this.score[winner] >= RULES.winRounds) {
      this.phase = PHASE.MATCHOVER;
      this.phaseEnd = this.time + 10000;
      this.broadcastEvent({ e: 'msg', k: 'matchwin', w: winner });
      for (const p of this.players.values()) if (deservesWin(p, winner)) this.sendPrivate(p, { e: 'quest', q: 'cs' });
    }
  }

  addMoney(p, amount) {
    p.money = Math.max(0, Math.min(RULES.maxMoney, p.money + amount));
  }

  // ---------------------------------------------------------------- damage & death

  applyDamage(victim, attacker, dmg, weapon, group, from, pen = 0.5) {
    if (!victim.alive) return;
    if (attacker && attacker !== victim && attacker.team === victim.team && weapon !== 'bomb') return; // no friendly fire
    let health = dmg;
    const armored = victim.armor > 0 && group !== HITGROUP.LEGS && (group !== HITGROUP.HEAD || victim.helmet);
    if (armored && weapon !== 'fall') {
      let healthDmg = dmg * pen;
      let armorDmg = (dmg - healthDmg) * 0.5;
      if (armorDmg > victim.armor) {
        armorDmg = victim.armor;
        healthDmg = dmg - armorDmg * 2;
        victim.armor = 0;
      } else victim.armor -= armorDmg;
      health = healthDmg;
    }
    victim.armor = Math.max(0, Math.round(victim.armor));
    const dealt = Math.max(1, Math.floor(health));
    victim.health -= dealt;
    if (attacker) victim.foughtAt = this.time;
    this.sendPrivate(victim, { e: 'hurt', d: dealt, f: from ? [r2(from[0]), r2(from[1]), r2(from[2])] : null });
    if (attacker && attacker.team !== victim.team) this.sendPrivate(attacker, { e: 'dealt', v: victim.id, d: dealt, hs: group === HITGROUP.HEAD ? 1 : 0, k: victim.health <= 0 ? 1 : 0 });
    if (victim.health <= 0) {
      victim.health = 0;
      this.killPlayer(victim, attacker, weapon, group === HITGROUP.HEAD);
    }
  }

  killPlayer(victim, attacker, weapon, headshot) {
    victim.alive = false;
    victim.deaths++;
    if (attacker && attacker !== victim) {
      if (attacker.team !== victim.team) {
        attacker.kills++;
        this.addMoney(attacker, RULES.killReward);
      } else {
        attacker.kills--;
      }
    }
    this.dropOnDeath(victim);
    if (this.bomb.state === 'planted' && this.bomb.defuser === victim.id) this.abortDefuse();
    this.broadcastEvent({ e: 'kill', k: attacker ? attacker.id : 0, v: victim.id, w: weapon, hs: headshot ? 1 : 0 });
    if (this.phase === PHASE.WARMUP) victim.respawnAt = this.time + RULES.warmupRespawn * 1000;
    this.rosterDirty = true;
  }

  dropOnDeath(p) {
    const s = p.sim;
    const pos = [s.origin[0], s.origin[1], s.origin[2]];
    holster(s);
    if (s.slots[5]) {
      s.slots[5] = null;
      this.dropBomb(pos);
    }
    const gun = s.slots[1] || s.slots[2];
    if (gun && this.phase !== PHASE.WARMUP) this.spawnItem({ ...gun }, pos, [0, 0, 0]);
    s.slots[1] = null; s.slots[2] = null;
  }

  // by: the player who threw it away on purpose, who does not pick it up again at once
  dropBomb(pos, off = [0, 0, 0], by = 0) {
    const ground = this.landingSpot(pos, off);
    this.bomb = { state: 'dropped', pos: ground, by, born: this.time };
    this.broadcastEvent({ e: 'bomb', s: 'dropped', p: ground });
  }

  dropToFloor(pos) {
    const end = [pos[0], pos[1], pos[2] - 512];
    const tr = this.world.traceLine([pos[0], pos[1], pos[2]], end);
    return [pos[0], pos[1], tr.endpos[2] + 2];
  }

  // Where something thrown from pos over the horizontal distance off comes to rest: in front of a wall, never inside.
  landingSpot(pos, off) {
    const end = [pos[0] + off[0], pos[1] + off[1], pos[2]];
    const tr = this.world.traceLine(pos, end);
    return this.dropToFloor(tr.fraction < 1 ? [tr.endpos[0] - off[0] * 0.04, tr.endpos[1] - off[1] * 0.04, tr.endpos[2]] : end);
  }

  spawnItem(item, pos, vel) {
    const p = this.landingSpot(pos, [vel[0] * 0.25, vel[1] * 0.25]);
    delete item.na; // a cooldown on the clock of the player who dropped it
    const id = this.nextItemId++;
    this.items.set(id, { id, item, pos: p, born: this.time });
    this.worldVersion++;
    return id;
  }

  abortDefuse() {
    if (this.bomb.state !== 'planted') return;
    this.bomb.defuser = 0;
    this.bomb.defuseStart = 0;
    this.bomb.defuseEnd = 0;
  }

  // ---------------------------------------------------------------- commands

  handleCmds(p, list) {
    if (!Array.isArray(list)) return;
    for (const c of list.slice(0, 64)) {
      if (!Array.isArray(c) || c.length < 6 || !c.every((v) => typeof v === 'number')) continue;
      const seq = c[0] | 0;
      if (seq <= p.lastSeq) continue;
      if (p.credit < 1) continue; // more commands than real time allows: drop
      p.credit -= 1;
      p.lastSeq = seq;
      const pitch = Number(c[1]), yaw = Number(c[2]);
      if (!Number.isFinite(pitch) || !Number.isFinite(yaw)) continue;
      const cmd = {
        seq,
        pitch: Math.max(-89, Math.min(89, pitch)),
        yaw: ((yaw % 360) + 360) % 360,
        buttons: (c[3] | 0) & 0xffff,
        slot: [0, 1, 2, 3, 4, 5].includes(c[4] | 0) ? (c[4] | 0) : 0,
        rt: Number(c[5]) || 0,
      };
      p.pitch = cmd.pitch; p.yaw = cmd.yaw;
      if (p.alive) this.runCmd(p, cmd);
    }
  }

  boxesFor(p) {
    const boxes = [];
    for (const q of this.players.values()) {
      if (q === p || !q.alive) continue;
      const o = q.sim.origin;
      const so = p.sim.origin;
      if (Math.abs(o[0] - so[0]) > 200 || Math.abs(o[1] - so[1]) > 200 || Math.abs(o[2] - so[2]) > 200) continue;
      const b = playerBox(o, q.sim.usehull === 1);
      b.id = q.id;
      boxes.push(b);
    }
    return boxes;
  }

  runCmd(p, cmd) {
    const frozen = this.phase === PHASE.FREEZE || this.phase === PHASE.MATCHOVER;
    const ctx = {
      world: this.world,
      boxes: this.boxesFor(p),
      frozen,
      unarmed: this.stroll,
      seed: p.seed,
      inBombTarget: p.team === T && this.phase === PHASE.LIVE ? (o) => !!this.world.inBombTarget(o) : null,
      bomb: p.team === CT && this.bomb.state === 'planted' && this.phase === PHASE.LIVE ? this.bomb.pos : null,
    };
    const usePressed = (cmd.buttons & BTN.USE) && !(p.sim.prevButtons & BTN.USE);
    const evs = simulateCmd(p.sim, cmd, ctx);
    this.leaveTrail(p);
    if (usePressed && !p.sim.defusing && !p.sim.plantStart && (this.phase === PHASE.LIVE || this.phase === PHASE.WARMUP)) {
      const action = this.cafe.action(p.sim, cmd, this.time);
      if (action ? this.cafe.use(action, this.time, this.players) : this.doors.use(p.sim, cmd, this.time, this.players, this.people?.all)) this.worldVersion++;
    }
    for (const ev of evs) {
      switch (ev.type) {
        case 'throw': this.grenades.launch(p, ev, cmd); break;
        case 'pin': case 'shield': this.broadcastEvent({ e: 'snd', p: p.id, s: ev.type }); break;
        case 'fire': p.foughtAt = this.time; this.handleFire(p, ev, cmd.rt); break;
        case 'knife': p.foughtAt = this.time; this.handleKnife(p, ev, cmd.rt); break;
        case 'land':
          if (ev.vel > 500) {
            const dmg = (ev.vel - 500) * (100 / 600) * 1.25;
            this.applyDamage(p, null, dmg, 'fall', HITGROUP.GENERIC, null);
          }
          if (ev.vel > 300) this.broadcastEvent({ e: 'snd', p: p.id, s: 'land' });
          break;
        case 'drop': {
          const { forward } = this.forwardOf(cmd);
          const pos = [p.sim.origin[0], p.sim.origin[1], p.sim.origin[2] + 16];
          if (ev.item.id === 'c4') this.dropBomb(pos, [forward[0] * 48, forward[1] * 48], p.id);
          else this.spawnItem(ev.item, pos, [forward[0] * 300, forward[1] * 300, 0]);
          break;
        }
        case 'plant': this.plantBomb(p, ev.origin); break;
        case 'reload': this.broadcastEvent({ e: 'snd', p: p.id, s: 'reload', w: ev.weapon }); break;
        case 'dry': this.broadcastEvent({ e: 'snd', p: p.id, s: 'dry' }); break;
        case 'silencer': this.broadcastEvent({ e: 'snd', p: p.id, s: 'silencer' }); break;
        case 'plantStart': this.broadcastEvent({ e: 'snd', p: p.id, s: 'plant' }); break;
        default: break;
      }
    }
    // Defuse bookkeeping
    if (this.bomb.state === 'planted') {
      if (p.sim.defusing && p.team === CT) {
        if (!this.bomb.defuser) {
          this.bomb.defuser = p.id;
          this.bomb.defuseStart = this.time;
          this.bomb.defuseEnd = this.time + (p.defuser ? RULES.defuseTimeKit : RULES.defuseTime) * 1000;
          this.broadcastEvent({ e: 'snd', p: p.id, s: 'defuse' });
        }
      } else if (this.bomb.defuser === p.id) this.abortDefuse();
    }
  }

  forwardOf(cmd) {
    const y = cmd.yaw * Math.PI / 180;
    return { forward: [Math.cos(y), Math.sin(y), 0] };
  }

  // Positions of the other players at time `rt` (lag compensation).
  rewind(shooter, rt) {
    const now = this.time;
    const t = Math.max(now - MAX_UNLAG_MS, Math.min(now, rt || now));
    const out = [];
    for (const q of this.players.values()) {
      if (q === shooter || !q.alive) continue;
      let origin = q.sim.origin, ducked = q.sim.usehull === 1;
      let yaw = q.yaw, guarded = shieldActive(q.sim);
      const h = q.history;
      if (t < now && h.length) {
        // history is ordered by time; find the bracketing samples
        let i = h.length - 1;
        while (i > 0 && h[i].t > t) i--;
        const a = h[i], b = h[Math.min(i + 1, h.length - 1)];
        const pose = t - a.t <= b.t - t ? a : b;
        yaw = pose.yaw;
        guarded = pose.guarded;
        if (a.t <= t && b.t >= t && b !== a) {
          const f = (t - a.t) / (b.t - a.t);
          origin = [a.o[0] + (b.o[0] - a.o[0]) * f, a.o[1] + (b.o[1] - a.o[1]) * f, a.o[2] + (b.o[2] - a.o[2]) * f];
          ducked = f < 0.5 ? a.dk : b.dk;
        } else if (a.t > t) {
          origin = a.o; ducked = a.dk;
        } else {
          origin = a.o; ducked = a.dk;
        }
      }
      out.push({ p: q, origin, ducked, yaw, guarded });
    }
    return out;
  }

  handleFire(p, ev, rt) {
    // All pellets use the same lag-compensated poses and consume one shell.
    const targets = this.rewind(p, rt);
    this.traceShot(p, ev, targets, ev.dir);
    if (ev.pellets) for (const dir of ev.pellets) this.traceShot(p, ev, targets, dir, true);
  }

  traceShot(p, ev, targets, dir, pellet = false) {
    const def = WEAPONS[ev.weapon];
    // silencer and burst rounds change damage and range; ev comes from our own simulateCmd
    const baseDmg = ev.dmg ?? def.dmg, rangeMod = ev.range ?? def.range;
    let start = ev.eye;
    const maxDist = 8192;
    let travelled = 0;
    const skip = new Set();
    let endpoint = null;
    let hitKind = 0;
    for (let pass = 0; pass < 6; pass++) {
      const remain = maxDist - travelled;
      const end = [start[0] + dir[0] * remain, start[1] + dir[1] * remain, start[2] + dir[2] * remain];
      const tr = this.world.traceLine(start, end, skip);
      const wallDist = tr.fraction * remain;
      let best = null;
      for (const tg of targets) {
        if (!tg.p.alive) continue;
        const h = shieldHit(start, dir, tg, wallDist) || rayPlayer(start, dir, tg.origin, tg.ducked, wallDist);
        if (h && (!best || h.t < best.t)) best = { ...h, tg };
      }
      if (best) {
        const dist = travelled + best.t;
        const pos = [start[0] + dir[0] * best.t, start[1] + dir[1] * best.t, start[2] + dir[2] * best.t];
        if (best.shield) {
          endpoint = pos;
          hitKind = 3;
          this.broadcastEvent({ e: 'block', at: pos.map(r2), p: best.tg.p.id, quiet: pellet });
          break;
        }
        const dmg = baseDmg * Math.pow(rangeMod, dist / 500) * HITGROUP_MULT[best.group];
        endpoint = pos;
        hitKind = 2;
        this.broadcastEvent({ e: 'blood', p: pos.map(r2), d: dir.map((v) => r2(v)), v: best.tg.p.id, a: p.id, q: ev.seq });
        this.applyDamage(best.tg.p, p, dmg, def.id, best.group, ev.eye, def.pen);
        break;
      }
      if (tr.ent >= 100000) {
        const b = this.world.brushEnts[tr.ent - 100000];
        if (b && b.breakable && !b.broken) {
          b.hp -= baseDmg;
          if (b.hp <= 0) {
            b.broken = true;
            this.worldVersion++;
            this.broadcastEvent({ e: 'glass', i: b.index, p: tr.endpos.map(r2) });
            skip.add(b.index);
            travelled += wallDist;
            start = [tr.endpos[0] + dir[0], tr.endpos[1] + dir[1], tr.endpos[2] + dir[2]];
            continue;
          }
        }
      }
      if (tr.fraction < 1) {
        endpoint = tr.endpos;
        hitKind = tr.sky ? 4 : 1;
      } else {
        endpoint = end;
      }
      break;
    }
    if (!endpoint) endpoint = [start[0] + dir[0] * 64, start[1] + dir[1] * 64, start[2] + dir[2] * 64];
    const shot = { e: 'shot', p: p.id, w: def.id, s: ev.eye.map(r2), d: endpoint.map(r2), h: hitKind, q: ev.seq };
    if (ev.sil) shot.sl = 1;
    if (pellet) shot.pellet = 1;
    this.broadcastEvent(shot);
  }

  handleKnife(p, ev, rt) {
    const range = ev.kind === 'slash' ? 48 : 32;
    const dmgBase = ev.kind === 'slash' ? 15 : 65;
    const targets = this.rewind(p, rt);
    const tr = this.world.traceLine(ev.eye, [ev.eye[0] + ev.dir[0] * range, ev.eye[1] + ev.dir[1] * range, ev.eye[2] + ev.dir[2] * range]);
    const wallDist = tr.fraction * range;
    let best = null;
    for (const tg of targets) {
      // ray first, then a fat test (CS falls back to a hull trace when the line misses)
      let h = shieldHit(ev.eye, ev.dir, tg, wallDist) || rayPlayer(ev.eye, ev.dir, tg.origin, tg.ducked, wallDist);
      if (!h) {
        const top = tg.origin[2] + (tg.ducked ? 18 : 36), bot = tg.origin[2] - (tg.ducked ? 18 : 36);
        for (let k = 1; k <= 4 && !h; k++) {
          const d = (range * k) / 4;
          if (d > wallDist + 8) break;
          const px = ev.eye[0] + ev.dir[0] * d, py = ev.eye[1] + ev.dir[1] * d, pz = ev.eye[2] + ev.dir[2] * d;
          if (Math.hypot(px - tg.origin[0], py - tg.origin[1]) < 22 && pz > bot - 8 && pz < top + 8) h = { t: d, group: HITGROUP.CHEST };
        }
      }
      if (h && (!best || h.t < best.t)) best = { ...h, tg };
    }
    if (best) {
      if (best.shield) {
        const at = ev.eye.map((v, i) => r2(v + best.t * ev.dir[i]));
        this.broadcastEvent({ e: 'block', at, p: best.tg.p.id });
        return;
      }
      let dmg = dmgBase;
      if (ev.kind === 'stab') {
        const vy = best.tg.p.yaw * Math.PI / 180;
        const vf = [Math.cos(vy), Math.sin(vy)];
        const flat = Math.hypot(ev.dir[0], ev.dir[1]) || 1;
        if ((vf[0] * ev.dir[0] + vf[1] * ev.dir[1]) / flat > 0.6) dmg *= 3;
      }
      const pos = [ev.eye[0] + ev.dir[0] * best.t, ev.eye[1] + ev.dir[1] * best.t, ev.eye[2] + ev.dir[2] * best.t];
      this.broadcastEvent({ e: 'blood', p: pos.map(r2), d: ev.dir.map(r2), v: best.tg.p.id });
      this.broadcastEvent({ e: 'snd', p: p.id, s: 'knifehit' });
      this.applyDamage(best.tg.p, p, dmg, 'knife', HITGROUP.GENERIC, ev.eye, 0.85);
    } else if (tr.fraction < 1 && !tr.sky) {
      this.broadcastEvent({ e: 'snd', p: p.id, s: 'knifewall' });
    } else {
      this.broadcastEvent({ e: 'snd', p: p.id, s: 'knife' });
    }
  }

  plantBomb(p, origin) {
    if (this.phase !== PHASE.LIVE || p.team !== T || this.bomb.state !== 'carried' || this.bomb.carrier !== p.id) return;
    const pos = this.dropToFloor([origin[0], origin[1], origin[2]]);
    const site = this.world.inBombTarget(origin);
    this.bomb = {
      state: 'planted', planted: true, pos, planter: p.id, site: site ? site.index : -1,
      explodeAt: this.time + RULES.bombTimer * 1000, defuser: 0, defuseStart: 0, defuseEnd: 0,
    };
    this.addMoney(p, 300);
    this.broadcastEvent({ e: 'bomb', s: 'planted', p: pos.map(r2) });
    this.broadcastEvent({ e: 'msg', k: 'planted' });
    this.rosterDirty = true;
  }

  // ---------------------------------------------------------------- buying

  canBuy(p) {
    if (!p.alive || (p.team !== T && p.team !== CT)) return 'dead';
    if (this.phase === PHASE.WARMUP) return null;
    if (this.phase !== PHASE.FREEZE && this.phase !== PHASE.LIVE) return 'time';
    if (this.time > this.buyEnd) return 'time';
    return this.world.inBuyZone(p.team, p.sim.origin) ? null : 'zone';
  }

  buy(p, what) {
    const err = this.canBuy(p);
    if (err) return this.sendPrivate(p, { e: 'buy', ok: 0, r: err });
    const s = p.sim;
    const fail = (r) => this.sendPrivate(p, { e: 'buy', ok: 0, r });
    if (WEAPONS[what] && WEAPONS[what].price > 0) {
      const def = WEAPONS[what];
      if (def.team && def.team !== p.team) return fail('team');
      if (p.money < def.price) return fail('money');
      const cur = s.slots[def.slot];
      if (s.pin || s.thrown || s.plantStart) return fail('busy');
      if (def.slot === 4) {
        if ((cur?.counts[what] || 0) >= def.limit) return fail('owned');
        giveWeapon(s, what);
      } else if (what === 'shield') {
        if (hasShield(s)) return fail('owned');
        if (cur || s.slots[2]?.id === 'elite') return fail('incompatible');
        giveWeapon(s, what);
        deploy(s, bestWeapon(s));
      } else if (hasShield(s) && (def.slot === 1 || what === 'elite')) {
        return fail('incompatible');
      } else if (cur && cur.id === what) {
        // already owned: refill ammo
        if (cur.reserve >= def.reserve) return fail('owned');
        cur.reserve = def.reserve;
      } else {
        if (cur && this.phase !== PHASE.WARMUP) {
          const { forward } = this.forwardOf({ yaw: p.yaw });
          holster(s);
          this.spawnItem({ ...cur }, [s.origin[0], s.origin[1], s.origin[2] + 16], [forward[0] * 200, forward[1] * 200, 0]);
        }
        giveWeapon(s, what);
        deploy(s, what);
      }
      p.money -= def.price;
      this.sendPrivate(p, { e: 'buy', ok: 1, i: what });
      return;
    }
    if (what === 'vest') {
      if (p.armor >= 100) return fail('owned');
      if (p.money < EQUIP.vest.price) return fail('money');
      p.money -= EQUIP.vest.price;
      p.armor = 100;
    } else if (what === 'vesthelm') {
      if (p.armor >= 100 && p.helmet) return fail('owned');
      const price = equipPrice('vesthelm', p.armor);
      if (p.money < price) return fail('money');
      p.money -= price;
      p.armor = 100;
      p.helmet = true;
    } else if (what === 'defuser') {
      if (p.team !== CT) return fail('team');
      if (p.defuser) return fail('owned');
      if (p.money < EQUIP.defuser.price) return fail('money');
      p.money -= EQUIP.defuser.price;
      p.defuser = true;
    } else return fail('unknown');
    this.sendPrivate(p, { e: 'buy', ok: 1, i: what });
  }

  // ---------------------------------------------------------------- tick

  step() {
    this.tick++;
    this.time = this.tick * TICK_MS;

    for (const p of this.players.values()) {
      if (p.credit < MAX_CREDIT) p.credit = Math.min(MAX_CREDIT, p.credit + 1);
      if (p.alive) {
        p.history.push({ t: this.time, o: [p.sim.origin[0], p.sim.origin[1], p.sim.origin[2]], dk: p.sim.usehull === 1, guarded: shieldActive(p.sim), yaw: p.yaw });
        if (p.history.length > 40) p.history.shift();
      }
    }

    this.checkIdle();
    if (this.cafe.step(this.time, this.players)) this.worldVersion++;
    if (this.doors.step(this.time, this.players, this.people?.all)) this.worldVersion++;
    this.grenades.step();
    this.updatePhase();
    this.updateItems();

    if (this.tick % SNAPSHOT_EVERY === 0) this.sendSnapshots();
  }

  updatePhase() {
    const now = this.time;
    switch (this.phase) {
      case PHASE.WARMUP:
        for (const p of this.players.values()) {
          if (!p.alive && p.team !== SPEC && p.respawnAt && now >= p.respawnAt) this.spawnPlayer(p, false);
        }
        if (this.commencing && now >= this.phaseEnd) {
          this.commencing = false;
          this.resetMatch();
          this.startRound();
        }
        break;
      case PHASE.FREEZE:
        if (now >= this.phaseEnd) {
          this.phase = PHASE.LIVE;
          this.phaseEnd = now + RULES.roundTime * 1000;
          this.broadcastEvent({ e: 'msg', k: 'go' });
        }
        break;
      case PHASE.LIVE: {
        const tAlive = this.aliveCount(T), ctAlive = this.aliveCount(CT);
        if (this.bomb.state === 'planted') {
          if (this.bomb.defuser) {
            const d = this.players.get(this.bomb.defuser);
            if (!d || !d.alive) this.abortDefuse();
            else if (now >= this.bomb.defuseEnd) {
              this.bomb.state = 'defused';
              this.broadcastEvent({ e: 'bomb', s: 'defused', p: this.bomb.pos.map(r2) });
              this.endRound(CT, 'defused');
              break;
            }
          }
          if (now >= this.bomb.explodeAt) {
            this.explodeBomb();
            if (this.phase === PHASE.LIVE) this.endRound(T, 'bombed');
            break;
          }
          if (ctAlive === 0 && this.roundTeams[CT] > 0) { this.endRound(T, 'elim'); break; }
        } else {
          if (ctAlive === 0 && this.roundTeams[CT] > 0) { this.endRound(T, 'elim'); break; }
          if (tAlive === 0 && this.roundTeams[T] > 0) { this.endRound(CT, 'elim'); break; }
          if (now >= this.phaseEnd) { this.endRound(CT, 'time'); break; }
        }
        break;
      }
      case PHASE.OVER:
        if (this.bomb.state === 'planted' && now >= this.bomb.explodeAt) this.explodeBomb();
        if (now >= this.phaseEnd) this.startRound();
        break;
      case PHASE.MATCHOVER:
        if (now >= this.phaseEnd) {
          this.resetMatch();
          this.startRound();
        }
        break;
      default: break;
    }
  }

  explodeBomb() {
    const pos = this.bomb.pos;
    this.bomb.state = 'exploded';
    this.broadcastEvent({ e: 'bomb', s: 'exploded', p: pos.map(r2) });
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const o = p.sim.origin;
      const d = Math.hypot(o[0] - pos[0], o[1] - pos[1], o[2] - pos[2]);
      if (d >= RULES.bombRadius) continue;
      const dmg = RULES.bombDamage * (1 - d / RULES.bombRadius);
      this.applyDamage(p, null, dmg, 'bomb', HITGROUP.CHEST, pos, 0.5);
    }
    // the blast shatters every window
    for (const b of this.world.brushEnts) {
      if (!b.breakable || b.broken) continue;
      const c = [(b.mins[0] + b.maxs[0]) / 2, (b.mins[1] + b.maxs[1]) / 2, (b.mins[2] + b.maxs[2]) / 2];
      if (Math.hypot(c[0] - pos[0], c[1] - pos[1], c[2] - pos[2]) < RULES.bombRadius * 0.6) {
        b.broken = true;
        this.broadcastEvent({ e: 'glass', i: b.index, p: c.map(r2) });
      }
    }
    this.worldVersion++;
  }

  updateItems() {
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const o = p.sim.origin;
      const near = (pos) => Math.hypot(pos[0] - o[0], pos[1] - o[1]) < ITEM_PICKUP_RADIUS && pos[2] > o[2] - 60 && pos[2] < o[2] + 40;
      if (this.bomb.state === 'dropped' && p.team === T && near(this.bomb.pos)
        && !(this.bomb.by === p.id && this.time - this.bomb.born < 500)) {
        giveWeapon(p.sim, 'c4');
        this.bomb = { state: 'carried', carrier: p.id };
        this.sendPrivate(p, { e: 'pickup', i: 'c4' });
        this.broadcastEvent({ e: 'bomb', s: 'pickup' });
        this.rosterDirty = true;
      }
      for (const it of this.items.values()) {
        if (this.time - it.born < 500) continue;
        if (!near(it.pos)) continue;
        const def = WEAPONS[it.item.id];
        if (!def || p.sim.slots[def.slot] || p.sim.pin || p.sim.thrown || p.sim.plantStart) continue;
        if (def.id === 'shield' && p.sim.slots[2]?.id === 'elite') continue;
        if (def.id === 'elite' && hasShield(p.sim)) continue;
        p.sim.slots[def.slot] = { ...it.item };
        if (p.sim.weapon === 'knife' || (def.slot === 1 && p.sim.weapon !== 'c4' && WEAPONS[p.sim.weapon].slot === 2)) deploy(p.sim, def.id);
        this.items.delete(it.id);
        this.worldVersion++;
        this.sendPrivate(p, { e: 'pickup', i: def.id });
      }
    }
    if (this.bomb.state === 'carried') {
      // safety net: the carrier vanished without going through dropOnDeath
      const c = this.players.get(this.bomb.carrier);
      if (!c || !c.alive || !c.sim.slots[5]) this.bomb = { state: 'none' };
    }
  }

  // ---------------------------------------------------------------- networking

  broadcastEvent(ev) { this.events.push(ev); }

  sendPrivate(p, ev) { p.events.push(ev); }

  // showBomb: who carries the bomb is a secret of the terrorists
  rosterMessage(showBomb) {
    const list = [];
    for (const p of this.players.values()) {
      list.push([p.id, p.name, p.team, p.kills, p.deaths, p.alive ? 1 : 0, Math.round(p.ping), showBomb && p.sim.slots[5] && p.team === T ? 1 : 0, p.away ? 1 : 0, ...(p.look ? [p.look] : [])]); // look: on the campus only
    }
    return JSON.stringify({ t: 'r', l: list });
  }

  bodyFlags(p) {
    const s = p.sim;
    let f = 0;
    if (s.usehull === 1) f |= 1;
    if (s.onground !== -1) f |= 2;
    if (s.reloadEnd || s.silEnd > s.time) f |= 4; // reloading or screwing the silencer: same arm animation
    if (s.plantStart) f |= 8;
    if (s.defusing) f |= 16;
    if (s.zoom) f |= 32;
    if (s.slots[5]) f |= 64;
    if (s.movetype === 1) f |= 128;
    if (p.defuser) f |= 256;
    const it = currentItem(s);
    if (it && it.sil) f |= 512;
    if (hasShield(s) && s.weapon !== 'c4') f |= EQUIPMENT_FLAGS.CARRY;
    if (s.shieldUp) f |= EQUIPMENT_FLAGS.GUARD;
    if (s.pin) f |= EQUIPMENT_FLAGS.PIN;
    if (s.thrown) f |= EQUIPMENT_FLAGS.THROW;
    return f;
  }

  sendSnapshots() {
    const bodies = [];
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const s = p.sim;
      bodies.push([p.id, r2(s.origin[0]), r2(s.origin[1]), r2(s.origin[2]), r2(p.yaw), r2(p.pitch), this.bodyFlags(p), WEAPON_INDEX[s.weapon] ?? 0,
        Math.round(s.velocity[0]), Math.round(s.velocity[1]), Math.round(s.velocity[2]), r2(s.viewOfs)]);
    }
    const b = this.bomb;
    const bomb = { s: b.state };
    if (b.pos) bomb.p = b.pos.map(r2);
    if (b.state === 'planted') { bomb.et = b.explodeAt; bomb.df = b.defuser; bomb.ds = b.defuseStart; bomb.de = b.defuseEnd; }
    if (b.state === 'carried') bomb.c = b.carrier;
    const g = { ph: this.phase, pe: this.phaseEnd, rn: this.round, sc: [this.score[T], this.score[CT]], be: this.buyEnd, b: bomb, wv: this.worldVersion };
    const shared = JSON.stringify({ tk: this.tick, tm: this.time, pl: bodies, gr: this.grenades.snapshot(), g, ev: this.events });
    this.events = [];
    const sharedBody = shared.slice(1, -1);

    let roster = null;
    if (this.rosterDirty || this.time - this.lastRosterSent > 1000) {
      roster = { full: this.rosterMessage(true), ct: this.rosterMessage(false) };
      this.rosterDirty = false;
      this.lastRosterSent = this.time;
    }
    let worldState = null;
    for (const p of this.players.values()) {
      if (p.ws.readyState !== 1) continue;
      const priv = { ack: p.lastSeq, hp: p.health, ar: p.armor, hm: p.helmet ? 1 : 0, mn: p.money, kit: p.defuser ? 1 : 0, al: p.alive ? 1 : 0, tm2: p.team };
      if (p.alive) priv.me = packSimState(p.sim);
      this.addPrivate(p, priv);
      if (p.events.length) { priv.pev = p.events; p.events = []; }
      if (p.lastWorldVersion !== this.worldVersion) {
        if (!worldState) {
          const broken = this.world.brushEnts.filter((x) => x.broken).map((x) => x.index);
          const items = [...this.items.values()].map((it) => [it.id, it.item.id, r2(it.pos[0]), r2(it.pos[1]), r2(it.pos[2]), it.item.sil ? 1 : 0]);
          worldState = { broken, items, cafe: this.cafe.state, doors: this.doors.state };
        }
        priv.ws = worldState;
        p.lastWorldVersion = this.worldVersion;
      }
      const msg = '{"t":"s",' + sharedBody + ',' + JSON.stringify(priv).slice(1);
      try {
        if (p.ws.bufferedAmount < 1 << 20) p.ws.send(msg);
        if (roster) p.ws.send(p.team === CT ? roster.ct : roster.full);
      } catch { /* socket closing */ }
    }
  }

  // More for one player only, in a kind of room that has some.
  addPrivate() {}

  // ---------------------------------------------------------------- messages

  onMessage(p, msg) {
    if (!this.players.has(p.id)) return; // removed, but the connection is not closed yet
    switch (msg.t) {
      case 'c': this.handleCmds(p, msg.c); break;
      case 'input': p.lastInput = this.time; break;
      case 'team': this.setTeam(p, msg.team); break;
      case 'buy': if (typeof msg.i === 'string') this.buy(p, msg.i); break;
      case 'chat': this.chat(p, msg); break;
      case 'unstuck': this.unstuck(p); break;
      case 'ping':
        if (Number.isFinite(msg.rtt)) p.ping = Math.max(0, Math.min(9999, msg.rtt));
        try { p.ws.send(JSON.stringify({ t: 'pong', c: msg.c, tm: this.time })); } catch { /* ignore */ }
        break;
      default: break;
    }
  }

  chat(p, msg) {
    const now = Date.now();
    p.chatTokens = Math.min(5, p.chatTokens + (now - (p.lastChat || now)) / 1000);
    p.lastChat = now;
    if (p.chatTokens < 1) return;
    p.chatTokens -= 1;
    let text = (typeof msg.m === 'string' ? msg.m : '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!text) return;
    if (text.length > 120) text = text.slice(0, 120);
    const teamOnly = !!msg.team;
    const out = JSON.stringify({ t: 'chat', id: p.id, n: p.name, tm: p.team, m: text, to: teamOnly ? 1 : 0, d: p.alive ? 0 : 1 });
    for (const q of this.players.values()) {
      if (teamOnly && q.team !== p.team) continue;
      try { q.ws.send(out); } catch { /* ignore */ }
    }
  }

  welcome(p) {
    return {
      t: 'welcome', id: p.id, code: this.code, seed: p.seed, tm: this.time, tk: this.tick,
      name: p.name, map: this.mapId, stroll: this.stroll ? 1 : 0,
    };
  }
}
