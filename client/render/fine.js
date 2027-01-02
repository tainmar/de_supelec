// The light of a campus late on a fine afternoon, computed ahead by tools/scene/bake.mjs: on its walls and floors
// (walls.webp: all the light but the sun; sun.webp: how much of the sun arrives), and in the air, for what stands or
// walks there (air.webp: the average, the side it comes from, and how much of the sky is seen).
import * as THREE from '/vendor/three.module.js';
import { areaOf } from './area.js';
import { WIDTH, fineLayout, finePoints } from './fine-layout.js';
import { PRINTS, SHINES } from './fine-print.js';

const DIM = 0.05, RANGE = 4, STEEP = 1.5, TINT = 3, STOPS = Math.log2(RANGE / DIM); // as in tools/scene/finish.py

// Where a coordinate falls among the points of an axis, which are not all at the same distance: airAlong has the parts of the
// three axes one after the other, [from, length, 1 / step], and nothing where a campus has fewer.
const PARTS = [5, 3, 1];
const along = (axis, v) => { const first = axis && PARTS.slice(0, axis).reduce((a, b) => a + b); return `(${Array.from({ length: PARTS[axis] }, (_, i) => `clamp(${v} - airAlong[${first + i}].x, 0.0, airAlong[${first + i}].y) * airAlong[${first + i}].z`).join(' + ')})`; };
export const airAlong = (air) => air.flatMap((parts, axis) => Array.from({ length: PARTS[axis] }, (_, i) => { const [from, to, step] = parts[i] ?? [0, 0, 1]; return new THREE.Vector3(from, to - from, 1 / step); }));
// fineLight(c): the light that a colour of these pictures stands for. See packed in tools/scene/finish.py.
export const FINE_GLSL = /* glsl */`
vec3 fineLight(vec3 c) { return exp2(mix(vec3(dot(c, vec3(0.25, 0.5, 0.25))), c, ${(1 / TINT).toFixed(6)}) * ${STOPS.toFixed(6)}) * ${DIM}; }`;
// The same, for three bytes.
export const lightOf = (...bytes) => {
  const grey = 0.25 * bytes[0] + 0.5 * bytes[1] + 0.25 * bytes[2];
  return bytes.map((c) => 2 ** ((grey + (c - grey) / TINT) / 255 * STOPS) * DIM);
};
// airPlace(p): a point of the world in the pictures of the air. airLight(p, n): what a surface at p turned to n receives.
export const AIR_GLSL = FINE_GLSL + /* glsl */`
uniform highp sampler3D airMean; // alpha: how much of the sky is seen
uniform highp sampler3D airSlope;
uniform vec3 airAlong[${PARTS.reduce((a, b) => a + b)}];
uniform vec3 airSize; // how many points along each axis
vec3 airPlace(vec3 p) { return (vec3(${along(0, 'p.x')}, ${along(1, '-p.z')}, ${along(2, 'p.y')}) + 0.5) / airSize; }
vec3 airFrom(vec3 at) { vec3 s = (texture(airSlope, at).xyz * 2.0 - 1.0) * ${STEEP.toFixed(1)}; return vec3(s.x, s.z, -s.y); }
vec3 airLight(vec3 p, vec3 n) {
  vec3 at = airPlace(p);
  return fineLight(texture(airMean, at).rgb) * max(1.0 + dot(airFrom(at), n), 0.05);
}`;

export const folderOf = (id) => (id === 'campus' ? '' : `${id}/`); // in client/assets/light

