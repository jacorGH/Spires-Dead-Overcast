// The Spires' machines (units.js, bosses.js), drawn. Black Spire stone, red
// seams, and shapes you can tell apart at 200 km/h. One group per unit, pooled.

import * as THREE from 'three';
import { toonMaterial, outlineMaterial, smoothHullGeometry, mergeGeometries, paint } from './toon.js';
import { ANCHOR } from '../bosses.js';

const STONE = 0x23262f, STONE2 = 0x343945, STONE3 = 0x4a505e, SEAM = 0xff3b30, INK = 0x0c0e13, BRASS = 0xd9a441, HULL = 0x8a93a3;
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
const stoneMat = () => toonMaterial({ vertexColors: true, flatShading: true });
const B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Color();

// A solid piece: painted parts merged, plus its ink outline.
function solid(parts, px = 2, glow = null) {
  const g = new THREE.Group(), geo = mergeGeometries(parts);
  const m = new THREE.Mesh(geo, stoneMat());
  m.castShadow = true;
  g.add(m, new THREE.Mesh(smoothHullGeometry(geo), outlineMaterial(INK, px, 900)));
  if (glow) { const q = new THREE.Mesh(mergeGeometries(glow), basic(SEAM)); g.add(q); g.userData.glow = q.material; }
  g.userData.mat = m.material;
  return g;
}

