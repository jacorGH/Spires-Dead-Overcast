// Visuals for combat: projectiles, toon explosions, turrets, generators,
// drones, supply stations, and the first-person weapon.

import * as THREE from 'three';
import { toonMaterial, outlineMaterial, smoothHullGeometry } from './toon.js';
import { WEAPONS } from '../loadout.js';
import { makeTrooperModel } from '../assets.js';
import { TAPER, ArsenalView, ARSENAL_COLORS, makeArsenalProjectile } from './arsenalView.js';
import { UnitView } from './unitView.js';

const TEAM_HEX = { blue: 0x2f7bf6, red: 0xe5484d };

function outlined(mesh, px = 2, color = 0x141924) {
  const g = new THREE.Group();
  const o = new THREE.Mesh(smoothHullGeometry(mesh.geometry), outlineMaterial(color, px, 900));
  o.position.copy(mesh.position); o.rotation.copy(mesh.rotation); o.scale.copy(mesh.scale);
  g.add(mesh, o);
  return g;
}

const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });

// ---------------------------------------------------------------- projectiles
function makeProjectile(id) {
  const extra = makeArsenalProjectile(id);
  if (extra) return extra;
  const g = new THREE.Group();
  if (id === 'sentry') {
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.3), basic(0xffffff));
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 1.6), basic(0x8fe9ff, { transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(core, glow);
  } else if (id === 'edisc') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 14), toonMaterial({ color: 0xdfe6ef }));
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 10), basic(0xff5a5a));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.06, 4, 18).rotateX(Math.PI / 2), basic(0xff5a5a));
    g.add(outlined(body, 1.5), core, rim);
    g.userData.spin = true;
  } else if (id === 'xbow') {
    // Wide crescent energy head + short shaft, flies point-first.
    const head = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.09, 3, 14, Math.PI * 0.8).rotateZ(Math.PI * 0.1), basic(0xdffbff));
    head.scale.set(1, 0.45, 1);
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.22, 3, 14, Math.PI * 0.8).rotateZ(Math.PI * 0.1),
      basic(0x7fe6ff, { transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(1, 0.45, 1);
    // lookAt() points local +Z along the flight path, so the wide arch sits at +Z.
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.1).translate(0, 0, -0.45), basic(0x9ef0ff));
    const crescent = new THREE.Group();
    crescent.add(head, glow);
    crescent.position.set(0, -0.22, 0.35);
    g.add(crescent, shaft);
    g.userData.orient = true;
  } else if (id === 'glaive') {
    const blades = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.22).translate(0.65, 0, 0), toonMaterial({ color: 0xffd27a }));
      b.rotation.y = (k / 3) * Math.PI * 2;
      blades.add(b);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 8), basic(0xffb347));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.05, 3, 20).rotateX(Math.PI / 2),
      basic(0xffb347, { transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(blades, hub, ring);
    g.userData.spin = true;
    g.userData.spinFast = true;
  } else if (id === 'thunder') {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), toonMaterial({ color: 0x2c323d, flatShading: true }));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.07, 4, 12), basic(0xb8c4ff));
    const band2 = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.07, 4, 12).rotateX(Math.PI / 2), basic(0xb8c4ff));
    g.add(outlined(b, 1.5), band, band2);
    g.userData.tumble = true;
  } else if (id === 'shard') {
    const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), basic(0xdffff4));
    b.scale.set(0.7, 0.7, 4.2);
    const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), basic(0x7fffd4, { transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(0.7, 0.7, 4);
    g.add(b, glow);
    g.userData.orient = true;
  } else if (id === 'beacon') {
    const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), basic(0xffb347));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 3, 12), basic(0xff3b30));
    g.add(b, ring);
    g.userData.tumble = true;
  } else if (id === 'grav') {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), basic(0x0b0614));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.08, 4, 18), basic(0xb072ff));
    g.add(outlined(b, 2.5, 0xb072ff), ring);
    g.userData.tumble = true;
  } else { // plasma
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), basic(0xffd08a));
    const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), basic(0xff7a2a, { transparent: true, opacity: 0.45, depthWrite: false }));
    g.add(b, halo);
    g.userData.pulse = true;
  }
  return g;
}

// ---------------------------------------------------------------- explosions
const EXP_COLORS = [0xffffff, 0xfff1a8, 0xffb347, 0xff6a3d];
class Explosion {
  constructor() {
    this.group = new THREE.Group();
    this.coreMat = basic(0xffffff, { transparent: true, depthWrite: false });
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), this.coreMat);
    this.ringMat = basic(0xfff1a8, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 3, 28).rotateX(Math.PI / 2), this.ringMat);
    this.group.add(this.core, this.ring);
    this.t = 1; this.life = 0.55; this.r = 1;
    this.group.visible = false;
  }
  start(x, y, z, r, tint) {
    this.group.position.set(x, y, z);
    this.group.rotation.set(Math.random() * 0.4, Math.random() * 6, Math.random() * 0.4);
    this.r = Math.max(r, 1.5);
    this.t = 0;
    this.life = 0.35 + this.r * 0.025;
    this.tint = tint;
    this.group.visible = true;
  }
  update(dt) {
    if (!this.group.visible) return;
    this.t += dt;
    const k = this.t / this.life;
    if (k >= 1) { this.group.visible = false; return; }
    const ease = 1 - Math.pow(1 - k, 3);
    const s = this.r * (0.25 + 0.4 * ease);
    this.core.scale.setScalar(s);
    this.ring.scale.setScalar(this.r * (0.3 + 0.9 * ease));
    // Hard colour steps instead of smooth fades — toon fireball.
    const step = Math.min(EXP_COLORS.length - 1, Math.floor(k * EXP_COLORS.length));
    this.coreMat.color.setHex(this.tint && step >= 2 ? this.tint : EXP_COLORS[step]);
    this.coreMat.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    this.ringMat.opacity = (1 - k) * 0.9;
  }
}

