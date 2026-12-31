// The hands of a football player: thumbs, keyboard and mouse, or a gamepad. All give the same thing: a direction and five buttons.
import { BUTTON } from './match.js';

const { PASS, SHOOT, THROUGH, SPRINT, TRICK } = BUTTON;
// by place on the keyboard: the same on AZERTY and QWERTY
const KEYS = {
  KeyJ: PASS, Space: PASS, KeyK: SHOOT, KeyL: THROUGH, KeyE: THROUGH, KeyI: TRICK, KeyF: TRICK, ShiftLeft: SPRINT, ShiftRight: SPRINT,
};
const WAYS = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const MOUSE = { 0: PASS, 1: TRICK, 2: SHOOT };
const PAD = { 0: PASS, 1: SHOOT, 2: TRICK, 3: THROUGH, 5: SPRINT, 7: SPRINT };
const MENUS = '.fmenu, .fpause, .fready, #footEnd'; // to be tapped as anything else on a page
const RADIUS = 46, DEAD = 0.16;
const RUN = 1.45; // the thumb pushed that far past the rim sprints: no second finger needed

export class Controls {
  // root: the element of the match, which holds the stick and the buttons ([data-b]). on(target, type, heed, options): listens
  // until the match is put away
  constructor(root, on) {
    this.root = root;
    this.on = false;
    this.keys = new Set(); this.mouse = 0; this.tapped = 0;
    this.fingers = new Map(); // pointerId -> { bit }, { stick } or { menu }
    this.stick = root.querySelector('.fstick'); this.knob = this.stick.firstElementChild;
    this.push = { x: 0, y: 0, run: false };
    this.used = performance.now(); // last time something was touched
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    // before the campus sees them
    on(document, 'keydown', (e) => {
      if (!this.on || e.target.closest?.('input, select') || !(e.code in KEYS || e.code in WAYS)) return;
      stop(e);
      if (e.repeat) return;
      this.used = performance.now();
      this.keys.add(e.code);
      this.tapped |= KEYS[e.code] ?? 0;
    }, true);
    on(document, 'keyup', (e) => this.keys.delete(e.code), true);
    on(window, 'blur', () => this.reset());
    on(root, 'pointerdown', (e) => this.down(e));
    on(root, 'touchstart', (e) => {
      if (e.cancelable && (e.touches.length > 1 || !e.target.closest(MENUS))) e.preventDefault();
    }, { passive: false });
    on(root, 'contextmenu', (e) => e.preventDefault());
    on(document, 'pointermove', (e) => this.move(e));
    for (const end of ['pointerup', 'pointercancel']) on(document, end, (e) => this.up(e));
  }

  down(e) {
    // The browser only clicks for the first thumb. The other can open the menu while a shot is held.
    if (e.pointerType === 'touch' && !e.isPrimary) {
      const menu = e.target.closest('.fmenu, .fpause button, .fready button, #footEnd button');
      if (menu) { this.fingers.set(e.pointerId, { menu }); return; }
    }
    if (!this.on || e.target.closest(MENUS)) return;
    this.used = performance.now();
    if (e.pointerType === 'mouse') {
      this.mouse |= MOUSE[e.button] ?? 0; this.tapped |= MOUSE[e.button] ?? 0;
      return;
    }
    const b = e.target.closest('[data-b]');
    if (b) {
      const bit = Number(b.dataset.b);
      this.fingers.set(e.pointerId, { bit, el: b });
      this.tapped |= bit;
      b.classList.add('down');
    } else if (e.clientX < innerWidth * 0.5 && ![...this.fingers.values()].some((f) => f.stick)) {
      this.fingers.set(e.pointerId, { stick: true, x: e.clientX, y: e.clientY });
      this.stick.classList.add('on');
      this.show(e.clientX, e.clientY, 0, 0);
    }
  }

  move(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f?.stick) return;
    let dx = e.clientX - f.x, dy = e.clientY - f.y;
    const d = Math.hypot(dx, dy), far = RADIUS * 1.75;
    if (d > far) { f.x += dx * (1 - far / d); f.y += dy * (1 - far / d); dx *= far / d; dy *= far / d; } // the base follows a thumb that wanders off
    const k = Math.min(1, d / RADIUS);
    this.push = k < DEAD ? { x: 0, y: 0, run: false } : { x: (dx / Math.hypot(dx, dy)) * k, y: (-dy / Math.hypot(dx, dy)) * k, run: d > RADIUS * RUN };
    this.show(f.x, f.y, dx, dy);
  }

  up(e) {
    if (e.pointerType === 'mouse') { this.mouse &= ~(MOUSE[e.button] ?? 0); return; }
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (f.menu && e.type === 'pointerup' && f.menu.contains(f.menu.ownerDocument.elementFromPoint(e.clientX, e.clientY))) f.menu.click();
    f.el?.classList.remove('down');
    if (f.stick) this.rest();
  }

  rest() {
    this.push = { x: 0, y: 0, run: false };
    this.stick.classList.remove('on', 'run');
    this.stick.style.left = this.stick.style.top = this.knob.style.transform = '';
  }

  show(x, y, dx, dy) {
    this.stick.style.left = x + 'px'; this.stick.style.top = y + 'px';
    this.stick.classList.toggle('run', this.push.run);
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  reset() {
    this.keys.clear(); this.mouse = this.tapped = 0;
    for (const f of this.fingers.values()) f.el?.classList.remove('down');
    this.fingers.clear();
    this.rest();
  }

  // Once per tick. A tap shorter than a tick still counts for one.
  read() {
    let { x, y } = this.push, buttons = this.mouse | this.tapped | (this.push.run ? SPRINT : 0);
    this.tapped = 0;
    for (const f of this.fingers.values()) buttons |= f.bit ?? 0;
    for (const k of this.keys) {
      buttons |= KEYS[k] ?? 0;
      if (WAYS[k]) { x += WAYS[k][0]; y += WAYS[k][1]; }
    }
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (pad?.mapping !== 'standard') continue;
      const [px, py] = pad.axes, k = Math.hypot(px, py);
      if (k > 0.25) { x += px; y -= py; }
      for (const b in PAD) if (pad.buttons[b]?.pressed) buttons |= PAD[b];
    }
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    if (d > 0 || buttons) this.used = performance.now();
    return { x, y, buttons };
  }
}
