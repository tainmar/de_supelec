// A line of light on the floor that leads somewhere (guide.js): bright strokes that run towards its end, on every step of the
// stairs. One mesh, with the shader of the shadows under the feet.
import * as THREE from '/vendor/three.module.js';
import { paper } from './memory.js';

const STEP = 10, MOST = 72; // units between two points of the line, and how many of them: 18 metres, further one follows the rest later
const WIDE = 7, OVER = 1.2; // half its width; how high over the floor
const START = 18, TAPER = 30; // it begins in front of the feet, and gets thin at both ends
const REPEAT = 48, PACE = 95; // from one stroke to the next, units a second
const FADE = 0.35; // seconds to come and to go

function strokes() {
  const x = paper(128, 32), image = x.createImageData(128, 32);
  for (let j = 0; j < 32; j++) for (let i = 0; i < 128; i++) {
    const across = Math.abs((j + 0.5) / 16 - 1), along = (i / 128 + across * 0.16) % 1; // like arrowheads
    const core = Math.max(0, 1 - across * across), dash = Math.min(1, along / 0.5) ** 1.5 * Math.min(1, (1 - along) / 0.12);
    const k = (j * 128 + i) * 4;
    image.data.set([255, 150 + 70 * dash, 20 + 70 * dash, 255 * Math.min(1, core * 1.6) * (0.5 + 0.5 * dash)], k);
  }
  x.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(x.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

// The points of a way, one every STEP, laid on the floor: [x, y, z, how far from its end, the same for the strokes]. The end walks
// on, and the strokes stay where they are on the floor: moved is how far it has walked since the first time.
export function laid(way, floor, moved = 0) {
  const points = [];
  let left = 0, due = ((moved % STEP) + STEP) % STEP;
  for (let k = way.length - 1; k > 0; k--) {
    const a = way[k], b = way[k - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (; due < left + l; due += STEP) {
      const t = (due - left) / l, [x, y, z] = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);
      points.push([x, y, floor(x, y, z), due, due - moved]);
    }
    left += l;
  }
  return points.reverse();
}

// How far the end has walked, between a line and the next one: where they are both on the same floor, or as before.
export function walked(before, way, moved = 0) {
  let best = [30, moved];
  for (const p of before) {
    let left = 0;
    for (let k = way.length - 1; k > 0; k--) {
      const a = way[k], b = way[k - 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const t = Math.min(l, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
      const far = Math.hypot(a[0] + (dx * t) / l - p[0], a[1] + (dy * t) / l - p[1], (a[2] + ((b[2] - a[2]) * t) / l - p[2]) * 0.5);
      if (far < best[0] - 0.01) best = [far, left + t - p[4]];
      left += Math.hypot(dx, dy);
    }
  }
  return best[1];
}

export class Trail {
  constructor(scene) { Object.assign(this, { scene, mesh: null, points: [], moved: 0, light: 0, wanted: false }); }

  make() {
    const g = new THREE.BufferGeometry(), index = [];
    for (const [name, size] of [['position', 3], ['uv', 2]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MOST * 2 * size), size).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < MOST - 1; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: strokes(), color: new THREE.Color(1.25, 1.15, 1), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.mesh.frustumCulled = false;
    this.mesh.userData.noShadow = true;
    this.mesh.renderOrder = 2;
    this.scene.add(this.mesh);
  }

  // way: from the one who follows it to its end, or nothing. floor(x, y, z): the height of the ground near there
  show(way, floor) {
    this.wanted = way.length > 1;
    if (!this.wanted) return; // the last one stays until it has faded
    this.moved = this.light ? walked(this.points.slice(0, 12), way, this.moved) : 0;
    this.points = laid(way, floor, this.moved);
  }

  hide() { this.wanted = false; this.light = 0; if (this.mesh) this.mesh.visible = false; }

  // Which of its points is beside these feet.
  near(feet) { return this.points.reduce((best, p, i) => { const d = (p[0] - feet[0]) ** 2 + (p[1] - feet[1]) ** 2 + (p[2] - feet[2]) ** 2; return d < best[1] ? [i, d] : best; }, [0, Infinity])[0]; }

  // The place of the line a few steps ahead of these feet, or nothing when there is none.
  ahead(feet) { return this.wanted && this.points.length ? this.points[Math.min(this.points.length - 1, this.near(feet) + 9)] : null; }

  // Each picture. feet: of the one who follows it
  update(dt, feet) {
    this.light = Math.min(1, Math.max(0, this.light + (this.wanted ? dt : -dt) / FADE));
    if (!this.light) { if (this.mesh) this.mesh.visible = false; return; }
    if (!this.mesh) this.make();
    const { points, mesh } = this, near = this.near(feet);
    const from = points[near]?.[3] - START, shown = points.slice(near).filter((p) => p[3] <= from).slice(0, MOST), { position, uv } = mesh.geometry.attributes;
    mesh.visible = shown.length > 2;
    if (!mesh.visible) return;
    const far = shown.at(-1)[3];
    shown.forEach(([x, y, z, left, stroke], i) => {
      const a = shown[Math.max(0, i - 1)], b = shown[Math.min(shown.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const w = WIDE * Math.min(1, (from - left) / TAPER + 0.1, (left - far) / TAPER + 0.1), sx = (-(b[1] - a[1]) / l) * w, sy = ((b[0] - a[0]) / l) * w;
      position.setXYZ(2 * i, x + sx, z + OVER, -(y + sy)); position.setXYZ(2 * i + 1, x - sx, z + OVER, -(y - sy));
      uv.setXY(2 * i, -stroke / REPEAT, 0); uv.setXY(2 * i + 1, -stroke / REPEAT, 1);
    });
    position.needsUpdate = uv.needsUpdate = true;
    mesh.geometry.setDrawRange(0, (shown.length - 1) * 6);
    mesh.material.opacity = this.light;
    mesh.material.map.offset.x = (mesh.material.map.offset.x - dt * PACE / REPEAT) % 1;
  }
}
