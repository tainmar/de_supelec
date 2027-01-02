// Outdoor trees (env_tree and env_shrub entities). The map only holds a plain prism for each trunk, for the collisions: here the trunk
// spreads into limbs, branches and twigs, and the twigs carry sprays of leaves. Drawn in instanced calls, with fewer and
// larger sprays far away.
import * as THREE from '/vendor/three.module.js';
import { crown } from '/shared/mapdata.js';
import { paper } from './memory.js';
import { photoMaterial } from './materials.js';
import { HAZE } from './surface.js';
import { SUN_GLSL } from './sun.js';
import { dressed } from './evening.js';

const NEAR = 1500; // within this distance the trees have all their leaves
const FAR = 4000; // beyond this one, a hundred metres, a phone draws a third of the simple version
const SIMPLE = 6, SIMPLEST = 18; // see thin, below
// limbs, boughs of each limb, sprays of each bough; spray: half its length, relative to the radius of the crown.
export const KINDS = {
  oak: { variants: 3, limbs: 11, boughs: 7, sprays: 24, spray: 0.115, needles: 0 },
  pine: { variants: 1, limbs: 60, boughs: 5, sprays: 6, spray: 0.15, needles: 1 },
  willow: { variants: 1, limbs: 26, boughs: 6, sprays: 14, spray: 0.24, needles: 0 }, // its sprays hang
  bush: { variants: 2, limbs: 34, boughs: 7, sprays: 16, spray: 0.13, needles: 1 }, // clipped, thick from the foot up
  thuja: { variants: 2, limbs: 74, boughs: 4, sprays: 10, spray: 0.18, needles: 1 }, // an egg, closed down to the ground
  poplar: { variants: 1, limbs: 34, boughs: 3, sprays: 9, spray: 0.3, needles: 0 },
};

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Tree of unit height, foot at the origin. thin: keep one spray out of that many, larger.
// Normals of the leaves point out of the crown and of their bough: the light wraps around them.
// depth: 0 in the heart of the crown, where little light gets in, 1 on the outside.
export function grow(kind, { limbs, boughs, sprays, spray, needles }, seed, thin) {
  const { r: R, z0, z1 } = crown(kind, 1), r = rng(kind.length * 97 + seed * 1013), mid = (z0 + z1) / 2, half = (z1 - z0) / 2;
  const wood = { pos: [], nrm: [], uv: [], depth: [], idx: [] }, leaf = { pos: [], nrm: [], uv: [], depth: [], tone: [], idx: [] };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), at = V(), a1 = V(), a2 = V(), d = V(), n = V();
  // bent tube through the points, from one radius to the other. A hundred metres away, only the trunk bends
  const tube = (pts, r0, r1, sides, foot = 0) => {
    const curve = new THREE.CatmullRomCurve3(pts), N = pts.length > 2 ? (thin === SIMPLEST ? foot ? 2 : 1 : thin > 1 ? 3 : 7) : 2, base = wood.pos.length / 3, len = curve.getLength();
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      curve.getPoint(t, at); curve.getTangent(t, d);
      a1.set(0, 0, 1).cross(d); if (a1.lengthSq() < 1e-4) a1.set(1, 0, 0);
      a1.normalize(); a2.crossVectors(d, a1);
      for (let k = 0; k <= sides; k++) {
        const w = (k / sides) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w);
        const flare = foot ? 1 + foot * Math.exp(-t * 14) * (0.7 + 0.5 * Math.sin(w * 5 + seed)) : 1, q = (r0 + (r1 - r0) * t ** 0.8) * flare;
        n.copy(a1).multiplyScalar(c).addScaledVector(a2, s);
        wood.pos.push(at.x + n.x * q, at.y + n.y * q - (foot && !i ? 0.06 : 0), at.z + n.z * q); // the foot goes into the ground: on a slope, one would see under it
        wood.nrm.push(n.x, n.y, n.z);
        wood.uv.push((k / sides) * Math.max(1, Math.round(r0 * 45)), t * len * 6);
        wood.depth.push(Math.min(1, Math.hypot(at.x / R, (at.y - mid) / half, at.z / R)));
        if (i < N && k < sides) { const b = base + i * (sides + 1) + k, u = sides + 1; wood.idx.push(b, b + 1, b + u + 1, b, b + u + 1, b + u); }
      }
    }
  };
  const e = V(), side = V(), up = V(), out = V(), heart = V(0, mid, 0);
  let count = 0;
  const fold = thin > 1 ? 2 : 1;
  // foot, direction, middle of the bough: a folded card, bent downwards. Flat when there are few of them: eight triangles become two
  const hang = (p, dir, bough) => {
    const which = count++;
    if (which % Math.min(thin, SIMPLE)) return;
    if (which % thin) { for (let i = 0; i < 6; i++) r(); return; } // so that what follows is where it is in the simple version
    const s = R * spray * (0.75 + r() * 0.5) * (thin === SIMPLEST ? 3 : thin > 1 ? Math.sqrt(thin) * 0.95 : 1), w = s * (needles ? 0.62 : 0.8), droop = 0.15 + r() * 0.4, tone = r(), base = leaf.pos.length / 3;
    side.set(r() - 0.5, (r() - 0.5) * 0.7, r() - 0.5).cross(dir).normalize();
    up.crossVectors(side, dir).normalize();
    for (let j = 0; j < 3; j += fold) for (let i = -1; i <= 1; i += fold) {
      const v = j / 2;
      e.copy(p).addScaledVector(dir, v * 2 * s).addScaledVector(side, i * w).addScaledVector(up, (Math.abs(i) * 0.3 - 0.1) * w);
      e.y -= droop * s * v * v;
      out.copy(e).sub(heart); out.set(out.x / R, out.y / half, out.z / R);
      const deep = Math.min(1, out.length());
      n.copy(e).sub(bough).normalize().multiplyScalar(0.7).add(out.normalize().multiplyScalar(0.8)).addScaledVector(side, i * 0.3).normalize();
      leaf.pos.push(e.x, e.y, e.z); leaf.nrm.push(n.x, n.y, n.z);
      leaf.uv.push((needles + (i + 1) / 2) / 2, v); leaf.depth.push(deep); leaf.tone.push(tone);
    }
    const row = fold > 1 ? 2 : 3;
    for (const q of fold > 1 ? [0] : [0, 1, 3, 4]) { const b = base + q; leaf.idx.push(b, b + 1, b + row + 1, b, b + row + 1, b + row); }
  };
  const lean = V((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.03), trunk = (t) => V(lean.x * t * t * 2, t, lean.z * t * t * 2);
  const round = kind === 'oak' || kind === 'bush', topOf = kind === 'thuja' ? 0.25 : round ? 0.62 : 0.97, thick = kind === 'thuja' ? 0.014 : 0.03;
  tube([trunk(0), trunk(topOf * 0.35), trunk(topOf * 0.7), trunk(topOf)], thick, round ? 0.011 : 0.002, thin === SIMPLEST ? 4 : thin > 1 ? 7 : 12, 0.45);
  for (let i = 0; i < limbs; i++) {
    const turn = i * 2.39996 + r() * 0.5, f = (i + 0.5) / limbs;
    const from = V(), to = V(), c = Math.cos(turn), s = Math.sin(turn);
    let reach, len;
    if (kind === 'thuja') { // the widest at a third of its height. One limb out of three stays inside, so that one does not see through
      const less = thin > 1 ? 0.8 : 1; // its fewer fans are larger, and go further
      const t = 0.01 + 0.99 * f ** 1.5, w = (t < 0.35 ? 0.75 + 0.25 * Math.sin((t / 0.35) * Math.PI / 2) : Math.cos(((t - 0.35) / 0.65) * Math.PI / 2)) * (i % 3 ? 0.76 + r() * 0.08 : 0.4) * less;
      from.copy(trunk(t * 0.7));
      to.set(c * w * R, t * (thin > 1 ? 0.76 : 0.84), s * w * R);
      reach = R * 0.3;
    } else if (round) {
      const y = 1 - 2 * f, w = Math.sqrt(1 - y * y), k = 0.6 + r() * 0.16;
      from.copy(trunk(0.27 + (y * 0.5 + 0.5) * 0.33));
      to.set(c * w * k * R, mid + y * k * half, s * w * k * R);
      if (kind === 'bush') { const q = (0.92 + r() * 0.06) * Math.min(1, 1.25 - 0.95 * (to.y / 1)); to.x = c * q * R * Math.min(1, w + 0.35) * 0.86; to.z = s * q * R * Math.min(1, w + 0.35) * 0.86; }
      len = kind === 'bush' ? 0.3 : 0.34; reach = R * len;
    } else {
      const h = z0 + (z1 - z0) * (kind === 'pine' ? f ** 0.85 : f) * 0.96, w = kind === 'pine' ? (1 - f) * 0.82 + 0.06 : Math.sin(Math.min(1, f * 1.25 + 0.12) * 2.6) * 0.62 + 0.1;
      from.copy(trunk(h));
      to.set(c * w * R, h + (kind === 'pine' ? -0.03 * w : 0.11), s * w * R);
      reach = R * (kind === 'pine' ? 0.12 + 0.17 * w : 0.3);
    }
    const bend = V().lerpVectors(from, to, 0.5);
    bend.y += round ? -0.02 + r() * 0.05 : 0.012;
    if (kind !== 'thuja') tube([from, bend, to], round ? 0.0105 : 0.004, 0.0028, thin === SIMPLEST ? 3 : thin > 1 ? 4 : 6);
    for (let b = 0; b < boughs; b++) {
      const y = 1 - 2 * ((b + 0.5) / boughs), w = Math.sqrt(1 - y * y), t = b * 2.39996 + r(), bough = V();
      if (kind === 'pine') bough.lerpVectors(from, to, (b + 1) / boughs).add(V(-s, 0, c).multiplyScalar((b % 2 ? 1 : -1) * reach * 0.35 * r()));
      else bough.set(Math.cos(t) * w * reach * 0.72, y * reach * 0.6, Math.sin(t) * w * reach * 0.72).add(to);
      if (thin === 1 && kind !== 'thuja') tube([bend.clone().lerp(to, 0.3 + r() * 0.7), bough], 0.0028, 0.0009, 4);
      for (let q = 0; q < sprays; q++) {
        const yy = 1 - 2 * ((q + 0.5) / sprays), ww = Math.sqrt(1 - yy * yy), tt = q * 2.39996 + r() * 0.8, dir = V(Math.cos(tt) * ww, yy * 0.8, Math.sin(tt) * ww);
        if (kind === 'pine') dir.set(c * 0.9 + (r() - 0.5) * 1.5, -0.15 + (r() - 0.5) * 0.5, s * 0.9 + (r() - 0.5) * 1.5);
        else if (kind === 'thuja') dir.set(c * 0.75 + (r() - 0.5) * 1.1, (0.75 + r() * 0.5) * Math.min(1, 0.4 + f * 4), s * 0.75 + (r() - 0.5) * 1.1); // its fans stand upright, but at the foot
        else if (kind === 'willow') dir.set(c * 0.3 + (r() - 0.5) * 0.7, -1.6 - r(), s * 0.3 + (r() - 0.5) * 0.7);
        dir.normalize();
        hang(V().copy(bough).addScaledVector(dir, reach * (kind === 'pine' ? 0.05 : 0.1 + r() * 0.2)), dir, bough);
      }
    }
  }
  return [leaf, wood].map((g) => {
    const out = new THREE.BufferGeometry();
    for (const [name, size, list] of [['position', 3, g.pos], ['normal', 3, g.nrm], ['uv', 2, g.uv], ['depth', 1, g.depth], ['tone', 1, g.tone ?? g.depth]]) out.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    out.setIndex(g.idx);
    return out;
  });
}

