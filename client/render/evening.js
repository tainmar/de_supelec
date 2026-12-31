// The campus late on a fine afternoon: a low golden sun, long shadows, blue shade, and rooms where the lamps are on. It goes
// with the light computed ahead for that hour (fine.js): dress() says whether the map on show has it. A match of
// Counter-Strike keeps the light of its map.
// The shaders (surface.js, trees.js, grass.js) take what is here with their define EVENING. No pass is added to draw it.
import * as THREE from '/vendor/three.module.js';
import { softness } from './looks.js';
import { AIR_GLSL } from './fine.js';

export let evening = false;
export function dress(fine) { // null: as the map has it
  evening = !!fine;
  if (!fine) return;
  for (const k of Object.keys(AIR)) AIR[k].value = fine.uniforms[k].value;
}
export const dressed = () => (evening ? { EVENING: 1 } : {}); // defines of the materials

// ------------------------------------------------------------------ sun, sky and air

export const SUN_ANGLES = [-23, 50]; // where the sun stands, as the angles of light_environment: [pitch, yaw]
export const SUNLIGHT = [3.5, 2.62, 1.68]; // what a surface facing it receives

// clearSky(d, sun): the sky in that direction, without its clouds. Also what windows reflect.
// haze(c, dir, dist, sun): the air between the eye and what it sees.
export const EVENING_AIR = /* glsl */`
vec3 clearSky(vec3 d, vec3 sun) {
  float up = max(d.y, 0.0), s = max(dot(d, sun), 0.0);
  float toward = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(sun.xz));
  vec3 low = mix(vec3(0.62, 0.56, 0.66), vec3(1.62, 1.08, 0.64), toward * toward);
  vec3 mid = mix(vec3(0.3, 0.44, 0.72), vec3(0.78, 0.74, 0.7), toward * toward);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.24, up));
  c = mix(c, vec3(0.1, 0.22, 0.52), smoothstep(0.1, 0.85, up));
  return c + vec3(1.7, 0.85, 0.3) * (0.3 * pow(s, 7.0) + 0.9 * pow(s, 70.0));
}
vec3 haze(vec3 c, vec3 dir, float dist, vec3 sun) {
  if (dist <= 500.0) return c;
  float s = 0.5 + 0.5 * dot(normalize(dir.xz + 1e-4), normalize(sun.xz)), k = 1.0 - exp(-max(dist - 500.0, 0.0) / mix(26000.0, 9500.0, s * s * s));
  return mix(c, mix(vec3(0.36, 0.44, 0.62), vec3(1.3, 0.96, 0.64), s * s), k);
}`;

// The sky itself. skyMap: the usual photo of clouds, of which only the shapes are kept.
export const EVENING_SKY = /* glsl */`
uniform sampler2D skyMap;
uniform vec3 sunDir;
varying vec3 vWorld;
${EVENING_AIR}
void main() {
  vec3 d = normalize(vWorld - cameraPosition);
  float turn = (atan(d.z, d.x) - atan(sunDir.z, sunDir.x)) / 6.2831853;
  float e = max(asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, 0.004), s = max(dot(d, sunDir), 0.0);
  vec3 c = clearSky(d, sunDir);
  vec3 p = (exp2(textureLod(skyMap, vec2(fract(turn + 0.93), pow(e, 0.72)), 0.0).rgb * 7.0112273) - 1.0) / 8.0;
  float cover = smoothstep(0.34, 0.72, p.r / max(p.b, 1e-3)), l = clamp(dot(p, vec3(0.33)) * 2.1, 0.0, 1.6);
  float near = 0.5 + 0.5 * dot(d, sunDir);
  // lit from below and from the side by the low sun, mauve in the shade
  vec3 cloud = mix(mix(vec3(0.42, 0.4, 0.56), vec3(0.72, 0.46, 0.42), near), mix(vec3(1.25, 0.86, 0.72), vec3(2.4, 1.35, 0.62), near * near), smoothstep(0.25, 1.05, l));
  c = mix(c, cloud, cover * 0.88 * smoothstep(0.0, 0.05, e));
  c += vec3(26.0, 15.0, 6.0) * smoothstep(0.99965, 0.9998, s);
  gl_FragColor = vec4(c, 1.0);
}`;

