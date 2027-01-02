// Builds three.js meshes from the compiled map: textured, lightmapped and
// grouped per material. Brush entities get their own meshes (breakable glass can disappear).

import * as THREE from '/vendor/three.module.js';
import { Reflector } from '/vendor/jsm/objects/Reflector.js';
import { CafeView } from './cafeteria.js';
import { cafeSheet } from '../objects/cafe-print.js';
import { carSheets } from '../objects/car.js';
import { pcScreen } from '../objects/old-pc.js';
import { FACE_INTS, FACE_FLOATS, crown, isPane } from '/shared/mapdata.js';
import { generateTexture, isTransparentName, isLightName, isSky, baseTextureName, drawSupelecLogo, drawMural, LOGO_ASPECT } from './textures.js';
import { drawPizza } from './pizza-top.js';
import { Trees } from './trees.js';
import { bevels } from './bevel.js';
import { addDetails, frameLeaves, PALETTE, COLORS } from './details.js';
import { hangProps, propsSheet } from './props.js';
import { hangLists, TAKEN } from './lists.js';
import { lookOf, furnishJanet, growPlant } from './interior.js';
import { hangLamps } from './lamps.js';
import { furnish } from '../objects/index.js';
import { Fragile, letGoOfIndexes } from './fragile.js';
import { Surfaces } from './marks.js';
import { Grass } from './grass.js';
import { areaOf, asked, photos, inShowcase } from './area.js';
import { trims, STONE } from './trim.js';
import { FRONT, PAINTED } from './fronts.js';
import { Walls, Pieces, Lists, MOVE, seenFrom } from './walls.js';
import { sees, both } from './sight.js';
import { PLACES } from '/shared/places.js';
import { PHOTO, inLight, MATTE, GRAIN, LIT, FURNITURE, contactShadow, photoMaterial, photosLoaded, showNextPhoto, loadPhoto, loadWoods, heightOn, chalk } from './materials.js';
import { VERT, FRAG, SKY_VERT, SKY_FRAG, grainTexture } from './surface.js';
import { ProbeField, SHINE_TILE } from './probes.js';
import { SunMap } from './sun.js';
import { Clouds } from './clouds.js';
import { Occlusion } from './occlusion.js';
import { lastFrame } from './post.js';
import { Numbers, sentOnce, pictureSentOnce, paper, directions, places, repeats, send } from './memory.js';
import { EVENING_SKY, SUN_ANGLES, SUNLIGHT as EVENING_SUN, dressed, shareSun } from './evening.js';

// Quake (x fwd, y left, z up) -> three (x, y up, z = -y)
export function q2t(v, out = new THREE.Vector3()) { return out.set(v[0], v[2], -v[1]); }

const ATLAS_W = 2048;
const boundsOf = (pts) => [Math.min, Math.max].map((f) => [0, 1, 2].map((k) => f(...pts.map((p) => p[k]))));
const HOMES = PLACES.filter(([name]) => name.startsWith('Résidence ')).map(([, ...rect]) => rect.slice(0, 4)); // the halls of residence: x, y, x, y
const PAUSE = 10; // milliseconds of modelling per frame
const FLAT = Object.assign(new THREE.DataTexture(Uint8Array.of(128, 128, 204, 0), 1, 1), { needsUpdate: true }); // relief of what has none
const NOTHING = Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true }); // until the reflections are there
const frustum = new THREE.Frustum(), toClip = new THREE.Matrix4(), around = new THREE.Box3(), ahead = new THREE.Vector3();

// Large school logos on blank walls: centre (game units), outward normal (x, y), width.
const WALL_LOGOS = [
  { at: [30, 3200, 318], n: [0, -1], w: 130 }, // gym, above the goal
  { at: [-900, 3183, 352], n: [0, -1], w: 60 }, // library
  { at: [1163, 2108, 325], n: [-1, 0], w: 100 }, // main hall
  { at: [-127, -1550, 325], n: [1, 0], w: 100 }, // south entrance
  { at: [-1290, -1055, 325], n: [0, 1], w: 100 }, // room next to it
];

// Conveyor oven of the pizza stand: centre and height of the belt, its half length, half length of the oven body,
// speed (units per second) and distance between two pizzas.
const OVEN = { x: -128, y: -980, z: 284, belt: 112, body: 56, speed: 9, gap: 56 };
// Wall panel of the hall that carried the mural (the map's own dark panel): x range, plane y, z range.
const MURAL = { x: [64, 439], y: -1098, z: [237, 378] };
const GYM = { courtY0: 1148, courtY1: 3200, floor: 16 };
// Room with the blue walls: one continuous neon frame hangs over it. x0, y0, x1, y1, height.
const NEON_FRAME = [-1331, 634, -875, 1148, 386];

function buildLightmapAtlas(map) {
  // Shelf packing with a 1-luxel border around each block (edge replicated) to avoid bleeding.
  const blocks = [];
  const I = map.faceInts;
  for (let fi = 0; fi < I.length / FACE_INTS; fi++) {
    const o = fi * FACE_INTS;
    if (I[o + 3] >= 0) blocks.push({ fi, ofs: I[o + 3], w: I[o + 4], h: I[o + 5] });
  }
  blocks.sort((a, b) => b.h - a.h || b.w - a.w);
  let x = 4, y = 0, rowH = 4; // first 4x4 is a white block for unlit faces
  const pos = new Map();
  for (const b of blocks) {
    const bw = b.w + 2, bh = b.h + 2;
    if (x + bw > ATLAS_W) { x = 0; y += rowH; rowH = 0; }
    pos.set(b.fi, { x: x + 1, y: y + 1, k: 1 });
    x += bw;
    if (bh > rowH) rowH = bh;
  }
  const H = Math.max(4, Math.ceil((y + rowH) / 4) * 4);
  const data = new Uint8Array(ATLAS_W * H * 4);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) data.set([255, 255, 255, 255], (j * ATLAS_W + i) * 4);
  const L = map.lighting;
  for (const b of blocks) {
    const p = pos.get(b.fi);
    const { w, h } = b;
    for (let j = -1; j <= h; j++) {
      const sj = Math.min(h - 1, Math.max(0, j));
      for (let i = -1; i <= w; i++) {
        const si = Math.min(w - 1, Math.max(0, i));
        const src = b.ofs + (sj * w + si) * 3;
        const dst = ((p.y + j) * ATLAS_W + (p.x + i)) * 4;
        data[dst] = L[src]; data[dst + 1] = L[src + 1]; data[dst + 2] = L[src + 2]; data[dst + 3] = 255;
      }
    }
  }
  const tex = new THREE.DataTexture(data, ATLAS_W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace; // lightmaps are gamma encoded
  tex.needsUpdate = true;
  return { tex: pictureSentOnce(tex), pos, W: ATLAS_W, H };
}

// Where the ground is dead leaves rather than lawn: under the trees. One texel per 100 units.
function soilMap(map) {
  const lo = map.models[0].mins, hi = map.models[0].maxs, W = Math.max(1, Math.ceil((hi[0] - lo[0]) / 100)), H = Math.max(1, Math.ceil((hi[1] - lo[1]) / 100));
  const sum = new Float32Array(W * H);
  for (const e of map.entities) {
    if (e.classname !== 'env_tree') continue;
    const [x, y] = e.origin.split(/\s+/).map(Number), r = crown(e.kind, Number(e.height)).r * 1.15 / 100, cx = (x - lo[0]) / 100 - 0.5, cy = (y - lo[1]) / 100 - 0.5;
    for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(H - 1, cy + r); j++) for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(W - 1, cx + r); i++) sum[j * W + i] += Math.max(0, 1 - Math.hypot(i - cx, j - cy) / r) * 0.8;
  }
  const tex = new THREE.DataTexture(Uint8Array.from(sum, (v) => Math.min(1, v) * 255), W, H, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return { tex, w: W, data: tex.image.data, area: new THREE.Vector4(lo[0], lo[1], W * 100, H * 100) };
}

