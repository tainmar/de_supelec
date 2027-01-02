// What one plays with, and what the star of the campus wears: a sleeveless top, trousers cut under the knee, a band around the head,
// as on the clay of those years. Painted over the clothes of a body of the campus, as the strips of football are; no brand.
import * as THREE from '/vendor/three.module.js';
import { mergeGeometries } from '/vendor/jsm/utils/BufferGeometryUtils.js';
import { canvas, paint } from '../../football/kit.js';
import { dressBody } from '../../render/evening.js';

const tint = (geo, color) => {
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  return geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
};
const between = (a, b, r, color) => {
  const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), geo = new THREE.CylinderGeometry(r, r, way.length(), 7);
  return tint(geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).translate(...from.addScaledVector(way, 0.5)), color);
};

export const HEAD = 19.5; // inches from the hand to the middle of the strings
// The hand is at the origin, the head up, the strings face x.
export function racket(color, second) {
  const ring = new THREE.TorusGeometry(1, 0.075, 6, 28).rotateY(Math.PI / 2).scale(4.2, 6.6, 5.1).translate(0, HEAD, 0), g = new THREE.Group();
  const frame = mergeGeometries([tint(ring, color), between([0, 4, 0], [0, HEAD - 5.6, 2.9], 0.36, second), between([0, 4, 0], [0, HEAD - 5.6, -2.9], 0.36, second), between([0, -3.6, 0], [0, 4.6, 0], 0.66, '#26282c')]);
  // one face for each side: a material that shows both would be one more program to compile
  const strings = mergeGeometries([1, -1].map((side) => new THREE.CircleGeometry(1, 24).rotateY(side * Math.PI / 2).scale(1, 6.4, 4.9).translate(0, HEAD, 0)));
  const map = canvas(128, 128, (c) => { c.strokeStyle = '#f4f1dc'; c.lineWidth = 2.4; for (let i = 0; i <= 12; i++) { const k = i * 128 / 12; c.beginPath(); c.moveTo(k, 0); c.lineTo(k, 128); c.moveTo(0, k); c.lineTo(128, k); c.stroke(); } });
  g.add(new THREE.Mesh(frame, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })),
    new THREE.Mesh(strings, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.75, depthWrite: false })));
  dressBody(g);
  return g;
}

export const BALL = 0.075; // m: more than twice the real one, or it gets lost on a phone
export function ball(unit) {
  return new THREE.Mesh(new THREE.IcosahedronGeometry(BALL * unit, 2), new THREE.MeshBasicMaterial({ color: '#e2ff3a' }));
}

// Two bottles at the back of the court, one just behind the other: nobody else may touch them.
export function bottles(unit) {
  const one = (x, z, color) => [tint(new THREE.CylinderGeometry(0.034, 0.036, 0.2, 10).translate(x, 0.1, z), color), tint(new THREE.CylinderGeometry(0.014, 0.03, 0.05, 8).translate(x, 0.225, z), color), tint(new THREE.CylinderGeometry(0.016, 0.016, 0.022, 8).translate(x, 0.26, z), '#f4f4ee')];
  const mesh = new THREE.Mesh(mergeGeometries([...one(0, 0, '#7fb9d8'), ...one(0.03, 0.14, '#d98a3a')]).scale(unit, unit, unit), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }));
  dressBody(mesh);
  return mesh;
}

