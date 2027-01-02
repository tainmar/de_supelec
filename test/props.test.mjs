// What hangs on the walls of the school, and what grows outside.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';
import { FACE_INTS, FACE_FLOATS } from '../shared/mapdata.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const { hangProps } = await import('../client/render/props.js');
const { grow, KINDS } = await import('../client/render/trees.js');
const { CATALOG, furnish } = await import('../client/objects/index.js');

test('posters, extinguishers and switches hang in rooms, not out in the open air', () => {
  const { map, world } = openMap('campus'), hung = [], put = (fi, at) => hung.push(at), free = (a, b) => world.traceLine(a, b).fraction === 1;
  hangProps(map, { picture: put, box: put, disc: put, clear: free, taken: [], colors: {} });
  const outside = hung.filter(([x, y, z]) => free([x, y, z + 1], [x, y, z + 500]));
  assert.ok(hung.length > 1000, `${hung.length}`);
  // the signs over the doors that lead out are not in a room
  assert.ok(outside.length < hung.length / 100, `${outside.length} of ${hung.length}, as at ${outside[0]?.map(Math.round)}`);
});

// Two rows of posters of the BDE, behind the lists and the door of its office: nobody sees them. They come from salles.map, which the map of the match shares.
const UNDER_THE_LISTS = ['-1168 414.83 237', '-1168 385.05 237'];
// All over each of them: something solid behind, nothing solid in front, no door nor its casing, no pane, and never one over another.
// A garland of pennants may cross a flyer. Curtains, bars and balloons are made for panes, or tied to a railing.
test('the boards, the flyers and the extinguishers hang on a wall, and never over a door, in a corner or in the air', () => {
  for (const [id, many] of [['campus', 30], ['metz', 30], ['rennes', 15]]) {
    const { map, world } = openMap(id), { faceInts: I, faceFloats: F, verts } = map, bad = [], hung = [], openings = [];
    for (let f = 0; f < I.length / FACE_INTS; f++) {
      if (!/door|dr1b|firedr|glass|vitre|panes|_win/.test(map.textures[I[f * FACE_INTS + 2]].name) || Math.abs(F[f * FACE_FLOATS + 2]) > 0.1) continue;
      openings.push({ pane: /glass|vitre|panes|_win/.test(map.textures[I[f * FACE_INTS + 2]].name), n: F.subarray(f * FACE_FLOATS, f * FACE_FLOATS + 3), pts: Array.from({ length: I[f * FACE_INTS + 1] }, (_, k) => [...verts.subarray((I[f * FACE_INTS] + k) * 3, (I[f * FACE_INTS] + k) * 3 + 3)]) });
    }
    for (const e of map.entities) {
      if (e.classname !== 'env_prop' || !['notices', 'posters', 'flyers', 'foam', 'fireset', 'trophies', 'pennants'].includes(e.kind)) continue;
      const [x, y] = e.origin.split(' ').map(Number), a = (Number(e.angles?.split(' ')[1] ?? 0) + 90) * Math.PI / 180, into = [Math.cos(a), Math.sin(a)], along = [into[1], -into[0]];
      const flat = ([px, py]) => [(px - x) * along[0] + (py - y) * along[1], (px - x) * into[0] + (py - y) * into[1]];
      let [l, r, b, t] = [Infinity, -Infinity, Infinity, -Infinity];
      const places = []; // of every corner; and all over a board
      for (const { pos } of [...furnish([e], () => [0, 0], false)].filter(Boolean)) for (let i = 0; i < pos.length; i += 3) {
        const [s] = flat([pos[i], -pos[i + 2]]), h = pos[i + 1];
        l = Math.min(l, s); r = Math.max(r, s); b = Math.min(b, h); t = Math.max(t, h);
        places.push([s, h]);
      }
      const at = (s, h, d) => [x + along[0] * s + into[0] * d, y + along[1] * s + into[1] * d, h], steps = (from, to) => { const n = Math.ceil((to - from - 2) / 8); return Array.from({ length: n + 1 }, (_, i) => from + 1 + (to - from - 2) * i / n); };
      const wrong = new Set();
      if (e.kind === 'notices') for (const s of steps(l, r)) for (const h of steps(b, t)) places.push([s, h]);
      for (const [s, h] of places) {
        const front = world.traceLine(at(s, h, -3), at(s, h, -1.5)), back = world.traceLine(at(s, h, -1.5), at(s, h, 6));
        if (front.startsolid || front.fraction < 1) wrong.add('in a wall'); else if (back.fraction === 1) wrong.add('nothing behind');
      }
      for (const { n, pts, pane } of openings) { // a pane in front of a board is that of its showcase
        if (Math.abs(n[0] * into[0] + n[1] * into[1]) < 0.9) continue;
        const p = pts.map(flat), s = p.map((q) => q[0]), d = p.map((q) => q[1]), h = pts.map((q) => q[2]);
        const out = pane ? 0 : 3.5;
        if (Math.min(...d) < 10 && Math.max(...d) > (pane ? -1 : -6) && Math.min(...s) - out < r && Math.max(...s) + out > l && Math.min(...h) < t && Math.max(...h) + out > b) wrong.add('over a door or a pane');
      }
      for (const o of hung) if (o.kind !== 'pennants' && e.kind !== 'pennants' && o.into.every((v, i) => Math.abs(v - into[i]) < 0.1)) {
        const [s, d] = flat([o.x, o.y]);
        if (Math.abs(d) < 6 && s + o.l < r - 1 && s + o.r > l + 1 && o.b < t - 1 && o.t > b + 1) wrong.add(`over the ${o.kind} at ${o.origin}`);
      }
      hung.push({ kind: e.kind, origin: e.origin, x, y, into, l, r, b, t });
      if (UNDER_THE_LISTS.includes(e.origin)) { assert.ok(wrong.size, `${e.origin} hangs well now: take it off the list`); continue; }
      if (wrong.size) bad.push(`${e.kind} ${e.look ?? ''} at ${e.origin}: ${[...wrong].join(', ')}`);
    }
    assert.ok(hung.length > many, `${id}: ${hung.length}`);
    assert.deepEqual(bad, [], id);
  }
});

