// The music of the « Trophée Ricard »: no file, every note is made here and asked of the sound card a little ahead, on the beats
// of the team. A sip is due on each beat (84 to 148 a minute), and the music cuts it in four steps: what falls on the first
// one is what one taps on. It gets faster when the beats do, and fuller with the élan: more players, higher, busier. Losing
// the élan is heard at once: a beat of emptiness, then the few of the start.
// Nothing of the game in here: `plan` says which notes fall when, `Music` plays them on any AudioContext.

export const STEPS = 4;          // steps in a beat
const AHEAD = 0.35;              // seconds of notes asked of the sound card ahead
const LOOSE = 0.005;             // seconds: people do not play like a clock, and never the same two

// A number from 0 to 1 that is always the same for the same note: nothing here is drawn by chance.
function hash(a, b, c) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const mod = (n, m) => ((n % m) + m) % m;

// ---- the three pieces. Each says, for a step of a beat, who plays what: [voice, note (midi) or 0, how loud, how long in steps].
// i: the beat, from 0 at the first sip of the glass and negative between two glasses; s: the step in it; pace: the élan, 0 to 5,
// and 6 for the last glass of a close race; intro: before the first sip of the race; lost: the élan has just been lost.
// A tune is written in half beats, two beats to a chord: eight beats and it comes round.
const half = (i, s) => mod(i, 8) * 2 + s / 2, chord = (i) => mod(Math.floor(i / 2), 4), phrase = (i) => mod(Math.floor(i / 8), 2);

// A student brass band: the tuba on the beat, the trombones after it, the trumpets once it goes well.
const BAND = {
  tuba: [[41, 48], [41, 48], [46, 41], [48, 43]],
  bones: [[57, 60, 65], [57, 60, 65], [58, 62, 65], [55, 60, 64]],
  riff: [[72, 0, 69, 72, 74, 0, 72, 0, 74, 77, 74, 0, 76, 0, 79, 76], [77, 0, 76, 74, 72, 0, 69, 0, 70, 74, 77, 0, 79, 0, 76, 72]],
  under: { 69: 65, 70: 67, 72: 69, 74: 70, 76: 72, 77: 74, 79: 76 },
};
function fanfare(i, s, pace, intro, lost) {
  const out = [], c = chord(i);
  if (intro) { // sticks, and the tuba takes its breath on the last beat
    if (s === 0) out.push(['stick', 0, 0.7, 1]);
    if (i === -1 && s === 2) out.push(['tuba', 38, 0.8, 2], ['snare', 0, 0.5, 1]);
    return out;
  }
  if (i < 0) { // between two glasses: a roll that swells and the tuba walks up to the next one; or, the élan lost, nearly nothing
    if (lost) { if (i === -1 && s === 0) out.push(['tuba', 36, 0.7, 4]); return out; }
    out.push(['snare', 0, 0.3 + 0.09 * ((i + 2) * STEPS + s), 1]);
    if (s % 2 === 0) out.push(['tuba', 36 + (i + 2) * 2 + s / 2, 0.8, 2]);
    if (i === -1 && s === 2) out.push(['bones', 60, 0.6, 2], ['bones', 64, 0.6, 2]);
    return out;
  }
  if (s === 0) {
    out.push(['drum', 0, 1, 1], ['tuba', BAND.tuba[c][mod(i, 2)], 1, 2]);
    if (mod(i, 8) === 0 && (pace >= 4 || i === 0)) out.push(['crash', 0, 0.7, 6]);
    if (pace >= 6 || (pace >= 5 && mod(i, 2) === 0)) out.push(['hey', 0, 0.6, 2]);
  }
  if (s === 2) { out.push(['snare', 0, 0.5 + 0.07 * pace, 1]); if (pace >= 1) for (const n of BAND.bones[c]) out.push(['bones', n, 0.5, 1.5]); }
  if (pace >= 3 && s % 2 === 0) out.push(['hat', 0, s ? 0.5 : 0.3, 1]);
  if (pace >= 4 && s % 2) out.push(['snare', 0, 0.2, 1]);
  const n = s % 2 ? 0 : BAND.riff[phrase(i)][half(i, s)];
  if (n && pace >= 2) {
    out.push(['trumpet', n, 0.8, 2]);
    if (pace >= 4) out.push(['trumpet', BAND.under[n], 0.55, 2]);
    if (pace >= 5) out.push(['fife', n + 12, 0.4, 2]);
  }
  return out;
}

