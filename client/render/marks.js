// The marks bullets leave: a crater in plaster, splinters in wood, a dent in metal, a star in glass, a small hole in cloth and
// earth. All the marks of a kind are drawn in one go. They lighten and darken the wall instead of painting over it, so that
// they take its light: grey 0.5 changes nothing.
import * as THREE from '/vendor/three.module.js';
import { FACE_INTS, FACE_FLOATS } from '/shared/mapdata.js';
import { baseTextureName } from './textures.js';
import { PHOTO } from './materials.js';

const SIZE = { plaster: 14, wood: 12, metal: 7.5, glass: 24, soft: 6 }; // width of the picture, in units
const DRAWS = 3, MOST = 80; // pictures of each kind; marks of each picture: beyond, the oldest go
export const CHIPS = { plaster: '#b9b2a4', wood: '#8a6238', metal: '#8d9094', glass: '#cfe2ea', soft: '#5d4c38' };

const WORDS = [ // for the textures without a photo
  ['glass', /glass|vitre|mirror|clubnain/], ['soft', /grass|hedge|bark|^tree|sand|fabric|mat$|toss/],
  ['metal', /^inox|metal|vend_|fence|ladder|steel|score|horloge|sign_/], ['wood', /wood|door|_dr1|firedr|beam|stage|seat|bib_|board|tableau|table|darts/],
];
const PHOTOS = [['metal', /metal|iron/i], ['wood', /wood|panel/i], ['soft', /grass|ground|bark|leather|fabric/i]];
export function surfaceOf(texture) {
  const name = baseTextureName(texture), photo = PHOTO[name]?.id;
  return WORDS.find(([, w]) => w.test(name))?.[0] ?? (photo && PHOTOS.find(([, w]) => w.test(photo))?.[0]) ?? 'plaster';
}

// Which texture a bullet met: the trace knows the wall, not what covers it.
export class Surfaces {
  constructor(map) { this.map = map; this.models = new Map(); this.boards = map.entities.filter((e) => e.kind === 'board' && !/cadre/.test(e.look)); }
  // The display boards are furniture as flat as a wall: where the hole goes, on their cloth or their frame, or null elsewhere.
  onBoard(p) {
    for (const { origin, angles, look = '70x69x28' } of this.boards) {
      const o = origin.split(' ').map(Number), a = (Number(angles?.split(' ')[1]) || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), [w, h, low] = look.split(' ')[0].split('x').map(Number);
      const x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2], along = x * c + y * s, off = y * c - x * s, side = Math.sign(off) || 1;
      if (Math.abs(along) > w / 2 + 1.6 || Math.abs(off) > 6 || z < low + 2 || z > low + h - 2) continue;
      const frame = Math.abs(along) > w / 2 - 0.5, depth = side * (frame ? 1.7 : 1.4); // on the papers
      return { kind: frame ? 'metal' : 'soft', at: [o[0] + along * c - depth * s, o[1] + along * s + depth * c, p[2]], normal: [-side * s, side * c, 0] };
    }
    return null;
  }
  sides(model) {
    let list = this.models.get(model);
    if (list) return list;
    const { faceInts: I, faceFloats: F, verts } = this.map, { firstface, numfaces } = this.map.models[model];
    this.models.set(model, list = new Map());
    for (let fi = firstface; fi < firstface + numfaces; fi++) {
      const f = fi * FACE_FLOATS, v = I[fi * FACE_INTS] * 3, n = [F[f], F[f + 1], F[f + 2]], d = n[0] * verts[v] + n[1] * verts[v + 1] + n[2] * verts[v + 2];
      const k = place(n, Math.round(d));
      if (!list.has(k)) list.set(k, []);
      list.get(k).push(fi);
    }
    return list;
  }
  at(model, p, n) {
    const { faceInts: I, verts, textures } = this.map, list = this.sides(model), d = Math.round(n[0] * p[0] + n[1] * p[1] + n[2] * p[2]);
    const flat = Math.abs(n[2]) > 0.7 ? [0, 1] : Math.abs(n[0]) > 0.7 ? [1, 2] : [0, 2];
    for (const dd of [d, d - 1, d + 1]) for (const fi of list.get(place(n, dd)) ?? []) {
      const o = fi * FACE_INTS, count = I[o + 1];
      let left = 0, right = 0;
      for (let k = 0; k < count; k++) {
        const a = (I[o] + k) * 3, b = (I[o] + ((k + 1) % count)) * 3, [u, v] = flat;
        const side = (verts[b + u] - verts[a + u]) * (p[v] - verts[a + v]) - (verts[b + v] - verts[a + v]) * (p[u] - verts[a + u]);
        if (side > 0.01) left++; else if (side < -0.01) right++;
      }
      if (!left || !right) return surfaceOf(textures[I[o + 2]].name);
    }
    return null;
  }
}
const place = (n, d) => `${Math.round(n[0] * 50)} ${Math.round(n[1] * 50)} ${Math.round(n[2] * 50)} ${d}`;

