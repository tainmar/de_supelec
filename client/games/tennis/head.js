// The head of the star. The bodies of the campus have hardly a hundred points from ear to ear, which is not enough to look like
// somebody: this one is sculpted here, out of round shapes that melt into each other, then cut into triangles, closer together
// where the face is. In centimetres of the pose at rest: x to their left, y from the floor, z ahead. A caricature, a little: what
// one remembers of a face is drawn larger than it is.
import * as THREE from '/vendor/three.module.js';
import { mergeGeometries } from '/vendor/jsm/utils/BufferGeometryUtils.js';
import { canvas } from '../../football/kit.js';
import { dressBody } from '../../render/evening.js';
import { dice } from './rules.js';

const { abs, min, max, hypot, sin, cos, exp, sqrt, PI, atan2 } = Math;
const step = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const near = (v, at, wide) => exp(-(((v - at) / wide) ** 2));
// Distances to the shapes, negative inside; k: how wide two of them melt.
const melt = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * h * k / 6; };
const carve = (a, b, k) => -melt(-a, -b, k); // b: positive in what is taken away
const egg = (x, y, z, rx, ry, rz) => { const k = hypot(x / rx, y / ry, z / rz), g = hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return g > 1e-9 ? k * (k - 1) / g : -min(rx, ry, rz); };
const rod = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => {
  const ux = bx - ax, uy = by - ay, uz = bz - az, h = min(1, max(0, ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz)));
  return hypot(x - ax - ux * h, y - ay - uy * h, z - az - uz * h) - ra - (rb - ra) * h;
};

const EYE = { x: 3.1, y: 167.95, z: 9.45, r: 1.36 };
// The line of the mouth: shut tight, its corners a little down, one of them less.
const bow = (x) => 0.36 * step(0.4, 3.1, x) - 0.13 * step(1.2, 3.1, abs(x));
// The skin. One side is not the other: the left eyebrow goes up, and so does that corner of the mouth.
function skull(px, y, z) {
  const x = abs(px), left = step(-1, 2.5, px);
  let d = egg(x, y - 171.3, z - 1, 7.5, 8.2, 10.3);
  d = melt(d, egg(x, y - 166.3, z - 4.2, 6.5, 8.6, 7.3), 3);
  d = melt(d, rod(x, y, z, 5.4, 163.4, 1.5, 4.55, 159.7, 4.2, 1.2, 1.25), 2.8); // the corner of the jaw
  d = melt(d, rod(x, y, z, 4.55, 159.7, 4.2, 1.8, 157.4, 9.4, 1.3, 1.45), 2.6); // its edge
  d = melt(d, egg(x, y - 157.5, z - 10.2, 2.35, 1.7, 1.75), 1.6); // the chin
  d = carve(d, 0.55 - hypot(x * 0.9, (y - 157.2) * 0.35, z - 12.35), 0.9); // and its dimple
  d = melt(d, egg(x, y - 161.6, z - 8.3, 3.5, 3.4, 3.8), 2); // what carries the mouth
  d = melt(d, egg(x - 4.7, y - 165.7 - 0.15 * (x - 5), z - 6.9, 1.8, 1.25, 2.2), 2.4); // cheekbones
  d = carve(d, -egg(x - 6.6, y - 162.2, z - 8.2, 1.6, 2.4, 2.8), 2.6); // hollow cheeks
  const up = 0.35 * left;
  d = carve(d, -egg(x - 3.2, y - 168.1, z - 12.2, 2.2, 1.25, 2.1), 1.3); // the eyes are deep
  d = melt(d, egg(x - EYE.x, y - EYE.y, z - EYE.z, EYE.r - 0.06, EYE.r - 0.06, EYE.r - 0.06), 0.8); // the skin goes round the ball
  d = melt(d, rod(x, y, z, 1.2, 169.95 + up, 10.75, 5.3, 170.25 + up, 7.9, 0.85, 0.75), 1.5); // under a heavy brow
  // the nose: long and broad, a bump on the way down, a round tip, wide wings
  d = melt(d, rod(x, y, z, 0, 170, 10.5, 0, 167.6, 12.25, 0.8, 0.95), 1.3);
  d = melt(d, rod(x, y, z, 0, 167.6, 12.2, 0, 165, 13.1, 0.95, 1.15), 1.2);
  d = melt(d, egg(x, y - 164.6, z - 13.3, 1.5, 1.2, 1.25), 1.0);
  d = melt(d, egg(x - 1.6, y - 164.2, z - 12.0, 0.88, 0.92, 1.35), 1.1);
  d = carve(d, -egg(x - 0.9, y - 163.25, z - 12.7, 0.5, 0.5, 0.75), 0.35);
  // the lips: the upper one thin, in a bow; the lower one full
  const curl = bow(px), line = 160.95 + curl - 0.1 * near(x, 0, 0.7), way = 11.75 - 0.135 * x * x;
  d = carve(d, -egg(x, y - 162.75, z - 12.7, 0.42, 0.95, 0.5), 0.5); // the furrow under the nose
  d = melt(d, hypot((y - line - 0.34 - 0.13 * near(x, 0.65, 0.5)) * 0.95, z - way + 0.15, max(0, x - 2.35)) - 0.4, 0.45);
  d = melt(d, hypot((y - line + 0.55) * 0.9, z - way + 0.1, max(0, x - 1.75)) - 0.6, 0.5);
  d = carve(d, 0.13 - hypot(y - line, z - way - 0.42, max(0, x - 2.95)), 0.3);
  d = carve(d, 0.25 - hypot(y - line + 0.05, z - 9.9, x - 3.45), 0.8); // the corners go in
  d = carve(d, -egg(x, y - 159.25, z - 12.3, 1.9, 0.42, 0.6), 0.6); // under the lower lip
  // the folds from the nose to the corners of the mouth
  const f = 2.45 + 1.35 * step(164.4, 160.8, y);
  d += 0.24 * near(x, f, 0.33) * near(y, 162.7, 1.6) * step(6, 8, z) - 0.2 * near(x, f + 0.75, 0.6) * near(y, 163.2, 1.4) * step(6, 8, z);
  d += 0.1 * near(x, 0.62, 0.17) * near(y, 170.6 + 0.3 * left, 0.75) * step(8, 10, z); // the frown
  return d;
}
// The neck of somebody who serves all day, down to the shoulders, under the shirt.
function neck(px, y, z) {
  const x = abs(px);
  let d = rod(x, y, z, 0, 163, -1.2, 0, 147, -2.6, 5.5, 6);
  d = melt(d, rod(x, y, z, 5.0, 161.5, -0.4, 1.4, 149.6, 3.3, 0.7, 0.75), 1.4);
  d = melt(d, rod(x, y, z, 2.6, 155.5, -4, 11, 147.6, -3, 1.8, 1.6), 3);
  return melt(d, egg(x, y - 143, z + 0.6, 14, 6, 7.2), 2.5);
}
const flesh = (x, y, z) => { const d = skull(x, y, z); return y > 163 ? d : melt(d, neck(x, y, z), 0.8); };

