// Rooms of the school redrawn after photos of the real ones: the south hall and its cafeteria, the corridors, the
// Janet lecture theatre. The map uses the same texture names everywhere: what a face looks like there depends on where
// it is. Positions are in game units.

const HALL = [[-1489, -1375, 1590, -245], [-127, -1768, 225, -1368]]; // cafeteria side, south entrance
const STAND = [-330, -1070, 425, -795]; // the pizza kitchen, inside the hall
const CORRIDORS = [[-1168, -246, -963, 481], [1061, -245, 1266, 481], [981, 1234, 1163, 3026]];
const JANET = { x: [-2010, -236], y: [4100, 5262] };
const CEILING_Z = 395;

const within = ([x0, y0, x1, y1], x, y, m = 0) => x >= x0 - m && x <= x1 + m && y >= y0 - m && y <= y1 + m;

// Name of the look (see PHOTO in materials.js, or textures.js) of a face, or null for the usual one of its texture.
// lo, hi: its bounds; n: its normal. flat: its texture follows the axes of the world, turned: with x and y swapped.
export function lookOf(name, lo, hi, n) {
  const x = (lo[0] + hi[0]) / 2, y = (lo[1] + hi[1]) / 2;
  if (name === 'core_urban_027' && Math.abs(lo[2] - CEILING_Z) < 2) {
    if (CORRIDORS.some((c) => within(c, x, y) && hi[0] - lo[0] < 260 && lo[1] > c[1] - 5 && hi[1] < c[3] + 5)) return { look: 'corridor_ceiling', flat: true };
    if (HALL.some((h) => within(h, x, y)) && !within(STAND, x, y)) return { look: 'hall_ceiling', flat: true };
    return null;
  }
  if (name === 'tnnl_crt1b' && n[2] > 0.9 && CORRIDORS.some((c) => within(c, lo[0], lo[1], 2) && within(c, hi[0], hi[1], 2))) return { look: 'tnnl_crt1b', turned: true };
  if (x < JANET.x[0] || x > JANET.x[1] || y < JANET.y[0] || y > JANET.y[1]) return null;
  if (name === 'chalkboard') return { look: 'janet_screen' };
  if (name === 'janet_wood' && Math.abs(n[2]) < 0.1 && (hi[2] - lo[2] > 90 || Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) > 400)) return { look: 'janet_slats' };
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
