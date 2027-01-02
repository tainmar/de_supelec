// Shaders of the map's surfaces and of the sky.
// Light: the sun and its shadows (sun.js), the baked lightmap for what comes from everywhere else, the reflection probes (probes.js) for the rest: reflections that
// sharpen on polished surfaces, and relief shaded by the light that really surrounds it.
import * as THREE from '/vendor/three.module.js';
import { FLOOR_Z, STOREY } from './materials.js';
import { PROBES_GLSL, SHINE_GLSL } from './probes.js';
import { SUN_GLSL } from './sun.js';
import { CLOUDS_GLSL } from './clouds.js';
import { AIR_GLSL } from './fine.js';
import { EVENING_AIR, EVENING_ALBEDO, EVENING_SPEC, EVENING_GLASS } from './evening.js';

// Air between the eye and what it sees: bluish, golden towards the sun.
export const HAZE = /* glsl */`
#ifdef EVENING
${EVENING_AIR}
#else
vec3 haze(vec3 c, vec3 dir, float dist, vec3 sun) {
  float s = max(dot(dir, sun), 0.0);
  return mix(c, vec3(0.5, 0.63, 0.82) + vec3(0.5, 0.4, 0.24) * s * s * s, 1.0 - exp(-max(dist - 900.0, 0.0) / 75000.0));
}
#endif`;

