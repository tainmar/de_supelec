// The top of a pizza, for the stand, the boards and the slice in somebody's hand. Alone in its file: whoever holds a slice does
// not need the pictures of the whole map.

import { mulberry32 } from '/shared/sim.js';

// A pizza seen from above: frozen (pale, frosted) or cooked.
export function drawPizza(ctx, x, y, R, cooked) {
  const r = mulberry32(7), disc = (px, py, pr, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill(); };
  disc(x, y, R, cooked ? '#b8712f' : '#e6dcc6');
  disc(x, y, R * 0.94, cooked ? '#d4934a' : '#efe7d6');
  disc(x, y, R * 0.82, cooked ? '#b8361c' : '#cf8f80');
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R * 0.72;
    disc(x + Math.cos(a) * d, y + Math.sin(a) * d, R * (0.06 + r() * 0.1), cooked ? ['#eebb4e', '#f3cd6b', '#dc9a3a'][i % 3] : ['#f0eada', '#e9e2cf', '#f6f2e8'][i % 3]);
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = R * (0.18 + 0.055 * i);
    disc(x + Math.cos(a) * d, y + Math.sin(a) * d, R * 0.1, cooked ? '#8e2417' : '#c98c84');
    disc(x + Math.cos(a + 1) * d, y + Math.sin(a + 1) * d, R * 0.045, cooked ? '#2b2a22' : '#7c7f78');
  }
  if (cooked) return;
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 90; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R * 0.92; disc(x + Math.cos(a) * d, y + Math.sin(a) * d, R * 0.025, '#ffffff'); }
  ctx.globalAlpha = 1;
}
