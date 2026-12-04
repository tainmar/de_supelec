// Builds three.js meshes from the BSP: textured, lightmapped (baked GoldSrc lightmaps) and
// grouped per material. Brush entities get their own meshes (breakable glass can disappear).

import * as THREE from '/vendor/three.module.js';
import { computeLightmapLayout } from '/shared/bsp.js';
import { generateTexture, isNoDraw, isSky, baseTextureName } from './textures.js';
import { PHOTO, photoMaterial } from './materials.js';

// Quake (x fwd, y left, z up) -> three (x, y up, z = -y)
export function q2t(v, out = new THREE.Vector3()) { return out.set(v[0], v[2], -v[1]); }

const ATLAS_W = 2048;

const VERT = /* glsl */`
attribute vec2 lmuv;
attribute vec3 tangentS;
attribute vec3 tangentT;
varying vec2 vUv;
varying vec2 vLm;
varying vec3 vN;
varying vec3 vT;
varying vec3 vB;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vLm = lmuv;
  vN = normal;
  vT = tangentS;
  vB = tangentT;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Linear workflow: albedo (sRGB texture, linearised on fetch) x baked GoldSrc lightmap (linearised),
// plus normal-map relief and a little roughness-driven specular so photo materials read as real surfaces.
const FRAG = /* glsl */`
uniform sampler2D map;
uniform sampler2D lightmap;
uniform sampler2D normalMap;
uniform sampler2D roughMap;
uniform float hasNormal;
uniform float normalStrength;
uniform float specular;
uniform vec3 tint;
uniform vec2 uvScale;
uniform float opacity;
uniform float alphaTest;
uniform float minLight;
uniform float exposure;
varying vec2 vUv;
varying vec2 vLm;
varying vec3 vN;
varying vec3 vT;
varying vec3 vB;
varying vec3 vWorld;
void main() {
  vec2 uv = vUv * uvScale;
  vec4 t = texture2D(map, uv);
  if (t.a < alphaTest) discard;
  vec3 albedo = t.rgb * tint;
  vec3 lm = texture2D(lightmap, vLm).rgb * exposure;
  lm = max(lm, vec3(minLight));
  vec3 Nf = normalize(vN);
  vec3 N = Nf;
  float rough = 0.85;
  if (hasNormal > 0.5) {
    vec3 nm = texture2D(normalMap, uv).xyz * 2.0 - 1.0;
    nm.xy *= normalStrength;
    N = normalize(normalize(vT) * nm.x + normalize(vB) * nm.y + Nf * nm.z);
    rough = texture2D(roughMap, uv).r;
  }
  // relief relative to the flat face, lit from above like most of the map's ceiling lights
  vec3 L = normalize(vec3(0.3, 1.0, 0.2));
  float flat_ = dot(Nf, L) * 0.5 + 0.5;
  float bump = dot(N, L) * 0.5 + 0.5;
  float detail = clamp(bump / max(flat_, 0.15), 0.55, 1.6);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 H = normalize(V + vec3(0.0, 1.0, 0.0));
  float gloss = 1.0 - rough;
  float spec = pow(max(dot(N, H), 0.0), mix(6.0, 90.0, gloss)) * gloss * gloss * specular;
  float lum = dot(lm, vec3(0.299, 0.587, 0.114));
  vec3 col = albedo * lm * detail + vec3(spec) * lum;
  gl_FragColor = vec4(col, t.a * opacity);
}`;

const SKY_VERT = /* glsl */`
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Real sky: equirectangular photo of a partly cloudy sky (Poly Haven, CC0), sampled by view direction.
const SKY_FRAG = /* glsl */`
uniform vec3 camPos;
uniform sampler2D skyMap;
uniform float skyRotate;
uniform float skyIntensity;
varying vec3 vWorld;
void main() {
  vec3 d = normalize(vWorld - camPos);
  float u = fract(atan(d.z, d.x) / 6.2831853 + 0.5 + skyRotate);
  float v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5;
  vec3 c = texture2D(skyMap, vec2(u, max(v, 0.505))).rgb;
  gl_FragColor = vec4(c * skyIntensity, 1.0);
}`;

