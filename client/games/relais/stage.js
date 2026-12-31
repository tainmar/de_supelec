// The race as one sees it: who holds which glass at every tick, the people around the table, and the camera. Everything is a
// function of the tick of the server, so that a gulp and a clap fall on the beat and not a picture later.
import * as THREE from '/vendor/three.module.js';
import { hasBody, personReady } from '../../render/players.js';
import { LOOKS } from '/shared/campus.js';
import { CHOKED } from './rules.js';
import { EMPTY, FULL, GLASS, SEATS, STAND, spot } from './table.js';
import { Body, atMouth, clamp, smooth } from './people.js';

const SIP = 5, SLAM = 12;                 // ticks: how long the glass stays tilted for the last sip, and until it hits the table
const LIFT = 22;                          // then the next one is up
const AGAIN = 7;                          // for the hand of whoever drinks two in a row to go from one to the other
const PATIENCE = 9000;                    // ms for a body to come; then another one stands in for it
const LOW = new THREE.Vector3(1.6, -9.5, -6), LOW_TILT = 0.12; // where the glass is between two sips, from the mouth
const CROWD = [[-73, -57, 0.5], [-45, -50, 0.18], [-14, -53, 0.05], [15, -51, -0.05], [44, -53, -0.18], [73, -56, -0.5], [-68, -8, 1.25], [70, -6, -1.25]]; // x, z, turned by
// Lying and upright: where the camera is and looks from the place of who drinks, how much it shows across there, and at the end
const VIEW = [{ from: [-40, 112, 106], to: [6, 52, -14], across: 158, all: 170 }, { from: [-34, 112, 108], to: [0, 50, -14], across: 72, all: 100 }];
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q0 = new THREE.Quaternion();
const mix = (a, b, k) => a + (b - a) * k;

// What happened to each glass of one team, kept from the news of the race: when it was taken, when it was finished.
class Line {
  constructor(rules, team) {
    this.rules = rules;
    this.glasses = rules.drinkers.map(() => ({ from: Infinity, to: null, kept: null, sips: [] }));
    this.glasses[0].from = team.beat - 1.5 * rules.paces[team.pace];
    this.told = null;
    this.follow(team);
  }

  follow(team) {
    const { glasses, rules } = this, { told } = team;
    this.team = team;
    glasses.forEach((g, i) => {
      if (i >= team.glass) { g.to = null; g.kept = null; if (i > team.glass) { g.from = Infinity; g.sips = []; } return; }
      if (g.to !== null) return;
      const seen = i === team.glass - 1 && told?.passed !== null && told;
      g.to = seen ? told.tick : -Infinity;
      g.kept = seen ? told.passed : null;
      if (glasses[i + 1]) glasses[i + 1].from = g.to + SLAM + (rules.drinkers[i + 1] === rules.drinkers[i] ? AGAIN : 0);
    });
    if (told && told.tick !== this.told?.tick) {
      const g = glasses[told.passed === null ? team.glass : team.glass - 1], last = g?.sips.at(-1);
      if (g && told.verdict !== CHOKED) g.sips.push({ tick: told.tick, was: last ? last.left : rules.glass, left: told.passed === null ? team.left : 0 });
    }
    if (told?.verdict === CHOKED) this.choked = told.tick;
    this.told = told;
    const now = glasses[team.glass];
    if (now && !now.sips.length && team.left < rules.glass) now.sips.push({ tick: -Infinity, was: team.left, left: team.left }); // seen half empty
  }

  // What is left in a glass, from 0 to 1.
  level(i, tick) {
    const g = this.glasses[i], sip = g.sips.at(-1);
    if (!sip) return g.to === null ? 1 : 0;
    return mix(sip.was, sip.left, smooth((tick - sip.tick) / 11)) / this.rules.glass;
  }

  get every() { return this.rules.paces[this.team.pace]; }
  // From -0.5 to 0.5: where one is between two loud claps, 0 on the clap.
  swing(tick) { const k = (tick - this.team.beat) / this.every; return k - Math.round(k); }
}

export class Stage {
  // table: the one that is always there, whose glasses move here. side: the team that faces the camera
  constructor(scene, table, rules, side, phone) {
    Object.assign(this, { table, rules, side, phone, lines: null, seats: Array(6).fill(null), looks: [], crowd: [], from: performance.now(), shakes: [0, 0], jolt: 0, eye: null, over: null, laugh: 0 });
    this.root = new THREE.Group();
    this.root.position.copy(table.root.position); this.root.quaternion.copy(table.root.quaternion);
    this.root.updateMatrixWorld(true);
    scene.add(this.root);
  }

  // looks: what each of the six places wears; owned: the places whose clothes are those of somebody
  dress(looks, owned) { Object.assign(this, { looks, owned }); }

