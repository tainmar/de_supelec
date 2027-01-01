// What the large plan shows, and how fingers move it. No drawing here (client/radar.js draws): test/plan.test.mjs runs it in Node.

const MARGIN = 150, CLOSEST = 6;
const HOLD = 300; // one who walks along the edge does not see the plan change at each step
const EDGE = -2300; // between the halls of residence, to the west, and the school
const WING = 3000; // a place that begins further east is at the end of a wing, far from everything else. So is the car park, across the edge

const NORTH = 4700; // up there, by the road, one is at the car park of the school

// Whether the player is on the side of the halls of residence. was: the last answer, which holds a while past the edge.
export const atHome = (me, was) => !(me.y >= NORTH) && me.x < EDGE + (was === undefined ? 0 : was ? HOLD : -HOLD);

// The part of the campus around the player: the whole school, or all the halls of residence with the sports ground. What is at
// the end of a wing would make the rest much smaller: it counts for whoever is there, or with `wings`.
export function areaOf(places, me, home = atHome(me), wings = false) {
  const near = places.filter(([, x0, , x1]) => (x1 < EDGE) === home && (wings || (x0 < WING || me.x >= x0) && (home || x0 > EDGE || me.x <= x1)));
  const of = near.length ? near : places;
  return [
    Math.min(me.x, ...of.map((p) => p[1])) - MARGIN, Math.min(me.y, ...of.map((p) => p[2])) - MARGIN,
    Math.max(me.x, ...of.map((p) => p[3])) + MARGIN, Math.max(me.y, ...of.map((p) => p[4])) + MARGIN,
  ];
}

export class PlanView {
  constructor() { this.reset(); }

  reset() { this.zoom = 1; this.dx = 0; this.dy = 0; } // dx, dy: how far the fingers moved the picture, in parts of its width and height

  // area: [x0, y0, x1, y1] on the map, all of it visible until fingers zoom. The school is twice as long as it is wide:
  // on a screen that is wider than high its north goes to the right (turned), when that makes it clearly larger.
  // all: what the fingers can drag into sight.
  frame([x0, y0, x1, y1], width, height, mayTurn = true, all = [x0, y0, x1, y1]) {
    const w = x1 - x0, h = y1 - y0, up = Math.min(width / w, height / h), side = Math.min(width / h, height / w);
    this.turned = mayTurn && side > up * 1.2;
    this.k = (this.turned ? side : up) * this.zoom; // pixels per unit
    this.width = width; this.height = height;
    this.x = (x0 + x1) / 2; this.y = (y0 + y1) / 2;
    // the middle of the panel never leaves the area, but to bring into sight what `all` adds to it
    const [across, down] = this.turned ? [[1, 1], [0, 1]] : [[0, 1], [1, -1]]; // of the map: which axis, and its direction on the panel
    const held = (moved, [axis, way], panel) => {
      const middle = [this.x, this.y][axis], free = ([w, h][axis] / 2) * (1 - 1 / this.zoom), half = panel / this.k / 2;
      const low = Math.min(middle - free, all[axis] + half), high = Math.max(middle + free, all[axis + 2] - half);
      const now = Math.max(low, Math.min(high, middle - (way * moved * panel) / this.k));
      return (way * (middle - now) * this.k) / panel;
    };
    this.dx = held(this.dx, across, width); this.dy = held(this.dy, down, height);
    return this;
  }

  at(x, y) {
    const e = (x - this.x) * this.k, n = (y - this.y) * this.k;
    const [sx, sy] = this.turned ? [n, e] : [e, -n];
    return [this.width * (0.5 + this.dx) + sx, this.height * (0.5 + this.dy) + sy];
  }

  // The point of the map under a point of the panel.
  under(px, py) {
    const a = (px - this.width * (0.5 + this.dx)) / this.k, b = (py - this.height * (0.5 + this.dy)) / this.k;
    return this.turned ? [this.x + b, this.y + a] : [this.x + a, this.y - b];
  }

  // The angle to draw at for a direction of the map, clockwise from the top of the panel. yaw: radians, 0 to the east.
  angle(yaw) { return (this.turned ? Math.PI : Math.PI / 2) - yaw; }

  // What the picture under the marks depends on: drawn again only when this changes.
  key() { return [this.turned, this.k, this.x, this.y, this.dx, this.dy, this.width, this.height].join(); }

