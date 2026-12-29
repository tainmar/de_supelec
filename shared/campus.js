// The open campus: what the server and the client both need to know about its people and its old computer.
export const CAMPUS = { map: 'campus', maxPlayers: 24, walk: 80, speed: 190, sprint: 400 }; // speeds in units/s, that is inches

// What someone can be doing, by index in the snapshots.
export const ACTS = ['idle', 'walk', 'run', 'talk', 'talk2', 'talk3', 'listen', 'laugh', 'phone', 'text', 'wait', 'sit', 'wave'];
export const TALK_REACH = 100; // how far one can speak to somebody
export const PC_REACH = 95;

// The computer of the student union office that still runs Counter-Strike: where it is, and where one stands in front of it.
export function findPc(entities) {
  const e = entities.find((x) => x.classname === 'env_prop' && x.kind === 'oldPc');
  if (!e) return null;
  const [x, y, z] = e.origin.split(/\s+/).map(Number), yaw = Number(e.angles?.split(/\s+/)[1] ?? 0), a = (yaw * Math.PI) / 180;
  // its back is towards +y before it is turned
  const out = [Math.sin(a), -Math.cos(a)];
  return { at: [x, y, z + 40], stand: [x + out[0] * 62, y + out[1] * 62, z + 37], yaw: (yaw + 90) % 360 };
}