// ------------------------------------------------------------------ surfaces

// After the colour and the wear: albedo, metal, an, uv, wp, dist are there. Photos of 512 pixels, seen without the
// anisotropic filter, streak: floors and ceilings keep half of theirs, less far away. Cork is given its grain back.
export const EVENING_ALBEDO = /* glsl */`
  {
    float l = lum(albedo);
    float red = smoothstep(0.35, 0.6, (albedo.r - albedo.g) / max(albedo.r, 0.02));
    albedo = max(mix(vec3(l), albedo, 1.04), 0.0);
    if (an.y > 0.9) albedo = mix(albedo, l * vec3(1.5, 0.84, 0.84), 0.7 * red); // the red concrete, that a golden sun would turn to blood or to orange
#if !defined(SOIL) && !defined(PALETTE) && !defined(GLASS)
    if (an.y > 0.9 && cork > -0.5) albedo = mix(albedo, textureLod(map, uv, 9.0).rgb * tint, mix(0.45, 0.72, smoothstep(60.0, 700.0, dist)));
    if (cork > 0.5) {
      vec3 mean = vec3(0.5, 0.27, 0.115);
      float hi = max(albedo.r, max(albedo.g, albedo.b));
      float isCork = smoothstep(0.55, 0.7, (hi - min(albedo.r, min(albedo.g, albedo.b))) / hi);
      vec4 g = photo(grain, wp / 7.3, footW - 2.868);
      albedo = mix(albedo, mean * (0.88 + 0.24 * smoothstep(0.3, 0.7, g.r * 0.5 + g.g * 0.5)), isCork);
    }
#endif
  }`;
// Before the end: V, Nf, N, nv, rough, spec are there. outdoor: from 0 in a room to 1 under the open sky.
// Smooth and dark surfaces outside mirror the evening sky.
export const EVENING_SPEC = /* glsl */`
  if (rough < 0.5 && outdoor() > 0.0) {
    vec3 r = reflect(-V, normalize(mix(Nf, N, 0.4)));
    if (r.y > -0.05) spec += clearSky(r, sunDir) * (0.04 + 0.96 * pow(1.0 - nv, 5.0)) * outdoor() * smoothstep(0.5, 0.1, rough) * 1.1;
  }`;
// Panes. dirt, fres and cover are there.
export const EVENING_GLASS = /* glsl */`
  vec3 back = mix(lm * 0.3, clearSky(reflect(-V, Nf), sunDir) * 0.8, outdoor());
  gl_FragColor = vec4(albedo * lm * dirt + back * (fres + 0.05), cover);`;

// ------------------------------------------------------------------ people

const none = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
none.needsUpdate = true;
const AIR = { airMean: { value: none }, airSlope: { value: none } };
const SUN = { ...AIR, sunMap: { value: null }, sunMatrix: { value: new THREE.Matrix4() }, sunOn: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) } };
export function shareSun(uniforms, dir) { // the sun of the map on show, for those who walk on it
  for (const k of ['sunMap', 'sunMatrix']) SUN[k].value = uniforms[k].value;
  SUN.sunOn = uniforms.sunOn; SUN.sunDir.value = dir;
}
const SUN_AT = /* glsl */`
uniform highp sampler2DShadow sunMap;
uniform mat4 sunMatrix;
uniform float sunOn;
uniform vec3 sunDir;
float sunAt(vec3 p) {
  if (sunOn < 0.5) return 1.0;
  vec3 q = (sunMatrix * vec4(p, 1.0)).xyz;
  return any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0))) ? 1.0 : texture(sunMap, q);
}
`;

