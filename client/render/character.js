// Players and weapons.
// Character: "Animated Base Character" by Quaternius (CC-BY 3.0, via poly.pizza) — realistic proportions and
// motion-captured animations. Weapons: Quaternius gun models (CC0 1.0, via poly.pizza).

import * as THREE from '/vendor/three.module.js';
import { GLTFLoader } from '/vendor/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from '/vendor/jsm/utils/SkeletonUtils.js';

// Weapon models are normalised to: barrel along -z, up +y, grip at the origin, real size in game units (inches).
// axis: long axis in the source file; muzzle: which end of it is the muzzle; grip: [fraction from the muzzle, height fraction];
// sil: silencer size (length, radius) for the guns that take one.
const GUNS = {
  ak47: { len: 35, axis: 'x', muzzle: 1, grip: [0.6, 0.3] },
  m4a1: { len: 33, axis: 'x', muzzle: 1, grip: [0.6, 0.3], sil: [6.5, 0.8] },
  awp: { len: 46, axis: 'x', muzzle: 1, grip: [0.68, 0.35] },
  mp5: { len: 26, axis: 'x', muzzle: 1, grip: [0.58, 0.3] },
  glock: { len: 7.5, axis: 'x', muzzle: 1, grip: [0.75, 0.3] },
  usp: { len: 8.5, axis: 'x', muzzle: 1, grip: [0.75, 0.3], sil: [5.5, 0.62] },
  deagle: { len: 10.5, axis: 'x', muzzle: 1, grip: [0.75, 0.3] },
  knife: { len: 11, axis: 'y', muzzle: 1, grip: [0.78, 0.5] },
};

const TEAM_LOOK = {
  1: { main: '#8a7352', joints: '#3a3127', gear: '#5a4a33', head: '#2a2622' },   // terrorists: khaki, brown kit, dark head wrap
  2: { main: '#2b3953', joints: '#1b2130', gear: '#23272c', head: '#36412f' },   // counter-terrorists: navy, black armour, olive helmet
};

const UPPER = /spine00[23]|neck|head|shoulder|upper_arm|forearm|hand|f_|thumb/i;

let assets = null;

export function assetsReady() { return !!assets; }

export async function loadAssets() {
  const loader = new GLTFLoader();
  const ids = Object.keys(GUNS);
  const [char, ...guns] = await Promise.all([
    loader.loadAsync('/client/assets/models/character.glb'),
    ...ids.map((id) => loader.loadAsync(`/client/assets/models/guns/${id}.glb`)),
  ]);
  const gunProtos = {};
  ids.forEach((id, i) => { gunProtos[id] = normaliseGun(guns[i].scene, GUNS[id]); });
  assets = { char: prepareCharacter(char), guns: gunProtos };
  return assets;
}

function normaliseGun(scene, spec) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const centered = new THREE.Group();
  centered.add(scene);
  scene.position.sub(center);
  const rot = new THREE.Group();
  rot.add(centered);
  let longSize;
  if (spec.axis === 'x') { rot.rotation.y = spec.muzzle < 0 ? -Math.PI / 2 : Math.PI / 2; longSize = size.x; }
  else { rot.rotation.x = spec.muzzle > 0 ? -Math.PI / 2 : Math.PI / 2; longSize = size.y; }
  const s = spec.len / longSize;
  rot.scale.setScalar(s);
  const proto = new THREE.Group();
  proto.add(rot);
  proto.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(rot);
  const gripZ = b2.min.z + (b2.max.z - b2.min.z) * spec.grip[0];
  const gripY = b2.min.y + (b2.max.y - b2.min.y) * spec.grip[1];
  rot.position.set(-(b2.min.x + b2.max.x) / 2, -gripY, -gripZ);
  // muzzle: where bullets and the flash come out (gun space); moves to the silencer tip when one is fitted
  const bore = boreAt(proto);
  proto.userData.bore = bore;
  proto.userData.muzzle = bore.slice();
  if (spec.sil) proto.userData.sil = { at: bore, len: spec.sil[0], r: spec.sil[1] };
  proto.traverse((o) => {
    if (!o.isMesh) return;
    const conv = (m) => {
      const nm = m.clone();
      const n = (m.name || '').toLowerCase();
      const metal = /metal|black|grey|gray|main|dark/.test(n) && !/wood/.test(n);
      nm.metalness = metal ? 0.65 : 0.05;
      nm.roughness = metal ? 0.38 : 0.62;
      if (/glass/.test(n)) { nm.metalness = 0.2; nm.roughness = 0.1; }
      return nm;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  return proto;
}

// Centre of the muzzle face: the middle of the vertices in the front-most slice of the gun (barrel along -z).
function boreAt(proto) {
  proto.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(proto);
  const front = box.min.z + (box.max.z - box.min.z) * 0.03;
  const slice = new THREE.Box3();
  const v = new THREE.Vector3();
  proto.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      if (v.z <= front) slice.expandByPoint(v);
    }
  });
  if (slice.isEmpty()) return [0, box.max.y * 0.7, box.min.z];
  return [(slice.min.x + slice.max.x) / 2, (slice.min.y + slice.max.y) / 2, box.min.z];
}

