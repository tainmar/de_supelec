// What one hears around the table: throats, glasses and the room, made here from noise. No music and nothing that beats time:
// a recording will, and `next` tells it when.
const LOST = 0.05; // seconds

export class Sounds {
  constructor(audio, at) { Object.assign(this, { audio, at, beat: null, apart: -Infinity }); }

  get on() { return this.audio.ready(); }
  noise(dest, how) { this.audio.noiseBurst(dest, { type: 'bandpass', ...how }); }
  tone(dest, how) { this.audio.tone(dest, how); }

  // The time of the sound card, in seconds. It only says it from time to time, up to a hundredth of a second late: the least late
  // it has been, compared with the clock of the page, is right.
  clock(now) {
    const apart = this.audio.ctx.currentTime - now / 1000;
    this.apart = apart < this.apart - LOST ? apart : Math.max(apart, this.apart - 1e-6);
    return now / 1000 + this.apart;
  }

  // The beat, for whatever plays along with the race: when the next gulp is due on the clock of the sound card, and how far
  // apart they are now. Nothing is played here: no click says the beat. beat: one of them, every: ticks between two (from 46
  // down to 26 as the team gets faster), tick and now: the same instant on both clocks, rate: ticks a second.
  // Returns { at: seconds, of AudioContext.currentTime; every: seconds; pace: ticks }, null while there is no sound.
  next({ beat, every, tick, now, rate }) {
    if (!this.on) return null;
    const { ctx } = this.audio, late = (ctx.outputLatency || ctx.baseLatency || 0) + ctx.currentTime - this.clock(now);
    const due = beat + Math.max(0, Math.ceil((tick - beat) / every)) * every;
    return this.beat = { at: ctx.currentTime + (due - tick) / rate - late, every: every / rate, pace: every };
  }

  hush() { this.beat = null; }

  // verdict: how good the sip was, 0 the best; loud: 1 for our team, less for the other one
  gulp(verdict, loud = 1) {
    if (!this.on) return;
    const d = this.audio.out(this.at, 1.3 * loud), dull = verdict > 1 ? 0.6 : 1;
    this.tone(d, { dur: 0.07, freq: 190 * dull, freqEnd: 110 * dull, gain: 0.7 });
    this.tone(d, { t0: 0.075, dur: 0.05, freq: 240 * dull, freqEnd: 150 * dull, gain: 0.3 });
  }

  cough() {
    if (!this.on) return;
    const d = this.audio.out(this.at, 1.4);
    for (const t0 of [0, 0.16]) this.noise(d, { t0, dur: 0.09, freq: 420, freqEnd: 260, q: 1.5, gain: 1 });
  }

  // The glass hits the table: what the next one waits for.
  slam(loud = 1) {
    if (!this.on) return;
    const d = this.audio.out(this.at, 1.7 * loud);
    this.tone(d, { dur: 0.09, freq: 240, freqEnd: 80, gain: 1 });
    this.noise(d, { dur: 0.025, freq: 2500, q: 0.9, gain: 0.8 });
    this.tone(d, { t0: 0.004, dur: 0.16, freq: 2350, freqEnd: 2320, gain: 0.07 }); // the glass itself
  }

  relay(kept) {
    if (!this.on) return;
    const d = this.audio.out(this.at, 1);
    if (kept) this.noise(d, { dur: 0.7, attack: 0.06, freq: 1500, freqEnd: 1000, q: 1.1, gain: 0.55 }); // the room, glad
    else this.noise(d, { dur: 0.6, attack: 0.08, freq: 520, freqEnd: 300, q: 2.2, gain: 0.9 });
  }

  end(won) {
    if (!this.on) return;
    const d = this.audio.out(this.at, 0.9);
    this.noise(d, { dur: 2.6, attack: 0.1, freq: 900, freqEnd: 600, gain: won ? 0.95 : 0.4 });
    if (!won) return;
    this.noise(d, { dur: 1.7, attack: 0.1, freq: 1700, freqEnd: 1100, q: 1.2, gain: 0.45 });
  }

  pour() {
    if (!this.on) return;
    this.noise(this.audio.out(this.at, 0.7), { dur: 0.5, attack: 0.05, freq: 300, freqEnd: 900, q: 1.4, gain: 0.7 });
  }
}
