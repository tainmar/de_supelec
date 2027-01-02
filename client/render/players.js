// The players: characters from Microsoft Rocketbox (MIT), converted by tools/characters/build.mjs.
// T are students and teachers, CT are police. Legs play motion-captured clips; the chest, the head and the arms are
// posed by the code, so that both hands hold the weapon and it points exactly where the player aims.
// The space of a model: origin at the feet, facing -z, y up, units of the game.

import * as THREE from '/vendor/three.module.js';
import { GLTFLoader } from '/vendor/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from '/vendor/jsm/geometries/RoundedBoxGeometry.js';
import * as SkeletonUtils from '/vendor/jsm/utils/SkeletonUtils.js';
import { EQUIPMENT_FLAGS as F, WEAPONS } from '/shared/constants.js';
import { paper, pictureSentOnce } from './memory.js';
import { packed, fill, arrived, cutOrWrong } from './packed.js';
import { evening, dressBody, castShadow, otherColours } from './evening.js';
import { outfit, build, PLACES, COOK } from './looks.js';
import { maxSize } from './materials.js';
import { unfold, unfoldClips } from './folded.js';
import { Slice, biteOf, meal } from './pizza.js';
import { SEATED, ONCE } from '../seated.js';

const CAST = {
  1: ['etudiant1', 'prof1', 'etudiante', 'prof2', 'etudiant2', 'prof3'],
  2: ['police1', 'police2'],
};
const SCALE = 1 / 2.54; // the library is in centimetres
const DEG = Math.PI / 180;

// Where the grip is held, from the right shoulder (right, up, back), and where the left hand goes on the gun.
const HOLD = {
  rifle: { grip: [-3.2, -1.2, -11.5], left: [0, 1, -10], blade: 32 },
  awp: { grip: [-3.2, -1.2, -12], left: [0, 0.8, -10], blade: 32 },
  smg: { grip: [-3.4, -1.4, -12], left: [0, 0.6, -8], blade: 26 },
  pistol: { grip: [-6.4, -1.2, -21], left: [-0.6, -1.6, 0.4], blade: 6, both: true },
  grenade: { grip: [-2, -8, -14], left: null, blade: 18 },
  knife: { grip: [-3, -9, -14], left: null, blade: 18 },
};
function holdOf(id) {
  const kind = WEAPONS[id]?.kind;
  if (kind === 'sniper') return HOLD.awp;
  if (kind === 'shotgun' || kind === 'heavy') return HOLD.rifle;
  return HOLD[kind] || HOLD[id] || HOLD.pistol;
}

// What they hold: weapons.js, once a match has loaded it. Nobody holds a weapon on the campus.
let weapons = null;
export function armBodies(w) { weapons = w; }

const LOOPS = { idle: 1, walk: 140, run: 307, crouch: 1, crouchwalk: 95, jump: 1, brisk: 200, sprint: 584 }; // speed of the clip, cm/s

const V = '?v=7'; // to change with the files: browsers keep them for an hour

// Strides one goes through when speeding up on the campus: clip, its speed (cm/s), and when its left foot is in front (0 to 1)
const STRIDES = [['walk', 140, 0.2], ['brisk', 200, 0.22], ['run', 307, 0.25], ['sprint', 584, 0.72]];

// The bodies with fewer triangles, for those seen from further away (tools/characters/lighter.mjs): other lists of triangles over
// the same vertices, in the same file.
export async function levelsOf({ parser }, geometry) {
  const { lighter } = parser.json.extras ?? {};
  if (!lighter) return [geometry];
  const lists = new Uint16Array(await parser.getDependency('bufferView', lighter.view));
  return [geometry, ...lighter.levels.map(([start, count]) => {
    const g = new THREE.BufferGeometry();
    g.attributes = geometry.attributes;
    return g.setIndex(new THREE.BufferAttribute(lists.slice(start, start + count), 1));
  })];
}

const cast = { levels: new Map(), bodies: new Map(), clothes: new Map(), clips: new Map(), regions: null, heavy: false }, asked = new Map();
let later = null; // how the bodies of the campus are loaded, once there is all that dresses them: see askBody
const TALL = 1024; // pixels: the height of the pictures of the clothes. They are scaled down like the photos of the map

export function hasBody(name) { return cast.bodies.has(name); }

// The same, clothes included. At full size, those of all the bodies take 270 MB: they are only decoded and sent to the
// graphics card once somebody is about to be seen in them. Until then nothing shows of the body.
export function dressed(name) {
  if (!hasBody(name)) { askBody(name); return false; }
  wear(name);
  return cast.clothes.get(name).sent;
}

// One picture at a time, decoded aside: three.js would do it at the first sight of somebody, and stop everything for a third
// of a second on a phone.
let line = Promise.resolve();
function wear(name) {
  const c = cast.clothes.get(name);
  return c.sending ??= line = line.then(async () => {
    const how = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(maxSize < TALL && { resizeHeight: maxSize, resizeQuality: 'high' }) };
    for (const [texture, file] of c.pictures) {
      fill(texture, file.mipmaps ? file : await createImageBitmap(file, how));
      pictureSentOnce(texture, c.renderer);
    }
    c.pictures = null;
    c.sent = true;
  }).catch((e) => { console.warn('clothes unavailable', name, e); cast.bodies.delete(name); asked.delete(name); });
}

// The bodies of the campus come a few at a time, when somebody who has one is near: thirty of them would be long to wait for. On a
// phone, those of people who are not about to be drawn wait their turn, one after each pause. A phone that has to keep the pictures of the
// clothes uncompressed makes do with a few.
const FEW = 10, PAUSE = 2000, AT_ONCE = 3;
const STAND_INS = ['prof1', 'etudiant1']; // for those whose own body does not come, when nobody like them is there
const AGAIN = 10000, failed = new Map(); // ms before one that did not come is asked for again, and when that is: meanwhile the others come
let coming = 0, came = 0;
// False when this one will not come.
function askBody(name, soon = true) {
  if (!name || !later || (cast.heavy && cast.bodies.size >= FEW && !STAND_INS.includes(name))) return false;
  const now = soon || maxSize >= TALL || performance.now() - came >= PAUSE;
  if (coming < (soon ? AT_ONCE : 1) && !asked.has(name) && !(performance.now() < failed.get(name)) && now) {
    coming++;
    later(name).catch((e) => { cutOrWrong(e)('body unavailable', name, e); failed.set(name, performance.now() + AGAIN); }).finally(() => { coming--; came = performance.now(); });
  }
  return true;
}

