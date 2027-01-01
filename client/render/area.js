// What is computed ahead of each campus, and how closely. They lie far from one another in the same space: where a thing stands
// tells which one it belongs to. Map units.
export const AREAS = {
  campus: {
    // the showcase, drawn better than the rest: the forecourt and the south entrance
    box: [-900, -3400, 1100, -900], z: [110, 440], low: 160, // has the finest light; less of it on walls that end under low
    faces: [-1110, -3800, 1240, -900], // a face whose middle is there gets the materials (interior.js) and the trims (trim.js), whole
    school: -2400, // the school is east of there, the halls of residence west
    // where the light in the air is known, along each axis of the map: [first point, last point, step], end to end. Five parts
    // at most from west to east, three from south to north, one upwards: see fine.js
    air: [
      [[-10240, -4096, 96], [-4096, -2304, 128], [-2304, 2544, 48], [2544, 3744, 120], [3744, 4752, 48]],
      [[-4096, -2560, 96], [-2560, 4736, 48], [4736, 5786, 150]],
      [[-68, 647, 55]], // 25, 80, 135 and 190 above each floor
    ],
    // walls indoors where the sun draws the edge of a skylight, as fine as the showcase: x and y of a box, then its heights
    sunny: [[3790, 2906, 4735, 4254, 237, 470]], // the gallery of « La fosse »
    // the boxes of space for which one knows what is seen (sight.js): their sides, and the height where the second row begins
    sight: { size: [256, 256, 110], floor: 10 }, // two boxes per storey, the lower one from just under the floor
  },
  rennes: {
    box: [-31400, -260, -28750, 1060], z: [-40, 340], low: 176, // the covered forecourt, the hall and what stands around the garden; not the roofs
    faces: [-31700, -1400, -28500, 1300],
    school: -Infinity, // nobody lives there
    air: [
      [[-36000, -33024, 96], [-33024, -28224, 48], [-28224, -26016, 96]],
      [[-5056, -2560, 96], [-2560, 1472, 48], [1472, 5504, 96]],
      [[45, 493, 56]], // 28, 84 and 140 above each floor
    ],
    sunny: [],
    // Its rooms have large panes between thin bars: the picture of the shadows (sun.js) cuts those of the bars into dots, so the
    // sun of the floors and walls comes from Blender there, softer. And that picture stops after the last tree, for finer shadows.
    soft: true,
    shade: { x: [-36000, -25200], y: [-5056, 5760], z: 1200 },
    sight: { size: [256, 256, 84], floor: 9 },
    cells: -37, // where those of the reflections begin (probes.js), 55 high: one begins at each floor, and none holds two storeys
  },
};
export const areaAt = (x) => (x < -20000 ? AREAS.rennes : AREAS.campus);
export const areaOf = (map) => areaAt(map.verts[0]);
export const inSchool = (x) => x > areaAt(x).school;

// Never with /?vitrine=0: the campus is then drawn as before. The trims are there in every quality: the light is computed
// with them, and what they cover is black. The materials taken from photos are for medium and high quality only, which is
// decided when the page starts, like the size of the photos.
export const asked = !/[?&]vitrine=0/.test(globalThis.location?.search ?? '');
export let photos = asked;
export function showcaseAt(level) { photos = asked && level !== 'low'; }

export const inShowcase = (lo, hi) => { const x = (lo[0] + hi[0]) / 2, y = (lo[1] + hi[1]) / 2, [x0, y0, x1, y1] = areaAt(x).faces; return x > x0 && x < x1 && y > y0 && y < y1; };
