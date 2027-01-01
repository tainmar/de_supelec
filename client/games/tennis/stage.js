// The game in the picture: the two players, the ball, the target, the camera. Metres of the court in (rules.js), units out.
import * as THREE from '/vendor/three.module.js';
import { loadPlayers, dressed, visitorReady, footShadow } from '../../render/players.js';
import { Bits, PAPER, Wake, mark, target } from '../../football/effects.js';
import { PITCH } from '../../football/floor.js';
import { BALL, ball, bottles, dressStar, racket } from './kit.js';
import { head } from './head.js';
import { ITCH, POSES, Player, habit } from './body.js';
import { PLACE } from './index.js';
import { COURT, HIT, STAR, SWING, boxOf, clamp, inBox, spot } from './rules.js';

const U = 39.37;
export const STAR_LOOK = 'eleve3';
const place = (x, y, z = 0, out = new THREE.Vector3()) => out.set(x * U, z * U, -y * U);
export const toMap = ([x, y, z]) => [PLACE.at[0] + x * U, PLACE.at[1] + y * U, PLACE.at[2] + z * U];
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const v = new THREE.Vector3(), w = new THREE.Vector3();
// Between two points, the star goes back to their place and does what they always do first. One sees it from behind.
export const itches = (g) => g.phase === 'after' && !g.again && !g.over && g.t > (g.points.at(-1) === 'double' ? 1 : 2);
const scratch = (t) => { const { free } = POSES.shorts; return { ...POSES.shorts, free: [free[0] + 0.5 * Math.sin(t * 13), free[1] + 1.3 * Math.sin(t * 22), free[2]] }; };

export class Stage {
  constructor(scene, renderer, phone) {
    Object.assign(this, { scene, renderer, phone, star: null, server: null, shot: null, cutAt: 0 });
    const g = this.group = new THREE.Group();
    g.position.set(PLACE.at[0], PLACE.at[2], -PLACE.at[1]);
    scene.add(g);
    this.x = 3; this.time = 0;
  }

  // The bodies come from afar: asked again and again until they are there.
  ask(looks) {
    if (this.asked) return;
    this.asked = true;
    loadPlayers(this.renderer, { normals: !this.phone, teams: [], looks, people: true }).catch((e) => { this.asked = false; console.warn('players of the tennis', e); });
  }

  // Whether the star is there: also when nobody plays.
  // ms: how long one may work at it in this picture.
  hasStar(ms = 6) {
    if (this.star) return true;
    if (!visitorReady(STAR_LOOK, 1e9) || !dressed(STAR_LOOK)) return false;
    const top = this.top = head(ms);
    if (!top) return false;
    const p = this.star = new Player(STAR_LOOK, racket('#e8b52a', '#23262b'), -1);
    dressStar(p.model.inner);
    // its own head, where the one of the body was
    p.model.inner.traverse((o) => {
      const at = o.isSkinnedMesh ? o.skeleton.bones.indexOf(p.model.bones.Head) : -1;
      if (at >= 0) o.skeleton.boneInverses[at].decompose(top.position, top.quaternion, top.scale);
    });
    p.model.bones.Head.add(top);
    p.root.rotation.y = Math.PI;
    this.turned = new THREE.Group(); // it faces the other way
    this.turned.rotation.y = Math.PI;
    this.turned.add(p.root);
    this.water = bottles(U);
    place(-4.7, STAR.y + 0.5, 0, this.water.position);
    this.group.add(this.turned, this.water);
    return true;
  }

