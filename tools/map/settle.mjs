// People live among the furniture: chairs are left askew, tables no longer line up, a poster hangs a little crooked. The
// sources of the maps say where things belong; this moves them from there, by little enough for the blocks people bump into to
// stay right. Always the same way for a given place, and in the map itself: everybody sees the same mess, and who sits on
// a chair sits on it as it stands.

// turn: degrees at most, either way. slide: along itself, and out: away from the wall or the table it faces, in units, at most.
// round: it may have any side to the front. wild: share of those that somebody left really askew, three times as much.
// width: of what stands against a wall, whose corners would go into it when it turns. hang: degrees off the level. least: degrees
// it turns at least, for a row whose small turns nobody would see.
export const LOOSE = {
  seat: { turn: 13, slide: 2.5, out: 8, wild: 0.18 }, chair: { turn: 14, slide: 2.5, out: 4, wild: 0.2 },
  table: { turn: 2.2, slide: 3 }, canteen: { turn: 3, least: 1.5, slide: 3.5 }, lecture: { turn: 3, least: 1.5, slide: 1.8 }, reading: { turn: 1.3, slide: 2.5 },
  bistro: { round: true, slide: 4 }, standing: { round: true, slide: 5 }, coffee: { turn: 6, slide: 4 }, desk: { turn: 0.9, out: 1.2, width: 23 },
  sofa: { turn: 2.4, slide: 3, out: 1.5, width: 36 }, bed: { turn: 0.7, out: 1, width: 20 }, rug: { turn: 4, slide: 4 }, mat: { turn: 7, slide: 4 },
  bin: { round: true, slide: 2.5 }, plant: { round: true, slide: 1.5 }, floorlamp: { round: true, slide: 2.5 },
  backpack: { turn: 35, slide: 4 }, guitar: { turn: 7, slide: 4 }, clothes: { round: true }, boxes: { turn: 9, slide: 3 }, tv: { turn: 5, slide: 2 },
  board: { turn: 7, slide: 5 }, stall: { turn: 3.5, slide: 5 }, lecturer: { turn: 7, slide: 5 }, airer: { turn: 8, slide: 3 }, crate: { turn: 4, slide: 3 },
  gymbench: { turn: 2.5, slide: 1.4 }, bike: { turn: 7, slide: 3 }, trolley: { turn: 14, slide: 3 }, copier: { turn: 1.4, out: 1, width: 24 }, sorting: { turn: 1.5, slide: 1.5 },
  car: { turn: 2.2, slide: 5, out: 5 }, litter: { round: true }, lockers: { turn: 0.5, out: 0.6, width: 36 },
  labstool: { turn: 24, slide: 4, out: 6, wild: 0.22 }, labbench: { turn: 0.5, slide: 0.8 }, labmotors: { turn: 1.8, slide: 1 }, labpc: { turn: 7, slide: 1.5 }, labconverter: { turn: 8, slide: 1.5 },
  labcabinet: { turn: 0.7, out: 1, width: 18 }, labload: { turn: 3, slide: 1.5, out: 1.5, width: 17 }, labtrolley: { turn: 16, slide: 4 }, labboard: { turn: 7, slide: 3 }, lablectern: { turn: 8, slide: 4 },
  stage: { turn: 0.5, slide: 0.6 }, barrier: { turn: 6, slide: 5 }, flightcase: { turn: 7, slide: 3 }, speaker: { turn: 7, slide: 2 }, distro: { turn: 5, slide: 2 }, cables: { round: true, slide: 4 },
  keg: { round: true, slide: 1.2 }, bottlecrate: { turn: 9, slide: 2 }, lowseat: { turn: 1.4, slide: 2, out: 0.8, width: 43 }, lowtable: { turn: 9, slide: 3 }, pouf: { round: true, slide: 6 }, barstool: { round: true, slide: 4 }, chairpile: { turn: 16, slide: 3 }, drape: { turn: 2.5, slide: 3 },
  amp: { turn: 11, slide: 3 }, micstand: { round: true, slide: 4 }, keyboard: { turn: 6, slide: 3 }, drumkit: { turn: 6, slide: 3 }, djdecks: { turn: 0.8, slide: 3 }, projector: { turn: 9, slide: 3 }, projscreen: { turn: 6, slide: 2 }, radiodesk: { turn: 0.8, slide: 2 },
  posters: { hang: 1.4, slide: 5, rise: 3 }, frame: { hang: 1.3, slide: 3, rise: 2 }, notices: { hang: 0.35 }, streetLamp: { hang: 0.7 },
};

const round = (v) => Math.round(v * 100) / 100;

