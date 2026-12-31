// What the people of the campus wear, so that two of them with the same body are not the same person: a colour for what is
// above the belt, one for what is below, one for their hair, and a build. tools/characters/regions.mjs says where each is in
// the picture of a character, and how light. All of it comes from their number: everybody sees them in the same clothes.
import * as THREE from '/vendor/three.module.js';

// Written several times: more of them. The wardrobe of a campus around 2010.
const TOPS = ['#27324a', '#27324a', '#1f2022', '#1f2022', '#3d4045', '#8b8d90', '#8b8d90', '#c9c9c3', '#c9c9c3', '#8fabc9', '#5f1f2b', '#a2322f', '#2f4a38', '#6b6a4a', '#b9a888', '#b98a33',
  '#2b5a66', '#56406f', '#c48a98', '#54402f', '#2b4c96', '#7fa897', '#b0603a'];
const SOBER = TOPS.filter((c) => !['#a2322f', '#56406f', '#c48a98', '#2b4c96', '#b0603a', '#b98a33'].includes(c)); // teachers
const BOTTOMS = ['#2a3444', '#2a3444', '#2a3444', '#4a6078', '#4a6078', '#8197ad', '#222327', '#222327', '#55575b', '#a08f70', '#4d4136', '#55553f'];
const HAIR = ['#17130f', '#2c1d14', '#2c1d14', '#4a3020', '#4a3020', '#6a4426', '#6a4426', '#8c6a42', '#a98b5c', '#5a3222'];
const GREY = ['#2c1d14', '#4a3020', '#6e6a64', '#8f8b85', '#aeaba5']; // teachers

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
  const teacher = name.startsWith('prof'), lists = [teacher ? SOBER : TOPS, BOTTOMS, teacher ? GREY : HAIR], most = [6, 6, 5], least = [0, 0, teacher && was[2] > 0.1 ? 0.5 : 0], asItIs = [0.15, 0.2, 0.25];
  const colours = lists.map((list, k) => (was[k] && lot(id, k) >= asItIs[k] ? among(list, lot(id, 10 + k), was[k], least[k], most[k]) : null));
  if (copy !== undefined && was[0]) colours[0] = topOf(copy, name, lists[0], was[0]);
  return colours;
}

// How tall and how broad they are, compared with the body they have.
export const build = (id) => ({ tall: 0.95 + 0.1 * lot(id, 20), broad: 0.95 + 0.11 * lot(id, 21) });