  // Everything one plays with.
  open(look) {
    this.look = look;
    this.ball = ball(U); this.shadow = footShadow();
    this.box = new THREE.Mesh(new THREE.PlaneGeometry(COURT.single * U, COURT.box * U).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.13, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }));
    this.fx = new THREE.Group(); // that of football counts in units of its own pitch
    this.fx.scale.setScalar(U / PITCH.unit);
    this.wake = new Wake(); this.bits = new Bits();
    this.target = mark(1, '#ffd23e'); this.target.scale.setScalar(0.8);
    this.cross = target(); // seen through the net
    this.wave = mark(2, '#ffffff'); this.wave.scale.setScalar(0.55); this.waved = 1;
    this.fx.add(this.wake.mesh, this.bits.mesh, this.target, this.cross, this.wave);
    this.group.add(this.ball, this.shadow, this.box, this.fx);
    this.shadow.scale.setScalar(0.2);
    this.near = 0;
  }

  ready() {
    if (!this.hasStar(30)) return false;
    if (this.server) return true;
    if (!visitorReady(this.look, 6000) || !dressed(this.server?.look ?? this.look) && performance.now() - (this.since ??= performance.now()) < 8000) return false;
    this.server = new Player(this.look, racket('#3f7fd0', '#f1f1ec'));
    this.group.add(this.server.root);
    return true;
  }

  // Nobody plays: the star waits for somebody, on their toes.
  wait(dt, camera) {
    this.time += dt;
    if (!this.hasStar()) return;
    this.top.userData.near(this.star.root.getWorldPosition(v).distanceTo(camera.position) < 260);
    const turn = this.time % 9, hop = turn > 5.5, tic = turn > 1.6 && habit(turn - 1.6);
    this.put(this.star, this.x, STAR.y);
    this.star.pose(hop ? POSES.ready : tic === POSES.shorts ? scratch(turn) : tic || POSES.rest, dt, { quick: tic ? 11 : 4, up: hop ? 2.4 * Math.abs(Math.sin(this.time * 7)) : 0 });
  }

  put(p, x, y) { if (p === this.star) p.root.position.set(-x * U, 0, y * U); else place(x, y, 0, p.root.position); }

  // game: rules.js. intro: the star alone, before the first ball. onStep: a foot lands
  draw(game, dt, intro, onStep) {
    this.time += dt;
    this.playStar(game, dt, intro, onStep);
    this.playServer(game, dt);
    this.playBall(game, dt);
    const aiming = !intro && (game.phase === 'ready' || game.phase === 'toss');
    this.target.visible = this.cross.visible = aiming;
    place(...game.target, 0.02, this.target.position).multiplyScalar(PITCH.unit / U);
    this.cross.position.copy(this.target.position);
    this.cross.material.color?.set(inBox(game.target, game.side) ? '#ffffff' : '#ff5a45'); // over the line
    this.target.material.uniforms.time.value = this.time;
    this.box.visible = aiming;
    place((boxOf(game.side)[0] + boxOf(game.side)[1]) / 2, COURT.box / 2, 0.015, this.box.position);
    this.waved = Math.min(1, this.waved + dt * 2.4);
    this.wave.visible = this.waved < 1; this.wave.material.uniforms.time.value = this.waved;
    this.bits.draw(dt);
  }

  playStar(g, dt, intro, onStep) {
    const p = this.star, was = this.x, { fate } = g, hits = g.phase === 'flight' && fate, tic = intro && habit((this.shown = (this.shown ?? 0) + dt) - 0.25), over = (g.phase === 'after' || g.phase === 'over') && !g.again;
    if (!intro) this.shown = 0;
    let pose = POSES.ready, quick = 7, tilt = 0, up = 0;
    if (hits) {
      const free = Math.max(0, g.t - STAR.react), ran = Math.min(0.5 * STAR.push * free * free, STAR.fast * free), far = fate.to - g.star;
      this.x = g.star + Math.sign(far) * Math.min(Math.abs(far), ran);
      if (free > 0) { ({ pose, tilt } = this.reaching(fate, g.t > fate.t - 0.1)); quick = g.t > fate.t - 0.1 ? 34 : 12; }
      else up = 3.5 * Math.sin(clamp(g.t / STAR.react) * Math.PI); // the little hop that wakes the legs up
    } else if (over) {
      const last = g.points.at(-1);
      if (itches(g)) { pose = scratch(g.t); quick = 13; } else if (last === 'double') { pose = POSES.rest; quick = 4; } else if (g.t < 0.5 && last === 'back' && fate.x > fate.to) { pose = POSES.lasso; quick = 17; } else if (g.t < 0.32) { pose = last === 'ace' ? this.reaching(fate, true).pose : POSES.finish; quick = 16; tilt = last === 'ace' ? 0.35 : 0; } else {
        pose = last === 'back' ? POSES.fist : POSES.sorry; quick = 6;
        if (last === 'back') { up = 3 * Math.abs(Math.sin(g.t * 9)) * Math.max(0, 1 - g.t / 1.9); pose = { ...pose, knee: smooth(1.6 - g.t) * smooth(g.t * 3 - 1), free: [-9, 55 + 5 * Math.sin(g.t * 18) * Math.max(0, 1 - g.t / 1.9), -13] }; quick = 20; }
      }
    } else if (intro) { pose = tic === POSES.shorts ? scratch(this.time) : tic || POSES.ready; quick = tic ? 12 : 5; up = pose === POSES.ready ? 2.6 * Math.abs(Math.sin(this.time * 7.5)) : 0; this.x = g.star; } else {
      this.x = g.star; // there as soon as one may serve: the camera was elsewhere meanwhile
      const more = g.phase === 'ready' && habit(g.t + ITCH); // the shorts are done, but not the nose nor the ears
      if (more) { pose = more; quick = 12; } else if (g.phase !== 'after') { up = 2.2 * Math.abs(Math.sin(this.time * 7.5)); tilt = 0.09 * Math.sin(this.time * 3.75); }
    }
    const speed = dt > 0 && hits ? (this.x - was) / dt : 0;
    this.put(p, this.x, STAR.y);
    // their right is our left: running to our right is to their left, which is a turn to the left
    if (p.pose(pose, dt, { quick, tilt, up, speed: Math.min(Math.abs(speed) * U, 230), way: Math.sign(speed) * 0.95 })) onStep([this.x, STAR.y, 0]);
  }

  // The racket goes to where the ball passes. now: it is there; before, one takes it back.
  reaching({ x, z, to }, now) {
    const d = x - to, fore = d > 0; // left-handed: their racket is on our right
    const far = Math.abs(d) * U, high = clamp(z * U, 14, 92), long = clamp((far - 34) / 30);
    if (!now) return { pose: fore ? POSES.fore : POSES.back, tilt: 0 };
    const at = [clamp(far - 19, 8, 25), clamp(high - 2 - Math.max(0, high - 56) * 0.4, 20, 72), -11], up = [0.95, clamp((high - 40) / 44, -0.4, 1.1), -0.15], rest = { free: fore ? [-14, 50, -4] : [13, 46, 4], how: POSES.fore.how, bow: 0.25, low: 0.6, elbow: [0.5, -0.8, 0.4] };
    return fore ? { pose: { ...rest, at, up, hit: [0, 0.1, -1], turn: -0.25 - 0.4 * long }, tilt: 0.5 * long }
      : { pose: { ...rest, at: [-at[0], at[1], at[2]], up: [-up[0], up[1], up[2]], hit: [0, -0.1, 1], elbow: [-0.2, -0.9, -0.3], turn: 0.7 }, tilt: -0.5 * long };
  }

  playServer(g, dt) {
    const p = this.server, [x, y] = spot(g.side), t = g.t;
    let pose = POSES.serve, quick = 6, up = 0;
    if (g.phase === 'toss') { if (t > 0.12) { pose = POSES.trophy; quick = 7.5; } up = 0; }
    else if (g.phase === 'swing') { pose = t < 0.05 ? POSES.drop : POSES.smash; quick = t < 0.05 ? 34 : 46; up = 8 * smooth(t / SWING); }
    else if (g.phase === 'flight') { pose = t < 0.05 ? POSES.smash : t < 0.55 ? POSES.through : POSES.rest; quick = t < 0.55 ? 15 : 5; up = 8 * (1 - smooth(t / 0.16)); }
    else if (g.phase === 'after' || g.phase === 'over') {
      const last = g.again ? null : g.points.at(-1), glad = last === 'ace' || last === 'touched';
      pose = glad && t > 0.1 ? POSES.cheer : last && t > 0.45 ? POSES.sorry : POSES.rest; quick = 6;
      if (glad) up = 7 * Math.abs(Math.sin(t * 6.5)) * Math.max(0, 1 - t / 1.4);
    }
    this.put(p, x - 0.12, y - 0.02);
    p.pose(pose, dt, { quick, up });
  }

  playBall(g, dt) {
    const { ball: b } = this, hand = this.group.worldToLocal(this.server.model.root.localToWorld(v.copy(this.server.palm).add(w.set(0, 2.6, 0)))), [x, y] = spot(g.side), top = place(x + 0.15, y + 0.35, HIT, w);
    const flying = g.where();
    if (flying) place(...flying, b.position);
    else if (g.phase === 'toss' && g.t > 0.14) {
      const u = clamp((g.t - 0.14) / 1.02);
      this.left ??= hand.clone();
      b.position.lerpVectors(this.left, top, Math.min(1, u * 1.4)).setY(this.left.y + (1.62 * 4 * u * (1 - u)) * U);
      if (u > 0.72) b.position.y = Math.max(b.position.y, hand.y);
    } else if (g.phase === 'swing') b.position.lerp(top, clamp(dt / Math.max(0.01, SWING - g.t + dt)));
    else { b.position.copy(hand); this.left = null; }
    b.position.y = Math.max(b.position.y, BALL * U);
    this.shadow.position.set(b.position.x, 0, b.position.z);
    this.shadow.visible = !!flying;
    const seen = { x: b.position.x / U, y: -b.position.z / U, z: b.position.y / U };
    this.wake.follow(seen, false, dt, this.from ??= new THREE.Vector3());
  }

  bounce({ x, y }) { place(x, y, 0, this.wave.position).multiplyScalar(PITCH.unit / U).setY(0.8); this.waved = 0; this.bits.dust({ x, y }, 0.6); }
  party() { const [x, y] = [-0.2, -COURT.half - 0.4]; for (const s of [-1, 1]) this.bits.burst({ x: x + s * 2.2, y, z: 0.4 }, { ...PAPER, n: 60, colours: ['#ffd23e', '#ffffff', '#e2ff3a'], along: [-s * 0.8, 0.5] }); }

  // The camera. show: 'star', 'close', 'behind' or 'server' for a look at one of them; otherwise behind whoever serves.
  film(camera, g, dt, show) {
    const s = g.side, cut = this.shot !== show; this.shot = show;
    this.top.userData.near(show !== 'court' && show !== 'server'); // from the other end, a head is twenty pixels high
    let eye, to, fov;
    if (show === 'star') { eye = [this.x * 0.62 + 0.5, 7.4, 1.25]; to = [this.x - 0.1, STAR.y, 1.08]; fov = 27; }
    else if (show === 'close') { eye = [this.x * 0.8 + 0.6, STAR.y - 2.9, 1.62]; to = [this.x - 0.05, STAR.y, 1.36]; fov = 24; }
    else if (show === 'behind') { eye = [this.x - 1.6, STAR.y + 3.1, 1.2]; to = [this.x, STAR.y, 0.98]; fov = 32; }
    else if (show === 'server') { eye = [s * 0.95 - 1.4, -7.2, 1.5]; to = [s * 0.95, -COURT.half, 1.25]; fov = 34; } else {
      const follow = g.phase === 'flight' || g.phase === 'after' ? 1 : 0;
      this.near += (follow - this.near) * (cut ? 1 : 1 - Math.exp(-dt * (follow ? 5 : 3)));
      const k = this.near;
      eye = [s * 0.55, -29 + 1.6 * k, 8 - 0.5 * k]; to = [-s * (0.6 + 0.8 * k), 0.4 + 2.6 * k, 0]; fov = 19.5 - 2.2 * k;
    }
    const e = this.eyeAt ??= new THREE.Vector3(), l = this.lookAt ??= new THREE.Vector3(), k = cut ? 1 : 1 - Math.exp(-dt * 5);
    e.lerp(place(...eye, v), k); l.lerp(place(...to, v), k);
    camera.position.copy(this.group.localToWorld(v.copy(e)));
    camera.up.set(0, 1, 0);
    camera.lookAt(this.group.localToWorld(v.copy(l)));
    camera.fov = fov * (camera.aspect < 1.5 ? 1.5 / camera.aspect : 1); // on a squarer screen, as wide
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (this.fx) this.from = this.fx.worldToLocal(camera.getWorldPosition(this.from ?? new THREE.Vector3()));
  }

  // The game is over: only the star stays.
  close() {
    this.server?.dispose();
    this.server = null; this.since = undefined; this.shot = null; this.asked = false;
    for (const o of [this.ball, this.shadow, this.box, this.fx]) { o?.removeFromParent(); o?.traverse((c) => { c.geometry?.dispose(); c.material?.map?.dispose(); c.material?.dispose(); }); }
    this.ball = this.shadow = this.box = this.fx = null;
  }

  dispose() { this.close(); this.star?.dispose(); this.star = null; this.water?.geometry.dispose(); this.water?.material.dispose(); this.group.removeFromParent(); }
}
