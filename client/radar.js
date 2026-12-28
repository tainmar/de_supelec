// The plan of the place: a small one that turns with the player, and a large one on demand (N). Drawn from the faces of
// the map, one picture per storey. Shows teammates, the sites and the bomb, never the enemies.

import { FACE_INTS, FACE_FLOATS } from '/shared/mapdata.js';

const STOREY = 220, GROUND = 17; // the storeys of the school
const SPAN = 2300; // units across the small plan
// Drawn by the processor: with the graphics memory full, Chromium leaves a large accelerated canvas empty, without an error.
const paint = (canvas) => canvas.getContext('2d', { willReadFrequently: true });

// Sites, in the order players know them. The nearest name is the one of a bomb target.
const SITES = [['A', 167, 2166], ['B', -1603, -1557], ['A', -9288, -1190], ['B', -5420, -830]];

// [name, x0, y0, x1, y1, lowest and highest feet]; the first that contains the player wins.
const PLACES = [
  ['Self du RU', -334, -545, 421, -224, -1e9, 130],
  ['Restaurant U', -334, -1356, 421, -545, -1e9, 130],
  ['Escalier du RU', -800, -1250, -334, -576, -1e9, 130],
  ['Escalier du RU', 421, -1250, 897, -528, -1e9, 130],
  ['Sous-sol', 421, -528, 897, 740, -1e9, 130],
  ['Amphi Janet', -2010, 4100, -236, 5262],
  ['Gymnase', -570, 1148, 670, 3240],
  ['Bibliothèque', -1521, 1344, -576, 3650, 130],
  ['BDE', -1489, 257, -1200, 481, 130],
  ['J2S', -1489, 17, -1200, 241, 130],
  ['BDA', -931, -219, -640, 1, 130],
  ['BDS', -931, 17, -640, 241, 130],
  ['Court-Circuit', -931, 257, -640, 481, 130],
  ['Couloir des assos', -1489, -245, -640, 485, 130],
  ['Forum', 1195, 1243, 1587, 1549, 130],
  ['CESAL', 1195, 2853, 1587, 3158, 130],
  ['Salles est', 1195, 1549, 1587, 3158, 130],
  ['Bureaux', -427, 514, 554, 740, 130],
  ['Hall bleu', -1521, 118, -132, 1344, 130],
  ['Stand pizza', -330, -1070, 425, -795, 130],
  ['Cafétéria', -976, -1375, 992, -245, 130],
  ['Entrée sud', -127, -2063, 225, -1375, 130],
  ['Amphi Ferrié', -1085, -2118, -320, -1375, 130],
  ['Amphi Blondel', 418, -2118, 1180, -1375, 130],
  ['Amphi Mesny', -1875, -2118, -1085, -1080, 130],
  ['Amphi Boucherot', 1180, -2118, 1991, -1080, 130],
  ['Aile ouest', -1856, -1249, -651, 715],
  ['Aile est', 669, -1400, 1626, 490],
  ['Grand hall', 671, 490, 1619, 3997],
  ['Hall nord', -1521, 3240, 671, 4100],
  ['Galerie du gymnase', -651, 740, 671, 1148, 130],
  ['Cour intérieure', -651, -245, 671, 1148],
  ['Court de tennis', -5560, -4400, -4500, -3450],
  ['Terrain de basket', -6560, -4400, -5860, -3500],
  ['Terrain de sport', -7253, -4929, -2622, -3300],
  ['Résidence A', -7980, 866, -5604, 1870],
  ['Résidence B', -5100, -490, -4196, 1886],
  ['Résidence C', -6620, -2060, -4244, -1150],
  ['Résidence I', -11672, -3238, -7272, 1722],
  ['Parvis', -900, -2900, 1100, -2063],
];

const TEAM_COLOR = { 1: '#e6a53a', 2: '#6fa8ff' };

export class Radar {
  constructor(small, label, large, unitsPerPixel) {
    this.small = small; this.label = label; this.large = large; this.upp = unitsPerPixel;
    this.storeys = new Map();
    this.name = null;
  }

  setMap(map, sites, id) {
    this.map = map;
    this.places = PLACES.filter(([, , , x1]) => id === 'campus' || (x1 < -2600) === (id === 'residences'));
    this.storeys.clear();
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
      const near = SITES.slice().sort((a, b) => Math.hypot(a[1] - x, a[2] - y) - Math.hypot(b[1] - x, b[2] - y))[0];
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
    const ctx = paint(c), base = GROUND + n * STOREY;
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
    const p = this.places.find(([, x0, y0, x1, y1, lo = -1e9, hi = 1e9]) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && feet >= lo && feet < hi);
    return p ? p[0] : 'Extérieur';
  }

