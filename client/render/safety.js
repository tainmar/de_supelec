// The same slide is projected on Janet's screen and enlarged on demand.
// Assumptions and references for the example are in README.md.
export function drawSafetySlide(c, w, h) {
  const navy = '#102f50', blue = '#135992', red = '#b82228', white = '#ffffff';
  c.save();
  c.scale(w / 1280, h / 360);
  c.textBaseline = 'middle';
  // most: the room there is for it. Each computer has its own Arial, and some are wide
  const text = (s, x, y, size, color = navy, weight = 500, align = 'center', most = 480) => {
    c.font = weight + ' ' + size + 'px Arial, sans-serif';
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(s, x, y, most);
  };
  const rect = (x, y, width, height, ink) => {
    c.fillStyle = ink;
    c.fillRect(x, y, width, height);
  };
  const line = (d, ink = navy, width = 3) => {
    c.strokeStyle = ink; c.lineWidth = width;
    c.stroke(new Path2D(d));
  };
  const fill = (d, ink) => {
    c.fillStyle = ink;
    c.fill(new Path2D(d));
  };
  const dot = (x, y, radius, ink) => {
    c.fillStyle = ink;
    c.beginPath(); c.arc(x, y, radius, 0, 2 * Math.PI); c.fill();
  };

  rect(0, 0, 1280, 360, white);
  rect(0, 0, 1280, 54, navy);
  rect(0, 0, 10, 54, '#efb428');
  text('Sécurité électrique', 30, 29, 34, white, 700, 'left', 315);
  rect(357, 11, 2, 32, '#8baccc');
  text('Électrisation et effet Joule', 380, 29, 31, white, 500, 'left');
  text('Modèle simplifié', 1254, 29, 24, '#c9e6ff', 500, 'right');
  for (const x of [300, 749]) rect(x, 71, 2, 220, '#c4d2df');

  // Front view. A and B label the same two contacts as in the circuit.
  text('Trajet main–main', 150, 83, 27, blue, 700);
  c.save();
  c.translate(150, 108);
  const half = 'M -1 28 L 7 28 Q 6 36 14 37 L 26 40 Q 34 41 45 45 L 70 48 Q 80 46 99 50 L 108 49 Q 122 50 117 57 Q 111 63 101 60 L 68 61 L 30 58 Q 23 58 22 65 L 17 89 Q 26 107 22 127 L 18 143 Q 20 154 16 168 L 15 178 L 24 183 Q 27 188 19 188 L 7 188 Q 5 186 7 180 L 6 145 L 2 113 L -1 113 Z';
  for (const side of [1, -1]) {
    c.save(); c.scale(side, 1); fill(half, navy); c.restore();
  }
  fill('M -14 15 Q -14 0 0 0 Q 14 0 14 15 L 11 25 Q 8 33 0 33 Q -8 33 -11 25 Z', navy);
  const path = 'M -116 54 C -52 58 -38 42 -8 56 S 32 51 51 53 L 116 54';
  line(path, white, 8); line(path, red, 5);
  for (const side of [-1, 1]) {
    dot(side * 116, 54, 7, red);
    text(side < 0 ? 'A' : 'B', side * 116, 32, 23, red, 700);
  }
  text('i(t)', -65, 27, 21, red, 700);
  fill('M -61 46 L -45 53 L -61 61 Z', red);
  fill('M 45 46 L 61 53 L 45 61 Z', red);
  c.restore();

  // Purely resistive equivalent. U and I are rms quantities.
  text('Résistance équivalente', 525, 83, 27, blue, 700);
  line('M 354 133 H 430 M 620 133 H 696 V 184 H 545 M 505 184 H 354 V 133');
  line('M 430 115 H 620 V 151 H 430 Z');
  fill('M 387 126 L 402 133 L 387 140 Z', red);
  text('R = 1,0 kΩ', 525, 134, 25, navy, 700);
  dot(354, 133, 6, red); dot(696, 133, 6, red);
  text('A', 333, 133, 22, red, 700); text('B', 718, 133, 22, red, 700);
  dot(525, 184, 21, navy); dot(525, 184, 18, white);
  line('M 511 184 Q 518 168 525 184 T 539 184', navy, 2.8);
  text('230 V eff.', 422, 170, 22); text('50 Hz', 624, 170, 22);
  text('I = U / R = 230 mA', 525, 232, 29, navy, 700);
  text('Q = R I² t = 52,9 J', 525, 277, 29, navy, 700);

  text('Échauffement moyen', 1015, 83, 27, blue, 700);
  text('Corps homogène, sans pertes thermiques', 1015, 122, 23);
  text('m = 70 kg     c = 3,0 kJ·kg⁻¹·K⁻¹', 1015, 157, 25);
  text('t = 1 s     T₀ = 37,0 °C', 1015, 191, 25);
  rect(775, 214, 480, 47, '#e1effa');
  text('ΔT = Q / (m c) ≈ 0,25 mK', 1015, 239, 30, blue, 700);
  text('T(1 s) = T₀ + ΔT ≈ 37,0 °C', 1015, 283, 27);

  rect(0, 309, 1280, 51, '#fff1e0');
  fill('M 27 350 L 46 317 L 65 350 Z', '#fcc33a');
  line('M 27 350 L 46 317 L 65 350 Z', navy, 2.5);
  text('!', 46, 338, 23, navy, 900);
  text('Risque de fibrillation ventriculaire et de brûlures locales malgré le faible échauffement moyen.',
    82, 336, 25, '#85241d', 700, 'left', 1180);
  c.restore();
}
