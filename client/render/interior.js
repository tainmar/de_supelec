// Rooms of the school redrawn after photos of the real ones: the south hall and its cafeteria, the corridors, the
// Janet lecture theatre. The map uses the same texture names everywhere: what a face looks like there depends on where
// it is. Positions are in game units.

import { inSchool, inShowcase } from './area.js';
import { boardLook } from './boards.js';

const HALL = [[-1489, -1375, 1590, -245], [-127, -1768, 225, -1368]]; // cafeteria side, south entrance
const STAND = [-330, -1070, 425, -795]; // the pizza kitchen, inside the hall
const CORRIDORS = [[-1168, -246, -963, 481], [1061, -245, 1266, 481], [981, 1234, 1163, 3026]];
const SPORTS = [[-602, 1041, 724, 3200], [-870, 2335, -629, 3006]]; // the gym and the weight room, downstairs
const JANET = { x: [-2010, -236], y: [4100, 5262] };
export const BARE = new Set(['c1a4_silo2b', 'fifties_wall03']); // bare or painted concrete, with which the map goes on with a front around the rooms one goes into
const PAINT = new Set(['fifties_wall03', 'murblanc', 'generic99', 'enjoy', 'enjoymirror', 'enjoyblak', 'enjoyblakmirror']); // the painted walls: one paint, or the two sides of a corridor differ
const POLY = [-6264, 2618, -4600, 4282]; // the party hall
const CEILING_Z = 395, FLOOR_Z = 237;

const within = ([x0, y0, x1, y1], x, y, m = 0) => x >= x0 - m && x <= x1 + m && y >= y0 - m && y <= y1 + m;

// Whether something is in the great hall or the south entrance. lo, hi: its bounds.
const inHall = (lo, hi) => lo[2] > FLOOR_Z - 2 && HALL.some((h) => within(h, (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 20));

// Whether a face looks into the gym or the weight room, which have a look of their own.
export const inSports = (lo, hi, n) => lo[2] < FLOOR_Z - 2 && SPORTS.some((r) => within(r, (lo[0] + hi[0]) / 2 + n[0] * 8, (lo[1] + hi[1]) / 2 + n[1] * 8));
const inCorridor = (lo, hi) => CORRIDORS.some((c) => within(c, lo[0], lo[1], 2) && within(c, hi[0], hi[1], 2));

// Name of the look (see PHOTO in materials.js, or textures.js) of a face, or null for the usual one of its texture.
// lo, hi: its bounds; n: its normal. flat: its texture follows the axes of the world, turned: with x and y swapped;
// front: it lies as `facade` does in the sources of the map.
// fine: with the materials taken from photos; outdoors: whether it is one of the fronts.
export function lookOf(name, lo, hi, n, fine = false, outdoors = false) {
  const x = (lo[0] + hi[0]) / 2, y = (lo[1] + hi[1]) / 2;
  if (name === 'chalkboard') {
    const look = boardLook(x, y);
    return look === name ? null : { look };
  }
  const better = fine && fineLook(name, lo, hi, n, x, y, outdoors);
  if (better) return better;
  if (name === 'core_urban_027' && within(POLY, x, y)) return { look: 'corridor_ceiling', flat: true };
  if (name === 'core_urban_027' && Math.abs(lo[2] - CEILING_Z) < 2) {
    if (CORRIDORS.some((c) => within(c, x, y) && hi[0] - lo[0] < 260 && lo[1] > c[1] - 5 && hi[1] < c[3] + 5)) return { look: 'corridor_ceiling', flat: true };
    if (HALL.some((h) => within(h, x, y)) && !within(STAND, x, y)) return { look: 'hall_ceiling', flat: true };
    return null;
  }
  if (name === 'tnnl_crt1b' && n[2] > 0.9 && inCorridor(lo, hi)) return { look: 'tnnl_crt1b', turned: true };
  if (x < JANET.x[0] || x > JANET.x[1] || y < JANET.y[0] || y > JANET.y[1]) return null;
  if (name === 'janet_wood' && Math.abs(n[2]) < 0.1 && (hi[2] - lo[2] > 90 || Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) > 400)) return { look: 'janet_slats' };
  return null;
}

// The fronts, in panels of concrete at the school and rendered at the halls of residence, and what is on the ground before
// them; inside the school, the pale stone of the floors and the painted walls, the same everywhere: the eye goes from one room
// to the next.
function fineLook(name, lo, hi, n, x, y, outdoors) {
  const hall = inHall(lo, hi), school = inSchool(x);
  if (school && name === 'tnnl_crt1b' && n[2] > 0.9) return { look: 'hall_floor', ...(inCorridor(lo, hi) ? { turned: true } : { flat: true }) };
  if (school && outdoors && BARE.has(name)) return { look: 'precast', front: true }; // in line with the panels beside it
  if (school && PAINT.has(name) && !inSports(lo, hi, n)) return { look: 'hall_wall' };
  if (hall && name === 'core_urban_027' && Math.abs(lo[2] - CEILING_Z) < 2 && !within(STAND, x, y)) return { look: 'hall_tiles', flat: true };
  if (name === 'red_concrete') return { look: 'forecourt', flat: true };
  if (name === 'kerb') return { look: 'step' };
  if (name === 'sign_supelec' && inShowcase(lo, hi)) return { look: 'sign_south' };
  if (!outdoors) return null;
  if (name === 'rez_white' && within(POLY, x, y) && Math.abs(n[2]) < 0.1) return { look: 'cladding' };
  if (!school) return name.startsWith('rez1') ? { look: 'render1' } : name === 'rez_white' || name === 'flat_wall' ? { look: 'render2', flat: Math.abs(n[2]) > 0.9 } : name === 'rez2_win' || name === 'rez2_bay' ? { look: 'infill' } : null;
  if (name === 'rez_white' && inShowcase(lo, hi) && lo[2] < 300 && Math.abs(n[2]) < 0.1) return { look: 'post' };
  if (name === 'facade' || name === 'rez_white' || name === 'acrotere') return n[2] < -0.9 ? { look: 'soffit', flat: true } : { look: 'precast' };
  return null;
}

