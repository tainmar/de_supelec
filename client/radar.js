// The plan of the place: a small one that turns with the player, and a large one on demand (N). Drawn from the faces of
// the map, one picture per storey. Shows teammates, the sites and the bomb, never the enemies.

import { FACE_INTS, FACE_FLOATS } from '/shared/mapdata.js';
import { placeAt, placeOf, placesOf } from '/shared/places.js';
import { GATES } from '/shared/campus.js';
import { PlanView, aim, apart, areaOf, atHome, choices, namesOf, pinned, placeNames } from './plan.js';

const SPAN = 2300; // units across the small plan
// Drawn by the processor: with the graphics memory full, Chromium leaves a large accelerated canvas empty, without an error.
const paint = (canvas) => canvas.getContext('2d', { willReadFrequently: true });

const TEAM_COLOR = { 1: '#e6a53a', 2: '#6fa8ff' };

export class Radar {
  constructor(small, label, large, unitsPerPixel) {
    this.small = small; this.label = label; this.large = large; this.upp = unitsPerPixel;
    this.storeys = new Map();
    this.name = null;
    this.view = new PlanView(); // of the large one
    this.measured = null;
  }

  // Where the small one is on the screen, with the name of the place: the bubbles leave it free. Measured again every
  // second: a match or a finger after the mouse move it, and nothing says so. At once when the screen is another one: a phone
  // is turned, and a bubble went under the map until the next second.
  get corner() {
    const now = performance.now(), screen = `${innerWidth} ${innerHeight}`;
    if (!this.measured?.width || this.screen !== screen || now - this.since > 1000) { // no width: a mini-game hid it
      this.measured = this.label.parentElement.getBoundingClientRect();
      this.since = now; this.screen = screen;
    }
    return this.measured;
  }

  setMap(map, sites, id) {
    this.map = map;
    this.gates = (GATES[id] ?? []).map(({ at }) => at); // to the other places
    const { floors, matches, shut = [] } = placeOf(id), match = matches?.[id];
    this.low = floors.ground; this.high = floors.storey; // from one floor to the next
    // a match is played in a part of the place, and some doors are shut there
    this.places = placesOf(id).filter(([name, , , x1]) => !match || (x1 >= (match.shows[0] ?? -Infinity) && x1 < (match.shows[1] ?? Infinity) && !shut.includes(name)));
    this.storeys.clear(); this.kept = this.joined = this.written = null; this.home = undefined;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const I = map.faceInts, V = map.verts;
    for (let i = 0; i < I.length; i += FACE_INTS) {
      if (I[i + 3] < 0) continue; // sky
      for (let v = I[i]; v < I[i] + I[i + 1]; v++) {
        x0 = Math.min(x0, V[v * 3]); x1 = Math.max(x1, V[v * 3]);
        y0 = Math.min(y0, V[v * 3 + 1]); y1 = Math.max(y1, V[v * 3 + 1]);
      }
    }
    this.box = [x0, y0, x1, y1];
    this.sites = sites.map((s) => {
      const x = (s.mins[0] + s.maxs[0]) / 2, y = (s.mins[1] + s.maxs[1]) / 2;
      // the nearest name is the one of a bomb target
      const near = match.sites.slice().sort((a, b) => Math.hypot(a[1] - x, a[2] - y) - Math.hypot(b[1] - x, b[2] - y))[0];
      return { x, y, name: near[0] };
    });
  }

