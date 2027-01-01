// Small objects carried by people. In the space of the body, y up, -z forward.
import * as THREE from '/vendor/three.module.js';
import { mergeGeometries } from '/vendor/jsm/utils/BufferGeometryUtils.js';

// Seen from afar, the same shapes with fewer sides.
let afar = false;
const sides = (near, far) => (afar ? far : near);

// One draw per moving part, including the trim and rivets.
function model(build, metal = false) {
  const parts = [];
  function add(shape, color) {
    const rgb = new THREE.Color(color), count = shape.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const shade = shape.userData.shade?.[i] ?? 1;
      colors[i * 3] = rgb.r * shade;
      colors[i * 3 + 1] = rgb.g * shade;
      colors[i * 3 + 2] = rgb.b * shade;
    }
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(shape);
  }
  build(add);
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: metal ? 0.32 : 0.78, metalness: metal ? 0.34 : 0 }));
}

const silver = 0xe7ebef, brass = 0xf6c161;

function keys(add) {
  add(new THREE.TorusGeometry(1.35, 0.14, 6, 24).translate(0, -1.35, 0), silver);
  for (let i = -2; i <= 2; i++) {
    const color = i % 2 ? silver : brass;
    const hang = (shape) => shape.rotateZ(i * 0.21).translate(i * 0.43, -2.55 + i * i * 0.08, i * 0.13);
    add(hang(new THREE.TorusGeometry(0.52, 0.18, 5, 12).translate(0, -0.5, 0)), color);
    const bar = (x, y, w, h, c) => add(hang(new THREE.BoxGeometry(w, h, 0.22).translate(x, y, 0)), c);
    bar(0, -2.1, 0.35, 2.4, color);
    bar(0.24, -2.6, 0.43, 0.26, color);
    bar(0.24, -3.1, 0.6, 0.34, color);
    if (i === 1) bar(0, -1.15, 0.68, 0.55, 0xe43322);
  }
}

function pint() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 160;
  const c = canvas.getContext('2d'), amber = c.createLinearGradient(0, 0, 0, 160);
  for (const [at, color] of [[0, '#fffefa'], [0.14, '#ffeec5'], [0.15, '#efa31c'], [0.63, '#b64906'], [0.91, '#ffb326'], [0.92, '#957651'], [1, '#e6f4f4']]) amber.addColorStop(at, color);
  c.fillStyle = amber; c.fillRect(0, 0, 256, 160);
  c.fillStyle = '#fff7';
  for (const x of [70, 76, 171, 211]) c.fillRect(x, 3, x === 76 ? 7 : 2, 148);
  for (let i = 0; i < 80; i++) c.fillRect(i * 43 % 256, 24 + i * 31 % 117, 1.6, 2);
  c.translate(128, 62); c.rotate(-0.15);
  c.fillStyle = '#fff7df'; c.fillRect(-42, -17, 84, 34);
  c.fillStyle = '#bb102b'; c.fillRect(-40, -15, 80, 30);
  c.fillStyle = '#fff'; c.font = 'bold 19px serif'; c.textAlign = 'center';
  c.fillText('Kronenbourg', 0, 6, 74);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.94, 1.37, 7.3, 24, 1, true), new THREE.MeshStandardMaterial({ map, roughness: 0.21 }));
  const foam = new THREE.Mesh(new THREE.CylinderGeometry(1.86, 1.88, 0.26, 24), new THREE.MeshStandardMaterial({ color: '#fff7df' }));
  foam.position.y = 3.58;
  glass.add(foam);
  return glass;
}

// Rings of a garment from the hem upwards: height, half-width, depth, centre.
// A partial turn leaves the front open for the cape.
const circle = Math.PI * 2;
function cloth(rows, folds = 0, arc = Math.PI) {
  const count = folds ? sides(60, 24) : sides(24, 9);
  const g = new THREE.CylinderGeometry(1, 1, 1, count, rows.length - 1, true, -arc, arc * 2);
  const p = g.attributes.position;
  g.userData.shade = [];
  for (let i = 0; i < p.count; i++) {
    const k = Math.floor(i / (count + 1)), a = arc * (2 * (i % (count + 1)) / count - 1);
    const [y, w, d, z = 0] = rows[rows.length - k - 1];
    const pleat = 1 + folds * (0.25 + 0.75 * k / (rows.length - 1)) * Math.cos(a * 12);
    g.userData.shade.push(0.95 - k / rows.length * 0.19 + (folds ? 0.18 * Math.cos(a * 12) : 0.14 * Math.cos(2 * a)));
    p.setXYZ(i, w * Math.sin(a) * pleat, y, z + d * Math.cos(a) * pleat);
  }
  g.computeVertexNormals();
  return g;
}

