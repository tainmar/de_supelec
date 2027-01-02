// The scene, what draws it and what sounds in it: the same from the first map to the last.

import { late } from './page.js';
import * as THREE from '/vendor/three.module.js';
import { WEAPONS, AWP_ZOOM } from '/shared/constants.js';
import { EffectComposer } from '/vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '/vendor/jsm/postprocessing/OutputPass.js';
import { armBodies } from './render/players.js';
import { Effects } from './render/effects.js';
import { Audio } from './audio.js';
import { ChaseCamera, DeathCamera } from './chase.js';
import { Labels, PeopleView, Room } from './people.js';
import { Hud } from './hud.js';
import { Radar } from './radar.js';
import { limitTextureSize } from './render/materials.js';
import { showcaseAt } from './render/area.js';
import { limitDrawing } from './render/textures.js';
import { usePacked } from './render/packed.js';
import { Resolution, Sharpness } from './quality.js';
import { ContactPass } from './render/post.js';
import { AirPass } from './render/air.js';
import { ball } from './football/kit.js';
import { develop } from './render/evening.js';
import { $, DEG, HANDHELD, S, quality, settings } from './state.js';

export const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
$('game').append(renderer.domElement);
if (HANDHELD) usePacked(renderer);

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0.55, 0.65, 0.78);
export const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 2, 24000);
scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a3428, 1.1));
const sun = new THREE.DirectionalLight(0xfff2dd, 1.6);
sun.position.set(0.5, 1, 0.3);
scene.add(sun);

export const viewScene = new THREE.Scene();
export const viewCamera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.5, 200);
export const viewFill = new THREE.HemisphereLight(0xfff7dc, 0x574d3c, 0.92);
viewScene.add(viewFill);
// A small shadow frustum around the hands only. World lighting stays baked.
export const vsun = new THREE.DirectionalLight(0xfff0da, 2.25);
vsun.target.position.set(4, -5, -16);
vsun.position.set(-8, 17, -11);
vsun.castShadow = true;
Object.assign(vsun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 56 });
vsun.shadow.camera.updateProjectionMatrix();
vsun.shadow.mapSize.set(1024, 1024);
vsun.shadow.normalBias = 0.025;
vsun.shadow.bias = -0.00025;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
export const rim = new THREE.DirectionalLight(0xfff3ce, 1.1);
rim.position.set(1, 0.6, -1);
viewScene.add(vsun, vsun.target, rim);
// The weapons (render/weapons.js), the one in hand and what they throw: loaded for the first game of Counter-Strike.
let armsReady = null;
export let arms = null, viewModel = null, utility = null;
export const offline = (e) => { throw Object.assign(e, { offline: true }); };
export const arm = () => armsReady ??= late('./render/weapons.js', import.meta.url).catch(offline).then(async (w) => {
  if (!viewModel) {
    viewModel = new w.ViewModel(); viewScene.add(viewModel.root);
    utility = new w.UtilityEffects(scene, $('blind'));
    armBodies(w);
  }
  arms = w;
  await w.loadStudio();
}).catch((e) => { armsReady = null; throw e; });

// Image-based lighting for characters and weapons (the map itself uses its baked lightmaps): what those of a match
// reflect. Nothing on the campus in the evening needs it, and it takes the
// heaviest shaders of all: a phone would wait for them before it even has the map.
export async function surroundings() {
  if (scene.environment) return;
  const { RoomEnvironment } = await late('/vendor/jsm/environments/RoomEnvironment.js', import.meta.url).catch(offline);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  viewScene.environment = env;
  scene.environmentIntensity = 0.6;
  viewScene.environmentIntensity = 0.72;
  pmrem.dispose();
}