  // Floors in grey, lighter when higher, dark when they are a storey below, grass in green, walls as light lines.
  storey(n) {
    let c = this.storeys.get(n);
    if (c) return c;
    const [x0, y0, x1, y1] = this.box, { map, upp } = this;
    c = document.createElement('canvas');
    c.width = Math.ceil((x1 - x0) / upp); c.height = Math.ceil((y1 - y0) / upp);
    const ctx = paint(c), base = this.low + n * this.high;
    const I = map.faceInts, F = map.faceFloats, V = map.verts;
    const px = (v) => (V[v * 3] - x0) / upp, py = (v) => (y1 - V[v * 3 + 1]) / upp;
    const floors = [], walls = [];
    for (let i = 0, f = 0; i < I.length; i += FACE_INTS, f += FACE_FLOATS) {
      if (I[i + 3] < 0) continue;
      const nz = F[f + 2], a = I[i], b = a + I[i + 1];
      let lo = 1e9, hi = -1e9;
      for (let v = a; v < b; v++) { const z = V[v * 3 + 2]; if (z < lo) lo = z; if (z > hi) hi = z; }
      if (nz > 0.6) { if (hi < base + 125) floors.push([lo, i, a, b]); }
      else if (Math.abs(nz) < 0.2 && hi - lo > 60 && lo < base + 50 && hi > base + 45) walls.push([a, b]);
    }
    floors.sort((p, q) => p[0] - q[0]);
    for (const [z, i, a, b] of floors) {
      const light = Math.max(0, Math.min(1, (z - base + 90) / 215));
      const green = /grass|green|undergrowth|forest|lawn/i.test(map.textures[I[i + 2]].name);
      const [r, g, b0] = green ? [50 + light * 24, 78 + light * 34, 50 + light * 20] : [70 + light * 60, 76 + light * 60, 86 + light * 60], k = z > base - 90 ? 1 : 0.55;
      ctx.fillStyle = `rgb(${r * k}, ${g * k}, ${b0 * k})`;
      ctx.beginPath();
      for (let v = a; v < b; v++) if (v === a) ctx.moveTo(px(v), py(v)); else ctx.lineTo(px(v), py(v));
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.stroke(); // hides the seams between neighbouring faces
    }
    ctx.strokeStyle = '#eef1f5';
    ctx.lineWidth = Math.max(1, 11 / upp);
    ctx.beginPath();
    for (const [a, b] of walls) {
      // seen from above a wall is a line: between its two farthest corners
      let d = 0, p = a, q = a;
      for (let v = a; v < b; v++) for (let w = v + 1; w < b; w++) { const e = Math.hypot(px(v) - px(w), py(v) - py(w)); if (e > d) { d = e; p = v; q = w; } }
      ctx.moveTo(px(p), py(p)); ctx.lineTo(px(q), py(q));
    }
    ctx.stroke();
    this.storeys.set(n, c);
    return c;
  }

  place(x, y, feet) {
    return placeAt(this.places, x, y, feet) ?? 'Extérieur';
  }