export function rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 128 x 128, from the centre: black darkens, white lightens.
const PICTURES = {
  plaster(c, r) {
    halo(c, 46, 'rgba(60,56,50,0.35)');
    blob(c, r, 31, 0.3, 'rgba(215,210,200,0.95)'); // the bare plaster around the hole
    blob(c, r, 22, 0.3, 'rgba(150,145,136,1)');
    cracks(c, r, 6, 22, 62, 'rgba(35,32,28,0.85)', 2.2);
    halo(c, 17, 'rgba(8,7,6,1)', 0.75);
  },
  wood(c, r) {
    for (let i = 0; i < 16; i++) { // along the grain, upright
      const x = 64 + (r() - 0.5) * 30, up = (r() < 0.5 ? -1 : 1) * (14 + r() * 34);
      c.fillStyle = i % 3 ? 'rgba(205,190,165,0.8)' : 'rgba(40,28,18,0.8)';
      c.beginPath(); c.moveTo(x - 2.5, 64); c.lineTo(x + (r() - 0.5) * 5, 64 + up); c.lineTo(x + 2.5, 64); c.fill();
    }
    blob(c, r, 18, 0.35, 'rgba(38,28,18,0.95)');
    halo(c, 15, 'rgba(6,4,3,1)', 0.8);
  },
  metal(c) {
    halo(c, 50, 'rgba(50,50,52,0.5)');
    c.lineWidth = 6; c.strokeStyle = 'rgba(245,245,245,0.9)'; c.beginPath(); c.arc(64, 64, 27, 0.5, 3.7); c.stroke(); // paint gone, on the edge that catches the light
    c.strokeStyle = 'rgba(60,60,64,0.8)'; c.beginPath(); c.arc(64, 64, 27, 3.7, 6.8); c.stroke();
    halo(c, 24, 'rgba(12,12,14,1)', 0.7);
  },
  glass(c, r) {
    halo(c, 40, 'rgba(225,235,240,0.3)');
    halo(c, 16, 'rgba(235,240,243,0.85)', 0.3);
    cracks(c, r, 13, 5, 62, 'rgba(240,244,248,0.85)', 1.3);
    for (const d of [15, 27]) { c.strokeStyle = 'rgba(235,240,245,0.6)'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i <= 13; i++) { const a = (i / 13) * 6.2832, k = d * (0.8 + ((i * 7) % 5) * 0.09); if (i % 5) c.lineTo(64 + Math.cos(a) * k, 64 + Math.sin(a) * k); else c.moveTo(64 + Math.cos(a) * k, 64 + Math.sin(a) * k); } c.stroke(); }
    halo(c, 8, 'rgba(10,10,12,1)', 0.7);
  },
  soft(c, r) { blob(c, r, 40, 0.35, 'rgba(70,62,52,0.8)'); halo(c, 26, 'rgba(8,7,6,1)', 0.6); },
};
function halo(c, radius, color, core = 0) {
  const g = c.createRadialGradient(64, 64, radius * core, 64, 64, radius);
  g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
}
function blob(c, r, radius, rough, color) {
  c.fillStyle = color; c.beginPath();
  for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.2832, d = radius * (1 - rough + r() * rough * 2); c.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); }
  c.fill();
}
function cracks(c, r, n, from, to, color, width) {
  c.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    let a = ((i + r() * 0.7) / n) * 6.2832, d = from;
    const end = from + (to - from) * (0.45 + r() * 0.55);
    c.lineWidth = width; c.beginPath(); c.moveTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d);
    while (d < end) { d += 6 + r() * 6; a += (r() - 0.5) * 0.35; c.lineTo(64 + Math.cos(a) * Math.min(d, 63), 64 + Math.sin(a) * Math.min(d, 63)); }
    c.stroke();
  }
}