// Where the skin is, from the middle of the head, that way.
const HEART = [0, 166, 1];
function reach(dx, dy, dz) {
  let t = 22;
  for (let i = 0; i < 60; i++) { const d = skull(HEART[0] + dx * t, HEART[1] + dy * t, HEART[2] + dz * t); if (d < 0.004) break; t -= d * 0.75; if (t < 1) break; }
  return t;
}
const away = (x, y, z) => { const e = 0.05, n = [flesh(x + e, y, z) - flesh(x - e, y, z), flesh(x, y + e, z) - flesh(x, y - e, z), flesh(x, y, z + e) - flesh(x, y, z - e)], l = hypot(...n) || 1; return n.map((c) => c / l); };
// The light that gets into a hollow.
const open = (x, y, z, n) => { let k = 1; for (const [s, w] of [[0.35, 0.5], [0.9, 0.34], [2.2, 0.16]]) k -= w * max(0, s - flesh(x + n[0] * s, y + n[1] * s, z + n[2] * s)) / s; return max(0, k); };
// The surface in front of the face at that place.
const front = (x, y) => { let z = 18; for (let i = 0; i < 60; i++) { const d = flesh(x, y, z); if (d < 0.004) break; z -= d * 0.75; } return z; };

// The picture laid on the face only darkens: it is drawn by the angle around the head, so that nothing stretches on the cheeks.
const S = 9, W = 15, H = 19, LOW = 154.5, PX = 64;
const along = (x, z) => S * atan2(x, z - 1);
const on = (x, y) => [along(x, front(x, y)), y];

