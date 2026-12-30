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
  ['Entrée sud', -127, -2063, 225, -1375, 130],
  ['Amphi Ferrié', -1085, -2118, -320, -1375, 130],
  ['Amphi Blondel', 418, -2118, 1180, -1375, 130],
  ['Amphi Mesny', -1875, -2118, -1085, -1080, 130],
  ['Amphi Boucherot', 1180, -2118, 1991, -1080, 130],
  ['Aile ouest', -1856, -1249, -651, 715],
  ['Aile est', 669, -1400, 1626, 490],
  ['Grand hall', 671, 490, 1619, 3997],
  ['Hall nord', -1521, 3240, 671, 4100],
  ['La fosse', 3800, 2916, 4725, 4244],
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
  ['Parvis', -900, -2900, 1100, -2063],
];

// The place that contains a point, feet being its height; undefined outside of them all.
export function placeAt(places, x, y, feet) {
  return places.find(([, x0, y0, x1, y1, lo = -1e9, hi = 1e9]) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && feet >= lo && feet < hi)?.[0];
}

// The lecture theatres' rectangles spill over the lawn, so check for a roof too.
export function amphiAction(world, { origin: [x, y, z], usehull }) {
  const place = placeAt(PLACES, x, y, z - (usehull ? 18 : 36));
  if (!place?.startsWith('Amphi')) return null;
  const up = world.traceLine([x, y, z], [x, y, z + 1000]);
  if (up.fraction >= 1 || up.sky) return null;
  return place === 'Amphi Janet' ? 'projection' : 'exam';
}
