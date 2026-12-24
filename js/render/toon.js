// Toon materials + screen-space "shell" outlines (inverted hull).
// The look: 3-band hard cel shading, dark constant-width silhouettes.

import * as THREE from 'three';

// Shared uniforms so every outline updates on resize / quality change.
export const OUTLINE_SHARED = {
  uResolution: { value: new THREE.Vector2(1, 1) },
  uPx: { value: 1 },
};

let _gradient = null;
export function gradientMap() {
  if (_gradient) return _gradient;
  // dark / mid / lit — hard steps, no blending.
  const data = new Uint8Array([
    96, 96, 96, 255,
    176, 176, 176, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _gradient = tex;
  return tex;
}

export function toonMaterial(opts = {}) {
  // three's toon material has no flatShading option in its constructor, but the
  // shader supports it: set it afterwards so rocks, clouds and Spires get facets.
  const { flatShading = false, ...rest } = opts;
  const m = new THREE.MeshToonMaterial({ gradientMap: gradientMap(), ...rest });
  if (flatShading) m.flatShading = true;
  return m;
}

const OUTLINE_VERT = /* glsl */`
  uniform float uThickness;
  uniform float uFadeFar;
  uniform vec2 uResolution;
  uniform float uPx;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vec4 pos = vec4(position, 1.0);
    vec3 nrm = normal;
    #ifdef USE_INSTANCING
      pos = instanceMatrix * pos;
      nrm = mat3(instanceMatrix) * nrm;
    #endif
    vec4 mvPosition = modelViewMatrix * pos;
    vec3 vn = normalize(normalMatrix * nrm);
    vec4 clip = projectionMatrix * mvPosition;
    vec2 dir = (projectionMatrix * vec4(vn, 0.0)).xy;
    float l = length(dir);
    dir = l > 1e-5 ? dir / l : vec2(0.0);
    float dist = -mvPosition.z;
    float fade = 1.0 - smoothstep(uFadeFar * 0.45, uFadeFar, dist);
    clip.xy += dir * uThickness * uPx * fade * clip.w * 2.0 / uResolution;
    gl_Position = clip;
    #include <fog_vertex>
  }
`;
const OUTLINE_FRAG = /* glsl */`
  uniform vec3 uColor;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    gl_FragColor = vec4(uColor, 1.0);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function outlineMaterial(color = 0x161b26, thicknessPx = 2, fadeFar = 900) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uColor: { value: new THREE.Color(color) },
      uThickness: { value: thicknessPx },
      uFadeFar: { value: fadeFar },
      uResolution: OUTLINE_SHARED.uResolution,
      uPx: OUTLINE_SHARED.uPx,
    },
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: THREE.BackSide,
    fog: true,
  });
}

// Average normals of vertices that share a position, so the hull has no
// cracks at hard edges (box corners become diagonal normals).
export function smoothHullGeometry(geo, keepSkin = false) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const acc = new Map();
  const keys = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
    keys[i] = k;
    let a = acc.get(k);
    if (!a) { a = { x: 0, y: 0, z: 0, seen: new Set() }; acc.set(k, a); }
    // Count each distinct face direction once so corners stay symmetric.
    const nk = `${nor.getX(i).toFixed(2)},${nor.getY(i).toFixed(2)},${nor.getZ(i).toFixed(2)}`;
    if (!a.seen.has(nk)) {
      a.seen.add(nk);
      a.x += nor.getX(i); a.y += nor.getY(i); a.z += nor.getZ(i);
    }
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const a = acc.get(keys[i]);
    const l = Math.hypot(a.x, a.y, a.z) || 1;
    out[i * 3] = a.x / l; out[i * 3 + 1] = a.y / l; out[i * 3 + 2] = a.z / l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', pos.clone());
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  if (geo.index) g.setIndex(geo.index.clone());
  // Skinned hulls bend with the same bones as the body.
  if (keepSkin && geo.attributes.skinIndex) {
    g.setAttribute('skinIndex', geo.attributes.skinIndex.clone());
    g.setAttribute('skinWeight', geo.attributes.skinWeight.clone());
  }
  return g;
}

// Outline for imported (GLB) models: works on skinned meshes too, so the ink
// line bends with the animation. Same constant screen thickness as the rest.
const OUTLINE_SKIN_VERT = /* glsl */`
  uniform float uThickness;
  uniform float uFadeFar;
  uniform vec2 uResolution;
  uniform float uPx;
  #include <common>
  #include <skinning_pars_vertex>
  #include <fog_pars_vertex>
  void main() {
    #include <skinbase_vertex>
    #include <beginnormal_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
    vec3 vn = normalize(normalMatrix * objectNormal);
    vec4 clip = projectionMatrix * mvPosition;
    vec2 dir = (projectionMatrix * vec4(vn, 0.0)).xy;
    float l = length(dir);
    dir = l > 1e-5 ? dir / l : vec2(0.0);
    float dist = -mvPosition.z;
    float fade = 1.0 - smoothstep(uFadeFar * 0.45, uFadeFar, dist);
    clip.xy += dir * uThickness * uPx * fade * clip.w * 2.0 / uResolution;
    gl_Position = clip;
    #include <fog_vertex>
  }
`;
export function modelOutlineMaterial(color = 0x141924, thicknessPx = 2, fadeFar = 900) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uColor: { value: new THREE.Color(color) },
      uThickness: { value: thicknessPx },
      uFadeFar: { value: fadeFar },
      uResolution: OUTLINE_SHARED.uResolution,
      uPx: OUTLINE_SHARED.uPx,
    },
    vertexShader: OUTLINE_SKIN_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: THREE.BackSide,
    fog: true,
  });
}

// Minimal merge (position, normal, optional color). Handles indexed + non-indexed.
export function mergeGeometries(list) {
  let vCount = 0, iCount = 0, hasColor = list.length > 0;
  for (const g of list) {
    vCount += g.attributes.position.count;
    iCount += g.index ? g.index.count : g.attributes.position.count;
    if (!g.attributes.color) hasColor = false;
  }
  const P = new Float32Array(vCount * 3);
  const Nn = new Float32Array(vCount * 3);
  const Cc = hasColor ? new Float32Array(vCount * 3) : null;
  const I = new Uint32Array(iCount);
  let vo = 0, io = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    P.set(g.attributes.position.array.subarray(0, n * 3), vo * 3);
    if (g.attributes.normal) Nn.set(g.attributes.normal.array.subarray(0, n * 3), vo * 3);
    if (Cc) Cc.set(g.attributes.color.array.subarray(0, n * 3), vo * 3);
    if (g.index) {
      const idx = g.index.array;
      for (let k = 0; k < g.index.count; k++) I[io + k] = idx[k] + vo;
      io += g.index.count;
    } else {
      for (let k = 0; k < n; k++) I[io + k] = vo + k;
      io += n;
    }
    vo += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  if (Cc) out.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  out.computeBoundingSphere();
  return out;
}

export function paint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
