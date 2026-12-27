// Builds the players from Microsoft Rocketbox (MIT, https://github.com/microsoft/Microsoft-Rocketbox):
//   node tools/characters/build.mjs <copy of the library>
// For each character, in client/assets/models/players/: <id>.glb (one mesh, reduced skeleton), <id>.webp and
// <id>_n.webp (its textures in one atlas, so that a player is a single draw call). Also moves.glb: the clips, shared
// by all of them. Those the library lacks come from the former character (Quaternius, CC-BY), carried over to this
// skeleton. Needs ffmpeg.
import './node-three.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const LIB = process.argv[2];
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'client/assets/models/players');
fs.mkdirSync(OUT, { recursive: true });

const CAST = {
  etudiant1: 'Adults/Male_Adult_16', etudiant2: 'Adults/Male_Adult_12', etudiante: 'Adults/Female_Adult_12',
  prof1: 'Adults/Male_Adult_13', prof2: 'Adults/Male_Adult_03', prof3: 'Professions/Business_Female_02',
  police1: 'Professions/Police_Male_02', police2: 'Professions/Police_Female_01',
};
const DROP = /pistol|shotgun|machinegun/; // guns they wear: the game draws its own

const buffer = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const fbx = (f) => { const w = console.warn; console.warn = () => {}; try { return new FBXLoader().parse(buffer(f), ''); } finally { console.warn = w; } };
const write = async (file, scene, animations = []) => {
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations, onlyVisible: false });
  fs.writeFileSync(path.join(OUT, file), Buffer.from(glb));
};

// The face does not move and fingers bend in two parts: their other bones pass their weight to the parent.
const keep = (n) => /^Bip01(_(Pelvis|Spine\d?|Neck|Head|[LR]_(Thigh|Calf|Foot|Toe0|Clavicle|UpperArm|Forearm|Hand|Finger[0-4]1?)))?$/.test(n);

function atlas(id, dir, names) {
  const cells = {}, small = names.filter((n) => n !== 'body');
  const W = small.length > 2 ? 2048 : 1536, H = 1024;
  if (small.length > 4) throw new Error(`${id}: too many textures (${small})`);
  cells.body = [0, 0, 1024];
  small.forEach((n, i) => { cells[n] = [1024 + (i >> 1) * 512, (i % 2) * 512, 512]; });
  const tex = fs.readdirSync(dir);
  for (const [kind, file] of [['color', `${id}.webp`], ['normal', `${id}_n.webp`]]) {
    const out = Buffer.alloc(W * H * 4, kind === 'color' ? Buffer.from([90, 90, 90, 255]) : Buffer.from([128, 128, 255, 255]));
    let seeThrough = false;
    for (const [name, [x0, y0, s]] of Object.entries(cells)) {
      const f = tex.find((t) => new RegExp(`^[mf]\\d+_${name}(_opacity)?_${kind}\\.tga$`).test(t));
      if (!f) { if (kind === 'normal') continue; throw new Error(`${id}: no texture for ${name}`); }
      const px = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', path.join(dir, f), '-vf', `scale=${s}:${s}:flags=lanczos`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 26 });
      // what is transparent takes the average colour, or its own would show on the edges
      const sum = [0, 0, 0]; let n = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { sum[0] += px[i]; sum[1] += px[i + 1]; sum[2] += px[i + 2]; n++; }
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 60) { for (let k = 0; k < 3; k++) px[i + k] = sum[k] / (n || 1); seeThrough = true; }
      for (let y = 0; y < s; y++) px.copy(out, ((y0 + y) * W + x0) * 4, y * s * 4, (y + 1) * s * 4);
    }
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', '-c:v', 'libwebp',
      '-pix_fmt', kind === 'color' && seeThrough ? 'yuva420p' : 'yuv420p', '-quality', kind === 'color' ? '82' : '70', '-compression_level', '6', path.join(OUT, file)], { input: out });
  }
  return { cells, W, H };
}

