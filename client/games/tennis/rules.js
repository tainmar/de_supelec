// The rules of a game of serves: how a ball flies, bounces, and whether the star of the campus gets to it. No picture here, no
// clock and no chance but the one it is given: test/tennis.test.mjs plays whole games of it.
// Metres and seconds, seen by the server: x to the right, y towards the other side, z up. The net is at y = 0.

export const COURT = { half: 11.885, box: 6.4, single: 4.115, double: 5.485, net: 1.016 }; // the net of the campus is flat: 40 inches
export const POINTS = 10;

// What one puts in the ball. speed: m/s with the gauge just right; zone: where that is on the gauge; curve, drop: how much the
// spin pushes it aside and down, m/s2; after the bounce: kept: of its speed, up: of its height, aside: m/s
export const EFFECTS = {
  flat: { name: 'À plat', speed: 55, zone: [0.84, 0.9], curve: 0, drop: 0.6, kept: 0.74, up: 0.74, aside: 0 },
  slice: { name: 'Slicé', speed: 46.5, zone: [0.8, 0.9], curve: -7.5, drop: 3, kept: 0.72, up: 0.62, aside: -2.2 },
  kick: { name: 'Lifté', speed: 41, zone: [0.76, 0.91], curve: -1.5, drop: 11, kept: 0.76, up: 0.96, aside: 4.2 },
};

export const GAUGE = 0.95;     // s for the gauge to fill up, while the ball goes up
export const DROPPED = 1.22;   // of the gauge: the ball has come down, one catches it and starts again
export const SWING = 0.14;     // s from the thumb that lets go to the ball that leaves
export const HIT = 2.8;
const G = 9.81, DRAG = 0.019, STEP = 1 / 240, R = 0.033;

export const clamp = (k, a = 0, b = 1) => Math.max(a, Math.min(b, k));
// A number from 0 to 1 at each call, always the same ones for the same seed.
export function dice(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}

// Where one serves from: to the right of the middle when side is 1, to the left when it is -1. The box is across.
export const spot = (side) => [side * 0.95, -COURT.half - 0.1];
export const boxOf = (side) => (side > 0 ? [-COURT.single, 0] : [0, COURT.single]);
// Where the target may go: also over the lines, for whoever slides too far. m
export const OVER = 0.7;
export function hold([x, y], side) { const [a, b] = boxOf(side); return [clamp(x, a - OVER, b + OVER), clamp(y, 2.2, COURT.box + OVER)]; }
export const inBox = ([x, y], side) => { const [a, b] = boxOf(side); return x >= a && x <= b && y <= COURT.box; };

// Follows a ball for that long. stop: at the first bounce. The points are one STEP apart, [x, y, z] each.
export function fly(from, v, { curve = 0, drop = 0, kept = 0.72, up = 0.72, aside = 0 } = {}, { seconds = 3, stop = false, net = true } = {}) {
  let [x, y, z] = from, [a, b, c] = v, touched = null, bounces = 0;
  const path = [[x, y, z]], marks = [];
  for (let t = STEP; t < seconds; t += STEP) {
    const s = Math.hypot(a, b, c), spin = bounces ? 0.25 : 1; // the ground takes most of the spin
    a += (-DRAG * s * a + curve * spin) * STEP; b += -DRAG * s * b * STEP; c += (-DRAG * s * c - G - drop * spin) * STEP;
    const was = y;
    x += a * STEP; y += b * STEP; z += c * STEP;
    if (net && (was < 0) !== (y < 0) && z < COURT.net + R && Math.abs(x) < 6.4) { touched ??= t; y = was; a *= 0.1; b *= -0.06; c *= 0.3; curve = drop = aside = 0; }
    if (z < R && c < 0) {
      z = R; marks.push({ t, x, y, speed: s });
      if (stop) { path.push([x, y, z]); break; }
      a = a * kept + (bounces ? 0 : aside); b *= kept; c = -c * (bounces ? 0.7 : up);
      if (Math.abs(c) < 0.6) c = 0;
      bounces++;
    }
    path.push([x, y, z]);
  }
  return { path, marks, net: touched };
}
export function at(path, t) {
  const k = clamp(t / STEP, 0, path.length - 1), i = Math.floor(k), p = path[i], q = path[Math.min(i + 1, path.length - 1)], f = k - i;
  return [0, 1, 2].map((n) => p[n] + (q[n] - p[n]) * f);
}

