// What the players of a match wear: a real strip, painted over the clothes of the campus, and the ball. Nothing is loaded: the body
// is painted where it is before its bones bend it, in centimetres. All the bodies share the same skeleton and the same pose there:
// arms half raised, knees at 50, hips at 90, shoulders at 143.
import * as THREE from '/vendor/three.module.js';
import { dressBody } from '../render/evening.js';

// shirt, its pattern, trims, shorts, socks, shoes
const STRIPS = [
  { shirt: '#1f62f0', second: '#1748b8', trim: '#ffffff', shorts: '#f1f2f4', socks: '#1f62f0', shoes: '#ffd84a', pattern: 1 },
  { shirt: '#ee3524', second: '#b81d16', trim: '#ffffff', shorts: '#1c1e26', socks: '#ee3524', shoes: '#f4f4f4', pattern: 2 },
];
const KEEPERS = [
  { shirt: '#16c2ae', second: '#0d8f86', trim: '#10242c', shorts: '#10343c', socks: '#16c2ae', shoes: '#ff7a2e', pattern: 0 },
  { shirt: '#f7bd1e', second: '#d9930a', trim: '#1c1e26', shorts: '#1c1e26', socks: '#f7bd1e', shoes: '#3ad6ff', pattern: 0 },
];
const NUMBERS = [1, 10, 7, 9, 5]; // by place in the team, the goalkeeper first

export function canvas(w, h, draw) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// The numbers side by side, the same picture for everybody. Kept from one match to the next.
let digits = null;
const numbers = () => (digits ??= canvas(640, 128, (c) => {
  c.font = '900 118px "Arial Narrow", Arial, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
  NUMBERS.forEach((n, i) => c.fillText(String(n), 64 + i * 128, 70, 112));
}));

// Adds to what a material does, light of the evening included, without another copy of it. key: one for each different code.
export function paint(mesh, key, uniforms, vertex, fragment) {
  const worn = mesh.material, m = worn.clone();
  m.onBeforeCompile = (s) => {
    worn.onBeforeCompile(s);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${fragment[0]}`).replace('#include <map_fragment>', `#include <map_fragment>\n${fragment[1]}`);
  };
  m.customProgramCacheKey = () => `${key} ${worn.customProgramCacheKey()}`;
  mesh.material = m;
}

// The place of the skin in the picture of a body: the back of its hand.
const bare = new WeakMap();
export function skinOf({ attributes: { position: p, uv } }) {
  if (bare.has(uv)) return bare.get(uv);
  const found = new THREE.Vector2();
  let best = Infinity;
  for (let i = 0; i < p.count; i++) {
    const d = Math.hypot(p.getX(i) - 61, p.getY(i) - 104, (p.getZ(i) - 8) * 0.3);
    if (d < best) { best = d; found.set(uv.getX(i), uv.getY(i)); }
  }
  bare.set(uv, found);
  return found;
}

