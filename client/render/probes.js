// Reflection probes: small panoramas of the map taken by the client itself, one or two per room, once the game has
// started. The world's materials use them for reflections, blurred according to the roughness, and to shade the relief.
// Each panorama is stored unfolded (octahedral mapping) in one atlas, so all the materials share the same textures.
import * as THREE from '/vendor/three.module.js';
import { FACE_LIGHT } from '/shared/mapdata.js';
import { areaOf } from './area.js';

export const LEVELS = 5; // sharp to very blurred; the last one is the diffuse light around the probe
export const SHINE_TILE = 96; // pixels of a panorama, for those kept in a picture
export const MAX_PROBES = 152;
const COLS = 8;
export const CELL = [96, 96, 55], GRID_TOP = 660; // game units covered by one cell of the lookup grid
export const LEAST = 60, REACH = 0.3; // how much farther than the nearest one a panorama still counts a little
export const ROUGH = [0, 0.18, 0.38, 0.65, 1];

// Reflections computed ahead (tools/scene/probes.mjs) are kept in a picture: brightness up to 16, on a logarithmic scale.
const unpack = (c) => `(exp2(${c} * 7.0112273) - 1.0) / 8.0`;
export const PACK = 'log2(1.0 + 8.0 * c) / 7.0112273';

// GLSL shared by the materials: PROBES_GLSL gives probeLight(position, normal, reflected direction, roughness).
export const PROBES_GLSL = /* glsl */`
uniform sampler2D probeAtlas;
uniform sampler2D probeData;
uniform highp sampler3D probeGrid;
uniform vec3 gridMin;
uniform vec3 gridSize;
uniform vec4 atlasSize; // width, height, tile, rows
uniform float probesOn;
vec2 octEncode(vec3 d) {
  d /= abs(d.x) + abs(d.y) + abs(d.z);
  vec2 p = d.y >= 0.0 ? d.xz : (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0);
  return p * 0.5 + 0.5;
}
vec3 probeLevel(float id, vec2 o, float level) {
  float t = atlasSize.z * exp2(-level);
  vec2 cell = vec2(mod(id, ${COLS}.0), floor(id / ${COLS}.0));
  vec2 base = level < 0.5 ? vec2(0.0) : vec2(atlasSize.z * ${COLS}.0, atlasSize.w * atlasSize.z * (1.0 - exp2(1.0 - level)));
  return texture2D(probeAtlas, (base + cell * t + 1.0 + o * (t - 2.0)) / atlasSize.xy).rgb;
}
vec3 probeSample(float id, vec3 d, float level) {
  vec2 o = octEncode(d);
  float l = floor(level);
  vec3 a = probeLevel(id, o, l);
  return level > l + 0.01 ? mix(a, probeLevel(id, o, min(l + 1.0, ${LEVELS - 1}.0)), level - l) : a;
}
// Direction that points, from the middle of the probe, at what the ray leaving p hits on the walls of the room.
vec3 boxed(vec3 p, vec3 d, vec3 at, vec3 lo, vec3 hi) { // p: in the room
  d = mix(d, vec3(1e-4), lessThan(abs(d), vec3(1e-4)));
  vec3 t = max((lo - p) / d, (hi - p) / d);
  return p + d * max(min(min(t.x, t.y), t.z), 0.0) - at;
}
// The panoramas to use at p, four at most, and how much of each. What it gives slides from one to the other without a step:
// the share of each depends only on how far it is next to the nearest, and those that a cell leaves out are too far to count.
struct Spot { vec3 at; vec3 lo; vec3 hi; float far; float ready; float out_; }; // out_: how far p is out of its room
Spot probeSpot(float id, vec3 p) {
  int i = int(id * 255.0 + 0.5);
  vec4 at = texelFetch(probeData, ivec2(0, i), 0), lo = texelFetch(probeData, ivec2(1, i), 0), hi = texelFetch(probeData, ivec2(2, i), 0);
  vec3 off = max(max(lo.xyz - p, p - hi.xyz) - vec3(0.0, 40.0, 0.0), 0.0);
  return Spot(at.xyz, lo.xyz, hi.xyz, length((p - at.xyz) * vec3(1.0, 2.0, 1.0)) + 4.0 * dot(off, vec3(1.0, 2.0, 1.0)) + lo.w, at.w, off.x + off.y + off.z); // as in makeGrid
}
vec4 probeCell(vec3 p) { return texelFetch(probeGrid, ivec3(clamp((p - gridMin) / vec3(${CELL[0]}.0, ${CELL[2]}.0, ${CELL[1]}.0), vec3(0.0), gridSize - 1.0)), 0); }
vec4 probeShares(vec4 cell, vec3 p, out Spot s[4]) {
  vec4 far = vec4(1e6);
  for (int i = 0; i < 4; i++) {
    if (cell[i] > 0.998) break;
    s[i] = probeSpot(cell[i], p);
    far[i] = s[i].far;
  }
  vec4 w = max(1.0 - ((far + ${LEAST}.0) / (min(min(far.x, far.y), min(far.z, far.w)) + ${LEAST}.0) - 1.0) / ${REACH}, 0.0);
  return w * w;
}
float probeBlur(float rough) { return rough < ${ROUGH[1]} ? rough / ${ROUGH[1]} : rough < ${ROUGH[2]} ? 1.0 + (rough - ${ROUGH[1]}) / ${(ROUGH[2] - ROUGH[1]).toFixed(3)} : 2.0 + min(1.0, (rough - ${ROUGH[2]}) / ${(ROUGH[3] - ROUGH[2]).toFixed(3)}); }
struct Probes { vec3 specular; vec3 flat_; vec3 bumped; float ready; };
Probes probeLight(vec3 p, vec3 Nf, vec3 N, vec3 R, float rough) {
  Probes s = Probes(vec3(0.0), vec3(0.0), vec3(0.0), 0.0);
  if (probesOn < 0.5) return s;
  vec3 q = p + Nf * 14.0;
  vec4 cell = probeCell(q);
  if (cell.r > 0.998) return s;
  Spot spots[4];
  vec4 w = probeShares(cell, q, spots);
  float level = probeBlur(rough), sum = 0.0;
  for (int i = 0; i < 4; i++) {
    if (w[i] < 0.001) continue;
    float id = floor(cell[i] * 255.0 + 0.5);
    Spot o = spots[i];
    if (o.ready < 0.5) continue;
    s.specular += probeSample(id, boxed(clamp(p, o.lo, o.hi), R, o.at, o.lo, o.hi), level) * w[i];
    s.flat_ += probeSample(id, Nf, ${LEVELS - 1}.0) * w[i];
    s.bumped += probeSample(id, N, ${LEVELS - 1}.0) * w[i];
    sum += w[i];
  }
  if (sum > 0.0) { s.specular /= sum; s.flat_ /= sum; s.bumped /= sum; s.ready = 1.0; }
  return s;
}`;