export const VERT = /* glsl */`
attribute vec2 lmuv;
attribute vec4 tangentS; // where the texture goes to the right, and which way its top is
#ifdef RUNS
attribute float edge;
varying float vEdge;
#endif
varying vec2 vUv;
varying vec2 vLm;
varying vec3 vN;
varying vec3 vT;
varying vec3 vB;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vLm = lmuv;
  vN = mat3(modelMatrix) * normal; // doors turn; nothing is scaled
  vec3 along = tangentS.xyz, up = cross(normal, along) * tangentS.w;
  up /= max(length(up), 0.05);
#ifndef TRIM
  if (dot(along, along) < 0.1) { // the furniture has none, to weigh less: across what stands upright, then towards the top
    along = vec3(normal.z, 0.0, -normal.x);
    along = dot(along, along) < 0.05 ? vec3(1.0, 0.0, 0.0) : normalize(along);
    up = cross(normal, along);
  }
#endif
  vT = mat3(modelMatrix) * along;
  vB = mat3(modelMatrix) * up;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
#ifdef RUNS
  vEdge = edge;
#endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Defines: HIGH (extra detail), FLOORS (they reflect what is in the picture, with HIGH only), GLASS (panes), RELIEF (photo with its relief), GRAIN (drawn texture
// with the grain of a photo), SOIL (lawn that gives way to dead leaves under the trees),
// EVENING (the campus late in the afternoon, see evening.js; the light comes from fine.js),
// FINE (with it, the walls and floors: they have their own light, the rest takes that of the air),
// SHINE (what is smooth reflects the room, from a picture of it: the showcase on phones),
// RUNS (fronts streaked by the rain, from the height "edge"),
// CUT (holes in the texture: a phone draws what is hidden behind such a surface too), VEIL (with it: thin bars, smoothed by the samples of each pixel), PLAIN and SHADED (without wear, or without the sun: only to measure what they cost),
// PROP (furniture: takes the light of the floor around it; nothing changes with EVENING, but in high quality), PALETTE (small volumes in plain colours: metal in the green of
// the relief, and the dark glass of a front full in its red), TRIM (with it: those of trim.js, some with the grain of concrete), GLOSSY_DARK (painted windows: the dark parts of the texture are glass).
export const FRAG = /* glsl */`
#define FLOOR_Z ${FLOOR_Z.toFixed(1)}
#ifdef PLAIN
#undef TRIM
#undef GRAIN
#ifndef PALETTE
#undef RELIEF
#endif
#undef SOIL
#undef RUNS
#endif
#define STOREY ${STOREY.toFixed(1)}
uniform sampler2D map;
uniform sampler2D lightmap;
uniform sampler2D relief; // normal in red and green, roughness in blue
#ifdef GRAIN
uniform sampler2D grainMap;
uniform float grainSize;
uniform float grainAmount;
#endif
#ifdef TRIM
uniform sampler2D grainMap;
uniform sampler2D grainRelief;
#endif
#ifdef RUNS
uniform float rain;
uniform vec4 joints; // see materials.js
varying float vEdge;
#endif
#ifdef SOIL
uniform sampler2D soilMap;
uniform sampler2D soilRelief;
uniform sampler2D soilWhere;
uniform vec4 soilArea;
#endif
uniform sampler2D grain;
uniform float normalStrength;
uniform float gloss;
#ifndef PALETTE
uniform float metal;
#endif
uniform float wear;
uniform float f0; // share of the light reflected head-on
uniform vec3 tint;
uniform vec2 uvScale;
uniform float opacity;
#ifdef GLASS
uniform float dark; // what a tinted pane hides of the room behind it; seen from its front only. 0: a clear one
#endif
uniform float alphaTest;
uniform float minLight;
uniform float matte; // 1: nobody would notice what it reflects
uniform float exposure;
uniform vec2 band;
uniform vec3 bandColor;
uniform vec3 sunDir;
#ifdef HIGH
uniform sampler2D lastFrame; // colour, and distance from the camera in alpha
uniform mat4 lastViewProj;
uniform float lastOn;
#endif
varying vec2 vUv;
varying vec2 vLm;
varying vec3 vN;
varying vec3 vT;
varying vec3 vB;
varying vec3 vWorld;
#ifdef HIGH
${PROBES_GLSL}
#else
struct Probes { vec3 specular; vec3 flat_; vec3 bumped; float ready; };
#ifdef SHINE
${SHINE_GLSL}
#endif
#endif
${SUN_GLSL}
${HAZE}
#ifdef EVENING
uniform sampler2D fineSun;
uniform float cork; // 1: a cork board, -1: furniture, whose tops are no floors, -2: a floor whose colours are a pattern, to keep apart
${AIR_GLSL}
// how open the sky is there: half of it before a front, all of it above a lawn, a little behind a window
float open_ = -1.0; // read once
float outdoor() {
  if (open_ < 0.0) { vec3 n = normalize(vN); float least = 0.22 + 0.25 * max(n.y, 0.0); open_ = smoothstep(least, least + 0.22, texture(airMean, airPlace(vWorld + n * 20.0)).a); }
  return open_;
}
#endif
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float pane = 0.0; // 1: the dark glass of a front, see paletteMaterial() in world.js
// what metal sends back of its room: how bright it is, and little of its colour. A panorama is one place of the room, and steel would turn brown or red with it
vec3 brushed(vec3 c, float metal) { return mix(c, vec3(lum(c)), 0.75 * metal); }
// photo(s, uv, foot): a single sample, where the anisotropic filter takes up to eight on what is seen at an angle. Up to
// one level sharper than usual, for the floors. foot: footprint(uv), which several pictures share; what is larger on the
// surface adds the logarithm of how much.
#ifdef HIGH
#define footprint(at) 0.0
#define photo(s, uv, foot) texture2D(s, uv)
#else
float footprint(vec2 at) { // logarithm of what a pixel of the screen covers
  vec2 x = dFdx(at), y = dFdy(at);
  float a = dot(x, x), b = dot(y, y), most = max(a, b);
  return 0.25 * log2(max(max(most * most * 0.0625, a * b), 1e-28)); // the average of the two sides, or the longest one less a level
}
#define photo(s, uv, foot) textureLod(s, uv, foot + log2(float(textureSize(s, 0).x)))
#endif
#if defined(HIGH) && defined(GLOSSY_DARK)
// A room behind each painted window: the ray d enters it at p (on the front) and meets a wall, the floor or the ceiling.
vec3 room(vec2 p, vec3 d) {
  vec3 size = vec3(82.0, 122.0, 130.0);
  vec2 id = floor(p / size.xy);
  vec4 luck = fract(sin(vec4(dot(id, vec2(12.9, 78.2)), dot(id, vec2(39.3, 11.1)), dot(id, vec2(73.1, 52.2)), dot(id, vec2(9.7, 91.4)))) * 43758.5);
  vec3 at = vec3(p - id * size.xy, 0.0), t = (step(0.0, d) * size - at) / (d + sign(d + 1e-5) * 1e-4);
  float k = min(t.x, min(t.y, t.z));
  vec3 q = at + d * k;
  vec3 wall = mix(vec3(0.34, 0.31, 0.26), vec3(0.24, 0.29, 0.33), luck.x);
  vec3 c = k == t.y ? (d.y > 0.0 ? vec3(0.42) : vec3(0.2, 0.15, 0.1)) : wall;
  if (k == t.z && q.y < 45.0 && abs(q.x - 20.0 - luck.y * 40.0) < 17.0) c = vec3(0.16, 0.1, 0.06); // furniture
  c *= mix(0.55, 0.1, q.z / size.z); // daylight dies away from the window
  c += step(0.8, luck.z) * vec3(0.3, 0.24, 0.15) * (0.5 + 0.5 * q.y / size.y); // some have the light on
  if (luck.w > 0.62) { // curtain
    float x = at.x / size.x, w = 0.25 + luck.y * 0.35;
    if (luck.x > 0.5 ? x < w : x > 1.0 - w) c = mix(vec3(0.5, 0.47, 0.4), vec3(0.42, 0.24, 0.16), step(0.5, luck.z)) * (0.5 + 0.2 * sin(at.x * 1.3));
  }
  return c * 0.75;
}
#endif
#ifdef HIGH
// What a floor really reflects, players included, found in the image of the previous frame. a: how sure it is.
vec4 mirror(vec3 p, vec3 r, float rough) {
  float step_ = 5.0, before = 1.0, t = 1.0 + step_ * (0.4 + fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))));
  bool above = true;
  for (int i = 0; i < 30; i++) {
    vec4 c = lastViewProj * vec4(p + r * t, 1.0);
    vec2 s = c.xy / c.w * 0.5 + 0.5;
    if (c.w < 2.0 || s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) return vec4(0.0);
    bool in_ = c.w > textureLod(lastFrame, s, 0.0).a;
    if (in_ && above) { // the ray has just gone behind the image: find where, and whether it touched something there
      float a = before, b = t, z = c.w;
      for (int k = 0; k < 6; k++) {
        float m = (a + b) * 0.5;
        c = lastViewProj * vec4(p + r * m, 1.0);
        s = c.xy / c.w * 0.5 + 0.5;
        if (c.w > textureLod(lastFrame, s, 0.0).a) b = m; else a = m;
      }
      if (abs(c.w - textureLod(lastFrame, s, 0.0).a) < 4.0 + c.w * 0.012) {
        vec2 e = smoothstep(vec2(0.0), vec2(0.12), s) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - s);
        float blur = rough * rough * 2.2 * b / c.w * float(textureSize(lastFrame, 0).y) * 0.9;
        return vec4(min(textureLod(lastFrame, s, clamp(log2(max(blur, 1.0)), 0.0, 5.0)).rgb, vec3(12.0)), e.x * e.y * smoothstep(0.55, 0.3, rough));
      }
    }
    above = !in_;
    before = t; step_ *= 1.16; t += step_;
  }
  return vec4(0.0);
}
#endif
void main() {
  vec2 uv = vUv * uvScale;
  float foot = footprint(uv * vec2(1.0, float(textureSize(map, 0).y) / float(textureSize(map, 0).x)));
  vec4 t = photo(map, uv, foot);
#if defined(CUT) && defined(VEIL)
  // bars of a railing: sharp from near, and a veil from where they are thinner than a pixel, by how much of it they cover
  t = texture(map, uv);
  float bars = length(vec2(dFdx(uv.x), dFdy(uv.x)));
  t.a = mix(clamp((t.a - alphaTest) / max(fwidth(t.a), 1e-3) + 0.5, 0.0, 1.0), t.a, smoothstep(0.015, 0.05, bars));
  if (t.a < 0.1) discard;
#elif defined(CUT)
  if (t.a < alphaTest) discard;
#endif
  vec3 albedo = t.rgb * tint;
  vec3 Nf = normalize(vN), Va = cameraPosition - vWorld;
  float dist = length(Va);
  vec3 V = Va / dist;
  float bumpy = 1.0;
  float storey = mod(vWorld.y - FLOOR_Z + 2.0, STOREY) - 2.0; // height above the floor; some floors are a unit lower
  if (band.y > band.x && storey > band.x && storey < band.y) { albedo = bandColor; bumpy = 0.0; } // painted strip
#ifdef EVENING
  vec3 lm = vec3(0.0);
#else
  vec3 lm = pow(texture2D(lightmap, vLm).rgb, vec3(0.78)) * 1.18 + 0.012;
  lm = max(lm * vec3(1.03, 1.0, 0.94) * exposure, vec3(minLight));
#endif

  // coordinates on the plane of the surface, in game units: what follows does not repeat with the texture
  vec3 an = abs(Nf);
  vec2 wp = an.y > 0.7 ? vWorld.xz : an.x > an.z ? vWorld.zy : vWorld.xy;
  float footW = footprint(wp);
#ifdef PLAIN
  vec4 large = vec4(0.5), middle = vec4(0.5);
#else
  vec4 large = photo(grain, wp / 830.0, footW - 9.697), middle = photo(grain, wp / 190.0 + 0.37, footW - 7.570);
#endif
  float near = smoothstep(420.0, 60.0, dist);

  vec3 nm = vec3(0.0, 0.0, 1.0);
  float rough = 0.8;
#if defined(GRAIN) || (defined(PALETTE) && !defined(PROP)) // along the plane, whatever the texture
  vec3 T = an.y <= 0.7 && an.x > an.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), B = an.y > 0.7 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
