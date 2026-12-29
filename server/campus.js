// The open campus: everyone walks around unarmed, among its people. A room without teams, rounds, weapons or damage.
import { TEAM } from '../shared/constants.js';
import { CAMPUS, LOOKS, findPc, isLook } from '../shared/campus.js';
import { newSimState } from '../shared/sim.js';
import { Room } from './room.js';
import { People } from './people.js';
import { gradeExam, startExam } from './quests.js';

const PEOPLE_EVERY = 8; // ticks between two positions of the people: 8 times a second

export class Campus extends Room {
  constructor(code, map, options = {}) {
    super(code, map, { ...options, stroll: true });
    this.maxPlayers = CAMPUS.maxPlayers;
    this.pc = findPc(map.entities);
    this.people = new People(map.entities, (p, text) => this.broadcastEvent({ e: 'say', n: p.id, s: text }));
  }

  // at: 'pc' to come back in front of the computer that runs Counter-Strike. look: the character they chose
  addPlayer(ws, name, at, look) {
    const p = super.addPlayer(ws, name);
    if (!p) return null;
    p.look = isLook(look) ? look : LOOKS[p.id % LOOKS.length][0];
    p.team = TEAM.T; // everyone is a student here
    this.spawnPlayer(p, at === 'pc' && this.pc);
    return p;
  }

  spawnPlayer(p, pc = null) {
    const taken = [...this.players.values()].filter((q) => q !== p && q.alive).map((q) => q.sim.origin);
    const free = pc && taken.every((o) => Math.hypot(o[0] - pc.stand[0], o[1] - pc.stand[1]) > 33);
    const spot = free ? { origin: pc.stand, yaw: pc.yaw } : this.findSpawn(p, taken);
    p.sim = newSimState();
    p.sim.origin = [...spot.origin];
    p.trail = [];
    p.alive = true;
    p.health = 100;
    p.history = [];
    this.sendPrivate(p, { e: 'spawn', yaw: spot.yaw });
    this.rosterDirty = true;
  }

  setTeam() { /* no teams */ }
  buy() { /* nothing to buy */ }
  applyDamage() { /* nobody gets hurt */ }

  step() {
    if (this.players.size) {
      this.people.step(this.players, this.time);
      if (this.tick % PEOPLE_EVERY === 0 && this.doors.serve(this.people.all, (p, d) => this.people.on(p, p.s + d), this.time, this.players)) this.worldVersion++;
    }
    super.step();
  }

  addPrivate(p, priv) {
    if (this.tick % PEOPLE_EVERY === 0) priv.np = this.people.around(p.sim.origin);
  }

  onMessage(p, msg) {
    if (!this.players.has(p.id)) return; // removed, but the connection is not closed yet
    if (msg.t === 'talk') this.people.talk(msg.n | 0, p);
    else if (msg.t === 'exam' || msg.t === 'answers') {
      const out = msg.t === 'exam' ? startExam(p, msg.s, this.world) : gradeExam(p, msg.a);
      if (out) try { p.ws.send(JSON.stringify(out)); } catch { /* socket closing */ }
    } else super.onMessage(p, msg);
  }

  welcome(p) { return { ...super.welcome(p), people: this.people.roster() }; }
}