// Two sprays side by side, growing upwards: broad lobed leaves along a twig, and needles.
function leafSheet() {
  const S = 512, c = paper(S * 2, S), r = rng(31);
  c.lineCap = 'round';
  const leaf = (x, y, a, len) => {
    c.save(); c.translate(x, y); c.rotate(a);
    const h = 74 + r() * 22, l = 25 + r() * 15, edge = [];
    for (let i = 0; i <= 26; i++) { const t = i / 26; edge.push([t * len, Math.sin(Math.PI * t ** 0.8) * len * (0.27 + 0.055 * Math.sin(t * 27))]); }
    c.beginPath(); c.moveTo(0, 0);
    for (const [u, v] of edge) c.lineTo(u, -v);
    for (const [u, v] of edge.toReversed()) c.lineTo(u, v);
    c.closePath();
    const g = c.createLinearGradient(0, -len * 0.3, 0, len * 0.3);
    g.addColorStop(0, `hsl(${h},40%,${l + 5}%)`); g.addColorStop(0.5, `hsl(${h},38%,${l}%)`); g.addColorStop(1, `hsl(${h + 4},42%,${l - 6}%)`);
    c.fillStyle = g; c.fill();
    c.strokeStyle = `hsla(${h - 6},45%,${l + 9}%,0.6)`; c.lineWidth = 1.1; c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.95, 0);
    for (let t = 0.18; t < 0.85; t += 0.15) for (const s of [-1, 1]) { c.moveTo(t * len, 0); c.lineTo((t + 0.14) * len, s * len * 0.2 * Math.sin(Math.PI * t)); }
    c.stroke(); c.restore();
  };
  const twig = (x0, y0, x1, y1, w) => { c.strokeStyle = '#4a3a26'; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 + 12, (y0 + y1) / 2, x1, y1); c.stroke(); };
  const sprig = (x0, y0, a, len, n) => {
    twig(x0, y0, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len, 4);
    for (let i = 0; i < n; i++) { const t = 0.2 + 0.8 * (i / (n - 1)), s = i % 2 ? 1 : -1; leaf(x0 + Math.cos(a) * len * t, y0 + Math.sin(a) * len * t, a + s * (0.95 - t * 0.5) + (r() - 0.5) * 0.5, 50 + r() * 20); }
  };
  twig(256, 510, 256, 100, 7);
  for (let y = 440, s = 1; y > 120; y -= 58, s = -s) sprig(256, y, -Math.PI / 2 + s * (0.95 + r() * 0.2), 150 + r() * 55 - (440 - y) * 0.15, 6);
  sprig(256, 240, -Math.PI / 2, 190, 7);
  const needles = (x0, y0, a, len, size) => {
    twig(x0, y0, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len, 4);
    for (let i = 0; i < len * 0.8; i++) {
      const t = i / (len * 0.8), s = i % 2 ? 1 : -1, b = a + s * (0.75 + r() * 0.35), k = size * (0.75 + r() * 0.4) * (1 - t * 0.4), x = x0 + Math.cos(a) * len * t, y = y0 + Math.sin(a) * len * t;
      c.strokeStyle = `hsl(${105 + r() * 35},${26 + r() * 14}%,${17 + r() * 17}%)`; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * k, y + Math.sin(b) * k); c.stroke();
    }
  };
  needles(S + 256, 510, -Math.PI / 2, 460, 26);
  for (let y = 440, s = 1; y > 120; y -= 30, s = -s) needles(S + 256, y, -Math.PI / 2 + s * 0.95, 50 + (y - 60) * 0.42, 24);
  // the colour of the leaves goes on beyond their edge, so that the distant, averaged versions have no dark rim
  const img = c.getImageData(0, 0, S * 2, S), p = img.data;
  const mean = [0, 1].map((k) => { const m = [0, 0, 0, 0]; for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) { const o = (y * S * 2 + k * S + x) * 4; if (p[o + 3] > 200) { m[0] += p[o]; m[1] += p[o + 1]; m[2] += p[o + 2]; m[3]++; } } return m.map((v) => v / m[3]); });
  for (let o = 0, i = 0; o < p.length; o += 4, i++) { const m = mean[(i % (S * 2)) < S ? 0 : 1], a = p[o + 3] / 255; if (a < 0.99) for (let k = 0; k < 3; k++) p[o + k] = a > 0.5 ? p[o + k] : m[k]; }
  const map = new THREE.DataTexture(p, S * 2, S, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = true;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

const VERT = /* glsl */`
uniform float time;
attribute float depth;
attribute float tone;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vTone;
varying vec3 vWorld;
varying float vDepth;
varying float vLeaf;
void main() {
  vUv = uv;
  vN = normalize(mat3(instanceMatrix) * normal);
  vTone = instanceColor;
  vDepth = depth;
  vLeaf = tone;
  vec4 w = instanceMatrix * vec4(position, 1.0);
  // breeze: the whole crown leans a little, each tuft trembles on its own
  float h = position.y * position.y * position.y, k = instanceMatrix[3].x * 0.01 + instanceMatrix[3].z * 0.013;
  #ifndef WOOD
  w.y += sin(time * 2.9 + tone * 40.0 + k) * 0.8 * depth;
  #endif
  w.xz += h * vec2(sin(time * 0.9 + k), cos(time * 0.7 + k)) * 3.0 + vec2(sin(time * 2.3 + w.y * 0.05 + k), cos(time * 1.9 + w.x * 0.05)) * 0.9 * depth;
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */`
uniform sampler2D map;
#ifdef WOOD
uniform sampler2D relief;
#endif
uniform vec3 sunDir;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vTone;
varying vec3 vWorld;
varying float vDepth;
varying float vLeaf;
${HAZE}
${SUN_GLSL}
#ifdef EVENING
const vec3 SKY = vec3(0.42, 0.6, 1.0), BARK = vec3(0.6, 0.62, 0.56); // the wood under the leaves hardly sees the sky, but the grass and the leaves
#else
const vec3 SKY = vec3(0.8, 0.95, 1.05), BARK = vec3(0.95, 1.0, 1.0); // light of the sky on the leaves, and on the wood
#endif
void main() {
  vec4 t = texture2D(map, vUv);
  vec3 V = cameraPosition - vWorld;
  float dist = length(V);
  V /= dist;
  vec3 N = normalize(vN);
  float shut = mix(0.34, 1.0, smoothstep(0.3, 1.0, vDepth)); // sky seen from there
#ifdef WOOD
  vec2 bump = texture2D(relief, vUv).rg * 2.0 - 1.0;
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.01), N));
  N = normalize(N + T * bump.x * 0.9 + cross(N, T) * bump.y * 0.9);
  float sun = max(dot(N, sunDir), 0.0) * sunAt(vWorld + vN * 5.0 + sunDir * 6.0);
  vec3 c = t.rgb * (sun * sunLight + (0.3 + 0.35 * (N.y * 0.5 + 0.5)) * BARK * mix(1.0, shut, 0.6));
  gl_FragColor = vec4(haze(c, -V, dist, sunDir), 1.0);