// A party tune of around 2008: a kick on every beat, the bass between them, a hook that climbs.
const PARTY = {
  bass: [45, 41, 48, 43],
  stab: [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]],
  hook: [[69, 72, 76, 72, 69, 72, 77, 72, 67, 72, 76, 72, 67, 71, 74, 79], [81, 76, 72, 76, 81, 77, 72, 77, 79, 76, 72, 76, 79, 74, 71, 74]],
};
function soiree(i, s, pace, intro, lost) {
  const out = [], c = chord(i);
  if (intro) {
    if (s === 0) out.push(['kick', 0, 0.8, 1]);
    if (i === -1 && s % 2 === 0) out.push(['hat', 0, 0.4 + 0.1 * s, 1]);
    return out;
  }
  if (i < 0) { // between two glasses: the drums leave and something rises; or, the élan lost, the bottom alone
    if (lost) { if (i === -1 && s === 0) out.push(['sub', 33, 0.8, 4]); return out; }
    const k = ((i + 2) * STEPS + s) / 8;
    out.push(['rise', 60 + 12 * k, 0.35 + 0.4 * k, 1], ['snare', 0, 0.2 + 0.5 * k, 1]);
    return out;
  }
  if (s === 0) {
    out.push(['kick', 0, 1, 1], ['sub', PARTY.bass[c] - 12, 0.7, 1]);
    if (mod(i, 2) === 0) for (const n of PARTY.stab[c]) out.push(['stab', n, 0.5 + 0.06 * pace, 3]);
    if (mod(i, 2) === 1 && pace >= 1) out.push(['clap', 0, 0.7, 1]);
    if (mod(i, 8) === 0 && (pace >= 4 || i === 0)) out.push(['crash', 0, 0.6, 6]);
    if (pace >= 6 || (pace >= 5 && mod(i, 4) === 0)) out.push(['hey', 0, 0.5, 2]);
  }
  if (s === 2) { out.push(['bass', PARTY.bass[c], 0.8, 1.5]); if (pace >= 2) out.push(['hat', 0, 0.6, 1]); }
  if (s % 2 && pace >= 4) out.push(['hat', 0, 0.28, 1]);
  if (pace >= 5 && s === 3 && mod(i, 2) === 1) out.push(['snare', 0, 0.35, 1]);
  if (pace >= 2 && s % 2 === 0 && (pace >= 3 || s === 0)) {
    const n = PARTY.hook[phrase(i)][half(i, s)];
    out.push(['lead', n, 0.6, 1.6]);
    if (pace >= 4) out.push(['lead', n + 12, 0.3, 1.6]);
  }
  return out;
}

// The room alone: fists on the table on the beat, hands between the beats, feet and voices as it gets hot.
function salle(i, s, pace, intro, lost) {
  const out = [];
  if (intro) {
    if (s === 0) out.push(['fist', 0, 0.6, 1]);
    if (s === 2 && i >= -2) out.push(['hands', 0, 0.4, 1]);
    return out;
  }
  if (i < 0) { // between two glasses: everybody drums on the table; or, the élan lost, one fist
    if (lost) { if (i === -1 && s === 0) out.push(['fist', 0, 0.6, 1]); return out; }
    out.push(['knock', 0, 0.3 + 0.08 * ((i + 2) * STEPS + s), 1]);
    return out;
  }
  if (s === 0) {
    out.push(['fist', 0, 1, 1]);
    if (pace >= 1) out.push(['stomp', 0, 0.8, 1]);
    if (pace >= 2) out.push(['hands', 0, 0.4 + 0.06 * pace, 1]);
    if (pace >= 4 || (pace >= 1 && mod(i, 2) === 0)) out.push(['hey', 0, 0.45 + 0.07 * pace, 2]);
  }
  if (s === 2) { out.push(['hands', 0, 0.5 + 0.05 * pace, 1]); if (pace >= 3) out.push(['knock', 0, 0.6, 1]); if (pace >= 5) out.push(['ho', 0, 0.5, 2]); }
  if (s % 2 && pace >= 3) out.push(['knock', 0, 0.25 + 0.04 * pace, 1]);
  if (pace >= 4 && s === 2 && mod(i, 4) === 3) out.push(['whistle', 0, 0.4, 2]);
  if (pace >= 6 && s === 0 && mod(i, 2) === 1) out.push(['ooh', 0, 0.5, 6]); // the last glass: the room holds its breath aloud
  return out;
}

