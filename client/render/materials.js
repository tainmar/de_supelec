// Photo-scanned CC0 materials (ambientCG.com and polyhaven.com, CC0 1.0) mapped onto the map's original texture names.
// tint multiplies the albedo; size is the real-world size (game units, ~1 inch) covered by one repeat of the photo,
// so tiling is right whatever the original texture's declared size and aspect.

import * as THREE from '/vendor/three.module.js';

export const PHOTO = {
  fifties_wall03: { id: 'PaintedPlaster017', size: 96, tint: [0.82, 0.76, 0.66], normal: 0.9 },
  generic99: { id: 'PaintedPlaster017', size: 96, tint: [0.72, 0.72, 0.7], normal: 0.8 },
  murblanc: { id: 'PaintedPlaster017', size: 96, tint: [0.85, 0.84, 0.8], normal: 0.8 },
  murrouge: { id: 'PaintedPlaster017', size: 96, tint: [0.7, 0.13, 0.1], normal: 0.8 },
  murorange: { id: 'PaintedPlaster017', size: 96, tint: [0.92, 0.45, 0.12], normal: 0.8 },
  murvert: { id: 'PaintedPlaster017', size: 96, tint: [0.27, 0.52, 0.22], normal: 0.8 },
  tnnl_crt1b: { id: 'Tiles043', size: 128, tint: [0.7, 0.7, 0.69], normal: 1, spec: 0.35 },
  c1a1_flr2c: { id: 'Tiles043', size: 128, tint: [0.78, 0.76, 0.72], normal: 1, spec: 0.35 },
  ikgrndte: { id: 'Tiles043', size: 128, tint: [0.9, 0.62, 0.45], normal: 1, spec: 0.25 },
  core_urban_027: { id: 'OfficeCeiling005', size: 384, tint: [0.82, 0.82, 0.8], normal: 1 },
  tk_fabricblu: { id: 'Carpet012', size: 64, tint: [1, 1, 1.05], normal: 1, spec: 0 },
  cstrike_fj2dock: { id: 'WoodFloor051', size: 85, tint: [0.9, 0.85, 0.8], normal: 1, spec: 0.3 },
  c1a4_silo2b: { id: 'Concrete034', size: 128, tint: [0.9, 0.9, 0.88], normal: 1 },
  cstrike_ca2st: { id: 'Concrete034', size: 128, tint: [0.95, 0.92, 0.86], normal: 1 },
  generic102b: { id: 'Concrete034', size: 128, tint: [0.78, 0.78, 0.76], normal: 1 },
  c1a0_labglu: { id: 'Concrete034', size: 128, tint: [0.88, 0.88, 0.86], normal: 1 },
  c3a2a_tnk1b: { id: 'Metal032', size: 64, tint: [0.5, 0.6, 0.48], normal: 1, spec: 0.6 },
  generic015m: { id: 'Metal032', size: 64, tint: [0.8, 0.8, 0.8], normal: 1, spec: 0.6 },
  tnnl_flr1: { id: 'metal_plate', size: 60, tint: [0.8, 0.8, 0.78], normal: 1, spec: 0.6 },
  metal_bord01: { id: 'metal_plate', size: 60, tint: [0.85, 0.85, 0.85], normal: 1, spec: 0.6 },
  // Poly Haven (CC0)
  core_urban_090: { id: 'brick_wall_001', size: 80, tint: [0.95, 0.9, 0.88], normal: 1, spec: 0.1 },
  c1a3_dr1: { id: 'corrugated_iron', size: 80, tint: [0.85, 0.87, 0.88], normal: 1, spec: 0.5 },
  c1a3_dr1a: { id: 'corrugated_iron', size: 80, tint: [0.85, 0.87, 0.88], normal: 1, spec: 0.5 },
  lab1_door01: { id: 'metal_plate', size: 60, tint: [0.75, 0.8, 0.85], normal: 1, spec: 0.5 },
  c1a3firedr01: { id: 'metal_plate', size: 60, tint: [0.75, 0.16, 0.12], normal: 1, spec: 0.4 },
  c1a1_dr1b: { id: 'plywood', size: 96, tint: [0.8, 0.62, 0.45], normal: 1, spec: 0.2 },
  tk_fabric: { id: 'dirty_carpet', size: 80, tint: [0.95, 0.9, 0.82], normal: 1, spec: 0 },
};

const loader = new THREE.TextureLoader();
const cache = new Map();

function load(url, srgb, maxAniso) {
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = maxAniso;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

export function photoMaterial(id, maxAniso = 8) {
  let m = cache.get(id);
  if (!m) {
    const base = `/client/assets/tex/${id}`;
    m = {
      color: load(`${base}_color.jpg`, true, maxAniso),
      normal: load(`${base}_normal.jpg`, false, maxAniso),
      rough: load(`${base}_roughness.jpg`, false, maxAniso),
    };
    cache.set(id, m);
  }
  return m;
}