#else
  vec3 T = vT / max(length(vT), 1e-3), B = vB / max(length(vB), 1e-3); // some have none, and no relief either
#endif
#ifdef RELIEF
  vec4 rl = photo(relief, uv, foot);
#ifdef SOIL
  {
    float under = texture2D(soilWhere, (vec2(vWorld.x, -vWorld.z) - soilArea.xy) / soilArea.zw).r;
    float k = smoothstep(0.38, 0.62, under + (middle.r - 0.5) * 0.7 + (lum(t.rgb) - 0.12) * -0.6);
    vec2 su = wp / 128.0;
#ifdef EVENING
    // no lawn is of one green: another look at the same picture, larger and turned, then paler and drier patches
    vec3 wide = photo(map, mat2(0.8, 0.6, -0.6, 0.8) * uv * 0.31, foot - 1.690).rgb * tint;
    albedo = mix(albedo, albedo * 0.35 + wide * 0.65, smoothstep(80.0, 500.0, dist) * 0.8);
    albedo = mix(vec3(lum(albedo)), albedo, 0.86) * vec3(0.94, 0.93, 0.94);
    float dry = smoothstep(0.5, 0.78, large.r * 0.55 + middle.g * 0.45);
    albedo = mix(albedo, lum(albedo) * vec3(1.42, 1.08, 0.56), dry * 0.38) * (0.88 + 0.26 * middle.r);
#endif
    albedo = mix(albedo * (0.86 + large.r * 0.3) * mix(vec3(1.0), vec3(1.16, 1.04, 0.8), smoothstep(0.45, 0.8, large.g)), photo(soilMap, su, footW - 7.0).rgb * 0.62, k);
    rl = mix(rl, photo(soilRelief, su, footW - 7.0), k);
  }