// ---------------------------------------------------------------- the view
export class CombatView {
  constructor(scene, camera, combat, fx) {
    this.scene = scene;
    this.camera = camera;
    this.combat = combat;
    this.fx = fx; // { jet: Particles, dust: Particles }
    this.projMeshes = new Map();
    this.pools = {};
    this.explosions = Array.from({ length: 14 }, () => new Explosion());
    for (const e of this.explosions) scene.add(e.group);
    this.expI = 0;

    this.buildTurrets();
    this.buildGens();
    this.buildDrones();
    this.stationMeshes = combat.stations.map((s) => this.makeStation(s, TEAM_HEX[s.team] || 0x2f7bf6));
    this.deployedMeshes = new Map();   // station object -> mesh
    this.buildViewmodels();
    this.actorModels = new Map();
    this.boltGeo = new THREE.BoxGeometry(1, 1, 1);
    this.bolts = [];
    this.boltPool = [];
    this.wellMeshes = new Map();
    this.strikeMeshes = new Map();
    this.flashCols = [];
    this.buildObjectives();

    this.C = {
      xbow: new THREE.Color(0x9ef0ff), edisc: new THREE.Color(0xff6a6a), thunder: new THREE.Color(0xb8c4ff),
      glaive: new THREE.Color(0xffb347), plasma: new THREE.Color(0xffa040), shard: new THREE.Color(0x7fffd4),
      smoke: new THREE.Color(0x5a5f69), dust: new THREE.Color(0xd9d2bf), spark: new THREE.Color(0xfff1a8),
      grav: new THREE.Color(0xb072ff), bolt: new THREE.Color(0xbff6ff),
      ...Object.fromEntries(Object.entries(ARSENAL_COLORS).map(([k, v]) => [k, new THREE.Color(v)])),
    };
    this.buildArsenal();
    this.units = new UnitView(scene, combat, fx, this.C);
  }

  // ---------- defenses ----------
  buildTurrets() {
    this.turretMeshes = this.combat.turrets.map((t) => this.makeTurret(t));
  }

