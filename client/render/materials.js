// Materials for the map's surfaces: redrawn campus materials (campus.js) and photo-scanned CC0 ones
// (ambientCG.com and polyhaven.com, CC0 1.0), mapped onto the map's original texture names.
// tint multiplies the albedo; lit holds what changes under the light computed by Blender, on the campus: that light is warmer and
// darker than the one of the matches, and the rooms are reflected in the floors (see inLight); size is the real-world size (game units, ~1 inch) covered by one repeat of the photo,
// so tiling is right whatever the original texture's declared size and aspect.
// bounce, from 0 to 1: how much of its colour the light it sends back keeps, when Blender computes it (1 unless told). Less for a
// vivid one that would dye a whole room: the eye gets used to it, a picture does not.

import * as THREE from '/vendor/three.module.js';
import { paper, pictureSentOnce } from './memory.js';
import { packed, fill } from './packed.js';
import { isCampus, drawCampus, N as DRAWN } from './campus.js';
import { MEANS } from './packed-list.js';

const PLINTH = { band: [-2, 5], bandColor: [0.72, 0.69, 0.62] }; // white skirting board of the panelled walls

// Raw concrete and pale ceilings reflect next to nothing: low and medium quality do not work it out (see SHINE in surface.js).
// The dark wood over the Janet theatre does, and lives by it.
export const MATTE = new Set(['Concrete034', 'slatCeiling', 'checkCeiling', 'tileCeiling', 'minerals']);

// What a material becomes on the campus (fine: its computed light, see fine.js) or in a match (none).
export const inLight = (photo, fine) => (fine && photo?.lit ? { ...photo, ...photo.lit } : photo);

export const PHOTO = {
  fifties_wall03: { id: 'plaster', size: 128, tint: [0.951, 0.92, 0.779], normal: 0.2 },
  generic99: { id: 'plaster', size: 128, tint: [0.921, 0.93, 0.836], normal: 0.2 },
  murblanc: { id: 'plaster', size: 128, tint: [0.97, 0.97, 0.855], normal: 0.2 },
  murrouge: { id: 'redPanel', size: 96, tint: [1, 1, 1], lit: { tint: [1.6, 2.9, 5] }, normal: 1, wear: 0.1, gloss: 1.1, ...PLINTH },
  murorange: { id: 'ochrePanel', size: 96, tint: [1, 1, 1], normal: 1, wear: 0.1, gloss: 1.1, ...PLINTH },
  murvert: { id: 'olivePanel', size: 96, tint: [1, 1, 1], normal: 1, wear: 0.1, gloss: 1.1, ...PLINTH },
  tnnl_crt1b: { id: 'stoneFloor', size: 190, tint: [1, 1, 1], lit: { tint: [0.9, 0.89, 0.87] }, normal: 0.35, wear: 0.1, gloss: 1.17, f0: 0.1 },
  c1a1_flr2c: { id: 'stoneFloor', size: 190, tint: [1, 1, 1], normal: 0.35, wear: 0.1, gloss: 1.17, f0: 0.1 },
  ikgrndte: { id: 'Tiles043', size: 128, tint: [0.9, 0.62, 0.45], normal: 1, lit: { gloss: 0.6 } }, // its polish goes by patches: where a window is reflected, they looked like stains
  core_urban_027: { id: 'slatCeiling', size: 80, tint: [1, 1, 1], normal: 0.8, wear: 0.08 },
  tk_fabricblu: { id: 'darkFloor', size: 192, tint: [1, 1, 1], normal: 0.4, wear: 0.2, f0: 0.07, lit: { gloss: 0.65, f0: 0.05 } },
  cstrike_fj2dock: { id: 'WoodFloor051', size: 85, tint: [0.9, 0.85, 0.8], normal: 1 },
  c1a4_silo2b: { id: 'Concrete034', size: 128, tint: [0.882, 0.927, 0.836], normal: 1 },
  cstrike_ca2st: { id: 'Concrete034', size: 128, tint: [0.931, 0.948, 0.817], normal: 1 },
  generic102b: { id: 'Concrete034', size: 128, tint: [0.764, 0.803, 0.722], normal: 1 },
  c1a0_labglu: { id: 'Concrete034', size: 128, tint: [0.862, 0.906, 0.817], normal: 1 },
  c3a2a_tnk1b: { id: 'plaster', size: 128, tint: [0.194, 0.22, 0.399], normal: 0.25 },
  generic015m: { id: 'Metal032', size: 64, tint: [0.8, 0.8, 0.8], normal: 1, metal: 0.9 },
  tnnl_flr1: { id: 'Concrete034', size: 128, tint: [1.23, 1.03, 0.684], normal: 1 }, // faceted block next to the stands
  metal_bord01: { id: 'metal_plate', size: 60, tint: [0.85, 0.85, 0.85], normal: 1, metal: 0.8 },
  core_urban_090: { id: 'woodPanel', size: 96, tint: [1, 1, 1], normal: 0.7, wear: 0.12 },
  c1a3_dr1: { id: 'corrugated_iron', size: 80, tint: [0.85, 0.87, 0.88], normal: 1 },
  c1a3_dr1a: { id: 'corrugated_iron', size: 80, tint: [0.85, 0.87, 0.88], normal: 1 },
  lab1_door01: { id: 'metal_plate', size: 60, tint: [0.75, 0.8, 0.85], normal: 1, metal: 0.6 },
  c1a3firedr01: { id: 'woodPanel', size: 96, tint: [1.15, 1.1, 1.05], normal: 0.7, wear: 0.12 },
  c1a1_dr1b: { id: 'woodPanel', size: 96, tint: [1, 1, 1], normal: 0.7, wear: 0.12 },
  tk_fabric: { id: 'Concrete034', size: 128, tint: [0.98, 0.886, 0.646], normal: 1 },
};