function* drawFace() {
  let c;
  const picture = canvas(W * PX, H * PX, (of) => { c = of; });
  const chance = dice(11), both = (f) => { for (const s of [-1, 1]) f(s); };
  c.fillStyle = '#fff'; c.fillRect(0, 0, W * PX, H * PX);
  c.setTransform(PX, 0, 0, -PX, W / 2 * PX, (LOW + H) * PX);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const spot = (x, y, rx, ry, color, a, turn = 0) => {
    const [u, v] = on(x, y); c.save(); c.translate(u, v); c.rotate(turn); c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [at, k] of [[0, 1], [0.35, 0.82], [0.7, 0.3], [1, 0]]) g.addColorStop(at, `rgba(${color}, ${a * k})`);
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  };
  const path = (points) => { c.beginPath(); points.forEach((p, i) => (i ? c.lineTo(...on(...p)) : c.moveTo(...on(...p)))); };
  const RED = '196, 92, 66', DARK = '30, 15, 9', SHADE = '120, 62, 40';
  // the sun on the nose and the cheeks
  both((s) => spot(s * 4.6, 165.4, 2, 1.3, RED, 0.2)); spot(0, 164.8, 1.6, 1.2, RED, 0.26);
  both((s) => { spot(s * 3.1, 168.7, 2, 0.9, SHADE, 0.45); spot(s * 1.7, 168.6, 0.7, 0.9, SHADE, 0.4); spot(s * 3.2, 166.6, 1.6, 0.45, SHADE, 0.3); });
  yield;
  // the lips
  const curl = (x) => 160.95 + bow(x) - 0.1 * near(abs(x), 0, 0.7), lip = [], under = [];
  for (let x = -3.05; x <= 3.06; x += 0.15) { const a = abs(x), end = sqrt(max(0, 1 - (a / 3.1) ** 2)); lip.push([x, curl(x) + end * (0.5 + 0.2 * near(a, 0.7, 0.5))]); under.push([x, curl(x) - 1.0 * end ** 1.3]); }
  c.filter = 'blur(3px)';
  path([...lip, ...under.toReversed()]); c.fillStyle = 'rgba(190, 104, 86, 0.5)'; c.fill();
  c.filter = 'none';
  path(lip.map(([x]) => [x, curl(x)])); c.strokeStyle = 'rgba(48, 16, 12, 0.85)'; c.lineWidth = 0.13; c.stroke();
  yield;
  // the nostrils
  both((s) => spot(s * 0.95, 163.75, 0.5, 0.26, DARK, 0.95, s * 0.25));
  // the eyebrows, hair by hair: thick, close to the eyes, falling towards the nose; the left one goes up
  for (const s of [-1, 1]) {
    const up = s > 0 ? 0.5 : 0;
    for (let pass = 0; pass < 700; pass++) {
      if (pass % 100 === 0) yield;
      const k = chance(), x = 1.05 + 4.75 * k, middle = 169.42 + 0.6 * step(0, 0.75, k) - 0.6 * step(0.7, 1.1, k) + up * step(0, 0.6, k), thick = 0.42 * (1 - 0.72 * k ** 2) * min(1, 0.62 + k * 2);
      const y = middle + (chance() * 2 - 1) * thick, lean = 1.1 - 1.35 * k + (chance() - 0.5) * 0.5, long = 0.4 + 0.35 * chance(), [u, v] = on(s * x, y);
      c.strokeStyle = `rgba(${DARK}, ${0.5 + 0.4 * chance()})`; c.lineWidth = 0.055 + 0.04 * chance();
      c.beginPath(); c.moveTo(u, v); c.quadraticCurveTo(u + s * cos(lean) * long * 0.6, v + sin(lean) * long * 0.6, u + s * long, v + sin(lean) * long * 0.55); c.stroke();
    }
  }
  // a beard of two days
  for (let i = 0; i < 9000; i++) {
    if (i % 500 === 0) yield;
    const u = (chance() * 2 - 1) * 9.4, y = 155.4 + 9.6 * chance(), a = abs(u), mouth = (a / 3.3) ** 2 + ((y - 160.9) / 1.2) ** 2 < 1;
    const high = a < 2.4 ? 163 : a < 5 ? 160.2 + (a - 2.4) * 0.35 : 161.1 + (a - 5) * 1.3;
    if (mouth || y > high + chance() * 0.6) continue;
    if (a > 5 && chance() < (a - 5) / 2.2) continue; // the picture ends there, the colour of the skin goes on
    c.strokeStyle = `rgba(${DARK}, ${0.12 + 0.24 * chance()})`; c.lineWidth = 0.04;
    c.beginPath(); c.moveTo(u, y); c.lineTo(u + (chance() - 0.5) * 0.1, y - 0.1 - 0.08 * chance()); c.stroke();
  }
  // nothing on the edges: they go on down the neck and round the head
  c.fillStyle = '#fff'; c.fillRect(-W / 2, LOW, W, 0.6);
  // the grain of the skin
  for (let i = 0; i < 1100; i++) { if (i % 300 === 0) yield; c.fillStyle = `rgba(${SHADE}, ${0.04 + 0.05 * chance()})`; c.beginPath(); c.arc((chance() < 0.5 ? -1 : 1) * (3 + 4 * chance()), 161 + chance() * 10, 0.03 + 0.03 * chance(), 0, 7); c.fill(); }
  yield;
  return picture;
}

