// A slice of pizza in somebody's hand, and how it goes down. See shared/campus.js for how long it takes.
import * as THREE from '/vendor/three.module.js';
import { EAT_MS } from '/shared/campus.js';
import { drawPizza } from './pizza-top.js';

const R = 10, HALF = Math.PI / 8; // one of eight, as long as those of the stand
const BITES = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]; // when, over the whole meal
const LEFT = [10, 8, 6, 4.2, 2.6, 1.3, 0]; // what is left after each, from the crust
const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// Where one is with it, age ms after taking it: bites taken, what is left of the slice, how close to the mouth (0 to 1),
// and how much the arm is in it (0 to 1). null once it is over.
export function meal(age) {
  const t = age / EAT_MS;
  if (!(t >= 0 && t < 1)) return null;
  const bites = BITES.filter((b) => t >= b).length;
  const near = Math.max(...BITES.map((b) => 1 - smooth(Math.abs(t - b) / 0.055)));
  return { bites, left: LEFT[bites], near, arm: smooth(t / 0.06) * smooth((1 - t) / 0.07) };
}

// How the crust is held at each bite, from the bone of the head, which looks towards -z: level, so that what is left of the
// slice ends between the lips. They are at the same height, within half a unit, on all the bodies of the campus.
export const LIPS = [0, 0.4, -4.6];
export const biteOf = (left) => ({ at: new THREE.Vector3(LIPS[0], LIPS[1], LIPS[2] - left * 0.94), tilt: 0 });

let parts = null;
function build() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  drawPizza(canvas.getContext('2d'), 128, 128, 128, true);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(1 / (2 * R), 1 / (2 * R)); // the texture coordinates are the positions
  map.offset.set(0.5, 0.5);
  const top = new THREE.MeshStandardMaterial({ map, roughness: 0.55 }), dough = new THREE.MeshStandardMaterial({ color: '#c98d48', roughness: 0.9 });
  const at = (r, a) => [r * Math.sin(a), r * Math.cos(a)];
  const slices = LEFT.slice(0, -1).map((left, bites) => {
    const shape = new THREE.Shape();
    shape.moveTo(...at(R, -HALF));
    shape.absarc(0, 0, R, Math.PI / 2 + HALF, Math.PI / 2 - HALF, true);
    if (!bites) shape.lineTo(0, 0);
    else { // two rows of teeth
      const r = R - left, [x, y] = at(r, HALF);
      shape.lineTo(x, y);
      shape.quadraticCurveTo(x / 2, y + r * 0.12 + 0.9, 0, r + 0.1);
      shape.quadraticCurveTo(-x / 2, y + r * 0.12 + 0.9, -x, y);
    }
    shape.closePath();
    // drawn with its tip at 0 and its crust at y = R; laid flat, the crust in the hand at 0 and the tip towards +z
    const lay = (g) => g.rotateX(-Math.PI / 2).translate(0, 0, R);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(lay(new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: 8 })), dough));
    group.add(new THREE.Mesh(lay(new THREE.ShapeGeometry(shape, 8).translate(0, 0, 0.53)), top));
    const crust = new THREE.TorusGeometry(R - 0.45, 0.62, 7, 10, HALF * 2).rotateZ(Math.PI / 2 - HALF).translate(0, 0, 0.5);
    group.add(new THREE.Mesh(lay(crust), dough));
    group.traverse((o) => { o.frustumCulled = false; });
    return group;
  });
  return slices;
}

// The slice itself: show(bites) draws what is left of it.
export class Slice extends THREE.Group {
  constructor() {
    super();
    parts ??= build();
    this.add(...parts.map((p) => p.clone()));
    this.show(null);
  }
  show(bites) { this.children.forEach((c, i) => { c.visible = i === bites; }); this.visible = bites !== null && bites < this.children.length; }
}

// In first person: in front of the eyes, from the lower right corner to the mouth.
export class SliceInView {
  constructor(scene) { this.slice = new Slice(); scene.add(this.slice); this.turn = new THREE.Quaternion(); this.tilt = new THREE.Euler(); }
  update(camera, m) {
    this.slice.show(m ? m.bites : null);
    if (!m) return;
    const { near, arm, left } = m;
    this.slice.position.set(5.5 * (1 - near) + 0.4, -4.6 - 14 * (1 - arm) + 0.6 * near, -19 + near * (9 - left * 0.5)).applyQuaternion(camera.quaternion).add(camera.position);
    this.slice.quaternion.copy(camera.quaternion).multiply(this.turn.setFromEuler(this.tilt.set(0.55 - 0.2 * near, -0.55 * (1 - near), 0)));
  }
}
