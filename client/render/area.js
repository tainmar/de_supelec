// What is computed ahead of each place, and how closely: « area » in places/<place>/place.js.
import { AREAS, areaAt } from '../../shared/places.js'; // by this path, tools and tests read it too

export { AREAS, areaAt };
export const areaOf = (map) => areaAt(map.verts[0]);
export const inSchool = (x) => x > areaAt(x).school;

// Never with /?vitrine=0: the campus is then drawn as before. The trims are there in every quality: the light is computed
// with them, and what they cover is black. The materials taken from photos are for medium and high quality only, which is
// decided when the page starts, like the size of the photos.
export const asked = !/[?&]vitrine=0/.test(globalThis.location?.search ?? '');
export let photos = asked;
export function showcaseAt(level) { photos = asked && level !== 'low'; }

export const inShowcase = (lo, hi) => { const x = (lo[0] + hi[0]) / 2, y = (lo[1] + hi[1]) / 2, [x0, y0, x1, y1] = areaAt(x).faces; return x > x0 && x < x1 && y > y0 && y < y1; };