#endif
#ifdef PALETTE
  float metal = rl.g;
#ifdef EVENING
  pane = step(0.75, rl.r);
#endif
#ifndef PROP
  lm *= 0.82 + 0.26 * Nf.y;
#endif
  rl.xy = vec2(0.5);
#endif
  nm.xy = (rl.xy * 2.0 - 1.0) * normalStrength * bumpy;
  nm.z = sqrt(max(1.0 - dot(nm.xy, nm.xy), 0.05));
  rough = rl.b;
#ifdef TRIM
  {
    vec2 gu = wp / 70.0;
    vec3 r = photo(grainRelief, gu, footW - 6.129).rgb;
    float amount = 0.8 * rl.a, l = lum(photo(grainMap, gu, footW - 6.129).rgb) / max(lum(textureLod(grainMap, gu, 12.0).rgb), 0.02);
    nm.xy = (r.xy * 2.0 - 1.0) * amount;
    rough = mix(rough, mix(0.8, r.b, 0.8), rl.a);
    albedo *= mix(1.0, l, amount);
  }
#endif
#elif defined(GRAIN)
  {
    vec2 gu = wp / grainSize;
    float footG = footW - log2(grainSize);
    vec3 rl = photo(relief, gu, footG).rgb;
    nm.xy = (rl.xy * 2.0 - 1.0) * grainAmount;
    nm.z = sqrt(max(1.0 - dot(nm.xy, nm.xy), 0.05));
    rough = mix(0.8, rl.b, grainAmount);
    albedo *= mix(1.0, lum(photo(grainMap, gu, footG).rgb) / max(lum(textureLod(grainMap, gu, 12.0).rgb), 0.02), grainAmount);
  }
