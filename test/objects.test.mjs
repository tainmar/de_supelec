// The furniture, where a face left out to save triangles could show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';
import fs from 'node:fs';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const { books } = await import('../client/objects/small.js');
const { CATALOG, furnish, drawObject, seedOf } = await import('../client/objects/index.js');
const { Mesher, at } = await import('../client/objects/shape.js');

const less = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a.reduce((sum, x, k) => sum + x * b[k], 0), cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
// The triangles of an object, as three points each: x, up, south.
const triangles = (parts) => parts.flatMap(({ pos, idx }) => Array.from({ length: idx.length / 3 }, (_, i) => [0, 1, 2].map((k) => [0, 1, 2].map((m) => pos[idx[i * 3 + k] * 3 + m]))));
// One box alone.
const box = (coarse, ...args) => { const m = new Mesher(coarse); m.use('oak'); m.block(...args); return Array.from(m.batches.values(), ({ pos, idx }) => ({ pos: pos.done(), idx: idx.done() })); };
const { CARS, MODELS, PAINTS, PANE, PLATES, carUV } = await import('../client/objects/car.js');
const { ROUGH } = await import('../client/render/probes.js');
const { parseMap } = await import('../shared/mapdata.js');

test('books that do not stand against anything have a rear', () => {
  const rows = (how) => { const hidden = []; books({ use() {}, block: (a, b, r, o) => hidden.push(o.hidden) }, () => 0.5, 0, 20, 0, 0, 11, how); return hidden; };
  assert.ok(rows().length > 5);
  assert.ok(rows().every((h) => !h.includes('+y')));
  assert.ok(rows({ against: true }).every((h) => h.includes('+y')));
});

test('the furniture of one floor is not drawn with that of the floor below', () => {
  const entities = [18, 237].flatMap((z) => [100, 160].map((x) => ({ classname: 'env_prop', kind: 'table', origin: `${x} 100 ${z}` })));
  const batches = [...furnish(entities, () => [0, 0], false)].filter(Boolean);
  assert.ok(batches.length);
  for (const { material, pos } of batches) {
    const heights = pos.filter((_, i) => i % 3 === 1);
    assert.ok(Math.max(...heights) - Math.min(...heights) < 110, `${material}: two floors in one mesh are both drawn when either is seen`);
    assert.equal(pos.filter((_, i) => i % 3 === 0).some((x) => x < 130) && pos.filter((_, i) => i % 3 === 0).some((x) => x > 130), true, `${material}: neighbours are drawn together`);
  }
});

test('what can only be seen from inside a building is apart from its neighbours, and says from where', () => {
  const entities = ['', '0 0 0 9 9 9, 0 0 9 5 5 20'].map((seenfrom, i) => ({ classname: 'env_prop', kind: 'table', origin: `${100 + i * 60} 100 18`, ...(seenfrom && { seenfrom }) }));
  const from = [...furnish(entities, () => [0, 0], false)].filter(Boolean).map((b) => b.from);
  assert.ok(from.includes(null));
  assert.deepEqual(from.find(Boolean), [[0, 0, 0, 9, 9, 9], [0, 0, 9, 5, 5, 20]]);
});