function picture(kind, seed) {
  const cv = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), c = cv.getContext('2d');
  if (kind !== 'glass') { c.fillStyle = 'rgb(128,128,128)'; c.fillRect(0, 0, 128, 128); }
  PICTURES[kind](c, rng(seed * 977 + 5));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}
// Cracks are white whatever is behind the glass: they are painted, not multiplied.
const material = (map, painted) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  blending: painted ? THREE.NormalBlending : THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,
  vertexShader: `varying vec2 vUv;
    void main() {
      vUv = uv;
      vec4 at = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        at = instanceMatrix * at;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * at;
    }`,
  fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }',
});

// Where a mark holds on its wall. Near an edge, it is a small one, moved until it is whole: the rest would hang in the air.
export function holdOn(world, at, [x, y, z]) {
  const flat = Math.hypot(x, y), along = flat > 0.1 ? [-y / flat, x / flat, 0] : [1, 0, 0];
  const up = [y * along[2] - z * along[1], z * along[0] - x * along[2], x * along[1] - y * along[0]];
  const empty = (side, d) => {
    const past = (off) => at.map((v, k) => v + side[k] * d + [x, y, z][k] * off);
    return world.traceLine(past(2), past(-2)).fraction === 1;
  };
  let edge = false, spot = at;
  for (const side of [along, up]) for (const d of [1, -1]) {
    edge ||= empty(side, 5 * d);
    if (empty(side, 2.8 * d)) spot = spot.map((v, k) => v - side[k] * 2.8 * d);
  }
  return { spot, edge };
}

export const chanceAt = ({ x, y, z }) => rng(Math.round(x) * 73856093 ^ Math.round(y) * 19349663 ^ Math.round(z) * 83492791);

export class Marks {
  constructor(scene) { this.scene = scene; this.quad = new THREE.PlaneGeometry(1, 1); this.sheets = new Map(); this.doors = []; }

  // at, normal: in the scene. scale: 1 for a rifle. onto: the object that carries the mark, when it moves (the leaf of a door)
  add(kind, at, normal, scale = 1, onto = null) {
    const chance = chanceAt(at); // the same mark on every screen
    const draw = Math.floor(chance() * DRAWS), key = `${kind} ${draw}`;
    let sheet = this.sheets.get(key);
    if (!sheet) {
      const mesh = new THREE.InstancedMesh(this.quad, material(picture(kind, draw), kind === 'glass'), MOST);
      mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 1;
      this.sheets.set(key, sheet = { mesh, next: 0 });
      this.scene.add(mesh);
    }
    const one = new THREE.Object3D();
    one.position.copy(at).addScaledVector(normal, 0.08);
    if (Math.abs(normal.y) > 0.99) one.up.set(0, 0, 1);
    one.lookAt(one.position.clone().add(normal));
    if (kind === 'wood') one.rotateZ(chance() < 0.5 ? 0 : Math.PI); else if (kind !== 'metal') one.rotateZ(chance() * Math.PI * 2);
    one.scale.setScalar(SIZE[kind] * scale * (0.85 + chance() * 0.3));
    if (onto) {
      const mark = new THREE.Mesh(this.quad, sheet.mesh.material);
      mark.position.copy(one.position); mark.quaternion.copy(one.quaternion); mark.scale.copy(one.scale);
      this.scene.add(mark);
      onto.attach(mark);
      this.doors.push(mark);
      if (this.doors.length > 40) this.doors.shift().removeFromParent();
      return;
    }
    one.updateMatrix();
    sheet.mesh.setMatrixAt(sheet.next, one.matrix);
    sheet.mesh.instanceMatrix.needsUpdate = true;
    sheet.next = (sheet.next + 1) % MOST;
    sheet.mesh.count = Math.max(sheet.mesh.count, sheet.next || MOST);
  }

  get count() { return this.doors.length + Array.from(this.sheets.values(), (s) => s.mesh.count).reduce((a, b) => a + b, 0); }

  clear() {
    for (const s of this.sheets.values()) { s.mesh.count = 0; s.next = 0; }
    for (const d of this.doors) d.removeFromParent();
    this.doors = [];
  }
}
