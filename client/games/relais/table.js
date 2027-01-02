// The table of the « Trophée Ricard » and its twelve glasses, there even when nobody plays, with what was left on it. All drawn
// in code.
// Around the table: x along it, y up, z across it. Our team stands behind it (z < 0) and looks at the camera, the other one
// faces it with its back to the camera. Units are inches.
import * as THREE from '/vendor/three.module.js';
import { mergeGeometries } from '/vendor/jsm/utils/BufferGeometryUtils.js';
import { dressBody } from '../../render/evening.js';
import { paper as sheet } from '../../render/memory.js';
import { PLACE } from './index.js';

export const TABLE = { long: 104, deep: 36, high: 29.4 };
export const SEATS = [-29, 0, 29];     // where the three of a team stand along the table, from the first to drink to the last
export const STAND = 26;               // and how far from its middle
export const GLASS = { high: 5.4, wide: 1.7, narrow: 1.35, thick: 0.45 }; // a large one: it must be seen on a phone
// What a glass holds lies level whatever the glass does. side, up: the vertical as the glass sees it, across and along it. What is
// under the height `to` of that vertical, slice by slice.
const SLICES = 14, { high: H, wide: R1, narrow: R0, thick: FOOT } = GLASS, wall = (y) => R0 + (R1 - R0) * (y / H);
function under(side, up, to) {
  let sum = 0;
  for (let i = 0; i < SLICES; i++) {
    const y = FOOT + (H - FOOT) * (i + 0.5) / SLICES, r = wall(y) - 0.06, d = side < 1e-4 ? (up * y < to ? r : -r) : (to - up * y) / side;
    sum += d <= -r ? 0 : d >= r ? Math.PI * r * r : r * r * (Math.PI - Math.acos(d / r)) + d * Math.sqrt(r * r - d * d);
  }
  return sum;
}
const ALL = under(0, 1, H * 0.86); // served
// How high the surface is along the vertical, with that share of a full glass in it.
function surface(side, up, left) {
  let low = -R1 * side + Math.min(0, up * H) - 0.1, top = R1 * side + Math.max(0, up * H) + 0.1;
  for (let i = 0; i < 16; i++) { const c = (low + top) / 2; if (under(side, up, c) < left * ALL) low = c; else top = c; }
  return (low + top) / 2;
}
// How far a glass is tilted (rad) for what is left in it to come to its edge, and no further.
const TILTS = Array.from({ length: 33 }, (_, i) => {
  let low = 0, top = 1.75;
  for (let n = 0; n < 14; n++) { const a = (low + top) / 2; if (under(Math.sin(a), Math.cos(a), Math.cos(a) * H - Math.sin(a) * R1) > i / 32 * ALL) low = a; else top = a; }
  return low;
});
export function tiltFor(left) { const k = Math.min(31.999, Math.max(0, left * 32)), i = Math.floor(k); return TILTS[i] + (TILTS[i + 1] - TILTS[i]) * (k - i); }

const SIDES = 24, COUNT = 12, SPARE = 4; // spare glasses: in the hands of those who watch with a drink

// The two glasses of each, in front of them: to the right (their right hand), towards the table. Full, then once empty.
export const FULL = [[5.5, -13], [0, -13]], EMPTY = [[9, -15.5], [3.5, -15.5]];