function reduce(root, mesh, names, { cells, W, H }) {
  root.updateMatrixWorld(true);
  const src = mesh.geometry;
  const bones = mesh.skeleton.bones;
  const hips = root.getObjectByName('Bip01'); // carries the skeleton without moving any vertex itself
  const kept = [hips, ...bones.filter((b) => b !== hips && keep(b.name))];
  const to = bones.map((b) => { while (!keep(b.name)) b = b.parent; return kept.indexOf(b); });
  const pos = [], nor = [], uv = [], ji = [], jw = [];
  const P = src.attributes.position, N = src.attributes.normal, U = src.attributes.uv, SI = src.attributes.skinIndex, SW = src.attributes.skinWeight;
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.bindMatrix);
  for (const g of src.groups) {
    const name = names[g.materialIndex];
    if (DROP.test(name)) continue;
    const [cx, cy, s] = cells[name];
    for (let i = g.start; i < g.start + g.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
      const clamp = (x) => Math.max(1.5 / s, Math.min(1 - 1.5 / s, x));
      const tu = U.getX(i), tv = 1 - U.getY(i);
      if (Math.min(tu, tv) < -0.02 || Math.max(tu, tv) > 1.02) reduce.outside = (reduce.outside || 0) + 1;
      uv.push((cx + clamp(tu) * s) / W, (cy + clamp(tv) * s) / H);
      const w = new Map();
      for (let k = 0; k < 4; k++) { const x = SW.getComponent(i, k); if (x > 0) { const b = to[SI.getComponent(i, k)]; w.set(b, (w.get(b) || 0) + x); } }
      const e = [...w].sort((a, b) => b[1] - a[1]), sum = e.reduce((a, b) => a + b[1], 0) || 1;
      const q = e.map(([, x]) => Math.round((x / sum) * 255));
      q[0] += 255 - q.reduce((a, b) => a + b, 0);
      for (let k = 0; k < 4; k++) { ji.push(e[k] ? e[k][0] : 0); jw.push(e[k] ? q[k] : 0); }
    }
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(ji, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(jw), 4, true));
  geo = mergeVertices(geo, 1e-4);
  const small = (name, Type, max) => {
    const a = geo.attributes[name];
    geo.setAttribute(name, new THREE.BufferAttribute(Type.from(a.array, (x) => Math.round(x * max)), a.itemSize, true));
  };
  small('normal', Int8Array, 127);
  small('uv', Uint16Array, 65535);
  const inverses = kept.map((b) => (bones.includes(b) ? mesh.skeleton.boneInverses[bones.indexOf(b)].clone() : b.matrixWorld.clone().invert()));
  // the bind pose is the pose at rest
  const world = new Map(kept.map((b, i) => [b, inverses[i].clone().invert()]));
  const copies = new Map(kept.map((b) => { const c = new THREE.Bone(); c.name = b.name; return [b, c]; }));
  const scene = new THREE.Group();
  for (const b of kept) {
    let p = b.parent; while (p && !copies.has(p)) p = p.parent;
    const m = world.get(b).clone();
    if (p) { m.premultiply(world.get(p).clone().invert()); copies.get(p).add(copies.get(b)); } else scene.add(copies.get(b));
    m.decompose(copies.get(b).position, copies.get(b).quaternion, copies.get(b).scale);
  }
  const out = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ name: 'player' }));
  out.name = 'body';
  scene.add(out);
  scene.updateMatrixWorld(true);
  out.bind(new THREE.Skeleton([...copies.values()], inverses), new THREE.Matrix4());
  return scene;
}

// ------------------------------------------------------------------ clips

const RATE = 24;
const BODY = /^Bip01(_(Pelvis|Spine\d?|Neck|Head|[LR]_(Thigh|Calf|Foot|Toe0|Clavicle|UpperArm|Forearm|Hand)))?$/;

function ownClip(name, file) {
  const src = fbx(file), clip = src.animations[0];
  const n = Math.round(clip.duration * RATE), times = Array.from({ length: n + 1 }, (_, i) => (i * clip.duration) / n), tracks = [];
  for (const t of clip.tracks) {
    const [bone, prop] = t.name.split('.');
    if (!BODY.test(bone) || prop === 'scale' || (prop === 'position' && bone !== 'Bip01')) continue;
    const it = t.createInterpolant(), values = [];
    for (const x of times) values.push(...it.evaluate(x));
    if (prop === 'position') { // the game moves the player: only what the hips do around the path is left
      const dx = values[n * 3] - values[0], dz = values[n * 3 + 2] - values[2];
      console.log(`  ${name}: ${clip.duration.toFixed(2)} s, ${(Math.hypot(dx, dz) / clip.duration).toFixed(0)} cm/s`);
      for (let i = 0; i <= n; i++) { values[i * 3] = 0; values[i * 3 + 2] = 0; }
    }
    tracks.push(prop === 'position' ? new THREE.VectorKeyframeTrack(t.name, times, values) : new THREE.QuaternionKeyframeTrack(t.name, times, values));
  }
  return new THREE.AnimationClip(name, clip.duration, tracks);
}