// Post-processing: MSAA render target -> world -> view model -> bloom -> ACES tone mapping + sRGB.
export const composerTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
export const composer = new EffectComposer(renderer, composerTarget);
// A game can film two things at once, side by side: two cameras here, and what each sees fills its half of the picture.
// before(camera): called before a half is drawn; after(): once both are.
export const halves = { cameras: null, before: null, after: null };
const NOBODY = new THREE.Scene();
class WorldPass extends RenderPass {
  render(renderer, write, read, ...rest) {
    const { cameras, before, after } = halves;
    if (!cameras) return super.render(renderer, write, read, ...rest);
    const { viewport, scissor, scissorTest, samples } = read, whole = viewport.clone(), cut = scissor.clone(), middle = Math.round(whole.z / 2), clears = renderer.autoClear;
    renderer.autoClear = false;
    read.scissorTest = true;
    cameras.forEach((camera, i) => {
      before?.(camera);
      viewport.set(whole.x + i * middle, whole.y, i ? whole.z - middle : middle, whole.w);
      scissor.copy(viewport);
      renderer.setRenderTarget(read);
      renderer.clear();
      read.samples = 0; // three.js resolves the picture at the end of each render of a target that has samples: here once, below
      renderer.render(this.scene, camera);
      read.samples = samples;
    });
    after?.();
    viewport.copy(whole); scissor.copy(cut); read.scissorTest = scissorTest;
    renderer.setRenderTarget(read);
    renderer.render(NOBODY, cameras[0]);
    renderer.autoClear = clears;
  }
}
const worldPass = new WorldPass(scene, camera);
export const viewPass = new RenderPass(viewScene, viewCamera);
viewPass.clear = false;
viewPass.clearDepth = true;
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.1, 0.5, 1.0);
export const contactPass = new ContactPass(camera);
export const airPass = new AirPass(camera, contactPass);
composer.addPass(worldPass);
composer.addPass(contactPass);
composer.addPass(airPass);
composer.addPass(viewPass);
composer.addPass(bloomPass);
export const outputPass = new OutputPass();
outputPass.needsSwap = false; // the last one, on the screen: in low quality nothing then ever needs the second target, 35 MB on a phone
composer.addPass(outputPass);
develop(outputPass, camera);
// lowered on phones that cannot keep up: the first one in high quality, the second one below
export const resolution = new Resolution(), sharpness = new Sharpness();
export function drawPart(part) { // only a corner of the buffers, that the last pass stretches over the screen
  for (const t of [composer.renderTarget1, composer.renderTarget2]) t.viewport.set(0, 0, Math.round(t.width * part), Math.round(t.height * part));
  const { viewport, width, height } = composer.renderTarget1;
  outputPass.uniforms.part.value.set(viewport.z / width, viewport.w / height);
  outputPass.uniforms.last.value.set((viewport.z - 0.5) / width, (viewport.w - 0.5) / height);
}

export function applyQuality() {
  const high = quality.level === 'high';
  renderer.shadowMap.enabled = high;
  const { fine } = quality;
  bloomPass.enabled = fine.glow;
  contactPass.enabled = fine.air;
  airPass.enabled = fine.air && !!S.worldRenderer;
  airPass.world = S.worldRenderer;
  S.worldRenderer?.setQuality(fine);
  const pr = quality.sharpness(window.devicePixelRatio || 1) * resolution.scale;
  renderer.setPixelRatio(pr);
  composer.setPixelRatio(pr);
  composer.setSize($('game').clientWidth, $('game').clientHeight);
}

export function zoomFov(st) {
  return WEAPONS[st.weapon].optic ? 55 : AWP_ZOOM[st.zoom];
}
export function verticalFov(horizontalAt43) {
  return 2 * Math.atan(Math.tan((horizontalAt43 * DEG) / 2) * 0.75) / DEG;
}

function onResize() {
  const w = $('game').clientWidth, h = $('game').clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = viewCamera.aspect = w / h;
  camera.updateProjectionMatrix();
  viewCamera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
// iOS reports stale sizes in the resize event of a rotation: follow the element itself as well
new ResizeObserver(onResize).observe($('game'));

export const audio = new Audio();
audio.setVolume(settings.volume);
export const effects = new Effects(scene);
export const labels = new Labels($('labels'));
export const people = new PeopleView(scene, labels, { room: HANDHELD ? new Room(9, 24) : new Room(24, 30), far: 2600, phone: HANDHELD, ball: () => ball(1) });
export const chase = new ChaseCamera(), fallen = new DeathCamera();

// The textures are drawn once, at the level chosen when the first map loads.
export const drawAtLevel = () => { quality.start = quality.level; showcaseAt(quality.level); limitTextureSize(quality.photo); limitDrawing(quality.finest); };
export const hud = new Hud();

export const bodyNormals = () => !HANDHELD && quality.level === 'high';

export const radar = new Radar($('radarMap'), $('placeName'), $('plan'), HANDHELD ? 12 : 8);
radar.touch(document.querySelector('.t-map'));