// Bodies take the light of the air where they stand, on each side of them, and the sun if it reaches them.
const worn = new WeakMap(); // material -> the one of the evening
const LIFT = { lift: { value: 0 } };
export function floodlight(on) { LIFT.lift.value = on ? 0.42 : 0; } // the players of a match, seen from far above: one tells the teams apart
function eveningBody(material) {
  if (worn.has(material)) return worn.get(material);
  const m = new THREE.MeshLambertMaterial({ color: material.color, map: material.map, vertexColors: material.vertexColors, alphaTest: material.alphaTest });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, SUN, LIFT);
    shader.vertexShader = 'varying vec3 vPlace;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = 'varying vec3 vPlace;\nuniform float lift;\n' + AIR_GLSL + SUN_AT + shader.fragmentShader
      .replace('#include <lights_fragment_begin>', '').replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '')
      .replace('#include <opaque_fragment>', /* glsl */`{
        vec3 n = normalize(normal * mat3(viewMatrix)), v = normalize(cameraPosition - vPlace);
        float facing = dot(n, sunDir), edge = 1.0 - clamp(dot(n, v), 0.0, 1.0);
        float lit = 0.5 * (sunAt(vPlace + sunDir * 14.0) + sunAt(vPlace + sunDir * 14.0 + vec3(0.0, 12.0, 0.0)));
        // some of it through cloth and skin, and the rim against the light
        vec3 sun = vec3(${SUNLIGHT.map((x) => x.toFixed(2)).join(', ')}) * lit, light = airLight(vPlace + n * 6.0, normalize(n + v * 0.25)) * 1.35 + 0.07 + lift * (0.6 + 0.4 * n.y);
        vec3 cloth = diffuseColor.rgb * 0.95 + 0.03; // no cloth is as black as in a picture
        outgoingLight = cloth * (light + sun * max(facing * 0.85 + 0.15, 0.0));
        outgoingLight += (light * 0.35 + sun * smoothstep(-0.3, 0.4, facing)) * pow(edge, 4.0) * 0.22 * (0.3 + diffuseColor.rgb);
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'evening';
  worn.set(material, m);
  return m;
}
// The same body in other colours. sheet: where its clothes and hair are, those of everybody side by side; cell: where theirs is
// in it (from, size); was: how light each of the three is in the picture; now: their colours, null to leave one as it is.
export function otherColours(material, { sheet, cell, was, now }) {
  const m = material.clone(), own = {
    sheet: { value: sheet }, cell: { value: new THREE.Vector4(...cell) }, was: { value: new THREE.Vector3(...was) },
    soft: { value: new THREE.Vector3(...now.map((c, k) => (c ? softness(was[k], c) : 1))) },
    changed: { value: new THREE.Vector3(...now.map((c) => (c ? 1 : 0))) }, cloth: { value: now.map((c) => c ?? new THREE.Color()) },
  };
  m.onBeforeCompile = (shader) => {
    material.onBeforeCompile(shader);
    Object.assign(shader.uniforms, own);
    shader.fragmentShader = 'uniform sampler2D sheet;\nuniform vec4 cell;\nuniform vec3 was, soft, changed;\nuniform vec3 cloth[3];\n' + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      {
        // all or nothing, but for the edges: a tenth of a white shirt is a lot on a black one
        vec3 where = clamp(texture2D(sheet, cell.xy + vMapUv * cell.zw).rgb * 1.5 - 0.25, 0.0, 1.0) * changed;
        vec3 folds = pow((dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) + 0.006) / (was + 0.006), soft);
        diffuseColor.rgb = min(mix(diffuseColor.rgb, cloth[0] * folds.x, where.x), 1.0);
        diffuseColor.rgb = min(mix(diffuseColor.rgb, cloth[1] * folds.y, where.y), 1.0);
        diffuseColor.rgb = min(mix(diffuseColor.rgb, cloth[2] * folds.z, where.z), 1.0);
      }`);
  };
  m.customProgramCacheKey = () => 'other colours ' + material.customProgramCacheKey();
  return m;
}
// A body that has just been made, or that comes back from a match.
export function dressBody(root) {
  if (evening) root.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material = eveningBody(o.material); });
}

