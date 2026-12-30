// Classroom boards are for course material. Leave them wiped until we have an example.
// Janet is the auditorium for welcomes and performances. Its only course is electrical safety.
const yellow = '#ffe193', white = '#f1f3e7', blue = '#9ee5f4';

export function boardLook(x, y) {
  if (y > 4100) return 'janet_screen';
  if (y < 0 && x < -1000) return 'board_analog'; // Mesny
  if (y < 0 && x < 0) return 'board_ss2'; // Ferrié
  if (x < 0 && y > 2600 && y < 2980) return 'board_solid'; // middle TD room
  return 'chalkboard';
}

// The 512 x 144 map texture is drawn at double resolution when possible.
export function drawBoard(c, w, h, name, random) {
  c.save();
  c.scale(w / 1024, h / 288);
  c.fillStyle = '#22483f';
  c.fillRect(0, 0, 1024, 288);
  for (let i = 0; i < 80; i++) {
    c.save();
    c.translate(random() * 1024, random() * 288);
    c.rotate(random() * 0.6 - 0.3);
    c.fillStyle = 'rgba(230,232,212,.028)';
    c.fillRect(-90, -15, 180, 30);
    c.restore();
  }
  c.lineCap = c.lineJoin = 'round';
  c.textBaseline = 'middle';
  const write = (str, x, y, size = 32, color = white) => {
    c.font = size + 'px "Chalkboard SE", "Segoe Print", "Comic Sans MS", cursive';
    c.fillStyle = color;
    c.fillText(str, x, y, 442);
  };
  const path = (color, x, y, ...points) => {
    c.beginPath(); c.moveTo(x, y);
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.strokeStyle = color; c.lineWidth = 3.2; c.stroke();
  };
  const title = (str, width = 405) => {
    write(str, 32, 43, 38, yellow);
    path(yellow, 30, 70, 30 + width, 66);
  };
  const box = (x, y, width, height, ink = white) => path(ink, x, y, x + width, y, x + width, y + height, x, y + height, x, y);

  if (name === 'board_analog') {
    title('Électronique analogique');
    // Inverting amplifier. R2 goes from the output to the inverting input.
    path(white, 44, 177, 91, 177); box(91, 165, 69, 24);
    path(white, 160, 177, 250, 177);
    path(white, 250, 138, 250, 250, 363, 194, 250, 138);
    path(white, 363, 194, 446, 194);
    path(white, 203, 177, 203, 105, 270, 105); box(270, 93, 65, 24);
    path(white, 335, 105, 400, 105, 400, 194);
    path(white, 250, 212, 203, 212, 203, 240); path(white, 180, 240, 226, 240);
    path(white, 190, 248, 216, 248); path(white, 198, 256, 208, 256);
    write('−', 258, 174); write('+', 259, 210); write('R₁', 106, 133, 28, blue);
    write('R₂', 282, 139, 28, blue); write('Ve', 37, 146, 26); write('Vs', 418, 161, 26);
    write('Amplificateur inverseur', 550, 93, 35, yellow);
    write('Vs / Ve = −R₂ / R₁', 550, 166, 44);
  } else if (name === 'board_ss2') {
    title('SS2  ·  Réponse indicielle');
    path(white, 70, 92, 70, 238, 465, 238);
    c.strokeStyle = blue; c.lineWidth = 4;
    c.beginPath(); c.moveTo(70, 238); c.bezierCurveTo(120, 238, 123, 80, 190, 100);
    c.bezierCurveTo(273, 125, 245, 180, 345, 150); c.quadraticCurveTo(395, 135, 457, 144); c.stroke();
    for (let x = 70; x < 460; x += 22) path(yellow, x, 144, x + 9, 144);
    write('1', 36, 144, 26); write('t', 454, 257, 25);
    write('Dépassement ?', 548, 97, 36, yellow);
    write('Temps de réponse à 5 % ?', 548, 164, 34);
  } else if (name === 'board_solid') {
    title('Physique du solide', 354);
    path(white, 48, 256, 48, 94, 38, 108); path(white, 48, 94, 58, 108);
    for (const [y, color, str] of [[92, blue, 'Bande de conduction'], [207, yellow, 'Bande de valence']]) {
      box(82, y, 363, 48, color); write(str, 107, y + 24, 28, color);
    }
    path(white, 251, 150, 251, 197); write('Eg', 268, 174, 27);
    write('Bande interdite', 550, 93, 38, yellow);
    write('Eg = Ec − Ev', 550, 166, 44);
  }
  c.fillStyle = '#a4aaa2';
  c.fillRect(0, 0, 1024, 6); c.fillRect(0, 280, 1024, 8); c.fillRect(509, 0, 6, 288);
  c.fillStyle = white; c.fillRect(134, 274, 38, 6);
  c.fillStyle = yellow; c.fillRect(179, 274, 22, 6);
  c.restore();
}
