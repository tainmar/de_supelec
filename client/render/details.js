// Small volumes added to the flat faces of the map: frames and sills of the windows painted on the fronts, handles,
// kick plates and casings of the doors, rims of the car wheels. Nothing here can be bumped into: a few units at most.
import { FACE_INTS, FACE_FLOATS } from '/shared/mapdata.js';
import { baseTextureName } from './textures.js';

// Colour (0-255), roughness, metal, and name for ../objects.
export const PALETTE = [
  [[236, 233, 224], 0.55, 0], // 0 white joinery
  [[34, 37, 43], 0.4, 0], // 1 dark joinery
  [[186, 181, 170], 0.85, 0], // 2 concrete
  [[190, 192, 194], 0.3, 1], // 3 brushed steel
  [[58, 40, 30], 0.5, 0], // 4 dark wood
  [[120, 122, 126], 0.35, 1], // 5 wheel rims
  [[24, 24, 25], 0.9, 0], // 6 rubber
  [[176, 18, 20], 0.25, 0], // 7 extinguisher red
  [[222, 176, 108], 0.42, 0], // 8 varnished oak
  [[46, 72, 150], 0.75, 0], // 9 blue fabric
  [[232, 218, 186], 0.8, 0], // 10 cream panels
  [[74, 112, 36], 0.6, 0], // 11 leaves
  [[112, 146, 54], 0.6, 0], // 12 lighter leaves
  [[222, 98, 28], 0.38, 0, 'shellOrange'], [[44, 78, 130], 0.38, 0, 'shellBlue'], [[96, 124, 52], 0.38, 0, 'shellGreen'],
  [[18, 18, 19], 0.55, 0, 'black'], [[232, 230, 224], 0.6, 0, 'paper'], [[150, 152, 156], 0.4, 0.7, 'grey'], [[178, 92, 58], 0.85, 0, 'terracotta'], [[176, 138, 92], 0.9, 0, 'card'],
  [[128, 28, 30], 0.6, 0, 'book1'], [[28, 58, 108], 0.6, 0, 'book2'], [[38, 88, 60], 0.6, 0, 'book3'], [[208, 160, 52], 0.6, 0, 'book4'], [[62, 52, 74], 0.6, 0, 'book5'], [[74, 104, 60], 0.8, 0, 'fabricGreen'],
  [[136, 12, 16], 0.12, 0, 'paintRed'], [[20, 46, 104], 0.12, 0, 'paintBlue'], [[128, 132, 138], 0.16, 0.5, 'paintGrey'], [[226, 226, 224], 0.12, 0, 'paintWhite'], [[14, 15, 17], 0.1, 0, 'paintBlack'],
  [[9, 11, 13], 0.03, 0, 'glass'], [[20, 44, 26], 0.06, 0, 'glassGreen'], [[58, 28, 10], 0.06, 0, 'glassBrown'], [[214, 220, 226], 0.05, 0.5, 'lens'], [[150, 10, 12], 0.08, 0, 'tail'],
  [[186, 112, 48], 0.6, 0, 'crust'], [[52, 28, 16], 0.35, 0, 'chocolate'], [[178, 40, 22], 0.45, 0, 'tomato'], [[232, 186, 84], 0.5, 0, 'cheese'], [[96, 142, 48], 0.6, 0, 'salad'], [[34, 30, 28], 0.35, 0, 'olive'], [[255, 96, 20], 0.5, 0, 'ember'],
  // the trims, see trim.js
  [[178, 174, 164], 0.8, 0, 'coping'], [[196, 191, 178], 0.75, 0, 'nosing'], [[150, 146, 137], 0.85, 0, 'kerb'], [[104, 101, 96], 0.8, 0, 'plinth'], [[190, 187, 178], 0.75, 0, 'shaft'], [[206, 199, 186], 0.45, 0, 'skirting'], [[228, 224, 214], 0.6, 0, 'cornice'],
  [[186, 188, 188], 0.38, 0.55, 'aluminium'], [[46, 38, 31], 0.72, 0.2, 'bronze'], [[92, 96, 98], 0.06, 0.88, 'glazing'], [[140, 134, 121], 0.16, 0.15, 'blind'], [[30, 27, 24], 0.14, 0.2, 'spandrel'], [[74, 52, 38], 0.5, 0, 'doorway'], [[36, 40, 47], 0.6, 0, 'slate'], [[226, 223, 214], 0.5, 0, 'joinery'], [[142, 139, 130], 0.75, 0, 'panel'], [[82, 74, 50], 0.95, 0, 'soil'], [[84, 100, 34], 0.8, 0, 'weed'], [[112, 122, 48], 0.8, 0, 'weed2'], [[150, 138, 84], 0.8, 0, 'straw'],
];
const WHITE = 0, DARK = 1, CONCRETE = 2, STEEL = 3, CASING = 4, RIM = 5, RUBBER = 6, RED = 7;
export const COLORS = { white: WHITE, steel: STEEL, black: RUBBER, red: RED, dark: DARK, oak: 8, blue: 9, cream: 10, leaf: 11, leaf2: 12 };

