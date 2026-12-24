// Flags (waving cloth + locator beam), the player model, and the best-run ghost.

import * as THREE from 'three';
import { toonMaterial, outlineMaterial, smoothHullGeometry, mergeGeometries, paint } from './toon.js';

function withOutline(mesh, px = 2, color = 0x141924) {
  const o = new THREE.Mesh(smoothHullGeometry(mesh.geometry), outlineMaterial(color, px, 900));
  o.position.copy(mesh.position); o.rotation.copy(mesh.rotation); o.scale.copy(mesh.scale);
  return o;
}

// Team colour with a white chevron emblem, like the key art.
function flagTexture(color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  const col = new THREE.Color(color).getStyle(THREE.SRGBColorSpace);
  g.fillStyle = col; g.fillRect(0, 0, 256, 160);
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, 0, 14, 160);           // shade by the pole
  g.fillStyle = '#ffffff';
  g.beginPath();                                                          // chevron "^" mark
  g.moveTo(128, 28); g.lineTo(190, 124); g.lineTo(160, 124); g.lineTo(128, 74);
  g.lineTo(96, 124); g.lineTo(66, 124); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(128, 92); g.lineTo(146, 124); g.lineTo(110, 124); g.closePath(); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
    this.cloth = new THREE.Mesh(cloth, toonMaterial({ map: flagTexture(color), side: THREE.DoubleSide }));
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

// Armored jet trooper (after the key art): team-coloured plates over a dark
// undersuit, white trim, a dark visor, a chunky twin-thruster pack and jet boots.
// Everything static is merged into one mesh + one outline to keep draw calls low.
// Jet flames (shared by the built-in trooper and imported models).
// points: [[x, y, z, radius, length, tiltX], ...] in the trooper's space (forward = -Z).
export const DEFAULT_FLAMES = [
  [-0.16, 0.88, 0.42, 0.12, 1.3, 0], [0.16, 0.88, 0.42, 0.12, 1.3, 0],
  [-0.14, 0.0, 0.05, 0.07, 0.6, 0.5], [0.14, 0.0, 0.05, 0.07, 0.6, 0.5],
];
export function makeFlames(parent, points = DEFAULT_FLAMES) {
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x8fe9ff, transparent: true, opacity: 0.9 });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  return points.map(([x, y, z, r, len, tilt]) => {
    const f = new THREE.Group();
    f.add(new THREE.Mesh(new THREE.ConeGeometry(r, len, 7).rotateX(Math.PI).translate(0, -len / 2, 0), flameMat));
    f.add(new THREE.Mesh(new THREE.ConeGeometry(r * 0.45, len * 0.55, 6).rotateX(Math.PI).translate(0, -len * 0.27, 0), coreMat));
    f.position.set(x, y, z);
    f.rotation.x = tilt || 0;
    f.visible = false;
    parent.add(f);
    return f;
  });
}