const white = new THREE.Color(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Quaternion();

function canvas(w, h, draw) {
  const c = sheet(w, h);
  draw(c, w, h);
  const t = new THREE.CanvasTexture(c.canvas);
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
    // the lamp above: the middle is the brightest, and the paper yellows a little towards the ends
    const lit = c.createRadialGradient(w / 2, top / 2, 40, w / 2, top / 2, w * 0.56);
    lit.addColorStop(0, 'rgba(255,252,240,.5)'); lit.addColorStop(0.55, 'rgba(255,252,240,0)'); lit.addColorStop(1, 'rgba(96,80,52,.2)');
    c.fillStyle = lit; c.fillRect(0, 0, w, top);
    // the score of the races before, in marker pen, and the tape that holds the paper at its corners
    c.save(); c.translate(w * 0.045, top * 0.62); c.rotate(-0.06); c.strokeStyle = '#20443a'; c.lineWidth = 3; c.lineCap = 'round';
    for (const [x, n] of [[0, 5], [46, 3]]) for (let i = 0; i < n; i++) { c.beginPath(); if (i === 4) { c.moveTo(x - 3, 24 + r() * 3); c.lineTo(x + 30, 4); } else { c.moveTo(x + i * 7 + r() * 2, 2 + r() * 3); c.lineTo(x + i * 7 + r() * 2, 26 + r() * 3); } c.stroke(); }
    c.restore();
    for (const [x, y, a] of [[0.012, 0.03, 0.7], [0.988, 0.04, -0.8], [0.01, 0.93, -0.75], [0.99, 0.95, 0.72]]) { c.save(); c.translate(x * w, y * top); c.rotate(a); c.fillStyle = 'rgba(196,170,110,.72)'; c.fillRect(-24, -8, 48, 16); c.restore(); }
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
  // what was left at the ends, out of reach of the glasses: a pile of clean cups, the cloth of the bar, the marker pen
  const top = high + 0.1;
  const plastic = (i) => new THREE.CylinderGeometry(1.75 + 0.02 * i, 1.32, 4.6, 10, 1, true);
  const inside = (geo) => { // the same seen from within, with its bottom
    const g = geo.toNonIndexed(), { position: at, normal } = g.attributes;
    for (let i = 0; i < at.count; i += 3) for (const a of [at, normal]) { const [x, y, z] = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)]; a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, x, y, z); }
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
    return mergeGeometries([g, new THREE.CircleGeometry(1.32, 10).rotateX(-Math.PI / 2).translate(0, -2.2, 0).toNonIndexed()]);
  };
  for (let i = 0; i < 5; i++) parts.push(painted(plastic(i).translate(46.2, top + 2.3 + i * 0.62, -3.4), i % 2 ? '#f1efe8' : '#fbfaf6'));
  parts.push(painted(inside(plastic(4)).translate(46.2, top + 2.3 + 4 * 0.62, -3.4), '#dedbd1'));
  for (const [g, c] of [[plastic(0), '#f4f2ec'], [inside(plastic(0)), '#dedbd1']]) parts.push(painted(g.rotateZ(1.52).rotateY(0.5).translate(44.5, top + 1.5, 4.8), c)); // one that fell over
  parts.push(painted(new THREE.BoxGeometry(8.4, 0.5, 5.6).rotateY(0.31).translate(-45.6, top + 0.25, 2.6), '#c9d3d6'), painted(new THREE.BoxGeometry(8.5, 0.52, 1.1).rotateY(0.31).translate(-45.6, top + 0.26, 2.6), '#9c3b35'));
  parts.push(painted(new THREE.CylinderGeometry(0.36, 0.36, 5.2, 6).rotateZ(Math.PI / 2).rotateY(-0.5).translate(-44.2, top + 0.36, -5.8), '#20443a'));
  return mergeGeometries(parts.map((g) => { const flat = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(flat.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) flat.deleteAttribute(k); return flat; }));
}