export const PIECES = { fanfare, soiree, salle };
// Who is played by several people, each a little off the others.
const HUMAN = new Set(['bones', 'trumpet', 'snare', 'fist', 'hands', 'knock', 'stomp', 'hey', 'ho', 'tuba', 'fife']);

// The notes of a piece that fall after `from` and up to `to`, in ticks. grid: { beat: a beat of the team, every: ticks between
// two, pace: the élan, start: the first sip of the race (before it, the piece only counts in), lost: the élan has just been
// lost, until the glass after it has been handed over, peak: the last glass of a close race }.
// Each is { tick, step, v: the voice, n: the note in midi or 0, g: how loud, len: how long in ticks, off: seconds late or early }.
export function plan(piece, grid, from, to) {
  const { beat, every, start = -Infinity, lost = false, peak = false } = grid, each = every / STEPS, notes = PIECES[piece], out = [];
  const pace = peak ? 6 : Math.max(0, Math.min(5, grid.pace));
  for (let k = Math.floor((from - beat) / each + 1e-6) + 1; beat + k * each <= to + 1e-6; k++) {
    const tick = beat + k * each, i = Math.floor(k / STEPS), s = mod(k, STEPS);
    for (const [v, n, g, len] of notes(i, s, pace, tick < start - 0.01, lost)) {
      const off = HUMAN.has(v) ? (hash(k, n, v.length * 31 + v.charCodeAt(0)) - 0.5) * 2 * LOOSE : 0;
      out.push({ tick, step: s, v, n, g, len: len * each, off });
    }
  }
  return out;
}

// ---- how each voice sounds
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
// The mouths of a room: the three places where a throat rings for each vowel, and how much.
const VOWELS = { e: [[430, 1], [2050, 0.45], [2650, 0.25]], o: [[460, 1], [820, 0.5], [2500, 0.12]], a: [[760, 1], [1250, 0.55], [2600, 0.2]] };
const THROATS = [118, 147, 196, 233, 262];

export class Music {
  // ctx: an AudioContext, or one that renders to a file; dest: the node to play into; piece: a name of PIECES
  constructor(ctx, dest, piece = 'fanfare') { Object.assign(this, { ctx, dest, piece, done: -Infinity, bus: null, quiet: false, held: null }); }

  // Everything goes through one node, with a little of the room behind it: two short echoes, duller each time round.
  get out() {
    if (this.bus) return this.bus;
    const c = this.ctx, bus = this.bus = c.createGain(), squeeze = c.createDynamicsCompressor(), level = c.createGain();
    squeeze.threshold.value = -18; squeeze.ratio.value = 6; squeeze.attack.value = 0.003; squeeze.release.value = 0.12;
    level.gain.value = LEVEL;
    // and a ceiling that bends instead of breaking: the first instant of a drum goes through the squeeze
    const soft = c.createWaveShaper(), curve = new Float32Array(1025);
    for (let n = 0; n < 1025; n++) curve[n] = Math.tanh((n / 512 - 1) * 1.5) / Math.tanh(1.5);
    soft.curve = curve;
    bus.connect(squeeze).connect(soft).connect(level).connect(this.dest);
    for (const [time, back] of [[0.047, 0.3], [0.083, 0.24]]) {
      const delay = c.createDelay(0.2), dull = c.createBiquadFilter(), g = c.createGain(), wet = c.createGain();
      delay.delayTime.value = time; dull.type = 'lowpass'; dull.frequency.value = 2400; g.gain.value = back; wet.gain.value = 0.16;
      bus.connect(delay).connect(dull).connect(g).connect(delay);
      dull.connect(wet).connect(squeeze);
    }
    const len = c.sampleRate, d = (this.hiss = c.createBuffer(1, len, c.sampleRate)).getChannelData(0);
    for (let n = 0, seed = 1234567; n < len; n++) { seed = (seed * 16807) % 2147483647; d[n] = seed / 1073741823.5 - 1; }
    return bus;
  }

  // Once per picture. beat, every, pace: the beats of the team now; tick: now, as the server counts; rate: ticks a second;
  // start: the first sip of the race; until: nothing after that tick; late: seconds the sound card takes to be heard;
  // lost, peak: as `plan` takes them.
  follow({ beat, every, pace, tick, rate, start = -Infinity, until = Infinity, late = 0, lost = false, peak = false }) {
    const c = this.ctx, from = Math.max(this.done, tick), to = Math.min(until, tick + AHEAD * rate);
    if (this.quiet) { this.quiet = false; this.out.gain.setTargetAtTime(1, c.currentTime, 0.01); }
    if (to <= from) return;
    this.schedule({ beat, every, pace, start, lost, peak }, from, to, (t) => c.currentTime + (t - tick) / rate - late, rate);
  }

