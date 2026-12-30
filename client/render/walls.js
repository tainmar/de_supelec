// Triangles that share a material, in one mesh, of which only those that can be seen from where the player is are drawn:
// see sight.js. Their list changes when the player goes from one box of space to the next.
import * as THREE from '/vendor/three.module.js';
import { sees } from './sight.js';
import { sentOnce } from './memory.js';

const at = new THREE.Vector3(), box = new THREE.Box3(), matrix = new THREE.Matrix4();

// Going through all the lists of boxes takes a phone half of a frame when the player enters another box: what will be seen
// from the next one is worked out along the way.
export class Lists {
  constructor() { this.ids = new Map(); this.all = []; this.rows = new Map(); }

  // The number of a list of boxes; many triangles have the same one.
  id(boxes) {
    const key = boxes?.join() ?? '';
    if (!this.ids.has(key)) this.ids.set(key, this.all.push(boxes) - 1);
    return this.ids.get(key);
  }

  // For each list, whether it is in sight: 1 or 0. row: from Sight.from(). null: everything is
  of(row) { return row && this.work(row, Infinity).seen; }

  // Works out some of them, for later.
  prepare(row) { if (row) this.work(row, 1500); }

  work(row, count) {
    const { rows, all } = this;
    const known = rows.get(row) ?? { seen: new Uint8Array(all.length), done: 0 };
    rows.delete(row);
    rows.set(row, known); // the last one used is at the end
    if (rows.size > 6) rows.delete(rows.keys().next().value);
    for (const end = Math.min(all.length, known.done + count); known.done < end; known.done++) known.seen[known.done] = sees(row, all[known.done]) ? 1 : 0;
    return known;
  }
}

export class Walls {
  // geometry: the vertices, in three.js axes. parts: the triangles, [{ idx, when }]; when(eye): whether they are drawn from there.
  // sight: null when it is not known; what is hidden is then drawn too. lists: those of all the walls
  constructor(geometry, parts, material, sight, lists) {
    const P = geometry.attributes.position.array, runs = new Map(), lo = [0, 0, 0], hi = [0, 0, 0];
    parts.forEach(({ idx, when }, part) => {
      for (let i = 0; i < idx.length; i += 3) {
        const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
        for (const [k, at, turn] of [[0, 0, 1], [1, 2, -1], [2, 1, 1]]) { const u = P[a + at] * turn, v = P[b + at] * turn, w = P[c + at] * turn; lo[k] = Math.min(u, v, w); hi[k] = Math.max(u, v, w); }
        const boxes = sight?.touched(lo, hi) ?? null, key = `${part} ${boxes?.join()}`;
        if (!runs.has(key)) runs.set(key, { boxes, when, list: [], room: new THREE.Box3() });
        const run = runs.get(key);
        run.list.push(idx[i], idx[i + 1], idx[i + 2]);
        for (const k of [a, b, c]) run.room.expandByPoint(at.fromArray(P, k));
      }
    });
    // side by side when they are close to each other: they are then often seen together, and copied at once
    const sorted = [...runs.values()].sort((a, b) => (a.boxes?.[0] ?? -1) - (b.boxes?.[0] ?? -1));
    this.idx = new Uint32Array(sorted.reduce((n, { list }) => n + list.length, 0));
    let n = 0;
    this.runs = sorted.map(({ boxes, when, list, room }) => {
      const run = { id: lists.id(boxes), when, from: n, to: n + list.length, room };
      this.idx.set(list, n);
      n = run.to;
      if (material.transparent) { run.middle = new THREE.Vector3(); for (const k of list) run.middle.add(at.fromArray(P, k * 3)); run.middle.divideScalar(list.length); }
      return run;
    });
    const g = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(geometry.attributes)) g.setAttribute(name, values);
    this.index = new THREE.BufferAttribute(new Uint32Array(this.idx.length), 1).setUsage(THREE.DynamicDrawUsage);
    g.setIndex(this.index);
    this.mesh = new THREE.Mesh(sentOnce(g), material);
    this.mesh.boundingSphere = new THREE.Sphere(); // of what is shown: nothing is asked for what is behind the player
    this.shown = null; // from, to, from, to: the parts of idx now drawn
    this.show(null);
  }

  // seen: from Lists.of(). null: everything is. eye: where from; panes are drawn from the furthest to the nearest
  show(seen, eye = null) {
    const parts = [];
    box.makeEmpty();
    if (eye && this.runs[0]?.middle) this.runs.sort((a, b) => b.middle.distanceToSquared(eye) - a.middle.distanceToSquared(eye));
    for (const { id, when, from, to, room } of this.runs) {
      if ((seen && !seen[id]) || (when && !when(eye))) continue;
      box.union(room);
      if (parts.at(-1) === from) parts[parts.length - 1] = to; else parts.push(from, to);
    }
    if (parts.length === this.shown?.length && parts.every((v, i) => v === this.shown[i])) return;
    this.shown = parts;
    let n = 0;
    for (let i = 0; i < parts.length; i += 2) { this.index.array.set(this.idx.subarray(parts[i], parts[i + 1]), n); n += parts[i + 1] - parts[i]; }
    this.index.clearUpdateRanges();
    this.index.addUpdateRange(0, n);
    this.index.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n);
    box.getBoundingSphere(this.mesh.boundingSphere);
    this.mesh.layers.mask = n ? 1 : 0;
  }
}

// Objects drawn one by one, or all their copies at once: left out where they cannot be seen.
export class Pieces {
  constructor(sight) { this.sight = sight; this.list = []; }

  // hinge: what it turns around. userData.moves: how far it goes from where it is
  add(mesh, hinge = null) {
    const g = mesh.geometry, reach = mesh.userData.moves ?? 0;
    if (!g.boundingBox) g.computeBoundingBox();
    const boxes = (m) => {
      box.copy(g.boundingBox).applyMatrix4(m).expandByScalar(reach);
      if (hinge) { const { x, z } = hinge.position, r = Math.max(...[box.min, box.max].flatMap((p) => [Math.abs(p.x - x), Math.abs(p.z - z)])) * 1.5; box.min.x = x - r; box.max.x = x + r; box.min.z = z - r; box.max.z = z + r; }
      return this.sight.touched([box.min.x, -box.max.z, box.min.y], [box.max.x, -box.min.z, box.max.y]);
    };
    if (!mesh.isInstancedMesh) return this.list.push({ mesh, boxes: boxes(mesh.matrixWorld) });
    mesh.computeBoundingSphere();
    this.list.push({ mesh, copies: Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, matrix); return { matrix: matrix.clone(), boxes: boxes(matrix) }; }) });
  }

  show(row) {
    for (const { mesh, boxes, copies } of this.list) {
      if (!copies) { mesh.layers.mask = sees(row, boxes) ? 1 : 0; continue; }
      mesh.count = 0;
      for (const c of copies) if (sees(row, c.boxes)) mesh.setMatrixAt(mesh.count++, c.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.layers.mask = mesh.count ? 1 : 0;
    }
  }
}
