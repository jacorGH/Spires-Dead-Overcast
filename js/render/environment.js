// Sky, sun, clouds, distant mountains, rocks and trees.

import * as THREE from 'three';
import { toonMaterial, outlineMaterial, smoothHullGeometry, mergeGeometries, paint } from './toon.js';
import { mulberry32 } from '../noise.js';

export const PALETTE = {
  skyTop: new THREE.Color(0x3d7fd9),
  horizon: new THREE.Color(0xcfe3f2),
  ground: new THREE.Color(0x8fa3b3),
  sun: true,
};
// The Dead Overcast: a low grey lid of cloud, no sun disc.
export const STORM = {
  skyTop: new THREE.Color(0x2b313d),
  horizon: new THREE.Color(0x8c96a5),
  ground: new THREE.Color(0x4d5562),
  sun: false,
};
export const SUN_DIR = new THREE.Vector3(0.55, 0.72, 0.42).normalize();
// A big pale moon hanging over the far end of the map (after the key art).
export const MOON_DIR = new THREE.Vector3(-0.32, 0.36, -0.88).normalize();

export function buildSky(pal = PALETTE) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: pal.skyTop.clone() },
      uHorizon: { value: pal.horizon.clone() },
      uBottom: { value: pal.ground.clone() },
      uSun: { value: pal.sunDir || SUN_DIR },
      uSunOn: { value: pal.sun ? 1 : 0 },
      uMoon: { value: MOON_DIR },
      uFlash: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTop, uHorizon, uBottom, uSun;
      uniform float uSunOn, uFlash;
      uniform vec3 uMoon;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uTop, smoothstep(0.02, 0.5, h));
        col = mix(col, uBottom, smoothstep(0.0, -0.15, h));
        float s = dot(d, normalize(uSun));
        col = mix(col, vec3(1.0, 0.98, 0.9), step(0.9965, s) * uSunOn);        // hard sun disc
        col = mix(col, col * 1.12 + 0.04, step(0.985, s) * (1.0 - step(0.9965, s)) * uSunOn); // toon halo ring
        col += vec3(0.75, 0.8, 0.95) * uFlash * smoothstep(-0.1, 0.6, h);  // lightning in the cloud
        // Moon: hard-edged toon disc with a shaded crescent and a few crater blotches.
        vec3 md = normalize(uMoon);
        float mdot = dot(d, md);
        if (uSunOn > 0.5 && mdot > 0.975) {
          vec3 rgt = normalize(cross(md, vec3(0.0, 1.0, 0.0)));
          vec3 upv = cross(rgt, md);
          vec2 uv = vec2(dot(d, rgt), dot(d, upv)) / sqrt(1.0 - 0.975 * 0.975);
          float r = min(length(uv), 1.0);
          vec3 nrm = normalize(vec3(uv, sqrt(max(0.0, 1.0 - r * r))));
          vec3 mc = vec3(0.80, 0.86, 0.96);
          mc *= mix(0.72, 1.0, step(0.2, dot(nrm, normalize(vec3(0.55, 0.45, 0.7)))));
          float cr = sin(uv.x * 9.0 + 1.3) * sin(uv.y * 7.0 + 0.4) + 0.6 * sin(uv.x * 17.0 - uv.y * 13.0);
          mc *= cr > 0.85 ? 0.86 : 1.0;
          col = mix(col, mc, 0.9);
          col = mix(col, col * 0.75, step(0.93, r));   // inked rim
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

export function buildClouds(storm = false) {
  const rnd = mulberry32(7);
  const parts = [], hulls = [];
  const count = storm ? 60 : 16;
  for (let c = 0; c < count; c++) {
    const a = rnd() * Math.PI * 2, r = (storm ? 0 : 300) + rnd() * (storm ? 1900 : 1300);
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, cy = storm ? 250 + rnd() * 50 : 330 + rnd() * 120;
    const blobs = 4 + Math.floor(rnd() * 4);
    for (let b = 0; b < blobs; b++) {
      const s = (storm ? 30 : 18) + rnd() * (storm ? 40 : 26);
      const g = new THREE.IcosahedronGeometry(1, 0);
      const M = new THREE.Matrix4().compose(
        new THREE.Vector3(cx + (rnd() - 0.5) * 90, cy + (rnd() - 0.3) * 14, cz + (rnd() - 0.5) * 50),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6, 0)),
        new THREE.Vector3(s * 1.4, s * 0.62, s),
      );
      const hg = smoothHullGeometry(g);
      g.applyMatrix4(M); hg.applyMatrix4(M);
      parts.push(paint(g, storm ? (rnd() < 0.5 ? 0x5a6270 : 0x6b7381) : 0xffffff)); hulls.push(hg);
    }
  }
  const group = new THREE.Group();
  const mat = toonMaterial({ vertexColors: true, flatShading: true, emissive: storm ? 0x2a2f38 : 0x8a96a8 });
  group.add(new THREE.Mesh(mergeGeometries(parts), mat));
  group.add(new THREE.Mesh(mergeGeometries(hulls), outlineMaterial(storm ? 0x1d222b : 0x5c6b80, 1.5, 3000)));
  return group;
}

