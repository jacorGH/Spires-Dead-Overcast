// Draws the movement toys (fields.js) and the signal logs hidden around a map.
// Everything of one kind shares a mesh, so a whole map of toys is ~10 draw calls.

import * as THREE from 'three';
import { toonMaterial, outlineMaterial, smoothHullGeometry, mergeGeometries, paint } from './toon.js';
import { FX_SHARED } from './fx.js';

const GOLD = 0xf2c14e, CYAN = 0x8fe9ff, INK = 0x141924;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();

export class FieldView {
  constructor(scene, world, { warm = 0xffd9a0 } = {}) {
    this.F = world.fields || { cables: [], gates: [], vents: [], pads: [] };
    this.group = new THREE.Group();
    scene.add(this.group);
    this.pulse = new Map();
    if (this.F.cables.length) this.cables();
    if (this.F.gates.length) this.gates();
    if (this.F.vents.length) this.vents(warm);
    if (this.F.pads.length) this.pads();
    this.logs = [];
    for (const l of world.logs || []) this.addLog(l);
  }

  cables() {
    const parts = [];
    for (const c of this.F.cables) {
      for (let i = 1; i < c.pts.length; i++) {
        const a = c.pts[i - 1], b = c.pts[i], L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        const g = new THREE.BoxGeometry(0.16, 0.16, L + 0.1);
        _p.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
        _m.lookAt(new THREE.Vector3(b.x, b.y, b.z), new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(0, 1, 0)).setPosition(_p);
        g.applyMatrix4(_m);
        parts.push(paint(g, i % 2 ? 0x2c323d : GOLD));      // striped, so you can read its direction at speed
      }
    }
    const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.group.add(mesh);
  }

