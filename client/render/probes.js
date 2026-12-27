// Reflection probes: small panoramas of the map taken by the client itself, one or two per room, once the game has
// started. The world's materials use them for reflections, blurred according to the roughness, and to shade the relief.
// Each panorama is stored unfolded (octahedral mapping) in one atlas, so all the materials share the same textures.
import * as THREE from '/vendor/three.module.js';

export const LEVELS = 5; // sharp to very blurred; the last one is the diffuse light around the probe
const COLS = 8, MAX_PROBES = 144;
const CELL = [96, 96, 110], GRID_TOP = 660; // game units covered by one cell of the lookup grid
const ROUGH = [0, 0.18, 0.38, 0.65, 1];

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
vec3 boxed(vec3 p, vec3 d, vec3 at, vec3 lo, vec3 hi) {
  vec3 t = max((lo - p) / d, (hi - p) / d);
  float k = min(min(t.x, t.y), t.z);
  return k > 0.0 ? p + d * k - at : d;
}
struct Probes { vec3 specular; vec3 flat_; vec3 bumped; float ready; };
Probes probeLight(vec3 p, vec3 Nf, vec3 N, vec3 R, float rough) {
  Probes s = Probes(vec3(0.0), vec3(0.0), vec3(0.0), 0.0);
  if (probesOn < 0.5) return s;
  vec4 two = texelFetch(probeGrid, ivec3(clamp((p + Nf * 14.0 - gridMin) / vec3(${CELL[0]}.0, ${CELL[2]}.0, ${CELL[1]}.0), vec3(0.0), gridSize - 1.0)), 0);
  float level = rough < ${ROUGH[1]} ? rough / ${ROUGH[1]} : rough < ${ROUGH[2]} ? 1.0 + (rough - ${ROUGH[1]}) / ${(ROUGH[2] - ROUGH[1]).toFixed(3)} : 2.0 + min(1.0, (rough - ${ROUGH[2]}) / ${(ROUGH[3] - ROUGH[2]).toFixed(3)});
  float wa = 0.0;
  for (int i = 0; i < 2; i++) {
    int id = int((i == 0 ? two.r : two.g) * 255.0 + 0.5);
    if (id == 255) break;
    vec4 at = texelFetch(probeData, ivec2(0, id), 0);
    if (at.w < 0.5) continue;
    vec3 lo = texelFetch(probeData, ivec2(1, id), 0).xyz, hi = texelFetch(probeData, ivec2(2, id), 0).xyz;
    // the second one only counts near the border between the two
    float w = 1.0 / (pow(distance(p, at.xyz), 4.0) + 1.0);
    vec3 b = clamp(p, lo, hi);
    s.specular += probeSample(float(id), boxed(b, R, at.xyz, lo, hi), level) * w;
    s.flat_ += probeSample(float(id), Nf, ${LEVELS - 1}.0) * w;
    s.bumped += probeSample(float(id), N, ${LEVELS - 1}.0) * w;
    wa += w;
  }
  if (wa > 0.0) { s.specular /= wa; s.flat_ /= wa; s.bumped /= wa; s.ready = 1.0; }
  return s;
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
void main() {
  vec2 o = (gl_FragCoord.xy - origin - 1.0) / (tile - 2.0);
  // the border of a tile repeats what lies across the fold of the octahedron, so that filtering has no seam
  if (o.x < 0.0 || o.x > 1.0) { o.x = clamp(o.x, 0.0, 1.0); o.y = 1.0 - o.y; }
  if (o.y < 0.0 || o.y > 1.0) { o.y = clamp(o.y, 0.0, 1.0); o.x = 1.0 - o.x; }
  vec3 n = octDecode(o);
  if (rough == 0.0) { gl_FragColor = vec4(min(textureLod(env, n, 0.0).rgb, vec3(24.0)), 1.0); return; }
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
    sum += min(textureLod(env, l, log2(faceSize) - 3.6 + rough * 1.2).rgb, vec3(24.0)) * w;
    tot += w;
  }
  gl_FragColor = vec4(sum / tot, 1.0);
}`;

export class ProbeField {
  // solid: the world's collision set; tile: size in pixels of a panorama
  constructor(map, solid, tile) {
    this.tile = tile;
    this.probes = this.place(map, solid);
    this.queue = this.probes.map((_, i) => i);
    const n = this.probes.length, rows = Math.max(1, Math.ceil(n / COLS));
    const w = tile * COLS * 1.5, h = rows * tile;
    this.atlas = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    this.cube = new THREE.WebGLCubeRenderTarget(tile, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cam = new THREE.CubeCamera(4, 24000, this.cube);
    const data = this.data = new THREE.DataTexture(new Float32Array(Math.max(1, n) * 12), 3, Math.max(1, n), THREE.RGBAFormat, THREE.FloatType);
    this.probes.forEach((p, i) => data.image.data.set([p.at[0], p.at[2], -p.at[1], 0, p.lo[0], p.lo[2], -p.hi[1], 0, p.hi[0], p.hi[2], -p.lo[1], 0], i * 12));
    data.needsUpdate = true;
    this.filling = this.makeGrid(map);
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

  // Probes stand at eye height over the floors, spread out: closer together indoors than outdoors.
  place(map, solid) {
    const I = map.faceInts, F = map.faceFloats, m = map.models[0], spots = [];
    for (let f = m.firstface; f < m.firstface + m.numfaces; f++) {
      if (F[f * 19 + 2] < 0.95 || /^roof/.test(map.textures[I[f * 6 + 2]].name)) continue;
      const v = I[f * 6], c = I[f * 6 + 1], lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      let z = 0;
      for (let k = 0; k < c; k++) for (let a = 0; a < 2; a++) { const x = map.verts[(v + k) * 3 + a]; lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); z = map.verts[(v + k) * 3 + 2]; }
      const w = hi[0] - lo[0], d = hi[1] - lo[1];
      if (w * d < 9000 || Math.min(w, d) < 60) continue;
      const nx = Math.ceil(w / 400), ny = Math.ceil(d / 400);
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) spots.push({ at: [lo[0] + w * (i + 0.5) / nx, lo[1] + d * (j + 0.5) / ny, z + 62], area: w * d / nx / ny });
    }
    const ray = (a, d, len) => solid.trace(a, [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len], null);
    const free = (a, b) => { const t = solid.trace(a, b, null); return t.fraction === 1 && !t.startsolid; };
    for (const s of spots) { const up = ray(s.at, [0, 0, 1], 4000); s.height = up.startsolid ? 0 : up.fraction * 4000; s.open = s.height > 700; }
    const out = [];
    // the rooms first, then the outdoors, which need few of them, then the gaps between the first ones
    for (const [outdoors, wide, most] of [[false, 1, 110], [true, 1, MAX_PROBES], [false, 0.6, MAX_PROBES]]) for (const s of spots.filter((q) => q.height > 40 && q.open === outdoors).sort((a, b) => b.area - a.area)) {
      if (out.length >= most) break;
      const { height, open } = s, gap = (open ? 3600 : height > 250 ? 800 : 620) * wide;
      if (out.some((p) => Math.abs(p.at[2] - s.at[2]) < 150 && Math.hypot(p.at[0] - s.at[0], p.at[1] - s.at[1]) < gap && (open || wide < 1 && Math.hypot(p.at[0] - s.at[0], p.at[1] - s.at[1]) < 90 || free(p.at, s.at)))) continue;
      // walls of the room: the farthest hit of a few parallel rays, so that a pillar does not count as a wall
      const size = (d, side) => Math.max(...[-40, 0, 40].map((o) => {
        const a = [s.at[0] + side[0] * o, s.at[1] + side[1] * o, s.at[2]];
        return free(s.at, a) ? ray(a, d, 3000).fraction * 3000 : 0;
      }));
      const X = [1, 0, 0], Y = [0, 1, 0];
      const far = open ? 6000 : 0; // outdoors the reflections are as far as the sky
      out.push({ at: s.at, open, lo: [s.at[0] - Math.max(far, size([-1, 0, 0], Y)), s.at[1] - Math.max(far, size([0, -1, 0], X)), s.at[2] - 62], hi: [s.at[0] + Math.max(far, size(X, Y)), s.at[1] + Math.max(far, size(Y, X)), s.at[2] + (open ? 6000 : height)] });
    }
    return out;
  }

  // For every cell of the map, the two probes to use there: the nearest ones whose room contains it.
  // In slices (one per frame): it takes a tenth of a second on a fast machine.
  *makeGrid(map) {
    const lo = [0, 1, 2].map((k) => map.models[0].mins?.[k] ?? 0), hi = [0, 1, 2].map((k) => map.models[0].maxs?.[k] ?? 0);
    const n = lo.map((x, k) => Math.max(1, Math.min(256, Math.ceil(((k === 2 ? Math.min(hi[2], GRID_TOP) : hi[k]) - x) / CELL[k]))));
    const P = Float64Array.from(this.probes.flatMap((p) => [...p.at, ...p.lo, ...p.hi, p.open ? 500 : 0])), W = 10;
    const cells = new Uint8Array(n[0] * n[1] * n[2] * 4).fill(255);
    const tex = new THREE.Data3DTexture(cells, n[0], n[2], n[1]);
    tex.format = THREE.RGBAFormat;
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    this.grid = tex;
    yield { tex, min: new THREE.Vector3(lo[0], lo[2], -(lo[1] + n[1] * CELL[1])), size: new THREE.Vector3(n[0], n[2], n[1]) };
    const all = n[2] * n[1];
    for (let row = 0; row < all; row++) for (let i = 0, k = Math.floor(row / n[1]), j = row % n[1]; i < n[0]; i++) {
      if (!i && row && row % 24 === 0) yield;
      const x = lo[0] + (i + 0.5) * CELL[0], y = lo[1] + (j + 0.5) * CELL[1], z = lo[2] + (k + 0.5) * CELL[2];
      let a = 255, b = 255, da = Infinity, db = Infinity;
      for (let q = 0, o = 0; o < P.length; q++, o += W) {
        const dx = x - P[o], dy = y - P[o + 1], dz = (z - P[o + 2]) * 2;
        const out = Math.max(0, P[o + 3] - x, x - P[o + 6]) + Math.max(0, P[o + 4] - y, y - P[o + 7]) + 2 * Math.max(0, P[o + 5] - z - 40, z - P[o + 8] - 40);
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + out * 4 + P[o + 9];
        if (d < da) { b = a; db = da; a = q; da = d; } else if (d < db) { b = q; db = d; }
      }
      // three.js axes: x, height, -y
      cells.set([a, db < da * 1.8 ? b : 255, 0, 255], ((n[1] - 1 - j) * n[2] * n[0] + k * n[0] + i) * 4);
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

  dispose() {
    for (const o of [this.atlas, this.cube, this.data, this.grid, this.filter, this.quad.geometry]) o.dispose();
  }
}
