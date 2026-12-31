// Where one can walk: every standing position of a grid reached from the spawns, without a jump.
export const G = 16, STEP = 18;
const LOW = 9;

// X, Y, Z: middle of the body; links: the four neighbours of each, or -1; column: key of a place of the grid in ids,
// which gives the positions there, one per storey.
export function walkable(world) {
  const X = [], Y = [], Z = [], ids = new Map(), links = [];
  const column = (x, y) => (x / G + 2048) * 4096 + (y / G + 2048);
  const drop = (x, y, z, far) => { const t = world.playerTrace([x, y, z], [x, y, z - far], 0); return t.startsolid || t.fraction === 1 ? null : t.endpos[2]; };
  const node = (x, y, z) => {
    const c = column(x, y), here = ids.get(c);
    if (here) for (const n of here) if (Math.abs(Z[n] - z) < 8) return n;
    const n = X.push(x) - 1;
    Y.push(y); Z.push(z); links.push(-1, -1, -1, -1);
    if (here) here.push(n); else ids.set(c, [n]);
    return n;
  };
  const DIRS = [[G, 0], [0, G], [-G, 0], [0, -G]];
  for (const s of [...world.spawns[1], ...world.spawns[2]]) {
    const x = Math.round(s.origin[0] / G) * G, y = Math.round(s.origin[1] / G) * G;
    const z = drop(x, y, s.origin[2] + 1, 200);
    if (z !== null) node(x, y, z);
  }
  const spread = (from, lifts) => {
    for (let n = from; n < X.length; n++) for (let d = 0; d < 4; d++) {
      if (links[n * 4 + d] >= 0) continue;
      const x = X[n] + DIRS[d][0], y = Y[n] + DIRS[d][1];
      for (const up of lifts) {
        const from = [X[n], Y[n], Z[n] + up];
        if (up > 1 && world.playerTrace([X[n], Y[n], Z[n]], from, 0).fraction < 1) break;
        if (world.playerTrace(from, [x, y, from[2]], 0).fraction < 1) continue;
        const z = drop(x, y, from[2], up + STEP);
        if (z === null) break;
        links[n * 4 + d] = node(x, y, z);
        break;
      }
    }
  };
  spread(0, [0.1, STEP]);
  spread(0, [LOW, STEP]); // under a low ceiling there is no room to be lifted by a whole step
  return { X, Y, Z, ids, links, column };
}
