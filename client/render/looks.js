// What the people of the campus wear, so that two of them with the same body are not the same person: a colour for what is
// above the belt, one for what is below, one for their hair, and a build. tools/characters/regions.mjs says where each is in
// the picture of a character, and how light. All of it comes from their number: everybody sees them in the same clothes.
import * as THREE from '/vendor/three.module.js';

// Written several times: more of them. The wardrobe of a campus around 2010.
const TOPS = ['#27324a', '#27324a', '#1f2022', '#1f2022', '#3d4045', '#8b8d90', '#8b8d90', '#c9c9c3', '#c9c9c3', '#8fabc9', '#5f1f2b', '#a2322f', '#2f4a38', '#6b6a4a', '#b9a888', '#b98a33',
  '#2b5a66', '#56406f', '#c48a98', '#54402f', '#2b4c96', '#7fa897', '#b0603a'];
const SOBER = TOPS.filter((c) => !['#a2322f', '#56406f', '#c48a98', '#2b4c96', '#b0603a', '#b98a33'].includes(c)); // teachers
const BOTTOMS = ['#2a3444', '#2a3444', '#2a3444', '#4a6078', '#4a6078', '#8197ad', '#222327', '#222327', '#55575b', '#a08f70', '#4d4136', '#55553f'];
// Denim is blue, grey or black whoever wears it.
const DENIM = ['#27324a', '#3d5570', '#8197ad', '#8fabc9', '#1f2022', '#3d4045', '#8b8d90'], IN_DENIM = new Set(['etudiant2']);
// Browns with little red in them: the evening sun adds its own, and curls turned burgundy.
const HAIR = ['#17130f', '#2a1f16', '#2a1f16', '#443222', '#443222', '#614930', '#614930', '#8a6d48', '#a98b5c', '#503a28'];
const GREY = ['#2a1f16', '#443222', '#6e6a64', '#8f8b85', '#aeaba5']; // teachers

// Where the sheet is wrong, or says nothing: parts of the picture, [left, top, right, bottom] from 0 to 1, and how much of what
// is there is worn above the belt, below, or is hair. The last ones win. dark: only what is black there.
const NOTHING = [0, 0, 0], ABOVE = [1, 0, 0];
export const PLACES = {
  // the ribbon at her waist
  eleve15: [[0.215, 0.815, 0.45, 1], [0.195, 0.49, 0.24, 0.815], [0.415, 0, 0.48, 0.3], [0.196, 0, 0.25, 0.3]].map((at) => ({ at, is: ABOVE })),
  // boots, which were dyed with the trousers, and under a jacket a black shirt that was too
  eleve16: [[0, 0.885, 0.175, 1], [0.49, 0.885, 0.667, 1], [0.23, 0, 0.435, 0.077], [0.225, 0.74, 0.44, 0.818]].map((at) => ({ at, is: NOTHING })),
  eleve17: [{ at: [0, 0.875, 0.667, 1], is: NOTHING }, { at: [0.1, 0.07, 0.185, 0.17], is: NOTHING }, { at: [0.475, 0.07, 0.56, 0.17], is: NOTHING }],
  eleve19: [{ at: [0, 0.84, 0.2, 1], is: NOTHING }, { at: [0.47, 0.84, 0.667, 1], is: NOTHING }],
  // the bottom of a cardigan, and the top of her shoes
  prof9: [{ at: [0.235, 0, 0.43, 0.18], is: ABOVE }, { at: [0.225, 0.64, 0.467, 0.93], is: ABOVE }, { at: [0.11, 0, 0.17, 0.15], is: NOTHING }, { at: [0.495, 0, 0.555, 0.15], is: NOTHING }],
  // a hat and hair in the clothes of a kitchen
  cuisine: [{ at: [0, 0, 1, 1], is: NOTHING }, { at: [0.667, 0, 1, 0.088], is: ABOVE }, { at: [0.93, 0.34, 1, 0.52], is: ABOVE }, { at: [0.667, 0.088, 1, 0.28], is: [0, 0, 1], dark: true }],
};
// What PLACES says of a point of the picture, null where the sheet is right. The shader of evening.js does the same.
export const placed = (name, u, v) => PLACES[name]?.findLast(({ at }) => u > at[0] && v > at[1] && u < at[2] && v < at[3])?.is ?? null;

