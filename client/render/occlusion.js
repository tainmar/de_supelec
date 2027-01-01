// What the walls hide is not drawn (medium and low quality only). The graphics card tests the box around each object against the
// finished image; its answer, which comes a frame or two later, serves for the next ones. Only for the scenery: a wall or
// a player shown too late would change the game.
import * as THREE from '/vendor/three.module.js';
import { sees } from './sight.js';

const HIDDEN = 3, SEEN = 12; // frames between two tests of the same object
const FRESH = 6; // of what comes into view, how many are tested at once in each frame, the heaviest first: the others wait for their turn
const AFAR = 1500; // what is hidden there is tested half as often: a tenth of a second late, nobody sees it
const NEAR = 512, MOVED = 120; // on a turn, show nearby objects immediately. Further away, keep the test until the eye has moved.
const STILL = Math.cos(1 * Math.PI / 180); // turned by more than that, the picture is another one at its edges

const look = new THREE.Vector3();
// Whether part of the box is out of the picture.
const isCut = ({ planes }, { min, max }) => planes.some(({ normal: n, constant }) => n.x * (n.x > 0 ? min.x : max.x) + n.y * (n.y > 0 ? min.y : max.y) + n.z * (n.z > 0 ? min.z : max.z) + constant < 0);

export class Occlusion {
  constructor(renderer) {
    this.gl = renderer.getContext();
    this.items = [];
    this.asked = [[]]; // what was tested, picture by picture, the oldest first
    this.frame = 0;
    this.group = new THREE.Group();
    this.shape = new THREE.BoxGeometry(1, 1, 1);
    // drawn after everything else, without leaving a trace
    this.material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true });
  }

  // Returns the object to look at: hidden is true when nothing of the box can be seen; out, when it is not even in one of
  // the boxes of space seen from there: then it is not tested. waiting: the tests of the picture whose answer it waits for.
  // weight: how many triangles it is worth. cut, look: whether the edge of the picture cut the box when it was tested, and where one
  // was looking.
  add(bounds, weight = 0) {
    const { gl } = this, box = bounds.clone().expandByScalar(4), mesh = new THREE.Mesh(this.shape, this.material);
    const item = { box, weight, near: box.clone().expandByScalar(8), mesh, hidden: false, out: false, away: false, query: null, waiting: null, valid: false, cut: false, eye: new THREE.Vector3(), look: new THREE.Vector3(), turn: this.items.length };
    box.getCenter(mesh.position);
    box.getSize(mesh.scale);
    mesh.renderOrder = 9;
    mesh.visible = false;
    mesh.userData.noShadow = true;
    mesh.onBeforeRender = (_, __, camera) => { item.query ??= gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, item.query); item.eye.copy(camera.position); item.look.setFromMatrixColumn(camera.matrixWorld, 2); item.valid = true; };
    mesh.onAfterRender = () => { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); item.waiting = this.asked.at(-1); item.waiting.push(item); };
    const lighter = this.items.findIndex((i) => i.weight < weight);
    this.items.splice(lighter < 0 ? this.items.length : lighter, 0, item);
    this.group.add(mesh);
    return item;
  }

  // Once per frame: reads the answers, chooses what to test in this one.
  update(camera, frustum) {
    const { gl, items, asked } = this, eye = camera.position;
    this.frame++;
    // The card answers in order: when the last test of a picture is done, they all are. One question instead of a hundred,
    // for each of which an iPhone makes the page wait.
    while (asked.length > 1 || asked[0].length) {
      const tests = asked[0];
      if (tests.length && !gl.getQueryParameter(tests.at(-1).query, gl.QUERY_RESULT_AVAILABLE)) break;
      for (const item of tests) {
        if (item.waiting !== tests) continue; // read already, or asked again since
        item.hidden = item.valid && !gl.getQueryParameter(item.query, gl.QUERY_RESULT);
        item.waiting = null;
      }
      asked.shift();
      if (!asked.length) asked.push([]);
    }
    if (asked.at(-1).length) asked.push([]);
    look.setFromMatrixColumn(camera.matrixWorld, 2);
    const pixel = 2 / (camera.projectionMatrix.elements[5] * gl.drawingBufferHeight); // how wide one is, for each unit of distance
    let fresh = 0;
    for (const item of items) {
      const { mesh } = item;
      mesh.visible = false;
      if (item.out || item.near.containsPoint(eye)) { item.hidden = item.valid = false; continue; }
      if (!frustum.intersectsBox(item.box)) {
        // Nearby objects must also be available to the mirror behind the player.
        if (item.valid && item.box.distanceToPoint(eye) < NEAR) item.hidden = item.valid = false;
        item.away = true;
        continue;
      }
      // Measure on return. The camera can swing to the other side of a player who has hardly moved.
      if (item.away && item.valid && (item.eye.distanceTo(eye) > MOVED || item.box.distanceToPoint(eye) < NEAR)) item.hidden = item.valid = false;
      item.away = false;
      // A wall hides what one sees of it at the edge of the picture. Once one has turned, the rest of it is there too.
      if (item.cut && item.valid && item.look.dot(look) < STILL) item.hidden = item.valid = false;
      if (!item.waiting) mesh.visible = !item.valid && fresh++ < FRESH || (this.frame + item.turn) % (!item.hidden ? SEEN : item.box.distanceToPoint(eye) > AFAR ? HIDDEN * 2 : HIDDEN) === 0;
      if (!mesh.visible) continue;
      item.cut = isCut(frustum, item.box);
      // Far away, the box is smaller than a pixel, and the card rounds the corners of both: the object would hide its own box, and be
      // drawn, then not, for ever.
      item.box.getSize(mesh.scale).addScalar(item.box.distanceToPoint(eye) * pixel);
    }
  }

  // The player is somewhere else: row, see sight.js
  look(row, sight) {
    for (const item of this.items) {
      const { min, max } = item.box;
      item.boxes ??= sight.touched([min.x, -max.z, min.y], [max.x, -min.z, max.y]) ?? [];
      item.out = item.boxes.length > 0 && !sees(row, item.boxes);
    }
  }

  // Everything is shown until it is tested again.
  reset() { for (const item of this.items) item.hidden = item.mesh.visible = item.valid = item.away = false; }

  dispose() {
    for (const { query } of this.items) if (query) this.gl.deleteQuery(query);
    this.shape.dispose();
    this.material.dispose();
  }
}
