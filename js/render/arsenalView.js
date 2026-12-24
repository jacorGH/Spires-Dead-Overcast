// Pictures for everything in arsenal.js: the nine newer weapons, abilities,
// packs, embers, ropes, lasers. Mixed into CombatView (see the bottom of
// combatView.js), so `this` is the CombatView everywhere.

import * as THREE from 'three';
import { toonMaterial, outlineMaterial, smoothHullGeometry, mergeGeometries, paint } from './toon.js';
import { makeTrooperModel } from '../assets.js';

const TEAM_HEX = { blue: 0x2f7bf6, red: 0xe5484d };
const INK = 0x141924;
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
function outlined(mesh, px = 2, color = INK) {
  const g = new THREE.Group();
  const o = new THREE.Mesh(smoothHullGeometry(mesh.geometry), outlineMaterial(color, px, 900));
  o.position.copy(mesh.position); o.rotation.copy(mesh.rotation); o.scale.copy(mesh.scale);
  g.add(mesh, o);
  return g;
}
const UNIT = new THREE.BoxGeometry(1, 1, 1);
// The same box, thin at the end nearest the gun, so a beam from your own muzzle never fills the screen.
export const TAPER = (() => { const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setXY(i, p.getX(i) * 0.1, p.getY(i) * 0.1); return g; })();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _u = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _e = new THREE.Euler();
const NOTES = [0xd7b8ff, 0xd7b8ff, 0xff9ad5, 0xffd27a, 0xffffff, 0xffffff];

export const ARSENAL_COLORS = {
  lance: 0xffe27a, drum: 0xdff3ff, swarm: 0xff9a3c, slip: 0x9fe8ff, line: 0xffd27a, flare: 0xff8a3a, runaway: 0xf2c14e, chord: 0xd7b8ff, sun: 0xfff1a8,
  needle: 0xff5a5a, ember: 0xffb14a, cloak: 0xeaf4ff, sentry: 0x8fe9ff,
};

// ---------------------------------------------------------------- projectiles
export function makeArsenalProjectile(id) {
  const g = new THREE.Group();
  if (id === 'swarm') {                      // a tiny weather balloon probe
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6).rotateX(Math.PI / 2), toonMaterial({ color: 0xe9ecf2 }));
    g.add(outlined(b, 1.2), new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 5).translate(0, 0, -0.26), basic(0xff9a3c)));
    g.userData.orient = true;
  } else if (id === 'slip') {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), basic(0xdff7ff));
    g.add(b, new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), basic(0x9fe8ff, { ...ADD, opacity: 0.4 })));
    g.userData.tumble = true;
  } else if (id === 'line') {
    const claw = new THREE.Mesh(mergeGeometries([0, 1, 2].map((k) => new THREE.BoxGeometry(0.07, 0.07, 0.5).translate(0.13, 0, 0.1).rotateZ((k / 3) * Math.PI * 2))), toonMaterial({ color: 0xffd27a }));
    g.add(outlined(claw, 1.2), new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.7).translate(0, 0, -0.35), basic(0xffd27a)));
    g.userData.orient = true;
  } else if (id === 'flare') {
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), basic(0xffffff)), new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), basic(0xff8a3a, { ...ADD, opacity: 0.6 })));
    g.userData.pulse = true;
  } else if (id === 'runaway') {             // a little sled with a lamp on its nose
    const b = new THREE.Mesh(mergeGeometries([
      paint(new THREE.CylinderGeometry(0.34, 0.34, 0.95, 9).rotateX(Math.PI / 2).translate(0, 0.42, 0), 0x3a4250), paint(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 9).rotateX(Math.PI / 2).translate(0, 0.42, 0.2), 0xf2c14e),
      paint(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 9).rotateX(Math.PI / 2).translate(0, 0.42, -0.2), 0xf2c14e), paint(new THREE.BoxGeometry(0.1, 0.08, 1.35).translate(0.24, 0.04, 0), 0xe9ecf2), paint(new THREE.BoxGeometry(0.1, 0.08, 1.35).translate(-0.24, 0.04, 0), 0xe9ecf2),
    ]), toonMaterial({ vertexColors: true }));
    g.add(outlined(b, 1.6), new THREE.Mesh(new THREE.SphereGeometry(0.17, 7, 5).translate(0, 0.44, 0.55), basic(0xff5a3a)));
    g.userData.orient = true; g.userData.blink = g.children[1];
  } else if (id === 'needle') {
    const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), basic(0xffd0d0));
    b.scale.set(0.7, 0.7, 6);
    const h = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), basic(0xff3b30, { ...ADD, opacity: 0.5 }));
    h.scale.set(0.8, 0.8, 6);
    g.add(b, h);
    g.userData.orient = true;
  } else return null;
  return g;
}

