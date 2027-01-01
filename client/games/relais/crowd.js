// The people who watch the race (spectators.js says who they are): small groups around the table, each with a body, a place
// and manners of their own. Like the six who drink, all they do is a function of the tick of the server.
import * as THREE from '/vendor/three.module.js';
import { hasBody, personReady } from '../../render/players.js';
import { LOOKS } from '/shared/campus.js';
import { LATE, SPECTATORS, hands, mood, shown, turnOf } from './spectators.js';
import { Body, atMouth, clamp, smooth } from './people.js';
import { GLASS } from './table.js';

const STUDENTS = LOOKS.map(([l]) => l).filter((l) => !/^prof/.test(l));
const ALIKE = 2;                 // nobody is there three times: rather a smaller crowd until other bodies have come
const SLAM = 12;                 // ticks from the last sip to the glass on the table: it is the slam that the room answers
const BAR = new THREE.Vector3(-10.5, 42.6, 8.5); // where the hand of who leans on the bar lies, from their feet: the counter is behind them
const PALM = new THREE.Vector3(GLASS.narrow + 0.75, GLASS.high * 0.46, 0.35);
const Y = new THREE.Vector3(0, 1, 0);
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), q0 = new THREE.Quaternion();
const mix = (a, b, k) => a + (b - a) * k;
const turned = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Crowd {
  // root: the group of the stage; glasses: those of the table, whose spare ones are for who watches with a drink
  // low: low quality, with fewer of them and no body asked of the network; lesson: nobody walks in during it
  constructor(root, glasses, { low = false, lesson = false } = {}) {
    Object.assign(this, { root, glasses, low, all: [], cups: 0 });
    this.specs = shown(low).filter((s) => !(lesson && s.role === 'late'));
    this.left = [...this.specs].sort((a, b) => Number(b.low) - Number(a.low)); // the ones of low quality first: they make the picture
    this.phone = new THREE.Mesh(new THREE.BoxGeometry(2.7, 5.2, 0.4).translate(PALM.x - 1.1, PALM.y + 0.3, PALM.z), new THREE.MeshBasicMaterial({ color: '#15171a' }));
    this.phone.visible = false;
    root.add(this.phone);
  }

  get full() { return !this.left.length; }

  // Makes one more of them, of a body that is there already. worn: the looks of the six who drink.
  // In medium quality the student bodies that miss are asked for, one after the other and without hurry: the race does not wait.
  gather(worn) {
    const spec = this.left[0];
    if (!spec) return;
    const all = [...worn, ...this.all.map((s) => s.body.look)], times = (l) => all.filter((w) => w === l).length;
    const there = STUDENTS.filter(hasBody).sort((a, b) => times(a) - times(b));
    if (!this.low) { const missing = STUDENTS.find((l) => !hasBody(l)); if (missing) personReady(missing, true, false); }
    if (!there.length || times(there[0]) >= ALIKE || !personReady(there[0], false, true)) return;
    this.left.shift();
    const body = new Body(there[0], spec.id, false), n = this.all.length, cup = /glass|bar/.test(spec.role) ? this.glasses.spare(this.cups++) : null;
    body.root.position.set(spec.at[0], 0, spec.at[1]);
    body.root.rotation.y = turnOf(spec);
    body.place = n;
    body.detail(Math.hypot(spec.at[0], spec.at[1] + 30) < 95 ? 1 : 2); // the head whole for those one sees from close by
    this.root.add(body.root);
    this.all.push({ spec, body, cup });
  }

  // One picture. lines: of both teams as the stage keeps them, ours first; seats: the bodies of who drinks, ours first;
  // over: { won: 0 for us, 1 for them, null for nobody; tick } once it is; first: the first beat of the race for each, ours first
  draw(lines, seats, drinkers, tick, dt, over, first) {
    this.phone.visible = false;
    for (const one of this.all) this.act(one, lines, seats, drinkers, tick, dt, over, first);
  }

  act(one, lines, seats, drinkers, tick, dt, over, first) {
    const { spec, body: b, cup } = one, line = lines[spec.side], t = tick - spec.lag, last = drinkers.length - 1;
    const done = line.glasses.filter((g) => g.to !== null && t >= g.to + SLAM), g = done.at(-1);
    const ended = over && t > over.tick;
    const team = {
      pace: line.team.pace, first: first[spec.side],
      handover: g && g.kept !== null && done.length <= last ? { tick: g.to + SLAM, kept: g.kept } : null,
      end: ended ? over.won !== 1 - spec.side : null, since: over?.tick ?? 0,
    };
    const m = mood(spec, team, tick), swing = (t - line.team.beat) / line.every, p = swing - Math.round(swing);
    const act = { clip: 'idle', at: t * 0.16 + b.place * 1.7, nod: (0.03 + 0.08 * m.heat) * Math.max(0, 1 - Math.abs(p) * 5), style: { wide: spec.clap[0] * (0.75 + 0.45 * m.heat), high: spec.clap[1] } };

    // on their way in: nothing else yet
    if (spec.role === 'late' && this.walk(one, act, tick - first[spec.side], dt)) return;

    // whom they look at: who drinks for their team, each turning their head in their own time when the glass changes hands
    let target = seats[spec.side * 3 + drinkers[Math.min(done.length, last)]]?.root.position ?? v0.set(0, 0, 0);
    const quiet = m.heat < spec.from && m.cheer < 0.2 && m.groan < 0.2 && !ended;
    if (spec.role === 'chat') {
      const mate = this.all.find((o) => o.spec === SPECTATORS[spec.mate]);
      const speaks = Math.floor(tick / 210) % 2 === (spec.mate > SPECTATORS.indexOf(spec) ? 0 : 1);
      if (quiet && mate) { target = mate.body.root.position; act.clip = speaks ? spec.clip === 'talk' ? 'talk' : 'talk2' : 'listen'; }
    }
    const d = v1.copy(target).sub(b.root.position);
    act.look = clamp(turned(Math.atan2(-d.x, -d.z) - b.root.rotation.y), -1.1, 1.1);

    const holds = cup || spec.role === 'film';
    if (!holds && !quiet) act.clap = hands(spec, p);
    if (!holds && quiet && spec.clip !== 'talk' && spec.clip !== 'listen') act.clip = spec.clip;
    const wild = m.heat >= spec.wild || m.cheer > 0.35;
    if (wild) {
      if (spec.cheer === 'arms') { act.up = m.cheer > 0.35 || ended ? 1 : 0; act.hop = m.heat > 0.8 ? 0.7 : 0; if (act.up) act.clap = null; }
      else if (spec.cheer === 'hop') act.hop = 1;
      else if (spec.cheer === 'fist') { act.up = 0.5 + 0.5 * Math.abs(Math.sin(t * 0.21)); act.only = spec.role === 'film' ? 'L' : 'R'; act.high = -6 + 6 * Math.abs(Math.sin(t * 0.21)); }
      else if (spec.cheer === 'clap' && !holds) act.clap = hands({ clap: [1, 0, 1] }, turnedHalf(p)); // twice as fast
    }
    if (m.groan > 0.25) {
      act.clap = null; act.up = 0; act.hop = 0;
      if (spec.role === 'mock' && !ended) act.clip = 'laugh'; else { act.droop = m.groan * (0.35 + 0.4 * spec.keen); act.look *= 1 - 0.6 * m.groan; }
    }
    if (ended && team.end === false && spec.cheer === 'clap') { act.droop = 0.15; act.clap = hands(spec, p); } // a good loser
    if (spec.role === 'bar') { act.table = 1; act.rest = BAR; act.lean = -0.07; }
    if (spec.role === 'film') this.film(one, act);
    if (cup) this.drink(one, act, m, t);
    b.pose(dt, act);
  }

  // Comes through the door and joins their friends. True while they walk.
  walk(one, act, since, dt) {
    const { spec, body: b } = one, [x0, z0] = LATE.from, [x1, z1] = spec.at, far = Math.hypot(x1 - x0, z1 - z0), gone = (since - LATE.leaves) * LATE.speed;
    b.root.visible = gone > 0;
    if (gone >= far + 18) return false;
    const k = clamp(gone / far), slow = smooth((far - gone) / 26); // the last steps are shorter
    b.root.position.set(mix(x0, x1, k), 0, mix(z0, z1, k));
    b.root.rotation.y = turned(mix(Math.atan2(x0 - x1, z0 - z1), turnOf(spec), smooth((gone - far + 14) / 30)));
    if (gone < far) Object.assign(act, { clip: 'walk', speed: 58 * (0.45 + 0.55 * slow), look: 0, nod: 0 });
    b.pose(dt, act);
    return true;
  }

  // The phone held up between them and who drinks.
  film(one, act) {
    const { body: b } = one, { phone } = this, aim = act.look * 0.75;
    act.reach = 1;
    act.glass = ({ mouth }) => {
      const o = { at: new THREE.Vector3(), turn: new THREE.Quaternion().setFromAxisAngle(Y, aim) };
      o.at.set(2.5, 2.2, -10.5).applyQuaternion(o.turn).add(mouth).sub(v0.copy(PALM).applyQuaternion(o.turn));
      b.root.updateMatrix();
      phone.position.copy(o.at).applyMatrix4(b.root.matrix);
      phone.quaternion.copy(b.root.quaternion).multiply(o.turn);
      phone.visible = b.root.visible;
      return o;
    };
  }

  // A glass of their own: at the chest, at the mouth now and then when it is quiet, in the air when it goes well.
  drink(one, act, m, t) {
    const { spec, body: b, cup } = one, every = 430 + spec.id % 90, since = (t + spec.id * 37) % every, sip = smooth(since / 16) * (1 - smooth((since - 44) / 18)) * (m.heat < 0.75 ? 1 : 0);
    const up = Math.max(m.cheer, m.heat >= spec.wild ? 0.6 + 0.4 * Math.abs(Math.sin(t * 0.13)) : 0) * (m.groan > 0.25 ? 0 : 1);
    cup.left = 0.62 - 0.1 * Math.min(4, Math.floor((t + spec.id * 37) / every));
    act.reach = 1;
    act.back = 0.16 * sip;
    act.glass = ({ mouth, top }) => {
      const o = { at: new THREE.Vector3(7.5, mouth.y - 15.5, -9.5), turn: new THREE.Quaternion() };
      if (sip > 0.001) { const lips = atMouth(mouth, 0.85, { at: v0, turn: q0 }); o.at.lerp(lips.at, sip); o.turn.slerp(lips.turn, sip); }
      if (up > 0.001) { o.at.lerp(v0.set(11, top.y + 3, -5), up * (1 - sip)); }
      b.root.updateMatrix();
      cup.at.copy(o.at).applyMatrix4(b.root.matrix);
      cup.turn.copy(b.root.quaternion).multiply(o.turn);
      cup.shown = b.root.visible;
      return o;
    };
  }

  dispose() {
    for (const { body, cup } of this.all) { body.dispose(); if (cup) cup.shown = false; }
    this.phone.removeFromParent(); this.phone.geometry.dispose(); this.phone.material.dispose();
    this.all = [];
  }
}

// Twice in a beat: from -0.5 to 0.5, 0 on the clap and on the half.
const turnedHalf = (p) => p * 2 - Math.round(p * 2);