// The shadow at the feet, and the one that someone in the sun throws on the ground: one mesh for both, a disc of SPOKES around
// them and a strip of ROWS that leads away from the sun. Each point of it lies on what is below, laid by `lay`: across the way
// of the light, up from the feet, and along it (a part of the whole length for the strip).
const SPOKES = 12, ROWS = [0, 0.09, 0.21, 0.36, 0.54, 0.76, 1], DISC = 1 + 2 * SPOKES, POINTS = DISC + 3 * ROWS.length;
const AT_FEET = 22, BESIDE = 12; // how far the shadow of the feet goes, and the other one to each side
const STEP = 14, DROP = 90; // what still is the same ground, one step up or down; how far below somebody who jumps it is looked for
const spokes = Array.from({ length: SPOKES }, (_, i) => [Math.cos((i / SPOKES) * Math.PI * 2), Math.sin((i / SPOKES) * Math.PI * 2)]);

export function flatShadow() {
  const out = new Float32Array(POINTS * 3), set = (i, ...at) => out.set(at, i * 3);
  spokes.forEach(([a, b], i) => { set(1 + i, a * AT_FEET / 2, 0, b * AT_FEET / 2); set(1 + SPOKES + i, a * AT_FEET, 0, b * AT_FEET); });
  ROWS.forEach((t, j) => { for (const k of [-1, 0, 1]) set(DISC + j * 3 + k + 1, k * BESIDE, 0, t); });
  return out;
}

// Lays the shadow of somebody on what is under them. ground(x, y, from, to): the height of what is there between these two
// heights of the map, or null; feet: [x, y, z]; away: the direction of the shadow on the map; long: its length. Where the ground
// stops, at the edge of a table or in front of a wall, the shadow stops. Returns how high above the ground they are, or null
// when there is none.
const FLAT = flatShadow();
export function lay(out, ground, [x, y, z], [ax, ay], long) {
  const height = (across, along, from, reach = STEP) => ground(x + ax * along + ay * across, y + ay * along - ax * across, from + reach, from - reach);
  const under = height(0, 0, z - (DROP - STEP) / 2, (DROP + STEP) / 2);
  if (under === null) return null;
  out.set(FLAT);
  for (let i = 0; i < POINTS; i++) out[i * 3 + 1] = under - z;
  // level all around, as nearly everywhere: nothing more to look for
  const level = (h) => h !== null && Math.abs(h - under) < 0.3;
  if ([0, 3, 6, 9].every((i) => level(height(spokes[i][0] * AT_FEET, spokes[i][1] * AT_FEET, under))) && ROWS.every((t) => level(height(0, t * long, under)))) return z - under;
  // the last point from there that is still on this ground, as a part of the way
  const reach = (from, a0, b0, a1, b1) => {
    let on = 0, off = 1;
    for (let i = 0; i < 5; i++) { const t = (on + off) / 2; if (height(a0 + (a1 - a0) * t, b0 + (b1 - b0) * t, from) === null) off = t; else on = t; }
    return on;
  };
  spokes.forEach(([a, b], i) => {
    let far = AT_FEET, h = height(a * far, b * far, under);
    if (level(h)) return;
    if (h === null) { far *= reach(under, 0, 0, a * far, b * far); h = height(a * far, b * far, under) ?? under; }
    const half = height(a * far / 2, b * far / 2, under) ?? under;
    out.set([a * far / 2, half - z, b * far / 2], (1 + i) * 3);
    out.set([a * far, h - z, b * far], (1 + SPOKES + i) * 3);
  });
  let last = under, end = null;
  for (let j = 0; j < ROWS.length; j++) {
    const at = (DISC + j * 3) * 3;
    if (end) { out.copyWithin(at, end, end + 9); continue; }
    let along = ROWS[j] * long, h = height(0, along, last);
    if (h === null) { // the end of the ground, or a wall
      const before = ROWS[j - 1] * long;
      along = before + (along - before) * reach(last, 0, before, 0, along);
      h = height(0, along, last) ?? last;
      end = at;
    }
    for (const k of [-1, 0, 1]) {
      let across = k * BESIDE, side = k ? height(across, along, h) : h;
      if (side === null) { across *= reach(h, 0, along, across, along); side = height(across, along, h) ?? h; }
      out.set([across, side - z, along / long], at + (k + 1) * 3);
    }
    last = h;
  }
  return z - under;
}

