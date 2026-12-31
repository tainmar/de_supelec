// What the page has to know of the light computed ahead: client/render/fine-print.js. Each tool writes its own part.
import fs from 'node:fs';

const FILE = new URL('../../client/render/fine-print.js', import.meta.url);

export function writePrint(part) {
  const before = fs.readFileSync(FILE, 'utf8'), print = part.print ?? before.match(/PRINT = (\d+)/)[1], shines = part.shines ?? JSON.parse(before.match(/SHINES = (\[[^\]]*\])/)?.[1] ?? '[]');
  fs.writeFileSync(FILE, `// Written by npm run light. The faces for which client/assets/light/ was computed: see fine-layout.js.
export const PRINT = ${print};
// Where the panoramas of shine.webp were taken: x, y, z, x, y, z… See tools/scene/shines.mjs.
export const SHINES = [${shines.join(', ')}];
`);
}
