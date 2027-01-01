// What the floors and panes reflect in medium quality: the panoramas that high quality takes, kept in a picture.
//   node tools/scene/probes.mjs   → client/assets/light/shine.webp and where they were taken, to run after bake.mjs. MAP=rennes: that campus
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { Phone, launch, startServer } from '../check/browser.mjs';
import { openMap } from '../../test/map-tools.mjs';
import { addressOf, writePrint } from './print.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`../..${name}`, import.meta.url).href : name, context) });

// where: chosen first, since the page reads it
const { choose } = await import('./shines.mjs'), { folderOf } = await import('../../client/render/fine.js'), id = process.env.MAP ?? 'campus', { map, world } = openMap(id);
const places = choose(map, world.sets[0], JSON.parse(fs.readFileSync(new URL(`../../maps/${id}.paths.json`, import.meta.url))), id);
await writePrint(id, { shines: places.flatMap(({ at }) => at.map(Math.round)) });

const server = await startServer(), browser = await launch({ gpu: true });
const phone = await Phone.open(browser, server, { quality: 'high', query: addressOf(id).slice(1) });
await phone.enter('Reflets');
await phone.settle();
const { data, width, height, count } = await phone.page.evaluate(async () => {
  const { __S: S } = window, THREE = await import('/vendor/three.module.js'), { ProbeField, PACK, SHINE_TILE } = await import('/client/render/probes.js');
  const w = S.worldRenderer, field = new ProbeField(S.map, S.world.sets[0], SHINE_TILE, w.fineLight.shines), { renderer } = S;
  w.showAll();
  if (w.mirror) w.mirror.visible = false;
  while (field.capture(renderer, w.group, S.camera));
  const { image: { width, height } } = field.atlas.texture;
  const pack = new THREE.ShaderMaterial({ uniforms: { map: { value: field.atlas.texture } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform sampler2D map; varying vec2 u; void main() { vec3 c = min(texture2D(map, u).rgb, vec3(16.0)); gl_FragColor = vec4(${PACK}, 1.0); }`, depthTest: false });
  const target = new THREE.WebGLRenderTarget(width, height), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pack), pixels = new Uint8Array(width * height * 4);
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
  renderer.setRenderTarget(null);
  const c = new OffscreenCanvas(width, height);
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), width, height), 0, 0);
  const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.93 })).arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return { data: btoa(s), width, height, count: field.probes.length };
});
const file = new URL(`../../client/assets/light/${folderOf(id)}shine.webp`, import.meta.url);
fs.writeFileSync(file, Buffer.from(data, 'base64'));
console.log(`${count} panoramas, ${width} x ${height}, ${(fs.statSync(file).size / 1e3).toFixed(0)} KB`, phone.problems.filter((p) => /error/i.test(p) && !/404/.test(p)));
await browser.close(); server.stop(); process.exit(0);