test('an exit sign is lit only where one gets out, and the two entrances have theirs', () => {
  const { map, world } = openMap('campus'), signs = [], free = (a, b) => world.traceLine(a, b).fraction === 1;
  hangProps(map, { picture: (fi, at, w, h, axes, uv, lit) => lit && signs.push([at, axes[2]]), box: () => {}, disc: () => {}, clear: free, taken: [], colors: {} });
  const ahead = ([[x, y, z], n], far) => [x - n[0] * far, y - n[1] * far, z - 60];
  for (const sign of signs) {
    assert.ok(free(ahead(sign, -40), ahead(sign, 300)), `nobody gets through under the sign at ${sign[0].map(Math.round)}`);
    assert.ok([60, 180, 300].some((d) => { const p = ahead(sign, d); return free(p, [p[0], p[1], p[2] + 600]); }), `the sign at ${sign[0].map(Math.round)} does not lead out`);
  }
  for (const [name, x, y] of [['north', 1184, 3956], ['south', 51, -1768]]) assert.ok(signs.some(([at]) => Math.hypot(at[0] - x, at[1] - y) < 20), name);
});

test('the trunks go into the ground: on a slope, nobody sees under them', () => {
  for (const kind of Object.keys(KINDS)) for (const thin of [1, 6]) {
    const [, wood] = grow(kind, KINDS[kind], 0, thin), { position } = wood.attributes;
    let foot = Infinity;
    for (let i = 0; i < position.count; i++) foot = Math.min(foot, position.getY(i));
    assert.ok(foot < -0.05, `${kind}: ${foot}`);
  }
});

test('a tree a hundred metres away takes less than half the triangles, and has the same shape', () => {
  const triangles = (parts) => parts.reduce((n, g) => n + g.index.count / 3, 0);
  for (const kind of Object.keys(KINDS)) for (let v = 0; v < KINDS[kind].variants; v++) {
    const [near, far] = [6, 18].map((thin) => grow(kind, KINDS[kind], v, thin));
    assert.ok(triangles(far) < triangles(near) * 0.5, `${kind}: ${triangles(far)} of ${triangles(near)}`);
    // the end of each limb is where it was: nothing moves when one version takes the place of the other
    const ends = ([, wood]) => { const { array } = wood.attributes.position, y = array.filter((_, i) => i % 3 === 1); return [Math.min(...y), Math.max(...y)]; };
    ends(near).forEach((y, i) => assert.ok(Math.abs(y - ends(far)[i]) < 0.02, `${kind} ${v}: ${ends(near)} then ${ends(far)}`));
    const size = ([leaves]) => { leaves.computeBoundingBox(); return leaves.boundingBox.getSize(leaves.boundingBox.min.clone()).toArray(); };
    size(near).forEach((s, i) => assert.ok(Math.abs(size(far)[i] / s - 1) < 0.2, `${kind} ${v}: ${size(near)} then ${size(far)}`));
  }
});
