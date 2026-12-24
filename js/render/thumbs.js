// Little pictures of weapons, classes and machines for the menus, taken from the
// game's own models. Drawn once, the first time a menu asks for them.

import * as THREE from 'three';
import { OUTLINE_SHARED } from './toon.js';
import { makeTrooperModel } from '../assets.js';
import { UnitView } from './unitView.js';
import { Unit } from '../units.js';
import { Player } from '../physics.js';

const cache = new Map();

export class Thumbs {
  constructor(renderer, view) { this.r = renderer; this.view = view; }

  shoot(key, w, h, build) {
    if (cache.has(key)) return cache.get(key);
    const R = this.r, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, w / h, 0.05, 400);
    scene.add(new THREE.HemisphereLight(0xe6eeff, 0x5a5f70, 1.5));
    const sun = new THREE.DirectionalLight(0xfff2dc, 2.2); sun.position.set(3, 5, 4); scene.add(sun);
    let url = '';
    try {
      const { obj, yaw = -0.7, pitch = 0.28, fit = 1, box = null } = build(scene);
      const B = box || new THREE.Box3().setFromObject(obj), c = B.getCenter(new THREE.Vector3()), s = B.getSize(new THREE.Vector3());
      const rad = (Math.max(s.x, s.z) * 0.5 * Math.max(Math.abs(Math.sin(yaw)) * (s.z >= s.x ? 1 : 0.8), Math.abs(Math.cos(yaw)) * (s.x >= s.z ? 1 : 0.8), 0.7)), half = Math.max(rad / (w / h), s.y * 0.56) * fit;
      const d = half / Math.tan((28 * Math.PI) / 360) + Math.max(s.x, s.z) * 0.4;
      cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(c);
      const t = new THREE.WebGLRenderTarget(w, h, { samples: 4, colorSpace: THREE.SRGBColorSpace });
      const old = R.getRenderTarget(), alpha = R.getClearAlpha(), col = R.getClearColor(new THREE.Color()), res = OUTLINE_SHARED.uResolution.value.clone(), sh = R.shadowMap.enabled;
      R.shadowMap.enabled = false; OUTLINE_SHARED.uResolution.value.set(w * 0.55, h * 0.55);
      R.setRenderTarget(t); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, cam);
      const px = new Uint8Array(w * h * 4); R.readRenderTargetPixels(t, 0, 0, w, h, px);
      R.setRenderTarget(old); R.setClearColor(col, alpha); OUTLINE_SHARED.uResolution.value.copy(res); R.shadowMap.enabled = sh; t.dispose();
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('2d'), im = g.createImageData(w, h);
      for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      // Render targets are linear: lift to sRGB by hand.
      for (let i = 0; i < im.data.length; i += 4) for (let k = 0; k < 3; k++) { const v = im.data[i + k] / 255; im.data[i + k] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); }
      g.putImageData(im, 0, 0); url = cv.toDataURL('image/png');
    } catch (e) { console.warn('thumb', key, e.message); }
    cache.set(key, url);
    return url;
  }

  weapon(id) {
    return this.shoot(`w:${id}`, 220, 120, (scene) => {
      const obj = this.view.vm[id].clone(true); obj.visible = true; obj.traverse((o) => { o.visible = true; }); scene.add(obj);
      return { obj, yaw: -Math.PI / 2 - 0.55, pitch: 0.24, fit: 1.08 };
    });
  }
  trooper(cls, color = 0x2f7bf6, accent = null) {
    return this.shoot(`t:${cls}:${color}:${accent}`, 170, 200, (scene) => {
      const m = makeTrooperModel(color, accent), p = new Player(); m.setClass(cls); p.yaw = 0; p.grounded = true;
      m.update(p, 0.4); scene.add(m.group);
      return { obj: m.group, yaw: Math.PI + 0.55, pitch: 0.12, fit: 1.05, box: new THREE.Box3(new THREE.Vector3(-0.6, 0, -0.5), new THREE.Vector3(0.6, 2.05, 0.5)) };
    });
  }
  unit(kind) {
    return this.shoot(`u:${kind}`, 220, 180, (scene) => {
      const flat = { height: () => 0, sample: (x, z, n) => { n.x = 0; n.y = 1; n.z = 0; return 0; } }, fx = { jet: { spawn() {} }, dust: { spawn() {} } };
      const y = { harrow: 0, burr: 0, sledge: 0, anchor: 0 }[kind] ?? 6, u = new Unit(kind, 'red', 0, y, 0, {}), c = { units: [u], terrain: flat };
      if (kind === 'harrow') { u.legs = [0, 1, 2].map((i) => ({ i, hp: 1, max: 1, broken: false })); u.st = 'walk'; u.parts = [{}, { y: u.cy + 0.4 }]; u.eye = { x: 0, y: 0, z: 0 }; }
      if (kind === 'lantern') u.aim = 0.4;
      const V = new UnitView(scene, c, fx, this.view.C);
      V.update(0.016, 0.5); V.update(0.016, 0.6);
      const obj = V.models.get(u);
      if (obj.userData.cone) { obj.userData.cone.visible = false; obj.userData.spot.visible = false; }
      const box = kind === 'harrow' ? new THREE.Box3(new THREE.Vector3(-8, 0, -8), new THREE.Vector3(8, 15.5, 8)) : null;
      return { obj, yaw: Math.PI + 0.7, pitch: 0.2, fit: 1.1, box };
    });
  }
}