function rng(text) {
  let a = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// keys: those of an env_prop entity, changed in place. "still" "1" in the sources keeps it exactly where it is. again: another
// draw for the same place.
export function settle(keys, again = 0) {
  const rule = LOOSE[keys.kind];
  if (!rule || keys.still) return keys;
  const r = rng(`${keys.kind} ${keys.origin}${again ? ` ${again}` : ''}`), some = (most, least = 0) => (r() < 0.5 ? -1 : 1) * (least + r() ** 1.4 * ((most ?? 0) - least)); // often little, seldom much
  const [x, y, z] = keys.origin.split(/\s+/).map(Number), [pitch = 0, yaw = 0, roll = 0] = (keys.angles ?? '').split(/\s+/).filter(Boolean).map(Number);
  const wild = r() < (rule.wild ?? 0) ? 3 : 1, turn = rule.round ? r() * 360 : some(rule.turn, rule.least) * wild, along = some(rule.slide), rad = (Math.PI / 180);
  const free = rule.width ? Math.sin(Math.abs(turn) * rad) * rule.width : 0; // its corners clear the wall
  const away = free + r() ** 1.4 * (rule.out ?? 0) * (keys.kind === 'car' ? (r() < 0.5 ? -1 : 1) : 1);
  // furniture of rooms has its back to the wall, chairs have theirs away from the table
  const back = keys.kind === 'seat' || keys.kind === 'chair' || keys.kind === 'car' ? 1 : -1, c = Math.cos(yaw * rad), s = Math.sin(yaw * rad), depth = back * away;
  keys.origin = [x + along * c - depth * s, y + along * s + depth * c, z].map(round).join(' ');
  keys.angles = [pitch, round((yaw + turn + 360) % 360), round(roll + some(rule.hang))].join(' ');
  if (rule.rise) keys.height = String(round(Number(keys.height ?? 0) + some(rule.rise)));
  return keys;
}

// The top of a table of a row, seen from above: [x, y] of its four corners. Its long side lies along its own x.
const SIZE = { canteen: [110, 32] }; // a table of the lecture theatres says its size in its look: 110x24
export function corners(keys) {
  const [w, d] = SIZE[keys.kind] ?? (keys.look ?? '110x24').split('x').map(Number), [x, y] = keys.origin.split(/\s+/).map(Number);
  const a = Number((keys.angles ?? '0 0 0').split(/\s+/)[1] ?? 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (i * w * c - j * d * s) / 2, y + (i * w * s + j * d * c) / 2]);
}
// How far two tops go into each other, 0 when they do not: the least of their depths along the sides of both.
export function overlap(a, b) {
  let least = Infinity;
  for (const p of [a, b]) for (let k = 0; k < 2; k++) {
    const [ex, ey] = [p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]], l = Math.hypot(ex, ey), n = [-ey / l, ex / l];
    const span = (q) => { const v = q.map(([x, y]) => x * n[0] + y * n[1]); return [Math.min(...v), Math.max(...v)]; };
    const [a0, a1] = span(a), [b0, b1] = span(b), depth = Math.min(a1, b1) - Math.max(a0, b0);
    if (depth <= 0) return 0;
    least = Math.min(least, depth);
  }
  return least;
}

// In a row of tables, two neighbours at the same angle line up again, and the eye finds the ruler: one of them is drawn again, up to
// 48 times, by the same rule, and never into its neighbour: the tables of the restaurant stand end to end. Failing that, it is only
// turned where the sources put it, or left there.
// all: the env_prop entities of a map, in order, each settled already; sources: the same before, unchanged.
export const ROWS = new Set(['lecture', 'canteen']);
const APART = 0.35, NEIGHBOUR = 120; // degrees, units: the one beside it, in front, behind
export function spread(all, sources) {
  const yaw = (keys) => Number((keys.angles ?? '0 0 0').split(/\s+/)[1] ?? 0), at = (keys) => keys.origin.split(/\s+/).map(Number);
  const done = [];
  all.forEach((keys, k) => {
    if (!ROWS.has(keys.kind) || keys.still) return;
    const [x, y, z] = at(sources[k]), near = done.filter((o) => o.kind === keys.kind && Math.hypot(at(o)[0] - x, at(o)[1] - y) < NEIGHBOUR && Math.abs(at(o)[2] - z) < 40);
    const gap = (t) => Math.min(...near.map((o) => { const d = Math.abs(yaw(o) - yaw(t)) % 180; return Math.min(d, 180 - d); }));
    const into = (t) => near.some((o) => overlap(corners(o), corners(t)) > 0.05);
    let best = into(keys) ? null : { ...keys };
    for (let again = 1; again <= 48 && !(best && gap(best) >= APART); again++) {
      const t = settle({ ...sources[k] }, again), turned = { ...t, origin: sources[k].origin }; // or only turned, where it was
      for (const c of [t, turned]) if (!into(c) && (!best || gap(c) > gap(best))) best = c;
    }
    Object.assign(keys, best ?? sources[k]);
    done.push(keys);
  });
}