#elif defined(HIGH) && !defined(GLASS)
  { // no relief map: read some in the texture itself, its dark lines being hollows
    vec2 px = 1.0 / vec2(textureSize(map, 0));
    float h = lum(t.rgb);
    nm.xy = clamp(vec2(h - lum(photo(map, uv + vec2(px.x, 0.0), 0.0).rgb), h - lum(photo(map, uv + vec2(0.0, px.y), 0.0).rgb)) * 1.6, -0.6, 0.6) * smoothstep(900.0, 200.0, dist);
  }
#endif
#ifdef GLOSSY_DARK
  rough = mix(0.04, 0.75, smoothstep(0.012, 0.06, lum(t.rgb)));
  nm.xy *= step(0.3, rough);
#ifdef HIGH
  if (rough < 0.3 && an.y < 0.5) albedo = max(albedo, room(wp, an.x > an.z ? vec3(-V.zy, abs(V.x)) : vec3(-V.xy, abs(V.z))));
#endif
#endif
  rough = 1.0 - (1.0 - rough) * gloss;
#ifdef RUNS
  { // from close by, the photo is too coarse: its own grain again, seven times smaller
    vec2 gu = uv * 7.3, px = gu * vec2(textureSize(map, 0)), dx = dFdx(px), dy = dFdy(px);
    float by = smoothstep(110.0, 25.0, dist), lod = 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-8));
    if (by > 0.0) {
      albedo *= mix(1.0, lum(textureLod(map, gu, lod).rgb) / max(lum(textureLod(map, gu, 12.0).rgb), 0.02), 0.7 * by);
      nm.xy += (textureLod(relief, gu, lod).xy * 2.0 - 1.0) * by;
    }
  }
#endif

  // wear: large faded patches, dust gathered along the floor, smudges on what shines
  float patches = (large.r - 0.5) * 0.7 + (middle.r - 0.5) * 0.5;
  albedo *= 1.0 + patches * wear;
#ifndef RUNS
  if (an.y < 0.5) albedo *= 1.0 - wear * 0.75 * smoothstep(26.0 + middle.g * 26.0, 0.0, storey) * step(-1.0, storey);