// From afar the picture goes into the colours of the corners: whoever only walks by has neither a picture to send nor a program
// to compile for it.
const SMALL = 16;
function takeColours(geo, { image }) {
  const w = image.width / SMALL, h = image.height / SMALL, { data } = canvas(w, h, (of) => of.drawImage(image, 0, 0, w, h)).image.getContext('2d').getImageData(0, 0, w, h);
  const { uv, color } = geo.attributes, c = new THREE.Color();
  for (let i = 0; i < uv.count; i++) {
    const at = 4 * (Math.min(h - 1, Math.floor((1 - uv.getY(i)) * h)) * w + Math.min(w - 1, Math.floor(uv.getX(i) * w)));
    c.setRGB(data[at] / 255, data[at + 1] / 255, data[at + 2] / 255, THREE.SRGBColorSpace);
    color.setXYZ(i, color.getX(i) * c.r, color.getY(i) * c.g, color.getZ(i) * c.b);
  }
  geo.deleteAttribute('uv');
}

const SKIN = new THREE.Color('#a0663f');
function* skin(fine) {
  const NU = fine ? 116 : 46, NV = fine ? 112 : 44, at = [], normals = [], colors = [], uv = [], faces = [], c = new THREE.Color(), beard = new THREE.Color('#5b3a2c'), red = new THREE.Color('#a8583c');
  // steps that are small ahead and large behind
  const spread = (t, tight) => PI * (t * (1 - tight) + tight * t ** 3);
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    if (!i) yield;
    const a = spread(i / NU * 2 - 1, 0.72), v = j / NV * 2 - 1, tall = PI / 2 * (v * 0.62 + 0.38 * v ** 3) - 0.13 * (1 - v * v);
    const dx = sin(a) * cos(tall), dy = sin(tall), dz = cos(a) * cos(tall), t = reach(dx, dy, dz), x = HEART[0] + dx * t, y = HEART[1] + dy * t, z = HEART[2] + dz * t, n = away(x, y, z);
    at.push(x, y, z); normals.push(...n);
    const shade = 0.2 + 0.8 * open(x, y, z, n), ahead = step(-2, 4, z) * step(153, 156.5, y), jaw = ahead * step(163.2, 159.5, y - 0.28 * max(0, abs(x) - 3)) * 0.42;
    c.copy(SKIN).lerp(beard, jaw).lerp(red, 0.35 * (1 - shade));
    colors.push(c.r * shade, c.g * shade, c.b * shade);
    uv.push(min(1, max(0, along(x, z) / W + 0.5)), min(1, max(0, (y - LOW) / H)));
    if (i && j) { const q = j * (NU + 1) + i; faces.push(q - NU - 2, q - NU - 1, q, q - NU - 2, q, q - 1); }
  }
  // the neck, ring by ring
  const first = at.length / 3, RU = fine ? 48 : 20, RV = fine ? 26 : 9;
  for (let j = 0; j <= RV; j++) for (let i = 0; i <= RU; i++) {
    if (!i) yield;
    const a = i / RU * 2 * PI - PI, y = 166 - 22.6 * j / RV, dx = sin(a), dz = cos(a);
    let t = 24;
    for (let k = 0; k < 80; k++) { const d = neck(dx * t, y, dz * t - 2); if (d < 0.005) break; t -= d * 0.75; }
    const x = dx * t, z = dz * t - 2, n = away(x, y, z), shade = 0.2 + 0.8 * open(x, y, z, n);
    at.push(x, y, z); normals.push(...n); colors.push(SKIN.r * shade, SKIN.g * shade, SKIN.b * shade); uv.push(0, 0);
    if (i && j) { const q = first + j * (RU + 1) + i; faces.push(q - RU - 2, q, q - RU - 1, q - RU - 2, q - 1, q); }
  }
  const geo = new THREE.BufferGeometry().setIndex(faces);
  for (const [name, list, size] of [['position', at, 3], ['normal', normals, 3], ['color', colors, 3], ['uv', uv, 2]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  return geo;
}

const BLACK = 0.026; // the bodies of the campus are never quite black, see render/evening.js: taken off what must be
const plain = (g, color, less = 0) => { // of one colour, or as painted
  g.deleteAttribute('uv');
  if (color) { const c = new THREE.Color(color), a = []; for (let i = 0; i < g.attributes.position.count; i++) a.push(c.r - less, c.g - less, c.b - less); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); }
  return g;
};
// Triangles that look away from that point: one side of the face is drawn as the mirror of the other, and a body shows one face only.
function outward(geo, x, y, z) {
  const { array } = geo.index, p = geo.attributes.position, [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3()), from = new THREE.Vector3(x, y, z);
  for (let i = 0; i < array.length; i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, array[i + k]).sub(from));
    if (new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3()).dot(a) < 0) [array[i], array[i + 1]] = [array[i + 1], array[i]];
  }
  geo.computeVertexNormals();
  return geo;
}
// A round string along those points, flat by `flat`, as wide as `wide(k)`.
function string(points, wide, color, { flat = 1, sides = 5, soft = false, steps = 1.7 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), N = Math.round(points.length * steps), at = [], colors = [], faces = [], p = new THREE.Vector3(), way = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3(), base = new THREE.Color(color);
  const black = soft ? BLACK : 0;
  for (let i = 0; i <= N; i++) {
    const k = i / N; curve.getPoint(k, p); curve.getTangent(k, way);
    out.set(p.x, max(0, p.y - 168) * 0.8, p.z - 1).normalize(); side.crossVectors(way, out).normalize(); out.crossVectors(side, way);
    const w = wide(k);
    for (let n = 0; n < sides; n++) {
      const a = n / sides * 2 * PI, u = cos(a) * w, v = sin(a) * w * flat, light = 0.72 + 0.4 * sin(a);
      at.push(p.x + side.x * u + out.x * v, p.y + side.y * u + out.y * v, p.z + side.z * u + out.z * v); colors.push(base.r * light - black, base.g * light - black, base.b * light - black);
      if (i) { const q = (i - 1) * sides + n, r = (i - 1) * sides + (n + 1) % sides; faces.push(q, q + sides, r, r, q + sides, r + sides); }
    }
  }
  const geo = new THREE.BufferGeometry().setIndex(faces);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  if (soft) { // lit as a head of hair, not as so many sticks
    const { normal: m } = geo.attributes;
    for (let i = 0; i < m.count; i++) { p.set(at[i * 3], max(-3, at[i * 3 + 1] - 168), at[i * 3 + 2] - 1).normalize().multiplyScalar(1.6).add(way.fromBufferAttribute(m, i)).normalize(); m.setXYZ(i, p.x, p.y, p.z); }
  }
  return geo;
}