  makeTurret(t) {
    {
      const g = new THREE.Group();
      g.position.set(t.x, t.y, t.z);
      if (t.small) g.scale.setScalar(0.78);   // engineer sentry
      const baseMat = toonMaterial({ color: 0x586170 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.9, 8).translate(0, 0.45, 0), baseMat);
      const head = new THREE.Group();
      head.position.y = 1.4;
      head.rotation.order = 'YXZ';
      const hb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 1.5), toonMaterial({ color: 0xc9ced6 }));
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 1.52), basic(TEAM_HEX[t.team] || 0xe5484d));
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.6, 8).rotateX(Math.PI / 2).translate(0, 0, 1.3), toonMaterial({ color: 0x3a4250 }));
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.1).translate(0, 0.1, 0.76), basic(0xffd08a));
      head.add(outlined(hb), stripe, outlined(barrel, 1.5), eye);
      g.add(outlined(base), head);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.scene.add(g);
      return { g, head, eye, stripe };
    }
  }

  // Engineer ammo crate: a team-striped box with a floating plus sign.
  makeCrate(c) {
    const g = new THREE.Group();
    g.position.set(c.x, c.y, c.z);
    g.rotation.y = c.yaw || 0;
    const team = TEAM_HEX[c.team] || 0x2f7bf6;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.0).translate(0, 0.45, 0), toonMaterial({ color: 0x586170 }));
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.14, 1.06).translate(0, 0.92, 0), toonMaterial({ color: team }));
    const plus = new THREE.Group();
    plus.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.14), basic(0x7ee07a)), new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), basic(0x7ee07a)));
    plus.position.y = 1.7;
    g.add(outlined(body), outlined(lid, 1.5), plus);
    g.userData.plus = plus;
    body.castShadow = true;
    this.scene.add(g);
    if (!this.crateMeshes) this.crateMeshes = [];
    this.crateMeshes.push(g);
  }

  buildGens() {
    this.genMeshes = this.combat.gens.map((gen) => {
      const g = new THREE.Group();
      g.position.set(gen.x, gen.y, gen.z);
      g.rotation.y = gen.yaw;
      const body = new THREE.Mesh(new THREE.BoxGeometry(gen.he[0] * 2, gen.he[1] * 2, gen.he[2] * 2), toonMaterial({ color: 0x586170 }));
      const coreMat = basic(0xff5a5a);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.2, 8).translate(0, gen.he[1] + 0.5, 0), coreMat);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(gen.he[0] * 1.7, 0.24, gen.he[2] * 1.7).translate(0, gen.he[1] + 0.12, 0), coreMat);
      const fins = new THREE.Mesh(new THREE.BoxGeometry(gen.he[0] * 2.15, 0.5, 0.35).translate(0, 0, 0), toonMaterial({ color: 0x3a4250 }));
      g.add(outlined(body), outlined(core, 1.5), cap, fins);
      body.castShadow = true;
      this.scene.add(g);
      return { g, coreMat, core };
    });
  }

  buildDrones() {
    this.droneMeshes = this.combat.drones.map(() => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), toonMaterial({ color: 0xe5484d, flatShading: true }));
      body.scale.set(1.3, 0.55, 1.3);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.12, 4, 16).rotateX(Math.PI / 2), toonMaterial({ color: 0x3a4250 }));
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), basic(0xffe27a));
      eye.position.y = -0.45;
      const ringG = outlined(ring, 1.5);
      g.add(outlined(body, 2), ringG, eye);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.scene.add(g);
      return { g, ringG };
    });
  }

  makeStation(s, color) {
    const g = new THREE.Group();
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = s.yaw || 0;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.3, 10).translate(0, 0.15, 0), toonMaterial({ color: 0x586170 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.12, 4, 20).rotateX(Math.PI / 2).translate(0, 0.33, 0), basic(color));
    const postGeo = new THREE.BoxGeometry(0.35, 3.2, 0.35);
    const pm = toonMaterial({ color: 0xc9ced6 });
    const p1 = new THREE.Mesh(postGeo, pm); p1.position.set(-2.1, 1.6, 0);
    const p2 = new THREE.Mesh(postGeo, pm); p2.position.set(2.1, 1.6, 0);
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, 0.5), toonMaterial({ color: color }));
    top.position.y = 3.3;
    const holo = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), basic(color));
    holo.position.y = 1.9;
    g.add(outlined(pad), ring, outlined(p1), outlined(p2), outlined(top), holo);
    g.userData.holo = holo;
    this.scene.add(g);
    return g;
  }

  // ---------- first-person weapons ----------
  buildViewmodels() {
    this.vmRoot = new THREE.Group();
    this.camera.add(this.vmRoot);
    this.vm = {};
    const metal = toonMaterial({ color: 0x586170 });
    const light = toonMaterial({ color: 0xc9ced6 });
    const dark = toonMaterial({ color: 0x2c323d });
    const mk = (geo, mat, pos, rot) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); return m; };
    const add = (g, m, px = 1.5) => g.add(outlined(m, px));

    // Arc Crossbow: stock, two angled limbs, glowing crescent bolt that draws back with charge.
    const xbow = new THREE.Group();
    add(xbow, mk(new THREE.BoxGeometry(0.1, 0.12, 0.62), light, [0, 0, 0.02]));
    add(xbow, mk(new THREE.BoxGeometry(0.07, 0.16, 0.12), dark, [0, -0.13, 0.2]));
    for (const sx of [-1, 1]) add(xbow, mk(new THREE.BoxGeometry(0.34, 0.04, 0.05), metal, [sx * 0.17, 0.02, -0.24], [0, sx * 0.45, 0]));
    const xbolt = new THREE.Group();
    const xhead = mk(new THREE.TorusGeometry(0.13, 0.022, 3, 10, Math.PI * 0.8).rotateZ(Math.PI * 0.1), basic(0xdffbff));
    xhead.position.set(0, -0.04, -0.27);
    xbolt.add(xhead, mk(new THREE.BoxGeometry(0.02, 0.02, 0.36), basic(0x9ef0ff), [0, 0, -0.08]));
    xbolt.position.y = 0.08;
    const string = mk(new THREE.BoxGeometry(0.42, 0.012, 0.012), basic(0x9ef0ff), [0, 0.08, -0.1]);
    xbow.add(xbolt, string);
    xbow.userData = { bolt: xbolt, string, head: xhead };
    this.vm.xbow = xbow;

    // Spiral Glaive: a three-blade spinner on a launcher arm.
    const glaive = new THREE.Group();
    add(glaive, mk(new THREE.BoxGeometry(0.11, 0.13, 0.4), metal, [0, -0.02, 0.08]));
    const spinner = new THREE.Group();
    spinner.position.set(0, 0.05, -0.2);
    for (let k = 0; k < 3; k++) {
      const b = mk(new THREE.BoxGeometry(0.28, 0.02, 0.06).translate(0.12, 0, 0), toonMaterial({ color: 0xffd27a }));
      b.rotation.y = (k / 3) * Math.PI * 2;
      spinner.add(b);
    }
    spinner.add(mk(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), basic(0xffb347)));
    glaive.add(spinner);
    glaive.userData.spinner = spinner;
    this.vm.glaive = glaive;

    // Thunderhead: wide-mouth launcher with a tiny storm swirling in the barrel.
    const thunder = new THREE.Group();
    add(thunder, mk(new THREE.CylinderGeometry(0.15, 0.1, 0.5, 10).rotateX(Math.PI / 2), dark, [0, 0.02, -0.1]));
    add(thunder, mk(new THREE.BoxGeometry(0.16, 0.16, 0.2), metal, [0, -0.02, 0.22]));
    thunder.add(mk(new THREE.TorusGeometry(0.15, 0.02, 4, 12), basic(0xb8c4ff), [0, 0.02, -0.36]));
    const storm = mk(new THREE.IcosahedronGeometry(0.08, 0), basic(0x5a6270), [0, 0.02, -0.33]);
    thunder.add(storm);
    thunder.userData.storm = storm;
    this.vm.thunder = thunder;

    // Shard Repeater: compact body with a crystal magazine.
    const shard = new THREE.Group();
    add(shard, mk(new THREE.BoxGeometry(0.13, 0.13, 0.42), light, [0, 0, 0.04]));
    add(shard, mk(new THREE.BoxGeometry(0.05, 0.05, 0.22), metal, [0, 0.01, -0.26]));
    const crystal = mk(new THREE.OctahedronGeometry(0.07, 0), basic(0x7fffd4), [0, 0.12, 0.02]);
    crystal.scale.set(1, 1.6, 1);
    shard.add(crystal);
    shard.userData.crystal = crystal;
    this.vm.shard = shard;

    // Lightning Rifle: long rail with glowing coils.
    const bolt = new THREE.Group();
    add(bolt, mk(new THREE.BoxGeometry(0.1, 0.12, 0.7), light, [0, 0, -0.08]));
    add(bolt, mk(new THREE.BoxGeometry(0.06, 0.16, 0.14), dark, [0, -0.13, 0.16]));
    const coils = [];
    for (let i = 0; i < 3; i++) {
      const c = mk(new THREE.TorusGeometry(0.075, 0.018, 4, 10), basic(0x9ef0ff), [0, 0, -0.18 - i * 0.12]);
      bolt.add(c); coils.push(c);
    }
    bolt.userData.coils = coils;
    this.vm.bolt = bolt;

    // Gravity Cannon: chunky bell with a dark orb in the throat.
    const grav = new THREE.Group();
    add(grav, mk(new THREE.CylinderGeometry(0.15, 0.09, 0.42, 10).rotateX(Math.PI / 2), metal, [0, 0.01, -0.14]));
    add(grav, mk(new THREE.BoxGeometry(0.18, 0.18, 0.24), dark, [0, -0.02, 0.17]));
    grav.add(mk(new THREE.TorusGeometry(0.15, 0.025, 4, 14), basic(0xb072ff), [0, 0.01, -0.35]));
    const orb = mk(new THREE.IcosahedronGeometry(0.08, 0), basic(0x1a0b2e), [0, 0.01, -0.33]);
    grav.add(orb);
    grav.userData.orb = orb;
    this.vm.grav = grav;

    this.buildArsenalVM(mk, add, { metal, light, dark, gold: toonMaterial({ color: 0xe0b04a }), ice: toonMaterial({ color: 0xa9d8f0 }), orange: toonMaterial({ color: 0xe5703a }), violet: toonMaterial({ color: 0x9f86d8 }) });
    for (const k in this.vm) {
      this.vm[k].visible = false;
      this.vm[k].traverse((o) => { if (o.material) o.renderOrder = 5; });
      this.vmRoot.add(this.vm[k]);
    }
    // An ammo light on the back of every weapon, and the glove that holds it.
    const bb = new THREE.Box3(), q = new THREE.Box3();
    for (const k in this.vm) {
      let back = null;
      this.vm[k].updateMatrixWorld(true);
      this.vm[k].traverse((o) => { if (!o.isMesh || !o.material.isMeshToonMaterial) return; q.setFromObject(o); if (!back || q.max.z > bb.max.z + 0.01) { back = o; bb.copy(q); } });
      if (!back) continue;
      const w = Math.min(0.12, (bb.max.x - bb.min.x) * 0.74), h = Math.min(0.09, (bb.max.y - bb.min.y) * 0.6), x = (bb.max.x + bb.min.x) / 2, y = (bb.max.y + bb.min.y) / 2, z = bb.max.z + 0.004;
      const m0 = this.vm[k].worldToLocal(new THREE.Vector3(x, y, z));
      this.vm[k].add(mk(new THREE.BoxGeometry(w, h, 0.006), basic(0x10141c), [m0.x, m0.y, m0.z]));
      const bars = [0, 1, 2, 3].map((i) => { const b = mk(new THREE.BoxGeometry(w * 0.72, h * 0.13, 0.006), basic(WEAPONS[k].color), [m0.x, m0.y - h * 0.32 + i * h * 0.21, m0.z + 0.004]); this.vm[k].add(b); return b; });
      this.vm[k].userData.ammoBars = bars;
    }
    const arm = new THREE.Group();
    const sleeve = mk(new THREE.CylinderGeometry(0.052, 0.07, 0.34, 7), toonMaterial({ color: 0x2f7bf6 }), [0.075, -0.235, 0.36], [1.22, 0, -0.3]);
    const cuff = mk(new THREE.CylinderGeometry(0.06, 0.06, 0.045, 7), light, [0.03, -0.17, 0.215], [1.22, 0, -0.3]);
    const glove = mk(new THREE.BoxGeometry(0.085, 0.09, 0.11), dark, [0.004, -0.135, 0.155], [0.2, 0, 0]);
    for (const m of [sleeve, cuff, glove]) arm.add(outlined(m, 1.5));
    arm.traverse((o) => { if (o.material) o.renderOrder = 5; });
    this.vmRoot.add(arm); this.vmArm = arm;
    this.vmRoot.scale.setScalar(0.92);
    this.vmRoot.position.set(0.3, -0.27, -0.72);
    this.recoil = 0;
    this.spin = 0;
    this.vmBob = 0;
    this.swap = 0;
    this.lastWeapon = null;
  }

  kick(weapon) {
    this.recoil = { shard: 0.03, sun: 0.006, slip: 0.02, thunder: 0.16, xbow: 0.12, drum: 0.2, lance: 0.17, runaway: 0.05, swarm: 0.08 }[weapon] ?? 0.1;
    if (weapon === 'glaive') this.spin += 2.5;
  }

  updateViewmodel(dt, player, lo, show) {
    this.vmRoot.visible = show;
    if (!show) return;
    const id = lo.weapons[lo.cur];
    if (id !== this.lastWeapon) { this.swap = 1; this.lastWeapon = id; }
    for (const k in this.vm) this.vm[k].visible = k === id;
    this.swap = Math.max(0, this.swap - dt * 4);
    this.recoil = Math.max(0, this.recoil - dt * 0.9);
    this.spin *= Math.pow(0.02, dt);
    const sp = player.hSpeed;
    if (player.grounded && !player.skiing && sp > 2) this.vmBob += dt * sp * 0.8;
    const bob = player.grounded && !player.skiing ? Math.sin(this.vmBob) * 0.012 : 0;
    const sway = Math.sin(this.vmBob * 0.5) * 0.008;
    // The gun trails a little behind your turns and leans into a carve.
    let dy = player.yaw - (this.lagYaw ?? player.yaw); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.lagYaw = player.yaw;
    this.lag = (this.lag || 0) + (Math.max(-1, Math.min(1, dy / Math.max(dt, 0.004) * 0.16)) - (this.lag || 0)) * Math.min(1, dt * 9);
    const tuck = player.skiing && player.grounded ? Math.min(1, sp / 60) : 0;
    this.vmRoot.position.set(0.3 + sway + this.lag * 0.03, -0.27 + bob - tuck * 0.012 - this.swap * 0.3 - (player.vel.y > 0 ? 0 : Math.min(0.04, -player.vel.y * 0.001)), -0.72 + this.recoil);
    this.vmRoot.rotation.set(this.recoil * 1.6 + tuck * 0.03, 0.1 + this.lag * 0.09, -tuck * 0.05 + this.lag * 0.06);
    const V = this.vm[id], wd = lo.weapon, full = wd.energyCost ? player.energy / player.energyMax : (lo.ammo[id] || 0) / Math.max(1, lo.maxAmmo(id));
    if (V.userData.ammoBars) V.userData.ammoBars.forEach((b, i) => { b.visible = full > i * 0.25 + 0.001; b.material.color.setHex(full < 0.26 ? 0xff5a4a : wd.color); });
    // Crossbow: bolt slides back as you draw; head glows brighter at full charge.
    const xb = this.vm.xbow.userData;
    const draw = id === 'xbow' && lo.charging ? Math.min(1, lo.charge / lo.weapon.charge) : 0;
    xb.bolt.visible = lo.cool <= 0.1 && (lo.ammo.xbow || 0) > 0;
    xb.bolt.position.z = draw * 0.12;
    xb.string.position.z = -0.1 + draw * 0.12;
    xb.head.material.color.setHex(draw >= 1 ? (Math.sin(performance.now() * 0.03) > 0 ? 0xffffff : 0x7fe6ff) : 0xdffbff);
    this.vm.glaive.userData.spinner.rotation.y += dt * (6 + this.spin * 10);
    this.vm.glaive.userData.spinner.visible = lo.cool <= 0.2 && (lo.ammo.glaive || 0) > 0;
    this.vm.thunder.userData.storm.rotation.set(performance.now() * 0.004, performance.now() * 0.006, 0);
    this.vm.shard.userData.crystal.rotation.y += dt * 4;
    const charged = player.energy >= 24;
    this.vm.bolt.userData.coils.forEach((c, i) => {
      c.material.color.setHex(charged ? (Math.sin(this.vmBob * 3 + i + performance.now() * 0.02) > 0 ? 0xffffff : 0x9ef0ff) : 0x3a4250);
    });
    this.updateArsenalVM(dt, performance.now() / 1000, player, lo);
    const orb = this.vm.grav.userData.orb;
    orb.visible = lo.cool <= 0.2 && (lo.ammo.grav || 0) > 0;
    orb.rotation.y += dt * 6;
  }

  // ---------- actors (bots) ----------
  addActorModel(actor) {
    const old = this.actorModels.get(actor), key = this.lookOf(actor);
    if (old) this.scene.remove(old.group);
    const m = makeTrooperModel(TEAM_HEX[actor.coat || actor.team] || TEAM_HEX.blue, actor.accent || null);
    m.look = key;
    if (actor.coat && actor.coat !== actor.team) {              // a red coat on our side wears our colour on the arm
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 4, 10).rotateX(Math.PI / 2), basic(TEAM_HEX[actor.team]));
      band.position.y = 1.18; m.group.add(band);
    }
    this.scene.add(m.group);
    this.actorModels.set(actor, m);
  }
  lookOf(a) { return `${a.team}/${a.coat || ''}/${a.accent || ''}`; }

  // ---------- objectives (Rush) ----------
  buildObjectives() {
    this.objMeshes = this.combat.objectives.map((o) => {
      const g = new THREE.Group();
      g.position.set(o.x, o.y, o.z);
      g.rotation.y = o.yaw;
      const team = TEAM_HEX[o.team];
      const screenMat = basic(team);
      if (o.type === 'wreck') { /* the wreck is part of the map */ } else if (o.type !== 'fortress') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(o.he[0] * 2, o.he[1] * 2, o.he[2] * 2), toonMaterial({ color: 0x3a4250 }));
        const screen = new THREE.Mesh(new THREE.BoxGeometry(o.he[0] * 1.5, o.he[1] * 0.8, 0.06), screenMat);
        screen.position.set(0, o.he[1] * 0.25, o.he[2] + 0.04);
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 5), toonMaterial({ color: 0xc9ced6 }));
        antenna.position.set(o.he[0] * 0.7, o.he[1] + 1.2, 0);
        g.add(outlined(body), screen, outlined(antenna, 1.5));
      } else {
        const core = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 10, 10), screenMat);
        core.position.y = 0.5;
        const rings = new THREE.Group();
        for (let i = 0; i < 3; i++) {
          const r = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.35, 4, 18).rotateX(Math.PI / 2), toonMaterial({ color: 0xc9ced6 }));
          r.position.y = -3 + i * 3.5;
          rings.add(outlined(r, 1.5));
        }
        g.add(core, rings);
        g.userData.rings = rings;
      }
      const beamMat = new THREE.MeshBasicMaterial({ color: team, transparent: true, opacity: 0.25, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 220, 8, 1, true).translate(0, 110, 0), beamMat);
      g.add(beam);
      this.scene.add(g);
      return { g, screenMat, beam, beamMat, team };
    });
  }

  // ---------- lightning ----------
  boltSegment() {
    let b = this.boltPool.pop();
    if (!b) {
      const core = new THREE.Mesh(this.boltGeo, basic(0xffffff));
      const glow = new THREE.Mesh(this.boltGeo, basic(0x7fe6ff, { transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      b = { core, glow };
      this.scene.add(core, glow);
    }
    b.core.visible = b.glow.visible = true;
    return b;
  }

  drawBolt(e) {
    const parts = [];
    const tint = e.storm ? 0xc8d0ff : e.team === 'red' ? 0xffb0b0 : 0x7fe6ff;
    for (const [ax, ay, az, bx, by, bz] of e.segs) {
      const len = Math.hypot(bx - ax, by - ay, bz - az);
      const n = Math.max(2, Math.min(9, Math.ceil(len / 6)));
      const amp = Math.min(1.4, len * 0.05);
      let px = ax, py = ay, pz = az;
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        const j = i === n ? 0 : amp;
        const qx = ax + (bx - ax) * k + (Math.random() - 0.5) * j;
        const qy = ay + (by - ay) * k + (Math.random() - 0.5) * j;
        const qz = az + (bz - az) * k + (Math.random() - 0.5) * j;
        const b = this.boltSegment();
        const l = Math.hypot(qx - px, qy - py, qz - pz) || 0.01;
        const cp = this.camera.position, close = Math.hypot(px - cp.x, py - cp.y, pz - cp.z) < 4;
        for (const m of [b.core, b.glow]) {
          m.geometry = close ? TAPER : this.boltGeo;
          m.position.set((px + qx) / 2, (py + qy) / 2, (pz + qz) / 2);
          m.lookAt(qx, qy, qz);
        }
        b.core.scale.set(0.07, 0.07, l);
        b.glow.scale.set(0.32, 0.32, l);
        b.glow.material.color.setHex(tint);
        parts.push(b);
        px = qx; py = qy; pz = qz;
      }
      // sparks at the far end
      for (let i = 0; i < 6; i++) {
        this.fx.jet.spawn(bx, by, bz, (Math.random() - 0.5) * 14, Math.random() * 10, (Math.random() - 0.5) * 14, 0.25, 0.3, 0.05, this.C.bolt, 1, 15, 0);
      }
    }
    this.bolts.push({ parts, t: 0, life: 0.16 });
  }

  updateBolts(dt) {
    const keep = [];
    for (const b of this.bolts) {
      b.t += dt;
      const on = b.t < b.life && (b.t < 0.05 || Math.random() > 0.3); // flicker
      for (const p of b.parts) { p.core.visible = on; p.glow.visible = on; }
      if (b.t >= b.life) { for (const p of b.parts) { p.core.visible = p.glow.visible = false; this.boltPool.push(p); } continue; }
      keep.push(b);
    }
    this.bolts = keep;
  }

  // Meshes for anything an engineer built (works the same for host and guests).
  syncBuilt() {
    const c = this.combat;
    while (this.turretMeshes.length < c.turrets.length) this.turretMeshes.push(this.makeTurret(c.turrets[this.turretMeshes.length]));
    const have = this.crateMeshes ? this.crateMeshes.length : 0;
    for (let i = have; i < c.crates.length; i++) this.makeCrate(c.crates[i]);
  }

  // One gold-trimmed station mesh per dropped Supply Station, following moves.
  syncDeployed() {
    const list = this.combat.deployedList || [];
    for (const [s, m] of this.deployedMeshes) {
      if (!list.includes(s)) { this.scene.remove(m); this.deployedMeshes.delete(s); }
    }
    for (const s of list) {
      let m = this.deployedMeshes.get(s);
      if (!m) { m = this.makeStation(s, 0xf2c14e); this.deployedMeshes.set(s, m); }
      m.position.set(s.x, s.y, s.z);
      m.rotation.y = s.yaw || 0;
    }
  }

  deployPuff(o) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.fx.dust.spawn(o.x, o.y + 0.3, o.z, Math.cos(a) * 5, 1.5, Math.sin(a) * 5, 0.5, 0.5, 1.2, this.C.dust, 0.8, 3, 2);
    }
  }

  // Skyhook ropes: one thin glowing segment per hooked actor.
  updateHooks() {
    if (!this.ropes) this.ropes = new Map();
    for (const a of this.combat.actors) {
      let r = this.ropes.get(a);
      if (!a.hook) { if (r) { r.visible = false; r.userData.claw.visible = false; } continue; }
      if (!r) {
        r = new THREE.Mesh(this.boltGeo, basic(0x8fe9ff));
        const claw = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), basic(0xffffff));
        r.userData.claw = claw;
        this.scene.add(r, claw);
        this.ropes.set(a, r);
      }
      r.userData.claw.visible = true;
      r.userData.claw.position.set(a.hook.x, a.hook.y, a.hook.z);
      r.userData.claw.rotation.y += 0.2;
      const p = a.p.pos, h = a.hook;
      const sx = p.x + Math.cos(a.p.yaw) * 0.4, sy = p.y + 1.3, sz = p.z - Math.sin(a.p.yaw) * 0.4;
      const len = Math.hypot(h.x - sx, h.y - sy, h.z - sz);
      r.visible = true;
      r.position.set((sx + h.x) / 2, (sy + h.y) / 2, (sz + h.z) / 2);
      r.lookAt(h.x, h.y, h.z);
      r.scale.set(0.1, 0.1, len);
    }
  }

  // ---------- overcast strikes ----------
  makeStrikeMesh(st) {
    const g = new THREE.Group();
    g.position.set(st.x, st.y + 0.25, st.z);
    const col = st.called ? 0xffb347 : 0xff3b30;   // a Heavy's beacon strike is orange
    const ringMat = basic(col, { transparent: true, opacity: 0.9, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(st.r, 0.35, 3, 32).rotateX(Math.PI / 2), ringMat);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(1, 0.25, 3, 24).rotateX(Math.PI / 2), ringMat);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(st.r, 32).rotateX(-Math.PI / 2),
      basic(0xff3b30, { transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
    const beamMat = basic(0xff6a5a, { transparent: true, opacity: 0.0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 400, 6, 1, true).translate(0, 200, 0), beamMat);
    g.add(ring, inner, fill, beam);
    g.userData = { ring, inner, beamMat, ringMat };
    this.scene.add(g);
    return g;
  }

  updateStrikes(dt, t) {
    const seen = new Set();
    for (const st of this.combat.strikes) {
      seen.add(st);
      let m = this.strikeMeshes.get(st);
      if (!m) { m = this.makeStrikeMesh(st); this.strikeMeshes.set(st, m); }
      const k = st.t / st.warn;
      const u = m.userData;
      u.inner.scale.setScalar(1 + k * (st.r - 1));          // closing in = time left
      u.ringMat.opacity = Math.sin(t * (10 + k * 30)) > 0 ? 0.95 : 0.45;
      u.beamMat.opacity = k * k * 0.7;
    }
    for (const [st, m] of this.strikeMeshes) {
      if (seen.has(st)) continue;
      this.scene.remove(m);
      this.strikeMeshes.delete(st);
    }
    // Impact columns.
    const keep = [];
    for (const f of this.flashCols) {
      f.t += dt;
      f.m.scale.set(1 + f.t * 6, 1, 1 + f.t * 6);
      f.m.material.opacity = Math.max(0, 1 - f.t / 0.35);
      if (f.t > 0.35) { this.scene.remove(f.m); continue; }
      keep.push(f);
    }
    this.flashCols = keep;
  }

  strikeImpact(x, y, z) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.2, 500, 8, 1, true).translate(0, 250, 0),
      basic(0xffffff, { transparent: true, opacity: 1, depthWrite: false, fog: false }));
    m.position.set(x, y, z);
    this.scene.add(m);
    this.flashCols.push({ m, t: 0 });
  }

  // ---------- gravity wells ----------
  makeWellMesh() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), basic(0x0b0614));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.18, 4, 24), basic(0xb072ff));
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.08, 3, 24), basic(0xe0c8ff));
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), basic(0x7a3cff, { transparent: true, opacity: 0.18, depthWrite: false, side: THREE.BackSide }));
    g.add(outlined(core, 2.5, 0xb072ff), rim, rim2, shell);
    g.userData = { core, rim, rim2, shell };
    this.scene.add(g);
    return g;
  }

  updateWells(dt, t) {
    const seen = new Set();
    for (const w of this.combat.wells) {
      seen.add(w);
      let m = this.wellMeshes.get(w);
      if (!m) { m = this.makeWellMesh(); this.wellMeshes.set(w, m); }
      const k = w.t / w.life;
      m.position.set(w.x, w.y, w.z);
      const u = m.userData;
      u.core.parent.scale.setScalar(0.6 + k * 1.4);
      u.rim.rotation.set(t * 3, t * 5, 0);
      u.rim2.rotation.set(-t * 4, 0, t * 2);
      u.rim.scale.setScalar(1 + Math.sin(t * 30) * 0.06);
      u.shell.scale.setScalar(w.r * (1 - k * 0.85));
      // Debris spiralling inward.
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 1.6, r = w.r * (0.6 + Math.random() * 0.4);
        const x = w.x + Math.cos(a) * Math.cos(e) * r, y = w.y + Math.sin(e) * r, z = w.z + Math.sin(a) * Math.cos(e) * r;
        const s = r / 0.45;
        this.fx.jet.spawn(x, y, z, (w.x - x) / 0.45 - Math.sin(a) * 8, (w.y - y) / 0.45, (w.z - z) / 0.45 + Math.cos(a) * 8,
          0.45, 0.45, 0.05, this.C.grav, 0.9, 0, 0);
        void s;
      }
    }
    for (const [w, m] of this.wellMeshes) {
      if (seen.has(w)) continue;
      this.scene.remove(m);
      this.wellMeshes.delete(w);
    }
  }

  // ---------- events -> FX ----------
  boom(x, y, z, r, weapon) {
    const e = this.explosions[this.expI++ % this.explosions.length];
    const tint = weapon === 'overcast' ? 0xff3b30 : weapon === 'thunder' ? 0xb8c4ff : weapon === 'glaive' ? 0xffb347 : weapon === 'xbow' ? 0x7fe6ff : weapon === 'plasma' ? 0xff7a2a : weapon === 'sentry' ? 0x8fe9ff : weapon === 'edisc' ? 0xff5a5a : weapon === 'grav' || weapon === 'gravblast' ? 0xb072ff : null;
    e.start(x, y, z, r, tint);
    const n = Math.min(26, 6 + Math.floor(r * 1.6));
    const { dust, jet } = this.fx;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 0.9 + 0.1, s = r * (1.2 + Math.random() * 1.6);
      dust.spawn(x, y, z, Math.cos(a) * s * (1 - u * 0.5), u * s, Math.sin(a) * s * (1 - u * 0.5),
        0.7 + Math.random() * 0.6, r * 0.18, r * 0.42, this.C.smoke, 0.85, 4, 2.2);
    }
    for (let i = 0; i < n * 0.6; i++) {
      const a = Math.random() * Math.PI * 2, s = 8 + Math.random() * r * 3;
      jet.spawn(x, y, z, Math.cos(a) * s, 4 + Math.random() * s, Math.sin(a) * s, 0.35 + Math.random() * 0.3, 0.35, 0.1, this.C.spark, 1, 22, 0.5);
    }
  }

  spark(x, y, z, color) {
    const col = this.C[color] || this.C.spark;
    for (let i = 0; i < 4; i++) {
      this.fx.jet.spawn(x, y, z, (Math.random() - 0.5) * 10, Math.random() * 7, (Math.random() - 0.5) * 10, 0.2, 0.25, 0.05, col, 1, 20, 0);
    }
  }

  // ---------- Thunderhead clouds ----------
  addCloud(c) {
    if (!this.cloudMeshes) this.cloudMeshes = new Map();
    const g = new THREE.Group();
    g.position.set(c.x, c.y, c.z);
    const mat = toonMaterial({ color: 0x4a515e, flatShading: true, emissive: 0x000000 });
    for (let k = 0; k < 6; k++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), mat);
      const a = (k / 6) * Math.PI * 2;
      b.position.set(Math.cos(a) * 3.2 * Math.random(), Math.random() * 1.2, Math.sin(a) * 3.2 * Math.random());
      b.scale.set(3 + Math.random() * 2, 1.6 + Math.random(), 3 + Math.random() * 2);
      g.add(outlined(b, 1.5, 0x10141c));
    }
    g.scale.setScalar(0.2);
    g.userData = { mat, t: 0, c };
    this.scene.add(g);
    this.cloudMeshes.set(c, g);
  }

  updateClouds(dt) {
    if (!this.cloudMeshes) return;
    const live = new Set(this.combat.clouds);
    for (const [c, g] of this.cloudMeshes) {
      const u = g.userData;
      u.t += dt;
      if (!live.has(c)) {
        g.scale.multiplyScalar(Math.max(0, 1 - dt * 4));
        if (g.scale.x < 0.05) { this.scene.remove(g); this.cloudMeshes.delete(c); }
        continue;
      }
      g.scale.setScalar(Math.min(1, 0.2 + u.t * 3));
      u.mat.emissive.setHex(c.next > c.def.cloudInterval - 0.06 ? 0x8a96c8 : 0x000000); // flash with each bolt
      g.rotation.y += dt * 0.6;
    }
  }

  handle(e) {
    // Imported troopers play their firing move.
    if (e.type === 'fire' && e.by !== undefined) {
      for (const [a, m] of this.actorModels) if (a.id === e.by && m.oneShot) { m.oneShot('fire'); break; }
    }
    if (this.handleArsenal(e)) return;
    switch (e.type) {
      case 'unitDeath': this.boom(e.x, e.y, e.z, { harrow: 20, sledge: 16, anchor: 34, lantern: 8, balloon: 3 }[e.kind] || 4.5, 'overcast'); break;
      case 'stomp': this.ringFx(e.x, e.y + 0.6, e.z, { r0: 3, r1: e.r * 1.15, life: 0.5, color: 0xffd6a0 }); this.puff(e.x, e.y + 0.4, e.z, 26, this.C.dust, { speed: 20, up: 6, life: 0.8, s0: 1.2, s1: 3.4 }); break;
      case 'partBreak': this.boom(e.x, e.y, e.z, e.kind === 'lock' ? 12 : 8, 'overcast'); break;
      case 'beat': this.puff(e.x, e.y + 26, e.z, 30, this.C.flare, { speed: 30, up: 10, life: 0.8, s0: 1.6, s1: 0.2, add: true }); break;
      case 'explode': if (e.r > 0) this.boom(e.x, e.y, e.z, e.r, e.weapon); else this.spark(e.x, e.y, e.z); break;
      case 'spark': this.spark(e.x, e.y, e.z, e.color); break;
      case 'cloudStart': this.addCloud(e.cloud); break;
      case 'bolt': this.drawBolt(e); break;
      case 'deployTurret': this.syncBuilt(); if (e.turret) this.deployPuff(e.turret); break;
      case 'moveTurret': if (e.turret) this.deployPuff(e.turret); break;
      case 'deployCrate': this.syncBuilt(); if (e.crate) this.deployPuff(e.crate); break;
      case 'strike': this.strikeImpact(e.x, e.y, e.z); break;
      case 'actorDeath': if (!e.actor.human) this.boom(e.x, e.y, e.z, 6, e.actor.team === 'red' ? 'edisc' : 'xbow'); break;
      case 'objDestroyed': this.boom(e.obj.x, e.obj.y + 2, e.obj.z, e.obj.type === 'fortress' ? 22 : 15, 'overcast'); break;
      case 'fire':
        if (!e.human) {
          for (let i = 0; i < 3; i++) this.fx.jet.spawn(e.x, e.y, e.z, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, 0.08, 0.35, 0.05, this.C.spark, 1, 0, 0);
        }
        break;
      case 'kill': if (e.kind !== 'unit') this.boom(e.x, e.y, e.z, e.kind === 'gen' ? 14 : 9, null); break;
      case 'death': this.boom(e.x, e.y, e.z, 8, 'plasma'); break;
      case 'deploy': {
        this.syncDeployed();
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          this.fx.dust.spawn(e.x, e.y + 0.3, e.z, Math.cos(a) * 6, 1.5, Math.sin(a) * 6, 0.6, 0.6, 1.4, this.C.dust, 0.8, 3, 2);
        }
        break;
      }
      default: break;
    }
  }

  // ---------- per frame ----------
  update(dt, t, player, lo, firstPerson) {
    const c = this.combat;

    // Projectiles: pooled meshes.
    const seen = new Set();
    for (const p of c.proj) {
      seen.add(p);
      let m = this.projMeshes.get(p);
      if (!m) {
        const pool = this.pools[p.def.id] || (this.pools[p.def.id] = []);
        m = pool.pop() || makeProjectile(p.def.id);
        m.visible = true;
        if (!m.parent) this.scene.add(m);
        this.projMeshes.set(p, m);
      }
      m.position.set(p.x, p.y, p.z);
      if (m.userData.spin) m.rotation.y += dt * (m.userData.spinFast ? 40 : 25);
      if (m.userData.tumble) { m.rotation.x += dt * 8; m.rotation.z += dt * 5; }
      if (m.userData.orient) m.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      if (m.userData.pulse) m.scale.setScalar(1 + Math.sin(t * 30) * 0.12);
      // Trails.
      const col = this.C[p.def.id];
      if (m.userData.blink) m.userData.blink.visible = Math.sin(t * 22) > 0;
      if (p.def.id !== 'shard' && p.def.id !== 'slip' && col) {
        this.fx.jet.spawn(p.x, p.y, p.z, 0, 0, 0, p.def.id === 'glaive' ? 0.2 : 0.28, p.def.id === 'thunder' ? 0.6 : p.def.id === 'xbow' ? 0.55 : 0.4, 0.05, col, 0.8, 0, 0);
      }
    }
    for (const [p, m] of this.projMeshes) {
      if (seen.has(p)) continue;
      m.visible = false;
      (this.pools[p.def.id] || (this.pools[p.def.id] = [])).push(m);
      this.projMeshes.delete(p);
    }

    for (const e of this.explosions) e.update(dt);
    this.updateArsenal(dt, t);
    this.units.update(dt, t);

    // Turrets.
    this.syncBuilt();
    c.turrets.forEach((tu, i) => {
      const v = this.turretMeshes[i];
      if (!v) return;
      v.g.visible = tu.alive || !tu.owner;   // a destroyed sentry is gone; base turrets leave a wreck
      v.g.position.set(tu.x, tu.y, tu.z);
      v.head.visible = tu.alive;
      v.head.rotation.y = tu.yaw;
      v.head.rotation.x = -tu.pitch;
      const on = tu.alive && tu.enabled && c.isPowered(tu.group) && c.enabled;
      v.eye.material.color.setHex(on ? (tu.cool < 0.35 ? 0xffffff : 0xffd08a) : 0x3a3f48);
      if (!tu.alive && Math.random() < dt * 6) this.smoke(tu.x, tu.y + 1, tu.z);
    });
    c.gens.forEach((g, i) => {
      const v = this.genMeshes[i];
      v.coreMat.color.setHex(g.alive ? 0xff5a5a : 0x2c323d);
      v.core.scale.y = g.alive ? 1 + Math.sin(t * 6 + i) * 0.08 : 0.6;
      if (!g.alive && Math.random() < dt * 10) this.smoke(g.x, g.y + 2, g.z);
    });
    c.drones.forEach((d, i) => {
      const v = this.droneMeshes[i];
      v.g.visible = d.alive && c.enabled;
      v.g.position.set(d.x, d.y, d.z);
      v.g.rotation.y = Math.atan2(d.vx, d.vz);
      v.ringG.rotation.y = t * 3;
      v.g.rotation.z = Math.sin(t * 2 + i) * 0.15;
    });
    this.syncDeployed();
    for (const s of [...this.stationMeshes, ...this.deployedMeshes.values()]) {
      if (!s) continue;
      const h = s.userData.holo;
      h.rotation.y = t * 2;
      h.position.y = 1.9 + Math.sin(t * 2.5) * 0.12;
      const cp = this.camera.position; h.visible = Math.hypot(cp.x - s.position.x, cp.y - s.position.y - 1.9, cp.z - s.position.z) > 2.2;   // not inside your own helmet
    }

    this.updateViewmodel(dt, player, lo, firstPerson);
    this.updateBolts(dt);
    this.updateWells(dt, t);
    this.updateStrikes(dt, t);
    this.updateClouds(dt);
    this.updateHooks();
    if (this.crateMeshes) for (const g of this.crateMeshes) g.userData.plus.rotation.y = t * 2;
    for (const [a, m] of this.actorModels) {
      if (m.look !== this.lookOf(a)) { this.addActorModel(a); continue; }
      m.group.visible = !a.dead;
      if (!a.dead) { m.update(a.p, t); m.setClass(a.lo.cls); this.dressActor(a, m, t); }
    }
    c.objectives.forEach((o, i) => {
      const v = this.objMeshes[i];
      const flash = o.armed && Math.sin(t * (o.det < 6 ? 22 : 10)) > 0;
      v.beam.visible = !o.done && o.enabled;
      v.beamMat.color.setHex(o.armed ? (flash ? 0xffffff : 0xff9a3c) : v.team);
      v.beamMat.opacity = o.armed ? 0.45 : 0.22;
      v.screenMat.color.setHex(o.done ? 0x1d2129 : o.armed ? (flash ? 0xffe27a : 0xff9a3c) : o.enabled ? v.team : 0x4a5160);
      if (v.g.userData.rings) v.g.userData.rings.rotation.y = o.done ? 0 : t * (o.armed ? 3 : 0.8);
      if (o.done && Math.random() < dt * 8) this.smoke(o.x, o.y + 2, o.z);
    });
  }

  smoke(x, y, z) {
    this.fx.dust.spawn(x + (Math.random() - 0.5), y, z + (Math.random() - 0.5), (Math.random() - 0.5) * 1.5, 3 + Math.random() * 2, (Math.random() - 0.5) * 1.5,
      1.6, 0.8, 2.8, this.C.smoke, 0.7, -0.5, 0.4);
  }
}

Object.assign(CombatView.prototype, ArsenalView);