const bead = (w, h, d, round = 10) => new THREE.SphereGeometry(1, sides(round, 5), sides(Math.ceil(round * 0.65), 3)).scale(w, h, d);
const cord = (points, width, long = points.length * 2) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), sides(long, Math.min(long, 4)), width, sides(5, 3));
const bronze = 0xbe894b, pine = 0x185439, enamel = 0x2d7647, teal = 0x009d9b, ivory = 0xfff8eb;

// The collars close around the neck, whose skin goes no further down: one would see through the body.
// The breastplate, its raised trim, leather straps and two sliding shoulder plates.
function armour(add) {
  add(cloth([[34, 8.3, 6.9], [37, 8, 6.8], [45, 7.4, 6.2], [51, 8.6, 6.7], [55, 8.5, 6], [58, 6.4, 4.8], [59, 3.8, 3.9]]), enamel);
  add(cloth([[36, 8.25, 6.98], [39, 8.1, 6.9]]), 0x512d1c);
  add(new THREE.BoxGeometry(3, 1.8, 0.6).translate(0, 37.5, -6.97), bronze);
  add(cloth([[57, 8.1, 5.7], [59.3, 5, 4.1], [60, 3.7, 3.6], [61.3, 2.9, 2.8], [61.4, 0.8, 0.8]]), pine);
  add(cloth([[59, 5.3, 4.3], [59.4, 5.05, 4.16]]), bronze);
  for (const s of [-1, 1]) {
    const profile = [[53.5, 4.35, 4.8], [56, 4.2, 4.7], [58.8, 2.8, 3.4], [59.7, 0.1, 0.1]];
    add(cloth(profile).translate(s * 8, 0, 0.4), pine);
    add(cloth([[53.25, 4.42, 4.88], [53.7, 4.42, 4.88]]).translate(s * 8, 0, 0.4), bronze);
    add(bead(0.45, 0.45, 0.38).translate(s * 8, 54.4, -4.4), silver);
    add(cord([[0, 54, -6.4], [s * 2.5, 56, -5.7], [s * 5, 58.2, -3.2]], 0.19), bronze);
    add(cord([[0, 47.8, -6.6], [s * 3, 51, -6.4], [s * 3.8, 54, -5.9], [0, 52.3, -6.8]], 0.13), brass);
  }
  add(bead(0.7, 1, 0.32).translate(0, 51.5, -6.78), brass);
}

function cape(add) {
  const rows = [[12, 16, 11, 6], [30, 13, 9, 4], [45, 11, 7, 2.4], [56, 9, 6, 1.6], [58.5, 7, 4.5, 1]];
  add(cloth(rows, 0.105, 1.34), ivory);
  add(cloth(rows, 0.105, -1.34), 0xd4d8d1); // lining seen from the front
}

function skirt(add) {
  add(cloth([[1.3, 14.2, 13, 1], [11, 12, 11, 1], [25, 9.3, 8.8, 1], [36, 7.9, 6.7, 1], [42.6, 6.3, 5.85, 1]], 0.065), teal);
  add(cloth([[1.25, 14.3, 13.1, 1], [1.94, 14.15, 13, 1]], 0.065), silver);
}

function bodice(add) {
  add(cloth([[38, 7.2, 6.4, 1], [45, 6.6, 5.9, 0.8], [50, 7.15, 6, 0.95], [53, 7.4, 5.7, 1.4], [56, 5.1, 4.1, 1.7], [57.3, 3, 3, 2], [57.6, 0.8, 0.8, 2]]), teal);
  add(cloth([[39, 8.15, 7.14, 1], [40.3, 7.93, 7, 1], [42.6, 7.28, 6.45, 1]]), 0x036868);
  for (const s of [-1, 1]) {
    add(cord([[0, 40, -6.2], [s * 4.4, 41.8, -4.6], [s * 7.65, 42, 1]], 0.14), silver);
    add(cord([[0, 51, -5.16], [s * 3.5, 53.8, -3.6], [s * 5.1, 55.8, -0.5]], 0.12), silver);
  }
  add(bead(0.6, 0.88, 0.33).translate(0, 51, -5.15), silver);
}

