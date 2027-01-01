// The trims of the campus: nothing may float, or stand in the way of people the game lets through, and no wall may miss a part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const { FACE_INTS, FACE_FLOATS } = await import('../shared/mapdata.js');
const { PALETTE } = await import('../client/render/details.js');
const { fronts } = await import('../client/render/fronts.js');
const { trims } = await import('../client/render/trim.js');

const { map } = openMap('campus'), { squares, left, banks, joins } = trims(map);
const WEEDS = new Set(['weed', 'weed2', 'straw']), names = PALETTE.map((p) => p[3]);

const faces = new Map();
{
  const { faceInts: I, faceFloats: F, verts } = map, { firstface, numfaces } = map.models[0];
  for (let fi = firstface; fi < firstface + numfaces; fi++) {
    const o = fi * FACE_INTS, pts = Array.from({ length: I[o + 1] }, (_, k) => [...verts.subarray((I[o] + k) * 3, (I[o] + k) * 3 + 3)]);
    faces.set(fi, { name: map.textures[I[o + 2]].name.toLowerCase(), n: [...F.subarray(fi * FACE_FLOATS, fi * FACE_FLOATS + 3)], pts, lo: [0, 1, 2].map((c) => Math.min(...pts.map((p) => p[c]))), hi: [0, 1, 2].map((c) => Math.max(...pts.map((p) => p[c]))) });
  }
}
// Boxes { lo, hi }, by squares of the map, to be asked for those around a point.
function around(boxes, reach) {
  const cells = new Map(), at = (v) => Math.floor(v / 200);
  for (const b of boxes) for (let i = at(b.lo[0] - reach); i <= at(b.hi[0] + reach); i++) for (let j = at(b.lo[1] - reach); j <= at(b.hi[1] + reach); j++) {
    const key = `${i} ${j}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(b);
  }
  return (p) => cells.get(`${at(p[0])} ${at(p[1])}`) ?? [];
}
function* corners() {
  for (const { pos, nrm, color, face } of squares) for (let i = 0; i < face.length; i++) yield { p: pos.slice(i * 3, i * 3 + 3), n: nrm.slice(i * 3, i * 3 + 3), name: names[color[i]], face: faces.get(face[i]) };
}
// The triangles of one of the two versions.
function* triangles(far) {
  for (const { pos, nrm, color, afar, close, idx } of squares) for (let i = far ? 0 : afar; i < idx.length - (far ? close : 0); i += 3) {
    const [a, b, c] = idx.slice(i, i + 3), at = (list, k) => list.slice(k * 3, k * 3 + 3);
    yield { pts: [a, b, c].map((k) => at(pos, k)), normals: [a, b, c].map((k) => at(nrm, k)), name: names[color[a]] };
  }
}
const cross = ([p, q, r]) => { const u = q.map((v, c) => v - p[c]), w = r.map((v, c) => v - p[c]); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

test('trims hold to the map', () => {
  const near = around(faces.values(), 45), done = new Set();
  for (const { p, name } of corners()) {
    const key = `${name} ${p.map(Math.round)}`;
    if (done.has(key)) continue;
    done.add(key);
    // the rails and mullions of a true opening hold to its sill and its head, and the back of a coping may be inside a higher wall
    const reach = name === 'bronze' || name === 'aluminium' ? 45 : WEEDS.has(name) || name === 'coping' ? 12 : 6;
    assert.ok(near(p).some(({ lo, hi }) => [0, 1, 2].every((c) => p[c] > lo[c] - reach && p[c] < hi[c] + reach)), `${name} at ${p} holds to nothing`);
  }
  assert.ok(done.size > 100000);
});

test('trims do not stick out where people walk', () => {
  for (const { p, name, face: f } of corners()) {
    if (WEEDS.has(name)) continue;
    const out = dot(f.n, p.map((v, c) => v - f.pts[0][c]));
    assert.ok(out < 3, `${name} at ${p} sticks out by ${out.toFixed(1)}`);
  }
});

test('the earth along a path lies on the lawn: it never stands over it like a wall', () => {
  // the highest floor under a point, by its corners
  const floors = [...faces.values()].filter((f) => f.n[2] > 0.9), near = around(floors, 0);
  const height = ({ pts, n }, x, y) => pts[0][2] - (n[0] * (x - pts[0][0]) + n[1] * (y - pts[0][1])) / n[2];
  const under = ([x, y, z]) => Math.max(-Infinity, ...near([x, y]).filter((f) => height(f, x, y) <= z + 0.01 && f.pts.every((p, k) => {
    const q = f.pts[(k + 1) % f.pts.length];
    return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) > -0.05;
  })).map((f) => height(f, x, y)));
  // under a floor a little above it, nobody sees it: the concrete of a slope, the floor of a hall
  const covered = ([x, y, z]) => near([x, y]).some((f) => { const h = height(f, x, y); return h > z && h < z + 3 && f.pts.every((p, k) => {
    const q = f.pts[(k + 1) % f.pts.length];
    return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) > -0.05;
  }); });
  let banks = 0;
  for (const { p, name } of corners()) {
    if (name !== 'soil') continue;
    banks++;
    // the highest floor around it: on the edge of a slab, it is that slab
    const floor = Math.max(...[[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].map(([dx, dy]) => under([p[0] + dx, p[1] + dy, p[2]])));
    if (floor > -Infinity && !covered(p)) assert.ok(p[2] - floor < 1, `the earth at ${p.map(Math.round)} stands ${(p[2] - floor).toFixed(2)} over the floor`);
  }
  assert.ok(banks > 1000, `${banks}`);
});

test('along a slab, earth neither goes down its side nor stands over a lawn well below it: grass goes down to that lawn', () => {
  const height = ({ pts, n }, x, y) => pts[0][2] - (n[0] * (x - pts[0][0]) + n[1] * (y - pts[0][1])) / n[2];
  // how far a point is out of a floor, seen from above
  const out = (f, [x, y]) => Math.max(...f.pts.map((p, k) => { const q = f.pts[(k + 1) % f.pts.length]; return ((q[1] - p[1]) * (x - p[0]) - (q[0] - p[0]) * (y - p[1])) / Math.hypot(q[0] - p[0], q[1] - p[1]); }));
  const slabs = [...faces.values()].filter((f) => f.name === 'red_concrete' && f.n[2] > 0.9), beside = around(slabs, 6), floors = around([...faces.values()].filter((f) => f.n[2] > 0.9), 0);
  // the same campus with its lawns 1.5 lower: some of them are then more than 3 under the concrete
  const low = { ...map, verts: map.verts.slice() }, I = map.faceInts;
  for (const [fi, f] of faces) if (f.name === 'grass') for (let k = 0; k < f.pts.length; k++) low.verts[(I[fi * FACE_INTS] + k) * 3 + 2] -= 1.5;
  for (const [{ squares: list, banks: grass }, sunk] of [[{ squares, banks }, 0], [trims(low), 1.5]]) {
    let earth = 0, turf = 0;
    const standsOn = (name, p) => {
      if (beside(p).some((f) => Math.abs(height(f, p[0], p[1]) - p[2]) < 3 && out(f, p) < 0.5)) return; // on the concrete
      const floor = Math.max(-Infinity, ...floors(p).filter((f) => out(f, p) < 0.05).map((f) => height(f, p[0], p[1]) - (f.name === 'grass' ? sunk : 0)).filter((h) => h < p[2] + 1));
      if (floor > -Infinity) assert.ok(p[2] - floor < 1, `the ${name} at ${p.map(Math.round)} stands ${(p[2] - floor).toFixed(2)} over the floor`);
    };
    for (const [fi, corners] of grass) for (const p of corners) { turf++; assert.equal(faces.get(fi).name, 'grass'); standsOn('grass', p); }
    for (const { pos, color, face } of list) for (let i = 0; i < face.length; i++) {
      const name = names[color[i]];
      if (name !== 'soil') continue;
      const p = [...pos.slice(i * 3, i * 3 + 3)], slab = faces.get(face[i]), over = height(slab, p[0], p[1]) - p[2];
      earth++;
      assert.ok(beside(p).includes(slab), `the earth at ${p.map(Math.round)} is not beside its slab`);
      assert.ok(over < 0.95, `the earth at ${p.map(Math.round)} goes ${over.toFixed(2)} down the side of the slab`);
      standsOn(name, p);
    }
    assert.ok(earth > 1000 && turf > 1000, `${earth} of earth, ${turf} of turf`);
  }
});

// A slab stands two or three units over its lawn: its side, in the shade, was a black line drawn around the running track.
test('the grass climbs to the edge of the sports grounds, of the sand and of the roads all around them', () => {
  const SPORTS = new Set(['track_red', 'court_green', 'court_tennis', 'court_basket', 'sand', 'asphalt']), floors = [...faces.values()].filter((f) => f.n[2] > 0.9), near = around(floors, 4);
  const inside = ({ pts }, x, y) => [1, -1].some((turn) => pts.every((p, k) => { const q = pts[(k + 1) % pts.length]; return turn * ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) >= -0.1; }));
  const tops = [...banks.values()].flatMap((l) => Array.from({ length: l.length / 4 }, (_, i) => [l[i * 4 + 2], l[i * 4 + 1]]));
  const held = (x, y) => tops.some(([a, b]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l; return t > -0.6 && t < l + 0.6 && Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / l < 0.6; });
  let edge = 0, bare = 0;
  for (const { pts } of floors.filter((f) => SPORTS.has(f.name))) pts.forEach((p, k) => {
    const q = pts[(k + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 16) return; // the hole round the foot of a post: what is beside it is under the post
    for (let s = 1; s < l; s += 8) {
      const [x, y, z] = [0, 1, 2].map((c) => p[c] + (q[c] - p[c]) * s / l), [ox, oy] = [x + (q[1] - p[1]) / l * 2, y - (q[0] - p[0]) / l * 2], around = near([ox, oy, z]).filter((f) => Math.abs(f.pts[0][2] - z) < 40 && inside(f, ox, oy));
      if (!around.length || around.some((f) => f.name !== 'grass')) continue;
      edge++;
      if (!held(x, y)) bare++;
    }
  });
  assert.ok(edge > 3000 && bare < edge * 0.01, `${bare} bare places out of ${edge}`);
});

test('trims have sound corners', () => {
  for (const { p, n, name } of corners()) {
    assert.ok(p.every(Number.isFinite), name);
    const l = Math.hypot(...n);
    assert.ok(Math.abs(l - 1) < 1e-6, `${name}: a normal of ${l}`); // longer, it turns over once packed in bytes
  }
  for (const { idx, face, afar, close } of squares) assert.ok([idx.length, afar, close].every((n) => n % 3 === 0) && afar + close <= idx.length && idx.every((i) => i < face.length));
  for (const far of [false, true]) for (const { pts, normals, name } of triangles(far)) {
    const n = cross(pts), long = Math.max(...pts.map((p, k) => Math.hypot(...p.map((v, c) => v - pts[(k + 1) % 3][c]))));
    if (WEEDS.has(name) || Math.hypot(...n) < 0.4 * long) continue; // seen from both sides; slivers
    assert.ok(normals.every((m) => dot(m, n) > 0), `${name} at ${pts[0]} is inside out`);
  }
});

test('the drawn windows are cut out of the fronts, and nothing else', () => {
  const wall = (z0, z1) => ({ fi: 0, name: 'facade', n: [0, -1, 0], along: [1, 0, 0], out: 0, a0: 0, a1: 100, lo: [0, 0, z0], hi: [100, 0, z1], pts: [[0, 0, z0], [100, 0, z0], [100, 0, z1], [0, 0, z1]], square: true, s: [1, 0, 0, 0], t: [0, 0, -1, 368], tile: [256, 200] });
  const heights = (w) => fronts([w], () => false).left.get(0).map(({ z0, z1 }) => [z0, z1]).sort((a, b) => a[0] - b[0]);
  assert.deepEqual(heights(wall(237, 427)), [[237, 280], [368, 427]]);
  assert.deepEqual(heights(wall(200, 670)), [[200, 280], [368, 480], [568, 670]]);
  assert.deepEqual(heights(wall(190, 235)), [[190, 235]]);
});

test('blinds are pulled down as far from afar as from close by', () => {
  const [close, afar] = [false, true].map((far) => {
    let area = 0;
    for (const { pts, name } of triangles(far)) if (name === 'blind') area += Math.hypot(...cross(pts)) / 2;
    return area;
  });
  assert.ok(close > 1e5 && Math.abs(afar / close - 1) < 0.02, `${Math.round(close)} from close by, ${Math.round(afar)} from afar`);
});

test('the windows are the same from afar: coming closer changes neither the panes, nor what they reflect, nor the width of their frames', () => {
  const [close, afar] = [false, true].map((far) => {
    const panes = new Set(), sides = new Map();
    for (const { pts, normals: [n], name } of triangles(far)) {
      if (['glazing', 'blind', 'spandrel'].includes(name)) panes.add([name, ...pts.flatMap((p) => [...p]).map((v) => v.toFixed(1)), ...[...n].map((v) => v.toFixed(4))].join(' '));
      // the sides of the frames, seen at an angle, are most of what one sees of them
      if (['bronze', 'slate', 'joinery'].includes(name)) { const d = `${name} ${[...n].map(Math.round)}`; sides.set(d, (sides.get(d) ?? 0) + Math.hypot(...cross(pts)) / 2); }
    }
    return { panes, sides };
  });
  assert.ok(close.panes.size > 2000 && close.panes.size === afar.panes.size && [...close.panes].every((p) => afar.panes.has(p)), `${close.panes.size} from close by, ${afar.panes.size} from afar`);
  for (const [d, area] of close.sides) if (area > 2000 && /,-?0$/.test(d)) assert.ok(Math.abs((afar.sides.get(d) ?? 0) / area - 1) < 0.3, `${d}: ${Math.round(area)} from close by, ${Math.round(afar.sides.get(d) ?? 0)} from afar`);
});

test('there is a window wherever a front is cut', () => {
  const flat = (n, p) => [dot([-n[1], n[0], 0], p), p[2]];
  const inside = (list, [a, z]) => list.every((p, k) => { const q = list[(k + 1) % list.length]; return (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (a - p[0]) > -0.5; });
  const versions = [false, true].map((far) => around([...triangles(far)].filter(({ normals: [n] }) => Math.abs(n[2]) < 0.1).map(({ pts, normals }) => ({ pts, n: normals[0], lo: [0, 1].map((c) => Math.min(...pts.map((p) => p[c]))), hi: [0, 1].map((c) => Math.max(...pts.map((p) => p[c]))) })), 8));
  let cut = 0;
  for (const [fi, pieces] of left) {
    const { n, pts, lo, hi } = faces.get(fi), drawn = pieces.flatMap(({ polygons }) => polygons.map((list) => list.map(([, p]) => flat(n, p))));
    for (let k = 0; k < 40; k++) {
      const [u, v] = [k * 0.618 % 1, k * 0.381 % 1], p = [...lo.slice(0, 2).map((x, c) => { const forth = n[1 - c] * (c ? 1 : -1) > 0 ? u : 1 - u; return x + (hi[c] - x) * forth; }), lo[2] + (hi[2] - lo[2]) * v], q = flat(n, p);
      if (!inside(pts.map((x) => flat(n, x)), q) || drawn.some((list) => inside(list, q))) continue;
      cut++;
      for (const version of versions) assert.ok(version(p).some((t) => { const d = dot(n, t.pts[0].map((x, c) => x - p[c])); return dot(t.n, n) > 0.3 && d > -7 && d < 3 && inside(t.pts.map((x) => flat(n, x)), q); }), `a hole at ${p.map(Math.round)}`);
    }
  }
  assert.ok(cut > 5000, `${cut}`);
});

test('no trim stands in front of a sign, nor level with it', () => {
  const signs = [...faces.values()].filter((f) => f.name.startsWith('sign_')), near = around(signs, 8), hidden = new Set();
  assert.ok(signs.length > 20);
  for (const far of [false, true]) for (const { pts, name } of triangles(far)) for (const s of near(pts[0])) {
    const out = pts.map((p) => dot(p, s.n) - dot(s.pts[0], s.n)), lo = [0, 1, 2].map((c) => Math.min(...pts.map((p) => p[c]))), hi = [0, 1, 2].map((c) => Math.max(...pts.map((p) => p[c])));
    if (Math.max(...out) > -0.05 && Math.max(...out) < 12 && [0, 1, 2].every((c) => Math.abs(s.n[c]) > 0.5 || Math.min(hi[c], s.hi[c]) - Math.max(lo[c], s.lo[c]) > 0.1)) hidden.add(`${name} in front of ${s.name}`);
  }
  assert.deepEqual([...hidden], []);
});

test('every large window of the lecture theatres has its bars, also where a pier stands between two of them', () => {
  const bars = [...corners()].filter(({ name }) => name === 'bronze').map(({ p }) => p);
  let seen = 0;
  for (const { classname, model } of map.entities) {
    if (classname !== 'func_wall' || !model) continue;
    const { firstbrush, numbrushes } = map.models[+model.slice(1)];
    for (let i = firstbrush; i < firstbrush + numbrushes; i++) {
      const box = [...map.brushBounds.subarray(i * 6, i * 6 + 6)], lo = box.slice(0, 3), hi = box.slice(3);
      if (hi[2] - lo[2] !== 88 || hi[1] > -1050) continue; // north of there, the map has put some of the frames itself
      const along = hi[0] - lo[0] > hi[1] - lo[1] ? 0 : 1, here = bars.filter((p) => p.every((v, c) => v > lo[c] - 25 && v < hi[c] + 25)).map((p) => p[along]).sort((a, b) => a - b);
      const gaps = [lo[along], ...here, hi[along]].map((v, k, list) => (k ? v - list[k - 1] : 0));
      assert.ok(Math.max(...gaps) < 75, `the pane at ${box} has ${Math.round(Math.max(...gaps))} without a bar`);
      seen++;
    }
  }
  assert.equal(seen, 17);
});

// Where two slabs of a path did not quite meet, one saw a strip of grass and the black side of the concrete.
test('two slabs of a path that almost meet are joined, level with them', () => {
  for (const [x, y, z, name] of [[-5420, 760, 61.4, 'the slit of four units'], [-2602, 5455, 62, 'the wedge'], [-2604, 5464, 62, 'the wide end of the wedge']]) {
    const over = [...joins].filter(([fi, l]) => faces.get(fi).name === 'red_concrete' && Array.from({ length: l.length / 4 }, (_, i) => l.slice(i * 4, i * 4 + 4)).some((c) => c.every((p, k) => { const q = c[(k + 1) % 4]; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) >= -0.1; }) && c.every((p) => Math.abs(p[2] - z) < 0.1)));
    assert.equal(over.length, 1, name);
  }
});

test('a court painted on the green of the courts has no side: the green climbs to it', () => {
  const green = [...joins].filter(([fi]) => faces.get(fi).name === 'court_green');
  for (const [fi, l] of joins) assert.ok(['court_green', 'red_concrete'].includes(faces.get(fi).name));
  const long = green.reduce((n, [, l]) => { for (let i = 0; i < l.length; i += 4) n += Math.hypot(l[i + 1][0] - l[i + 2][0], l[i + 1][1] - l[i + 2][1]); return n; }, 0);
  const courts = [...faces.values()].filter((f) => f.n[2] > 0.9 && /^court_(tennis|basket)$/.test(f.name));
  assert.ok(courts.length && long > 5000, `${Math.round(long)}`);
  for (const [, l] of green) for (let i = 0; i < l.length; i += 4) assert.ok(Math.abs(l[i + 1][2] - l[i][2]) < 1, 'a slope, not a step');
});

test('the grass that climbs to a slab is a low bank, not a wall, on every campus', () => {
  for (const [id, grass] of [['campus', banks], ['rennes', trims(openMap('rennes').map).banks]]) {
    assert.ok(grass.size > 50, id);
    for (const l of grass.values()) for (let i = 0; i < l.length; i += 4) for (const [low, high] of [[l[i], l[i + 1]], [l[i + 3], l[i + 2]]]) assert.ok(Math.abs(high[2] - low[2]) < 13, `${id}: ${low.map(Math.round)} rises by ${Math.round(high[2] - low[2])}`);
  }
});