export class PlayerModel {
  // accent: a named character's colour (helmet crest, chest, pack bands).
  constructor(color = 0x2f7bf6, accent = null) {
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    const TEAM = color, SUIT = 0x23262e, WHITE = 0xe9ecf2, METAL = 0x8a93a3, DARK = 0x3a4250, MARK = accent || WHITE;
    const parts = [], hullParts = [], glow = [];
    const xf = (g, pos, rot, scl) => {
      if (scl) g.scale(...scl);
      if (rot) { g.rotateX(rot[0] || 0); g.rotateY(rot[1] || 0); g.rotateZ(rot[2] || 0); }
      if (pos) g.translate(...pos);
      return g;
    };
    const part = (geo, col, pos, rot, scl, hull = true) => {
      const g = xf(geo, pos, rot, scl);
      parts.push(paint(g, col));
      if (hull) hullParts.push(smoothHullGeometry(g));
    };
    const lit = (geo, col, pos, rot, scl) => glow.push(paint(xf(geo, pos, rot, scl), col));
    const B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    const C = (r, l, seg = 6) => new THREE.CapsuleGeometry(r, l, 2, seg);
    const Y = (r1, r2, h, seg = 10) => new THREE.CylinderGeometry(r1, r2, h, seg);

    // Torso + hips
    part(B(0.58, 0.5, 0.38), TEAM, [0, 1.33, 0]);
    part(B(0.32, 0.2, 0.05), MARK, [0, 1.38, -0.2], null, null, false);
    part(B(0.46, 0.24, 0.32), SUIT, [0, 0.98, 0]);
    part(B(0.5, 0.07, 0.34), WHITE, [0, 1.09, 0], null, null, false);
    // Shoulders + arms
    for (const sx of [-1, 1]) {
      part(B(0.22, 0.17, 0.3), TEAM, [sx * 0.38, 1.55, 0], [0, 0, sx * -0.2]);
      part(B(0.23, 0.05, 0.31), MARK, [sx * 0.38, 1.47, 0], [0, 0, sx * -0.2], null, false);
      part(C(0.08, 0.26), SUIT, [sx * 0.4, 1.28, 0.02], [0, 0, sx * 0.12]);
      part(C(0.085, 0.2), WHITE, [sx * 0.44, 1.02, -0.06], [0.35, 0, sx * 0.1]);
      part(new THREE.SphereGeometry(0.09, 6, 5), SUIT, [sx * 0.45, 0.88, -0.12]);
    }
    // Helmet
    part(new THREE.SphereGeometry(0.21, 12, 9), TEAM, [0, 1.8, 0], null, [1, 1.05, 1.12]);
    part(accent ? B(0.09, 0.26, 0.46) : B(0.06, 0.2, 0.42), MARK, [0, accent ? 1.95 : 1.93, 0.02], null, null, false);
    part(B(0.34, 0.12, 0.1), 0x0d1424, [0, 1.79, -0.18], null, null, false);
    lit(B(0.3, 0.02, 0.02), 0x7fe6ff, [0, 1.81, -0.235]);
    // Legs: thighs, knee pads, armoured shins, jet boots on ski plates
    for (const sx of [-1, 1]) {
      part(C(0.11, 0.26), SUIT, [sx * 0.14, 0.66, 0]);
      part(B(0.17, 0.12, 0.08), TEAM, [sx * 0.14, 0.5, -0.12]);
      part(B(0.18, 0.32, 0.21), TEAM, [sx * 0.14, 0.3, -0.01]);
      part(B(0.2, 0.06, 0.22), WHITE, [sx * 0.14, 0.43, -0.01], null, null, false);
      part(B(0.22, 0.15, 0.36), WHITE, [sx * 0.14, 0.09, -0.05]);
      part(B(0.25, 0.05, 0.52), SUIT, [sx * 0.14, 0.01, -0.06]);
      lit(B(0.18, 0.02, 0.4), 0x7fe6ff, [sx * 0.14, -0.015, -0.06]);
    }
    // Jetpack: frame + twin thrusters with team bands
    part(B(0.5, 0.56, 0.18), METAL, [0, 1.32, 0.27]);
    for (const sx of [-1, 1]) {
      part(Y(0.13, 0.13, 0.56), WHITE, [sx * 0.16, 1.3, 0.42]);
      if (accent) part(Y(0.138, 0.138, 0.07), accent, [sx * 0.16, 1.22, 0.42], null, null, false);
      part(Y(0.135, 0.135, 0.1), TEAM, [sx * 0.16, 1.42, 0.42], null, null, false);
      part(Y(0.1, 0.13, 0.14), DARK, [sx * 0.16, 0.96, 0.42]);
      lit(Y(0.09, 0.09, 0.02), 0x7fe6ff, [sx * 0.16, 0.885, 0.42]);
    }

    const mesh = new THREE.Mesh(mergeGeometries(parts), toonMaterial({ vertexColors: true }));
    mesh.castShadow = true;
    const hull = new THREE.Mesh(mergeGeometries(hullParts), outlineMaterial(0x141924, 2, 900));
    const glowMesh = new THREE.Mesh(mergeGeometries(glow), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.body.add(mesh, hull, glowMesh);

    // Thruster flames: two big ones on the pack, two small under the boots.
    this.flames = makeFlames(this.body);
    this.carryFlag = null;
  }

  // Heavies are bulkier, scouts leaner.
  setClass(cls) {
    if (cls === this.cls) return;
    this.cls = cls;
    const s = cls === 'heavy' ? 1.12 : cls === 'scout' ? 0.94 : 1;
    this.group.scale.set(s * (cls === 'heavy' ? 1.08 : 1), s, s);
  }

  update(player, t) {
    const g = this.group;
    g.position.set(player.pos.x, player.pos.y, player.pos.z);
    g.rotation.set(0, player.yaw, 0);
    // Lean into velocity; crouch into a tuck when skiing.
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const fwd = player.vel.x * fx + player.vel.z * fz;
    const side = player.vel.x * Math.cos(player.yaw) - player.vel.z * Math.sin(player.yaw);
    g.rotation.x = -Math.max(-0.45, Math.min(0.45, fwd * 0.007));
    g.rotation.z = -Math.max(-0.3, Math.min(0.3, side * 0.008));
    const tuck = player.skiing && player.grounded ? 1 : 0;
    this.body.scale.y += ((tuck ? 0.88 : 1) - this.body.scale.y) * 0.2;
    this.flames.forEach((f, i) => {
      f.visible = player.jetting;
      const k = 0.8 + Math.sin(t * 40 + i * 1.7) * 0.25;
      f.scale.set(1, k, 1);
    });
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