const MAKE = {
  shrike() {
    const g = new THREE.Group();
    const body = solid([
      paint(at(new THREE.OctahedronGeometry(1, 0).scale(0.55, 0.42, 1.75), 0, 0, 0), STONE), paint(at(new THREE.ConeGeometry(0.34, 1.1, 5), 0, 0.02, -1.6, -Math.PI / 2), STONE3), paint(at(B(0.12, 0.7, 0.9), 0, 0.45, 0.9, -0.5), STONE2),
    ], 2, [at(B(0.62, 0.1, 0.12), 0, 0.14, -1.02), at(B(0.14, 0.05, 1.5), 0, 0.42, 0.1), at(new THREE.SphereGeometry(0.17, 6, 5), 0, 0, 1.55)]);
    const wing = (s) => { const w = solid([paint(at(B(2.1, 0.09, 0.75), s * 1.15, 0, 0.1, 0, s * 0.42), STONE2), paint(at(B(1.1, 0.07, 0.42), s * 2.35, 0, 0.72, 0, s * 0.8), STONE)], 1.6, [at(B(1.9, 0.04, 0.08), s * 1.15, 0.06, -0.24, 0, s * 0.42)]); w.position.set(s * 0.25, 0.05, 0); return w; };
    const L = wing(-1), R = wing(1);
    g.add(body, L, R);
    g.userData = { L, R, body };
    return g;
  },
  burr() {
    const parts = [paint(new THREE.IcosahedronGeometry(0.62, 0), STONE)], glow = [];
    const dirs = new THREE.IcosahedronGeometry(1, 0).attributes.position, seen = [];
    for (let i = 0; i < dirs.count; i++) {
      const d = new THREE.Vector3(dirs.getX(i), dirs.getY(i), dirs.getZ(i)).normalize();
      if (seen.some((q) => q.distanceTo(d) < 0.1)) continue;
      seen.push(d);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      parts.push(paint(new THREE.ConeGeometry(0.2, 0.62, 4).applyQuaternion(q).translate(d.x * 0.82, d.y * 0.82, d.z * 0.82), STONE3));
      glow.push(new THREE.ConeGeometry(0.07, 0.2, 4).applyQuaternion(q).translate(d.x * 1.12, d.y * 1.12, d.z * 1.12));
    }
    const g = new THREE.Group(), ball = solid(parts, 1.8, glow);
    g.add(ball); g.userData = { ball };
    return g;
  },
  lantern() {
    const g = new THREE.Group(), bars = [];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; bars.push(paint(at(B(0.16, 2.5, 0.16), Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35), STONE3)); }
    const cage = solid([paint(at(new THREE.ConeGeometry(1.95, 1.5, 6), 0, 1.95, 0), STONE), paint(at(new THREE.CylinderGeometry(1.6, 1.75, 0.3, 6), 0, 1.2, 0), STONE2), paint(at(new THREE.CylinderGeometry(1.7, 0.7, 0.8, 6), 0, -1.55, 0), STONE), paint(at(new THREE.ConeGeometry(0.35, 1.5, 5), 0, -2.6, 0, Math.PI), STONE3), ...bars], 2.2);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), basic(0xff5a3a)), halo = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), basic(0xff5a3a, { ...ADD, opacity: 0.3 }));
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 7.5, 34, 18, 1, true).translate(0, -18.5, 0), basic(0xff5a3a, { ...ADD, opacity: 0.12, side: THREE.DoubleSide }));
    const spot = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 26).rotateX(-Math.PI / 2), basic(0xff5a3a, { transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    g.add(cage, core, halo, cone);
    g.userData = { cage, core, halo, cone, spot, extra: [spot] };
    return g;
  },
  harrow() {
    const g = new THREE.Group();
    const body = solid([
      paint(new THREE.DodecahedronGeometry(3, 0).scale(1.05, 0.72, 1.15), STONE), paint(at(new THREE.CylinderGeometry(2.2, 2.9, 1, 7), 0, 1.75, 0.2), STONE2), paint(at(new THREE.ConeGeometry(1.2, 2.3, 5), 0, 3.2, 0.9, 0.25), STONE3),
      ...[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 + Math.PI / 3; return paint(at(new THREE.SphereGeometry(1.05, 7, 5), Math.sin(a) * 2.7, 0.3, Math.cos(a) * 2.7), STONE3); }),
      ...[-1, 1].map((s) => paint(at(B(0.5, 2.6, 2.2), s * 2.1, 0.1, -1.7, 0.2, s * 0.35), STONE2)),
    ], 3, [at(B(3.4, 0.14, 0.2), 0, 1.3, -2.5), at(new THREE.TorusGeometry(2.62, 0.08, 4, 14), 0, 1.24, 0.2, Math.PI / 2), ...[-1, 1].map((s) => at(B(0.1, 1.6, 0.2), s * 2.42, 0.1, -2.5, 0, s * 0.35))]);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), basic(0xff3b30)); core.position.set(0, -0.4, -2.7);
    const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(2, 1), basic(0xff5a3a, { ...ADD, opacity: 0.35 })); halo.position.copy(core.position);
    const lids = [-1, 1].map((s) => { const l = solid([paint(at(B(2.6, 1.15, 0.5), 0, s * 0.62, 0), STONE2)], 2); l.position.set(0, -0.4, -3.15); return l; });
    g.add(body, core, halo, ...lids);
    // Legs live in world space, so the feet can stay planted.
    const legs = [0, 1, 2].map(() => {
      const up = solid([paint(at(B(1.05, 1, 1.05), 0, 0, 0), STONE2)], 2.2), lo = solid([paint(new THREE.CylinderGeometry(0.62, 0.24, 1, 5).rotateX(Math.PI / 2), STONE)], 2.2, [at(B(0.12, 0.12, 0.7), 0, 0.5, 0)]);
      const knee = solid([paint(new THREE.IcosahedronGeometry(1, 0), STONE3)], 2);
      return { up, lo, knee, foot: null, from: null, to: null, k: 1 };
    });
    const beam = [new THREE.Mesh(UNIT, basic(0xfff0e8)), new THREE.Mesh(UNIT, basic(0xff3b30, { ...ADD, opacity: 0.6 }))];
    const spot = new THREE.Mesh(new THREE.CircleGeometry(3, 18).rotateX(-Math.PI / 2), basic(0xff5a3a, { ...ADD, opacity: 0.6 }));
    const warn = new THREE.Mesh(new THREE.TorusGeometry(15, 0.4, 3, 40).rotateX(Math.PI / 2), basic(0xff3b30, { transparent: true, opacity: 0.8, depthWrite: false }));
    g.userData = { body, core, halo, lids, legs, beam, spot, warn, extra: [...legs.flatMap((l) => [l.up, l.lo, l.knee]), ...beam, spot, warn] };
    return g;
  },
  sledge() {
    const g = new THREE.Group();
    const car = (z, len, extra = []) => [paint(at(B(4.8, 2.4, len), 0, 2.5, z), STONE2), paint(at(B(5.2, 0.5, len + 0.5), 0, 3.8, z), STONE), paint(at(B(0.5, 0.6, len + 2.4), -2, 0.5, z - 0.4), HULL), paint(at(B(0.5, 0.6, len + 2.4), 2, 0.5, z - 0.4), HULL), paint(at(B(0.4, 1.2, 0.5), -2, 1, z - len * 0.3), HULL), paint(at(B(0.4, 1.2, 0.5), 2, 1, z - len * 0.3), HULL), paint(at(B(0.4, 1.2, 0.5), -2, 1, z + len * 0.3), HULL), paint(at(B(0.4, 1.2, 0.5), 2, 1, z + len * 0.3), HULL), ...extra];
    const hull = solid([
      ...car(-3, 7, [paint(at(new THREE.ConeGeometry(2.9, 3.4, 4).rotateY(Math.PI / 4), 0, 2.3, -7.6, -Math.PI / 2), STONE), paint(at(B(3, 1.2, 2.6), 0, 4.8, -2.4), STONE3)]), ...car(5.6, 6.4), ...car(13.4, 6.2),
      paint(at(B(1, 0.7, 2.6), 0, 2, 1.6), HULL), paint(at(B(1, 0.7, 2.6), 0, 2, 9.6), HULL),
    ], 2.6, [at(B(4.9, 0.16, 6.6), 0, 3.35, -3), at(B(4.9, 0.16, 6), 0, 3.35, 5.6), at(B(4.9, 0.16, 5.8), 0, 3.35, 13.4), at(B(2.2, 0.3, 0.1), 0, 4.9, -3.75)]);
    const cargo = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 0), basic(0xc9a2ff)); cargo.position.set(0, 5.3, 5.6);
    const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 0), new THREE.MeshBasicMaterial({ color: 0xf2c14e, wireframe: true })); cage.position.copy(cargo.position);
    const gun = solid([paint(new THREE.SphereGeometry(1, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), STONE3), paint(at(new THREE.CylinderGeometry(0.2, 0.26, 2.2, 7).rotateX(Math.PI / 2), 0, 0.4, -1.3), STONE)], 2); gun.position.set(0, 5.4, -2.4); gun.rotation.order = 'YXZ';
    const engines = [0, 1, 2].map((i) => {
      const e = solid([paint(new THREE.CylinderGeometry(1.15, 1.3, 3.4, 9).rotateX(Math.PI / 2), STONE3), paint(at(new THREE.CylinderGeometry(1.4, 1.4, 0.5, 9).rotateX(Math.PI / 2), 0, 0, -1.2), BRASS), paint(at(new THREE.CylinderGeometry(1.4, 1.4, 0.4, 9).rotateX(Math.PI / 2), 0, 0, 1), BRASS)], 2.4);
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.95, 4.6, 9).rotateX(Math.PI / 2).translate(0, 0, 4), basic(0xff8a3a, { transparent: true, opacity: 0.9 })), hot = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.8, 8).rotateX(Math.PI / 2).translate(0, 0, 3.1), basic(0xfff1a8));
      const q = new THREE.Group(); q.add(e, jet, hot);
      q.position.set(i % 2 ? -3.4 : 3.4, 2.4, -6 + i * 9); q.userData = { e, jet, hot };
      return q;
    });
    g.add(hull, cargo, cage, gun, ...engines);
    g.userData = { hull, cargo, cage, gun, engines };
    return g;
  },
  kestrel() {
    const g = new THREE.Group();
    const body = solid([paint(new THREE.OctahedronGeometry(0.3, 0).scale(0.7, 0.6, 1.7), BRASS), paint(at(new THREE.ConeGeometry(0.09, 0.26, 4), 0, 0.03, -0.6, -Math.PI / 2), 0xe9ecf2), paint(at(B(0.34, 0.03, 0.34), 0, 0, 0.55), 0x7a4a2a)], 1.3);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), basic(0x7fe6ff)); eye.position.set(0, 0.12, -0.36);
    const wing = (s) => { const w = solid([paint(at(B(0.95, 0.03, 0.34), s * 0.5, 0, 0, 0, s * 0.18), 0xe9ecf2), paint(at(B(0.4, 0.03, 0.2), s * 1, 0, 0.13, 0, s * 0.5), BRASS)], 1.2); return w; };
    const L = wing(-1), R = wing(1);
    g.add(body, eye, L, R); g.userData = { L, R };
    return g;
  },
  balloon() {
    const g = new THREE.Group();
    const ball = new THREE.SphereGeometry(1.35, 14, 10).scale(1, 1.12, 1), col = new Float32Array(ball.attributes.position.count * 3), P = ball.attributes.position;
    for (let i = 0; i < P.count; i++) { const k = Math.floor(((Math.atan2(P.getZ(i), P.getX(i)) / (Math.PI * 2)) + 1) * 8) % 2; _c.setHex(k ? 0xf4f7fb : 0xe5484d); col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    ball.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(ball, toonMaterial({ vertexColors: true })); m.castShadow = true;
    const o = new THREE.Mesh(smoothHullGeometry(ball), outlineMaterial(INK, 2, 900));
    const box = solid([paint(at(B(0.4, 0.4, 0.4), 0, -2.9, 0), 0x586170)], 1.4), rope = new THREE.Mesh(B(0.04, 1.3, 0.04).translate(0, -2.1, 0), basic(0x2c323d));
    g.add(m, o, box, rope);
    return g;
  },
  anchor() {
    const g = new THREE.Group();
    const lock = () => {
      const q = solid([paint(new THREE.OctahedronGeometry(2.7, 0).scale(0.8, 1.35, 0.8), STONE3), paint(new THREE.TorusGeometry(2.9, 0.42, 4, 8), STONE), paint(at(B(0.7, 0.7, 5), 0, 0, 3.4), STONE2)], 3);
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(1.7, 0), basic(0xff3b30)), h = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 1), basic(0xff5a3a, { ...ADD, opacity: 0.25 }));
      c.position.z = -1.5; const w = new THREE.Group(); w.add(q, c, h); w.userData = { c, h, q };
      return w;
    };
    const locks = [0, 1, 2].map(lock);
    const heart = () => { const w = new THREE.Group(), c = new THREE.Mesh(new THREE.OctahedronGeometry(3.3, 0).scale(0.75, 1.3, 0.6), basic(0xfff0c0)), h = new THREE.Mesh(new THREE.OctahedronGeometry(4.6, 0).scale(0.75, 1.3, 0.6), basic(0xffb347, { ...ADD, opacity: 0.5 })), lids = [-1, 1].map((s) => { const l = solid([paint(at(B(6.4, 4.8, 1), 0, s * 2.4, 0), STONE2)], 2.4); return l; }); w.add(c, h, ...lids); w.userData = { c, h, lids, k: 0 }; return w; };
    const hearts = [0, 1, 2].map(heart);
    // Beams follow the bowl, so they are made of short pieces.
    const SEG = 7, beams = [0, 1, 2, 3].map(() => Array.from({ length: SEG }, () => { const c = new THREE.Mesh(UNIT, basic(0xfff0e8)), h = new THREE.Mesh(UNIT, basic(0xff3b30, { ...ADD, opacity: 0.45 })); return { c, h }; }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 4, 72).rotateX(Math.PI / 2), basic(0xffb347, { transparent: true, opacity: 0.95 })), ring2 = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.6, 72, 1, true), basic(0xff7a3a, { ...ADD, opacity: 0.35, side: THREE.DoubleSide }));
    g.userData = { locks, hearts, beams, ring, ring2, SEG, extra: [...locks, ...hearts, ...beams.flat().flatMap((q) => [q.c, q.h]), ring, ring2] };
    return g;
  },
};

