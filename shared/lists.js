// The student lists that campaigned for the BDE of Supélec, year by year, their dances on YouTube, and where they hang
// in the school. Names, logos and results from 1993 to 2013: "Teaser présentation des listes", a video of January 2014
// that shows them all, the BDE on the left and the BDL on the right. After 2013: the titles of the videos themselves.
// A year is the one of the video titles: 2010 stands for the school year 2009-2010.

export const TEASER = 'FHCrOXOQ3RQ', LIPDUB = '62vQ6b1aRYk';

// id: { name, logo: its picture is in client/assets/listes, plain names otherwise, videos: [[YouTube id, title]] }
const DANCE = 'La chorée';
export const LISTS = {
  declic: { name: 'Déclic' }, foudre: { name: 'Coup de Foudre' }, copains: { name: 'Les Copains d’Abord' }, supersonic: { name: 'Supersonic' },
  bossa: { name: 'Bossa Nova' }, cobra: { name: 'Odyssée → Cobra' }, elements: { name: 'Les XIII Éléments' }, phenix: { name: 'Phénix' },
  enigma: { name: 'Enigma' }, millenium: { name: 'Millenium' }, apoklypse: { name: 'ApoKlypse' }, genesis: { name: 'Génésis' },
  scorpios: { name: 'Scorπo', logo: true }, kheops: { name: 'KheopΣ', logo: true }, artefact: { name: 'Artefact' }, sismyk: { name: 'Sismyk' },
  oryzon: { name: 'Oryzon', logo: true }, fgh: { name: 'FGH', logo: true }, dklik: { name: 'D’klik', logo: true }, equinox: { name: 'Equinox', logo: true },
  impulsion: { name: 'Impulsion', logo: true }, tektonic: { name: 'Tek’Tonic', logo: true },
  'shake-it': { name: 'Shake It !', logo: true, videos: [['pBcF4ZqS0Mg', DANCE]] },
  imagin: { name: 'Imag’In', logo: true, videos: [['Fh1ytOIWKow', DANCE], ['R7gVtCL3dg0', 'La chorée des fillots']] },
  enjoy: { name: 'Enjoy', logo: true, videos: [['CGQFmQ2XpT0', DANCE]] }, emotion: { name: 'Emotion', logo: true },
  'wake-up': { name: 'Wake Up', logo: true, videos: [['nSCzk20OSxc', DANCE]] }, connexion: { name: 'Connexion', logo: true, videos: [['SwUM8D-A51E', DANCE]] },
  extend: { name: 'eXtend', logo: true, videos: [['YnhvtnA2j04', DANCE]] },
  voodoo: { name: 'Voodoo', logo: true, videos: [['fCKBqM_vWz8', DANCE], ['xc2P9Rcuf0I', 'La chorée, autre vidéo']] },
  dixit: { name: 'Dix’It', logo: true, videos: [['bOtQpUNDFg8', DANCE], ['miy7DK0Y_KU', 'La chorée, autre vidéo']] }, insomnia: { name: 'Insomnia', logo: true },
  reflex: { name: 'Reflex', logo: true }, dlight: { name: 'd’light', logo: true },
  switchon: { name: 'Switch’On', logo: true, videos: [['Ar2FqKqlS0g', DANCE]] }, pyros: { name: 'Pyros', logo: true, videos: [['rWePqKa9p7w', DANCE]] },
  mixup: { name: 'Mix’Up', logo: true, videos: [['RFykd2CGVss', DANCE], ['foAxtKK-PkM', 'Le film de campagne']] },
  hysteria: { name: 'Hysteria', logo: true, videos: [['VDSQtaDNOnY', DANCE]] },
  uprize: { name: 'Up’Rize', videos: [['_TKLR3u7ht4', DANCE]] }, zephyr: { name: 'Zéphyr', videos: [['8jaUfAJ9wyc', DANCE]] },
  quartz: { name: 'Quartz', videos: [['djsjDPYuK3Q', DANCE], ['mazHyjUPXp4', 'Le film de campagne']] },
  skylight: { name: 'Skylight', logo: true, videos: [['ueHLODiM-u0', DANCE], ['-xDddU907io', 'La vidéo de promotion']] },
  wild: { name: 'Wild', logo: true, videos: [['B-8JoSkBRtQ', DANCE]] }, tyrex: { name: 'Tyrex', logo: true, videos: [['Fqv81Ap4fU8', DANCE]] },
};