  // Makes those who can be made, one per picture. True once the six are there.
  gather() {
    const late = performance.now() - this.from > PATIENCE;
    let made = false;
    for (let i = 0; i < 6; i++) {
      const look = this.looks[i], own = this.owned?.includes(i) ?? false, b = this.seats[i];
      if (b && b.look === look && b.own === own) continue;
      if (made || !look || !personReady(look, !late, true, i)) continue;
      b?.dispose();
      made = true;
      this.seats[i] = this.stand(look, i + 11, own, [SEATS[i % 3], this.across(i) ? STAND : -STAND, this.across(i) ? 0 : Math.PI], i);
    }
    const ready = this.seats.every(Boolean);
    if (ready && !made && this.crowd.length < CROWD.length) { // of bodies that are there already: nothing more to download for them.
      const n = this.crowd.length, [x, z, turn] = CROWD[n], worn = [...this.looks, ...this.crowd.map((b) => b.look)], times = (l) => worn.filter((w) => w === l).length;
      const there = LOOKS.map(([l]) => l).filter((l) => hasBody(l) && !/^prof/.test(l)).sort((a, b) => times(a) - times(b)); // the least seen first, and nobody three times: rather a smaller crowd until others come
      if (there.length && times(there[0]) < 2) this.crowd.push(this.stand(there[0], 40 + n * 7, false, [x, z, Math.PI + turn], n));
    }
    return ready;
  }

  across(i) { return Math.floor(i / 3) !== this.side; }

  stand(look, id, own, [x, z, turn], place) {
    const b = new Body(look, id, own);
    b.own = own; b.place = place;
    b.root.position.set(x, 0, z); b.root.rotation.y = turn;
    this.root.add(b.root);
    return b;
  }

  // A new race: everybody full glasses again.
  start(teams) { this.lines = teams.map((t) => new Line(this.rules, t)); this.over = null; this.landed = [0, 1].map((s) => this.lines[s].team.glass); }
  end(won, tick) { this.over = { won, tick }; }

  // One picture, at this tick. land(side, kept): a glass has just hit the table, handed over on the beat or not.
  draw(teams, tick, dt, land) {
    if (!this.lines) return;
    const { glasses } = this.table, { drinkers } = this.rules;
    teams.forEach((team, side) => {
      const line = this.lines[side], mine = side === this.side;
      line.follow(team);
      const n = drinkers.length, at = (i) => (mine ? 0 : 6) + i;
      // on the table first: whoever holds one takes it from there
      for (let i = 0; i < n; i++) {
        const g = glasses.all[at(i)], empty = line.glasses[i].to !== null;
        spot(at(i), empty ? EMPTY : FULL, drinkers, g.at);
        g.turn.identity();
        g.left = clamp(line.level(i, tick));
        g.at.y += 0.45 * Math.abs(Math.sin(this.shakes[side] * 9)) * this.shakes[side];
      }
      while (this.landed[side] < team.glass) {
        const g = line.glasses[this.landed[side]];
        if (this.landed[side] < n - 1 && tick < g.to + SLAM) break;
        this.landed[side]++;
        if (g.to > -Infinity && this.landed[side] < n) { this.shakes[side] = 1; if (mine) this.jolt = Math.max(this.jolt, 0.8); land(side, g.kept); }
      }
      this.shakes[side] *= Math.exp(-dt * 7);
      for (let seat = 0; seat < 3; seat++) { const b = this.seats[side * 3 + seat]; if (b) this.play(b, line, seat, at, tick, dt); }
    });
    const line = this.lines[this.side];
    for (const b of this.crowd) this.cheer(b, line, tick, dt);
    glasses.draw();
  }