// The way to hit a ball so that it falls there: the lower of the two, as if there were no net.
export function aim(from, to, speed, spin, low = -0.35, high = 0.7) {
  let across = Math.atan2(to[0] - from[0], Math.abs(to[1] - from[1]));
  const way = Math.sign(to[1] - from[1]), far = Math.abs(to[1] - from[1]);
  let v;
  for (let i = 0; i < 22; i++) {
    const rise = (low + high) / 2;
    v = [Math.sin(across) * Math.cos(rise) * speed, way * Math.cos(across) * Math.cos(rise) * speed, Math.sin(rise) * speed];
    const end = fly(from, v, spin, { stop: true, net: false }).path.at(-1);
    if (Math.abs(end[1] - from[1]) < far) low = rise; else high = rise;
    if (i > 4) across += (to[0] - end[0]) / far * 0.8;
  }
  return v;
}

// A serve. gauge: where it was when one let go. Before the zone the ball is slow; after it, it goes long, and the more so.
export function serve({ target, effect, gauge, side, chance }) {
  const how = EFFECTS[effect], [a, b] = how.zone, early = Math.max(0, a - gauge), late = Math.max(0, gauge - b), perfect = !early && !late;
  const speed = how.speed * (perfect ? 1 : 1 - 0.62 * early + 0.25 * late), wide = perfect ? 0.06 : 0.16 + 0.35 * early + 0.5 * late;
  const to = [target[0] + (chance() - 0.5) * 2 * wide, target[1] + (chance() - 0.5) * wide + (late ? 0.35 + late * 13 : 0)];
  const [x, y] = spot(side), from = [x + 0.15, y + 0.35, HIT], flight = fly(from, aim(from, to, speed, how), how), first = flight.marks[0];
  const [l, r] = boxOf(side), inside = !!first && first.y > 0 && first.y <= COURT.box + R && first.x >= l - R && first.x <= r + R;
  return { ...flight, effect, side, perfect, early: early > 0, late: late > 0, speed: speed * 3.6, fault: flight.net ? 'net' : !inside ? (first.y > COURT.box ? 'long' : 'wide') : null };
}

// ---- the star of the campus
export const STAR = { y: 12.7, reach: 1.7, react: 0.2, push: 10, fast: 5.4 };

// Where they wait. habits: where the last good serves on this side went, from 0, the middle of the court, to 1, the side line.
// They go towards where one always serves, and one can see it: that is when to serve elsewhere.
export function waits(side, habits, chance) {
  const last = habits.slice(-3), usual = last.length ? last.reduce((s, h) => s + h, 0) / last.length : 0.5, sure = last.length / 3;
  const lean = (usual - 0.5) * 1.5 * sure + (chance() - 0.5) * 0.9;
  return -side * (3.05 + clamp(lean, -0.85, 0.85));
}

// What becomes of a good serve: { how: 'ace' | 'touched' | 'back', t, x, z }: when and where the ball passes them, and how far they get.
export function answer(ball, from, chance, aces = 0) {
  const i = ball.path.findIndex((p) => p[1] >= STAR.y), t = i * STEP;
  if (i < 0) return { how: 'back', t: ball.marks[0].t + 0.35, x: from, z: 0.8, to: from }; // so slow that they walk up to it
  const [x, , z] = ball.path[i], free = Math.max(0, t - Math.max(0.15, STAR.react - 0.004 * aces)), ran = Math.min(0.5 * STAR.push * free * free, STAR.fast * free);
  const reach = STAR.reach - Math.max(0, z - 1.7) * 0.6, gap = Math.abs(x - from) - ran - reach;
  const how = gap > 0.22 ? 'ace' : gap > 0 || (gap > -0.45 && chance() < 0.35) ? 'touched' : 'back';
  const stay = Math.sign(x - from) * Math.max(0, Math.min(ran, Math.abs(x - from) - 0.75));
  return { how, t, x, z, to: from + stay };
}

// The ball that comes back, out of reach of whoever has just served; or that goes wherever it can when it was only touched.
export function reply({ how, x, z }, side, chance) {
  const from = [x, STAR.y - 0.3, clamp(z, 0.3, 2.35)];
  if (how === 'back') return fly(from, aim(from, [-side * (2.6 + chance() * 1.1), -8.6 - chance() * 2], 29 + chance() * 5, { drop: 6 }, -0.2, 0.75), { drop: 6 });
  return fly(from, [(chance() < 0.5 ? -1 : 1) * (5 + chance() * 6), -4 - chance() * 7, 3 + chance() * 4], {});
}