#else
  // far away the averaged leaves let everything through: give them their thickness back
  vec2 px = vUv * vec2(textureSize(map, 0)), dx = dFdx(px), dy = dFdy(px);
  float level = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  float a = t.a * (1.0 + level * 0.25);
  // a card seen edge-on is only a streak
  a *= smoothstep(0.04, 0.25, abs(dot(normalize(cross(dFdx(vWorld), dFdy(vWorld))), V)));
  a = clamp((a - 0.42) / max(fwidth(a), 0.001) + 0.5, 0.0, 1.0); // sharp edge, smoothed by the multisampling
  if (a < 0.05) discard;
  float side = dot(N, sunDir);
  // the crown shades itself, and its neighbours
  float seen = 0.5 * (sunAt(vWorld + sunDir * 9.0) + sunAt(vWorld + sunDir * 30.0 + vec3(0.0, 5.0, 0.0)));
  float sun = (smoothstep(-0.35, 1.0, side) * 0.85 + 0.15) * seen;
  // light coming through the leaves, seen against the sun
  float through = (0.25 + 0.9 * pow(max(dot(-V, sunDir), 0.0), 2.0)) * seen;
  float sky = (N.y * 0.5 + 0.5) * shut;
  vec3 leaf = t.rgb * vTone * mix(vec3(0.72, 0.82, 0.66), vec3(1.18, 1.12, 0.95), vLeaf);