// In a match everybody at once: nobody may be missing for a moment.
export function playersReady(team = 2) { return cast.clips.has('walk') && CAST[team === 2 ? 2 : 1].every(dressed) && CAST[1].every(dressed); }

// Is there a body for a player of the campus who has this look? Theirs, or that of another once one has waited for it long
// enough (ms).
const since = new Map();
export function visitorReady(look, patience = 8000) {
  if (!look || !cast.clips.has('walk')) return false;
  if (hasBody(look)) return true;
  if (!since.has(look)) since.set(look, performance.now());
  askBody(look);
  if (!later || performance.now() - since.get(look) < patience) return false;
  const other = bodyOf(look);
  return hasBody(other) || (askBody(other), false);
}

// Each file is only loaded once. teams: whose bodies are needed; looks: names of others; people: those of the campus as well, who
// come one after the other as one meets them.
export async function loadPlayers(renderer, { normals = true, teams = [1, 2], looks = [], people = false } = {}) {
  const gltf = new GLTFLoader();
  const dir = '/client/assets/models/players/';
  const picture = async (file, srgb) => {
    const small = await packed(dir + file + V, maxSize), res = small ?? await arrived(fetch(dir + file + V));
    if (!small && !res.ok) throw new Error(`${res.status} ${file}`);
    const t = new THREE.Texture();
    t.flipY = false;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return [t, small ?? await arrived(res.blob())];
  };
  const once = (name, work) => { if (!asked.has(name)) asked.set(name, work().catch((e) => { asked.delete(name); throw e; })); return asked.get(name); };
  const binary = async (file) => {
    const res = await arrived(fetch(dir + file + V));
    if (!res.ok) throw new Error(`${res.status} ${file}`);
    return arrived(res.arrayBuffer());
  };
  const clips = (file) => once(file, async () => {
    for (const { name, duration, tracks } of unfoldClips(await binary(file))) cast.clips.set(name, new THREE.AnimationClip(name, duration, tracks.map((t) => new (t.place ? THREE.VectorKeyframeTrack : THREE.QuaternionKeyframeTrack)(t.name, t.times, t.values))));
  });
  // Nobody can be drawn without these files: what the network loses once is asked for again, later and later.
  const surely = async (work, times = Infinity) => {
    for (let wait = 1000; ; wait = Math.min(wait * 2, 15000)) {
      try { return await work(); } catch (e) {
        if (--times <= 0) throw e;
        cutOrWrong(e)('asked for again', e);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  };
  const body = (name) => once(name, async () => {
    const [{ scene, parser }, ...pictures] = await Promise.all([binary(name + '.glb').then((file) => gltf.parseAsync(unfold(file), dir)), picture(name + '.webp', true), ...(normals ? [picture(name + '_n.webp', false)] : [])]);
    cast.heavy ||= maxSize < TALL && !pictures[0][1].mipmaps;
    // without its picture everything is transparent: alphaTest leaves nothing
    const material = new THREE.MeshStandardMaterial({ map: pictures[0][0], normalMap: pictures[1]?.[0] ?? null, alphaTest: 0.5, roughness: 0.78, metalness: 0, envMapIntensity: 0.7 });
    scene.traverse((o) => { if (o.isMesh) { o.material = material; o.frustumCulled = false; } });
    cast.levels.set(name, await levelsOf({ parser }, scene.getObjectByProperty('isSkinnedMesh', true).geometry));
    cast.clothes.set(name, { renderer, pictures, sending: null, sent: false });
    cast.bodies.set(name, scene);
  });
  // The clothes too, before anybody is seen, when they are scaled down (all of them fit then), or now: the player on the
  // campus, everybody in a game of Counter-Strike.
  const load = (now) => async (name) => { await body(name); if (now || maxSize < TALL) await wear(name); };
  const wanted = [people ? surely(() => clips('moves.glb')) : clips('moves.glb'), ...looks.map(load(people)), ...teams.flatMap((t) => CAST[t]).map(load(!people))];
  if (!people) { await Promise.all(wanted); return; }
  const [moves, ...bodies] = wanted, known = Promise.all([moves, ...bodies.map((b) => b.catch((e) => console.warn('body unavailable', e)))]);
  // where the clothes and the hair are in the pictures. Without it, everybody has those of the picture
  const regions = surely(() => once('regions', async () => {
    const [res, [sheet, file]] = await Promise.all([arrived(fetch(dir + 'regions.json' + V)), picture('regions.webp', false)]);
    if (!res.ok) throw new Error(`${res.status} regions.json`);
    const where = await res.json(), size = where.rows * 256;
    await known; // the player first
    const sent = line.then(async () => fill(sheet, file.mipmaps ? file : await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(maxSize < TALL && { resizeHeight: size * maxSize / TALL, resizeQuality: 'high' }) })));
    line = sent.catch(() => {});
    await sent;
    sheet.minFilter = THREE.LinearFilter; // no smaller copies: they would mix two characters
    sheet.generateMipmaps = false;
    pictureSentOnce(sheet, renderer);
    cast.regions = { sheet, ...where };
  }), 3).catch((e) => console.warn('everybody wears the same', e));
  await Promise.all([known, surely(() => clips('gestures.glb')), regions]);
  later = load(false);
  came = performance.now();
}

