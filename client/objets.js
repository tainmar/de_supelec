// Catalogue of the objects (/client/objets.html): browse the library, turn each object around, see its variants.
// The light is that of a neutral studio, not of the game. #kind in the address opens an object.
import * as THREE from '/vendor/three.module.js';
import { cafeSheet } from './objects/cafe-print.js';
import { carSheets } from './objects/car.js';
import { pcScreen } from './objects/old-pc.js';
import { OrbitControls } from '/vendor/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from '/vendor/jsm/environments/RoomEnvironment.js';
import { FAMILIES, CATALOG, drawObject } from './objects/index.js';
import { PALETTE } from './render/details.js';
import { FURNITURE, chalk, contactShadow, photoMaterial, showNextPhoto } from './render/materials.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3a3d42);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight(0xfff0da, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.3;
scene.add(sun, sun.target);
const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x77746d, roughness: 0.9 }));
floor.receiveShadow = true;
scene.add(floor);
const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 5000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
controls.autoRotateSpeed = 1.2;

const materials = new Map();
function material(name) {
  if (materials.has(name)) return materials.get(name);
  let m;
  if (name === 'glow') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.7, 2.1) });
  else if (name === 'screen') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.75, 1.1) });
  else if (name === 'pcScreen') { const map = new THREE.CanvasTexture(pcScreen()); map.colorSpace = THREE.SRGBColorSpace; m = new THREE.MeshBasicMaterial({ map }); }
  else if (name === 'contact') m = contactShadow();
  else if (name === 'chalk') m = chalk();
  else if (name === 'cafe') {
    const map = new THREE.CanvasTexture(cafeSheet());
    map.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.MeshStandardMaterial({ map, roughness: 0.8 });
  } else if (name === 'cars') {
    const [map, matt] = carSheets().map((sheet) => new THREE.CanvasTexture(sheet));
    map.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.MeshStandardMaterial({ map, roughnessMap: matt, metalnessMap: matt, metalness: 1 });
  } else if (name === 'coolerGlass') {
    m = new THREE.MeshStandardMaterial({ color: 0xc3e6ee, transparent: true, opacity: 0.15, roughness: 0.08, depthWrite: false });
  } else if (name === 'palette') {
    const row = (f, srgb) => { const t = new THREE.DataTexture(Uint8Array.from(PALETTE.flatMap(f)), PALETTE.length, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    const mr = row(([, rough, metal]) => [0, rough * 255, metal * 255, 255]);
    m = new THREE.MeshStandardMaterial({ map: row(([c]) => [...c, 255], true), roughnessMap: mr, metalnessMap: mr, metalness: 1 });
  } else {
    const f = FURNITURE[name], pm = photoMaterial(f.id);
    m = new THREE.MeshStandardMaterial({ map: pm.color, color: new THREE.Color(...f.tint), roughness: f.id === 'weave' ? 0.92 : 0.45 });
    m.userData.size = f.size;
  }
  materials.set(name, m);
  return m;
}

let shown = null, seed = 1, now = {};
function show(kind, look = CATALOG[kind].looks[0]) {
  const other = now.kind !== kind;
  now = { kind, look };
  if (shown) { scene.remove(shown); shown.traverse((o) => o.geometry?.dispose()); }
  shown = new THREE.Group();
  let triangles = 0;
  for (const b of drawObject(kind, look, seed)) {
    const g = new THREE.BufferGeometry(), m = material(b.material), k = m.userData.size;
    for (const [name, list, size] of [['position', b.pos, 3], ['normal', b.nrm, 3], ['uv', k ? b.uv.map((x) => x / k) : b.uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    g.setIndex(new THREE.BufferAttribute(b.idx, 1));
    triangles += b.idx.length / 3;
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = !m.isMeshBasicMaterial;
    shown.add(mesh);
  }
  scene.add(shown);
  const box = new THREE.Box3().setFromObject(shown), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), r = size.length() / 2;
  floor.position.set(mid.x, box.min.y - 0.02, mid.z);
  floor.scale.setScalar(r * 3);
  sun.target.position.copy(mid);
  sun.position.copy(mid).add(new THREE.Vector3(0.7, 1.3, 0.9).multiplyScalar(r * 2));
  Object.assign(sun.shadow.camera, { left: -r * 1.4, right: r * 1.4, top: r * 1.4, bottom: -r * 1.4, near: 0.1, far: r * 6 });
  sun.shadow.camera.updateProjectionMatrix();
  if (other) { camera.position.copy(mid).add(new THREE.Vector3(0.75, 0.45, 1).normalize().multiplyScalar(r * 3.9)); controls.target.copy(mid); }
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-pressed', b.dataset.kind === kind);
  const cm = (x) => Math.round(x * 2.54);
  $('card').replaceChildren(Object.assign(document.createElement('div'), { id: 'facts', textContent: `${CATALOG[kind].name} (${kind}) : ${cm(size.x)} × ${cm(size.z)} × ${cm(size.y)} cm, ${triangles.toLocaleString('fr')} triangles` }));
  const add = (text, on, click) => { const b = document.createElement('button'); b.textContent = text; if (on !== null) b.setAttribute('aria-pressed', on); b.onclick = click; $('card').append(b); };
  for (const l of CATALOG[kind].looks) if (l) add(l, l === look, () => show(kind, l));
  add('Autre tirage', null, () => { seed++; show(kind, look); });
  history.replaceState(null, '', `#${kind}`);
}

for (const [family, cards] of Object.entries(FAMILIES)) {
  $('list').append(Object.assign(document.createElement('h2'), { textContent: family }));
  for (const [kind, { name }] of Object.entries(cards)) {
    const b = Object.assign(document.createElement('button'), { textContent: name });
    b.dataset.kind = kind;
    b.onclick = () => show(kind);
    $('list').append(b);
  }
}
show(CATALOG[location.hash.slice(1)] ? location.hash.slice(1) : 'chair');
canvas.addEventListener('pointerdown', () => { controls.autoRotate = false; });

renderer.setAnimationLoop(() => {
  const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight, pr = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  showNextPhoto(renderer);
  controls.update();
  renderer.render(scene, camera);
});
