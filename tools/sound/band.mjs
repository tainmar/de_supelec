// The brass band of the « Trophée Ricard », from a recording of a real one:  node tools/sound/band.mjs bella-ciao.mp3
//   → client/assets/sfx/band/<ticks between two gulps>.mp3, and end.mp3
// The recording: « 240525_154001_FR_Brass_band_in_public_garden » by Kevin Luce (kevp888), https://freesound.org/s/738124/, CC BY 4.0.
// The tune comes round every 64 beats: one round of it, from the start of a phrase, once for each pace of the game, every beat
// stretched so that it falls on a gulp. Nothing is played by a machine. Needs ffmpeg with librubberband.
//
// A phone may leave some silence before what it decodes, and not all the same: each file starts with a tick, MARK seconds in, that
// client/games/relais/band.js looks for and never plays. The music starts LEAD seconds after it.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { LEAD, MARK, PACES, ROUND } from '../../client/games/relais/band.js';

const RATE = 32000, FROM = 204, LAST = 428, TEMPO = 152; // in the recording: the beat the round starts on, the one of the last chord, beats a minute
const TAIL = 0.3; // seconds of the next beat, to fade out on
const OUT = new URL('../../client/assets/sfx/band/', import.meta.url).pathname, big = { maxBuffer: 1 << 30 };
const floats = (b) => new Float32Array(b.buffer, b.byteOffset, b.length >> 2);
const sound = (args, rate = RATE) => floats(Buffer.from(execFileSync('ffmpeg', ['-v', 'fatal', ...args, '-ac', '1', '-ar', `${rate}`, '-f', 'f32le', '-'], big)));

// When the beats fall, in seconds: where the sound gets louder, low or high, at about the right distance from the one before.
export function beats(x, rate, apart) {
  const hop = Math.round(rate / 200), fps = rate / hop, n = Math.floor(x.length / hop) - 1, rise = new Float32Array(n), bands = [new Float32Array(n), new Float32Array(n)];
  let low = 0;
  for (let i = 0; i < n * hop; i++) { low += (x[i] - low) * (880 / rate); const k = Math.floor(i / hop); bands[0][k] += low * low; bands[1][k] += (x[i] - low) ** 2; }
  for (const [b, band] of bands.entries()) for (let k = 6; k < n; k++) {
    let was = 0, is = 0;
    for (let j = 1; j <= 5; j++) { was += band[k - j]; is += band[Math.min(n - 1, k + j - 1)]; }
    rise[k] += Math.max(0, Math.log(1e-3 + is) - Math.log(1e-3 + was)) * (b ? 1 : 1.5);
  }
  const P = apart * fps, score = new Float32Array(n), from = new Int32Array(n).fill(-1), list = [];
  for (let k = 0; k < n; k++) {
    let best = 0;
    for (let j = Math.max(0, Math.round(k - P * 1.25)); j <= k - P * 0.8; j++) { const s = score[j] - 60 * Math.log((k - j) / P) ** 2; if (s > best) { best = s; from[k] = j; } }
    score[k] = rise[k] + best;
  }
  let k = n - 1;
  for (let j = n - Math.round(P); j < n; j++) if (score[j] > score[k]) k = j;
  for (; k >= 0; k = from[k]) list.unshift(k / fps);
  // how far from a given time the sound rises the most, in seconds
  const near = (t, within = 0.07) => { let best = [0, 0]; for (let d = -Math.round(within * fps); d <= within * fps; d++) { const v = rise[Math.round(t * fps) + d] ?? 0; if (v > best[0]) best = [v, d / fps]; } return best[1]; };
  return { list, near };
}

// x: the music, its first beat LEAD seconds in. The tick goes before it, on silence.
function write(name, x, kbps) {
  const y = new Float32Array(Math.round(MARK * RATE) + x.length), from = Math.round(MARK * RATE), quiet = Math.round((LEAD - 0.04) * RATE), fade = Math.round(0.02 * RATE);
  for (let i = quiet; i < x.length; i++) y[from + i] = x[i] * Math.min(1, (i - quiet) / fade);
  y[from] = 0.9; y[from + 1] = -0.9;
  const made = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', `${RATE}`, '-i', '-', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-map_metadata', '-1', path.join(OUT, `${name}.mp3`)], { input: Buffer.from(y.buffer), ...big });
  if (made.status) throw new Error(String(made.stderr));
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const file = process.argv[2], { list: at } = beats(sound(['-i', file], 11025), 11025, 60 / TEMPO);
  fs.mkdirSync(OUT, { recursive: true });
  // wind and lorries out, and as loud from one end to the other
  const clean = 'highpass=f=75,acompressor=threshold=-20dB:ratio=2.5:attack=15:release=200:makeup=2';
  for (const ticks of PACES) {
    const beat = ticks / 64, before = 2, a = at[FROM - before], b = at[FROM + ROUND + 2];
    const orders = [];
    for (let i = FROM - before; i < FROM + ROUND + 2; i++) orders.push(`${Math.max(0, at[i] - a).toFixed(4)} rubberband tempo ${((at[i + 1] - at[i]) / beat).toFixed(5)}`);
    const x = sound(['-ss', `${a}`, '-t', `${b - a + 1}`, '-i', file, '-af', `asendcmd=c='${orders.join(';')}',rubberband=tempo=${((at[FROM - before + 1] - a) / beat).toFixed(5)}:transients=crisp:detector=percussive:pitchq=quality,${clean}`]);
    // where the first beat really is: the stretching is late by a little, always the same
    const { near } = beats(floats(Buffer.from(execFileSync('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ac', '1', '-ar', `${RATE}`, '-i', '-', '-ar', '11025', '-f', 'f32le', '-'], { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength), ...big }))), 11025, beat);
    const off = Array.from({ length: ROUND }, (_, i) => near((i + before) * beat)).sort((p, q) => p - q), late = off[ROUND / 2];
    const start = Math.round((before * beat + late - LEAD) * RATE), y = x.slice(start, start + Math.round((LEAD + ROUND * beat + TAIL) * RATE));
    let most = 0; for (const v of y) most = Math.max(most, Math.abs(v));
    for (let i = 0; i < y.length; i++) y[i] *= 0.8 / most;
    write(ticks, y, 56);
    console.log(`${ticks} ticks: ${(60 / beat).toFixed(0)} beats a minute, ${(y.length / RATE).toFixed(1)} s, late by ${(late * 1000).toFixed(0)} ms, half of the beats within ${((off[48] - off[16]) * 500).toFixed(0)} ms, ${(fs.statSync(path.join(OUT, `${ticks}.mp3`)).size / 1024).toFixed(0)} KB`);
  }
  // the last eight beats, the last chord, and the people who clap, brought closer
  const a = at[LAST - 8] - LEAD, chord = at[LAST] - a;
  const end = sound(['-ss', `${a}`, '-t', `${chord + 5.2}`, '-i', file, '-af', `${clean},volume='if(lt(t,${(chord + 0.45).toFixed(2)}),1,min(7,1+(t-${(chord + 0.45).toFixed(2)})*9))':eval=frame,alimiter=limit=0.8:level=0,afade=t=out:st=${(chord + 3.6).toFixed(2)}:d=1.5`]);
  let most = 0; for (const v of end) most = Math.max(most, Math.abs(v));
  write('end', end.map((v) => v * 0.8 / most), 64);
  console.log(`end: chord at ${(chord - LEAD).toFixed(2)} s, ${(end.length / RATE).toFixed(1)} s`);
}
