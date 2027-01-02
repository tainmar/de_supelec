// What is where: the maps, the places that have a name, the gates and the areas the picture needs to know. It is all written
// in places/<place>/place.js, for the server too: add a place, a zone or a dropped group there (places/README.md).
import SITE from '../places/index.js';

// A name that stands for several zones: one of the sets of the place.
const zones = (place, list) => list.flatMap((z) => place.sets?.[z] ?? z);
const mapOf = (place, { id, ...m }) => [id, { ...m, zones: zones(place, m.zones), ...(m.drop && { drop: { ...m.drop, zones: zones(place, m.drop.zones) } }) }];

// The maps of the game: see « maps » in places/README.md. Without a choice, the first one is played.
export const MAPS = Object.fromEntries(SITE.flatMap((p) => p.maps.map((m) => mapOf(p, m))));
export const DEFAULT_MAP = Object.keys(MAPS)[0];

// The place a map belongs to, and the map of a place that one walks around in.
export const placeOf = (map) => SITE.find((p) => p.maps.some(({ id }) => id === map)) ?? SITE[0];
const walk = (place) => place.maps.find((m) => m.stroll).id;

// The gates between the places, by the map where they stand: a list for each.
export const GATES = {};
for (const { gates = [] } of SITE) for (const { on, ...gate } of gates) (GATES[on] ??= []).push(gate);

// What the page says of each, by the map one walks around in: see « words » in places/README.md.
export const WORDS = Object.fromEntries(SITE.map((p) => [walk(p), p.words]));

// Those that have a name: shown under the small plan, and where the people go. [name, x0, y0, x1, y1, lowest and highest
// feet]; the first that contains the player wins. Written in units of the map, or in those of a plan.
const boxesOf = ({ plan = { scale: 1, origin: [0, 0] }, places = [] }) => {
  const at = (x, y) => [plan.scale * x + plan.origin[0], plan.scale * y + plan.origin[1]];
  return places.map(([name, x0, y0, x1, y1, ...feet]) => [name, ...at(x0, y0), ...at(x1, y1), ...feet]);
};
const boxes = new Map(SITE.map((p) => [p.id, boxesOf(p)]));
export const placesOf = (map) => boxes.get(placeOf(map).id);
export const PLACES = boxes.get(SITE[0].id), RENNES = boxes.get('rennes');

// The walls of those that do not stand along the axes, [x, y] of each corner.
export const OUTLINES = Object.fromEntries(SITE.flatMap(({ outlines = [] }) => outlines));
const walls = new Map(SITE.flatMap(({ id, outlines = [] }) => boxes.get(id).map((box) => [box, outlines.find(([name]) => name === box[0])?.[1]])));

// Whether a point is between the walls of a place: how many of them a line to the east crosses.
function within(outline, x, y) {
  let odd = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[i], [bx, by] = outline[j];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
  }
  return odd;
}

// The place that contains a point, feet being its height; undefined outside of them all.
export function placeAt(places, x, y, feet) {
  return places.find((box) => {
    const [, x0, y0, x1, y1, lo = -1e9, hi = 1e9] = box;
    return x >= x0 && x <= x1 && y >= y0 && y <= y1 && feet >= lo && feet < hi && (!walls.get(box) || within(walls.get(box), x, y));
  })?.[0];
}

// Where the mini-games are played, by their name: see « games » in places/README.md.
export const GROUNDS = Object.assign({}, ...SITE.map(({ games }) => games));

// What is computed ahead for the picture of each, by the map one walks around in: see « area » in places/README.md.
export const AREAS = Object.fromEntries(SITE.map((p) => [walk(p), { ...p.area, school: p.area.school ?? -Infinity }]));
// They all lie in the same space, each between two lines from south to north: where a thing stands tells which one it
// belongs to.
const spaces = SITE.map((p) => [...p.space, AREAS[walk(p)]]);
export function areaAt(x) {
  for (const [west, east, area] of spaces) if (x >= west && x < east) return area;
  return spaces[0][2];
}

// The lecture theatres' rectangles spill over the lawn, so check for a roof too.
export function amphiAction(world, { origin: [x, y, z], usehull }) {
  const place = placeAt(PLACES, x, y, z - (usehull ? 18 : 36));
  if (!place?.startsWith('Amphi')) return null;
  const up = world.traceLine([x, y, z], [x, y, z + 1000]);
  if (up.fraction >= 1 || up.sky) return null;
  return place === 'Amphi Janet' ? 'projection' : 'exam';
}
