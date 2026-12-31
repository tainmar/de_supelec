// A race seen from this page: the connection to the server, its clock, and what our own taps do before it has answered. Each
// state from the server is taken as it is, with the taps it had not seen yet played again on top.
import { Link } from '../../link.js';
import { Clock } from './clock.js';
import { beatOf, isDone, read, tap } from './rules.js';

const same = (a, b) => a?.tick === b?.tick && a?.verdict === b?.verdict && a?.passed === b?.passed;

export class Race {
  // on: { text(message), told(side, what, team before), changed(what): it was not what we had said, start(), lost(), close(code) }
  constructor(hello, on) {
    Object.assign(this, { on, rules: null, clock: null, slot: null, code: '', side: 0, state: null, teams: null, news: null, number: 0, pending: [], shown: [null, null], guessed: false });
    this.link = new Link('/relais', hello, {
      message: (m) => this.hear(m),
      lost: () => { this.stopped = this.link.lost && this.clock?.running ? this.clock.last : null; on.lost(); },
      over: on.close,
    });
  }

  get ready() { return !!(this.rules && this.state && this.slot !== null); }

  hear(m) {
    if (m instanceof ArrayBuffer) { this.news = m; if (this.rules) this.take(); return; }
    if (m.t === 'welcome') { this.slot = m.slot; this.code = m.code; this.pending = []; }
    if (m.t === 'roster') { this.rules = m.rules; this.clock ??= new Clock(m.rules.rate); this.side = m.humans.find((h) => h.slot === this.slot)?.team ?? 0; }
    this.on.text(m);
    if (m.t === 'roster' && this.news) this.take();
  }

  take() {
    const s = read(this.news), { rules } = this, before = this.teams, fresh = s.start !== this.state?.start;
    this.news = null;
    this.clock.hear(s.tick, performance.now());
    if (fresh) { this.pending = []; this.guessed = false; this.shown = [null, null]; }
    this.pending = this.pending.filter((p) => p.number > s.used);
    this.state = s;
    this.teams = s.teams.map((team, side) => (side === this.side ? this.pending.reduce((t, p) => tap(rules, t, p.tick, p.way), team) : team));
    if (fresh) this.on.start();
    this.teams.forEach((team, side) => {
      const guessed = side === this.side && this.guessed;
      if (same(team.told, this.shown[side])) return;
      this.shown[side] = team.told;
      if (guessed) this.on.changed(team.told); else if (team.told) this.on.told(side, team.told, fresh || !before ? null : before[side]);
    });
    if (!this.pending.length) this.guessed = false;
  }

  get mine() { return this.teams[this.side]; }
  // Whether the glass of our team is ours to drink; a computer that drinks for whoever let go gives it back at the first touch.
  get myTurn() { return this.ready && !this.state.over && !isDone(this.rules, this.mine) && this.mine.drinker === this.slot && this.mine.glass === this.state.teams[this.side].glass; }

  // The tick now, as the server counts them. Without news from it, time stands still.
  tick(now) { return this.stopped ?? this.clock.at(now); }

  // A touch, at that time of the page. way: 0 a sip, else a swipe. What it did, null when it is not known here.
  tap(at, way) {
    if (!this.ready || this.link.lost) return null;
    const tick = this.clock.when(at), number = ++this.number, b = new DataView(new ArrayBuffer(9)), turn = this.myTurn;
    b.setUint32(0, number, true); b.setUint32(4, tick, true); b.setUint8(8, way);
    this.link.send(b.buffer);
    if (!turn) return null;
    const before = this.mine, after = tap(this.rules, before, tick, way);
    this.pending.push({ number, tick, way });
    if (after === before) return null;
    this.teams[this.side] = after;
    this.shown[this.side] = after.told;
    this.guessed = true;
    this.on.told(this.side, after.told, before);
    return after.told;
  }

  // Ticks from the beat to that moment, for whoever draws the circle: negative before it. Null before the first one.
  toBeat(side, tick) {
    const team = this.teams[side];
    if (isDone(this.rules, team)) return null;
    const beat = beatOf(this.rules, team, Math.round(tick));
    return beat === null ? tick - team.beat : tick - beat;
  }

  again(level) { this.link.send({ t: 'again', level }); }
  close() { this.link.leave(); }
}