export function gunMesh(id, silenced = false) {
  if (!assets || !assets.guns[id]) return null;
  const g = assets.guns[id].clone(true);
  if (silenced) setSilencer(g, true);
  return g;
}

const silencerGeos = new Map();
const silencerMat = new THREE.MeshStandardMaterial({ color: '#1d1e20', roughness: 0.42, metalness: 0.75 });

// Screws a silencer on the muzzle of a gun from gunMesh() (or removes it).
export function setSilencer(gun, on) {
  const cur = gun.getObjectByName('silencer');
  const spec = gun.userData.sil;
  if (!on) {
    if (cur) gun.remove(cur);
    if (gun.userData.bore) gun.userData.muzzle = gun.userData.bore.slice();
    return;
  }
  if (cur || !spec) return;
  gun.userData.muzzle = [spec.at[0], spec.at[1], spec.at[2] - spec.len + 0.4];
  const key = spec.len + ':' + spec.r;
  if (!silencerGeos.has(key)) {
    const geo = new THREE.CylinderGeometry(spec.r, spec.r, spec.len, 20, 1);
    geo.rotateX(Math.PI / 2); // along z
    silencerGeos.set(key, geo);
  }
  const m = new THREE.Mesh(silencerGeos.get(key), silencerMat);
  m.name = 'silencer';
  // overlaps the barrel tip a little so it looks screwed on
  m.position.set(spec.at[0], spec.at[1], spec.at[2] - spec.len / 2 + 0.4);
  gun.add(m);
}

function prepareCharacter(gltf) {
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); });
  const box = new THREE.Box3();
  scene.traverse((o) => {
    if (o.isSkinnedMesh) { o.computeBoundingBox(); box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); }
  });
  const clips = new Map(gltf.animations.map((c) => [c.name.split('|').pop(), c]));
  const split = (clip, upper) => new THREE.AnimationClip(clip.name + (upper ? '_U' : '_L'), clip.duration,
    clip.tracks.filter((t) => UPPER.test(t.name.split('.')[0]) === upper));
  const lower = {}, upper = {};
  for (const n of ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Jump_Loop']) if (clips.has(n)) lower[n] = split(clips.get(n), false);
  for (const n of ['Pistol_Aim_Up', 'Pistol_Aim_Neutral', 'Pistol_Aim_Down', 'Pistol_Reload', 'Idle_Loop', 'Sword_Idle']) if (clips.has(n)) upper[n] = split(clips.get(n), true);
  return {
    scene,
    scale: 72 / (box.max.y - box.min.y),
    minY: box.min.y,
    lower, upper,
    death: clips.get('Death01'),
    materials: new Map(),
  };
}

function teamMaterial(c, team, mat) {
  const key = team + ':' + mat.name;
  let m = c.materials.get(key);
  if (!m) {
    const look = TEAM_LOOK[team] || TEAM_LOOK[2];
    m = new THREE.MeshStandardMaterial({
      color: mat.name === 'M_Joints' ? look.joints : look.main,
      roughness: 0.82, metalness: 0, envMapIntensity: 0.6,
    });
    c.materials.set(key, m);
  }
  return m;
}

const gearMats = new Map();
function gearMat(color, rough = 0.7, metal = 0.1) {
  const k = color + rough + metal;
  if (!gearMats.has(k)) gearMats.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return gearMats.get(k);
}

