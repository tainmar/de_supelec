// On-screen controls for phones and tablets: a floating stick on the left, drag-to-look on the right, buttons.
// Turns fingers into BTN bits, look deltas and named presses; it knows nothing about the game itself.

import { BTN } from '/shared/constants.js';
import { STICK, readStick } from '/shared/touch-assist.js';

const HOLD = { fire: BTN.ATTACK, alt: BTN.ATTACK2, jump: BTN.JUMP, reload: BTN.RELOAD, drop: BTN.DROP };
const LOOK_FROM = new Set(['fire', 'alt', 'jump', 'duck', 'reload', 'sprint']); // these buttons can be dragged to aim
const BUTTON_SLOP = 8;           // px a finger may roll on a button before it starts turning the view
const TAP_MS = 250, TAP_PX = 10;
const SLIP_PX = 15; // further, a finger on a button of a menu did not want to press it: as far as browsers let it go

export function noDefault(e) { if (e.cancelable) e.preventDefault(); }

// For a button that shows while one walks: phones make no click as long as the other thumb holds the stick.
export function onTap(button, f) {
  button.addEventListener('touchend', (e) => {
    noDefault(e); // or the click would come too, when there is one
    const { clientX, clientY } = [...e.changedTouches].find((t) => button.contains(t.target)); // another one may leave at the same time
    if (button.contains(document.elementFromPoint(clientX, clientY))) f();
  }, { passive: false });
  button.addEventListener('click', f);
}

// The same for every other button of the page: what comes up while one walks finds a thumb on the stick, and its way out must answer,
// whichever of the two leaves first. The click says where the finger is, as one of the browser: a menu that has just come up does not
// take the second tap of a finger that is still there (lobby.js). And for its lists: with a thumb on the stick, no browser scrolls them.
export function clickAlways() {
  const ours = new Map(); // finger -> the button it came down on, the list it may scroll, where it was, and whether it slid
  let several = false; // since the first finger of those on the screen: the browser makes no click for any of them
  document.addEventListener('touchstart', (e) => {
    several = e.touches.length > 1;
    if (!several) ours.clear();
    if (e.defaultPrevented) return; // the others answer by themselves
    const button = e.target.closest?.('button') ?? null, list = scrolls(e.target);
    if (button || list) for (const t of e.changedTouches) if (e.target.contains(t.target)) ours.set(t.identifier, { button, list, x: t.clientX, y: t.clientY, last: t.clientY, slid: false });
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    for (const { identifier, clientX, clientY } of e.changedTouches) {
      const f = ours.get(identifier);
      if (!f) continue;
      f.slid ||= Math.hypot(clientX - f.x, clientY - f.y) > SLIP_PX;
      if (several && f.slid && f.list && e.cancelable) { e.preventDefault(); f.list.scrollTop -= clientY - f.last; }
      f.last = clientY;
    }
  }, { passive: false });
  document.addEventListener('touchcancel', (e) => { for (const t of e.changedTouches) ours.delete(t.identifier); });
  document.addEventListener('touchend', (e) => {
    for (const { identifier, target, clientX, clientY } of e.changedTouches) {
      if (!e.target.contains(target)) continue; // two that leave at once: each has its own event, some browsers name both in each
      const { button, slid } = ours.get(identifier) ?? {};
      ours.delete(identifier);
      if (!button || slid || !several || button.disabled || !e.cancelable || e.defaultPrevented || !button.contains(document.elementFromPoint(clientX, clientY))) continue;
      e.preventDefault();
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, detail: 1, clientX, clientY }));
    }
  }, { passive: false });
}

// What moves up and down under a finger that comes down there, or null.
function scrolls(el) {
  for (; el && el !== document.body; el = el.parentElement) if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  return null;
}

