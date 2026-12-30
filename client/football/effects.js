// What flies and shines during a match: the wake of a shot, sparks, dust, confetti, and the marks under the players.
// Metres of the pitch in, units of the group of the stage out.
import * as THREE from '/vendor/three.module.js';
import { PITCH } from './floor.js';
import { canvas } from './kit.js';

const { unit: U } = PITCH;
const glow = { transparent: true, depthWrite: false, toneMapped: false };

// ---- the wake of the ball: a ribbon that always faces the camera. White behind a shot, a flame behind a super shot.
const LONG = 36, LIVES = 0.28; // points, and seconds each of them stays
export class Wake {
  constructor() {
    const g = new THREE.BufferGeometry(), index = [];
    this.at = new THREE.BufferAttribute(new Float32Array(LONG * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.how = new THREE.BufferAttribute(new Float32Array(LONG * 6), 3).setUsage(THREE.DynamicDrawUsage); // how old, which edge, metres flown
    for (let i = 0; i < LONG - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index); g.setAttribute('position', this.at); g.setAttribute('how', this.how);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...glow, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { fire: { value: 0 }, time: { value: 0 } },
      vertexShader: 'attribute vec3 how; varying vec3 v; void main() { v = how; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform float fire, time;
        varying vec3 v;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
        void main() {
          float old = v.x, side = abs(v.y);
          if (fire < 0.5) { float k = pow(1.0 - old, 1.6) * smoothstep(1.0, 0.15, side) * 0.34; gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * k, k * 0.6); return; }
          float n = noise(vec2(v.z * 2.2, v.y * 2.5 + 7.0) + vec2(time * 5.0, 0.0)) * 0.6 + noise(vec2(v.z * 5.0, v.y * 5.0) + vec2(time * 9.0, 3.0)) * 0.4;
          float body = 1.0 - side - old * 0.55 + (n - 0.5) * 0.9 * (0.35 + old), k = smoothstep(0.0, 0.35, body) * smoothstep(1.0, 0.7, old);
          float heat = clamp(body * 1.5 - old * 0.5, 0.0, 1.0);
          vec3 c = mix(vec3(1.3, 0.16, 0.02), mix(vec3(2.0, 0.62, 0.04), vec3(2.1, 1.35, 0.4), smoothstep(0.6, 1.2, heat)), smoothstep(0.1, 0.55, heat));
          gl_FragColor = vec4(c * k, k * 0.75);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.path = []; this.flown = 0;
  }

  // b: the ball. eye: the camera, in the group. Points are left along the way, however far the ball goes between two pictures.
  follow(b, fire, dt, eye) {
    const { path } = this, last = this.last ?? b, step = Math.hypot(b.x - last.x, b.y - last.y, b.z - last.z), speed = step / Math.max(dt, 1e-3);
    this.last = { x: b.x, y: b.y, z: b.z };
    for (const p of path) p.age += dt;
    while (path.at(-1)?.age > LIVES) path.pop();
    if (speed > 80) path.length = 0; // put back somewhere else
    else if (fire || speed > 11) {
      if (!path.length) this.mesh.material.uniforms.fire.value = fire ? 1 : 0;
      this.flown += step;
      path.unshift({ at: new THREE.Vector3(b.x * U, b.z * U, -b.y * U), age: 0, flown: this.flown });
      path.length = Math.min(path.length, LONG);
    }
    this.mesh.visible = path.length > 1;
    if (!this.mesh.visible) return;
    this.mesh.material.uniforms.time.value = performance.now() / 1000 % 100;
    const wide = (fire || this.mesh.material.uniforms.fire.value ? 0.27 : 0.13) * U, way = new THREE.Vector3(), side = new THREE.Vector3();
    path.forEach((p, i) => {
      const a = path[Math.max(0, i - 1)].at, z = path[Math.min(path.length - 1, i + 1)].at, old = p.age / LIVES;
      side.crossVectors(way.subVectors(a, z), side.subVectors(eye, p.at)).normalize().multiplyScalar(wide * (1 - old * 0.6));
      this.at.setXYZ(i * 2, p.at.x + side.x, p.at.y + side.y, p.at.z + side.z); this.at.setXYZ(i * 2 + 1, p.at.x - side.x, p.at.y - side.y, p.at.z - side.z);
      this.how.setXYZ(i * 2, old, 1, p.flown); this.how.setXYZ(i * 2 + 1, old, -1, p.flown);
    });
    this.at.needsUpdate = this.how.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, (path.length - 1) * 6);
  }
}

// ---- small things that fly and fall: one draw for all of them
const MOST = 260;
// how: { n, speed, up, spread, size, lives, falls, drag, colours, kind }. kind 0: a soft puff, 1: a spark, 2: a piece of paper
const PUFF = { n: 7, speed: 1.1, up: 0.5, size: 0.34, lives: 0.5, falls: -0.2, drag: 3, colours: ['#c9d2c4'], kind: 0 };
const SPARKS = { n: 26, speed: 5.5, up: 3, size: 0.07, lives: 0.45, falls: 9, drag: 1, colours: ['#ffd98a', '#ff9a3c', '#fff3d0'], kind: 1 };
export const PAPER = { n: 90, speed: 3.6, up: 7.2, size: 0.15, lives: 3, falls: 5, drag: 1.5, kind: 2 };
export class Bits {
  constructor() {
    const g = new THREE.BufferGeometry(), data = (k) => new THREE.BufferAttribute(new Float32Array(MOST * k), k).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.at = data(3)); g.setAttribute('ink', this.ink = data(4)); g.setAttribute('how', this.how = data(3));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      ...glow, uniforms: { tall: { value: 400 } }, // pixels of the picture for one unit seen from one unit away
      vertexShader: 'attribute vec4 ink; attribute vec3 how; uniform float tall; varying vec4 c; varying vec2 v; void main() { c = ink; v = how.yz; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = how.x * tall * projectionMatrix[1][1] / -p.z; }',
      fragmentShader: /* glsl */`
        varying vec4 c;
        varying vec2 v;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float a;
          if (v.x > 1.5) { float s = sin(v.y), k = cos(v.y); p = mat2(k, -s, s, k) * p; p.y /= 0.25 + 0.75 * abs(sin(v.y * 1.7)); a = step(max(abs(p.x) * 1.5, abs(p.y)), 0.8); if (a < 0.5) discard; }
          else a = v.x > 0.5 ? smoothstep(1.0, 0.0, length(p)) : pow(max(1.0 - length(p), 0.0), 1.5);
          gl_FragColor = vec4(c.rgb * (v.x > 1.5 ? 0.62 + 0.38 * abs(cos(v.y * 1.7)) : v.x > 0.5 ? 1.6 : 1.0), c.a * a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.onBeforeRender = (renderer) => { this.mesh.material.uniforms.tall.value = renderer.getRenderTarget() ? renderer.getRenderTarget().height / 2 : renderer.domElement.height / 2; };
    this.list = []; this.seed = 1;
  }
  chance() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }

  burst({ x, y, z = 0.05 }, how, part = 1) {
    for (let i = 0; i < how.n * part && this.list.length < MOST; i++) {
      const turn = this.chance() * 2 * Math.PI, fast = how.speed * (0.3 + 0.7 * this.chance());
      this.list.push({ x, y, z, vx: Math.cos(turn) * fast + (how.along?.[0] ?? 0), vy: Math.sin(turn) * fast + (how.along?.[1] ?? 0), vz: how.up * (0.4 + 0.6 * this.chance()), age: 0, how, lives: how.lives * (0.6 + 0.4 * this.chance()), colour: new THREE.Color(how.colours[Math.floor(this.chance() * how.colours.length)]), turn: turn * 3 });
    }
  }
  dust(at, part) { this.burst(at, PUFF, part); }
  sparks(at) { this.burst(at, SPARKS); }

  draw(dt) {
    this.list = this.list.filter((b) => (b.age += dt) < b.lives);
    this.mesh.visible = this.list.length > 0;
    if (!this.mesh.visible) return;
    this.list.forEach((b, i) => {
      const { how } = b, slow = Math.exp(-dt * how.drag), left = 1 - b.age / b.lives;
      b.vx *= slow; b.vy *= slow; b.vz = b.vz * slow - how.falls * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.z < 0.02) { b.z = 0.02; b.vz = 0; b.vx *= 0.8; b.vy *= 0.8; } else b.turn += dt * 7;
      this.at.setXYZ(i, b.x * U, b.z * U, -b.y * U);
      this.ink.setXYZW(i, b.colour.r, b.colour.g, b.colour.b, how.kind ? Math.min(1, left * 4) : left * 0.13);
      this.how.setXYZ(i, how.size * U * (how.kind ? 1 : 1.6 - 0.8 * left), how.kind, b.turn);
    });
    this.at.needsUpdate = this.ink.needsUpdate = this.how.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, this.list.length);
  }
}

// ---- marks on the floor. kind 0: the player one is, with the way they face; 1: whom the ball would go to; 2: a wave that opens
export function mark(kind, color) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4 * U, 2.4 * U).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...glow, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -100,
    defines: { KIND: kind }, uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 } },
    vertexShader: 'varying vec2 p; void main() { p = vec2(position.x, -position.z) / 48.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform vec3 color;
      uniform float time;
      varying vec2 p;
      void main() {
        float r = length(p), w = max(fwidth(r), 0.004), a = 0.0;
        float turn = atan(p.y, p.x);
        #if KIND == 0
          a = smoothstep(0.034 + w, 0.034 - w, abs(r - 0.56));
          a = max(a, 0.2 * smoothstep(0.2, 0.56, r) * step(r, 0.56));
          a = max(a, 0.2 * smoothstep(0.76, 0.58, r) * step(0.56, r));
          vec2 q = vec2(p.x - 0.72, abs(p.y)); // the point of an arrow, in front
          a = max(a, step(0.0, q.x) * smoothstep(w, -w, q.x + q.y * 1.1 - 0.2));
        #elif KIND == 1
          a = smoothstep(0.035 + w, 0.035 - w, abs(r - 0.52)) * smoothstep(0.2, 0.26, abs(fract(turn * 1.2732 + time * 0.6) - 0.5));
          a = max(a, 0.16 * smoothstep(0.1, 0.52, r) * step(r, 0.52));
        #else
          float open = 1.2 * (1.0 - pow(1.0 - time, 3.0));
          a = smoothstep(0.3, 0.0, open - r) * step(r, open) * (1.0 - time);
        #endif
        gl_FragColor = vec4(color, a * 0.95);
      }`,
  }));
  m.position.y = 0.8;
  m.renderOrder = 2;
  return m;
}

