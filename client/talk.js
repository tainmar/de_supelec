// A conversation face to face with a character of the campus: the picture comes close to them, what they say is written below and
// stays as long as one likes, and one answers with a word. The server knows what comes next (crates/server/src/scenes.rs): here is
// only how it looks. Nothing in here knows a name or a place.
import * as THREE from '/vendor/three.module.js';
import { typeset } from './people.js';

const LETTERS = 48;    // per second
const HELD = 350;      // ms: an answer does not take the tap that was meant for the words before it
const REST = 1000;     // ms before the same person is offered again: whoever reads on with their thumb on « Parler » is not caught again
const REPLY = 1150;    // ms that one sees oneself answer, at least
const SILENCE = 12_000; // ms: nobody will say what comes after that answer, the server has forgotten the conversation
const IN = 0.55, OUT = 0.4; // s: how long the picture takes to come and to go

// How somebody is filmed. far: units from the face; aside: rad off the way they look; over: how far above the chin; fov: degrees;
// x, y: where the face is in the picture, from the left and from the top.
const SHOTS = {
  them: { far: 52, aside: 0.34, over: 1, fov: 33, x: 0.34, y: 0.4 },
  me: { far: 50, aside: -0.34, over: 1, fov: 33, x: 0.62, y: 0.42 },
};
// From where they can be filmed, the best first: how far to the side, in asides, then how far, in fars. And what one wants to see of
// them, from the face: to the right, up, and how much it counts.
const TURNS = [1, -1, 0.3, 2, -2, 3.2, -3.2], NEARER = [1, 0.8, 0.64];
const SEEN = [[0, 1, 3], [-5, 2, 2], [5, 2, 2], [0, 8, 1], [0, -7, 1], [-7, -13, 0.5], [7, -13, 0.5], [0, -17, 0.5]];
const up = new THREE.Vector3(0, 1, 0), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), m0 = new THREE.Matrix4();
const ray = new THREE.Ray(), [t0, t1, t2, t3] = Array.from({ length: 4 }, () => new THREE.Vector3());
const smooth = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