// Panes of the drawn fronts (see textures.js): [left, top, width, height] in shares of the tile, colour of the
// frame, its width and how far it stands out, and how far the sill does (all in game units).
const row = [[0.05, 0.27], [0.36, 0.1], [0.54, 0.27], [0.85, 0.1]].map(([x, w]) => [x, 0.24, w, 0.4]);
const WINDOWS = {
  rez1_facade: { panes: row, color: WHITE, frame: 2, out: 3, sill: 6 },
  rez1_end: { panes: [[0.47, 0.24, 0.06, 0.36]], color: WHITE, frame: 2, out: 3, sill: 6 },
  rez2_win: { panes: [[0, 0.16, 0.5, 0.56], [0.5, 0.16, 0.5, 0.56]], color: DARK, frame: 3, out: 3.5, sill: 5 },
  rez2_bay: { panes: [[0, 0.16, 1, 0.56]], color: DARK, frame: 3, out: 3.5, sill: 5 },
  rez2_side: { panes: [[0.16, 0.16, 0.68, 0.56]], color: DARK, frame: 3, out: 3.5, sill: 5 },
  facade: { panes: [0, 1, 2, 3].map((i) => [i / 4, 0.01, 0.25, 0.42]), color: DARK, frame: 2.5, out: 3, sill: 7 },
  vitres_nord: { panes: [0, 1, 2, 3].map((i) => [i / 4, 0.23, 0.25, 0.47]), color: DARK, frame: 2, out: 2.5, sill: 3 },
};
const DOORS = new Set(['c1a1_dr1b', 'c1a3firedr01', 'core_urban_090', 'poly_door']);

