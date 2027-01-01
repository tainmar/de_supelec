// Which pictures of client/assets/ have a compressed copy (.ktx2), made by tools/textures/pack.mjs and read by packed.js.
export const SIDE = 512; // the widest photo of tex/ that phones take (see quality.js), and the tallest picture of clothes
export const LARGE = new Set(['redconcrete', 'precast', 'stonestrips', 'treeline']); // drawn at their own size on phones too

// name: from client/assets/, without its extension
export function isPacked(name) {
  if (name.startsWith('tex/')) return true;
  return name.startsWith('models/players/') && !name.endsWith('_n'); // phones do without the reliefs of clothes
}

// The average colour of each photo of tex/ and of each material drawn by campus.js, and of its relief (normal in red and green,
// roughness in blue): shown until the picture has come. Written by tools/textures/means.mjs.
export const MEANS = {
  Concrete034: { color: [186, 186, 186], relief: [129, 129, 133] },
  Metal032: { color: [126, 138, 148], relief: [128, 126, 105] },
  Tiles043: { color: [218, 225, 223], relief: [128, 128, 147] },
  WoodFloor051: { color: [156, 124, 95], relief: [128, 128, 91] },
  asphalt: { color: [93, 93, 91], relief: [128, 128, 197] },
  bark: { color: [97, 91, 77], relief: [129, 129, 231] },
  checkCeiling: { color: [211, 196, 169], relief: [128, 128, 230] },
  corrugated_iron: { color: [172, 179, 176], relief: [128, 128, 180] },
  creamPanel: { color: [232, 224, 199], relief: [128, 128, 102] },
  darkFloor: { color: [76, 75, 72], relief: [128, 128, 43] },
  emulsion: { color: [226, 222, 207], relief: [127, 128, 159] },
  gravel: { color: [167, 138, 108], relief: [127, 126, 131] },
  lawn: { color: [100, 112, 52], relief: [128, 129, 68] },
  metal_plate: { color: [64, 51, 31], relief: [129, 128, 151] },
  minerals: { color: [203, 193, 171], relief: [128, 128, 235] },
  ochrePanel: { color: [212, 121, 38], relief: [128, 128, 89] },
  olivePanel: { color: [152, 139, 67], relief: [128, 128, 89] },
  paint: { color: [234, 232, 225], relief: [128, 128, 158] },
  paleWood: { color: [213, 175, 120], relief: [128, 128, 107] },
  plaster: { color: [207, 205, 205], relief: [128, 127, 235] },
  precast: { color: [207, 204, 195], relief: [128, 127, 179] },
  redPanel: { color: [181, 67, 31], relief: [128, 128, 89] },
  redconcrete: { color: [150, 87, 74], relief: [128, 128, 215] },
  slatCeiling: { color: [210, 205, 193], relief: [128, 128, 119] },
  slatWood: { color: [172, 131, 81], relief: [128, 128, 152] },
  sportsFloor: { color: [84, 121, 70], relief: [128, 128, 71] },
  stoneFloor: { color: [196, 180, 153], relief: [128, 128, 56] },
  stonestrips: { color: [196, 180, 154], relief: [127, 127, 85] },
  tileCeiling: { color: [222, 220, 212], relief: [128, 128, 97] },
  undergrowth: { color: [147, 137, 96], relief: [139, 139, 238] },
  weave: { color: [207, 205, 201], relief: [128, 128, 235] },
  woodPanel: { color: [127, 78, 51], relief: [128, 128, 115] },
};