function buildLightmapAtlas(bsp, layout) {
  // Shelf packing with a 1-luxel border around each block (edge replicated) to avoid bleeding.
  const blocks = [];
  layout.forEach((info, fi) => { if (info) blocks.push({ fi, w: info.width, h: info.height }); });
  blocks.sort((a, b) => b.h - a.h || b.w - a.w);
  let x = 4, y = 0, rowH = 4; // first 4x4 is a white block for unlit faces
  const pos = new Map();
  for (const b of blocks) {
    const bw = b.w + 2, bh = b.h + 2;
    if (x + bw > ATLAS_W) { x = 0; y += rowH; rowH = 0; }
    pos.set(b.fi, { x: x + 1, y: y + 1 });
    x += bw;
    if (bh > rowH) rowH = bh;
  }
  const H = Math.max(4, Math.ceil((y + rowH) / 4) * 4);
  const data = new Uint8Array(ATLAS_W * H * 4);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) data.set([255, 255, 255, 255], (j * ATLAS_W + i) * 4);
  const L = bsp.lighting;
  for (const b of blocks) {
    const info = layout[b.fi];
    const face = bsp.faces[b.fi];
    const p = pos.get(b.fi);
    const w = info.width, h = info.height;
    for (let j = -1; j <= h; j++) {
      const sj = Math.min(h - 1, Math.max(0, j));
      for (let i = -1; i <= w; i++) {
        const si = Math.min(w - 1, Math.max(0, i));
        const src = face.lightofs + (sj * w + si) * 3;
        const dst = ((p.y + j) * ATLAS_W + (p.x + i)) * 4;
        data[dst] = L[src]; data[dst + 1] = L[src + 1]; data[dst + 2] = L[src + 2]; data[dst + 3] = 255;
      }
    }
  }
  const tex = new THREE.DataTexture(data, ATLAS_W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace; // GoldSrc lightmaps are gamma encoded
  tex.needsUpdate = true;
  return { tex, pos, H };
}

export class WorldRenderer {
  constructor(bsp, world, renderer, onProgress = () => {}) {
    this.bsp = bsp;
    this.world = world;
    this.group = new THREE.Group();
    this.breakableMeshes = new Map(); // brushEnt index -> Object3D
    this.lightUniforms = { exposure: { value: 0.85 } };
    const skyTex = new THREE.TextureLoader().load('/client/assets/env/sky_2k.jpg');
    skyTex.colorSpace = THREE.SRGBColorSpace;
    skyTex.minFilter = THREE.LinearFilter; // no mipmaps: avoids a seam where the longitude wraps
    skyTex.generateMipmaps = false;
    skyTex.wrapS = THREE.RepeatWrapping;
    this.skyUniforms = { camPos: { value: new THREE.Vector3() }, skyMap: { value: skyTex }, skyRotate: { value: 0.18 }, skyIntensity: { value: 1.15 } };
    this.textures = new Map();
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
    onProgress('Calcul des lightmaps…');
    const layout = computeLightmapLayout(bsp);
    this.layout = layout;
    const atlas = buildLightmapAtlas(bsp, layout);
    this.atlas = atlas;
    onProgress('Génération des textures…');
    this.build();
  }

  texture(mi) {
    let t = this.textures.get(mi);
    if (t) return t;
    const mt = this.bsp.textures[mi];
    let canvasInfo;
    if (mt.pixels) {
      const cv = document.createElement('canvas');
      cv.width = mt.width; cv.height = mt.height;
      const ctx = cv.getContext('2d');
      const img = ctx.createImageData(mt.width, mt.height);
      img.data.set(mt.pixels);
      ctx.putImageData(img, 0, 0);
      canvasInfo = { canvas: cv, transparent: mt.name.startsWith('{'), light: mt.name.includes('~') };
    } else {
      canvasInfo = generateTexture(mt.name, mt.width, mt.height);
    }
    const tex = new THREE.CanvasTexture(canvasInfo.canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, this.maxAniso);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    const photo = PHOTO[baseTextureName(mt.name)];
    t = { tex, transparent: canvasInfo.transparent, light: canvasInfo.light, name: mt.name, width: mt.width, height: mt.height, photo };
    if (photo) {
      const pm = photoMaterial(photo.id, Math.min(8, this.maxAniso));
      t.tex = pm.color; t.normal = pm.normal; t.rough = pm.rough;
    }
    this.textures.set(mi, t);
    return t;
  }

