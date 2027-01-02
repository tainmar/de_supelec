// A glass of the « Trophée Ricard », and how what is in it lies. Units are inches.
export const GLASS = { high: 5.4, wide: 1.7, narrow: 1.35, thick: 0.45 }; // a large one: it must be seen on a phone
// What a glass holds lies level whatever the glass does. side, up: the vertical as the glass sees it, across and along it. What is
// under the height `to` of that vertical, slice by slice.
const SLICES = 14;
export const { high: H, wide: R1, narrow: R0, thick: FOOT } = GLASS, wall = (y) => R0 + (R1 - R0) * (y / H);
function under(side, up, to) {
  let sum = 0;
  for (let i = 0; i < SLICES; i++) {
    const y = FOOT + (H - FOOT) * (i + 0.5) / SLICES, r = wall(y) - 0.06, d = side < 1e-4 ? (up * y < to ? r : -r) : (to - up * y) / side;
    sum += d <= -r ? 0 : d >= r ? Math.PI * r * r : r * r * (Math.PI - Math.acos(d / r)) + d * Math.sqrt(r * r - d * d);
  }
  return sum;
}
const ALL = under(0, 1, H * 0.86); // served
// How high the surface is along the vertical, with that share of a full glass in it.
export function surface(side, up, left) {
  let low = -R1 * side + Math.min(0, up * H) - 0.1, top = R1 * side + Math.max(0, up * H) + 0.1;
  for (let i = 0; i < 16; i++) { const c = (low + top) / 2; if (under(side, up, c) < left * ALL) low = c; else top = c; }
  return (low + top) / 2;
}
// How far a glass is tilted (rad) for what is left in it to come to its edge, and no further.
const TILTS = Array.from({ length: 33 }, (_, i) => {
  let low = 0, top = 1.75;
  for (let n = 0; n < 14; n++) { const a = (low + top) / 2; if (under(Math.sin(a), Math.cos(a), Math.cos(a) * H - Math.sin(a) * R1) > i / 32 * ALL) low = a; else top = a; }
  return low;
});
export function tiltFor(left) { const k = Math.min(31.999, Math.max(0, left * 32)), i = Math.floor(k); return TILTS[i] + (TILTS[i + 1] - TILTS[i]) * (k - i); }
