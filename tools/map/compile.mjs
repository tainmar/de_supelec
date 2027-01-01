// Builds the game's map from the sources:  node tools/map/compile.mjs [--fast]
//   maps/src/*.map (one file per zone) + maps/textures.json -> maps/*.dsm, one per map of shared/maps.js
// The light of the campus goes to maps/campus.light: the browser only asks for it when there is none by Blender (npm run light).
// Name maps to build only those; --fast skips the bounced light; --light=kept takes the light of the last build, when only
// furniture and invisible walls (clip) have moved: they do not count in it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packMap, parseMap, FACE_INTS, FACE_FLOATS, FACE_LIGHT, BRUSH_INTS } from '../../shared/mapdata.js';
import { MAPS } from '../../shared/maps.js';
import { readMap } from './mapfile.mjs';
import { bounds } from './geom.mjs';
import { CLIP, toSolid, bevels, visibleFaces, mergeFaces, fixJunctions } from './brushes.mjs';
import { bake } from './light.mjs';
import { settle, spread } from './settle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const LUXEL = 16; // game units per lightmap sample, unless textures.json says otherwise (coarser outdoors)

export function build(sources, textures, { drop } = {}) {
  const world = { keys: { classname: 'worldspawn', message: 'de_supelec' }, solids: [] };
  const list = [world];
  for (const { file, text } of sources) for (const e of readMap(text, file)) {
    if (drop?.classes.includes(e.keys.classname) && drop.zones.includes(file.replace('.map', ''))) continue;
    if (drop?.groups.includes(e.keys._tb_name)) continue;
    const solids = e.brushes.map((b) => toSolid(b, file));
    if (e.keys.classname === 'func_detail') for (const s of solids) { s.detail = true; s.ghost = e.keys.solid === '0'; }
    if (['worldspawn', 'func_group', 'func_detail'].includes(e.keys.classname)) world.solids.push(...solids);
    else list.push({ keys: e.keys, solids });
  }
  const planes = [], brushes = [], brushBounds = [], verts = [], faceInts = [], faceFloats = [], models = [], names = [], entities = [];
  const loose = [], before = [];
  for (const e of list) {
    const keys = { ...e.keys };
    if (keys.classname === 'env_prop') { before.push({ ...keys }); loose.push(settle(keys)); }
    entities.push(keys);
    if (!e.solids.length) continue;
    if (e !== world) keys.model = `*${models.length}`;
    const m = { ...bounds(e.solids.flatMap((s) => [s.mins, s.maxs])), firstbrush: brushes.length / BRUSH_INTS, numbrushes: e.solids.filter((s) => !s.ghost).length, firstface: faceInts.length / FACE_INTS, numfaces: 0 };
    for (const s of e.solids) {
      if (s.ghost) continue; // drawn only
      const all = [...s.sides, ...bevels(s)];
      brushes.push(planes.length / 4, all.length, s.sides.length, s.contents);
      brushBounds.push(...s.mins, ...s.maxs);
      for (const { n, d } of all) planes.push(...n, d);
    }
    for (const f of fixJunctions(mergeFaces(visibleFaces(e.solids)))) {
      let ti = names.indexOf(f.tex);
      if (ti < 0) { if (!textures[f.tex]) throw new Error(`texture inconnue : ${f.tex} (à ajouter dans maps/textures.json)`); ti = names.push(f.tex) - 1; }
      // lightmap grid aligned on the world, so neighbouring faces share their samples
      const k = f.n.map(Math.abs), ax = k.indexOf(Math.max(...k)), [ua, va] = [[1, 2], [0, 2], [0, 1]][ax];
      const { mins, maxs } = bounds(f.w), luxel = textures[f.tex].luxel || LUXEL;
      const u0 = Math.floor(mins[ua] / luxel + 1e-3), v0 = Math.floor(mins[va] / luxel + 1e-3);
      const w = Math.ceil(maxs[ua] / luxel - 1e-3) - u0 + 1, h = Math.ceil(maxs[va] / luxel - 1e-3) - v0 + 1;
      const U = [0, 0, 0, -u0], V = [0, 0, 0, -v0];
      U[ua] = V[va] = 1 / luxel;
      faceInts.push(verts.length / 3, f.w.length, ti, f.tex.toLowerCase() === 'sky' ? -1 : 0, w, h);
      faceFloats.push(...f.n, ...f.s, ...f.t, ...U, ...V);
      verts.push(...f.w.flat());
      m.numfaces++;
    }
    models.push(m);
  }
  spread(loose, before);
  let ofs = 0;
  for (let i = 0; i < faceInts.length; i += FACE_INTS) if (faceInts[i + 3] === 0) { faceInts[i + 3] = ofs; ofs += faceInts[i + 4] * faceInts[i + 5] * 3; }
  const map = {
    entities, models, textures: names.map((name) => ({ name, width: textures[name].size[0], height: textures[name].size[1] })),
    planes: Float32Array.from(planes), brushes: Int32Array.from(brushes), brushBounds: Float32Array.from(brushBounds),
    verts: Float32Array.from(verts), faceInts: Int32Array.from(faceInts), faceFloats: Float32Array.from(faceFloats),
    lighting: new Uint8Array(ofs).fill(255),
  };
  return map;
}

