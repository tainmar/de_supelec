// Sound effects (WebAudio), positional in Quake coordinates.
// Gunshots, reloads, footsteps, glass, explosion and knife use CC0 recordings
// (OpenGameArt: "The Free Firearm Sound Library", reload/footstep/glass/melee packs);
// everything else, and anything not loaded yet, is synthesised.

import { WEAPONS } from '../shared/constants.js';

export const STEP = 15600 / 44100; // seconds: the six steps are in one file, one after the other, each followed by silence up to there
const MATCH = ['ak47', 'm4a1', 'awp', 'mp5', 'glock', 'usp', 'deagle', 'reload_rifle', 'reload_pistol', 'dry', 'deploy', 'glass', 'explosion', 'knifehit'];

export class Audio {
  constructor() {
    this.ctx = null;
    this.volume = 0.7;
    this.enabled = true;
    this.buffers = new Map();
    this.asked = new Set();
    this.listenerPos = [0, 0, 0];
    this.lastStep = 0;
  }

  // Creating a context before any gesture is allowed (it starts suspended); decoding works meanwhile.
  ensureContext() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return false; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.listener = this.ctx.listener;
    return true;
  }

  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; } // iOS also has 'interrupted'
    if (this.ensureContext() && this.ctx.state === 'suspended') this.ctx.resume();
  }

  // Once each: the steps for a walk on the campus, everything for a match.
  async loadSamples({ match = false } = {}, base = '/client/assets/sfx/') {
    if (!this.ensureContext()) return;
    await Promise.all((match ? ['steps', ...MATCH] : ['steps']).filter((n) => !this.asked.has(n)).map(async (n) => {
      this.asked.add(n);
      try {
        const res = await fetch(base + n + '.wav');
        if (!res.ok) return;
        const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
        this.buffers.set(n, buf);
      } catch { /* keep the synthesised fallback */ }
    }));
  }

  // Play a recorded sample; far sources are muffled (air absorbs highs). Returns false if not loaded.
  // lowpass: extra low-pass cutoff in Hz (silenced shots). part: which of the steps of its file.
  sample(name, pos, { gain = 1, rate = 1, jitter = 0.03, lowpass = 0, part = null } = {}) {
    const buf = this.buffers.get(name);
    if (!buf || !this.ready()) return false;
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
    let node = src;
    let cutoff = lowpass || Infinity;
    if (pos) {
      const d = Math.hypot(pos[0] - this.listenerPos[0], pos[1] - this.listenerPos[1], pos[2] - this.listenerPos[2]);
      if (d > 600) cutoff = Math.min(cutoff, Math.max(900, 16000 - (d - 600) * 5));
    }
    if (cutoff < Infinity) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff;
      node.connect(f);
      node = f;
    }
    node.connect(this.out(pos, gain));
    if (part === null) src.start(); else src.start(0, part * STEP, STEP);
    return true;
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  // pos: Quake coords or null (2D). Returns the node to connect sources to.
  out(pos, gain = 1) {
    const g = this.ctx.createGain();
    g.gain.value = gain;
    if (pos) {
      const p = this.ctx.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = 160;
      p.rolloffFactor = 1.1;
      p.maxDistance = 6000;
      if (p.positionX) { p.positionX.value = pos[0]; p.positionY.value = pos[2]; p.positionZ.value = -pos[1]; }
      else p.setPosition(pos[0], pos[2], -pos[1]);
      g.connect(p).connect(this.master);
    } else g.connect(this.master);
    return g;
  }

  setListener(pos, fwd, up) {
    if (!this.ctx) return;
    this.listenerPos = [pos.x, -pos.z, pos.y];
    const l = this.listener;
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(pos.x, t); l.positionY.setValueAtTime(pos.y, t); l.positionZ.setValueAtTime(pos.z, t);
      l.forwardX.setValueAtTime(fwd.x, t); l.forwardY.setValueAtTime(fwd.y, t); l.forwardZ.setValueAtTime(fwd.z, t);
      l.upX.setValueAtTime(up.x, t); l.upY.setValueAtTime(up.y, t); l.upZ.setValueAtTime(up.z, t);
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }
  }

  ready() { return this.enabled && this.ctx && this.ctx.state === 'running'; }

  noiseBurst(dest, { t0 = 0, dur = 0.1, type = 'lowpass', freq = 2000, q = 0.7, gain = 1, attack = 0.002, freqEnd = null }) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    const t = c.currentTime + t0;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  tone(dest, { t0 = 0, dur = 0.1, freq = 440, freqEnd = null, type = 'sine', gain = 0.5, attack = 0.003 }) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    const t = c.currentTime + t0;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  service(id, pos) {
    if (!this.ready() || Math.hypot(...pos.map((v, i) => v - this.listenerPos[i])) > 550) return;
    const d = this.out(pos, 0.32);
    if (id === 'door') {
      this.noiseBurst(d, { dur: 0.59, attack: 0.13, freq: 570, freqEnd: 270, gain: 0.7 });
      this.tone(d, { t0: 0.53, freq: 124, freqEnd: 49, dur: 0.13, gain: 0.35 });
      return;
    }
    // Pump vibration, a rising splash as the cup fills, then two last drops.
    if (id === 'espresso') this.tone(d, { type: 'triangle', freq: 93, freqEnd: 84, attack: 0.32, dur: 3, gain: 0.13 });
    for (let i = 0; i < 29; i++) {
      const t0 = 0.16 + i * 0.1, freq = 780 + 24 * i + Math.random() * 230;
      this.noiseBurst(d, { t0, type: 'bandpass', dur: 0.32, attack: 0.08, freq, gain: 0.22 });
      this.tone(d, { t0, freq, freqEnd: freq * 1.6, dur: 0.08, gain: i < 27 ? 0.026 : 0.06 });
    }
  }

  // Teeth through a crust, then some chewing. pos: none for the player's own.
  bite(pos) {
    if (!this.ready() || (pos && Math.hypot(...pos.map((v, i) => v - this.listenerPos[i])) > 400)) return;
    const d = this.out(pos, pos ? 0.5 : 0.3);
    for (let i = 0; i < 6; i++) this.noiseBurst(d, { t0: i * 0.022 + Math.random() * 0.012, type: 'bandpass', freq: 1500 + Math.random() * 1900, q: 1.4, dur: 0.035, gain: 0.5 });
    for (let i = 0; i < 3; i++) this.noiseBurst(d, { t0: 0.34 + i * 0.27, dur: 0.12, attack: 0.03, freq: 620, freqEnd: 280, gain: 0.3 });
  }

  // The latch, the hinges, then the leaf against its stop or back in its frame.
  door(open, pos) {
    if (!this.ready() || Math.hypot(...pos.map((v, i) => v - this.listenerPos[i])) > 900) return;
    const d = this.out(pos, 0.5);
    if (open) this.tone(d, { type: 'square', freq: 1250, freqEnd: 420, dur: 0.05, gain: 0.12 });
    this.noiseBurst(d, { dur: 0.5, attack: 0.16, freq: 420, freqEnd: 240, gain: 0.35 });
    this.tone(d, { t0: 0.06, type: 'triangle', freq: open ? 310 : 260, freqEnd: open ? 390 : 210, attack: 0.12, dur: 0.36, gain: 0.05 });
    this.tone(d, { t0: 0.48, freq: open ? 96 : 132, freqEnd: 46, dur: 0.16, gain: open ? 0.25 : 0.6 });
    if (!open) this.noiseBurst(d, { t0: 0.48, dur: 0.09, attack: 0.004, freq: 900, freqEnd: 300, gain: 0.6 });
  }

  shot(weapon, pos, silenced = false) {
    if (!this.ready()) return;
    weapon = WEAPONS[weapon]?.profile || weapon;
    if (silenced) { this.silencedShot(weapon, pos); return; }
    if (this.sample(weapon, pos, { gain: pos ? 1.5 : 0.85 })) return;
    const d = this.out(pos, pos ? 1.6 : 0.9);
    switch (weapon) {
      case 'shotgun':
        this.noiseBurst(d, { dur: 0.4, freq: 3500, freqEnd: 180, gain: 1.15 });
        this.tone(d, { dur: 0.32, freq: 130, freqEnd: 45, gain: 0.98, type: 'triangle' });
        this.noiseBurst(d, { t0: 0.09, dur: 0.52, type: 'bandpass', freq: 530, q: 0.7, gain: 0.25 });
        break;
      case 'awp':
        this.noiseBurst(d, { dur: 0.55, freq: 2600, freqEnd: 300, gain: 1.0 });
        this.tone(d, { dur: 0.5, freq: 90, freqEnd: 40, gain: 0.9, type: 'triangle' });
        this.noiseBurst(d, { t0: 0.05, dur: 0.9, type: 'bandpass', freq: 600, q: 0.5, gain: 0.25 });
        break;
      case 'ak47':
        this.noiseBurst(d, { dur: 0.2, freq: 3200, freqEnd: 500, gain: 0.95 });
        this.tone(d, { dur: 0.16, freq: 110, freqEnd: 50, gain: 0.7, type: 'triangle' });
        break;
      case 'm4a1':
        this.noiseBurst(d, { dur: 0.17, freq: 4200, freqEnd: 700, gain: 0.85 });
        this.tone(d, { dur: 0.13, freq: 130, freqEnd: 60, gain: 0.55, type: 'triangle' });
        break;
      case 'mp5':
        this.noiseBurst(d, { dur: 0.12, freq: 3500, freqEnd: 900, gain: 0.6 });
        this.tone(d, { dur: 0.08, freq: 160, freqEnd: 80, gain: 0.35, type: 'triangle' });
        break;
      case 'deagle':
        this.noiseBurst(d, { dur: 0.3, freq: 2400, freqEnd: 350, gain: 1.0 });
        this.tone(d, { dur: 0.25, freq: 95, freqEnd: 45, gain: 0.8, type: 'triangle' });
        break;
      default: // pistols
        this.noiseBurst(d, { dur: 0.13, freq: 4500, freqEnd: 900, gain: 0.7 });
        this.tone(d, { dur: 0.08, freq: 180, freqEnd: 90, gain: 0.35, type: 'triangle' });
    }
  }

  // No suppressed recordings in the CC0 library: the real shot, heavily muffled and much quieter,
  // plus the sharp "pfft" of the gas leaving the silencer and the click of the action.
  silencedShot(weapon, pos) {
    const rifle = weapon === 'm4a1';
    this.sample(weapon, pos, { gain: pos ? 0.4 : 0.22, lowpass: rifle ? 1300 : 1000, rate: 1.04 });
    const d = this.out(pos, pos ? 0.55 : 0.35);
    this.noiseBurst(d, { dur: rifle ? 0.07 : 0.055, type: 'bandpass', freq: rifle ? 2300 : 2900, freqEnd: 800, q: 0.9, gain: 1.0 });
    this.tone(d, { dur: 0.04, freq: rifle ? 150 : 190, freqEnd: 80, gain: 0.25, type: 'triangle' });
    this.noiseBurst(d, { t0: 0.015, dur: 0.02, type: 'bandpass', freq: 4300, q: 3, gain: 0.45 });
  }

  // Screwing a silencer on or off: thread scrapes, then a final click.
  silencer(pos) {
    if (!this.ready()) return;
    const d = this.out(pos, pos ? 0.5 : 0.35);
    for (let i = 0; i < 5; i++) this.noiseBurst(d, { t0: 0.3 + i * 0.17, dur: 0.08, type: 'bandpass', freq: 2800 + i * 260, q: 5, gain: 0.55 });
    this.noiseBurst(d, { t0: 1.25, dur: 0.03, type: 'bandpass', freq: 1800, q: 3, gain: 0.9 });
  }

  step(pos, gain = 0.5) {
    if (!this.ready()) return;
    this.lastStep = (this.lastStep + 1 + Math.floor(Math.random() * 2)) % 6;
    if (this.sample('steps', pos, { part: this.lastStep, gain: gain * 1.4, jitter: 0.06 })) return;
    const d = this.out(pos, gain);
    this.noiseBurst(d, { dur: 0.07, freq: 700 + Math.random() * 300, gain: 0.7 });
    this.tone(d, { dur: 0.05, freq: 70 + Math.random() * 20, gain: 0.3 });
  }

  land(pos) {
    if (!this.ready()) return;
    if (this.sample('steps', pos, { part: Math.floor(Math.random() * 6), gain: 1.1, rate: 0.8 })) return;
    const d = this.out(pos, 0.8);
    this.noiseBurst(d, { dur: 0.12, freq: 500, gain: 0.8 });
    this.tone(d, { dur: 0.1, freq: 60, gain: 0.5 });
  }

  click(pos, freq = 3000, gain = 0.4) {
    if (!this.ready()) return;
    const d = this.out(pos, gain);
    this.noiseBurst(d, { dur: 0.03, type: 'bandpass', freq, q: 3, gain: 0.9 });
  }

  reload(pos, weapon) {
    if (!this.ready()) return;
    weapon = WEAPONS[weapon]?.profile || weapon;
    const pistol = weapon === 'glock' || weapon === 'usp' || weapon === 'deagle';
    if (this.sample(pistol ? 'reload_pistol' : 'reload_rifle', pos, { gain: pos ? 0.9 : 0.6, jitter: 0 })) return;
    const d = this.out(pos, pos ? 0.7 : 0.5);
    this.noiseBurst(d, { t0: 0.15, dur: 0.05, type: 'bandpass', freq: 1800, q: 2, gain: 0.8 });
    this.noiseBurst(d, { t0: weapon === 'awp' ? 1.0 : 0.8, dur: 0.06, type: 'bandpass', freq: 2500, q: 2, gain: 0.9 });
    this.noiseBurst(d, { t0: weapon === 'awp' ? 1.9 : 1.6, dur: 0.05, type: 'bandpass', freq: 3500, q: 3, gain: 0.9 });
  }

  dry(pos) { if (!this.sample('dry', pos, { gain: 0.6 })) this.click(pos, 4500, 0.4); }

  deploy(pos) { if (!this.sample('deploy', pos, { gain: 0.45 })) this.click(pos, 1200, 0.2); }

  knife(pos) {
    if (!this.ready()) return;
    const d = this.out(pos, 0.5);
    this.noiseBurst(d, { dur: 0.18, type: 'bandpass', freq: 1200, freqEnd: 4000, q: 1.5, gain: 0.6, attack: 0.03 });
  }

  knifeHit(pos) {
    if (!this.ready()) return;
    if (this.sample('knifehit', pos, { gain: 0.9 })) return;
    const d = this.out(pos, 0.9);
    this.noiseBurst(d, { dur: 0.1, freq: 900, gain: 0.9 });
    this.tone(d, { dur: 0.12, freq: 120, freqEnd: 60, gain: 0.6 });
  }

  knifeWall(pos) {
    if (!this.ready()) return;
    const d = this.out(pos, 0.6);
    this.tone(d, { dur: 0.15, freq: 2400, freqEnd: 1800, gain: 0.3, type: 'square' });
    this.noiseBurst(d, { dur: 0.05, type: 'highpass', freq: 3000, gain: 0.6 });
  }

  impact(pos) {
    if (!this.ready()) return;
    const d = this.out(pos, 0.35);
    this.noiseBurst(d, { dur: 0.05, type: 'bandpass', freq: 2500 + Math.random() * 2000, q: 1, gain: 0.7 });
  }

  hitConfirm(head, kill = false) {
    if (!this.ready()) return;
    if (kill) { // two falling notes, unlike any other sound of the game
      const k = this.out(null, 0.45);
      this.tone(k, { dur: 0.09, freq: head ? 1500 : 1150, gain: 0.5, type: 'triangle' });
      this.tone(k, { dur: 0.3, freq: head ? 1000 : 760, freqEnd: head ? 700 : 520, gain: 0.6, type: 'triangle' });
    }
    const d = this.out(null, 0.35);
    if (head) {
      this.tone(d, { dur: 0.25, freq: 2900, gain: 0.5, type: 'triangle' });
      this.tone(d, { dur: 0.2, freq: 4100, gain: 0.25 });
    } else this.tone(d, { dur: 0.05, freq: 1800, gain: 0.35 });
  }

  hurt() {
    if (!this.ready()) return;
    const d = this.out(null, 0.7);
    this.tone(d, { dur: 0.18, freq: 140, freqEnd: 70, gain: 0.7, type: 'sawtooth' });
    this.noiseBurst(d, { dur: 0.1, freq: 600, gain: 0.5 });
  }

  glass(pos) {
    if (!this.ready()) return;
    if (this.sample('glass', pos, { gain: 1.0, jitter: 0.08 })) return;
    const d = this.out(pos, 0.9);
    this.noiseBurst(d, { dur: 0.35, type: 'highpass', freq: 3000, gain: 0.8 });
    for (let i = 0; i < 6; i++) this.tone(d, { t0: Math.random() * 0.35, dur: 0.15, freq: 3000 + Math.random() * 4000, gain: 0.12 });
  }

  beep(pos, freq = 1500) {
    if (!this.ready()) return;
    const d = this.out(pos, 0.8);
    this.tone(d, { dur: 0.09, freq, gain: 0.5, type: 'square' });
  }

  plant(pos) {
    if (!this.ready()) return;
    const d = this.out(pos, 0.7);
    for (let i = 0; i < 7; i++) this.tone(d, { t0: i * 0.38, dur: 0.08, freq: 1900 + (i % 3) * 300, gain: 0.3, type: 'square' });
  }

  defuse(pos) {
    if (!this.ready()) return;
    const d = this.out(pos, 0.6);
    for (let i = 0; i < 4; i++) this.noiseBurst(d, { t0: i * 0.25, dur: 0.05, type: 'bandpass', freq: 2200, q: 3, gain: 0.7 });
  }

  utility(kind, pos) {
    if (!this.ready()) return;
    const d = this.out(pos, pos ? 0.9 : 0.55);
    if (kind === 'hegrenade') {
      this.sample('explosion', pos, { gain: 1.65, rate: 1.18 });
      this.tone(d, { dur: 0.45, freq: 98, freqEnd: 32, gain: 0.81, type: 'triangle' });
      this.noiseBurst(d, { dur: 0.73, freq: 3200, freqEnd: 230, gain: 1.1 });
    } else if (kind === 'flashbang') {
      this.noiseBurst(d, { dur: 0.37, freq: 5600, freqEnd: 1100, gain: 1.05 });
      this.tone(d, { dur: 0.15, freq: 430, freqEnd: 116, gain: 0.41, type: 'triangle' });
    } else if (kind === 'smokegrenade') {
      this.noiseBurst(d, { dur: 3.8, freq: 3600, freqEnd: 1100, gain: 0.58, type: 'bandpass', q: 1.1 });
    } else if (kind === 'lob') {
      this.noiseBurst(d, { dur: 0.29, freq: 1500, freqEnd: 440, gain: 0.24 });
    } else {
      const pin = kind === 'pin', block = kind === 'block';
      this.noiseBurst(d, { dur: pin ? 0.097 : 0.156, freq: pin ? 4300 : 2100, freqEnd: 480, gain: block ? 0.95 : 0.47 });
      for (const f of pin ? [3100,4500] : block ? [940,1870] : [610,1020]) {
        this.tone(d, { dur: block ? 0.23 : 0.081, freq:f, freqEnd:f*0.91, gain:0.105, type:'sine' });
      }
    }
  }

  explosion(pos) {
    if (!this.ready()) return;
    // recorded blast layered over a long synthetic rumble
    this.sample('explosion', pos, { gain: 3.2, rate: 0.85, jitter: 0 });
    const d = this.out(pos, 2.2);
    this.noiseBurst(d, { dur: 2.5, freq: 1800, freqEnd: 80, gain: 1.0 });
    this.tone(d, { dur: 2.0, freq: 70, freqEnd: 25, gain: 1.0, type: 'triangle' });
  }

  radio(kind) {
    if (!this.ready()) return;
    const d = this.out(null, 0.35);
    if (kind === 'go') {
      this.tone(d, { dur: 0.08, freq: 880, gain: 0.4, type: 'square' });
      this.tone(d, { t0: 0.1, dur: 0.12, freq: 1320, gain: 0.4, type: 'square' });
    } else if (kind === 'win') {
      [523, 659, 784, 1046].forEach((f, i) => this.tone(d, { t0: i * 0.12, dur: 0.35, freq: f, gain: 0.35, type: 'triangle' }));
    } else if (kind === 'lose') {
      [440, 415, 392, 330].forEach((f, i) => this.tone(d, { t0: i * 0.15, dur: 0.35, freq: f, gain: 0.35, type: 'triangle' }));
    } else if (kind === 'planted') {
      [988, 740, 988, 740].forEach((f, i) => this.tone(d, { t0: i * 0.15, dur: 0.12, freq: f, gain: 0.35, type: 'square' }));
    }
  }

  ui() {
    if (!this.ready()) return;
    const d = this.out(null, 0.25);
    this.tone(d, { dur: 0.04, freq: 1200, gain: 0.3 });
  }

  // Someone starts a game.
  notice() {
    if (!this.ready()) return;
    const d = this.out(null, 0.3);
    this.tone(d, { dur: 0.12, freq: 784, gain: 0.3, type: 'triangle' });
    this.tone(d, { t0: 0.12, dur: 0.2, freq: 1175, gain: 0.3, type: 'triangle' });
  }

  pickup() {
    if (!this.ready()) return;
    const d = this.out(null, 0.4);
    this.noiseBurst(d, { dur: 0.06, type: 'bandpass', freq: 1500, q: 2, gain: 0.8 });
    this.tone(d, { t0: 0.04, dur: 0.06, freq: 900, gain: 0.2 });
  }

  // Football: what the match says happened. v: strength, from 0 to 1
  football(kind, pos, v = 1) {
    if (!this.ready()) return;
    const d = this.out(pos, 1.1);
    if (kind === 'kick') {
      this.tone(d, { dur: 0.09 + 0.05 * v, freq: 190 + 60 * v, freqEnd: 62, gain: 0.5 + 0.5 * v, type: 'sine' });
      this.noiseBurst(d, { dur: 0.035, freq: 1500 + 1800 * v, gain: 0.25 + 0.5 * v });
    } else if (kind === 'bounce') this.tone(d, { dur: 0.07, freq: 170, freqEnd: 85, gain: 0.45 * v, type: 'sine' });
    else if (kind === 'post') for (const f of [523, 1187, 1911]) this.tone(d, { dur: 0.5, freq: f, freqEnd: f * 0.99, gain: 0.22 * v, type: 'sine' });
    else if (kind === 'net') this.noiseBurst(d, { dur: 0.3, freq: 4200, freqEnd: 900, gain: 0.45 });
    else if (kind === 'save') this.noiseBurst(d, { dur: 0.09, freq: 1300, freqEnd: 420, gain: 0.9 });
    else if (kind === 'tackle') this.noiseBurst(d, { dur: 0.16, freq: 1700, freqEnd: 350, gain: 0.5 });
    else if (kind === 'whistle') {
      const all = this.out(null, 0.3);
      for (let i = 0; i < v; i++) for (const f of [2350, 2420]) this.tone(all, { t0: i * 0.32, dur: i === v - 1 ? 0.5 : 0.2, freq: f, gain: 0.3, type: 'square' });
    } else if (kind === 'trick') this.noiseBurst(d, { dur: 0.2, type: 'bandpass', freq: 700, freqEnd: 2600, q: 1.4, gain: 0.55 }); // the sole on the ball
    else if (kind === 'super') {
      this.tone(d, { dur: 0.5, freq: 150, freqEnd: 36, gain: 1, type: 'sine' });
      this.noiseBurst(d, { dur: 0.7, type: 'bandpass', freq: 2400, freqEnd: 320, q: 0.8, gain: 0.9 });
    } else if (kind === 'ooh') this.noiseBurst(this.out(null, 0.35), { dur: 0.8, type: 'bandpass', freq: 520, freqEnd: 760, q: 2.2, gain: 0.8 });
    else if (kind === 'crowd') { // people at the railings
      const all = this.out(null, 0.5);
      this.noiseBurst(all, { dur: 2.6, type: 'bandpass', freq: 900, freqEnd: 600, q: 0.7, gain: 0.9 });
      this.noiseBurst(all, { dur: 1.7, type: 'bandpass', freq: 1700, freqEnd: 1100, q: 1.2, gain: 0.4 });
    }
  }
}
