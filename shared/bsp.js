// GoldSrc (Half-Life 1 / Counter-Strike 1.6) BSP version 30 parser.
// Runs unchanged in Node (server) and in the browser (client).

export const LUMP = {
  ENTITIES: 0, PLANES: 1, TEXTURES: 2, VERTICES: 3, VISIBILITY: 4, NODES: 5,
  TEXINFO: 6, FACES: 7, LIGHTING: 8, CLIPNODES: 9, LEAVES: 10, MARKSURFACES: 11,
  EDGES: 12, SURFEDGES: 13, MODELS: 14,
};

export const CONTENTS = {
  EMPTY: -1, SOLID: -2, WATER: -3, SLIME: -4, LAVA: -5, SKY: -6,
  ORIGIN: -7, CLIP: -8, LADDER: -16,
};

function readLumps(dv, size) {
  const lumps = [];
  for (let i = 0; i < 15; i++) {
    const ofs = dv.getInt32(4 + i * 8, true);
    const len = dv.getInt32(8 + i * 8, true);
    if (ofs < 0 || len < 0 || ofs + len > size) throw new Error(`BSP: corrupt lump ${i}`);
    lumps.push({ ofs, len });
  }
  return lumps;
}

function cstr(u8, start, maxLen) {
  let s = '';
  for (let i = 0; i < maxLen; i++) {
    const c = u8[start + i];
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
}

// Entity lump: a sequence of { "key" "value" ... } blocks.
export function parseEntities(text) {
  const ents = [];
  let i = 0;
  const n = text.length;
  let cur = null;
  let pendingKey = null;
  while (i < n) {
    const c = text[i];
    if (c === '{') { cur = {}; pendingKey = null; i++; continue; }
    if (c === '}') { if (cur) ents.push(cur); cur = null; i++; continue; }
    if (c === '"') {
      const end = text.indexOf('"', i + 1);
      if (end < 0) break;
      const tok = text.slice(i + 1, end);
      i = end + 1;
      if (!cur) continue;
      if (pendingKey === null) pendingKey = tok;
      else {
        // First occurrence wins for duplicated keys except classname (always identical anyway).
        if (!(pendingKey in cur)) cur[pendingKey] = tok;
        pendingKey = null;
      }
      continue;
    }
    i++;
  }
  return ents;
}

export function parseBSP(input) {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const version = dv.getInt32(0, true);
  if (version !== 30) throw new Error(`BSP: unsupported version ${version} (expected 30)`);
  const L = readLumps(dv, u8.byteLength);

  // Planes (20 bytes): normal[3], dist, type
  const nPlanes = (L[LUMP.PLANES].len / 20) | 0;
  const planeNormals = new Float64Array(nPlanes * 3);
  const planeDists = new Float64Array(nPlanes);
  const planeTypes = new Int32Array(nPlanes);
  for (let i = 0, p = L[LUMP.PLANES].ofs; i < nPlanes; i++, p += 20) {
    planeNormals[i * 3] = dv.getFloat32(p, true);
    planeNormals[i * 3 + 1] = dv.getFloat32(p + 4, true);
    planeNormals[i * 3 + 2] = dv.getFloat32(p + 8, true);
    planeDists[i] = dv.getFloat32(p + 12, true);
    let type = dv.getInt32(p + 16, true);
    // Only trust the axial shortcut when the normal really is axial.
    if (type < 3 && planeNormals[i * 3 + type] !== 1) type = 3;
    planeTypes[i] = type;
  }

  // Vertices (12 bytes)
  const nVerts = (L[LUMP.VERTICES].len / 12) | 0;
  const vertices = new Float64Array(nVerts * 3);
  for (let i = 0, p = L[LUMP.VERTICES].ofs; i < nVerts * 3; i++, p += 4) vertices[i] = dv.getFloat32(p, true);

  // Edges (4 bytes): uint16 v[2]
  const nEdges = (L[LUMP.EDGES].len / 4) | 0;
  const edges = new Uint16Array(nEdges * 2);
  for (let i = 0, p = L[LUMP.EDGES].ofs; i < nEdges * 2; i++, p += 2) edges[i] = dv.getUint16(p, true);

  // Surfedges (int32)
  const nSurfedges = (L[LUMP.SURFEDGES].len / 4) | 0;
  const surfedges = new Int32Array(nSurfedges);
  for (let i = 0, p = L[LUMP.SURFEDGES].ofs; i < nSurfedges; i++, p += 4) surfedges[i] = dv.getInt32(p, true);

  // Textures (miptex directory)
  const textures = [];
  {
    const base = L[LUMP.TEXTURES].ofs;
    if (L[LUMP.TEXTURES].len >= 4) {
      const count = dv.getInt32(base, true);
      for (let i = 0; i < count; i++) {
        const ofs = dv.getInt32(base + 4 + i * 4, true);
        if (ofs < 0) { textures.push({ name: '', width: 16, height: 16, pixels: null }); continue; }
        const p = base + ofs;
        const name = cstr(u8, p, 16);
        const width = dv.getUint32(p + 16, true);
        const height = dv.getUint32(p + 20, true);
        const off0 = dv.getUint32(p + 24, true);
        let pixels = null;
        if (off0 !== 0) {
          // Embedded texture: mip0 indices, then 3 more mips, then int16 palette size + palette.
          const n0 = width * height;
          const off3 = dv.getUint32(p + 36, true);
          const palOfs = p + off3 + (width >> 3) * (height >> 3) + 2;
          const rgba = new Uint8Array(n0 * 4);
          const transparent = name.startsWith('{');
          for (let k = 0; k < n0; k++) {
            const idx = u8[p + off0 + k];
            rgba[k * 4] = u8[palOfs + idx * 3];
            rgba[k * 4 + 1] = u8[palOfs + idx * 3 + 1];
            rgba[k * 4 + 2] = u8[palOfs + idx * 3 + 2];
            rgba[k * 4 + 3] = transparent && idx === 255 ? 0 : 255;
          }
          pixels = rgba;
        }
        textures.push({ name, width, height, pixels });
      }
    }
  }

  // Texinfo (40 bytes): vecs[2][4], miptex, flags
  const nTexinfo = (L[LUMP.TEXINFO].len / 40) | 0;
  const texinfo = [];
  for (let i = 0, p = L[LUMP.TEXINFO].ofs; i < nTexinfo; i++, p += 40) {
    const v = [];
    for (let k = 0; k < 8; k++) v.push(dv.getFloat32(p + k * 4, true));
    texinfo.push({ s: v.slice(0, 4), t: v.slice(4, 8), miptex: dv.getInt32(p + 32, true), flags: dv.getInt32(p + 36, true) });
  }

  // Faces (20 bytes)
  const nFaces = (L[LUMP.FACES].len / 20) | 0;
  const faces = [];
  for (let i = 0, p = L[LUMP.FACES].ofs; i < nFaces; i++, p += 20) {
    faces.push({
      planenum: dv.getUint16(p, true),
      side: dv.getInt16(p + 2, true),
      firstedge: dv.getInt32(p + 4, true),
      numedges: dv.getInt16(p + 8, true),
      texinfo: dv.getInt16(p + 10, true),
      styles: [u8[p + 12], u8[p + 13], u8[p + 14], u8[p + 15]],
      lightofs: dv.getInt32(p + 16, true),
    });
  }

  // Nodes (24 bytes)
  const nNodes = (L[LUMP.NODES].len / 24) | 0;
  const nodePlane = new Int32Array(nNodes);
  const nodeChildren = new Int32Array(nNodes * 2);
  const nodeMins = new Int16Array(nNodes * 3);
  const nodeMaxs = new Int16Array(nNodes * 3);
  for (let i = 0, p = L[LUMP.NODES].ofs; i < nNodes; i++, p += 24) {
    nodePlane[i] = dv.getInt32(p, true);
    nodeChildren[i * 2] = dv.getInt16(p + 4, true);
    nodeChildren[i * 2 + 1] = dv.getInt16(p + 6, true);
    for (let k = 0; k < 3; k++) {
      nodeMins[i * 3 + k] = dv.getInt16(p + 8 + k * 2, true);
      nodeMaxs[i * 3 + k] = dv.getInt16(p + 14 + k * 2, true);
    }
  }

  // Clipnodes (8 bytes): int32 planenum, int16 children[2]
  const nClip = (L[LUMP.CLIPNODES].len / 8) | 0;
  const clipPlane = new Int32Array(nClip);
  const clipChildren = new Int32Array(nClip * 2);
  for (let i = 0, p = L[LUMP.CLIPNODES].ofs; i < nClip; i++, p += 8) {
    clipPlane[i] = dv.getInt32(p, true);
    clipChildren[i * 2] = dv.getInt16(p + 4, true);
    clipChildren[i * 2 + 1] = dv.getInt16(p + 6, true);
  }

  // Leaves (28 bytes)
  const nLeaves = (L[LUMP.LEAVES].len / 28) | 0;
  const leafContents = new Int32Array(nLeaves);
  for (let i = 0, p = L[LUMP.LEAVES].ofs; i < nLeaves; i++, p += 28) leafContents[i] = dv.getInt32(p, true);

  // Models (64 bytes)
  const nModels = (L[LUMP.MODELS].len / 64) | 0;
  const models = [];
  for (let i = 0, p = L[LUMP.MODELS].ofs; i < nModels; i++, p += 64) {
    const f = (k) => dv.getFloat32(p + k * 4, true);
    models.push({
      mins: [f(0), f(1), f(2)],
      maxs: [f(3), f(4), f(5)],
      origin: [f(6), f(7), f(8)],
      headnode: [dv.getInt32(p + 36, true), dv.getInt32(p + 40, true), dv.getInt32(p + 44, true), dv.getInt32(p + 48, true)],
      visleafs: dv.getInt32(p + 52, true),
      firstface: dv.getInt32(p + 56, true),
      numfaces: dv.getInt32(p + 60, true),
    });
  }

  const lighting = u8.subarray(L[LUMP.LIGHTING].ofs, L[LUMP.LIGHTING].ofs + L[LUMP.LIGHTING].len);

  let entText = '';
  {
    const { ofs, len } = L[LUMP.ENTITIES];
    for (let i = 0; i < len; i++) {
      const c = u8[ofs + i];
      if (c === 0) break;
      entText += String.fromCharCode(c);
    }
  }
  const entities = parseEntities(entText);

  return {
    version,
    planeNormals, planeDists, planeTypes,
    vertices, edges, surfedges,
    textures, texinfo, faces,
    nodePlane, nodeChildren, nodeMins, nodeMaxs,
    clipPlane, clipChildren,
    leafContents,
    models, lighting, entities,
  };
}

// Returns the polygon of a face as a flat array of vertex indices (winding order as stored).
export function faceVertexIndices(bsp, face) {
  const out = new Array(face.numedges);
  for (let i = 0; i < face.numedges; i++) {
    const se = bsp.surfedges[face.firstedge + i];
    out[i] = se >= 0 ? bsp.edges[se * 2] : bsp.edges[-se * 2 + 1];
  }
  return out;
}

// Lightmap layout for every face. The compiler and the engine occasionally disagree by one luxel
// on faces whose texture-space extents sit right on a 16-unit boundary; the true size is
// recovered from the gap between consecutive lightmap offsets.
export function computeLightmapLayout(bsp) {
  const out = new Array(bsp.faces.length).fill(null);
  const lit = [];
  for (let i = 0; i < bsp.faces.length; i++) if (bsp.faces[i].lightofs >= 0 && bsp.faces[i].styles[0] !== 255) lit.push(i);
  lit.sort((a, b) => bsp.faces[a].lightofs - bsp.faces[b].lightofs);
  for (let k = 0; k < lit.length; k++) {
    const fi = lit[k];
    const face = bsp.faces[fi];
    const info = faceLightmapInfo(bsp, face);
    const nstyles = face.styles.filter((s) => s !== 255).length;
    const next = k + 1 < lit.length ? bsp.faces[lit[k + 1]].lightofs : bsp.lighting.length;
    const gap = next - face.lightofs;
    if (gap !== info.width * info.height * 3 * nstyles && gap > 0) {
      const fix = adjustExtents(info, gap / (3 * nstyles));
      if (fix) Object.assign(info, fix);
    }
    if (face.lightofs + info.width * info.height * 3 > bsp.lighting.length) continue;
    out[fi] = info;
  }
  return out;
}

function adjustExtents(info, luxels) {
  const { ms, Ms, mt, Mt } = info.raw;
  const frac = (x) => x - Math.floor(x);
  let best = null;
  for (const dw of [-2, -1, 0, 1, 2]) for (const dh of [-2, -1, 0, 1, 2]) {
    const w = info.width + dw, h = info.height + dh;
    if (w < 1 || h < 1 || w * h !== luxels) continue;
    const score = Math.abs(dw) + Math.abs(dh);
    if (!best || score < best.score) best = { w, h, dw, dh, score };
  }
  if (!best) return null;
  const tm = [...info.texturemins];
  // How many luxels the lower bound moved (the rest moved at the upper bound).
  const lowShift = (d, lo, hi) => {
    if (d === 0) return 0;
    if (Math.abs(d) === 2) return d / 2;
    if (d > 0) return frac(lo) < 1 - frac(hi) ? 1 : 0;  // grew: min floored lower, or max ceiled higher
    return 1 - frac(lo) < frac(hi) ? -1 : 0;             // shrank
  };
  tm[0] -= lowShift(best.dw, ms, Ms) * 16;
  tm[1] -= lowShift(best.dh, mt, Mt) * 16;
  return { width: best.w, height: best.h, texturemins: tm };
}

// Lightmap extents as the GoldSrc engine computes them (CalcSurfaceExtents).
export function faceLightmapInfo(bsp, face) {
  const ti = bsp.texinfo[face.texinfo];
  const idx = faceVertexIndices(bsp, face);
  let minS = Infinity, minT = Infinity, maxS = -Infinity, maxT = -Infinity;
  for (const vi of idx) {
    const x = bsp.vertices[vi * 3], y = bsp.vertices[vi * 3 + 1], z = bsp.vertices[vi * 3 + 2];
    // The engine accumulates in single precision.
    const s = Math.fround(Math.fround(Math.fround(Math.fround(x * ti.s[0]) + Math.fround(y * ti.s[1])) + Math.fround(z * ti.s[2])) + ti.s[3]);
    const t = Math.fround(Math.fround(Math.fround(Math.fround(x * ti.t[0]) + Math.fround(y * ti.t[1])) + Math.fround(z * ti.t[2])) + ti.t[3]);
    if (s < minS) minS = s; if (s > maxS) maxS = s;
    if (t < minT) minT = t; if (t > maxT) maxT = t;
  }
  const bminS = Math.floor(minS / 16), bminT = Math.floor(minT / 16);
  const bmaxS = Math.ceil(maxS / 16), bmaxT = Math.ceil(maxT / 16);
  return {
    texturemins: [bminS * 16, bminT * 16],
    width: bmaxS - bminS + 1,
    height: bmaxT - bminT + 1,
    indices: idx,
    raw: { ms: minS / 16, Ms: maxS / 16, mt: minT / 16, Mt: maxT / 16 },
  };
}