const PAIRS = { 'DEF-hips': 'Bip01', 'DEF-spine001': 'Bip01_Spine', 'DEF-spine002': 'Bip01_Spine1', 'DEF-spine003': 'Bip01_Spine2', 'DEF-neck': 'Bip01_Neck', 'DEF-head': 'Bip01_Head' };
for (const s of ['L', 'R']) Object.assign(PAIRS, { [`DEF-shoulder${s}`]: `Bip01_${s}_Clavicle`, [`DEF-upper_arm${s}`]: `Bip01_${s}_UpperArm`, [`DEF-forearm${s}`]: `Bip01_${s}_Forearm`,
  [`DEF-hand${s}`]: `Bip01_${s}_Hand`, [`DEF-thigh${s}`]: `Bip01_${s}_Thigh`, [`DEF-shin${s}`]: `Bip01_${s}_Calf`, [`DEF-foot${s}`]: `Bip01_${s}_Foot`, [`DEF-toe${s}`]: `Bip01_${s}_Toe0` });
const NEXT = { upper_arm: 'forearm', forearm: 'hand', thigh: 'shin', shin: 'foot', foot: 'toe' };

// Carries a clip over: each bone turns, from its pose at rest, as much as the same bone of the other skeleton. Limbs
// that do not point the same way at rest are first brought to the same direction.
function carried(name, from, clip, target) {
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); // it faces the other way
  const flip = new THREE.Matrix4().makeRotationFromQuaternion(turn);
  let skin = null; from.traverse((o) => { if (o.isSkinnedMesh && !skin) skin = o; });
  const rest = new Map();
  from.updateMatrixWorld(true);
  skin.skeleton.bones.forEach((b, i) => rest.set(b.name, flip.clone().multiply(skin.matrixWorld).multiply(skin.bindMatrixInverse).multiply(skin.skeleton.boneInverses[i].clone().invert())));
  const quat = (m) => { const q = new THREE.Quaternion(); m.decompose(new THREE.Vector3(), q, new THREE.Vector3()); return q; };
  const at = (m) => new THREE.Vector3().setFromMatrixPosition(m);
  target.updateMatrixWorld(true);
  const tb = {}; target.traverse((o) => { if (o.isBone) tb[o.name] = o; });
  const tRest = {}; for (const [k, b] of Object.entries(tb)) tRest[k] = b.matrixWorld.clone();
  // the skin of the source is not stored upright: its pose at rest is turned like the target's
  const upright = (get, hip, head, l, r) => {
    const up = at(get(head)).sub(at(get(hip))).normalize(), side = at(get(l)).sub(at(get(r)));
    const back = new THREE.Vector3().crossVectors(side, up).normalize();
    return new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, back), up, back);
  };
  const right = upright((n) => tRest[n], 'Bip01', 'Bip01_Head', 'Bip01_L_Thigh', 'Bip01_R_Thigh')
    .multiply(upright((n) => rest.get(n), 'DEF-hips', 'DEF-head', 'DEF-thighL', 'DEF-thighR').invert());
  for (const [k, m] of rest) rest.set(k, right.clone().multiply(m));
  const base = {};
  for (const [s, t] of Object.entries(PAIRS)) {
    let q = quat(tRest[t]);
    const m = s.match(/^DEF-(\w+)([LR])$/), nx = m && NEXT[m[1]];
    if (nx) {
      const a = at(rest.get(`DEF-${nx}${m[2]}`)).sub(at(rest.get(s))).normalize();
      const b = at(tRest[PAIRS[`DEF-${nx}${m[2]}`]]).sub(at(tRest[t])).normalize();
      q = new THREE.Quaternion().setFromUnitVectors(b, a).multiply(q);
    }
    base[s] = q;
  }
  const mixer = new THREE.AnimationMixer(from);
  mixer.clipAction(clip).play();
  const length = (get, x, y) => get(x).distanceTo(get(y));
  const scale = length((n) => at(tRest[n]), 'Bip01_L_Thigh', 'Bip01_L_Calf') / length((n) => at(from.getObjectByName(n).matrixWorld), 'DEF-thighL', 'DEF-shinL');
  const n = Math.round(clip.duration * RATE), times = [], rot = {}, hips = [];
  for (let i = 0; i <= n; i++) {
    const t = Math.min(clip.duration - 1e-4, (i * clip.duration) / n);
    mixer.setTime(t); from.updateMatrixWorld(true); times.push((i * clip.duration) / n);
    const worldQ = {};
    for (const [s, tn] of Object.entries(PAIRS)) {
      const now = quat(flip.clone().multiply(from.getObjectByName(s).matrixWorld));
      worldQ[tn] = now.multiply(quat(rest.get(s)).invert()).multiply(base[s]);
    }
    for (const tn of Object.values(PAIRS)) {
      let p = tb[tn].parent, q = null, local = new THREE.Quaternion();
      const between = [];
      while (p && p.isBone && !worldQ[p.name]) { between.unshift(p.quaternion); p = p.parent; }
      q = p && p.isBone ? worldQ[p.name].clone() : new THREE.Quaternion();
      for (const b of between) q.multiply(b);
      local = q.invert().multiply(worldQ[tn]);
      (rot[tn] ||= []).push(local);
    }
    const h = at(flip.clone().multiply(from.getObjectByName('DEF-hips').matrixWorld));
    hips.push(h.x * scale, h.y * scale, h.z * scale);
  }
  const tracks = Object.entries(rot).map(([b, qs]) => {
    for (let i = 1; i < qs.length; i++) if (qs[i].dot(qs[i - 1]) < 0) qs[i].set(-qs[i].x, -qs[i].y, -qs[i].z, -qs[i].w);
    return new THREE.QuaternionKeyframeTrack(b + '.quaternion', times, qs.flatMap((q) => q.toArray()));
  });
  if (!/death/.test(name)) for (let i = 0; i < hips.length; i += 3) { hips[i] = 0; hips[i + 2] = 0; }
  tracks.push(new THREE.VectorKeyframeTrack('Bip01.position', times, hips));
  mixer.uncacheRoot(from);
  return new THREE.AnimationClip(name, clip.duration, tracks);
}

