// Photo-scanned CC0 materials (ambientCG.com, CC0 1.0) mapped onto the map's original texture names.
// tint multiplies the albedo; scale adjusts tiling so that surfaces keep plausible real-world sizes.

import * as THREE from '/vendor/three.module.js';

export const PHOTO = {
  fifties_wall03: { id: 'PaintedPlaster017', tint: [0.82, 0.76, 0.66], scale: 1, normal: 0.9 },
  generic99: { id: 'PaintedPlaster017', tint: [0.72, 0.72, 0.7], scale: 2, normal: 0.8 },
  murblanc: { id: 'PaintedPlaster017', tint: [0.85, 0.84, 0.8], scale: 1, normal: 0.8 },
  murrouge: { id: 'PaintedPlaster017', tint: [0.7, 0.13, 0.1], scale: 1, normal: 0.8 },
  murorange: { id: 'PaintedPlaster017', tint: [0.92, 0.45, 0.12], scale: 1, normal: 0.8 },
  murvert: { id: 'PaintedPlaster017', tint: [0.27, 0.52, 0.22], scale: 1, normal: 0.8 },
  tnnl_crt1b: { id: 'Tiles043', tint: [0.7, 0.7, 0.69], scale: 1, normal: 1, spec: 0.35 },
  c1a1_flr2c: { id: 'Tiles043', tint: [0.78, 0.76, 0.72], scale: 1, normal: 1, spec: 0.35 },
  ikgrndte: { id: 'Tiles043', tint: [0.9, 0.62, 0.45], scale: 0.7, normal: 1, spec: 0.25 },
  core_urban_027: { id: 'OfficeCeiling005', tint: [0.82, 0.82, 0.8], scale: 0.66, normal: 1 },
  tk_fabricblu: { id: 'Carpet012', tint: [1, 1, 1.05], scale: 1, normal: 1, spec: 0 },
  cstrike_fj2dock: { id: 'WoodFloor051', tint: [0.9, 0.85, 0.8], scale: 1.5, normal: 1, spec: 0.3 },
  c1a4_silo2b: { id: 'Concrete034', tint: [0.9, 0.9, 0.88], scale: 1, normal: 1 },
  cstrike_ca2st: { id: 'Concrete034', tint: [0.95, 0.92, 0.86], scale: 1, normal: 1 },
  generic102b: { id: 'Concrete034', tint: [0.78, 0.78, 0.76], scale: 1, normal: 1 },
  c1a0_labglu: { id: 'Concrete034', tint: [0.88, 0.88, 0.86], scale: 1, normal: 1 },
  c3a2a_tnk1b: { id: 'Metal032', tint: [0.5, 0.6, 0.48], scale: 1, normal: 1, spec: 0.6 },
  generic015m: { id: 'Metal032', tint: [0.8, 0.8, 0.8], scale: 1, normal: 1, spec: 0.6 },
  tnnl_flr1: { id: 'Metal032', tint: [0.7, 0.7, 0.68], scale: 1, normal: 1, spec: 0.6 },
  metal_bord01: { id: 'Metal032', tint: [0.65, 0.65, 0.63], scale: 1, normal: 1, spec: 0.6 },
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
