// What one hears around the table, all of it made here. The claps are asked of the sound card a little ahead, each at its own
// instant: played when a picture is drawn, they would limp.
const AHEAD = 0.35, LOST = 0.05; // seconds

export class Sounds {
  constructor(audio, at) { Object.assign(this, { audio, at, claps: new Map(), apart: -Infinity }); }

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

  // The crowd claps twice a sip: softly halfway, loudly on the beat. from: when they begin; start: the first beat to drink on.
  follow({ beat, every, tick, now, rate, from, start, until = Infinity }) {
    if (!this.on) return;
    const { ctx } = this.audio, late = (ctx.outputLatency || ctx.baseLatency || 0) + ctx.currentTime - this.clock(now), half = every / 2, wanted = new Set();
    for (let n = Math.ceil((tick - beat) / half); ; n++) {
      const at = beat + n * half, t0 = (at - tick) / rate - late;
      if (t0 > AHEAD || at > until) break;
      if (at <= from) continue;
      wanted.add(at);
      if (this.claps.has(at) || t0 < 0) continue;
      const d = this.audio.out(this.at, 1.5), k = Math.min(1, 0.25 + 0.75 * (at - from) / (start - from));
      if (n % 2) this.noise(d, { t0, dur: 0.05, freq: 1300, q: 1.2, gain: 0.35 * k });
      else [1100, 1400, 1800].forEach((freq, i) => this.noise(d, { t0: t0 + i * 0.009, dur: 0.05, freq, q: 1.1, gain: 0.8 * k }));
      if (at < start && n % 2 === 0) this.tone(d, { t0, type: 'square', freq: 1000, dur: 0.03, gain: 0.1 });
      this.claps.set(at, d);
    }
    for (const [at, d] of this.claps) {
      if (at > tick + 1 && !wanted.has(at)) { d.gain.value = 0; this.claps.delete(at); } else if (at < tick - rate) this.claps.delete(at);
    }
  }

  hush() { for (const d of this.claps.values()) d.gain.value = 0; this.claps.clear(); }

  // verdict: how good the sip was, 0 the best; loud: 1 for our team, less for the other one
  gulp(verdict, loud = 1) {
    if (!this.on) return;
    const d = this.audio.out(this.at, 1.3 * loud), dull = verdict > 1 ? 0.6 : 1;
    this.tone(d, { dur: 0.07, freq: 190 * dull, freqEnd: 110 * dull, gain: 0.7 });
    this.tone(d, { t0: 0.075, dur: 0.05, freq: 240 * dull, freqEnd: 150 * dull, gain: 0.3 });
    if (!verdict) this.tone(d, { type: 'triangle', freq: 880, dur: 0.09, gain: 0.16 });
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
    if (kept) [660, 990].forEach((freq, i) => this.tone(d, { t0: i * 0.07, type: 'triangle', freq, dur: 0.1, gain: 0.3 }));
    else this.noise(d, { dur: 0.6, attack: 0.08, freq: 520, freqEnd: 300, q: 2.2, gain: 0.9 });
  }

  end(won) {
    if (!this.on) return;
    const d = this.audio.out(this.at, 0.9);
    this.noise(d, { dur: 2.6, attack: 0.1, freq: 900, freqEnd: 600, gain: won ? 0.95 : 0.4 });
    if (!won) return;
    this.noise(d, { dur: 1.7, attack: 0.1, freq: 1700, freqEnd: 1100, q: 1.2, gain: 0.45 });
    [523, 659, 784].forEach((freq, i) => this.tone(d, { t0: 0.1 + i * 0.13, type: 'triangle', freq, dur: i === 2 ? 0.5 : 0.16, gain: 0.3 }));
  }

  pour() {
    if (!this.on) return;
    this.noise(this.audio.out(this.at, 0.7), { dur: 0.5, attack: 0.05, freq: 300, freqEnd: 900, q: 1.4, gain: 0.7 });
  }
}
