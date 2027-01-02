// The race as one sees it: who holds which glass at every tick, the people around the table, and the camera. Everything is a
// function of the tick of the server, so that a gulp and a clap fall on the beat and not a picture later.
import * as THREE from '/vendor/three.module.js';
import { personReady } from '../../render/players.js';
import { quality } from '../../state.js';
import { nightfall } from '../../render/evening.js';
import { CHOKED, held } from './rules.js';
import { GLASS, tiltFor } from './level.js';
import { EMPTY, FULL, SEATS, STAND, spot } from './table.js';
import { Body, LEFT, RIM, atMouth, clamp, ontoHead, smooth } from './people.js';
import { Crowd } from './crowd.js';

const CROWN = 24;                         // ticks for the last glass to go from the lips to the top of the head
const SIP = 5, SLAM = 12;                 // ticks: how long the glass stays tilted for the last sip, and until it hits the table
const LIFT = 14;                          // then the next one is up, sooner when its first gulp is due sooner
const TRAVEL = 10;                        // units up or down that make a lift or a descent of a glass, for who counts them
const OPEN = 0.62;                        // rad: how far each of the six turns from the table to the end the camera films from
const AGAIN = 3;                          // for the hand of whoever drinks two in a row to go from one to the other
const PATIENCE = 9000;                    // ms for a body to come; then another one stands in for it
// Lying and upright: where the camera is and looks from the place of who drinks, how much it shows across there, and at the end
const VIEW = [{ from: [-38, 104, 112], to: [4, 47, -14], across: 172, all: 184 }, { from: [-34, 112, 108], to: [0, 50, -14], across: 72, all: 100 }];
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q0 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), frustum = new THREE.Frustum(), around = new THREE.Sphere();
const CHEST = 45, ROOM = 52;              // a ball that holds anybody, arms up: how high its middle is, and its radius
const mix = (a, b, k) => a + (b - a) * k;
const DRAINED = 1.72;                     // rad: how far the glass is tilted for the last drop
const thrown = (tilt) => 0.62 * Math.max(0, tilt - 0.62); // the head goes back with the glass: past that, the glass would be in the nose

// What happened to each glass of one team, kept from the news of the race: when it was taken, when it was finished.
class Line {
  constructor(rules, team) {
    this.rules = rules;
    this.glasses = rules.drinkers.map(() => ({ from: Infinity, to: null, kept: null, sips: [], lifts: 0, drops: 0, apart: 0 }));
    this.glasses[0].from = team.beat - 1.5 * rules.paces[team.pace];
    this.told = null;
    this.follow(team);
  }

