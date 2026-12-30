// Which pictures of client/assets/ have a compressed copy (.ktx2), made by tools/textures/pack.mjs and read by packed.js.
export const SIDE = 512; // the widest photo of tex/ that phones take (see quality.js), and the tallest picture of clothes
export const LARGE = new Set(['redconcrete', 'precast', 'stonestrips', 'treeline']); // drawn at their own size on phones too

// name: from client/assets/, without its extension
export function isPacked(name) {
  if (name.startsWith('tex/')) return true;
  return name.startsWith('models/players/') && !name.endsWith('_n'); // phones do without the reliefs of clothes
}
