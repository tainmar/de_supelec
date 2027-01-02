// The bench press of the weight room: hold to raise the bar, let go and it comes down. The rules are in shared/benchpress.js.
// The set is played here at once; the server gets the moments of each push and has the last word on the count.
// It is a mini-game like the others (../README.md), played in the room of the campus: everybody sees who lies there.
import * as THREE from '/vendor/three.module.js';
import { findBenches } from '/shared/campus.js';

const KEY = 'desupelec.benchpress'; // the best set of this browser
const REACH = 95;                   // from the middle of the bench, on the plan
const RACK = [9.5, 39];             // the bar, along the bench and above the floor: as drawn in objects/weights.js
const HANDS = -0.5, CHEST = 29, ARMS = 43.5; // in the hands: along the bench, and its lowest and highest places
const EYE = [-66, -68, 62], LOOK = [-2, 0, 22], FOV = 56; // the camera, from the middle of the bench
const AGAIN = 700;                  // ms after a set before a push starts another: one was still pushing
const PATIENCE = 5000;              // ms for the server to answer

export default class Muscu {
  doing = 'soulève de la fonte';
  awaits = 'le développé couché t’attend dans la salle de muscu';
  asked = 0;    // when one asked for a bench, 0 once the server has answered
  mine = null;  // one's own set

