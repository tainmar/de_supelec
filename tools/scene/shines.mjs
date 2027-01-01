// Where the panoramas for the reflections are taken on a campus: there is room for fewer of them than there are rooms.
// Those one walks through come first, whatever their size: a large room added at one end takes nothing from a corridor at
// the other. Used by probes.mjs, which writes the choice down for the page.
import { MAX_PROBES, ProbeField, free, isOpen, roomOf } from '../../client/render/probes.js';

const FAR = 900; // from there on a panorama says nothing of a place, even in the same room
const FLOOR = 0.6; // what a piece of floor STEP wide counts, next to one that people walk on
const STEP = 64;
const OUTDOORS = 16; // they see far, and need few
// Always taken. Stairs have no floor large enough to be found, and people do walk there: the two from the south entrance to the
// lower floor, those of the lab, the landing of the north stairs, and under them.
const STAIRS = { campus: [[624, -928, 206], [-528, -928, 206], [2216, 3848, 189], [36, 3261, 78], [20, 3264, 250]] };
const MOST = { campus: MAX_PROBES, rennes: 92 }; // with more in so small a place, each cell of the grid (probes.js) would leave out some that count

// Every place one walks through, once however many ways go there, at the height of the eyes.
export function walked({ places, routes }) {
  const seen = new Map();
  for (const way of [...Object.values(routes), ...places.flatMap(({ spots, seats = [] }) => [...spots, ...seats])]) {
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1], way[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 32) || 1;
      for (let k = 0; k <= n; k++) {
        const at = [0, 1, 2].map((c) => a[c] + ((b[c] - a[c]) * k) / n);
        seen.set(at.map((v) => Math.round(v / STEP)).join(), [at[0], at[1], at[2] + 62]);
      }
    }
  }
  return [...seen.values()];
}

// How well the panorama of a room shows what is around a point: 1 where it was taken, 0 from another room.
export function shows(solid, room, p) {
  if (p.some((v, c) => v < room.lo[c] - 1 || v > room.hi[c] + 1)) return 0;
  const near = 1 - Math.hypot(...p.map((v, c) => v - room.at[c])) / FAR;
  return near > 0 && free(solid, room.at, p) ? near : 0;
}

// id: name of the map.
export function choose(map, solid, ways, id) {
  const spots = ProbeField.spots(map, solid), out = ProbeField.spread(solid, spots, true, 1, OUTDOORS, []), stairs = ProbeField.at((STAIRS[id] ?? []).flat(), solid);
  const rooms = spots.filter((s) => !isOpen(s.height)).map((s) => ({ ...roomOf(solid, s.at, s.height), area: s.area }));
  // not the way to each chair: a lecture theatre would take the panorama of a corridor
  const points = walked({ ...ways, places: ways.places.map(({ spots }) => ({ spots })) }).map((at) => ({ at, count: 1, shown: 0 }));
  for (const { at, area } of rooms) points.push({ at, count: (area / STEP ** 2) * FLOOR, shown: 0 });
  const of = rooms.map(({ area, ...room }) => ({ room, sees: points.map((p) => [p, shows(solid, room, p.at)]).filter(([, k]) => k) }));
  for (const room of stairs) {
    for (const p of points) p.shown = Math.max(p.shown, shows(solid, room, p.at));
    out.push(room);
  }
  while (out.length < MOST[id]) {
    let best = null, most = 0;
    for (const o of of) {
      const gain = o.sees.reduce((sum, [p, k]) => sum + p.count * Math.max(0, k - p.shown), 0);
      if (gain > most) [best, most] = [o, gain];
    }
    if (!best) break;
    for (const [p, k] of best.sees) p.shown = Math.max(p.shown, k);
    out.push(best.room);
  }
  return out;
}
