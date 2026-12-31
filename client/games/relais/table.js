// The table of the « Trophée Ricard » and its twelve glasses, there even when nobody plays. All drawn in code.
// Around the table: x along it, y up, z across it. Our team stands behind it (z < 0) and looks at the camera, the other one
// faces it with its back to the camera. Units are inches.
import * as THREE from '/vendor/three.module.js';
import { mergeGeometries } from '/vendor/jsm/utils/BufferGeometryUtils.js';
import { dressBody } from '../../render/evening.js';

// Where it stands on the map: the middle of the table on the floor, and how much it is turned. In the « coopé », on the free
// floor between the low seats and the bar, which is behind our team in the picture.
export const PLACE = { at: [-5842, 3265, 64], yaw: 180 };
// A point of the map, seen from the table: x along it, y across it, towards the camera.
export function besideTable([x, y]) {
  const a = PLACE.yaw * Math.PI / 180, dx = x - PLACE.at[0], dy = y - PLACE.at[1];
  return [dx * Math.cos(a) + dy * Math.sin(a), dx * Math.sin(a) - dy * Math.cos(a)];
}

export const TABLE = { long: 104, deep: 36, high: 29.4 };
export const SEATS = [-29, 0, 29];     // where the three of a team stand along the table, from the first to drink to the last
export const STAND = 26;               // and how far from its middle
export const GLASS = { high: 5.4, wide: 1.7, narrow: 1.35, thick: 0.45 }; // a large one: it must be seen on a phone
const SIDES = 12, COUNT = 12;

// The two glasses of each, in front of them: to the right (their right hand), towards the table. Full, then once empty.
export const FULL = [[5.5, -13.5], [-0.5, -13.5]], EMPTY = [[10.5, -17.5], [4.5, -18]];

const white = new THREE.Color(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Quaternion();

function canvas(w, h, draw) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const painted = (geo, color, uv = [0.02, 0.02]) => {
  const n = geo.attributes.position.count, c = white.set(color);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => uv).flat(), 2));
  return geo;
};

