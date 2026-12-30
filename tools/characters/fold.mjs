// The bodies, folded to travel light (client/render/folded.js says how, and unfolds them):
//   node tools/characters/fold.mjs        (after lighter.mjs; those that are folded already stay as they are)
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { unfold, unfoldClips } from '../../client/render/folded.js';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/assets/models/players');
const FINE = 16383; // steps over the largest side of the body: a tenth of a millimetre
const Types = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array };

const buffer = (file) => { const b = fs.readFileSync(file); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
export const read = (file) => unfold(buffer(file)), readClips = (file) => unfoldClips(buffer(file));

// The parts of a .glb: its text, and what its lists hold.
export function parts(glb) {
  const long = new DataView(glb).getUint32(12, true), json = JSON.parse(Buffer.from(glb, 20, long)), { accessors, bufferViews, meshes, extras } = json, [part] = meshes[0].primitives;
  const bytes = (v) => glb.slice(28 + long + (v.byteOffset ?? 0), 28 + long + (v.byteOffset ?? 0) + v.byteLength);
  const list = (i, items) => {
    const a = accessors[i], v = bufferViews[a.bufferView], all = new Types[a.componentType](bytes(v)), stride = v.byteStride ? v.byteStride / all.BYTES_PER_ELEMENT : items;
    return { all, stride, count: a.count, get: (n, k = 0) => all[n * stride + k] };
  };
  const { POSITION, NORMAL, TEXCOORD_0 } = part.attributes;
  return {
    json, part, bytes: (i) => bytes(bufferViews[i]), position: list(POSITION, 3), normal: list(NORMAL, 3), uv: list(TEXCOORD_0, 2), corners: list(part.indices, 1).all.subarray(0, accessors[part.indices].count),
    lighter: extras?.lighter ? { ...extras.lighter, list: new Uint16Array(bytes(bufferViews[extras.lighter.view])) } : null,
  };
}

// The same triangles, each one beside those it touches: neighbours look alike.
function inOrder(corners, count) {
  const around = Array.from({ length: count }, () => []), done = new Uint8Array(corners.length / 3), out = [];
  corners.forEach((v, i) => around[v].push(i / 3 | 0));
  for (let first = 0; first < done.length; first++) {
    if (done[first]) continue;
    done[first] = 1;
    for (const left = [first]; left.length;) {
      const t = left.pop();
      for (let k = 0; k < 3; k++) { const v = corners[t * 3 + k]; out.push(v); for (const o of around[v]) if (!done[o]) { done[o] = 1; left.push(o); } }
    }
  }
  return out;
}

function numbers(list) {
  const b = Buffer.alloc(list.length * 2);
  list.forEach((x, i) => { const y = (x << 1 ^ x >> 15) & 65535; b[i] = y & 255; b[list.length + i] = y >> 8; });
  return b;
}
const steps = (list) => list.map((x, i) => (x - (i ? list[i - 1] : 0)) << 16 >> 16);

function glbOf(json, data) {
  const chunk = (type, d, fill) => { const more = Buffer.alloc((4 - d.length % 4) % 4, fill), head = Buffer.alloc(8); head.writeUInt32LE(d.length + more.length); head.write(type, 4, 'latin1'); return Buffer.concat([head, d, more]); };
  const body = Buffer.concat([chunk('JSON', Buffer.from(JSON.stringify(json)), ' '), chunk('BIN\0', data, 0)]), head = Buffer.alloc(12);
  head.write('glTF', 'latin1'); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([head, body]);
}

// The clips of three.js, beside the bare skeleton of this .glb. Their keys are on pictures: rate of them in a second.
export function foldClips(glb, clips, rate) {
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12))), bones = [], gaps = [], turns = [[], [], [], []], places = [];
  const list = clips.map(({ name, duration, tracks }) => {
    const frames = Math.round(duration * rate(name));
    return [name, duration, frames, tracks.map(({ name: track, times, values }) => {
      const [bone, what] = track.split('.'), place = what === 'position', on = Array.from(times, (t) => Math.round(t * frames / duration));
      if (on.some((n, i) => Math.abs(n * duration / frames - times[i]) > 1e-4)) throw new Error(`${name}, ${track}: a key between two pictures`);
      gaps.push(...steps(on));
      if (place) places.push(Buffer.from(Float32Array.from(values).buffer));
      else for (let k = 0; k < 4; k++) turns[k].push(...steps(on.map((_, i) => Math.round(Math.max(-1, Math.min(1, values[i * 4 + k])) * 32767))));
      if (!bones.includes(bone)) bones.push(bone);
      return [bones.indexOf(bone), on.length, +place];
    })];
  });
  delete json.buffers; delete json.bufferViews; delete json.accessors; delete json.animations;
  json.extras = { clips: { bones, clips: list } };
  return glbOf(json, Buffer.concat([numbers(gaps), ...turns.map(numbers), ...places]));
}