// Short curls that follow the head, each a little away from the next, down to the hairline: the forehead, the ears, the nape.
function crop(add) {
  const hair = [0x4c3128, 0x3e2a24, 0x56372b], count = sides(190, 64), size = sides(0.92, 1.45);
  for (let i = 0; i < count; i++) {
    const stray = Math.sin(i * 12.9898) * 43758.5453 % 1, up = Math.min(1, 1 - (2 * i + 1) / count + stray * 0.07), a = i * 2.39996 + stray * 0.3, flat = Math.sqrt(1 - up * up);
    const x = Math.sin(a) * flat, z = Math.cos(a) * flat; // z: 1 at the nape, -1 at the forehead
    if (up < (z < -0.45 ? 0.44 : z < 0.2 ? -0.06 : -0.72)) continue;
    const s = size * (0.94 + 0.2 * stray);
    add(bead(s, s * 0.84, s, 7).rotateY(a).translate(x * 3.36, 67.1 + up * 3.65, -1.1 + z * 3.72), hair[i % 3]);
  }
}

function waves(add) {
  const y = 64.4, z = 1.5, hair = [0x66392b, 0x7a4531, 0x522f26], locks = sides(27, 13);
  // Keep the fringe above the eyes, with longer waves down the sides.
  add(bead(4.06, 4.52, 4.15).translate(0, y + 0.6, z + 1.18), hair[0]);
  for (let i = 0; i < locks; i++) {
    const a = i * circle / locks;
    const fall = Math.max(0, Math.min(1, (Math.cos(a) + 0.64) * 2.45));
    const len = 12.35 * fall + 1.35 * (1 - fall) + 0.35 * Math.sin(i * 3);
    const lock = [];
    for (let k = 0; k <= 9; k++) {
      const t = k / 9, angle = a + 0.1 * Math.sin(k * 1.55 + i * 0.67) * fall + 0.16 * (1 - t);
      const r = 1.26 + Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * (2.36 + fall * t * 0.46);
      lock.push([Math.sin(angle) * r, y + 4.1 - len * t + Math.sin(a) * 0.26, z + Math.cos(angle) * (r + 0.41) + 0.45]);
    }
    add(cord(lock, sides(0.7, 1.15), 12), hair[i % 3]);
    add(bead(sides(0.69, 1.1), 0.56, sides(0.72, 1.1), 7).translate(...lock.at(-1)), hair[i % 3]);
  }
  for (const s of [-1, 1]) {
    add(cord([[0, 67, -3.35], [s * 2.9, 66.5, -2.54], [s * 4.38, 65.7, 0.84]], 0.19), silver);
    add(cord([[0, 68.9, -2.79], [s * 1.28, 67.1, -3.25], [s * 2.92, 68, -2.35], [s * 3.45, 66.47, -1.9]], 0.15), ivory);
  }
  add(bead(0.4, 0.67, 0.28).translate(0, 67.26, -3.42), teal);
}

function bouquet(add) {
  add(new THREE.CylinderGeometry(0.65, 0.5, 7, 8), 0x52753d);
  add(new THREE.CylinderGeometry(0.72, 0.72, 1, 8).translate(0, 1.8, 0), ivory);
  for (let i = 0; i < 9; i++) {
    const a = i * circle / 9;
    add(bead(0.72, 2, 0.6).rotateZ(-0.88).translate(2.6, 4.2, 0).rotateY(a), 0x52753d);
    add(bead(1.14, 1.18, 1.14).translate(2.4, 5.9 + (i % 2) * 0.55, 0).rotateY(a), i % 2 ? ivory : 0xfff1c8);
  }
  add(bead(1.76, 1.75, 1.76).translate(0, 6.7, 0), ivory);
}

const models = new Map();
function piece(key, build, metal = false) {
  if (!models.has(key)) models.set(key, model(build, metal));
  return models.get(key).clone();
}

export function accessory(item) {
  if (item !== 'pint') return piece(item, item === 'keys' ? keys : bouquet, item === 'keys');
  if (!models.has(item)) models.set(item, pint());
  return models.get(item).clone();
}

