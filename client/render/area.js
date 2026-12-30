// The showcase: the forecourt and the south entrance, drawn better than the rest of the campus. Map units.
export const AREA = {
  box: [-900, -3400, 1100, -900], z: [110, 440], // has the finest light
  faces: [-1110, -3800, 1240, -900], // a face whose middle is there gets the materials (interior.js) and the trims (trim.js), whole
};

// The light computed ahead for the whole campus: see fine.js.
export const LIGHT = {
  school: -2400, // the school is east of there, the halls of residence west
  // where the light in the air is known, along each axis of the map: [first point, last point, step], end to end
  air: [
    [[-10240, -4096, 96], [-4096, -2304, 128], [-2304, 2544, 48], [2544, 3744, 120], [3744, 4752, 48]],
    [[-4096, -2560, 96], [-2560, 4736, 48], [4736, 5786, 150]],
    [[-68, 647, 55]], // 25, 80, 135 and 190 above each floor
  ],
  // walls indoors where the sun draws the edge of a skylight, as fine as the showcase: x and y of a box, then its heights
  sunny: [[3790, 2906, 4735, 4254, 237, 470]], // the gallery of « La fosse »
};

// Never with /?vitrine=0: the campus is then drawn as before. The trims are there in every quality: the light is computed
// with them, and what they cover is black. The materials taken from photos are for medium and high quality only, which is
// decided when the page starts, like the size of the photos.
export const asked = !/[?&]vitrine=0/.test(globalThis.location?.search ?? '');
export let photos = asked;
export function showcaseAt(level) { photos = asked && level !== 'low'; }

export const inShowcase = (lo, hi) => { const x = (lo[0] + hi[0]) / 2, y = (lo[1] + hi[1]) / 2, [x0, y0, x1, y1] = AREA.faces; return x > x0 && x < x1 && y > y0 && y < y1; };