  gates() {
    const n = this.F.gates.length;
    const ring = new THREE.TorusGeometry(1, 0.055, 6, 28), glow = new THREE.TorusGeometry(0.9, 0.028, 4, 28);
    const chev = mergeGeometries([0, 1, 2, 3].map((k) => new THREE.BoxGeometry(0.2, 0.07, 0.05).translate(0, 0.78, 0).rotateZ((k * Math.PI) / 2)));
    this.gRing = new THREE.InstancedMesh(ring, toonMaterial({ color: 0xffffff }), n);
    this.gHull = new THREE.InstancedMesh(smoothHullGeometry(ring), outlineMaterial(INK, 2, 700), n);
    this.gGlow = new THREE.InstancedMesh(glow, new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    this.gChev = new THREE.InstancedMesh(chev, new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    this.F.gates.forEach((g, i) => {
      _m.compose(_p.set(g.x, g.y, g.z), _q.setFromEuler(_e.set(0, g.yaw, 0)), _s.setScalar(g.r));
      for (const q of [this.gRing, this.gHull, this.gGlow, this.gChev]) q.setMatrixAt(i, _m);
      _c.setHex(g.boost ? GOLD : CYAN);
      for (const q of [this.gRing, this.gGlow, this.gChev]) q.setColorAt(i, _c);
    });
    for (const q of [this.gRing, this.gHull, this.gGlow, this.gChev]) { q.frustumCulled = false; this.group.add(q); }
  }
  // Colour one gate (trials and training light the next one up).
  setGate(i, hex, ringHex = hex) {
    if (!this.gRing || i < 0 || i >= this.F.gates.length) return;
    this.gRing.setColorAt(i, _c.setHex(ringHex)); this.gGlow.setColorAt(i, _c.setHex(hex)); this.gChev.setColorAt(i, _c.setHex(hex));
    for (const q of [this.gRing, this.gGlow, this.gChev]) q.instanceColor.needsUpdate = true;
  }
  showGate(i, on) {
    const g = this.F.gates[i];
    _m.compose(_p.set(g.x, g.y, g.z), _q.setFromEuler(_e.set(0, g.yaw, 0)), _s.setScalar(on ? g.r : 0.0001));
    for (const q of [this.gRing, this.gHull, this.gGlow, this.gChev]) { q.setMatrixAt(i, _m); q.instanceMatrix.needsUpdate = true; }
  }
  passed(gate) { const i = this.F.gates.indexOf(gate); if (i >= 0) this.pulse.set(i, 0.4); }

  vents(warm) {
    const per = 54, V = this.F.vents, n = V.length * per;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n * 2), h = new Float32Array(n);
    let k = 0;
    for (const v of V) {
      for (let i = 0; i < per; i++, k++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * v.r * 0.95;
        pos.set([v.x + Math.cos(a) * r, v.y, v.z + Math.sin(a) * r], k * 3);
        seed[k * 2] = Math.random(); seed[k * 2 + 1] = Math.random();
        h[k] = v.h;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
    g.setAttribute('aH', new THREE.BufferAttribute(h, 1));
    this.vU = { uTime: { value: 0 }, uScale: FX_SHARED.uScale, uColor: { value: new THREE.Color(warm) } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.vU, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec2 aSeed; attribute float aH;
        uniform float uTime, uScale;
        varying float vA;
        void main() {
          float f = fract(aSeed.x + uTime * (0.22 + aSeed.y * 0.16));
          vec3 p = position;
          p.y += f * aH;
          float w = f * 6.0 + aSeed.y * 40.0;
          p.x += sin(w + uTime * 2.0) * 1.1; p.z += cos(w * 1.3 + uTime * 1.7) * 1.1;
          vA = sin(3.1416 * f) * 0.75;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((0.5 + aSeed.y * 0.7) * uScale / max(-mv.z, 0.1), 1.0, 60.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; varying float vA;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          if (abs(d.x) > 0.16 || length(d) > 0.5) discard;       // tall streaks: rising air
          gl_FragColor = vec4(uColor, vA);
        }`,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    this.group.add(pts);
    const base = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.07, 4, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff9a3c }), V.length);
    V.forEach((v, i) => base.setMatrixAt(i, _m.compose(_p.set(v.x, v.y + 0.4, v.z), _q.identity(), _s.set(v.r, v.r, v.r))));
    base.frustumCulled = false;
    this.vBase = base;
    this.group.add(base);
  }

  pads() {
    const P = this.F.pads, n = P.length;
    const disc = new THREE.CylinderGeometry(2.6, 2.9, 0.4, 10).translate(0, 0.1, 0);
    const arrow = mergeGeometries([0, 1].map((k) => mergeGeometries([-1, 1].map((s) => new THREE.BoxGeometry(1.5, 0.12, 0.34).rotateY(s * 0.7).translate(s * 0.52, 0.36, -0.7 + k * 1.1)))));
    const a = new THREE.InstancedMesh(disc, toonMaterial({ color: 0x586170 }), n), h = new THREE.InstancedMesh(smoothHullGeometry(disc), outlineMaterial(INK, 2, 700), n);
    const b = new THREE.InstancedMesh(arrow, new THREE.MeshBasicMaterial({ color: GOLD }), n);
    P.forEach((p, i) => {
      _m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(0, p.yaw, 0)), _s.setScalar(1));
      a.setMatrixAt(i, _m); h.setMatrixAt(i, _m); b.setMatrixAt(i, _m);
    });
    a.receiveShadow = true;
    for (const q of [a, h, b]) { q.frustumCulled = false; this.group.add(q); }
    this.padArrow = b;
  }

  addLog(l) {
    const g = new THREE.Group();
    g.position.set(l.x, l.y, l.z);
    const body = new THREE.BoxGeometry(0.9, 0.6, 0.24), b = new THREE.Mesh(body, toonMaterial({ color: 0xf2c14e }));
    const hull = new THREE.Mesh(smoothHullGeometry(body), outlineMaterial(INK, 2, 500));
    const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x141924 }));
    const eye2 = eye.clone(); eye.position.x = -0.22; eye2.position.x = 0.22;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 26, 6, 1, true).translate(0, 13, 0), new THREE.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }));
    const spin = new THREE.Group();
    spin.add(b, hull, eye, eye2);
    g.add(spin, beam);
    this.group.add(g);
    this.logs.push({ l, g, spin });
  }
  hideLog(id) { for (const q of this.logs) if (q.l.id === id) q.g.visible = false; }

  update(dt, t) {
    if (this.vU) this.vU.uTime.value = t;
    if (this.padArrow) this.padArrow.material.color.setHex(Math.sin(t * 7) > 0 ? GOLD : 0xfff1a8);
    for (const q of this.logs) { q.spin.rotation.y = t * 1.6; q.spin.position.y = Math.sin(t * 2.2) * 0.18; }
    if (this.pulse.size) {
      for (const [i, v] of this.pulse) {
        const k = v - dt, g = this.F.gates[i];
        _m.compose(_p.set(g.x, g.y, g.z), _q.setFromEuler(_e.set(0, g.yaw, 0)), _s.setScalar(g.r * (1 + Math.max(0, k) * 0.9)));
        this.gGlow.setMatrixAt(i, _m); this.gGlow.instanceMatrix.needsUpdate = true;
        if (k <= 0) this.pulse.delete(i); else this.pulse.set(i, k);
      }
    }
  }
}
