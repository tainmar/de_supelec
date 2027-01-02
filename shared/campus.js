// The open campus: what the server and the client both need to know about its people and its old computer.
export const CAMPUS = { map: 'campus', maxPlayers: 24, walk: 80, speed: 190, sprint: 400 }; // speeds in units/s, that is inches

// Whom one can be on the campus: the model, and what the menu calls it. Not the cook nor the manager: there is only one of each.
export const LOOKS = [
  ['etudiant1', 'T-shirt bleu'], ['etudiante', 'Sweat noir et vert'], ['etudiant2', 'Veste en jean'], ['eleve4', 'Chemisier rose'], ['eleve2', 'Coupe-vent bleu et blanc'],
  ['eleve6', 'T-shirt gris'], ['eleve1', 'Sweat zippé noir'], ['eleve7', 'T-shirt vert'], ['eleve3', 'Haut rouge'], ['eleve5', 'Veste rose'],
  ['prof1', 'Gilet à losanges'], ['prof3', 'Tailleur bordeaux'], ['prof2', 'Veste en tweed'], ['prof5', 'Long gilet brun'], ['prof4', 'Pull beige'],
];
export const isLook = (name) => LOOKS.some(([n]) => n === name);

// What someone can be doing, by index in the snapshots.
export const ACTS = ['idle', 'walk', 'run', 'talk', 'talk2', 'talk3', 'listen', 'laugh', 'phone', 'text', 'wait', 'sit', 'wave'];
export const TALK_REACH = 100; // how far one can speak to somebody
export const PC_REACH = 95;
export const PIZZA_REACH = 95;
export const EAT_MS = 10000; // for one slice

// Where the pizzas are sold by the slice, at the stand of the cafeteria: the middle of the boards on the counter.
export function findPizza(entities) {
  const e = entities.find((x) => x.classname === 'env_prop' && x.kind === 'slices');
  if (!e) return null;
  const [x, y, z] = e.origin.split(/\s+/).map(Number);
  return [x, y, z + Number(e.height ?? 0)];
}

// The computer of the student union office that still runs Counter-Strike: where it is, and where one stands in front of it.
export function findPc(entities) {
  const e = entities.find((x) => x.classname === 'env_prop' && x.kind === 'oldPc');
  if (!e) return null;
  const [x, y, z] = e.origin.split(/\s+/).map(Number), yaw = Number(e.angles?.split(/\s+/)[1] ?? 0), a = (yaw * Math.PI) / 180;
  // its back is towards +y before it is turned
  const out = [Math.sin(a), -Math.cos(a)];
  return { at: [x, y, z + 40], stand: [x + out[0] * 62, y + out[1] * 62, z + 37], yaw: (yaw + 90) % 360 };
}

// The gates between the places, before the entrance of each, in places/<place>/place.js. They are not in the maps: nothing
// of a map, its light or what is seen from where is computed again when one moves.
export { GATES } from './places.js';
export const GATE_REACH = 90;

// Whether one looks at it, or stands in it.
export function facesGate({ at: [x, y] }, origin, yaw) {
  const dx = x - origin[0], dy = y - origin[1], far = Math.hypot(dx, dy), a = yaw * Math.PI / 180;
  return far < 25 || Math.cos(a) * dx + Math.sin(a) * dy > far * 0.5;
}

// The gate one stands close enough to go through, from either side: the nearest of a list. origin: the middle of the body.
export function atGate(gates, [x, y, z]) {
  const far = (gate) => Math.hypot(gate.at[0] - x, gate.at[1] - y);
  return gates?.filter((gate) => far(gate) < GATE_REACH && Math.abs(gate.at[2] + 36 - z) < 50).sort((a, b) => far(a) - far(b))[0];
}

// The benches of a map: the middle of each on the floor, and the direction of its head (degrees).
export function findBenches(entities) {
  return entities.filter((e) => e.classname === 'env_prop' && e.kind === 'benchPress')
    .map((e) => ({ at: e.origin.split(/\s+/).map(Number), yaw: Number(e.angles?.split(/\s+/)[1] ?? 0) }));
}
