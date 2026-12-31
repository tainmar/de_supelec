// Procedural low-poly player models, weapon models (world + first person), items.
// Model space: three.js units == Quake units; y up. Player group origin = feet.

import * as THREE from '/vendor/three.module.js';
import { studioView, hasStudio, studioHeld } from './studio.js';
import { sidearm } from './sidearms.js';
import { rifle } from './rifles.js';
import { hands } from './hands.js';
import { extraGun, worldGun } from './arsenal.js';
import { GRENADES, THROW_WINDUP, THROW_RECOVERY, SHIELD_TIME } from '/shared/constants.js';
import { equipment } from './equipment.js';
import { flashTexture } from './effects.js';

export function firstPersonModel(id, silenced = false) {
  return equipment(id) || extraGun(id) || rifle(id) || sidearm(id, silenced);
}

const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, ...opts });
    matCache.set(key, m);
  }
  return m;
}

function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y, z);
  return m;
}

function cyl(r, h, color, x = 0, y = 0, z = 0, seg = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat(color));
  m.position.set(x, y, z);
  return m;
}

// ------------------------------------------------------------------ weapons
// Weapon meshes point along -z (forward), grip at origin.

export function weaponMesh(id) {
  if (GRENADES.includes(id)) return equipment(id);
  const g = new THREE.Group();
  switch (id) {
    case 'ak47': {
      g.add(box(1.6, 2.2, 18, '#2b2b2b', 0, 0.6, -6)); // receiver + barrel shroud
      g.add(box(1.8, 2.0, 7, '#6b3d1f', 0, 0.2, -11)); // wooden handguard
      g.add(cyl(0.35, 8, '#1d1d1d', 0, 1.0, -19).rotateX(Math.PI / 2));
      g.add(box(1.4, 6, 2.6, '#2a2a2a', 0, -3.2, -4).rotateX(-0.35)); // curved mag
      g.add(box(1.4, 3.6, 1.8, '#5a3219', 0, -2.2, 1.2).rotateX(0.25)); // grip
      g.add(box(1.6, 2.6, 8, '#6b3d1f', 0, -0.3, 6)); // stock
      break;
    }
    case 'm4a1': {
      g.add(box(1.6, 2.4, 16, '#1e1f20', 0, 0.6, -5));
      g.add(box(2.0, 2.2, 7, '#2a2b2c', 0, 0.4, -10));
      g.add(cyl(0.35, 9, '#151515', 0, 0.9, -18).rotateX(Math.PI / 2));
      g.add(box(0.8, 1.6, 4, '#151515', 0, 2.4, -3)); // carry handle
      g.add(box(1.4, 5, 2.4, '#202020', 0, -2.8, -4).rotateX(-0.15));
      g.add(box(1.4, 3.6, 1.8, '#1a1a1a', 0, -2.2, 1.2).rotateX(0.25));
      g.add(box(1.6, 2.6, 7, '#1e1f20', 0, -0.2, 5.5));
      break;
    }
    case 'awp': {
      g.add(box(1.8, 2.6, 18, '#3e5a3a', 0, 0.4, -4));
      g.add(cyl(0.45, 14, '#1a1a1a', 0, 0.9, -19).rotateX(Math.PI / 2));
      g.add(cyl(1.0, 9, '#111', 0, 3.2, -4).rotateX(Math.PI / 2)); // scope
      g.add(box(1.4, 4, 2.6, '#222', 0, -2.4, -2));
      g.add(box(1.8, 3.4, 9, '#3e5a3a', 0, -0.8, 8));
      break;
    }
    case 'mp5': {
      g.add(box(1.6, 2.4, 12, '#1c1c1c', 0, 0.5, -3));
      g.add(cyl(0.4, 4, '#111', 0, 0.8, -10.5).rotateX(Math.PI / 2));
      g.add(box(1.2, 6, 1.6, '#202020', 0, -3.2, -4).rotateX(-0.25));
      g.add(box(1.4, 3.4, 1.8, '#1a1a1a', 0, -2.0, 1.5).rotateX(0.25));
      g.add(box(1.2, 1.2, 6, '#1a1a1a', 0, 0.4, 5.5));
      break;
    }
    case 'deagle': {
      g.add(box(1.4, 2.4, 9, '#9a9a96', 0, 0.8, -2.5));
      g.add(box(1.4, 4, 2.2, '#2a2a2a', 0, -1.6, 0.6).rotateX(0.25));
      break;
    }
    case 'usp':
    case 'glock': {
      const c = id === 'usp' ? '#2c2c2c' : '#262626';
      g.add(box(1.3, 2.0, 7, c, 0, 0.7, -2));
      g.add(box(1.3, 3.6, 2.0, '#1d1d1d', 0, -1.4, 0.6).rotateX(0.25));
      break;
    }
    case 'knife': {
      g.add(box(0.6, 1.6, 8, '#c8ccd0', 0, 0.4, -5.5, { emissive: '#111' }));
      g.add(box(1.0, 1.8, 4, '#1b1b1b', 0, 0, 0.5));
      break;
    }
    case 'c4': {
      g.add(box(4.5, 2.4, 7, '#5f5a3d', 0, 0, 0));
      g.add(box(2.6, 0.4, 2, '#0e2a0e', 0, 1.3, -1));
      const led = box(0.5, 0.5, 0.5, '#ff2020', 1.3, 1.4, 1.8, { emissive: '#ff0000' });
      led.name = 'led';
      g.add(led);
      g.add(box(4.6, 0.5, 0.5, '#c22', 0, 0.2, 2.5));
      break;
    }
    default:
      return worldGun(id) || g;
  }
  return g;
}

