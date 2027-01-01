// What the browser draws, written to files for Blender: the light is computed on exactly that.
//   node tools/scene/export.mjs <folder> [x0,y0,x1,y1 of the map: only around there]   MAP=rennes: that campus
import fs from 'node:fs';
import path from 'node:path';
import { Phone, launch, startServer } from '../check/browser.mjs';
import { addressOf } from './print.mjs';

const [out, box] = process.argv.slice(2), [x0, y0, x1, y1] = (box ?? '-99999,-99999,99999,99999').split(',').map(Number);
fs.mkdirSync(path.join(out, 'tex'), { recursive: true });
const server = await startServer(), browser = await launch({ gpu: true });
const phone = await Phone.open(browser, server, { query: `vitrine=unlit${addressOf(process.env.MAP)}` });
// keep what the page lets go of once it is on the graphics card
await phone.context.route('**/client/render/memory.js', async (route) => {
  const r = await route.fetch(), body = (await r.text()).replace(/function letGo\(\) \{[^\n]*\}/, 'function letGo() {}').replace(/texture\.onUpdate = \(\) => \{[\s\S]*?\n {2}\};/, 'texture.onUpdate = null;');
  if (!/function letGo\(\) \{\}/.test(body) || !/onUpdate = null/.test(body)) throw new Error('memory.js has changed: adapt this file');
  await route.fulfill({ response: r, body });
});
// and the pictures themselves, not what is compressed for the card
await phone.context.route('**/client/render/packed-list.js', async (route) => {
  const r = await route.fetch(), body = (await r.text()).replace('export function isPacked(name) {', 'export function isPacked(name) {\n  return false;');
  if (!/return false/.test(body)) throw new Error('packed-list.js has changed: adapt this file');
  await route.fulfill({ response: r, body });
});
await phone.page.reload();
await phone.enter('Export');
await phone.settle();
const list = await phone.page.evaluate(([x0, y0, x1, y1]) => {
  const w = window.__S.worldRenderer, out = [], textures = new Map(), chunks = window.__chunks = [];
  w.showAll();
  for (const { mesh, near } of w.shown) if (near) mesh.geometry.setDrawRange(...near); // whole, not as it is drawn for whoever is far from it
  if (w.mirror) w.mirror.visible = false;
  const texture = (t) => { if (!t?.image?.width) return null; if (!textures.has(t)) textures.set(t, textures.size); return textures.get(t); };
  const put = (a) => { chunks.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); return a.length; };
  // squares of the map share their vertices: only those of this one
  const some = (a, n, which) => { const r = new Float32Array(which.length * n); for (let i = 0; i < which.length; i++) for (let k = 0; k < n; k++) r[i * n + k] = a.getComponent(which[i], k); return r; };
  const moved = (v, e) => { for (let i = 0; i < v.length; i += 3) { const [x, y, z] = v.subarray(i, i + 3); for (let k = 0; k < 3; k++) v[i + k] = e[k] * x + e[4 + k] * y + e[8 + k] * z + e[12 + k]; } return v; };
  w.occlusion.group.visible = false;
  w.group.updateMatrixWorld(true);
  w.group.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry.attributes.position?.count) return;
    const m = [o.material].flat()[0], u = m.uniforms ?? {}, g = o.geometry, copies = o.isInstancedMesh ? o.count : 1;
    if (u.skyMap) return;
    for (let c = 0; c < copies; c++) {
      const at = o.matrixWorld.clone();
      if (o.isInstancedMesh) { const i = at.clone(); o.getMatrixAt(c, i); at.multiply(i); }
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox.clone().applyMatrix4(at);
      if (b.max.x < x0 || b.min.x > x1 || -b.min.z < y0 || -b.max.z > y1) continue;
      const p = g.attributes.position, idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i), range = g.drawRange;
      const used = Number.isFinite(range.count) ? idx.slice(range.start, range.start + range.count) : idx;
      const rank = new Map(), index = used.map((v) => { if (!rank.has(v)) rank.set(v, rank.size); return rank.get(v); }), which = [...rank.keys()], normals = g.attributes.normal && c === 0;
      out.push({
        name: o.name || m.name || '', verts: which.length, position: put(moved(some(p, 3, which), at.elements)), uv: g.attributes.uv ? put(some(g.attributes.uv, 2, which)) : 0,
        light: g.attributes.lmuv ? put(some(g.attributes.lmuv, 2, which)) : 0, normal: normals ? put(some(g.attributes.normal, 3, which)) : 0, index: put(index),
        what: w.shown.some((s) => s.mesh === o) ? 'furniture' : w.details.some((s) => s.mesh === o) ? 'detail' : o.isInstancedMesh ? 'tree' : 'wall',
        map: texture(u.map?.value ?? m.map), tint: u.tint ? u.tint.value.toArray() : m.color?.toArray() ?? [1, 1, 1], scale: u.uvScale ? u.uvScale.value.toArray() : [1, 1],
        cut: o.userData.leaves ? 0.42 : u.alphaTest?.value || m.alphaTest || 0, leaves: !!o.userData.leaves, glass: !!m.defines?.GLASS || (!!m.transparent && !u.map), clear: u.opacity?.value ?? 1, metal: typeof u.metal?.value === 'number' ? u.metal.value : 0, bounce: m.userData.bounce ?? 1,
        shines: m.isMeshBasicMaterial || u.minLight?.value > 0.8, prop: !!m.defines?.PROP, both: m.side === 2, defines: Object.keys(m.defines ?? {}),
      });
    }
  });
  window.__textures = [...textures.keys()];
  return out;
}, [x0, y0, x1, y1]);
const total = await phone.page.evaluate(() => { const n = window.__chunks.reduce((a, c) => a + c.length, 0), all = window.__all = new Uint8Array(n); let o = 0; for (const c of window.__chunks) { all.set(c, o); o += c.length; } window.__chunks = null; return n; });
const file = fs.openSync(path.join(out, 'scene.bin'), 'w');
for (let o = 0; o < total; o += 3e7) fs.writeSync(file, Buffer.from(await phone.page.evaluate(([o]) => { const part = window.__all.subarray(o, o + 3e7); let s = ''; for (let i = 0; i < part.length; i += 32768) s += String.fromCharCode(...part.subarray(i, i + 32768)); return btoa(s); }, [o]), 'base64'));
fs.closeSync(file);
const pictures = await phone.page.evaluate(() => window.__textures.length), sizes = [];
for (let i = 0; i < pictures; i++) {
  const { data, colour } = await phone.page.evaluate(async (i) => {
    const t = window.__textures[i], { image } = t, k = Math.min(1, 1024 / Math.max(image.width, image.height)), c = new OffscreenCanvas(Math.max(1, Math.round(image.width * k)), Math.max(1, Math.round(image.height * k))), x = c.getContext('2d');
    if (image.data) { const small = new OffscreenCanvas(image.width, image.height), d = image.data; small.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer, d.byteOffset, d.length), image.width, image.height), 0, 0); x.imageSmoothingEnabled = false; x.drawImage(small, 0, 0, c.width, c.height); } else x.drawImage(image, 0, 0, c.width, c.height);
    const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
    let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return { data: btoa(s), colour: t.colorSpace, flip: t.flipY };
  }, i);
  fs.writeFileSync(path.join(out, 'tex', `${i}.png`), Buffer.from(data, 'base64'));
  sizes.push(colour);
}
const { entities, sun, sunlight } = await phone.page.evaluate(async () => { const { map } = window.__S; return { entities: map.entities.filter((e) => /^light/.test(e.classname)), sun: window.__S.worldRenderer.sunDir.toArray(), sunlight: window.__S.worldRenderer.sun.uniforms.sunLight.value.toArray() }; });
fs.writeFileSync(path.join(out, 'scene.json'), JSON.stringify({ box: [x0, y0, x1, y1], meshes: list, textures: sizes, lights: entities, sun, sunlight }));
console.log(`${list.length} meshes, ${Math.round(list.reduce((a, m) => a + m.index / 3, 0) / 1e3)} k triangles, ${pictures} textures, ${(total / 1e6).toFixed(0)} MB`, phone.problems.filter((p) => /error/i.test(p) && !/404/.test(p)));
await browser.close(); server.stop(); process.exit(0);
