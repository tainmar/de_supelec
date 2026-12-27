// Computed sky (high quality only; the others keep the photo): clouds with real volume, crossed by rays that gather the
// light of the sun, drifting with the wind. The whole sky is a panorama redrawn little by little, a slice per frame,
// so its cost is small and constant whatever the view shows.
import * as THREE from '/vendor/three.module.js';
import { FullScreenQuad } from '/vendor/jsm/postprocessing/Pass.js';

const W = 2048, H = 640, SLICES = 128, NOISE = 96;
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Panorama: longitude across, square root of the elevation upwards, so that the horizon gets most of the pixels.
export const CLOUDS_GLSL = /* glsl */`
uniform sampler2D skyA;
uniform sampler2D skyB;
uniform float skyMix;
uniform float skyOn;
vec3 computedSky(vec3 d) {
  vec2 uv = vec2(fract(atan(d.z, d.x) / 6.2831853 + 0.5), sqrt(clamp(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963, 0.0, 1.0)));
  uv.y = clamp(uv.y, 0.5 / ${H}.0, 1.0 - 0.5 / ${H}.0);
  return mix(textureLod(skyA, uv, 0.0).rgb, textureLod(skyB, uv, 0.0).rgb, skyMix);
}`;

// Tileable noise in volume. r: billows (Perlin and Worley mixed), g: finer Worley noise that erodes the edges.
const NOISE_FRAG = /* glsl */`
precision highp float;
uniform float z;
varying vec2 vUv;
vec3 hash(vec3 p, float n) {
  p = mod(p, n);
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}
float worley(vec3 p, float n) {
  p *= n;
  vec3 c = floor(p), f = p - c;
  float d = 9.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
    vec3 o = vec3(i, j, k), q = o + hash(c + o, n) - f;
    d = min(d, dot(q, q));
  }
  return 1.0 - sqrt(d);
}
float perlin(vec3 p, float n) {
  p *= n;
  vec3 c = floor(p), f = p - c, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float s = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 o = vec3(i & 1, (i >> 1) & 1, i >> 2), w = mix(1.0 - u, u, o);
    s += w.x * w.y * w.z * dot(normalize(hash(c + o, n) * 2.0 - 1.0), f - o);
  }
  return s;
}
void main() {
  vec3 p = vec3(vUv, z);
  float a = 0.0, w = 0.62;
  for (float n = 4.0; n < 40.0; n *= 2.0) { a += w * perlin(p, n); w *= 0.5; }
  float billow = worley(p, 4.0) * 0.6 + worley(p, 8.0) * 0.27 + worley(p, 16.0) * 0.13;
  gl_FragColor = vec4(clamp((a * 0.9 + 0.5) * 0.45 + billow * 0.62, 0.0, 1.0), worley(p, 8.0) * 0.6 + worley(p, 16.0) * 0.28 + worley(p, 24.0) * 0.12, a + 0.5, 1.0);
}`;