#else
  // The fronts: joints between the panels and the storeys, a shadow line and dark runs of rain under each coping and sill.
  if (an.y < 0.5) {
    float u = an.x > an.z ? vWorld.z : vWorld.x, z = vWorld.y, drop = max(vEdge - z, 0.0);
    vec2 px = max(vec2(fwidth(u), fwidth(z)), 0.01), at = abs(fract((vec2(u, z) - joints.yw) / max(joints.xz, 1.0) + 0.5) - 0.5) * joints.xz;
    vec2 streaks = vec2(u / 131.0, z / 2600.0), wide = vec2(u / 1270.0, 0.3);
    vec4 drops = photo(grain, streaks, footprint(streaks)), broad = photo(grain, wide, footprint(wide));
    float run = smoothstep(0.4, 0.8, drops.r) * exp(-drop / (14.0 + 70.0 * drops.g * broad.r)), line = 0.55 * exp(-drop / 2.6) + 0.12 * exp(-drop / 26.0);
    vec2 joint = step(1.0, joints.xz) * min(vec2(1.0), 0.9 / px) * (1.0 - smoothstep(vec2(0.4), 0.4 + max(px, 0.25), at));
    albedo *= mix(vec3(1.0), vec3(0.34, 0.31, 0.3), clamp(run * (0.25 + 1.1 * smoothstep(0.3, 0.7, broad.g)) + line, 0.0, 0.9) * rain) * (1.0 - 0.6 * joint.x) * (1.0 - 0.3 * joint.y);
  }
#endif
  rough = clamp(rough + (middle.g - 0.5) * wear * 0.45 + (large.g - 0.5) * wear * 0.3, 0.03, 1.0);
#ifdef HIGH
  vec4 fine = photo(grain, wp / 23.0, 0.0);
  albedo *= 1.0 + (fine.r - 0.5) * min(0.22, wear) * near * (1.0 - metal);
  nm.xy += (fine.ba - 0.5) * 0.16 * near * rough;
#endif
#ifdef EVENING
  ${EVENING_ALBEDO}
#endif
  vec3 N = normalize(T * nm.x + B * nm.y + Nf * max(nm.z, 0.2));
#ifdef EVENING
  if (!gl_FrontFacing) // not dot(V, Nf): at the edge of what is round, the normal looks a little away
#endif
  if (dot(V, Nf) < 0.0) { N = -N; Nf = -Nf; }
  float nv = clamp(dot(N, V), 0.02, 1.0);

#ifdef HIGH
  Probes pr = probeLight(vWorld, Nf, N, reflect(-V, N), rough);
#ifdef EVENING
  pr.specular = brushed(pr.specular, metal);
#endif
#if defined(PROP) && !defined(EVENING)
  // its lightmap is the one of the floor around: turn it towards the light the room really sends on this side
  if (pr.ready > 0.5) lm *= clamp(lum(pr.flat_) / max(lum(probeLight(vWorld, vec3(0.0, 1.0, 0.0), vec3(0.0, 1.0, 0.0), V, 1.0).flat_), 0.004), 0.3, 1.7);
#endif
#else
  // no probes in low quality: the light comes from above, and what shines returns the light that falls here
  Probes pr = Probes(lm * 0.5, vec3(0.0), vec3(0.0), 0.0);
#ifdef PROP
  lm *= 0.76 + 0.24 * Nf.y + 0.06 * Nf.x;
#endif
#endif
  float shade;
  if (pr.ready > 0.5) shade = clamp(lum(pr.bumped) / max(lum(pr.flat_), 0.004), 0.4, 1.9);
  else shade = clamp((dot(N, vec3(0.28, 0.94, 0.19)) + 1.0) / max(dot(Nf, vec3(0.28, 0.94, 0.19)) + 1.0, 0.3), 0.55, 1.6);
#ifdef EVENING
  if (pr.ready < 0.5) { // relief: turned towards the side the light comes from
    vec3 from = airFrom(airPlace(vWorld + Nf * 12.0));
    shade = clamp((1.0 + dot(from, N)) / max(1.0 + dot(from, Nf), 0.25), 0.35, 2.0);
  }
