// The first minute of a newcomer, as they see it: which gesture to show now, a mark over the student who came for them, and
// a way to be left alone. The walk itself belongs to the server (crates/server/src/guide.rs), which tells each stage.
// Nothing here is a page to read: one gesture at a time, when it is of use, gone as soon as it is made.
import { late } from './page.js';
import * as THREE from '/vendor/three.module.js';
import { onTap } from './touch.js';

const KEY = 'desupelec.guide';
const FAR = 380;       // from the guide: the newcomer has stopped following
const CLOSE = 130;     // enough to turn around
const WALKED = 70, TURNED = 45, RAN = 0.6; // what it takes to have understood: units, degrees, seconds
const PATIENCE = { walk: 500, look: 900, talk: 250, join: 1500, follow: 1800, line: 300, door: 250, open: 500, reach: 1200, run: 400, play: 200, pitch: 1500 }; // ms before a gesture is shown
const INSTEAD = { line: 1500, run: 800 }; // the same, while the other one is written: the light comes and goes as they run round the corners
const PRAISE = 900;    // ms that a gesture stays once made
const OVER = 'over';

// Only those who have never been here. Whoever comes by the link of a match is not asked: they arrive there and not on the campus.
export function isNewcomer(store, { name, progress, measuring }) {
  if (measuring || name) return false;
  if (Object.values(progress ?? {}).some((p) => p === true || (p && Object.keys(p).length))) return false;
  try { return !!store && !store.getItem(KEY); } catch { return false; }
}

// Which gesture is of use, from what the newcomer does. Knows nothing of the page.
export class Lesson {
  constructor() { Object.assign(this, { stage: 'come', made: new Set(), way: 0, turned: 0, ran: 0, last: null, wanted: null, since: 0, shown: null, praise: 0 }); }

  // pos, yaw, speed: of the newcomer. away: how far the guide is, null when nobody knows. waits: the guide stands still.
  // line: the way to the guide shows on the floor. beyond: the guide, or that way, is in front of them. action: what the button of the moment does. Returns the gesture to show, or null; made(it) says whether it has just been made.
  step(dt, { pos, yaw, speed, away = null, waits = false, line = false, beyond = false, action = null }) {
    const { last, made } = this;
    if (last) {
      const d = Math.hypot(pos[0] - last.pos[0], pos[1] - last.pos[1]);
      if (d < 200) this.way += d; // further is not walking
      this.turned += Math.abs(((yaw - last.yaw) % 360 + 540) % 360 - 180);
    }
    this.last = { pos: [...pos], yaw };
    this.ran = speed > 230 ? this.ran + dt : 0;
    if (this.way > WALKED) made.add('walk');
    if (this.turned > TURNED) made.add('look');
    if (this.ran > RAN) made.add('run');

    if (this.praise > 0) { // well done, for a moment
      this.praise -= dt * 1000;
      if (this.praise > 0) return this.shown;
      this.shown = null;
    }
    if (this.shown && this.isMade(this.shown, away)) { this.praise = PRAISE; return this.shown; }
    const want = this.want(away, action, waits, line, beyond);
    if (want !== this.wanted) { this.wanted = want; this.since = 0; }
    this.since += dt * 1000;
    const instead = INSTEAD[this.shown] && INSTEAD[want];
    if (want !== this.shown && !(this.since < instead)) this.shown = want && this.since >= PATIENCE[want] ? want : null;
    return this.shown;
  }

  want(away, action, waits, line, beyond) {
    const { stage, made } = this, first = ['walk', 'look'].find((g) => !made.has(g)) ?? null, lost = away !== null && (waits || away > FAR);
    if (stage === 'lead' || stage === 'run') {
      if (beyond && action === 'open') return 'open'; // it shut between the two
      if (line) return 'line';
    }
    switch (stage) {
      case 'come': return first;
      case 'meet': return away === null ? first : action === 'talk' ? 'talk' : first === 'look' && away !== null && away < CLOSE ? first : 'join'; // behind them?
      case 'lead': return first ?? (lost ? 'follow' : null);
      case 'door': return action === 'open' ? 'door' : 'reach';
      case 'run': return !made.has('run') ? 'run' : lost ? 'follow' : null;
      case 'there': return action === 'game' ? 'play' : 'pitch';
      default: return null;
    }
  }

