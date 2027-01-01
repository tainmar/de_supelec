// The brass band behind the table: a recording of a real one (tools/sound/band.mjs, docs/ASSETS.md), that plays at the pace of the
// team. Each beat of the tune falls on a gulp. The same round of it is there once for each pace: when the pace changes, one goes
// on from the next beat in another file, so that the tune never starts again.

export const PACES = [46, 42, 38, 34, 30, 26]; // ticks between two gulps in each file, at 64 a second
export const ROUND = 64; // beats, after which the tune comes round
export const LEAD = 0.25, MARK = 0.05; // seconds: silence before the first beat, and before the tick that says where the file really starts
const RATE = 32000; // samples a second kept in memory: 28 MB for the lot
const SLIP = 0.025; // seconds: further than that from the gulps, it is put right
const SOON = 0.045; // seconds it takes to start or stop something without a click
const mod = (n, m) => ((n % m) + m) % m;

// Where the music starts in what this browser has decoded: each one leaves its own silence before.
export function startOf(samples, rate = RATE) {
  let best = 0;
  for (let i = 1; i < Math.min(samples.length, 0.24 * rate); i++) if (Math.abs(samples[i]) > Math.abs(samples[best])) best = i;
  if (Math.abs(samples[best]) < 0.1) throw new Error('no tick at the start of the music');
  return best / rate + LEAD;
}

export class Band {
  // out: where it is heard. read: the samples of a file, as an AudioBuffer
  constructor(ctx, out, read = (name) => readFile(ctx, name)) {
    Object.assign(this, { ctx, read, cuts: new Map(), run: null, end: null, playing: [] });
    this.near = ctx.createBiquadFilter(); // the more the team gets carried away, the closer the band
    this.near.type = 'lowpass';
    this.near.connect(out);
  }

  // The pace of the start first, and the others while one plays.
  async load() {
    for (const pace of PACES) this.cuts.set(pace, await this.cut(`${pace}`, pace / 64));
    this.end = await this.cut('end', 1);
  }
  async cut(name, every) { const buffer = await this.read(name); return { buffer, every, from: startOf(buffer.getChannelData(0), buffer.sampleRate) }; }

  // At every picture. next: when the next gulp is due on the clock of the sound card, seconds between two, and the pace; null: silence.
  // The tune starts with the first gulp, after the beats that count down to it.
  follow(next) {
    if (this.over) return;
    const cut = next && this.nearest(next.pace), now = this.ctx.currentTime;
    if (!cut) return this.stop();
    const { run } = this, { every } = next, k = Math.floor((next.at - now - SOON) / every); // the first beat that there is time to play
    let at = next.at - k * every, beat = run ? run.beat + Math.round((at - run.at) / run.every) : -k;
    const off = run ? (at - run.at) / run.every : 0, right = run?.cut === cut && Math.abs(off - Math.round(off)) * run.every < SLIP;
    if (right && beat + 1 < ROUND) return;
    if (right && beat + 1 === ROUND) { at += every; beat++; } // the round ends: the next one is asked for a beat ahead
    this.play(cut, mod(beat, ROUND), at, every, Math.min(1, Math.max(0, (PACES[0] - next.pace) / (PACES[0] - PACES.at(-1)))));
  }
  nearest(pace) { let best = null; for (const [p, cut] of this.cuts) if (!best || Math.abs(p - pace) < Math.abs(best[0] - pace)) best = [p, cut]; return best?.[1]; }

  // beat of that file, at that instant. level: how carried away the team is, from 0 to 1
  play(cut, beat, at, every, level) {
    const rate = cut.every / every, gain = this.ctx.createGain(), source = this.ctx.createBufferSource();
    this.hush(at);
    source.buffer = cut.buffer;
    source.playbackRate.value = rate;
    source.connect(gain).connect(this.near);
    const from = at - SOON * 0.7;
    gain.gain.setValueAtTime(0, from);
    gain.gain.linearRampToValueAtTime(0.7 + 0.3 * level, at - 0.004);
    this.near.frequency.setTargetAtTime(3000 * 5 ** level, at, 0.15);
    source.start(from, cut.from + beat * cut.every - (at - from) * rate);
    this.playing.push(this.run = { cut, beat, at, every, source, gain, until: Infinity });
  }

  // What plays, and what was to play, out of the way at that instant.
  hush(at, fade = 0.05) {
    this.playing = this.playing.filter((run) => run.until > this.ctx.currentTime);
    for (const run of this.playing) if (run.until > at + fade * 2) {
      run.gain.gain.cancelScheduledValues(at - 0.01);
      run.gain.gain.setTargetAtTime(0, at - 0.01, fade / 3);
      run.source.stop(run.until = at + fade * 2);
    }
    this.run = null;
  }
  stop() { this.hush(this.ctx.currentTime + 0.02, 0.15); }

  // The race is over. Won: the last bars, the last chord and the people who clap. Lost: the band runs out of breath.
  finish(won) {
    const { run } = this, now = this.ctx.currentTime;
    if (!run || this.over) return;
    this.over = true;
    if (won && this.end) return this.play(this.end, 0, run.at + Math.ceil((now + SOON - run.at) / run.every) * run.every, 1, 1);
    run.source.playbackRate.setTargetAtTime(run.source.playbackRate.value * 0.45, now, 0.5);
    this.hush(now + 0.5, 1.2);
  }

  again() { this.stop(); this.over = false; } // another race
  close() { this.stop(); this.cuts.clear(); this.near.disconnect(); }
}

async function readFile(ctx, name) {
  const answer = await fetch(new URL(`../../assets/sfx/band/${name}.mp3`, import.meta.url));
  if (!answer.ok) throw new Error(`${name}.mp3: ${answer.status}`);
  const Offline = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  return new Offline(1, 1, RATE).decodeAudioData(await answer.arrayBuffer());
}