// The body for someone of the campus: theirs, or one that looks the same age when it is not there. id: their number, so that
// those who wait for theirs do not all look the same. worn: how many people in sight have each body; the least seen one is taken.
function bodyOf(name, id = Number(name.at(-1)) || 0, worn = null) {
  if (cast.bodies.has(name)) return name;
  if (name === 'cesal' && cast.bodies.has('prof2')) return 'prof2'; // grey hair at least
  const teacher = name.startsWith('prof'), like = (n) => (teacher ? n.startsWith('prof') : /^(eleve|etudiant)/.test(n)) && cast.bodies.has(n);
  const sent = [...cast.bodies.keys()].filter((n) => like(n) && cast.clothes.get(n).sent), list = sent.length ? sent : [...cast.bodies.keys()].filter(like);
  const times = (n) => worn?.get(n) ?? 0, least = Math.min(...list.map(times)), rarest = list.filter((n) => times(n) === least);
  return rarest.length ? rarest[id % rarest.length] : STAND_INS[teacher ? 0 : 1];
}
// Can anybody be drawn yet? Not before one knows where their clothes and their hair are: they would keep the colours of the picture.
export const peopleReady = () => !!later;
// The body to draw them with, or false. Asks for their own too. patient: they can still wait for it; soon: they are about to be drawn.
// On a slow network, rather somebody missing for a while than a crowd of copies.
const ALIKE = 2;
export function personReady(name, patient = false, soon = true, id = undefined, worn = null) {
  if (!later) return false;
  const coming = !hasBody(name) && askBody(name, soon);
  if (coming && patient) return false;
  const body = bodyOf(name, id, worn);
  return !(coming && worn?.get(body) >= ALIKE) && dressed(body) && body;
}

const ONCE_BACK = new Set(['talk', 'talk2', 'talk3', 'listen', 'laugh', 'phone', 'text', 'wait', ...SEATED]); // pieces of clips, played back and forth

// The clip of somebody who would do the same with the other hand, turned to the other side: 'write~' for 'write'. Across the body
// is the second axis of the root of the skeleton, and the third of every other bone.
const I = new THREE.Quaternion(1, 0, 0, 0), J = new THREE.Quaternion(0, 1, 0, 0), K = new THREE.Quaternion(0, 0, 1, 0), BACK = K.clone().invert();
export function mirrored(clip) {
  const q = new THREE.Quaternion();
  return new THREE.AnimationClip(clip.name + '~', clip.duration, clip.tracks.map((track) => {
    const values = track.values.slice(), bone = track.name.split('.')[0];
    if (track.getValueSize() === 3) for (let i = 0; i < values.length; i += 3) values[i] *= -1;
    else for (let i = 0; i < values.length; i += 4) {
      q.fromArray(values, i);
      (bone === 'Bip01' ? q.premultiply(I).multiply(J) : bone === 'Bip01_Pelvis' ? q.premultiply(J).multiply(K) : q.premultiply(K).multiply(BACK)).toArray(values, i);
    }
    return new track.constructor(track.name.replace(/_([LR])_/, (_, s) => (s === 'L' ? '_R_' : '_L_')), track.times, values);
  }));
}
function clipOf(name) {
  if (name.endsWith('~') && !cast.clips.has(name) && cast.clips.has(name.slice(0, -1))) cast.clips.set(name, mirrored(cast.clips.get(name.slice(0, -1))));
  return cast.clips.get(name) ?? cast.clips.get('idle');
}

// Soft shadow under the feet, or people seem to hover over a sunlit ground. See layShadow in evening.js.
let shadowMesh = null;
export function footShadow() {
  if (evening) return castShadow();
  if (!shadowMesh) {
    const x = paper(64, 64), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(0.45, 'rgba(0,0,0,.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const geo = new THREE.PlaneGeometry(38, 38).rotateX(-Math.PI / 2).translate(0, 0.7, 0);
    shadowMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(x.canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    shadowMesh.renderOrder = 1;
  }
  return shadowMesh.clone();
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), aimQ = new THREE.Quaternion();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const m1 = new THREE.Matrix4();

// Rotation that takes the axes of a hand (fingers, thumb) to the given ones.
function frame(fingers, thumb, out) {
  const f = v1.copy(fingers).normalize(), side = v2.crossVectors(f, thumb).normalize(), t = v3.crossVectors(side, f);
  return out.setFromRotationMatrix(m1.makeBasis(f, t, side));
}

const HAND = {
  R: { side: -1, fingers: new THREE.Vector3(-0.12, -0.3, -1), thumb: new THREE.Vector3(-0.1, 1, -0.3) },
  L: { side: 1, fingers: new THREE.Vector3(0.62, 0.3, -0.75), thumb: new THREE.Vector3(-0.75, 0.25, -0.55) },
  Lpistol: { side: 1, fingers: new THREE.Vector3(0.5, -0.25, -0.8), thumb: new THREE.Vector3(0.1, 1, -0.4) },
  slice: { side: -1, fingers: new THREE.Vector3(-0.62, 0.32, 0.3), thumb: new THREE.Vector3(-0.1, 0.7, 0.75) },
  Lfree: { side: 1, fingers: new THREE.Vector3(0.45, 0.35, -0.8), thumb: new THREE.Vector3(0.3, 0.9, 0.2) },
  Lunder: { side: 1, fingers: new THREE.Vector3(0.5, -0.45, -0.75), thumb: new THREE.Vector3(-0.35, 0.7, -0.6), elbow: new THREE.Vector3(-1, -0.1, 0.55) },
};

// On a bench press: up becomes along the bench, forward becomes up. LAID: the same turn, for a body that stood in the
// space of the model. SHOULDERS: how far along the bench they are, and how high.
const LYING = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), X, Y));
const LAID = LYING.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Y, -Math.PI)), NONE = new THREE.Quaternion();
const SHOULDERS = [5, 22.5];

