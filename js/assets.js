// Imported models (GLB files) with a safe fallback.
//
// assets/manifest.json lists the models the game should use. Anything missing,
// broken or not listed falls back to the built-in, code-made models, so a bad
// export can never break the game. See assets/README.md for the manifest format.
//
// Copyright (c) 2026 Jacob Cooper. All rights reserved.

import * as THREE from 'three';
import { toonMaterial, modelOutlineMaterial, smoothHullGeometry } from './render/toon.js';
import { PlayerModel, makeFlames, DEFAULT_FLAMES } from './render/actors.js';

// The animation names the game asks for. A manifest maps them to clip names.
export const GAME_CLIPS = ['idle', 'run', 'back', 'strafe', 'ski', 'jet', 'fall', 'land', 'fire', 'throw', 'deploy', 'death', 'victory'];

let SkeletonUtils = null;

export class Assets {
  constructor() {
    this.models = {};      // id -> { def, scene, clips }
    this.errors = [];
    this.loaded = 0;
    this.status = 'none';  // none | ok | partial | failed
  }

  get count() { return Object.keys(this.models).length; }

  // The model for a trooper class: an entry that names the class wins over a general one.
  trooperFor(cls) {
    let general = null;
    for (const [id, m] of Object.entries(this.models)) {
      if (m.def.kind !== 'trooper') continue;
      if (Array.isArray(m.def.classes) && m.def.classes.length) {
        if (m.def.classes.includes(cls)) return id;
      } else if (!general) general = id;
    }
    return general;
  }

  // A fresh copy of a model (bones and all), with team colour applied.
  instantiate(id, teamColor) {
    const m = this.models[id];
    if (!m) return null;
    const root = m.skinned && SkeletonUtils ? SkeletonUtils.clone(m.scene) : m.scene.clone(true);
    if (teamColor !== undefined) tintTeam(root, teamColor, m.teamCache);
    return { root, clips: m.clips, def: m.def };
  }
}

// Shared materials per team colour, so 12 troopers don't make 12 copies.
function tintTeam(root, color, cache) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material || !o.material.userData.team) return;
    const key = `${o.material.uuid}:${color}`;
    let m = cache.get(key);
    if (!m) { m = o.material.clone(); m.color.setHex(color); cache.set(key, m); }
    o.material = m;
  });
}

// ------------------------------------------------------------------ loading
export async function loadAssets({ onProgress = null, manifestUrl = 'assets/manifest.json' } = {}) {
  const A = new Assets();
  let manifest;
  try {
    const r = await fetch(manifestUrl, { cache: 'no-cache' });
    if (!r.ok) return A;
    manifest = await r.json();
  } catch { return A; }
  const entries = Object.entries((manifest && manifest.models) || {}).filter(([, d]) => d && d.file && !d.disabled);
  if (!entries.length) return A;

  let loader;
  try {
    const [{ GLTFLoader }, { MeshoptDecoder }, SU] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
      import('three/addons/utils/SkeletonUtils.js'),
    ]);
    SkeletonUtils = SU;
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  } catch (e) {
    A.errors.push(`Model loader unavailable: ${e.message}`);
    A.status = 'failed';
    return A;
  }

  let done = 0;
  await Promise.all(entries.map(async ([id, def]) => {
    try {
      const url = new URL(def.file, new URL(manifestUrl, location.href)).href;
      const gltf = await loader.loadAsync(url);
      A.models[id] = prepareModel(gltf, def);
      A.loaded++;
    } catch (e) {
      A.errors.push(`${id}: ${e && e.message ? e.message : e}`);
    }
    done++;
    if (onProgress) onProgress(done, entries.length);
  }));
  A.status = A.errors.length ? (A.loaded ? 'partial' : 'failed') : 'ok';
  if (A.errors.length) console.warn('[assets]', A.errors.join('\n'));
  return A;
}