// Calls box(face, centre, half sizes along [across the face, up, outwards], axes, colour) and
// disc(face, centre, radius, thickness, axes, colour). blocked(a, b): whether something solid stands between two points.
// hinge: [x, y], for the leaf of a door that opens.
export function addDetails(map, fi, box, disc, blocked, hinge = null) {
  const { faceInts: I, faceFloats: F, verts } = map, o = fi * FACE_INTS, fo = fi * FACE_FLOATS;
  const n = [F[fo], F[fo + 1], F[fo + 2]];
  if (Math.abs(n[2]) > 0.1) return;
  const mt = map.textures[I[o + 2]], name = baseTextureName(mt.name);
  const win = WINDOWS[name], door = DOORS.has(name), wheel = name === 'car_wheel';
  if (!win && !door && !wheel) return;
  const pts = Array.from({ length: I[o + 1] }, (_, k) => [0, 1, 2].map((c) => verts[(I[o] + k) * 3 + c]));
  const across = [-n[1], n[0], 0], axes = [across, [0, 0, 1], n];
  const side = (p) => p[0] * across[0] + p[1] * across[1];
  const range = (f) => [Math.min(...pts.map(f)), Math.max(...pts.map(f))];
  const [a0, a1] = range(side), [z0, z1] = range((p) => p[2]), w = a1 - a0, h = z1 - z0;
  const out = pts[0][0] * n[0] + pts[0][1] * n[1];
  const at = (a, z, d) => [across[0] * a + n[0] * (out + d), across[1] * a + n[1] * (out + d), z];
  const bar = (x0, x1, y0, y1, depth, color) => {
    x0 = Math.max(x0, a0); x1 = Math.min(x1, a1); y0 = Math.max(y0, z0); y1 = Math.min(y1, z1);
    if (x1 - x0 > 0.3 && y1 - y0 > 0.3) box(fi, at((x0 + x1) / 2, (y0 + y1) / 2, depth / 2), [(x1 - x0) / 2, (y1 - y0) / 2, depth / 2], axes, color);
  };

  if (wheel) {
    if (pts.length < 6 || Math.abs(w - h) > 3) return;
    disc(fi, at((a0 + a1) / 2, (z0 + z1) / 2, 0), w * 0.548, 0.6, axes, RUBBER);
    disc(fi, at((a0 + a1) / 2, (z0 + z1) / 2, 0.6), w * 0.36, 0.7, axes, RIM);
    disc(fi, at((a0 + a1) / 2, (z0 + z1) / 2, 1.3), w * 0.1, 0.6, axes, RUBBER);
    return;
  }

  if (win) {
    // the texture runs along the face: s = across . su + s0, t = up . tv + t0, in texels
    const su = F[fo + 3] * across[0] + F[fo + 4] * across[1], tv = F[fo + 9];
    if (Math.abs(su) < 0.1 || Math.abs(tv) < 0.1) return;
    const base = at(0, 0, 0), s0 = F[fo + 3] * base[0] + F[fo + 4] * base[1] + F[fo + 6], t0 = F[fo + 7] * base[0] + F[fo + 8] * base[1] + F[fo + 10];
    const tiles = (lo, hi, k, off, size) => { const a = (lo * k + off) / size, b = (hi * k + off) / size; return [Math.floor(Math.min(a, b) + 1e-3), Math.ceil(Math.max(a, b) - 1e-3)]; };
    const [i0, i1] = tiles(a0, a1, su, s0, mt.width), [j0, j1] = tiles(z0, z1, tv, t0, mt.height);
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) for (const [x, y, pw, ph] of win.panes) {
      const [xa, xb] = [x, x + pw].map((v) => ((v + i) * mt.width - s0) / su).sort((p, q) => p - q);
      const [ya, yb] = [y, y + ph].map((v) => ((v + j) * mt.height - t0) / tv).sort((p, q) => p - q);
      if (Math.min(xb, a1) - Math.max(xa, a0) < 6 || ya < z0 - 1 || yb > z1 + 1) continue;
      const f = win.frame;
      bar(xa - f / 2, xb + f / 2, yb - f / 2, yb + f / 2, win.out, win.color);
      bar(xa - f / 2, xa + f / 2, ya, yb, win.out, win.color);
      bar(xb - f / 2, xb + f / 2, ya, yb, win.out, win.color);
      if (xb - xa > 45) bar((xa + xb) / 2 - f / 3, (xa + xb) / 2 + f / 3, ya, yb, win.out * 0.7, win.color);
      bar(xa - f, xb + f, ya - f, ya + f * 0.3, win.sill, win.color === DARK && name !== 'facade' ? DARK : CONCRETE);
    }
    return;
  }

  if (w < 30 || w > 100 || h < 85 || h > 130) return;
  const free = (a, d) => !blocked(at(a < 0 ? a0 + 3 : a1 - 3, z0 + 40, 4), at(a < 0 ? a0 - d : a1 + d, z0 + 40, 4));
  const leaf = !blocked(at((a0 + a1) / 2, z0 + 40, 2), at((a0 + a1) / 2, z0 + 40, -9)) || !blocked(at((a0 + a1) / 2, z0 + 40, -9), at((a0 + a1) / 2, z0 + 40, -11));
  const flat = [a0 - 2, a1 + 2].every((a) => !blocked(at(a, z0 + 40, 2), at(a, z0 + 40, -2))); // opened flat against a wall
  const hang = hinge ? (side(hinge) < (a0 + a1) / 2 ? 1 : -1) : free(1, 14) ? 1 : -1, x = hang > 0 ? a1 - 5 : a0 + 5; // handle on the free side
  bar(x - 1.1, x + 1.1, z0 + 35, z0 + 45, 0.5, STEEL);
  box(fi, at(x, z0 + 41, 1.4), [0.45, 0.45, 1.2], axes, STEEL);
  box(fi, at(x - hang * 2.2, z0 + 41, 2.4), [2.7, 0.5, 0.4], axes, STEEL);
  bar(a0 + 2, a1 - 2, z0 + 1, z0 + 9, 0.25, STEEL);
  if (hinge || leaf || flat) return;
  const c = 3.2; // casing, on the wall around the door
  for (const [xa, xb, ya, yb] of [[a0 - c, a0, z0, z1 + c], [a1, a1 + c, z0, z1 + c], [a0, a1, z1, z1 + c]]) {
    box(fi, at((xa + xb) / 2, (ya + yb) / 2, 0), [(xb - xa) / 2, (yb - ya) / 2, 1.4], axes, CASING);
  }
}