// The bones of a body, and how an arm reaches a place.
class Bones {
  // Directions and lengths of the pose at rest, in the space of the model.
  measure() {
    this.root.updateMatrixWorld(true);
    const at = (n) => this.bones[n].getWorldPosition(new THREE.Vector3());
    const turn = (n) => this.bones[n].getWorldQuaternion(new THREE.Quaternion());
    this.rest = { Spine1: turn('Spine1'), Spine2: turn('Spine2'), Neck: turn('Neck'), Head: turn('Head') };
    for (const s of ['L', 'R']) {
      const p = { upper: `${s}_UpperArm`, fore: `${s}_Forearm`, hand: `${s}_Hand` };
      const a = at(p.upper), b = at(p.fore), c = at(p.hand), fingers = at(`${s}_Finger2`).sub(c), thumb = at(`${s}_Finger0`).sub(c);
      const arm = {
        ...p, l1: a.distanceTo(b), l2: b.distanceTo(c), d1: b.clone().sub(a).normalize(), d2: c.clone().sub(b).normalize(),
        q1: turn(p.upper), q2: turn(p.fore), qh: turn(p.hand), frame: frame(fingers, thumb, new THREE.Quaternion()).invert(),
      };
      // closed fingers: they turn from the fingers to the palm
      const f = fingers.clone().normalize(), palm = new THREE.Vector3().crossVectors(f, thumb).normalize().multiplyScalar(HAND[s].side);
      const axis = new THREE.Vector3().crossVectors(f, palm).normalize();
      const curl = (n, angle) => {
        const bone = this.bones[n];
        if (!bone) return null;
        const up = bone.parent.getWorldQuaternion(new THREE.Quaternion());
        return [bone, up.clone().invert().multiply(q1.setFromAxisAngle(axis, angle)).multiply(up).multiply(bone.quaternion)];
      };
      arm.fingers = [];
      for (let k = 1; k <= 4; k++) arm.fingers.push(curl(`${s}_Finger${k}`, 1.0), curl(`${s}_Finger${k}1`, 1.15));
      arm.fingers.push(curl(`${s}_Finger0`, 0.25), curl(`${s}_Finger01`, 0.45));
      arm.fingers = arm.fingers.filter(Boolean).map(([bone, q]) => [bone, q.clone(), bone.quaternion.clone()]);
      this.rest[s] = arm;
      const thigh = at(`${s}_Thigh`), knee = at(`${s}_Calf`), foot = at(`${s}_Foot`);
      this.rest[s + 'leg'] = {
        upper: `${s}_Thigh`, fore: `${s}_Calf`, l1: thigh.distanceTo(knee), l2: knee.distanceTo(foot), d1: knee.clone().sub(thigh).normalize(), d2: foot.clone().sub(knee).normalize(),
        q1: turn(`${s}_Thigh`), q2: turn(`${s}_Calf`), qf: turn(`${s}_Foot`),
      };
    }
  }

  // Rotation of a bone in the space of the model.
  turnOf(bone, out) {
    out.copy(bone.quaternion);
    for (let p = bone.parent; p && p !== this.root; p = p.parent) out.premultiply(p.quaternion);
    return out;
  }

  setTurn(bone, q) { bone.quaternion.copy(this.turnOf(bone.parent, q3).invert().multiply(q)); }

  placeOf(bone, out) {
    out.set(0, 0, 0);
    for (let p = bone; p && p !== this.root; p = p.parent) { p.updateMatrix(); out.applyMatrix4(p.matrix); }
    return out;
  }

  // How a limb bends to bring its end to a point: the directions of its two parts. pole: where the elbow or the knee points.
  limbTo(limb, to, pole) {
    to.sub(this.placeOf(this.bones[limb.upper], new THREE.Vector3()));
    const d = Math.min(limb.l1 + limb.l2 - 0.05, Math.max(2, to.length()));
    to.normalize();
    const cos = Math.max(-1, Math.min(1, (limb.l1 ** 2 + d ** 2 - limb.l2 ** 2) / (2 * limb.l1 * d)));
    pole.addScaledVector(to, -pole.dot(to)).normalize();
    const upper = to.clone().multiplyScalar(cos).addScaledVector(pole, Math.sqrt(1 - cos * cos));
    return { upper, fore: to.clone().multiplyScalar(d).addScaledVector(upper, -limb.l1).normalize() };
  }

  // Brings the palm of a hand to a point of the gun: the arm bends at the elbow to follow.
  hand(s, pose, point, aim) {
    const fingers = v2.copy(pose.fingers).normalize().applyQuaternion(aim).clone();
    const wrist = point.clone().applyQuaternion(aim).add(this.gun.position).addScaledVector(fingers, -3.1);
    this.armTo(s, wrist, pose, pose.elbow ? v3.copy(pose.elbow) : v3.set(s === 'R' ? 0.75 : -0.35, -1, 0.15), NONE, aim);
  }

  // Bends an arm to bring its wrist to a point. laid: how the body lies, from standing; aim: what the hand is turned with.
  armTo(s, wrist, pose, pole, laid, aim) {
    const b = this.bones, arm = this.rest[s], { upper, fore } = this.limbTo(arm, wrist, pole);
    const [d1, d2] = [arm.d1, arm.d2].map((d) => d.clone().applyQuaternion(laid)), [r1, r2, rh] = [arm.q1, arm.q2, arm.qh].map((q) => laid.clone().multiply(q));
    this.setTurn(b[arm.upper], q2.setFromUnitVectors(d1, upper).multiply(r1));
    const turned = frame(pose.fingers, pose.thumb, new THREE.Quaternion()).premultiply(aim).multiply(arm.frame).multiply(arm.qh);
    // the forearm takes half of the twist of the wrist
    const straight = q2.setFromUnitVectors(d2, fore).multiply(r2).clone();
    const wristTurn = turned.clone().multiply(rh.invert()).multiply(r2).multiply(straight.clone().invert());
    const along = v1.set(wristTurn.x, wristTurn.y, wristTurn.z).dot(fore);
    let twist = 2 * Math.atan2(along, wristTurn.w);
    if (twist > Math.PI) twist -= 2 * Math.PI; else if (twist < -Math.PI) twist += 2 * Math.PI;
    this.setTurn(b[arm.fore], straight.premultiply(q1.setFromAxisAngle(fore, twist * 0.5)));
    this.setTurn(b[arm.hand], turned);
  }
}

const bonesOf = (body) => { const bones = {}; body.traverse((o) => { if (o.isBone) bones[o.name.replace('Bip01_', '')] = o; }); return bones; };

// Someone of the campus: only plays clips. Their hands are empty, except for what carry() gives them.
export class Person extends Bones {
  // copy: how many people have the same body before them, see outfit() in looks.js
  // body: theirs, or the one personReady() found for them
  constructor(name, id, copy, body = bodyOf(name, id)) {
    super();
    this.root = new THREE.Group();
    wear(body);
    this.inner = SkeletonUtils.clone(cast.bodies.get(body));
    const { tall, broad } = build(id);
    this.tall = tall;
    this.inner.scale.set(SCALE * broad, SCALE * tall, SCALE * broad);
    this.inner.rotation.y = Math.PI;
    this.root.add(this.inner, this.shade = footShadow());
    dressBody(this.root);
    this.mixer = new THREE.AnimationMixer(this.inner);
    this.id = id;
    this.standIn = body !== name; // until theirs is loaded
    this.copy = this.standIn ? undefined : copy;
    this.wears = body;
    this.move = null;
    this.mesh = this.inner.getObjectByProperty('isSkinnedMesh', true);
    this.levels = cast.levels.get(body);
    this.colour();
  }

