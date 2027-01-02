// The compiled map: written by tools/map/compile.mjs from maps/src/*.map, read as is by the server and the browser.
// Layout: "DSMP", header length (u32), JSON header, then the arrays the header describes, each aligned on 4 bytes.

export const CONTENTS = { EMPTY: -1, SOLID: -2, SKY: -6, CLIP: -8 };

const TYPES = { f32: Float32Array, i32: Int32Array, u8: Uint8Array };
export const FACE_INTS = 6; // first vertex, vertex count, texture, light offset (-1: unlit), light width, light height
export const FACE_FLOATS = 19; // normal, texture s and t axes (4 each, in texels), lightmap u and v axes (4 each, in luxels)
export const FACE_LIGHT = { SKY: 1, NONE: 2 }; // map.faceLight, for each face: lit by the sky, not lit at all
export const BRUSH_INTS = 4; // first plane, plane count, count of real sides (the others only bevel player boxes), contents

// Whether a face of sky closes a window: it is there for the light and the matches, and whoever looks out must see the lawn.
// The sky around and above a place is far larger, or a mere strip where it stands out of the ground.
export function isPane(pts) {
  const [x, y, z] = [0, 1, 2].map((c) => Math.max(...pts.map((p) => p[c])) - Math.min(...pts.map((p) => p[c])));
  return z > 60 && z < 110 && Math.max(x, y) > 200 && Math.max(x, y) < 500;
}

export function parseMap(input) {
  // a plain view even for a Node Buffer, whose slice() would not copy
  const u8 = input instanceof Uint8Array ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(input);
  if (String.fromCharCode(...u8.subarray(0, 4)) !== 'DSMP') throw new Error('Map : fichier non reconnu');
  const len = new DataView(u8.buffer, u8.byteOffset).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + len)));
  const base = Math.ceil((8 + len) / 4) * 4;
  const map = { entities: head.entities, textures: head.textures, models: head.models };
  for (const [name, { type, ofs, count }] of Object.entries(head.arrays)) {
    const T = TYPES[type];
    map[name] = new T(u8.slice(base + ofs, base + ofs + count * T.BYTES_PER_ELEMENT).buffer);
  }
  return map;
}

export function packMap({ entities, textures, models }, arrays) {
  const desc = {};
  let ofs = 0;
  for (const [name, a] of Object.entries(arrays)) {
    const type = Object.keys(TYPES).find((k) => a instanceof TYPES[k]);
    desc[name] = { type, ofs, count: a.length };
    ofs = Math.ceil((ofs + a.byteLength) / 4) * 4;
  }
  const head = new TextEncoder().encode(JSON.stringify({ entities, textures, models, arrays: desc }));
  const base = Math.ceil((8 + head.length) / 4) * 4;
  const out = new Uint8Array(base + ofs);
  out.set([...'DSMP'].map((c) => c.charCodeAt(0)));
  new DataView(out.buffer).setUint32(4, head.length, true);
  out.set(head, 8);
  for (const [name, a] of Object.entries(arrays)) out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), base + desc[name].ofs);
  return out;
}

// Shape of the trees (env_tree entities): the client draws their leaves, the lightmap baker casts their shadow.
// Radius of the crown, and heights of its bottom and top above the ground, for a tree of a given height.
const SHAPES = { oak: [0.34, 0.24, 1], pine: [0.24, 0.08, 1], poplar: [0.1, 0.06, 1], willow: [0.24, 0.1, 1], bush: [0.42, 0.02, 1], thuja: [0.27, 0, 1] };

export function crown(kind, height) {
  const [r, z0, z1] = SHAPES[kind] || SHAPES.oak;
  return { r: r * height, z0: z0 * height, z1: z1 * height };
}