  isMade(gesture, away) {
    switch (gesture) {
      case 'talk': return this.stage !== 'meet' && this.stage !== 'come';
      case 'door': return this.stage === 'run';
      case 'join': case 'follow': case 'line': case 'open': return false; // they just go
      default: return this.made.has(gesture);
    }
  }
}

// What is written, with fingers and with a keyboard: [ ] is a key, [move] the four that move.
export const WORDS = {
  walk: ['Glisse ton pouce ici pour marcher', '[move] pour marcher'],
  look: ['Glisse de ce côté pour regarder', 'La souris pour regarder autour de toi'],
  join: ['Va voir l’élève au ballon', 'Va voir l’élève au ballon'],
  talk: ['Réponds-lui', '[E] Réponds-lui'],
  follow: ['Suis le ballon', 'Suis le ballon'],
  line: ['Suis la lumière au sol', 'Suis la lumière au sol'],
  door: ['Ouvre-lui la porte', '[E] Ouvre-lui la porte'],
  open: ['Ouvre la porte', '[E] Ouvre la porte'],
  reach: ['Passe devant, jusqu’à la porte', 'Passe devant, jusqu’à la porte'],
  run: ['Touche le coureur pour courir', '[Maj] pour courir'],
  pitch: ['Va sur le terrain', 'Va sur le terrain'],
  play: ['À toi de jouer', '[E] À toi de jouer'],
};
const RING = { talk: 'action', door: 'action', open: 'action', play: 'action', run: 'sprint' }; // the button that is meant

export class Guide {
  // send(message); people, labels: see people.js; keys(): the letters that move; touch(): with fingers?; floor(x, y, z):
  // the height of the ground near there
  constructor({ store, send, people, labels, keys, touch, scene, floor }) {
    Object.assign(this, { store, send, people, labels, keys, touch, scene, floor, trail: null, lesson: null, who: null, asked: false, v: new THREE.Vector3() });
    this.brought = null; // who has taken them to the pitch, and walks away
    const $ = (id) => document.getElementById(id);
    this.el = { hint: $('guideHint'), text: $('guideText'), skip: $('guideSkip'), thumb: $('guideThumb'), mark: $('guideMark') };
    const button = document.querySelector('#touchPad [data-t="action"]');
    if (button) new ResizeObserver(() => this.el.hint.style.setProperty('--action', `${button.offsetWidth}px`)).observe(button); // the line stays beside it
    onTap(this.el.skip, () => this.skip());
    document.addEventListener('keydown', (e) => { if (e.code === 'KeyX' && this.on && !this.away && !e.repeat && !e.target.closest?.('input')) this.skip(); });
  }

  get on() { return !!this.lesson; }
  get arrived() { return this.lesson?.stage === 'there'; } // in the gym
  get sentTo() { return this.lesson?.shown === 'join' ? this.who : null; } // it is written to go to them

  start() {
    Object.assign(this, { lesson: new Lesson(), who: null, asked: false, away: true });
    // the line of light on the floor, for them only
    late('./render/trail.js', import.meta.url).then(({ Trail }) => { this.trail ??= new Trail(this.scene); }, () => { /* no network: the guide waits and calls all the same */ });
  }

  // A stage has just begun, says the server. id: who comes
  stage(name, id) {
    if (id !== undefined && this.lesson) {
      this.who = this.people.expected = id;
      this.never();
    }
    if (!this.lesson) return;
    if (name === OVER) { this.end(); return; }
    this.lesson.stage = name;
    this.way([]); // told again if it still shows
  }

  // The guide waits, out of sight: the way to them, from the newcomer, or nothing once they see each other.
  way(points) { if (this.lesson) this.trail?.show(points, this.floor); }

  never() { try { this.store?.setItem(KEY, OVER); } catch { /* storage unavailable */ } } // comes back

  skip() {
    this.send({ t: 'guide', no: true });
    this.end();
  }

  end() {
    if (this.arrived) this.brought = this.people.all.get(this.who) ?? null;
    this.never();
    this.leave();
  }

  leave() { // the campus
    this.lesson = null;
    this.people.expected = null;
    this.trail?.hide();
    this.show(null);
    this.point(null);
  }