export class FaceToFace {
  // host: { send(m), enter(), left(), me(): { pos, body } or null, world(), solids([x, y, z], reach): triangles of the furniture there, tick() }
  // on: from their first word to the last one, when the hands belong to the conversation. The picture comes back after that (blend), and
  // one walks again meanwhile. wants: whom one went to speak to, and has not left since
  constructor(el, host) {
    Object.assign(this, { el, host, on: false, wants: null, over: -Infinity, who: null, lines: [], k: 0, shown: 0, answers: [], mine: null, blend: 0, from: null, calm: false });
    el.innerHTML = '<div class="says"><b></b><small></small><p aria-live="polite"></p><i aria-hidden="true"></i></div><div class="replies"></div><p class="note" role="status"></p><button class="bye" aria-label="Partir">Partir</button>';
    const [says, replies, note, bye] = el.children;
    Object.assign(this, { says, replies, noteEl: note, text: says.querySelector('p') });
    bye.addEventListener('click', (e) => { e.stopPropagation(); this.leave(); });
    // a tap anywhere reads on; not a click, an iPhone makes none while another finger is down
    el.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) { e.preventDefault(); this.next(); } });
  }

  // m: { n: who, s: [[line, how]], a: [answers], note }. p: them, as PeopleView knows them
  play(m, p, now) {
    if (!p || p.id !== this.wants) return; // said to somebody who has gone
    if (!this.on || this.who !== p) this.enter(p);
    Object.assign(this, { lines: m.s, k: 0, began: now, full: false, answers: m.a ?? [], note: m.note ?? null, waiting: false });
    if (this.mine && now < this.mine.until) { this.pause = this.mine.until; return; } // one is still seen answering
    this.say(now);
  }

  enter(p) {
    if (this.who) this.who.plays = null;
    if (this.who !== p) Object.assign(this, { who: p, blend: 0, since: performance.now(), chosen: {} }); // or the picture was on its way back
    Object.assign(this, { on: true, mine: null, pause: 0 });
    this.says.children[0].textContent = typeset(p.name);
    this.says.children[1].textContent = typeset(p.role ?? '');
    this.el.classList.remove('hidden');
    this.noteEl.classList.remove('on');
    document.documentElement.classList.add('facing');
    this.host.enter();
  }

  say(now) {
    const [line, how] = this.lines[this.k];
    Object.assign(this, { mine: null, pause: 0, began: now, full: false, line: typeset(line), reading: true });
    this.el.classList.remove('mine');
    this.replies.replaceChildren();
    this.text.textContent = '';
    this.el.classList.remove('asks', 'read');
    this.acts(how ?? 'talk');
    this.host.tick?.();
  }

  acts(act) { this.who.plays = act; }

  // One has read: the end of the line, or the next one.
  next(now = performance.now()) {
    if (!this.on || this.pause || this.mine) return;
    if (!this.full) { this.began = -Infinity; return; }
    if (this.k + 1 < this.lines.length) { this.k++; this.say(now); return; }
    if (!this.answers.length) this.close();
  }

  choose(i, now = performance.now()) {
    if (!this.on || !this.el.classList.contains('asks') || i >= this.answers.length || now - this.asked < HELD) return false;
    const said = this.answers[i];
    this.answers = [];
    this.el.classList.remove('asks');
    this.el.classList.add('mine');
    this.replies.replaceChildren();
    this.text.textContent = typeset(said);
    this.mine = { until: now + Math.max(REPLY, 500 + said.length * 38) };
    this.acts('listen');
    this.host.send({ t: 'reply', n: this.who.id, a: i });
    return true;
  }

  // They go: what was left unsaid waits there.
  leave() {
    if (!this.on) return;
    if (this.answers.length || this.mine) this.host.send({ t: 'bye' });
    this.close();
  }

  close() {
    if (!this.on) return;
    Object.assign(this, { on: false, wants: null, over: performance.now() });
    this.el.classList.add('hidden');
    document.documentElement.classList.remove('facing');
    Object.assign(this.who, { plays: null, rest: this.over + REST });
    this.host.left();
  }

  // At once: they have left the campus, or the server is gone.
  drop() { this.close(); this.blend = 0; }

  // A finger that taps to read on, or taps twice to leave, taps once more when it is over: that one was not for what is under it now.
  justOver(now = performance.now()) { return now - this.over < HELD; }

  key(e) {
    if (!this.on) return false;
    const n = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
    if (e.code === 'Escape') this.leave();
    else if (n) this.choose(n[1] - 1);
    else if (['Space', 'Enter', 'NumpadEnter', 'KeyE'].includes(e.code) && !e.repeat) this.next();
    else return false;
    e.preventDefault();
    return true;
  }

  update(now) {
    if (!this.on) return;
    if (!this.who.pos) { this.leave(); this.blend = 0; return; }
    if (this.pause && now >= this.pause) this.say(now);
    if (this.mine && now > this.mine.until + SILENCE) { this.leave(); return; }
    if (this.mine || this.pause || this.full) return;
    const n = Math.min(this.line.length, Math.floor((now - this.began) / 1000 * LETTERS));
    if (n !== this.shown || !n) {
      // the whole line has its place from the start: no word jumps to the next line while it is being written
      const rest = document.createElement('span');
      rest.textContent = this.line.slice(n);
      this.text.replaceChildren(this.line.slice(0, n), rest);
      this.shown = n;
    }
    if (n < this.line.length) return;
    this.full = true;
    this.el.classList.add('read');
    const last = this.k + 1 === this.lines.length;
    if (last && this.note) { this.noteEl.textContent = typeset(this.note); this.noteEl.classList.add('on'); this.note = null; }
    if (!last || !this.answers.length) return;
    this.asked = now;
    this.acts('listen');
    this.el.classList.add('asks');
    this.replies.replaceChildren(...this.answers.map((text, i) => {
      const b = document.createElement('button'), key = document.createElement('kbd');
      key.textContent = i + 1;
      b.append(key, typeset(text));
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.choose(i); });
      b.addEventListener('click', () => this.choose(i));
      return b;
    }));
  }

  // After the camera of the campus has been placed: from there to the face, and back.
  film(camera, dt) {
    if (!this.who) return;
    const now = performance.now();
    this.blend = this.calm ? Number(this.on) : Math.max(0, Math.min(1, this.blend + (this.on ? dt / IN : -dt / OUT)));
    if (!this.on && !this.blend) { this.who = null; return; }
    const me = this.host.me(), reply = !!this.mine && me?.body, shot = reply ? SHOTS.me : SHOTS.them, one = reply ? me.body : this.who.body;
    if (!one) return;
    one.root.updateWorldMatrix(true, false);
    const head = one.bones?.Head ? one.root.localToWorld(one.placeOf(one.bones.Head, v0)) : v0.copy(one.root.position).setY(one.root.position.y + 62); // a body that stands in for theirs has no bones
    const other = reply ? v1.set(this.who.pos[0], 0, -this.who.pos[1]) : v1.set(me.pos[0], 0, -me.pos[1]);
    const way = Math.atan2(-(other.z - one.root.position.z), other.x - one.root.position.x), close = 1 - 0.07 * smooth((now - this.since) / 14000);
    const at = this.place(head, way, shot, camera.aspect, close), k = smooth(this.blend);
    const from = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov };
    camera.position.copy(from.p).lerp(at.p, k);
    camera.quaternion.copy(from.q).slerp(at.q, k);
    camera.fov = from.fov + (at.fov - from.fov) * k;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (me?.body) me.body.root.visible = reply || k < 0.35;
  }

  // Where the camera goes for that face: from where one sees it best, with no wall and no furniture in front. Chosen once, and again
  // only if they move: the picture does not jump from one side to the other.
  place(head, way, shot, aspect, close) {
    const key = shot === SHOTS.me ? 'me' : 'them', was = this.chosen[key];
    if (!was || was.head.distanceTo(head) > 12 || Math.abs(Math.sin((was.way - way) / 2)) > 0.2) this.chosen[key] = { head: head.clone(), way, ...this.best(head, way, shot, aspect) };
    const { aside, near } = this.chosen[key];
    return this.stand(head, way + aside, shot.far * near * close, shot, aspect);
  }

  best(head, way, shot, aspect) {
    const solids = this.host.solids([head.x, -head.z, head.y], shot.far + 14);
    let best = null;
    for (const [j, near] of NEARER.entries()) for (const [i, turn] of TURNS.entries()) {
      const aside = shot.aside * turn, { p, right } = this.stand(head, way + aside, shot.far * near, shot, aspect);
      const hidden = SEEN.reduce((sum, [side, high, weight]) => sum + (this.hides(p, v2.copy(right).multiplyScalar(side).add(head).setY(head.y + high), solids) ? weight : 0), 0);
      const cost = hidden + i * 0.04 + j * 0.1;
      if (!best || cost < best.cost) best = { cost, aside, near };
    }
    return best;
  }

  // Is there something between these two points, or is the first one inside of something?
  hides(from, to, solids) {
    const a = [from.x, -from.z, from.y], b = [to.x, -to.z, to.y], world = this.host.world();
    if (world.traceLine(b, a.map((v, i) => v + (v - b[i]) * 0.08)).fraction < 1) return true;
    const way = to.clone().sub(from), far = way.length();
    ray.set(from, way.divideScalar(far));
    for (let i = 0; i < solids.length; i += 9) {
      const hit = ray.intersectTriangle(t0.fromArray(solids, i), t1.fromArray(solids, i + 3), t2.fromArray(solids, i + 6), false, t3);
      if (hit && hit.distanceTo(from) < far) return true;
    }
    return false;
  }

  // The camera at that distance of a face, seen from that side, the face where the shot wants it in the picture.
  stand(head, a, d, { over, fov, x, y }, aspect) {
    const tall = 2 * d * Math.tan(fov * Math.PI / 360), wide = tall * aspect;
    const to = new THREE.Vector3(head.x, head.y + over, head.z), p = new THREE.Vector3(Math.cos(a) * d, 0, -Math.sin(a) * d).add(to);
    const right = to.clone().sub(p).normalize().cross(up).normalize(), shift = right.clone().multiplyScalar((0.5 - x) * wide).setY((y - 0.5) * tall);
    p.add(shift); to.add(shift);
    return { p, q: new THREE.Quaternion().setFromRotationMatrix(m0.lookAt(p, to, up)), fov, right };
  }

  // Nobody passes between the camera and the face. list: bodies, { root, pos }
  clear(camera, list) {
    if (!this.on) return;
    const c = [camera.position.x, -camera.position.z];
    for (const { root, pos, self } of list) if (!self && pos && Math.hypot(pos[0] - c[0], pos[1] - c[1]) < 46) root.visible = false;
  }
}