export class CharacterModel {
  constructor(team) {
    const c = assets.char;
    this.team = team;
    this.root = new THREE.Group();
    this.inner = new THREE.Group();
    this.root.add(this.inner);
    this.model = SkeletonUtils.clone(c.scene);
    this.inner.add(this.model);
    this.inner.scale.setScalar(c.scale);
    this.inner.position.y = -c.minY * c.scale;
    // this rig already faces -z, like the game's model convention
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false;
        o.material = Array.isArray(o.material) ? o.material.map((m) => teamMaterial(c, team, m)) : teamMaterial(c, team, o.material);
      }
      if (o.isBone) this.bones[o.name] = o;
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.lower = {};
    this.upper = {};
    for (const [n, clip] of Object.entries(c.lower)) this.lower[n] = this.mixer.clipAction(clip);
    for (const [n, clip] of Object.entries(c.upper)) this.upper[n] = this.mixer.clipAction(clip);
    this.deathAction = c.death ? this.mixer.clipAction(c.death) : null;
    if (this.deathAction) { this.deathAction.setLoop(THREE.LoopOnce, 1); this.deathAction.clampWhenFinished = true; }
    this.lowerState = null;
    this.upperMode = null;
    for (const a of Object.values(this.upper)) { a.play(); a.setEffectiveWeight(0); }
    this.setLower('Idle_Loop', 0);
    this.weaponId = undefined;
    this.weapon = null;
    this.dead = false;

    this.buildGear();
    // aim pose as the reference for mounting the weapon in the right hand
    this.setAim(0);
    this.setUpperMode('aim');
    this.applyUpperWeights();
    this.mixer.update(0);
    this.root.updateMatrixWorld(true);
    this.handMount = new THREE.Group();
    const hand = this.bones['DEF-handR'];
    if (hand) {
      // place the mount at the palm, oriented with the character's forward (-z) and up (+y)
      const p = new THREE.Vector3();
      hand.getWorldPosition(p);
      this.handMount.position.copy(p);
      this.root.add(this.handMount);
      this.handMount.updateMatrixWorld(true);
      hand.attach(this.handMount);
    } else this.root.add(this.handMount);

