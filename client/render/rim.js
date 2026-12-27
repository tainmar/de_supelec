// A thin light on the edge of living players, so that they stand out from the setting: red on enemies, pale blue
// on friends. It is part of the shading of the body: it never shows through a wall.

import * as THREE from '/vendor/three.module.js';

const ENEMY = new THREE.Color(1.0, 0.13, 0.06);
const FRIEND = new THREE.Color(0.16, 0.26, 0.42);
const NONE = new THREE.Color(0, 0, 0);

const colors = { 1: { value: NONE.clone() }, 2: { value: NONE.clone() } }; // by team, shared by all its bodies
const rimmed = new Map(); // material of the model -> the same with a rim

function withRim(material, team) {
  let m = rimmed.get(material);
  if (m) return m;
  m = material.clone();
  m.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = colors[team];
    shader.fragmentShader = 'uniform vec3 rimColor;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      {
        // wider far away, where the edge of a body is less than a pixel
        float far = smoothstep(300.0, 1600.0, length(vViewPosition));
        float edge = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        outgoingLight += rimColor * pow(edge, mix(2.6, 1.1, far)) * mix(0.8, 1.0, far);
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'rim';
  rimmed.set(material, m);
  return m;
}

// Call it on a new model, before it is given a weapon.
export function addRim(root, team) {
  if (!colors[team]) return;
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => withRim(m, team)) : withRim(o.material, team);
  });
}

// Spectators see both teams without a rim.
export function setRimView(myTeam) {
  for (const team of [1, 2]) colors[team].value.copy(myTeam !== 1 && myTeam !== 2 ? NONE : team === myTeam ? FRIEND : ENEMY);
}