test('a jacket covers the top of the back of its chair, however few its triangles', () => {
  for (const coarse of [false, 1, 2]) {
    let worn = 0;
    for (let seed = 0; seed < 23; seed++) {
      const parts = drawObject('seat', 'oak', seed, coarse), shell = parts.find((p) => p.material === 'oak'), cloth = parts.filter((p) => p !== shell);
      const points = (p) => Array.from({ length: p.pos.length / 3 }, (_, i) => [p.pos[i * 3], p.pos[i * 3 + 2], p.pos[i * 3 + 1]]); // x, across, up
      const over = cloth.flatMap((p) => { const at = points(p); return Array.from({ length: p.idx.length / 3 }, (_, i) => [0, 1, 2].map((k) => at[p.idx[i * 3 + k]])); }).filter((t) => Math.max(...t.map((c) => c[2])) > 33.5);
      if (!over.length) continue; // no jacket on this one
      worn++;
      for (const [x, y, z] of points(shell)) {
        if (z < 33.7) continue;
        const covered = over.some(([a, b, c]) => {
          const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
          if (Math.abs(area) < 1e-6) return false;
          const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
          return u >= -1e-3 && v >= -1e-3 && u + v <= 1.001 && a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]) > z;
        });
        assert.ok(covered, `seed ${seed}, ${coarse}: the back pokes through at ${[x, y, z].map((n) => n.toFixed(1))}`);
      }
    }
    assert.ok(worn >= 3, `${worn} jackets`);
  }
});

test('a rounded box of a phone has half the points, no hole, and the same shape', () => {
  for (const [a, b, r, bend] of [[[-20, -10, 0], [20, 10, 1.5], 0.5], [[0, 0, 0], [2, 2, 27], 1], [[0, 0, 0], [30, 1, 1], 0.5], [[-20, -10, 0], [20, 10, 1.5], 0.5, at(5, 5, 0.7)]]) {
    const [fine] = box(0, a, b, r, { bend, fine: 1 }), [phone] = box(1, a, b, r, { bend });
    const volume = (part) => triangles([part]).reduce((sum, [p, q, t]) => sum + dot(p, cross(q, t)) / 6, 0);
    assert.ok(phone.pos.length <= fine.pos.length * 0.6, `${phone.pos.length / 3} points instead of ${fine.pos.length / 3}`);
    assert.ok(Math.abs(volume(phone) / volume(fine) - 1) < 0.02, `${volume(phone)} instead of ${volume(fine)}: turned inside out, or dented`);
    const edges = new Map(); // each edge of a triangle is that of another one, the other way round
    for (const t of triangles([phone])) for (let k = 0; k < 3; k++) {
      const [p, q] = [t[k], t[(k + 1) % 3]].map((v) => v.map((x) => Math.round(x * 1000)).join()), key = p < q ? `${p} ${q}` : `${q} ${p}`;
      edges.set(key, (edges.get(key) ?? 0) + (p < q ? 1 : -1));
    }
    assert.ok([...edges.values()].every((n) => !n), 'one sees through an edge');
  }
});

test('on a phone, the long edges of a post are lit alike from one end to the other', () => {
  const m = new Mesher(1);
  m.use('chrome'); m.block([-0.8, -0.8, 0], [0.8, 0.8, 60], 0.3);
  const [{ pos, nrm }] = Array.from(m.batches.values(), ({ pos, nrm }) => ({ pos: pos.done(), nrm: nrm.done() })), across = Array.from({ length: pos.length / 3 }, (_, i) => i).filter((i) => Math.abs(nrm[i * 3]) > 0.5 && Math.abs(nrm[i * 3 + 2]) > 0.5 && Math.abs(nrm[i * 3 + 1]) < 0.1);
  assert.equal(across.length, 16, 'four sides, two ends, two edges each: ' + across.length);
});

test('turning a box adds no point to it, bending it does', () => {
  const count = (coarse, bend) => box(coarse, [-20, -10, 0], [20, 10, 10], 0.5, { bend })[0].pos.length;
  for (const coarse of [0, 1, 2]) {
    assert.equal(count(coarse, at(100, 50, 0.4)), count(coarse, null));
    assert.ok(count(coarse, ([x, y, z]) => [x, y + x * x * 0.01, z]) > count(coarse, null));
  }
});

