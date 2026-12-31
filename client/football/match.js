// A football match seen from this browser: the connection to the Rust server, and the same match (match.wasm, compiled from
// crates/football by `npm run football`) played here ahead of it. Each state from the server is loaded, the inputs it had not seen yet are played
// again on top, and what moved because of that is hidden by sliding to the new place instead of jumping there.
import { Link } from '../link.js';

export const BUTTON = { PASS: 1, SHOOT: 2, THROUGH: 4, SPRINT: 8, TRICK: 16 };
export const PHASE = { KICKOFF: 0, PLAY: 1, GOAL: 2, HALF_TIME: 3, END: 4, WARMUP: 5 };
export const ACT = { NONE: 0, KICK: 1, TACKLE: 2, SLIDE: 3, STUMBLE: 4, FALL: 5, DIVE: 6, HOLD: 7, NUTMEG: 8, ELASTICO: 9, ROULETTE: 10, FLICK: 11, BEATEN: 12 };
const EVENTS = ['whistle', 'kick', 'bounce', 'post', 'net', 'save', 'tackle', 'goal', 'halftime', 'end', 'trick', 'super'];
const HEAD = 24, EACH = 10; // the layout of view() in crates/football/src/wasm.rs
export const REMATCH = 20; // seconds after the last whistle, as in crates/football/src/lib.rs
const DT = 1 / 60, NOBODY = 99, FAR = 2.5;

let code = null;
const compiled = () => (code ??= fetch('/client/football/match.wasm').then(async (r) => {
  if (!r.ok) throw new Error('match.wasm: ' + r.status);
  return WebAssembly.compile(await r.arrayBuffer());
}).catch((e) => { code = null; throw e; }));

export class FootballMatch {
  // hello: { t: 'play' or 'watch', name, look, code, campus }. on: { text(message), event(kind, player, value), lost(whether), close(code) }
  static async open(hello, on) {
    const { exports } = await WebAssembly.instantiate(await compiled(), {});
    return new FootballMatch(exports, hello, on);
  }

  constructor(rust, hello, on) {
    Object.assign(this, { rust, on, slot: null, code: '', number: 0, pending: [], news: null, now: null, was: null, acc: 0, tick: 0, rtt: 0, ready: false });
    this.slide = new Float32Array(3 + 10 * 2); // what is left to hide: the ball, then the players
    this.sent = [0, 0, 0];
    this.link = new Link('/foot', hello, {
      message: (m) => {
        if (m instanceof ArrayBuffer) { this.news = m; return; } // only the last one counts
        if (m.t === 'welcome') { this.slot = m.slot; this.code = m.code; this.pending = []; }
        if (m.t === 'pong') this.rtt = performance.now() - m.c;
        on.text(m);
      },
      lost: on.lost,
      over: (code) => { clearInterval(this.pinger); on.close(code); },
    });
    this.pinger = setInterval(() => this.send({ t: 'ping', c: performance.now() }), 2000);
  }

  send(m) { this.link.send(m); }

  close() {
    clearInterval(this.pinger);
    this.link.leave();
  }

  view() {
    const at = this.rust.view(this.slot ?? NOBODY) >> 2, all = new Float32Array(this.rust.memory.buffer);
    return all.slice(at, at + HEAD + 10 * EACH + 3 * all[at + 15]);
  }

  // The last state of the server becomes the present, with our inputs on top.
  catchUp() {
    const data = this.news;
    if (!data) return;
    this.news = null;
    const { rust } = this, bytes = new Uint8Array(data, 4);
    new Uint8Array(rust.memory.buffer).set(bytes, rust.buffer());
    if (!rust.load(bytes.length)) return;
    const old = this.now, before = this.was;
    if (this.slot !== null) {
      const used = new DataView(data).getUint32(0, true);
      this.pending = this.pending.filter((p) => p[0] > used);
      this.was = this.view();
      for (const [, x, y, buttons] of this.pending) {
        this.was = this.view();
        rust.input(this.slot, x / 127, y / 127, buttons);
        rust.step();
      }
      this.now = this.view();
    } else { // watching: as far as we were, unless the clocks have drifted
      this.was = this.now = this.view();
      let ahead = this.tick - this.now[0];
      if (ahead > 5) ahead--;
      for (; ahead > 0 && ahead < 20; ahead--) { this.was = this.view(); rust.step(); this.now = this.view(); }
    }
    this.tick = this.now[0];
    this.ready = true;
    if (!old) return;
    // from what was on the screen to what should be: `now` against `now`, and the same for the step before
    const move = (i, slot) => {
      const d = old[i] - this.now[i];
      this.slide[slot] = Math.abs(d + this.slide[slot]) > FAR ? 0 : this.slide[slot] + d;
      if (Math.abs(d) > FAR) this.was[i] = this.now[i]; else this.was[i] = before[i] - d;
    };
    for (let k = 0; k < 3; k++) move(7 + k, k);
    for (let p = 0; p < 10; p++) { move(HEAD + p * EACH, 3 + p * 2); move(HEAD + p * EACH + 1, 4 + p * 2); }
  }

  // read(): { x, y, buttons } of the player now, x and y between -1 and 1
  update(dt, read) {
    this.catchUp();
    if (!this.ready || this.link.lost) return; // without news, everything stands still
    this.acc = Math.min(this.acc + dt, 0.25);
    for (; this.acc >= DT; this.acc -= DT) {
      if (this.slot !== null) {
        const i = read(), x = Math.round(i.x * 127), y = Math.round(i.y * 127), n = ++this.number;
        this.pending.push([n, x, y, i.buttons]);
        if (this.pending.length > 90) this.pending.shift(); // a second and a half without news
        const b = new DataView(new ArrayBuffer(7));
        b.setUint32(0, n, true); b.setInt8(4, x); b.setInt8(5, y); b.setUint8(6, i.buttons);
        this.send(b.buffer);
        this.rust.input(this.slot, x / 127, y / 127, i.buttons);
      }
      this.was = this.now;
      this.rust.step();
      this.now = this.view();
      this.tick = this.now[0];
      for (let e = HEAD + 10 * EACH; e < this.now.length; e += 3) this.on.event(EVENTS[this.now[e]], this.now[e + 1], this.now[e + 2]);
    }
    const left = Math.exp(-dt * 11);
    for (let i = 0; i < this.slide.length; i++) this.slide[i] *= left;
  }

  // What to draw now. Metres; the players in the order of the server.
  scene() {
    const { was: a, now: b, slide } = this, f = this.acc / DT, go = this.link.lost ? 0 : 1; // without news, nobody runs on the spot
    const at = (i, s) => a[i] + (b[i] - a[i]) * f + slide[s];
    return {
      phase: b[1], left: b[2], clock: b[3], half: b[4], score: [b[5], b[6]],
      ball: { x: at(7, 0), y: at(8, 1), z: Math.max(0.11, at(9, 2)) },
      owner: b[10], touched: b[11], target: b[12], me: b[13], charge: b[14], mate: b[16], mark: b[18] < 0 ? null : { y: b[17], z: b[18] }, style: [b[19], b[20]], fire: b[21] > 0, rest: b[22], level: b[23],
      players: Array.from({ length: 10 }, (_, p) => {
        const o = HEAD + p * EACH;
        return { x: at(o, 3 + p * 2), y: at(o + 1, 4 + p * 2), vx: b[o + 2] * go, vy: b[o + 3] * go, face: b[o + 4], act: b[o + 5], t: b[o + 6] + f * DT, right: b[o + 7], extra: b[o + 8], human: b[o + 9] };
      }),
    };
  }
}
