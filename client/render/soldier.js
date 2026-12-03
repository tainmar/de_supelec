// Animated player character: "Character Soldier" by Quaternius (CC0 1.0, via poly.pizza).
// One glTF is loaded once; every player gets a SkeletonUtils clone with team-coloured materials.

import * as THREE from '/vendor/three.module.js';
import { GLTFLoader } from '/vendor/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from '/vendor/jsm/utils/SkeletonUtils.js';

// Which of the model's built-in hand props stands in for each game weapon.
export const PROP_FOR = {
  ak47: 'AK', m4a1: 'Sniper_2', awp: 'Sniper', mp5: 'SMG', deagle: 'Revolver', usp: 'Pistol', glock: 'Revolver_Small',
  knife: 'Knife_2', c4: null,
};
const ALL_PROPS = ['Revolver', 'Sniper', 'Revolver_Small', 'Pistol', 'SMG', 'GrenadeLauncher', 'ShortCannon', 'Shotgun', 'Sniper_2', 'RocketLauncher', 'AK', 'Shovel', 'Knife_2', 'Knife_1'];

const HEAD_SCALE = 0.62;

const TEAM_COLORS = {
  1: { main: '#8a7350', pants: '#5e4f37', head: '#3b3328' },  // terrorists: desert tan
  2: { main: '#27344f', pants: '#1f2738', head: '#20283a' },  // counter-terrorists: navy
};

let factory = null;

export async function loadSoldier(url = '/client/assets/models/soldier.glb') {
  const gltf = await new GLTFLoader().loadAsync(url);
  factory = new SoldierFactory(gltf);
  return factory;
}

export function soldierReady() { return !!factory; }

class SoldierFactory {
  constructor(gltf) {
    this.scene = gltf.scene;
    this.clips = new Map(gltf.animations.map((c) => [c.name.split('|').pop(), c]));
    // The original rig is a toon character: shrink the head for more realistic proportions
    // (the animations carry no scale tracks, so this sticks).
    this.scene.traverse((o) => { if (o.isBone && o.name === 'Head') o.scale.multiplyScalar(HEAD_SCALE); });
    this.scene.updateMatrixWorld(true);
    this.scene.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); });
    // Measure the bind pose to scale the character to a 72-unit tall player (GoldSrc hull).
    const box = new THREE.Box3();
    const headBox = new THREE.Box3();
    this.scene.traverse((o) => {
      if (!o.isMesh || ALL_PROPS.includes(o.name)) return;
      if (o.isSkinnedMesh) {
        o.computeBoundingBox();
        box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld));
      } else {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
        box.union(b);
        if (o.name.startsWith('Head')) headBox.union(b);
      }
    });
    this.height = box.max.y - box.min.y;
    this.scale = 72 / this.height;
    this.minY = box.min.y;
    this.headCenter = headBox.isEmpty() ? null : (headBox.getCenter(new THREE.Vector3()).y - box.min.y) * this.scale;
    this.headRadius = headBox.isEmpty() ? null : (headBox.max.y - headBox.min.y) * this.scale / 2;
    this.center = box.getCenter(new THREE.Vector3());
    this.teamMats = new Map();
    // Prop meshes (for first-person weapons)
    this.props = new Map();
    this.scene.traverse((o) => { if (ALL_PROPS.includes(o.name)) this.props.set(o.name, o); });
  }

  materialsFor(team) {
    let m = this.teamMats.get(team);
    if (m) return m;
    const c = TEAM_COLORS[team] || TEAM_COLORS[2];
    m = new Map();
    this.teamMats.set(team, m);
    m.colors = c;
    return m;
  }

  instance(team) {
    const model = SkeletonUtils.clone(this.scene);
    const mats = this.materialsFor(team);
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; // skinned bounds are unreliable once animated
      const remap = (mat) => {
        const isHead = o.name.startsWith('Head');
        const key = mat.name + ':' + (isHead ? 'head' : '');
        let nm = mats.get(key);
        if (!nm) {
          nm = mat.clone();
          if (mat.name === 'Character_Main') nm.color.set(isHead ? mats.colors.head : mats.colors.main);
          if (mat.name === 'Pants') nm.color.set(mats.colors.pants);
          nm.roughness = Math.max(0.55, nm.roughness ?? 0.8);
          nm.metalness = ['Grey', 'DarkGrey', 'Grey2', 'LightGrey', 'Black'].includes(mat.name) && o.name !== 'Body' && !isHead ? 0.6 : 0.0;
          nm.envMapIntensity = 0.7;
          mats.set(key, nm);
        }
        return nm;
      };
      o.material = Array.isArray(o.material) ? o.material.map(remap) : remap(o.material);
    });
    return model;
  }

  // A copy of a hand prop that keeps its transform relative to the hand bone, so every gun shares
  // one orientation; used by the first-person view model.
  propMesh(name) {
    const src = this.props.get(name);
    if (!src) return null;
    const m = src.clone(true);
    m.visible = true;
    m.traverse((o) => {
      if (!o.isMesh) return;
      const conv = (mat) => {
        const nm = mat.clone();
        const metal = ['Grey', 'DarkGrey', 'Grey2', 'LightGrey', 'Black'].includes(mat.name);
        nm.metalness = metal ? 0.75 : 0.05;
        nm.roughness = metal ? 0.38 : 0.6;
        nm.envMapIntensity = 1.0;
        return nm;
      };
      o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    });
    return m;
  }
}