  follow(team) {
    const { glasses, rules } = this, { told } = team;
    this.team = team;
    glasses.forEach((g, i) => {
      if (i >= team.glass) { g.to = null; g.kept = null; if (i > team.glass) { g.from = Infinity; g.sips = []; g.moved = null; g.lifts = g.drops = g.apart = 0; } return; }
      if (g.to !== null) return;
      const seen = i === team.glass - 1 && told?.passed !== null && told;
      g.to = seen ? told.tick : -Infinity;
      g.kept = seen ? told.passed : null;
      if (glasses[i + 1]) glasses[i + 1].from = g.to + SLAM + (rules.drinkers[i + 1] === rules.drinkers[i] ? AGAIN : 0);
    });
    if (told && told.tick !== this.told?.tick) {
      const g = glasses[told.passed === null ? team.glass : team.glass - 1], last = g?.sips.at(-1);
      const down = held(rules, team);
      // a long gulp empties what is left while the finger is down, and no further: let go too early, some stays in the glass
      if (g && down) g.sips.push({ tick: told.tick, was: team.left, left: 0, over: Math.max(1, down.until - told.tick), until: Infinity });
      else if (g && last?.over) last.until = told.tick;
      else if (g && told.verdict !== CHOKED) g.sips.push({ tick: told.tick, was: last ? last.left : rules.glass, left: told.passed === null ? team.left : 0 });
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
    // a finger that leaves a little early and in time leaves a drop, which goes down with the rest: upside down on a head, it filled the glass
    const all = g.to !== null && (g.kept || i === this.glasses.length - 1) ? 1 - clamp((tick - g.to) / SIP) : 1;
    if (sip.over) return all * mix(sip.was, sip.left, clamp((Math.min(tick, sip.until) - sip.tick) / sip.over)) / this.rules.glass;
    return all * mix(sip.was, sip.left, smooth((tick - sip.tick) / 11)) / this.rules.glass;
  }

  get every() { return this.rules.paces[this.team.pace]; }
  // From -0.5 to 0.5: where one is between two loud claps, 0 on the clap.
  swing(tick) { const k = (tick - this.team.beat) / this.every; return k - Math.round(k); }
}

export class Stage {
  // table: the one that is always there, whose glasses move here. side: the team that faces the camera
  constructor(scene, table, rules, side, phone) {
    Object.assign(this, { table, rules, side, phone, lines: null, seats: Array(6).fill(null), looks: [], from: performance.now(), shakes: [0, 0], jolt: 0, eye: null, over: null, laugh: 0 });
    this.root = new THREE.Group();
    this.root.position.copy(table.root.position); this.root.quaternion.copy(table.root.quaternion);
    this.root.updateMatrixWorld(true);
    scene.add(this.root);
    // those who watch; fewer in low quality, and nobody walks in during the lesson
    this.crowd = new Crowd(this.root, table.glasses, { low: quality?.level === 'low', lesson: rules.drinkers.length < 6 });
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
      this.seats[i] = this.stand(look, i + 11, own, [SEATS[i % 3], this.across(i) ? STAND : -STAND, this.across(i) ? OPEN : Math.PI - OPEN], i);
    }
    const ready = this.seats.every(Boolean);
    // those who watch: of bodies that are there already, one per picture. The picture waits for them, but not for the bodies
    // that the network still owes: those walk in later.
    if (ready && !made && !this.crowd.gather(this.looks.map((look, i) => ({ look, at: [SEATS[i % 3], this.across(i) ? STAND : -STAND], back: this.across(i) })))) this.crowd.open = true;
    return ready && (this.crowd.open || late);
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
  start(teams) {
    this.lines = teams.map((t) => new Line(this.rules, t));
    this.over = null;
    this.landed = [0, 1].map((s) => this.lines[s].team.glass);
    this.first = teams.map((t) => (t.glass === 0 && !t.told ? t.beat : -Infinity)); // the first beat, for who has seen it from the start
  }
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
    const { side } = this, ours = (all, n = 1) => [...all.slice(side * n, side * n + n), ...all.slice((1 - side) * n, (1 - side) * n + n)];
    const over = this.over && { tick: this.over.tick, won: this.over.won === null ? null : this.over.won === side ? 0 : 1 };
    this.crowd.draw(ours(this.lines), ours(this.seats, 3), drinkers, tick, dt, over, ours(this.first));
    glasses.draw();
  }