#endif
  shade = mix(1.0, shade, 0.85);
#ifdef EVENING
#ifdef FINE
  lm = max(fineLight(texture2D(lightmap, vLm).rgb), vec3(minLight));
#else
  lm = max(airLight(vWorld + Nf * 6.0, Nf), vec3(minLight));
#endif
  if (pr.ready < 0.5) pr.specular = lm * 0.5;
  if (pane > 0.5) { pr.ready = 0.0; pr.specular = mirrored(reflect(-V, Nf), sunDir); }
#endif
  // the direct sun: it grazes the relief and glints
  float facing = dot(Nf, sunDir);
#if defined(GLASS) || defined(SHADED)
  float sunny = 0.0;
#elif defined(FINE)
  // above a half, it knows the shadows better than the sun map (see "sharp" in fine-layout.js); below, only where a room gets none
  float sunny = facing > 0.0 && minLight < 0.01 ? texture2D(fineSun, vLm).r : 0.0;
  if (sunny > 0.5) sunny = max(sunny - 0.55, 0.0) / 0.45;
  else if (sunny > 0.01) sunny = sunlit(vWorld, Nf) * smoothstep(0.0, 0.06, facing) * smoothstep(0.02, 0.12, sunny);
#else
  float sunny = facing > 0.0 && minLight < 0.01 ? sunlit(vWorld, Nf) * smoothstep(0.0, 0.06, facing) : 0.0;
#endif
  vec3 direct = sunLight * sunny * max(mix(facing, dot(N, sunDir), 0.85), 0.0);
#ifdef EVENING
  direct *= mix(1.0, 0.5, smoothstep(0.2, 0.8, lum(albedo))); // white walls in full sun keep some shape
#endif

  vec3 head = mix(vec3(f0), albedo, metal);
  // split-sum approximation of the reflected share (Karis)
  vec4 r0 = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a004 = min(r0.x * r0.x, exp2(-9.28 * nv)) * r0.x + r0.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + r0.zw;
  vec3 share = head * ab.x + ab.y;
  // a probe knows its room, not the shadow under this table: dim the reflections like the light that falls here
  float local = pr.ready > 0.5 ? clamp(lum(lm) / max(lum(pr.flat_), 0.02), 0.25, 1.15) : 1.0;
  vec3 spec = (pr.ready > 0.5 ? pr.specular * mix(local, 1.0, 0.35 * (1.0 - rough)) : pr.specular) * share;
#if defined(HIGH) && defined(FLOORS) && !defined(PROP)
  if (Nf.y > 0.9 && rough < 0.55 && pr.ready > 0.5 && lastOn > 0.5) {
    vec4 m = mirror(vWorld, reflect(-V, normalize(mix(Nf, N, 0.35))), rough);
    spec = mix(spec, m.rgb * share, m.a);
  }
#endif
  vec3 h = normalize(V + sunDir);
  float a = max(rough * rough, 0.02), d = dot(N, h) * dot(N, h) * (a * a - 1.0) + 1.0;
  spec += sunLight * 1.2 * sunny * min(a * a / (3.14 * d * d), 12.0) * (0.04 + 0.96 * pow(1.0 - clamp(dot(V, h), 0.0, 1.0), 5.0)) * max(dot(N, sunDir), 0.0);

#ifdef GLASS
  float fres = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  float dirt = lum(t.rgb) * (0.5 + middle.r) * opacity * 0.28;
  float cover = clamp(dirt + fres * 0.9 + 0.05, 0.0, 1.0);
#ifdef EVENING
  ${EVENING_GLASS}
#else
  gl_FragColor = vec4(albedo * lm * dirt + pr.specular * (fres + 0.02), cover);
#endif
#else
#ifdef EVENING
  ${EVENING_SPEC}
#endif
  vec3 c = albedo * (1.0 - metal) * (lm * shade + direct) + spec;