test('a library shelf of a phone is only without the sides of books that nobody sees', () => {
  // How far a ray goes before it meets the front of a triangle: from behind, they are not drawn.
  const meets = (list, from, way) => {
    let near = Infinity;
    for (const [p, q, t] of list) {
      const e = less(q, p), f = less(t, p), n = cross(e, f), facing = dot(n, way);
      if (facing >= 0) continue;
      const h = dot(n, less(p, from)) / facing;
      if (h <= 0 || h >= near) continue;
      const x = less(from.map((v, k) => v + way[k] * h), p), nn = dot(n, n), u = dot(cross(x, f), n) / nn, v = dot(cross(e, x), n) / nn;
      if (u >= 0 && v >= 0 && u + v <= 1) near = h;
    }
    return near;
  };
  for (const [look, front] of [['82x36x94', 16.4], ['89x19x94', 7.9]]) {
    const [all, ...phones] = [0, 1, 2].map((coarse) => triangles(drawObject('stack', look, 1, coarse))), through = [0, 0];
    for (const phone of phones) assert.ok(phone.length < all.length * 0.85, `${phone.length} triangles instead of ${all.length}`);
    for (let i = 0; i < 150; i++) { // eyes in front of it, from its left to its right, looking at a point of a row of books
      const eye = [-160 + (i % 9) * 40, 20 + (i % 7) * 13, 70 + (i % 5) * 20], to = [-37 + ((i * 7.31) % 74), 8 + ((i * 3.17) % 80), front], way = less(to, eye).map((x, _, v) => x / Math.hypot(...v)), far = meets(all, eye, way);
      phones.forEach((phone, k) => { if (Math.abs(meets(phone, eye, way) - far) > 1) through[k]++; });
    }
    assert.ok(Math.max(...through) < 4, `${look}: one sees through a book ${through} times out of 150`);
  }
});

test('from afar, a phone draws cars, library shelves and the tables of the RU with fewer triangles, at the same place', () => {
  const entities = ['stack', 'car', 'table', 'canteen'].map((kind, i) => ({ classname: 'env_prop', kind, origin: `${100 + i * 600} 100 18`, angles: '0 30 0' }));
  const batches = [...furnish(entities, () => [0, 0], 2, true)].filter(Boolean), ends = (pos) => [0, 1, 2].flatMap((k) => { const v = pos.filter((_, i) => i % 3 === k); return [Math.min(...v), Math.max(...v)]; });
  const twins = batches.filter((b) => b.afar), part = ({ idx }, [from, many]) => idx.subarray(from, from + many), points = (b, range) => [...new Set(part(b, range))].flatMap((i) => [...b.pos.subarray(i * 3, i * 3 + 3)]);
  assert.ok(twins.some((b) => b.far) && twins.some((b) => !b.far), 'cars, shelves and tables of the RU');
  assert.ok(batches.some((b) => !b.afar), 'a table has none');
  const at = (x) => twins.filter((b) => b.pos[0] > x - 100 && b.pos[0] < x + 100);
  assert.ok(at(1900).reduce((n, b) => n + b.beyond[1], 0) < at(1900).reduce((n, b) => n + b.near[1], 0) * 0.8, 'a table of the RU');
  for (const [k, sum] of [0, 1].map((far) => [far, (key) => twins.filter((b) => b.far === !!far).reduce((n, b) => n + b[key][1], 0)])) assert.ok(sum('beyond') < sum('near') * (k ? 0.5 : 0.75), `${k ? 'cars' : 'indoors'}: ${sum('beyond') / 3} triangles instead of ${sum('near') / 3}`);
  for (const b of twins) {
    assert.ok(b.afar > 0);
    const [near, beyond] = [b.near, b.beyond].map((range) => ends(points(b, range)));
    near.forEach((v, i) => assert.ok(Math.abs(v - beyond[i]) < 3, `${b.material}: ends at ${beyond[i]} instead of ${v}`));
  }
  assert.ok([...furnish(entities, () => [0, 0], 2)].filter(Boolean).every((b) => !b.afar), 'not where one shoots');
});

