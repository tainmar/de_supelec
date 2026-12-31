// The gate between two campuses: two posts, a sign that says where it leads, and a disc of light that turns.
// Its materials are lit from within: it looks the same in the light of either campus.
import * as THREE from '/vendor/three.module.js';
import { paper } from './memory.js';

const WIDE = 92, HIGH = 128; // between the posts, and under the sign
const NAMES = { campus: 'GIF', rennes: 'RENNES' };

function sign(text) {
  const ctx = paper(512, 128);
  ctx.fillStyle = '#12305c'; ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#e8eef7'; ctx.lineWidth = 6; ctx.strokeRect(9, 9, 494, 110);
  ctx.fillStyle = '#f4f7fb'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 30px system-ui, sans-serif'; ctx.fillText('CAMPUS DE', 256, 36);
  ctx.font = '800 58px system-ui, sans-serif'; ctx.fillText(text, 256, 84);
  const t = new THREE.CanvasTexture(ctx.canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const DISC = {
  vertexShader: 'varying vec2 at; void main() { at = position.xy / vec2(' + (WIDE / 2).toFixed(1) + ', ' + (HIGH / 2).toFixed(1) + '); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 at; uniform float time;
    void main() {
      float r = length(at), a = atan(at.y, at.x);
      if (r > 1.0) discard;
      float arms = 0.5 + 0.5 * sin(a * 3.0 + r * 9.0 - time * 1.6), fine = 0.5 + 0.5 * sin(a * 7.0 - r * 16.0 + time * 1.1);
      float edge = smoothstep(0.72, 1.0, r), glow = 0.25 + 0.4 * arms + 0.2 * fine;
      gl_FragColor = vec4(mix(vec3(0.05, 0.2, 0.5), vec3(0.5, 0.85, 1.0), glow * (1.0 - 0.5 * r) + edge), 0.45 + 0.3 * glow + 0.25 * edge);
      #include <colorspace_fragment>
    }`,
};

export class GateModel {
  // gate: one of shared/campus.js
  constructor(gate) {
    this.time = { value: 0 };
    this.group = new THREE.Group();
    const [x, y, z] = gate.at;
    this.group.position.set(x, z, -y);
    this.group.rotation.y = ((gate.yaw + 90) * Math.PI) / 180; // a plane looks towards the south of the map before it is turned
    const add = (geometry, material, px, py, pz) => { const m = new THREE.Mesh(geometry, material); m.position.set(px, py, pz); this.group.add(m); return m; };
    const post = new THREE.MeshBasicMaterial({ color: 0x9aa5b1 }), foot = new THREE.MeshBasicMaterial({ color: 0x5c6672 });
    const upright = new THREE.CylinderGeometry(3.5, 3.5, HIGH + 34, 10), base = new THREE.CylinderGeometry(9, 11, 5, 12);
    for (const side of [-1, 1]) {
      add(upright, post, side * (WIDE / 2 + 5), (HIGH + 34) / 2, 0);
      add(base, foot, side * (WIDE / 2 + 5), 2.5, 0);
    }
    const dark = new THREE.MeshBasicMaterial({ color: 0x0c2143 }), front = new THREE.MeshBasicMaterial({ map: sign(NAMES[gate.to]) });
    add(new THREE.BoxGeometry(WIDE + 20, 29, 6), [dark, dark, dark, dark, front, front], 0, HIGH + 19, 0);
    const disc = add(new THREE.CircleGeometry(1, 40).scale(WIDE / 2, HIGH / 2, 1), new THREE.ShaderMaterial({ ...DISC, uniforms: { time: this.time }, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 0, HIGH / 2 + 2, 0);
    disc.renderOrder = 2;
  }

  update(dt) { this.time.value = (this.time.value + dt) % 1000; }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material ?? []].flat()) { m.map?.dispose(); m.dispose(); } });
  }
}
