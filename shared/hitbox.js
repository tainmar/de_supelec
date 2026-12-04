// Player hitboxes (relative to the player origin) and ray tests. Shared so that the
// rendered player model and the server hit registration agree.

import { HITGROUP } from './constants.js';

// [kind, hitgroup, params...] — sphere: cz, r ; cylinder: zmin, zmax, r
// Measured on the animated character (client/render/character.js): standing head joint 61 units above
// the feet (head centre ~65); crouched head centre 42-45 above the feet, i.e. well above the 36-unit
// duck hull, like CS models. Hitboxes only matter for bullets, so they may exceed the movement hull.
export const HITBOXES = {
  stand: [
    { kind: 'sphere', group: HITGROUP.HEAD, cz: 29.5, r: 6.5 },
    { kind: 'cyl', group: HITGROUP.CHEST, z0: 8, z1: 23, r: 10 },
    { kind: 'cyl', group: HITGROUP.STOMACH, z0: -4, z1: 8, r: 10 },
    { kind: 'cyl', group: HITGROUP.LEGS, z0: -36, z1: -4, r: 8.5 },
  ],
  duck: [
    { kind: 'sphere', group: HITGROUP.HEAD, cz: 25.5, r: 7 },
    { kind: 'cyl', group: HITGROUP.CHEST, z0: 6, z1: 19, r: 11 },
    { kind: 'cyl', group: HITGROUP.STOMACH, z0: -2, z1: 6, r: 11 },
    { kind: 'cyl', group: HITGROUP.LEGS, z0: -18, z1: -2, r: 12 },
  ],
};

function raySphere(o, d, c, r) {
  const ox = o[0] - c[0], oy = o[1] - c[1], oz = o[2] - c[2];
  const b = ox * d[0] + oy * d[1] + oz * d[2];
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return Infinity;
  const s = Math.sqrt(disc);
  const t0 = -b - s, t1 = -b + s;
  if (t1 < 0) return Infinity;
  return t0 >= 0 ? t0 : 0;
}

// Vertical cylinder centered on (cx, cy), z in [z0, z1]
function rayCylinder(o, d, cx, cy, z0, z1, r) {
  let tIn = -Infinity, tOut = Infinity;
  const ox = o[0] - cx, oy = o[1] - cy;
  const a = d[0] * d[0] + d[1] * d[1];
  if (a < 1e-12) {
    if (ox * ox + oy * oy > r * r) return Infinity;
  } else {
    const b = ox * d[0] + oy * d[1];
    const c = ox * ox + oy * oy - r * r;
    const disc = b * b - a * c;
    if (disc < 0) return Infinity;
    const s = Math.sqrt(disc);
    tIn = (-b - s) / a;
    tOut = (-b + s) / a;
  }
  if (Math.abs(d[2]) < 1e-12) {
    if (o[2] < z0 || o[2] > z1) return Infinity;
  } else {
    let ta = (z0 - o[2]) / d[2], tb = (z1 - o[2]) / d[2];
    if (ta > tb) { const t = ta; ta = tb; tb = t; }
    if (ta > tIn) tIn = ta;
    if (tb < tOut) tOut = tb;
  }
  if (tIn > tOut || tOut < 0) return Infinity;
  return tIn < 0 ? 0 : tIn;
}

// o: ray origin, d: normalized direction, maxDist: limit. Returns {t, group} or null.
export function rayPlayer(o, d, origin, ducked, maxDist) {
  const set = ducked ? HITBOXES.duck : HITBOXES.stand;
  // Broad phase: bounding sphere
  const cx = origin[0], cy = origin[1], cz = origin[2];
  const bx = o[0] - cx, by = o[1] - cy, bz = o[2] - cz;
  const proj = -(bx * d[0] + by * d[1] + bz * d[2]);
  const px = bx + d[0] * proj, py = by + d[1] * proj, pz = bz + d[2] * proj;
  if (px * px + py * py + pz * pz > 48 * 48 && bx * bx + by * by + bz * bz > 48 * 48) return null;
  let best = null;
  for (const hb of set) {
    let t;
    if (hb.kind === 'sphere') t = raySphere(o, d, [cx, cy, cz + hb.cz], hb.r);
    else t = rayCylinder(o, d, cx, cy, cz + hb.z0, cz + hb.z1, hb.r);
    if (t <= maxDist && (!best || t < best.t)) best = { t, group: hb.group };
  }
  return best;
}

// Absolute AABB of a player for movement collision.
export function playerBox(origin, ducked) {
  const h = ducked ? 18 : 36;
  return { mins: [origin[0] - 16, origin[1] - 16, origin[2] - h], maxs: [origin[0] + 16, origin[1] + 16, origin[2] + h] };
}