  // me: { x, y, feet, yaw (rad), team, alive }; mates: [{ x, y, yaw, team, name }]; bomb: { x, y } or null
  draw(me, mates, bomb) {
    if (!this.map) return;
    const name = this.place(me.x, me.y, me.feet);
    if (name !== this.name) this.label.textContent = this.name = name;
    const n = Math.max(0, Math.round((me.feet - GROUND) / STOREY)), picture = this.storey(n);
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
    if (bomb) this.bomb(ctx, ...at(bomb.x, bomb.y, 7 * dot), dot);
    for (const m of mates) this.arrow(ctx, ...at(m.x, m.y, 6 * dot), turn - m.yaw + Math.PI / 2, TEAM_COLOR[m.team], 5 * dot);
    this.arrow(ctx, r, r, 0, '#ffffff', 7 * dot);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'; ctx.lineWidth = dot * 1.5;
    ctx.beginPath(); ctx.arc(r, r, r - dot, 0, Math.PI * 2); ctx.stroke();
    if (!this.large.classList.contains('hidden')) this.whole(me, mates, bomb, picture);
  }

  // North up, framed on the sites and the player.
  whole(me, mates, bomb, picture) {
    const c = this.fit(this.large), ctx = paint(c);
    const pts = [me, ...mates, ...this.sites, ...(bomb ? [bomb] : [])];
    const far = this.sites.length ? 0 : 2600, padX = 900 + far, padY = 1200 + far; // no site on the map to stroll in
    const x0 = Math.min(...pts.map((p) => p.x)) - padX, x1 = Math.max(...pts.map((p) => p.x)) + padX;
    const y0 = Math.min(...pts.map((p) => p.y)) - padY, y1 = Math.max(...pts.map((p) => p.y)) + padY;
    const k = Math.min(c.width / (x1 - x0), c.height / (y1 - y0)), dot = Math.min(c.width, c.height) / 520;
    const at = (x, y) => [c.width / 2 + (x - (x0 + x1) / 2) * k, c.height / 2 + ((y0 + y1) / 2 - y) * k];
    ctx.clearRect(0, 0, c.width, c.height);
    const [ox, oy] = at(this.box[0], this.box[3]);
    ctx.drawImage(picture, ox, oy, picture.width * this.upp * k, picture.height * this.upp * k);
    ctx.font = `600 ${11 * dot}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3 * dot; ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)'; ctx.fillStyle = '#ffe2a0';
    // the largest places first; a name that would run over another, or out of the plan, is left out
    const taken = this.sites.map((s) => { const [x, y] = at(s.x, s.y); return [x, y - 16 * dot, 11 * dot]; });
    const size = ([, ax, ay, bx, by]) => (bx - ax) * (by - ay);
    for (const [name, px0, py0, px1, py1, lo = -1e9, hi = 1e9] of this.places.slice().sort((p, q) => size(q) - size(p))) {
      if (me.feet < lo || me.feet >= hi) continue;
      const [x, y] = at((px0 + px1) / 2, (py0 + py1) / 2), half = ctx.measureText(name).width / 2 + 2 * dot;
      if (x < half || x > c.width - half || y < 8 * dot || y > c.height - 8 * dot) continue;
      if (taken.some(([tx, ty, th]) => Math.abs(tx - x) < th + half && Math.abs(ty - y) < 13 * dot)) continue;
      taken.push([x, y, half]);
      ctx.strokeText(name, x, y); ctx.fillText(name, x, y);
    }
    for (const s of this.sites) { const [x, y] = at(s.x, s.y); this.letter(ctx, x, y - 16 * dot, s.name, dot * 1.2); }
    if (bomb) this.bomb(ctx, ...at(bomb.x, bomb.y), dot);
    for (const m of mates) this.arrow(ctx, ...at(m.x, m.y), Math.PI / 2 - m.yaw, TEAM_COLOR[m.team], 7 * dot);
    this.arrow(ctx, ...at(me.x, me.y), Math.PI / 2 - me.yaw, '#ffffff', 9 * dot);
  }

  fit(c) { // as sharp as the screen allows
    const d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d);
    if (w && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; }
    return c;
  }

  letter(ctx, x, y, text, dot) {
    ctx.fillStyle = '#c8372d'; ctx.beginPath(); ctx.arc(x, y, 9 * dot, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `800 ${12 * dot}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + dot * 0.5);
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
