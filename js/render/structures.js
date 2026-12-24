// Bases + field structures, merged into a few draw calls:
// toon body, unlit "glow" trim, outline shell, and crisp crease lines.

import * as THREE from 'three';
import { toonMaterial, outlineMaterial, smoothHullGeometry, mergeGeometries, paint } from './toon.js';

function pieceMatrix(p) {
  const m = p.m, c = p.c;
  return new THREE.Matrix4().set(
    m[0], m[1], m[2], c[0],
    m[3], m[4], m[5], c[1],
    m[6], m[7], m[8], c[2],
    0, 0, 0, 1,
  );
}

function pieceGeometry(p) {
  if (p.shape === 'cyl') {
    return new THREE.CylinderGeometry(p.he[0], p.he[0], p.he[1] * 2, p.sides || 8);
  }
  if (p.shape === 'cone') return new THREE.CylinderGeometry(p.top, p.he[0], p.he[1] * 2, p.sides || 6);
  if (p.shape === 'prism') {
    // Triangle across X, extruded along Z.
    const [w, h, l] = p.he;
    const v = [[-w, -h, l], [w, -h, l], [0, h, l], [-w, -h, -l], [w, -h, -l], [0, h, -l]];
    const F = [[0, 1, 2], [4, 3, 5], [0, 2, 5], [0, 5, 3], [1, 4, 5], [1, 5, 2], [0, 3, 4], [0, 4, 1]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(F.flat().flatMap((i) => v[i]), 3));
    g.computeVertexNormals();
    return g;
  }
  return new THREE.BoxGeometry(p.he[0] * 2, p.he[1] * 2, p.he[2] * 2);
}

export function buildStructures(world) {
  const body = [], glow = [], hull = [], edgePos = [];
  for (const p of world.pieces) {
    const M = pieceMatrix(p);
    const g = pieceGeometry(p);
    const hg = smoothHullGeometry(g);
    const eg = new THREE.EdgesGeometry(g, 25);
    g.applyMatrix4(M);
    paint(g, p.color);
    (p.glow ? glow : body).push(g);
    // Skip outlines on tiny trim pieces (they'd just be blobs of ink).
    if (!p.glow && Math.min(p.he[0], p.he[1], p.he[2]) > 0.25) {
      hg.applyMatrix4(M);
      hull.push(hg);
    }
    eg.applyMatrix4(M);
    const a = eg.attributes.position.array;
    for (let i = 0; i < a.length; i++) edgePos.push(a[i]);
  }

  const group = new THREE.Group();

  const bodyMesh = new THREE.Mesh(mergeGeometries(body), toonMaterial({ vertexColors: true }));
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  if (glow.length) {
    const glowMesh = new THREE.Mesh(mergeGeometries(glow), new THREE.MeshBasicMaterial({ vertexColors: true }));
    group.add(glowMesh);
  }

  const hullMesh = new THREE.Mesh(mergeGeometries(hull), outlineMaterial(0x141924, 2.2, 1100));
  group.add(hullMesh);

  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
  const lines = new THREE.LineSegments(eGeo, new THREE.LineBasicMaterial({ color: 0x232a38, transparent: true, opacity: 0.85 }));
  group.add(lines);

  return group;
}