// Put a unit-length box between two points.
function between(m, a, b, w, h = w) {
  const L = Math.max(0.01, a.distanceTo(b));
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.lookAt(b); m.scale.set(w, h, L);
}

export class UnitView {
  constructor(scene, combat, fx, C) {
    Object.assign(this, { scene, combat, fx, C });
    this.models = new Map(); this.pool = {};
  }
  get(u) {
    let m = this.models.get(u);
    if (m) return m;
    m = (this.pool[u.kind] || (this.pool[u.kind] = [])).pop() || (MAKE[u.kind] || MAKE.burr)();
    m.userData.kind = u.kind;
    this.scene.add(m);
    for (const q of m.userData.extra || []) { this.scene.add(q); q.visible = false; }
    if (m.userData.legs) for (const l of m.userData.legs) l.foot = null;
    if (m.userData.engines) for (const e of m.userData.engines) e.visible = true;
    m.rotation.set(0, 0, 0);
    this.models.set(u, m);
    return m;
  }
  release(u, m) {
    this.models.delete(u);
    this.scene.remove(m);
    for (const q of m.userData.extra || []) this.scene.remove(q);
    this.pool[u.kind].push(m);
  }

  update(dt, t) {
    const live = this.combat.units;
    for (const [u, m] of this.models) if (!u.alive || !live.includes(u)) this.release(u, m);
    for (const u of live) {
      if (!u.alive) continue;
      const m = this.get(u), P = u.p.pos, f = this[`do_${u.kind}`];
      m.position.set(P.x, P.y + (u.kind === 'burr' ? u.cy : 0), P.z);
      if (f) f.call(this, u, m, dt, t);
      // Hit flash: seams go white for a blink.
      const g = m.userData.body || m.userData.ball || m.userData.cage || m.userData.hull;
      if (g && g.userData.glow) g.userData.glow.color.setHex(u.hurtT > 0 ? 0xffffff : u.markT > 0 ? 0xffd27a : SEAM);
    }
  }