  // One finger drags, two zoom around the point between them. from, to: their places before and after, [[x, y], ...] in parts of the panel.
  fingers(from, to) {
    const mid = (l) => [l.reduce((s, p) => s + p[0], 0) / l.length - 0.5, l.reduce((s, p) => s + p[1], 0) / l.length - 0.5];
    const [ax, ay] = mid(from), [bx, by] = mid(to);
    let k = 1;
    if (from.length > 1) {
      const far = (l) => Math.hypot((l[0][0] - l[1][0]) * this.width, (l[0][1] - l[1][1]) * this.height);
      const zoom = Math.max(1, Math.min(CLOSEST, this.zoom * far(to) / Math.max(1, far(from))));
      k = zoom / this.zoom; this.zoom = zoom;
    }
    this.dx = bx - (ax - this.dx) * k; this.dy = by - (ay - this.dy) * k;
  }
}

// Marks that do not lie on each other: the first of the list stays, the next ones make way, along the edge for those that are
// held there. points: [[x, y], ...]; gap: between two; edge: how near the sides they may come.
export function apart(points, width, height, edge, gap) {
  const out = [], free = ([x, y]) => out.every((p) => Math.hypot(p[0] - x, p[1] - y) >= gap - 1e-6);
  const held = ([x, y]) => [Math.max(edge, Math.min(width - edge, x)), Math.max(edge, Math.min(height - edge, y))];
  for (const p of points) {
    const from = held(p), side = from[0] <= edge || from[0] >= width - edge, top = from[1] <= edge || from[1] >= height - edge;
    // one below the other on the left and on the right, and in the corners: there is room for a name beside each
    const ways = side ? [[0, -1], [0, 1]] : [...(top ? [[1, 0], [-1, 0]] : []), [0, -1], [0, 1], [1, 0], [-1, 0]];
    let best = from;
    search: for (let far = 0; far < Math.max(width, height); far += gap / 4) for (const [a, b] of ways) {
      const to = held([from[0] + a * far, from[1] + b * far]);
      if (free(to)) { best = to; break search; }
    }
    out.push(best);
  }
  return out;
}

// Where to write the name of a place: its middle, or a wide part not far from it when another place covers that one.
// own(x, y): whether one who stands there reads this very name; null when others cover it all.
const SIDE = 24; // squares along the longer side of a place
export function spotOf([, x0, y0, x1, y1], own) {
  const step = Math.max(x1 - x0, y1 - y0) / SIDE, w = Math.max(1, Math.round((x1 - x0) / step)), h = Math.max(1, Math.round((y1 - y0) / step));
  const at = (i, j) => [x0 + ((i + 0.5) / w) * (x1 - x0), y0 + ((j + 0.5) / h) * (y1 - y0)];
  // how many squares away the nearest one of another place is, or the side of this one
  const free = Array.from({ length: w * h }, (_, n) => (own(...at(n % w, Math.floor(n / w))) ? SIDE : 0));
  const near = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : free[j * w + i]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) free[j * w + i] = Math.min(free[j * w + i], 1 + Math.min(near(i - 1, j), near(i, j - 1), near(i - 1, j - 1), near(i + 1, j - 1)));
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) free[j * w + i] = Math.min(free[j * w + i], 1 + Math.min(near(i + 1, j), near(i, j + 1), near(i + 1, j + 1), near(i - 1, j + 1)));
  const most = Math.max(...free);
  if (!most) return null;
  const middle = [(x0 + x1) / 2, (y0 + y1) / 2], here = near(Math.floor(w / 2), Math.floor(h / 2));
  if (here > most * 0.6 && own(...middle)) return middle;
  let best = null, score = -Infinity;
  for (let n = 0; n < free.length; n++) {
    if (!free[n]) continue;
    const spot = at(n % w, Math.floor(n / w)), worth = free[n] - 0.3 * Math.hypot(spot[0] - middle[0], spot[1] - middle[1]) / step;
    if (worth > score) { score = worth; best = spot; }
  }
  return best;
}

// The names one may read among these places, the entrances first, then the largest, each with the point of the map it is written over.
// placeAt(places, x, y): the name one reads there.
export function namesOf(places, placeAt) {
  const size = ([name, ax, ay, bx, by]) => (name.startsWith('Entrée') ? 1e9 : (bx - ax) * (by - ay)), out = [];
  for (const place of places.slice().sort((p, q) => size(q) - size(p))) {
    const [text] = place, own = (x, y) => placeAt(places, x, y) === text, spot = spotOf(place, own);
    if (spot) out.push({ text, spot, own });
  }
  return out;
}

// Where they may go on the panel, for placeNames: there, or else a little beside, but still over their own place.
export function choices(view, names, half, line) {
  return names.map(({ text, spot, own }) => {
    const [x, y] = view.at(...spot), w = half(text), step = line * 1.02;
    return { text, half: w, at: [[0, 0], [0, 1], [0, -1], [0, 2], [0, -2], [0.5, 0], [-0.5, 0], [0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1], [1, 0], [-1, 0]].map(([a, b]) => [x + a * w, y + b * step]), on: (px, py) => own(...view.under(px, py)) };
  });
}

