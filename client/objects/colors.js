// Plain colours of the objects, by name: see PALETTE in ../render/details.js. The textured materials (oak, linen, fabricBlue,
// rugRed...) are in FURNITURE, in ../render/materials.js; 'glow' and 'screen' give their own light.
import { PALETTE } from '../render/details.js';

// Those of the electrical laboratory, added to the list before anything reads it.
PALETTE.push(
  [[168, 156, 134], 0.45, 0, 'labBeige'], [[146, 140, 122], 0.5, 0, 'labFrame'], [[146, 149, 151], 0.42, 0.12, 'labSteel'], [[44, 168, 194], 0.36, 0, 'labTurquoise'], [[74, 176, 192], 0.5, 0, 'labFaded'],
  [[34, 144, 214], 0.42, 0, 'labBlue'], [[42, 118, 148], 0.34, 0, 'machineBlue'], [[122, 140, 106], 0.45, 0, 'machineGreen'], [[156, 156, 140], 0.5, 0, 'machineGrey'],
  [[214, 28, 24], 0.4, 0, 'leadRed'], [[18, 142, 64], 0.4, 0, 'leadGreen'], [[240, 192, 24], 0.4, 0, 'leadYellow'], [[36, 134, 218], 0.4, 0, 'leadBlue'],
);
export const [WHITE, DARK, , STEEL, , RIM, RUBBER, RED, , , , LEAF, LEAF2] = PALETTE.map((_, i) => i);
export const C = Object.fromEntries(PALETTE.map((p, i) => [p[3], i]).filter(([name]) => name));