// Storeys of the building: floors at 17 and 237. "band" repaints a strip of wall, in units above the floor.
export const FLOOR_Z = 17, STOREY = 220;
Object.assign(PHOTO.c3a2a_tnk1b, { band: [35, 42], bandColor: [0.5, 0.47, 0.38] }); // pale handrail of the blue walls

// Colours of the real gym: green floor, pale walls, ochre goal panels and gallery fronts.
const gallery = { band: [140, STOREY], bandColor: [0.6, 0.33, 0.035] };
Object.assign(PHOTO, {
  gym_side: { id: 'plaster', size: 128, tint: [0.951, 0.86, 0.703], normal: 0.2, ...gallery },
  gym_end: { id: 'woodPanel', size: 96, tint: [1.05, 1, 1], normal: 0.7, ...gallery },
  gym_ochre: { id: 'plaster', size: 128, tint: [0.921, 0.52, 0.0522], normal: 0.2 },
  gym_floor: { id: 'sportsFloor', size: 160, tint: [1, 1, 1], normal: 0.5, wear: 0.15, gloss: 1.08, f0: 0.06 },
});

// Library, the hall before it and the Janet lecture theatre.
Object.assign(PHOTO, {
  inox: { id: 'Metal032', size: 64, tint: [1, 1, 1], lit: { tint: [1.5, 1.5, 1.5] }, normal: 0.4, metal: 0.65, gloss: 0.95, wear: 0.12 },
  lab_floor: { id: 'darkFloor', size: 192, tint: [0.82, 1, 1.3], normal: 0.4, wear: 0.25, gloss: 1.1, f0: 0.08 }, // lab « La fosse »: blue-black lino, polished by the steps
  lab_beam: { id: 'paleWood', size: 110, tint: [0.92, 0.46, 0.16], normal: 0.4, wear: 0.2, bounce: 0.3 }, // glued timber
  lab_green: { id: 'plaster', size: 128, tint: [0.03, 0.42, 0.17], normal: 0.2 },
  poly_ceiling: { id: 'paleWood', size: 150, tint: [0.98, 0.56, 0.26], normal: 0.4, wear: 0.15, bounce: 0.3 }, // « La poly »: panels between the beams
  poly_band: { id: 'paint', size: 90, tint: [0.42, 0.085, 0.045], normal: 0.5, wear: 0.08 },
  poly_grey: { id: 'paint', size: 90, tint: [0.22, 0.23, 0.25], normal: 0.5, wear: 0.06, gloss: 1.2 },
  bib_panel: { id: 'creamPanel', size: 96, tint: [1, 1, 1], normal: 1, ...PLINTH },
  bib_yellow: { id: 'plaster', size: 128, tint: [0.951, 0.72, 0.152], normal: 0.2 },
  bib_table: { id: 'plaster', size: 128, tint: [0.951, 0.9, 0.703], normal: 0.05, wear: 0.12 },
  bib_wood: { id: 'paleWood', size: 64, tint: [1.0, 0.86, 0.68], normal: 0.4, wear: 0.12 },
  muscu_mat: { id: 'plaster', size: 40, tint: [0.075, 0.078, 0.085], normal: 0.6, wear: 0.05, gloss: 0.5 },
  bib_frame: { id: 'woodPanel', size: 96, tint: [0.72, 0.62, 0.55], normal: 0.3 },
  janet_wood: { id: 'paleWood', size: 128, tint: [1, 1, 1], normal: 0.7 },
  janet_stage: { id: 'WoodFloor051', size: 85, tint: [1.35, 1.2, 0.95], normal: 0.6, wear: 0.12 },
  janet_beam: { id: 'WoodFloor051', size: 85, tint: [0.42, 0.3, 0.22], normal: 1 },
  grass: { id: 'lawn', size: 110, tint: [1.12, 1.12, 1.05], normal: 0.9, gloss: 0.15, soil: 'undergrowth' },
});