  do_shrike(u, m, dt, t) {
    m.rotation.set(0, 0, 0); m.rotation.order = 'YXZ';
    m.rotation.y = u.p.yaw; m.rotation.x = u.p.pitch || 0;
    const dive = u.st === 'dive', fl = dive ? -0.5 : Math.sin(t * 9 + u.phase) * 0.45;
    m.userData.L.rotation.z = -fl; m.userData.R.rotation.z = fl;
    m.userData.L.rotation.y = dive ? 0.7 : 0; m.userData.R.rotation.y = dive ? -0.7 : 0;
    if (Math.random() < 0.6) this.fx.jet.spawn(u.p.pos.x, u.p.pos.y, u.p.pos.z, 0, 0, 0, 0.35, dive ? 0.7 : 0.4, 0.05, this.C.needle, 0.8, 0, 0);
  }
  do_burr(u, m, dt) {
    const v = u.p.vel, s = Math.hypot(v.x, v.z);
    if (s > 0.5) { _a.set(v.z / s, 0, -v.x / s); m.userData.ball.rotateOnWorldAxis(_a, (s * dt) / 0.95); }
    if (s > 14 && u.p.grounded && Math.random() < 0.5) this.fx.dust.spawn(u.p.pos.x, u.p.pos.y + 0.2, u.p.pos.z, 0, 3, 0, 0.5, 0.5, 1.4, this.C.dust, 0.7, 5, 1);
  }
  do_lantern(u, m, dt, t) {
    const U = m.userData, k = Math.min(1, (u.aim || 0) / 1.7), P = u.p.pos;
    m.rotation.set(Math.sin(t * 0.9 + u.phase) * 0.06, u.p.yaw, Math.cos(t * 0.8 + u.phase) * 0.06);
    U.core.scale.setScalar(0.8 + k * 0.5 + Math.sin(t * (4 + k * 22)) * 0.08);
    U.core.material.color.setHex(k > 0.75 && Math.sin(t * 40) > 0 ? 0xffffff : 0xff5a3a);
    U.halo.scale.setScalar(1 + k * 0.8); U.cone.material.opacity = 0.07 + k * 0.3;
    const g = this.combat.terrain.height(P.x, P.z) + 0.4;
    U.cone.scale.y = Math.max(0.2, (P.y - g) / 36);
    U.spot.visible = true; U.spot.position.set(P.x, g, P.z); U.spot.scale.setScalar(7.4 * (1 - k * 0.55)); U.spot.material.opacity = 0.35 + k * 0.6;
  }
  do_harrow(u, m, dt, t) {
    const U = m.userData, P = u.p.pos, T = this.combat.terrain;
    const y = u.parts ? u.parts[1].y - 0.4 : P.y + u.cy;
    m.position.set(P.x, y, P.z);
    const stag = u.st === 'stagger';
    m.rotation.set(stag ? 0.22 : Math.sin(t * 1.3) * 0.02, u.p.yaw, stag ? Math.sin(t * 7) * 0.05 : 0);
    // The core opens when it is hurt or about to fire.
    const open = u.open ? 1 : 0; U.k = (U.k || 0) + (open - (U.k || 0)) * Math.min(1, dt * 7);
    U.lids[0].position.y = -0.4 - U.k * 1.2; U.lids[1].position.y = -0.4 + U.k * 1.2;
    const ch = u.st === 'charge' ? Math.min(1, u.stT / 1.35) : u.st === 'beam' ? 1 : 0;
    U.core.scale.setScalar(1 + ch * 0.45 + Math.sin(t * 8) * 0.05); U.core.material.color.setHex(u.hurtT > 0 && open ? 0xffffff : ch > 0.7 && Math.sin(t * 50) > 0 ? 0xffe0d0 : 0xff3b30); U.halo.scale.setScalar(0.8 + ch * 1.1 + U.k * 0.3);
    // Legs
    const c = Math.cos(u.p.yaw), s = Math.sin(u.p.yaw);
    U.legs.forEach((l, i) => {
      const L = u.legs ? u.legs[i] : null, a = u.p.yaw + (i / 3) * Math.PI * 2 + Math.PI / 3, broken = L && L.broken;
      const hx = P.x + Math.sin(a) * 2.7, hz = P.z + Math.cos(a) * 2.7, hy = y + 0.3;
      const rx = P.x + Math.sin(a) * 7.6 - s * Math.min(2.4, u.p.speed * 0.4), rz = P.z + Math.cos(a) * 7.6 - c * Math.min(2.4, u.p.speed * 0.4);
      if (!l.foot) { l.foot = new THREE.Vector3(rx, T.height(rx, rz), rz); l.from = l.foot.clone(); l.to = l.foot.clone(); l.k = 1; }
      const moving = U.legs.some((q) => q !== l && q.k < 1);
      if (l.k >= 1 && !moving && Math.hypot(l.foot.x - rx, l.foot.z - rz) > 2.6) { l.from.copy(l.foot); l.to.set(rx, T.height(rx, rz), rz); l.k = 0; }
      if (l.k < 1) {
        l.k = Math.min(1, l.k + dt * 2.6);
        l.foot.lerpVectors(l.from, l.to, l.k); l.foot.y += Math.sin(l.k * Math.PI) * 3;
        if (l.k >= 1) for (let q = 0; q < 6; q++) { const w = Math.random() * 6.3; this.fx.dust.spawn(l.foot.x, l.foot.y + 0.3, l.foot.z, Math.cos(w) * 5, 2.4, Math.sin(w) * 5, 0.6, 0.8, 2, this.C.dust, 0.8, 4, 2); }
      }
      _a.set(hx, hy, hz); _b.copy(l.foot);
      if (broken) _b.set(P.x + Math.sin(a) * 5.4, T.height(rx, rz) + 1.6 + Math.sin(t * 9 + i) * 0.4, P.z + Math.cos(a) * 5.4);
      const out = broken ? 1.4 : 2.7, kx = (_a.x + _b.x) / 2 + Math.sin(a) * out, kz = (_a.z + _b.z) / 2 + Math.cos(a) * out, ky = (_a.y + _b.y) / 2 + (broken ? 0.4 : 3.6);
      _v.set(kx, ky, kz);
      l.up.visible = l.lo.visible = l.knee.visible = true;
      between(l.up, _a.clone(), _v, 1, 1); l.lo.position.copy(_v).add(_b).multiplyScalar(0.5); l.lo.lookAt(_v); l.lo.scale.set(1.15, 1.15, _v.distanceTo(_b)); l.knee.position.copy(_v);
      if (broken && Math.random() < dt * 14) this.fx.dust.spawn(kx, ky, kz, 0, 4, 0, 1, 0.6, 1.8, this.C.smoke, 0.7, -1, 0.5);
      if (l.lo.userData.glow) l.lo.userData.glow.color.setHex(broken ? 0x2c323d : L && L.hp < L.max * 0.5 ? (Math.sin(t * 20) > 0 ? 0xffb347 : SEAM) : SEAM);
    });
    // Beam
    const on = u.st === 'beam' && u.beam;
    for (const q of U.beam) q.visible = !!on; U.spot.visible = !!on;
    if (on && u.eye) { _a.set(u.eye.x, u.eye.y, u.eye.z); _b.set(u.beam.x, u.beam.y + 0.3, u.beam.z); between(U.beam[0], _a, _b, 0.35); between(U.beam[1], _a, _b, 1.3 + Math.random() * 0.5); U.spot.position.copy(_b); this.fx.jet.spawn(_b.x, _b.y + 0.4, _b.z, (Math.random() - 0.5) * 18, 8 + Math.random() * 8, (Math.random() - 0.5) * 18, 0.4, 0.8, 0.1, this.C.flare, 1, 18, 0); }
    U.warn.visible = u.st === 'stomp';
    if (U.warn.visible) { U.warn.position.set(P.x, P.y + 0.6, P.z); U.warn.material.opacity = Math.sin(t * 34) > 0 ? 0.95 : 0.4; }
  }
  do_sledge(u, m, dt, t) {
    const U = m.userData;
    m.rotation.set(0, u.p.yaw, 0);
    // Tilt with the road.
    const c = Math.cos(u.p.yaw), s = Math.sin(u.p.yaw), T = this.combat.terrain, P = u.p.pos, a = T.height(P.x - s * 6, P.z - c * 6), b = T.height(P.x + s * 14, P.z + c * 14);
    m.rotation.order = 'YXZ'; m.rotation.x = Math.atan2(a - b, 20); m.position.y = (a + b) / 2 + (a - b) * 0.2;
    U.cargo.rotation.y = t; U.cage.rotation.y = -t * 0.5; U.cargo.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
    U.cargo.visible = !(u.engines && u.engines.every((e) => e.broken) && u.sp < 1.6);
    if (u.tgt) { const Q = u.tgt.p.pos; U.gun.rotation.y = Math.atan2(-(Q.x - P.x), -(Q.z - P.z)) - u.p.yaw; }
    U.engines.forEach((e, i) => {
      const E = u.engines[i], q = e.userData, on = !E.broken;
      q.jet.visible = q.hot.visible = on && u.sp > 0.5;
      const k = 0.8 + Math.random() * 0.4; q.jet.scale.set(1, 1, k); q.hot.scale.set(1, 1, k);
      q.jet.material.color.setHex(E.hp < E.max * 0.45 && Math.sin(t * 24) > 0 ? 0xffffff : 0xff8a3a);
      e.scale.setScalar(on ? 1 : 0.86);
      if (!on && Math.random() < dt * 16) { const p = e.getWorldPosition(_v); this.fx.dust.spawn(p.x, p.y + 1, p.z, 0, 5, 0, 1.4, 0.9, 2.8, this.C.smoke, 0.8, -1, 0.5); }
    });
    if (u.sp > 4) for (const q of [-2, 2]) this.fx.dust.spawn(P.x + q * c + s * 16, P.y + 0.3, P.z - q * s + c * 16, (Math.random() - 0.5) * 6, 3 + Math.random() * 3, (Math.random() - 0.5) * 6, 0.7, 0.7, 2, this.C.cloak, 0.7, 6, 1);
  }
  do_kestrel(u, m, dt, t) {
    m.rotation.order = 'YXZ'; m.rotation.set(u.p.pitch || 0, u.p.yaw, 0);
    const dive = u.p.vel.y < -14, f = dive ? 0.9 : Math.sin(t * 22 + u.phase) * 0.7;
    m.userData.L.rotation.z = -f; m.userData.R.rotation.z = f;
    this.fx.jet.spawn(u.p.pos.x, u.p.pos.y, u.p.pos.z, 0, 0, 0, 0.3, 0.22, 0.04, this.C.line, 0.7, 0, 0);
  }
  do_balloon(u, m, dt, t) { m.rotation.set(Math.sin(t + u.phase) * 0.08, t * 0.3 + u.phase, 0); }