// ------------------------------------------------------------------ players

const TEAM_STYLE = {
  1: { body: '#7d6544', pants: '#4e4436', head: '#262626', accent: '#8b2a20', skin: '#b98c6a' },
  2: { body: '#2f3f63', pants: '#283246', head: '#3b4a37', accent: '#9aa7b8', skin: '#d0a582' },
};

export class PlayerModel {
  constructor(team) {
    const st = TEAM_STYLE[team] || TEAM_STYLE[2];
    this.root = new THREE.Group();
    this.team = team;

    // hips pivot at y = 32 (standing). Legs = thigh + shin so the crouch can fold them.
    this.hips = new THREE.Group();
    this.root.add(this.hips);

    const makeLeg = (x) => {
      const thigh = new THREE.Group();
      thigh.position.set(x, 0, 0);
      thigh.add(box(7.2, 16, 7.8, st.pants, 0, -8, 0));
      const knee = new THREE.Group();
      knee.position.set(0, -16, 0);
      knee.add(box(6.8, 16, 7.2, st.pants, 0, -8, 0));
      knee.add(box(7.5, 4, 10, '#1a1a1a', 0, -14, -1.5));
      thigh.add(knee);
      this.hips.add(thigh);
      return { thigh, knee };
    };
    this.legL = makeLeg(-4.6);
    this.legR = makeLeg(4.6);

    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    this.torso.add(box(19, 26, 11, st.body, 0, 13, 0));
    this.torso.add(box(19.5, 6, 11.5, st.accent, 0, 20, 0)); // vest/shoulders band
    if (team === 2)
      this.torso.add(box(14, 14, 3, '#3a4636', 0, 12, -6.5)); // CT armor plate
    else this.torso.add(box(12, 10, 3, '#5d4a30', 0, 10, -6.5));

    this.bombPack = box(9, 10, 4, '#5f5a3d', 0, 14, 7.5);
    this.bombPack.visible = false;
    this.torso.add(this.bombPack);
    this.kitPack = box(6, 5, 3, '#a0a020', 6, 2, 6);
    this.kitPack.visible = false;
    this.torso.add(this.kitPack);

    this.neck = new THREE.Group();
    this.neck.position.set(0, 26, 0);
    this.torso.add(this.neck);
    this.head = new THREE.Group();
    this.head.position.set(0, 6.5, 0);
    this.neck.add(this.head);
    this.head.add(box(11, 12, 11, team === 1 ? st.head : st.skin, 0, 0, 0));
    if (team === 2) {
      this.head.add(box(12.5, 5, 12.5, st.head, 0, 5, 0.5)); // helmet
      this.head.add(box(9, 2.2, 1, '#222', 0, 0.8, -5.6)); // goggles band
    } else {
      this.head.add(box(9, 2.6, 1, st.skin, 0, 1.2, -5.6)); // eye slit of balaclava
      this.head.add(box(6, 1, 1.2, '#111', 0, 1.2, -5.8));
    }

    // arms, holding the weapon forward
    this.arms = new THREE.Group();
    this.arms.position.set(0, 21, 0);
    this.torso.add(this.arms);
    this.arms.add(box(5, 5, 16, st.body, -6, -2, -7), box(5, 5, 16, st.body, 6, -2, -7));
    this.arms.add(box(4, 4, 4, st.skin, -4, -2, -15), box(4, 4, 4, st.skin, 4, -2, -15));
    this.weaponHolder = new THREE.Group();
    this.weaponHolder.position.set(2, -1, -14);
    this.arms.add(this.weaponHolder);
    this.weaponId = null;

    this.hips.position.y = 32;
    this.walkPhase = 0;
  }