// Meshes that draw the triangles idx of a geometry, one per square of the map: those out of view are skipped. They
// share their vertices. Few triangles stay in one mesh, which costs less, and so do panes, which have to be sorted.
function inSquares(g, idx, material, side = 1600) {
  const P = g.attributes.position.array, squares = new Map(), whole = idx.length < 3000 || material.transparent;
  for (let i = 0; i < idx.length; i += 3) {
    const at = (a) => Math.floor((P[idx[i] * 3 + a] + P[idx[i + 1] * 3 + a] + P[idx[i + 2] * 3 + a]) / 3 / side), key = whole || `${at(0)} ${at(2)}`;
    if (!squares.has(key)) squares.set(key, []);
    squares.get(key).push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const p = new THREE.Vector3();
  return [...squares.values()].map((list) => {
    const part = new THREE.BufferGeometry(), box = part.boundingBox = new THREE.Box3();
    for (const [name, values] of Object.entries(g.attributes)) part.setAttribute(name, values);
    part.setIndex(list);
    for (const k of list) box.expandByPoint(p.fromArray(P, k * 3));
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return new THREE.Mesh(part, material);
  });
}

// The boxes of space where there is one of these vertices (three.js axes).
function touchedBy(sight, pos) {
  const all = new Set();
  for (let i = 0; i < pos.length; i += 3) { const p = [pos[i], -pos[i + 2], pos[i + 1]], list = sight.touched(p, p); if (!list) return null; for (const k of list) all.add(k); }
  return [...all];
}

// Mirror of the weight room, all along its west wall but for the door: plane x, ranges of y, range of z. room: the x, y, x, y
// it stands in. From the gym it only shows through the door in the south wall: its range of x and its name; from no
// further than reach.
const MIRROR = { x: -867, y: [[2340, 2539], [2603, 3001]], z: [34, 150], room: [-869, 2336, -630, 3005], door: [-690, -634], name: 'muscu', reach: 900 };

const HANDLES = 1600; // from how far a phone does not draw the handles of doors any more
const WAITS = 2400; // from how far a door that comes into view is only drawn once the card has said that no wall hides it: most are indoors

// Procedural textures with painted windows: their dark parts reflect like glass.
const VEIL = new Set(['lab_rail']); // railings with thin bars, that would break up from afar
const GLOSSY_DARK = new Set(['facade', 'vitres_nord', 'rez2_win', 'rez2_bay', 'rez1_facade', 'car_glass']);

// The box around an object, in the axes of three.js
function bounds({ geometry, boundingSphere, matrixWorld }) {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  if (geometry.boundingBox) around.copy(geometry.boundingBox); else (boundingSphere ?? geometry.boundingSphere).getBoundingBox(around);
  return around.applyMatrix4(matrixWorld);
}

export class WorldRenderer {
  // light: for phones, with smaller reflections. stroll: the open campus, where the student lists hang
  // fineLight: the light computed ahead for it, see fine.js. Without it, that of the map. sight: what is seen from where, see sight.js
  constructor(map, world, renderer, light = false, stroll = false, fineLight = null, sight = null) {
    this.stroll = stroll;
    this.sight = sight;
    this.walls = []; // what is drawn according to it
    this.row = null; // what is seen now; null: everything
    this.boxLists = new Lists();
    this.edges = this.eye = this.view = null; // the trims, and where from the walls were last sorted
    this.was = null; // where the eye was in the last frame
    this.ceilings = []; // where lamps hang
    this.fineLight = fineLight;
    this.trimmed = !!fineLight && asked; // with the trims of trim.js
    this.showcase = this.trimmed && photos;
    this.renderer = renderer;
    this.map = map;
    this.world = world;
    this.group = new THREE.Group();
    this.fragile = new Fragile();
    this.covers = new Surfaces(map);
    this.breakableMeshes = new Map(); // brushEnt index -> Object3D
    this.exposure = { value: 1.05 };
    this.light = light;
    this.time = { value: 0 }; // seconds, for the wind
    this.leaves = new Map(); // index of a door's leaf -> group that turns around its hinge
    this.doors = []; // the leaves of each, and what tells that a wall hides them
    this.furniture = new Map(); // low quality or not -> its meshes (list), and what is left to model (work)
    this.shown = []; // the list on show. What stands in a room is not drawn from afar
    this.occlusion = new Occlusion(renderer);
    this.surfaces = []; // materials whose detail follows the quality setting
    this.fine = {};
    this.solid = world.sets[0];
    this.placeProbes();
    const env = map.entities.find((e) => e.classname === 'light_environment');
    const [pitch, yaw] = (env?.angles || '-45 45 0').split(/\s+/).map((x, i) => ((fineLight ? SUN_ANGLES[i] ?? 0 : Number(x)) * Math.PI) / 180);
    this.sunDir = new THREE.Vector3(-Math.cos(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
    const box = new THREE.Box3();
    { const at = new THREE.Vector3(), I = map.faceInts, m = map.models[0]; for (let f = m.firstface; f < m.firstface + m.numfaces; f++) if (!isSky(map.textures[I[f * FACE_INTS + 2]].name)) for (let k = 0; k < I[f * FACE_INTS + 1]; k++) box.expandByPoint(q2t(map.verts.subarray((I[f * FACE_INTS] + k) * 3), at)); }
    const { shade } = areaOf(map);
    if (fineLight && shade) box.intersect(new THREE.Box3(new THREE.Vector3(shade.x[0], -Infinity, -shade.y[1]), new THREE.Vector3(shade.x[1], shade.z, -shade.y[0])));
    this.sun = new SunMap(renderer, this.sunDir, box, Math.min(light ? 2048 : 4096, renderer.capabilities.maxTextureSize), fineLight ? EVENING_SUN : undefined);
    shareSun(this.sun.uniforms, this.sunDir);
    const skyTex = loadPhoto('/client/assets/env/sky.webp', false, 1, [50, 64, 90, 255]); // the blue between its clouds
    skyTex.minFilter = THREE.LinearFilter; // no mipmaps: avoids a seam where the longitude wraps
    skyTex.generateMipmaps = false;
    this.skyUniforms = { skyMap: { value: skyTex }, sunDir: { value: this.sunDir }, sunOn: this.probes.uniforms.probesOn, skyA: { value: skyTex }, skyB: { value: skyTex }, skyMix: { value: 0 }, skyOn: { value: 0 } };
    this.soil = soilMap(map);
    this.textures = new Map();
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.atlas = fineLight?.atlas ?? buildLightmapAtlas(map);
    this.lightFloors = [];
    this.details = [];
    this.drawn = []; // textures of the details and of the furniture, which go with the map
  }

  // Drawing the textures takes seconds on a phone: pause regularly so the page shows its progress and does not freeze.
  // ask(group): prepares the shaders of what is in it, see askFor in memory.js
  async load(onProgress, ask) {
    this.askShaders(ask);
    this.loadShine().catch((e) => console.warn(e.message)); // comes when it can
    const used = [...new Set(Array.from({ length: this.map.faceInts.length / FACE_INTS }, (_, f) => this.map.faceInts[f * FACE_INTS + 2]))]
      .filter((mi) => !isSky(this.map.textures[mi].name));
    let shown = -Infinity;
    for (const [i, mi] of used.entries()) {
      if (performance.now() - shown > 100) {
        onProgress(i / used.length);
        await new Promise((r) => setTimeout(r, 0));
        shown = performance.now();
      }
      this.texture(mi);
    }
    onProgress(1);
    performance.mark('textures');
    await new Promise((r) => setTimeout(r, 0));
    this.build();
  }

  // A phone takes long over a shader, but it prepares several at once while the page draws and models the rest: they are asked
  // for first, on surfaces that are never shown.
  askShaders(ask) {
    if (!dressed().EVENING || this.fine.surfaces) return;
    const any = { name: '', tex: NOTHING, relief: FLAT, width: 1, height: 1 }, grain = { ...any, grain: { size: 1, amount: 0 }, grainTex: NOTHING }, given = (...names) => ({ ...any, defines: Object.fromEntries(names.map((n) => [n, 1])) });
    const empty = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)), group = new THREE.Group();
    for (const [info, mode, fine] of [
      [any, 'opaque', true], [any, 'opaque'], [any, 'alphatest', true], [any, 'alphatest'], [{ ...any, name: '{lab_rail' }, 'alphatest', true], [{ ...any, relief: null }, { blend: 1 }],
      [grain, 'opaque', true], [{ ...grain, defines: { GLOSSY_DARK: 1 } }, 'opaque', true], [given('RUNS'), 'opaque', true], [given('SOIL'), 'opaque', true],
      [given('PALETTE'), 'opaque'], this.showcase && [given('PALETTE', 'TRIM'), 'opaque'],
    ].filter(Boolean)) group.add(new THREE.Mesh(empty, this.material(info, mode, fine)));
    ask(group);
    const asked = group.children.map((o) => o.material);
    this.surfaces = this.surfaces.filter((m) => !asked.includes(m));
    this.forgetAsked = () => { for (const m of asked) m.dispose(); }; // once those of the campus are there
  }

  // look: another texture drawn in its place, see interior.js
  texture(mi, look = null) {
    const key = look ? `${mi} ${look}` : mi;
    let t = this.textures.get(key);
    if (t) return t;
    const mt = { ...this.map.textures[mi], ...(look && { name: look }) };
    const photo = PHOTO[baseTextureName(mt.name)];
    t = { transparent: isTransparentName(mt.name), light: isLightName(mt.name), name: mt.name, width: mt.width, height: mt.height, photo };
    if (photo) {
      const pm = photoMaterial(photo.id, Math.min(8, this.maxAniso));
      t.tex = pm.color; t.relief = pm.relief;
    } else if (mt.name === '{treeline') t.tex = loadWoods(Math.min(8, this.maxAniso));
    else {
      const tex = t.tex = new THREE.CanvasTexture(generateTexture(this.trimmed && baseTextureName(mt.name) === 'facade' ? 'facade_bare' : mt.name, mt.width, mt.height));
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, this.maxAniso);
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      pictureSentOnce(tex, this.renderer);
      t.grain = GRAIN[baseTextureName(mt.name)];
      if (t.grain) { const pm = photoMaterial(t.grain.id, Math.min(8, this.maxAniso)); t.grainTex = pm.color; t.relief = pm.relief; }
    }
    this.textures.set(key, t);
    return t;
  }

  // fine: on the faces that have their own light in fine.js
  material(texInfo, mode, fine = false) {
    // mode: 'opaque' | 'alphatest' | {blend: opacity}
    const ph = inLight(texInfo.photo, this.fineLight), lit = ph ?? (this.fineLight ? LIT[baseTextureName(texInfo.name)] : null);
    const uniforms = {
      ...this.probes.uniforms,
      ...this.sun.uniforms,
      ...this.fineLight?.uniforms,
      map: { value: texInfo.tex },
      lightmap: { value: this.atlas.tex },
      grain: { value: grainTexture() },
      relief: { value: texInfo.relief || FLAT },
      normalStrength: { value: texInfo.relief ? ph?.normal ?? 1 : 0 },
      gloss: { value: ph?.gloss ?? 1 },
      metal: { value: ph?.metal ?? 0 },
      f0: { value: ph?.f0 ?? 0.04 },
      matte: { value: MATTE.has(ph?.id) ? 1 : 0 },
      wear: { value: texInfo.light ? 0 : ph?.wear ?? texInfo.grain?.wear ?? 0.25 },
      tint: { value: new THREE.Vector3(...(lit?.tint ?? [1, 1, 1])) },
      uvScale: { value: ph ? new THREE.Vector2(texInfo.width / ph.size, texInfo.height / ph.size) : new THREE.Vector2(1, 1) },
      opacity: { value: 1 },
      dark: { value: 0 },
      alphaTest: { value: 0 },
      minLight: { value: texInfo.light ? 1.4 : texInfo.name === 'janet_screen' ? 0.85 : texInfo.name === '{treeline' ? 0.7 : 0.0 },
      exposure: this.exposure,
      band: { value: new THREE.Vector2(...(ph?.band ?? [0, 0])) },
      bandColor: { value: new THREE.Vector3(...(ph?.bandColor ?? [0, 0, 0])) },
      sunDir: { value: this.sunDir },
      ...lastFrame,
      cork: { value: ['teamenjoy', 'bearingpoint'].includes(baseTextureName(texInfo.name)) ? 1 : texInfo.prop ? -1 : lit?.pattern ? -2 : 0 },
    };
    const defines = { ...dressed(), ...(fine && { FINE: 1 }), ...texInfo.defines };
    if (texInfo.grain) {
      defines.GRAIN = 1;
      Object.assign(uniforms, { grainMap: { value: texInfo.grainTex }, grainSize: { value: texInfo.grain.size }, grainAmount: { value: texInfo.grain.amount } });
    }
    if (ph?.soil) {
      const soil = photoMaterial(ph.soil, Math.min(8, this.maxAniso));
      defines.SOIL = 1;
      Object.assign(uniforms, { soilMap: { value: soil.color }, soilRelief: { value: soil.relief }, soilWhere: { value: this.soil.tex }, soilArea: { value: this.soil.area } });
    }
    if (ph?.runs) { defines.RUNS = 1; uniforms.rain = { value: ph.runs.rain }; uniforms.joints = { value: new THREE.Vector4(...ph.runs.joints) }; }
    if (GLOSSY_DARK.has(baseTextureName(texInfo.name))) defines.GLOSSY_DARK = 1;
    const mat = new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERT, fragmentShader: FRAG });
    mat.userData = { pane: typeof mode === 'object', relief: !!texInfo.relief && !texInfo.grain, prop: !!texInfo.prop, bounce: lit?.bounce ?? 1 };
    this.surfaces.push(mat);
    if (mode === 'alphatest' || texInfo.transparent) {
      uniforms.alphaTest.value = 0.5;
      defines.CUT = 1;
      mat.side = THREE.DoubleSide;
      if (VEIL.has(baseTextureName(texInfo.name))) { defines.VEIL = 1; mat.alphaToCoverage = true; }
    }
    if (typeof mode === 'object') {
      uniforms.opacity.value = mode.blend;
      defines.GLASS = 1;
      mat.transparent = true;
      mat.premultipliedAlpha = true; // reflections add up even where the pane lets everything through
      mat.depthWrite = false;
      mat.side = THREE.DoubleSide;
    }
    this.settle(mat);
    return mat;
  }

  // Only high quality takes panoramas of the rooms. In medium quality, those of the evening are in a picture.
  placeProbes() {
    const pictured = !!this.fineLight && !this.fine.surfaces && !!this.fine.mirror, old = this.probes;
    if (old && old.pictured === pictured) return;
    this.probes = new ProbeField(this.map, this.solid, pictured ? SHINE_TILE : this.light ? 64 : 128, this.fineLight?.shines ?? null);
    this.probes.pictured = pictured;
    if (pictured) this.probes.uniforms.probeAtlas.value = NOTHING;
    if (!old) return;
    for (const [k, u] of Object.entries(this.probes.uniforms)) old.uniforms[k].value = u.value; // the materials know these
    this.probes.uniforms = old.uniforms;
    old.dispose();
    this.loadShine().catch((e) => console.warn(e.message));
  }

  async loadShine() {
    const { probes } = this;
    if (!probes.pictured || probes.asked) return;
    probes.asked = true; // the quality chosen before the map has already asked for it
    const picture = await this.fineLight.loadShine();
    if (this.probes !== probes) picture.dispose(); // the quality has changed meanwhile
    else await probes.fill(picture);
  }

  // The defines that depend on the quality. From the start, before the picture of the reflections is there: a shader changed
  // on the way would be compiled twice. A phone takes up to a second for each shader: in the evening, what differs only by a
  // number shares the same one.
  settle(material) {
    const { defines, userData } = material;
    const set = (define, on) => { if (on) defines[define] = 1; else delete defines[define]; }, { surfaces, floors } = this.fine, few = !!defines.EVENING && !surfaces;
    set('HIGH', surfaces);
    set('FLOORS', floors);
    set('SHINE', this.probes.pictured && !userData.pane);
    set('PROP', userData.prop && !few);
    set('RELIEF', userData.relief || (few && !defines.GRAIN && !userData.pane));
    material.defines = Object.fromEntries(Object.entries(defines).sort()); // in another order, it would be another shader for three.js
  }

  // More detail in the shaders on machines that can afford it.
  // fine: which parts of high quality are drawn, see quality.js
  setQuality(fine) {
    if (Object.keys(fine).every((part) => this.fine[part] === fine[part])) return;
    const { models } = this.fine;
    this.fine = fine;
    this.placeProbes();
    if (fine.sky && !this.light && !this.clouds) this.clouds = new Clouds(this.renderer, this.sunDir);
    for (const [k, u] of Object.entries(this.clouds?.uniforms ?? {})) this.skyUniforms[k] = u;
    if (this.clouds) this.clouds.uniforms.skyOn.value = fine.sky ? 1 : 0;
    for (const m of this.surfaces) { this.settle(m); m.needsUpdate = true; }
    if (!this.trees || models === fine.models) return; // not built yet, or already so
    this.buildFurniture(PAUSE);
    this.occlusion.reset();
    for (const d of this.details) d.mesh.visible = true;
    if (fine.models) this.trees.place(null); // all of them back, for the probes still to be taken
  }

  // To measure what each of PHONE_PARTS costs (bench.js).
  leaveOut(without) {
    for (const m of this.surfaces) {
      this.settle(m);
      if (without.has('shine')) delete m.defines.SHINE;
      for (const [define, part] of [['PLAIN', 'wear'], ['SHADED', 'sun']]) if (without.has(part)) m.defines[define] = 1; else delete m.defines[define];
      m.needsUpdate = true;
    }
    this.trees.group.visible = !without.has('trees');
  }

  // Collect faces for one model into geometry batches keyed by texture.
  // Read the baked light under the eye, in map coordinates. The bounds
  // reject nearly all faces before checking the convex polygon. No GPU readback.
  floorLight(x, y, z) {
    const { faceInts: I, verts, lighting } = this.map;
    let best;
    faces: for (const f of this.lightFloors) {
      if (f.z >= z || (best && f.z <= best.z) || x < f.x0 || x > f.x1 || y < f.y0 || y > f.y1) continue;
      const start = I[f.io] * 3, end = start + I[f.io + 1] * 3;
      let sign = 0;
      for (let i = start, j = end - 3; i < end; j = i, i += 3) {
        const side = (verts[i] - x) * (verts[j + 1] - y) - (verts[j] - x) * (verts[i + 1] - y);
        if (side * sign < 0) continue faces;
        if (side) sign = Math.sign(side);
      }
      best = f;
    }
    if (!best || !lighting) return 1;
    const { io, lu, lv } = best;
    const coord = (a, size) => THREE.MathUtils.clamp(Math.round(x * a[0] + y * a[1] + best.z * a[2] + a[3]), 0, size - 1);
    const w = I[io + 4], h = I[io + 5];
    const k = I[io + 3] + 3 * (coord(lu, w) + w * coord(lv, h));
    const value = (lighting[k] + lighting[k + 1] * 2 + lighting[k + 2]) / 4;
    return 0.27 + 0.94 * THREE.MathUtils.smoothstep(value, 34, 178);
  }

  // models: one of the map, or several drawn as one
  buildModel(modelIndex, mode, offset, all = [modelIndex]) {
    const { faceInts: I, faceFloats: F, verts, textures, models } = this.map;
    const batches = new Map();
    // on phones, only the edges of the showcase are rounded. The fronts have theirs from trim.js, and the red panels would show theirs beside the plaster.
    const trimmed = this.trimmed && !modelIndex;
    const round = typeof mode === 'object' || (this.light && !trimmed) ? new Map() : bevels(this.map, modelIndex, trimmed ? (name, pts) => !FRONT.has(name) && (inShowcase(...boundsOf(pts)) ? name !== 'murrouge' : !this.light) : undefined);
    const skyBatch = { pos: [], idx: [] };
    const sideOf = (batch, before) => { const key = Object.values(before).join(); if (!batch.sides.has(key)) batch.sides.set(key, { before, idx: new Numbers(Uint32Array) }); return batch.sides.get(key).idx; };
    for (const fi of all.flatMap((i) => Array.from({ length: models[i].numfaces }, (_, k) => models[i].firstface + k))) {
      const io = fi * FACE_INTS, fo = fi * FACE_FLOATS;
      const count = I[io + 1], mi = I[io + 2], mt = textures[mi];
      const at = (k) => [verts[(I[io] + k) * 3], verts[(I[io] + k) * 3 + 1], verts[(I[io] + k) * 3 + 2]];
      const pts = Array.from({ length: count }, (_, k) => at(k));
      // fan around the centre: corners added on the edges to meet the neighbours make no flat triangle
      const c = [0, 1, 2].map((k) => pts.reduce((t, p) => t + p[k], 0) / count);
      const fan = (idx, base, n = count) => { for (let k = 0; k < n; k++) idx.push(base + n, base + k, base + (k + 1) % n); };
      pts.push(c);

      if (mt.name === 'bark') continue; // the trunks: see trees.js
      // the goals of the gym, bars and wire: football/stage.js has better ones
      if (this.stroll && (mt.name === 'but' || (mt.name === '{fence2' && pts.every((p) => Math.abs(p[0] - 36) < 120 && p[2] < 140 && (Math.abs(p[1] - GYM.courtY0) < 90 || Math.abs(p[1] - GYM.courtY1) < 90))))) continue;
      if (isSky(mt.name)) {
        if (this.stroll && isPane(pts)) continue;
        const base = skyBatch.pos.length / 3;
        for (const p of pts) skyBatch.pos.push(p[0] + offset[0], p[2] + offset[2], -(p[1] + offset[1]));
        fan(skyBatch.idx, base);
        continue;
      }
      const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])));
      const local = lookOf(baseTextureName(mt.name), lo, hi, [F[fo], F[fo + 1], F[fo + 2]], this.showcase && !modelIndex, this.trims?.outside.has(fi)), look = local?.look ?? null;
      const fine = !!this.fineLight && this.atlas.pos.has(fi), key = `${PHOTO[look] ? '' : mi} ${look} ${fine}`; // several textures may have the same look
      let batch = batches.get(key);
      if (!batch) { batch = { mi, look, fine, photo: PHOTO[look ?? baseTextureName(mt.name)], pos: new Numbers(), uv: new Numbers(), lm: new Numbers(), idx: new Numbers(Uint32Array), nrm: new Numbers(), ts: new Numbers(), tt: new Numbers(), edge: new Numbers(), sides: new Map() }; batches.set(key, batch); }
      const { photo } = batch, base = batch.pos.length / 3, lp = this.atlas.pos.get(fi);
      const axis = (o) => [F[fo + o], F[fo + o + 1], F[fo + o + 2], F[fo + o + 3]];
      const n = axis(0), s = local?.flat ? [1, 0, 0, 0] : local?.turned ? [0, 1, 0, 0] : local?.front ? [Math.abs(Math.round(n[1])), Math.abs(Math.round(n[0])), 0, 0] : axis(3), t = local?.flat ? [0, -1, 0, 0] : local?.turned ? [1, 0, 0, 0] : local?.front ? [0, 0, -1, 368] : axis(7), lu = axis(11), lv = axis(15);
      if (!modelIndex && lp && n[2] > 0.9999) {
        this.lightFloors.push({ x0: lo[0], x1: hi[0], y0: lo[1], y1: hi[1], z: c[2], lu, lv, io });
      }
      const on = (a, p) => p[0] * a[0] + p[1] * a[1] + p[2] * a[2] + a[3];
      // tangent frame in three.js space: s axis, and -t axis (v = -t)
      const sl = Math.hypot(s[0], s[1], s[2]) || 1, tl = Math.hypot(t[0], t[1], t[2]) || 1;
      // Photo materials tile by real-world size, so undo the mapper's per-face texture scale for them.
      const su = photo ? 1 / sl : 1, tu = photo ? 1 / tl : 1;
      // at: where the point is drawn, when an edge is rounded; p: where it falls on the texture and the lightmap
      // within: the point may be a little out of its face, and takes the light of its edge
      const add = (p, at = p, nm = n, within = (v) => v) => {
        batch.pos.push(at[0] + offset[0], at[2] + offset[2], -(at[1] + offset[1]));
        batch.uv.push((on(s, p) * su) / textures[batch.mi].width, heightOn(mt.name, (on(t, p) * tu) / textures[batch.mi].height));
        batch.nrm.push(nm[0], nm[2], -nm[1]);
        batch.ts.push(s[0] / sl, s[2] / sl, -s[1] / sl);
        batch.tt.push(-t[0] / tl, -t[2] / tl, t[1] / tl);
        if (lp) batch.lm.push((lp.x + within(on(lu, p), I[io + 4]) * lp.k + 0.5) / this.atlas.W, (lp.y + within(on(lv, p), I[io + 5]) * lp.k + 0.5) / this.atlas.H);
        else batch.lm.push(2 / this.atlas.W, 2 / this.atlas.H);
      };
      const front = trimmed && this.trims.left.get(fi);
      if (front) {
        for (const { edge, before, polygons } of front) for (const list of polygons) {
          const b = batch.pos.length / 3;
          for (const [at, p, nm] of list) add(p, at, nm, before && ((v, size) => THREE.MathUtils.clamp(v, 0, size - 1)));
          if (list.length > 4) add([0, 1, 2].map((k) => list.reduce((t, [p]) => t + p[k], 0) / list.length));
          const idx = before ? sideOf(batch, before) : batch.idx;
          if (list.length > 4) fan(idx, b, list.length); else for (let k = 2; k < list.length; k++) idx.push(b, b + k - 1, b + k);
          while (batch.edge.length < batch.pos.length / 3) batch.edge.push(edge ?? 1e4);
        }
        continue;
      }
      const r = round.get(fi);
      for (let k = 0; k < count; k++) add(r ? r.inner[k] : pts[k]);
      add(c);
      fan(batch.idx, base);
      // the grass that climbs from this lawn to a slab, the slab that goes on to the next one: see trim.js
      for (const bank of trimmed ? [this.trims.banks.get(fi), this.trims.joins.get(fi)] : []) if (bank) for (let k = 0, b = batch.pos.length / 3; k < bank.length; k++) { add(bank[k], bank[k], n, (v, size) => THREE.MathUtils.clamp(v, 0, size - 1)); if (k % 4 === 3) batch.idx.push(b + k - 3, b + k - 2, b + k - 1, b + k - 3, b + k - 1, b + k); }
      if (r) for (let k = 0; k < count; k++) {
        const j = (k + 1) % count, b = batch.pos.length / 3, edge = r.normals[k] ?? n;
        add(pts[k], r.outer[k], edge); add(pts[j], r.outer[j], edge); add(r.inner[j]); add(r.inner[k]);
        batch.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }

    const group = new THREE.Group();
    for (const batch of batches.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(batch.pos.done(), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(batch.uv.done(), 2));
      g.setAttribute('lmuv', places(batch.lm.done()));
      g.setAttribute('normal', directions(batch.nrm.done()));
      g.setAttribute('tangentS', directions(batch.ts.done()));
      g.setAttribute('tangentT', directions(batch.tt.done()));
      if (batch.photo?.runs) { while (batch.edge.length < batch.pos.length / 3) batch.edge.push(1e4); g.setAttribute('edge', new THREE.BufferAttribute(batch.edge.done(), 1)); }
      const tex = this.texture(batch.mi, batch.look);
      const idx = batch.idx.done(), lamp = { slatCeiling: 'tray', checkCeiling: 'dome', minerals: 'dome', tileCeiling: 'panel' }[tex.photo?.id];
      if (lamp && !modelIndex) for (const mesh of inSquares(g, idx, this.palette ?? new THREE.MeshBasicMaterial())) { mesh.userData.lamp = lamp; this.ceilings.push(mesh); }
      for (const mesh of modelIndex && all.length < 2 ? inSquares(g, idx, this.material(tex, mode, batch.fine)) : this.inBoxes(g, idx, this.material(tex, mode, batch.fine), undefined, [...batch.sides.values()].map(({ before, idx }) => ({ idx: idx.done(), when: seenFrom(before) })))) {
        sentOnce(mesh.geometry);
        if (typeof mode === 'object') mesh.renderOrder = 2;
        else if (tex.transparent || mode === 'alphatest') mesh.renderOrder = 1;
        group.add(mesh);
      }
    }
    if (skyBatch.idx.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(skyBatch.pos, 3));
      g.setIndex(skyBatch.idx);
      sentOnce(g);
      const mat = new THREE.ShaderMaterial({ uniforms: this.skyUniforms, vertexShader: SKY_VERT, fragmentShader: this.fineLight ? EVENING_SKY : SKY_FRAG });
      const mesh = new THREE.Mesh(g, mat);
      mesh.userData.noShadow = mesh.userData.always = true;
      group.add(mesh);
    }
    return group;
  }

  // Meshes that draw the triangles idx of a geometry: what is seen from where the player is, or by squares when that is not known.
  // more: others, drawn or not according to where the eye is, as in walls.js.
  inBoxes(g, idx, material, side, more = []) {
    // a campus is seen from one end to the other: large squares, or their number alone is too much for a phone
    if (!more.length && (!this.sight || !idx.length)) return inSquares(g, idx, material, this.stroll ? 3200 : side);
    const walls = new Walls(g, [{ idx }, ...more], material, this.sight, this.boxLists);
    this.walls.push(walls);
    return [walls.mesh];
  }

  // Frames, sills, door handles, wheels: see details.js. They take the light of the face that carries them.
  // leaf: the brush entity of a door that opens, to get its handles alone.
  buildDetails(leaf = null) {
    const { firstface, numfaces } = this.map.models[leaf ? leaf.model : 0], F = this.map.faceFloats, { W, H } = this.atlas;
    const [pos, nrm, uv, lm, tan] = Array.from({ length: 5 }, () => new Numbers()), idx = new Numbers(Uint32Array);
    const vertex = (fi, p, n, color) => {
      const lp = this.atlas.pos.get(fi), o = fi * FACE_FLOATS + 11, on = (k) => p[0] * F[o + k] + p[1] * F[o + k + 1] + p[2] * F[o + k + 2] + F[o + k + 3];
      const I = this.map.faceInts, w = I[fi * FACE_INTS + 4], h = I[fi * FACE_INTS + 5];
      pos.push(p[0], p[2], -p[1]); nrm.push(n[0], n[2], -n[1]); uv.push(...(color.length ? color : [(color + 0.5) / PALETTE.length, 0.5])); tan.push(1, 0, 0);
      if (lp) lm.push((lp.x + Math.min(w - 1, Math.max(0, on(0))) * lp.k + 0.5) / W, (lp.y + Math.min(h - 1, Math.max(0, on(4))) * lp.k + 0.5) / H);
      else lm.push(2 / W, 2 / H);
    };
    const box = (fi, c, half, axes, color) => {
      for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
        if (a === 2 && s < 0) continue; // against the wall
        const u = (a + 1) % 3, v = (a + 2) % 3, b = pos.length / 3, n = axes[a].map((x) => x * s);
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) vertex(fi, c.map((x, k) => x + axes[a][k] * half[a] * s + axes[u][k] * half[u] * i * s + axes[v][k] * half[v] * j), n, color);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    };
    const disc = (fi, c, r, thick, axes, color) => {
      const N = 20, b = pos.length / 3, ring = (i, d) => { const t = (i / N) * Math.PI * 2; return c.map((x, k) => x + (axes[0][k] * Math.cos(t) + axes[1][k] * Math.sin(t)) * r + axes[2][k] * d); };
      vertex(fi, c.map((x, k) => x + axes[2][k] * thick), axes[2], color);
      for (let i = 0; i < N; i++) vertex(fi, ring(i, thick), axes[2], color);
      for (let i = 0; i < N; i++) idx.push(b, b + 1 + i, b + 1 + (i + 1) % N);
      for (let i = 0; i < N; i++) {
        const e = pos.length / 3, t = ((i + 0.5) / N) * Math.PI * 2, n = axes[0].map((x, k) => x * Math.cos(t) + axes[1][k] * Math.sin(t));
        for (const [q, d] of [[i, 0], [i + 1, 0], [i + 1, thick], [i, thick]]) vertex(fi, ring(q, d), n, color);
        idx.push(e, e + 1, e + 2, e, e + 2, e + 3);
      }
    };
    // smooth surface through at(u, v), u and v from 0 to 1
    const sheet = (fi, at, nu, nv, color) => {
      const b = pos.length / 3, e = 0.01;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, p = at(u, v), q = at(u + e, v), o = at(u - e, v), r = at(u, v + e), t = at(u, v - e);
        const a = q.map((x, k) => x - o[k]), c = r.map((x, k) => x - t[k]), n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], l = Math.hypot(...n) || 1;
        vertex(fi, p, n.map((x) => x / l), color);
        if (i < nu && j < nv) { const k = b + j * (nu + 1) + i, w = nu + 1; idx.push(k, k + 1, k + w + 1, k, k + w + 1, k + w); }
      }
    };
    const blocked = (a, b) => this.world.traceLine(a, b).fraction < 1;
    for (let fi = firstface; fi < firstface + numfaces; fi++) {
      const I = this.map.faceInts, o = fi * FACE_INTS, name = baseTextureName(this.map.textures[I[o + 2]].name);
      if (!(this.trimmed && PAINTED[name])) addDetails(this.map, fi, box, disc, blocked, leaf?.pivot); // trim.js draws its windows
      if (leaf) continue;
      if (name !== 'janet_seat' && name !== 'janet_wood' && name !== 'planter') continue;
      const n = [...F.subarray(fi * FACE_FLOATS, fi * FACE_FLOATS + 3)], pts = Array.from({ length: I[o + 1] }, (_, k) => [...this.map.verts.subarray((I[o] + k) * 3, (I[o] + k) * 3 + 3)]);
      if (name !== 'planter') furnishJanet(name, fi, n, pts, { box, sheet, colors: COLORS });
      else if (n[2] > 0.9) growPlant(fi, pts, { sheet, colors: COLORS });
    }
    if (!leaf && this.stroll) frameLeaves(this.world.brushEnts, ({ model }) => this.map.models[model].firstface, box, blocked);
    // flat pictures, on their own sheet; the exit signs are lit from within
    const flat = { sheet: [], lit: [] };
    const picture = (fi, c, w, h, axes, [u0, v0, u1, v1], glows) => {
      const b = pos.length / 3;
      for (const [x, y, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) vertex(fi, c.map((q, k) => q + axes[0][k] * x * w / 2 + axes[1][k] * y * h / 2), axes[2], [u, v]);
      flat[glows ? 'lit' : 'sheet'].push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    if (!leaf && this.map.textures.some((t) => t.name === 'pizzeria')) {
      const taken = WALL_LOGOS.map(({ at, w }) => [...at, w / 2]);
      for (let x = MURAL.x[0]; x <= MURAL.x[1]; x += 50) taken.push([x, MURAL.y, 300, 70]);
      if (this.stroll) taken.push(...TAKEN);
      hangProps(this.map, { picture, box, disc, clear: (a, b) => !blocked(a, b), taken, colors: COLORS });
    }
    if (!idx.length) return [];
    const mat = this.palette ??= this.paletteMaterial();
    const g = new THREE.BufferGeometry();
    for (const [name, a, n] of [['position', pos, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.BufferAttribute(a.done(), n));
    for (const [name, a] of Object.entries({ lmuv: places(lm.done()), normal: directions(nrm.done()), tangentS: directions(tan.done()), tangentT: directions(tan.done()) })) g.setAttribute(name, a);
    const parts = [[idx.done(), mat]];
    if (flat.sheet.length) {
      const sheet = new THREE.CanvasTexture(propsSheet());
      sheet.colorSpace = THREE.SRGBColorSpace;
      sheet.anisotropy = Math.min(8, this.maxAniso);
      this.drawn.push(pictureSentOnce(sheet, this.renderer));
      parts.push([flat.sheet, this.material({ name: 'props', tex: sheet, photo: { size: 1, tint: [1, 1, 1], wear: 0, gloss: 1.6 }, width: 1, height: 1 }, 'opaque')], [flat.lit, new THREE.MeshBasicMaterial({ map: sheet, color: new THREE.Color(1.7, 1.7, 1.7) })]);
    }
    const meshes = parts.flatMap(([list, m]) => (leaf ? inSquares(g, list, m, 700) : this.inBoxes(g, list, m, 700)));
    for (const { geometry } of meshes) sentOnce(geometry);
    return meshes;
  }

  // What the edges of the buildings have in relief: see trim.js. One mesh and one material for all of them; in low quality
  // without the grain of concrete. Without lmuv nor tangents: the shader needs none here.
  buildTrims() {
    let mat = this.palette;
    if (this.showcase) {
      const { color, relief } = photoMaterial('precast', Math.min(8, this.maxAniso)), { map, relief: palette } = mat.uniforms;
      mat = this.material({ name: 'trim', tex: map.value, relief: palette.value, defines: { PALETTE: 1, TRIM: 1 } }, 'opaque');
      Object.assign(mat.uniforms, { grainMap: { value: color }, grainRelief: { value: relief } });
    }
    const { squares } = this.trims, count = squares.reduce((n, { color }) => n + color.length, 0), at = new Float32Array(count * 3), up = new Float32Array(count * 3), uv = new Float32Array(count * 2).fill(0.5), parts = [];
    let from = 0;
    for (const { inside, before, pos, nrm, color, afar, close, idx } of squares) {
      const box = new THREE.Box3(), n = color.length;
      for (let i = 0; i < n * 3; i += 3) { at.set([pos[i], pos[i + 2], -pos[i + 1]], from * 3 + i); up.set([nrm[i], nrm[i + 2], -nrm[i + 1]], from * 3 + i); }
      color.forEach((c, i) => { uv[(from + i) * 2] = (c + 0.5) / PALETTE.length; });
      box.setFromArray(at.subarray(from * 3, (from + n) * 3));
      for (let i = 0; i < idx.length; i++) idx[i] += from;
      from += n;
      // eye: null when it is drawn for the shadows or the reflections
      const near = (eye) => !eye || box.distanceToPoint(eye) < (this.fine.models ? 1500 : 600), side = before && seenFrom(before), shown = (eye) => (side ? side(eye) : !eye || !inside || box.distanceToPoint(eye) < 1500);
      parts.push({ idx: idx.subarray(0, afar), when: (eye) => !near(eye) && shown(eye) }, { idx: idx.subarray(afar, idx.length - close), when: shown }, { idx: idx.subarray(idx.length - close), when: (eye) => near(eye) && shown(eye) });
    }
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries({ position: new THREE.BufferAttribute(at, 3), uv: places(uv), normal: directions(up) })) g.setAttribute(name, a);
    this.edges = new Walls(g, parts, mat, this.sight, this.boxLists);
    this.walls.push(this.edges);
    return this.edges.mesh;
  }

  // The dark glass of the rooms one goes into, seen from outdoors: see openRooms() in trim.js.
  buildTinted() {
    const { tinted } = this.trims, pos = new Numbers(), nrm = new Numbers(), idx = new Numbers(Uint32Array), g = new THREE.BufferGeometry();
    for (const [corners, [x, y, z]] of tinted) {
      const b = pos.length / 3, l = Math.hypot(x, y, z);
      for (const p of corners) { pos.push(p[0], p[2], -p[1]); nrm.push(x / l, z / l, -y / l); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    if (!pos.length) return [];
    g.setAttribute('position', new THREE.BufferAttribute(pos.done(), 3));
    g.setAttribute('normal', directions(nrm.done()));
    const mat = this.material({ name: 'tinted', tex: NOTHING, relief: null, width: 1, height: 1 }, { blend: 1 });
    mat.uniforms.dark.value = 0.86;
    const meshes = this.inBoxes(g, idx.done(), mat, 700);
    for (const mesh of meshes) { mesh.renderOrder = 3; mesh.userData.noShadow = true; sentOnce(mesh.geometry); } // over the clear panes, which are behind it
    return meshes;
  }

  // On its own: a function written in buildDetails would keep all its lists for as long as the map.
  disposeDetails() { this.sheet?.dispose(); for (const t of ['map', 'relief']) this.palette.uniforms[t].value.dispose(); }

  // Colours of the small volumes, and their roughness and metal.
  paletteMaterial(prop = false) {
    const row = (f) => {
      const t = new THREE.DataTexture(Uint8Array.from(PALETTE.flatMap(f)), PALETTE.length, 1, THREE.RGBAFormat);
      t.needsUpdate = true;
      this.drawn.push(t);
      return t;
    };
    const tex = row(([c]) => [...c, 255]);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this.material({ name: 'details', tex, prop, defines: { PALETTE: 1 }, relief: row(([, rough, metal, name]) => [name === 'glazing' && !prop ? 255 : 128, metal * 255, rough * 255, STONE.has(name) ? 255 : 0]) }, 'opaque');
  }

  // Furniture and cars, modelled with fewer triangles in low quality. Both versions stay once they have been needed.
  // Changing quality in a match must not freeze it: stops after ms milliseconds, to be called again on the next frame.
  // The other version stays on show until then.
  buildFurniture(ms = Infinity) {
    const plain = !this.fine.models, end = performance.now() + ms;
    if (!this.furniture.has(plain)) {
      const list = [];
      this.furniture.set(plain, { list, work: this.modelFurniture(plain ? 2 : this.light, list) });
    }
    const version = this.furniture.get(plain);
    while (version.work) {
      if (version.work.next().done) version.work = null;
      else if (performance.now() > end) return;
    }
    this.shown = version.list;
    for (const { list } of this.furniture.values()) for (const { mesh } of list) mesh.visible = list === this.shown;
    if (this.fine.models) this.sun.on = this.sun.last = false; // the shadows of low quality are those of its furniture: draw them again
  }

  // See ../objects. Each one takes the light of the floor around it.
  * modelFurniture(coarse, list) {
    if (!this.map.entities.some((e) => e.classname === 'env_prop')) return;
    this.furnitureTools ??= this.furnitureLight();
    const { lightAt, materialOf } = this.furnitureTools;
    const isBench = (e) => e.kind === 'benchPress', { entities } = this.map;
    // one lifts the bars on the campus: they are drawn apart from the benches
    const sets = this.stroll ? [[entities.map((e) => (isBench(e) ? { ...e, look: 'sans la barre' } : e))], ...entities.filter(isBench).map((e, bar) => [[{ ...e, look: 'barre seule' }], bar])] : [[entities]];
    for (const [some, bar] of sets) for (const b of furnish(some, lightAt, coarse, !!this.sight && coarse === 2)) {
      yield;
      if (!b) continue;
      const g = new THREE.BufferGeometry();
      for (const [name, values] of Object.entries({ position: new THREE.BufferAttribute(b.pos, 3), uv: repeats(b.uv), lmuv: places(b.lm), normal: directions(b.nrm) })) g.setAttribute(name, values);
      g.setIndex(new THREE.BufferAttribute(b.idx, 1));
      sentOnce(g);
      if (!this.sight) this.fragile.add(g.index, b.breaks); // nobody shoots on the campus
      const mesh = new THREE.Mesh(g, materialOf(b.material));
      mesh.visible = false;
      g.computeBoundingBox();
      if (b.afar) g.setDrawRange(...b.near);
      send(this.renderer, [g]);
      const { x, z } = g.boundingBox.getCenter(ahead), home = this.sight && HOMES.find((h) => x > h[0] && -z > h[1] && x < h[2] && -z < h[3]);
      list.push({ mesh, bar, afar: b.afar, near: b.near, beyond: b.beyond, far: b.far, from: b.from, home, boxes: this.sight && touchedBy(this.sight, b.pos), test: coarse === 2 ? this.occlusion.add(g.boundingBox, (b.afar ? b.near[1] : g.index.count) / 3) : null });
      this.group.add(mesh);
    }
  }

  // bars: how far each is from its rack, as three.js vectors, in the order of the benches of the map
  moveBars(bars) {
    for (const { mesh, bar } of this.shown) if (bar !== undefined) mesh.position.copy(bars[bar]);
  }

  furnitureLight() {
    const { faceInts: I, faceFloats: F, verts, lighting } = this.map, { firstface, numfaces } = this.map.models[0], floors = [];
    for (let fi = firstface; fi < firstface + numfaces; fi++) {
      const o = fi * FACE_INTS;
      if (F[fi * FACE_FLOATS + 2] < 0.9 || !this.atlas.pos.has(fi)) continue;
      const pts = Array.from({ length: I[o + 1] }, (_, k) => [...verts.subarray((I[o] + k) * 3, (I[o] + k) * 3 + 3)]);
      floors.push({ fi, pts, lo: [0, 1].map((k) => Math.min(...pts.map((p) => p[k]))), hi: [0, 1].map((k) => Math.max(...pts.map((p) => p[k]))) });
    }
    const lightAt = (x, y, z, reach) => {
      let best = [2 / this.atlas.W, 2 / this.atlas.H], most = -1;
      if (this.fineLight) return best; // the light of the air
      const far = reach * 1.7, near = floors.filter(({ pts, lo, hi }) => x + far > lo[0] && x - far < hi[0] && y + far > lo[1] && y - far < hi[1] && Math.abs(pts[0][2] - z) <= 60);
      for (let i = 0; i < 16; i++) {
        const a = (i / 8) * Math.PI * 2 + (i > 7 ? 0.4 : 0), d = i > 7 ? reach * 1.7 : reach, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        for (const { fi, pts, lo, hi } of near) {
          if (px < lo[0] || px > hi[0] || py < lo[1] || py > hi[1]) continue;
          const f = fi * FACE_FLOATS, n = [F[f], F[f + 1], F[f + 2]], h = (n[0] * (pts[0][0] - px) + n[1] * (pts[0][1] - py)) / n[2] + pts[0][2];
          if (Math.abs(h - z) > 9 || pts.some((p, k) => { const q = pts[(k + 1) % pts.length]; return (q[0] - p[0]) * (py - p[1]) - (q[1] - p[1]) * (px - p[0]) > 0.01; }) && pts.some((p, k) => { const q = pts[(k + 1) % pts.length]; return (q[0] - p[0]) * (py - p[1]) - (q[1] - p[1]) * (px - p[0]) < -0.01; })) continue;
          const o = fi * FACE_INTS, w = I[o + 4], on = (k) => px * F[f + k] + py * F[f + k + 1] + h * F[f + k + 2] + F[f + k + 3], u = Math.min(w - 1, Math.max(0, on(11))), v = Math.min(I[o + 5] - 1, Math.max(0, on(15)));
          const q = I[o + 3] + (Math.round(v) * w + Math.round(u)) * 3, sum = lighting[q] + lighting[q + 1] + lighting[q + 2], at = this.atlas.pos.get(fi);
          if (sum > most) { most = sum; best = [(at.x + u + 0.5) / this.atlas.W, (at.y + v + 0.5) / this.atlas.H]; }
        }
      }
      return best;
    };
    const materials = new Map(), flat = new THREE.Color(5, 4.4, 3.4);
    const materialOf = (name) => {
      let m = materials.get(name);
      if (m) return m;
      if (name === 'glow') m = new THREE.MeshBasicMaterial({ color: flat });
      else if (name === 'screen') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.75, 1.1) });
      else if (name === 'pcScreen') {
        const map = new THREE.CanvasTexture(pcScreen());
        map.colorSpace = THREE.SRGBColorSpace;
        pictureSentOnce(map);
        m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.5, 1.5, 1.6) });
      } else if (name === 'contact') m = contactShadow();
      else if (name === 'chalk') m = chalk(Math.min(8, this.maxAniso));
      else if (name === 'cafe') {
        const tex = new THREE.CanvasTexture(cafeSheet());
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, this.maxAniso);
        this.drawn.push(pictureSentOnce(tex, this.renderer));
        m = this.material({ name, tex, prop: true }, 'opaque');
        m.uniforms.minLight.value = 0.9; // labels and pastries under the cabinet lights
      } else if (name === 'cars') {
        const [tex, relief] = carSheets().map((sheet) => { const t = new THREE.CanvasTexture(sheet); this.drawn.push(t); return t; });
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(4, this.maxAniso);
        for (const t of [tex, relief]) pictureSentOnce(t, this.renderer);
        m = this.material({ name, tex, relief, prop: true, defines: { PALETTE: 1 } }, 'opaque');
      } else if (name === 'coolerGlass') {
        m = this.material({ name, tex: materialOf('palette').uniforms.map.value, prop: true }, { blend: 0.28 });
      } else if (name === 'palette') m = this.paletteMaterial(true);
      else { const photo = FURNITURE[name], pm = photoMaterial(photo.id, Math.min(8, this.maxAniso)); m = this.material({ name, photo, tex: pm.color, relief: pm.relief, width: 1, height: 1, prop: true }, 'opaque'); }
      materials.set(name, m);
      return m;
    };
    const lights = new Map(); // the same for the two versions
    return {
      materialOf,
      lightAt: (...at) => { const key = at.join(' '); if (!lights.has(key)) lights.set(key, lightAt(...at)); return lights.get(key); },
    };
  }

  build() {
    if (this.trimmed) this.trims = trims(this.map);
    this.group.add(this.buildModel(0, 'opaque', [0, 0, 0]));
    const details = this.buildDetails();
    this.details = this.sight ? [] : details.map((mesh) => ({ mesh, test: this.occlusion.add(mesh.geometry.boundingBox) }));
    if (this.trimmed) details.push(this.buildTrims(), ...this.buildTinted());
    this.trims = null;
    for (const mesh of details) this.group.add(mesh); // a map may have none
    send(this.renderer, details.map((mesh) => mesh.geometry));
    this.buildFurniture();
    const panes = new Map(); // on the campus nobody breaks them: those that look the same are drawn as one
    for (const ent of this.world.brushEnts) {
      if (!ent.visible) continue;
      let mode = 'opaque';
      // rendermode: 0 normal, 1 color, 2 texture (translucent), 3 glow, 4 solid (alpha test), 5 additive
      if (ent.rendermode === 4) mode = 'alphatest';
      else if (ent.rendermode === 2 || ent.rendermode === 5 || ent.rendermode === 1) {
        const amt = Math.max(0, Math.min(255, ent.renderamt)) / 255;
        if (amt <= 0.01) continue;
        mode = { blend: Math.max(0.25, amt) };
      }
      if (this.sight && mode !== 'opaque' && !ent.origin.some(Boolean)) {
        const key = mode.blend ?? mode;
        if (!panes.has(key)) panes.set(key, { mode, models: [] });
        panes.get(key).models.push(ent.model);
        continue;
      }
      const obj = this.buildModel(ent.model, mode, ent.origin);
      if (ent.breakable) this.breakableMeshes.set(ent.index, obj);
      if (ent.keys.targetname === 'cafe_service') this.cafeView = new CafeView(this.group, obj, ent, this.map.entities);
      if (ent.pivot) {
        const handles = this.buildDetails(ent), hinge = new THREE.Group();
        if (handles.length) obj.add(hinge.userData.handles = new THREE.Group().add(...handles));
        q2t([...ent.pivot, 0], hinge.position);
        obj.position.copy(hinge.position).negate();
        hinge.add(obj);
        this.leaves.set(ent.index, hinge);
        this.group.add(hinge);
        continue;
      }
      this.group.add(obj);
    }
    for (const { mode, models } of panes.values()) this.group.add(this.buildModel(models[0], mode, [0, 0, 0], models));
    this.addCeilingLights();
    if (this.map.textures.some((t) => t.name === 'pizzeria')) { // the school is part of this map
      this.addWallLogos();
      this.addMural();
      if (this.stroll) this.lists = hangLists(this.group, Math.min(8, this.maxAniso), this.light);
      this.addPizzaOven();
      this.addCourtLines();
      this.addMirror();
    }
    this.trees = new Trees(this.map.entities, this.sun, this.sunDir, this.time, this.light);
    if (this.sight) this.sortPieces();
    this.testDoors();
    this.group.add(this.trees.group, this.occlusion.group);
  }

  // Doors, lamps, signs, pizzas: what is neither walls nor furniture is also drawn only where it can be seen.
  sortPieces() {
    this.pieces = new Pieces(this.sight);
    const known = new Set([this.mirror, ...this.walls.map((w) => w.mesh), ...[...this.furniture.values()].flatMap(({ list }) => list.map((f) => f.mesh))]);
    this.group.updateMatrixWorld(true);
    for (const hinge of this.leaves.values()) hinge.traverse((o) => { if (o.isMesh) { known.add(o); this.pieces.add(o, hinge); } });
    this.group.traverse((o) => { if (o.isMesh && !known.has(o) && !o.userData.always) this.pieces.add(o); });
  }

  // Walls hide doors as they hide furniture: one test for each, around all that its leaves sweep.
  testDoors() {
    const doors = new Map(), room = new THREE.Box3();
    for (const [index, hinge] of this.leaves) {
      const { targetname, distance } = this.world.brushEnts[index].keys;
      if (!doors.has(targetname)) doors.set(targetname, { hinges: [], box: new THREE.Box3() });
      const { hinges, box } = doors.get(targetname);
      hinges.push(hinge);
      for (let i = 0; i <= 6; i++) { hinge.rotation.y = THREE.MathUtils.degToRad(distance * i / 6); box.union(room.setFromObject(hinge, true)); }
    }
    this.doors = [...doors.values()].map(({ hinges, box }) => ({ hinges, test: this.occlusion.add(box) }));
  }

  // The map lights its rooms with point lights but has no visible fixtures: see lamps.js.
  addCeilingLights() {
    const ray = new THREE.Raycaster();
    const up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3();
    const spots = [], detectors = [];
    const [fx0, fy0, fx1, fy1, fz] = NEON_FRAME;
    this.group.updateMatrixWorld(true);
    const { ceilings } = this;
    for (const e of this.map.entities) {
      if (e.classname !== 'light' || !e.origin) continue;
      const o = typeof e.origin === 'string' ? e.origin.split(' ').map(Number) : e.origin;
      ray.set(q2t(o, at), up);
      ray.far = 90;
      if (o[0] >= fx0 && o[0] <= fx1 && o[1] > fy0 - 20 && o[1] < fy1 + 20) continue; // lit by the neon frame
      const hit = ray.intersectObjects(ceilings, false)[0];
      if (!hit) continue;
      spots.push({ point: hit.point, kind: hit.object.userData.lamp });
      ray.set(q2t([o[0] + 34, o[1] + 62, o[2]], at), up);
      const beside = ray.intersectObjects(ceilings, false)[0];
      if (beside) detectors.push(beside.point);
    }
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(8.5, 8, 7) });
    for (const [x, y, w, d] of [[(fx0 + fx1) / 2, fy0, fx1 - fx0 + 6, 6], [(fx0 + fx1) / 2, fy1, fx1 - fx0 + 6, 6], [fx0, (fy0 + fy1) / 2, 6, fy1 - fy0 - 6], [fx1, (fy0 + fy1) / 2, 6, fy1 - fy0 - 6]]) {
      const tube = new THREE.Mesh(new THREE.BoxGeometry(w, 3, d), glow);
      q2t([x, y, fz], tube.position);
      this.group.add(tube);
    }
    this.ceilings = null;
    this.viewLights = spots.map((s) => s.point);
    if (spots.length) hangLamps(this.group, spots, detectors, Math.min(8, this.maxAniso), this.light);
  }

  addWallLogos() {
    const ctx = paper(1024, Math.round(1024 * LOGO_ASPECT));
    drawSupelecLogo(ctx, 16, 4, 1024 - 32); // the lettering is slightly wider than the panel
    const map = new THREE.CanvasTexture(ctx.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, this.maxAniso);
    pictureSentOnce(map, this.renderer);
    const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: new THREE.Color(0.75, 0.73, 0.68) });
    for (const { at, n, w } of WALL_LOGOS) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w * LOGO_ASPECT), mat);
      q2t([at[0] + n[0] * 0.6, at[1] + n[1] * 0.6, at[2]], mesh.position);
      mesh.rotation.y = Math.atan2(n[0], -n[1]);
      mesh.renderOrder = 1;
      this.group.add(mesh);
    }
  }

  // Painted lines of the gym floor: handball (yellow), basketball (red), volleyball (blue), tennis (white), badminton (black).
  addCourtLines() {
    const cx = 36, cy = (GYM.courtY0 + GYM.courtY1) / 2, M = 48; // units per metre: the gym fits a 40 x 20 m court
    const pos = [], col = [];
    const color = new THREE.Color();
    const quad = (hex, ...p) => { // four corners, in court metres from the centre
      color.set(hex).multiplyScalar(0.62);
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(cx + p[k * 2] * M, GYM.floor + 0.2, -(cy + p[k * 2 + 1] * M)); col.push(color.r, color.g, color.b); }
    };
    const line = (hex, x0, y0, x1, y1, w = 0.05) => {
      const l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l * w / 2, ny = (x1 - x0) / l * w / 2;
      quad(hex, x0 - nx, y0 - ny, x1 - nx, y1 - ny, x1 + nx, y1 + ny, x0 + nx, y0 + ny);
    };
    const rect = (hex, x, y, w) => { line(hex, -x, -y, x, -y, w); line(hex, x, -y, x, y, w); line(hex, x, y, -x, y, w); line(hex, -x, y, -x, -y, w); };
    const arc = (hex, x, y, r, a0, a1, dashed = false, w = 0.05) => {
      const n = Math.max(6, Math.round(Math.abs(a1 - a0) * r / (dashed ? 0.3 : 0.35)));
      for (let i = 0; i < n; i++) {
        if (dashed && i % 2) continue;
        const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n;
        line(hex, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(b) * r, y + Math.sin(b) * r, w);
      }
    };
    const WHITE = '#f2efe8', RED = '#e2402f', BLUE = '#1c7fd6', YELLOW = '#f2cf1c', BLACK = '#17191b', H = Math.PI / 2;
    // badminton (black), three courts side by side across the hall: first, under the other lines
    for (const y of [-12, 0, 12]) {
      const L = 6.7, W = 3.05, h = (v) => line(BLACK, -L, y + v, L, y + v), v = (u, w0 = -W, w1 = W) => line(BLACK, u, y + w0, u, y + w1);
      for (const s of [-1, 1]) { h(W * s); h(2.59 * s); v(L * s); v(5.94 * s); v(1.98 * s); line(BLACK, 1.98 * s, y, L * s, y); }
    }
    // tennis (white), along the hall
    rect(WHITE, 5.485, 11.885);
    for (const s of [-1, 1]) { line(WHITE, 4.115 * s, -11.885, 4.115 * s, 11.885); line(WHITE, -4.115, 6.4 * s, 4.115, 6.4 * s); }
    line(WHITE, 0, -6.4, 0, 6.4);
    // volleyball (blue)
    rect(BLUE, 4.5, 9, 0.07);
    line(BLUE, -4.5, 3, 4.5, 3, 0.07); line(BLUE, -4.5, -3, 4.5, -3, 0.07); line(BLUE, -4.5, 0, 4.5, 0, 0.07);
    // handball (yellow) and basketball (red)
    rect(YELLOW, 10, 20, 0.06); line(YELLOW, -10, 0, 10, 0, 0.06);
    rect(RED, 7.5, 14, 0.06); line(RED, -7.5, 0, 7.5, 0, 0.06); arc(RED, 0, 0, 1.8, 0, Math.PI * 2, false, 0.06);
    for (const s of [-1, 1]) {
      const g = 20 * s, d = -s; // goal line, direction of the centre
      line(YELLOW, -1.5, g + 6 * d, 1.5, g + 6 * d, 0.08); // 6 m area
      arc(YELLOW, -1.5, g, 6, H * d, H * d + H * d, false, 0.08); arc(YELLOW, 1.5, g, 6, H * d, 0, false, 0.08);
      for (let x = -1.5; x < 1.5; x += 0.6) line(YELLOW, x, g + 9 * d, x + 0.3, g + 9 * d); // 9 m dashes
      line(YELLOW, -0.5, g + 7 * d, 0.5, g + 7 * d);
      const e = Math.acos(8.5 / 9); // where the 9 m arcs meet the side lines
      arc(YELLOW, -1.5, g, 9, H * d, (Math.PI - e) * d, true); arc(YELLOW, 1.5, g, 9, H * d, e * d, true);
      const b = 14 * s, hoop = b + 1.575 * d; // basketball end line, foot of the hoop
      line(RED, -3, b, -1.8, b + 5.8 * d, 0.06); line(RED, 3, b, 1.8, b + 5.8 * d, 0.06); line(RED, -1.8, b + 5.8 * d, 1.8, b + 5.8 * d, 0.06);
      arc(RED, 0, b + 5.8 * d, 1.8, 0, Math.PI * d, false, 0.06);
      arc(RED, 0, hoop, 6.25, 0, Math.PI * d, false, 0.06); // three points, as before 2010
      for (const k of [-1, 1]) line(RED, 6.25 * k, b, 6.25 * k, hoop, 0.06);
      for (const u of [1.75, 2.95, 3.8, 4.65]) for (const k of [-1, 1]) { const x = (3 - 1.2 * u / 5.8) * k; line(RED, x, b + u * d, x + 0.12 * k, b + u * d, 0.05); } // places of the players at a free throw
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, depthWrite: false }); // the last line painted is over the others
    this.group.add(Object.assign(new THREE.Mesh(g, mat), { name: 'court lines', renderOrder: 1 })); // after the floor. The name: see football/floor.js
  }

  // A true reflection, only when the camera can see it: it costs a second pass over the scene.
  // Phones draw a smaller one.
  addMirror() {
    const from = MIRROR.y[0][0], h = (MIRROR.z[1] - MIRROR.z[0]) / 2, middle = (from + MIRROR.y.at(-1)[1]) / 2;
    const glass = new THREE.BufferGeometry();
    glass.setAttribute('position', new THREE.Float32BufferAttribute(MIRROR.y.flatMap(([a, b]) => { a -= middle; b -= middle; return [a, -h, 0, b, -h, 0, b, h, 0, a, -h, 0, b, h, 0, a, h, 0]; }), 3));
    const shader = {
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; void main() { vUv = textureMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec4 vUv; void main() { gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb * vec3(0.86, 0.9, 0.89), 1.0); }',
    };
    const m = this.mirror = new Reflector(glass, { ...(this.light ? { textureWidth: 640, textureHeight: 400, multisample: 0 } : { textureWidth: 1024, textureHeight: 640 }), clipBias: 0.001, shader });
    q2t([MIRROR.x + 0.2, middle, (MIRROR.z[0] + MIRROR.z[1]) / 2], m.position);
    m.rotation.y = Math.PI / 2; // a plane faces +z, i.e. the map's -y: turn it to the room, to +x
    const reflect = m.onBeforeRender;
    m.onBeforeRender = (renderer, scene, camera) => {
      if (!this.seesMirror(camera)) return; // drawn with everything else, see drawOnce
      this.reflections++;
      const were = [], show = (o, visible) => { if (o.visible !== visible) { were.push(o); o.visible = visible; } }, known = this.gymInMirror ? 'mirroredGym' : 'mirrored';
      // What stands behind the player is not drawn, the mirror shows it; what stands behind the walls of its room, it does not
      for (const o of this.kept()) show(o, true);
      show(this.occlusion.group, false); // one box is tested at a time, and for the eyes of the player
      for (const o of [this.trees.group, this.grass?.mesh]) if (o) show(o, false); // no window there
      this.group.traverseVisible((o) => { if (o.isMesh && !(o.userData[known] ??= this.inMirror(bounds(o)))) show(o, false); }); // nothing moves there but doors
      for (const body of this.reflected) show(body, true);
      reflect(renderer, scene, camera);
      for (const o of were) o.visible = !o.visible;
    };
    m.visible = false;
    m.userData.dispose = () => m.dispose();
    this.reflected = []; // bodies that the camera does not see but the mirror shows: the player's own, whoever is behind them
    this.reflections = 0; // pictures drawn since main.js last looked
    this.gymInMirror = false;
    this.mirrorDoor = this.world.brushEnts.find((e) => e.keys.targetname === MIRROR.name) ?? { angle: 90 }; // always open in a match
    this.group.add(m);
  }

  seesMirror({ position }) {
    return position.y < 200 && -position.z > MIRROR.room[1] - MIRROR.reach && this.inMirror(around.set(position, position), this.mirrorDoor.angle);
  }

  // Does one see the gym in it, through the open door? Only from the end of the room.
  seesGym({ position }) {
    const { x, y, room, door } = MIRROR, eye = position.x - x, far = door[1] - x;
    return !!this.mirrorDoor.angle && (-position.z * far + room[1] * eye) / (eye + far) > y[0][0];
  }

  // Can the mirror show something of what is in this box? What sees it is also what it shows. gym: through the open door too
  inMirror({ min, max }, gym = this.gymInMirror) {
    const { x, y, room, door } = MIRROR, south = room[1] + max.z, north = room[1] + min.z; // from the wall of the door
    if (max.x < x || -max.z > room[3]) return false;
    if (north <= 0 && min.x <= room[2] && min.y < 200) return true;
    if (south <= 0 || !gym) return false;
    // does a line to the mirror go through the door?
    return min.x < door[1] + (door[1] - x) * south / (y[0][0] - room[1]) && max.x > door[0] + (door[0] - x) * Math.max(0, north) / (y.at(-1)[1] - room[1]);
  }

  addMural() {
    const w = MURAL.x[1] - MURAL.x[0], h = MURAL.z[1] - MURAL.z[0];
    const ctx = paper(1536, Math.round(1536 * h / w));
    drawMural(ctx, ctx.canvas.width, ctx.canvas.height);
    const map = new THREE.CanvasTexture(ctx.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, this.maxAniso);
    pictureSentOnce(map, this.renderer);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.6, 0.58, 0.53) }));
    q2t([(MURAL.x[0] + MURAL.x[1]) / 2, MURAL.y - 0.6, (MURAL.z[0] + MURAL.z[1]) / 2], mesh.position); // a plane faces +z, i.e. the map's -y
    this.group.add(mesh);
  }

  // The belt runs from left to right: pizzas go in frozen and come out cooked.
  addPizzaOven() {
    const canvas = (w, h, draw) => {
      const c = paper(w, h);
      draw(c);
      const map = new THREE.CanvasTexture(c.canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = Math.min(8, this.maxAniso);
      return map;
    };
    const light = new THREE.Color(0.75, 0.72, 0.66);
    const mesh = canvas(32, 32, (c) => { c.fillStyle = '#2b2b2b'; c.fillRect(0, 0, 32, 32); c.fillStyle = '#9a9c9e'; c.fillRect(0, 0, 5, 32); c.fillRect(0, 0, 32, 4); });
    mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
    mesh.repeat.set(OVEN.belt * 2 / 4, 10);
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(OVEN.belt * 2, 40), new THREE.MeshBasicMaterial({ map: mesh, color: light }));
    belt.rotation.x = -Math.PI / 2;
    q2t([OVEN.x, OVEN.y, OVEN.z + 0.2], belt.position);
    this.group.add(belt);
    const top = (cooked) => new THREE.MeshBasicMaterial({ color: light, map: canvas(256, 256, (c) => drawPizza(c, 128, 128, 128, cooked)) });
    const looks = [false, true].map((cooked) => {
      const crust = new THREE.MeshBasicMaterial({ color: new THREE.Color(cooked ? '#a8662c' : '#d8cdb6').multiply(light) });
      return [crust, top(cooked), crust];
    });
    const disc = new THREE.CylinderGeometry(16, 16, 1.6, 28);
    const pizzas = Array.from({ length: Math.round(OVEN.belt * 2 / OVEN.gap) }, () => Object.assign(new THREE.Mesh(disc, looks[0]), { userData: { moves: OVEN.belt * 2 } }));
    this.group.add(...pizzas);
    this.oven = { mesh, pizzas, looks };
    this.runOven(0);
  }

  runOven(seconds, camera = null) {
    if (!this.oven) return;
    const near = !camera || Math.hypot(camera.position.x - OVEN.x, camera.position.z + OVEN.y) < 1800; // the far end of the hall
    const { mesh, pizzas, looks } = this.oven, run = seconds * OVEN.speed, length = pizzas.length * OVEN.gap;
    mesh.offset.x = -(run / 4) % 1;
    pizzas.forEach((p, i) => {
      const d = (run + i * OVEN.gap) % length - OVEN.belt; // along the belt, 0 in the middle of the oven
      const end = OVEN.belt - 16 - Math.abs(d); // laid down and taken away at the ends of the belt
      p.visible = near && end > 0;
      p.material = looks[d > 0 ? 1 : 0];
      q2t([OVEN.x + d, OVEN.y, OVEN.z + 1], p.position);
    });
  }

  dispose() {
    this.probes.dispose();
    this.sun.dispose();
    this.fineLight?.dispose();
    this.trees?.dispose();
    this.occlusion.dispose();
    this.clouds?.dispose();
    const seen = new Set([this.atlas.tex, this.soil.tex, this.skyUniforms.skyMap.value, ...this.drawn]);
    this.group.traverse((o) => {
      o.geometry?.dispose();
      o.userData.dispose?.();
      for (const m of [o.material].flat()) if (m) { if (m.map) seen.add(m.map); m.dispose(); }
    });
    for (const t of this.textures.values()) if (!t.photo) seen.add(t.tex); // photo materials stay cached for the next map
    for (const t of seen) t.dispose();
  }

  // What the brush hit by a trace moves with, if it is a door.
  leafOf(hit) { return this.leaves.get(hit - 100000) ?? null; }

  // What a bullet met: 'plaster', 'wood', 'metal', 'glass' or 'soft', or null for the box around a piece of
  // furniture, where a mark would hang in the air. hit: a trace of shared/collision.js
  surfaceAt(hit) {
    const brush = this.world.brushEnts[hit.ent - 100000];
    if (brush?.pivot) return 'wood';
    return this.covers.at(brush?.model ?? 0, hit.endpos.map((v, i) => v - (brush?.origin[i] ?? 0)), hit.normal);
  }

  setBroken(index, broken) {
    const m = this.breakableMeshes.get(index);
    if (m) m.visible = !broken;
  }

  // The photos are there, the furniture, and what the surfaces reflect
  get complete() { return this.sun.last && !this.furniture.get(!this.fine.models).work && !(this.fine.surfaces && this.probes.queue.length); }

  // eye: from where one sees, when the camera is somewhere that nobody can be: behind a wall, for football
  update(camera, cafe, now, eye = camera.position, alone = true) {
    const { fine } = this;
    letGoOfIndexes();
    if (this.mirror) this.mirror.visible = false; // not in the reflections and shadows drawn below
    this.cafeView?.update(camera, cafe, now);
    for (const [index, hinge] of this.leaves) hinge.rotation.y = THREE.MathUtils.degToRad(this.world.brushEnts[index].angle);
    showNextPhoto(this.renderer);
    if (fine.sky) this.clouds?.update(this.renderer, performance.now() / 1000);
    if (this.furniture.get(!fine.models).work) this.buildFurniture(PAUSE);
    // From the first picture, and once more with the photos: the trees at the end of the campus are cut out of one.
    if (photosLoaded() ? !this.sun.last : !this.sun.on) {
      this.sun.on = true;
      this.sun.last = photosLoaded();
      this.occlusion.reset();
      this.look(null);
      if (!fine.models) this.showSeen(camera); // what was hidden casts its shadow too
      this.trees.place(null);
      this.sun.render(this.renderer, this.group, this.shown?.filter((part) => part.far).map((part) => part.mesh));
    }
    // not before: the reflections would keep the blanks. Each one draws the map six times: high quality only
    if (fine.surfaces && photosLoaded() && !this.furniture.get(!fine.models).work && this.probes.queue.length) {
      this.look(null);
      if (!fine.models) this.showAll(); // hidden from the camera, not from there
      this.probes.capture(this.renderer, this.group, camera);
    }
    if (this.mirror) {
      this.mirror.visible = fine.mirror && this.seesMirror(camera);
      this.gymInMirror = this.seesGym(camera);
    }
    if (this.sun.on && !(fine.surfaces && this.probes.queue.length)) this.look(eye, alone ? camera.position : null);
    this.time.value = performance.now() / 1000 % 3600;
    if (fine.grass && !this.light && !this.grass && photosLoaded()) {
      this.grass = new Grass(this.map, this.atlas, this.soil, this.sun, this.sunDir, this.time);
      this.group.add(this.grass.mesh);
    }
    if (fine.models && this.sun.on) this.trees.update(camera);
    this.grass?.update(camera, fine.grass);
    this.seen(camera);
    this.runOven(performance.now() / 1000, camera);
  }

  // What is drawn from there. apart: one of several cameras of the same picture. What the walls hide from one of them, another one
  // may see: nothing is tested then.
  seen(camera, apart = false) {
    const { fine } = this;
    if (!fine.models) {
      camera.updateWorldMatrix(true, false);
      frustum.setFromProjectionMatrix(toClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (apart) this.occlusion.reset(); else this.occlusion.update(camera, frustum);
      this.trees.placeSeen(frustum, this.occlusion, camera.position);
    }
    this.showSeen(camera, fine.models ? null : frustum);
    this.lists?.(camera.position);
  }

  // Draws what is seen from there, or everything. camera: where the camera is, see update()
  look(eye, camera = eye) {
    const from = (p) => (p && this.sight?.from(p.x, -p.z, p.y)) ?? null;
    let row = from(eye);
    if (row && this.mirror?.visible) row = both(row, this.sight.from(MIRROR.x + 40, 2743, 81)); // and what the mirror sees
    const other = row !== this.row, seen = this.boxLists.of(row), view = this.mirror?.visible ? null : camera;
    if (other) {
      this.row = row;
      this.pieces?.show(row);
      if (this.sight) this.occlusion.look(row, this.sight);
    }
    const moved = (a, b) => !a !== !b || a?.distanceTo(b) > MOVE;
    if (other || moved(eye, this.eye) || moved(view, this.view)) {
      this.eye = eye?.clone() ?? null;
      this.view = view?.clone() ?? null;
      for (const walls of this.walls) walls.show(seen, eye, view);
    }
    else if (eye && this.was) { // where it will be in half a second
      const next = from(ahead.copy(eye).sub(this.was).multiplyScalar(30).add(eye));
      if (next !== row) this.boxLists.prepare(next);
    }
    this.was = eye && (this.was ?? new THREE.Vector3()).copy(eye);
  }

  // The furniture of the rooms from close enough, and in low quality only what no wall hides. view: what the camera takes in, to
  // leave out what is wholly beside or behind it. Whoever stands in a building is inside the sphere around each of its walls,
  // the only thing that three.js looks at. The rooms of the halls of residence are the fullest of the campus: their furniture is
  // drawn behind the panes only for whoever walks along them.
  showSeen(camera, view = null) {
    const { x, y: z, z: south } = camera.position, eye = [x, -south, z], inside = (box) => eye.every((v, k) => v > box[k] && v < box[k + 3]);
    for (const { mesh, afar, near, beyond, far, from, home, test, boxes } of this.shown) {
      const { boundingSphere: { center, radius }, boundingBox } = mesh.geometry, away = boundingBox.distanceToPoint(camera.position), passing = home && !(x > home[0] && -south > home[1] && x < home[2] && -south < home[3]);
      mesh.visible = !test?.hidden && sees(this.row, boxes) && (far || (passing ? away < 900 : center.distanceTo(camera.position) < 1500 + radius)) && (!from || from.some(inside)) && (!view || view.intersectsBox(mesh.geometry.boundingBox));
      if (afar) mesh.geometry.setDrawRange(...(away > afar ? beyond : near));
    }
    for (const { mesh, room } of this.walls) mesh.visible = !view || view.intersectsBox(room);
    if (!this.fine.models) for (const { mesh, test } of this.details) mesh.visible = !test.hidden;
    for (const door of this.doors) {
      const { hinges, test } = door, whole = !!this.fine.models, away = test.box.distanceToPoint(camera.position), near = whole || away < HANDLES;
      if (test.valid && !test.waiting) door.behind = test.hidden; // its last answer, until the next one
      const seen = whole || !(test.out || (away > WAITS ? door.behind ?? true : test.hidden));
      for (const { userData: { handles } } of hinges) if (handles) handles.visible = near;
      for (const h of hinges) h.visible = seen;
    }
  }

  // All that showSeen() may hide.
  kept() { return [...this.shown, ...this.details, ...this.walls].map(({ mesh }) => mesh).concat(this.doors.flatMap(({ hinges }) => hinges.flatMap((h) => [h, h.userData.handles ?? []].flat()))); }

  showAll() {
    this.look(null);
    for (const o of this.kept()) o.visible = true;
    this.trees.place(null);
  }
}