test('a shape turned around an axis has no triangle without a surface, where it closes', () => {
  for (const coarse of [0, 1, 2, 3]) for (const axis of [0, 1, 2]) {
    const m = new Mesher(coarse);
    m.use(1);
    m.turn([10, 20, 30], [[0, 0], [3, 0], [4, 2], [1, 5], [0, 6]], 12, axis);
    const [{ pos, idx }] = m.batches.values(), p = pos.done(), list = idx.done(), at = (i) => [0, 1, 2].map((k) => p[i * 3 + k]);
    const sides = new Set(Array.from({ length: p.length / 3 }, (_, i) => at(i).map((v) => v.toFixed(3)).join())).size - 2;
    assert.equal(list.length / 3, (sides / 3) * 6, 'two tips, and two bands of two triangles for each side');
    for (let i = 0; i < list.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(list[i + k])), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
      assert.ok(Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) > 0.01, `triangle ${i / 3}`);
    }
  }
});

test('the shelves of the library are drawn bay by bay on a phone: only the nearest have to be whole', () => {
  const entities = [0, 1, 2, 3].map((i) => ({ classname: 'env_prop', kind: 'stack', origin: `${60 + i * 130} 100 238`, angles: '0 0 0' })), count = (phone) => [...furnish(entities, () => [0, 0], 2, phone)].filter((b) => b?.material === 'palette').length;
  assert.deepEqual([count(true), count(false)], [2, 1]);
});

test('from afar, what stands beside a table of the RU stays as it is: a plant keeps its leaves', () => {
  const at = (kind, i) => ({ classname: 'env_prop', kind, origin: `${100 + i * 60} 100 18`, angles: '0 30 0' });
  const count = (entities) => new Map([...furnish(entities, () => [0, 0], 2, true)].filter((b) => b?.afar).map((b) => [b.material, [b.near[1], b.beyond[1], b.idx.length]]));
  const alone = count([at('canteen', 0)]);
  let together = 0;
  for (const kind of Object.keys(CATALOG).filter((k) => !CATALOG[k].afar)) {
    for (const [material, [close, far, all]] of count([at('canteen', 0), at(kind, 1)])) {
      const [c, f, a] = alone.get(material), own = close - c;
      if (own) together++;
      assert.equal(far - f, own, `${kind}, ${material}: ${(far - f) / 3} triangles instead of ${own / 3}`);
      assert.equal(all - a, own, `${kind}, ${material}: kept once in memory`);
    }
  }
  assert.ok(together > 20, `${together} beside each other`);
});

test('around the tables of the RU, no chair goes into another one, nor into those of the next table', () => {
  // the outline, seen from above, of the seat and back of each chair: [x, north]. Its legs stand within half a unit of it
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const outline = (points) => {
    const half = (all) => { const line = []; for (const p of all) { while (line.length > 1 && turn(line.at(-2), line.at(-1), p) <= 0) line.pop(); line.push(p); } return line.slice(0, -1); };
    const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return [...half(sorted), ...half([...sorted].reverse())];
  };
  const into = (a, b) => {
    let least = Infinity;
    for (const p of [a, b]) for (let k = 0; k < p.length; k++) {
      const [x, y] = p[k], [i, j] = p[(k + 1) % p.length], l = Math.hypot(i - x, j - y), along = (all) => all.map((q) => (q[1] * (i - x) - q[0] * (j - y)) / l), A = along(a), B = along(b);
      least = Math.min(least, Math.min(Math.max(...A), Math.max(...B)) - Math.max(Math.min(...A), Math.min(...B)));
    }
    return least;
  };
  const drawn = new Map();
  const chairs = (look, seed) => {
    const name = `${look} ${seed}`;
    if (!drawn.has(name)) {
      const parts = drawObject('canteen', look, seed, 0), wood = parts.filter((p) => p.material === 'oak'), all = wood.flatMap(({ pos }) => Array.from({ length: pos.length / 3 }, (_, i) => [pos[i * 3], -pos[i * 3 + 2]]));
      assert.equal(all.length, 8 * 48, `${name}: a seat and a back for each of the eight, and nothing else in this wood`);
      drawn.set(name, Array.from({ length: 8 }, (_, k) => outline(all.slice(k * 48, k * 48 + 48))));
    }
    return drawn.get(name);
  };
  const apart = (all, where) => { for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(into(all[i], all[j]) < -1, `${where}: chairs ${i} and ${j} are ${(-into(all[i], all[j])).toFixed(2)} from each other`); };
  for (const look of CATALOG.canteen.looks) for (let seed = 0; seed < 4; seed++) apart(chairs(look, seed), `${look}, draw ${seed}`);
  // and as they stand in the map, table against table
  const tables = openMap('campus').map.entities.map((e, i) => [e, i]).filter(([e]) => e.kind === 'canteen');
  assert.equal(tables.length, 20);
  apart(tables.flatMap(([e, i]) => {
    const [x, y] = e.origin.split(' ').map(Number), a = Number(e.angles.split(' ')[1]) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return chairs(e.look, seedOf('canteen', i)).map((points) => points.map(([p, q]) => [x + p * c - q * s, y + p * s + q * c]));
  }), 'in the restaurant');
});

