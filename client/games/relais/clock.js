// The clock of the server as this page sees it. States say its tick, and arrive more or less late: the least late of the last
// ones tells the time, and the clock slides towards it instead of jumping, or the circle would.
const KEPT = 24;      // states: a little over two seconds
const FAR = 15;       // ticks: further away than that, something stopped, here or there
const SURE = 5;       // states in a row that say so before the clock goes back: one alone was only held up on its way
const SLIDE = 1.5;    // share of what is left to catch up, each second

export class Clock {
  constructor(rate) { Object.assign(this, { rate: rate / 1000, ahead: null, news: [], late: 0, last: -Infinity, seen: null }); }

  // The server was at this tick, at least, when this arrived (ms of the page). Half a tick less: once rounded, the tick of a
  // tap is never one that the server has not reached.
  hear(tick, at) {
    const one = tick - 0.5 - at * this.rate, off = this.ahead === null ? Infinity : one - this.ahead;
    this.late = off < -FAR ? this.late + 1 : 0;
    this.news.push(one);
    if (this.news.length > KEPT) this.news.shift();
    if (off < FAR && this.late < SURE) return;
    Object.assign(this, { news: [one], late: 0, ahead: one, last: -Infinity });
  }

  get running() { return this.ahead !== null; }

  // The tick now, with what is after the decimal point; once per picture. It never goes back.
  at(now) {
    const since = Math.min(0.25, Math.max(0, (now - (this.seen ?? now)) / 1000));
    this.seen = now;
    this.ahead += (Math.max(...this.news) - this.ahead) * (1 - Math.exp(-SLIDE * since));
    return this.last = Math.max(this.last, now * this.rate + this.ahead);
  }

  // The tick of something that happened a little before now: a touch, by its own time.
  when(at) { return Math.max(0, Math.round(at * this.rate + this.ahead)); }
}