// The edge of a lid at k, from the nose (0) to the temple (1), as two angles on the ball of the eye.
const lid = (s, top, k) => { const a = -0.86 + 1.8 * k, bow = sin(PI * k ** 0.85); return [a, top ? 0.02 + 0.10 * k + (0.22 + (s > 0 ? 0.05 : 0)) * bow : 0.02 + 0.10 * k - 0.27 * bow]; };
const onBall = (s, [a, b], r) => [s * (EYE.x + sin(a) * cos(b) * r), EYE.y + sin(b) * r, EYE.z + cos(a) * cos(b) * r];
function* eyes(fine) {
  const parts = [], shade = new THREE.Color();
  for (const s of [-1, 1]) {
    for (const top of [true, false]) { yield; // the lids: a piece of a slightly larger ball, up to the brow or down to the cheek
      const at = [], colors = [], faces = [], N = fine ? 20 : 8, R = fine ? 7 : 3;
      for (let i = 0; i <= N; i++) for (let j = 0; j <= R; j++) {
        const [a, b] = lid(s, top, i / N), far = j / R, wider = a * (1 + 0.3 * far), high = b + (top ? 1 : -1) * far * 0.85;
        at.push(...onBall(s, [wider, high], EYE.r + (j ? 0.15 : 0.03) - 0.13 * far ** 3)); shade.copy(SKIN).multiplyScalar(top ? 0.62 - 0.12 * far : 0.72 + 0.05 * far); colors.push(shade.r, shade.g, shade.b);
        if (i && j) { const q = i * (R + 1) + j, p = q - R - 1; faces.push(p - 1, p, q, p - 1, q, q - 1); }
      }
      const geo = new THREE.BufferGeometry().setIndex(faces); geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      parts.push(plain(outward(geo, s * EYE.x, EYE.y, EYE.z)));
      const edge = Array.from({ length: 9 }, (_, i) => onBall(s, lid(s, top, i / 8), EYE.r + 0.13));
      parts.push(plain(string(edge, (k) => (top ? 0.095 : 0.045) * (0.5 + 0.5 * sin(PI * min(1, k * 1.05))) + 0.01, top ? '#120806' : '#5a2f22')));
    }
    yield;
    // the ball: its white, which is not white, the iris, the pupil. They look at whoever serves, from under the brow.
    const ball = new THREE.SphereGeometry(EYE.r, fine ? 40 : 16, fine ? 28 : 12), p = ball.attributes.position, colors = [], to = new THREE.Vector3(-s * 0.03, -0.03, 1).normalize(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { const d = v.fromBufferAttribute(p, i).normalize().angleTo(to); shade.set(d < 0.16 ? '#030201' : d < 0.45 ? '#331709' : d < 0.51 ? '#120703' : '#c4b5a8'); if (abs(v.x) > 0.74) shade.copy(SKIN).multiplyScalar(0.6); const k = d < 0.51 ? 0.022 : 0; colors.push(shade.r - k, shade.g - k, shade.b - k); }
    ball.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    parts.push(plain(ball.translate(s * EYE.x, EYE.y, EYE.z)));
    parts.push(plain(new THREE.SphereGeometry(0.1, 8, 6).translate(s * EYE.x - 0.2, EYE.y + 0.28, EYE.z + EYE.r - 0.05), '#ffffff'));
  }
  return parts;
}


// An ear: a hollow in a rim, and the lobe. Turned a little ahead, standing off the head behind.
function ear(s, fine) {
  const N = fine ? 28 : 12, R = fine ? 9 : 4, at = [], colors = [], faces = [], c = new THREE.Color();
  for (let i = 0; i <= N; i++) for (let j = 0; j <= R; j++) {
    const a = i / N * 2 * PI, k = j / R, top = sin(a), wide = 1.75 + 0.35 * top - (top < 0 ? 0.35 * top * top : 0), y = top * k * 3.1, z = -cos(a) * k * wide - 0.35 * y * 0.4;
    const rim = near(k, 0.84, 0.13) * step(-1.05, -0.5, top) * 0.55, inner = near(k, 0.52, 0.13) * step(-0.2, 0.5, top) * 0.25, bowl = -0.75 * near(k, 0.12, 0.33), high = 0.55 + rim + inner + bowl - (k > 0.93 ? (k - 0.93) * 9 : 0) - 0.42 * z * -1 * 0.8;
    at.push(s * (6.95 + high), 166.4 + y, -0.4 + z);
    c.copy(SKIN).multiplyScalar(min(1, 0.62 + 0.6 * (rim + inner) - 0.5 * near(k, 0.12, 0.33) + 0.25 * k)); colors.push(c.r * 1.03, c.g * 0.94, c.b * 0.9);
    if (i && j) { const q = i * (R + 1) + j, p = q - R - 1; faces.push(p - 1, p, q, p - 1, q, q - 1); }
  }
  const geo = new THREE.BufferGeometry().setIndex(faces);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return outward(geo, s * 4.5, 166.4, -0.4);
}

// The band goes round above the eyebrows, and lower behind. round: 0 ahead, PI behind.
const ring = (round) => 173.5 - 2.6 * (0.5 - 0.5 * cos(round));
const shell = (round, y) => { let t = 14; const a = sin(round), b = cos(round); for (let i = 0; i < 40; i++) { const d = flesh(a * t, y, 1 + b * t); if (d < 0.01) break; t -= d * 0.8; if (t < 0.5) break; } return t; };
const HAIR = ['#1c0e07', '#26140a', '#150a05', '#311b0e'];
function* hair(fine) {
  const chance = dice(7), COUNT = fine ? 170 : 64, thick = fine ? 1 : 1.7, drawn = { flat: 0.6, sides: fine ? 4 : 3, soft: true, steps: fine ? 1.7 : 0.9 }, locks = [], put = (round, y, off) => { const t = shell(round, y) + off; return [sin(round) * t, y, 1 + cos(round) * t]; };
  // under the locks, what one sees between them
  const cap = new THREE.SphereGeometry(1, fine ? 40 : 20, fine ? 24 : 12), p = cap.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (i % 100 === 0) yield;
    const v = new THREE.Vector3().fromBufferAttribute(p, i), round = atan2(v.x, v.z), low = ring(round) - 0.4 - 9 * step(1.75, 2.3, abs(round));
    const t = reach(v.x, v.y, v.z) + 0.35, y = HEART[1] + v.y * t;
    if (y > low) p.setXYZ(i, v.x * t, y, 1 + v.z * t); else { const [x, , z] = put(round, max(low, 164), 0.45); p.setXYZ(i, x, low, z); }
  }
  cap.computeVertexNormals(); locks.push(plain(cap, '#0d0603', BLACK));
  // pulled back from the forehead over the top, still wet, down to the band behind
  for (let i = 0; i < COUNT; i++) {
    if (i % 8 === 0) yield;
    const across = (i + chance()) / COUNT * 2 - 1, start = across * 1.75, loft = 0.3 + 0.9 * chance() * (1 - abs(across) * 0.5), sway = (chance() - 0.5) * 1.1, points = [], from = i % 3 ? 0 : 0.5 * chance();
    const [ax, ay, az] = put(start, ring(start) + 0.9, 0.35), end = (start < 0 ? -1 : 1) * (PI - abs(start) * (0.62 + 0.16 * chance())), [bx, by, bz] = put(end, ring(end) + 0.6, 0.55);
    for (let n = 0; n <= 6; n++) {
      const k = from + (1 - from) * n / 6, v = new THREE.Vector3(ax + (bx - ax) * k, ay - 166 + (by - ay) * k + 9 * sin(PI * k) * (1 - 0.55 * abs(across)), az - 1 + (bz - az) * k).normalize(), turned = sway * sin(k * 5 + i);
      v.applyAxisAngle(new THREE.Vector3(0, 0, 1), turned * 0.35).normalize();
      const t = reach(v.x, v.y, v.z) + 0.4 + loft * sin(PI * min(1, k * 1.15 + 0.08)) + 0.22 * sin(n * 2 + i);
      points.push([v.x * t, 166 + v.y * t, 1 + v.z * t]);
    }
    locks.push(plain(string(points, (k) => thick * (0.36 + 0.16 * sin(i * 7)) * (0.35 + 0.65 * sin(PI * min(1, 0.12 + k * 0.8))), HAIR[i % 4], drawn)));
  }
  // below the band: before the ears, over them, and down to the shoulders behind, where the ends turn up
  for (let i = 0; i < COUNT; i++) {
    if (i % 8 === 0) yield;
    const s = i % 2 ? 1 : -1, r = i < COUNT * 0.15 ? 1.2 + 0.25 * chance() : i < COUNT * 0.2 ? 1.5 + 0.4 * chance() : 1.98 + 1.16 * chance(), round = s * r, back = step(1.4, 2.3, r), long = i < COUNT * 0.15 ? 4.2 + 3 * chance() : 7 + 3.5 * back + 6 * chance() ** 2, points = [], wave = chance() * 6, off = 0.3 + 1.6 * chance() * step(1.3, 1.9, r), flick = 0.8 + 2.2 * chance() + 2.2 * near(r, 2.1, 0.35);
    const y0 = ring(round) - 0.6, first = put(round, y0, 0.45), ways = [sin(round), cos(round)];
    for (let n = 0; n <= 7; n++) {
      const k = n / 7, y = y0 - long * k, hug = y > 163 ? shell(round, y) : shell(round, 163) - 0.12 * (163 - y) * back, base = Math.hypot(first[0], first[2] - 1), t = max(hug + 0.35 + off * sin(PI * min(1, k * 1.2)) + (abs(r - 1.75) < 0.27 && y < 169.8 && y > 163 ? 1.2 : 0), base * (0.93 - 0.1 * k)) + flick * max(0, k - 0.6) ** 2 * 3.6;
      const swing = round + s * 0.02 + 0.055 * sin(k * 6 + wave) * (0.4 + k);
      points.push([sin(swing) * t, y + flick * max(0, k - 0.8) * 1.5, 1 + cos(swing) * t - 0.8 * k * (1 - back)]);
    }
    locks.push(plain(string(points, (k) => thick * (0.4 + 0.18 * sin(wave)) * (0.55 + 0.45 * sin(PI * min(1, k * 1.1))) * (1 - 0.9 * k ** 3), HAIR[(i >> 1) % 4], drawn)));
  }
  // a few that got away, over the band
  for (const [round, long, turn] of [[-0.55, 4.6, -0.35], [0.8, 5.4, 0.25], [-0.95, 6, -0.12]]) {
    const points = [];
    for (let n = 0; n <= 5; n++) { const k = n / 5, at = round + turn * k * k; points.push(put(at, ring(round) + 2.2 - long * k, 1.0 + 0.5 * sin(PI * k))); }
    locks.push(plain(string(points, (k) => 0.17 * (1 - 0.8 * k * k), HAIR[0], drawn)));
  }
  return mergeGeometries(locks);
}