// probeShine(position, normal, reflected direction, roughness, outdoors): the reflection alone, from a picture. a: 0 where no
// probe is. Outdoors, 1, the lamps of a room behind a window are not seen on the wall next to it.
// Phones are slow at lists read at a computed place: there is none here, unlike in probeLight.
export const SHINE_GLSL = PROBES_GLSL.slice(0, PROBES_GLSL.indexOf('// The panoramas to use at p')) + PROBES_GLSL.match(/vec4 probeCell.*\n/)[0] + PROBES_GLSL.match(/float probeBlur.*\n/)[0] + /* glsl */`
// how far, as in probeSpot; w: how far p is out of its room
float shineFar(float id, vec3 p) {
  int i = int(id * 255.0 + 0.5);
  vec4 lo = texelFetch(probeData, ivec2(1, i), 0);
  vec3 off = max(max(lo.xyz - p, p - texelFetch(probeData, ivec2(2, i), 0).xyz) - vec3(0.0, 40.0, 0.0), 0.0);
  return length((p - texelFetch(probeData, ivec2(0, i), 0).xyz) * vec3(1.0, 2.0, 1.0)) + 4.0 * dot(off, vec3(1.0, 2.0, 1.0)) + lo.w;
}
vec4 probeShine(vec3 p, vec3 Nf, vec3 R, float rough, float outdoors) {
  vec3 q = p + Nf * 14.0;
  vec4 cell = probeCell(q);
  if (cell.r > 0.998) return vec4(0.0);
  vec4 far = vec4(0.0, vec3(1e6));
  if (cell.y < 0.998) { // alone, it counts wherever it is
    far.x = shineFar(cell.x, q);
    far.y = shineFar(cell.y, q);
    if (cell.z < 0.998) far.z = shineFar(cell.z, q);
    if (cell.w < 0.998) far.w = shineFar(cell.w, q);
  }
  vec4 w = max(1.0 - ((far + ${LEAST}.0) / (min(min(far.x, far.y), min(far.z, far.w)) + ${LEAST}.0) - 1.0) / ${REACH}, 0.0);
  w *= w;
  float level = probeBlur(rough), all = dot(w, vec4(1.0));
  vec4 c = vec4(0.0);
  for (int k = 0; k < 4; k++, w = w.yzwx, cell = cell.yzwx) { // turned rather than read at a computed place
    if (w.x < 0.001) continue;
    int i = int(cell.x * 255.0 + 0.5);
    vec4 at = texelFetch(probeData, ivec2(0, i), 0);
    vec3 lo = texelFetch(probeData, ivec2(1, i), 0).xyz, hi = texelFetch(probeData, ivec2(2, i), 0).xyz;
    vec3 off = max(max(lo - q, q - hi) - vec3(0.0, 40.0, 0.0), 0.0);
    float s = w.x * mix(1.0, step(5000.0, hi.x - lo.x), outdoors) * smoothstep(150.0, 20.0, off.x + off.y + off.z) * at.w;
    if (s < 0.001) continue;
    c += vec4(${unpack('probeSample(float(i), boxed(clamp(p, lo, hi), R, at.xyz, lo, hi), level)')}, 1.0) * s;
  }
  return vec4(c.rgb / max(c.a, 1e-4), c.a / max(all, 1e-4));
}`;

