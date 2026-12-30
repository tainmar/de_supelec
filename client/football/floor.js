// The floor of a match: the lamps of the gym in its varnish, the lines of football alone, and what the players leave on it: the
// shadow of their own limbs, and their reflection. Metres of the pitch: x along it, y across, z up.
import * as THREE from '/vendor/three.module.js';

// The court on the map (units of the game): its centre, its floor, and metres to units, as in addCourtLines of world.js, which
// paints it. The pitch runs from the north goal to the south one, seen from the library.
export const PITCH = { x: 36, y: 2174, z: 16, unit: 48, wall: [21.3, 11.6], goal: [20, 1.6, 2.1] };
export const toMap = (x, y, z = 0) => [PITCH.x + y * PITCH.unit, PITCH.y - x * PITCH.unit, PITCH.z + z];
const { unit: U } = PITCH;
const LAMPS = 7.3; // how high the lamps hang, in metres
// What is drawn on the floor both adds light and takes some away: rgb is added, what was there is multiplied by a.
const onFloor = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

export class Floor {
  constructor(scene) {
    this.group = new THREE.Group();
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(47 * U, 27 * U).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      ...onFloor, polygonOffsetUnits: -60,
      uniforms: { eye: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec2 at; void main() { at = vec2(position.x, -position.z) / 48.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform vec3 eye; // where the camera is, in metres
        varying vec2 at;
        float line(float d, float half_, float w) { return smoothstep(half_ + w, half_ - w, abs(d)); }
        // a row of long lamps, as a satin floor shows them: soft, and longer towards the eye
        float lamps(vec2 p) {
          vec2 cell = vec2(6.7, 6.0), q = p - cell * clamp(floor(p / cell + 0.5), vec2(-3.0, -1.0), vec2(3.0, 1.0));
          vec2 d = max(abs(q) - vec2(1.1, 0.25), 0.0) / vec2(1.0, 1.5);
          return exp(-dot(d, d) * 0.9);
        }
        void main() {
          vec2 a = abs(at);
          vec3 to = normalize(vec3(at, 0.0) - eye);
          float up = -to.z;
          // light: brighter under the lamps, and where people play than around it
          vec2 far = max(a - vec2(18.5, 8.5), 0.0);
          float pool = 0.5 + 0.5 * cos(at.x * 0.938) * cos(at.y * 1.047);
          float keep = mix(1.32, 0.6, smoothstep(0.0, 4.5, length(far))) * (0.93 + 0.14 * pool);
          float fresnel = 0.035 + 0.965 * pow(1.0 - up, 5.0);
          vec3 light = vec3(1.0, 0.97, 0.9) * lamps(at + to.xy / max(up, 0.05) * ${LAMPS.toFixed(1)}) * (fresnel * 0.6 + 0.003);
          // the lines of handball, which are those of football in a gym
          float w = max(length(vec2(fwidth(at.x), fwidth(at.y))) * 0.7, 0.004), on = 0.0;
          vec2 box = a - vec2(20.0, 10.0);
          on = max(on, line(max(box.x, box.y), 0.03, w));
          float inside = step(max(box.x, box.y), 0.0);
          on = max(on, line(at.x, 0.03, w) * step(a.y, 10.0));
          vec2 post = vec2(20.0 - a.x, max(a.y - 1.5, 0.0));
          float from = length(post), bend = a.y > 1.5 ? atan(post.y, post.x) * 9.0 + 1.5 : a.y;
          on = max(on, line(from - 6.0, 0.045, w) * inside);
          on = max(on, line(from - 9.0, 0.035, w) * inside * smoothstep(0.24, 0.28, abs(fract(bend / 1.2) - 0.5)));
          on = max(on, line(a.x - 13.0, 0.04, w) * step(a.y, 0.5));
          on = max(on, line(length(at) - 0.07, 0.07, w));
          vec3 paint = vec3(0.86, 0.6, 0.02) * keep * 0.62;
          gl_FragColor = vec4(mix(vec3(0.0), paint, on) + light, keep * (1.0 - on));
        }`,
    }));
    sheet.position.y = 0.3;
    sheet.renderOrder = 1;
    this.eye = sheet.material.uniforms.eye.value;
    this.cast = new Cast();
    this.group.add(sheet, this.cast.mesh);
    // the lines of the four other sports: still there, but one no longer takes them for those of the match
    this.lines = scene.getObjectByName('court lines');
    if (this.lines) {
      const { position, color } = this.lines.geometry.attributes, left = new THREE.BufferGeometry(), index = [];
      for (let i = 0; i < color.count; i++) if (!(color.getX(i) > 0.3 && color.getY(i) > 0.3 && color.getZ(i) < 0.1)) index.push(i); // not the yellow ones, which are drawn above
      left.setAttribute('position', position); left.setAttribute('color', color); left.setIndex(index);
      this.faded = new THREE.Mesh(left, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.13, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }));
      scene.add(this.faded);
    }
  }

  // playing: the lines of the court are put back for those who only watch from the edge
  update(eye, playing) {
    this.eye.copy(eye);
    this.group.visible = playing;
    if (this.lines) { this.lines.material.visible = !playing; this.faded.visible = playing; }
  }

  dispose(scene) {
    if (!this.lines) return;
    this.lines.material.visible = true;
    scene.remove(this.faded);
    this.faded.material.dispose();
    this.faded.geometry.dispose();
  }
}

// The limbs of a body, as thick lines between two bones: [from, to, how thick in metres, how
// much of it the varnish shows at both ends: less and less from the feet to the head].
const LIMBS = [['L_Thigh', 'L_Calf', 0.085, 0.6, 0.85], ['R_Thigh', 'R_Calf', 0.085, 0.6, 0.85], ['L_Calf', 'L_Toe0', 0.06, 0.85, 1], ['R_Calf', 'R_Toe0', 0.06, 0.85, 1], ['L_UpperArm', 'L_Hand', 0.05, 0.15, 0.2], ['R_UpperArm', 'R_Hand', 0.05, 0.15, 0.2], ['Pelvis', 'Neck', 0.15, 0.6, 0.06], ['Head', 'Head', 0.1, 0.05, 0.05]];
// Two shadows, away from two rows of lamps: how far they go for each metre of height. Then the reflection.
const AWAY = [[0.42, 0.34], [-0.5, 0.22]];
const COPIES = AWAY.length + 1, BODIES = 10;
const bone = new THREE.Vector3(), base = new THREE.Vector3(), turn = new THREE.Matrix4();

class Cast {
  constructor() {
    const g = this.geometry = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2), n = BODIES * COPIES;
    g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    this.box = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); // middle and half size
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); // a reflection: its colour, and 1
    this.limbs = LIMBS.map(() => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('box', this.box); g.setAttribute('tint', this.tint);
    this.limbs.forEach((a, i) => g.setAttribute('limb' + i, a));
    for (const a of [this.box, this.tint, ...this.limbs]) a.setUsage(THREE.DynamicDrawUsage);
    const all = (f) => LIMBS.map((_, i) => f(i)).join('\n');
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...onFloor, polygonOffsetUnits: -80,
      vertexShader: `attribute vec4 box, tint;\n${all((i) => `attribute vec4 limb${i};\nflat varying vec4 l${i};`)}\nflat varying vec4 ink;\nvarying vec2 at;
        void main() { ink = tint; ${all((i) => `l${i} = limb${i};`)} at = box.xy + position.xy * box.zw; gl_Position = projectionMatrix * modelViewMatrix * vec4(at.x * 48.0, 0.0, -at.y * 48.0, 1.0); }`,
      fragmentShader: `${all((i) => `flat varying vec4 l${i};`)}\nflat varying vec4 ink;\nvarying vec2 at;
        float limb(vec4 l, float r, vec2 ends) {
          vec2 d = l.zw - l.xy, p = at - l.xy;
          float t = clamp(dot(p, d) / max(dot(d, d), 1e-4), 0.0, 1.0);
          float shown = mix(ends.x, ends.y, t);
          float soft = ink.a > 0.5 ? 0.06 + 0.2 * (1.0 - shown) : 0.05;
          return (ink.a > 0.5 ? shown : 1.0) * smoothstep(r + soft, r - soft, length(p - d * t));
        }
        void main() {
          float k = 0.0;
          ${LIMBS.map(([, , r, ...ends], i) => `k = max(k, limb(l${i}, ${r.toFixed(3)}, vec2(${ends.map((v) => v.toFixed(2))})));`).join('\n')}
          if (k < 0.004) discard;
          if (ink.a > 0.5) gl_FragColor = vec4(ink.rgb * k, 1.0 - 0.25 * k);
          else gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - ink.r * k);
        }`,
    }));
    m.position.y = 0.5;
    m.renderOrder = 1.5;
    m.frustumCulled = false;
  }

  // Where the bones were in the last picture, on the place where the body is now. eye: the camera, in metres.
  draw(bodies, eye) {
    let n = 0;
    bodies.forEach((b) => {
      if (!b) return;
      const { bones } = b.model, { x: X, z: Z } = b.root.position;
      base.setFromMatrixPosition(b.root.matrixWorld);
      turn.copy(b.root.parent.matrixWorld).invert().setPosition(0, 0, 0);
      const at = (name) => { const v = bone.setFromMatrixPosition(bones[name].matrixWorld).sub(base).applyMatrix4(turn); return [(v.x + X) / U, -(v.z + Z) / U, Math.max(0, v.y / U)]; };
      const ends = LIMBS.map(([a, c]) => [at(a), at(c)]);
      for (let k = 0; k < COPIES; k++, n++) {
        const mirror = k === AWAY.length;
        // in the varnish, a point is seen on the way from the eye to the same point as deep under the floor as it is high
        const down = ([x, y, z]) => { if (!mirror) return [x + AWAY[k][0] * z, y + AWAY[k][1] * z]; const t = eye.z / (eye.z + z); return [eye.x + (x - eye.x) * t, eye.y + (y - eye.y) * t]; };
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        ends.forEach(([a, c], i) => {
          const [ax, ay] = down(a), [cx, cy] = down(c), r = LIMBS[i][2] + 0.26;
          this.limbs[i].setXYZW(n, ax, ay, cx, cy);
          x0 = Math.min(x0, ax - r, cx - r); x1 = Math.max(x1, ax + r, cx + r); y0 = Math.min(y0, ay - r, cy - r); y1 = Math.max(y1, ay + r, cy + r);
        });
        this.box.setXYZW(n, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2);
        const c = b.colour, lit = 0.13 * Math.max(0.35, 1 - 0.16 * Math.hypot(Math.max(0, Math.abs(X / U) - 18.5), Math.max(0, Math.abs(Z / U) - 8.5))); // less where the floor is dark
        if (mirror) this.tint.setXYZW(n, c.r * lit, c.g * lit, c.b * lit, 1); else this.tint.setXYZW(n, k ? 0.28 : 0.42, 0, 0, 0);
      }
    });
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    for (const a of [this.box, this.tint, ...this.limbs]) a.needsUpdate = true;
  }
}