// ---- a game: ten points, two balls for each
export class Game {
  // tell(kind, data): what has just happened, for the picture and the sound
  constructor({ seed = 1, tell = () => {}, points = POINTS } = {}) {
    Object.assign(this, { chance: dice(seed), tell, total: points, points: [], best: 0, habits: { 1: [], '-1': [] }, effect: 'flat', fast: 0 });
    this.next();
  }

  get side() { return this.points.length % 2 ? -1 : 1; }
  get aces() { return this.points.filter((p) => p === 'ace').length; }
  get won() { return this.points.filter((p) => p === 'ace' || p === 'touched').length; }
  get over() { return this.points.length >= this.total; }

  next(second = false) {
    this.phase = 'ready'; this.t = 0; this.second = second; this.gauge = 0; this.ball = this.fate = this.back = null;
    this.centre();
    if (!second) { this.star = waits(this.side, this.habits[this.side], this.chance); }
    this.tell('ready', { second });
  }

  // For each ball that goes up, also after one that was not hit: one aims while it is up, not before.
  centre() { this.target = [-this.side * COURT.single / 2, 5.5]; }
  aim(x, y) { if (this.phase === 'toss') this.target = hold([x, y], this.side); }
  choose(effect) { if (this.phase === 'ready' && EFFECTS[effect]) this.effect = effect; }
  // The thumb goes down: the ball goes up.
  press() { if (this.phase !== 'ready' || this.over) return false; this.phase = 'toss'; this.t = this.gauge = 0; this.tell('toss'); return true; }
  // Nobody holds it any more, and not because they let go: a call, another page.
  cancel() { if (this.phase === 'toss') { this.phase = 'ready'; this.t = this.gauge = 0; this.centre(); this.tell('dropped'); } }

  release() {
    if (this.phase !== 'toss') return false;
    if (this.gauge < 0.25) { this.cancel(); return false; } // a tap: the ball has hardly left the hand
    this.phase = 'swing'; this.t = 0;
    this.ball = serve({ target: this.target, effect: this.effect, gauge: this.gauge, side: this.side, chance: this.chance });
    if (!this.ball.fault) this.fate = answer(this.ball, this.star, this.chance, this.aces);
    this.tell('swing', this.ball);
    return true;
  }

  update(dt) {
    const was = this.t;
    this.t += dt;
    const passes = (t) => was < t && this.t >= t;
    if (this.phase === 'toss') {
      this.gauge = this.t / GAUGE;
      if (this.gauge > DROPPED) this.cancel();
    } else if (this.phase === 'swing' && this.t >= SWING) {
      this.phase = 'flight'; this.t -= SWING;
      this.fast = this.ball.speed;
      this.tell('hit', this.ball);
    } else if (this.phase === 'flight') {
      const { ball, fate } = this, first = ball.marks[0];
      if (ball.net !== null && passes(ball.net)) this.tell('net');
      if (first && passes(first.t)) this.tell('bounce', first);
      if (ball.fault) { if (this.t > (first?.t ?? 1) + 0.12) this.fault(ball.fault); }
      else if (this.t >= fate.t) {
        if (fate.how !== 'ace') { this.back = reply(fate, this.side, this.chance); this.tell('struck', fate); }
        this.score(fate.how);
      }
    } else if (this.phase === 'after') {
      if (this.back?.marks[0] && passes(this.back.marks[0].t)) this.tell('bounce', this.back.marks[0]);
      if (this.t > this.wait) { if (this.over) { this.phase = 'over'; this.tell('over'); } else this.next(this.again); }
    }
  }

  fault(why) {
    if (this.second) { this.score('double', why); return; }
    this.rest(1.15, true);
    this.tell('fault', { why });
  }

  score(how, why) {
    if (how !== 'double') {
      this.habits[this.side].push(clamp(Math.abs(this.ball.marks[0].x) / COURT.single));
      if (how === 'ace') this.best = Math.max(this.best, this.ball.speed);
    }
    this.rest(how === 'double' ? 2.2 : how === 'ace' ? 3.3 : 3.2, false); // the end of it is for the habits of the star: stage.js
    this.points.push(how);
    this.tell('point', { how, why });
  }

  rest(wait, again) { this.since = this.t; this.phase = 'after'; this.t = 0; Object.assign(this, { wait, again }); }

  // Where the ball is while it flies, or nothing: the picture puts it in the hand.
  where() {
    if (this.phase === 'flight') return at(this.ball.path, this.t);
    if (this.phase === 'after' || this.phase === 'over') return this.back ? at(this.back.path, this.t) : at(this.ball.path, this.since + this.t);
    return null;
  }
}
