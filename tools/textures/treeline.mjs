// The edge of the woods against the sky, all around the campus: a picture of the trees of the game itself.
//   node tools/textures/treeline.mjs   → client/assets/tex/treeline_color.webp, then npm run pictures
// It needs ffmpeg.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Phone, launch, startServer } from '../check/browser.mjs';

const server = await startServer(), browser = await launch({ gpu: true });
const phone = await Phone.open(browser, server, { quality: 'high' });
await phone.enter('Lisière');
await phone.settle();
const data = await phone.page.evaluate(async () => {
  const { renderer } = window.__S, THREE = await import('/vendor/three.module.js'), { Trees } = await import('/client/render/trees.js');
  const WIDE = 1024, TALL = 420, W = 2048, H = 840; // game units, as in maps/textures.json, and pixels
  let a = 11;
  const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // from the back to the front: how many over the width, their kinds, their height, their distance, and how
  // deep they stand, to close the edge from its foot up
  const entities = [];
  for (const [n, kinds, low, high, far, foot] of [[7, ['oak', 'pine', 'oak', 'oak'], 330, 408, 420, -8], [9, ['oak'], 265, 345, 240, -40], [10, ['oak'], 200, 280, 110, -75], [11, ['oak'], 150, 200, 30, -80]]) {
    for (let i = 0; i < n; i++) {
      const x = (i + r() * 0.6) / n * WIDE, height = String(low + r() * (high - low)), turn = r() * 360, kind = kinds[i % kinds.length];
      for (const again of [-WIDE, 0, WIDE]) entities.push({ classname: 'env_tree', kind, height, origin: `${x + again} ${far} ${foot}`, angles: `0 ${turn} 0` }); // it repeats
    }
  }
  const sun = { uniforms: { ...window.__S.worldRenderer.sun.uniforms, sunOn: { value: 0 }, sunLight: { value: new THREE.Vector3(1.5, 1.2, 0.85) } } };
  const trees = new Trees(entities, sun, new THREE.Vector3(-0.45, 0.62, 0.64).normalize(), { value: 0 }, false), scene = new THREE.Scene();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WIDE * 3, TALL * 0.36), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.012, 0.022, 0.007), toneMapped: false })); // what is dark between the trunks
  ground.position.set(WIDE / 2, TALL * 0.18, -330);
  scene.add(trees.group, ground);
  const camera = new THREE.OrthographicCamera(0, WIDE, TALL, 0, 1, 3000), target = new THREE.WebGLRenderTarget(W * 2, H * 2, { type: THREE.FloatType });
  camera.position.set(0, 0, 1000);
  camera.updateMatrixWorld();
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  const full = new Float32Array(W * H * 16), out = new Uint8ClampedArray(W * H * 4), mean = [0, 0, 0, 0];
  renderer.readRenderTargetPixels(target, 0, 0, W * 2, H * 2, full);
  renderer.setRenderTarget(null);
  const byte = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055), at = new Float32Array(4);
  for (const pass of [0, 1]) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    at.fill(0);
    for (const j of [0, 1]) for (const i of [0, 1]) { const o = ((y * 2 + j) * W * 2 + x * 2 + i) * 4, k = full[o + 3] > 0 ? 1 : 0; at[3] += k; for (let c = 0; c < 3; c++) at[c] += full[o + c] * k; }
    if (!pass) { for (let c = 0; c < 4; c++) mean[c] += at[c]; continue; }
    const o = ((H - 1 - y) * W + x) * 4, k = at[3]; // the colour goes on beyond the leaves, or they would have a dark rim from afar
    const up = y / H, light = 0.3 + 0.75 * up * up * (3 - 2 * up); // the edge shades its own foot
    for (let c = 0; c < 3; c++) out[o + c] = byte((k ? at[c] / k : mean[c] / mean[3]) * light);
    out[o + 3] = Math.max(4, 255 * k / 4); // nothing entirely clear, or WebP forgets its colour
  }
  // a 2D canvas would lose the colours of what is transparent: the leaves and their holes side by side
  const c = new OffscreenCanvas(W, H * 2), solid = new Uint8ClampedArray(out), holes = new Uint8ClampedArray(out.length);
  for (let o = 0; o < out.length; o += 4) { solid[o + 3] = holes[o + 3] = 255; holes[o] = holes[o + 1] = holes[o + 2] = out[o + 3]; }
  const x = c.getContext('2d');
  x.putImageData(new ImageData(solid, W, H), 0, 0);
  x.putImageData(new ImageData(holes, W, H), 0, H);
  const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return btoa(s);
});
const file = fileURLToPath(new URL('../../client/assets/tex/treeline_color.webp', import.meta.url));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', '-', '-filter_complex', '[0]crop=iw:ih/2:0:0[a];[0]crop=iw:ih/2:0:ih/2,format=gray[b];[a][b]alphamerge', '-c:v', 'libwebp', '-quality', '82', file], { input: Buffer.from(data, 'base64') });
console.log(file, phone.problems.slice(0, 5));
await browser.close(); server.stop(); process.exit(0);
