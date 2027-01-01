// Who watches the race, and how each of them takes it. Nothing of the picture here: crowd.js gives them a body.
// Around the table as in table.js: x along it, z across it, our team behind it (z < 0) and the camera in front. The bar is
// behind our team (z from -155), the low seats to the right (x from 125), the door to the left.
// Everybody sees the same ones: nothing is drawn by chance, each has their number, their place and their manners written here.
import { build } from '../../render/looks.js';

// at: where they stand. faces: the point their body is turned to. side: 0 for our team, 1 for the other one.
// id: their number, which gives their build and the colours of their clothes. lag: ticks they are late on everything, early when negative.
// from, wild: how worked up (0 to 1) they must be to clap, and to let go. keen: how fast that comes to them.
// clap: [how wide, how high above the chest, 1 for both claps of a beat and 2 for the loud one only].
// cheer: what they do when it goes well. clip: what the rest of the body does meanwhile. low: there in low quality too.
// way: the points they walk through when their body only comes once the race has begun, from the door or from behind the
// camera. Those who have none are made first: they are there from the start.
const DOOR = [-292, -118]; // to the left of the bar
export const SPECTATORS = [
  // three friends behind our first drinker, and the one who comes late to join them
  { role: 'clap', at: [-63, -57], faces: [-24, -22], side: 0, id: 323, lag: 0, from: 0.12, wild: 0.68, keen: 1.15, clap: [1.2, 1.5, 1], cheer: 'arms', clip: 'idle', low: true },
  { role: 'glass', at: [-86, -49], faces: [-30, -16], side: 0, id: 267, lag: 5, from: 0.5, wild: 0.8, keen: 0.9, clap: [0.8, 0, 2], cheer: 'glass', clip: 'idle', low: true },
  { role: 'clap', at: [-43, -77], faces: [-8, -24], side: 0, id: 119, lag: -3, from: 0.3, wild: 0.75, keen: 1, clap: [0.7, 5, 2], cheer: 'hop', clip: 'wait', low: false, way: [DOOR, [-62, -112]] },
  { role: 'late', at: [-78, -71], faces: [-32, -20], side: 0, id: 157, lag: 10, from: 0.25, wild: 0.82, keen: 1.05, clap: [1, -1.5, 1], cheer: 'fist', clip: 'idle', low: false, way: [DOOR] },
  // the one who films, between two of our drinkers
  { role: 'film', at: [41, -60], faces: [2, -26], side: 0, id: 47, lag: 8, from: 2, wild: 0.7, keen: 0.8, clap: [0, 0, 1], cheer: 'fist', clip: 'idle', low: true, way: [DOOR, [46, -118]] },
  // two who talk to each other, and look when it gets loud
  { role: 'chat', at: [5, -88], faces: [27, -66], side: 0, id: 167, lag: 14, from: 0.5, wild: 0.93, keen: 0.75, clap: [0.6, -2.5, 2], cheer: 'clap', clip: 'talk', low: true, mate: 6, way: [DOOR, [-34, -117]] },
  { role: 'chat', at: [31, -92], faces: [8, -64], side: 0, id: 381, lag: 19, from: 0.42, wild: 0.88, keen: 0.85, clap: [0.9, 2.5, 1], cheer: 'arms', clip: 'listen', low: true, mate: 5, way: [DOOR, [-12, -119]] },
  // one leaning on the bar with a glass, who has seen others
  { role: 'bar', at: [-86, -147], faces: [-40, -40], side: 0, id: 329, lag: 12, from: 2, wild: 2, keen: 0.6, clap: [0, 0, 2], cheer: 'glass', clip: 'idle', low: true },
  // two more of ours on the right, towards the low seats; the second one laughs when we miss
  { role: 'clap', at: [74, -51], faces: [22, -20], side: 0, id: 257, lag: 3, from: 0.2, wild: 0.72, keen: 1.1, clap: [1.05, 3.5, 1], cheer: 'arms', clip: 'idle', low: true, way: [DOOR, [62, -117]] },
  { role: 'mock', at: [95, -68], faces: [38, -28], side: 0, id: 262, lag: -5, from: 0.38, wild: 0.9, keen: 0.95, clap: [0.85, -3, 2], cheer: 'clap', clip: 'wait', low: false, way: [DOOR, [56, -121]] },
  // those of the other team, at the end of the table and behind their last drinker
  { role: 'clap', at: [83, 5], faces: [26, 22], side: 1, id: 148, lag: 2, from: 0.18, wild: 0.7, keen: 1.1, clap: [1.1, 0.5, 1], cheer: 'arms', clip: 'idle', low: true, way: [[70, 150]] },
  { role: 'glass', at: [102, 33], faces: [30, 24], side: 1, id: 71, lag: 7, from: 0.5, wild: 0.85, keen: 0.9, clap: [0.75, 2, 2], cheer: 'glass', clip: 'idle', low: false, way: [[64, 150]] },
  { role: 'clap', at: [67, 51], faces: [22, 20], side: 1, id: 209, lag: -2, from: 0.28, wild: 0.78, keen: 1, clap: [0.95, 4.2, 2], cheer: 'hop', clip: 'idle', low: false, way: [[26, 150]] },
];