const FILTER = /* glsl */`
uniform samplerCube env;
uniform float rough;
uniform float tile;
uniform float faceSize;
uniform vec2 origin;
vec3 octDecode(vec2 o) {
  vec2 p = o * 2.0 - 1.0;
  vec3 d = vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y);
  if (d.y < 0.0) d.xz = (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0);
  return normalize(d);
}
// a lamp gives off far more light than its picture says: a polished floor shows it
vec3 glare(vec3 c) { return min(c * (1.0 + 4.0 * smoothstep(0.75, 1.3, max(c.r, max(c.g, c.b)))), vec3(24.0)); }
void main() {
  vec2 o = (gl_FragCoord.xy - origin - 1.0) / (tile - 2.0);
  // the border of a tile repeats what lies across the fold of the octahedron, so that filtering has no seam
  if (o.x < 0.0 || o.x > 1.0) { o.x = clamp(o.x, 0.0, 1.0); o.y = 1.0 - o.y; }
  if (o.y < 0.0 || o.y > 1.0) { o.y = clamp(o.y, 0.0, 1.0); o.x = 1.0 - o.x; }
  vec3 n = octDecode(o);
  if (rough == 0.0) { gl_FragColor = vec4(glare(textureLod(env, n, 0.0).rgb), 1.0); return; }
  vec3 a = abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), u = normalize(cross(a, n)), v = cross(n, u);
  vec3 sum = vec3(0.0);
  float tot = 0.0, a2 = pow(rough, 4.0);
  for (int i = 0; i < 48; i++) {
    float r = (float(i) + 0.5) / 48.0, f = float(i) * 2.399963, c, w;
    vec3 l;
    if (rough > 0.99) { c = sqrt(1.0 - r); l = u * cos(f) * sqrt(r) + v * sin(f) * sqrt(r) + n * c; w = 1.0; } // diffuse
    else {
      c = sqrt((1.0 - r) / (1.0 + (a2 - 1.0) * r));
      float s = sqrt(1.0 - c * c);
      l = reflect(-n, u * cos(f) * s + v * sin(f) * s + n * c);
      w = max(dot(l, n), 0.0);
    }
    vec3 seen = textureLod(env, l, log2(faceSize) - 3.6 + rough * 1.2).rgb;
    sum += (rough > 0.99 ? min(seen, vec3(24.0)) : glare(seen)) * w;
    tot += w;
  }
  gl_FragColor = vec4(sum / tot, 1.0);
}`;

const ray = (solid, a, d, len) => solid.trace(a, [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len], null);
export const free = (solid, a, b) => { const t = solid.trace(a, b, null); return t.fraction === 1 && !t.startsolid; };
const above = (solid, at) => { const up = ray(solid, at, [0, 0, 1], 4000); return up.startsolid ? 0 : up.fraction * 4000; }; // up to the ceiling
export const isOpen = (height) => height > 700;