  // Their own colours, on the clothes of the picture.
  colour() {
    const { regions } = cast, known = this.wears === COOK.name && regions ? [0, ...COOK.was] : regions?.people[this.wears];
    if (!known || !evening) return;
    const [at, ...was] = known, { columns, rows, sheet } = regions;
    this.mesh.material = otherColours(this.mesh.material, { sheet, cell: [(at % columns) / columns, Math.floor(at / columns) / rows, 1 / columns, 1 / rows], was, now: outfit(this.id, this.wears, was, this.copy), places: PLACES[this.wears] });
  }

  // 0: the whole body. 1: only the head is whole. 2 and 3: with fewer triangles.
  detail(level) {
    const { levels } = this;
    this.mesh.geometry = levels[Math.min(level, levels.length - 1)];
    this.fromAfar?.(level >= 2); // the costume: objects/accessories.js
  }

  // fade: seconds to go from what they were doing to this
  do(name, speed, fade = 0.3) {
    if (name === 'run' && speed > 150 && cast.clips.has('sprint')) name = 'sprint';
    const a = this.mixer.clipAction(clipOf(name));
    if (name === 'walk' || name === 'run' || name === 'sprint') a.timeScale = Math.max(0.4, Math.min(2.2, speed / SCALE / LOOPS[name]));
    if (this.move === a) return;
    const plain = name.replace('~', ''), once = ONCE.has(plain);
    if (ONCE_BACK.has(plain)) a.setLoop(THREE.LoopPingPong, Infinity);
    if (once) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    a.reset().play();
    if (!once) a.time = (this.id * 1.7) % a.getClip().duration; // not all in step
    if (this.move) this.move.crossFadeTo(a, fade, false);
    this.move = a;
  }
  // Fit a costume in the pose at rest. The clip will then move it with its bone.
  attach(bone, piece) {
    this.bones ??= bonesOf(this.inner);
    piece.scale.copy(this.inner.scale).divideScalar(SCALE); // as broad and as tall as they are: a hat would stand off a shorter head
    this.root.add(piece);
    this.bones[bone].attach(piece);
    dressBody(piece);
  }

  // On a chair they are nearly all as tall, or their hands would be in the table or above it. k: 0 standing, 1 seated.
  settle(k) { this.inner.scale.y = SCALE * (1 + (this.tall - 1) * (1 - 0.8 * k)); }

  // Seconds that a clip lasts.
  lasts(name) { return clipOf(name).duration; }

  // The head goes towards somebody. yaw: rad from where the body faces, positive to their left, or null to stop.
  look(yaw, dt) {
    const want = yaw === null ? 0 : Math.max(-1.05, Math.min(1.05, yaw));
    this.gaze = (this.gaze ?? 0) + (want - (this.gaze ?? 0)) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.gaze) < 0.01) this.gaze = 0;
  }

  // A ball under the left arm, or a smaller object in the right hand.
  carry(thing, item = 'ball') {
    if (this.gun) return;
    // measured at rest, facing ahead
    const { root } = this, at = root.position.clone(), turn = root.quaternion.clone(), rest = bonesOf(cast.bodies.get(this.wears));
    this.bones ??= bonesOf(this.inner);
    for (const [name, bone] of Object.entries(this.bones)) { bone.position.copy(rest[name].position); bone.quaternion.copy(rest[name].quaternion); }
    root.position.set(0, 0, 0); root.quaternion.identity();
    this.measure();
    root.position.copy(at); root.quaternion.copy(turn);
    this.gun = thing; // what the hands go to
    this.item = item;
    root.add(thing);
    dressBody(thing);
    this.update(0);
  }

  update(dt) {
    this.mixer.update(dt);
    if (this.gaze) for (const [name, share] of [['Neck', 0.4], ['Head', 0.6]]) {
      const bone = (this.bones ??= bonesOf(this.inner))[name];
      this.setTurn(bone, q2.setFromAxisAngle(Y, this.gaze * share).multiply(this.turnOf(bone, q1)).clone());
    }
    if (!this.gun) return;
    if (this.item !== 'ball') {
      // Keep the glass upright and the keys hanging while the other arm gestures.
      const pint = this.item === 'pint';
      const offset = this.item === 'bouquet' ? v1.set(4, -4, -11) : v1.set(9, pint ? 3 : -6, pint ? -13 : -10);
      this.placeOf(this.bones.Spine1, this.gun.position).add(offset);
      for (const [bone, closed, open] of this.rest.R.fingers) bone.quaternion.copy(open).slerp(closed, pint ? 0.62 : 0.92);
      this.hand('R', HAND.R, v1.set(pint ? 2 : 0.35, 0, pint ? -0.5 : 0.55), aimQ.identity());
      return;
    }
    this.placeOf(this.bones.Spine1, this.gun.position).add(v1.set(-10, 0.5, -1)); // it moves with the chest
    for (const [bone, closed, open] of this.rest.L.fingers) bone.quaternion.copy(open).slerp(closed, 0.35);
    this.hand('L', HAND.Lunder, v1.set(-3.4, -2.6, -1.6), aimQ.identity());
  }
}

const packMat = new THREE.MeshStandardMaterial({ color: '#4a4f3a', roughness: 0.9 });
const kitMat = new THREE.MeshStandardMaterial({ color: '#2d3a55', roughness: 0.8 });
const PACK = new RoundedBoxGeometry(11, 15, 6, 3, 1.4), KIT = new RoundedBoxGeometry(6, 5, 3.4, 3, 1.4); // the same for all