// What stops the light: every block but those that only stop players (clip).
function opaque({ brushes: B, planes }) {
  const out = [];
  for (let i = 0; i < B.length; i += BRUSH_INTS) if (B[i + 3] !== CLIP) out.push(B[i + 2], B[i + 3], ...planes.subarray(B[i] * 4, (B[i] + B[i + 1]) * 4));
  return out;
}
// The light of the map as it was, if nothing that counts in it has moved.
export function keepLight(map, was, apart) {
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]), lights = ({ entities }) => entities.filter((e) => /^light|^env_tree/.test(e.classname));
  for (const [k, of] of [...['verts', 'faceInts', 'faceFloats'].map((k) => [k, (m) => m[k]]), ['blocks', opaque]]) if (!same(of(map), of(was))) throw new Error(`the map itself has changed (${k}): its light has to be computed again`);
  if (JSON.stringify([map.textures, lights(map)]) !== JSON.stringify([was.textures, lights(was)])) throw new Error('its lamps, its trees or its textures have changed: its light has to be computed again');
  map.lighting = apart ? new Uint8Array(apart) : was.lighting;
}

// What is known of the light of each face without its samples.
export function faceLight({ faceInts: I, lighting }) {
  return Uint8Array.from({ length: I.length / FACE_INTS }, (_, f) => {
    const [from, w, h] = I.subarray(f * FACE_INTS + 3, f * FACE_INTS + 6);
    if (from < 0) return 0;
    let red = 0, blue = 0, most = 0;
    for (let k = from; k < from + w * h * 3; k += 3) { red += lighting[k]; blue += lighting[k + 2]; most = Math.max(most, lighting[k], lighting[k + 1], lighting[k + 2]); }
    return (blue > red * 1.06 ? FACE_LIGHT.SKY : 0) | (most <= 16 ? FACE_LIGHT.NONE : 0);
  });
}

// A face of the world that hesitates between lit by the sky and not, and has hardly changed, keeps the light it had: the
// light computed by npm run light is arranged on that answer (fine-layout.js), and a tree far away would turn it over.
export function holdLight(map, was, lighting = was.lighting) {
  const [now, before] = [faceLight(map), was.faceLight], N = FACE_INTS, { firstface, numfaces } = map.models[0], points = (m, f) => m.verts.subarray(m.faceInts[f * N] * 3, (m.faceInts[f * N] + m.faceInts[f * N + 1]) * 3).join();
  const warmth = (I, light, f) => { const [from, w, h] = I.subarray(f * N + 3, f * N + 6); let red = 0, blue = 0; for (let k = from; k < from + w * h * 3; k += 3) { red += light[k]; blue += light[k + 2]; } return blue / red; };
  let held = 0;
  for (let f = firstface; f < Math.min(firstface + numfaces, before.length); f++) {
    if (now[f] === before[f] || points(map, f) !== points(was, f)) continue;
    const [from, w, h] = map.faceInts.subarray(f * N + 3, f * N + 6), [old, ow, oh] = was.faceInts.subarray(f * N + 3, f * N + 6);
    if (from < 0 || old < 0 || w !== ow || h !== oh || !(Math.abs(warmth(map.faceInts, map.lighting, f) - warmth(was.faceInts, lighting, f)) < 0.015)) continue;
    map.lighting.set(lighting.subarray(old, old + w * h * 3), from);
    held++;
  }
  return held;
}

// The zones of one map, or all of them, in the order of shared/maps.js: where two brushes share a surface, the first draws it.
export function readSources(id = null, dir = path.join(ROOT, 'maps', 'src')) {
  const files = id ? MAPS[id].zones.map((z) => `${z}.map`) : fs.readdirSync(dir).filter((f) => f.endsWith('.map')).sort();
  return files.map((f) => ({ file: f, text: fs.readFileSync(path.join(dir, f), 'utf8') }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = Date.now(), s = () => `${((Date.now() - t0) / 1000).toFixed(1)} s`;
  const textures = JSON.parse(fs.readFileSync(path.join(ROOT, 'maps', 'textures.json'), 'utf8'));
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  for (const [id, def] of Object.entries(MAPS)) {
    if (only.length && !only.includes(id)) continue;
    const map = build(readSources(id), textures, def);
    console.log(`${id} : ${map.brushes.length / BRUSH_INTS} brosses, ${map.faceInts.length / FACE_INTS} faces, ${map.lighting.length / 3} luxels (${s()})`);
    const file = path.join(ROOT, 'maps', def.file);
    if (process.argv.includes('--light=kept')) keepLight(map, parseMap(fs.readFileSync(`${file}.dsm`)), def.stroll && fs.readFileSync(`${file}.light`));
    else {
      await bake(map, textures, process.argv.includes('--fast') ? { bounces: 0 } : {});
      if (fs.existsSync(`${file}.dsm`)) console.log(`${holdLight(map, parseMap(fs.readFileSync(`${file}.dsm`)), def.stroll ? fs.readFileSync(`${file}.light`) : undefined)} faces keep the light they had`);
    }
    const { entities, textures: tex, models, ...arrays } = map;
    arrays.faceLight = faceLight(map);
    if (def.stroll) { fs.writeFileSync(`${file}.light`, map.lighting); delete arrays.lighting; }
    const out = packMap({ entities, textures: tex, models }, arrays);
    fs.writeFileSync(`${file}.dsm`, out);
    console.log(`maps/${def.file}.dsm : ${(out.length / 1e6).toFixed(1)} Mo (${s()})`);
  }
}