const linear = (c) => ({ value: new THREE.Color(c) });
// Returns the colour of the shirt.
export function dressPlayer(root, p) {
  const place = p % 5, team = p < 5 ? 0 : 1, strip = place ? STRIPS[team] : KEEPERS[team];
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    paint(o, 'strip', {
      shirt: linear(strip.shirt), second: linear(strip.second), trim: linear(strip.trim), shorts: linear(strip.shorts), socks: linear(strip.socks), shoes: linear(strip.shoes),
      pattern: { value: strip.pattern }, digits: { value: numbers() }, place: { value: place }, skinAt: { value: skinOf(o.geometry) },
    }, 'vRest = position;', [
      'uniform vec3 shirt, second, trim, shorts, socks, shoes;\nuniform float pattern, place;\nuniform vec2 skinAt;\nuniform sampler2D digits;\nfloat edge(float at, float v) { float w = max(fwidth(v), 0.05); return smoothstep(at - w, at + w, v); }', /* glsl */`
      {
        float side = abs(vRest.x), y = vRest.y;
        // the folds of the clothes underneath, without their colour
        float folds = clamp(0.8 + 0.55 * dot(diffuseColor.rgb, vec3(0.33)), 0.8, 1.12);
        // along the arm from the shoulder, and off its middle: under it is the chest
        float along = dot(vec2(side - 21.0, y - 143.0), vec2(0.707, -0.707)), off = dot(vec2(side - 21.0, y - 143.0), vec2(0.707));
        float arm = step(0.0, along) * step(-10.5, off);
        float sleeve = 1.0 - edge(19.0, along), neck = 151.5 - 7.0 * smoothstep(8.0, 1.0, side) * step(0.0, vRest.z) + 5.0 * smoothstep(8.0, 13.0, side), collar = 1.0 - edge(neck, y);
        vec3 c = diffuseColor.rgb, skin = textureLod(map, skinAt, 2.0).rgb;
        // the strip: a broad band down the front, or thin upright stripes
        float band = pattern > 1.5 ? smoothstep(0.35, 0.65, abs(fract(vRest.x / 7.0) - 0.5) * 2.0) : pattern > 0.5 ? 1.0 - edge(5.5, side) : smoothstep(118.0, 96.0, y);
        vec3 top = mix(shirt, second, band * (1.0 - arm) * (pattern > 1.5 ? 0.8 : 1.0));
        top = mix(top, trim, max(arm * edge(16.6, along), (1.0 - arm) * edge(neck - 3.6, y) * step(side, 11.0)));
        // the number: large on the back, small on the chest
        bool back = vRest.z < -1.0;
        vec2 at = back ? vec2(-vRest.x, y - 122.0) / vec2(24.0, 25.0) : vec2(vRest.x - 7.0, y - 131.0) / vec2(8.0, 8.5);
        at += 0.5;
        if (arm < 0.5 && all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)))) top = mix(top, trim, texture2D(digits, vec2((place + at.x) / 5.0, at.y)).a);
        vec3 legs = mix(shoes, mix(mix(socks, trim, edge(41.0, y) * (1.0 - edge(43.5, y))), mix(skin, mix(shorts, shirt, edge(15.0, side) * (pattern > 0.5 ? 1.0 : 0.0)), edge(57.0, y)), edge(46.0, y)), edge(11.5, y));
        float shirtOn = mix(collar * step(side, 27.0), sleeve, arm), legsOn = (1.0 - arm) * step(side, 34.0);
        legs *= y > 46.0 && y < 57.0 ? 1.0 : folds;
        c = mix(c, skin, arm * edge(19.0, along) * (1.0 - edge(52.0, along))); // no sleeve of the campus under this one
        c = mix(c, top * folds, shirtOn * edge(88.0, y));
        c = mix(c, legs, legsOn * (1.0 - edge(88.0, y)));
        diffuseColor.rgb = c;
      }`]);
  });
  return new THREE.Color(strip.shirt);
}

// Twelve black pentagons and the seams between the white hexagons, exact at any distance.
const P = (1 + Math.sqrt(5)) / 2;
export const BALL_LOOKS = 1.3; // drawn a little larger than it is, or it gets lost on a phone
export function ball(looks = BALL_LOOKS) {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11 * 48 * looks, 4), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }));
  dressBody(mesh); // first: it changes the material
  paint(mesh, 'ball', {}, 'vRest = normalize(position);', ['', /* glsl */`
    {
      // how close the corners of an icosahedron are: the pentagons are there
      vec3 n = normalize(vRest), a = abs(n);
      const vec2 k = vec2(${(1 / Math.hypot(1, P)).toFixed(6)}, ${(P / Math.hypot(1, P)).toFixed(6)});
      float d[6];
      d[0] = dot(a.yz, k); d[1] = dot(a.xy, k); d[2] = dot(a.zx, k);
      d[3] = dot(vec2(-a.y, a.z), k); d[4] = dot(vec2(-a.x, a.y), k); d[5] = dot(vec2(-a.z, a.x), k);
      // the four nearest, in order. The edge of a pentagon goes through the thirds of the edges; a seam follows them
      vec4 near = vec4(-1.0);
      for (int i = 0; i < 6; i++) near = d[i] > near.x ? vec4(d[i], near.xyz) : d[i] > near.y ? vec4(near.x, d[i], near.yz) : d[i] > near.z ? vec4(near.xy, d[i], near.z) : vec4(near.xyz, max(near.w, d[i]));
      float in5 = near.x * 0.773 - near.y, w = max(fwidth(in5), 0.004), black = smoothstep(-w, w, in5), seam = 1.0 - smoothstep(0.012, 0.018 + 1.5 * w, near.z - near.w);
      diffuseColor.rgb = mix(vec3(0.93, 0.93, 0.9), vec3(0.42), seam * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.02, 0.025), black);
    }`]);
  return mesh;
}