// A scarf rolled around the head: thin, its folds slanted, tied behind; the two ends hang.
function* band(fine) {
  const N = fine ? 72 : 30, R = fine ? 9 : 4, at = [], colors = [], faces = [], parts = [], c = new THREE.Color('#f1f0ea');
  for (let i = 0; i <= N; i++) {
    if (i % 6 === 0) yield;
    const round = i / N * 2 * PI, tall = 1.2 - 0.35 * (0.5 - 0.5 * cos(round)) + 0.1 * sin(round * 3 + 1), middle = ring(round) + 0.1 * sin(round * 2 + 0.4);
    for (let j = 0; j <= R; j++) {
      const v = j / R * 2 - 1, fold = sin(v * 6.5 + 2.4 * sin(round * 2 + 0.7) + 1.4 * sin(round * 3)), y = middle + v * tall, back = 0.5 * step(0.9, 1.7, min(round, 2 * PI - round));
      const t = shell(round, y) + (0.62 + back) * (1 - 0.75 * v ** 6) + 0.09 * fold - 0.02;
      at.push(sin(round) * t, y, 1 + cos(round) * t); const k = 0.86 + 0.13 * fold - 0.22 * v ** 8; colors.push(c.r * k, c.g * k, c.b * k * 0.98);
      if (i && j) { const q = i * (R + 1) + j, p = q - R - 1; faces.push(p - 1, q, p, p - 1, q - 1, q); }
    }
  }
  const geo = new THREE.BufferGeometry().setIndex(faces); geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geo.computeVertexNormals();
  const y = ring(PI), z = 1 - shell(PI, y) - 1.1;
  parts.push(plain(geo), plain(new THREE.SphereGeometry(1, 12, 10).scale(1.25, 0.95, 0.75).translate(0, y, z), '#e9e8e0'));
  for (const s of [-1, 1]) parts.push(plain(string(Array.from({ length: 6 }, (_, n) => [s * (0.4 + 0.42 * n + 0.2 * sin(n * 1.7)), y - 0.4 - (2.1 + 0.25 * s) * n, z - 0.5 - 0.9 * sin(n * 0.55) + 0.25 * sin(n * 2 + s)]), (k) => 0.55 + 0.75 * k - 0.35 * max(0, k - 0.85) * 4, '#ecebe4', { flat: 0.16, sides: 8 })));
  return parts;
}

