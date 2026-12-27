// Leaves of the outdoor trees (env_tree entities; their trunks are part of the map). Each crown is a cloud of
// small cards showing a tuft of photographed leaves, all drawn in one instanced call per kind of tree.
import * as THREE from '/vendor/three.module.js';
import { crown } from '/shared/trees.js';
import { loadPhoto } from './materials.js';
import { HAZE } from './surface.js';
import { SUN_GLSL } from './sun.js';

// lumps: the crown is made of that many bunches; card: half width of a card, relative to the radius of the crown;
// half: which half of the picture (0 broad leaves, 1 needles).
const KINDS = {
  oak: { cards: 180, lumps: 13, card: 0.36, half: 0, tint: [0.62, 0.6, 0.5] },
  pine: { cards: 110, lumps: 0, card: 0.42, half: 1, tint: [0.9, 1.0, 0.95] },
  poplar: { cards: 100, lumps: 0, card: 0.95, half: 0, tint: [0.66, 0.62, 0.52] },
};

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Crown of unit height, foot at the origin. Its normals point outwards, from the middle and from each bunch: the
// light wraps around them. depth: 0 in the heart of the crown, where little light gets in, 1 on the outside.
function crownGeometry(kind, { cards, lumps, card, half: side }) {
  const { r: R, z0, z1 } = crown(kind, 1), r = rng(kind.length * 97), pos = [], nrm = [], uv = [], depth = [], idx = [];
  const mid = (z0 + z1) / 2, half = (z1 - z0) / 2;
  const q = new THREE.Quaternion(), turn = new THREE.Quaternion(), p = new THREE.Vector3(), n = new THREE.Vector3(), out = new THREE.Vector3(), front = new THREE.Vector3(0, 0, 1);
  const bunches = Array.from({ length: lumps }, (_, i) => {
    const up = 1 - 2 * (i + 0.5) / lumps, a = i * 2.39996 + r() * 0.5, w = Math.sqrt(1 - up * up), k = 0.5 + r() * 0.16;
    return { c: new THREE.Vector3(Math.cos(a) * w * k, up * k, Math.sin(a) * w * k), r: 0.36 + r() * 0.12 };
  });
  for (let i = 0; i < cards; i++) {
    // place in the crown scaled to a unit sphere (or cone)
    let s = R * card * (0.8 + r() * 0.45);
    if (lumps) {
      const b = bunches[i % lumps], j = Math.floor(i / lumps), m = cards / lumps, up = 1 - 2 * (j + 0.5) / m, a = j * 2.39996 + i, w = Math.sqrt(Math.max(0, 1 - up * up));
      out.set(Math.cos(a) * w, up, Math.sin(a) * w);
      p.copy(b.c).addScaledVector(out, b.r * (0.75 + r() * 0.3));
      n.copy(p).normalize().multiplyScalar(0.55).add(out).normalize();
    } else {
      const t = (i + 0.5) / cards, up = kind === 'pine' ? 1 - 2 * Math.pow(t, 0.62) : 1 - 2 * t, a = i * 2.39996;
      const w = kind === 'pine' ? (1 - up) / 2 * 0.95 + 0.03 : Math.sqrt(Math.max(0, 1 - up * up)), d = 0.55 + r() * 0.35;
      p.set(Math.cos(a) * w * d, up * 0.94, Math.sin(a) * w * d);
      n.set(Math.cos(a), kind === 'pine' ? 0.35 : up, Math.sin(a)).normalize();
      if (kind === 'pine') s *= 0.4 + w * 0.8;
    }
    const inside = Math.min(1, Math.hypot(p.x, p.y, p.z)), c = [p.x * R, mid + p.y * (half - s * 0.4), p.z * R];
    q.setFromUnitVectors(front, out.set(n.x + (r() - 0.5) * 1.3, n.y + (r() - 0.5) * 1.3, n.z + (r() - 0.5) * 1.3).normalize()).multiply(turn.setFromAxisAngle(front, r() * 6.28));
    const b = pos.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      p.set(x * s, y * s, 0).applyQuaternion(q);
      pos.push(c[0] + p.x, c[1] + p.y, c[2] + p.z);
      p.multiplyScalar(0.8 / s).add(n).normalize();
      nrm.push(p.x, p.y, p.z);
      uv.push((side + (x + 1) / 2) / 2, (y + 1) / 2);
      depth.push(kind === 'pine' ? 0.5 + 0.5 * r() : inside);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
  g.setIndex(idx);
  return g;
}

const VERT = /* glsl */`
uniform float time;
attribute float depth;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vTone;
varying vec3 vWorld;
varying float vDepth;
void main() {
  vUv = uv;
  vN = normalize(mat3(instanceMatrix) * normal);
  vTone = instanceColor;
  vDepth = depth;
  vec4 w = instanceMatrix * vec4(position, 1.0);
  // breeze: the whole crown leans a little, each tuft trembles on its own
  float h = position.y * position.y, k = instanceMatrix[3].x * 0.01 + instanceMatrix[3].z * 0.013;
  w.xz += h * vec2(sin(time * 0.9 + k), cos(time * 0.7 + k)) * 3.0 + vec2(sin(time * 2.3 + w.y * 0.05 + k), cos(time * 1.9 + w.x * 0.05)) * 0.9 * depth;
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */`
uniform sampler2D map;
uniform vec3 sunDir;
uniform vec3 tint;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vTone;
varying vec3 vWorld;
varying float vDepth;
${HAZE}
${SUN_GLSL}
void main() {
  vec4 t = texture2D(map, vUv);
  // far away the averaged leaves let everything through: give them their thickness back
  vec2 px = vUv * vec2(textureSize(map, 0)), dx = dFdx(px), dy = dFdy(px);
  float level = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  float a = t.a * (1.0 + level * 0.3);
  // a card seen edge-on is only a streak
  vec3 V = cameraPosition - vWorld;
  a *= smoothstep(0.06, 0.32, abs(dot(normalize(cross(dFdx(vWorld), dFdy(vWorld))), normalize(V))));
  a = clamp((a - 0.45) / max(fwidth(a), 0.001) + 0.5, 0.0, 1.0); // sharp edge, smoothed by the multisampling
  if (a < 0.05) discard;
  float dist = length(V);
  V /= dist;
  vec3 N = normalize(vN);
  float open = mix(0.22, 1.0, smoothstep(0.35, 0.95, vDepth)), side = dot(N, sunDir);
  float seen = sunAt(vWorld + sunDir * 34.0); // the crown shades itself, and its neighbours
  float sun = smoothstep(-0.25, 0.9, side) * mix(0.12, 1.0, seen);
  // light coming through the leaves, seen against the sun
  float through = pow(max(dot(-V, sunDir), 0.0), 3.0) * (0.35 + 0.65 * max(side + 0.4, 0.0)) * open * mix(0.15, 1.0, seen);
  float sky = (N.y * 0.5 + 0.5) * mix(0.45, 1.0, vDepth);
  vec3 leaf = t.rgb * vTone * tint;
  leaf = mix(vec3(dot(leaf, vec3(0.3, 0.59, 0.11))), leaf, 0.72);
  leaf *= mix(0.55, 1.5, smoothstep(0.05, 0.4, t.g)); // light and dark leaves
  vec3 c = leaf * (sun * vec3(2.5, 2.2, 1.65) + (0.12 + sky * 0.62) * vec3(0.72, 0.9, 1.1)) + leaf * vec3(1.25, 1.35, 0.4) * through * 2.2;
  c += vec3(0.9, 0.95, 1.0) * pow(max(dot(reflect(-sunDir, N), V), 0.0), 8.0) * 0.05 * open; // waxy shine
  gl_FragColor = vec4(haze(c, -V, dist, sunDir), a);
}`;

export function buildTrees(entities, sun, sunDir, time, light) {
  const group = new THREE.Group();
  const trees = entities.filter((e) => e.classname === 'env_tree');
  if (!trees.length) return group;
  const map = loadPhoto('/client/assets/tex/leaves.webp', true, 4, [0, 0, 0, 0]);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3(), tone = new THREE.Color(), r = rng(5);
  for (const [kind, base] of Object.entries(KINDS)) {
    const list = trees.filter((e) => e.kind === kind);
    if (!list.length) continue;
    const look = light ? { ...base, cards: Math.round(base.cards * 0.45), card: base.card * 1.4 } : base;
    const uniforms = { ...sun.uniforms, map: { value: map }, sunDir: { value: sunDir }, time, tint: { value: new THREE.Vector3(...look.tint) } };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, alphaToCoverage: true });
    const mesh = new THREE.InstancedMesh(crownGeometry(kind, look), mat, list.length);
    list.forEach((e, i) => {
      const [x, y, z] = e.origin.split(/\s+/).map(Number), h = Number(e.height);
      q.setFromAxisAngle(up, (Number(e.angles.split(/\s+/)[1]) * Math.PI) / 180);
      mesh.setMatrixAt(i, m.compose(at.set(x, z, -y), q, size.set(h, h, h)));
      const k = 0.8 + r() * 0.35;
      mesh.setColorAt(i, tone.setRGB(k * (0.88 + r() * 0.3), k, k * (0.8 + r() * 0.3)));
    });
    mesh.computeBoundingSphere();
    mesh.userData.dispose = () => map.dispose();
    mesh.userData.leaves = true;
    group.add(mesh);
  }
  return group;
}