// Looks given to parts of the school only: see interior.js.
Object.assign(PHOTO, {
  hall_ceiling: { id: 'checkCeiling', size: 144, tint: [1, 1, 1], normal: 0.4, wear: 0.06, lit: { tint: [1.75, 2.22, 3.2] } }, // as hall_tiles below, in low quality
  corridor_ceiling: { id: 'tileCeiling', size: 96, tint: [1, 1, 1], normal: 0.6, wear: 0.05 },
  bench_green: { id: 'plaster', size: 90, tint: [0.42, 0.68, 0.03], normal: 0.1, wear: 0.1, gloss: 1.9 },
  planter: { id: 'Concrete034', size: 70, tint: [0.42, 0.33, 0.28], normal: 1 },
  janet_slats: { id: 'slatWood', size: 72, tint: [1, 1, 1], normal: 1, wear: 0.1 },
});

// The fronts of the campus and the south hall: see area.js and interior.js. Their pictures are made by tools/textures/build.mjs.
// runs: { rain: how much of it runs down, joints: [width of the panels, where one starts, height of the storeys, of one of them] }
Object.assign(PHOTO, {
  forecourt: { id: 'redconcrete', size: 170, tint: [0.84, 0.88, 0.92], normal: 1, wear: 0.32, gloss: 0.8 },
  precast: { id: 'precast', size: 126, tint: [0.7, 0.72, 0.74], normal: 1, wear: 0.2, runs: { rain: 1, joints: [116, 107, 0, 0] } },
  post: { id: 'precast', size: 126, tint: [0.7, 0.72, 0.74], normal: 1, wear: 0.2 },
  soffit: { id: 'precast', size: 126, tint: [0.86, 0.85, 0.82], normal: 1, wear: 0.12 },
  step: { id: 'precast', size: 90, tint: [0.66, 0.65, 0.63], normal: 1.4, wear: 0.4 },
  render1: { id: 'precast', size: 150, tint: [1.12, 1.09, 0.98], normal: 1.4, wear: 0.3, runs: { rain: 1, joints: [0, 0, 120, 180] } },
  cladding: { id: 'precast', size: 150, tint: [1.14, 1.12, 1.06], normal: 0.8, wear: 0.15, runs: { rain: 0.6, joints: [168, 0, 56.67, 182] } }, // « La poly »: white panels
  render2: { id: 'precast', size: 150, tint: [1.12, 1.09, 0.98], normal: 1.4, wear: 0.3, runs: { rain: 1, joints: [0, 0, 125, 185] } },
  infill: { id: 'paint', size: 90, tint: [0.045, 0.053, 0.072], normal: 0.6, wear: 0.2, gloss: 1.4 },
  hall_floor: { id: 'stonestrips', size: 190, tint: [1.12, 1.31, 1.56], normal: 0.8, wear: 0.1, gloss: 1.05, f0: 0.09 },
  hall_wall: { id: 'emulsion', size: 110, tint: [1, 1.02, 1.12], normal: 1, wear: 0.1, gloss: 0.5 },
  hall_tiles: { id: 'minerals', size: 144, tint: [1, 1, 1], normal: 0.9, wear: 0.06, lit: { tint: [1.9, 2.3, 3.1] } }, // white: the floor sends up little light, and a warm one
});
const FULL = new Set(['redconcrete', 'precast', 'stonestrips']); // drawn at their own size on phones too