const BIG = 1.07;
// All of it, a little at a time: a phone would stop for a second or two. Twice: as one sees it close, and for the other end of
// the court, a fifth of the triangles. In `userData`, `near(close)` shows one or the other.
export function* sculpt() {
  const g = new THREE.Group(), map = yield* drawFace();
  for (const fine of [true, false]) {
    const one = new THREE.Group();
    const add = (geo, of) => one.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, ...of })));
    const face = yield* skin(fine); yield;
    if (!fine) takeColours(face, map);
    add(face, { map: fine ? map : null, roughness: 0.62 }); yield;
    const parts = yield* eyes(fine); yield;
    for (const s of [-1, 1]) parts.push(plain(ear(s, fine)));
    yield;
    parts.push(...yield* band(fine)); yield;
    add(mergeGeometries(parts), { roughness: 0.6 });
    add(yield* hair(fine), { roughness: 0.9 }); yield;
    g.add(one);
  }
  g.scale.setScalar(BIG); g.position.set(0, 153 * (1 - BIG), 0);
  dressBody(g);
  const top = new THREE.Group().add(g), [fine, light] = g.children;
  top.userData.near = (close) => { fine.visible = close; light.visible = !close; };
  top.userData.near(false);
  return top;
}
let work = null, made = null; // the same head from one visit of the court to the next
// Null until it is ready. ms: how long one may work at it now.
export function head(ms = Infinity) {
  if (made) return made;
  work ??= sculpt();
  for (const until = performance.now() + ms; ;) { const { done, value } = work.next(); if (done) { work = null; return made = value; } if (performance.now() > until) return null; }
}