// Cream acoustic panels on the slatted walls, and the seats. n: normal of the face, pts: its corners.
// sheet(face, (u, v) -> point, columns, rows, colour) draws a smooth surface, box() is the one of world.js.
export function furnishJanet(name, fi, n, pts, { box, sheet, colors }) {
  if (Math.abs(n[2]) > 0.1 || (name !== 'janet_wood' && name !== 'janet_seat')) return;
  const across = [-n[1], n[0], 0], axes = [across, [0, 0, 1], n];
  const side = pts.map((p) => p[0] * across[0] + p[1] * across[1]), up = pts.map((p) => p[2]);
  const a0 = Math.min(...side), a1 = Math.max(...side), z0 = Math.min(...up), z1 = Math.max(...up);
  const out = pts[0][0] * n[0] + pts[0][1] * n[1];
  const at = (a, z, d) => [across[0] * a + n[0] * (out + d), across[1] * a + n[1] * (out + d), z];

  if (name === 'janet_wood') {
    if (z1 < 419 || a1 - a0 < 400) return;
    const count = Math.max(2, Math.round((a1 - a0) / 260)), step = (a1 - a0) / count, w = step * 0.5;
    for (let i = 0; i < count; i++) {
      const c = a0 + (i + 0.5) * step;
      if (n[1] < -0.9 && Math.abs(c * across[0] + 1123) < 330) continue; // behind the screen
      const rows = 6, cols = 5, h = (z1 - 8 - z0 - 12) / rows; // in small pieces, to follow the light of the wall
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) box(fi, at(c - w / 2 + (k + 0.5) * w / cols, z0 + 12 + (r + 0.5) * h, 0.8), [w / cols / 2, h / 2, 0.8], axes, colors.cream);
    }
    return;
  }

  // one seat every 24 units along the row, folded: a curved wooden back edged with blue, blue padding in front
  if (z1 - z0 < 20 || a1 - a0 < 40) return;
  const seats = Math.round((a1 - a0) / 24), pitch = (a1 - a0) / seats, half = pitch / 2 - 1.6;
  const crest = (q) => z1 + 2.6 - 2.4 * q ** 4; // rounded top corners
  for (let i = 0; i < seats; i++) {
    const c = a0 + (i + 0.5) * pitch;
    const bulge = (q, k) => 0.5 + k * (1 - q * q);
    if (n[1] < -0.3) {
      sheet(fi, (u, v) => { const q = u * 2 - 1; return at(c + q * half, z0 + 3 + v * (crest(q) - 1.6 - z0 - 3), bulge(q, 1.9)); }, 6, 3, colors.oak);
      // the edge goes over the top, from the back to the padding
      sheet(fi, (u, v) => { const q = u * 2 - 1, t = v * Math.PI, d = bulge(q, 1.9) + 0.2, l = -7 - bulge(q, 1.6); return at(c + q * (half + 0.3), crest(q) - 2 + Math.sin(t) * 2, (d + l) / 2 + Math.cos(t) * (d - l) / 2); }, 6, 5, colors.blue);
      box(fi, at(c - pitch / 2, (z0 + z1) / 2 - 0.5, -2), [1.5, (z1 - z0) / 2 + 0.5, 4], axes, colors.dark);
      if (i === seats - 1) box(fi, at(c + pitch / 2, (z0 + z1) / 2 - 0.5, -2), [1.5, (z1 - z0) / 2 + 0.5, 4], axes, colors.dark);
    } else {
      sheet(fi, (u, v) => { const q = u * 2 - 1; return at(c + q * half, z0 + 3 + v * (crest(q) - 1.6 - z0 - 3), bulge(q, 1.6) + 0.5 * Math.sin(v * Math.PI)); }, 6, 4, colors.blue);
      box(fi, at(c - pitch / 2, (z0 + z1) / 2 - 1, 0.8), [1.2, (z1 - z0) / 2 - 1, 0.8], axes, colors.dark);
    }
  }
}

// Tall grasses in the planters of the hall. top: the face of the soil.
export function growPlant(fi, pts, { sheet, colors }) {
  const mid = [0, 1, 2].map((k) => pts.reduce((t, p) => t + p[k], 0) / pts.length);
  let a = Math.abs(Math.round(mid[0] * 7 + mid[1] * 13)) || 1;
  const r = () => { a = Math.imul(a ^ (a >>> 15), 0x2C1B3C6D) + 0x9E3779B9 | 0; return ((a ^ (a >>> 13)) >>> 0) / 4294967296; };
  for (let i = 0; i < 110; i++) {
    const turn = r() * Math.PI * 2, from = Math.sqrt(r()) * 7.5, tall = 26 + r() * 20, lean = 1 + r() ** 2 * 13 + from * 0.5, wide = 0.45 + r() * 0.35;
    const c = Math.cos(turn), s = Math.sin(turn), spin = turn + (r() - 0.5) * 2, wx = -Math.sin(spin), wy = Math.cos(spin), color = r() < 0.6 ? colors.leaf : colors.leaf2;
    for (const back of [1, -1]) sheet(fi, (u, v) => {
      const d = from + lean * v * v, w = (u - 0.5) * 2 * back * wide * (1.02 - v);
      return [mid[0] + c * d + wx * w, mid[1] + s * d + wy * w, mid[2] + tall * (v - 0.12 * v * v * lean / 10)];
    }, 1, 3, color);
  }
}
