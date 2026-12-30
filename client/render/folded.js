// The bodies and their movements travel folded: each number is written as what separates it from the one before, small bytes on
// one side and large ones on the other. Once compressed by the server, that is a third less to download for a body, and half for
// the movements. tools/characters/fold.mjs folds.
const align = (n) => (n + 3) & ~3;

// The text of a .glb and its bytes, which are read from the start: n whole numbers of 16 bits (first all their low bytes, then all
// their high ones, with the sign in the lowest bit), or bytes as they are.
function open(file) {
  const long = new DataView(file).getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, long))), bytes = new Uint8Array(file, 28 + long);
  let at = 0;
  return {
    json,
    numbers(n) {
      const out = new Int16Array(n);
      for (let i = 0; i < n; i++) { const x = bytes[at + i] | bytes[at + n + i] << 8; out[i] = (x >>> 1) ^ -(x & 1); }
      at += 2 * n;
      return out;
    },
    plain(n) { at += n; return bytes.slice(at - n, at); },
  };
}

// The movements: [{ name, duration, tracks: [{ name, times, values }] }], for the clips of three.js.
export function unfoldClips(file) {
  const { json, numbers, plain } = open(file), { bones, clips } = json.extras.clips;
  const all = clips.map(([name, duration, frames, tracks]) => ({ name, duration, frames, tracks: tracks.map(([bone, keys, place]) => ({ name: `${bones[bone]}.${place ? 'position' : 'quaternion'}`, place, times: new Float32Array(keys), values: new Float32Array(keys * (place ? 3 : 4)) })) }));
  const lists = all.flatMap(({ tracks }) => tracks), turns = lists.filter((t) => !t.place), keys = (l) => l.reduce((n, t) => n + t.times.length, 0);
  let i = 0;
  const gaps = numbers(keys(lists));
  for (const { duration, frames, tracks } of all) for (const { times } of tracks) for (let k = 0, frame = 0; k < times.length; k++) times[k] = (frame += gaps[i++]) * duration / frames;
  for (let axis = 0; axis < 4; axis++) {
    const steps = numbers(keys(turns));
    i = 0;
    for (const { times, values } of turns) for (let k = 0, last = 0; k < times.length; k++) values[k * 4 + axis] = (last = (last + steps[i++]) << 16 >> 16) / 32767;
  }
  for (const t of lists) if (t.place) t.values = new Float32Array(plain(t.values.byteLength).buffer);
  return all;
}

// A body: gives back the .glb that any reader knows. A file that is not folded comes back as it is.
export function unfold(file) {
  const { json, numbers, plain } = open(file), { folded } = json.extras ?? {};
  if (!folded) return file;
  delete json.extras.folded;
  const { accessors, bufferViews, meshes } = json, [{ attributes, indices }] = meshes[0].primitives, size = align(json.buffers[0].byteLength);
  const text = new TextEncoder().encode(JSON.stringify(json)), start = 28 + align(text.length), glb = new ArrayBuffer(start + size), head = new DataView(glb), all = new Uint8Array(glb);
  all.fill(32, 20, start - 8); // spaces after the text
  all.set(text, 20);
  [0x46546c67, 2, glb.byteLength, start - 28, 0x4e4f534a].forEach((x, i) => head.setUint32(i * 4, x, true));
  head.setUint32(start - 8, size, true); head.setUint32(start - 4, 0x004e4942, true);
  const view = (i) => ({ offset: start + (bufferViews[i].byteOffset ?? 0), length: bufferViews[i].byteLength, stride: bufferViews[i].byteStride });
  const into = (name) => { const a = accessors[attributes[name]]; return { count: a.count, ...view(a.bufferView) }; };

  // triangles: how far each corner is behind the newest one so far. In the lighter bodies, how far from the corner before. The first of
  // these begins with triangles of the whole body, as many as shared says
  const { count, bufferView } = accessors[indices], corners = new Uint16Array(glb, view(bufferView).offset, count);
  let next = 0;
  numbers(count).forEach((back, i) => { corners[i] = next - back; if (!back) next++; });
  if (json.extras?.lighter) {
    const { offset, length } = view(json.extras.lighter.view), list = new Uint16Array(glb, offset, length / 2), { shared = 0 } = folded;
    let last = 0;
    list.set(corners.subarray(0, shared));
    numbers(list.length - shared).forEach((step, i) => { list[shared + i] = last += step; });
  }
  // one coordinate after the other
  const each = (name, items, put) => {
    const { count, offset, stride } = into(name);
    for (let k = 0; k < items; k++) {
      let last = 0;
      numbers(count).forEach((step, i) => { last = (last + step) << 16 >> 16; put(offset + i * stride, k, last); });
    }
  };
  const { low, step } = folded;
  each('POSITION', 3, (o, k, x) => head.setFloat32(o + k * 4, low[k] + x * step, true));
  each('NORMAL', 3, (o, k, x) => head.setInt8(o + k, x));
  each('TEXCOORD_0', 2, (o, k, x) => head.setUint16(o + k * 2, x & 65535, true));
  // the rest as it is
  for (const i of folded.plain) { const { offset, length } = view(i); all.set(plain(length), offset); }
  return glb;
}