test('each car is whole, stands on its wheels and fits in the invisible block that stops people, with few triangles for a phone', () => {
  for (const look of CATALOG.car.looks) for (const coarse of [0, 1, 2]) {
    const parts = drawObject('car', look, 1, coarse), what = `${look}, ${coarse}`, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    assert.deepEqual(parts.map((p) => p.material), ['cars'], `${what}: one material, one draw call`);
    const [{ pos, nrm, uv, idx }] = parts;
    for (const list of [pos, nrm, uv]) assert.ok(list.every(Number.isFinite), `${what}: a point is nowhere`);
    assert.ok(uv.every((v) => v >= 0 && v <= 1), `${what}: outside the picture`);
    pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
    assert.ok(lo[0] > -80.5 && hi[0] < 80.5 && lo[2] > -38 && hi[2] < 38, `${what}: ${lo} ${hi}`); // its mirrors stick out
    assert.ok(Math.abs(lo[1]) < 0.4, `${what}: its wheels are at ${lo[1]}`);
    if (coarse === 2) assert.ok(idx.length / 3 < 4872, `${what}: ${idx.length / 3} triangles, more than the cars of before`);
  }
});

test('the cars of the campus are of the catalogue, and no two alike are side by side', () => {
  const { entities } = parseMap(fs.readFileSync(new URL('../maps/campus.dsm', import.meta.url)));
  const cars = entities.filter((e) => e.kind === 'car').map(({ look, origin }) => ({ look, at: origin.split(' ').map(Number) }));
  assert.ok(cars.length > 40 && new Set(cars.map((c) => c.look)).size === 11, 'all those of the catalogue');
  for (const [i, a] of cars.entries()) for (const b of cars.slice(0, i)) assert.ok(a.look !== b.look || Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) > 500, `two « ${a.look} » at ${a.at} and ${b.at}`);
  for (const map of ['campus', 'residences', 'rennes']) { // an unknown look would draw the first car of the list, everywhere
    const { entities: all } = parseMap(fs.readFileSync(new URL(`../maps/${map}.dsm`, import.meta.url)));
    for (const { look } of all.filter((e) => e.kind === 'car')) assert.ok(CATALOG.car.looks.includes(look), `${map}: ${look}`);
  }
});

test('the number plates of the cars belong to nobody: they have an O or an I, which real ones never had', () => {
  for (const text of PLATES) assert.match(text, /^\d{1,4} [A-Z]*[OI][A-Z]* \d\d$/);
  assert.equal(PLATES.length, CATALOG.car.looks.length);
  for (const [i] of PLATES.entries()) for (const side of ['front', 'rear']) assert.ok(carUV(side + i, 0.5, 0.5).every((v) => v > 0 && v < 1));
});