  // me: { x, y, feet, yaw (rad), team, alive }; mates: [{ x, y, yaw, team, name }]; bomb: { x, y } or null; goals(me): where the quests left take place, [{ text, x, y }], or null
  draw(me, mates, bomb, goals = null) {
    if (!this.map) return;
    const name = this.place(me.x, me.y, me.feet);
    if (name !== this.name) { this.label.textContent = this.name = name; this.measured = null; }
    const n = Math.max(0, Math.round((me.feet - this.low) / this.high)), picture = this.storey(n);
    const c = this.fit(this.small), ctx = paint(c), r = c.width / 2;
    ctx.save();
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.beginPath(); ctx.arc(r, r, r - 1, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(14, 17, 22, 0.72)'; ctx.fillRect(0, 0, c.width, c.height);
    const k = c.width / SPAN; // pixels per unit
    const turn = me.yaw - Math.PI / 2; // the view points up
    ctx.translate(r, r); ctx.rotate(turn); ctx.scale(k * this.upp, k * this.upp);
    ctx.globalAlpha = 0.92;
    ctx.drawImage(picture, -(me.x - this.box[0]) / this.upp, -(this.box[3] - me.y) / this.upp);
    ctx.restore();
    const cos = Math.cos(turn), sin = Math.sin(turn), dot = c.width / 180;
    const at = (x, y, edge) => { // kept on the edge when out of the plan
      const dx = (x - me.x) * k, dy = (me.y - y) * k;
      let sx = dx * cos - dy * sin, sy = dx * sin + dy * cos;
      const d = Math.hypot(sx, sy), max = r - edge;
      if (d > max) { sx *= max / d; sy *= max / d; }
      return [r + sx, r + sy];
    };
    for (const s of this.sites) this.letter(ctx, ...at(s.x, s.y, 11 * dot), s.name, dot);
    for (const [x, y] of this.gates) if (Math.hypot(x - me.x, y - me.y) * k < r - 9 * dot) this.ring(ctx, ...at(x, y, 0), dot);
    if (bomb) this.bomb(ctx, ...at(bomb.x, bomb.y, 7 * dot), dot);
    for (const m of mates) this.arrow(ctx, ...at(m.x, m.y, 6 * dot), turn - m.yaw + Math.PI / 2, TEAM_COLOR[m.team], 5 * dot);
    this.arrow(ctx, r, r, 0, '#ffffff', 7 * dot);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'; ctx.lineWidth = dot * 1.5;
    ctx.beginPath(); ctx.arc(r, r, r - dot, 0, Math.PI * 2); ctx.stroke();
    if (!this.large.classList.contains('hidden')) this.whole(me, mates, bomb, picture, goals);
  }

  // The large plan: opened and closed by N, or by a tap. While it is open a finger moves it and two fingers zoom.
  toggle() {
    this.large.classList.toggle('hidden');
    this.view.reset();
  }

  // Something else takes the screen. A finger that was opening it does not any more.
  close() {
    if (!this.large.classList.contains('hidden')) this.toggle();
    this.tap = null;
  }

  // button: the element that takes the fingers, laid over the plan while it is open. Only a tap opens it: a thumb that
  // comes down there to walk slides away, and the controls (touch.js) take it over.
  touch(button) {
    const down = new Map(), at = (e) => { const r = this.large.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    window.addEventListener('resize', () => { this.measured = null; });
    this.tap = null; // { x, y, t } of a finger that may still be a tap
    button.addEventListener('pointerdown', (e) => {
      if (!this.large.classList.contains('hidden')) { e.stopPropagation(); e.preventDefault(); } // the fingers on the large plan are its own
      this.tap = down.size ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp };
      down.set(e.pointerId, at(e));
    });
    document.addEventListener('pointermove', (e) => {
      if (!down.has(e.pointerId)) return;
      if (this.tap && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < 10) return; // a finger always rolls a little
      this.tap = null;
      if (this.large.classList.contains('hidden')) return;
      const from = [...down.values()].slice(0, 2);
      down.set(e.pointerId, at(e));
      this.view.fingers(from, [...down.values()].slice(0, 2));
    });
    for (const end of ['pointerup', 'pointercancel']) {
      document.addEventListener(end, (e) => {
        if (!down.delete(e.pointerId)) return;
        if (end === 'pointerup' && this.tap && e.timeStamp - this.tap.t < 400) this.toggle();
        this.tap = null;
      });
    }
  }

  // In a match, framed on the sites and the players, north up; on the campus, the whole school or all the halls of residence.
  whole(me, mates, bomb, picture, goals) {
    const c = this.fit(this.large), ctx = paint(c), match = this.sites.length > 0;
    let area, all;
    if (match) {
      const pts = [me, ...mates, ...this.sites, ...(bomb ? [bomb] : [])], xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      area = [Math.min(...xs) - 900, Math.min(...ys) - 1200, Math.max(...xs) + 900, Math.max(...ys) + 1200];
    } else {
      this.home = atHome(me, this.home);
      area = areaOf(this.places, me, this.home); all = areaOf(this.places, me, this.home, true);
    }
    const v = this.view.frame(area, c.width, c.height, !match, all);
    const dot = Math.max(Math.min(c.width, c.height) / 520, (c.width / (c.clientWidth || c.width)) * 0.95); // names stay readable on a phone
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(this.ground(v, picture, match), 0, 0);
    ctx.font = `600 ${11 * dot}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // what is left to do comes first, then the sites and oneself, then the largest places
    const half = (text) => ctx.measureText(text).width / 2 + 3 * dot, north = [c.width - 15 * dot, 19 * dot], mine = v.at(me.x, me.y);
    const self = aim(mine, apart([north, mine], c.width, c.height, 15 * dot, 25 * dot)[1], c.width, c.height, 15 * dot);
    const taken = [[...north, 9 * dot, 17 * dot], [self.x, self.y, 12 * dot, 12 * dot], ...this.sites.map((s) => { const [x, y] = v.at(s.x, s.y); return [x, y - 16 * dot, 11 * dot, 11 * dot]; })];
    taken.push(...this.gates.map((gate) => [...v.at(...gate), 7 * dot, 9 * dot]));
    const { pins, names } = pinned((goals ? goals(me) : []).map((g) => { const [x, y] = v.at(g.x, g.y); return { text: g.text, x, y }; }), [north, [self.x, self.y]], c.width, c.height, dot, half, taken);
    taken.push(...pins.map((p) => [p.x, p.y, 9 * dot, 9 * dot]), ...names.map((n) => [n.x, n.y, n.half, 6.5 * dot]));
    ctx.lineWidth = 3 * dot; ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    for (const [color, list] of [['#ffd23f', names], ['#ffe9c4', placeNames(choices(v, this.names(me.feet), half, 13 * dot), c.width, c.height, 13 * dot, taken)]]) {
      ctx.fillStyle = color;
      for (const n of list) { ctx.strokeText(n.text, n.x, n.y); ctx.fillText(n.text, n.x, n.y); }
    }
    for (const s of this.sites) { const [x, y] = v.at(s.x, s.y); this.letter(ctx, x, y - 16 * dot, s.name, dot * 1.2); }
    for (const gate of this.gates) this.ring(ctx, ...v.at(...gate), dot * 1.2);
    for (const p of pins) this.goal(ctx, p, dot);
    if (bomb) this.bomb(ctx, ...v.at(bomb.x, bomb.y), dot);
    for (const m of mates) this.arrow(ctx, ...v.at(m.x, m.y), v.angle(m.yaw), TEAM_COLOR[m.team], 7 * dot);
    if (self.to === null) {
      ctx.fillStyle = 'rgba(90, 170, 255, 0.35)'; ctx.strokeStyle = '#7fc0ff'; ctx.lineWidth = 1.5 * dot;
      ctx.beginPath(); ctx.arc(self.x, self.y, 15 * dot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else this.drop(ctx, self, dot, '#1f3a56', '#7fc0ff');
    this.arrow(ctx, self.x, self.y, v.angle(me.yaw), '#ffffff', (self.to === null ? 9 : 5.5) * dot);
    this.arrow(ctx, c.width - 14 * dot, 26 * dot, v.angle(Math.PI / 2), '#eef1f5', 7 * dot); // the north
    ctx.fillStyle = '#eef1f5'; ctx.font = `700 ${10 * dot}px system-ui, sans-serif`; ctx.fillText('N', c.width - 14 * dot, 10 * dot);
  }

  // The names one may read at this height, kept as long as the same places are there.
  names(feet) {
    const here = this.places.filter(([, , , , , lo = -1e9, hi = 1e9]) => feet >= lo && feet < hi);
    if (this.written?.here.length !== here.length || this.written.here.some((p, i) => p !== here[i])) this.written = { here, names: namesOf(here, (places, x, y) => placeAt(places, x, y, feet)) };
    return this.written.names;
  }

  // The storey as the view shows it, kept until the view changes: turning it takes the processor longer than all the rest.
  // From the lower storey of the campus, the one above shows through: one sees where the hall is.
  ground(v, below, match) {
    const picture = !match && below === this.storeys.get(0) && this.storeys.has(1) ? this.both(below, this.storeys.get(1)) : below, key = `${v.key()} ${picture.width}`;
    if (this.kept?.key === key && this.kept.of === picture) return this.kept.canvas;
    const canvas = this.kept?.canvas ?? document.createElement('canvas');
    if (canvas.width !== v.width || canvas.height !== v.height) { canvas.width = v.width; canvas.height = v.height; }
    const ctx = paint(canvas);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(...v.at(this.box[0], this.box[3]));
    ctx.rotate(v.angle(Math.PI / 2)); ctx.scale(this.upp * v.k, this.upp * v.k);
    ctx.drawImage(picture, 0, 0);
    this.kept = { key, of: picture, canvas };
    return canvas;
  }

  // Two storeys in one picture, made once: a finger that moves the plan turns only one.
  both(below, above) {
    if (!this.joined) {
      this.joined = document.createElement('canvas');
      this.joined.width = below.width; this.joined.height = below.height;
      const ctx = paint(this.joined);
      ctx.globalAlpha = 0.3; ctx.drawImage(above, 0, 0);
      ctx.globalAlpha = 1; ctx.drawImage(below, 0, 0);
    }
    return this.joined;
  }

  fit(c) { // as sharp as the screen allows
    const d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d);
    if (w && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; }
    return c;
  }

  letter(ctx, x, y, text, dot, color = '#c8372d', ink = '#fff') {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, 9 * dot, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ink; ctx.font = `800 ${12 * dot}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + dot * 0.5);
  }