export class TouchControls {
  // onLook(dx, dy, pxPerMs); onPress(name); onRelease(name, heldMs); onTap(): short touch on the look area
  // watching(): somebody else is followed, there is nothing to walk with: the whole screen looks and taps, however slowly
  constructor({ onLook, onPress, onRelease, onTap, watching = () => false }) {
    this.cb = { onLook, onPress, onRelease, onTap, watching };
    this.zones = document.getElementById('touchZones');
    this.pad = document.getElementById('touchPad');
    this.stick = document.getElementById('tStick');
    this.knob = document.getElementById('tKnob');
    this.el = {};
    for (const b of this.pad.querySelectorAll('[data-t]')) this.el[b.dataset.t] = b;
    this.fingers = new Map(); // pointerId -> { role, el, x, y, ... }
    this.resting = new Map(); // the same, for a thumb on the stick while something else has the screen: see rest()
    this.ducked = false;
    this.sprint = false; // a tap starts it, letting go of the stick ends it
    this.clicks = 0; // buttons pressed since the last command: a tap shorter than a tick still counts
    this.sector = -1;
    this.moveBits = 0;
    this.next = 0; this.places = []; // boxes()

    for (const root of [this.zones, this.pad]) {
      root.addEventListener('pointerdown', (e) => this.down(e));
      // no emulated mouse events, double-tap zoom, magnifier or long-press menu
      root.addEventListener('touchstart', noDefault, { passive: false });
    }
    // touches are captured by the element they started on, so everything still bubbles up to the document
    document.addEventListener('pointermove', (e) => this.move(e));
    document.addEventListener('pointerup', (e) => this.up(e));
    document.addEventListener('pointercancel', (e) => this.up(e, true));
    // the only finger on the screen: if another one was resting, nobody was told that it left
    document.addEventListener('touchstart', (e) => { if (e.touches.length === 1) this.resting.clear(); }, { capture: true, passive: true });
  }

  down(e) {
    e.preventDefault();
    const el = e.target.closest('[data-t]');
    if (!el) return;
    const role = el.dataset.t, watching = this.cb.watching(), zone = el.classList.contains('tzone');
    const f = { role, watching, el, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, t0: e.timeStamp, speed: 0, moved: false };
    if (zone) this.land(f, el);
    this.fingers.set(e.pointerId, f);
    if (zone) return;
    el.classList.add('down');
    if (role === 'duck') this.setDuck(!this.ducked);
    if (role === 'sprint') { this.setSprint(!this.sprint); if (this.sprint) this.setDuck(false); }
    if (HOLD[role]) this.clicks |= HOLD[role];
    this.cb.onPress(role);
  }

  // A finger with no button under it walks on the left half, and looks around on the right one.
  land(f, zone) {
    f.el = zone;
    f.role = f.watching || this.held('move') ? 'look' : zone.dataset.t; // or a second finger on the left half
    if (f.role !== 'move') return;
    f.cx = f.x; f.cy = f.y;
    this.stick.classList.add('on');
    this.drawStick(f);
  }

