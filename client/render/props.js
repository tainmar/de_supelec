// What hangs on the walls of the school: notice boards, posters, evacuation plans, extinguishers, switches, and exit
// signs over the ways out. Their places are found by looking for bare stretches of wall. Invented content only.
import { FACE_INTS, FACE_FLOATS } from '/shared/mapdata.js';
import { baseTextureName } from './textures.js';
import { paper as blank } from './memory.js';

const WALLS = new Set(['murrouge', 'murorange', 'murvert', 'murblanc', 'fifties_wall03', 'generic99', 'generic102b', 'c1a4_silo2b', 'bib_panel', 'rez_white', 'cstrike_ca2st', 'c1a0_labglu']);
// The two entrances of the school stand open, without a door to tell where they are: middle of the sign on the lintel, and
// the way it looks.
const ENTRANCES = [[1181.5, 3956, 349, 0, -1], [51, -1768, 352, 0, 1]];

// Pictures of the sheet: x, y, w, h in a 1024 x 1024 canvas.
const SHEET = {
  board: [0, 0, 640, 400], board2: [0, 400, 640, 400],
  posterA: [640, 0, 192, 272], posterB: [832, 0, 192, 272], posterC: [640, 272, 192, 272], posterD: [832, 272, 192, 272],
  plan: [640, 544, 256, 184], exit: [640, 728, 256, 128], fire: [896, 544, 128, 128], timetable: [0, 800, 400, 224],
};

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function propsSheet() {
  const c = blank(1024, 1024), r = rng(404);
  const font = (px, bold = true) => { c.font = `${bold ? 'bold ' : ''}${px}px "DejaVu Sans", Arial, sans-serif`; };
  const inside = (id, draw) => { const [x, y, w, h] = SHEET[id]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); draw(w, h); c.restore(); };
  const lines = (x, y, w, n, step, color = 'rgba(40,40,44,0.6)') => { c.fillStyle = color; for (let i = 0; i < n; i++) c.fillRect(x, y + i * step, w * (0.6 + r() * 0.4), Math.max(1, step * 0.3)); };
  const INK = ['#b3202c', '#1f4f8f', '#2f7a45', '#d98a1c', '#5b3a86', '#22262b'];
  const TITLES = ['GALA', 'CONCERT', 'TOURNOI', 'CLUB PHOTO', 'THÉÂTRE', 'RUGBY', 'FORUM', 'STAGES', 'VOILE', 'JAZZ', 'ROBOTIQUE', 'CINÉ-CLUB', 'À VENDRE', 'COVOITURAGE', 'CHORALE', 'ESCALADE'];
  const paper = (w, h) => {
    const kind = r(), ink = INK[Math.floor(r() * INK.length)];
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
    c.fillStyle = kind < 0.45 ? '#f4f2ea' : ['#f3e58a', '#bfe0ee', '#f2c3cd', '#cfe8bf'][Math.floor(r() * 4)];
    c.fillRect(-w / 2, -h / 2, w, h);
    if (r() < 0.4) { c.fillStyle = ink; c.fillRect(-w / 2, -h / 2, w, h * 0.42); c.fillStyle = '#fff'; } else c.fillStyle = ink;
    font(w * 0.13); c.textAlign = 'center';
    c.fillText(TITLES[Math.floor(r() * TITLES.length)], 0, -h * 0.26, w * 0.86);
    lines(-w * 0.4, h * 0.0, w * 0.8, 6, h * 0.065);
    c.fillStyle = INK[Math.floor(r() * 4)]; c.beginPath(); c.arc(0, -h / 2 + 5, 3.4, 0, 7); c.fill();
  };
  for (const id of ['board', 'board2']) inside(id, (w, h) => {
    c.fillStyle = '#a9743f'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { c.fillStyle = r() > 0.5 ? 'rgba(70,40,15,0.3)' : 'rgba(235,195,140,0.3)'; c.fillRect(r() * w, r() * h, 2, 2); }
    for (let i = 0; i < 15; i++) { c.save(); c.translate(65 + (i % 5) * 126 + (r() - 0.5) * 30, 82 + Math.floor(i / 5) * 118 + (r() - 0.5) * 26); c.rotate((r() - 0.5) * 0.14); if (r() < 0.88) { const k = 0.85 + r() * 0.35; paper(78 * k, 106 * k); } c.restore(); }
    c.strokeStyle = '#8d9094'; c.lineWidth = 16; c.strokeRect(0, 0, w, h);
    c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 3; c.strokeRect(9, 9, w - 18, h - 18);
  });
  const poster = (id, back, title, under, art) => inside(id, (w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, back[0]); g.addColorStop(1, back[1]);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    art(w, h);
    c.fillStyle = '#fff'; c.textAlign = 'center'; font(30); c.fillText(title, w / 2, h - 52, w - 20); font(12, false); c.fillText(under, w / 2, h - 30, w - 20);
  });
  poster('posterA', ['#0e1a3a', '#51307a'], 'GALA', 'samedi 21 h, grand hall', (w) => { for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,${200 + r() * 55},${120 + r() * 100},${r()})`; c.beginPath(); c.arc(r() * w, r() * 190, r() * 3.5, 0, 7); c.fill(); } });
  poster('posterB', ['#d9481f', '#7a1410'], 'JAZZ', 'jeudi 20 h, amphi', (w) => { c.strokeStyle = '#f7d27a'; c.lineWidth = 7; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(w / 2, 110, 14 + i * 14, i * 0.8, i * 0.8 + 4.2); c.stroke(); } });
  poster('posterC', ['#1c7a78', '#0b3440'], 'VOILE', 'week-end en Bretagne', (w) => { c.fillStyle = '#f3efe2'; c.beginPath(); c.moveTo(98, 30); c.lineTo(98, 160); c.lineTo(38, 160); c.fill(); c.fillStyle = '#e4572e'; c.beginPath(); c.moveTo(106, 50); c.lineTo(106, 160); c.lineTo(152, 160); c.fill(); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(0, 172, w, 4); });
  poster('posterD', ['#e9e4d4', '#8f8a7c'], 'ROBOTIQUE', 'le mardi, salle C2', () => { c.fillStyle = '#23303c'; c.fillRect(56, 60, 80, 66); c.fillRect(72, 132, 48, 40); c.fillStyle = '#e4572e'; c.fillRect(72, 80, 16, 16); c.fillRect(104, 80, 16, 16); c.fillStyle = '#23303c'; c.fillRect(93, 36, 6, 24); });
  inside('plan', (w, h) => {
    c.fillStyle = '#f5f5f0'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, 26); c.fillStyle = '#fff'; font(15); c.textAlign = 'center'; c.fillText('PLAN D\'ÉVACUATION', w / 2, 19);
    c.strokeStyle = '#2a2d31'; c.lineWidth = 3; c.strokeRect(20, 42, 150, 100); c.lineWidth = 2;
    for (const [a, b, d, e] of [[20, 80, 110, 80], [70, 42, 70, 80], [120, 42, 120, 110], [20, 110, 90, 110], [90, 110, 90, 142]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }
    c.strokeStyle = '#17924a'; c.lineWidth = 4; c.beginPath(); c.moveTo(40, 95); c.lineTo(108, 95); c.lineTo(108, 128); c.lineTo(168, 128); c.stroke();
    c.fillStyle = '#c4161c'; c.beginPath(); c.arc(60, 95, 5, 0, 7); c.fill();
    lines(182, 48, 62, 12, 8);
  });
  inside('exit', (w, h) => {
    c.fillStyle = '#0d8a43'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.fillRect(168, 22, 58, 84); c.fillStyle = '#0d8a43'; c.fillRect(177, 31, 40, 75);
    c.strokeStyle = '#fff'; c.lineWidth = 11; c.lineCap = 'round';
    c.beginPath(); c.arc(132, 30, 6, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(126, 50); c.lineTo(112, 74); c.lineTo(132, 88); c.lineTo(126, 106); c.moveTo(112, 74); c.lineTo(92, 100); c.moveTo(126, 52); c.lineTo(150, 66); c.moveTo(122, 52); c.lineTo(98, 62); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(48, 94); c.lineTo(22, 64); c.lineTo(40, 64); c.lineTo(40, 34); c.lineTo(56, 34); c.lineTo(56, 64); c.lineTo(74, 64); c.fill();
  });
  inside('fire', (w, h) => {
    c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#fff'; c.fillRect(50, 46, 28, 62); c.fillRect(57, 30, 14, 14); c.fillRect(40, 28, 26, 7);
    c.beginPath(); c.moveTo(38, 30); c.lineTo(22, 60); c.lineTo(30, 64); c.lineTo(46, 36); c.fill();
  });
  inside('timetable', (w, h) => {
    c.fillStyle = '#f6f5ef'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f3f6f'; c.fillRect(0, 0, w, 30); c.fillStyle = '#fff'; font(17); c.textAlign = 'center'; c.fillText('EMPLOI DU TEMPS', w / 2, 21);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (r() < 0.75) { c.fillStyle = ['#cfe0f2', '#f4dcc0', '#d6eccb', '#efcfd4'][Math.floor(r() * 4)]; c.fillRect(40 + i * 71, 38 + j * 36, 66, 32); lines(46 + i * 71, 46 + j * 36, 50, 3, 7); }
    c.strokeStyle = '#55585c'; c.lineWidth = 6; c.strokeRect(0, 0, w, h);
  });
  return c.canvas;
}

// picture(face, centre, width, height, axes, [u0, v0, u1, v1], glows), box and disc: see world.js.
// taken: [x, y, z, radius] of what already hangs there. clear(a, b): nothing solid between two points.
export function hangProps(map, { picture, box, disc, clear, taken, colors }) {
  const { faceInts: I, faceFloats: F, verts, textures } = map, { firstface, numfaces } = map.models[0];
  const walls = [], small = [];
  const faces = Array.from({ length: numfaces }, (_, i) => firstface + i), leaves = new Map(); // face of a door that opens -> name of the door
  for (const e of map.entities) if (e.pivot) { const m = map.models[Number(e.model.slice(1))]; for (let i = 0; i < m.numfaces; i++) { faces.push(m.firstface + i); leaves.set(m.firstface + i, e.targetname); } }
  for (const fi of faces) {
    const fo = fi * FACE_FLOATS, o = fi * FACE_INTS, n = [F[fo], F[fo + 1], F[fo + 2]];
    if (Math.abs(n[2]) > 0.01) continue;
    const across = [-n[1], n[0], 0], name = baseTextureName(textures[I[o + 2]].name);
    let a0 = Infinity, a1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let k = 0; k < I[o + 1]; k++) { const v = (I[o] + k) * 3, a = verts[v] * across[0] + verts[v + 1] * across[1], z = verts[v + 2]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const f = { fi, n, across, name, a0, a1, z0, z1, d: verts[I[o] * 3] * n[0] + verts[I[o] * 3 + 1] * n[1] };
    if (WALLS.has(name) && a1 - a0 > 60 && z1 - z0 > 90 && I[o + 3] >= 0) walls.push(f);
    else small.push(f);
  }
  // small faces sorted by direction and depth, to find quickly what stands out of a wall
  const side = (n) => `${Math.round(n[0] * 50)},${Math.round(n[1] * 50)},`, layers = new Map();
  for (const s of small) { const k = side(s.n) + Math.floor(s.d / 8); if (!layers.has(k)) layers.set(k, []); layers.get(k).push(s); }
  const place = (f, a, z, d = 0) => [f.across[0] * a + f.n[0] * (f.d + d), f.across[1] * a + f.n[1] * (f.d + d), z];
  const uv = (id) => { const [x, y, w, h] = SHEET[id]; return [x / 1024, 1 - (y + h) / 1024, (x + w) / 1024, 1 - y / 1024]; };
  const axes = (f) => [f.across, [0, 0, 1], f.n];
  // floor under a point near the wall: the usual floors of the school and of the halls of residence
  const floorOf = (f) => [17, 237, 62].find((z) => f.z0 < z + 6 && f.z1 > z + 90 && f.z0 > z - 60);
  const bare = (f, a, z, w, h, room = 30) => {
    if (a - w / 2 < f.a0 + 3 || a + w / 2 > f.a1 - 3 || z - h / 2 < f.z0 || z + h / 2 > f.z1 - 2) return false;
    const c = place(f, a, z);
    if (taken.some(([x, y, zz, r]) => Math.hypot(c[0] - x, c[1] - y, c[2] - zz) < r + w / 2)) return false;
    const q = side(f.n), k = Math.floor(f.d / 8);
    if ([k, k + 1].some((j) => layers.get(q + j)?.some((s) => s.d > f.d + 0.05 && s.d < f.d + 8 && s.a0 < a + w / 2 + 3 && s.a1 > a - w / 2 - 3 && s.z0 < z + h / 2 + 3 && s.z1 > z - h / 2 - 3))) return false;
    for (const x of [-w / 2, 0, w / 2]) for (const y of [-h / 2, h / 2]) if (!clear(place(f, a + x, z + y, 1.5), place(f, a + x, z + y, room)) || clear(place(f, a + x, z + y, 1.5), place(f, a + x, z + y, -4))) return false;
    return true;
  };
  const flat = (f, id, a, z, w, h, frame) => {
    if (frame !== undefined) box(f.fi, place(f, a, z, 0.5), [w / 2 + 0.7, h / 2 + 0.7, 0.5], axes(f), frame);
    picture(f.fi, place(f, a, z, frame !== undefined ? 1.1 : 0.35), w, h, axes(f), uv(id), false);
  };
  let turn = 0;
  for (const f of walls) {
    const floor = floorOf(f);
    if (floor === undefined || f.name === 'rez_white') continue;
    // nor in the open air: no room is that high
    const mid = place(f, (f.a0 + f.a1) / 2, floor + 62, 30);
    if (clear(mid, [mid[0], mid[1], mid[2] + 500])) continue;
    const r = rng(f.fi * 7 + 3), eye = floor + 62;
    for (let a = f.a0 + 50 + r() * 60; a < f.a1 - 25; a += 120 + r() * 170) {
      const kind = turn++ % 7, c = place(f, a, eye), front = place(f, a, eye, 4);
      if (clear(front, [front[0], front[1], front[2] + 500])) continue; // a wall may go on outside past the end of its room
      if (kind === 0 && bare(f, a, eye, 84, 54)) { flat(f, turn % 2 ? 'board' : 'board2', a, eye, 80, 50, colors.steel); taken.push([...c, 60]); }
      else if (kind === 1 || kind === 5) { // extinguisher under its sign, evacuation plan beside it
        if (!bare(f, a, floor + 45, 34, 74)) continue;
        const up = [f.n, f.across, [0, 0, 1]], low = place(f, a, floor + 26, 4.2);
        const turned = (z, r, h, color) => disc(f.fi, [low[0], low[1], low[2] + z], r, h, up, color);
        const part = (x, y, z, size, color) => box(f.fi, place(f, a + x, floor + 26 + z, 4.2 + y), size, axes(f), color); // size: half width, height, depth
        turned(-0.6, 2.9, 0.6, colors.black);
        turned(0, 3.1, 16, colors.red);
        for (const [z, r] of [[16, 3], [16.5, 2.7], [17, 2.2], [17.5, 1.6]]) turned(z, r, 0.5, colors.red); // rounded shoulder
        turned(5, 3.16, 7, colors.cream); turned(10.4, 3.2, 1, colors.red); // label
        turned(18, 1.1, 1.4, colors.steel); turned(19.4, 0.8, 1.2, colors.black);
        part(0, 0.7, 20.6, [0.45, 0.3, 2.2], colors.black); part(0, 1, 22, [0.45, 0.22, 2.6], colors.red); // lever and handle
        part(-1.3, 0, 18.8, [0.5, 0.5, 0.5], colors.white); // gauge
        const hose = [[0.8, 19.6], [2.6, 19.4], [3.8, 17.6], [4.1, 14], [4, 9], [3.9, 5]];
        for (let i = 1; i < hose.length; i++) {
          const [x0, z0] = hose[i - 1], [x1, z1] = hose[i], l = Math.hypot(x1 - x0, z1 - z0), c = (x1 - x0) / l, v = (z1 - z0) / l;
          box(f.fi, place(f, a + (x0 + x1) / 2, floor + 26 + (z0 + z1) / 2, 4.2), [0.38, l / 2 + 0.2, 0.38], [[f.across[0] * v, f.across[1] * v, -c], [f.across[0] * c, f.across[1] * c, v], f.n], colors.black);
        }
        part(3.9, 0, 3.4, [0.6, 1.8, 0.6], colors.black); // nozzle
        part(0, -3.4, 10, [1.6, 5, 0.8], colors.steel); // wall bracket
        flat(f, 'fire', a, floor + 72, 9, 9);
        if (bare(f, a + 22, eye, 22, 18)) flat(f, 'plan', a + 22, eye, 20, 14.4, colors.steel); // white paper on a white wall: its frame shows it
        taken.push([...c, 45]);
      } else if (kind === 3 && bare(f, a, eye, 44, 28)) { flat(f, 'timetable', a, eye, 40, 22.4, colors.steel); taken.push([...c, 40]); }
      else if (kind !== 6) {
        const ids = ['posterA', 'posterB', 'posterC', 'posterD'], n = 1 + Math.floor(r() * 2);
        for (let i = 0; i < n; i++) if (bare(f, a + i * 27, eye, 24, 34)) flat(f, ids[(turn + i) % 4], a + i * 27, eye + r() * 2, 22, 31);
        taken.push([...c, 40]);
      }
    }
    // switches near one end, sockets low on the wall
    for (const [a, z] of [[f.a0 + 9, floor + 43], [f.a1 - 40, floor + 10]]) if (bare(f, a, z, 5, 5, 12)) {
      box(f.fi, place(f, a, z, 0.3), [1.7, 1.7, 0.3], axes(f), colors.white);
      box(f.fi, place(f, a, z, 0.7), [0.9, 1.1, 0.25], axes(f), colors.white);
    }
  }
  // Lit exit signs, only where one really gets out: never over a door that stays shut, or that leads to another room.
  const exit = (f, a, z, d) => {
    box(f.fi, place(f, a, z, d + 1.3), [8.6, 4.6, 1.3], axes(f), colors.white);
    picture(f.fi, place(f, a, z, d + 2.75), 16, 8, axes(f), uv('exit'), true);
  };
  for (const [x, y, z, nx, ny] of ENTRANCES) {
    const a = x * -ny + y * nx, f = [...walls, ...small].find((o) => o.n[0] * nx + o.n[1] * ny > 0.99 && Math.abs(o.d - x * nx - y * ny) < 0.5 && o.a0 < a && o.a1 > a && o.z0 < z && o.z1 > z);
    if (f) exit(f, a, z, 0);
  }
  const openAir = (p) => clear(p, [p[0], p[1], p[2] + 500]), signed = new Set();
  for (const f of small) {
    const door = leaves.get(f.fi), key = door + side(f.n);
    if (door === undefined || signed.has(key) || f.a1 - f.a0 < 30) continue;
    signed.add(key);
    // one sign for the two leaves of a door
    const pair = small.filter((o) => leaves.get(o.fi) === door && side(o.n) === side(f.n)), z = f.z1 + 11;
    const a = (Math.min(...pair.map((o) => o.a0)) + Math.max(...pair.map((o) => o.a1))) / 2;
    if (openAir(place(f, a, f.z0 + 40, 30)) || !openAir(place(f, a, f.z0 + 40, -30))) continue;
    for (let d = 20; d > -8; d -= 0.5) if (!clear(place(f, a, z, 30), place(f, a, z, d))) { exit(f, a, z, d); break; }
  }
}