  // One of the six at this tick.
  play(b, line, seat, at, tick, dt) {
    const { drinkers } = this.rules, { team } = line, side = b.place < 3 ? 0 : 1, all = this.table.glasses.all, far = b.root.position.z > 0, back = far ? 1 : -1, yaw = b.root.rotation.y, cos = Math.cos(yaw), sin = Math.sin(yaw);
    const open = far ? -OPEN : OPEN; // what the head gives back, to look where it looked when they faced the table
    const own = drinkers.map((s, i) => i).filter((i) => drinkers[i] === seat);
    // The glass their hand is on: the one just put down until they let go of it, else the one they drink or drink next.
    let i = own.find((g) => line.glasses[g].to !== null && tick < line.glasses[g].to + SLAM + (drinkers[g + 1] === seat ? 0 : AGAIN)) ?? own.find((g) => line.glasses[g].to === null);
    const last = drinkers.length - 1, crowned = seat === drinkers[last] && line.glasses[last].to !== null;
    if (crowned) i = last;
    const g = i === undefined ? null : line.glasses[i], next = g && g.to === null && (i === team.glass || i === team.glass + 1 && drinkers[team.glass] !== seat);
    const act = { look: 0, clap: null, at: tick * 0.16 + b.place * 1.3 };
    const over = this.over && tick > this.over.tick, won = over && this.over.won !== 1 - side; // both when nobody has lost

    const drinker = drinkers[Math.min(team.glass, last)];
    // at whoever drinks; but nobody turns their back on the camera for it: further up the table, they watch the glasses
    act.look = open + (drinker === seat ? 0 : drinker > seat ? back * -0.3 : back * 0.95);
    const active = g && (next || g.to !== null && (tick < g.to + SLAM + AGAIN || i === last));
    act.which = i; // the hand slides from one glass to the next
    const home = over && active && g.to === null ? smooth((tick - this.over.tick - 4) / 20) : 0; // it ends in the middle of a glass: they put it down
    if (active) {
      act.reach = 1;
      const glass = all[at(i)], table = v0.copy(glass.at).clone(), world = (o) => { // from the table to the body and back: they only stand, turned around the vertical
        const x = o.at.x - b.root.position.x, z = o.at.z - b.root.position.z;
        o.at.set(x * cos - z * sin, o.at.y, x * sin + z * cos);
        return o;
      };
      act.rest = world({ at: new THREE.Vector3(b.root.position.x + LEFT.x * back, LEFT.y, b.root.position.z + LEFT.z * back) }).at; // the left hand lies at one place of the table, whatever the right one does
      const put = { at: table, turn: new THREE.Quaternion() };
      world(put);
      const since = tick - g.from, sip = g.sips.at(-1), k = sip ? tick - sip.tick : Infinity, level = line.level(i, tick);
      const pouring = tiltFor(level), gulp = smooth(k / 4) * (sip?.over ? 1 : 1 - smooth((k - 13) / 11)); // a long gulp does not stop
      const done = g.to === null ? -1 : tick - g.to;
      if (done < 0 && since < 0) { // the hand is on it: ready
        act.stoop = 1; act.table = 1; act.look = open + (act.look - open) * 0.8;
        act.glass = put;
        if (since > -AGAIN && drinkers[i - 1] === seat) act.quick = 20;
      } else if (done < 0) {
        // Lifted once, and it stays at the lips until it is empty: a sip is a gulp, the glass and the head tip a little
        // further back as it empties. The arm only comes down to slam it.
        const lift = clamp(i === team.glass ? team.beat - this.rules.windows[2] - g.from : LIFT, 4, LIFT), up = smooth(since / lift); // at the lips for the first gulp, even an early one
        g.lift = lift;
        act.stoop = 1 - up; act.free = up;
        const tilt = mix(Math.max(0.2, pouring - 0.14), pouring + 0.04, gulp);
        act.back = up * thrown(tilt);
        act.look = open * (1 - 0.65 * up); // a glass is drunk straight ahead
        act.quick = 14;
        act.glass = (head) => {
          const o = atMouth(head, tilt, { at: new THREE.Vector3(), turn: new THREE.Quaternion() });
          o.at.lerpVectors(put.at, o.at, up); o.at.y += 2.5 * up * (1 - up);
          o.turn.slerp(put.turn, 1 - up);
          return o;
        };
      } else {
        const drained = mix(tiltFor(0) + 0.04, DRAINED, smooth(done / 3)), down = i === last ? clamp((done - SIP) / CROWN) : clamp((done - SIP) / (SLAM - SIP)) ** 1.7;
        act.back = thrown(drained) * (1 - (i === last ? smooth(down) : down)) + (i === last ? 0.04 * down : 0);
        act.look = open * (0.35 + 0.65 * down);
        act.stoop = i === last ? 0 : 1.1 * down; act.free = i === last ? 0 : 1 - down; act.table = i === last ? 0 : down;
        act.quick = 24;
        act.glass = (head) => {
          const o = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
          if (i === last) return ontoHead(head, drained, down, o); // the empty glass ends on their head
          atMouth(head, drained, o);
          o.at.lerpVectors(o.at, put.at, down); o.at.z -= 2.5 * Math.sin(down * Math.PI); o.turn.slerp(put.turn, Math.min(1, down * 1.3));
          return o;
        };
        if (i !== last && done > SLAM) { act.reach = act.stoop = act.table = 0; act.quick = 15; } // they stand up before the hand comes down: it would go through the table
        if (i === last) act.up = down;
      }
      const place = act.glass;
      act.glass = (head) => {
        const o = typeof place === 'function' ? place(head) : place;
        if (home && o !== put) { o.at.lerp(put.at, home); o.turn.slerp(put.turn, home); }
        if (o !== put) { // where the glass really is, in the space of the table
          // for who checks the gesture: how far the rim is from the lips between the first gulp and the slam, and how many times the glass goes up and down
          if (g.to === null && !home && sip && tick >= Math.max(g.sips.find((n) => n.tick > -Infinity)?.tick, g.from + g.lift)) g.apart = Math.max(g.apart, v2.copy(RIM).applyQuaternion(o.turn).add(o.at).distanceTo(head.mouth));
          const y = o.at.y, m = g.moved ??= { low: y, high: y, way: 0 };
          if (m.way <= 0 && y > m.low + TRAVEL) { m.way = 1; m.high = y; g.lifts++; } else if (m.way >= 0 && y < m.high - TRAVEL) { if (m.way) g.drops++; m.way = -1; m.low = y; }
          if (m.way > 0) m.high = Math.max(m.high, y); else m.low = Math.min(m.low, y);
          glass.at.set(o.at.x * cos + o.at.z * sin + b.root.position.x, o.at.y + b.root.position.y * (1 - home), o.at.z * cos - o.at.x * sin + b.root.position.z); // it hops with them
          glass.turn.copy(q0.setFromAxisAngle(v2.set(0, 1, 0), yaw)).multiply(o.turn);
        }
        return o;
      };
    } else {
      const lost = own.map((n) => line.glasses[n]).find((n) => n.kept === false && tick - n.to < 80);
      if (lost) { act.wipe = smooth((tick - lost.to - 26) / 34); act.look = open; } // the hand does not go through a cheek
      else if (!over) act.clap = clapping(line, tick);
    }
    if (line.choked !== undefined && drinker === seat && tick - line.choked < 45) { const k = (tick - line.choked) / 45; act.nod = 0.35 * Math.abs(Math.sin(k * 9)) * (1 - k); act.back = 0; act.lean = 0.12 * (1 - k); }
    const holds = active && (g.to === null ? home < 1 : won || i === last); // who empties the last one just after the others keeps it
    if (home) { act.stoop = mix(act.stoop ?? 0, 1, home); act.back = mix(act.back ?? 0, 0, home); }
    if (over && !holds) act.reach = 0;
    if (won) { act.hop = holds && g.to === null ? 0 : 1; if (!holds) { act.up = b.ease.reach > 0.05 ? 0 : 1; /* the hand lets go of the glass first */ act.fist = b.place % 3 !== 2; act.only = b.place % 3 === 1 ? 'R' : null; } act.look = open * 0.4; }
    else if (over) { act.droop = holds || active && i === last ? 0.3 : 1; act.clap = null; act.up = 0; }
    b.pose(dt, act);
  }