// The glass doors that stand open in the corridors: a sheet of glass each in the map, often two side by side. They get a frame
// of aluminium, and a bar to pull on each side one can reach.
const LEAF = { thick: [4, 6], wide: [40, 56], tall: [98, 114] }, ALUMINIUM = PALETTE.findIndex((c) => c[3] === 'aluminium');
export function glassLeaves(ents) {
  const fits = (v, [least, most]) => v > least && v < most;
  return ents.filter(({ mins, maxs, rendermode, visible, pivot }) => {
    const [x, y, tall] = mins.map((v, c) => maxs[c] - v);
    return visible && !pivot && rendermode === 2 && fits(Math.min(x, y), LEAF.thick) && fits(Math.max(x, y), LEAF.wide) && fits(tall, LEAF.tall);
  });
}
// box and blocked: as for addDetails. face(leaf): the one whose light it takes.
export function frameLeaves(ents, face, box, blocked) {
  const OUT = 0.2, leaves = glassLeaves(ents).map((ent) => {
    const { mins, maxs } = ent, thin = maxs[0] - mins[0] < maxs[1] - mins[1] ? 0 : 1, long = 1 - thin, mid = mins.map((v, c) => (v + maxs[c]) / 2), half = (maxs[thin] - mins[thin]) / 2, w = (maxs[long] - mins[long]) / 2;
    const place = (along, off, z) => { const p = [0, 0, mins[2] + z]; p[thin] = mid[thin] + off; p[long] = mid[long] + along; return p; };
    return { ent, thin, long, mid, half, w, h: (maxs[2] - mins[2]) / 2, place, ends: [place(-w, 0, 0), place(w, 0, 0)] };
  });
  // both sides of a passage hang from it by the ends that are nearest to each other: the two that are the nearest of one another
  const gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), apart = (l, o) => Math.min(...l.ends.flatMap((a) => o.ends.map((b) => gap(a, b))));
  for (const l of leaves) { l.others = leaves.filter((o) => gap(o.mid, l.mid) > 60); l.nearest = Math.min(...l.others.map((o) => apart(l, o))); }
  for (const { ent, thin, long, mid, half, w, h, place, ends, others } of leaves) {
    const facing = others.filter((o) => apart(o, { ends }) < o.nearest + 8), [low, high] = ends.map((a) => Math.min(...facing.flatMap((o) => o.ends.map((b) => gap(a, b)))));
    const beside = (end) => [-1, 1].some((s) => blocked(place(end * (w + 0.1), s * (half + 4), 44), place(end * (w + 2), s * (half + 4), 44))); // the wall they open against
    const opens = Math.abs(low - high) > 0.5 ? Math.sign(high - low) : beside(1) ? -1 : 1, fi = face(ent);
    for (const s of [1, -1]) {
      const n = thin ? [0, s, 0] : [s, 0, 0], across = [-n[1], n[0], 0], axes = [across, [0, 0, 1], n];
      const bar = (a0, a1, z0, z1, d0, d1, color) => box(fi, [0, 1, 2].map((c) => (c === 2 ? ent.mins[2] + (z0 + z1) / 2 : mid[c] + across[c] * (a0 + a1) / 2 + n[c] * (d0 + d1) / 2)), [(a1 - a0) / 2, (z1 - z0) / 2, (d1 - d0) / 2], axes, color);
      for (const [a0, a1, z0, z1] of [[-w, 4 - w, 0, 2 * h], [w - 4, w, 0, 2 * h], [4 - w, w - 4, 0, 9], [4 - w, w - 4, 2 * h - 4.5, 2 * h]]) bar(a0, a1, z0, z1, 0, half + OUT, ALUMINIUM);
      const free = opens * across[long], a = free * (w - 2), edge = free * (w + 0.1);
      bar(edge - 0.2, edge + 0.2, 1, 2 * h - 1, 0, half - 1.6, RUBBER); // the seal, along the edge that closes
      if (blocked(place(0, s * (half + 0.1), 44), place(0, s * (half + 5), 44))) continue; // against the next one, or a wall
      for (const z of [33, 53]) bar(a - 0.45, a + 0.45, z - 0.45, z + 0.45, half + OUT, half + 2.6, STEEL);
      bar(a - 0.7, a + 0.7, 31, 55, half + 2.2, half + 3.4, STEEL);
    }
  }
}