const shadowShape = () => {
  const g = new THREE.BufferGeometry(), idx = [], ring = (i) => i % SPOKES;
  for (let i = 0; i < SPOKES; i++) {
    const a = 1 + i, b = 1 + ring(i + 1), c = a + SPOKES, d = b + SPOKES;
    idx.push(0, a, b, a, c, d, a, d, b);
  }
  for (let j = 0; j + 1 < ROWS.length; j++) for (const k of [0, 1]) { const a = DISC + j * 3 + k, c = a + 3; idx.push(a, a + 1, c + 1, a, c + 1, c); }
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: POINTS * 3 }, (_, i) => (i % 3 ? 0 : i / 3)), 3)); // which point it is
  g.setIndex(idx);
  return g;
};
let shape = null;

export function castShadow() {
  const spots = { value: FLAT }, high = { value: 0 };
  const m = new THREE.ShaderMaterial({
    uniforms: { ...SUN, get sunOn() { return SUN.sunOn; }, spots, high }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    side: THREE.DoubleSide, blending: THREE.MultiplyBlending,
    vertexShader: /* glsl */`
      uniform vec3 sunDir;
      uniform vec3 spots[${POINTS}];
      varying vec2 vAt; // across, and along the shadow: 0 at the feet, 1 at the head
      varying float vFeet; // 1 on the disc, 0 on the strip
      varying vec3 vPlace;
      void main() {
        vec2 away = -normalize(sunDir.xz);
        float len = min(70.0 * length(sunDir.xz) / max(sunDir.y, 0.05), 330.0);
        vec3 spot = spots[int(position.x)];
        vFeet = position.x < ${DISC}.0 - 0.5 ? 1.0 : 0.0;
        vec2 at = vec2(spot.x, vFeet > 0.5 ? spot.z : spot.z * (len + 8.0));
        vec4 feet = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vPlace = feet.xyz + vec3(away.x * at.y - away.y * at.x, spot.y + 0.7, away.y * at.y + away.x * at.x);
        vAt = vec2(at.x, at.y / len);
        gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
      }`,
    fragmentShader: AIR_GLSL + SUN_AT + /* glsl */`
      varying vec2 vAt;
      varying float vFeet;
      varying vec3 vPlace;
      uniform float high; // of the feet over the ground
      float limb(vec2 p, vec2 a, vec2 b, float r, float soft) {
        vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
        return smoothstep(r + soft, r - soft, length((p - a - d * t)));
      }
      void main() {
        float len = min(70.0 * length(sunDir.xz) / max(sunDir.y, 0.05), 330.0);
        vec2 onGround = vec2(vAt.x, vAt.y * len);
        float feet = smoothstep(20.0, 2.0, length(onGround * vec2(1.0, 1.15))) * (1.0 - clamp(high / 60.0, 0.0, 0.8));
        vec3 k = mix(vec3(1.0), vec3(0.5, 0.52, 0.6), feet);
        if (vFeet > 0.5) { gl_FragColor = vec4(k, 1.0); return; }
        vec2 p = vec2(vAt.x, vAt.y * 70.0 - high); // as if it stood up
        float s = mix(1.2, 3.6, clamp(vAt.y, 0.0, 1.0));
        float body = max(max(limb(p, vec2(-4.0, 0.0), vec2(-3.2, 32.0), 3.2, s), limb(p, vec2(4.0, 0.0), vec2(3.2, 32.0), 3.2, s)), max(limb(p, vec2(0.0, 36.0), vec2(0.0, 52.0), 8.2, s), limb(p, vec2(0.0, 63.0), vec2(0.0, 65.0), 4.2, s)));
        body *= sunAt(vPlace + vec3(0.0, 4.0, 0.0) + sunDir * 6.0) * sunOn;
        // what is left without the sun: blue outdoors, the light of the lamps in a room
        vec3 light = airLight(vPlace + vec3(0.0, 8.0, 0.0), vec3(0.0, 1.0, 0.0)), sun = vec3(${SUNLIGHT.map((x) => x.toFixed(2)).join(', ')}) * max(sunDir.y, 0.0) * 0.85;
        // the darker of the two, and the disc has already done its part
        gl_FragColor = vec4(min(k, mix(vec3(1.0), light / (light + sun), body)) / k, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(shape ??= shadowShape(), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.onGround = { spots, high, at: null, own: null };
  return mesh;
}

// The shadow of a body follows what it stands on. feet: [x, y, z] on the map; near: how far they have to move for it to be laid
// again. Says whether it was.
export function layShadow(mesh, world, feet, near = 1.5) {
  const mine = mesh?.onGround;
  if (!mine || (mine.at && Math.hypot(feet[0] - mine.at[0], feet[1] - mine.at[1], feet[2] - mine.at[2]) < near)) return false;
  const { x, y, z } = SUN.sunDir.value, flat = Math.hypot(x, z) || 1, long = Math.min((70 * flat) / Math.max(y, 0.05), 330) + 8;
  const high = lay(mine.own ??= new Float32Array(POINTS * 3), (px, py, from, to) => {
    const t = world.traceLine([px, py, from], [px, py, to]);
    return t.startsolid || t.fraction === 1 ? null : t.endpos[2];
  }, feet, [-x / flat, z / flat], long);
  mine.at = feet.slice();
  mine.spots.value = high === null ? FLAT : mine.own;
  mine.high.value = high ?? 0;
  mesh.visible = high !== null;
  return true;
}

// ------------------------------------------------------------------ the picture

// The end of the picture: contact shadows read in the depth that is already there, then colours. In place of the shader of
// OutputPass: still a single pass.
const DEVELOP = /* glsl */`
uniform sampler2D tDiffuse;
uniform sampler2D depth;
uniform vec2 planes; // near and far
uniform vec2 part; // of the buffers, that is drawn: see Sharpness in quality.js
uniform vec2 last; // middle of the last pixel of it
uniform float eye; // how much light the camera lets in
#include <tonemapping_pars_fragment>
varying vec2 vUv;
// Hollows: where the two sides of a point are both closer to the eye than it is. What the depth holds goes like one over
// the distance, for which a plane is a straight line. Phones: no sine, no division and no square root for each pair.
float occlusion(vec2 uv, float z, float w, vec2 px, float reach) { // z: the depth there, w: one over the distance, px: a pixel
  // six pairs of points; the four pixels of a square turn them differently, then share what they found
  vec2 q = mod(floor(gl_FragCoord.xy), 2.0);
  float id = q.x + 2.0 * abs(q.x - q.y), r = min(reach * w * 0.62, 0.16), sum = 0.0;
  float deep = 0.5 * (planes.y - planes.x) / (planes.x * planes.y * w * w * reach); // from a difference of depth to shares of reach
  vec2 side = vec2(cos(id * 0.1309), sin(id * 0.1309));
  if (w > 1.0 / 2600.0) for (int i = 0; i < 6; i++) {
    float k = (mod(float(i) * 5.0, 6.0) + 1.0 + id * 0.25) / 7.0;
    vec2 o = vec2(side.x * px.x / px.y, side.y) * part * (r * k);
    float bend = (2.0 * z - textureLod(depth, uv + o, 0.0).r - textureLod(depth, uv - o, 0.0).r) * deep / (0.15 + 0.5 * k);
    sum += smoothstep(0.02, 0.55, bend) * smoothstep(1.7, 0.6, bend) * (1.6 - 1.2 * k);
    side = vec2(side.x * 0.8660254 - side.y * 0.5, side.x * 0.5 + side.y * 0.8660254); // 30 degrees further
  }
  sum += (0.5 - q.x) * dFdx(sum);
  sum += (0.5 - q.y) * dFdy(sum);
  return max(sum, 0.0) / 6.0;
}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 toEye(vec3 c) { return sRGBTransferOETF(vec4(clamp(c, 0.0, 1.0), 1.0)).rgb; }
float grey(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 px = 1.0 / vec2(textureSize(tDiffuse, 0)), mid = vUv - 0.5, at = min(vUv * part, last);
  vec3 c = texture2D(tDiffuse, at).rgb;
#ifdef PLAIN
  float o = 0.0;
#else
  // from the middle of a pixel of the depth: from anywhere else, the two sides of a slanted wall are not at the same distance
  // once rounded to theirs, and stripes appear on it when only a part of the buffers is drawn
  vec2 here = (floor(at / px) + 0.5) * px;
  float z = textureLod(depth, here, 0.0).r, w = (planes.y - z * (planes.y - planes.x)) / (planes.x * planes.y);
  float o = 0.4 * occlusion(here, z, w, px, 22.0) * smoothstep(1.0 / 2600.0, 1.0 / 900.0, w);
#endif
  c *= mix(vec3(1.0), vec3(0.3, 0.24, 0.26), min(o * 1.9, 0.8) * smoothstep(1.6, 0.4, grey(c)));
  // as a film lets light in: shoulders that keep their colour, then warm lights against blue shade
  float v = 1.0 - 0.3 * smoothstep(0.32, 0.95, length(mid * vec2(1.0, 0.86)));
  c = ACESFilmicToneMapping(c * v * eye);
  c = toEye(c);
  float l = grey(c);
  c = mix(vec3(l), c, 1.06);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
  c += vec3(-0.008, 0.0, 0.016) * smoothstep(0.55, 0.0, l) + vec3(0.018, 0.008, -0.014) * smoothstep(0.4, 1.0, l);
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

// To measure what the dark corners cost (bench.js).
let developed = null;
export function cornersOff(off) { if (off) developed.defines.PLAIN = 1; else delete developed.defines.PLAIN; developed.needsUpdate = true; }

export function develop(outputPass, camera) {
  const usual = outputPass.material, uniforms = Object.assign(outputPass.uniforms, { depth: { value: null }, planes: { value: new THREE.Vector2(camera.near, camera.far) }, eye: { value: 1 }, part: { value: new THREE.Vector2(1, 1) }, last: { value: new THREE.Vector2(1, 1) } });
  usual.vertexShader = usual.vertexShader.replace('varying vec2 vUv;', 'uniform vec2 part;\nvarying vec2 vUv;').replace('vUv = uv;', 'vUv = uv * part;');
  // nothing of what is not drawn. A shader of the first WebGL: textureSize and the like do not exist there, and nothing would be seen
  usual.fragmentShader = usual.fragmentShader.replace('varying vec2 vUv;', 'uniform vec2 last;\nvarying vec2 vUv;')
    .replace('texture2D( tDiffuse, vUv )', 'texture2D( tDiffuse, min( vUv, last ) )');
  const mine = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: DEVELOP, toneMapped: false, depthTest: false, depthWrite: false });
  developed = mine;
  const render = outputPass.render.bind(outputPass);
  outputPass.render = (renderer, write, read, ...rest) => {
    const material = evening ? mine : usual;
    if (material !== outputPass.material) {
      outputPass.material = outputPass.fsQuad.material = material;
      outputPass._toneMapping = null; // it only prepares the material it has when the settings change: a match that follows the campus would have none
    }
    uniforms.depth.value = read.depthTexture;
    render(renderer, write, read, ...rest);
  };
}

// The camera lets in more light in dim rooms than outdoors, as those of phones do. It goes by the light all around, not by
// what it looks at: turning the head changes nothing.
let wanted = 1, looked = 0;
const AROUND = [[0, 0, 0], [110, 0, 0], [-110, 0, 0], [0, 110, 0], [0, -110, 0], [0, 0, 50], [0, 0, -40]];
export function openEye(outputPass, fine, { x, y, z }, dt, now) { // now: milliseconds
  if (!evening) return;
  if (now > looked) {
    looked = now + 200;
    let sum = 0;
    for (const [a, b, c] of AROUND) sum += Math.log(Math.max(fine.bright(x + a, -z + b, y + c), 0.02)) / AROUND.length;
    wanted = THREE.MathUtils.clamp(0.95 * (0.45 / Math.exp(sum)) ** 0.55, 0.9, 2);
  }
  const { eye } = outputPass.uniforms;
  eye.value += (wanted - eye.value) * (1 - Math.exp(-dt * 2.5));
}