// Turn a loaded GLB into the game's look and scale. Exported for the Asset Lab.
export function prepareModel(gltf, def = {}) {
  const scene = gltf.scene || gltf.scenes[0];
  const teamNames = (def.teamMaterials || ['team']).map((s) => s.toLowerCase());
  const glowNames = (def.glowMaterials || ['glow']).map((s) => s.toLowerCase());
  const isTeam = (n) => teamNames.some((t) => n.includes(t));
  const isGlow = (n) => glowNames.some((t) => n.includes(t));
  const converted = new Map();
  const convert = (m) => {
    if (!m) return m;
    if (converted.has(m)) return converted.get(m);
    const name = (m.name || '').toLowerCase();
    let out;
    if (isGlow(name)) {
      const c = m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0 ? m.emissive : (m.color || new THREE.Color(0x8fe9ff));
      out = new THREE.MeshBasicMaterial({ color: c.clone(), map: m.emissiveMap || m.map || null, vertexColors: !!m.vertexColors, transparent: !!m.transparent, opacity: m.opacity ?? 1 });
    } else {
      out = toonMaterial({
        color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
        map: m.map || null, vertexColors: !!m.vertexColors,
        transparent: !!m.transparent, opacity: m.opacity ?? 1, alphaTest: m.alphaTest || 0, side: m.side,
      });
      out.userData.team = isTeam(name);
    }
    out.name = m.name;
    converted.set(m, out);
    return out;
  };

  let skinned = false;
  const meshes = [];
  scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    if (o.isSkinnedMesh) skinned = true;
    const mats = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
    o.material = mats;
    o.castShadow = true;
    o.frustumCulled = !o.isSkinnedMesh;   // skinned bounds don't follow the pose
    const anyGlow = Array.isArray(mats) ? mats.every((m) => m.isMeshBasicMaterial) : mats.isMeshBasicMaterial;
    if (anyGlow || def.outline === false || !o.geometry.attributes.normal) continue;
    // Ink outline: an inflated back-face shell that follows the same bones.
    const hullGeo = smoothHullGeometry(o.geometry, o.isSkinnedMesh);
    const mat = modelOutlineMaterial(0x141924, def.outlinePx ?? 2, 900);
    let hull;
    if (o.isSkinnedMesh) {
      hull = new THREE.SkinnedMesh(hullGeo, mat);
      hull.position.copy(o.position); hull.quaternion.copy(o.quaternion); hull.scale.copy(o.scale);
      o.parent.add(hull);
      hull.bind(o.skeleton, o.bindMatrix);
      hull.frustumCulled = false;
    } else {
      hull = new THREE.Mesh(hullGeo, mat);
      o.add(hull);
    }
    hull.userData.isOutline = true;
  }

  // Scale and face the game's way: the game's forward is -Z, glTF models usually face +Z.
  const wrap = new THREE.Group();
  wrap.name = 'model';
  wrap.add(scene);
  const facing = def.facing || '+z';
  scene.rotation.y = facing === '+z' ? Math.PI : facing === '+x' ? Math.PI / 2 : facing === '-x' ? -Math.PI / 2 : 0;
  scene.updateMatrixWorld(true);
  if (def.height || def.scale) {
    const box = new THREE.Box3().setFromObject(scene);
    const h = Math.max(0.01, box.max.y - box.min.y);
    const s = def.scale || def.height / h;
    scene.scale.multiplyScalar(s);
    scene.updateMatrixWorld(true);
  }
  if (def.groundAtFeet !== false) {
    const box = new THREE.Box3().setFromObject(scene);
    if (isFinite(box.min.y)) scene.position.y -= box.min.y;
  }

  // Clips by game name.
  const byName = new Map((gltf.animations || []).map((c) => [c.name, c]));
  const clips = {};
  const map = def.clips || {};
  for (const g of GAME_CLIPS) {
    const want = map[g] || g;
    const c = byName.get(want) || [...byName.values()].find((k) => k.name.toLowerCase() === String(want).toLowerCase());
    if (c) clips[g] = c;
  }
  return { def, scene: wrap, clips, skinned, teamCache: new Map(), allClips: gltf.animations || [] };
}

// ------------------------------------------------------------------ troopers
// Same interface as PlayerModel (group, update, setClass, flames), so the rest of
// the game doesn't care which one it got.
export class ModelTrooper {
  constructor(assets, color) {
    this.assets = assets;
    this.color = color;
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.inst = null;
    this.fallback = null;
    this.cls = null;
    this.state = '';
    this.lastT = null;
    this.flames = [];
    this.setClass('assault');
  }