  setWeapon(id) {
    if (id === this.weaponId) return;
    this.weaponId = id;
    this.weaponHolder.clear();
    this.weapon = id ? studioHeld(id) || weaponMesh(id) : null;
    if (this.weapon) this.weaponHolder.add(this.weapon);
  }

  // duck: 0..1, speed: horizontal u/s, dt, pitch degrees.
  // Matches shared/hitzones.js: standing head centre 64.5 above the feet, ducked 30.
  pose(duck, speed, dt, pitch, onground) {
    const stride = Math.min(1, speed / 250);
    this.walkPhase += dt * (speed / 30);
    const swing = Math.sin(this.walkPhase) * 0.6 * stride * (onground ? 1 : 0);
    const L = THREE.MathUtils.lerp;
    const hipY = L(32, 6, duck);
    this.hips.position.set(0, hipY, L(0, 9, duck));
    const lean = L(0, 0.5, duck);
    this.torso.rotation.x = -lean;
    this.torso.scale.y = L(1, 0.8, duck);
    // Rotation about x: positive brings the knee forward (-z); the shin then folds back (negative).
    const thighA = L(0, 1.48, duck);
    const kneeY = hipY - 16 * Math.cos(thighA);
    const shinA = Math.acos(Math.max(-1, Math.min(1, kneeY / 16)));
    const air = onground ? 0 : 1;
    this.legL.thigh.rotation.x = thighA + swing * (1 - duck) + air * 0.5;
    this.legR.thigh.rotation.x = thighA - swing * (1 - duck) + air * 0.2;
    this.legL.knee.rotation.x = -(thighA + shinA) * duck - Math.max(0, -swing) * 0.7 - air * 0.8;
    this.legR.knee.rotation.x = -(thighA + shinA) * duck - Math.max(0, swing) * 0.7 - air * 0.4;
    const p = THREE.MathUtils.degToRad(pitch);
    this.arms.rotation.x = -p * 0.85 + lean;
    this.head.rotation.x = -p * 0.4 + lean;
  }
}

// ------------------------------------------------------------------ first-person viewmodel