// Painted walls and ceilings of the halls of residence.
Object.assign(PHOTO, {
  flat_wall: { id: 'paint', size: 90, tint: [0.88, 0.86, 0.8], normal: 0.5, wear: 0.012 },
  flat_ceiling: { id: 'paint', size: 90, tint: [0.93, 0.93, 0.91], normal: 0.4, wear: 0.01 },
});

// A soft footprint on a horizontal surface. It goes underneath the glass
// and is batched with the other contact shadows in this part of the map.
export function contactShadow() {
  const c = paper(64, 64), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(25, 12, 4, .94)');
  g.addColorStop(0.52, 'rgba(25, 12, 4, .65)');
  g.addColorStop(1, 'rgba(25, 12, 4, 0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c.canvas), transparent: true, depthWrite: false });
}

// Chalk on a lawn: it multiplies the light that the grass sends back, so a tree throws its shadow on both. The picture, black
// where there is none, is 18 units wide for a line of 7, and blurs into the grass from afar: no line is thinner than a pixel.
export function chalk(anisotropy = 8) {
  const W = 64, H = 512, canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = canvas.getContext('2d', { willReadFrequently: true }), image = c.createImageData(W, H);
  const wave = (y, ...parts) => parts.reduce((sum, [turns, at, high]) => sum + Math.sin((y / H * turns + at) * Math.PI * 2) * high, 0); // whole turns: it repeats
  let seed = 7;
  const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let y = 0; y < H; y++) {
    const middle = W / 2 + wave(y, [1, 0.1, 1.2], [3, 0.4, 0.8]), half = 12.5 + wave(y, [2, 0.3, 1.2], [7, 0.7, 0.8]), worn = 0.62 + wave(y, [1, 0.6, 0.14], [3, 0.15, 0.13], [5, 0.8, 0.1]);
    for (let x = 0; x < W; x++) {
      const edge = Math.min(1, Math.max(0, (half - Math.abs(x + 0.5 - middle)) / 3 + 0.5)), blade = r(), v = 255 * edge * Math.min(1, Math.max(0, worn + (blade - 0.5) * 0.9));
      image.data.set([v, v, v, 255], (y * W + x) * 4);
    }
  }
  c.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;
  return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(2.5, 2, 6.5), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor });
}

// What the objects use beside its plain colours.
const cloth = (tint) => ({ id: 'weave', size: 26, tint, normal: 1, wear: 0.12, f0: 0.03 });
export const FURNITURE = {
  ash: { id: 'paleWood', size: 46, tint: [0.62, 0.74, 0.92], normal: 0.22, wear: 0.04, gloss: 1.04 },
  oak: { id: 'paleWood', size: 60, tint: [0.92, 0.8, 0.62], normal: 0.35, wear: 0.05, gloss: 1.05 },
  beech: { id: 'paleWood', size: 84, tint: [1.3, 0.96, 0.15], normal: 0.35, wear: 0.1, gloss: 0.45, f0: 0.02 }, // the orange benches of the laboratories
  linen: cloth([0.92, 0.9, 0.86]), fabricBlue: cloth([0.075, 0.125, 0.26]), fabricRed: cloth([0.42, 0.05, 0.04]), fabricGreen: cloth([0.14, 0.24, 0.09]), fabricOchre: cloth([0.62, 0.34, 0.06]), fabricGrey: cloth([0.2, 0.2, 0.21]),
  rugRed: { ...cloth([0.36, 0.07, 0.05]), size: 40 }, rugBlue: { ...cloth([0.08, 0.13, 0.24]), size: 40 }, rugSand: { ...cloth([0.6, 0.48, 0.33]), size: 40 },
};

// Outdoors.
Object.assign(PHOTO, {
  asphalt: { id: 'asphalt', size: 210, tint: [1.0, 1.0, 1.02], normal: 1, gloss: 0.7, wear: 0.3 },
  path_dirt: { id: 'gravel', size: 110, tint: [0.95, 0.98, 1], normal: 1, gloss: 0.4, wear: 0.3 },
  roof_gravel: { id: 'gravel', size: 90, tint: [0.95, 1.05, 1.2], normal: 1 },
  bark: { id: 'bark', size: 60, tint: [1, 1, 1], normal: 1.2 },
});