export class CharacterModel extends Bones {
  // look: the character to be, on the campus; otherwise one of the team
  constructor(team, id = 0, look = null) {
    super();
    const names = look ? [bodyOf(look)] : CAST[team] || CAST[2], name = names[id % names.length];
    wear(name);
    this.standIn = !!look && name !== look; // until theirs is loaded
    this.team = team;
    this.root = new THREE.Group();
    this.inner = SkeletonUtils.clone(cast.bodies.get(name));
    this.inner.scale.setScalar(SCALE);
    this.inner.rotation.y = Math.PI; // the library faces +z
    this.root.add(this.inner);
    dressBody(this.root);
    this.bones = bonesOf(this.inner);
    this.measure();

    this.mixer = new THREE.AnimationMixer(this.inner);
    this.actions = {};
    for (const [name, clip] of cast.clips) this.actions[name] = this.mixer.clipAction(clip);
    this.actions.death.setLoop(THREE.LoopOnce, 1);
    this.actions.death.clampWhenFinished = true;
    this.move = null;
    this.play('idle', 0);
    this.actions.idle.time = (id * 1.7) % 8; // not all in step

    this.gun = new THREE.Group();
    this.root.add(this.gun);
    this.weapon = null;
    this.weaponKey = undefined;
    this.dead = false;
    this.legYaw = 0; this.backwards = false; this.quickest = 1.7; // how much faster than the clip the legs may go
    this.kick = 0; this.flinch = 0; this.flinchSide = 1; this.reload = 0; this.crouched = 0;

    const pack = (shape, mat, bone, at) => {
      const m = new THREE.Mesh(shape, mat);
      m.position.set(...at); this.root.add(m); this.root.updateMatrixWorld(true);
      this.bones[bone].attach(m);
      m.visible = false;
      return m;
    };
    this.bombPack = pack(PACK, packMat, 'Spine2', [0, 50, 7.5]);
    this.kitPack = pack(KIT, kitMat, 'Pelvis', [6.5, 37, 4]);
  }

  play(name, fade = 0.18) {
    if (this.move === name) return;
    const next = this.actions[name], prev = this.move && this.actions[this.move];
    next.reset().play();
    if (prev && fade > 0) prev.crossFadeTo(next, fade, false);
    else if (prev) prev.stop();
    this.move = name;
  }

  setWeapon(id, silenced = false) {
    const key = id + (silenced ? ':sil' : '');
    if (key === this.weaponKey) return;
    this.weaponKey = key;
    this.weaponId = id;
    if (this.weapon) this.gun.remove(this.weapon);
    this.weapon = id === 'c4' ? weapons?.studioHeld(id) : id ? weapons?.gunMesh(id, silenced) : null;
    if (this.weapon) this.gun.add(this.weapon);
  }

  // World position (three.js coords) of the held gun's muzzle, or null.
  muzzleWorld(out = new THREE.Vector3()) {
    if (!this.weapon || !this.weapon.userData.muzzle) return null;
    this.weapon.updateWorldMatrix(true, false);
    return this.weapon.localToWorld(out.fromArray(this.weapon.userData.muzzle));
  }

  fired() { this.kick = 1; }

  // A bullet touched them: the chest is thrown back.
  hurt() { this.flinch = 1; this.flinchSide = Math.random() < 0.5 ? -1 : 1; }

  // duck 0..1, horizontal speed, frame dt, view pitch (deg), on the ground, flags of the snapshot, and the direction
  // of the movement from the one of the view (rad, positive to the left)
  pose(duck, speed, dt, pitch, onground, flags = 0, heading = 0) {
    if (this.dead) { this.mixer.update(dt); return; }
    const moving = onground && speed > 15;
    // legs: turned towards the movement, played in reverse when going back
    const h = Math.atan2(Math.sin(heading), Math.cos(heading));
    if (moving) this.backwards = Math.abs(h) > (this.backwards ? 80 : 110) * DEG;
    let legs = !moving ? 0 : this.backwards ? h - Math.sign(h) * Math.PI : h;
    legs = Math.max(-62 * DEG, Math.min(62 * DEG, legs));
    this.legYaw += (legs - this.legYaw) * (1 - Math.exp(-dt * 11));
    const move = !onground ? 'jump' : duck > 0.5 ? (moving ? 'crouchwalk' : 'crouch') : !moving ? 'idle' : speed > 130 ? 'run' : 'walk';
    this.play(move, move === 'jump' ? 0.1 : 0.18);
    const a = this.actions[move];
    a.timeScale = LOOPS[move] === 1 ? 1 : Math.max(0.5, Math.min(this.quickest, speed / SCALE / LOOPS[move])) * (this.backwards ? -1 : 1);
    this.mixer.update(dt);
    this.inner.rotation.y = Math.PI + this.legYaw;

    this.kick *= Math.exp(-dt * 14);
    this.flinch *= Math.exp(-dt * 9);
    this.reload = flags & 4 ? this.reload + dt : 0;
    this.throwing = !!(flags & F.THROW);
    const windup = (flags & F.PIN) ? 1 : this.throwing ? -0.58 : 0;
    this.windup = THREE.MathUtils.damp(this.windup || 0, windup, this.throwing ? 20 : 10, dt);
    this.upper(pitch, holdOf(this.weaponId), !!this.weapon);
  }