  // Each picture. me: { pos, yaw, speed, action, person } or null when a menu is open; camera: of the picture
  update(dt, me, camera) {
    if (!this.lesson) return;
    this.away = !me;
    if (!me) { this.show(null); this.point(null); return; }
    if (!this.asked) { this.asked = true; this.send({ t: 'guide' }); }
    const p = this.who === null ? null : this.people.known(this.who), at = p?.pos ?? null; // nobody, as long as one cannot see them
    const away = at && Math.hypot(at[0] - me.pos[0], at[1] - me.pos[1]);
    const action = me.action === 'talk' && me.person !== p ? null : me.action;
    const feet = [me.pos[0], me.pos[1], me.pos[2] - 36], line = this.trail?.ahead(feet) ?? null;
    this.trail?.update(dt, feet);
    const to = line ?? at, turn = to ? Math.atan2(to[1] - me.pos[1], to[0] - me.pos[0]) * 180 / Math.PI - me.yaw : 180;
    const gesture = this.lesson.step(dt, { ...me, away, waits: !!at && p.speed < 12, line: !!line, beyond: Math.cos(turn * Math.PI / 180) > 0.6, action });
    this.show(gesture, this.lesson.praise > 0);
    // while the way to them shows, the mark is over it: towards the guide, it would lead against the wall in between
    if (line) this.point([line[0], line[1], line[2] - 40], camera);
    else this.point(at, camera, !!this.labels.all.get('p' + this.who)?.on);
    // nobody came: the two first gestures are all there is to say
    if (this.who === null && !gesture && this.lesson.made.has('walk') && this.lesson.made.has('look')) this.end();
  }

  show(gesture, made = false) {
    const key = gesture && `${gesture}${made ? '!' : ''}${this.keys()}`;
    if (this.key === key) return;
    this.key = key;
    const { hint, text, thumb } = this.el;
    hint.classList.toggle('hidden', !gesture);
    hint.classList.toggle('made', made);
    hint.classList.toggle('high', gesture === 'line'); // off the floor
    thumb.className = this.touch() && !made && (gesture === 'walk' || gesture === 'look') ? gesture : 'hidden';
    for (const b of document.querySelectorAll('#touchPad .meant')) b.classList.remove('meant');
    if (!gesture) return;
    if (!made && RING[gesture]) document.querySelector(`#touchPad [data-t="${RING[gesture]}"]`)?.classList.add('meant');
    const words = WORDS[gesture][this.touch() ? 0 : 1].replace('[move]', () => [...this.keys()].map((k) => `[${k}]`).join(''));
    text.replaceChildren(...words.split(/(\[[^\]]+\])/).filter(Boolean).map((w) => (w[0] === '[' ? Object.assign(document.createElement('kbd'), { textContent: w.slice(1, -1) }) : w)));
  }

  // The mark: over the head of the guide, or a little over the line on the floor; at the edge of the picture on their side. speaking: the bubble already shows them.
  point(at, camera, speaking = false) {
    const { mark } = this.el, w = innerWidth, h = innerHeight, { v } = this;
    let x, y, turn = 0, hidden = !at;
    if (at) {
      v.set(at[0], at[2] + 84, -at[1]).applyMatrix4(camera.matrixWorldInverse);
      const ahead = v.z < -1, side = v.x, up = v.y;
      v.applyMatrix4(camera.projectionMatrix);
      if (ahead && Math.abs(v.x) < 0.84 && Math.abs(v.y) < 0.8) {
        x = (v.x + 1) / 2 * w; y = (1 - v.y) / 2 * h;
        hidden = speaking;
      } else { // on an ellipse that leaves the buttons and the texts free
        const a = Math.atan2(ahead ? v.y : up * 0.2, ahead ? v.x : side || 1);
        x = w / 2 + Math.cos(a) * w * 0.4; y = h / 2 - Math.sin(a) * h * 0.3;
        turn = -a * 180 / Math.PI - 90;
      }
    }
    if (this.marked !== !hidden) mark.classList.toggle('hidden', !(this.marked = !hidden));
    if (hidden) return;
    mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn.toFixed(0)}deg)`;
  }
}