// A clear cup: its wall, its rim that catches the light, its thick foot. light: [what is white in it, how much of what is around it reflects]
const ROUND = 28;
function cup() {
  const { high, wide, narrow, thick } = GLASS, pos = [], normal = [], light = [], lean = (wide - narrow) / high, y1 = high - 0.2;
  const turn = (k) => { const a = (k / ROUND) * 2 * Math.PI; return [Math.sin(a), Math.cos(a)]; };
  const band = (k, a, b, [na, nb], [la, lb]) => { // a, b: [radius, height]; n: [out, up]
    const put = ([r, y], [o, u], [white, shine], [x, z]) => { const l = Math.hypot(o, u); pos.push(x * r, y, z * r); normal.push(x * o / l, u / l, z * o / l); light.push(white, shine); };
    const p = turn(k), q = turn(k + 1);
    put(a, na, la, p); put(a, na, la, q); put(b, nb, lb, q); put(a, na, la, p); put(b, nb, lb, q); put(b, nb, lb, p);
  };
  const side = [1, -lean], flat = [side, side], rim = wide + 0.07;
  for (let k = 0; k < ROUND; k++) {
    band(k, [narrow - 0.05, 0], [narrow, 0.1], [[0.5, -1], side], [[0.55, 1], [0.4, 1]]);
    band(k, [narrow, 0.1], [narrow + 0.03, thick], flat, [[0.4, 1], [0.16, 1]]);
    band(k, [narrow + 0.03, thick], [narrow + 0.06, thick + 0.18], flat, [[0.34, 1], [0.04, 1]]);
    band(k, [narrow + 0.06, thick + 0.18], [wide - 0.02, y1], flat, [[0.04, 1], [0.05, 1]]);
    band(k, [wide - 0.02, y1], [rim, y1 + 0.07], [side, [1, -0.6]], [[0.3, 1], [0.6, 1]]); // the rolled edge
    band(k, [rim, y1 + 0.07], [rim - 0.03, high - 0.02], [[1, 0], [0.7, 1]], [[0.5, 1], [0.72, 1]]);
    band(k, [rim - 0.03, high - 0.02], [wide - 0.1, high - 0.04], [[0.3, 1], [-0.7, 1]], [[0.8, 1], [0.6, 1]]);
    band(k, [narrow - 0.05, thick * 0.6], [0, thick * 0.6], [[0, 1], [0, 1]], [[0.3, 0.6], [0.16, 0.6]]); // the foot, seen from above
  }
  const geo = new THREE.BufferGeometry();
  for (const [name, all, n] of [['position', pos, 3], ['normal', normal, 3], ['light', light, 2]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(all, n));
  return geo;
}

// Clear plastic shows by what it reflects, and the more so the more one looks along it. What is around is made up: the lamps of the
// ceiling, a window on one side, the bulbs of the bar on the other.
function clear(settings = {}) {
  const m = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, ...settings });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 light; varying vec2 vLight; varying vec3 vFacing, vSeen;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vLight = light;
        mat4 stands = modelMatrix * instanceMatrix;
        vFacing = mat3(stands) * normal; vSeen = (stands * vec4(transformed, 1.0)).xyz - cameraPosition;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vLight; varying vec3 vFacing, vSeen;
        vec3 around(vec3 d) {
          float ring = atan(d.x, d.z), up = smoothstep(0.35, 0.95, d.y);
          float lamp = up * smoothstep(0.1, 0.5, sin(d.x * 9.0) * sin(d.z * 7.0 + 1.0));
          float window = smoothstep(0.22, 0.1, abs(ring - 1.1)) * smoothstep(-0.5, -0.2, d.y) * (1.0 - smoothstep(0.3, 0.6, d.y));
          float bulbs = smoothstep(0.09, 0.02, abs(ring + 1.9)) * smoothstep(-0.7, -0.3, d.y);
          return vec3(0.32, 0.29, 0.3) + lamp * vec3(2.6, 2.4, 2.1) + window * vec3(1.9, 1.9, 2.0) + bulbs * vec3(2.2, 1.7, 1.1);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 n = normalize(vFacing), to = normalize(vSeen);
        float across = abs(dot(n, to)), edge = pow(1.0 - across, 3.0), back = 0.05 + 0.75 * edge;
        vec3 seen = around(reflect(to, n)) * back * vLight.y;
        float veil = vLight.x + 0.22 * edge;
        float a = clamp(veil + max(seen.r, seen.b) * 0.9, 0.0, 0.96);
        diffuseColor = vec4((vec3(0.96, 0.98, 1.0) * veil + seen) / max(a, 0.02), a);`);
  };
  m.customProgramCacheKey = () => 'relais-cup';
  return m;
}

// What the glasses leave on the paper, in one picture: the soft shadow under each, the wet ring where a full one stood, the
// drops around one that was slammed. Three squares side by side.
const DROPS = 4, MARKS = COUNT * (2 + DROPS);
function stains() {
  return canvas(192, 64, (c) => {
    const shade = c.createRadialGradient(32, 32, 4, 32, 32, 30);
    shade.addColorStop(0, 'rgba(40,32,20,.5)'); shade.addColorStop(0.5, 'rgba(40,32,20,.26)'); shade.addColorStop(1, 'rgba(40,32,20,0)');
    c.fillStyle = shade; c.fillRect(0, 0, 64, 64);
    c.strokeStyle = 'rgba(150,128,70,.34)'; c.lineWidth = 5; c.beginPath(); c.arc(96, 32, 21, 0, 7); c.stroke();
    c.strokeStyle = 'rgba(120,100,50,.3)'; c.lineWidth = 1.5; c.beginPath(); c.arc(96, 32, 23.5, 0.4, 5.2); c.stroke();
    c.fillStyle = 'rgba(176,150,78,.4)';
    for (const [x, y, r] of [[160, 32, 12], [146, 20, 4], [174, 44, 5], [171, 18, 3]]) { c.beginPath(); c.ellipse(x, y, r, r * 0.8, 0.5, 0, 7); c.fill(); }
  });
}

// Twelve glasses on the table, and a few spare ones: `all[i]` says where each one is, how it is tilted and what is left in it.
// The first six are ours.
export class Glasses {
  constructor() {
    const count = COUNT + SPARE;
    this.all = Array.from({ length: count }, (_, i) => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion(), left: 1, shown: i < COUNT }));
    this.cups = new THREE.InstancedMesh(cup(), clear(), count);
    this.cups.renderOrder = 3;
    // then how far they are, without a colour: the room behind them gets dark with the distance (evening.js), and they do not
    this.near = new THREE.InstancedMesh(this.cups.geometry, clear({ colorWrite: false, depthWrite: true, forceSinglePass: true }), count);
    this.near.instanceMatrix = this.cups.instanceMatrix;
    this.near.renderOrder = 4;
    this.cups.frustumCulled = this.near.frustumCulled = false;
    // what is in them: a ring at the bottom, another one at the surface, which stays level whatever the glass does
    const ring = SIDES + 1, geo = new THREE.BufferGeometry(), index = [], color = [], a = new THREE.Color('#e3c96c'), b = new THREE.Color('#f7eec6');
    for (let g = 0; g < count; g++) {
      const from = g * ring * 2;
      for (let k = 0; k < SIDES; k++) {
        const n = (k + 1) % SIDES;
        index.push(from + k, from + n, from + ring + n, from + k, from + ring + n, from + ring + k, from + ring + k, from + ring + n, from + 2 * ring - 1, from + n, from + k, from + ring - 1);
      }
      for (let k = 0; k < ring * 2; k++) color.push(...(k < ring ? a : b).toArray());
    }
    geo.setIndex(index);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * ring * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * ring * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    this.drink = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }));
    this.drink.frustumCulled = false;
    // the marks on the paper: squares laid flat, moved at each picture
    const flat = new THREE.BufferGeometry(), uv = new Float32Array(MARKS * 8), corners = [];
    for (let m = 0; m < MARKS; m++) {
      const kind = m < COUNT ? 0 : m < COUNT * 2 ? 1 : 2, u = kind / 3;
      uv.set([u, 0, u + 1 / 3, 0, u + 1 / 3, 1, u, 1], m * 8);
      corners.push(m * 4, m * 4 + 2, m * 4 + 1, m * 4, m * 4 + 3, m * 4 + 2);
    }
    flat.setIndex(corners);
    flat.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3).setUsage(THREE.DynamicDrawUsage));
    flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.picture = stains();
    this.marks = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: this.picture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 2;
    this.homes = Array.from({ length: COUNT }, () => [new THREE.Vector3(), new THREE.Vector3()]); // where each stands full, then empty
    this.root = new THREE.Group();
    this.root.add(this.marks, this.drink, this.cups, this.near);
    dressBody(this.drink);
  }

  // All of them full, in front of whom they wait for. drinkers: who drinks each glass, as the server says it.
  lay(drinkers = [0, 1, 2, 2, 1, 0]) {
    this.all.forEach((g, i) => {
      if (i >= COUNT) { g.shown = false; return; }
      g.at.copy(spot(i, FULL, drinkers, this.homes[i][0])); g.turn.identity(); g.left = 1;
      spot(i, EMPTY, drinkers, this.homes[i][1]);
    });
    this.draw();
  }

  // One of the spare glasses, for somebody who watches: theirs to place at each picture. Null when there is none left.
  spare(n) { return this.all[COUNT + n] ?? null; }

  draw() {
    const { position: P, normal: N } = this.drink.geometry.attributes, ring = SIDES + 1;
    this.all.forEach((g, i) => {
      this.cups.setMatrixAt(i, m4.compose(g.at, g.turn, g.shown ? white1 : none));
      up.set(0, 1, 0).applyQuaternion(q.copy(g.turn).invert()); // the vertical, as the glass sees it
      const from = i * ring * 2, dry = g.left < 0.01 || !g.shown, side = Math.hypot(up.x, up.z), gx = side > 1e-4 ? up.x / side : 0, gz = side > 1e-4 ? up.z / side : 0;
      const to = dry ? 0 : surface(side, up.y, g.left), middle = [0, 0, 0, 0, 0, 0];
      const put = (n, x, y, z, nx, ny, nz) => {
        v.set(x, y, z).applyQuaternion(g.turn).add(g.at); P.setXYZ(n, v.x, v.y, v.z);
        v.set(nx, ny, nz).applyQuaternion(g.turn); N.setXYZ(n, v.x, v.y, v.z);
      };
      for (let k = 0; k < SIDES; k++) {
        const a = (k / SIDES) * 2 * Math.PI, sx = Math.sin(a), sz = Math.cos(a), r0 = R0 - 0.1;
        let x = sx * r0, z = sz * r0, tx = x, ty = FOOT, tz = z;
        const above = x * up.x + z * up.z + FOOT * up.y - to; // how far the foot of this side is out of it
        if (dry) x = z = tx = tz = 0;
        else if (above > 0 && side > 1e-4) { // dry on this side: the surface ends on the bottom, straight across it
          x -= gx * above / side; z -= gz * above / side;
          const far = Math.max(1, Math.hypot(x, z) / r0);
          tx = x /= far; tz = z /= far;
        } else {
          const across = sx * up.x + sz * up.z;
          ty = Math.min(H - 0.06, Math.max(FOOT, (to - across * r0) / Math.max(0.02, up.y + across * (R1 - R0) / H)));
          if (up.y + across * (R1 - R0) / H <= 0.02) ty = H - 0.06; // upside down: wet up to the edge
          tx = sx * (wall(ty) - 0.1); tz = sz * (wall(ty) - 0.1);
        }
        put(from + k, x, FOOT, z, sx, 0, sz);
        put(from + ring + k, tx, ty, tz, up.x, up.y, up.z);
        [x, FOOT, z, tx, ty, tz].forEach((c, n) => { middle[n] += c / SIDES; });
      }
      put(from + ring - 1, middle[0], middle[1], middle[2], 0, -1, 0);
      put(from + 2 * ring - 1, middle[3], middle[4], middle[5], up.x, up.y, up.z);
    });
    this.stain();
    P.needsUpdate = N.needsUpdate = this.cups.instanceMatrix.needsUpdate = true;
  }

  // The shadow follows the glass and fades as it leaves the table; the ring shows once the full glass is gone; the drops are
  // around an empty one that is back on the table.
  stain() {
    const P = this.marks.geometry.attributes.position, y = TABLE.high + 0.12;
    const square = (m, x, z, half, turn = 0) => {
      const c = Math.cos(turn) * half, s = Math.sin(turn) * half;
      P.setXYZ(m * 4, x - c + s, y, z + s + c); P.setXYZ(m * 4 + 1, x + c + s, y, z - s + c); P.setXYZ(m * 4 + 2, x + c - s, y, z - s - c); P.setXYZ(m * 4 + 3, x - c - s, y, z + s - c);
    };
    for (let i = 0; i < COUNT; i++) {
      const g = this.all[i], [full, empty] = this.homes[i], lifted = g.at.y - TABLE.high - 0.1, away = Math.hypot(g.at.x - full.x, g.at.z - full.z) + Math.max(0, lifted);
      const back = g.left < 0.01 && Math.hypot(g.at.x - empty.x, g.at.z - empty.z) + Math.max(0, lifted) < 0.8;
      square(i, g.at.x + 0.5, g.at.z + 0.35, 3.3 * Math.max(0, 1 - lifted / 7));
      square(COUNT + i, full.x, full.z, away > 1.2 ? 2.25 : 0, i * 1.9);
      for (let d = 0; d < DROPS; d++) {
        const a = i * 2.4 + d * 1.9, far = 3.1 + ((i * 7 + d * 5) % 4) * 0.55;
        square(COUNT * 2 + i * DROPS + d, empty.x + Math.cos(a) * far, empty.z + Math.sin(a) * far, back ? 0.9 + ((i + d) % 3) * 0.25 : 0, a);
      }
    }
    P.needsUpdate = true;
  }

  dispose() { for (const m of [this.cups, this.near, this.drink, this.marks]) { m.geometry.dispose(); m.material.dispose(); } this.picture.dispose(); this.cups.dispose(); this.near.dispose(); }
}
const none = new THREE.Vector3(0, 0, 0);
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
