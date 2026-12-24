// Scenery that only exists because of the story: the thing you carry, the evac
// lift, the pool of sunlight on the ridge, villagers with candles, whatever is
// coming down the mountain behind you.

import * as THREE from 'three';
import { toonMaterial, outlineMaterial, smoothHullGeometry, mergeGeometries, paint } from './toon.js';
import { makeTrooperModel } from '../assets.js';
import { pathAt } from '../stages.js';

const INK = 0x141924, ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
const B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
function solid(parts, px = 2) {
  const geo = mergeGeometries(parts), m = new THREE.Mesh(geo, toonMaterial({ vertexColors: true })), g = new THREE.Group();
  m.castShadow = true;
  g.add(m, new THREE.Mesh(smoothHullGeometry(geo), outlineMaterial(INK, px, 900)));
  return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

// A soft vertical fade, for shafts of light.
function fadeTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d'), k = g.createLinearGradient(0, 0, 0, 128);
  k.addColorStop(0, '#000'); k.addColorStop(0.25, '#777'); k.addColorStop(0.75, '#fff'); k.addColorStop(1, '#555');
  g.fillStyle = k; g.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
}

export class StoryView {
  constructor(scene, world, terrain, combat, fx, C, { spire = null } = {}) {
    Object.assign(this, { scene, world, terrain, combat, fx, C, spire });
    this.cargoMeshes = {}; this.ch = {}; this.t = 0;
    if (world.light) this.buildLight(world.light);
  }