// The enemy Spire: a colossal black spike driven into the far end of the valley.
// It sits beyond the playable area and looms larger as you push north.
export function buildEnemySpire(x, z) {
  const group = new THREE.Group();
  group.position.set(x, -40, z);
  group.rotation.set(0.12, 0.4, -0.06);
  const body = new THREE.Mesh(new THREE.ConeGeometry(85, 900, 6, 8).translate(0, 450, 0), toonMaterial({ color: 0x15181f, flatShading: true }));
  const shards = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const sh = new THREE.ConeGeometry(18 + i * 3, 220 + i * 40, 5).translate(0, 110 + i * 20, 0);
    sh.rotateZ(0.35); sh.rotateY(a); sh.translate(Math.cos(a) * 70, 0, Math.sin(a) * 70);
    shards.push(sh);
  }
  const shardMesh = new THREE.Mesh(mergeGeometries(shards.map((g) => g.toNonIndexed())), toonMaterial({ color: 0x1d2129, flatShading: true }));
  group.add(body, shardMesh);
  group.add(new THREE.Mesh(smoothHullGeometry(body.geometry), outlineMaterial(0x05060a, 2, 4000)));
  // Glowing red seams.
  const glow = new THREE.MeshBasicMaterial({ color: 0xff3b30, fog: false });
  for (let i = 0; i < 4; i++) {
    const y = 120 + i * 170;
    const r = 85 * (1 - y / 900) + 1.5;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 2.2 + (3 - i) * 0.6, 3, 6), glow);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    group.add(ring);
  }
  const tip = new THREE.Mesh(new THREE.OctahedronGeometry(14, 0), glow);
  tip.position.y = 905;
  group.add(tip);
  group.userData.glow = glow;
  return group;
}

export function buildFarMountains() {
  const rnd = mulberry32(21);
  const parts = [];
  const low = new THREE.Color(0x6d7f98), snow = new THREE.Color(0xe9eff6);
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rnd() * 0.1;
    const d = 1500 + rnd() * 900;
    const hgt = 260 + rnd() * 420, rad = 260 + rnd() * 300;
    const g = new THREE.ConeGeometry(rad, hgt, 5 + Math.floor(rnd() * 3), 2);
    g.translate(0, hgt / 2 - 60, 0);
    g.rotateY(rnd() * 6);
    g.translate(Math.cos(a) * d, 0, Math.sin(a) * d);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      const t = (p.getY(k) + 60) / hgt;
      const c = t > 0.55 ? snow : low;
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g.toNonIndexed());
  }
  const geo = mergeGeometries(parts);
  const mesh = new THREE.Mesh(geo, toonMaterial({ vertexColors: true, flatShading: true }));
  // Big ground plane so you never see "under" the world from high up.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2).translate(0, -40, 0),
    new THREE.MeshBasicMaterial({ color: 0x7d9468 }),
  );
  const group = new THREE.Group();
  group.add(mesh, ground);
  return group;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

export function buildRocks(rocks) {
  const g = new THREE.DodecahedronGeometry(1, 0);
  const mat = toonMaterial({ color: 0x8c837b, flatShading: true });
  const mesh = new THREE.InstancedMesh(g, mat, rocks.length);
  const hull = new THREE.InstancedMesh(smoothHullGeometry(g), outlineMaterial(0x1a1f2a, 1.8, 600), rocks.length);
  rocks.forEach((r, i) => {
    _e.set(0.3 * Math.sin(i), r.rot, 0.2 * Math.cos(i * 3));
    _m.compose(_v.set(r.x, r.y, r.z), _q.setFromEuler(_e), _s.set(r.r, r.r * r.squash, r.r * 1.1));
    mesh.setMatrixAt(i, _m); hull.setMatrixAt(i, _m);
  });
  mesh.castShadow = true; mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh, hull);
  return group;
}

export function buildTrees(trees) {
  const trunk = paint(new THREE.CylinderGeometry(0.32, 0.5, 3, 5).translate(0, 1.5, 0), 0x6b4a33);
  const c1 = paint(new THREE.ConeGeometry(3.0, 6, 7).translate(0, 5.2, 0), 0x2f6b3a);
  const c2 = paint(new THREE.ConeGeometry(2.1, 4.6, 7).translate(0, 8.0, 0), 0x3f8a46);
  const geo = mergeGeometries([trunk, c1, c2]);
  const hullGeo = mergeGeometries([smoothHullGeometry(c1), smoothHullGeometry(c2)]);
  const mesh = new THREE.InstancedMesh(geo, toonMaterial({ vertexColors: true, flatShading: true }), trees.length);
  const hull = new THREE.InstancedMesh(hullGeo, outlineMaterial(0x14201a, 1.8, 600), trees.length);
  trees.forEach((t, i) => {
    _m.compose(_v.set(t.x, t.y - 0.3, t.z), _q.setFromEuler(_e.set(0, i * 2.39, 0)), _s.set(t.s, t.s, t.s));
    mesh.setMatrixAt(i, _m); hull.setMatrixAt(i, _m);
  });
  mesh.castShadow = true; mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh, hull);
  return group;
}