  // One of the six at this tick.
  play(b, line, seat, at, tick, dt) {
    const { drinkers } = this.rules, { team } = line, side = b.place < 3 ? 0 : 1, all = this.table.glasses.all, back = b.root.rotation.y !== 0 ? -1 : 1;
    const own = drinkers.map((s, i) => i).filter((i) => drinkers[i] === seat);
    // The glass their hand is on: the one just put down until they let go of it, else the one they drink or drink next.
    let i = own.find((g) => line.glasses[g].to !== null && tick < line.glasses[g].to + SLAM + 7) ?? own.find((g) => line.glasses[g].to === null);
    const last = drinkers.length - 1, crowned = seat === drinkers[last] && line.glasses[last].to !== null;
    if (crowned) i = last;
    const g = i === undefined ? null : line.glasses[i], next = g && g.to === null && (i === team.glass || i === team.glass + 1 && drinkers[team.glass] !== seat);
    const act = { look: 0, clap: null, at: tick * 0.16 + b.place * 1.3 };
    const over = this.over && tick > this.over.tick, won = over && this.over.won !== 1 - side; // both when nobody has lost

    const drinker = drinkers[Math.min(team.glass, last)];
    if (drinker !== seat) act.look = (drinker > seat ? 1 : -1) * back * -0.95;
    const active = g && (next || g.to !== null && (tick < g.to + SLAM + 7 || i === last));
    const home = over && active && g.to === null ? smooth((tick - this.over.tick - 4) / 20) : 0; // it ends in the middle of a glass: they put it down
    if (active) {
      act.reach = 1;
      const glass = all[at(i)], table = v0.copy(glass.at).clone(), world = (o) => { // from the table to the body and back: they only stand and turn half round
        o.at.set((o.at.x - b.root.position.x) * back, o.at.y, (o.at.z - b.root.position.z) * back);
        return o;
      };
      const put = { at: table, turn: new THREE.Quaternion() };
      world(put);
      const since = tick - g.from, sip = g.sips.at(-1), k = sip ? tick - sip.tick : Infinity, level = line.level(i, tick);
      const pouring = Math.atan2(GLASS.high * (1 - 0.86 * level), GLASS.wide * 1.1), gulp = smooth(k / 4) * (1 - smooth((k - 13) / 11));
      const done = g.to === null ? -1 : tick - g.to;
      if (done < 0 && since < 0) { // the hand is on it: ready
        act.lean = 0.27; act.table = 1; act.look *= 0.8;
        act.glass = put;
        if (since > -AGAIN && drinkers[i - 1] === seat) act.quick = 20;
      } else if (done < 0) {
        const up = smooth(since / LIFT), p = line.swing(tick), first = tick < team.beat - line.every / 2;
        const near = first ? 0 : smooth(p < 0 ? 1 + p * 2.5 : 1 - (p - 0.17) * 3.4), r = Math.max(near, gulp);
        act.lean = 0.27 * (1 - up);
        act.back = up * (0.05 + r * 0.06 + gulp * (0.22 + 0.22 * (1 - level)));
        act.quick = 14;
        act.glass = ({ mouth }) => {
          const o = atMouth(mouth, mix(pouring * 0.72, pouring + 0.18, gulp), { at: new THREE.Vector3(), turn: new THREE.Quaternion() });
          const low = v1.copy(mouth).add(LOW);
          o.at.lerpVectors(low, o.at, r);
          o.turn.slerpQuaternions(q0.setFromAxisAngle(v2.set(1, 0, 0), LOW_TILT + 0.1 * p), o.turn, r);
          o.at.lerpVectors(put.at, o.at, up); o.at.y += 2.5 * up * (1 - up);
          o.turn.slerp(put.turn, 1 - up);
          return o;
        };
      } else {
        const drained = 1.75, down = i === last ? smooth((done - SIP) / 17) : clamp((done - SIP) / (SLAM - SIP)) ** 1.7;
        act.back = 0.42 * (1 - down) * smooth(done / 3) + (i === last ? 0.04 : 0);
        act.lean = i === last ? 0 : 0.3 * down;
        act.quick = 24;
        act.glass = ({ mouth, top }) => {
          const o = atMouth(mouth, drained, { at: new THREE.Vector3(), turn: new THREE.Quaternion() });
          if (i === last) { // the empty glass ends on their head
            o.at.lerpVectors(o.at, v1.copy(top).setY(top.y + GLASS.high - 0.5), down);
            o.at.z -= 3 * Math.sin(down * Math.PI);
            o.turn.setFromAxisAngle(v2.set(1, 0, 0), mix(drained, Math.PI, down));
          } else { o.at.lerpVectors(o.at, put.at, down); o.at.z -= 2.5 * Math.sin(down * Math.PI); o.turn.slerp(put.turn, Math.min(1, down * 1.3)); }
          return o;
        };
        if (i !== last && done > SLAM) act.reach = 0;
        if (i === last) act.up = down;
      }
      const place = act.glass;
      act.glass = (head) => {
        const o = typeof place === 'function' ? place(head) : place;
        if (home && o !== put) { o.at.lerp(put.at, home); o.turn.slerp(put.turn, home); }
        if (o !== put) { // where the glass really is, in the space of the table
          glass.at.set(o.at.x * back + b.root.position.x, o.at.y + b.root.position.y * (1 - home), o.at.z * back + b.root.position.z); // it hops with them
          glass.turn.copy(o.turn);
          if (back < 0) glass.turn.set(-o.turn.x, o.turn.y, -o.turn.z, o.turn.w); // half a turn around the vertical
        }
        return o;
      };
    } else {
      const lost = own.map((n) => line.glasses[n]).find((n) => n.kept === false && tick - n.to < 80);
      if (lost) { act.wipe = smooth((tick - lost.to - 26) / 34); act.look = 0; } // the hand does not go through a cheek
      else if (!over) act.clap = clapping(line, tick);
    }
    if (line.choked !== undefined && drinker === seat && tick - line.choked < 45) { const k = (tick - line.choked) / 45; act.nod = 0.35 * Math.abs(Math.sin(k * 9)) * (1 - k); act.back = 0; act.lean = (act.lean ?? 0) + 0.12 * (1 - k); }
    const holds = active && (g.to === null ? home < 1 : won);
    if (home) { act.lean = mix(act.lean ?? 0, 0.27, home); act.back = mix(act.back ?? 0, 0, home); }
    if (over && !holds) act.reach = 0;
    if (won) { act.hop = holds && g.to === null ? 0 : 1; if (!holds) act.up = 1; act.look = 0; }
    else if (over) { act.droop = holds || active && i === last ? 0.3 : 1; act.clap = null; act.up = 0; }
    b.pose(dt, act);
  }