  setClass(cls) {
    if (cls === this.cls) return;
    this.cls = cls;
    const id = this.assets.trooperFor(cls);
    if (id && this.inst && this.inst.id === id) return;
    // Clear what was there.
    if (this.inst) { this.body.remove(this.inst.root); this.inst = null; }
    if (this.fallback) { this.group.remove(this.fallback.group); this.fallback = null; }
    for (const f of this.flames) f.parent && f.parent.remove(f);
    this.flames = [];
    if (!id) {
      // No imported model for this class: the built-in trooper.
      this.fallback = new PlayerModel(this.color);
      this.fallback.setClass(cls);
      this.group.add(this.fallback.group);
      this.fallback.group.position.set(0, 0, 0);
      return;
    }
    const made = this.assets.instantiate(id, this.color);
    const mixer = new THREE.AnimationMixer(made.root);
    const actions = {};
    for (const [k, clip] of Object.entries(made.clips)) actions[k] = mixer.clipAction(clip);
    this.inst = { id, root: made.root, mixer, actions, def: made.def };
    this.body.add(made.root);
    this.flames = makeFlames(this.body, made.def.flames || DEFAULT_FLAMES);
    this.state = '';
    const s = made.def.classScale && made.def.classScale[cls];
    this.body.scale.setScalar(s || 1);
  }

  play(name, fade = 0.18) {
    const I = this.inst;
    if (!I) return;
    const pick = I.actions[name] || (name === 'back' || name === 'strafe' ? I.actions.run : null)
      || (name === 'ski' ? I.actions.idle : null) || (name === 'jet' || name === 'land' ? I.actions.fall : null)
      || (name === 'fall' ? I.actions.idle : null) || I.actions.idle || Object.values(I.actions)[0];
    if (!pick || pick === I.current) return;
    pick.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (I.current) I.current.fadeOut(fade);
    I.current = pick;
  }

  // One-shot moves on top of the loop (fire, throw, deploy).
  oneShot(name) {
    const I = this.inst;
    if (!I || !I.actions[name]) return;
    const a = I.actions[name];
    a.reset().setLoop(THREE.LoopOnce, 1).setEffectiveWeight(1).fadeIn(0.05).play();
    a.clampWhenFinished = false;
  }

  update(player, t) {
    const g = this.group;
    g.position.set(player.pos.x, player.pos.y, player.pos.z);
    g.rotation.set(0, player.yaw, 0);
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const fwd = player.vel.x * fx + player.vel.z * fz;
    const side = player.vel.x * Math.cos(player.yaw) - player.vel.z * Math.sin(player.yaw);
    g.rotation.x = -Math.max(-0.45, Math.min(0.45, fwd * 0.007));
    g.rotation.z = -Math.max(-0.3, Math.min(0.3, side * 0.008));
    if (this.fallback) { this.fallback.update(player, t); this.fallback.group.position.set(0, 0, 0); this.fallback.group.rotation.set(0, 0, 0); return; }
    const dt = this.lastT === null ? 0 : Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    const I = this.inst;
    if (!I) return;
    // Pick the loop from what the trooper is doing.
    const hs = Math.hypot(player.vel.x, player.vel.z);
    let st;
    if (!player.grounded) st = player.jetting ? 'jet' : 'fall';
    else if (player.skiing && hs > 4) st = 'ski';
    else if (hs > 1.2) st = fwd < -1 ? 'back' : Math.abs(side) > Math.abs(fwd) ? 'strafe' : 'run';
    else st = 'idle';
    if (st !== this.state) { this.state = st; this.play(st); }
    if (I.current && (st === 'run' || st === 'back' || st === 'strafe')) {
      I.current.timeScale = Math.max(0.6, Math.min(1.8, hs / (I.def.runSpeed || 9)));
    } else if (I.current) I.current.timeScale = 1;
    I.mixer.update(dt);
    this.flames.forEach((f, i) => {
      f.visible = player.jetting;
      f.scale.set(1, 0.8 + Math.sin(t * 40 + i * 1.7) * 0.25, 1);
    });
  }
}

// The one place the game makes trooper models.
let ASSETS = null;
export function setAssets(a) { ASSETS = a; }
export function getAssets() { return ASSETS; }
export function makeTrooperModel(color, accent = null) {
  if (ASSETS && ['assault', 'scout', 'engineer', 'heavy'].some((c) => ASSETS.trooperFor(c))) {
    return new ModelTrooper(ASSETS, color);
  }
  return new PlayerModel(color, accent);
}