  init(game) {
    Object.assign(this, { game, others: new Map(), screen: null, best: 0, me: game.hello().campus[1] });
    this.benches = findBenches(game.furniture());
    this.bars = this.benches.map(() => ({ held: 0, h: 1, at: RACK, offset: new THREE.Vector3() }));
    try { this.best = Math.max(0, Math.floor(Number(localStorage.getItem(KEY)))) || 0; } catch { /* storage unavailable */ }
    game.on(document, 'keydown', (e) => {
      if (!this.playing) return;
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.push(true); }
      else if ((e.code === 'Escape' || e.code === 'KeyE') && !e.repeat) { e.preventDefault(); this.getUp(); }
    });
    game.on(document, 'keyup', (e) => { if (e.code === 'Space') this.push(false); });
    game.on(window, 'blur', () => this.push(false));
  }

  get playing() { return !!this.mine; }
  get opening() { return !!this.asked; }

  free(i) { return ![...this.others.values()].some((o) => o.bench === i); }
  // The free bench in front of the player, by index, or -1.
  ahead([x, y, z]) {
    const a = this.game.yaw() * Math.PI / 180;
    let best = -1, least = REACH;
    this.benches.forEach(({ at }, i) => {
      const dx = at[0] - x, dy = at[1] - y, d = Math.hypot(dx, dy);
      if (d < least && Math.abs(at[2] + 36 - z) < 40 && Math.cos(a) * dx + Math.sin(a) * dy > 0.4 * d && this.free(i)) { least = d; best = i; }
    });
    return best;
  }
  near(at) { return this.ahead(at) >= 0; }
  label() { return 'S’allonger au développé couché'; }

  async play() {
    if (this.playing || this.opening) return;
    const at = this.game.at(), i = at ? this.ahead(at) : -1, bench = i >= 0 ? i : this.benches.findIndex((_, k) => this.free(k));
    if (bench < 0) { this.game.toast('Les bancs sont déjà pris.'); return; }
    const asked = this.asked = performance.now();
    try { [this.rules, { Screen: this.Screen }] = await Promise.all([import('/shared/benchpress.js'), import('./screen.js')]); } // not before: most visitors never lie down
    catch (e) { console.error(e); this.asked = 0; this.game?.toast('Le banc ne répond pas. Réessaie.'); return; }
    if (this.asked === asked) this.game.send({ b: bench }); // they may have left meanwhile
  }

  // Something the server tells this player only.
  hear(ev) {
    if (ev.b !== undefined) {
      const wanted = this.asked || this.playing;
      this.asked = 0;
      if (!wanted) return; // see() gets them up
      if (!ev.ok) { this.game.toast('Ce banc est déjà pris.'); return; }
      const was = this.playing;
      this.mine = { bench: ev.b, set: this.rules.newSet(), start: performance.now(), ended: 0, asked: false, record: false };
      if (was) return;
      this.screen = new this.Screen(this.game, { push: (on) => this.push(on), leave: () => this.getUp() });
      this.game.enter();
    } else if (this.mine) {
      const s = this.mine.set;
      if (!s.over) this.finish();
      Object.assign(s, { over: true, reps: ev.reps });
      if (ev.reps <= this.best) return;
      this.best = ev.reps;
      this.mine.record = true;
      try { localStorage.setItem(KEY, this.best); } catch { /* kept until the page closes */ }
    }
  }

  // Who lies where, in each snapshot: [player, bench, height of the bar, repetitions, energy, set in progress].
  see(lifts) {
    const seen = new Set();
    for (const [id, bench, h, reps, energy, lifting] of lifts ?? []) {
      if (id === this.me) { if (!this.playing && !this.opening) this.game.send({ up: 1 }); continue; } // its answer came too late
      seen.add(id);
      const before = this.others.get(id);
      if (before && reps > before.reps) this.sound('rep', this.benches[bench].at);
      this.others.set(id, { bench, h, reps, energy, lifting: !!lifting });
    }
    for (const id of this.others.keys()) if (!seen.has(id)) this.others.delete(id);
  }

  push(on) {
    const m = this.mine, now = performance.now();
    if (!m || m.set.push === on) return;
    this.game.touched(now);
    if (on) this.game.audio.init();
    if (m.set.over) {
      m.set.push = on;
      if (on && now - m.ended > AGAIN && !m.asked) { m.asked = true; this.game.send({ b: m.bench }); }
      return;
    }
    this.step(now);
    m.set.push = on;
    this.game.send({ at: m.set.ticks, on: Number(on) });
  }

  step(now) {
    const { set, start } = this.mine, to = Math.floor((now - start) * 64 / 1000);
    while (set.ticks < to && !set.over) {
      const what = this.rules.stepSet(set);
      if (what === 'over') this.finish();
      else if (what) this.sound(what, null);
    }
  }

  finish() {
    this.mine.ended = performance.now();
    this.sound('over', null);
  }

  // pos: null for one's own
  sound(kind, pos) {
    const { audio } = this.game;
    if (!audio.ready()) return;
    const d = audio.out(pos, 0.6), last = kind === 'over';
    if (kind === 'chest') {
      audio.tone(d, { dur: 0.16, freq: 95, freqEnd: 48, gain: 0.8 });
      audio.noiseBurst(d, { dur: 0.22, freq: 700, freqEnd: 260, gain: 0.5, attack: 0.02 });
    } else (last ? [410, 933, 1620, 2210] : [1240, 1873]).forEach((f, i) => audio.tone(d, { t0: i * 0.012, dur: last ? 0.6 : 0.16, freq: f, freqEnd: f * 0.985, gain: 0.16, type: 'triangle' }));
  }

  update(dt) {
    const now = performance.now();
    if (this.asked && now - this.asked > PATIENCE) { this.asked = 0; this.game.toast('Le banc ne répond pas. Réessaie.'); }
    if (this.mine) {
      if (this.mine.set.push) this.game.touched(now);
      this.step(now);
      this.screen.show(this.mine, this.best);
    }
    this.bars.forEach((bar, i) => {
      const own = this.mine?.bench === i ? this.mine.set : null, other = own ? null : [...this.others.values()].find((o) => o.bench === i);
      const lifting = own ? own.begun && !own.over : !!other?.lifting, h = (own ?? other)?.h ?? 1, energy = (own ?? other)?.energy ?? 100;
      bar.held += ((lifting ? 1 : 0) - bar.held) * (1 - Math.exp(-dt * 9));
      if (lifting) bar.h = own ? h : bar.h + (h - bar.h) * (1 - Math.exp(-dt * 25)); // the others come 32 times a second
      const shake = lifting ? Math.max(0, 1 - energy / 45) * 0.35 * Math.sin(now * 0.055) : 0;
      const z = CHEST + (ARMS - CHEST) * bar.h + shake;
      bar.at = [RACK[0] + (HANDS - RACK[0]) * bar.held, RACK[1] + (z - RACK[1]) * bar.held];
      const along = bar.at[0] - RACK[0], a = this.benches[i].yaw * Math.PI / 180;
      bar.offset.set(Math.cos(a) * along, bar.at[1] - RACK[1], -Math.sin(a) * along);
    });
    this.game.bars(this.bars.map((b) => b.offset));
  }

  // Lays a body on the bench of its player, if they are on one.
  poses(id, model, dt) {
    const bench = id === this.me ? this.mine?.bench : this.others.get(id)?.bench;
    if (bench === undefined) return null;
    const { at: [x, y, z], yaw } = this.benches[bench];
    model.root.position.set(x, z, -y);
    model.root.rotation.y = yaw * Math.PI / 180;
    model.lie(this.bars[bench].at, dt);
    return [x, y, z + 36];
  }

  film(camera) {
    const { at, yaw } = this.benches[this.mine.bench], a = yaw * Math.PI / 180;
    const [from, to] = [EYE, LOOK].map(([x, y, z]) => new THREE.Vector3(at[0] + Math.cos(a) * x - Math.sin(a) * y, at[2] + z, -at[1] - Math.sin(a) * x - Math.cos(a) * y));
    camera.position.copy(from);
    camera.up.set(0, 1, 0);
    camera.lookAt(to);
    camera.fov = FOV;
    camera.updateProjectionMatrix();
  }

  // Nobody walks between the camera and the bench.
  clears(pos) { return this.playing && Math.hypot(pos[0] - this.benches[this.mine.bench].at[0], pos[1] - this.benches[this.mine.bench].at[1]) < 110; }

  score() { return this.mine && { points: [this.mine.set.reps], side: 0, over: this.mine.set.over }; }

  getUp() { this.end(); this.game.left(); }

  end() {
    if (this.playing || this.opening) this.game.send({ up: 1 });
    this.asked = 0;
    this.mine = null;
    this.screen?.close();
    this.screen = null;
  }

  dispose() {
    this.end();
    this.game = null;
  }
}