// Hide the clothes that a costume covers: they would come through it as soon as an arm bends. What stays is the head, the hands,
// and what shows below. Only the index changes, leaving the shared student mesh and the animation weights intact.
const under = new WeakMap();
// In the picture of the clothes, the head is in the top right corner. Positions are in centimetres.
const SHOWS = {
  // without the ponytail. The skin of the hands is at the top left and beside the head, apart from the sleeves of the hoodie
  gown: (y, z, u, v) => (u >= 2 / 3 && v < 0.5 && z > -14 && y > 143) || (v < 0.27 && (u < 0.2 || u > 0.48)) || y < 10,
  knight: (y, z, u, v, bone) => (u >= 2 / 3 && v < 0.5) || /Hand|Finger/.test(bone) || y < 90, // the jeans
};
function shown({ position, uv, skinIndex, skinWeight }, bones, name) {
  const keep = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    let most = 0;
    for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, most)) most = k;
    keep[i] = SHOWS[name](position.getY(i), position.getZ(i), uv.getX(i), uv.getY(i), bones[skinIndex.getComponent(i, most)].name) ? 1 : 0;
  }
  return keep;
}
function tailor(levels, bones, name) {
  if (!under.has(levels)) {
    const keep = shown(levels[0].attributes, bones, name); // the same for all: they share their vertices
    under.set(levels, levels.map((g) => {
      const visible = [], index = g.index.array;
      for (let i = 0; i < index.length; i += 3) {
        if (keep[index[i]] || keep[index[i + 1]] || keep[index[i + 2]]) visible.push(index[i], index[i + 1], index[i + 2]);
      }
      const cut = new THREE.BufferGeometry();
      cut.attributes = g.attributes;
      return cut.setIndex(visible);
    }));
  }
  return under.get(levels);
}

const MADE_FOR = { knight: 'etudiant1', gown: 'etudiante' };

// [bone, name of the piece, how it is built, metal] of each piece of a costume
function patterns(name) {
  const knight = name === 'knight';
  const all = knight
    ? [['Head', 'crop', crop], ['Spine1', 'armour', armour, true], ['Pelvis', 'cape', cape]]
    : [['Head', 'waves', waves], ['Spine1', 'bodice', bodice], ['Pelvis', 'skirt', skirt]];
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'R' : 'L';
    const arm = (g) => g.rotateZ(s * 0.79).translate(s * (knight ? 8.28 : 6.78), knight ? 56.22 : 54.33, knight ? 1 : 2.38);
    all.push([side + '_UpperArm', name + side, (add) => {
      add(arm(cloth([[-9.3, 3, 3], [-3, 3.68, 3.68], [0, 3.45, 3.45], [2.4, 0.12, 0.12]])), knight ? pine : teal);
      for (const y of [-9, -7, -5]) {
        const r = 4.19 + y * 0.11;
        add(arm(new THREE.CylinderGeometry(r, r, 0.29, sides(16, 8)).translate(0, y, 0)), knight ? bronze : silver);
      }
    }, knight]);
    const wrist = (g) => g.rotateX(0.36).rotateZ(s * 0.74).translate(s * (knight ? 16.4 : 14.1), knight ? 48.4 : 47.6, knight ? 0.76 : 2.47);
    all.push([side + '_Forearm', name + side + 'cuff', (add) => {
      add(wrist(cloth([[-10.2, 2.15, 2.15], [-3, 2.9, 2.9], [0.8, 2.84, 2.84]])), knight ? pine : ivory);
      add(wrist(bead(2.94, 2.96, 2.94)), knight ? pine : ivory);
      add(wrist(new THREE.CylinderGeometry(2.32, 2.25, 0.57, sides(16, 8)).translate(0, -9.75, 0)), knight ? bronze : teal);
    }, knight]);
  }
  return all;
}

const light = new Map(); // the shape of each piece from afar
function lightShape([, key, build, metal]) {
  if (!light.has(key)) {
    afar = true;
    try { light.set(key, model(build, metal).geometry); } finally { afar = false; }
  }
  return light.get(key);
}

// Cuts one piece at each call, for near or for afar, and says whether they are all there: the whole costume at once would hold up
// the picture in which its wearer comes into sight.
export function costumeReady(name) {
  for (const pattern of patterns(name)) {
    const [, key, build, metal] = pattern;
    if (!models.has(key)) { piece(key, build, metal); return false; }
    if (!light.has(key)) { lightShape(pattern); return false; }
  }
  return true;
}

export function costume(body, name) {
  if (body.wears === MADE_FOR[name]) body.levels = tailor(body.levels, body.mesh.skeleton.bones, name);
  const worn = patterns(name).map((pattern) => {
    const [bone, key, build, metal] = pattern, made = piece(key, build, metal);
    body.attach(bone, made);
    return [made, made.geometry, lightShape(pattern)];
  });
  body.fromAfar = (far) => { for (const [made, near, less] of worn) made.geometry = far ? less : near; };
}
