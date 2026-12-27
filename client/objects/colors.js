// Plain colours of the objects, by name: see PALETTE in ../render/details.js. The textured materials (oak, linen, fabricBlue,
// rugRed...) are in FURNITURE, in ../render/materials.js; 'glow' and 'screen' give their own light.
import { PALETTE } from '../render/details.js';

export const [WHITE, DARK, , STEEL, , RIM, RUBBER, RED, , , , LEAF, LEAF2] = PALETTE.map((_, i) => i);
export const C = Object.fromEntries(PALETTE.map((p, i) => [p[3], i]).filter(([name]) => name));