  move(e) {
    const f = this.fingers.get(e.pointerId) ?? this.resting.get(e.pointerId);
    if (!f) return;
    // a thumb that comes down on the small map and slides did not want the plan (radar.js): it does what it would do beside it
    if (f.role === 'map' && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) >= TAP_PX) {
      f.el.classList.remove('down');
      f.moved = true;
      this.land(f, document.elementsFromPoint(f.x0, f.y0).find((el) => el.classList.contains('tzone')));
    }
    // a thumb that waited on the left for the next round walks from where it is
    if (f.role === 'look' && f.watching && f.el.dataset.t === 'move' && !this.cb.watching() && !this.held('move')) {
      f.role = 'move'; f.cx = f.x; f.cy = f.y;
      this.stick.classList.add('on');
    }
    if (f.role === 'move') {
      f.x = e.clientX; f.y = e.clientY;
      // the base follows a thumb that slides past the rim, so reversing direction is immediate
      const dx = f.x - f.cx, dy = f.y - f.cy, d = Math.hypot(dx, dy);
      if (d > STICK.radius) { f.cx += dx * (1 - STICK.radius / d); f.cy += dy * (1 - STICK.radius / d); }
      if (this.fingers.has(e.pointerId)) this.drawStick(f);
      return;
    }
    if (f.role !== 'look' && !LOOK_FROM.has(f.role)) return;
    if (!f.moved && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) >= (f.role === 'look' ? TAP_PX : BUTTON_SLOP)) {
      f.moved = true;
      if (f.role !== 'look') { f.x = e.clientX; f.y = e.clientY; f.t = e.timeStamp; }
    }
    if (f.role !== 'look' && !f.moved) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    const dt = Math.max(4, e.timeStamp - f.t);
    f.speed += (Math.hypot(dx, dy) / dt - f.speed) * 0.5;
    f.x = e.clientX; f.y = e.clientY; f.t = e.timeStamp;
    if (dx || dy) this.cb.onLook(dx, dy, f.speed);
  }

  up(e, cancelled = false) {
    this.resting.delete(e.pointerId);
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    const ms = e.timeStamp - f.t0;
    if (f.role === 'move') this.resetStick();
    else if (f.role === 'look') {
      if (cancelled || f.moved || !(ms < TAP_MS || f.watching && this.cb.watching())) return;
      for (const other of this.fingers.values()) if (other.role === 'look') other.moved = true; // two fingers at once are one touch; not the one on a button, whose view would jump
      this.cb.onTap();
    }
    else {
      f.el.classList.remove('down');
      this.cb.onRelease(f.role, cancelled ? Infinity : ms);
    }
  }

  drawStick(f) {
    const r = readStick(f.x - f.cx, f.y - f.cy, this.sector);
    this.sector = r.sector;
    this.moveBits = r.buttons;
    this.stick.style.left = f.cx + 'px';
    this.stick.style.top = f.cy + 'px';
    this.stick.classList.toggle('walk', (r.buttons & BTN.WALK) !== 0);
    this.knob.style.transform = `translate(${f.x - f.cx}px, ${f.y - f.cy}px)`;
  }

  resetStick() {
    this.setSprint(false);
    this.sector = -1;
    this.moveBits = 0;
    this.stick.classList.remove('on', 'walk');
    this.stick.style.left = this.stick.style.top = this.knob.style.transform = '';
  }

  setSprint(on) {
    this.sprint = on;
    this.el.sprint.classList.toggle('active', on);
  }

  setDuck(on) {
    this.ducked = on;
    this.el.duck.classList.toggle('active', on);
  }

  // Is a finger holding this control?
  held(role) {
    for (const f of this.fingers.values()) if (f.role === role) return true;
    return false;
  }

  // Is the player moving or aiming right now? (Aim assist never moves the view of an idle player.)
  get engaged() {
    for (const f of this.fingers.values()) if (f.role === 'move' || f.role === 'look' || LOOK_FROM.has(f.role)) return true;
    return false;
  }

  // Buttons for the next command.
  take() {
    for (const [id, f] of this.resting) {
      this.fingers.set(id, f);
      this.stick.classList.add('on');
      this.drawStick(f);
    }
    this.resting.clear();
    let b = this.moveBits | this.clicks | (this.ducked ? BTN.DUCK : 0);
    for (const f of this.fingers.values()) b |= HOLD[f.role] || 0;
    this.clicks = 0;
    return b;
  }

  // Something else takes the screen, a menu or somebody who speaks: every button is let go of. A thumb that stays on the stick until
  // it is over walks on: one has not lifted it, and nothing else would move.
  rest() {
    const stay = [...this.resting, ...[...this.fingers].filter(([, f]) => f.role === 'move')];
    this.reset();
    this.resting = new Map(stay);
  }

  // Lift every finger: the app went to the background...
  reset() {
    for (const f of this.fingers.values()) f.el.classList.remove('down');
    this.fingers.clear();
    this.resting.clear();
    this.clicks = 0;
    this.resetStick();
  }

  show(role, on) { this.el[role].classList.toggle('hidden', !on); }

  // Where the buttons and the stick are on the screen, for what is drawn around them. Measured four times a second at most
  boxes(now) {
    if (now >= this.next) {
      this.next = now + 250;
      this.places = [this.stick, ...Object.values(this.el)].map((el) => el.getBoundingClientRect()).filter((b) => b.width);
    }
    return this.places;
  }

  icon(role, id) {
    const u = this.el[role].querySelector('use');
    if (u.getAttribute('href') !== '#' + id) u.setAttribute('href', '#' + id);
  }
}