    this.bombPack = new THREE.Mesh(new THREE.BoxGeometry(9, 11, 4), gearMat('#4d4a35', 0.8));
    this.kitPack = new THREE.Mesh(new THREE.BoxGeometry(5, 4, 3), gearMat('#8f8a2a', 0.7));
    this.attachAt('DEF-spine003', this.bombPack, new THREE.Vector3(0, 50, 7));
    this.attachAt('DEF-hips', this.kitPack, new THREE.Vector3(7, 36, 4));
    this.bombPack.visible = false;
    this.kitPack.visible = false;
  }

  // Attach a mesh to a bone at a model-space position measured in the current pose.
  attachAt(boneName, mesh, modelPos) {
    const bone = this.bones[boneName];
    this.root.updateMatrixWorld(true);
    mesh.position.copy(modelPos);
    this.root.add(mesh);
    mesh.updateMatrixWorld(true);
    if (bone) bone.attach(mesh);
  }

  buildGear() {
    const look = TEAM_LOOK[this.team] || TEAM_LOOK[2];
    this.mixer.update(0);
    this.root.updateMatrixWorld(true);
    const head = this.bones['DEF-head'];
    const chest = this.bones['DEF-spine003'];
    const hp = new THREE.Vector3(), cp = new THREE.Vector3();
    if (head) head.getWorldPosition(hp); else hp.set(0, 64, 0);
    if (chest) chest.getWorldPosition(cp); else cp.set(0, 50, 0);
    this.root.worldToLocal(hp);
    this.root.worldToLocal(cp);
    // plate carrier
    const vest = new THREE.Mesh(new THREE.BoxGeometry(15.5, 15, 10.5), gearMat(look.gear, 0.75, 0.05));
    this.attachAt('DEF-spine003', vest, new THREE.Vector3(cp.x, cp.y - 3, cp.z));
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(12, 4.5, 3), gearMat(look.gear, 0.8, 0.05));
    this.attachAt('DEF-spine003', pouch, new THREE.Vector3(cp.x, cp.y - 7, cp.z - 6.2));
    if (this.team === 2) {
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(5.3, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), gearMat(look.head, 0.65, 0.05));
      helmet.scale.set(1.05, 0.95, 1.12);
      this.attachAt('DEF-head', helmet, new THREE.Vector3(hp.x, hp.y + 4.4, hp.z + 0.3));
    } else {
      const wrap = new THREE.Mesh(new THREE.SphereGeometry(4.9, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), gearMat(look.head, 0.95, 0));
      wrap.scale.set(1.02, 1.0, 1.08);
      this.attachAt('DEF-head', wrap, new THREE.Vector3(hp.x, hp.y + 3.6, hp.z));
    }
    this.headPos = hp.clone();
  }

  setLower(name, fade = 0.18) {
    if (!this.lower[name]) name = 'Idle_Loop';
    if (this.lowerState === name) return;
    const next = this.lower[name];
    const prev = this.lowerState ? this.lower[this.lowerState] : null;
    next.reset().play();
    if (prev && fade > 0) prev.crossFadeTo(next, fade, false);
    else if (prev) prev.stop();
    this.lowerState = name;
  }

  setUpperMode(mode) { this.upperMode = mode; }

  setAim(pitch) { this.aimPitch = pitch; }

  applyUpperWeights() {
    const u = this.upper;
    const w = { Pistol_Aim_Up: 0, Pistol_Aim_Neutral: 0, Pistol_Aim_Down: 0, Pistol_Reload: 0, Idle_Loop: 0, Sword_Idle: 0 };
    if (this.upperMode === 'reload' && u.Pistol_Reload) w.Pistol_Reload = 1;
    else if (this.upperMode === 'knife') w[u.Sword_Idle ? 'Sword_Idle' : 'Idle_Loop'] = 1;
    else if (this.upperMode === 'relaxed') w.Idle_Loop = 1;
    else {
      const p = this.aimPitch || 0;
      const up = Math.max(0, Math.min(1, -p / 60));
      const down = Math.max(0, Math.min(1, p / 60));
      w.Pistol_Aim_Up = up;
      w.Pistol_Aim_Down = down;
      w.Pistol_Aim_Neutral = Math.max(0, 1 - up - down);
    }
    for (const [n, a] of Object.entries(u)) a.setEffectiveWeight(w[n] || 0);
  }

  setWeapon(id, silenced = false) {
    const key = id + (silenced ? ':sil' : '');
    if (key === this.weaponKey) return;
    this.weaponKey = key;
    this.weaponId = id;
    if (this.weapon) this.handMount.remove(this.weapon);
    this.weapon = null;
    if (!id || id === 'c4') return;
    const g = gunMesh(id, silenced);
    if (!g) return;
    // attach() preserved the mount's world transform, so the gun keeps its real size here
    this.handMount.add(g);
    this.weapon = g;
  }

  // World position (three.js coords) of the held gun's muzzle, or null.
  muzzleWorld(out = new THREE.Vector3()) {
    if (!this.weapon || !this.weapon.userData.muzzle) return null;
    const m = this.weapon.userData.muzzle;
    this.weapon.updateWorldMatrix(true, false);
    return this.weapon.localToWorld(out.set(m[0], m[1], m[2]));
  }

  // duck 0..1, horizontal speed, frame dt, view pitch (deg), on ground, flags from the snapshot
  pose(duck, speed, dt, pitch, onground, flags = 0) {
    if (this.dead) { this.mixer.update(dt); return; }
    let lower;
    if (!onground) lower = 'Jump_Loop';
    else if (duck > 0.5) lower = speed > 15 ? 'Crouch_Fwd_Loop' : 'Crouch_Idle_Loop';
    else if (speed > 200) lower = 'Jog_Fwd_Loop';
    else if (speed > 15) lower = 'Walk_Loop';
    else lower = 'Idle_Loop';
    this.setLower(lower);
    const a = this.lower[this.lowerState];
    if (a) {
      if (lower === 'Walk_Loop') a.timeScale = Math.max(0.6, Math.min(1.6, speed / 120));
      else if (lower === 'Jog_Fwd_Loop') a.timeScale = Math.max(0.7, Math.min(1.3, speed / 230));
      else if (lower === 'Crouch_Fwd_Loop') a.timeScale = Math.max(0.6, Math.min(1.5, speed / 70));
      else a.timeScale = 1;
    }
    const id = this.weaponId;
    if (flags & 4 && id && id !== 'knife' && id !== 'c4') this.setUpperMode('reload');
    else if (id === 'knife') this.setUpperMode('knife');
    else if (id === 'c4' || !id) this.setUpperMode('relaxed');
    else this.setUpperMode('aim');
    this.setAim(pitch);
    this.applyUpperWeights();
    this.mixer.update(dt);
  }

  die() {
    this.dead = true;
    this.setWeapon(null);
    if (this.deathAction) {
      this.mixer.stopAllAction();
      this.deathAction.reset().play();
    }
  }

  update(dt) { this.mixer.update(dt); }
}
