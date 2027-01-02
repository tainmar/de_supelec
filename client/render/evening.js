// The campus late on a fine afternoon: a low golden sun, long shadows, blue shade, and rooms where the lamps are on. It goes
// with the light computed ahead for that hour (fine.js): dress() says whether the map on show has it. A match of
// Counter-Strike keeps the light of its map.
// The shaders (surface.js, trees.js, grass.js) take what is here with their define EVENING. No pass is added to draw it.
import * as THREE from '/vendor/three.module.js';
import { PALE, softness } from './looks.js';
import { AIR_GLSL, airAlong } from './fine.js';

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
// mirrored(d, sun): what the dark glass of a front shows in that direction: the sky, and under it the lawn and the trees. Never a
// panorama: those around are mostly of rooms, or of a place that a wall hides.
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
vec3 mirrored(vec3 d, vec3 sun) { return mix(vec3(0.2, 0.2, 0.17), clearSky(d, sun) * 0.8, smoothstep(-0.02, 0.03, d.y)); }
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
    if (an.y > 0.9 && cork > -0.5) albedo = mix(albedo, l * vec3(1.5, 0.84, 0.84), 0.7 * red); // the red concrete, that a golden sun would turn to blood or to orange; not the seat of an orange chair, that it would turn pink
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
  if (rough < 0.5 && pane < 0.5 && outdoor() > 0.0) {
    vec3 r = reflect(-V, normalize(mix(Nf, N, 0.4)));
    if (r.y > -0.05) spec += clearSky(r, sunDir) * (0.04 + 0.96 * pow(1.0 - nv, 5.0)) * outdoor() * smoothstep(0.5, 0.1, rough) * 1.1;
  }`;
// Panes. dirt, fres and cover are there. Those that are dark mirror the lawn and the trees too, under the sky.
export const EVENING_GLASS = /* glsl */`
  vec3 back = mix(lm * 0.3, clearSky(reflect(-V, Nf), sunDir) * 0.8, outdoor());
  if (dark > 0.0) {
    if (!gl_FrontFacing) discard;
    cover = max(cover, dark);
    back = mirrored(reflect(-V, Nf), sunDir) * (fres + 0.05);
    gl_FragColor = vec4(haze(back / cover, -V, dist, sunDir) * cover, cover);
  } else
  gl_FragColor = vec4(albedo * lm * dirt + back * (fres + 0.05), cover);`;

// ------------------------------------------------------------------ people

const none = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
none.needsUpdate = true;
const AIR = { airMean: { value: none }, airSlope: { value: none }, airAlong: { value: airAlong([[], [], []]) }, airSize: { value: new THREE.Vector3(1, 1, 1) } };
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
const PLACED = 4; // parts of a picture at most, see PLACES in looks.js
// The same body in other colours. sheet: where its clothes and hair are, those of everybody side by side; cell: where theirs is
// in it (from, size); was: how light each of the three is in the picture; now: their colours, null to leave one as it is;
// places: what the sheet does not say well, see PLACES in looks.js.
export function otherColours(material, { sheet, cell, was, now, places = [] }) {
  if (places.length > PLACED) throw new Error(`more than ${PLACED} places`);
  const place = (f) => ({ value: Array.from({ length: PLACED }, (_, i) => new THREE.Vector4(...(places[i] ? f(places[i]) : [9, 9, 9, 9]))) });
  const m = material.clone(), own = {
    sheet: { value: sheet }, cell: { value: new THREE.Vector4(...cell) }, was: { value: new THREE.Vector3(...was) },
    soft: { value: new THREE.Vector3(...now.map((c, k) => (c ? softness(was[k], c) : 1))) },
    at: place((p) => p.at), isAt: place((p) => [...p.is, p.dark ? 1 : 0]),
    changed: { value: new THREE.Vector3(...now.map((c) => (c ? 1 : 0))) }, cloth: { value: now.map((c) => c ?? new THREE.Color()) },
  };
  m.onBeforeCompile = (shader) => {
    material.onBeforeCompile(shader);
    Object.assign(shader.uniforms, own);
    shader.fragmentShader = 'uniform sampler2D sheet;\nuniform vec4 cell;\nuniform vec3 was, soft, changed;\nuniform vec3 cloth[3];\nuniform vec4 at[' + PLACED + '], isAt[' + PLACED + '];\n' + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      {
        // all or nothing, but for the edges: a tenth of a white shirt is a lot on a black one
        vec3 where = clamp(texture2D(sheet, cell.xy + vMapUv * cell.zw).rgb * 1.5 - 0.25, 0.0, 1.0);
        float light = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        for (int i = 0; i < ${PLACED}; i++) if (all(greaterThan(vMapUv, at[i].xy)) && all(lessThan(vMapUv, at[i].zw))) where = isAt[i].xyz * (isAt[i].w > 0.5 ? smoothstep(0.06, 0.02, light) : 1.0);
        where *= changed;
        where.x *= 1.0 - smoothstep(${PALE.times.map((x) => x.toFixed(2))}, light / (was.x + 0.006)) * smoothstep(${PALE.light.map((x) => x.toFixed(2))}, light); // another() in looks.js
        vec3 folds = pow((light + 0.006) / (was + 0.006), soft);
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
// them and a strip that leads away from the sun, folded on each step of a staircase, TREADS of them at most. Each point lies on
// what is below, laid by `lay`: across the way of the light, up from the feet, and along it (a part of the length for the strip).
const SPOKES = 12, TREADS = 12, DISC = 1 + SPOKES, POINTS = DISC + 3 * 2 * TREADS;
const AT_FEET = 22, BESIDE = 14; // how far the shadow of the feet goes, and the other one to each side
const STEP = 14, DROP = 90; // the highest step it climbs or goes down; how far below somebody who jumps the ground is looked for
const PACE = 8; // between two looks at the ground along the strip: less than a step is deep
const spokes = Array.from({ length: SPOKES }, (_, i) => [Math.cos((i / SPOKES) * Math.PI * 2), Math.sin((i / SPOKES) * Math.PI * 2)]);

export function flatShadow() {
  const out = new Float32Array(POINTS * 3);
  spokes.forEach(([a, b], i) => out.set([a * AT_FEET, 0, b * AT_FEET], (1 + i) * 3));
  for (let j = 0; j < 2 * TREADS; j++) for (const k of [0, 1, 2]) out.set([(k - 1) * BESIDE, 0, j ? 1 : 0], (DISC + j * 3 + k) * 3);
  return out;
}

// Lays the shadow of somebody on what is under them. ground(x, y, from, to): the height of what is there between these two
// heights of the map, or null; feet: [x, y, z]; away: the direction of the shadow on the map; long: its length. Where the ground
// stops, at the edge of a table or in front of a wall, the shadow stops. Returns how high above the ground they are, and whether
// it is level all around; null when there is none.
const FLAT = flatShadow();
export function lay(out, ground, [x, y, z], [ax, ay], long) {
  const height = (across, along, near, reach = STEP) => ground(x + ax * along + ay * across, y + ay * along - ax * across, near + reach, near - reach);
  const under = height(0, 0, z - (DROP - STEP) / 2, (DROP + STEP) / 2);
  if (under === null) return null;
  out.set(FLAT);
  for (let i = 0; i < POINTS; i++) out[i * 3 + 1] = under - z;
  // level all around, as nearly everywhere: nothing more to look for
  const level = (h) => h !== null && Math.abs(h - under) < 0.3;
  const flat = [0, 3, 6, 9].every((i) => level(height(spokes[i][0] * AT_FEET, spokes[i][1] * AT_FEET, under)));
  let clear = flat;
  for (let t = PACE * 2; clear && t < long; t += PACE * 2) clear = level(height(0, t, under));
  if (clear) return { high: z - under, level: true };

  // the same ground, a slope at most, not another step
  const same = (h, was, far) => h !== null && Math.abs(h - was) < 1 + 0.55 * far;
  if (!flat) spokes.forEach(([a, b], i) => {
    let far = 0, h = under;
    for (let r = AT_FEET / 4; r <= AT_FEET; r += AT_FEET / 4) {
      let next = height(a * r, b * r, h), to = r;
      if (!same(next, h, r - far)) {
        for (let half = AT_FEET / 8; half > 0.6; half /= 2) { const t = to - half; if (same(height(a * t, b * t, h), h, t - far)) break; to = t; }
        to = Math.max(far, to - AT_FEET / 8); next = null;
      }
      far = to;
      if (next === null) { h = height(a * far, b * far, h) ?? h; break; }
      h = next;
    }
    out.set([a * far, h - z, b * far], (1 + i) * 3);
  });

  // The treads under one side of the strip, or its middle: [from, height there, to, height there].
  const treads = (across) => {
    const all = [];
    let from = 0, at = 0, h = height(across, 0, under), rise = null;
    if (h === null) return all;
    let first = h;
    while (at < long && all.length < TREADS) {
      const next = Math.min(long, at + PACE), there = height(across, next, h), steep = there === null ? 0 : (there - h) / (next - at);
      if (same(there, h, next - at) && (rise === null || Math.abs(steep - rise) < 0.12)) { at = next; h = there; rise ??= steep; continue; }
      // where it changes, as near as a picture shows it
      let on = at, off = next, last = h, then = there;
      while (off - on > 0.1) { const t = (on + off) / 2, now = height(across, t, last); if (now !== null && Math.abs(now - last) < 1 + 0.2 * (t - on)) { on = t; last = now; } else { off = t; then = now; } }
      all.push([from, first, on, last]);
      if (then === null) return all;
      from = at = off; first = h = then; rise = null;
    }
    if (all.length < TREADS) all.push([from, first, at, h]);
    return all;
  };
  const middle = treads(0), sides = [treads(-BESIDE), middle, treads(BESIDE)];
  // The same step has the same place in the three: a side may begin one step further, or one before.
  const shift = sides.map((side) => {
    if (!side.length || !middle.length) return 0;
    let best = 0, least = Infinity;
    for (const by of [0, 1, -1, 2, -2]) {
      const off = Math.abs((side[Math.max(0, -by)]?.[1] ?? 1e9) - (middle[Math.max(0, by)]?.[1] ?? -1e9)) + Math.abs(by) * 0.5;
      if (off < least) { least = off; best = by; }
    }
    return best;
  }), before = Math.min(...shift);
  sides.forEach((side, k) => {
    const across = (k - 1) * BESIDE;
    for (let j = 0; j < TREADS; j++) {
      const i = j - (shift[k] - before), own = side[i], at = (DISC + j * 6) * 3;
      // before its first step or after its last, there is nothing on this side: it waits at the end of what there is
      const [t0, h0, t1, h1] = own ?? (side.length ? (i < 0 ? [side[0][0], side[0][1], side[0][0], side[0][1]] : [side.at(-1)[2], side.at(-1)[3], side.at(-1)[2], side.at(-1)[3]]) : [0, under, 0, under]);
      const x = side.length ? across : 0;
      out.set([x, h0 - z, t0 / long], at + k * 3); out.set([x, h1 - z, t1 / long], at + 9 + k * 3);
    }
  });
  return { high: z - under, level: false };
}

const shadowShape = () => {
  const g = new THREE.BufferGeometry(), idx = [];
  for (let i = 0; i < SPOKES; i++) idx.push(0, 1 + i, 1 + ((i + 1) % SPOKES));
  for (let j = 0; j + 1 < 2 * TREADS; j++) for (const k of [0, 1]) { const a = DISC + j * 3 + k, c = a + 3; idx.push(a, a + 1, c + 1, a, c + 1, c); }
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: POINTS * 3 }, (_, i) => (i % 3 ? 0 : i / 3)), 3)); // which point it is
  g.setIndex(idx);
  return g;
};
let shape = null;

const TALL = 70; // of somebody who stands, as the shader draws them
// Who sits, or lies, has the shadow of their own pose: these joints, and the limbs between them, [from, to, thick].
export const JOINTS = ['Pelvis', 'Neck', 'Head', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot', 'L_Hand', 'R_Hand'];
const LIMBS = [[0, 1, 7], [1, 2, 4.4], [0, 3, 3.8], [0, 4, 3.8], [3, 5, 2.8], [4, 6, 2.8], [1, 7, 2.2], [1, 8, 2.2]];

// Where the shadow of each joint falls, in the picture of the shader: across the light, and along it as if it stood up. joints:
// [x, y, z] from the feet, as three.js has them. Gives the part of the ground that it covers too: [left, right, from, to].
export function project(out, joints, { x, y, z }) {
  const flat = Math.hypot(x, z) || 1, [ax, az] = [-x / flat, -z / flat], rise = TALL / reachOf(flat, y), box = [1e9, -1e9, 1e9, -1e9];
  joints.forEach(([jx, jy, jz], i) => {
    const across = jz * ax - jx * az, up = jy + (jx * ax + jz * az) * rise;
    out[i].set(across, up);
    box[0] = Math.min(box[0], across - 10); box[1] = Math.max(box[1], across + 10);
    box[2] = Math.min(box[2], (up - 10) / rise); box[3] = Math.max(box[3], (up + 10) / rise);
  });
  return box;
}
// How far the head of somebody who stands throws its shadow.
const reachOf = (flat, up) => Math.min((TALL * flat) / Math.max(up, 0.05), 330);

// joints: as above, or null for somebody who stands. world: the ground may lean.
export function poseShadow(mesh, joints, world, feet) {
  const mine = mesh?.onGround;
  if (!mine) return;
  mine.posed.value = joints ? 1 : 0;
  if (!joints) return;
  const sun = SUN.sunDir.value, flat = Math.hypot(sun.x, sun.z) || 1, [ax, ay] = [-sun.x / flat, sun.z / flat];
  mine.box.value.fromArray(project(mine.bones.value, joints, sun));
  if (mine.leans === feet.join()) return;
  const ground = groundOf(world), under = (across, along) => ground(feet[0] + ax * along + ay * across, feet[1] + ay * along - ax * across, feet[2] + STEP, feet[2] - STEP) ?? feet[2];
  const lean = (a, b) => (Math.abs(a - b) < 12 ? (a - b) / 40 : 0); // more than that is an edge
  mine.tilt.value.set(lean(under(20, 0), under(-20, 0)), lean(under(0, 20), under(0, -20)));
  mine.leans = feet.join();
}

export function castShadow() {
  const spots = { value: FLAT }, high = { value: 0 }, laid = { value: new THREE.Vector4(0, 0, 0, 0) }; // under them, flat, as long as nobody lays it
  const posed = { value: 0 }, bones = { value: JOINTS.map(() => new THREE.Vector2()) }, box = { value: new THREE.Vector4() }, tilt = { value: new THREE.Vector2() };
  const m = new THREE.ShaderMaterial({
    uniforms: { ...SUN, get sunOn() { return SUN.sunOn; }, spots, high, laid, posed, bones, box, tilt }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
    side: THREE.FrontSide, // the front of a step, seen from behind it, would come through the step
    blending: THREE.MultiplyBlending,
    vertexShader: /* glsl */`
      uniform vec3 sunDir;
      uniform vec3 spots[${POINTS}];
      uniform vec4 laid; // where they stood when it was, and 1 where it must stay: only its picture goes along with them over the steps
      uniform float posed; // 1 for who sits: see project
      uniform vec4 box;
      uniform vec2 tilt;
      varying vec2 vAt; // across, and along the shadow: 0 at the feet, 1 at the head
      varying float vFeet; // 1 on the disc, 0 on the strip
      varying vec3 vPlace;
      void main() {
        vec2 away = -normalize(sunDir.xz);
        float len = min(70.0 * length(sunDir.xz) / max(sunDir.y, 0.05), 330.0);
        vec3 spot = spots[int(position.x)];
        vFeet = position.x < ${DISC}.0 - 0.5 ? 1.0 : 0.0;
        vec2 at = vec2(spot.x, vFeet > 0.5 ? spot.z : spot.z * (len + 8.0));
        vec3 feet = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, from = laid.w > 0.5 ? laid.xyz : feet;
        vPlace = from + vec3(away.x * at.y - away.y * at.x, spot.y + 0.4, away.y * at.y + away.x * at.x);
        vec2 moved = from.xz - feet.xz;
        at += vec2(dot(moved, vec2(-away.y, away.x)), dot(moved, away));
        if (posed > 0.5) {
          at = vFeet > 0.5 ? spot.xz : vec2(mix(box.x, box.y, spot.x / ${(2 * BESIDE).toFixed(1)} + 0.5), mix(box.z, box.w, spot.z));
          vPlace = feet + vec3(away.x * at.y - away.y * at.x, dot(tilt, at) + 0.4, away.y * at.y + away.x * at.x);
        }
        vAt = vec2(at.x, at.y / len);
        gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
      }`,
    fragmentShader: AIR_GLSL + SUN_AT + /* glsl */`
      varying vec2 vAt;
      varying float vFeet;
      varying vec3 vPlace;
      uniform float high; // of the feet over the ground
      uniform float posed;
      uniform vec2 bones[${JOINTS.length}];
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
        float body = 0.0;
        if (posed > 0.5) { s = 1.6; ${LIMBS.map(([a, b, r]) => `body = max(body, limb(p, bones[${a}], bones[${b}], ${r.toFixed(1)}, s));`).join(' ')} }
        else body = max(max(limb(p, vec2(-4.0, 0.0), vec2(-3.2, 32.0), 3.2, s), limb(p, vec2(4.0, 0.0), vec2(3.2, 32.0), 3.2, s)), max(limb(p, vec2(0.0, 36.0), vec2(0.0, 52.0), 8.2, s), limb(p, vec2(0.0, 63.0), vec2(0.0, 65.0), 4.2, s)));
        body *= sunAt(vPlace + vec3(0.0, 4.0, 0.0) + sunDir * 6.0) * sunOn;
        // the front of a step that goes down has its back to the sun: there is nothing to take from it
        vec3 facing = cross(dFdx(vPlace), dFdy(vPlace));
        if (abs(facing.y) < 0.3 * length(facing) && dot(cameraPosition.xz - vPlace.xz, sunDir.xz) < 0.0) body = 0.0;
        // what is left without the sun: blue outdoors, the light of the lamps in a room
        vec3 light = airLight(vPlace + vec3(0.0, 8.0, 0.0), vec3(0.0, 1.0, 0.0)), sun = vec3(${SUNLIGHT.map((x) => x.toFixed(2)).join(', ')}) * max(sunDir.y, 0.0) * 0.85;
        // the darker of the two, and the disc has already done its part
        gl_FragColor = vec4(min(k, mix(vec3(1.0), light / (light + sun), body)) / k, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(shape ??= shadowShape(), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.onGround = { spots, high, laid, posed, bones, box, tilt, at: null, own: null };
  return mesh;
}

// What is under a place, kept: a staircase that everybody takes is looked at once. In squares of one unit, looked at a little
// beside their middle: walls and steps stand on whole numbers, and a trace along a face is inside it.
const known = new Map();
let of = null, since = 0;
export function groundOf(world) {
  const now = performance.now();
  if (of !== world || now - since > 15000) { known.clear(); of = world; since = now; } // a door has opened, meanwhile
  return (x, y, from, to) => {
    const i = Math.floor(x), j = Math.floor(y), top = Math.ceil(from / 4), key = ((i + 8192) * 16384 + j + 8192) * 1024 + top + 512;
    let h = known.get(key);
    if (h === undefined) {
      const t = world.traceLine([i + 0.53, j + 0.47, top * 4], [i + 0.53, j + 0.47, top * 4 - 2 * STEP - 4]);
      known.set(key, h = t.startsolid || t.fraction === 1 ? null : t.endpos[2]);
    }
    return h !== null && h >= to ? h : null;
  };
}

// The shadow of a body follows what it stands on. feet: [x, y, z] on the map; near: how far they have to move for it to be laid
// again, where the ground is not level: less than what the strip has to spare on each side; twice that on a level floor. Says whether it was.
export function layShadow(mesh, world, feet, near = 2) {
  const mine = mesh?.onGround;
  if (!mine || (mine.at && Math.abs(feet[2] - mine.at[2]) < 1 && Math.hypot(feet[0] - mine.at[0], feet[1] - mine.at[1]) < (mine.laid.value.w ? near : near * 2))) return false;
  const { x, y, z } = SUN.sunDir.value, flat = Math.hypot(x, z) || 1, long = Math.min((70 * flat) / Math.max(y, 0.05), 330) + 8, beside = groundOf(world);
  const how = lay(mine.own ??= new Float32Array(POINTS * 3), (px, py, from, to) => {
    if (px !== feet[0] || py !== feet[1]) return beside(px, py, from, to);
    const t = world.traceLine([px, py, from], [px, py, to]); // right under them, as far as it is
    return t.startsolid || t.fraction === 1 ? null : t.endpos[2];
  }, feet, [-x / flat, z / flat], long);
  mine.at = feet.slice();
  mine.spots.value = how ? mine.own : FLAT;
  mine.high.value = how?.high ?? 0;
  mine.laid.value.set(feet[0], feet[2], -feet[1], how && !how.level ? 1 : 0);
  mesh.visible = !!how;
  return true;
}

// Too far for anybody to see what it lies on: flat under them again, or it would stay where it was last laid.
export function liftShadow(mesh) {
  const mine = mesh?.onGround;
  if (!mine?.at) return;
  mine.at = null;
  mine.spots.value = FLAT; mine.high.value = 0; mine.laid.value.w = 0;
  mesh.visible = true;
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
uniform vec3 night; // a room by night: from how far it gets dark, how far it is darkest, and how much (0: never)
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
  float o = 0.0, w = 1.0;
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
  // by night, the lamps are over what one looks at: warm there, dim and blue behind. One over the distance is there already.
  float dark = night.z * smoothstep(night.x, night.y, 1.0 / max(w, 1e-5));
  c *= mix(mix(vec3(1.0), vec3(1.2, 1.0, 0.74), night.z), vec3(0.2, 0.19, 0.36), dark);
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
// A room lit for the evening, for as long as a game wants it: what is further than `near` from the camera gets dim and blue, down
// to `far`; what is closer is warm. Nothing (0) gives the room back as it is.
const NIGHT = { value: new THREE.Vector3(0, 1, 0) };
export function nightfall(near = 0, far = 1, much = 0) { NIGHT.value.set(near, far, much); }
export function cornersOff(off) { if (off) developed.defines.PLAIN = 1; else delete developed.defines.PLAIN; developed.needsUpdate = true; }

export function develop(outputPass, camera) {
  const usual = outputPass.material, uniforms = Object.assign(outputPass.uniforms, { depth: { value: null }, planes: { value: new THREE.Vector2(camera.near, camera.far) }, eye: { value: 1 }, night: NIGHT, part: { value: new THREE.Vector2(1, 1) }, last: { value: new THREE.Vector2(1, 1) } });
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