// What is white under a dark garment is another one, and keeps its colour: a T-shirt, a blouse, a lining. It is told by how many
// times lighter than the garment it is, and by how light: the shine of black leather is neither.
export const PALE = { times: [3.5, 5.5], light: [0.12, 0.22] };
const step = ([a, b], x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const another = (light, was) => step(PALE.times, light / (was + 0.006)) * step(PALE.light, light);

// The cooks have one body: each has a hat or hair of her own, or they would be twins. How light both are in the picture.
export const COOK = { name: 'cuisine', was: [0.618, 0, 0.0048], now: [[null, null, null], ['#8fabc9', null, '#443222'], ['#7fa897', null, null]] };

// A number from 0 to 1 for each thing to choose
function lot(id, n) {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(n + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

const lightOf = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
// The colour of a cloth is multiplied by what is light and dark in the picture: black cannot become white, it would show its
// grain, nor dark hair blond. least, most: how many times lighter
const within = (colours, was, least, most) => colours.map((c) => new THREE.Color(c)).filter((c) => lightOf(c) <= was * most + 0.015 && lightOf(c) >= was * least);
function among(colours, r, was, least, most) {
  const can = within(colours, was, least, most);
  return can[Math.floor(r * can.length)] ?? null;
}

// How much of the light and dark of the picture is left on a cloth of another colour: all of it on a darker one, less on a
// lighter one. The shine of black leather would make blots on a pink jacket.
export const softness = (was, colour) => Math.max(0.4, Math.min(1, (was / lightOf(colour)) ** 0.4));

// The tops of those who have the same body, in the order of their numbers: the first one keeps that of the picture, and each
// of the others is told from those before, as long as there are colours for it. From afar, it is all one sees of them.
const TOLD = 0.2, far = (a, b) => Math.hypot(...['r', 'g', 'b'].map((k) => Math.sqrt(a[k]) - Math.sqrt(b[k]))); // as the eye sees it
function topOf(copy, name, list, was) {
  const seed = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7), can = within(list, was, 0, 6), taken = [];
  for (let i = 1; i <= copy; i++) {
    const apart = can.map((c) => [c, Math.min(1, ...taken.map((t) => far(t, c)))]), told = apart.filter(([, d]) => d > TOLD);
    taken.push(told.length ? told[Math.floor(lot(seed + i, 30) * told.length)][0] : apart.reduce((best, a) => (a[1] > best[1] ? a : best), [null, -1])[0]);
  }
  return taken.at(-1) ?? null;
}

// name: whose body. was: how light their top, bottom and hair are in the picture, 0 when there is none. copy: how many people
// of the campus have that body before them; nothing for a visitor.
// The three colours, null for what stays as it is. Grey hair stays grey: dyed black, the temples would show.
export function outfit(id, name, was, copy) {
  if (name === COOK.name) return COOK.now[(copy ?? 0) % COOK.now.length].map((c) => c && new THREE.Color(c));
  const teacher = name.startsWith('prof'), lists = [IN_DENIM.has(name) ? DENIM : teacher ? SOBER : TOPS, BOTTOMS, teacher ? GREY : HAIR], most = [6, 6, 5], least = [0, 0, teacher && was[2] > 0.1 ? 0.5 : 0], asItIs = [0.15, 0.2, 0.25];
  const colours = lists.map((list, k) => (was[k] && lot(id, k) >= asItIs[k] ? among(list, lot(id, 10 + k), was[k], least[k], most[k]) : null));
  if (copy !== undefined && was[0]) colours[0] = topOf(copy, name, lists[0], was[0]);
  return colours;
}

// How tall and how broad they are, compared with the body they have.
export const build = (id) => ({ tall: 0.95 + 0.1 * lot(id, 20), broad: 0.95 + 0.11 * lot(id, 21) });
