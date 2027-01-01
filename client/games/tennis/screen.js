// What is written over the picture, and what one touches: choose the effect, then hold the large button, slide to aim
// while the gauge goes up, and let go. All in one gesture: nothing moves before. The other thumb may aim too. With a mouse, its
// button and its moves; with keys, space, arrows and 1 2 3.
import { onTap } from '../../touch.js';
import { DROPPED, EFFECTS, clamp } from './rules.js';

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const write = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const WAYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, 1], KeyS: [0, -1] };
const PICK = { Digit1: 'flat', Digit2: 'slice', Digit3: 'kick', Numpad1: 'flat', Numpad2: 'slice', Numpad3: 'kick' };
const SLIDE = { touch: [0.045, 0.024], mouse: [0.014, 0.014] }; // metres of the court for a point of the screen
export const TIPS = { flat: 'À plat : rapide, vise loin', slice: 'Slicé : fuit à gauche', kick: 'Lifté : sûr, saute à droite' };
const kmh = (v) => `${Math.round(v)} km/h`;

export class Screen {
  // on: { press, release, cancel, slide(dx, dy), choose(effect), skip, pause(on), leave, again, used }
  constructor(game, on) {
    this.on = on; this.keys = new Set(); this.fingers = new Map(); this.serving = null; this.wordEnds = 0; this.paused = false;
    const phone = document.documentElement.classList.contains('touch') || game.phone;
    this.touch = phone;
    const box = this.box = el('div', 'tennis' + (phone ? '' : ' keys'));
    this.menu = el('button', 'menu', '❚❚'); this.menu.setAttribute('aria-label', 'Pause');
    this.board = el('div', 'board'); this.dots = Array.from({ length: 10 }, () => el('i')); this.count = el('b');
    const row = el('div', 'dots'); row.append(...this.dots); this.board.append(this.count, row);
    this.radar = el('div', 'radar'); this.radar.append(el('b'), el('span'));
    this.word = el('div', 'word'); this.word.append(el('b'), el('span'));
    this.hint = el('div', 'hint');
    this.effects = el('div', 'effects');
    this.picks = Object.entries(EFFECTS).map(([id, { name }], i) => { const b = el('button', 'pick'); b.dataset.effect = id; b.append(el('i', id), el('span', '', name)); if (!phone) b.append(el('kbd', '', String(i + 1))); return b; });
    this.effects.append(...this.picks);
    this.gauge = el('div', 'gauge'); this.zone = el('i', 'zone'); this.level = el('i', 'level'); this.gauge.append(this.zone, this.level);
    this.serve = el('button', 'serve', 'SERVIR');
    this.panel = el('div', 'end hidden'); this.title = el('h2'); this.facts = el('p'); this.more = el('p', 'record');
    this.again = el('button', 'primary', 'Rejouer'); this.leave = el('button', '', 'Quitter');
    const both = el('div', 'both'); both.append(this.leave, this.again); this.panel.append(this.title, this.facts, this.more, both);
    this.stop = el('div', 'end hidden'); const goOn = el('button', 'primary', 'Reprendre'), out = el('button', '', 'Quitter'), two = el('div', 'both'); two.append(out, goOn);
    this.stop.append(el('h2', '', 'Pause'), el('p', '', phone ? 'Choisis l’effet, maintiens SERVIR, glisse pour viser pendant que la jauge monte, et lâche dans le vert.' : '1 2 3 pour l’effet. Maintiens le clic ou espace, vise pendant que la jauge monte (souris ou flèches), et lâche dans le vert.'), two);
    this.veil = el('div', 'veil', 'On cherche les balles…');
    box.append(this.gauge, this.effects, this.serve, this.board, this.radar, this.word, this.hint, this.veil, this.menu, this.panel, this.stop);
    game.root.append(box);

    const inPanel = (e) => e.target.closest?.('.end, .menu');
    game.on(box, 'pointerdown', (e) => {
      if (e.target.closest?.('.menu') && !e.isPrimary) { on.pause(true); return; } // the browser only clicks for the first thumb
      if (inPanel(e)) return;
      on.used();
      if (this.closed) return;
      if (on.skip()) return;
      const pick = e.target.closest('.pick');
      if (pick) { on.choose(pick.dataset.effect); return; }
      if (e.target.closest('.serve') || (e.pointerType === 'mouse' && e.button === 0)) { if (this.serving === null && on.press()) this.hold(e.pointerId); }
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    });
    game.on(document, 'pointermove', (e) => {
      if (this.closed) return;
      const mouse = e.pointerType === 'mouse', from = this.fingers.get(e.pointerId), [x, y] = SLIDE[mouse ? 'mouse' : 'touch'];
      if (from || mouse) this.fingers.set(e.pointerId, [e.clientX, e.clientY]); // the mouse also aims with the space bar down
      if (!from) return;
      on.slide((e.clientX - from[0]) * x, -(e.clientY - from[1]) * y);
      on.used();
    });
    for (const end of ['pointerup', 'pointercancel']) game.on(document, end, (e) => {
      if (e.pointerType !== 'mouse') this.fingers.delete(e.pointerId);
      if (this.serving === e.pointerId) { this.hold(null); if (end === 'pointerup') on.release(); else on.cancel(); }
    });
    // The browser would zoom, scroll, or click twice.
    game.on(box, 'touchstart', (e) => { if (e.cancelable && !inPanel(e)) e.preventDefault(); }, { passive: false });
    game.on(box, 'contextmenu', (e) => e.preventDefault());
    game.on(window, 'blur', () => this.drop());
    game.on(document, 'visibilitychange', () => { if (document.hidden) this.drop(); });
    game.on(document, 'keydown', (e) => {
      if (this.box.isConnected === false || e.target.closest?.('input, select')) return;
      if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) on.pause(!this.paused); return; }
      const known = e.code === 'Space' || e.code in WAYS || e.code in PICK;
      if (!known || this.closed) return;
      e.preventDefault(); e.stopPropagation(); on.used();
      if (e.repeat) return;
      if (on.skip()) return;
      if (e.code in PICK) on.choose(PICK[e.code]);
      else if (e.code === 'Space') { if (this.serving === null && on.press()) this.hold('Space'); } else this.keys.add(e.code);
    }, true);
    game.on(document, 'keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space' && this.serving === 'Space') { this.hold(null); on.release(); } }, true);
    this.menu.addEventListener('click', () => on.pause(true));
    for (const [b, f] of [[goOn, () => on.pause(false)], [out, on.leave], [this.leave, on.leave], [this.again, on.again]]) onTap(b, f); // the thumb may still be on SERVIR
  }

  get closed() { return this.paused || !this.panel.classList.contains('hidden'); }
  hold(who) { this.serving = who; this.serve.classList.toggle('down', who !== null); }
  drop() { this.keys.clear(); this.fingers.clear(); if (this.serving !== null) { this.hold(null); this.on.cancel(); } }
  pause(on) { this.drop(); this.paused = on; this.stop.classList.toggle('hidden', !on); }

  say(title, sub = '', ms = 1200, kind = '') {
    const [a, b] = this.word.children;
    write(a, title); write(b, sub);
    this.word.className = 'word ' + kind;
    void this.word.offsetWidth; // starts the animation again
    this.word.classList.add('on');
    this.wordEnds = performance.now() + ms;
  }

  speed(v, note) { const [a, b] = this.radar.children; write(a, v ? kmh(v) : ''); write(b, note); this.radar.classList.toggle('on', !!v); }

  draw(g, dt, { intro, hint }) {
    for (const k of this.keys) this.on.slide(WAYS[k][0] * 3.6 * dt, WAYS[k][1] * 2 * dt);
    if (this.wordEnds && performance.now() > this.wordEnds) { this.word.classList.remove('on'); this.wordEnds = 0; }
    const mine = !intro && (g.phase === 'ready' || g.phase === 'toss' || g.phase === 'swing');
    this.box.classList.toggle('mine', mine);
    this.box.classList.toggle('intro', !!intro);
    this.box.classList.toggle('tossed', g.phase === 'toss' || g.phase === 'swing');
    write(this.count, `${g.aces} ace${g.aces > 1 ? 's' : ''}`);
    this.dots.forEach((d, i) => { const c = g.points[i] ?? (i === g.points.length ? (g.second ? 'now second' : 'now') : ''); if (d.className !== c) d.className = c; });
    for (const b of this.picks) b.classList.toggle('chosen', b.dataset.effect === g.effect);
    const [a, b] = EFFECTS[g.effect].zone, k = (x) => `${(x / DROPPED * 100).toFixed(1)}%`;
    this.zone.style.bottom = k(a); this.zone.style.height = k(b - a);
    this.level.style.height = k(clamp(g.gauge, 0, DROPPED));
    this.level.classList.toggle('good', g.gauge >= a && g.gauge <= b); this.level.classList.toggle('late', g.gauge > b);
    write(this.hint, hint ?? '');
  }

  finish({ title, facts, record }) { write(this.title, title); write(this.facts, facts); write(this.more, record); this.panel.classList.remove('hidden'); }
  restart() { this.panel.classList.add('hidden'); }
  dispose() { this.box.remove(); }
}