// Which names to write, and where: none runs over another, over what is already there, or out of the panel. The first of the
// list choose first, then make way for a later one that has no other place, when they have one.
// names: [{ text, half, at, on }], half being half the width; at: where it may go, [[x, y], ...], the best first; on(x, y):
// whether it may really go there, asked last. taken: boxes [x, y, half width, half height].
export function placeNames(names, width, height, line, taken = []) {
  const out = [], over = (n, x, y, m) => Math.abs(m.x - x) < m.half + n.half && Math.abs(m.y - y) < line;
  const free = (n) => (n.free ??= n.at.filter(([x, y]) => x >= n.half && x <= width - n.half && y >= line / 2 && y <= height - line / 2
    && !taken.some(([i, j, w, h]) => Math.abs(i - x) < w + n.half && Math.abs(j - y) < h + line / 2) && (!n.on || n.on(x, y))));
  const spotFor = (n, others) => free(n).find(([x, y]) => !others.some((m) => over(n, x, y, m)));
  for (const { ...n } of names) {
    const spot = spotFor(n, out);
    if (spot) { [n.x, n.y] = spot; out.push(n); continue; }
    for (const [x, y] of free(n)) {
      const inTheWay = out.filter((m) => over(n, x, y, m)), others = out.filter((m) => !inTheWay.includes(m)).concat({ ...n, x, y }), moved = [];
      for (const m of inTheWay) {
        const to = spotFor(m, others);
        if (!to) break;
        moved.push([m, to]); others.push({ ...m, x: to[0], y: to[1] });
      }
      if (moved.length < inTheWay.length) continue;
      for (const [m, to] of moved) [m.x, m.y] = to;
      out.push(Object.assign(n, { x, y }));
      break;
    }
  }
  return out;
}

// The marks of what is left to do, and their names. goals: [{ text, x, y }] on the panel, or out of it: those are held at its
// edge, and `to` is the direction they are in (radians, 0 to the right, clockwise). Held marks too close for each to have its
// name become one, with their number. fixed: marks already there; dot: the unit of the drawing; half(text): half its width.
export function pinned(goals, fixed, width, height, dot, half, taken = []) {
  let all = goals.map((g) => ({ ...g, count: 1 }));
  for (;;) {
    const spots = apart([...fixed, ...all.map((g) => [g.x, g.y])], width, height, 15 * dot, 25 * dot).slice(fixed.length);
    const pins = all.map((g, i) => ({ ...g, ...aim([g.x, g.y], spots[i], width, height, 15 * dot) }));
    const boxes = [...taken, ...pins.map((p) => [p.x, p.y, 9 * dot, 9 * dot])];
    const names = placeNames(pins.map((pin) => {
      const { text, x, y } = pin, w = half(text), along = Math.max(w, Math.min(width - w, x));
      // below it, above, beside; then the same, moved a little
      const at = [[along, 17], [along, -17], ...[0, -5, 5].flatMap((up) => [[x + w + 11 * dot, up], [x - w - 11 * dot, up]]), ...[17, -17].flatMap((up) => [[x + w, up], [x - w, up]])];
      return { text, pin, half: w, at: at.map(([i, up]) => [i, y + up * dot]) };
    }), width, height, 13 * dot, boxes);
    const alone = pins.findIndex((p) => p.to !== null && !names.some((n) => n.pin === p));
    let next = -1, least = 130 * dot;
    if (alone >= 0) for (const [i, p] of pins.entries()) {
      const far = Math.hypot(p.x - pins[alone].x, p.y - pins[alone].y);
      if (i !== alone && p.to !== null && far < least) { least = far; next = i; }
    }
    if (next < 0) return { pins, names };
    const a = all[alone], b = all[next], count = a.count + b.count, middle = (i, j) => (i * a.count + j * b.count) / count;
    const one = { text: `${count} quêtes`, count, x: middle(a.x, b.x), y: middle(a.y, b.y) };
    all = all.flatMap((g, i) => (i === alone ? [] : i === next ? [one] : [g]));
  }
}

// Where a mark is drawn, and the direction of its place when that is out of the panel, or null.
export function aim([x, y], [px, py], width, height, edge) {
  const out = x < edge - 1 || y < edge - 1 || x > width - edge + 1 || y > height - edge + 1;
  return { x: px, y: py, to: out ? Math.atan2(y - py, x - px) : null };
}