#ifdef EVENING
  leaf *= vec3(1.12, 1.0, 0.66);
  vec3 past = sunLight * vec3(1.5, 1.05, 0.24) * 0.42;
#else
  vec3 past = vec3(1.3, 1.25, 0.5) * 0.6;
#endif
  vec3 c = leaf * (sun * sunLight * 0.85 + (0.1 + sky * 0.6) * SKY + past * through);
  c += sunLight * pow(max(dot(reflect(-sunDir, N), V), 0.0), 10.0) * 0.035 * seen; // waxy shine
  gl_FragColor = vec4(haze(c, -V, dist, sunDir), a);
#endif
}`;

// light: small screens and slow machines, which never have all the leaves.
export class Trees {
  constructor(entities, sun, sunDir, time, light) {
    this.group = new THREE.Group();
    this.light = light;
    this.near = []; // per batch of trees: its detailed meshes and its simple ones
    const trees = entities.filter((e) => e.classname === 'env_tree' || e.classname === 'env_shrub'); // the second: out of reach, closes a gap; it has no trunk in the map, nor a shadow in its light
    if (!trees.length) return;
    const map = this.map = leafSheet(), bark = photoMaterial('bark'), r = rng(5), defines = dressed();
    const common = { ...sun.uniforms, sunDir: { value: sunDir }, time };
    const leaves = new THREE.ShaderMaterial({ uniforms: { ...common, map: { value: map } }, defines, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, alphaToCoverage: true });
    const wood = new THREE.ShaderMaterial({ uniforms: { ...common, map: { value: bark.color }, relief: { value: bark.relief } }, defines: { ...defines, WOOD: 1 }, vertexShader: VERT, fragmentShader: FRAG });
    for (const [kind, look] of Object.entries(KINDS)) {
      const list = trees.filter((e) => e.kind === kind);
      for (let v = 0; v < look.variants; v++) {
        const spots = list.filter((_, i) => i % look.variants === v).map((e) => {
          const [x, y, z] = e.origin.split(/\s+/).map(Number), h = Number(e.height), k = (0.85 + r() * 0.3) * (kind === 'bush' ? 0.72 : 1);
          return {
            // none grows quite straight, nor quite round
            m: new THREE.Matrix4().compose(new THREE.Vector3(x, z, -y), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.09, (Number(e.angles.split(/\s+/)[1]) * Math.PI) / 180, (r() - 0.5) * 0.09, 'YXZ')), new THREE.Vector3(h * (0.9 + r() * 0.2), h, h * (0.9 + r() * 0.2))),
            tone: new THREE.Color().setRGB(k * (0.86 + r() * 0.34), k, k * (0.75 + r() * 0.35)), x, z: -y,
            ball: new THREE.Sphere(new THREE.Vector3(x, z + h / 2, -y), h * Math.hypot(0.5, crown(kind, 1).r) * 1.15 + 10), // with its leaves in the wind
          };
        });
        if (!spots.length) continue;
        const meshes = (light ? [SIMPLE, SIMPLEST] : [1, SIMPLE]).map((thin) => grow(kind, look, v, thin).map((g, i) => {
          const mesh = new THREE.InstancedMesh(g, i ? wood : leaves, spots.length);
          mesh.setColorAt(0, spots[0].tone); // creates the colours
          mesh.frustumCulled = false;
          mesh.userData.leaves = !i && (look.needles ? 'needles' : 'leaves'); // see sun.js
          this.group.add(mesh);
          return mesh;
        }));
        this.near.push({ spots, meshes });
      }
    }
    this.place(null);
  }

  // Shares the trees between the two versions. eye null: all in the first one, for the shadows.
  place(eye) {
    for (const { spots, meshes } of this.near) {
      const count = meshes.map(() => 0);
      for (const s of spots) {
        const k = !eye || Math.hypot(s.x - eye.x, s.z - eye.z) < NEAR ? 0 : 1;
        for (const mesh of meshes[k]) { mesh.setMatrixAt(count[k], s.m); mesh.setColorAt(count[k], s.tone); }
        count[k]++;
      }
      meshes.forEach((pair, k) => { for (const mesh of pair) { mesh.count = count[k]; mesh.visible = count[k] > 0; mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; } });
    }
    this.eye = eye?.clone();
    this.seen = null;
  }

  // Low and medium quality: the simple version, on a phone the simplest far away, and only the trees in view.
  placeSeen(frustum, occlusion, eye) {
    for (const { spots } of this.near) for (const s of spots) {
      s.test ??= occlusion.add(s.ball.getBoundingBox(new THREE.Box3()));
      s.far = Math.hypot(s.x - eye.x, s.z - eye.z) > FAR * (s.far ? 0.95 : 1.05); // not back and forth at each step
    }
    const seen = this.near.flatMap(({ spots }) => {
      const list = spots.filter((s) => !s.test.hidden && !s.test.out && frustum.intersectsSphere(s.ball));
      return this.light ? [list.filter((s) => !s.far), list.filter((s) => s.far)] : [[], list];
    });
    if (this.seen?.every((list, i) => list.length === seen[i].length && list.every((s, k) => s === seen[i][k]))) return;
    this.near.forEach(({ meshes }, i) => meshes.forEach((pair, k) => {
      const list = seen[i * 2 + k];
      for (const mesh of pair) {
        list.forEach((s, j) => { mesh.setMatrixAt(j, s.m); mesh.setColorAt(j, s.tone); });
        mesh.count = list.length;
        mesh.visible = list.length > 0;
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      }
    }));
    this.seen = seen;
    this.eye = null;
  }

  update(camera) { if (!this.eye || this.eye.distanceTo(camera.position) > 120) this.place(camera.position); }

  dispose() { this.map.dispose(); }
}