  // A gate to another place.
  ring(ctx, x, y, dot) {
    ctx.fillStyle = 'rgba(120, 200, 255, 0.55)'; ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = 1.5 * dot;
    ctx.beginPath(); ctx.ellipse(x, y, 5 * dot, 7 * dot, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // What is left to do: a full disc on its place; when that is out of the plan, a dark one with a tip towards it.
  goal(ctx, p, dot) {
    const text = p.count > 1 ? String(p.count) : '!';
    if (p.to === null) { this.letter(ctx, p.x, p.y, text, dot, '#ffd23f', '#1a1a1a'); return; }
    this.drop(ctx, p, dot, '#2b2410', '#ffd23f');
    ctx.fillStyle = '#ffd23f'; ctx.font = `800 ${11 * dot}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, p.x, p.y + dot * 0.5);
  }

  // A disc with a tip in the direction `to`.
  drop(ctx, { x, y, to }, dot, color, line) {
    ctx.fillStyle = color; ctx.strokeStyle = line; ctx.lineWidth = 1.8 * dot;
    ctx.beginPath(); ctx.arc(x, y, 8.5 * dot, to + 0.75, to - 0.75 + Math.PI * 2);
    ctx.lineTo(x + Math.cos(to) * 14.5 * dot, y + Math.sin(to) * 14.5 * dot);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  bomb(ctx, x, y, dot) {
    ctx.fillStyle = '#ff4b3e'; ctx.strokeStyle = '#000'; ctx.lineWidth = dot;
    ctx.fillRect(x - 4 * dot, y - 3 * dot, 8 * dot, 6 * dot); ctx.strokeRect(x - 4 * dot, y - 3 * dot, 8 * dot, 6 * dot);
  }

  // Pointing up when angle = 0, clockwise.
  arrow(ctx, x, y, angle, color, size) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(0, -size); ctx.lineTo(size * 0.75, size * 0.8); ctx.lineTo(0, size * 0.4); ctx.lineTo(-size * 0.75, size * 0.8); ctx.closePath();
    ctx.fillStyle = color; ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)'; ctx.lineWidth = size * 0.22;
    ctx.stroke(); ctx.fill();
    ctx.restore();
  }
}