// won: the BDE of that year, lost: the BDL (only one list is shown before 1997), or open: who won was not found.
export const YEARS = [
  [1993, 'declic'], [1994, 'foudre'], [1995, 'copains'], [1996, 'supersonic'], [1997, 'bossa', 'cobra'],
  [1998, 'elements', 'phenix'], [1999, 'enigma', 'millenium'], [2000, 'apoklypse', 'genesis'], [2001, 'scorpios', 'kheops'], [2002, 'artefact', 'sismyk'],
  [2003, 'oryzon', 'fgh'], [2004, 'dklik', 'equinox'], [2005, 'impulsion', 'tektonic'], [2006, 'shake-it', 'imagin'],
  [2007, 'enjoy', 'emotion'], [2008, 'wake-up', 'connexion'], [2009, 'extend', 'voodoo'], [2010, 'dixit', 'insomnia'],
  [2011, 'reflex', 'dlight'], [2012, 'switchon', 'pyros'], [2013, 'mixup', 'hysteria'], [2014, null, null, ['uprize']],
  [2015, null, null, ['zephyr']], [2016, 'quartz', 'skylight'], [2017, null, null, ['wild', 'tyrex']],
].map(([year, won, lost, open]) => ({ year, won, lost, open }));

export const listsOf = ({ won, lost, open }) => open ?? [won, lost].filter(Boolean);

// Panels on the bare white walls: x of the wall, the side it faces (1: towards +x), y and z ranges, rows and columns.
// The years go from left to right as one faces the panel, then down. The corridor of the lists, then the one of the lipdub.
const Z = [294, 382];
export const PANELS = [
  { x: -1168, n: 1, y: [109.5, 187.5], z: Z, cols: 1, rows: 5, years: [1993, 1997] },
  { x: -1168, n: 1, y: [350, 428], z: Z, cols: 1, rows: 5, years: [1998, 2002] },
  { x: -1168, n: 1, y: [-130, 42], z: Z, cols: 4, rows: 2, years: [2003, 2010] },
  { x: -963, n: -1, y: [-130, 42], z: Z, cols: 4, rows: 2, years: [2011, 2017] },
];
export const SCREEN = { x: 1061, n: 1, y: [38, 198], z: [288, 378] };
export const PANEL_HEAD = 8; // height of the title of a panel
export const WATCH_REACH = 140; // from the wall

export const yearsOf = ({ years: [a, b] }) => YEARS.filter((y) => y.year >= a && y.year <= b);

// Where a look meets the wall of a panel: [u, v] from its top left corner, in game units, or null out of reach or beside it.
// eye: [x, y, z]; yaw and pitch in degrees, pitch down. v is held on the panel: looking at the horizon is enough.
export function lookedAt({ x, n, y: [y0, y1], z: [z0, z1] }, eye, yaw, pitch) {
  const a = yaw * Math.PI / 180, away = (eye[0] - x) * n, dx = Math.cos(a), dy = Math.sin(a);
  if (away < 0 || away > WATCH_REACH || dx * n > -0.35 || eye[2] < z0 - 40 || eye[2] > z1 + 40) return null;
  const run = away / Math.abs(dx), y = eye[1] + dy * run, z = eye[2] - Math.tan(pitch * Math.PI / 180) * run;
  if (y < y0 || y > y1) return null;
  return [n > 0 ? y - y0 : y1 - y, Math.max(0, Math.min(z1 - z0 - 0.01, z1 - z))];
}

// What one can watch from here: { year }, { lipdub: true } or null.
export function watchable(eye, yaw, pitch) {
  if (lookedAt(SCREEN, eye, yaw, pitch)) return { lipdub: true };
  for (const p of PANELS) {
    const at = lookedAt(p, eye, yaw, pitch);
    if (!at) continue;
    const w = p.y[1] - p.y[0], h = p.z[1] - p.z[0] - PANEL_HEAD, all = yearsOf(p);
    const col = Math.min(p.cols - 1, Math.floor(at[0] / w * p.cols)), row = Math.max(0, Math.floor((at[1] - PANEL_HEAD) / h * p.rows));
    return { year: all[Math.min(all.length - 1, row * p.cols + col)].year };
  }
  return null;
}