export class ViewModel {
  constructor() {
    this.root = new THREE.Group();
    this.holder = new THREE.Group();
    this.root.add(this.holder);
    this.id = null;
    this.kick = 0;
    this.cycle = 0;
    this.swing = 0;
    this.reloadT = 0;
    this.deployT = 0;
    this.flash = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 7),
      new THREE.MeshBasicMaterial({
        color: '#ffd9a0',
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        map: flashTexture(),
        toneMapped: false,
      }),
    );
    this.flash.visible = false;
    this.root.add(this.flash);
    this.flashLight = new THREE.PointLight(0xffb561, 0, 21, 2);
    this.root.add(this.flashLight);
    this.flashTime = 0;
    this.muzzle = new THREE.Vector3(0, 1, -20);
  }

  set(id, team, silenced = false, shield = false) {
    const imported = hasStudio(id);
    const key = id + ':' + team + ':' + shield + ':' + (imported ? 'studio' : silenced && id !== 'm4a1' ? 1 : 0);
    if (key === this.key) {
      if (this.studio) this.studio.silenced = silenced;
      return;
    }
    this.key = key;
    const sameGun = id === this.id;
    this.id = id;
    this.holder.clear();
    if (this.guard) this.root.remove(this.guard);
    this.guard = this.grenade = null;
    if (id && shield) {
      this.guard = equipment('shield');
      if (!imported) {
        const left = hands('elite', team);
        left.scale.x = -0.721;
        left.scale.y = left.scale.z = 0.721;
        left.position.set(1.62, -0.48, 0.378);
        this.guard.add(left);
      }
      this.guard.traverse((o) => {
        if (o.isMesh && o.name !== 'visor') o.castShadow = o.receiveShadow = true;
      });
      this.root.add(this.guard);
    }
    this.flashTime = this.kick = this.cycle = 0;
    this.view = this.rigs = null;
    this.firingSide = 0;
    this.bolt = this.slide = this.mag = this.support = this.suppressor = null;
    this.studio = imported ? studioView(id) : null;
    if (!id) return;
    if (this.studio) {
      this.studio.start(silenced);
      this.holder.position.set(0, 0, 0);
      this.holder.rotation.set(0, 0, 0);
      this.holder.add(this.studio.mesh);
      return;
    }
    const g = new THREE.Group();
    // The first-person rigs are independent of the shared world models.
    const model = firstPersonModel(id, silenced);
    this.view = model.userData.view;
    if (model.userData.muzzle) this.muzzle.fromArray(model.userData.muzzle);
    if (GRENADES.includes(id)) {
      this.grenade = model;
      this.closed = hands(id, team);
      this.open = hands('open', team);
      this.pull = hands('elite', team);
      this.pull.scale.set(-0.86, 0.86, 0.86);
      this.ring = model.getObjectByName('ring');
      this.ringRest = this.ring.position.clone();
      g.add(this.grenade, this.closed, this.open, this.pull);
    } else if (id === 'elite') {
      const right = new THREE.Group();
      right.add(model, hands(id, team));
      const left = right.clone();
      left.scale.x = -1;
      this.rigs = [right, left];
      for (const rig of this.rigs) rig.userData.slide = rig.getObjectByName('slide');
      g.add(right, left);
    } else g.add(model, hands(shield && id !== 'knife' ? 'elite' : id, team));
    g.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    this.holder.add(g);
    this.slide = g.getObjectByName('slide');
    this.bolt = g.getObjectByName('bolt');
    this.mag = g.getObjectByName('magazine');
    this.support = g.getObjectByName('support');
    this.suppressor = g.getObjectByName('suppressor');
    if (this.suppressor) this.muzzleZ = this.muzzle.z;
    this.pump = g.getObjectByName('foregrip');
    this.cassette = g.getObjectByName('cassette');
    this.lid = g.getObjectByName('lid');
    this.belt = g.getObjectByName('belt');
    this.bin = g.getObjectByName('bin');
    if (this.support) this.rest = this.support.position.clone();
    if (this.mag) {
      this.socket = this.mag.position.clone();
    }
    if (!sameGun) {
      // a silencer change keeps the current lowering animation going
      this.deployT = 1;
      this.reloadT = 0;
    }
  }

  // silenced: no muzzle flash (as in CS)
  fire(silenced = false, clipLeft) {
    this.studio?.fire(clipLeft);
    if (this.rigs) this.firingSide = 1 - this.firingSide;
    this.kick = 1;
    this.cycle = 1;
    if (this.id !== 'knife' && this.id !== 'c4' && !silenced) {
      this.flashTime = 0.045;
      this.flash.rotation.z = Math.random() * Math.PI;
    }
  }

  slash(kind) {
    this.studio?.slash(kind);
    this.swing = 1;
  }

  // Muzzle position in view-camera space (the view model camera sits at the origin looking down -z).
  muzzleView(out = new THREE.Vector3()) {
    this.holder.updateMatrix();
    if (this.studio) return this.studio.muzzle(out).applyMatrix4(this.holder.matrix);
    out.copy(this.muzzle);
    if (this.rigs) {
      const rig = this.rigs[this.firingSide];
      rig.updateMatrix();
      out.applyMatrix4(rig.matrix);
    }
    return out.applyMatrix4(this.holder.matrix);
  }

  // Timed from the predicted reload clock. A cancelled reload or a weapon
  // switch restores the grip immediately, without a second animation timer.
  riflePose(progress, time, bob, bx, by) {
    const ak = this.id === 'ak47';
    const ease = (a, b) => THREE.MathUtils.smoothstep(progress, a, b);
    const tilt = ease(0, 0.21) - ease(0.75, 1);
    const reach = ease(0.04, 0.235) - ease(0.7, 0.903);
    const pull = ease(0.244, 0.456) - ease(0.472, 0.681);
    const rock = ease(0.229, 0.34) - ease(0.57, 0.695);
    const snap = ease(0.635, 0.68) - ease(0.68, 0.748);
    const breath = Math.sin(time * 1.94) * (1 - bob) * 0.043;
    // In the resting pose the stock is behind the right edge of the frame.
    // Pull the whole rig away from the eye for reload and manipulation.
    const mp5 = this.id === 'mp5',
      m4 = this.id === 'm4a1';
    const x = this.view?.[0] ?? (ak ? 7.017 : mp5 ? 5.687 : 5.947);
    const y = this.view?.[1] ?? -7.533;
    const z = this.view?.[2] ?? (ak ? -8.46 : mp5 ? -9.26 : -9.253);
    const pitch = this.view?.[3] ?? (ak ? 0.028 : 0.046);
    const yaw = this.view?.[4] ?? (ak ? 0.34 : mp5 ? 0.292 : 0.222);
    this.holder.position.set(
      x + bx + this.sway + ((m4 ? 2.4 : 4.941) - x) * tilt,
      y - by - this.deployT * 8 + breath + tilt * (m4 ? 3.233 : 1.097) + snap * 0.16,
      z + this.kick * 0.778 - tilt * ((m4 ? 11.5 : 11.753) + z),
    );
    this.holder.rotation.set(
      pitch + this.kick * 0.054 + tilt * ((m4 ? 0.875 : 0.307) - pitch),
      yaw + ((m4 ? 0.44 : 0.321) - yaw) * tilt,
      (this.view?.[5] ?? -0.02) - tilt * (m4 ? 1 : 0.218) - this.sway * 0.063 + this.kick * 0.016,
    );
    if (this.bolt) this.bolt.position.z = Math.sin(this.kick * Math.PI) * 1.49;
    this.mag.position.copy(this.socket);
    this.mag.position.y -= pull * (m4 ? 6.46 : 9.2);
    this.mag.position.z -= (ak ? 1.2 : 0.45) * pull;
    if (m4) this.mag.position.z += 11.53 * pull * pull;
    this.mag.position.x -= (m4 ? -1.12 : 0.46) * pull;
    this.mag.rotation.x = (ak ? 0.29 : 0.065) * rock;
    this.support.position
      .set(-0.02, -1.84, ak ? 0.85 : 0.74)
      .applyQuaternion(this.mag.quaternion)
      .add(this.mag.position)
      .lerp(this.rest, 1 - reach);
    this.support.position.x -= 0.66 * Math.sin(Math.PI * reach);
    this.support.position.y -= 0.81 * Math.sin(Math.PI * reach);
    this.support.rotation.set((m4 ? 0.39 : 1.02) * reach + this.mag.rotation.x, (m4 ? 0.695 : 0.12) * reach, -0.14 * reach);
  }

  // Weapons without a conventional lower magazine use separate tracks.
  specialtyPose(progress, time, bob, bx, by) {
    const [x, y, z, pitch, yaw, roll] = this.view;
    const ease = (a, b) => THREE.MathUtils.smoothstep(progress, a, b);
    const lift = ease(0, 0.22) - ease(0.726, 1);
    const pull = ease(0.2, 0.412) - ease(0.508, 0.696);
    this.holder.position.set(
      x + this.sway + bx - lift * 1.1,
      y - by - this.deployT * 8 - lift * 2.83 + 0.039 * Math.sin(time * 1.94) * (1 - bob),
      z + this.kick * 0.771 - lift * 1.783,
    );
    this.holder.rotation.set(pitch + this.kick * 0.085 + lift * 0.291, yaw + lift * 0.119, roll - lift * 0.328);
    this.support.position.copy(this.rest);
    if (this.pump) {
      const t = 1 - this.cycle;
      const stroke =
        this.id === 'm3' ? THREE.MathUtils.smoothstep(t, 0.134, 0.289) - THREE.MathUtils.smoothstep(t, 0.312, 0.52) : 0;
      this.pump.position.z = stroke * 1.464;
      this.support.position.z += this.pump.position.z;
      this.bolt.position.z = this.id === 'm3' ? stroke * 1.464 : 1.291 * Math.sin(this.kick * Math.PI);
      this.support.position.y -= lift * 3.37;
    } else if (this.cassette) {
      this.cassette.position.set(-5.726 * pull, 2.658 * pull, 3.713 * pull);
      this.cassette.rotation.x = -0.571 * pull;
      this.support.position.y -= lift * 3.757;
    } else if (this.lid) {
      this.lid.rotation.x = -0.982 * lift;
      this.bin.position.y = -7.312 * pull;
      this.belt.position.y = -7.312 * pull;
      this.support.position.y -= lift * 3.716;
    } else if (this.bolt) {
      const stroke = Math.sin(Math.PI * (1 - this.cycle));
      this.bolt.position.z = stroke * 1.764;
      this.bolt.rotation.z = -stroke * 0.375;
      this.bolt.position.x = -Math.sin(stroke * 0.375) * 3.056;
      this.bolt.position.y = (1 - Math.cos(stroke * 0.375)) * 3.056;
    }
  }

  // Play the same motion backwards when removing the suppressor. Keep the
  // hand and tube together while they travel up from below the viewport.
  silencerPose(t) {
    const ease = (a, b) => THREE.MathUtils.smoothstep(t, a, b);
    this.suppressor.visible = t > 0.18;
    this.muzzle.z = this.muzzleZ - 3.88 * ease(0.27, 0.56);
    const lift = ease(0.21, 0.503);
    const seat = ease(0.472, 0.673);
    const reach = ease(0.012, 0.21) - ease(0.799, 0.978);
    const tilt = ease(0, 0.294) - ease(0.753, 1);
    const twist = (ease(0.505, 0.796) - ease(0.796, 0.95)) * Math.sin(t * 43);
    this.suppressor.position.set(-4.2 * (1 - lift), 3.35 - 15.9 * (1 - lift), -15.86 - 1.64 * (1 - seat));
    if (t <= 0 || t >= 1) return;
    this.holder.position.x -= 0.66 * tilt;
    this.holder.position.z += 0.23 * tilt;
    this.holder.rotation.x -= 0.084 * tilt;
    this.holder.rotation.y += 0.29 * tilt;
    this.holder.rotation.z -= 0.21 * tilt;
    this.support.position.copy(this.suppressor.position);
    this.support.position.z += 1.15;
    this.support.position.y -= 0.47;
    this.support.position.lerp(this.rest, 1 - reach);
    this.support.position.y -= 2.3 * Math.sin(Math.PI * reach);
    this.support.rotation.set(0.07 * reach, 0.19 * reach, 0.39 * twist);
  }

  grenadePose(pinAge, throwAge, bx, by, time) {
    const ease = THREE.MathUtils.smoothstep;
    const flying = throwAge >= 0;
    const prep = flying ? 1 : Math.max(0, pinAge / THROW_WINDUP);
    const reach = ease(prep, 0, 0.34) - ease(prep, 0.55, 0.95);
    const pull = ease(prep, 0.41, 0.89);
    const wind = ease(prep, 0.04, 0.4) - ease(prep, 0.66, 1);
    const swing = ease(throwAge, 0, 0.167);
    const lower = ease(throwAge, 0.154, THROW_RECOVERY);
    this.closed.visible = this.grenade.visible = !flying;
    this.open.visible = flying;
    this.pull.visible = !this.guard && reach > 0;
    this.pull.position.set(-5.3 + 3.09 * reach - 2.5 * pull, -5.8 + 6.65 * reach, -0.66 + 0.9 * reach);
    this.pull.rotation.set(-0.19, -0.39, 0.61);
    this.ring.visible = pull < 0.92;
    this.ring.position.copy(this.ringRest);
    this.ring.position.x -= 3.9 * pull;
    this.ring.position.y -= 1.6 * pull;
    this.ring.rotation.z = -1.24 * pull;
    this.holder.position.set(
      5.18 + bx + this.sway - 3.49 * wind + 2.6 * pull - 6.65 * swing + 1.6 * lower,
      -4.87 - by - this.deployT * 7 + 0.639 * wind + 1.48 * pull + 1.28 * swing - 7.75 * lower + 0.047 * Math.sin(time * 1.94),
      -10.51 - 0.979 * wind + 1.87 * pull - 3.04 * swing + 1.47 * lower,
    );
    this.holder.rotation.set(
      0.126 + 0.23 * wind - 0.38 * pull + 0.91 * swing,
      0.396 - 0.38 * wind + 0.26 * pull - 0.24 * swing,
      0.174 + 0.616 * pull - 1.27 * swing,
    );
  }

  update(
    dt,
    {
      bobSpeed,
      time,
      reloading,
      progress,
      silencer,
      scoped,
      yaw,
      silencerProgress = -1,
      plantProgress = -1,
      missing = 1,
      pinAge = -1,
      throwAge = -1,
      shieldUp = false,
      shieldRemaining = 0,
    },
  ) {
    const turn = ((yaw - (this.previousYaw ?? yaw) + 540) % 360) - 180;
    this.previousYaw = yaw;
    this.sway = THREE.MathUtils.clamp((this.sway || 0) * Math.exp(-13 * dt) + turn * 0.013, -0.28, 0.28);
    this.root.visible = !scoped && !!this.id;
    this.cycle = Math.max(0, this.cycle - dt * 1.02);
    this.kick = Math.max(0, this.kick - dt * 9);
    this.swing = Math.max(0, this.swing - dt * 3.5);
    this.deployT = Math.max(0, this.deployT - dt * 2.5);
    this.reloadT = reloading ? Math.min(1, this.reloadT + dt * 3) : Math.max(0, this.reloadT - dt * 3);
    const bob = Math.min(1, bobSpeed / 250);
    const bx = Math.sin(time * 8) * 0.35 * bob;
    const by = Math.abs(Math.cos(time * 8)) * 0.3 * bob;
    if (this.studio) {
      this.studio.update(dt, { silencerProgress, plantProgress, missing, pinAge, throwAge, reloading, progress });
      this.holder.position.set(bx * 0.68 + this.sway, -by * 0.68, 0);
      this.holder.rotation.set(0, 0, 0);
    } else if (this.grenade) this.grenadePose(pinAge, throwAge, bx, by, time);
    else if (this.rigs) {
      this.holder.position.set(bx + this.sway, -5.868 - by - this.deployT * 8, -11.682);
      this.holder.rotation.set(0, 0, 0);
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1,
          k = i === this.firingSide ? this.kick : 0;
        const lift = this.reloadT * (0.678 + side * 0.307 * Math.sin(progress * Math.PI * 2));
        const rig = this.rigs[i];
        rig.position.set(6.142 * side, -lift * 3.077, k * 0.705);
        rig.rotation.set(0.084 + k * 0.165 + lift * 0.442, side * 0.238, side * (0.064 + lift * 0.612));
        rig.userData.slide.position.z = 0.722 * Math.sin(k * Math.PI);
      }
    } else if (this.slide) {
      const de = this.id === 'deagle';
      const lift = this.reloadT;
      this.holder.position.set(
        (de ? 4.94 : 4.537) + bx + this.sway - lift * 0.83,
        (de ? -6.143 : -5.533) - by - this.deployT * 7 - lift * 2.7,
        (de ? -11.472 : -10.87) + this.kick * 0.732,
      );
      this.holder.rotation.set(
        0.055 + this.kick * (de ? 0.174 : 0.112) + lift * 0.569,
        0.156 + lift * 0.177,
        -0.02 - lift * 0.21,
      );
      const slide = Math.sin(Math.PI * this.kick);
      this.slide.position.z = slide * (de ? 0.936 : 0.591);
    } else if (this.mag) this.riflePose(progress, time, bob, bx, by);
    else if (this.view) this.specialtyPose(progress, time, bob, bx, by);
    else if (this.id === 'awp') {
      const t = 1 - this.cycle;
      const ease = (a, b) => THREE.MathUtils.smoothstep(t, a, b);
      const lift = ease(0.137, 0.294) - ease(0.774, 0.91);
      const drag = ease(0.29, 0.516) - ease(0.572, 0.792);
      this.bolt.rotation.z = -lift * 0.44;
      this.bolt.position.set(-Math.sin(lift * 0.44) * 2.96, 2.96 * (1 - Math.cos(lift * 0.44)), drag * 1.126);
      this.holder.position.set(
        6.865 + bx + this.sway - 1.11 * this.reloadT,
        -7.171 - by - this.deployT * 9 - this.reloadT * 2.7,
        -10.451 + this.kick * 0.74 - 0.8 * lift - 1.78 * this.reloadT,
      );
      this.holder.rotation.set(
        -0.027 + this.kick * 0.074 + this.reloadT * 0.353,
        0.127 + lift * 0.057,
        0.054 - 0.214 * lift - 0.136 * this.reloadT,
      );
    }
    if (this.suppressor) this.silencerPose(silencer);
    if (!this.studio && this.id === 'c4') {
      this.holder.position.set(bx, -5.953 - by - this.deployT * 6, -11.781);
      this.holder.rotation.set(0.368 + 0.044 * this.reloadT, -0.094, -0.064);
    }
    if (!this.studio && this.id === 'knife') {
      this.holder.position.set(5.117 + bx, -4.936 - by - this.deployT * 7, -10.63);
      const s = Math.sin(this.swing * Math.PI);
      this.holder.rotation.set(0.14 - s * 0.6, 0.43 + s * 0.9, -0.09 + s * 0.4);
    }
    if (this.guard) {
      const travel = THREE.MathUtils.smoothstep(shieldRemaining, 0, SHIELD_TIME);
      const up = shieldUp ? 1 - travel : travel;
      const scale = 1.47 + up * 0.87;
      this.guard.scale.setScalar(scale);
      this.guard.position.set(
        (-11.86 + bx) * (1 - up),
        -7.36 - by - 3.37 * up - 0.66 * Math.sin(up * Math.PI),
        -13.27 - 0.85 * up,
      );
      this.guard.rotation.set(0.06 * (1 - up), -0.127 * (1 - up), 0.095 * (1 - up) + 0.23 * Math.sin(up * Math.PI));
      this.holder.position.x += 5.2 * up;
      this.holder.position.y -= (this.studio ? 11 : 5.9) * up;
    }
    this.flashLight.intensity = 0;
    if (this.flashTime > 0) {
      this.flashLight.intensity = this.flashTime * 2700;
      this.flashTime -= dt;
      this.flash.visible = true;
      this.muzzleView(this.flash.position);
      this.flashLight.position.copy(this.flash.position);
      this.flashLight.position.y += 1.3;
    } else this.flash.visible = false;
  }
}
