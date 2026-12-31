// The panels of the student lists in the corridor of the clubs, and the lipdub screen in the opposite one.
import * as THREE from '/vendor/three.module.js';
import { pictureSentOnce } from './memory.js';
import { cutOrWrong } from './packed.js';
import { LISTS, PANELS, PANEL_HEAD, SCREEN, yearsOf } from '/shared/lists.js';

const INK = '#1d2430', PAPER = '#f6f3ea', GOLD = '#e2a92b', GREY = '#8b9099', NAVY = '#16233f';
const NEAR = 1700; // from the south hall
const FONT = '"DejaVu Sans", Arial, sans-serif';
const logoUrl = (id) => `/client/assets/listes/${id}.webp`;

// [x, y, z, radius] of the bare walls these take, for props.js
export const TAKEN = [...PANELS, SCREEN].flatMap(({ x, y: [y0, y1] }) => {
  const at = [];
  for (let y = y0; y <= y1; y += 20) at.push([x, y, 300, 45]);
  return at;
});

// Text cut to the width given, by making it smaller.
function write(c, text, x, y, size, width, color, bold = true) {
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  const wide = c.measureText(text).width;
  if (wide > width) c.font = `${bold ? 'bold ' : ''}${size * width / wide}px ${FONT}`;
  c.fillText(text, x, y);
}

// One list: its tag, its logo if there is one, its name. Sizes in game units, as everywhere below.
function drawList(c, id, tag, x, y, w, h, logos) {
  const { name, logo } = LISTS[id], color = tag === 'BDE' ? GOLD : GREY, flat = h < 20;
  c.fillStyle = '#fff';
  c.fillRect(x, y, w, h);
  c.strokeStyle = color;
  c.lineWidth = tag === 'BDE' ? 0.7 : 0.4;
  c.strokeRect(x, y, w, h);
  if (tag) { c.fillStyle = color; c.fillRect(x, y, 7, 3.4); write(c, tag, x + 3.5, y + 1.85, 2.5, 6, '#fff'); }
  const picture = logo && logos.get(id), [bx, by, bw, bh] = flat ? [x + 1, y + 3.8, w - 2, h - 4.4] : [x + 1, y + 4, w - 2, h - 9.5];
  if (picture) {
    const k = Math.min(bw / picture.width, bh / picture.height), pw = picture.width * k, ph = picture.height * k;
    c.drawImage(picture, bx + (bw - pw) / 2, by + (bh - ph) / 2, pw, ph);
  }
  if (flat) { if (!picture) write(c, name, x + w / 2, y + h / 2 + 1.4, 4.6, w - 3, INK); }
  else write(c, name, x + w / 2, picture ? y + h - 3 : y + h / 2, picture ? 3.4 : 5, w - 2, INK);
}

function drawPanel(c, panel, w, h, logos) {
  const all = yearsOf(panel), cw = w / panel.cols, ch = (h - PANEL_HEAD) / panel.rows, flat = panel.cols === 1;
  c.fillStyle = PAPER;
  c.fillRect(0, 0, w, h);
  c.fillStyle = NAVY;
  c.fillRect(0, 0, w, PANEL_HEAD);
  write(c, `LISTES BDE · ${panel.years[0]} – ${panel.years[1]}`, w / 2, PANEL_HEAD / 2 + 0.3, flat ? 4.4 : 5, w - 6, '#fff');
  all.forEach(({ year, won, lost, open }, i) => {
    const x = (i % panel.cols) * cw, y = PANEL_HEAD + Math.floor(i / panel.cols) * ch;
    const both = (open ?? [won, lost]).filter(Boolean).map((id) => [id, open ? '' : id === won ? 'BDE' : 'BDL']);
    const [lx, ly, lw, lh] = flat ? [x + 15, y + 1, cw - 16, ch - 2] : [x + 1.2, y + 7.5, cw - 2.4, ch - 9];
    write(c, String(year), flat ? x + 7.5 : x + (open ? 9 : cw / 2), flat ? y + ch / 2 : y + 4.4, flat ? 5 : 5.4, 14, NAVY);
    if (open) write(c, 'résultat inconnu', x + cw * 0.66, y + 4.6, 2.7, 24, '#8a5a12', false);
    const each = (lw - 1.2) / 2;
    if (both.length === 1) drawList(c, ...both[0], lx + (flat ? 0 : (lw - each) / 2), ly, flat ? lw : each, lh, logos);
    else both.forEach(([id, tag], k) => drawList(c, id, tag, lx + k * (each + 1.2), ly, each, lh, logos));
  });
  if (all.length < panel.cols * panel.rows) { // the free place at the end
    const x = w - cw / 2, y = h - ch / 2;
    write(c, 'Leurs chorés', x, y - 5, 4.6, cw - 6, NAVY);
    write(c, 'sont à revoir ici :', x, y + 0.5, 3.4, cw - 6, NAVY, false);
    write(c, 'vise une année', x, y + 5, 3.4, cw - 6, NAVY, false);
  }
  c.strokeStyle = '#9a9ea5';
  c.lineWidth = 1.4;
  c.strokeRect(0.7, 0.7, w - 1.4, h - 1.4);
}

