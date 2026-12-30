// Draws the pictures of the characters one chooses from when entering the campus, from the models of the game.
// node tools/characters/portraits.mjs   (needs Playwright and cargo build --release, see AGENTS.md; writes client/assets/looks/)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { LOOKS } from '../../shared/campus.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.join(root, 'client/assets/looks');
const port = 20000 + Math.floor(Math.random() * 20000), url = `http://localhost:${port}`;
const server = spawn('target/release/server', { cwd: root, env: { ...process.env, PORT: port } });
await new Promise((resolve) => server.stdout.once('data', resolve));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(url + '/client/objets.html');
  const pictures = await page.evaluate(async (names) => {
    const THREE = await import('/vendor/three.module.js');
    const { loadPlayers, CharacterModel } = await import('/client/render/players.js');
    const W = 192, H = 256, renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    await loadPlayers(renderer, { teams: [1], looks: names, people: true });
    renderer.setSize(W * 2, H * 2);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, W / H, 1, 1000);
    const key = new THREE.DirectionalLight('#fff1dc', 3.2), fill = new THREE.DirectionalLight('#bcd0ff', 1.2);
    key.position.set(-60, 110, -90); fill.position.set(90, 60, -40);
    scene.add(key, fill, new THREE.HemisphereLight('#ffffff', '#8a8478', 1.8));
    camera.position.set(-22, 58, -128); camera.lookAt(0, 51, 0); // the models face -z
    const small = Object.assign(document.createElement('canvas'), { width: W, height: H }), pen = small.getContext('2d');
    pen.imageSmoothingQuality = 'high';
    return names.map((name) => {
      const model = new CharacterModel(1, 0, name);
      model.stroll(0, [0, 0], 90, 90, 0, 0.5, true);
      scene.add(model.root);
      renderer.render(scene, camera);
      scene.remove(model.root);
      pen.clearRect(0, 0, W, H);
      pen.drawImage(renderer.domElement, 0, 0, W, H);
      return [name, small.toDataURL('image/webp', 0.85).split(',')[1]];
    });
  }, LOOKS.map(([name]) => name));
  fs.mkdirSync(out, { recursive: true });
  for (const [name, data] of pictures) fs.writeFileSync(path.join(out, name + '.webp'), Buffer.from(data, 'base64'));
  console.log(`${pictures.length} pictures in ${out}`);
} finally {
  await browser.close();
  server.kill();
}