export class SoldierModel {
  constructor(team) {
    this.team = team;
    this.root = new THREE.Group();
    this.inner = new THREE.Group();
    this.root.add(this.inner);
    this.model = factory.instance(team);
    this.inner.add(this.model);
    const s = factory.scale;
    this.inner.scale.setScalar(s);
    this.inner.position.y = -factory.minY * s;
    // This rig already faces -z, like the game's procedural models.
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const name of ['Idle', 'Idle_Shoot', 'Run', 'Run_Gun', 'Duck', 'Jump_Idle', 'Death', 'HitReact']) {
      const clip = factory.clips.get(name);
      if (!clip) continue;
      const a = this.mixer.clipAction(clip);
      if (name === 'Death') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions[name] = a;
    }
    this.current = null;
    this.props = new Map();
    this.model.traverse((o) => {
      if (ALL_PROPS.includes(o.name)) { this.props.set(o.name, o); o.visible = false; }
      if (o.isBone && o.name === 'Torso') { this.torso = o; this.torsoRest = o.quaternion.clone(); }
      if (o.isBone && o.name === 'Abdomen') this.abdomen = o;
      if (o.isBone && o.name === 'Head' && !this.headBone) this.headBone = o;
    });
    this.weaponId = undefined;
    // Small extras: bomb backpack / defuse kit.
    const pack = new THREE.Mesh(new THREE.BoxGeometry(8, 10, 4), new THREE.MeshStandardMaterial({ color: '#4d4a35', roughness: 0.8 }));
    pack.position.set(0, 50, 7);
    pack.visible = false;
    this.root.add(pack);
    this.bombPack = pack;
    const kit = new THREE.Mesh(new THREE.BoxGeometry(5, 4, 3), new THREE.MeshStandardMaterial({ color: '#8f8a2a', roughness: 0.7 }));
    kit.position.set(7, 34, 5);
    kit.visible = false;
    this.root.add(kit);
    this.kitPack = kit;
    this.play('Idle_Shoot', 0);
  }

  play(name, fade = 0.2) {
    if (!this.actions[name]) name = 'Idle';
    if (this.current === name) return;
    const next = this.actions[name];
    const prev = this.current ? this.actions[this.current] : null;
    next.reset().play();
    if (prev && fade > 0) prev.crossFadeTo(next, fade, false);
    else if (prev) prev.stop();
    this.current = name;
  }

  setWeapon(id) {
    if (id === this.weaponId) return;
    this.weaponId = id;
    const want = id ? PROP_FOR[id] : null;
    for (const [n, o] of this.props) o.visible = n === want;
  }

  pose(duck, speed, dt, pitch, onground) {
    const gun = this.weaponId && this.weaponId !== 'knife' && this.weaponId !== 'c4';
    let anim;
    if (!onground) anim = 'Jump_Idle';
    else if (duck > 0.5) anim = 'Duck';
    else if (speed > 20) anim = gun ? 'Run_Gun' : 'Run';
    else anim = gun ? 'Idle_Shoot' : 'Idle';
    this.play(anim);
    const a = this.actions[this.current];
    if (a && (this.current === 'Run' || this.current === 'Run_Gun')) a.timeScale = Math.max(0.45, Math.min(1.3, speed / 230));
    else if (a) a.timeScale = 1;
    if (this.torso) this.torso.quaternion.copy(this.torsoRest); // clips that do not drive the torso must not accumulate the aim offset
    this.mixer.update(dt);
    // aim: bend the upper body with the view pitch
    if (this.torso) this.torso.rotateX(THREE.MathUtils.degToRad(pitch) * 0.6);
  }

  die() {
    this.setWeapon(null);
    this.play('Death', 0.1);
  }

  update(dt) { this.mixer.update(dt); }
}

export function soldierProp(name) {
  return factory ? factory.propMesh(name) : null;
}