// The campus of Rennes.
Object.assign(PHOTO, {
  ren_wall: { id: 'paint', size: 90, tint: [0.96, 0.95, 0.92], normal: 0.5, wear: 0.03 },
  ren_ceiling: { id: 'tileCeiling', size: 96, tint: [1, 1, 1], normal: 0.6, wear: 0.05 },
  ren_floor: { id: 'WoodFloor051', size: 85, tint: [0.95, 0.74, 0.58], normal: 0.6, wear: 0.12, lit: { tint: [1, 0.98, 0.86], bounce: 0.25 } },
  ren_lino: { id: 'darkFloor', size: 192, tint: [0.95, 1, 1.08], normal: 0.4, wear: 0.2, f0: 0.07, lit: { tint: [1.4, 1.48, 1.58], gloss: 0.65, f0: 0.05 } }, // of the classrooms
  ren_step: { id: 'Concrete034', size: 110, tint: [0.98, 0.97, 0.9], normal: 1, wear: 0.2 },
  ren_brown: { id: 'paint', size: 90, tint: [0.115, 0.085, 0.07], normal: 0.5, wear: 0.06, gloss: 1.2 },
  ren_gate: { id: 'paint', size: 90, tint: [0.04, 0.026, 0.02], normal: 0.5, wear: 0.06, gloss: 1.2 }, // the same brown in full sun, as on the photo of the entrance
});

// The campus by the lake.
Object.assign(PHOTO, {
  lino_brown: { id: 'darkFloor', size: 192, tint: [0.72, 0.43, 0.29], normal: 0.4, wear: 0.15, gloss: 1.2, f0: 0.1 },
  stone_beige: { id: 'darkFloor', size: 128, tint: [3.5, 2.75, 2.05], normal: 0.35, wear: 0.15, gloss: 1.2, f0: 0.1 }, // polished slabs
  panel_tan: { id: 'paint', size: 90, tint: [0.66, 0.46, 0.27], normal: 0.4, wear: 0.06 },
  brick_dark: { id: 'paint', size: 90, tint: [0.27, 0.075, 0.05], normal: 0.5, wear: 0.05 },
  paint_blue: { id: 'paint', size: 90, tint: [0.045, 0.1, 0.36], normal: 0.5, wear: 0.06 },
});

// Drawn textures that borrow the grain of a photo: its relief, and its light and dark.
const plastered = { id: 'plaster', size: 110, amount: 0.7 }, concrete = { id: 'Concrete034', size: 120, amount: 1 }, tarmac = { id: 'asphalt', size: 90, amount: 0.8 };
export const GRAIN = {
  track_red: tarmac, court_green: tarmac, court_tennis: tarmac, court_basket: tarmac, white_line: tarmac,
  kerb: concrete, facade: concrete, rez1_facade: concrete, rez1_end: concrete, red_concrete: { ...tarmac, amount: 0.6 }, acrotere: { ...plastered, amount: 0.35, wear: 0.07 },
  rez_white: { ...plastered, amount: 0.35, wear: 0.07 }, rez2_win: plastered, rez2_bay: plastered, rez2_side: plastered,
  sign_south: { id: 'precast', size: 126, amount: 0.6, wear: 0.2 },
  poly_floor: { ...concrete, amount: 0.35 }, poly_base: { ...concrete, amount: 0.3 },
  ren_white: { ...plastered, amount: 0.2, wear: 0.05 }, gravel_washed: { ...concrete, amount: 0.8 }, ren_pave: { ...concrete, amount: 0.7 }, ren_schist: { ...concrete, amount: 1 },
  sand: { id: 'gravel', size: 60, amount: 0.35 }, tk_fabric: concrete, carrelage: { ...concrete, amount: 0.4 },
};

// What a drawn texture becomes under the light computed by Blender, like lit above.
export const LIT = { ren_carpet: { tint: [1.3, 1.32, 1.25], bounce: 0.25, pattern: true } };

const cache = new Map();
export let maxSize = Infinity;

// Photos wider than this are scaled down before they reach the GPU. Call before the first photoMaterial().
export function limitTextureSize(px) { maxSize = px; }

// Photos are decoded away from the main thread, then handed to the GPU one per frame: nothing waits for them.
// Until then its average colour stands in, so that the campus has its colours from the first picture.
let pending = 0;
const ready = [];
export function photosLoaded() { return pending === 0; }
export function showNextPhoto(renderer) {
  const next = ready.shift();
  if (!next) return;
  const [t, image] = next;
  t.dispose(); // the stand-in has another size
  fill(t, image);
  pictureSentOnce(t, renderer);
  pending--;
  decodeNext();
}

