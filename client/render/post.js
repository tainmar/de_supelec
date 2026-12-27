// Work on the finished image of the world, on machines that can afford it: soft shadows where surfaces meet
// (ambient occlusion), and a copy of the image in which the floors of the next frame find their reflections.
import * as THREE from '/vendor/three.module.js';
import { Pass, FullScreenQuad } from '/vendor/jsm/postprocessing/Pass.js';

// Uniforms of the surfaces (surface.js): the previous frame and the camera that saw it.
export const lastFrame = { lastFrame: { value: null }, lastViewProj: { value: new THREE.Matrix4() }, lastOn: { value: 0 } };

export const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */`
uniform float near;
uniform float far;
float distanceAt(float z) { return near * far / (far - z * (far - near)); }`;

const COPY = /* glsl */`
uniform sampler2D color;
uniform sampler2D depth;
varying vec2 vUv;
${DEPTH}
void main() { vec3 c = texture2D(color, vUv).rgb; gl_FragColor = vec4(c.r + c.g + c.b < 1e4 ? c : vec3(0.0), distanceAt(texture2D(depth, vUv).r)); }`;

const OCCLUSION = /* glsl */`
uniform sampler2D depth;
uniform vec2 view; // tangents of the half field of view
varying vec2 vUv;
${DEPTH}
vec3 at(vec2 uv) { float d = distanceAt(textureLod(depth, uv, 0.0).r); return vec3((uv * 2.0 - 1.0) * view * d, -d); }
void main() {
  vec3 p = at(vUv);
  if (-p.z > 2600.0) { gl_FragColor = vec4(1.0); return; }
  vec2 px = 1.0 / vec2(textureSize(depth, 0));
  // normal of the surface, from the neighbours on the side without a jump in depth
  vec3 l = p - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - p, b = p - at(vUv - vec2(0.0, px.y)), t = at(vUv + vec2(0.0, px.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float dark = 0.0;
  for (int i = 0; i < 14; i++) {
    float k = (float(i) + 0.5) / 14.0, a = turn + float(i) * 2.399963;
    // two scales at once: the crease between a table and its leg, and the shade of a whole corner
    float reach = i % 2 == 0 ? 14.0 : 52.0;
    vec2 o = vec2(cos(a), sin(a)) * sqrt(k) * min(reach / -p.z, 0.35) / view * 0.5;
    vec3 v = at(vUv + o) - p;
    float d2 = dot(v, v);
    dark += max(dot(v, n) - 0.3 - 0.004 * -p.z, 0.0) / (sqrt(d2) + 0.5) * smoothstep(reach * reach * 2.2, reach * reach * 0.3, d2);
  }
  gl_FragColor = vec4(clamp(1.0 - dark / 14.0 * 1.7, 0.0, 1.0));
}`;

export const BLUR = /* glsl */`
uniform sampler2D occlusion;
uniform sampler2D frame;
uniform vec2 dir;
varying vec2 vUv;
void main() {
  float d = textureLod(frame, vUv, 0.0).a, sum = 0.0, tot = 0.0;
  vec2 px = dir / vec2(textureSize(occlusion, 0));
  for (int i = -3; i <= 3; i++) {
    vec2 uv = vUv + px * float(i);
    float w = exp(-float(i * i) / 7.0) * exp(-abs(textureLod(frame, uv, 0.0).a - d) * 40.0 / d);
    sum += texture2D(occlusion, uv).r * w; tot += w;
  }
  gl_FragColor = vec4(sum / tot);
}`;

const APPLY = /* glsl */`
uniform sampler2D color;
uniform sampler2D occlusion;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(color, vUv);
  if (!(c.r + c.g + c.b < 1e4)) c = vec4(0.0); // one bad pixel must not spread through the bloom
  float o = texture2D(occlusion, vUv).r;
  // lamps and sunlit surfaces keep their light
  o = mix(o, 1.0, smoothstep(0.9, 2.2, max(c.r, max(c.g, c.b))));
  gl_FragColor = vec4(c.rgb * mix(vec3(o), vec3(1.0), (1.0 - o) * c.rgb * 0.35), 1.0);
}`;

export const shader = (fragmentShader, names) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(names.map((n) => [n, { value: null }])), vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false });

export class ContactPass extends Pass {
  constructor(camera) {
    super();
    this.camera = camera;
    const half = (type, extra) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false, ...extra });
    this.frame = half(THREE.HalfFloatType, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.shade = [half(THREE.UnsignedByteType), half(THREE.UnsignedByteType)];
    this.copy = shader(COPY, ['color', 'depth', 'near', 'far']);
    this.occlusion = shader(OCCLUSION, ['depth', 'view', 'near', 'far']);
    this.occlusion.uniforms.view.value = new THREE.Vector2();
    this.blur = shader(BLUR, ['occlusion', 'frame', 'dir']);
    this.blur.uniforms.dir.value = new THREE.Vector2();
    this.apply = shader(APPLY, ['color', 'occlusion']);
    this.quad = new FullScreenQuad();
  }

  setSize(w, h) {
    for (const t of [this.frame, ...this.shade]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    lastFrame.lastOn.value = 0;
  }

  render(renderer, writeBuffer, readBuffer) {
    const draw = (material, target) => { this.quad.material = material; renderer.setRenderTarget(target); this.quad.render(renderer); };
    const { copy, occlusion, blur, apply, camera } = this;
    copy.uniforms.color.value = readBuffer.texture;
    for (const { uniforms } of [copy, occlusion]) {
      uniforms.depth.value = readBuffer.depthTexture;
      uniforms.near.value = camera.near;
      uniforms.far.value = camera.far;
    }
    draw(copy, this.frame);
    lastFrame.lastFrame.value = this.frame.texture;
    lastFrame.lastViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    lastFrame.lastOn.value = 1;
    const ty = Math.tan((camera.fov * Math.PI) / 360);
    occlusion.uniforms.view.value.set(ty * camera.aspect, ty);
    blur.uniforms.frame.value = this.frame.texture;
    draw(occlusion, this.shade[0]);
    for (const [from, to, x, y] of [[0, 1, 1, 0], [1, 0, 0, 1]]) {
      blur.uniforms.occlusion.value = this.shade[from].texture;
      blur.uniforms.dir.value.set(x, y);
      draw(blur, this.shade[to]);
    }
    apply.uniforms.color.value = readBuffer.texture;
    apply.uniforms.occlusion.value = this.shade[0].texture;
    draw(apply, this.renderToScreen ? null : writeBuffer);
  }
}