// Whether what two bodies share is worth writing once depends on the body: the smaller one is kept.
export const fold = (glb) => [true, false].map((once) => foldOne(glb, once)).sort((a, b) => gzipSync(a).length - gzipSync(b).length)[0];

function foldOne(glb, once) {
  const { json, part, bytes, position, normal, uv, corners, lighter } = parts(glb), n = position.count, { accessors, bufferViews } = json;
  // corners get their number in the order in which the triangles meet them; those that no triangle has come last
  // the triangles that the first lighter body has too, its head above all, come first: they are only written once
  const key = (l, i) => (l[i] * n + l[i + 1]) * n + l[i + 2], each3 = (l) => Array.from({ length: l.length / 3 }, (_, t) => t * 3);
  const near = lighter ? lighter.list.subarray(0, lighter.levels[0][1]) : [], whole = new Set(each3(corners).map((i) => key(corners, i))), both = new Set(each3(near).map((i) => key(near, i)).filter((k) => once && whole.has(k)));
  const only = (l, wanted) => { const met = new Set(); return each3(l).filter((i) => { const k = key(l, i), first = both.has(k) && !met.has(k); met.add(k); return first === wanted; }).flatMap((i) => [l[i], l[i + 1], l[i + 2]]); }; // some are there twice
  const triangles = [...inOrder(only(corners, true), n), ...inOrder(only(corners, false), n)], shared = both.size * 3, number = new Int32Array(n).fill(-1), old = [];
  for (const v of [...triangles, ...Array(n).keys()]) if (number[v] < 0) { number[v] = old.length; old.push(v); }
  const out = [];
  let next = 0;
  out.push(numbers(triangles.map((v) => { const back = next - number[v]; if (!back) next++; return back; })));
  if (lighter) out.push(numbers(steps(lighter.levels.flatMap(([start, count], i) => inOrder(i ? lighter.list.subarray(start, start + count) : only(near, false), n).map((v) => number[v])))));
  const box = [0, 1, 2].map((k) => { let low = Infinity, high = -Infinity; for (let i = 0; i < n; i++) { low = Math.min(low, position.get(i, k)); high = Math.max(high, position.get(i, k)); } return [low, high]; });
  const step = Math.max(...box.map(([a, b]) => b - a)) / FINE, low = box.map(([a]) => a);
  const each = (items, get) => { for (let k = 0; k < items; k++) out.push(numbers(steps(old.map((v) => get(v, k))))); };
  each(3, (v, k) => Math.round((position.get(v, k) - low[k]) / step));
  each(3, normal.get);
  each(2, uv.get);
  // which bone holds each corner, and how much: in the new order too. The rest is copied
  const { JOINTS_0, WEIGHTS_0 } = part.attributes, moved = new Map([JOINTS_0, WEIGHTS_0].map((i) => [accessors[i].bufferView, 4]));
  const known = new Set([part.indices, ...['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => part.attributes[k])].map((i) => accessors[i].bufferView));
  if (lighter) known.add(lighter.view);
  const plain = [...bufferViews.keys()].filter((i) => !known.has(i));
  for (const i of plain) { const b = Buffer.from(bytes(i)); out.push(moved.has(i) ? Buffer.concat(old.map((v) => b.subarray(v * 4, v * 4 + 4))) : b); }
  for (const a of ['POSITION', 'NORMAL', 'TEXCOORD_0']) bufferViews[accessors[part.attributes[a]].bufferView].byteStride ??= a === 'POSITION' ? 12 : 4;
  json.extras = { ...json.extras, folded: { low, step, plain, shared } };
  return glbOf(json, Buffer.concat(out));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const name of fs.readdirSync(DIR).filter((f) => f.endsWith('.glb') && !/^(moves|gestures)/.test(f)).sort()) {
    const file = path.join(DIR, name), before = fs.readFileSync(file), text = JSON.parse(before.subarray(20, 20 + before.readUInt32LE(12)));
    if (text.extras?.folded) continue;
    const after = fold(read(file));
    fs.writeFileSync(file, after);
    console.log(name, ...[before, after].map((b) => gzipSync(b).length >> 10), 'KB once compressed');
  }
}
