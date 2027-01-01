// What the page has to know of the light computed ahead: client/render/fine-print.js. Each tool writes its own part.
import fs from 'node:fs';

const FILE = new URL('../../client/render/fine-print.js', import.meta.url);

// What goes after ?… in the address of the page to come out on a campus.
export const addressOf = (id = 'campus') => (id === 'campus' ? '' : `&${id}`);

// id: name of the map. part: its print, or its shines
export async function writePrint(id, part) {
  const { PRINTS, SHINES } = await import(`${FILE.href}?${Date.now()}`), prints = { ...PRINTS }, shines = { ...SHINES };
  if (part.print) prints[id] = part.print;
  if (part.shines) shines[id] = part.shines;
  const lines = (list, text) => Object.entries(list).map(([name, v]) => `  ${name}: ${text(v)},\n`).join('');
  fs.writeFileSync(FILE, `// Written by npm run light, by campus. The faces for which its light was computed: see fine-layout.js.
export const PRINTS = {
${lines(prints, String)}};
// Where the panoramas of its shine.webp were taken: x, y, z, x, y, z… See tools/scene/shines.mjs.
export const SHINES = {
${lines(shines, (v) => `[${v.join(', ')}]`)}};
`);
}
