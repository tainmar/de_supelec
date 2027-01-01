// Moving parts only. The timber door leaf is the actual func_door mesh.
// The cups and machines are batched with the rest of the counter.
import * as THREE from '/vendor/three.module.js';
import { paper } from './memory.js';
import { POUR_MS } from '/shared/cafeteria.js';

function material(color) { return new THREE.MeshBasicMaterial({ color }); }

function mesh(parent, geometry, mat, x, y, z) {
  const part = new THREE.Mesh(geometry, mat);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function canvasMap(w, h, draw) {
  const c = paper(w, h);
  draw(c);
  const texture = new THREE.CanvasTexture(c.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function fittings(frame, leaf, door) {
  const [x, y, z] = door.mins, [X, Y, Z] = door.maxs, mid = -(y + Y) / 2;
  const steel = material(0xa6a6a0), edge = material(0x454339), dark = material(0x212327);
  const sign = new THREE.MeshBasicMaterial({ map: canvasMap(512, 112, c => {
    c.fillStyle = '#172745'; c.fillRect(0, 0, 512, 112);
    c.strokeStyle = '#b3bace'; c.lineWidth = 3; c.strokeRect(5, 5, 502, 102);
    c.font = 'bold 61px Arial'; c.fillStyle = '#fff9e6'; c.textAlign = 'center';
    c.fillText('PERSONNEL', 256, 78);
  }) });
  for (const side of [-1, 1]) {
    const jamb = side > 0 ? X + 6 : x - 6, face = side > 0 ? X : x;
    for (const d of [-y + 0.8, -Y - 0.8]) {
      mesh(frame, new THREE.BoxGeometry(1.7, Z - z, 3.2), edge, jamb, (Z + z) / 2, d);
    }
    mesh(frame, new THREE.BoxGeometry(2.4, 3.2, Y - y + 5), steel, jamb, Z + 1, mid);
    mesh(leaf, new THREE.PlaneGeometry(24, 5.25), sign, face + side * 0.08, z + 64, mid).rotation.y = side * Math.PI / 2;
    mesh(leaf, new THREE.BoxGeometry(0.35, 9, Y - y - 2), steel, face, z + 5.5, mid);
    mesh(leaf, new THREE.BoxGeometry(0.5, 16, 3.8), dark, face, z + 43, -Y + 6);
    for (const h of [37, 49]) mesh(leaf, new THREE.BoxGeometry(2, 0.8, 1), steel, face + side, z + h, -Y + 6);
    mesh(leaf, new THREE.BoxGeometry(1, 13, 1), steel, face + side * 2, z + 43, -Y + 6);
  }
}

// A short falling stream, rising crema and a few soft puffs above each cup.
// No particle allocation during play. Three coordinates are X, height, -Y.
function pour(parent, x, y, bottom, top, spout, haze) {
  const group = new THREE.Group();
  parent.add(group);
  group.position.set(x, bottom, y);
  group.visible = false;
  const stream = mesh(group, new THREE.CylinderGeometry(0.28, 0.18, 1, 10), material(0x6a2e0c), 0, 0, 0);
  mesh(stream, new THREE.CylinderGeometry(0.068, 0.045, 1, 6), material(0xda8532), 0.09, 0, -0.19);
  const surface = mesh(group, new THREE.CylinderGeometry(1, 1, 0.07, 20), material(0x512709), 0, 0, 0);
  const crema = mesh(group, new THREE.RingGeometry(0.68, 1, 22), material(0xc78236), 0, 0, 0);
  crema.rotation.x = -Math.PI / 2;
  const steam = Array.from({ length: 4 }, () => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze, transparent: true, depthWrite: false }));
    group.add(puff);
    return puff;
  });
  return (age) => {
    group.visible = age >= 0;
    if (!group.visible) return;
    const t = age / POUR_MS, filled = Math.min(1, Math.max(0, (t - 0.1) / 0.76));
    const level = filled * (top - bottom), radius = 1.31 + filled * 0.25;
    surface.scale.set(radius, 1, radius);
    surface.position.y = level;
    crema.position.y = level + 0.05;
    crema.scale.setScalar(radius);
    const length = spout - bottom - level;
    const start = Math.max(0, (t - 0.85) * 11), end = Math.min(1, Math.max(0, (t - 0.04) * 13));
    stream.visible = end > start;
    if (stream.visible) {
      const w = 1 + 0.1 * Math.sin(age * 0.039);
      stream.scale.set(w, (end - start) * length, w);
      stream.position.y = spout - bottom - (start + end) * 0.5 * length;
    }
    for (let i = 0; i < steam.length; i++) {
      const p = steam[i], u = (age / 1270 + i / steam.length) % 1;
      p.visible = t < 1.65;
      p.position.set(Math.sin(5 * u + i) * (u + 0.35), level + 1 + 7 * u, -0.8 - u * 2);
      p.scale.set(1 + 4 * u, 2.4 + 3 * u, 1);
      p.material.opacity = 0.28 * Math.sin(Math.PI * u) * Math.max(0, Math.min(1, t * 5, (1.65 - t) * 2));
    }
  };
}

export class CafeView {
  constructor(scene, leaf, door, entities) {
    this.leaf = leaf;
    const frame = new THREE.Group();
    scene.add(frame);
    fittings(frame, leaf, door);
    const haze = canvasMap(64, 64, c => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, '#fff'); g.addColorStop(1, '#fff0');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    });
    this.machines = [];
    for (const e of entities) {
      if (e.kind !== 'coffeeBar') continue;
      const [x, y, z] = e.origin.split(' ').map(Number);
      const group = new THREE.Group(), filter = e.look === 'filter';
      group.position.set(x, z, -y);
      scene.add(group);
      const cups = filter ? [pour(group, 14, 5.4, 2.88, 4.28, 7.93, haze)]
        : [8.5, 20.5].map(dx => pour(group, dx, 11, 4.91, 5.92, 10.02, haze));
      const lights = filter ? [] : [8.5, 20.5].map(dx =>
        mesh(group, new THREE.BoxGeometry(1.21, 1.64, 0.1), material(0xffb636), dx, 20.3, 5.79));
      this.machines.push({ id: filter ? 'filter' : 'espresso', group, cups, lights });
    }
  }

  update(camera, cafe, now) {
    this.leaf.position.z = -cafe.door.origin[1];
    for (const { id, group, cups, lights } of this.machines) {
      const age = now - cafe.state[id];
      group.visible = age >= 0 && camera.position.distanceToSquared(group.position) < 450 * 450;
      if (!group.visible) continue;
      for (const animate of cups) animate(age);
      for (const lamp of lights) lamp.visible = age < POUR_MS;
    }
  }
}