// The walls around a place: the farthest hit of a few parallel rays, so that a pillar does not count as a wall.
export function roomOf(solid, at, height) {
  const open = isOpen(height), far = open ? 6000 : 0; // outdoors the reflections are as far as the sky
  const size = (d, side) => Math.max(far, ...[-40, 0, 40].map((o) => {
    const a = [at[0] + side[0] * o, at[1] + side[1] * o, at[2]];
    return free(solid, at, a) ? ray(solid, a, d, 3000).fraction * 3000 : 0;
  }));
  const X = [1, 0, 0], Y = [0, 1, 0];
  return { at, open, lo: [at[0] - size([-1, 0, 0], Y), at[1] - size([0, -1, 0], X), at[2] - 62], hi: [at[0] + size(X, Y), at[1] + size(Y, X), at[2] + (open ? 6000 : height)] };
}

export class ProbeField {
  // solid: the world's collision set; tile: size in pixels of a panorama; places: where they are taken (x, y, z, x, y, z…),
  // when that was chosen ahead (tools/scene/shines.mjs)
  constructor(map, solid, tile, places) {
    this.tile = tile;
    this.probes = places ? ProbeField.at(places, solid) : ProbeField.place(map, solid);
    this.queue = this.probes.map((_, i) => i);
    const n = this.probes.length, rows = Math.max(1, Math.ceil(n / COLS));
    const w = tile * COLS * 1.5, h = rows * tile;
    this.atlas = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    this.cube = new THREE.WebGLCubeRenderTarget(tile, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cam = new THREE.CubeCamera(4, 24000, this.cube);
    const data = this.data = new THREE.DataTexture(new Float32Array(Math.max(1, n) * 12), 3, Math.max(1, n), THREE.RGBAFormat, THREE.FloatType);
    this.probes.forEach((p, i) => data.image.data.set([p.at[0], p.at[2], -p.at[1], 0, p.lo[0], p.lo[2], -p.hi[1], p.open ? 500 : 0, p.hi[0], p.hi[2], -p.lo[1], 0], i * 12));
    data.needsUpdate = true;
    this.filling = this.makeGrid(map.models[0], areaOf(map).cells);
    const grid = this.filling.next().value; // empty for now: capture() fills it
    this.uniforms = {
      probeAtlas: { value: this.atlas.texture }, probeData: { value: data }, probeGrid: { value: grid.tex },
      gridMin: { value: grid.min }, gridSize: { value: grid.size }, atlasSize: { value: new THREE.Vector4(w, h, tile, rows) }, probesOn: { value: 1 },
    };
    this.filter = new THREE.ShaderMaterial({
      uniforms: { env: { value: this.cube.texture }, rough: { value: 0 }, tile: { value: 0 }, faceSize: { value: tile }, origin: { value: new THREE.Vector2() } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FILTER, depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.filter);
    this.quad.frustumCulled = false;
    this.quadCam = new THREE.Camera();
  }

  // Where a probe can stand: at eye height over the floors.
  static spots(map, solid) {
    const I = map.faceInts, F = map.faceFloats, m = map.models[0], spots = [];
    for (let f = m.firstface; f < m.firstface + m.numfaces; f++) {
      if (F[f * 19 + 2] < 0.95 || /^roof/.test(map.textures[I[f * 6 + 2]].name)) continue;
      if (I[f * 6 + 3] < 0 || map.faceLight[f] & FACE_LIGHT.NONE) continue; // a void between two walls
      const v = I[f * 6], c = I[f * 6 + 1], lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      let z = 0;
      for (let k = 0; k < c; k++) for (let a = 0; a < 2; a++) { const x = map.verts[(v + k) * 3 + a]; lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); z = map.verts[(v + k) * 3 + 2]; }
      const w = hi[0] - lo[0], d = hi[1] - lo[1];
      if (w * d < 9000 || Math.min(w, d) < 60) continue;
      const nx = Math.ceil(w / 400), ny = Math.ceil(d / 400);
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) spots.push({ at: [lo[0] + w * (i + 0.5) / nx, lo[1] + d * (j + 0.5) / ny, z + 62], area: w * d / nx / ny });
    }
    for (const s of spots) s.height = above(solid, s.at);
    return spots.filter((s) => s.height > 40).sort((a, b) => b.area - a.area);
  }

  static at(places, solid) {
    return Array.from({ length: places.length / 3 }, (_, i) => { const at = places.slice(i * 3, i * 3 + 3); return roomOf(solid, at, above(solid, at)); });
  }

  // Spread out: closer together indoors than outdoors. all: spots; out: those already chosen, to which it adds.
  static spread(solid, all, outdoors, wide, most, out) {
    for (const { at, height } of all) {
      if (out.length >= most) break;
      if (isOpen(height) !== outdoors) continue;
      const gap = (outdoors ? 3600 : height > 250 ? 800 : 620) * wide, apart = (p) => Math.hypot(p.at[0] - at[0], p.at[1] - at[1]);
      if (out.some((p) => Math.abs(p.at[2] - at[2]) < 150 && apart(p) < gap && (outdoors || wide < 1 && apart(p) < 90 || free(solid, p.at, at)))) continue;
      out.push(roomOf(solid, at, height));
    }
    return out;
  }

  // The rooms first, then the outdoors, which need few of them, then the gaps between the first ones.
  static place(map, solid) {
    const all = ProbeField.spots(map, solid), out = [];
    for (const [outdoors, wide, most] of [[false, 1, 110], [true, 1, MAX_PROBES], [false, 0.6, MAX_PROBES]]) ProbeField.spread(solid, all, outdoors, wide, most, out);
    return out;
  }

  // For every cell of the map, the probes that may be the nearest somewhere in it, those whose room contains it first: four at
  // most, the closest to the cell and to its middle, for a corner of the cell may be near many. Those that count nowhere in the
  // cell are left out: a phone would work out how far they are at each pixel for nothing.
  // In slices (one per frame): it takes a fifth of a second on a fast machine. bottom: under the first cells, see area.js.
  *makeGrid({ mins, maxs }, bottom = mins?.[2] ?? 0) {
    const lo = [mins?.[0] ?? 0, mins?.[1] ?? 0, bottom], hi = [0, 1, 2].map((k) => maxs?.[k] ?? 0);
    const n = lo.map((x, k) => Math.max(1, Math.min(256, Math.ceil(((k === 2 ? Math.min(hi[2], GRID_TOP) : hi[k]) - x) / CELL[k]))));
    const cells = new Uint8Array(n[0] * n[1] * n[2] * 4).fill(255);
    const tex = new THREE.Data3DTexture(cells, n[0], n[2], n[1]);
    tex.format = THREE.RGBAFormat;
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    this.grid = tex;
    yield { tex, min: new THREE.Vector3(lo[0], lo[2], -(lo[1] + n[1] * CELL[1])), size: new THREE.Vector3(n[0], n[2], n[1]) };
    const [hx, hy, hz] = CELL.map((c) => c / 2), out = (v, half, a, b) => Math.max(0, a - v - half, v - half - b), away = (v, half, a) => Math.max(0, Math.abs(v - a) - half);
    const most = ({ at, lo, hi, open }, x, y, z) => Math.hypot(Math.abs(x - at[0]) + hx, Math.abs(y - at[1]) + hy, 2 * (Math.abs(z - at[2]) + hz)) + 4 * (out(x, -hx, lo[0], hi[0]) + out(y, -hy, lo[1], hi[1]) + 2 * out(z, 40 - hz, lo[2], hi[2])) + (open ? 500 : 0);
    const all = n[2] * n[1], best = [0, 0, 0, 0], ids = [0, 0, 0, 0], close = [0, 0, 0, 0];
    for (let row = 0; row < all; row++) {
      if (row && row % 16 === 0) yield;
      const k = Math.floor(row / n[1]), j = row % n[1], y = lo[1] + (j + 0.5) * CELL[1], z = lo[2] + (k + 0.5) * CELL[2];
      // the closest that each can be to the cell (flat, more), and to its middle (mid, over): what does not change along the row first
      const near = this.probes.map((p, id) => {
        const { at, lo, hi } = p, far = p.open ? 500 : 0;
        return { id, x: at[0], lo: lo[0], hi: hi[0], flat: away(y, hy, at[1]) ** 2 + (2 * away(z, hz, at[2])) ** 2, more: 4 * (out(y, hy, lo[1], hi[1]) + 2 * out(z, hz + 40, lo[2], hi[2])) + far,
          mid: (y - at[1]) ** 2 + (2 * (z - at[2])) ** 2, over: 4 * (out(y, 0, lo[1], hi[1]) + 2 * out(z, 40, lo[2], hi[2])) + far };
      }).sort((a, b) => Math.sqrt(a.flat) + a.more - Math.sqrt(b.flat) - b.more);
      for (let i = 0; i < n[0]; i++) {
        const x = lo[0] + (i + 0.5) * CELL[0];
        best.fill(Infinity); ids.fill(255);
        for (const p of near) {
          if (2 * (Math.sqrt(p.flat) + p.more) >= best[3]) break;
          const d = Math.sqrt(away(x, hx, p.x) ** 2 + p.flat) + 4 * out(x, hx, p.lo, p.hi) + p.more;
          const both = d + Math.sqrt((x - p.x) ** 2 + p.mid) + 4 * out(x, 0, p.lo, p.hi) + p.over;
          if (both >= best[3]) continue;
          let at = 3;
          for (; at && best[at - 1] > both; at--) { best[at] = best[at - 1]; ids[at] = ids[at - 1]; close[at] = close[at - 1]; }
          best[at] = both; ids[at] = p.id; close[at] = d;
        }
        let least = Infinity; // the nearest one is never farther than that in the cell
        for (const id of ids) if (id < 255) least = Math.min(least, most(this.probes[id], x, y, z));
        let kept = 1;
        for (let at = 1; at < 4; at++) if (ids[at] < 255 && close[at] + LEAST <= (1 + REACH) * (least + LEAST)) ids[kept++] = ids[at];
        while (kept < 4) ids[kept++] = 255;
        cells.set(ids, ((n[1] - 1 - j) * n[2] * n[0] + k * n[0] + i) * 4); // three.js axes: x, height, -y
      }
    }
    tex.needsUpdate = true;
  }

  // Called once per frame. Finishes the grid, then takes the panorama nearest to the camera among those still missing. Returns false when all are done.
  capture(renderer, group, camera) {
    if (this.filling) {
      const end = performance.now() + 3;
      while (performance.now() < end) if (this.filling.next().done) { this.filling = null; break; }
      return true;
    }
    if (!this.queue.length) return false;
    const far = (i) => { const p = this.probes[i].at; return Math.hypot(p[0] - camera.position.x, p[2] - camera.position.y, -p[1] - camera.position.z); };
    const at = this.queue.reduce((best, _, k) => (far(this.queue[k]) < far(this.queue[best]) ? k : best), 0);
    const [i] = this.queue.splice(at, 1);
    const D = this.data.image.data, target = renderer.getRenderTarget(), auto = renderer.autoClear;
    this.uniforms.probesOn.value = 0;
    renderer.autoClear = true;
    this.cam.position.set(D[i * 12], D[i * 12 + 1], D[i * 12 + 2]);
    this.cam.update(renderer, group);
    renderer.autoClear = false;
    const T = this.tile, rows = this.uniforms.atlasSize.value.w, u = this.filter.uniforms;
    for (let l = 0; l < LEVELS; l++) {
      const t = T >> l, x = (i % COLS) * t + (l ? T * COLS : 0), y = Math.floor(i / COLS) * t + (l ? rows * T * (1 - 2 ** (1 - l)) : 0);
      u.rough.value = ROUGH[l]; u.tile.value = t; u.origin.value.set(x, y);
      this.atlas.viewport.set(x, y, t, t);
      renderer.setRenderTarget(this.atlas);
      renderer.render(this.quad, this.quadCam);
    }
    renderer.setRenderTarget(target);
    renderer.autoClear = auto;
    this.uniforms.probesOn.value = 1;
    D[i * 12 + 3] = 1;
    this.data.needsUpdate = true;
    return true;
  }

  // Except in high quality, the panoramas are not taken: they come from a picture.
  async fill(texture) {
    for (let end = 0; this.filling && !this.filling.next().done;) if (performance.now() > end) { await new Promise((r) => setTimeout(r)); end = performance.now() + 5; }
    this.filling = null;
    this.queue = [];
    this.atlas.dispose();
    this.atlas = texture;
    this.uniforms.probeAtlas.value = texture;
    this.probes.forEach((_, i) => { this.data.image.data[i * 12 + 3] = 1; });
    this.data.needsUpdate = true;
  }

  dispose() {
    for (const o of [this.atlas, this.cube, this.data, this.grid, this.filter, this.quad.geometry]) o.dispose();
  }
}