// ------------------------------------------------------------------ all of it

let skeleton = null;
for (const [id, where] of Object.entries(CAST)) {
  const dir = path.join(LIB, 'Avatars', where), name = path.basename(where);
  const root = fbx(path.join(dir, 'Export', name + '.fbx'));
  let mesh = null; root.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  const names = [].concat(mesh.material).map((m) => m.name.replace(/^[mf]\d+_/, ''));
  const layout = atlas(id, path.join(dir, 'Textures'), names.filter((n) => !DROP.test(n)));
  const scene = reduce(root, mesh, names, layout);
  if (id === 'etudiant1') skeleton = scene;
  await write(id + '.glb', scene);
  const geo = scene.getObjectByName('body').geometry;
  const size = [id + '.glb', id + '.webp', id + '_n.webp'].map((f) => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + ' KB');
  console.log(id, geo.index.count / 3, 'triangles', geo.attributes.position.count, 'vertices', size.join(' + '), reduce.outside ? `${reduce.outside} UV outside` : '');
  reduce.outside = 0;
}

const A = path.join(LIB, 'Animations');
const old = await new GLTFLoader().parseAsync(buffer(path.join(ROOT, 'tools/characters/quaternius.glb')), '');
const oldClip = (n) => old.animations.find((c) => c.name.endsWith('|' + n));
const clips = [
  ownClip('idle', path.join(A, 'm_idle_neutral_01.max.fbx')),
  ownClip('walk', path.join(A, 'm_walk_neutral.max.fbx')),
  ownClip('run', path.join(A, 'm_run_neutral.max.fbx')),
  carried('crouch', old.scene, oldClip('Crouch_Idle_Loop'), skeleton),
  carried('crouchwalk', old.scene, oldClip('Crouch_Fwd_Loop'), skeleton),
  carried('jump', old.scene, oldClip('Jump_Loop'), skeleton),
  carried('death', old.scene, oldClip('Death01'), skeleton),
];
// a skeleton without a body carries them
const bare = new THREE.Group();
bare.add(skeleton.getObjectByName('Bip01').clone(true));
await write('moves.glb', bare, clips);
console.log('moves.glb', (fs.statSync(path.join(OUT, 'moves.glb')).size / 1024).toFixed(0), 'KB', os.EOL + clips.map((c) => c.name).join(' '));