  perfect() { this.jolt = 1; }

  // Over the shoulders of the other team, from the side, so that whoever drinks and their glasses show between two backs. It goes
  // along with the glass: whoever drinks is always at the same place of the screen.
  look(camera, dt) {
    // From the end of the table; and when both teams are at their last glass, the two who drink it, side by side.
    const last = this.rules.drinkers.length - 1, duel = last === 5 && !this.over && !!this.lines?.every((line) => line.team.glass === last);
    const asked = window.__relaisView ?? PICKED, framing = FRAMINGS[asked ?? 1];
    this.duel = (asked ? asked === '3' : duel) && camera.aspect > 1;
    this.halves = this.duel ? this.faces(camera, dt) : null;
    if (framing || this.duel) return this.frame(camera, dt, framing ?? FRAMINGS[1]);
    nightfall();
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

  // Who drinks for us, and who drinks for them, each in their half of the picture. The longer it lasts, the closer one gets.
  faces(camera, dt) {
    const { drinkers } = this.rules, seat = drinkers[drinkers.length - 1];
    this.close = this.duel && this.halves ? this.close + (1 - this.close) * (1 - Math.exp(-dt * 0.22)) : 0;
    this.pair ??= [0, 1].map(() => ({ half: new THREE.PerspectiveCamera(30, 1, camera.near, camera.far), mouth: null }));
    return this.pair.map((one, n) => {
      const side = n ? 1 - this.side : this.side, b = this.seats[side * 3 + seat], { half } = one, { mouth } = b.head, sway = this.close * 9 + n * 2;
      if (!this.halves) one.mouth = null;
      (one.mouth ??= mouth.clone()).lerp(mouth, 1 - Math.exp(-dt * (4 + 12 * b.ease.stoop))); // it follows the head, late
      // around the face as it drinks, from the front left: the right hand and the glass hide nothing
      const yaw = (b.root.position.z > 0 ? -OPEN : OPEN) * 0.35 + FACE.aside, far = mix(FACE.far, FACE.near, this.close);
      v0.set(-Math.sin(yaw) * far, FACE.above + 0.25 * Math.sin(sway), -Math.cos(yaw) * far).add(one.mouth);
      v1.set(FACE.glass, FACE.under, 0).applyAxisAngle(v2.set(0, 1, 0), yaw).add(one.mouth);
      half.position.copy(b.root.localToWorld(v0));
      half.lookAt(b.root.localToWorld(v1));
      half.rotateZ(Math.sin(performance.now() / 24 + n) * 0.006 * this.jolt);
      half.aspect = camera.aspect / 2;
      half.fov = FACE.fov;
      half.updateProjectionMatrix();
      half.updateMatrixWorld();
      return half;
    });
  }

  // Who is in one half of the duel: those in the picture, and nobody before the face it films. The elbow of who drinks across the
  // table went right in front of the camera. null: everybody again. Twice the bodies is also too much for a phone.
  show(half) {
    const all = this.there ??= [...this.seats, ...this.crowd.all.map((s) => s.body)].filter((b) => b.root.visible);
    if (!half) { for (const b of all) b.root.visible = true; this.there = null; return; }
    const n = this.halves.indexOf(half), last = this.rules.drinkers.at(-1), one = this.seats[(n ? 1 - this.side : this.side) * 3 + last], other = this.seats[(n ? this.side : 1 - this.side) * 3 + last];
    const chest = (b) => b.root.localToWorld(v2.set(0, CHEST, 0)), far = (b) => -chest(b).applyMatrix4(half.matrixWorldInverse).z, face = far(one);
    frustum.setFromProjectionMatrix(m0.multiplyMatrices(half.projectionMatrix, half.matrixWorldInverse));
    for (const b of all) b.root.visible = b === one || (b !== other && far(b) > face - 4 && frustum.intersectsSphere(around.set(chest(b), ROOM)));
  }

  // at(x): where the camera is and what it looks at, for somebody who drinks at x along the table.
  frame(camera, dt, f) {
    const { drinkers } = this.rules, seat = SEATS[drinkers[Math.min(this.lines?.[this.side].team.glass ?? 0, drinkers.length - 1)]];
    const e = this.eye ??= { x: seat, calm: 0 }, k = 1 - Math.exp(-dt * 4);
    e.x += (seat - e.x) * k;
    this.jolt *= Math.exp(-dt * 8);
    const [from, to] = f.at(e.x);
    camera.position.copy(this.root.localToWorld(v0.set(...from)));
    camera.up.set(0, 1, 0);
    camera.lookAt(this.root.localToWorld(v1.set(...to)));
    camera.rotateZ(Math.sin(performance.now() / 24) * 0.006 * this.jolt);
    const far = Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]);
    camera.fov = 2 * Math.atan(f.across / 2 / far / camera.aspect) * 180 / Math.PI * (1 - 0.02 * this.jolt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (this.duel) nightfall(FACE.far + FACE.clear, FACE.far + FACE.dark, 1); else nightfall(far + f.near, far + f.dark, 1);
  }