  // Walks and runs with empty hands: the strides are blended by speed and kept in step, the whole body moves with them.
  // vel: game units/s; face: where the body points (deg), look: where the eyes do (deg), pitch of the view. Returns true when a foot lands.
  stroll(duck, vel, face, look, pitch, dt, onground) {
    const act = (n) => (this.actions[n] ??= cast.clips.has(n) ? this.mixer.clipAction(cast.clips.get(n)) : null);
    const s = (this.gait ??= { phase: 0, w: {}, speed: 0, face, lean: 0, bank: 0, turn: 0, air: 0 });
    if (this.move) {
      this.mixer.stopAllAction();
      if (this.move === 'lie') { this.inner.position.set(0, 0, 0); this.fingers(false); }
      this.move = null;
    }
    const cm = Math.hypot(vel[0], vel[1]) / SCALE, ease = (k) => 1 - Math.exp(-dt * k), want = {};
    const was = s.speed;
    s.speed += (cm - s.speed) * ease(14);
    s.air = onground ? 0 : s.air + dt;
    let rate = 0;
    if (s.air > 0.12) want.jump = 1; // not for a step
    else {
      const go = Math.min(1, s.speed / 70), low = duck > 0.5;
      want[low ? 'crouch' : 'idle'] = 1 - go;
      if (low) { want.crouchwalk = go; rate = s.speed / LOOPS.crouchwalk / (act('crouchwalk')?.getClip().duration || 1); } else {
        const list = STRIDES.filter(([n]) => act(n));
        let i = 0;
        while (i < list.length - 2 && s.speed > list[i + 1][1]) i++;
        const a = list[i], b = list[i + 1], f = Math.max(0, Math.min(1, (s.speed - a[1]) / (b[1] - a[1])));
        want[a[0]] = (1 - f) * go; want[b[0]] = f * go;
        const length = ([n, v]) => v * act(n).getClip().duration; // cm covered in one cycle
        rate = s.speed / (length(a) * (1 - f) + length(b) * f);
      }
    }
    rate = Math.min(rate, 2.45); // no legs spin faster than that: beyond, the strides get longer
    const before = s.phase;
    s.phase = (s.phase + rate * dt) % 1;
    const front = Object.fromEntries(STRIDES.map(([n, , at]) => [n, at]));
    let sum = 0;
    for (const n of ['idle', 'crouch', 'jump', 'crouchwalk', 'walk', 'brisk', 'run', 'sprint']) {
      s.w[n] = (s.w[n] ?? want[n] ?? 0) + ((want[n] ?? 0) - (s.w[n] ?? want[n] ?? 0)) * ease(n === 'jump' ? 16 : 13);
      if (s.w[n] < 0.004) s.w[n] = 0;
      sum += s.w[n];
    }
    for (const [n, w] of Object.entries(s.w)) {
      const a = act(n);
      if (!a) continue;
      if (!w) { if (a.isRunning()) a.stop(); continue; }
      if (!a.isRunning() && !a.phased) a.reset().play();
      a.play();
      a.setEffectiveWeight(w / (sum || 1));
      if (n in front || n === 'crouchwalk') { a.phased = true; a.setEffectiveTimeScale(0); a.time = ((s.phase + (front[n] ?? 0)) % 1) * a.getClip().duration; }
    }
    this.mixer.update(dt);

    // the weight goes forward when speeding up, back when stopping, and inside the turns
    const gain = dt > 0 ? (s.speed - was) / dt : 0, spin = dt > 0 ? ((((face - s.face) % 360) + 540) % 360 - 180) / dt : 0;
    s.face = face;
    s.turn += (Math.max(-260, Math.min(260, spin)) - s.turn) * ease(9);
    s.lean += (Math.max(-7, Math.min(9, gain * 0.006)) - s.lean) * ease(7);
    s.bank += (Math.max(-13, Math.min(13, s.turn * s.speed * 0.00012)) - s.bank) * ease(8);
    this.inner.quaternion.setFromAxisAngle(X, -s.lean * DEG).multiply(q1.setFromAxisAngle(v1.set(0, 0, 1), s.bank * DEG)).multiply(q2.setFromAxisAngle(Y, Math.PI));

    // the head goes where one looks, as far as a neck can
    const aside = (((look - face) % 360) + 540) % 360 - 180, yaw = Math.abs(aside) > 115 ? 0 : Math.max(-55, Math.min(55, aside));
    s.head = (s.head ?? 0) + (yaw - (s.head ?? 0)) * ease(6);
    s.nod = (s.nod ?? 0) + (Math.max(-25, Math.min(25, pitch)) - (s.nod ?? 0)) * ease(8);
    for (const [bone, share] of [['Neck', 0.4], ['Head', 0.6]]) {
      const turned = this.turnOf(this.bones[bone], new THREE.Quaternion());
      q2.setFromAxisAngle(Y, s.head * share * DEG).multiply(q1.setFromAxisAngle(X, -s.nod * share * DEG));
      this.setTurn(this.bones[bone], q2.clone().multiply(turned));
    }
    // each foot lands a little after it was the furthest in front, which is at phase 0 and one half
    const passed = (at) => rate > 0 && (before <= at ? s.phase > at || s.phase < before : s.phase > at && s.phase < before);
    return !s.air && s.speed > 60 && (passed(0.07) || passed(0.57));
  }

  // Eats a slice of pizza taken age ms ago, over whatever the body is doing: after stroll(). Returns true when a bite is taken.
  eat(age) {
    const m = meal(age), { bones: b } = this, arm = this.rest.R;
    if (!m) {
      if (this.slice?.visible) { this.slice.show(null); for (const [bone, , open] of arm.fingers) bone.quaternion.copy(open); this.bites = 0; }
      return false;
    }
    if (!this.slice) this.gun.add(this.slice = new Slice());
    this.slice.show(m.bites);
    // from in front of the chest to the mouth, the tip first
    const head = this.placeOf(b.Head, v4).clone(), turn = this.turnOf(b.Head, new THREE.Quaternion()).multiply(q1.copy(this.rest.Head).invert());
    const bite = biteOf(m.left), mouth = bite.at.applyQuaternion(turn).add(head);
    this.gun.position.set(4.5, -12, -12.5).add(head).lerp(mouth, m.near);
    this.gun.quaternion.identity().slerp(turn, m.near).multiply(q1.setFromAxisAngle(X, 0.3 + (bite.tilt - 0.3) * m.near));
    const before = [arm.upper, arm.fore, arm.hand].map((n) => b[n].quaternion.clone());
    this.hand('R', HAND.slice, v1.set(0, -0.4, 0.6), this.gun.quaternion);
    [arm.upper, arm.fore, arm.hand].forEach((n, i) => b[n].quaternion.slerp(before[i], 1 - m.arm));
    for (const [bone, closed, open] of arm.fingers) bone.quaternion.slerpQuaternions(open, closed, 0.55 * m.arm);
    const bitten = m.bites > (this.bites ?? 0);
    this.bites = m.bites;
    return bitten;
  }

