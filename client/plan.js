// What the large plan shows, and how fingers move it. No drawing here (client/radar.js draws): test/plan.test.mjs runs it in Node.

const MARGIN = 150, CLOSEST = 6;
const HOLD = 300; // one who walks along the edge does not see the plan change at each step
const EDGE = -2300; // between the halls of residence, to the west, and the school

// Whether the player is on the side of the halls of residence. was: the last answer, which holds a while past the edge.
export const atHome = (me, was) => me.x < EDGE + (was === undefined ? 0 : was ? HOLD : -HOLD);

// The part of the campus around the player: the whole school, or all the halls of residence with the sports ground.
export function areaOf(places, me, home = atHome(me)) {
  const near = places.filter(([, , , x1]) => (x1 < EDGE) === home);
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
  frame([x0, y0, x1, y1], width, height, mayTurn = true) {
    const w = x1 - x0, h = y1 - y0, up = Math.min(width / w, height / h), side = Math.min(width / h, height / w);
    this.turned = mayTurn && side > up * 1.2;
    this.k = (this.turned ? side : up) * this.zoom; // pixels per unit
    this.width = width; this.height = height;
    this.x = (x0 + x1) / 2; this.y = (y0 + y1) / 2;
    // the middle of the panel never leaves the area
    const [aw, ah] = this.turned ? [h, w] : [w, h], limit = (v, size, all) => { const m = (size * this.k) / 2 / all * (1 - 1 / this.zoom); return Math.max(-m, Math.min(m, v)); };
    this.dx = limit(this.dx, aw, width); this.dy = limit(this.dy, ah, height);
    return this;
  }

  at(x, y) {
    const e = (x - this.x) * this.k, n = (y - this.y) * this.k;
    const [sx, sy] = this.turned ? [n, e] : [e, -n];
    return [this.width * (0.5 + this.dx) + sx, this.height * (0.5 + this.dy) + sy];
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
    const ways = [...(side ? [[0, -1], [0, 1]] : []), ...(top ? [[1, 0], [-1, 0]] : []), [0, -1], [0, 1], [1, 0], [-1, 0]];
    let best = from;
    search: for (let far = 0; far < Math.max(width, height); far += gap / 4) for (const [a, b] of ways) {
      const to = held([from[0] + a * far, from[1] + b * far]);
      if (free(to)) { best = to; break search; }
    }
    out.push(best);
  }
  return out;
}

// Which names to write, the first of the list winning: none runs over another, over what is already there, or out of the panel.
// names: [{ text, x, y, half }], half being half its width; taken: boxes [x, y, half width, half height].
export function placeNames(names, width, height, line, taken = []) {
  const boxes = taken.slice(), out = [];
  for (const n of names) {
    if (n.x < n.half || n.x > width - n.half || n.y < line / 2 || n.y > height - line / 2) continue;
    if (boxes.some(([x, y, w, h]) => Math.abs(x - n.x) < w + n.half && Math.abs(y - n.y) < h + line / 2)) continue;
    boxes.push([n.x, n.y, n.half, line / 2]);
    out.push(n);
  }
  return out;
}