  // The six who drink are whole, hands and faces: while one plays there is little else to draw. Those who watch choose for
  // themselves (crowd.js).
  spare() { for (const b of this.seats) b?.detail(0); }

  dispose() {
    for (const b of this.seats) b?.dispose();
    this.crowd.dispose();
    nightfall();
    this.root.removeFromParent();
  }
}

// How far apart the hands are at this tick: closed on both claps, wider before the loud one.
function clapping(line, tick) {
  const p = line.swing(tick), loud = Math.abs(p) < 0.25, k = loud ? Math.abs(p) * 4 : (0.5 - Math.abs(p)) * 4;
  return smooth(k) * (p < 0 ? 1 : 0.62);
}

// How the race is filmed. at(x): where the camera is and what it looks at, around the table, for somebody who drinks at x along
// it; across: how much it shows there; near, dark: from how far behind them the room gets dark, and is darkest. `?view=` or
// window.__relaisView holds one of them (0: as it was filmed at first, over the shoulders of the other team).
const PICKED = new URLSearchParams(globalThis.location?.search ?? '').get('view');
const FRAMINGS = {
  // from the end of the table: both teams, the table and its glasses between them
  1: { at: (x) => [[-114 + x * 0.42, 99, 8], [x * 0.5 - 4, 55, -2]], across: 130, near: 130, dark: 320 },
};
// The duel, around the mouth of whoever drinks. aside: from where, off the way they look (rad); far, near: how far, at first and in
// the end; above: how high; glass, under: what is in the middle of the half, towards the glass and below the mouth.
const FACE = { aside: 0.62, far: 35, near: 29, above: 2, glass: 2, under: -2.6, fov: 44, clear: 40, dark: 190 };