test('a car on a slope has its four wheels on the ground: it leans to its side as well as along itself', () => {
  const lean = 5, tilt = -3, rad = Math.PI / 180, [{ pos }] = [...furnish([{ classname: 'env_prop', kind: 'car', look: 'golf rouge', origin: '100 200 50', angles: `${lean} 0 ${tilt}` }], () => [0, 0], 2)].filter(Boolean);
  // what touches the ground, on the left (+y) and on the right, against the plane that the slope makes
  for (const side of [-1, 1]) for (const [from, to] of [[20, 80], [-80, -20]]) {
    let least = Infinity;
    for (let i = 0; i < pos.length; i += 3) { const x = pos[i] - 100, y = -pos[i + 2] - 200; if (y * side > 20 && x > from && x < to) least = Math.min(least, pos[i + 1] - 50 - x * Math.tan(tilt * rad) - y * Math.tan(lean * rad)); }
    assert.ok(Math.abs(least) < 1, `side ${side}, from ${from}: ${least.toFixed(1)} above the slope`);
  }
});

test('neither rust nor tape hangs in the air across the opening of a wheel', () => {
  const inTile = (name) => { const [a, b] = [carUV(name, 0, 0), carUV(name, 1, 1)]; return (u, v) => u > a[0] - 1e-6 && u < b[0] + 1e-6 && v > a[1] - 1e-6 && v < b[1] + 1e-6; };
  const kinds = ['rust', 'tape'].map(inTile);
  for (const look of CATALOG.car.looks) for (const coarse of [0, 2]) {
    const [{ pos, uv }] = drawObject('car', look, 1, coarse), { wheels, R } = MODELS[look.split(' ')[0]];
    for (let i = 0; i < uv.length / 2; i++) {
      if (!kinds.some((inside) => inside(uv[i * 2], uv[i * 2 + 1]))) continue;
      for (const x of wheels) assert.ok(Math.hypot(pos[i * 3] - x, pos[i * 3 + 1] - R) > R + 1.2 || pos[i * 3 + 1] < R && Math.abs(pos[i * 3] - x) > R + 1.2, `${look}, ${coarse}: at ${[...pos.subarray(i * 3, i * 3 + 3)].map(Math.round)}`);
    }
  }
});