// The one who comes late sets off that many ticks after the first beat of the race; the others who walk in do when their body
// has come. Units a tick: a brisk walk.
export const LATE = { leaves: -70, speed: 58 / 60 };

// Where somebody is on their way in, `gone` units after they set off: { at: [x, z], turn: where they walk to, in radians as
// turnOf, left: units still to walk }. Null once they are there.
export function onTheWay(spec, gone) {
  const points = [...spec.way, spec.at];
  for (let i = 1, before = 0; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (gone < before + long) {
      const k = Math.max(0, gone - before) / long, rest = points.slice(i).reduce((sum, p, j, all) => sum + (j ? Math.hypot(p[0] - all[j - 1][0], p[1] - all[j - 1][1]) : 0), 0);
      return { at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], turn: Math.atan2(a[0] - b[0], a[1] - b[1]), left: long * (1 - k) + rest };
    }
    before += long;
  }
  return null;
}

export const heightOf = (spec) => build(spec.id).tall;
// Where their body is turned to, in radians around the vertical: 0 looks away from the camera.
export const turnOf = ({ at, faces }) => Math.atan2(at[0] - faces[0], at[1] - faces[1]);
export const shown = (low) => SPECTATORS.filter((s) => !low || s.low);

const clamp = (k) => Math.max(0, Math.min(1, k)), smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
// How loud the room is for each speed of the team: it gets louder at each handover on the beat.
export const LOUD = [0.14, 0.32, 0.48, 0.62, 0.76, 0.9];

// How one of them takes the race of their team at a tick. team: { pace, first: the first beat, handover: { tick, kept } the last
// one or null, end: null, true when their team has won or false, since: the tick of it }.
// heat: from 0 to 1, how worked up. cheer, groan: from 0 to 1, for a moment after a handover. Each at their own time.
export function mood(spec, team, tick) {
  const t = tick - spec.lag, { handover, end } = team;
  if (end !== null && t > team.since) return { heat: end ? 1 : 0.1, cheer: end ? 1 : 0, groan: end ? 0 : smooth((t - team.since) / 20) };
  let heat = LOUD[team.pace] * spec.keen, cheer = 0, groan = 0;
  if (t < team.first) heat = Math.max(heat, 0.2 + 0.3 * clamp(1 - (team.first - t) / 240) * spec.keen); // the count before the first sip
  if (handover) {
    const age = t - handover.tick;
    if (handover.kept) cheer = smooth(age / 5) * (1 - smooth((age - 38) / 34));
    else groan = smooth(age / 8) * (1 - smooth((age - 70) / 50));
  }
  return { heat: clamp(heat + 0.45 * cheer - 0.7 * groan), cheer, groan };
}

// How far apart their hands are at a tick, from 0 (closed) to 1: closed on the claps they take part in, each in their own time.
// swing: from -0.5 to 0.5 between two loud claps, 0 on the clap.
export function hands(spec, swing) {
  const p = swing, every = spec.clap[2];
  if (every === 2) return smooth(Math.abs(p) * 2.4) * (p < 0 ? 1 : 0.7);
  const loud = Math.abs(p) < 0.25, k = loud ? Math.abs(p) * 4 : (0.5 - Math.abs(p)) * 4;
  return smooth(k) * (p < 0 ? 1 : 0.62);
}
