import { TAU } from './shape.js';
import { C, RIM, RUBBER } from './colors.js';

// A hatchback of the 2000s: the body is a skin stretched over cross sections, from the front bumper to the boot.
function car(m, r, look = 'paintGrey') {
  const L = 79, W = 33;
  const lerp = (list, x) => { let i = 0; while (i < list.length - 2 && x > list[i + 1][0]) i++; const [a, p] = list[i], [b, q] = list[i + 1], t = Math.max(0, Math.min(1, (x - a) / (b - a))), s = t * t * (3 - 2 * t); return p + (q - p) * s; };
  const top = [[-L, 26], [-L + 3, 34], [-62, 38.5], [-46, 39.5], [22, 37], [44, 34.5], [66, 29.5], [L - 4, 23], [L, 17]];
  const low = [[-L, 14], [-L + 8, 8.5], [L - 10, 7.5], [L, 11]];
  const wide = [[-L, 24], [-L + 4, 29], [-60, 32], [-20, W], [30, W], [60, 31.5], [L - 6, 27.5], [L, 21]];
  const wheel = [-47, 49], R = 12.6;
  // half cross section: v from 0 (bottom) to 1 (middle of the top)
  const body = (side) => (u, v) => {
    const x = -L + 2 * L * u, z0 = lerp(low, x), z1 = lerp(top, x), w = lerp(wide, x), h = z1 - z0;
    let y, z;
    if (v < 0.62) { const t = v / 0.62; z = z0 + h * 0.86 * t; y = w * (0.9 + 0.1 * Math.sin(Math.min(1, t * 1.45) * Math.PI / 2) - 0.05 * Math.max(0, t - 0.6) - 0.09 * (1 - t) ** 6); y += 0.35 * Math.exp(-(((t - 0.72) * 22) ** 2)); }
    else { const t = (v - 0.62) / 0.38, a = Math.min(1, t * 1.9); z = z0 + h * (0.86 + 0.14 * Math.sin(a * Math.PI / 2)); y = w * 0.98 * (1 - t) * (1 - 0.06 * Math.sin(a * Math.PI)); z += 0.8 * t * Math.sin(u * Math.PI); }
    // the wings swell around the wheels, and open over them
    for (const c of wheel) { const d = Math.hypot(x - c, z - R); if (v < 0.62) y += 0.9 * Math.exp(-(((d - R - 3) / 3.5) ** 2)); }
    return [x, side * y, z];
  };
  const skin = (at, nu, nv, side, opt) => m.sheet(side > 0 ? (u, v) => at(1 - u, v) : at, nu, nv, opt);
  m.use(C[look]);
  for (const s of [-1, 1]) skin(body(s), 84, 22, s);
  for (const e of [0, 1]) m.sheet((u, v) => { const q = body(1)(e, v), y = q[1] * (1 - 2 * u) * (e ? -1 : 1); return [q[0] + (e ? 1 : -1) * 1.5 * (1 - (2 * u - 1) ** 2) * Math.sin(v * 3), -y * (e ? 1 : 1) * (e ? -1 : 1) * (e ? 1 : -1), q[2]]; }, 8, 14, { both: true });
  // glasshouse: painted roof on pillars, glass all around
  const roofZ = [[-66, 40], [-52, 53], [-34, 57.5], [-8, 58.5], [8, 56.5], [40, 37]], roofW = [[-66, 26], [-40, 25.5], [6, 25], [40, 27]];
  const cabin = (side, out) => (u, v) => { const x = -66 + 106 * u, zt = lerp(roofZ, x), zb = lerp(top, x) - 1.5, h = Math.max(0.2, zt - zb), t = v, base = lerp(wide, x) * 0.95, tw = lerp(roofW, x) * 0.92; const a = Math.min(1, t / 0.68), b = Math.max(0, (t - 0.68) / 0.32); return [x, side * ((base + (tw - base) * a * Math.min(1, h / 14)) * (1 - b ** 1.6) + out * (1 - b)), zb + h * (0.93 * a ** 0.92 + 0.07 * Math.sin(b * Math.PI / 2)) + out * b]; };
  m.use(C.glass);
  for (const s of [-1, 1]) skin(cabin(s, 0), 44, 14, s);
  m.use(C[look]);
  const panel = (s, u0, u1, v0, v1, nu = 10, nv = 6) => skin((u, v) => cabin(s, 0.35)(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v), nu, nv, s);
  for (const s of [-1, 1]) {
    panel(s, 0.17, 0.71, 0.63, 1, 30, 8); // roof
    skin((u, v) => { const at_ = cabin(s, 0.4), a = 0.7 + u * 0.035 + v * 0; return at_(a + (0.955 - a) * (1 - v) * 0.96, 0.66 * v + 0.02); }, 2, 14, s); // windscreen pillar
    skin((u, v) => cabin(s, 0.4)(0.045 + u * 0.1 + v * 0.1, 0.68 * v), 6, 10, s); // back pillar
    m.use(C.black); panel(s, 0.43, 0.455, 0, 0.66, 2, 8); m.use(C[look]);
  }
  // seams of the doors, sills, bumpers
  m.use(C.black);
  const line = (s, pts) => m.tube(pts.map(([u, v]) => { const p = body(s)(u, v); return [p[0], p[1] + s * 0.02, p[2]]; }), 0.16, 5, 0.5);
  for (const s of [-1, 1]) {
    for (const u of [0.33, 0.5, 0.7]) line(s, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.66].map((v) => [u + (u === 0.33 ? Math.max(0, 0.3 - v) * 0.2 : 0), v]));
    line(s, Array.from({ length: 14 }, (_, i) => [0.35 + i * 0.027, 0.09]));
    skin((u, v) => { const p = body(s)(0.27 + u * 0.47, v * 0.07); return [p[0], p[1] + s * 0.4, p[2] - 0.4]; }, 24, 2, s);
    m.block([-18, s > 0 ? W - 0.2 : -W - 0.7, 27.4], [-12, s > 0 ? W + 0.7 : -W + 0.2, 28.8], 0.4); m.block([8, s > 0 ? W - 0.2 : -W - 0.7, 27], [14, s > 0 ? W + 0.7 : -W + 0.2, 28.4], 0.4);
  }
  for (const s of [-1, 1]) { m.use(C[look]); m.block([27, s > 0 ? W - 1 : -W - 7, 37], [32, s > 0 ? W + 7 : -W + 1, 42], 2); }
  // wheels, in the dark of their arches
  for (const x of wheel) for (const s of [-1, 1]) {
    const w = lerp(wide, x), y = s * (w + 0.7);
    m.use(C.black); m.turn([x, y - s * 0.2, R + 0.6], s > 0 ? [[R + 2.4, -7], [R + 2.4, 0.35], [0, 0.35]] : [[0, -0.35], [R + 2.4, -0.35], [R + 2.4, 7]], 32, 1);
    m.use(RUBBER);
    const tyre = [[R - 4, 0.9], [R - 3.4, 1.5], [R - 1, 1.6], [R - 0.2, 1], [R, 0], [R, -6]];
    m.turn([x, y, R], s > 0 ? tyre.toReversed() : tyre.map(([a, b]) => [a, -b]), 32, 1);
    m.use(RIM);
    const dish = [[0, 1.1], [1.8, 1.1], [2.4, 0.7], [R - 5.4, 0.35], [R - 4.6, 1.2], [R - 3.9, 1.2]];
    m.turn([x, y, R], s > 0 ? dish.toReversed() : dish.map(([a, b]) => [a, -b]), 28, 1);
    m.use(C.black);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, d = 5.4; m.turn([x + Math.cos(a) * d, y + s * 0.62, R + Math.sin(a) * d], s > 0 ? [[1.5, -0.1], [1.35, 0.06], [0, 0.06]] : [[0, -0.06], [1.35, -0.06], [1.5, 0.1]], 10, 1); }
  }
  // lights, grille, plates, handles
  const patch = (e, y0, y1, v0, v1, color, out) => { m.use(color); m.sheet((u, v) => { const y = y0 + (y1 - y0) * u, q = body(1)(e > 0 ? 0.985 : 0.012, v0 + (v1 - v0) * v), w = q[1], k = Math.min(1, Math.abs(y) / w); return [q[0] + e * (out + 1.6 * (1 - k * k)) - e * 5.5 * k ** 6, y, q[2]]; }, 10, 6, { both: true }); };
  for (const s of [-1, 1]) { patch(1, s * 12, s * 24.5, 0.42, 0.62, C.lens, 0.3); patch(-1, s * 14, s * 24.5, 0.45, 0.62, C.tail, 0.6); }
  patch(1, -10.5, 10.5, 0.43, 0.56, C.black, 0.35); patch(1, -20, 20, 0.06, 0.24, C.black, 0.35);
  patch(1, -8, 8, 0.27, 0.38, C.paper, 0.9); patch(-1, -8, 8, 0.36, 0.46, C.paper, 1.0); patch(-1, -22, 22, 0.02, 0.14, C.black, 0.5);
}

export default {
  car: { name: 'Voiture', on: 'floor', afar: 1500, looks: ['paintWhite', 'paintRed', 'paintBlue', 'paintGrey', 'paintBlack'], draw: car },
};