test('the paint of a car never shows through a lamp, a window, the red A or the black strip under the 206', () => {
  const ray = ([a, b, c], from, to) => { // how far along `to` it meets the triangle
    const e = less(b, a), f = less(c, a), h = cross(to, f), det = dot(e, h);
    if (Math.abs(det) < 1e-9) return Infinity;
    const s = less(from, a), u = dot(s, h) / det, q = cross(s, e), v = dot(to, q) / det;
    return u < 0 || v < 0 || u + v > 1 ? Infinity : dot(f, q) / det;
  };
  const within = (name) => { const [[a, b], [c, d]] = [carUV(name, 0, 0), carUV(name, 1, 1)]; return ([u, v]) => u >= Math.min(a, c) - 1e-6 && u <= Math.max(a, c) + 1e-6 && v >= Math.min(b, d) - 1e-6 && v <= Math.max(b, d) + 1e-6; };
  for (const look of CATALOG.car.looks) for (const coarse of [0, 1, 2, 3]) {
    const model = MODELS[look.split(' ')[0]], [{ pos, uv, idx }] = drawObject('car', look, 1, coarse);
    const faces = Array.from({ length: idx.length / 3 }, (_, i) => { const k = [0, 1, 2].map((q) => idx[i * 3 + q]); return { at: k.map((q) => [pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]]), uv: [0, 1].map((c) => k.reduce((sum, q) => sum + uv[q * 2 + c] / 3, 0)) }; });
    const paint = [CARS[look].paint, ...Object.values(CARS[look].other ?? {}).flat().filter((one) => one in PAINTS)].flatMap((one) => faces.filter((f) => within(one)(f.uv)));
    for (const f of paint) f.box = [0, 1, 2].map((k) => [Math.min(...f.at.map((p) => p[k])) - 3, Math.max(...f.at.map((p) => p[k])) + 3]); // the rays are 3 inches long
    for (const name of [model.rear[0], 'hatch', 'door', 'rearSide', ...(CARS[look].novice ? ['novice'] : []), ...(model.lamp.box ?? model.lamp.cat ?? []).slice(0, 1)]) {
      const lying = faces.filter((f) => within(name)(f.uv));
      assert.ok(lying.length, `${look} has no ${name}`);
      for (const { at: [a, b, c] } of lying) {
        const close = paint.filter((f) => f.box.every(([lo, hi], k) => Math.max(a[k], b[k], c[k]) >= lo && Math.min(a[k], b[k], c[k]) <= hi));
        const n = cross(less(b, a), less(c, a)), l = Math.hypot(...n);
        for (const [u, v] of [[0.33, 0.33], [0.05, 0.05], [0.9, 0.05], [0.05, 0.9], [0.48, 0.48], [0.48, 0.04], [0.04, 0.48]]) {
          const from = a.map((x, k) => x + (b[k] - x) * u + (c[k] - x) * v), over = close.find((f) => { const d = ray(f.at, from, n.map((x) => x / l)); return d > 0.001 && d < 3; });
          assert.ok(!over, `${look}, ${coarse}: paint over ${name} at ${from.map((x) => x.toFixed(1))}`);
        }
      }
    }
    if (look.startsWith('206')) for (let y = -24; y <= 24; y += 4) {
      const [first] = faces.map((f) => [ray(f.at, [-120, 11, y + 0.1], [1, 0, 0]), f]).filter(([d]) => d > 0 && d < 120).sort((p, q) => p[0] - q[0]);
      assert.ok(within(model.plastic)(first[1].uv), `${look}, ${coarse}: no black strip at ${y}`);
    }
  }
});

test('most cars carry the red A of young drivers, at the rear on the left as the law wants, even from afar', () => {
  const [a, b] = [carUV('novice', 0, 0), carUV('novice', 1, 1)], [u0, u1] = [a[0], b[0]].sort((p, q) => p - q), [v0, v1] = [a[1], b[1]].sort((p, q) => p - q);
  const learners = CATALOG.car.looks.filter((look) => CARS[look].novice);
  assert.ok(learners.length >= 8 && learners.length < CATALOG.car.looks.length, `${learners.length} cars with an A`);
  for (const look of CATALOG.car.looks) for (const coarse of [0, 1, 2, 3]) {
    const [{ pos, uv }] = drawObject('car', look, 1, coarse), disc = [];
    for (let k = 0; k < uv.length / 2; k++) if (uv[k * 2] > u0 && uv[k * 2] < u1 && uv[k * 2 + 1] > v0 && uv[k * 2 + 1] < v1) disc.push([pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]]);
    assert.equal(disc.length > 0, learners.includes(look), `${look}, ${coarse}: the A`);
    for (const [x, y, z] of disc) assert.ok(x < -40 && y > 20 && y < 60 && z < -5, `${look}, ${coarse}: the A at ${[x, y, z].map((n) => n.toFixed(1))}`);
    if (disc.length) for (const k of [1, 2]) { const size = Math.max(...disc.map((p) => p[k])) - Math.min(...disc.map((p) => p[k])); assert.ok(size > 3.5 && size < 6.5, `${look}, ${coarse}: an A ${size.toFixed(1)} inches wide`); }
  }
});

test('the paint of the cars is dulled by the years: none shines like a new one', () => {
  for (const [name, [, rough, metal]] of Object.entries(PAINTS)) assert.ok(rough >= 0.6 && metal <= 0.2, `${name}: ${rough}, ${metal}`);
  assert.ok(PANE >= ROUGH[1], 'a pane that reads the sharp panorama shows its pixels, as stair steps along the trees it reflects');
});
