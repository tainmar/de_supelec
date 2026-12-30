// Blades of grass on the lawns around the camera (high quality only). They are drawn where the map has a lawn, take
// the light of the lightmap under them, and shrink with distance until the texture alone remains.
import * as THREE from '/vendor/three.module.js';
import { FACE_INTS, FACE_FLOATS } from '/shared/mapdata.js';
import { baseTextureName } from './textures.js';
import { HAZE } from './surface.js';
import { SUN_GLSL } from './sun.js';
import { FINE_GLSL } from './fine.js';
import { dressed } from './evening.js';

const CELL = 96, REACH = 460, PER_CELL = 100, BLADES = 5, MAX = 9000;

const VERT = /* glsl */`
uniform float time;
uniform vec3 eye;
attribute vec4 root; // place, and a random number
attribute vec2 rootLm;
varying vec2 vLm;
varying float vUp;
varying float vTone;
varying vec3 vWorld;
void main() {
  float a = root.w * 6.2831853, far = distance(root.xyz, eye) / ${REACH.toFixed(1)};
  float tall = (0.65 + fract(root.w * 37.0) * 0.7) * smoothstep(1.0, 0.55, far);
  vec3 p = vec3(position.x * cos(a) - position.z * sin(a), position.y * tall, position.x * sin(a) + position.z * cos(a));
  p.xz *= 1.0 + far * 1.5;
  p.xz += position.y * position.y * 0.045 * vec2(sin(time * 1.6 + root.x * 0.02), cos(time * 1.3 + root.z * 0.02)) * 0.6;
  vLm = rootLm;
  vUp = position.y / 5.0;
  vTone = fract(root.w * 91.0);
  vWorld = root.xyz + p;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;
const FRAG = /* glsl */`
uniform sampler2D lightmap;
uniform vec3 sunDir;
varying vec2 vLm;
varying float vUp;
varying float vTone;
varying vec3 vWorld;
${HAZE}
${SUN_GLSL}
${FINE_GLSL}
void main() {
#ifdef EVENING
  vec3 lm = fineLight(texture2D(lightmap, vLm).rgb);
#else
  vec3 lm = pow(texture2D(lightmap, vLm).rgb, vec3(0.78)) * 1.18 + 0.012;
#endif
  vec3 c = mix(vec3(0.075, 0.115, 0.022), mix(vec3(0.17, 0.235, 0.05), vec3(0.27, 0.25, 0.09), vTone * vTone), vUp);
  vec3 V = cameraPosition - vWorld;
  float dist = length(V), lit = sunlit(vWorld, vec3(0.0, 1.0, 0.0));
  c *= 1.0 + 1.1 * lit * vUp * pow(max(dot(-V / dist, sunDir), 0.0), 3.0);
  gl_FragColor = vec4(haze(c * (lm + sunLight * lit * sunDir.y * (0.6 + 0.5 * vUp)), -V / dist, dist, sunDir), 1.0);
}`;

function tuft() {
  const pos = [];
  for (let i = 0; i < BLADES; i++) {
    const a = i * 2.4, d = 1.2 + (i % 3) * 1.5, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 0.28, h = 3.4 + (i * 1.7) % 2, lx = Math.cos(a * 1.7) * 1.3, lz = Math.sin(a * 1.7) * 1.3;
    pos.push(x - w * Math.sin(a), 0, z + w * Math.cos(a), x + w * Math.sin(a), 0, z - w * Math.cos(a), x + lx, h, z + lz);
  }
  return new THREE.Float32BufferAttribute(pos, 3);
}

export class Grass {
  constructor(map, atlas, soil, sun, sunDir, time) {
    this.soil = soil;
    this.faces = new Map(); // cell -> faces of the ground over it, lawn or not
    const { faceInts: I, faceFloats: F, verts } = map, m = map.models[0];
    for (let fi = m.firstface; fi < m.firstface + m.numfaces; fi++) {
      const io = fi * FACE_INTS, fo = fi * FACE_FLOATS, lp = atlas.pos.get(fi);
      if (!lp || F[fo + 2] < 0.7) continue;
      const lawn = baseTextureName(map.textures[I[io + 2]].name) === 'grass';
      const pts = Array.from({ length: I[io + 1] }, (_, k) => [0, 1, 2].map((c) => verts[(I[io] + k) * 3 + c]));
      const n = [F[fo], F[fo + 1], F[fo + 2]], d = n[0] * pts[0][0] + n[1] * pts[0][1] + n[2] * pts[0][2];
      const lm = (o, off, size) => [F[fo + o] * lp.k / size, F[fo + o + 1] * lp.k / size, F[fo + o + 2] * lp.k / size, (F[fo + o + 3] * lp.k + off + 0.5) / size];
      const face = { lawn, pts, n, d, u: lm(11, lp.x, atlas.W), v: lm(15, lp.y, atlas.H) };
      const range = (k) => [Math.floor(Math.min(...pts.map((p) => p[k])) / CELL), Math.floor(Math.max(...pts.map((p) => p[k])) / CELL)];
      const [x0, x1] = range(0), [y0, y1] = range(1);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const key = x + ',' + y;
        if (!this.faces.has(key)) this.faces.set(key, []);
        this.faces.get(key).push(face);
      }
    }
    this.cells = new Map(); // cell -> tufts already placed
    const g = this.geometry = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', tuft());
    this.root = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.rootLm = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('root', this.root);
    g.setAttribute('rootLm', this.rootLm);
    g.instanceCount = 0;
    this.eye = { value: new THREE.Vector3() };
    const mat = new THREE.ShaderMaterial({ uniforms: { ...sun.uniforms, lightmap: { value: atlas.tex }, sunDir: { value: sunDir }, time, eye: this.eye }, defines: dressed(), vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  // Tufts of a cell: x, y, z, random, and place in the lightmap.
  grow(cx, cy) {
    const key = cx + ',' + cy;
    let out = this.cells.get(key);
    if (out) return out;
    out = [];
    const faces = this.faces.get(key), { data, w, area } = this.soil;
    let s = (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663)) >>> 0;
    const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    if (faces) for (let i = 0; i < PER_CELL; i++) {
      const x = (cx + r()) * CELL, y = (cy + r()) * CELL, luck = r(), w0 = r();
      if (data[Math.floor((y - area.y) / 100) * w + Math.floor((x - area.x) / 100)] / 255 * 1.6 > luck) continue; // dead leaves
      let best = null, top = -Infinity; // the lawn there, unless a path is laid over it
      for (const face of faces) {
        const { pts, n, d } = face;
        let inside = true;
        for (let k = 0, sign = 0; k < pts.length && inside; k++) {
          const a = pts[k], b = pts[(k + 1) % pts.length], c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
          if (Math.abs(c) > 1e-3) { if (sign && Math.sign(c) !== sign) inside = false; sign = Math.sign(c); }
        }
        if (!inside) continue;
        const z = (d - n[0] * x - n[1] * y) / n[2];
        if (z > top) { top = z; best = face; }
      }
      if (!best?.lawn) continue;
      const at = (o) => o[0] * x + o[1] * y + o[2] * top + o[3];
      out.push(x, y, top, w0, at(best.u), at(best.v));
    }
    if (this.cells.size > 1500) this.cells.clear();
    this.cells.set(key, out);
    return out;
  }

  update(camera, on) {
    const { x, y: height, z } = camera.position, R = Math.ceil(REACH / CELL), cx = Math.floor(x / CELL), cy = Math.floor(-z / CELL);
    this.mesh.visible = on && this.faces.size > 0;
    if (!this.mesh.visible) return;
    this.eye.value.copy(camera.position);
    const here = cx + ',' + cy;
    if (here === this.here) { this.mesh.visible = this.geometry.instanceCount > 0; return; }
    this.here = here;
    let n = 0;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      if (Math.hypot(i, j) > R + 0.5) continue;
      const t = this.grow(cx + i, cy + j);
      for (let k = 0; k < t.length && n < MAX; k += 6) {
        if (Math.abs(t[k + 2] - height) > REACH) continue;
        this.root.array.set([t[k], t[k + 2], -t[k + 1], t[k + 3]], n * 4);
        this.rootLm.array.set([t[k + 4], t[k + 5]], n * 2);
        n++;
      }
    }
    this.root.needsUpdate = this.rootLm.needsUpdate = true;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }
}
