// The people who watch the race (spectators.js says who they are): small groups around the table, each with a body, a place
// and manners of their own. Like the six who drink, all they do is a function of the tick of the server.
import * as THREE from '/vendor/three.module.js';
import { hasBody, personReady } from '../../render/players.js';
import { LOOKS } from '/shared/campus.js';
import { LATE, SPECTATORS, hands, mood, onTheWay, shown, turnOf } from './spectators.js';
import { Body, PHONE, atMouth, clamp, smooth } from './people.js';

const STUDENTS = LOOKS.map(([l]) => l).filter((l) => !/^prof/.test(l));
const ALIKE = 2;                 // nobody is there three times: rather a smaller crowd until other bodies have come
const SLAM = 12;                 // ticks from the last sip to the glass on the table: it is the slam that the room answers
const BAR = new THREE.Vector3(-10.5, 42.6, 8.5); // where the hand of who leans on the bar lies, from their feet: the counter is behind them
const Y = new THREE.Vector3(0, 1, 0);
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), q0 = new THREE.Quaternion();
const mix = (a, b, k) => a + (b - a) * k;
const turned = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Crowd {
  // root: the group of the stage; glasses: those of the table, whose spare ones are for who watches with a drink
  // low: low quality, with fewer of them and no body asked of the network; lesson: nobody walks in during it
  constructor(root, glasses, { low = false, lesson = false } = {}) {
    Object.assign(this, { root, glasses, low, all: [], cups: 0, open: false });
    this.specs = shown(low).filter((s) => !(lesson && s.role === 'late'));
    this.left = [...this.specs].sort((a, b) => a.side - b.side || Number(b.low) - Number(a.low) || Number(!!a.way) - Number(!!b.way)); // ours first, whose faces one sees; of them those of low quality, who make the picture; then those who could not walk in
    this.phone = new THREE.Mesh(new THREE.BoxGeometry(PHONE.wide, PHONE.high, PHONE.thick), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.phone.geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 24 }, (_, i) => (i > 15 && i < 20 ? [0.3, 0.42, 0.55] : [0.008, 0.009, 0.01])).flat(), 3)); // its screen is lit
    this.phone.visible = false;
    root.add(this.phone);
  }

  get full() { return !this.left.length; }

  // Makes one more of them, of a body that is there already. drinkers: the six at the table, each { look, at: [x, z], back:
  // their back is to the camera }. False when nobody more can be made for now. Nobody has the face of another as long as there
  // is a face left: the bodies of students that are not there are asked for, without hurry, and whoever waits for one walks in
  // once the race has begun (open). After that a face comes twice at most, as far as can be from the one who has it already,
  // and first that of somebody seen from behind.
  gather(drinkers) {
    const spec = this.left[0];
    if (!spec) return false;
    const all = [...drinkers, ...this.all.map((s) => ({ look: s.body.look, at: s.spec.at, back: false }))], twins = (l) => all.filter((w) => w.look === l);
    const there = STUDENTS.filter(hasBody), fresh = there.filter((l) => !twins(l).length), missing = STUDENTS.find((l) => !hasBody(l));
    if (missing && !this.low) personReady(missing, true, false);
    if (!fresh.length && missing && !this.low) return false;
    const apart = (l) => Math.min(...twins(l).map((w) => Math.hypot(w.at[0] - spec.at[0], w.at[1] - spec.at[1]) + (w.back ? 200 : 0)));
    const twice = there.filter((l) => twins(l).length < ALIKE).sort((a, b) => apart(b) - apart(a));
    const look = fresh.length ? fresh[spec.id % fresh.length] : twice[0];
    if (!look) return false;
    if (!personReady(look, false, true)) return true; // their clothes are on their way to the graphics card
    this.left.shift();
    const body = new Body(look, spec.id, false), n = this.all.length, cup = /glass|bar/.test(spec.role) ? this.glasses.spare(this.cups++) : null;
    body.root.position.set(spec.at[0], 0, spec.at[1]);
    body.root.rotation.y = turnOf(spec);
    body.place = n;
    body.detail(Math.hypot(spec.at[0], spec.at[1] + 30) < 95 ? 1 : 2); // the head whole for those one sees from close by
    this.root.add(body.root);
    body.root.visible = false; // until the first picture has placed them
    this.all.push({ spec, body, cup, late: !!spec.way && (this.open || spec.role === 'late'), set: null, yaw: null });
    return true;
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
    if (one.late) {
      one.set ??= spec.role === 'late' ? first[spec.side] + LATE.leaves : tick + 8 * b.place % 40;
      if (this.walk(one, act, tick - one.set, dt)) return;
      one.late = false;
    }
    b.root.visible = true;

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
    if (cup) this.drink(one, act, m, t, dt);
    Object.assign(one, { mood: m, does: act }); // for who checks the room
    b.pose(dt, act);
  }

  // Comes through the door and joins their friends. True while they walk. since: ticks since they set off
  walk(one, act, since, dt) {
    const { spec, body: b, cup } = one, now = onTheWay(spec, since * LATE.speed);
    b.root.visible = since > 0;
    if (cup) cup.shown = false; // their glass is only drawn once they stand still
    if (!now) { b.root.position.set(spec.at[0], 0, spec.at[1]); b.root.rotation.y = turnOf(spec); return false; }
    const slow = smooth(now.left / 26), want = now.left < 14 ? turnOf(spec) : now.turn; // the last steps are shorter, and turn to the table
    one.yaw = one.yaw === null ? want : one.yaw + turned(want - one.yaw) * (1 - Math.exp(-dt * 7));
    b.root.position.set(now.at[0], 0, now.at[1]);
    b.root.rotation.y = one.yaw;
    b.pose(dt, { ...act, clip: 'walk', speed: 58 * (0.45 + 0.55 * slow), look: 0, nod: 0 });
    return true;
  }

  // The phone held up between them and who drinks.
  film(one, act) {
    const { body: b } = one, { phone } = this, aim = b.ease.yaw * 0.75; // with their head, which turns little by little
    act.reach = 1;
    act.glass = ({ mouth }) => {
      const o = { at: new THREE.Vector3(), turn: new THREE.Quaternion().setFromAxisAngle(Y, aim), phone: true };
      o.at.set(3.4, 1.2, -12.5).applyQuaternion(o.turn).add(mouth);
      b.root.updateMatrix();
      phone.position.copy(o.at).applyMatrix4(b.root.matrix);
      phone.quaternion.copy(b.root.quaternion).multiply(o.turn);
      phone.visible = b.root.visible;
      return o;
    };
  }

  // A glass of their own: at the chest, at the mouth now and then when it is quiet, in the air when it goes well.
  drink(one, act, m, t, dt) {
    const { spec, body: b, cup } = one, every = 430 + spec.id % 90, since = (t + spec.id * 37) % every, ease = (k, want) => (one[k] = (one[k] ?? want) + (want - (one[k] ?? want)) * (1 - Math.exp(-dt * 9)));
    const sip = smooth(since / 16) * (1 - smooth((since - 44) / 18)) * smooth(ease('calm', m.heat < 0.75 ? 1 : 0));
    const up = smooth(ease('lifted', Math.max(m.cheer, m.heat >= spec.wild ? 0.6 + 0.4 * Math.abs(Math.sin(t * 0.13)) : 0) * (m.groan > 0.25 ? 0 : 1))); // never at once
    cup.left = 0.62 - 0.1 * Math.min(4, Math.floor((t + spec.id * 37) / every));
    act.reach = 1;
    act.back = 0.16 * sip;
    act.glass = (head) => {
      const { mouth, top } = head, o = { at: new THREE.Vector3(7.5, mouth.y - 15.5, -9.5), turn: new THREE.Quaternion() };
      if (sip > 0.001) { const lips = atMouth(head, 0.85, { at: v0, turn: q0 }); o.at.lerp(lips.at, sip); o.turn.slerp(lips.turn, sip); }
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
