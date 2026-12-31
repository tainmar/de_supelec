// Light fittings. The map lights its rooms with bare point lights: hang on the ceiling above each of them what the real
// school has there. Louvred trays in the rooms, glowing domes in the south hall, flush square panels in the corridors.
import * as THREE from '/vendor/three.module.js';

const TILE = 24; // ceiling tiles of the corridors: see tileCeiling in campus.js

function canvasTexture(w, h, draw, aniso) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'));
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = aniso;
  return map;
}
const plain = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });

// Bars around a rectangle, seen from below.
function frame(w, d, bar, thick) {
  const pos = [], idx = [];
  for (const [x, z, bw, bd] of [[0, -(d + bar) / 2, w + bar * 2, bar], [0, (d + bar) / 2, w + bar * 2, bar], [-(w + bar) / 2, 0, bar, d], [(w + bar) / 2, 0, bar, d]]) {
    const b = new THREE.BoxGeometry(bw, thick, bd).translate(x, 0, z), base = pos.length / 3;
    // its faces, six indices each: +x, -x, +y, -y, +z, -z. Not the one against the ceiling, nor the ends against another bar
    const seen = Array.from(b.index.array).filter((_, i) => { const face = Math.floor(i / 6); return face !== 2 && !(x && face > 3); });
    pos.push(...b.attributes.position.array); idx.push(...seen.map((k) => k + base));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// Two tubes behind the blades of a reflector.
function louvres(c) {
  const g = c.createLinearGradient(0, 0, 0, 160);
  for (const [at, v] of [[0, 70], [0.12, 105], [0.22, 190], [0.27, 255], [0.33, 255], [0.38, 190], [0.5, 95], [0.62, 190], [0.67, 255], [0.73, 255], [0.78, 190], [0.88, 105], [1, 70]]) g.addColorStop(at, `rgb(${v},${v},${Math.round(v * 0.97)})`);
  c.fillStyle = g; c.fillRect(0, 0, 1024, 160);
  for (const x of [0, 984]) { c.fillStyle = 'rgba(60,60,58,0.75)'; c.fillRect(x, 0, 40, 160); } // sockets
  for (let x = 0; x <= 1024; x += 64) {
    const b = c.createLinearGradient(x - 9, 0, x + 9, 0);
    b.addColorStop(0, 'rgba(45,45,44,0)'); b.addColorStop(0.3, 'rgba(45,45,44,0.9)'); b.addColorStop(0.55, 'rgba(120,120,116,0.9)'); b.addColorStop(1, 'rgba(45,45,44,0)');
    c.fillStyle = b; c.fillRect(x - 9, 0, 18, 160);
  }
  c.fillStyle = 'rgba(70,70,68,0.8)'; c.fillRect(0, 76, 1024, 8);
}

// Saucer of cream glass hanging under the ceiling, open at the top: its profile, and how much each part glows. The inside is not
// modelled: one would have to be above it.
function dome(sides) {
  const profile = [[0, -13], [5, -12.8], [10, -12], [14, -10.4], [16.4, -8], [17, -6.6], [16.6, -6.2]];
  const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides), p = g.attributes.position, color = [];
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i)) / 17, k = p.getY(i) > -6.7 ? 3 : 1.1 + 1.5 * Math.max(0, 1 - r * r) + 0.5 * r ** 8;
    color.push(k, k * 0.82, k * 0.45);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

// spots: [{ point, kind }], detectors: points of the ceiling (three.js axes). kind: 'tray', 'dome' or 'panel'.
// light: a phone, where what is round has fewer sides. Those of the whole map are drawn at once: a hundred detectors in a picture.
export function hangLamps(group, spots, detectors, aniso, light = false) {
  const m = new THREE.Matrix4(), sides = (n, few) => light ? few : n;
  const hang = (geo, mat, drop, points) => {
    if (!points.length) { geo.dispose(); mat.map?.dispose(); mat.dispose(); return null; }
    const lamps = new THREE.InstancedMesh(geo, mat, points.length);
    points.forEach((p, i) => lamps.setMatrixAt(i, m.makeTranslation(p.x, p.y - drop, p.z)));
    lamps.computeBoundingSphere();
    group.add(lamps);
    return lamps;
  };
  const of = (kind) => spots.filter((s) => s.kind === kind).map((s) => s.point);
  const body = new THREE.CylinderGeometry(3.4, 2.4, 2, sides(14, 8)), [, above] = body.groups; // the side, what is against the ceiling, the underside
  body.setIndex(Array.from(body.index.array).toSpliced(above.start, above.count));
  body.clearGroups();
  hang(body, plain(0.55, 0.54, 0.5), 1, detectors);

  const down = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2);
  hang(down(94, 14), new THREE.MeshBasicMaterial({ map: canvasTexture(1024, 160, louvres, aniso), color: new THREE.Color(8.5, 8, 7) }), 0.5, of('tray'));
  hang(frame(94, 14, 1.4, 1.6), plain(0.62, 0.61, 0.58), 0.7, of('tray'));

  const panels = of('panel').map((p) => new THREE.Vector3((Math.floor(p.x / TILE) + 0.5) * TILE, p.y, (Math.floor(p.z / TILE) + 0.5) * TILE)); // in place of a tile
  hang(down(TILE - 3, TILE - 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(7.6, 7.5, 7.2), map: canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 10, 64, 64, 92);
    g.addColorStop(0, '#fff'); g.addColorStop(1, '#d9d9d6');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  }, aniso) }), 0.35, panels);
  hang(frame(TILE - 3, TILE - 3, 1.3, 0.8), plain(0.72, 0.72, 0.7), 0.4, panels);

  const domes = of('dome');
  hang(dome(sides(24, 20)), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0, domes);
  hang(new THREE.CylinderGeometry(0.5, 0.5, 11, sides(8, 5), 1, true), plain(0.5, 0.45, 0.36), 5.5, domes);
  const halo = hang(down(110, 110), new THREE.MeshBasicMaterial({ // the light it throws on the ceiling
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1.3, 0.95, 0.45),
    map: canvasTexture(256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
      for (const [at, v] of [[0, 1], [0.2, 0.85], [0.32, 0.45], [0.55, 0.15], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${v})`);
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    }, 1),
  }), 0.3, domes);
  if (halo) halo.renderOrder = 1;
  // round air diffusers between the domes: dark rings
  const vents = domes.map((p) => new THREE.Vector3(p.x + 78, p.y, p.z + 40));
  hang(new THREE.CircleGeometry(11, sides(32, 16)).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTexture(128, 128, (c) => {
    [[64, '#8d8579'], [55, '#2a2723'], [47, '#7d766b'], [40, '#25221f'], [32, '#736c62'], [25, '#211f1c'], [16, '#6b655c'], [8, '#2a2723']].forEach(([r, f]) => { c.fillStyle = f; c.beginPath(); c.arc(64, 64, r, 0, 7); c.fill(); });
  }, aniso) }), 0.6, vents);
}