const SKY = /* glsl */`
precision highp float;
precision highp sampler3D;
uniform sampler3D noise;
uniform vec3 sunDir;
uniform float time;
varying vec2 vUv;
const float R = 6371.0, LOW = 1.35, TOP = 3.3; // km: the Earth, bottom and top of the clouds
float shell(vec3 d, float h) { float b = R * d.y; return -b + sqrt(b * b + h * h + 2.0 * R * h); }
float hg(float c, float g) { return (1.0 - g * g) / (12.566 * pow(1.0 + g * g - 2.0 * g * c, 1.5)); }
float dense(vec3 p, bool fine) {
  float up = (length(p + vec3(0.0, R, 0.0)) - R - LOW) / (TOP - LOW);
  if (up < 0.0 || up > 1.0) return 0.0;
  vec3 q = p + vec3(time * 0.011, 0.0, time * 0.005);
  float where = textureLod(noise, vec3(q.xz / 31.0, 0.31), 0.0).b * 0.65 + textureLod(noise, vec3(q.zx / 13.0, 0.77), 0.0).b * 0.35;
  float cover = smoothstep(0.47, 0.66, where); // fair weather: more blue than white
  float tall = mix(0.35, 1.0, cover); // the wide ones grow higher
  float shape = smoothstep(0.0, 0.09, up) * smoothstep(tall, tall * 0.35, up);
  float n = textureLod(noise, q / 5.2, 0.0).r;
  float d = n - (1.0 - cover * shape * 0.78);
  if (d <= 0.0) return 0.0;
  if (fine) d -= (1.0 - textureLod(noise, (q + vec3(0.0, time * 0.004, 0.0)) / 1.25, 0.0).g) * 0.2 * (1.0 - smoothstep(0.0, 0.34, d));
  return max(d, 0.0) * 3.2;
}
vec3 air(vec3 d) { // clear sky
  float s = max(dot(d, sunDir), 0.0), up = max(d.y, 0.0);
  vec3 c = mix(vec3(0.66, 0.79, 0.95), vec3(0.075, 0.205, 0.56), 1.0 - exp(-up * 3.4));
  c = mix(c, vec3(0.045, 0.13, 0.43), smoothstep(0.35, 1.0, up) * 0.6);
  return c * (0.95 + 0.25 * s * s) + vec3(1.0, 0.86, 0.62) * (0.22 * pow(s, 8.0) + 0.3 * pow(s, 60.0)) * exp(-up * 0.6);
}
void main() {
  float a = (vUv.x - 0.5) * 6.2831853, e = vUv.y * vUv.y * 1.5707963;
  vec3 d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e));
  vec3 sky = air(d);
  // thin ice clouds, much higher
  vec3 hi = d * shell(d, 9.0);
  vec2 w = hi.xz + vec2(time * 0.02, 0.0);
  float streak = textureLod(noise, vec3(w.x / 60.0, w.y / 17.0, 0.5), 0.0).b * 0.6 + textureLod(noise, vec3(w.x / 21.0, w.y / 5.0, 0.1), 0.0).b * 0.4;
  float cirrus = smoothstep(0.5, 0.82, streak) * 0.5 * smoothstep(0.02, 0.2, d.y);
  sky = mix(sky, vec3(1.35, 1.4, 1.5), cirrus);

  float t0 = shell(d, LOW), t1 = min(shell(d, TOP), t0 + 14.0), c = dot(d, sunDir);
  const float N = 72.0;
  float dt = (t1 - t0) / N, t = t0 + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), clear = 1.0, far = 0.0;
  vec3 sum = vec3(0.0);
  float phase = mix(hg(c, 0.72), hg(c, -0.18), 0.45) * 12.566;
  if (t0 < 70.0) for (float i = 0.0; i < N; i++, t += dt) {
    vec3 p = d * t;
    float k = dense(p, true);
    if (k <= 0.0) continue;
    float up = clamp((length(p + vec3(0.0, R, 0.0)) - R - LOW) / (TOP - LOW), 0.0, 1.0), depth = 0.0, l = 0.07;
    vec3 q = p;
    for (int j = 0; j < 6; j++) { q += sunDir * l; depth += dense(q, j < 2) * l; l *= 1.6; }
    // light that bounced inside the cloud goes further than the straight one
    float direct = exp(-depth * 17.0) * phase + 0.42 * exp(-depth * 4.5) + 0.12 * exp(-depth * 1.2);
    direct *= mix(1.0, 1.0 - exp(-k * 9.0), 0.4);
    vec3 light = vec3(1.9, 1.76, 1.52) * direct + mix(vec3(0.3, 0.36, 0.45), vec3(0.55, 0.68, 0.9), up) * 0.75;
    float pass = exp(-k * dt * 17.0);
    sum += light * clear * (1.0 - pass);
    far += t * clear * (1.0 - pass);
    clear *= pass;
    if (clear < 0.01) { clear = 0.0; break; }
  }
  float cover = 1.0 - clear, haze = cover > 0.0 ? 1.0 - exp(-far / cover / 30.0) : 0.0;
  sky = mix(sky, sum / max(cover, 1e-3), cover * (1.0 - haze));
  gl_FragColor = vec4(min(sky, vec3(9.0)), 1.0);
}`;

export class Clouds {
  constructor(renderer, sunDir) {
    this.quad = new FullScreenQuad();
    this.noise = new THREE.WebGL3DRenderTarget(NOISE, NOISE, NOISE, { depthBuffer: false });
    const t = this.noise.texture;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    const make = new THREE.ShaderMaterial({ uniforms: { z: { value: 0 } }, vertexShader: VERT, fragmentShader: NOISE_FRAG, depthTest: false, depthWrite: false });
    this.draw(renderer, make, () => { for (let k = 0; k < NOISE; k++) { make.uniforms.z.value = (k + 0.5) / NOISE; renderer.setRenderTarget(this.noise, k); this.quad.render(renderer); } });
    make.dispose();
    this.skies = [0, 1, 2].map(() => {
      const s = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
      s.texture.wrapS = THREE.RepeatWrapping;
      return s;
    });
    this.material = new THREE.ShaderMaterial({ uniforms: { noise: { value: t }, sunDir: { value: sunDir }, time: { value: 0 } }, vertexShader: VERT, fragmentShader: SKY, depthTest: false, depthWrite: false });
    this.uniforms = { skyA: { value: null }, skyB: { value: null }, skyMix: { value: 0 }, skyOn: { value: 0 } };
    this.slice = 0;
    for (const s of [0, 1]) this.paint(renderer, this.skies[s], 0, SLICES);
    this.show();
  }

  draw(renderer, material, run) {
    const target = renderer.getRenderTarget(), auto = renderer.autoClear;
    renderer.autoClear = false;
    this.quad.material = material;
    run();
    renderer.setRenderTarget(target);
    renderer.autoClear = auto;
  }

  paint(renderer, sky, from, to) {
    sky.scissorTest = true;
    sky.scissor.set((from * W) / SLICES, 0, ((to - from) * W) / SLICES, H);
    this.draw(renderer, this.material, () => { renderer.setRenderTarget(sky); this.quad.render(renderer); });
  }

  show() {
    this.uniforms.skyA.value = this.skies[0].texture;
    this.uniforms.skyB.value = this.skies[1].texture;
    this.uniforms.skyMix.value = 0;
  }

  // Once per frame, while the last two panoramas melt into each other.
  update(renderer, seconds) {
    if (this.slice === 0) this.material.uniforms.time.value = seconds % 36000;
    this.paint(renderer, this.skies[2], this.slice, this.slice + 1);
    this.slice++;
    this.uniforms.skyMix.value = this.slice / SLICES;
    if (this.slice < SLICES) return;
    this.slice = 0;
    this.skies.push(this.skies.shift());
    this.show();
  }

  dispose() {
    for (const o of [this.noise, ...this.skies, this.material, this.quad]) o.dispose();
  }
}