  upper(pitch, hold, armed) {
    const b = this.bones, r = this.rest;
    const lean = this.flinch * 16 * DEG;
    // chest: mostly the pose of the shooter, with a little of the movement of the clip
    const chest = (bone, share, keep) => {
      q1.setFromAxisAngle(Y, (armed ? -hold.blade * DEG : 0) * share + this.flinch * 0.15 * this.flinchSide);
      q2.setFromAxisAngle(X, -pitch * DEG * 0.55 * share + lean * share - (armed ? 5 * DEG : 0));
      aimQ.copy(q2).multiply(q1).multiply(r[bone]);
      this.setTurn(b[bone], this.turnOf(b[bone], q1).slerp(aimQ, keep));
    };
    chest('Spine1', 0.5, 0.65);
    chest('Spine2', 1, 0.85);
    // the head looks where the player aims, cheek on the stock
    q2.setFromAxisAngle(X, -pitch * DEG * 0.85 + lean * 0.6);
    aimQ.copy(q2).multiply(r.Neck);
    this.setTurn(b.Neck, this.turnOf(b.Neck, q1).slerp(aimQ, 0.6));
    aimQ.copy(q2).multiply(r.Head);
    if (armed && hold.blade > 20) aimQ.premultiply(q1.setFromAxisAngle(v1.set(0, 0, -1), 9 * DEG));
    this.setTurn(b.Head, aimQ);
    this.fingers(armed);
    if (!armed) return;

    // the weapon turns with the view around the right shoulder
    const reload = this.reload ? Math.min(1, this.reload * 5) : 0;
    aimQ.setFromAxisAngle(X, (-pitch + this.kick * 4 - reload * 14) * DEG);
    if (reload) aimQ.multiply(q1.setFromAxisAngle(v1.set(0, 0, 1), -reload * 18 * DEG));
    const shoulder = this.placeOf(b[r.R.upper], v4);
    const back = this.weaponId === 'knife' ? -7 : 1.6;
    this.gun.position.set(hold.grip[0], hold.grip[1], hold.grip[2] + this.kick * back).applyQuaternion(aimQ).add(shoulder);
    // Drive the grip, then solve the elbows and wrists for the same pose.
    if (hold === HOLD.grenade) {
      const wind = Math.max(0, this.windup), follow = Math.max(0, -this.windup);
      this.gun.position.add(v1.set(6 * wind, 14 * wind + 11 * follow, 16 * wind - 15 * follow));
      aimQ.multiply(q1.setFromAxisAngle(X, wind * 0.55));
    }
    const guard = this.guard?.visible;
    if (guard) {
      const u = this.raised;
      this.gun.position.add(v1.set(4 + 2 * u, -10 * u, 13 * u));
    }
    this.gun.quaternion.copy(aimQ);
    this.hand('R', HAND.R, v1.set(0, -1.2, 1.2), aimQ);
    if (guard) {
      const grip = v1.set(-5.9, -3, 3.1).applyQuaternion(this.guard.quaternion).add(this.guard.position);
      grip.sub(this.gun.position).applyQuaternion(q1.copy(this.guard.quaternion).invert());
      this.hand('L', HAND.L, grip, this.guard.quaternion);
    } else if (this.weaponId === 'elite' && this.weapon.name === 'p_elite') {
      this.hand('L', HAND.Lpistol, v1.set(-11, -1.2, 1.2), aimQ);
    } else if (!hold.left) this.hand('L', HAND.Lfree, v1.set(-9, -1, 1), aimQ);
    else {
      const p = v1.fromArray(hold.left);
      if (reload) { // the hand goes to the belt for a magazine and brings it to the gun, again and again
        const k = 0.5 - 0.5 * Math.cos(this.reload * 4.2);
        p.lerp(v2.set(-0.5, -3, -3), Math.min(1, this.reload * 4)).lerp(v2.set(-6, -15, 7), k);
      }
      this.hand('L', hold.both ? HAND.Lpistol : HAND.L, p, aimQ);
    }
  }

  fingers(closed) {
    for (const s of ['L', 'R']) for (const [bone, shut, open] of this.rest[s].fingers) bone.quaternion.copy(closed && !(s === 'R' && this.throwing) ? shut : open);
  }

  // On the back on a bench press, both hands on the bar. The space of the model is that of the bench here: origin on the
  // floor under its middle, the head towards +x. bar: where the middle of the bar is, [along the bench, height].
  lie(bar, dt) {
    const { bones: b, rest: r } = this;
    if (this.move !== 'lie') {
      this.mixer.stopAllAction();
      this.actions.idle.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
      this.gait = null;
      this.move = 'lie';
    }
    this.mixer.update(dt);
    this.inner.quaternion.copy(LYING);
    this.inner.position.set(0, 0, 0);
    const middle = this.placeOf(b.L_UpperArm, new THREE.Vector3()).add(this.placeOf(b.R_UpperArm, v4)).multiplyScalar(0.5);
    this.inner.position.set(SHOULDERS[0] - middle.x, SHOULDERS[1] - middle.y, -middle.z);
    this.fingers(true);
    for (const s of ['L', 'R']) {
      const side = s === 'R' ? -1 : 1, leg = r[s + 'leg'];
      const { upper, fore } = this.limbTo(leg, new THREE.Vector3(-31, 4, side * 11), v3.set(-1, 1, side * 0.35));
      this.setTurn(b[leg.upper], q2.setFromUnitVectors(v1.copy(leg.d1).applyQuaternion(LAID), upper).multiply(LAID).multiply(leg.q1));
      this.setTurn(b[leg.fore], q2.setFromUnitVectors(v1.copy(leg.d2).applyQuaternion(LAID), fore).multiply(LAID).multiply(leg.q2));
      this.setTurn(b[`${s}_Foot`], q2.setFromAxisAngle(Y, Math.PI / 2).multiply(leg.qf)); // flat on the floor, the toes away from the head
      const fingers = new THREE.Vector3(-0.35, 1, 0).normalize(), wrist = new THREE.Vector3(bar[0] + 0.9, bar[1], side * 13).addScaledVector(fingers, -3.1);
      this.armTo(s, wrist, { fingers, thumb: v4.set(0, 0, -side).clone() }, v3.set(-0.55, -0.6, side), LAID, NONE);
    }
  }

  die() {
    this.dead = true;
    if (this.guard) this.guard.visible = false;
    this.setWeapon(null);
    this.mixer.stopAllAction();
    this.inner.rotation.y = Math.PI;
    this.actions.death.reset().play();
  }

  update(dt) { this.mixer.update(dt); }
}
