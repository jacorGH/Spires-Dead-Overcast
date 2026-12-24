// The sky, the light and the lid of cloud, and how they change while you play:
// the Sunbreak, the climb through the overcast, the lid tearing open.
// Weather presets live in weather.js; this blends from one to the next.

import * as THREE from 'three';
import { buildSky, buildClouds, buildFarMountains } from './environment.js';
import { buildPrecip } from './precip.js';
import { WEATHER } from '../weather.js';

const SH = 110;                                   // half the shadow box, metres
const UP = new THREE.Vector3(0, 1, 0);
const ease = (k) => k * k * (3 - 2 * k);
const _c = new THREE.Color(), _d = new THREE.Vector3(), _v = new THREE.Vector3();

export class SkyDirector {
  constructor(scene, renderer, W, look = {}, { shadows = 2048 } = {}) {
    this.scene = scene; this.W = W; this.look = look;
    this.dir = new THREE.Vector3(...W.sunDir).normalize();
    this.now = {
      top: new THREE.Color(W.sky.top), horizon: new THREE.Color(W.sky.horizon), ground: new THREE.Color(W.sky.ground), sunOn: W.sky.sun ? 1 : 0,
      hemiA: new THREE.Color(W.hemi[0]), hemiB: new THREE.Color(W.hemi[1]), hemiI: W.hemi[2], sunC: new THREE.Color(W.sun[0]), sunI: W.sun[1], fog0: W.fog[0], fog1: W.fog[1], cloud: new THREE.Color(W.clouds === 'storm' ? 0x2a2f38 : 0x8a96a8),
    };
    scene.fog = new THREE.Fog(this.now.horizon.clone(), W.fog[0], W.fog[1]);
    scene.background = this.now.horizon.clone();
    this.hemi = new THREE.HemisphereLight(W.hemi[0], W.hemi[1], W.hemi[2]);
    const sun = this.sun = new THREE.DirectionalLight(W.sun[0], W.sun[1]);
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadows, shadows);
    Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 1000 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.45;
    scene.add(this.hemi, sun, sun.target);
    this.sky = buildSky({ skyTop: this.now.top, horizon: this.now.horizon, ground: this.now.ground, sun: W.sky.sun, sunDir: this.dir });
    scene.add(this.sky);
    this.far = buildFarMountains({ ground: look.theme && look.theme.plain ? look.theme.plain : 0x7d9468 });
    scene.add(this.far);
    this.storm = W.clouds === 'storm';
    this.clouds = buildClouds(this.storm, { base: look.cloudY ?? null, hole: look.cloudHole || (this.storm && look.tear ? 70 : 0), x: look.cloudX || 0, z: look.cloudZ || 0 });
    this.open = 0;                                // how far the lid has been pulled apart
    scene.add(this.clouds);
    this.precip = W.precip ? buildPrecip(W.precip, W.precipRate) : null;
    if (this.precip) scene.add(this.precip);
    this.flash = 0; this.T = null;
    this.basis();
  }

  basis() {
    this.fwd = this.dir.clone().negate();
    this.right = new THREE.Vector3().crossVectors(this.fwd, UP).normalize();
    this.up = new THREE.Vector3().crossVectors(this.right, this.fwd).normalize();
  }

  // Blend to another preset. `tear`: the lid is pulled open around (x, z).
  go(id, secs = 5, tear = false, x = null, z = null) {
    const W = WEATHER[id];
    if (!W) return;
    const n = this.now;
    this.from = { top: n.top.clone(), horizon: n.horizon.clone(), ground: n.ground.clone(), sunOn: n.sunOn, hemiA: n.hemiA.clone(), hemiB: n.hemiB.clone(), hemiI: n.hemiI, sunC: n.sunC.clone(), sunI: n.sunI, fog0: n.fog0, fog1: n.fog1, dir: this.dir.clone(), open: this.open, cloud: n.cloud.clone() };
    this.to = { top: new THREE.Color(W.sky.top), horizon: new THREE.Color(W.sky.horizon), ground: new THREE.Color(W.sky.ground), sunOn: W.sky.sun ? 1 : 0, hemiA: new THREE.Color(W.hemi[0]), hemiB: new THREE.Color(W.hemi[1]), hemiI: W.hemi[2], sunC: new THREE.Color(W.sun[0]), sunI: W.sun[1], fog0: W.fog[0], fog1: W.fog[1], dir: new THREE.Vector3(...W.sunDir).normalize(), open: tear ? (tear === true ? 1 : tear) : this.open, cloud: new THREE.Color(id === 'above' || id === 'freed' || id === 'sunbreak' ? 0x6a7690 : W.clouds === 'storm' ? 0x2a2f38 : 0x8a96a8) };
    if (tear && x !== null) { this.clouds.position.x = x; this.clouds.position.z = z; }
    const want = W.precip || null, have = this.precip ? this.precipKind || this.W.precip : null;
    if (want && want !== have) { this.next = buildPrecip(want, W.precipRate); this.next.userData.fade(0); this.scene.add(this.next); }
    this.dropOld = want !== have;
    this.precipKind = want;
    this.T = { t: 0, secs: Math.max(0.05, secs) };
    this.W = W;
  }

  update(dt, t, camera, player, { running = true, wind = [0, 0] } = {}) {
    const n = this.now;
    if (this.T) {
      this.T.t += dt;
      const raw = Math.min(1, this.T.t / this.T.secs), k = ease(raw), a = this.from, b = this.to;
      for (const q of ['top', 'horizon', 'ground', 'hemiA', 'hemiB', 'sunC', 'cloud']) n[q].lerpColors(a[q], b[q], k);
      for (const q of ['sunOn', 'hemiI', 'sunI', 'fog0', 'fog1']) n[q] = a[q] + (b[q] - a[q]) * k;
      this.dir.lerpVectors(a.dir, b.dir, k).normalize(); this.basis();
      this.open = a.open + (b.open - a.open) * k;
      const u = this.sky.material.uniforms;
      u.uTop.value.copy(n.top); u.uHorizon.value.copy(n.horizon); u.uBottom.value.copy(n.ground); u.uSunOn.value = n.sunOn; u.uSun.value = this.dir;
      this.scene.fog.color.copy(n.horizon); this.scene.fog.near = n.fog0; this.scene.fog.far = n.fog1; this.scene.background.copy(n.horizon);
      this.hemi.color.copy(n.hemiA); this.hemi.groundColor.copy(n.hemiB); this.sun.color.copy(n.sunC);
      if (this.clouds.userData.mat) this.clouds.userData.mat.emissive.copy(n.cloud);
      if (this.dropOld && this.precip) this.precip.userData.fade(1 - k);
      if (this.next) this.next.userData.fade(k);
      if (raw >= 1) { this.T = null; if (this.dropOld) { if (this.precip) this.scene.remove(this.precip); this.precip = this.next || null; this.next = null; } }
    }
    this.sky.position.copy(camera.position);
    this.clouds.rotation.y = t * (this.storm ? 0.006 : 0.0025);
    this.clouds.scale.set(this.squeeze || 1, 1, this.squeeze || 1); this.clouds.userData.uOpen.value = this.open;
    for (const p of [this.precip, this.next]) if (p) p.userData.update(t, camera.position, wind);
    // Lightning inside the lid.
    if (running && Math.random() < dt * this.W.lightning) this.flash = Math.max(this.flash, 0.35 + Math.random() * 0.4);
    this.flash = Math.max(0, this.flash - dt * 3.5);
    this.sky.material.uniforms.uFlash.value = this.flash;
    this.hemi.intensity = n.hemiI + this.flash * 1.6;
    this.sun.intensity = n.sunI;
    this.follow(player.pos);
  }

  // The shadow camera follows the player, snapped to texels to stop shimmering.
  follow(p) {
    const sun = this.sun, c = _v.set(p.x, p.y, p.z), texel = (2 * SH) / sun.shadow.mapSize.x;
    const r = Math.round(c.dot(this.right) / texel) * texel, u = Math.round(c.dot(this.up) / texel) * texel, f = c.dot(this.fwd);
    const s = _d.set(0, 0, 0).addScaledVector(this.right, r).addScaledVector(this.up, u).addScaledVector(this.fwd, f);
    sun.target.position.copy(s); sun.position.copy(s).addScaledVector(this.dir, 450);
    sun.target.updateMatrixWorld();
  }
}
void _c;