  material(texInfo, mode) {
    // mode: 'opaque' | 'alphatest' | {blend: opacity}
    const ph = texInfo.photo;
    const uniforms = {
      map: { value: texInfo.tex },
      lightmap: { value: this.atlas.tex },
      normalMap: { value: texInfo.normal || this.atlas.tex },
      roughMap: { value: texInfo.rough || this.atlas.tex },
      hasNormal: { value: texInfo.normal ? 1 : 0 },
      normalStrength: { value: ph ? ph.normal ?? 1 : 1 },
      specular: { value: ph ? ph.spec ?? 0.15 : 0.1 },
      tint: { value: new THREE.Vector3(...(ph ? ph.tint : [1, 1, 1])) },
      uvScale: { value: ph ? new THREE.Vector2(texInfo.width / ph.size, texInfo.height / ph.size) : new THREE.Vector2(1, 1) },
      opacity: { value: 1 },
      alphaTest: { value: 0 },
      minLight: { value: texInfo.light ? 1.4 : 0.0 },
      exposure: this.lightUniforms.exposure,
    };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG });
    if (mode === 'alphatest' || texInfo.transparent) {
      uniforms.alphaTest.value = 0.5;
      mat.side = THREE.DoubleSide;
    }
    if (typeof mode === 'object') {
      uniforms.opacity.value = mode.blend;
      uniforms.specular.value = 0.9;
      mat.transparent = true;
      mat.depthWrite = false;
      mat.side = THREE.DoubleSide;
    }
    return mat;
  }

  // Collect faces for one model into geometry batches keyed by texture.
  buildModel(modelIndex, mode, offset) {
    const bsp = this.bsp;
    const m = bsp.models[modelIndex];
    const batches = new Map();
    const skyBatch = { pos: [], idx: [] };
    for (let fi = m.firstface; fi < m.firstface + m.numfaces; fi++) {
      const face = bsp.faces[fi];
      const ti = bsp.texinfo[face.texinfo];
      const mt = bsp.textures[ti.miptex];
      if (!mt) continue;
      const name = mt.name;
      const info = this.layout[fi];
      const indices = info ? info.indices : null;
      const verts = indices || (() => {
        const out = [];
        for (let i = 0; i < face.numedges; i++) {
          const se = bsp.surfedges[face.firstedge + i];
          out.push(se >= 0 ? bsp.edges[se * 2] : bsp.edges[-se * 2 + 1]);
        }
        return out;
      })();
      if (verts.length < 3) continue;

      // Winding: make triangle normals agree with the face plane normal. GoldSrc faces often start
      // with collinear vertices (edge splits), so use the whole polygon's Newell normal, not the
      // first triangle (whose sign is noise when it is degenerate -> culled faces = holes).
      const pn = face.planenum * 3;
      const sgn = face.side ? -1 : 1;
      const nx = bsp.planeNormals[pn] * sgn, ny = bsp.planeNormals[pn + 1] * sgn, nz = bsp.planeNormals[pn + 2] * sgn;
      const V = (k) => [bsp.vertices[verts[k] * 3] + offset[0], bsp.vertices[verts[k] * 3 + 1] + offset[1], bsp.vertices[verts[k] * 3 + 2] + offset[2]];
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < verts.length; k++) {
        const p = V(k), q = V((k + 1) % verts.length);
        cx += (p[1] - q[1]) * (p[2] + q[2]);
        cy += (p[2] - q[2]) * (p[0] + q[0]);
        cz += (p[0] - q[0]) * (p[1] + q[1]);
      }
      const flip = cx * nx + cy * ny + cz * nz < 0;

      if (isSky(name)) {
        const base = skyBatch.pos.length / 3;
        for (let k = 0; k < verts.length; k++) { const p = V(k); skyBatch.pos.push(p[0], p[2], -p[1]); }
        for (let k = 1; k < verts.length - 1; k++) {
          if (flip) skyBatch.idx.push(base, base + k + 1, base + k); else skyBatch.idx.push(base, base + k, base + k + 1);
        }
        continue;
      }
      if (isNoDraw(name)) continue;

      let batch = batches.get(ti.miptex);
      if (!batch) { batch = { pos: [], uv: [], lm: [], idx: [], nrm: [], ts: [], tt: [] }; batches.set(ti.miptex, batch); }
      const base = batch.pos.length / 3;
      const lp = info ? this.atlas.pos.get(fi) : null;
      // tangent frame in three.js space: s axis, and -t axis (v = -t)
      const sl = Math.hypot(ti.s[0], ti.s[1], ti.s[2]) || 1, tl = Math.hypot(ti.t[0], ti.t[1], ti.t[2]) || 1;
      // Photo materials tile by real-world size, so undo the mapper's per-face texture scale for them.
      const photo = PHOTO[baseTextureName(name)];
      const su = photo ? 1 / sl : 1, tu = photo ? 1 / tl : 1;
      const tsx = ti.s[0] / sl, tsy = ti.s[2] / sl, tsz = -ti.s[1] / sl;
      const ttx = -ti.t[0] / tl, tty = -ti.t[2] / tl, ttz = ti.t[1] / tl;
      for (let k = 0; k < verts.length; k++) {
        const vi = verts[k];
        const x = bsp.vertices[vi * 3], y = bsp.vertices[vi * 3 + 1], z = bsp.vertices[vi * 3 + 2];
        const s = x * ti.s[0] + y * ti.s[1] + z * ti.s[2] + ti.s[3];
        const t = x * ti.t[0] + y * ti.t[1] + z * ti.t[2] + ti.t[3];
        batch.pos.push(x + offset[0], z + offset[2], -(y + offset[1]));
        batch.uv.push((s * su) / mt.width, (-t * tu) / mt.height);
        batch.nrm.push(nx, nz, -ny);
        batch.ts.push(tsx, tsy, tsz);
        batch.tt.push(ttx, tty, ttz);
        if (lp) {
          const lu = (lp.x + (s - info.texturemins[0] + 8) / 16) / ATLAS_W;
          const lv = (lp.y + (t - info.texturemins[1] + 8) / 16) / this.atlas.H;
          batch.lm.push(lu, lv);
        } else {
          batch.lm.push(2 / ATLAS_W, 2 / this.atlas.H);
        }
      }
      for (let k = 1; k < verts.length - 1; k++) {
        if (flip) batch.idx.push(base, base + k + 1, base + k); else batch.idx.push(base, base + k, base + k + 1);
      }
    }

    const group = new THREE.Group();
    for (const [mi, batch] of batches) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(batch.pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
      g.setAttribute('lmuv', new THREE.Float32BufferAttribute(batch.lm, 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(batch.nrm, 3));
      g.setAttribute('tangentS', new THREE.Float32BufferAttribute(batch.ts, 3));
      g.setAttribute('tangentT', new THREE.Float32BufferAttribute(batch.tt, 3));
      g.setIndex(batch.idx);
      g.computeBoundingSphere();
      g.computeBoundingBox();
      const tex = this.texture(mi);
      const mesh = new THREE.Mesh(g, this.material(tex, mode));
      if (typeof mode === 'object') mesh.renderOrder = 2;
      else if (tex.transparent || mode === 'alphatest') mesh.renderOrder = 1;
      group.add(mesh);
    }
    if (skyBatch.idx.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(skyBatch.pos, 3));
      g.setIndex(skyBatch.idx);
      g.computeBoundingSphere();
      const mat = new THREE.ShaderMaterial({ uniforms: this.skyUniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG });
      const mesh = new THREE.Mesh(g, mat);
      group.add(mesh);
    }
    return group;
  }

  build() {
    this.group.add(this.buildModel(0, 'opaque', [0, 0, 0]));
    for (const ent of this.world.brushEnts) {
      if (!ent.visible) continue;
      let mode = 'opaque';
      // rendermode: 0 normal, 1 color, 2 texture (translucent), 3 glow, 4 solid (alpha test), 5 additive
      if (ent.rendermode === 4) mode = 'alphatest';
      else if (ent.rendermode === 2 || ent.rendermode === 5 || ent.rendermode === 1) {
        const amt = Math.max(0, Math.min(255, ent.renderamt)) / 255;
        if (amt <= 0.01) continue;
        mode = { blend: Math.max(0.25, amt) };
      }
      const obj = this.buildModel(ent.model, mode, ent.origin);
      if (ent.breakable) this.breakableMeshes.set(ent.index, obj);
      this.group.add(obj);
    }
  }

  setBroken(index, broken) {
    const m = this.breakableMeshes.get(index);
    if (m) m.visible = !broken;
  }

  update(camera) {
    this.skyUniforms.camPos.value.copy(camera.position);
  }
}
