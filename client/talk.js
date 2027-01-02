// A conversation face to face with a character of the campus: the picture comes close to them, what they say is written below and
// stays as long as one likes, and one answers with a word. The server knows what comes next (crates/server/src/scenes.rs): here is
// only how it looks. Nothing in here knows a name or a place.
import * as THREE from '/vendor/three.module.js';
import { typeset } from './people.js';

const LETTERS = 48;    // per second
const HELD = 350;      // ms: an answer does not take the tap that was meant for the words before it
const REPLY = 1150;    // ms that one sees oneself answer, at least
const IN = 0.55, OUT = 0.4; // s: how long the picture takes to come and to go

// How somebody is filmed. far: units from the face; aside: rad off the way they look; over: how far above the chin; fov: degrees;
// x, y: where the face is in the picture, from the left and from the top.
const SHOTS = {
  them: { far: 52, aside: 0.34, over: 1, fov: 33, x: 0.34, y: 0.4 },
  me: { far: 50, aside: -0.34, over: 1, fov: 33, x: 0.62, y: 0.42 },
};
const up = new THREE.Vector3(0, 1, 0), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), m0 = new THREE.Matrix4();
const smooth = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

export class FaceToFace {
  // host: { people, send(m), enter(), left(), remember(facts), me(): { root, body } or null, world(), tick() }
  constructor(el, host) {
    Object.assign(this, { el, host, on: false, who: null, lines: [], k: 0, shown: 0, answers: [], mine: null, blend: 0, from: null, calm: false });
    el.innerHTML = '<div class="says"><b></b><small></small><p aria-live="polite"></p><i aria-hidden="true"></i></div><div class="replies"></div><p class="note" role="status"></p><button class="bye" aria-label="Partir">Partir</button>';
    const [says, replies, note, bye] = el.children;
    Object.assign(this, { says, replies, noteEl: note, text: says.querySelector('p') });
    bye.addEventListener('click', (e) => { e.stopPropagation(); this.leave(); });
    // a tap anywhere reads on; not a click, an iPhone makes none while another finger is down
    el.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) { e.preventDefault(); this.next(); } });
  }

  // m: { n: who, s: [[line, how]], a: [answers], note }. p: them, as PeopleView knows them
  play(m, p, now) {
    if (!p) return;
    if (!this.on) this.enter(p);
    Object.assign(this, { lines: m.s, k: 0, began: now, full: false, answers: m.a ?? [], note: m.note ?? null, waiting: false });
    if (this.mine && now < this.mine.until) { this.pause = this.mine.until; return; } // one is still seen answering
    this.say(now);
  }

  enter(p) {
    Object.assign(this, { on: true, who: p, blend: 0, going: false, mine: null, pause: 0, since: performance.now() });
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
    if (!this.on || this.going || this.pause || this.mine) return;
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
    if (!this.on || this.going) return;
    if (this.answers.length || this.mine) this.host.send({ t: 'bye' });
    this.close();
  }

  close() {
    if (!this.on || this.going) return;
    this.going = true;
    this.goes = performance.now();
    this.el.classList.add('hidden');
    document.documentElement.classList.remove('facing');
    this.who.plays = null;
    this.host.left();
  }

  // At once: they have left the campus, or the server is gone.
  drop() { if (this.on) { this.close(); this.on = false; } }

  key(e) {
    if (!this.on || this.going) return false;
    const n = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
    if (e.code === 'Escape') this.leave();
    else if (n) this.choose(n[1] - 1);
    else if (['Space', 'Enter', 'NumpadEnter', 'KeyE'].includes(e.code) && !e.repeat) this.next();
    else return false;
    e.preventDefault();
    return true;
  }

  update(now) {
    if (!this.on || this.going) return;
    if (!this.who.pos) { this.drop(); return; }
    if (this.pause && now >= this.pause) this.say(now);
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
    if (!this.on) return;
    const now = performance.now();
    this.blend = this.calm ? (this.going ? 0 : 1) : Math.max(0, Math.min(1, this.blend + (this.going ? -dt / OUT : dt / IN)));
    if (this.going && !this.blend) { this.on = false; this.who = null; return; }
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

  // Where the camera goes for that face. A wall behind it brings it closer, or to the other side.
  place(head, way, { far, aside, over, fov, x, y }, aspect, close) {
    const world = this.host.world(), h = [head.x, -head.z, head.y + over];
    const open = (a) => world.traceLine(h, [h[0] + Math.cos(a) * far, h[1] + Math.sin(a) * far, h[2]]).fraction;
    const a = open(way + aside) >= Math.min(1, open(way - aside) - 0.05) ? way + aside : way - aside, d = Math.max(20, Math.min(far * close, far * open(a) - 3));
    const tall = 2 * d * Math.tan(fov * Math.PI / 360), wide = tall * aspect;
    const p = new THREE.Vector3(h[0] + Math.cos(a) * d, h[2], -(h[1] + Math.sin(a) * d)), to = new THREE.Vector3(h[0], h[2], -h[1]);
    const ahead = to.clone().sub(p).normalize(), right = ahead.clone().cross(up).normalize();
    const shift = right.multiplyScalar((0.5 - x) * wide).add(new THREE.Vector3(0, (y - 0.5) * tall, 0));
    p.add(shift); to.add(shift);
    return { p, q: new THREE.Quaternion().setFromRotationMatrix(m0.lookAt(p, to, up)), fov };
  }

  // Nobody passes between the camera and the face. list: bodies, { root, pos }
  clear(camera, list) {
    if (!this.on || this.going) return;
    const c = [camera.position.x, -camera.position.z];
    for (const { root, pos, self } of list) if (!self && pos && Math.hypot(pos[0] - c[0], pos[1] - c[1]) < 46) root.visible = false;
  }
}
