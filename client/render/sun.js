// The sun: its light is not in the lightmaps. The whole map is drawn once from the sun's side, into a depth texture
// that tells what it reaches: sharp shadows, down to the leaves, for the price of one texture.
import * as THREE from '/vendor/three.module.js';

// What a surface facing the sun receives from it, in the units of the lightmap (surface.js).
export const SUNLIGHT = [2.2, 1.95, 1.52];

// sunlit(position, side): 1 in full sun, 0 in the shade. side: unit vector that leads away from the surface, which
// must not shade itself. sunAt() is a single sample, for fog and leaves.
export const SUN_GLSL = /* glsl */`
uniform highp sampler2DShadow sunMap;
uniform mat4 sunMatrix;
uniform float sunTexel; // game units covered by a texel
uniform float sunOn;
uniform vec3 sunLight;
float sunAt(vec3 p) {
  if (sunOn < 0.5) return 1.0;
  vec3 q = (sunMatrix * vec4(p, 1.0)).xyz;
  return any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0))) ? 1.0 : texture(sunMap, q);
}
float sunlit(vec3 p, vec3 side) {
  if (sunOn < 0.5) return 0.0;
  vec3 q = (sunMatrix * vec4(p + side * (sunTexel * 1.6 + 0.6), 1.0)).xyz;
  if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0)))) return 1.0;
  vec2 px = 1.0 / vec2(textureSize(sunMap, 0));
#ifdef HIGH
  float s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture(sunMap, vec3(q.xy + vec2(i, j) * px * 1.25, q.z)) * (2.0 - abs(float(i))) * (2.0 - abs(float(j)));
  return s / 16.0;
#else
  return 0.25 * (texture(sunMap, vec3(q.xy + px * vec2(-0.6, -0.6), q.z)) + texture(sunMap, vec3(q.xy + px * vec2(0.6, -0.6), q.z)) + texture(sunMap, vec3(q.xy + px * vec2(-0.6, 0.6), q.z)) + texture(sunMap, vec3(q.xy + px * vec2(0.6, 0.6), q.z)));
#endif
}`;

export class SunMap {
  // toSun: direction of the sun; box: bounds of the map (three.js axes); light: what it gives
  constructor(renderer, toSun, box, size, light = SUNLIGHT) {
    this.on = this.last = false; // drawn; drawn for good
    const cam = this.camera = new THREE.OrthographicCamera();
    const mid = box.getCenter(new THREE.Vector3());
    cam.position.copy(mid).addScaledVector(toSun, box.getSize(new THREE.Vector3()).length() / 2);
    cam.up.set(0, 1, 0);
    cam.lookAt(mid);
    cam.updateMatrixWorld();
    const seen = box.clone().applyMatrix4(cam.matrixWorldInverse.copy(cam.matrixWorld).invert());
    Object.assign(cam, { left: seen.min.x, right: seen.max.x, bottom: seen.min.y, top: seen.max.y, near: -seen.max.z - 10, far: -seen.min.z + 10 });
    cam.updateProjectionMatrix();
    const w = seen.max.x - seen.min.x, h = seen.max.y - seen.min.y, k = size / Math.max(w, h);
    const depthTexture = this.depth = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType);
    depthTexture.compareFunction = THREE.LessEqualCompare;
    depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
    this.target = new THREE.WebGLRenderTarget(Math.ceil(w * k), Math.ceil(h * k), { depthTexture, format: THREE.RedFormat });
    renderer.initRenderTarget(this.target); // a shadow sampler does not accept a texture still missing
    this.uniforms = {
      sunMap: { value: depthTexture }, sunTexel: { value: 1 / k }, sunOn: { value: 0 }, sunLight: { value: new THREE.Vector3(...light) },
      sunMatrix: { value: new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse) },
    };
  }

  // When the map is there, and once more with its photos. group: what casts shadows; meshes marked noShadow (panes, sky) let the light through.
  // thin: those of its meshes that hold things thinner than a texel, as the post of a lamp. A texel is drawn when its middle is
  // covered: such a post has a shadow or not depending on where it stands. Drawn again every quarter of a texel, it always has one.
  render(renderer, group, thin = []) {
    const plain = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });
    plain.colorWrite = false;
    const cut = { leaves: new Map(), needles: new Map() }, swapped = [];
    group.traverse((o) => {
      if (!o.isMesh) return;
      swapped.push([o, o.material, o.visible]);
      const m = [o.material].flat()[0], hole = m.uniforms?.alphaTest?.value > 0 || o.userData.leaves ? m.uniforms.map.value : null;
      if (o.userData.noShadow || m.transparent) { o.visible = false; return; }
      // needles are thinner than a texel: from there their picture is a veil that lets most of the sun through, and a dense tree had no shadow
      const kind = o.userData.leaves === 'needles' ? 'needles' : 'leaves';
      if (hole && !cut[kind].has(hole)) { const c = plain.clone(); c.map = hole; c.alphaTest = kind === 'needles' ? 0.15 : 0.45; c.colorWrite = false; cut[kind].set(hole, c); }
      const cast = hole ? cut[kind].get(hole) : plain;
      o.material = Array.isArray(o.material) ? o.material.map(() => cast) : cast;
    });
    const target = renderer.getRenderTarget(), auto = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setRenderTarget(this.target);
    renderer.render(group, this.camera);
    if (thin.length) {
      const { width, height } = this.target, again = new Set(thin);
      renderer.autoClear = false;
      for (const [o] of swapped) o.visible &&= again.has(o);
      for (const aside of [-0.25, 0.25, 0.5]) { this.camera.setViewOffset(width, height, aside, aside, width, height); renderer.render(group, this.camera); }
      this.camera.clearViewOffset();
    }
    this.uniforms.sunOn.value = 1;
    renderer.setRenderTarget(target);
    renderer.autoClear = auto;
    for (const [o, material, visible] of swapped) { o.material = material; o.visible = visible; }
    for (const c of [plain, ...cut.leaves.values(), ...cut.needles.values()]) c.dispose();
  }

  dispose() { this.target.dispose(); this.depth.dispose(); }
}
