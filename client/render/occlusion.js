// What the walls hide is not drawn (medium and low quality only). The graphics card tests the box around each object against the
// finished image; its answer, which comes a frame or two later, serves for the next ones. Only for the scenery: a wall or
// a player shown too late would change the game.
import * as THREE from '/vendor/three.module.js';

const HIDDEN = 3, SEEN = 12; // frames between two tests of the same object
const MOVED = 120; // beyond this distance from where it was tested, an object out of view may have come out of hiding

export class Occlusion {
  constructor(renderer) {
    this.gl = renderer.getContext();
    this.items = [];
    this.frame = 0;
    this.group = new THREE.Group();
    this.shape = new THREE.BoxGeometry(1, 1, 1);
    // drawn after everything else, without leaving a trace
    this.material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true });
  }

  // Returns the object to look at: hidden is true when nothing of the box can be seen.
  add(bounds) {
    const { gl } = this, box = bounds.clone().expandByScalar(4), mesh = new THREE.Mesh(this.shape, this.material);
    const item = { box, near: box.clone().expandByScalar(8), mesh, hidden: false, query: null, waiting: false, eye: new THREE.Vector3(Infinity), turn: this.items.length };
    box.getCenter(mesh.position);
    box.getSize(mesh.scale);
    mesh.renderOrder = 9;
    mesh.visible = false;
    mesh.userData.noShadow = true;
    mesh.onBeforeRender = (_, __, camera) => { item.query ??= gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, item.query); item.eye.copy(camera.position); };
    mesh.onAfterRender = () => { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); item.waiting = true; };
    this.items.push(item);
    this.group.add(mesh);
    return item;
  }

  // Once per frame: reads the answers, chooses what to test in this one.
  update(camera, frustum) {
    const { gl, items } = this, eye = camera.position;
    this.frame++;
    for (const item of items) {
      const { mesh } = item;
      mesh.visible = false;
      if (item.waiting) {
        if (!gl.getQueryParameter(item.query, gl.QUERY_RESULT_AVAILABLE)) continue;
        item.hidden = !gl.getQueryParameter(item.query, gl.QUERY_RESULT);
        item.waiting = false;
      }
      const inside = item.near.containsPoint(eye), inView = !inside && frustum.intersectsBox(item.box);
      if (inside || (!inView && item.eye.distanceTo(eye) > MOVED)) item.hidden = false;
      mesh.visible = inView && (this.frame + item.turn) % (item.hidden ? HIDDEN : SEEN) === 0;
    }
  }

  // Everything is shown until it is tested again.
  reset() { for (const item of this.items) { item.hidden = item.mesh.visible = false; item.eye.set(Infinity, 0, 0); } }

  dispose() {
    for (const { query } of this.items) if (query) this.gl.deleteQuery(query);
    this.shape.dispose();
    this.material.dispose();
  }
}
