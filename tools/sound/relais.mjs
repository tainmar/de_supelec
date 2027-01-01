// Renders the music of the « Trophée Ricard » to files, for somebody to listen to, and measures what ears are not needed for.
// The notes are those of client/games/relais/music.js, played by a browser as the game does, but into a file.
//   node tools/sound/relais.mjs [folder]     son-1-fanfare.m4a, son-2-soiree.m4a, son-3-salle.m4a there (target/sound by default)
// Twenty seconds: ten at the first élan, a glass emptied and slammed on the beat, then the third élan, and another glass.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { findChrome, ROOT } from '../check/browser.mjs';

const RATE = 60, HZ = 44100, SECONDS = 20, PACES = [46, 42, 38, 34, 30, 26];
// The race that is played: two beats of count, ten sips, the long one and its slam; two beats, and the same again, faster.
export function race() {
  const first = 2 * PACES[0], slam1 = first + 11 * PACES[0], second = slam1 + 2 * PACES[2], slam2 = second + 11 * PACES[2];
  const sips = (from, every) => Array.from({ length: 10 }, (_, k) => from + k * every);
  return {
    parts: [
      { from: 0, to: slam1, grid: { beat: first, every: PACES[0], pace: 0, start: first } },
      { from: slam1, to: slam2, grid: { beat: second, every: PACES[2], pace: 2, start: first } },
      { from: slam2, to: slam2 + 2 * PACES[3], grid: { beat: slam2 + 2 * PACES[3], every: PACES[3], pace: 3, start: first } },
    ],
    sips: [...sips(first, PACES[0]), ...sips(second, PACES[2])], holds: [slam1 - PACES[0], slam2 - PACES[2]], slams: [slam1, slam2], first, second,
  };
}