// A photo decoded takes twenty times its file: only a few of them at once wait for their turn.
const AT_ONCE = 4, waiting = [];
let decoding = 0;
function decodeNext() {
  while (waiting.length && decoding + ready.length < AT_ONCE) {
    decoding++;
    waiting.shift()().finally(() => { decoding--; decodeNext(); });
  }
}

async function fetchPhoto(t, url, most) {
  const small = await packed(url, most);
  if (small) { ready.push([t, small]); return; }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const blob = await res.blob();
    waiting.push(() => decode(t, blob, most).catch((e) => { pending--; console.warn('photo unavailable', url, e); }));
    decodeNext();
  } catch (e) {
    pending--;
    console.warn('photo unavailable', e);
  }
}

async function decode(t, blob, most) {
  const how = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  let image = await createImageBitmap(blob, how);
  const k = most / Math.max(image.width, image.height);
  if (k < 1) {
    const { width, height } = image;
    image.close();
    image = await createImageBitmap(blob, { ...how, resizeWidth: Math.round(width * k), resizeHeight: Math.round(height * k), resizeQuality: 'high' });
  }
  ready.push([t, image]);
}

function blank(standIn, srgb, maxAniso) {
  pending++;
  const t = new THREE.Texture(new ImageData(Uint8ClampedArray.from(standIn), 1, 1));
  t.flipY = false; // already done while decoding
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = maxAniso;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function loadPhoto(url, srgb, maxAniso, standIn, most = maxSize) {
  const t = blank(standIn, srgb, maxAniso);
  fetchPhoto(t, url, most);
  return t;
}

// The woods all around, a picture as high as their panels. It goes on sideways only: repeated upwards too, the foot of the
// trees came back as a row of dots in the sky.
export function loadWoods(maxAniso) { // nothing until it has come, rather than a wall
  return Object.assign(loadPhoto('/client/assets/tex/treeline_color.webp', true, maxAniso, [0, 0, 0, 0], Infinity), { wrapT: THREE.ClampToEdgeWrapping });
}

// How high a point falls on the picture of its face, from how far down the map puts it. What repeats may start anywhere, the woods may not.
export const heightOn = (name, down) => (name === '{treeline' ? 1 : 0) - down;

// A square picture n wide, at half its size.
function half(data, n) {
  const out = new Uint8ClampedArray(data.length / 4), w = n * 4;
  for (let y = 0, o = 0; y < n; y += 2) for (let x = 0; x < w; x += 8) for (let k = 0; k < 4; k++, o++) {
    const i = y * w + x + k;
    out[o] = (data[i] + data[i + 4] + data[i + w] + data[i + w + 4]) / 4;
  }
  return out;
}

// Drawn by a worker, or here when the browser has none for modules.
const drawing = new Map(); // id -> its two textures
let worker = null;
function drawn({ id, color, relief }) {
  const m = drawing.get(id);
  if (!m) return;
  drawing.delete(id);
  for (let [t, data, n] of [[m.color, color, DRAWN], [m.relief, relief, DRAWN]]) {
    for (; n > maxSize; n /= 2) data = half(data, n);
    ready.push([t, new ImageData(data, n, n)]);
  }
}
function drawHere() {
  worker = false;
  for (const id of [...drawing.keys()]) drawn({ id, ...drawCampus(id) });
}
function loadDrawn(id, maxAniso) {
  const { color, relief } = MEANS[id], m = { color: blank([...color, 255], true, maxAniso), relief: blank([...relief, 255], false, maxAniso) };
  drawing.set(id, m);
  if (worker === null) {
    try {
      worker = new Worker(new URL('./campus-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => drawn(data);
      worker.onerror = drawHere;
    } catch { worker = false; }
  }
  if (worker) worker.postMessage(id); else drawHere();
  return m;
}

// color, and relief: normal map in red and green, roughness in blue.
export function photoMaterial(id, maxAniso = 8) {
  let m = cache.get(id);
  if (!m) {
    const photo = (kind, srgb) => loadPhoto(`/client/assets/tex/${id}_${kind}.webp`, srgb, maxAniso, [...MEANS[id][kind], 255], FULL.has(id) ? Infinity : maxSize);
    m = isCampus(id) ? loadDrawn(id, maxAniso) : { color: photo('color', true), relief: photo('relief', false) };
    cache.set(id, m);
  }
  return m;
}
