// The air itself (high quality only): sunbeams, seen wherever the sun reaches the dust and the mist between the eye and
// what it looks at, and an eye that gets used to the light when it goes in or out.
import * as THREE from '/vendor/three.module.js';
import { Pass, FullScreenQuad } from '/vendor/jsm/postprocessing/Pass.js';
import { SUN_GLSL } from './sun.js';
import { VERT, BLUR, shader } from './post.js';

const BEAMS = /* glsl */`
uniform sampler2D frame; // distance from the camera in alpha
uniform mat4 toWorld;
uniform vec2 view;
uniform vec3 sunDir;
uniform vec3 eye;
varying vec2 vUv;
${SUN_GLSL}
void main() {
  vec3 ray = mat3(toWorld) * vec3((vUv * 2.0 - 1.0) * view, -1.0);
  float stretch = length(ray), end = min(textureLod(frame, vUv, 0.0).a * stretch, 5200.0);
  ray /= stretch;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0, before = 0.0;
  const float N = 18.0;
  for (float i = 0.0; i < N; i++) {
    // short steps near the eye, long ones far away
    float next = end * pow((i + 1.0) / N, 1.7), t = mix(before, next, turn);
    vec3 p = eye + ray * t;
    float thick = exp(-t / 900.0) * 7.0e-5 + 1.6e-5 * exp(-max(p.y - 60.0, 0.0) / 420.0) + 5.0e-6;
    sum += sunAt(p) * thick * (next - before);
    before = next;
  }
  float c = dot(ray, sunDir), g = 0.68;
  float phase = 0.32 + 0.68 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.55;
  gl_FragColor = vec4(1.0 - exp(-sum * phase));
}`;

// How bright the image is, followed with a little delay. One pixel.
const EYE = /* glsl */`
uniform sampler2D frame;
uniform sampler2D before;
uniform float speed;
varying vec2 vUv;
void main() {
  float sum = 0.0;
  for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) {
    vec2 uv = (vec2(i, j) + 0.5) / 8.0;
    sum += log(0.02 + min(dot(textureLod(frame, uv, 5.0).rgb, vec3(0.3, 0.59, 0.11)), 4.0)) / 64.0;
  }
  float was = texelFetch(before, ivec2(0), 0).r;
  gl_FragColor = vec4(was > 0.0 ? mix(was, exp(sum), speed) : exp(sum));
}`;

const APPLY = /* glsl */`
uniform sampler2D color;
uniform sampler2D beams;
uniform sampler2D seen;
varying vec2 vUv;
void main() {
  float b = texture2D(beams, vUv).r, k = clamp(pow(0.24 / max(texelFetch(seen, ivec2(0), 0).r, 0.02), 0.45), 0.72, 1.45);
  gl_FragColor = vec4((texture2D(color, vUv).rgb * (1.0 - b * 0.5) + vec3(1.25, 1.08, 0.82) * b) * k, 1.0);
}`;

export class AirPass extends Pass {
  constructor(camera, contact) {
    super();
    this.camera = camera;
    this.contact = contact; // its copy of the image, at half size
    this.world = null; // WorldRenderer: its sun
    const target = (type) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false });
    this.mist = [target(THREE.HalfFloatType), target(THREE.HalfFloatType)];
    this.eyes = [target(THREE.HalfFloatType), target(THREE.HalfFloatType)];
    this.beams = shader(BEAMS, ['frame', 'toWorld', 'view', 'sunDir', 'eye', 'sunMap', 'sunMatrix', 'sunTexel', 'sunOn', 'sunLight']);
    this.beams.uniforms.view.value = new THREE.Vector2();
    this.blur = shader(BLUR, ['occlusion', 'frame', 'dir']);
    this.blur.uniforms.dir.value = new THREE.Vector2();
    this.eye = shader(EYE, ['frame', 'before', 'speed']);
    this.apply = shader(APPLY, ['color', 'beams', 'seen']);
    this.quad = new FullScreenQuad();
    this.last = 0;
  }

  setSize(w, h) { for (const t of this.mist) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }

  render(renderer, writeBuffer, readBuffer) {
    const draw = (material, target) => { this.quad.material = material; renderer.setRenderTarget(target); this.quad.render(renderer); };
    const { beams, blur, eye, apply, camera, mist, eyes } = this, frame = this.contact.frame.texture, now = performance.now();
    const u = beams.uniforms, ty = Math.tan((camera.fov * Math.PI) / 360);
    for (const [k, v] of Object.entries(this.world.sun.uniforms)) u[k].value = v.value;
    u.frame.value = frame;
    u.toWorld.value = camera.matrixWorld;
    u.view.value.set(ty * camera.aspect, ty);
    u.sunDir.value = this.world.sunDir;
    u.eye.value = camera.position;
    draw(beams, mist[0]);
    blur.uniforms.frame.value = frame;
    for (const [from, to, x, y] of [[0, 1, 1, 0], [1, 0, 0, 1]]) {
      blur.uniforms.occlusion.value = mist[from].texture;
      blur.uniforms.dir.value.set(x, y);
      draw(blur, mist[to]);
    }
    eye.uniforms.frame.value = frame;
    eye.uniforms.before.value = eyes[0].texture;
    eye.uniforms.speed.value = 1 - Math.exp(-Math.min(now - this.last, 1000) / 450);
    this.last = now;
    draw(eye, eyes[1]);
    eyes.reverse();
    apply.uniforms.color.value = readBuffer.texture;
    apply.uniforms.beams.value = mist[0].texture;
    apply.uniforms.seen.value = eyes[0].texture;
    draw(apply, this.renderToScreen ? null : writeBuffer);
  }
}