export const ArsenalView = {
  // ---------------------------------------------------------------- setup
  buildArsenal() {
    this.streaks = []; this.streakPool = [];
    this.rings = []; this.ringPool = [];
    this.arrows = [];
    this.beams = new Map();                 // Sunlance beams, one per shooter
    this.ropePool = []; this.laserPool = [];
    this.decoyModels = new Map(); this.lampModels = new Map();
    this.unlit = new Map();
    const add = (m) => { m.frustumCulled = false; m.count = 0; this.scene.add(m); return m; };
    this.emberCore = add(new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.2, 0), basic(0xfff1c8), 60));
    this.emberGlow = add(new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.5, 0), basic(0xff9a3c, { ...ADD, opacity: 0.55 }), 60));
    this.patchIce = add(new THREE.InstancedMesh(new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), basic(0xbdf0ff, { transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 70));
    this.patchRim = add(new THREE.InstancedMesh(new THREE.RingGeometry(0.86, 1, 18).rotateX(-Math.PI / 2), basic(0xffffff, { transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 70));
    this.flameA = add(new THREE.InstancedMesh(new THREE.ConeGeometry(0.62, 2.6, 5).translate(0, 1.3, 0), basic(0xff7a2a), 14 * 7));
    this.flameB = add(new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 1.5, 5).translate(0, 0.75, 0), basic(0xffe27a), 14 * 7));
    this.fireGlow = add(new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), basic(0xff8a3a, { ...ADD, opacity: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 14));
  },

  // ---------------------------------------------------------------- first-person models
  buildArsenalVM(mk, add, mats) {
    const { metal, light, dark } = mats;
    const G = () => new THREE.Group();
    const cyl = (a, b, l, n = 10) => new THREE.CylinderGeometry(a, b, l, n).rotateX(Math.PI / 2);

    // Comet Lance: a long open rail that glows brighter the faster you go.
    const lance = G();
    for (const s of [-1, 1]) add(lance, mk(new THREE.BoxGeometry(0.03, 0.06, 0.82), light, [s * 0.05, 0.02, -0.2]));
    add(lance, mk(new THREE.BoxGeometry(0.14, 0.14, 0.26), dark, [0, 0, 0.16]));
    add(lance, mk(new THREE.BoxGeometry(0.06, 0.15, 0.09), metal, [0, -0.13, 0.14]));
    const comet = mk(new THREE.OctahedronGeometry(0.035, 0), basic(0xffe27a), [0, 0.02, -0.2]); comet.scale.z = 5;
    lance.add(comet); lance.userData.comet = comet;
    this.vm.lance = lance;

    // Avalanche Drum: a wide short drum with a skin that jumps.
    const drum = G();
    add(drum, mk(cyl(0.19, 0.15, 0.26, 12), mats.gold, [0, 0.01, -0.08]));
    add(drum, mk(cyl(0.2, 0.2, 0.05, 12), dark, [0, 0.01, -0.2]));
    add(drum, mk(new THREE.BoxGeometry(0.1, 0.12, 0.24), metal, [0, -0.04, 0.16]));
    const skin = mk(cyl(0.165, 0.165, 0.02, 12), basic(0xdff3ff), [0, 0.01, -0.225]);
    drum.add(skin); drum.userData.skin = skin;
    this.vm.drum = drum;

    // Sonde Swarm: a rack of six little probes.
    const swarm = G();
    add(swarm, mk(new THREE.BoxGeometry(0.27, 0.2, 0.34), light, [0, 0.01, 0]));
    add(swarm, mk(new THREE.BoxGeometry(0.09, 0.14, 0.12), dark, [0, -0.14, 0.12]));
    const tips = [];
    for (let i = 0; i < 6; i++) { const t = mk(new THREE.ConeGeometry(0.035, 0.09, 6).rotateX(-Math.PI / 2), basic(0xff9a3c), [(i % 3 - 1) * 0.08, 0.05 - Math.floor(i / 3) * 0.085, -0.2]); swarm.add(t); tips.push(t); }
    swarm.userData.tips = tips;
    this.vm.swarm = swarm;

    // Slipstream Sprayer: tank and nozzle with frost round the lip.
    const slip = G();
    add(slip, mk(new THREE.CapsuleGeometry(0.075, 0.2, 3, 8).rotateX(Math.PI / 2), mats.ice, [0, 0.09, 0.06]));
    add(slip, mk(cyl(0.05, 0.05, 0.4), metal, [0, -0.02, -0.12]));
    add(slip, mk(cyl(0.09, 0.05, 0.1), light, [0, -0.02, -0.34]));
    add(slip, mk(new THREE.BoxGeometry(0.06, 0.14, 0.1), dark, [0, -0.13, 0.1]));
    slip.add(mk(new THREE.TorusGeometry(0.08, 0.014, 4, 12), basic(0xbdf0ff), [0, -0.02, -0.39]));
    this.vm.slip = slip;

    // Lifeline: a harpoon gun with a rope drum.
    const line = G();
    add(line, mk(new THREE.BoxGeometry(0.08, 0.1, 0.5), light, [0, 0, 0]));
    add(line, mk(new THREE.CylinderGeometry(0.1, 0.1, 0.09, 10).rotateZ(Math.PI / 2), mats.gold, [0, -0.09, 0.02]));
    add(line, mk(new THREE.BoxGeometry(0.06, 0.13, 0.09), dark, [0, -0.13, 0.2]));
    const claw = G();
    for (let k = 0; k < 3; k++) claw.add(mk(new THREE.BoxGeometry(0.02, 0.02, 0.12).translate(0.035, 0, 0).rotateZ((k / 3) * Math.PI * 2), basic(0xffd27a)));
    claw.position.z = -0.32; line.add(claw); line.userData.claw = claw;
    this.vm.line = line;

    // Firebreak: break-action flare gun with an ember in the breech.
    const flare = G();
    add(flare, mk(cyl(0.085, 0.085, 0.36), mats.orange, [0, 0.02, -0.14]));
    add(flare, mk(cyl(0.1, 0.1, 0.05), dark, [0, 0.02, -0.31]));
    add(flare, mk(new THREE.BoxGeometry(0.09, 0.12, 0.2), dark, [0, 0, 0.13]));
    add(flare, mk(new THREE.BoxGeometry(0.06, 0.15, 0.08), metal, [0, -0.12, 0.17]));
    const coal = mk(new THREE.IcosahedronGeometry(0.055, 0), basic(0xffb347), [0, 0.02, -0.32]);
    flare.add(coal); flare.userData.coal = coal;
    this.vm.flare = flare;

    // Runaway Charge: the sled itself, held like a football.
    const run = G();
    add(run, mk(cyl(0.1, 0.1, 0.34, 9), dark, [0, 0.02, -0.1]));
    for (const z of [-0.2, 0]) add(run, mk(cyl(0.106, 0.106, 0.05, 9), mats.gold, [0, 0.02, z]));
    for (const s of [-1, 1]) add(run, mk(new THREE.BoxGeometry(0.03, 0.025, 0.46), light, [s * 0.075, -0.1, -0.1]));
    const eye = mk(new THREE.SphereGeometry(0.045, 7, 5), basic(0xff5a3a), [0, 0.03, -0.28]);
    run.add(eye); run.userData.eye = eye;
    this.vm.runaway = run;

    // Chord Rifle: a tuning fork with strings between the tines.
    const chord = G();
    for (const s of [-1, 1]) add(chord, mk(new THREE.BoxGeometry(0.035, 0.05, 0.56), mats.violet, [s * 0.075, 0.02, -0.18]));
    add(chord, mk(new THREE.BoxGeometry(0.19, 0.08, 0.1), light, [0, 0.02, 0.12]));
    add(chord, mk(new THREE.BoxGeometry(0.06, 0.16, 0.1), dark, [0, -0.1, 0.14]));
    const strings = [0, 1, 2, 3].map((i) => { const q = mk(new THREE.BoxGeometry(0.13, 0.006, 0.006), basic(0xd7b8ff), [0, 0.05, -0.02 - i * 0.12]); chord.add(q); return q; });
    chord.userData.strings = strings;
    this.vm.chord = chord;

    // Sunlance: Halley's brass lens tube.
    const sun = G();
    add(sun, mk(cyl(0.075, 0.095, 0.5, 12), mats.gold, [0, 0.02, -0.1]));
    for (const z of [-0.3, -0.06, 0.12]) add(sun, mk(cyl(0.105, 0.105, 0.035, 12), dark, [0, 0.02, z]));
    add(sun, mk(new THREE.BoxGeometry(0.06, 0.15, 0.1), metal, [0, -0.11, 0.12]));
    const lens = mk(new THREE.SphereGeometry(0.07, 10, 7), basic(0xfff1a8), [0, 0.02, -0.35]); lens.scale.z = 0.4;
    sun.add(lens); sun.userData.lens = lens;
    this.vm.sun = sun;
  },
  updateArsenalVM(dt, t, player, lo) {
    const V = this.vm, sp = Math.min(1, Math.max(0, (player.speed - 8) / 45));
    V.lance.userData.comet.position.z = -0.05 - ((t * (1 + sp * 7)) % 1) * 0.5;
    V.lance.userData.comet.material.color.setHex(sp > 0.85 ? 0xffffff : sp > 0.4 ? 0xffe27a : 0x8a7a4a);
    V.drum.userData.skin.scale.set(1, 1, 1); V.drum.userData.skin.position.z = -0.225 - this.recoil * 0.35;
    const left = lo.ammo.swarm ?? 0;
    V.swarm.userData.tips.forEach((q, i) => { q.visible = i < left && lo.cool <= 0.2; q.material.color.setHex(i < lo.locks.length ? 0xffffff : 0xff9a3c); });
    V.line.userData.claw.visible = lo.cool <= 0.25 && (lo.ammo.line || 0) > 0; V.line.userData.claw.rotation.z = t * 0.8;
    V.flare.userData.coal.visible = lo.cool <= 0.3 && (lo.ammo.flare || 0) > 0; V.flare.userData.coal.scale.setScalar(0.9 + Math.sin(t * 17) * 0.12);
    V.runaway.userData.eye.material.color.setHex(Math.sin(t * 9) > 0 ? 0xff5a3a : 0x5a1c14); V.runaway.children[0].visible = true;
    const pl = Math.max(0, this.recoil) * 6;
    V.chord.userData.strings.forEach((q, i) => { q.position.y = 0.05 + Math.sin(t * 60 + i) * 0.012 * pl; });
    V.sun.userData.lens.scale.set(1, 1, 0.4 + (lo.beaming ? 0.35 + Math.random() * 0.2 : 0)); V.sun.userData.lens.material.color.setHex(lo.beaming ? 0xffffff : 0xfff1a8);
  },

  // ---------------------------------------------------------------- lines of light
  streak(x, y, z, x2, y2, z2, { w = 0.1, gw = 0.5, core = 0xffffff, glow = 0x9ef0ff, life = 0.2, op = 0.6 } = {}) {
    let s = this.streakPool.pop();
    if (!s) { s = { core: new THREE.Mesh(TAPER, basic(0xffffff, { transparent: true })), glow: new THREE.Mesh(TAPER, basic(0xffffff, { ...ADD, opacity: 0.6 })) }; this.scene.add(s.core, s.glow); }
    const L = Math.max(0.01, Math.hypot(x2 - x, y2 - y, z2 - z));
    for (const m of [s.core, s.glow]) { m.visible = true; m.position.set((x + x2) / 2, (y + y2) / 2, (z + z2) / 2); m.lookAt(x2, y2, z2); }
    s.core.material.color.setHex(core); s.glow.material.color.setHex(glow);
    Object.assign(s, { t: 0, life, w, gw, L, op });
    s.core.scale.set(w, w, L); s.glow.scale.set(gw, gw, L);
    this.streaks.push(s);
    return s;
  },
  // A ring that grows. dir: which way it faces (null = flat on the ground).
  ringFx(x, y, z, { r0 = 0.5, r1 = 8, life = 0.4, color = 0xffffff, dir = null, vx = 0, vy = 0, vz = 0, op = 0.9 } = {}) {
    let r = this.ringPool.pop();
    if (!r) { r = { m: new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 3, 26), basic(0xffffff, { transparent: true, depthWrite: false, side: THREE.DoubleSide })) }; this.scene.add(r.m); }
    r.m.visible = true; r.m.position.set(x, y, z);
    r.m.quaternion.setFromUnitVectors(_n.set(0, 0, 1), dir ? _p.set(dir.x, dir.y, dir.z).normalize() : _p.set(0, 1, 0));
    r.m.material.color.setHex(color);
    Object.assign(r, { t: 0, life, r0, r1, vx, vy, vz, op });
    this.rings.push(r);
  },
  puff(x, y, z, n, col, { speed = 6, up = 4, life = 0.5, s0 = 0.5, s1 = 1.2, grav = 4, drag = 2, add = false } = {}) {
    const P = add ? this.fx.jet : this.fx.dust;
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.6); P.spawn(x, y, z, Math.cos(a) * s, up * (0.3 + Math.random()), Math.sin(a) * s, life * (0.7 + Math.random() * 0.6), s0, s1, col, 0.9, grav, drag); }
  },

  // ---------------------------------------------------------------- events
  handleArsenal(e) {
    const C = this.C;
    switch (e.type) {
      case 'lance': {
        const foe = e.team === 'red' && !e.human;
        this.streak(e.x, e.y, e.z, e.x2, e.y2, e.z2, { w: 0.05 + e.power * 0.16, gw: 0.3 + e.power * 1, glow: e.long ? 0xff3b30 : foe ? 0xff8a5a : 0xffd84a, life: 0.18 + e.power * 0.22 });
        this.puff(e.x2, e.y2, e.z2, 5 + Math.round(e.power * 9), C.lance, { speed: 12, up: 8, life: 0.25, s0: 0.3, s1: 0.05, grav: 16, drag: 0, add: true });
        break;
      }
      case 'drum': {
        const d = { x: e.dx, y: e.dy, z: e.dz };
        for (let i = 0; i < 4; i++) { const k = 2 + i * 2.6; this.ringFx(e.x + d.x * k, e.y + d.y * k, e.z + d.z * k, { r0: 0.6 + i * 0.9, r1: 2.4 + i * 2.6, life: 0.24 + i * 0.05, color: i % 2 ? 0xffffff : 0xbfe6ff, dir: d, vx: d.x * 26, vy: d.y * 26, vz: d.z * 26 }); }
        for (let i = 0; i < 14; i++) { const s = 24 + Math.random() * 26; this.fx.dust.spawn(e.x + d.x, e.y + d.y, e.z + d.z, d.x * s + (Math.random() - 0.5) * 16, d.y * s + (Math.random() - 0.5) * 12, d.z * s + (Math.random() - 0.5) * 16, 0.35 + Math.random() * 0.2, 0.5, 1.8, C.cloak, 0.8, 2, 3); }
        break;
      }
      case 'chord': this.streak(e.x, e.y, e.z, e.x2, e.y2, e.z2, { w: 0.05, gw: 0.24 + e.note * 0.09, glow: NOTES[Math.min(5, e.note)], life: 0.14 }); if (e.note) this.ringFx(e.x2, e.y2, e.z2, { r0: 0.3, r1: 1 + e.note * 0.5, life: 0.3, color: NOTES[Math.min(5, e.note)], dir: { x: e.x2 - e.x, y: e.y2 - e.y, z: e.z2 - e.z } }); break;
      case 'shatter':
        for (let i = 0; i < 3; i++) this.ringFx(e.x, e.y, e.z, { r0: 0.5, r1: e.r * (0.6 + i * 0.25), life: 0.35 + i * 0.1, color: NOTES[2 + i], dir: { x: Math.random() - 0.5, y: 0.6, z: Math.random() - 0.5 } });
        this.puff(e.x, e.y, e.z, 20, C.chord, { speed: 18, up: 12, life: 0.45, s0: 0.45, s1: 0.1, grav: 18, drag: 0, add: true });
        break;
      case 'beam': {
        let b = this.beams.get(e.by);
        if (!b) { b = { core: new THREE.Mesh(TAPER, basic(0xffffff)), glow: new THREE.Mesh(TAPER, basic(0xffd27a, { ...ADD, opacity: 0.55 })), halo: new THREE.Mesh(TAPER, basic(0xffb347, { ...ADD, opacity: 0.25 })) }; this.scene.add(b.core, b.glow, b.halo); this.beams.set(e.by, b); }
        b.t = 0.13;
        const L = Math.max(0.01, Math.hypot(e.x2 - e.x, e.y2 - e.y, e.z2 - e.z));
        for (const [m, w] of [[b.core, 0.07], [b.glow, 0.24], [b.halo, 0.6]]) { m.visible = true; m.position.set((e.x + e.x2) / 2, (e.y + e.y2) / 2, (e.z + e.z2) / 2); m.lookAt(e.x2, e.y2, e.z2); m.scale.set(w, w, L); m.userData.w = w; }
        this.puff(e.x2, e.y2, e.z2, 2, C.sun, { speed: 8, up: 8, life: 0.22, s0: 0.5, s1: 0.1, grav: 8, drag: 0, add: true });
        break;
      }
      case 'flareLand': this.puff(e.x, e.y + 0.5, e.z, 16, C.flare, { speed: 9, up: 9, life: 0.6, s0: 0.6, s1: 0.1, grav: 12, drag: 0.5, add: true }); this.ringFx(e.x, e.y + 0.4, e.z, { r0: 1, r1: 8, life: 0.4, color: 0xffb347 }); break;
      case 'tied': case 'roped': this.ringFx(e.x, e.y + 0.6, e.z, { r0: 2.6, r1: 0.4, life: 0.3, color: 0xffd27a }); this.puff(e.x, e.y, e.z, 8, C.line, { speed: 6, up: 4, life: 0.3, s0: 0.3, s1: 0.05, add: true }); break;
      case 'lampOn': this.ringFx(e.x, e.y + 0.5, e.z, { r0: 1, r1: 12, life: 0.7, color: 0xffd27a }); break;
      case 'lampBlock': for (let i = 0; i < 3; i++) this.ringFx(e.x, e.y + 5 + i * 3, e.z, { r0: 12 - i * 3, r1: 2, life: 0.45, color: 0xfff1a8 }); this.puff(e.x, e.y + 9, e.z, 24, C.sun, { speed: 14, up: 8, life: 0.7, s0: 0.7, s1: 0.1, add: true }); break;
      case 'boost': for (let i = 0; i < 3; i++) this.ringFx(e.x - e.dx * i * 1.6, e.y - e.dy * i * 1.6, e.z - e.dz * i * 1.6, { r0: 0.5, r1: 2.4 + i, life: 0.35, color: 0x8fe9ff, dir: { x: e.dx, y: e.dy, z: e.dz } }); this.puff(e.x, e.y, e.z, 12, C.xbow, { speed: 8, up: 3, life: 0.4, s0: 0.6, s1: 0.1, add: true }); break;
      case 'decoy': case 'cloak': this.puff(e.x, e.y, e.z, 18, C.cloak, { speed: 7, up: 3, life: 0.6, s0: 0.6, s1: 1.8 }); break;
      case 'decoyPop': this.puff(e.x, e.y, e.z, 26, C.cloak, { speed: 13, up: 7, life: 0.7, s0: 0.8, s1: 2.2 }); this.ringFx(e.x, e.y, e.z, { r0: 0.6, r1: 7, life: 0.35, color: 0xffffff }); break;
      case 'slam': this.ringFx(e.x, e.y, e.z, { r0: 0.4, r1: 4.6, life: 0.28, color: 0xffffff, dir: { x: Math.random() - 0.5, y: 0.3, z: Math.random() - 0.5 } }); this.puff(e.x, e.y, e.z, 14, C.spark, { speed: 16, up: 9, life: 0.35, s0: 0.45, s1: 0.05, grav: 20, drag: 0, add: true }); break;
      case 'block': this.ringFx(e.x, e.y, e.z, { r0: 0.3, r1: 1.4, life: 0.18, color: 0xff6a5a, dir: { x: Math.random() - 0.5, y: 0, z: Math.random() - 0.5 } }); break;
      case 'marked': this.ringFx(e.x, e.y, e.z, { r0: 3, r1: 0.8, life: 0.35, color: 0xffd27a }); break;
      case 'cargoUp': case 'cargoHome': this.ringFx(e.x, e.y, e.z, { r0: 0.5, r1: e.type === 'cargoHome' ? 14 : 4, life: 0.5, color: 0xc9a2ff }); break;
      case 'turned': { const col = e.team === 'blue' ? 0x7fb4ff : 0xff8a8a; for (let i = 0; i < 3; i++) this.ringFx(e.x, e.y - 0.8 + i * 0.8, e.z, { r0: 0.4, r1: 3.4, life: 0.5 + i * 0.12, color: col }); break; }
      default: return false;
    }
    return true;
  },

  // ---------------------------------------------------------------- every frame
  updateArsenal(dt, t) {
    const c = this.combat;
    // Fading lines and rings
    let keep = [];
    for (const s of this.streaks) {
      s.t += dt;
      const k = 1 - s.t / s.life;
      if (k <= 0) { s.core.visible = s.glow.visible = false; this.streakPool.push(s); continue; }
      s.core.scale.set(s.w * k, s.w * k, s.L); s.glow.scale.set(s.gw * k, s.gw * k, s.L); s.glow.material.opacity = s.op * k;
      keep.push(s);
    }
    this.streaks = keep; keep = [];
    for (const r of this.rings) {
      r.t += dt;
      const k = r.t / r.life;
      if (k >= 1) { r.m.visible = false; this.ringPool.push(r); continue; }
      r.m.scale.setScalar(Math.max(0.01, r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k))));
      r.m.position.x += r.vx * dt; r.m.position.y += r.vy * dt; r.m.position.z += r.vz * dt;
      r.m.material.opacity = r.op * (1 - k);
      keep.push(r);
    }
    this.rings = keep;
    for (const b of this.beams.values()) {
      if (b.t <= 0) continue;
      b.t -= dt;
      const on = b.t > 0;
      for (const m of [b.core, b.glow, b.halo]) { m.visible = on; const w = m.userData.w * (0.85 + Math.random() * 0.3); m.scale.x = m.scale.y = w; }
    }

    // Embers
    c.embers.forEach((e, i) => {
      if (i >= 60) return;
      const fade = Math.min(1, (e.life - e.t) / 2), s = (0.85 + Math.sin(t * 9 + e.nid) * 0.2) * fade;
      _m.compose(_p.set(e.x, e.y + Math.sin(t * 3 + e.nid) * 0.12, e.z), _q.setFromEuler(_e.set(0, t * 3 + e.nid, 0)), _s.setScalar(s));
      this.emberCore.setMatrixAt(i, _m); this.emberGlow.setMatrixAt(i, _m);
    });
    this.emberCore.count = this.emberGlow.count = Math.min(60, c.embers.length);
    if (c.embers.length) { this.emberCore.instanceMatrix.needsUpdate = true; this.emberGlow.instanceMatrix.needsUpdate = true; }

    // Slipstream ice, lying along the slope
    c.patches.forEach((q, i) => {
      if (i >= 70) return;
      if (!q.n) { q.n = { x: 0, y: 1, z: 0 }; const h = c.terrain.sample(q.x, q.z, q.n); if (Math.abs(q.y - h) > 1.2) q.n = { x: 0, y: 1, z: 0 }; }
      const s = q.r * Math.min(1, q.t * 6) * Math.min(1, (q.life - q.t) / 0.8);
      _m.compose(_p.set(q.x + q.n.x * 0.12, q.y + q.n.y * 0.12, q.z + q.n.z * 0.12), _q.setFromUnitVectors(_u, _n.set(q.n.x, q.n.y, q.n.z)), _s.setScalar(Math.max(0.01, s)));
      this.patchIce.setMatrixAt(i, _m); this.patchRim.setMatrixAt(i, _m);
    });
    this.patchIce.count = this.patchRim.count = Math.min(70, c.patches.length);
    if (c.patches.length) { this.patchIce.instanceMatrix.needsUpdate = true; this.patchRim.instanceMatrix.needsUpdate = true; }

    // Fires
    let f = 0, g = 0;
    for (const q of c.fires.slice(0, 14)) {
      const grow = Math.min(1, q.t * 4) * Math.min(1, (q.life - q.t) / 0.7);
      for (let k = 0; k < 7; k++) {
        const a = k * 2.4 + q.nid, r = q.r * (k ? 0.28 + ((k * 37) % 10) * 0.055 : 0), x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, y = c.terrain.height(x, z), up = Math.abs(y - q.y) < 3 ? y : q.y;
        const s = grow * (0.75 + 0.35 * Math.sin(t * 13 + k * 2 + q.nid));
        _m.compose(_p.set(x, up - 0.1, z), _q.setFromEuler(_e.set(Math.sin(t * 7 + k) * 0.12, a, Math.cos(t * 6 + k) * 0.12)), _s.set(grow, Math.max(0.05, s), grow));
        this.flameA.setMatrixAt(f, _m); this.flameB.setMatrixAt(f, _m); f++;
      }
      _m.compose(_p.set(q.x, q.y + 0.2, q.z), _q.identity(), _s.setScalar(q.r * grow));
      this.fireGlow.setMatrixAt(g++, _m);
      if (Math.random() < dt * 9) this.fx.dust.spawn(q.x + (Math.random() - 0.5) * q.r, q.y + 2, q.z + (Math.random() - 0.5) * q.r, 0, 4, 0, 1.1, 0.5, 1.7, this.C.smoke, 0.5, -1, 0.5);
    }
    this.flameA.count = this.flameB.count = f; this.fireGlow.count = g;
    if (f) for (const m of [this.flameA, this.flameB, this.fireGlow]) m.instanceMatrix.needsUpdate = true;

    this.updateLampModels(t);
    this.updateDecoyModels(t);
    this.updateRopes();
    this.updateLasers(t);
  },

  updateLampModels(t) {
    const L = this.combat.lamps;
    for (const [l, m] of this.lampModels) if (!L.includes(l)) { this.scene.remove(m); this.lampModels.delete(l); }
    for (const l of L) {
      let m = this.lampModels.get(l);
      if (!m) {
        m = new THREE.Group();
        const post = new THREE.Mesh(mergeGeometries([paint(new THREE.CylinderGeometry(0.08, 0.13, 2.4, 6).translate(0, 1.2, 0), 0x586170), paint(new THREE.CylinderGeometry(0.42, 0.52, 0.18, 8).translate(0, 0.09, 0), 0x3a4250), paint(new THREE.TorusGeometry(0.42, 0.05, 4, 12).translate(0, 2.7, 0), 0xf2c14e)]), toonMaterial({ vertexColors: true }));
        const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.33, 1), basic(0xfff1a8)); orb.position.y = 2.7;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2), basic(0xffd27a, { ...ADD, opacity: 0.1, side: THREE.DoubleSide }));
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.016, 3, 40).rotateX(Math.PI / 2), basic(0xffd27a, { transparent: true, opacity: 0.85 }));
        const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), basic(0xffd27a, { ...ADD, opacity: 0.4 })); halo.position.y = 2.7;
        m.add(outlined(post, 1.6), orb, dome, rim, halo);
        m.userData = { orb, dome, rim, halo };
        if (l.big) m.children[0].scale.setScalar(1);
        this.scene.add(m); this.lampModels.set(l, m);
      }
      m.position.set(l.x, l.y, l.z);
      const u = m.userData, left = l.life === Infinity ? 1 : Math.min(1, (l.life - l.t) / 1.5), r = l.r * Math.min(1, 0.2 + l.t * 2.4) * left, blink = l.life !== Infinity && l.life - l.t < 3 ? 0.6 + 0.4 * Math.sin(t * 16) : 1;
      u.dome.scale.setScalar(Math.max(0.01, r)); u.rim.scale.setScalar(Math.max(0.01, r)); u.rim.position.y = 0.35;
      u.orb.scale.setScalar(blink * (l.power ?? 1)); u.halo.scale.setScalar((1 + Math.sin(t * 5) * 0.12) * blink * (l.power ?? 1));
      u.dome.material.opacity = 0.1 * blink;
    }
  },

  updateDecoyModels(t) {
    const D = this.combat.decoys;
    for (const [d, m] of this.decoyModels) if (!D.includes(d)) { this.scene.remove(m.group); this.decoyModels.delete(d); }
    for (const d of D) {
      let m = this.decoyModels.get(d);
      if (!m) { m = makeTrooperModel(TEAM_HEX[d.team] || TEAM_HEX.blue); m.setClass(d.cls); this.scene.add(m.group); this.decoyModels.set(d, m); }
      m.update(d.p, t);
      m.group.visible = Math.sin(t * 40 + d.nid) > -0.85;                // a faint flicker gives it away to friends
    }
  },

  // Lifeline ropes: from whoever is tied to where they are tied.
  updateRopes() {
    let n = 0;
    for (const a of [...this.combat.actors, ...this.combat.units]) {
      const r = a.tether;
      if (!r || a.dead) continue;
      let m = this.ropePool[n];
      if (!m) { m = new THREE.Mesh(UNIT, basic(0xffd27a)); this.scene.add(m); this.ropePool[n] = m; }
      const p = a.p.pos, y = p.y + (a.cy ?? 0.9), L = Math.max(0.01, Math.hypot(r.x - p.x, r.y - y, r.z - p.z));
      m.visible = true; m.position.set((p.x + r.x) / 2, (y + r.y) / 2, (p.z + r.z) / 2); m.lookAt(r.x, r.y, r.z); m.scale.set(0.08, 0.08, L);
      n++;
    }
    for (let i = n; i < this.ropePool.length; i++) this.ropePool[i].visible = false;
  },

  // Longsight: a thin red line that settles, freezes, then fires.
  updateLasers(t) {
    let n = 0;
    for (const a of this.combat.actors) {
      const l = a.laser;
      if (!l || a.dead) continue;
      let m = this.laserPool[n];
      if (!m) { m = { line: new THREE.Mesh(UNIT, basic(0xff3b30, { transparent: true, fog: false })), dot: new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), basic(0xff5a4a, { fog: false })) }; this.scene.add(m.line, m.dot); this.laserPool[n] = m; }
      const p = a.p.pos, x = p.x, y = p.y + 1.6, z = p.z, L = Math.max(0.01, Math.hypot(l.x - x, l.y - y, l.z - z)), w = l.hot ? 0.16 : 0.05;
      m.line.visible = m.dot.visible = true;
      m.line.position.set((x + l.x) / 2, (y + l.y) / 2, (z + l.z) / 2); m.line.lookAt(l.x, l.y, l.z); m.line.scale.set(w, w, L);
      m.line.material.opacity = l.hot ? (Math.sin(t * 60) > 0 ? 1 : 0.5) : 0.5; m.line.material.color.setHex(l.hot ? 0xffb0a0 : 0xff3b30);
      m.dot.position.set(x, y, z); m.dot.scale.setScalar(l.hot ? 1.1 : 0.55 + Math.sin(t * 12) * 0.15);
      n++;
    }
    for (let i = n; i < this.laserPool.length; i++) this.laserPool[i].line.visible = this.laserPool[i].dot.visible = false;
  },

  // ---------------------------------------------------------------- troopers with something extra
  // Colours, the Bulwark's plate, cloaks. Called for every trooper that is not you.
  dressActor(a, m, t) {
    if (a.frontShield && !m.plate) {
      const g = new THREE.Mesh(mergeGeometries([paint(new THREE.CylinderGeometry(0.95, 1.05, 0.16, 6).rotateX(Math.PI / 2).scale(1, 1.15, 1), 0x1d2029), paint(new THREE.BoxGeometry(0.3, 1.2, 0.12).translate(0, 0, 0.1), 0x3a4250)]), toonMaterial({ vertexColors: true }));
      const seam = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.035, 3, 6), basic(0xff3b30)); seam.position.z = -0.1; seam.scale.y = 1.15;
      m.plate = new THREE.Group(); m.plate.add(outlined(g, 2), seam); m.plate.position.set(0, 1.12, -0.85); m.group.add(m.plate);
    }
    if (m.plate) m.plate.visible = !!a.frontShield;
    if (a.cloakT > 0) m.group.visible = Math.sin(t * 9 + a.id) > 0.93;
    if (a.sunrun && Math.random() < 0.4) this.fx.jet.spawn(a.p.pos.x + (Math.random() - 0.5), a.p.pos.y + Math.random() * 1.8, a.p.pos.z + (Math.random() - 0.5), 0, 2, 0, 0.4, 0.5, 0.1, this.C.sun, 0.9, 0, 0);
  },
};