async function render(page, piece) {
  return Buffer.from(await page.evaluate(async ([piece, plan, HZ, SECONDS, RATE]) => {
    const { Music } = await import(window.musicUrl), ctx = new OfflineAudioContext(2, HZ * SECONDS, HZ), music = new Music(ctx, ctx.destination, piece), at = (tick) => tick / RATE;
    for (const { from, to, grid } of plan.parts) music.schedule(grid, from, to, at, RATE);
    for (const tick of plan.sips) music.sip(0, at(tick));
    for (const tick of plan.holds) music.hold(at(tick));
    for (const tick of plan.slams) music.release(true, at(tick));
    const out = await ctx.startRendering(), l = out.getChannelData(0), r = out.getChannelData(1), pcm = new Int16Array(l.length * 2);
    for (let i = 0; i < l.length; i++) { pcm[2 * i] = Math.max(-1, Math.min(1, l[i])) * 32767; pcm[2 * i + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
    let s = ''; const bytes = new Uint8Array(pcm.buffer);
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  }, [piece, race(), HZ, SECONDS, RATE]), 'base64');
}

function wav(pcm) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(HZ, 24); h.writeUInt32LE(HZ * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// ---- what can be measured
const db = (x) => (20 * Math.log10(Math.max(x, 1e-9))).toFixed(1);
function measure(pcm) {
  const n = pcm.length / 4, mono = new Float32Array(n);
  let peak = 0, when = 0, loud = 0;
  for (let i = 0; i < n; i++) { const l = pcm.readInt16LE(4 * i) / 32768, r = pcm.readInt16LE(4 * i + 2) / 32768; mono[i] = (l + r) / 2; if (Math.abs(l) > peak) { peak = Math.abs(l); when = i / HZ; } if (Math.abs(l) > 0.89) loud++; }
  const { first, second, sips, slams } = race(), sec = (tick) => tick / RATE, rms = (a, b) => { let s = 0; for (let i = Math.floor(a * HZ); i < b * HZ; i++) s += mono[i] ** 2; return Math.sqrt(s / ((b - a) * HZ)); };
  const halves = [[sec(first), sec(slams[0] - PACES[0])], [sec(second), sec(slams[1] - PACES[2])]]; // the sips of each élan, without the long one and the room
  // how much there is in each band: one pole filters are enough to compare two halves of the same piece
  const bands = [[0, 200], [200, 800], [800, 3000], [3000, 20000]], energy = halves.map(([a, b]) => bands.map(([lo, hi]) => {
    let low1 = 0, low2 = 0, s = 0; const k1 = 1 - Math.exp(-2 * Math.PI * hi / HZ), k2 = 1 - Math.exp(-2 * Math.PI * lo / HZ);
    for (let i = Math.floor(a * HZ); i < b * HZ; i++) { low1 += (mono[i] - low1) * k1; low2 += (mono[i] - low2) * k2; const v = (hi > 15000 ? mono[i] : low1) - (lo ? low2 : 0); s += v * v; }
    return Math.sqrt(s / ((b - a) * HZ));
  }));
  // where the sound begins around each sip: the loudest rise of the envelope, 5 ms at a time, from 120 ms before to 120 after
  const win = Math.round(0.005 * HZ), env = (i) => { let s = 0; for (let j = i; j < i + win; j++) s += mono[j] ** 2; return Math.sqrt(s / win); };
  const offs = sips.map((tick) => {
    const at = Math.round(sec(tick) * HZ); let best = 0, where = 0;
    for (let d = -Math.round(0.12 * HZ); d <= 0.12 * HZ; d += Math.round(0.001 * HZ)) { const rise = env(at + d) - env(at + d - win); if (rise > best) { best = rise; where = d; } }
    return where / HZ * 1000;
  });
  // is the beat louder than what is between two beats? the 60 ms from each sip, against the 60 ms a quarter and three quarters of a beat later
  const accent = halves.map(([a], h) => { const every = PACES[h ? 2 : 0] / RATE; let on = 0, off = 0; for (let k = 0; k < 10; k++) { const t = a + k * every; on += rms(t, t + 0.06); off += (rms(t + every / 4, t + every / 4 + 0.06) + rms(t + 3 * every / 4, t + 3 * every / 4 + 0.06)) / 2; } return on / off; });
  const abs = offs.map(Math.abs);
  return {
    peak: db(peak), when: when.toFixed(2), loud, rms: halves.map(([a, b]) => db(rms(a, b))), bands: energy.map((e) => e.map(db)), quiet: [db(rms(0, 0.02)), db(rms(SECONDS - 0.05, SECONDS))],
    onsets: { worst: Math.max(...abs), mean: abs.reduce((a, b) => a + b) / abs.length, first: offs.slice(0, 10).map(Math.round), second: offs.slice(10).map(Math.round) }, accent: accent.map((a) => +a.toFixed(2)), mono,
  };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const out = path.resolve(process.argv[2] ?? path.join(ROOT, 'target/sound'));
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: findChrome(), args: ['--headless=new'], ignoreDefaultArgs: ['--headless'] }), page = await browser.newPage();
  const src = fs.readFileSync(path.join(ROOT, 'client/games/relais/music.js'), 'utf8');
  await page.evaluate((src) => { window.musicUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); }, src);
  const all = {};
  for (const [n, piece] of ['fanfare', 'soiree', 'salle'].entries()) {
    const pcm = await render(page, piece), file = path.join(out, `son-${n + 1}-${piece}`);
    fs.writeFileSync(file + '.wav', wav(pcm));
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', file + '.wav', '-c:a', 'aac', '-b:a', '128k', '-ar', String(HZ), '-movflags', '+faststart', file + '.m4a']);
    const m = all[piece] = measure(pcm);
    console.log(`${piece}: peak ${m.peak} dBFS at ${m.when} s, ${m.loud} samples above -1 dBFS; level ×1 ${m.rms[0]} dB, ×3 ${m.rms[1]} dB; beat against between-beats ×1 ${m.accent[0]}, ×3 ${m.accent[1]}`);
    console.log(`  bands <200, 200-800, 800-3k, >3k Hz: ×1 ${m.bands[0].join(' ')} | ×3 ${m.bands[1].join(' ')}`);
    console.log(`  the sound starts ${m.onsets.mean.toFixed(1)} ms from the sips on average, ${m.onsets.worst.toFixed(0)} at worst: ×1 [${m.onsets.first}] ×3 [${m.onsets.second}]; first 20 ms ${m.quiet[0]} dB, last 50 ms ${m.quiet[1]} dB`);
  }
  // that they are three pieces and not one: how alike their loudness is over time, 50 ms at a time (1 is the same)
  const shape = (m) => Array.from({ length: SECONDS * 20 }, (_, k) => { let s = 0; for (let i = k * HZ / 20; i < (k + 1) * HZ / 20; i++) s += m.mono[i] ** 2; return Math.sqrt(s); });
  const alike = (a, b) => { const ma = a.reduce((x, y) => x + y) / a.length, mb = b.reduce((x, y) => x + y) / b.length; let ab = 0, aa = 0, bb = 0; a.forEach((x, i) => { ab += (x - ma) * (b[i] - mb); aa += (x - ma) ** 2; bb += (b[i] - mb) ** 2; }); return (ab / Math.sqrt(aa * bb)).toFixed(2); };
  const [f, s, r] = ['fanfare', 'soiree', 'salle'].map((p) => shape(all[p]));
  console.log(`alike: fanfare/soiree ${alike(f, s)}, fanfare/salle ${alike(f, r)}, soiree/salle ${alike(s, r)}`);
  await browser.close();
}
