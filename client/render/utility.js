import * as THREE from '/vendor/three.module.js';
import { WEAPON_IDS, SMOKE_LIFE, SMOKE_RADIUS, SHIELD_TIME, SHIELD, EQUIPMENT_FLAGS as F } from '/shared/constants.js';
import { mulberry32 } from '/shared/sim.js';
import { studioHeld } from './studio.js';
import { equipment } from './equipment.js';
import { IN_THE_AIR } from './effects.js';
import { paper } from './memory.js';
import { q2t } from './world.js';

const smooth = THREE.MathUtils.smoothstep;
let texture;
function smokeMap() {
  if (texture) return texture;
  const ctx = paper(128, 128);
  const rng = mulberry32(1722);
  // Overlapping wisps baked once. The same soft texture is used at both quality levels.
  for (let i = 0; i < 190; i++) {
    const a = 6.283 * rng(),
      d = 40 * Math.sqrt(rng());
    const x = 64 + Math.cos(a) * d,
      y = 64 + Math.sin(a) * d;
    const r = 6 + 17 * rng(),
      tone = Math.floor(110 + rng() * 68);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, 'rgba(' + tone + ',' + tone + ',' + (tone - 3) + ',0.66)');
    gradient.addColorStop(1, 'rgba(' + tone + ',' + tone + ',' + (tone - 3) + ',0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function cloudFor(id, center, world) {
  const cloud = new THREE.Group(),
    rng = mulberry32(id);
  const material = new THREE.SpriteMaterial({ map: smokeMap(), transparent: true, depthWrite: false, opacity: 0 });
  cloud.userData.material = material;
  for (let i = 0; i < 15; i++) {
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = IN_THE_AIR;
    const angle = i * 2.4,
      r = SMOKE_RADIUS * 0.6 * Math.sqrt(i / 15);
    const end = [center[0] + Math.cos(angle) * r, center[1] + Math.sin(angle) * r, center[2] + 26 + rng() * 55];
    const tr = world.traceLine(center, end);
    sprite.userData = { delta: q2t(tr.endpos).sub(q2t(center)), size: 158 + 63 * rng(), phase: rng() * 6.28 };
    cloud.add(sprite);
  }
  return cloud;
}

export class UtilityEffects {
  constructor(scene, overlay) {
    this.scene = scene;
    this.overlay = overlay;
    this.active = new Map();
    this.veil = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x888983,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.veil.visible = false;
    this.veil.renderOrder = 500;
    scene.add(this.veil);
    this.clear();
  }
  clear() {
    for (const entry of this.active.values()) this.remove(entry);
    this.active.clear();
    this.veil.visible = false;
    this.clearFlash();
  }
  clearFlash() {
    this.flashes = [];
    this.overlay.style.opacity = '0';
    this.blind = false;
  }
  flash(ev) {
    this.flashes.push({ ...ev, time: performance.now() });
  }
  remove(g) {
    this.scene.remove(g.model);
    if (g.cloud) {
      this.scene.remove(g.cloud);
      g.cloud.userData.material.dispose();
    }
  }
  sync(rows, time, world) {
    const live = new Set();
    for (const [id, index, x, y, z, born, smoke, rest] of rows) {
      live.add(id);
      let g = this.active.get(id);
      if (!g) {
        const kind = WEAPON_IDS[index], model = studioHeld(kind) || equipment(kind);
        const ring = model.getObjectByName('ring');
        if (ring) {
          ring.visible = false;
          model.scale.setScalar(1.34);
        }
        g = { model, born, now: new THREE.Vector3(), prev: new THREE.Vector3(), smoke: 0 };
        this.active.set(id, g);
        this.scene.add(model);
      }
      g.prev.copy(g.now);
      g.prevTime = g.time;
      g.time = time;
      q2t([x, y, z], g.now);
      if (!g.prevTime) g.prev.copy(g.now);
      g.rest = rest;
      if (smoke && !g.cloud) {
        g.smoke = smoke;
        g.cloud = cloudFor(id, [x, y, z + 1], world);
        g.cloud.position.copy(g.now);
        this.scene.add(g.cloud);
      }
    }
    for (const [id, g] of this.active)
      if (!live.has(id)) {
        this.remove(g);
        this.active.delete(id);
      }
  }
  // Suppress touch assistance and name tags along a sightline through dense smoke.
  obscured(eye, target) {
    if (this.blind) return true;
    for (const g of this.active.values()) {
      if (!g.cloud || g.density < 0.24) continue;
      const a = q2t(eye),
        dir = q2t(target).sub(a);
      const delta = g.now.clone().sub(a);
      delta.y += 49;
      const f = THREE.MathUtils.clamp(dir.dot(delta) / Math.max(1, dir.lengthSq()), 0, 1);
      if (delta.distanceToSquared(dir.multiplyScalar(f)) < (SMOKE_RADIUS * g.growth) ** 2) return true;
    }
    return false;
  }
  update(time, camera, world) {
    let alpha = 0;
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i],
        age = (performance.now() - f.time) / 1000;
      if (age >= f.hold + f.fade) this.flashes.splice(i, 1);
      else alpha = Math.max(alpha, f.alpha * (1 - smooth(age, f.hold, f.hold + f.fade)));
    }
    this.blind = alpha > 0.33;
    if (alpha || this.overlay.style.opacity !== '0') this.overlay.style.opacity = String(alpha);
    let density = 0;
    for (const g of this.active.values()) {
      const age = Math.max(0, (time - g.born) / 1000);
      const fraction = g.prevTime ? THREE.MathUtils.clamp((time - 32 - g.prevTime) / (g.time - g.prevTime), 0, 1) : 1;
      g.model.position.lerpVectors(g.prev, g.now, fraction);
      if (!g.rest) g.model.rotation.set(age * 9.8, age * 4.8, age * 2.1);
      else {
        g.model.position.y += 1.38;
        g.model.rotation.set(0, 0.5, Math.PI / 2);
      }
      if (!g.cloud) continue;
      const t = (time - g.smoke) / 1000;
      g.growth = smooth(t, 0, 1.55);
      g.density = smooth(t, 0, 0.98) * (1 - smooth(t, SMOKE_LIFE - 4, SMOKE_LIFE));
      g.cloud.userData.material.opacity = 0.92 * g.density;
      g.cloud.userData.material.rotation = 0.11 * t;
      for (const puff of g.cloud.children) {
        const { delta, phase, size } = puff.userData;
        puff.position.copy(delta).multiplyScalar(g.growth);
        puff.position.y += Math.sin(t * 0.94 + phase) * 7 * g.growth;
        puff.position.x += Math.cos(t * 0.52 + phase) * 11 * g.growth;
        puff.scale.setScalar(size * (0.175 + g.growth * 0.825) * (1 + 0.086 * Math.sin(t + phase)));
      }
      const c = camera.position,
        p = g.now;
      const dist = Math.hypot(c.x - p.x, c.y - p.y - 47, c.z - p.z);
      if (dist < SMOKE_RADIUS && world.traceLine([p.x, -p.z, p.y + 2], [c.x, -c.z, c.y]).fraction === 1)
        density = Math.max(density, g.density * (1 - smooth(dist, 52, SMOKE_RADIUS)));
    }
    this.veil.visible = density > 0.001;
    for (const g of this.active.values()) if (g.cloud) g.cloud.visible = density < 0.99; // nobody sees it from inside, and a phone would fill the screen fifteen times
    if (this.veil.visible) {
      this.veil.quaternion.copy(camera.quaternion);
      this.veil.position.copy(camera.position);
      this.veil.translateZ(-4);
      this.veil.scale.set((8 * camera.aspect) / camera.projectionMatrix.elements[5], 8 / camera.projectionMatrix.elements[5], 1);
      this.veil.material.opacity = density;
    }
  }
}

// Feet-relative transforms match the upright and crouching hit planes.
export function poseEquipment(model, flags, dt, duck) {
  if (flags & F.CARRY) {
    if (!model.guard) {
      model.guard = equipment('shield');
      model.guard.scale.setScalar(3.5);
      model.root.add(model.guard);
      model.raised = 0;
    }
    model.raised = THREE.MathUtils.clamp(model.raised + ((flags & F.GUARD ? 1 : -1) * dt) / SHIELD_TIME, 0, 1);
    const u = smooth(model.raised, 0, 1);
    const raisedY = THREE.MathUtils.lerp(SHIELD.standing, SHIELD.crouched, duck);
    model.guard.position.set(
      -19 * (1 - u),
      THREE.MathUtils.lerp(32 - 12 * duck, raisedY, u),
      -THREE.MathUtils.lerp(10, SHIELD.forward, u),
    );
    model.guard.rotation.set(0, 0.82 * (1 - u), 0.17 * (1 - u));
    model.guard.visible = true;
  } else if (model.guard) {
    model.guard.visible = false;
    model.raised = 0;
  }
  if (model.weapon) model.weapon.visible = !(flags & F.THROW) && !(model.raised > 0.62);
}
