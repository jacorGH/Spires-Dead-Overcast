// Terrain mesh: same grid as physics, banded toon colouring done in-shader
// (meadow / dry valley / rock on steep faces / snow up high) + faint contour
// lines that help you read slopes at speed.

import * as THREE from 'three';
import { toonMaterial, outlineMaterial } from './toon.js';

// snowLine: height (m) above which flat ground turns to snow.
// theme: a palette from maps.js (null = the green highlands).
// tint(x, z) -> [glass 0..1, seam 0..1]: dark mirror ground, and glowing cracks.
export function buildTerrainMesh(terrain, { snowLine = 140, theme = null, tint = null, sky = 0x8c96a5 } = {}) {
  const { n, seg, cell, half, h } = terrain;
  const pos = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3;
      pos[k] = -half + i * cell;
      pos[k + 1] = h[j * n + i];
      pos[k + 2] = -half + j * cell;
    }
  }
  const idx = new Uint32Array(seg * seg * 6);
  let o = 0;
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx[o++] = a; idx[o++] = c; idx[o++] = b;
      idx[o++] = b; idx[o++] = c; idx[o++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  if (tint) {
    const tt = new Float32Array(n * n * 2);
    for (let k = 0; k < n * n; k++) { const t = tint(pos[k * 3], pos[k * 3 + 2]); tt[k * 2] = t[0]; tt[k * 2 + 1] = t[1]; }
    geo.setAttribute('aTint', new THREE.BufferAttribute(tt, 2));
  }
  const P = theme || {
    a: [0.40, 0.56, 0.27], b: [0.49, 0.65, 0.31], dry: [0.74, 0.69, 0.45], rock: [0.55, 0.50, 0.45], steep: [0.42, 0.39, 0.37],
    snow: [0.94, 0.96, 0.99], fringe: [0.86, 0.90, 0.95], glass: [0.6, 0.8, 0.9], seam: [1, 0.23, 0.19],
  };
  const pal = ['a', 'b', 'dry', 'rock', 'steep', 'snow', 'fringe', 'glass', 'seam'].map((k) => new THREE.Vector3(...P[k].map((v) => Math.pow(v, 2.2))));
  const mat = toonMaterial({ color: 0xffffff });
  const uSnow = { value: snowLine };   // kept so the editor can move the snow line live
  const uSeam = { value: 1 };
  const uSkyC = { value: new THREE.Color(sky) };
  mat.customProgramCacheKey = () => `terrain${tint ? 'T' : ''}`;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = uSnow;
    sh.uniforms.uPal = { value: pal };
    sh.uniforms.uSeam = uSeam;
    sh.uniforms.uSkyC = uSkyC;
    sh.uniforms.uCut = { value: new THREE.Vector2(...(P.cut || [0.80, 0.66])) };
    if (tint) { sh.vertexShader = `#define TINTED\n${sh.vertexShader}`; sh.fragmentShader = `#define TINTED\n${sh.fragmentShader}`; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        varying vec3 vWNrm;
        #ifdef TINTED
          attribute vec2 aTint;
          varying vec2 vTint;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWNrm = normalize(mat3(modelMatrix) * objectNormal);
        #ifdef TINTED
          vTint = aTint;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        varying vec3 vWNrm;
        uniform float uSnow, uSeam;
        uniform vec3 uPal[9];
        uniform vec3 uSkyC;
        uniform vec2 uCut;
        #ifdef TINTED
          varying vec2 vTint;
        #endif
        vec3 terrainColor() {
          float h = vWPos.y;
          float up = normalize(vWNrm).y;
          float n = sin(vWPos.x * 0.021) * sin(vWPos.z * 0.017)
                  + 0.5 * sin(vWPos.x * 0.057 + vWPos.z * 0.041)
                  + 0.25 * sin(vWPos.x * 0.13 - vWPos.z * 0.11);
          vec3 c = n > 0.3 ? uPal[0] : uPal[1];
          if (h < 6.0 + n * 5.0) c = uPal[2];
          if (up < uCut.x + n * 0.03) c = uPal[3];
          if (up < uCut.y) c = uPal[4];
          if (h > uSnow + n * 20.0 && up > 0.58) c = uPal[5];
          else if (h > uSnow - 14.0 + n * 20.0 && up > 0.8) c = mix(c, uPal[6], 0.6); // patchy snow fringe
          #ifdef TINTED
            if (vTint.x > 0.5) {
              // Melted-glass road / lake ice: dark, and it mirrors the sky at a glance angle.
              vec3 V = normalize(cameraPosition - vWPos);
              float fr = pow(1.0 - max(dot(V, normalize(vWNrm)), 0.0), 3.0);
              float crack = abs(sin(vWPos.x * 0.21 + 2.0 * sin(vWPos.z * 0.09)) * sin(vWPos.z * 0.17 + 1.6 * sin(vWPos.x * 0.11)));
              c = mix(uPal[7], uSkyC, floor(min(0.68, fr * 1.1) * 6.0) / 6.0);
              if (crack < 0.025) c = mix(c, uPal[8], 0.55);
              if (vTint.x < 0.62) c = uPal[7] * 0.55;                     // inked edge
              return c;
            }
          #endif
          // contour lines every 12 m, fading with distance
          float ch = h / 12.0;
          float line = 1.0 - min(abs(fract(ch - 0.5) - 0.5) / max(fwidth(ch), 1e-4), 1.0);
          float dist = length(vWPos - cameraPosition);
          line *= 1.0 - smoothstep(60.0, 260.0, dist);
          c *= 1.0 - line * 0.16;
          return c;
        }`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse * terrainColor(), opacity );')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef TINTED
          if (vTint.y > 0.5) { totalEmissiveRadiance += uPal[8] * uSeam * (vTint.y > 0.72 ? 1.0 : 0.35); }
        #endif`);
  };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.frustumCulled = false;

  const outline = new THREE.Mesh(geo, outlineMaterial(0x1a2130, 1.5, 650));
  outline.frustumCulled = false;

  const group = new THREE.Group();
  group.add(mesh, outline);
  group.userData.uSnow = uSnow;
  group.userData.uSeam = uSeam;
  group.userData.geo = geo;
  return group;
}

// Map editor: push new heights into an existing terrain mesh.
// rect = [i0, j0, i1, j1] grid range to refresh quickly (normals by central
// differences); omit it for a full refresh with proper face normals.
export function refreshTerrainMesh(group, terrain, rect = null) {
  const geo = group.userData.geo;
  const { n, h, cell } = terrain;
  const pos = geo.attributes.position.array;
  if (!rect) {
    for (let k = 0; k < n * n; k++) pos[k * 3 + 1] = h[k];
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return;
  }
  const nrm = geo.attributes.normal.array;
  const [i0, j0, i1, j1] = rect.map((v) => Math.max(0, Math.min(n - 1, v)));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i;
      pos[k * 3 + 1] = h[k];
      const hl = h[j * n + Math.max(0, i - 1)], hr = h[j * n + Math.min(n - 1, i + 1)];
      const hd = h[Math.max(0, j - 1) * n + i], hu = h[Math.min(n - 1, j + 1) * n + i];
      let nx = hl - hr, ny = 2 * cell, nz = hd - hu;
      const L = Math.hypot(nx, ny, nz);
      nrm[k * 3] = nx / L; nrm[k * 3 + 1] = ny / L; nrm[k * 3 + 2] = nz / L;
    }
  }
  geo.attributes.position.needsUpdate = true;
  geo.attributes.normal.needsUpdate = true;
}