  // ---------------------------------------------------------------- cargo
  cargoMesh(kind) {
    if (this.cargoMeshes[kind]) return this.cargoMeshes[kind];
    const g = new THREE.Group();
    if (kind === 'wren') {
      g.add(solid([paint(at(B(1.1, 0.14, 2.7), 0, 0.12, 0), 0x586170), paint(at(B(0.12, 0.12, 3), -0.48, -0.06, 0), 0xe9ecf2), paint(at(B(0.12, 0.12, 3), 0.48, -0.06, 0), 0xe9ecf2), paint(at(B(1.14, 0.2, 0.5), 0, 0.42, 0.5), 0xf2c14e)], 1.6));
      const m = makeTrooperModel(0x2f7bf6, 0xf2c14e); m.group.rotation.set(-Math.PI / 2, Math.PI, 0); m.group.position.set(0, 0.42, 0.95); m.group.scale.setScalar(0.92);
      const holder = new THREE.Group(); holder.add(m.group); g.add(holder);
    } else if (kind === 'plans') {
      g.add(solid([paint(B(0.7, 0.5, 0.36), 0x3a4250), paint(at(B(0.76, 0.12, 0.4), 0, 0.12, 0), 0xf2c14e), paint(at(B(0.3, 0.08, 0.08), 0, 0.34, 0), 0xc9ced6)], 1.6), new THREE.Mesh(at(B(0.4, 0.14, 0.02), 0, -0.1, -0.19), basic(0x7fe6ff)));
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), basic(0x7fe6ff, { ...ADD, opacity: 0.3 })));
    } else {
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.52, 0), basic(0xc9a2ff)), halo = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), basic(0x9a5cff, { ...ADD, opacity: 0.4 }));
      const rings = solid([paint(new THREE.TorusGeometry(0.72, 0.07, 5, 16), 0xf2c14e), paint(new THREE.TorusGeometry(0.72, 0.07, 5, 16).rotateY(Math.PI / 2), 0x586170)], 1.6);
      g.add(core, halo, rings); g.userData = { core, halo, rings };
    }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 160, 8, 1, true).translate(0, 80, 0), basic(kind === 'core' ? 0xb48aff : kind === 'plans' ? 0x7fe6ff : 0xf2c14e, { ...ADD, opacity: 0.22, fog: false }));
    g.add(beam); g.userData.beam = beam;
    this.scene.add(g);
    this.cargoMeshes[kind] = g;
    return g;
  }
  updateCargo(dt, t, me, firstPerson) {
    const c = this.combat.cargo;
    for (const k of Object.keys(this.cargoMeshes)) this.cargoMeshes[k].visible = false;
    if (!c) return;
    const g = this.cargoMesh(c.kind), u = g.userData, by = c.by, mine = by === me;
    g.visible = !(mine && firstPerson);
    let y = c.y, yaw = t * (c.kind === 'core' ? 1.2 : 0);
    if (by) {
      const bx = Math.sin(by.p.yaw), bz = Math.cos(by.p.yaw);
      g.position.set(by.p.pos.x + bx * 0.75, by.p.pos.y + (c.kind === 'wren' ? 1.75 : 1.5), by.p.pos.z + bz * 0.75); yaw = by.p.yaw;
    } else { if (c.kind === 'core') y += 0.4 + Math.sin(t * 2.4) * 0.15; g.position.set(c.x, y, c.z); if (c.kind === 'wren') yaw = Math.atan2(c.vx || 0, c.vz || 1); }
    g.rotation.y = yaw;
    if (u.core) { u.core.rotation.set(t, t * 1.3, 0); u.halo.scale.setScalar(1 + Math.sin(t * 6) * 0.14); u.rings.rotation.x = t * 0.9; }
    u.beam.visible = !mine;
    if (c.kind === 'core' && Math.random() < 0.7) this.fx.jet.spawn(g.position.x, g.position.y, g.position.z, (Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2, 0.6, 0.4, 0.05, this.C.grav, 0.9, 0, 0);
  }

  // ---------------------------------------------------------------- the evac lift
  evac(on, x, y, z) {
    if (!this.lift) {
      const HULL = 0xc9ced6, BLUE = 0x2f7bf6, DARK = 0x3a4250;
      const g = solid([
        paint(at(B(4.6, 3, 11), 0, 2.4, 0.6), HULL), paint(at(B(4.7, 0.7, 11.1), 0, 3, 0.6), BLUE), paint(at(new THREE.ConeGeometry(2.9, 4, 4).rotateY(Math.PI / 4), 0, 2.2, -6.6, -Math.PI / 2), HULL), paint(at(B(2.6, 1, 2.4), 0, 3.9, -3.9, 0.35), 0x1d2a44),
        paint(at(B(13, 0.5, 3.2), 0, 3.6, 0.4), DARK), paint(at(B(0.5, 3, 2.4), 0, 5, 5.2), BLUE), paint(at(B(7, 0.4, 1.6), 0, 5.8, 5.6), DARK), paint(at(B(0.5, 0.6, 7), -2, 0.3, 0), DARK), paint(at(B(0.5, 0.6, 7), 2, 0.3, 0), DARK),
        ...[[-6, -0.6], [6, -0.6], [-6, 2.4], [6, 2.4]].map(([a, b]) => paint(at(new THREE.CylinderGeometry(1.05, 1.2, 1.7, 9), a, 3.3, b), DARK)),
      ], 2.4);
      const jets = [[-6, -0.6], [6, -0.6], [-6, 2.4], [6, 2.4]].map(([a, b]) => { const j = new THREE.Mesh(new THREE.ConeGeometry(0.8, 4, 8).rotateX(Math.PI).translate(0, -2, 0), basic(0x8fe9ff, { transparent: true, opacity: 0.85 })); j.position.set(a, 2.6, b); g.add(j); return j; });
      const ramp = solid([paint(at(B(3, 0.25, 4.6), 0, 0, 2.2), DARK)], 1.6); ramp.position.set(0, 1.3, 6); ramp.rotation.x = 0.5; g.add(ramp);
      g.userData = { jets }; g.visible = false; this.scene.add(g); this.lift = { g, k: 0, on: false };
    }
    const L = this.lift;
    L.on = on; if (on) { L.x = x; L.y = y; L.z = z; L.k = 0; L.g.visible = true; }
  }
  updateLift(dt, t) {
    const L = this.lift;
    if (!L || !L.g.visible) return;
    L.k = Math.max(0, Math.min(1, L.k + (L.on ? dt / 6 : -dt / 5)));
    const e = 1 - Math.pow(1 - L.k, 3), up = (1 - e) * 120;
    L.g.position.set(L.x + (1 - e) * 90, L.y + 0.9 + up + Math.sin(t * 1.7) * 0.15 * e, L.z + (1 - e) * 150);
    L.g.rotation.set((1 - e) * 0.25, 0.3 + (1 - e) * 0.5, (1 - e) * -0.2);
    for (const j of L.g.userData.jets) { j.scale.y = 0.35 + (1 - e) * 1.2 + Math.random() * 0.25; }
    if (e > 0.7) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.3; this.fx.dust.spawn(L.x, L.y + 0.6, L.z, Math.cos(a) * 16, 1.5, Math.sin(a) * 16, 0.8, 0.8, 2.4, this.C.cloak, 0.6, 1, 1.5); }
    if (!L.on && L.k <= 0) L.g.visible = false;
  }

  // ---------------------------------------------------------------- daylight on the ridge
  buildLight(L) {
    const tex = fadeTexture(), g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 360, 56, 1, true).translate(0, 150, 0), basic(0xfff0c2, { ...ADD, opacity: 0.2, alphaMap: tex, side: THREE.DoubleSide, fog: false }));
    const rays = new THREE.Group();
    for (let i = 0; i < 7; i++) { const w = 26 + (i * 17) % 40, r = new THREE.Mesh(new THREE.PlaneGeometry(w, 420), basic(0xfff0c2, { ...ADD, opacity: 0.05 + (i % 3) * 0.015, alphaMap: tex, side: THREE.DoubleSide, fog: false })); const a = i * 0.9; r.position.set(Math.cos(a) * (60 + i * 26), 170, Math.sin(a) * (60 + i * 26)); r.rotation.set(0, a * 1.7, 0.22); rays.add(r); }
    g.add(shaft, rays); g.position.set(L.x, 0, L.z);
    this.scene.add(g); this.light = { g, shaft, rays, L };
  }

  // The lid tears: a shaft of sunlight falls through the hole.
  tear(x, z, r = 130, secs = 7, top = 330) {
    if (this.sunHole) return;
    const tex = fadeTexture(), g = new THREE.Group(), y = this.terrain.height(x, z) - 8;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1, top, 48, 1, true).translate(0, top / 2, 0), basic(0xfff0c2, { ...ADD, opacity: 0, alphaMap: tex, side: THREE.DoubleSide, fog: false }));
    const heart = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, top, 32, 1, true).translate(0, top / 2, 0), basic(0xfff6da, { ...ADD, opacity: 0, alphaMap: tex, side: THREE.DoubleSide, fog: false }));
    const rays = [];
    for (let i = 0; i < 6; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.16 + (i % 3) * 0.1, top).translate(0, top / 2, 0), basic(0xfff3cc, { ...ADD, opacity: 0, alphaMap: tex, side: THREE.DoubleSide, fog: false })); const a = i * 1.05; q.position.set(Math.cos(a) * (0.3 + (i % 3) * 0.24), 0, Math.sin(a) * (0.3 + (i % 3) * 0.24)); q.rotation.set(0, a * 1.7, 0.05); rays.push(q); g.add(q); }
    g.add(shaft, heart); g.position.set(x, y, z); g.scale.set(1, 1, 1);
    this.scene.add(g); this.sunHole = { g, shaft, heart, rays, r, secs, t: 0 };
  }
  updateTear(dt, t) {
    const H = this.sunHole; if (!H) return;
    H.t += dt;
    const k = Math.min(1, H.t / H.secs), e = 1 - Math.pow(1 - k, 2.2), s = Math.max(0.5, H.r * e);
    H.g.scale.set(s, 1, s);
    const on = Math.min(1, H.t / 1.2);
    // Bright against the storm, then softer as the whole sky lights up.
    const w = on * (1 - 0.62 * k);
    H.shaft.material.opacity = w * (0.24 + Math.sin(t * 0.8) * 0.02); H.heart.material.opacity = w * 0.15;
    H.rays.forEach((q, i) => { q.material.opacity = w * (0.12 + Math.sin(t * 0.6 + i * 2) * 0.05); });
  }

  // ---------------------------------------------------------------- villagers
  walk(on) {
    if (!on || this.walkers) return;
    const W = this.world.marks && this.world.marks.walk;
    if (!W) return;
    const n = 30, body = mergeGeometries([paint(new THREE.ConeGeometry(0.42, 1.35, 7).translate(0, 0.68, 0), 0xffffff), paint(new THREE.SphereGeometry(0.22, 7, 6).translate(0, 1.5, 0), 0xe8c4a0)]);
    const m = new THREE.InstancedMesh(body, toonMaterial({ vertexColors: true }), n), hull = new THREE.InstancedMesh(smoothHullGeometry(body), outlineMaterial(INK, 1.6, 500), n);
    const wax = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.13, 0), basic(0xffe2a0), n), glow = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 1), basic(0xffb347, { ...ADD, opacity: 0.35 }), n);
    const cols = [0x6a5a7a, 0x7a4a44, 0x4f6a5a, 0x54627a, 0x8a7350, 0x5d5f68];
    const list = [];
    for (let i = 0; i < n; i++) { m.setColorAt(i, _c.setHex(cols[i % cols.length])); list.push({ lag: i * 2.3 + (i % 4), side: ((i * 37) % 9) - 4, v: 2.6 + (i % 5) * 0.12, k: 0.78 + ((i * 13) % 7) * 0.05 }); }
    for (const q of [m, hull, wax, glow]) { q.frustumCulled = false; this.scene.add(q); }
    m.castShadow = true;
    const at2 = [0]; for (let i = 1; i < W.length; i++) at2.push(at2[i - 1] + Math.hypot(W[i].x - W[i - 1].x, W[i].z - W[i - 1].z));
    this.walkers = { m, hull, wax, glow, list, P: { pts: W, at: at2, total: at2[at2.length - 1] }, t: 0 };
  }
  updateWalkers(dt, t) {
    const w = this.walkers;
    if (!w) return;
    w.t += dt;
    w.list.forEach((q, i) => {
      const s = (w.t - q.lag) * q.v, show = s > 0 && s < w.P.total, p = pathAt(w.P, Math.max(0, s)), x = p.x - p.tz * q.side * 0.9, z = p.z + p.tx * q.side * 0.9, y = this.terrain.height(x, z) + Math.abs(Math.sin(t * 6 + i)) * 0.07;
      const k = show ? q.k * Math.min(1, s / 3) : 0.0001, yaw = Math.atan2(p.tx, p.tz);
      _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, yaw, Math.sin(t * 6 + i) * 0.05)), _s.setScalar(k)); w.m.setMatrixAt(i, _m); w.hull.setMatrixAt(i, _m);
      _m.compose(_p.set(x + p.tx * 0.45, y + 1.02 * k, z + p.tz * 0.45), _q.identity(), _s.setScalar(k * (0.9 + Math.sin(t * 11 + i) * 0.14))); w.wax.setMatrixAt(i, _m); w.glow.setMatrixAt(i, _m);
    });
    for (const q of [w.m, w.hull, w.wax, w.glow]) q.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- behind you
  chaserMesh(kind) {
    if (this.ch[kind]) return this.ch[kind];
    const snow = kind === 'avalanche', n = snow ? 110 : 90;
    const geo = snow ? new THREE.IcosahedronGeometry(1, 1) : new THREE.DodecahedronGeometry(1, 0);
    const m = new THREE.InstancedMesh(geo, toonMaterial({ color: snow ? 0xf4f8fd : 0x2a2d37, flatShading: true, emissive: snow ? 0x46566a : 0x120406 }), n), hull = new THREE.InstancedMesh(smoothHullGeometry(geo), outlineMaterial(snow ? 0x7d93ad : 0x0a0b0f, 2, 1500), n);
    for (const q of [m, hull]) { q.frustumCulled = false; this.scene.add(q); }
    const seed = Array.from({ length: n }, (_, i) => ({ w: ((i * 0.618034) % 1) - 0.5, row: (i % 5) / 5, r: 0.6 + ((i * 53) % 17) / 17, ph: (i * 2.4) % 6.28, sp: 1 + ((i * 7) % 5) * 0.3 }));
    return (this.ch[kind] = { m, hull, seed, n, snow });
  }
  updateChaser(dt, t) {
    const c = this.combat.chaser;
    for (const k of Object.keys(this.ch)) { const on = !!c && c.kind === k; this.ch[k].m.visible = this.ch[k].hull.visible = on; }
    if (!c || c.kind === 'strikes') return;
    const M = this.chaserMesh(c.kind), P = c.path, big = M.snow ? 15 : 7, wide = c.width;
    M.seed.forEach((q, i) => {
      const s = c.s - 6 - q.row * (M.snow ? 62 : 48) + Math.sin(t * q.sp * 2 + q.ph) * 4, p = pathAt(P, Math.max(0, s)), w = q.w * wide;
      const x = p.x - p.tz * w, z = p.z + p.tx * w, y = this.terrain.height(x, z), r = big * q.r * (0.7 + 0.5 * (1 - q.row)), hop = Math.abs(Math.sin(t * q.sp * 2.6 + q.ph)) * (M.snow ? 5 : 9);
      const show = s > -40 ? 1 : 0.0001;
      _m.compose(_p.set(x, y + r * 0.35 + hop, z), _q.setFromEuler(_e.set(t * q.sp * 3 + q.ph, q.ph, t * q.sp * 2)), _s.set(r * show, r * 0.85 * show, r * show)); M.m.setMatrixAt(i, _m); M.hull.setMatrixAt(i, _m);
    });
    M.m.instanceMatrix.needsUpdate = M.hull.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 5; i++) {
      const p = pathAt(P, Math.max(0, c.s + 4 + Math.random() * 14)), w = (Math.random() - 0.5) * wide * 0.8, x = p.x - p.tz * w, z = p.z + p.tx * w;
      this.fx.dust.spawn(x, this.terrain.height(x, z) + 3 + Math.random() * 12, z, p.tx * 16, 5 + Math.random() * 8, p.tz * 16, 1.3, 3, 9, M.snow ? this.C.cloak : this.C.smoke, 0.75, 4, 0.8);
    }
  }

  // The Spire comes down.
  fall() { if (this.spire) this.falling = { t: 0, y: this.spire.position.y, rx: this.spire.rotation.x, rz: this.spire.rotation.z }; }
  updateFall(dt) {
    const F = this.falling;
    if (!F || !this.spire) return;
    F.t += dt;
    const k = Math.min(1, F.t / 11), e = k * k;
    this.spire.position.y = F.y - e * 560; this.spire.rotation.z = F.rz + e * 0.34; this.spire.rotation.x = F.rx - e * 0.16;
    if (k < 1) for (let i = 0; i < 6; i++) { const a = Math.random() * 6.3, r = 20 + Math.random() * 60; this.fx.dust.spawn(this.spire.position.x + Math.cos(a) * r, F.y + 20 + Math.random() * 60, this.spire.position.z + Math.sin(a) * r, Math.cos(a) * 26, 8 + Math.random() * 18, Math.sin(a) * 26, 2.6, 9, 26, this.C.smoke, 0.8, 2, 0.5); }
  }

  update(dt, t, me, firstPerson) {
    this.updateCargo(dt, t, me, firstPerson); this.updateLift(dt, t); this.updateWalkers(dt, t); this.updateChaser(dt, t); this.updateFall(dt); this.updateTear(dt, t);
    if (this.light) { const { shaft, rays, L } = this.light; shaft.scale.set(L.r, 1, L.r); rays.rotation.y = t * 0.02; rays.scale.setScalar(L.r / 340); shaft.material.opacity = 0.17 + Math.sin(t * 0.7) * 0.02; }
    // Smoke from wrecks and broken things on the map.
    for (const q of this.world.smoke || []) if (Math.random() < dt * 9) this.fx.dust.spawn(q.x + (Math.random() - 0.5) * 2, q.y, q.z + (Math.random() - 0.5) * 2, 1.5, 5 + Math.random() * 3, 0.5, 2.4, 1.2, 5, this.C.smoke, 0.7, -0.6, 0.25);
  }
}