  // The notes after `from` and up to `to`. at(tick): when that tick is, in the time of the sound card. A note is never asked
  // twice, whatever the beats have become meanwhile: what is before `to` is done.
  schedule(grid, from, to, at, rate = 60) {
    for (const note of plan(this.piece, grid, from, to)) this.play(note.v, Math.max(this.ctx.currentTime, at(note.tick) + note.off), note.n, note.g, note.len / rate);
    this.done = to;
  }

  // Nothing more is heard of what was asked ahead: a race ends, or starts again.
  hush() {
    if (this.bus) { this.quiet = true; this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015); }
    this.done = -Infinity; this.held = null;
  }

  // ---- what the race tells. when: in the time of the sound card, now if not said.
  // A sip of ours, 0 the best: the glass stays at the mouth, so it is a throat one hears, and a small bell when it is perfect.
  sip(verdict, when = this.ctx.currentTime) {
    this.play('gulp', when, 0, verdict > 1 ? 0.5 : 1, 0.13);
    if (verdict === 0) this.play('ping', when, this.piece === 'soiree' ? 88 : 89, 0.45, 0.12);
  }

  // The finger is down on the last of a glass: the room goes « ooOOOH » for as long as it empties, four seconds at most.
  hold(when = this.ctx.currentTime) {
    const c = this.ctx, g = c.createGain(), bus = this.out;
    g.gain.value = 1; g.connect(bus);
    this.held = g;
    this.bus = g; // what is played now can be cut short
    this.play('ooh', when, 0, 0.8, 4);
    this.bus = bus;
  }

  // The finger is up: the « ooOOOH » stops there, the glass hits the table and the room answers, glad or not. kept: handed
  // over on the beat; theirs: it was the other team, heard from their side of the table and not for us to cheer.
  release(kept, when = this.ctx.currentTime, { theirs = false } = {}) {
    if (this.held && !theirs) { this.held.gain.setTargetAtTime(0, when, 0.02); this.held = null; }
    this.slam(kept, when, { theirs });
  }

  slam(kept, when = this.ctx.currentTime, { theirs = false } = {}) {
    this.play('clack', when, 0, theirs ? 0.4 : 1, 0.2);
    if (theirs) { if (kept) this.play('far', when + 0.06, 0, 0.5, 0.7); return; }
    if (kept) { this.play('cheer', when + 0.04, 0, 0.9, 1.0); if (this.piece !== 'salle') this.play('crash', when, 0, 0.7, 1); }
    else { this.play('aww', when + 0.08, 0, 0.8, 0.9); if (this.piece === 'fanfare') this.play('slide', when + 0.05, 58, 0.7, 0.7); }
  }

  end(won, when = this.ctx.currentTime) {
    this.hush();
    this.quiet = false; this.out.gain.setTargetAtTime(1, when, 0.01);
    if (!won) { this.play('aww', when, 0, 0.8, 1.2); if (this.piece === 'fanfare') this.play('slide', when, 53, 0.8, 1); return; }
    this.play('cheer', when, 0, 1, 2.2);
    if (this.piece === 'salle') return;
    const voice = this.piece === 'fanfare' ? 'trumpet' : 'lead';
    [65, 69, 72].forEach((n, k) => this.play(voice, when + k * 0.13, n + 12, 0.7, k === 2 ? 0.7 : 0.13));
    this.play(this.piece === 'fanfare' ? 'tuba' : 'sub', when + 0.26, 41, 1, 0.7); this.play('crash', when + 0.26, 0, 0.8, 1.5);
  }

  // ---- the instruments
  osc(type, freq, t, dur, gain, { attack = 0.005, to = null, cut = null, open = null, q = 0.8, detune = 0, hold = 0.6 } = {}) {
    const c = this.ctx, out = this.out, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + attack + (dur - attack) * hold); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let last = o;
    if (cut) {
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut, t);
      if (open) { f.frequency.linearRampToValueAtTime(open, t + Math.min(0.06, dur / 2)); f.frequency.linearRampToValueAtTime(Math.max(cut, open * 0.6), t + dur); }
      last = o.connect(f);
    }
    last.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noise(t, dur, gain, { type = 'bandpass', freq = 1000, to = null, q = 1, attack = 0.002, from = 0 } = {}) {
    const c = this.ctx, out = this.out, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.hiss; src.loop = true;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, mod(from, 0.8)); src.stop(t + dur + 0.02);
  }

  // A throat: a buzz through the three places where that vowel rings. from, to: how high it starts and ends.
  throat(t, dur, gain, vowel, from, to = from, attack = 0.02) {
    const c = this.ctx, out = this.out, o = c.createOscillator(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.setValueAtTime(gain, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [freq, much] of VOWELS[vowel]) {
      const f = c.createBiquadFilter(), m = c.createGain();
      f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 7; m.gain.value = much * 2.2;
      o.connect(f).connect(m).connect(g);
    }
    g.connect(out);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // Several of the room at once, each with their own throat and their own time.
  voices(t, dur, gain, vowel, bend, many = 4) {
    for (let k = 0; k < many; k++) {
      const f = THROATS[k % THROATS.length] * (1 + 0.03 * hash(k, many, 7)), late = 0.03 * hash(k, 3, many);
      this.throat(t + late, dur * (0.85 + 0.15 * hash(k, 5, many)), gain / Math.sqrt(many), vowel, f * bend[0], f * bend[1], Math.min(0.25, dur * 0.2));
    }
  }

  // v: the voice; t: when; n: the note in midi; g: how loud; dur: seconds
  play(v, t, n, g, dur) {
    const f = n ? hz(n) : 0, k50 = Math.round(t * 50);
    switch (v) {
      case 'tuba': this.osc('sawtooth', f, t, Math.max(0.16, dur * 0.85), 0.42 * g, { attack: 0.018, cut: 320, open: 900, q: 1.2 }); this.osc('sine', f, t, Math.max(0.16, dur * 0.85), 0.16 * g, { attack: 0.02 }); break;
      case 'bones': this.osc('sawtooth', f, t, Math.max(0.09, Math.min(0.16, dur)), 0.26 * g, { attack: 0.012, cut: 800, open: 2000, hold: 0.4 }); break;
      case 'trumpet': for (const d of [-7, 6]) this.osc('sawtooth', f, t, Math.max(0.1, dur * 0.8), 0.24 * g, { attack: 0.014, cut: 1000, open: 3800, q: 1.5, detune: d }); break;
      case 'fife': this.osc('triangle', f, t, Math.max(0.08, dur * 0.6), 0.22 * g, { attack: 0.01 }); break;
      case 'slide': this.osc('sawtooth', f, t, dur, 0.28 * g, { attack: 0.03, to: f * 0.62, cut: 700, open: 1500 }); break;
      case 'drum': this.osc('sine', 120, t, 0.18, 0.5 * g, { attack: 0.003, to: 55, hold: 0.15 }); this.noise(t, 0.04, 0.4 * g, { type: 'lowpass', freq: 1100 }); break;
      case 'kick': this.osc('sine', 160, t, 0.17, 0.55 * g, { attack: 0.002, to: 50, hold: 0.2 }); this.noise(t, 0.014, 0.3 * g, { type: 'highpass', freq: 2500 }); break;
      case 'snare': this.noise(t, 0.11, 0.6 * g, { freq: 2100, q: 0.7, from: t }); this.osc('triangle', 210, t, 0.07, 0.25 * g, { to: 150, hold: 0.1 }); break;
      case 'stick': this.noise(t, 0.03, 0.5 * g, { freq: 2600, q: 4 }); this.osc('square', 1650, t, 0.02, 0.08 * g, { hold: 0.1 }); break;
      case 'hat': this.noise(t, 0.035, 0.3 * g, { type: 'highpass', freq: 7000, from: t * 3 }); break;
      case 'crash': this.noise(t, Math.max(0.5, dur), 0.3 * g, { type: 'highpass', freq: 4800, attack: 0.004 }); break;
      case 'clap': for (let k = 0; k < 3; k++) this.noise(t + k * 0.011, k === 2 ? 0.12 : 0.02, 0.5 * g, { freq: 1300 + 250 * k, q: 1.1, from: k * 0.21 }); break;
      case 'sub': this.osc('sine', f, t, Math.max(0.14, dur * 0.9), 0.22 * g, { attack: 0.006 }); this.osc('triangle', f * 2, t, Math.max(0.14, dur * 0.9), 0.16 * g, { attack: 0.006 }); break;
      case 'bass': for (const d of [-9, 9]) this.osc('sawtooth', f, t, Math.max(0.09, dur * 0.8), 0.26 * g, { attack: 0.004, cut: 450, open: 1700, q: 3, detune: d, hold: 0.3 }); break;
      case 'stab': for (const d of [-14, 0, 13]) this.osc('sawtooth', f, t, Math.max(0.12, dur * 0.7), 0.1 * g, { attack: 0.006, cut: 1500, open: 4200, detune: d, hold: 0.35 }); break;
      case 'lead': this.osc('square', f, t, Math.max(0.07, dur * 0.85), 0.17 * g, { attack: 0.004, cut: 1800, open: 5200, q: 2, hold: 0.3 }); this.osc('sawtooth', f, t, Math.max(0.07, dur * 0.85), 0.13 * g, { attack: 0.004, cut: 2400, detune: 11, hold: 0.3 }); break;
      case 'rise': this.noise(t, Math.max(0.08, dur), 0.3 * g, { freq: f * 4, q: 3, attack: dur * 0.7 }); break;
      case 'ping': this.osc('triangle', f, t, Math.max(0.09, dur), 0.16 * g, { attack: 0.002, hold: 0.1 }); break;
      // the table and the room
      case 'gulp': this.osc('sine', 190, t, 0.07, 0.3 * g, { to: 110, hold: 0.2 }); this.osc('sine', 240, t + 0.075, 0.05, 0.15 * g, { to: 150, hold: 0.2 }); break;
      case 'clack': this.osc('sine', 240, t, 0.09, 0.55 * g, { attack: 0.001, to: 80, hold: 0.1 }); this.noise(t, 0.03, 0.8 * g, { freq: 2500, q: 0.9 }); this.osc('sine', 2350, t + 0.004, 0.16, 0.1 * g, { hold: 0.1 }); break;
      case 'fist': for (let k = 0; k < 3; k++) { const late = 0.012 * hash(k, 1, k50); this.osc('sine', 110 + 18 * k, t + late, 0.12, 0.32 * g, { attack: 0.002, to: 60, hold: 0.1 }); this.noise(t + late, 0.04, 0.6 * g, { type: 'lowpass', freq: 700 + 250 * k, from: k * 0.3 }); } break;
      case 'stomp': this.osc('sine', 85, t + 0.006, 0.14, 0.35 * g, { attack: 0.004, to: 45, hold: 0.1 }); this.noise(t + 0.006, 0.05, 0.4 * g, { type: 'lowpass', freq: 400 }); break;
      case 'knock': this.noise(t, 0.022, 0.8 * g, { freq: 850, q: 2.5, from: t * 2 }); this.osc('sine', 190, t, 0.04, 0.2 * g, { to: 120, hold: 0.1 }); break;
      case 'hands': for (let k = 0; k < 4; k++) this.noise(t + 0.016 * hash(k, 2, k50), 0.07, 0.55 * g, { freq: 1050 + 320 * k, q: 1.2, from: k * 0.17 + t }); break;
      case 'hey': this.voices(t, Math.max(0.14, Math.min(0.22, dur)), 0.5 * g, 'e', [1.25, 1.05], 4); break;
      case 'ho': this.voices(t, Math.max(0.14, Math.min(0.22, dur)), 0.45 * g, 'o', [1, 0.9], 3); break;
      case 'ooh': this.voices(t, dur, 0.55 * g, 'o', [0.8, 1.5], 5); this.noise(t, dur, 0.1 * g, { freq: 900, to: 2200, q: 0.6, attack: dur * 0.8 }); break;
      case 'whistle': this.osc('sine', 1900, t, Math.max(0.12, dur), 0.1 * g, { attack: 0.02, to: 2900 }); break;
      case 'cheer': this.voices(t, dur, 0.6 * g, 'a', [1, 1.3], 5); this.noise(t, dur, 0.3 * g, { freq: 1500, to: 2600, q: 0.5, attack: 0.12 }); for (let k = 0; k < 6; k++) this.play('hands', t + 0.1 + 0.11 * k + 0.05 * hash(k, 9, 1), 0, 0.5 * g, 0.07); break;
      case 'far': this.voices(t, dur, 0.3 * g, 'a', [1, 1.2], 3); this.noise(t, dur, 0.12 * g, { type: 'lowpass', freq: 900, attack: 0.1 }); break;
      case 'aww': this.voices(t, dur, 0.6 * g, 'o', [1.15, 0.7], 5); break;
      default: throw new Error('no such voice: ' + v);
    }
  }
}

// How loud the whole is, after the squeeze: set by measure, so that nothing clips (tools/sound/relais.mjs).
const LEVEL = 0.85;
