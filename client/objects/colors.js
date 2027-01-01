// Plain colours of the objects, by name: see PALETTE in ../render/details.js. The textured materials (oak, linen, fabricBlue,
// rugRed...) are in FURNITURE, in ../render/materials.js; 'glow' and 'screen' give their own light.
import { PALETTE } from '../render/details.js';

// Those of the electrical laboratory, added to the list before anything reads it.
PALETTE.push(
  [[168, 156, 134], 0.45, 0, 'labBeige'], [[146, 140, 122], 0.5, 0, 'labFrame'], [[146, 149, 151], 0.42, 0.12, 'labSteel'], [[44, 168, 194], 0.36, 0, 'labTurquoise'], [[74, 176, 192], 0.5, 0, 'labFaded'],
  [[34, 144, 214], 0.42, 0, 'labBlue'], [[42, 118, 148], 0.34, 0, 'machineBlue'], [[122, 140, 106], 0.45, 0, 'machineGreen'], [[156, 156, 140], 0.5, 0, 'machineGrey'],
  [[214, 28, 24], 0.4, 0, 'leadRed'], [[18, 142, 64], 0.4, 0, 'leadGreen'], [[240, 192, 24], 0.4, 0, 'leadYellow'], [[36, 134, 218], 0.4, 0, 'leadBlue'],
  // those of the party hall
  [[212, 138, 28], 0.12, 0, 'beer'], [[142, 84, 44], 0.5, 0, 'barwood'], [[86, 48, 27], 0.55, 0, 'bardark'], [[172, 112, 62], 0.3, 0, 'bartop'], [[118, 66, 42], 0.62, 0, 'lounge'], [[96, 54, 36], 0.66, 0, 'lounge2'],
  [[92, 96, 104], 0.8, 0, 'stagetop'], [[142, 144, 148], 0.8, 0, 'scuff'], [[164, 168, 172], 0.42, 0.6, 'galva'], [[26, 26, 29], 0.6, 0, 'casing'], [[206, 196, 176], 0.45, 0, 'laminate'], [[150, 194, 226], 0.3, 0, 'fabricSky'],
  [[182, 184, 186], 0.28, 0.75, 'kegsteel'], [[206, 164, 72], 0.25, 0.85, 'cymbal'], [[112, 20, 24], 0.2, 0, 'drumred'], [[148, 164, 172], 0.5, 0, 'partition'], [[70, 98, 118], 0.5, 0, 'partdoor'], [[52, 54, 60], 0.95, 0, 'foamdark'], [[196, 206, 212], 0.05, 0.2, 'water'], [[176, 190, 196], 0.12, 0.3, 'mirror'],
  // seats of a lecture theatre and the round tables of a reading room
  [[140, 125, 144], 0.9, 0, 'mauve'], [[134, 24, 44], 0.9, 0, 'wine'], [[72, 82, 88], 0.45, 0, 'slate'], [[86, 97, 103], 0.45, 0, 'slatePale'], [[40, 62, 122], 0.5, 0, 'panelBlue'],
);
export const [WHITE, DARK, , STEEL, , RIM, RUBBER, RED, , , , LEAF, LEAF2] = PALETTE.map((_, i) => i);
export const C = Object.fromEntries(PALETTE.map((p, i) => [p[3], i]).filter(([name]) => name));