const linear = (c) => ({ value: new THREE.Color(c) });
// In centimetres of the pose at rest, which is the same for all the bodies: see football/kit.js. The body is also made that of
// a player: broad shoulders, big arms, the one that holds the racket above all, and cloth that floats around the knees.
const BUILT = /* glsl */`vRest = position;
{
  float side = abs(position.x), y = position.y, along = dot(vec2(side - 21.0, y - 143.0), vec2(0.707, -0.707)), off = dot(vec2(side - 21.0, y - 143.0), vec2(0.707));
  float arm = smoothstep(-6.0, 4.0, along) * smoothstep(-13.0, -8.0, off), more = position.x > 0.0 ? 1.45 : 1.0;
  float big = arm * more * (2.1 * exp(-pow((along - 12.0) / 9.0, 2.0)) + 1.2 * exp(-pow((along - 33.0) / 7.0, 2.0)));
  float chest = (1.0 - arm) * step(110.0, y) * 1.1 * exp(-pow((y - 132.0) / 11.0, 2.0));
  float loose = step(side, 34.0) * smoothstep(34.0, 41.0, y) * (1.0 - smoothstep(62.0, 90.0, y)) * 2.3;
  transformed += normal * (big + chest + loose);
  // the shirt underneath had a collar and buttons
  float smoothed = (1.0 - smoothstep(4.0, 7.0, side)) * smoothstep(110.0, 118.0, y) * step(0.0, position.z);
  vNormal = normalize(mix(vNormal, normalMatrix * mat3(skinMatrix) * normalize(vec3(position.x * 0.07, 0.012 * (y - 130.0), 1.0)), smoothed));
}`;
export function dressStar(root) {
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    paint(o, 'star', { top: linear('#4fa52a'), trim: linear('#f4f4ee'), cut: linear('#f3f1ea'), shoes: linear('#f7f7f4'), tan: linear('#a0663f') }, BUILT, [
      'uniform vec3 top, trim, cut, shoes, tan;\nfloat edge(float at, float v) { float w = max(fwidth(v), 0.05); return smoothstep(at - w, at + w, v); }', /* glsl */`
      {
        float side = abs(vRest.x), y = vRest.y;
        float light = dot(diffuseColor.rgb, vec3(0.33)), folds = clamp(0.84 + 0.4 * light, 0.84, 1.08);
        float along = dot(vec2(side - 21.0, y - 143.0), vec2(0.707, -0.707)), off = dot(vec2(side - 21.0, y - 143.0), vec2(0.707));
        float arm = step(0.0, along) * step(-10.5, off);
        float neck = 150.0 - 7.0 * smoothstep(9.0, 1.0, side) * step(0.0, vRest.z);
        vec3 c = diffuseColor.rgb;
        vec3 skin = tan;
        if (y > 149.2 + 0.17 * max(0.0, side - 6.0) && side < 20.0) discard; // the head and the neck are another piece: head.js
        // no sleeve: the cloth stops on the shoulder, in one line down to under the arm
        float bare = edge(15.6 + 0.12 * max(0.0, 143.0 - y), side) * max(step(121.0, y), arm);
        float cloth = (1.0 - bare) * (1.0 - edge(neck, y));
        vec3 shirt = mix(top, trim, max(edge(neck - 1.5, y) * step(side, 16.0), smoothstep(12.6, 13.0, side) * (1.0 - edge(14.4, side)) * step(y, 126.0)));
        c = mix(c, skin * (0.92 + 0.1 * folds), max(bare * (1.0 - edge(53.5, along)), edge(neck, y) * (1.0 - arm)));
        c = mix(c, skin, arm * edge(53.5, along));
        c *= 1.0 - bare * (0.2 * exp(-pow((along - 6.0) / 1.6, 2.0)) + 0.14 * exp(-pow((along - 23.0) / 2.0, 2.0))); // where one muscle ends and the next begins
        c = mix(c, trim, arm * edge(42.0, along) * (1.0 - edge(53.5, along))); // around the wrist
        c = mix(c, shirt * folds, cloth * edge(86.0, y));
        // the trousers stop under the knee, and there is a good piece of leg before the short socks
        vec3 legs = mix(shoes, mix(trim, mix(skin, cut * folds, edge(37.0, y)), edge(14.0, y)), edge(9.0, y));
        c = mix(c, legs, (1.0 - arm) * step(side, 34.0) * (1.0 - edge(86.0, y)));
        diffuseColor.rgb = c;
      }`]);
  });
}