// Always asked for again: the browser may still hold the light of the version before, in which each face lies somewhere else.
export const fetched = async (name) => {
  const r = await fetch(`/client/assets/light/${name}.webp`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${r.status} ${name}`);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
};
const picture = (image, format, colorSpace) => {
  const t = new THREE.Texture(image, undefined, undefined, undefined, THREE.LinearFilter, THREE.LinearFilter, format);
  Object.assign(t, { flipY: false, generateMipmaps: false, colorSpace, unpackAlignment: 1, needsUpdate: true });
  t.onUpdate = () => image.close();
  return t;
};

export class FineLight {
  // The light, once it is there. null: none, or one computed for another map; the campus is then drawn as before.
  // map: a promise of the map; the pictures come at the same time. id: its name in shared/maps.js.
  static async load(map, id) {
    const unlit = /[?&]vitrine=unlit/.test(location.search); // for tools/scene/export.mjs: there may be none yet
    const pictures = unlit ? [] : Promise.all(['walls', 'sun', 'air'].map((name) => fetched(folderOf(id) + name)));
    if (!unlit) pictures.catch(() => {});
    try {
      const area = areaOf(await map), layout = fineLayout(await map), [nx, ny, nz] = finePoints(area).map((a) => a.length);
      if (unlit) return new FineLight(id, area, layout, ...[[1, 1], [1, 1], [nx * 3, ny * nz]].map((size) => { const c = new OffscreenCanvas(...size); c.getContext('2d'); return c.transferToImageBitmap(); }));
      if (layout.print !== PRINTS[id]) throw new Error('the map has changed since its light was computed: npm run light');
      return new FineLight(id, area, layout, ...await pictures);
    } catch (e) { console.warn(e.message); return null; }
  }

  constructor(id, area, { faces, height }, walls, sun, air) {
    Object.assign(this, { id, area, shines: SHINES[id] ?? [], size: finePoints(area).map((a) => a.length) });
    // in place of the lightmaps of the map: where each face lies, k samples for each one of the map
    this.atlas = { tex: picture(walls, THREE.RGBAFormat, THREE.NoColorSpace), W: WIDTH, H: height, pos: faces };
    const [nx, ny, nz] = this.size, c = new OffscreenCanvas(air.width, air.height), x = c.getContext('2d', { willReadFrequently: true }), n = nx * ny * nz;
    x.drawImage(air, 0, 0);
    air.close();
    const { data } = x.getImageData(0, 0, c.width, c.height), mean = new Uint8Array(n * 4), slope = new Uint8Array(n * 4);
    this.level = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const at = Math.floor(i / nx) * c.width + i % nx, m = at * 4, s = (at + nx) * 4;
      for (let k = 0; k < 3; k++) { mean[i * 4 + k] = data[m + k]; slope[i * 4 + k] = data[s + k]; }
      mean[i * 4 + 3] = data[(at + 2 * nx) * 4 + 1];
      const [red, green, blue] = lightOf(data[m], data[m + 1], data[m + 2]);
      this.level[i] = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    }
    const volume = (values, colorSpace) => Object.assign(new THREE.Data3DTexture(values, nx, ny, nz), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace, needsUpdate: true });
    this.uniforms = { fineSun: { value: picture(sun, THREE.RedFormat, THREE.NoColorSpace) }, airMean: { value: volume(mean, THREE.NoColorSpace) }, airSlope: { value: volume(slope, THREE.NoColorSpace) }, airAlong: { value: airAlong(area.air) }, airSize: { value: new THREE.Vector3(nx, ny, nz) } };
  }

  // What smooth surfaces reflect, for those who do not draw it themselves
  async loadShine() {
    const image = await fetched(`${folderOf(this.id)}shine`), t = new THREE.Texture(image, undefined, undefined, undefined, THREE.LinearFilter, THREE.LinearFilter);
    Object.assign(t, { flipY: false, generateMipmaps: false, needsUpdate: true });
    t.onUpdate = () => image.close();
    return t;
  }

  // The air at a point of the map, without the sun: how bright it is, and how much of the sky is seen from there (0 to 1).
  air(...p) {
    const [i, j, k] = p.map((v, a) => { let q = 0; for (const [from, to, step] of this.area.air[a]) q += Math.min(Math.max(v - from, 0), to - from) / step; return Math.round(q); });
    const at = i + this.size[0] * (j + this.size[1] * k);
    return { bright: this.level[at], sky: this.uniforms.airMean.value.image.data[at * 4 + 3] / 255 };
  }

  bright(...p) { return this.air(...p).bright; }

  dispose() { this.atlas.tex.dispose(); for (const u of Object.values(this.uniforms)) u.value.dispose?.(); }
}
