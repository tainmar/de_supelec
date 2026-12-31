// The places of the campus, by name: shown under the small plan, and where the people of the campus go.

// [name, x0, y0, x1, y1, lowest and highest feet]; the first that contains the player wins.
export const PLACES = [
  ['Entrée nord', 616, 3990, 1746, 4460],
  ['Parvis nord', 0, 4000, 1960, 5680],
  ['Self du RU', -334, -545, 421, -224, -1e9, 130],
  ['Restaurant U', -334, -1356, 421, -545, -1e9, 130],
  ['Escalier du RU', -800, -1250, -334, -576, -1e9, 130],
  ['Escalier du RU', 421, -1250, 897, -528, -1e9, 130],
  ['Sous-sol', 421, -528, 897, 740, -1e9, 130],
  ['Amphi Janet', -2010, 4100, -236, 5262],
  ['Gymnase', -570, 1148, 670, 3240],
  ['Salle de muscu', -869, 2336, -630, 3005, -1e9, 130],
  ['Salles de TD', -1489, 2336, -885, 3568, -1e9, 130],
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
  ['Entrée sud', -320, -2063, 418, -1375, 130], // from one lecture theatre to the other: its doors and the sides of its hall
  ['Amphi Ferrié', -1085, -2118, -320, -1375, 130],
  ['Amphi Blondel', 418, -2118, 1180, -1375, 130],
  ['Amphi Mesny', -1875, -2118, -1085, -1080, 130],
  ['Amphi Boucherot', 1180, -2118, 1991, -1080, 130],
  ['Aile ouest', -1856, -1420, -651, 715],
  ['Aile est', 669, -1400, 1626, 490],
  ['Grand hall', 671, 490, 1619, 3997],
  ['Hall nord', -1521, 3240, 671, 4100],
  ['La fosse', 3800, 2916, 4725, 4244],
  // The same floor as the one under the RU, which already has its name: the corridor to the gym room and the rooms of
  // tutorials, under the gallery of the gym too. Within the walls: the lawn to the west stays outdoors.
  ['Sous-sol', -1521, 640, 671, 2336, -1e9, 130],
  ['Galerie du gymnase', -651, 740, 671, 1148, 130],
  ['Cour intérieure', -651, -245, 671, 1148],
  ['Court de tennis', -5560, -4400, -4500, -3450],
  ['Terrain de basket', -6560, -4400, -5860, -3500],
  ['Terrain de sport', -7253, -4929, -2622, -3300],
  ['Résidence A', -7980, 866, -5604, 1870],
  ['Résidence B', -5100, -490, -4196, 1886],
  ['Résidence C', -6620, -2060, -4244, -1150],
  ['Résidence D', -8620, -4750, -7590, -3400], // closed: the ground around it
  ['Résidence I', -11672, -3238, -7272, 1722],
  ['Le stu', -5696, 2618, -5168, 2960, 190],
  ['La radio', -5923, 2891, -5507, 3247, 190],
  ['La coopé', -6264, 2850, -5657, 3674, -1e9, 190],
  ['Toilettes', -5207, 2850, -4600, 3682, -1e9, 190],
  ['La poly', -6264, 2680, -4600, 4282],
  ['Parvis', -900, -2900, 1100, -2063],
];

// The places of the campus of Rennes, in metres on its plan (docs/plans): 40 units each, far to the west of Gif.
const UPPER = 120; // between the feet of its two storeys
const metres = ([name, x0, y0, x1, y1, ...feet]) => [name, 40 * x0 - 30000, 40 * y0 - 1600, 40 * x1 - 30000, 40 * y1 - 1600, ...feet];
export const RENNES = [
  ['Amphi', 14.5, 47, 33, 65.4, -1e9, 260],
  ['Foyer des élèves', 2.8, 49.7, 10.5, 57, UPPER],
  ['Salle 218', 17.3, 35.6, 24.7, 43.1, UPPER],
  ['Salle 221', 30.1, 28.5, 37.6, 35.9, UPPER],
  ['Hall', -18.8, 43.1, 30.3, 65.4, UPPER],
  ['Sous le hall', -4, 43.1, 30.1, 72, -1e9, UPPER],
  ['Couloir', 14.2, 65.4, 29.2, 68.4, UPPER],
  ['Salles de cours', 24.7, 14.8, 37.6, 47, UPPER],
  ['Couloir', 24.7, 14.8, 37.6, 47, -1e9, UPPER],
  ['Cafétéria', 10.3, -14, 32.5, 14.9, UPPER],
  ['Restaurant', 10.3, -14, 32.5, 14.9, -1e9, UPPER],
  ['Gymnase', -37.4, -22.2, 2.9, -0.2],
  ['Hall du gymnase', -19, -6.4, 10.6, 11.7],
  ['Bibliothèque', -67.6, 9.4, -41.5, 34.8],
  ['Jardin', -17.8, 7.9, 24.7, 49.7],
  ['Parvis', -33.5, 35, -3.8, 62.5],
  ['Parking', -128, 28, -58, 82],
].map(metres);

// The rooms of the poly do not stand along the axes: their walls, [x, y] of each corner.
export const OUTLINES = {
  'La coopé': [[-6032, 2850], [-5657, 2850], [-5657, 3300], [-6031, 3674], [-6264, 3450], [-6032, 3218]],
  'Toilettes': [[-5207, 2850], [-4832, 2850], [-4832, 3218], [-4600, 3450], [-4832, 3682], [-4832, 3465], [-5127, 3170], [-5207, 3150]],
  'Le stu': [[-5507, 2960], [-5696, 2891], [-5432, 2618], [-5168, 2891], [-5357, 2960]],
  'La radio': [[-5507, 2960], [-5795, 3247], [-5923, 3119], [-5696, 2891]],
};

// Whether a point is between the walls of a place: how many of them a line to the east crosses.
function within(outline, x, y) {
  let odd = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[i], [bx, by] = outline[j];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
  }
  return odd;
}

// The place that contains a point, feet being its height; undefined outside of them all.
export function placeAt(places, x, y, feet) {
  return places.find(([name, x0, y0, x1, y1, lo = -1e9, hi = 1e9]) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && feet >= lo && feet < hi
    && (!OUTLINES[name] || within(OUTLINES[name], x, y)))?.[0];
}

// The lecture theatres' rectangles spill over the lawn, so check for a roof too.
export function amphiAction(world, { origin: [x, y, z], usehull }) {
  const place = placeAt(PLACES, x, y, z - (usehull ? 18 : 36));
  if (!place?.startsWith('Amphi')) return null;
  const up = world.traceLine([x, y, z], [x, y, z + 1000]);
  if (up.fraction >= 1 || up.sky) return null;
  return place === 'Amphi Janet' ? 'projection' : 'exam';
}