  cheer(b, line, tick, dt) {
    const over = this.over && tick > this.over.tick, won = over && this.over.won !== 1 - this.side, { team } = line;
    const lost = line.glasses.find((g) => g.kept === false && tick - g.to > 8 && tick - g.to < 95), kept = line.glasses.find((g) => g.kept && tick - g.to < 40);
    const at = this.seats[this.side * 3 + this.rules.drinkers[Math.min(team.glass, 5)]]?.root.position ?? v0.set(0, 0, 0), d = v1.copy(at).sub(b.root.position);
    const face = Math.atan2(-d.x, -d.z) - b.root.rotation.y, look = Math.atan2(Math.sin(face), Math.cos(face));
    const act = { look: clamp(look, -1, 1), at: tick * 0.17 + b.place * 1.7, nod: 0.07 * Math.max(0, 1 - Math.abs(line.swing(tick)) * 5) };
    if (over && !won) act.droop = b.place % 2 ? 0.7 : 0.35;
    else if (lost && b.place % 3) act.clip = 'laugh';
    else if (won || kept) { act.hop = 1; if (b.place % 2) act.up = 1; else act.clap = clapping(line, tick); }
    else act.clap = clapping(line, tick);
    b.pose(dt, act);
  }

  // Where the circle closes, in the space of the scene: by the mouth of whoever drinks, where their glass is on the beat.
  target(out) {
    const seat = this.rules.drinkers[Math.min(this.lines?.[this.side].team.glass ?? 0, 5)], b = this.seats[this.side * 3 + seat];
    if (!b) return null;
    return this.root.localToWorld(out.set(SEATS[seat], b.headHigh + 1.2, -STAND + 6));
  }

  perfect() { this.jolt = 1; }

  // Over the shoulders of the other team, from the side, so that whoever drinks and their glasses show between two backs. It goes
  // along with the glass: the circle always closes at the same place of the screen.
  look(camera, dt) {
    const wide = camera.aspect > 1, seat = this.rules.drinkers[Math.min(this.lines?.[this.side].team.glass ?? 0, 5)], calm = this.over ? 1 : 0;
    const want = { x: SEATS[seat], calm }, e = this.eye ??= { ...want }, k = 1 - Math.exp(-dt * (calm ? 1.6 : 4));
    e.x += (want.x * (1 - calm) - e.x) * k; e.calm += (calm - e.calm) * k;
    this.jolt *= Math.exp(-dt * 8);
    const v = VIEW[wide ? 0 : 1];
    camera.position.copy(this.root.localToWorld(v0.set(e.x + v.from[0] * (1 - 0.4 * e.calm), v.from[1], v.from[2])));
    camera.up.set(0, 1, 0);
    camera.lookAt(this.root.localToWorld(v0.set(e.x + v.to[0] * (1 - e.calm), v.to[1], v.to[2])));
    camera.rotateZ(Math.sin(performance.now() / 24) * 0.006 * this.jolt);
    const far = Math.hypot(v.from[0] - v.to[0], v.from[1] - v.to[1], v.from[2] - v.to[2]), across = v.across + (v.all - v.across) * e.calm;
    camera.fov = 2 * Math.atan(across / 2 / far / camera.aspect) * 180 / Math.PI * (1 - 0.02 * this.jolt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  // Our people whole, the others with fewer triangles.
  spare() {
    this.seats.forEach((b, i) => b?.detail(this.across(i) ? 2 : 1));
    for (const b of this.crowd) b.detail(2);
  }

  dispose() {
    for (const b of [...this.seats, ...this.crowd]) b?.dispose();
    this.root.removeFromParent();
  }
}

// How far apart the hands are at this tick: closed on both claps, wider before the loud one.
function clapping(line, tick) {
  const p = line.swing(tick), loud = Math.abs(p) < 0.25, k = loud ? Math.abs(p) * 4 : (0.5 - Math.abs(p)) * 4;
  return smooth(k) * (p < 0 ? 1 : 0.62);
}