// Paper from a roll, taped on two folding tables: the folds, what was spilt on it, and the name in marker pen on the sides.
const PAPER = [1024, 512], DROP = 9;
function paper() {
  let seed = 5;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return canvas(...PAPER, (c, w, h) => {
    c.fillStyle = '#efece2'; c.fillRect(0, 0, w, h);
    const top = h * 0.72;
    for (let i = 0; i < 5; i++) { const x = (i + 0.5) * w / 5 + r() * 12; c.fillStyle = 'rgba(120,110,90,.16)'; c.fillRect(x, 0, 2, h); c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(x + 2, 0, 3, h); }
    c.fillStyle = 'rgba(120,110,90,.1)'; c.fillRect(0, top * 0.48, w, 3);
    for (let i = 0; i < 9; i++) { c.strokeStyle = `rgba(178,150,70,${0.12 + r() * 0.2})`; c.lineWidth = 1.5 + r() * 2; c.beginPath(); c.arc(r() * w, (0.2 + 0.6 * r()) * top, 13 + r() * 3, r() * 6, r() * 6 + 4 + r() * 2); c.stroke(); }
    for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(205,180,90,${0.1 + r() * 0.12})`; c.beginPath(); c.ellipse(r() * w, (0.15 + 0.7 * r()) * top, 10 + r() * 24, 7 + r() * 12, r() * 3, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(90,80,60,.14)'; c.fillRect(0, top, w, 5); // where it bends over the edge
    c.save();
    c.translate(w / 2, top + (h - top) * 0.6); c.rotate(-0.008);
    c.font = '700 78px "Marker Felt", "Comic Sans MS", "Segoe Print", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#20443a'; c.fillText('TROPHÉE RICARD', 0, 0, w * 0.86);
    c.restore();
  });
}

function furniture() {
  const { long, deep, high } = TABLE, w = long / 2, d = deep / 2, parts = [], edge = 1 - 0.72;
  for (const s of [-1, 1]) {
    parts.push(painted(new THREE.BoxGeometry(long / 2 - 0.6, 1.3, deep - 1).translate(s * long / 4, high - 0.75, 0), '#a98458'));
    for (const x of [4, w - 5]) for (const z of [-d + 4, d - 4]) parts.push(painted(new THREE.BoxGeometry(1.3, high - 1.4, 1.3).translate(s * x, (high - 1.4) / 2, z), '#55585c'));
    for (const x of [4, w - 5]) parts.push(painted(new THREE.BoxGeometry(1, 1, deep - 8).translate(s * x, 5, 0), '#55585c'));
  }
  const sheet = new THREE.PlaneGeometry(long + 1, deep + 1).rotateX(-Math.PI / 2).translate(0, high + 0.05, 0), uv = sheet.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, edge + uv.getY(i) * 0.72);
  parts.push(painted(sheet, '#ffffff', null));
  for (const s of [-1, 1]) {
    const side = new THREE.PlaneGeometry(long + 1, DROP).translate(0, high + 0.05 - DROP / 2, d + 0.5), at = side.attributes.uv;
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) * edge);
    parts.push(painted(s < 0 ? side.rotateY(Math.PI) : side, '#ffffff', null));
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

// Clear glass is seen by its rim, its foot and two streaks of light.
function cup() {
  const { high, wide, narrow, thick } = GLASS, pos = [], color = [];
  const at = (k, r, y) => { const a = (k / SIDES) * 2 * Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const quad = (k, a, b, light) => { // a, b: [radius, height]
    const [p, q1, r, s] = [at(k, ...a), at(k + 1, ...a), at(k + 1, ...b), at(k, ...b)];
    pos.push(...p, ...q1, ...r, ...p, ...r, ...s);
    for (const l of [light[0], light[0], light[1], light[0], light[1], light[1]]) color.push(1, 1, 1, l);
  };
  for (let k = 0; k < SIDES; k++) {
    const streak = k % 6 === 1 ? 0.5 : k % 6 === 2 ? 0.26 : 0.13;
    quad(k, [narrow, 0], [narrow + 0.04, thick], [0.62, 0.3]);
    quad(k, [narrow + 0.04, thick], [wide, high - 0.22], [streak, streak]);
    quad(k, [wide, high - 0.22], [wide + 0.04, high], [0.85, 0.95]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  return geo;
}

// Twelve glasses: `all[i]` says where each one is, how it is tilted and what is left in it. The first six are ours.
export class Glasses {
  constructor() {
    this.all = Array.from({ length: COUNT }, () => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion(), left: 1 }));
    this.cups = new THREE.InstancedMesh(cup(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }), COUNT);
    this.cups.frustumCulled = false;
    this.cups.renderOrder = 3;
    // what is in them: a ring at the bottom, another one at the surface, which stays level whatever the glass does
    const ring = SIDES + 1, geo = new THREE.BufferGeometry(), index = [], color = [], a = new THREE.Color('#e9d27c'), b = new THREE.Color('#f6ecc0');
    for (let g = 0; g < COUNT; g++) {
      const from = g * ring * 2;
      for (let k = 0; k < SIDES; k++) {
        const n = (k + 1) % SIDES;
        index.push(from + k, from + n, from + ring + n, from + k, from + ring + n, from + ring + k, from + ring + k, from + ring + n, from + 2 * ring - 1);
      }
      for (let k = 0; k < ring * 2; k++) color.push(...(k < ring ? a : b).toArray());
    }
    geo.setIndex(index);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * ring * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(COUNT * ring * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    this.drink = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }));
    this.drink.frustumCulled = false;
    this.root = new THREE.Group();
    this.root.add(this.drink, this.cups);
    dressBody(this.drink);
  }

  // All of them full, in front of whom they wait for. drinkers: who drinks each glass, as the server says it.
  lay(drinkers = [0, 1, 2, 2, 1, 0]) {
    this.all.forEach((g, i) => { g.at.copy(spot(i, FULL, drinkers)); g.turn.identity(); g.left = 1; });
    this.draw();
  }

  draw() {
    const { position: P, normal: N } = this.drink.geometry.attributes, ring = SIDES + 1, { high, thick, wide, narrow } = GLASS, room = high * 0.86 - thick;
    this.all.forEach((g, i) => {
      this.cups.setMatrixAt(i, m4.compose(g.at, g.turn, white1));
      up.set(0, 1, 0).applyQuaternion(q.copy(g.turn).invert()); // the vertical, as the glass sees it
      const from = i * ring * 2, level = thick + room * g.left, steep = Math.max(up.y, 0.2);
      const put = (n, x, y, z, nx, ny, nz) => {
        v.set(x, y, z).applyQuaternion(g.turn).add(g.at); P.setXYZ(n, v.x, v.y, v.z);
        v.set(nx, ny, nz).applyQuaternion(g.turn); N.setXYZ(n, v.x, v.y, v.z);
      };
      for (let k = 0; k < SIDES; k++) {
        const a = (k / SIDES) * 2 * Math.PI, sx = Math.sin(a), sz = Math.cos(a), low = narrow - 0.12;
        const y = g.left < 0.01 ? thick : Math.min(high - 0.1, Math.max(thick, level - (sx * up.x + sz * up.z) * wide / steep)), r = low + (wide - narrow) * (y / high);
        put(from + k, sx * low, thick * 0.9, sz * low, sx, 0, sz);
        put(from + ring + k, sx * r, y, sz * r, up.x, up.y, up.z);
      }
      put(from + ring - 1, 0, thick, 0, 0, -1, 0);
      put(from + 2 * ring - 1, 0, g.left < 0.01 ? thick : level, 0, up.x, up.y, up.z);
    });
    P.needsUpdate = N.needsUpdate = this.cups.instanceMatrix.needsUpdate = true;
  }

  dispose() { for (const m of [this.cups, this.drink]) { m.geometry.dispose(); m.material.dispose(); } this.cups.dispose(); }
}
const white1 = new THREE.Vector3(1, 1, 1);

// Where a glass is on the table: i from 0 to 5 for our team, from 6 to 11 for the other one. where: FULL or EMPTY.
export function spot(i, where, drinkers, out = new THREE.Vector3()) {
  const side = Math.floor(i / 6), glass = i % 6, seat = drinkers[glass], [x, z] = where[drinkers.indexOf(seat) === glass ? 0 : 1], s = side ? 1 : -1;
  return out.set(SEATS[seat] + s * x, TABLE.high + 0.1, s * (STAND + z)); // the right hand of ours is on the left of the picture
}

export class Table {
  constructor() {
    this.root = new THREE.Group();
    const [x, y, z] = PLACE.at;
    this.root.position.set(x, z, -y);
    this.root.rotation.y = PLACE.yaw * Math.PI / 180;
    const shade = canvas(128, 64, (c, w, h) => { c.filter = 'blur(7px)'; c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(16, 14, w - 32, h - 28); });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(TABLE.long * 1.2, TABLE.deep * 1.5).rotateX(-Math.PI / 2).translate(0, 0.6, 0), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.wood = new THREE.Mesh(furniture(), new THREE.MeshStandardMaterial({ map: paper(), vertexColors: true, roughness: 0.85 }));
    this.glasses = new Glasses();
    this.root.add(this.shadow, this.wood, this.glasses.root);
    this.pictures = [shade, this.wood.material.map];
    dressBody(this.wood);
    this.glasses.lay();
  }

  dispose() {
    this.root.removeFromParent();
    this.glasses.dispose();
    for (const m of [this.shadow, this.wood]) { m.geometry.dispose(); m.material.dispose(); }
    for (const t of this.pictures) t.dispose();
  }
}