#if defined(SHINE) && !defined(HIGH)
  // last of all: a phone then has little to keep in mind while it works out the reflection, and none of it goes through its memory
  if (rough < 0.7 && matte < 0.5 && pane < 0.5) {
    vec4 room = probeShine(vWorld, Nf, reflect(-V, normalize(mix(Nf, N, 0.6))), rough, outdoor());
    room.rgb = brushed(room.rgb, metal);
    c += (room.rgb - pr.specular) * share * (room.a * smoothstep(0.7, 0.55, rough) * smoothstep(0.0, 0.12, lum(lm)));
  }
#endif
  gl_FragColor = vec4(haze(c, -V, dist, sunDir), t.a * opacity);
#endif
}`;

export const SKY_VERT = /* glsl */`
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Real sky: HDR photo of a partly cloudy sky (Poly Haven, CC0), upper half only, sampled by view direction.
// The file holds log2(1 + 8 c) / log2(129): brightness up to 16. The disc of the sun, brighter still, is added here.
// The sky is turned and slightly stretched so that its sun stands where the baked shadows come from.
export const SKY_FRAG = /* glsl */`
uniform sampler2D skyMap;
uniform vec3 sunDir;
uniform float sunOn;
varying vec3 vWorld;
${CLOUDS_GLSL}
void main() {
  vec3 d = normalize(vWorld - cameraPosition);
  float u = fract((atan(d.z, d.x) - atan(sunDir.z, sunDir.x)) / 6.2831853 + 0.59504);
  float e = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, es = asin(sunDir.y) / 1.5707963;
  e = max(e, 0.004);
  e += (0.53256 - es) / (es * (1.0 - es)) * e * (1.0 - e);
  vec3 c = (exp2(texture2D(skyMap, vec2(u, e)).rgb * 7.0112273) - 1.0) / 8.0;
  c *= 1.9;
  if (skyOn > 0.5) c = computedSky(d);
  float s = max(dot(d, sunDir), 0.0);
  c += sunOn * (vec3(60.0, 54.0, 44.0) * smoothstep(0.99988, 0.99996, s) + vec3(1.0, 0.85, 0.6) * (0.9 * pow(s, 900.0) + 0.1 * pow(s, 40.0)));
  gl_FragColor = vec4(mix(vec3(0.62, 0.74, 0.9), c, smoothstep(0.0, 0.07, e) * 0.7 + 0.3), 1.0); // the haze of the horizon
}`;

// Tileable noise shared by all the surfaces: r and g two cloudy patterns, b and a a fine relief.
let grain = null;
export function grainTexture() {
  if (grain) return grain;
  const N = 256, data = new Uint8Array(N * N * 4);
  let s = 77;
  const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const cloud = (first, octaves, gain) => {
    const out = new Float32Array(N * N);
    for (let o = 0, amp = 1; o < octaves; o++, amp *= gain) {
      const p = first << o, g = Float32Array.from({ length: p * p }, rnd);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x * p / N, v = y * p / N, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, fa = a * a * (3 - 2 * a), fb = b * b * (3 - 2 * b), i1 = (i + 1) % p, j1 = ((j + 1) % p) * p;
        out[y * N + x] += amp * ((g[j * p + i] * (1 - fa) + g[j * p + i1] * fa) * (1 - fb) + (g[j1 + i] * (1 - fa) + g[j1 + i1] * fa) * fb);
      }
    }
    let lo = Infinity, hi = -Infinity;
    for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return out.map((v) => (v - lo) / (hi - lo));
  };
  const r = cloud(4, 6, 0.6), g = cloud(4, 6, 0.75), h = cloud(32, 3, 0.8);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    data.set([r[i] * 255, g[i] * 255, 127.5 + (h[i] - h[y * N + (x + 1) % N]) * 255, 127.5 + (h[i] - h[((y + 1) % N) * N + x]) * 255], i * 4);
  }
  grain = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.magFilter = THREE.LinearFilter;
  grain.generateMipmaps = true;
  grain.anisotropy = 4;
  grain.needsUpdate = true;
  return grain;
}