// A picture that always faces the camera and that nothing hides.
export function sprite(size, draw) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvas(128, 128, draw), ...glow, depthTest: false }));
  s.scale.setScalar(size * U);
  s.renderOrder = 6;
  return s;
}
const ink = (c, wide, color) => { c.lineWidth = wide; c.strokeStyle = color; c.stroke(); };
export const arrow = () => sprite(0.62, (c) => { // over the head
  c.lineJoin = c.lineCap = 'round';
  c.beginPath(); c.moveTo(26, 42); c.lineTo(64, 58); c.lineTo(102, 42); c.lineTo(64, 98); c.closePath();
  ink(c, 14, 'rgba(10,12,16,.7)'); c.fillStyle = '#fff'; c.fill(); ink(c, 3, '#fff');
});
export const target = () => sprite(0.8, (c) => { // where a shot goes
  for (const [wide, color] of [[17, 'rgba(10,12,16,.55)'], [9, '#fff']]) {
    c.lineCap = 'round';
    c.beginPath(); c.arc(64, 64, 34, 0, 2 * Math.PI); ink(c, wide, color);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.beginPath(); c.moveTo(64 + x * 26, 64 + y * 26); c.lineTo(64 + x * 52, 64 + y * 52); ink(c, wide, color); }
  }
  c.beginPath(); c.arc(64, 64, 5, 0, 2 * Math.PI); c.fillStyle = '#fff'; c.fill();
});
