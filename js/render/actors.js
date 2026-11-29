// Flags (waving cloth + locator beam), the player model, and the best-run ghost.

import * as THREE from 'three';
import { toonMaterial, outlineMaterial, smoothHullGeometry } from './toon.js';

function withOutline(mesh, px = 2, color = 0x141924) {
  const o = new THREE.Mesh(smoothHullGeometry(mesh.geometry), outlineMaterial(color, px, 900));
  o.position.copy(mesh.position); o.rotation.copy(mesh.rotation); o.scale.copy(mesh.scale);
  return o;
}

export class Flag {
  constructor(color) {
    this.group = new THREE.Group();
    this.color = new THREE.Color(color);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 6).translate(0, 1.8, 0), toonMaterial({ color: 0xdfe3ea }));
    pole.castShadow = true;
    this.group.add(pole, withOutline(pole, 1.5));

    const W = 2.2, H = 1.35;
    const cloth = new THREE.PlaneGeometry(W, H, 12, 5).translate(W / 2, 2.9, 0);
    this.base = cloth.attributes.position.array.slice();
    this.cloth = new THREE.Mesh(cloth, toonMaterial({ color, side: THREE.DoubleSide }));
    this.cloth.castShadow = true;
    this.group.add(this.cloth);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color }));
    gem.position.y = 4.4;
    this.gem = gem;
    this.group.add(gem);

    // Tall locator beam, readable from across the map.
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.7, 260, 8, 1, true).translate(0, 130, 0),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }),
    );
    this.beam = beam;
    this.group.add(beam);
  }

  update(t, speed = 0) {
    const a = this.cloth.geometry.attributes.position;
    const b = this.base;
    const amp = 0.16 + Math.min(speed, 60) * 0.006;
    const freq = 6 + Math.min(speed, 60) * 0.12;
    for (let i = 0; i < a.count; i++) {
      const x = b[i * 3];
      const k = x / 2.2;
      a.array[i * 3 + 2] = Math.sin(x * 2.3 - t * freq) * amp * k + Math.sin(b[i * 3 + 1] * 3 + t * 3) * 0.04 * k;
    }
    a.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
    this.gem.rotation.y = t * 1.5;
    this.gem.position.y = 4.4 + Math.sin(t * 2) * 0.15;
  }
}

export class PlayerModel {
  constructor(color = 0x2f7bf6) {
    this.group = new THREE.Group();
    const armor = toonMaterial({ color });
    const dark = toonMaterial({ color: 0x3a4250 });
    const light = toonMaterial({ color: 0xe6e9ef });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.55, 3, 8), armor);
    torso.position.y = 1.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), light);
    head.position.y = 1.85;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.2), new THREE.MeshBasicMaterial({ color: 0x9ef0ff }));
    visor.position.set(0, 1.88, -0.22);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.75, 0.32), dark);
    pack.position.set(0, 1.25, 0.42);
    const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.5, 2, 6), dark);
    legL.position.set(-0.18, 0.42, 0);
    const legR = legL.clone(); legR.position.x = 0.18;
    for (const m of [torso, head, pack, legL, legR]) {
      m.castShadow = true;
      this.group.add(m, withOutline(m, 2));
    }
    this.group.add(visor);

    // Jet flames (unlit cones that scale with thrust).
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x8fe9ff, transparent: true, opacity: 0.9 });
    this.flames = [];
    for (const sx of [-0.16, 0.16]) {
      // Wide end at the nozzle, tip trailing 1 m below.
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1, 6).rotateX(Math.PI).translate(0, -0.5, 0), flameMat);
      f.position.set(sx, 0.88, 0.48);
      this.group.add(f);
      this.flames.push(f);
    }
    this.legs = [legL, legR];
    this.carryFlag = null;
  }

  update(player, t) {
    const g = this.group;
    g.position.set(player.pos.x, player.pos.y, player.pos.z);
    g.rotation.set(0, player.yaw, 0);
    // Lean into velocity a little.
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const fwd = player.vel.x * fx + player.vel.z * fz;
    const side = player.vel.x * Math.cos(player.yaw) - player.vel.z * Math.sin(player.yaw);
    g.rotation.x = -Math.max(-0.35, Math.min(0.35, fwd * 0.006));
    g.rotation.z = -Math.max(-0.3, Math.min(0.3, side * 0.008));
    const tuck = player.skiing && player.grounded ? 0.25 : 0;
    this.legs[0].position.y = 0.42 + tuck * 0.4;
    this.legs[1].position.y = 0.42 + tuck * 0.4;
    for (const f of this.flames) {
      const on = player.jetting ? 1 : 0;
      f.visible = on > 0;
      f.scale.set(1, 0.8 + Math.sin(t * 40 + f.position.x * 10) * 0.25, 1);
    }
  }
}

export class Ghost {
  constructor() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x9ef0ff, transparent: true, opacity: 0.35, depthWrite: false });
    this.group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.9, 3, 8), mat);
    body.position.y = 1.1;
    this.group.add(body);
    this.group.visible = false;
  }
  set(s) {
    if (!s) { this.group.visible = false; return; }
    this.group.visible = true;
    this.group.position.set(s.x, s.y, s.z);
    this.group.rotation.y = s.yaw;
  }
}