function drawScreen(c, w, h) {
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#3a0f3f'); g.addColorStop(0.55, '#a3195b'); g.addColorStop(1, '#f07c2e');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // a singing mouth
  c.save();
  c.translate(w / 2, h * 0.4);
  c.fillStyle = '#e8203f';
  c.beginPath(); c.moveTo(-30, 0); c.bezierCurveTo(-18, -20, -7, -21, 0, -14); c.bezierCurveTo(7, -21, 18, -20, 30, 0); c.bezierCurveTo(16, 27, -16, 27, -30, 0); c.fill();
  c.fillStyle = '#3b0713';
  c.beginPath(); c.moveTo(-23, 0); c.bezierCurveTo(-10, -11, 10, -11, 23, 0); c.bezierCurveTo(12, 17, -12, 17, -23, 0); c.fill();
  c.save(); c.clip();
  c.fillStyle = '#fff'; c.fillRect(-15, -10, 30, 6);
  c.fillStyle = '#ef6a7c'; c.beginPath(); c.ellipse(0, 13, 12, 7, 0, 0, 7); c.fill();
  c.restore();
  c.restore();
  write(c, 'LIPDUB SUPÉLEC 2010', w / 2, h * 0.78, 11, w - 16, '#fff');
  write(c, 'Six minutes trente-sept, et tout le monde chante juste', w / 2, h * 0.9, 4.4, w - 16, '#ffe2c8', false);
  c.strokeStyle = '#111';
  c.lineWidth = 3;
  c.strokeRect(1.5, 1.5, w - 3, h - 3);
}

// Hangs everything. light: smaller pictures for phones. Gives what brings the logos, for a camera at some place: once near
// enough to tell them apart.
export function hangLists(group, anisotropy, light) {
  const scale = light ? 6 : 12, logos = new Map();
  const hang = ({ x, n, y: [y0, y1], z: [z0, z1] }, draw, glow) => {
    const w = y1 - y0, h = z1 - z0, cv = document.createElement('canvas'), c = cv.getContext('2d');
    const paint = () => {
      cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
      c.scale(scale, scale);
      draw(c, w, h);
    };
    paint();
    const map = pictureSentOnce(new THREE.CanvasTexture(cv));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = anisotropy;
    const face = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(...(glow ? [1, 1, 1] : [0.72, 0.7, 0.65])) });
    const side = new THREE.MeshBasicMaterial({ color: glow ? '#0c0d0f' : '#5d6066' });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.6), [side, side, side, side, face, side]);
    mesh.position.set(x + n * 0.8, (z0 + z1) / 2, -(y0 + y1) / 2);
    mesh.rotation.y = n * Math.PI / 2;
    group.add(mesh);
    return () => { paint(); map.needsUpdate = true; };
  };
  hang(SCREEN, drawScreen, true);
  const far = PANELS.map((panel) => {
    const again = hang(panel, (c, w, h) => drawPanel(c, panel, w, h, logos));
    const ids = yearsOf(panel).flatMap(({ won, lost, open }) => open ?? [won, lost]).filter((id) => id && LISTS[id].logo);
    return { panel, ids, again, retries: 0 };
  });
  // Finish the whole panel even if one logo is missing. Only a failed transfer can be tried again.
  const load = async ({ panel, ids, again, retries }) => {
    const interrupted = [];
    let changed = false;
    await Promise.all(ids.map(async (id) => {
      let blob;
      try {
        const r = await fetch(logoUrl(id));
        if (!r.ok) throw new Error(String(r.status));
        blob = await r.blob();
      } catch (e) {
        if (e instanceof TypeError) interrupted.push(id);
        cutOrWrong(e)('a list logo is missing', id, e);
        return;
      }
      try {
        logos.set(id, await createImageBitmap(blob));
        changed = true;
      } catch (e) { console.warn('a list logo is unreadable', id, e); }
    }));
    if (changed) again();
    // At most twice, after five then ten seconds, and only when the player is near.
    if (interrupted.length && retries < 2) {
      setTimeout(() => far.push({ panel, ids: interrupted, again, retries: retries + 1 }), 5000 * (retries + 1));
    }
  };
  return (eye) => {
    for (let i = far.length - 1; i >= 0; i--) {
      const { x, y, z } = far[i].panel;
      if (Math.hypot(eye.x - x, -eye.z - (y[0] + y[1]) / 2, eye.y - z[0]) < NEAR) {
        load(far.splice(i, 1)[0]);
      }
    }
  };
}
