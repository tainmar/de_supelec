// The bottles and cups that stand on the furniture, and break when a bullet goes through them. Nothing but a picture: they
// stop no bullet, so the server does not know about them. Every page works it out from the same shots.
// They are drawn with the furniture around them (../objects): breaking one empties its triangles in the index of that mesh.
const MARGIN = 0.5; // around them: they are small, and a near miss looks like a mistake of the game

// The box that stops bullets around a low table is higher than what stands on it: how far a bullet still breaks things there.
export function beyond(from, at) {
  const d = at.map((v, i) => v - from[i]), far = Math.hypot(...d) || 1;
  return at.map((v, i) => v + (d[i] / far) * 30);
}

// Whether a blast reaches a thing. Also from above: one on the floor goes around a table, whose box would hide all that
// stands on it. surfaceAt(trace): null for the box of a piece of furniture, which may stop it at the last moment.
export function openTo(world, at, surfaceAt) {
  const above = world.traceLine(at, [at[0], at[1], at[2] + 60]).endpos;
  const open = (a, b) => {
    const tr = world.traceLine(a, b);
    return tr.fraction > 0.97 || (Math.hypot(...b.map((v, i) => v - tr.endpos[i])) < 25 && surfaceAt(tr) === null);
  };
  return ({ base, top }) => [at, [at[0], at[1], above[2] - 1]].some((a) => open(a, base.map((v, i) => (v + top[i]) / 2)) || open(a, [top[0], top[1], top[2] + 4]));
}

// Whether the prediction stopped this bullet of ours at a pane: only the server knows that it broke. shots: [{ seq, dir }]
export const throughPane = (shots, seq, dir) => shots.some((s) => s.seq === seq && s.dir[0] * dir[0] + s.dir[1] * dir[1] + s.dir[2] * dir[2] > 0.99999);

export class Fragile {
  constructor() { this.things = new Map(); this.broken = new Set(); }

  // index: that of a mesh of furniture; breaks: what gather() of ../objects/index.js says of it. The same thing comes once for
  // each material it is made of, and again for each version of the furniture (see buildFurniture in world.js).
  add(index, breaks) {
    for (const { key, base, top, r, look, from, triangles } of breaks) {
      let thing = this.things.get(key);
      if (!thing) this.things.set(key, thing = { base, top, r, look, parts: [] });
      const part = { index, from, triangles };
      thing.parts.push(part);
      if (this.broken.has(key)) write(part, false);
    }
  }

  // What a bullet from a to b goes through: [{ key, thing }]. Places in the units of the map, z up.
  onRay(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], flat = dx * dx + dy * dy, out = [];
    for (const [key, thing] of this.things) {
      if (this.broken.has(key)) continue;
      const { base, top } = thing, r = thing.r + MARGIN, x = base[0] - a[0], y = base[1] - a[1];
      let t0 = 0, t1 = 1; // the part of the way that is within the radius
      if (flat < 1e-9) { if (x * x + y * y > r * r) continue; } else {
        const mid = (x * dx + y * dy) / flat, off = x * x + y * y - mid * mid * flat;
        if (off > r * r) continue;
        const half = Math.sqrt((r * r - off) / flat);
        t0 = Math.max(0, mid - half); t1 = Math.min(1, mid + half);
        if (t0 > t1) continue;
      }
      const z0 = a[2] + dz * t0, z1 = a[2] + dz * t1;
      if (Math.max(z0, z1) < Math.min(base[2], top[2]) || Math.min(z0, z1) > Math.max(base[2], top[2]) + MARGIN) continue;
      out.push({ key, thing });
    }
    return out;
  }

  // Within reach of a blast. clear(thing): nothing solid in between.
  near(at, reach, clear) {
    const middle = ({ base, top }) => base.map((v, i) => (v + top[i]) / 2);
    return Array.from(this.things, ([key, thing]) => ({ key, thing }))
      .filter(({ key, thing }) => !this.broken.has(key) && Math.hypot(...middle(thing).map((v, i) => v - at[i])) < reach && clear(thing));
  }

  smash(key) { this.broken.add(key); for (const part of this.things.get(key).parts) write(part, false); }

  // A new round: everything stands again.
  mend() {
    for (const key of this.broken) for (const part of this.things.get(key)?.parts ?? []) write(part, true);
    this.broken.clear();
  }
}

// The page let go of the index once the graphics card had it (memory.js): only the numbers that change are sent again, from an
// array that is empty elsewhere, and let go of once more after that.
function write({ index, from, triangles }, whole) {
  if (!index.array.length) index.array = new index.array.constructor(index.count);
  if (whole) index.array.set(triangles, from); else index.array.fill(0, from, from + triangles.length);
  index.addUpdateRange(from, triangles.length);
  index.needsUpdate = true;
  sent.add(index);
}
const sent = new Set();
// Each frame, once it is drawn: what was not in sight waits.
export function letGoOfIndexes() {
  for (const index of sent) if (!index.updateRanges.length) { index.array = new index.array.constructor(0); sent.delete(index); }
}
