// Phones close a page that takes too much memory ("un problème récurrent est survenu", says Safari). What the graphics
// card has received is let go of here: otherwise the page keeps a second copy of every picture and every vertex, for
// nothing. They cannot be sent again: when the browser takes the graphics card away, the page starts over (main.js).
import * as THREE from '/vendor/three.module.js';

function letGo() { this.array = new this.array.constructor(0); } // called by three.js, on what was just sent

// The vertices of a geometry that will not change, to be read no more once it has been drawn.
export function sentOnce(geometry) {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere(); // three.js would look for it later
  for (const a of [geometry.index, ...Object.values(geometry.attributes)]) if (a && a.usage === THREE.StaticDrawUsage) a.onUpload(letGo);
  return geometry;
}

// Sends them now, by drawing them on a single pixel (three.js has nothing else for that), rather than all at once in the
// first frame: what is let go of here makes room for what is modelled next.
let pixel = null;
export function send(renderer, geometries) {
  pixel ??= { target: new THREE.WebGLRenderTarget(1, 1), scene: new THREE.Scene(), camera: new THREE.Camera(), material: new THREE.MeshBasicMaterial() };
  for (const g of geometries) { const mesh = new THREE.Mesh(g, pixel.material); mesh.frustumCulled = false; pixel.scene.add(mesh); }
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(pixel.target);
  renderer.render(pixel.scene, pixel.camera);
  renderer.setRenderTarget(before);
  pixel.scene.clear();
}

// Prepares the shaders of what is in group, for the lights of scene, without drawing it: several at once, while the page does
// something else. Tells when they are all ready. like: the target of the game: another format makes another shader.
export function askFor(renderer, group, camera, like, scene = group) {
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(like);
  const ready = renderer.compileAsync(group, camera, scene);
  renderer.setRenderTarget(before);
  return ready;
}

// Draws everything there is, seen or not, in a corner nobody looks at: a phone prepares each material the first time it is
// drawn, and that would show as jolts along the way. like: the target of the game, for the same format. except: left out
export function drawOnce(renderer, scene, camera, like, except) {
  const target = new THREE.WebGLRenderTarget(16, 16, { type: like.texture.type, samples: like.samples, depthTexture: like.depthTexture && new THREE.DepthTexture(16, 16, like.depthTexture.type) });
  const were = [];
  scene.traverse((o) => { were.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
  except.visible = false;
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(before);
  for (const [o, visible, culled] of were) { o.visible = visible; o.frustumCulled = culled; }
  target.dispose();
}

// What draws a picture that will be sent once. The processor holds it: when the graphics card runs short, the browser empties
// the canvases it keeps there, and the wall would stay black.
export function paper(width, height) {
  return Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
}

// The canvas or the photo of a texture that will not change. With a renderer, sends it at once: a page that draws all its
// pictures before it shows the first one needs room for all of them.
export function pictureSentOnce(texture, renderer = null) {
  texture.onUpdate = () => {
    const { image } = texture;
    if (image instanceof ImageBitmap) image.close();
    else if (image instanceof HTMLCanvasElement) image.width = image.height = 0; // Safari counts canvases, and waits before it frees them
    else { texture.image = null; texture.mipmaps = []; }
  };
  if (renderer) renderer.initTexture(texture);
  return texture;
}

const bytes = (list, n, stride, of, scale) => {
  const out = new of(n * stride), size = list.length / n;
  for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * stride + k] = Math.round(list[i * size + k] * scale);
  return out;
};
// Unit vectors on four bytes instead of twelve; places in the lightmap, from 0 to 1, on four instead of eight.
export const directions = (list) => new THREE.BufferAttribute(bytes(list, list.length / 3, 4, Int8Array, 127), 4, true);
// Where a texture goes to the right on a face, and the side its top is on, 1 or -1: the normal gives the rest. n, s, t: of the face in the map.
export const tangents = (list) => new THREE.BufferAttribute(bytes(list, list.length / 4, 4, Int8Array, 127), 4, true);
export const handOf = (n, s, t) => ((n[1] * s[2] - n[2] * s[1]) * t[0] + (n[2] * s[0] - n[0] * s[2]) * t[1] + (n[0] * s[1] - n[1] * s[0]) * t[2] > 0 ? -1 : 1);
// Places in a picture that repeats: half as many bytes, exact to an eighth of a unit up to 256.
export function repeats(list) {
  const halves = new Uint16Array(list.length);
  for (let i = 0; i < halves.length; i++) halves[i] = THREE.DataUtils.toHalfFloat(list[i]);
  return new Halves(halves, 2);
}
// three.js decodes them in getX and getY only: whoever reads with getComponent (tools/scene/export.mjs) got the bits
class Halves extends THREE.Float16BufferAttribute {
  getComponent(i, k) { return THREE.DataUtils.fromHalfFloat(super.getComponent(i, k)); }
}
export const places = (list) => new THREE.BufferAttribute(bytes(list, list.length / 2, 2, Uint16Array, 65535), 2, true);

// A list of numbers on four bytes each. An ordinary list takes eight, and as much again each time it grows.
export class Numbers {
  constructor(of = Float32Array) { this.list = new of(1024); this.length = 0; }
  push(...values) {
    if (this.length + values.length > this.list.length) { const more = new this.list.constructor(this.list.length * 2); more.set(this.list); this.list = more; }
    for (const v of values) this.list[this.length++] = v;
  }
  // The list at its right size.
  done() { return this.list.slice(0, this.length); }
}