  do_anchor(u, m, dt, t) {
    const U = m.userData, P = u.p.pos, T = this.combat.terrain;
    U.locks.forEach((l, i) => {
      const L = u.locks[i], a = (i / 3) * Math.PI * 2 + 0.35;
      l.visible = !L.broken;
      if (L.broken) return;
      l.position.set(P.x + Math.sin(a) * ANCHOR.lockR, P.y + ANCHOR.lockY + Math.sin(u.t * 0.7 + i * 2) * 2.4, P.z + Math.cos(a) * ANCHOR.lockR);
      l.rotation.set(0, a + Math.PI, 0);
      const f = L.hp / L.max; l.userData.c.scale.setScalar(0.85 + 0.2 * Math.sin(t * (3 + (1 - f) * 12)));
      l.userData.c.material.color.setHex(u.invuln ? 0x8a3a34 : f < 0.35 && Math.sin(t * 26) > 0 ? 0xffffff : 0xff3b30); l.userData.q.rotation.z = t * 0.4;
    });
    U.hearts.forEach((h, i) => {
      const a = (i / 3) * Math.PI * 2 + 0.35 + Math.PI / 3, q = h.userData;
      h.visible = true; h.position.set(P.x + Math.sin(a) * ANCHOR.heartR, P.y + ANCHOR.heartY, P.z + Math.cos(a) * ANCHOR.heartR); h.rotation.set(0, a, 0);
      q.k += ((u.open ? 1 : 0) - q.k) * Math.min(1, dt * 4);
      q.lids[0].position.set(0, -q.k * 4.4, 1.4); q.lids[1].position.set(0, q.k * 4.4, 1.4);
      const b = 1 + Math.sin(t * 5) * 0.1; q.c.scale.setScalar(b); q.h.scale.setScalar(b * (1 + q.k * 0.2)); q.c.material.color.setHex(u.hurtT > 0 ? 0xffffff : 0xffe2a0);
    });
    // Sweeping beams
    U.beams.forEach((B2, i) => {
      const on = i < u.beams, a = u.ang + (i / Math.max(1, u.beams)) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a);
      for (let k = 0; k < U.SEG; k++) {
        const { c, h } = B2[k]; c.visible = h.visible = on;
        if (!on) continue;
        const r0 = 34 + (k / U.SEG) * (ANCHOR.rim - 32), r1 = 34 + ((k + 1) / U.SEG) * (ANCHOR.rim - 32);
        _a.set(P.x + sx * r0, T.height(P.x + sx * r0, P.z + sz * r0) + 1.15, P.z + sz * r0); _b.set(P.x + sx * r1, T.height(P.x + sx * r1, P.z + sz * r1) + 1.15, P.z + sz * r1);
        between(c, _a, _b, 0.3); between(h, _a, _b, 1.1 + Math.random() * 0.5, 2.2);
      }
      if (on && Math.random() < 0.7) { const r = 40 + Math.random() * 84, x = P.x + sx * r, z = P.z + sz * r; this.fx.jet.spawn(x, T.height(x, z) + 0.6, z, 0, 6, 0, 0.4, 0.5, 0.1, this.C.needle, 1, 8, 0); }
    });
    const on = !!u.beat; U.ring.visible = U.ring2.visible = on;
    if (on) { const r = u.beat.r, y = T.height(P.x, P.z + Math.min(r, 122)) + 0.7; U.ring.position.set(P.x, y, P.z); U.ring.scale.set(r, r * 6, r); U.ring2.position.set(P.x, y + 0.5, P.z); U.ring2.scale.set(r, 1, r); }
  }
}
