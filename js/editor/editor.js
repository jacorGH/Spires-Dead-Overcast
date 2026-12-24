// Spires: Dead Overcast — Map Editor.
// Sculpt the ground, place Rush objectives, spawns, defences and props, set
// the rules, then play the map as attacker or defender (solo with bots, or host
// it for friends: their phones download the map from yours).
// Copyright (c) 2026 Jacob Cooper. All rights reserved.

import * as THREE from 'three';
import {
  newMap, normalizeMap, makeId, PRESETS, PRESET_ORDER, OBJ_TYPES, OBJ_ORDER, needsSector, MAX_SECTORS,
  decodeDelta, encodeDelta, mapHeights, buildCustomWorld, validateMap, sectorsOf,
  listMaps, loadMap, saveMap, deleteMap, mapToCode, codeToMap, GRID_N, CELL_SIZE, gridX, gridZ, baseGrid,
} from '../mapdata.js';
import { Terrain } from '../terrain.js';
import { WEATHER, WEATHER_ORDER } from '../weather.js';
import { OUTLINE_SHARED, toonMaterial } from '../render/toon.js';
import { buildTerrainMesh, refreshTerrainMesh } from '../render/terrainMesh.js';
import { buildStructures } from '../render/structures.js';
import { FieldView } from '../render/fieldView.js';
import { buildSky, buildFarMountains, buildRocks, buildTrees, buildClouds } from '../render/environment.js';

const $ = (id) => document.getElementById(id);
const HALF = 1000, EDGE = HALF - 40;
const LAST_KEY = 'spires.editor.last';

// ------------------------------------------------------------------ load the map
const params = new URLSearchParams(location.search);
let map = null;
try {
  const id = params.get('id') || (params.get('new') ? null : localStorage.getItem(LAST_KEY));
  if (id) map = loadMap(id);
} catch { /* ignore */ }
if (!map) map = newMap({ preset: PRESETS[params.get('preset')] ? params.get('preset') : 'rolling' });
let delta = decodeDelta(map.delta);

// ------------------------------------------------------------------ renderer + scene
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 1, 12000);
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  OUTLINE_SHARED.uResolution.value.set(w * pr, h * pr);
  OUTLINE_SHARED.uPx.value = pr;
  dirty = true;
}
addEventListener('resize', resize);

const hemi = new THREE.HemisphereLight(0xd9ebff, 0x6c7d58, 1.1);
const sun = new THREE.DirectionalLight(0xfff2dc, 2.3);
scene.add(hemi, sun, sun.target);
scene.fog = new THREE.Fog(0xcfe3f2, 1600, 7000);
scene.add(buildFarMountains());
let sky = null, clouds = null;

function applyWeather() {
  const W = WEATHER[map.weather] || WEATHER.clear;
  const sunDir = new THREE.Vector3(...W.sunDir).normalize();
  const pal = { skyTop: new THREE.Color(W.sky.top), horizon: new THREE.Color(W.sky.horizon), ground: new THREE.Color(W.sky.ground), sun: W.sky.sun, sunDir };
  if (sky) { scene.remove(sky); sky.geometry.dispose(); sky.material.dispose(); }
  sky = buildSky(pal);
  scene.add(sky);
  if (clouds) scene.remove(clouds);
  clouds = buildClouds(W.clouds === 'storm');
  scene.add(clouds);
  hemi.color.setHex(W.hemi[0]); hemi.groundColor.setHex(W.hemi[1]); hemi.intensity = W.hemi[2];
  sun.color.setHex(W.sun[0]); sun.intensity = W.sun[1];
  sun.position.copy(sunDir).multiplyScalar(800);
  scene.fog.color.copy(pal.horizon);
  dirty = true;
}

// Terrain (heights live in terrain.h and are refreshed in place).
const terrain = Terrain.fromArray(mapHeights(map, delta));
const terrainGroup = buildTerrainMesh(terrain, { snowLine: map.snowLine || 120 });
scene.add(terrainGroup);

// Placed things are rebuilt from the map whenever it changes.
let world = null;
let builtGroup = new THREE.Group();
scene.add(builtGroup);
const markerMats = {
  turret: toonMaterial({ color: 0xe5484d }), station: toonMaterial({ color: 0xf2c14e }), metal: toonMaterial({ color: 0x586170 }),
};
const lineMats = {
  att: new THREE.LineDashedMaterial({ color: 0x2f7bf6, dashSize: 8, gapSize: 6, transparent: true, opacity: 0.85, depthTest: false }),
  def: new THREE.LineDashedMaterial({ color: 0xe5484d, dashSize: 8, gapSize: 6, transparent: true, opacity: 0.85, depthTest: false }),
};

function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material && !Object.values(markerMats).includes(o.material) && !Object.values(lineMats).includes(o.material)) {
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    }
  });
}

function rebuildWorld() {
  mapHeights(map, delta, terrain.h);
  terrain.updateRange();
  refreshTerrainMesh(terrainGroup, terrain);
  world = buildCustomWorld(terrain, map, 'blue', 'red');
  scene.remove(builtGroup);
  disposeGroup(builtGroup);
  builtGroup = new THREE.Group();
  builtGroup.add(buildStructures(world), buildRocks(world.rocks), buildTrees(world.trees));
  new FieldView(builtGroup, world);                     // rings, vents, pads and cables
  // Simple stand-ins for turrets and stations (the game draws the real ones).
  const tGeo = new THREE.CylinderGeometry(0.9, 1.3, 2.4, 8).translate(0, 1.2, 0);
  const hGeo = new THREE.BoxGeometry(1.6, 1, 2.4).translate(0, 2.8, 0);
  for (const t of world.defense.turrets) {
    const a = new THREE.Mesh(tGeo, markerMats.metal), b = new THREE.Mesh(hGeo, markerMats.turret);
    a.position.set(t.x, t.y, t.z); b.position.set(t.x, t.y, t.z);
    builtGroup.add(a, b);
  }
  const sGeo = new THREE.CylinderGeometry(1.4, 1.8, 2.2, 6).translate(0, 1.1, 0);
  for (const s of world.stations) {
    const m = new THREE.Mesh(sGeo, markerMats.station);
    m.position.set(s.x, s.y, s.z);
    builtGroup.add(m);
  }
  // Dashed lines from each sector's spawns to its objectives.
  for (let si = 0; si < world.sectors.length; si++) {
    const objs = world.objectives.filter((o) => o.sector === si);
    for (const side of ['att', 'def']) {
      const sp = map.objects.find((o) => o.t === side && o.s === si);
      if (!sp) continue;
      const pts = [];
      for (const o of objs) {
        pts.push(new THREE.Vector3(sp.x, terrain.height(sp.x, sp.z) + 3, sp.z), new THREE.Vector3(o.x, o.y + 2, o.z));
      }
      if (!pts.length) continue;
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const l = new THREE.LineSegments(g, lineMats[side]);
      l.computeLineDistances();
      l.renderOrder = 4;
      builtGroup.add(l);
    }
  }
  scene.add(builtGroup);
  refreshLabels();
  updateCheck();
  dirty = true;
}

// ------------------------------------------------------------------ camera
const cam = { x: 0, z: 120, yaw: 0, pitch: 0.95, dist: 1150 };
function clampCam() {
  cam.dist = Math.max(35, Math.min(2600, cam.dist));
  cam.pitch = Math.max(0.35, Math.min(1.53, cam.pitch));
  cam.x = Math.max(-HALF, Math.min(HALF, cam.x));
  cam.z = Math.max(-HALF, Math.min(HALF, cam.z));
  $('v-tilt').value = Math.round((cam.pitch * 180) / Math.PI);
}
function placeCamera() {
  clampCam();
  const ty = terrain.height(cam.x, cam.z);
  const cp = Math.cos(cam.pitch);
  camera.position.set(cam.x + Math.sin(cam.yaw) * cp * cam.dist, ty + Math.sin(cam.pitch) * cam.dist, cam.z + Math.cos(cam.yaw) * cp * cam.dist);
  // Never under the ground.
  const gy = terrain.height(camera.position.x, camera.position.z) + 6;
  if (camera.position.y < gy) camera.position.y = gy;
  camera.lookAt(cam.x, ty, cam.z);
  camera.updateMatrixWorld();
  dirty = true;
}
function panBy(dx, dy) {
  const s = (cam.dist * 1.25) / innerHeight;
  const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
  const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
  cam.x += -rx * dx * s + fx * dy * s;
  cam.z += -rz * dx * s + fz * dy * s;
  placeCamera();
}
$('v-in').onclick = () => { cam.dist *= 0.7; placeCamera(); };
$('v-out').onclick = () => { cam.dist /= 0.7; placeCamera(); };
$('v-top').onclick = () => { cam.pitch = 1.53; placeCamera(); };
$('v-fit').onclick = () => { cam.x = 0; cam.z = 0; cam.dist = 1500; cam.pitch = 1.1; placeCamera(); };
$('v-tilt').addEventListener('input', (e) => { cam.pitch = (+e.target.value * Math.PI) / 180; placeCamera(); });

// ------------------------------------------------------------------ picking
const ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
function pickGround(cx, cy) {
  _ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(_ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  let prev = 0;
  for (let t = 0; t < 9000; t += 5) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (Math.abs(x) > HALF + 200 || Math.abs(z) > HALF + 200) { if (t > 50) break; }
    if (y <= terrain.height(x, z)) {
      let a = prev, b = t;
      for (let k = 0; k < 12; k++) {
        const m = (a + b) / 2;
        const mx = o.x + d.x * m, my = o.y + d.y * m, mz = o.z + d.z * m;
        if (my <= terrain.height(mx, mz)) b = m; else a = m;
      }
      const x2 = o.x + d.x * b, z2 = o.z + d.z * b;
      return { x: x2, z: z2, y: terrain.height(x2, z2) };
    }
    prev = t;
  }
  return null;
}

// ------------------------------------------------------------------ brush ring
const ringGeo = new THREE.BufferGeometry();
ringGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(65 * 3), 3));
const ring = new THREE.LineLoop(ringGeo, new THREE.LineBasicMaterial({ color: 0x8fe9ff, depthTest: false, transparent: true }));
ring.renderOrder = 6;
ring.visible = false;
ring.frustumCulled = false;
scene.add(ring);
function showRing(x, z, r) {
  const a = ringGeo.attributes.position.array;
  for (let i = 0; i < 65; i++) {
    const t = (i / 64) * Math.PI * 2;
    const px = x + Math.cos(t) * r, pz = z + Math.sin(t) * r;
    a[i * 3] = px; a[i * 3 + 1] = terrain.height(px, pz) + 1.2; a[i * 3 + 2] = pz;
  }
  ringGeo.attributes.position.needsUpdate = true;
  ring.visible = true;
  dirty = true;
}

// Selected-object ring.
const selRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 4, 48), new THREE.MeshBasicMaterial({ color: 0x8fe9ff, depthTest: false, transparent: true }));
selRing.rotation.x = Math.PI / 2;
selRing.renderOrder = 6;
selRing.visible = false;
scene.add(selRing);

// ------------------------------------------------------------------ editor state
let tool = 'select';
let placeType = 'bunker', placeSector = 0, placeTeam = 'att';
let brushSize = 40, brushStr = 10;
let selected = null;
let dirty = true;
let changed = false;
const undoStack = [], redoStack = [];

function snapshot() { return { objects: JSON.stringify(map.objects), delta: delta.slice() }; }
function pushUndo() {
  undoStack.push(snapshot());
  if (undoStack.length > 30) undoStack.shift();
  redoStack.length = 0;
  updateUndo();
}
function restore(s) {
  map.objects = JSON.parse(s.objects);
  delta = s.delta;
  selected = null;
  showSelection();
  rebuildWorld();
  markChanged(false);
}
$('b-undo').onclick = () => { if (!undoStack.length) return; redoStack.push(snapshot()); restore(undoStack.pop()); updateUndo(); };
$('b-redo').onclick = () => { if (!redoStack.length) return; undoStack.push(snapshot()); restore(redoStack.pop()); updateUndo(); };
function updateUndo() { $('b-undo').disabled = !undoStack.length; $('b-redo').disabled = !redoStack.length; }

// Autosave a moment after any change.
let saveTimer = 0;
function markChanged(push = false) {
  if (push) pushUndo();
  changed = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 700);
}
function save() {
  map.delta = encodeDelta(delta);
  try {
    saveMap(map);
    localStorage.setItem(LAST_KEY, map.id);
    changed = false;
    return true;
  } catch (e) {
    toast('Could not save: phone storage is full. Export the map or delete old ones.', 3);
    return false;
  }
}
addEventListener('pagehide', () => { if (changed) save(); });

// ------------------------------------------------------------------ sculpting
let stroke = null;   // { x, z, target } while a finger is down with a sculpt tool
const SCULPT = ['raise', 'lower', 'flatten', 'smooth'];
function applyBrush(px, pz, dt) {
  const R = brushSize, base = baseGrid(map), n = GRID_N;
  const i0 = Math.max(1, Math.floor((px - R + HALF) / CELL_SIZE)), i1 = Math.min(n - 2, Math.ceil((px + R + HALF) / CELL_SIZE));
  const j0 = Math.max(1, Math.floor((pz - R + HALF) / CELL_SIZE)), j1 = Math.min(n - 2, Math.ceil((pz + R + HALF) / CELL_SIZE));
  const rate = brushStr * 1.6;   // metres per second at the brush centre
  const cur = (k) => base[k] + delta[k];
  const smoothed = tool === 'smooth' ? new Float32Array((i1 - i0 + 1) * (j1 - j0 + 1)) : null;
  if (smoothed) {
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i;
      smoothed[(j - j0) * (i1 - i0 + 1) + (i - i0)] = (cur(k - 1) + cur(k + 1) + cur(k - n) + cur(k + n) + cur(k) * 2) / 6;
    }
  }
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(gridX(i) - px, gridZ(j) - pz) / R;
      if (d >= 1) continue;
      const w = (1 - d * d) * (1 - d * d);
      const k = j * n + i;
      if (tool === 'raise') delta[k] += rate * dt * w;
      else if (tool === 'lower') delta[k] -= rate * dt * w;
      else if (tool === 'flatten') delta[k] += (stroke.target - cur(k)) * Math.min(1, w * dt * brushStr * 0.35);
      else if (tool === 'smooth') delta[k] += (smoothed[(j - j0) * (i1 - i0 + 1) + (i - i0)] - cur(k)) * Math.min(1, w * dt * brushStr * 0.5);
      if (delta[k] > 400) delta[k] = 400; else if (delta[k] < -300) delta[k] = -300;
    }
  }
  return [i0 - 1, j0 - 1, i1 + 1, j1 + 1];
}

// ------------------------------------------------------------------ objects
function objLabel(o) {
  const T = OBJ_TYPES[o.t];
  if (T.group === 'objective') {
    const n = map.objects.filter((q) => OBJ_TYPES[q.t].group === 'objective' && q.s === o.s);
    const letter = 'ABCDEFG'[n.indexOf(o)] || '?';
    return `${o.s + 1}${letter} ${T.name.split(' ')[0].toUpperCase()}`;
  }
  if (o.t === 'att') return `ATT SPAWN ${o.s + 1}${o.s === 0 ? ' · HQ' : ''}`;
  if (o.t === 'def') return `DEF SPAWN ${o.s + 1}`;
  if (o.t === 'turret') return `TURRET · S${o.s + 1}`;
  if (o.t === 'station') return `STATION · ${o.team === 'def' ? 'DEF' : 'ATT'}`;
  return T.name.toUpperCase();
}
function objClass(o) {
  const g = OBJ_TYPES[o.t].group;
  if (o.t === 'att') return 'att';
  if (o.t === 'def') return 'def';
  return g;
}
const LABEL_H = { bunker: 12, tower: 30, fortress: 16, att: 9, def: 9, turret: 6, station: 5, ramp: 10, wall: 9, block: 11, perch: 30, rock: 10, grove: 15, gate: 13, vent: 9, pad: 6, lift: 14 };

const labelsEl = $('labels');
let labelEls = new Map();
function refreshLabels() {
  for (const el of labelEls.values()) el.remove();
  labelEls = new Map();
  for (const o of map.objects) {
    const el = document.createElement('div');
    el.className = `olab ${objClass(o)} ${o === selected ? 'sel' : ''}`;
    el.textContent = objLabel(o);
    el.addEventListener('pointerdown', (e) => labelDown(e, o, el));
    labelsEl.appendChild(el);
    labelEls.set(o, el);
  }
  positionLabels();
}
const _v = new THREE.Vector3();
function positionLabels() {
  const W = innerWidth, H = innerHeight;
  for (const [o, el] of labelEls) {
    _v.set(o.x, terrain.height(o.x, o.z) + (LABEL_H[o.t] || 8), o.z).project(camera);
    if (_v.z > 1 || _v.x < -1.2 || _v.x > 1.2 || _v.y < -1.2 || _v.y > 1.2) { el.style.display = 'none'; continue; }
    el.style.display = '';
    el.style.left = `${((_v.x * 0.5 + 0.5) * W).toFixed(1)}px`;
    el.style.top = `${((-_v.y * 0.5 + 0.5) * H).toFixed(1)}px`;
  }
  if (selected) {
    const r = Math.max(8, ((OBJ_TYPES[selected.t].flat || [10])[0]) * 0.8);
    selRing.position.set(selected.x, terrain.height(selected.x, selected.z) + 1.5, selected.z);
    selRing.scale.setScalar(r);
    selRing.visible = true;
  } else selRing.visible = false;
}

// Dragging a label moves its object.
let labelDrag = null;
function labelDown(e, o, el) {
  e.preventDefault();
  e.stopPropagation();
  el.setPointerCapture(e.pointerId);
  select(o);
  labelDrag = { o, el, id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, before: null };
  el.onpointermove = (ev) => {
    if (!labelDrag || ev.pointerId !== labelDrag.id) return;
    if (!labelDrag.moved && Math.hypot(ev.clientX - labelDrag.sx, ev.clientY - labelDrag.sy) < 6) return;
    if (!labelDrag.moved) { labelDrag.moved = true; labelDrag.before = snapshot(); }
    // Aim at where the label's foot is (a little below the finger).
    const g = pickGround(ev.clientX, ev.clientY + 14);
    if (!g) return;
    o.x = Math.max(-EDGE, Math.min(EDGE, g.x));
    o.z = Math.max(-EDGE, Math.min(EDGE, g.z));
    positionLabels();
    dirty = true;
  };
  const up = (ev) => {
    if (!labelDrag || ev.pointerId !== labelDrag.id) return;
    el.onpointermove = null; el.onpointerup = null; el.onpointercancel = null;
    if (labelDrag.moved) {
      undoStack.push(labelDrag.before); if (undoStack.length > 30) undoStack.shift(); redoStack.length = 0; updateUndo();
      rebuildWorld();
      markChanged(false);
    }
    labelDrag = null;
  };
  el.onpointerup = up;
  el.onpointercancel = up;
}

function select(o) {
  selected = o;
  if (o && tool !== 'select') setTool('select');
  for (const [q, el] of labelEls) el.classList.toggle('sel', q === o);
  showSelection();
  positionLabels();
  dirty = true;
}

function placeAt(x, z) {
  x = Math.max(-EDGE, Math.min(EDGE, x));
  z = Math.max(-EDGE, Math.min(EDGE, z));
  const o = { t: placeType, x, z, yaw: Math.round((cam.yaw * 180) / Math.PI / 15) * 15 * (Math.PI / 180) };
  if (needsSector(placeType)) o.s = placeSector;
  if (placeType === 'station') o.team = placeTeam;
  pushUndo();
  map.objects.push(o);
  rebuildWorld();
  markChanged(false);
  const T = OBJ_TYPES[placeType];
  toast(`${T.name} placed${o.s !== undefined ? ` in sector ${o.s + 1}` : ''}`, 1.2);
  // Gentle nudges for a playable Rush layout.
  if (T.group === 'objective' || T.group === 'spawn') {
    const v = validateMap(map);
    const need = v.errors.find((m) => m.startsWith(`Sector ${placeSector + 1}`));
    if (need) setTimeout(() => toast(need, 2.2), 1300);
  }
}

// ------------------------------------------------------------------ pointer input on the 3D view
const pointers = new Map();
let gesture = null;    // two-finger state
let oneFinger = null;  // { id, sx, sy, lx, ly, moved, button }
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    endStroke();
    oneFinger = null;
    const [a, b] = [...pointers.values()];
    gesture = { span: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    return;
  }
  if (pointers.size > 2) return;
  oneFinger = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, button: e.button };
  if (SCULPT.includes(tool) && e.button === 0) startStroke(e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) {
    // Mouse hover: show the brush.
    if (SCULPT.includes(tool) && e.pointerType === 'mouse') { const g = pickGround(e.clientX, e.clientY); if (g) showRing(g.x, g.z, brushSize); }
    return;
  }
  p.x = e.clientX; p.y = e.clientY;
  if (gesture && pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    const span = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    cam.dist *= gesture.span / Math.max(10, span);
    let da = ang - gesture.ang; da = Math.atan2(Math.sin(da), Math.cos(da));
    cam.yaw -= da;
    panBy(mx - gesture.mx, my - gesture.my);
    Object.assign(gesture, { span, ang, mx, my });
    placeCamera();
    return;
  }
  if (!oneFinger || oneFinger.id !== e.pointerId) return;
  const dx = e.clientX - oneFinger.lx, dy = e.clientY - oneFinger.ly;
  oneFinger.lx = e.clientX; oneFinger.ly = e.clientY;
  if (Math.hypot(e.clientX - oneFinger.sx, e.clientY - oneFinger.sy) > 8) oneFinger.moved = true;
  if (stroke) { stroke.cx = e.clientX; stroke.cy = e.clientY; return; }
  if (oneFinger.button === 2) {   // mouse: right-drag orbits
    cam.yaw -= dx * 0.006; cam.pitch += dy * 0.006; placeCamera(); return;
  }
  if (oneFinger.moved) panBy(dx, dy);
});
function pointerEnd(e) {
  pointers.delete(e.pointerId);
  if (gesture) { if (pointers.size < 2) gesture = null; oneFinger = null; return; }
  if (!oneFinger || oneFinger.id !== e.pointerId) return;
  const f = oneFinger;
  oneFinger = null;
  if (stroke) { endStroke(); return; }
  if (f.moved || f.button === 2) return;
  // A tap.
  if (tool === 'place') {
    const g = pickGround(e.clientX, e.clientY);
    if (g) placeAt(g.x, g.z);
  } else if (tool === 'select') select(null);
}
canvas.addEventListener('pointerup', pointerEnd);
canvas.addEventListener('pointercancel', pointerEnd);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist *= Math.exp(e.deltaY * 0.0012); placeCamera(); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  const k = e.key.toLowerCase();
  const step = cam.dist * 0.06;
  if (k === 'w') panBy(0, step); else if (k === 's') panBy(0, -step);
  else if (k === 'a') panBy(step, 0); else if (k === 'd') panBy(-step, 0);
  else if (k === 'q') { cam.yaw += 0.1; placeCamera(); } else if (k === 'e') { cam.yaw -= 0.1; placeCamera(); }
  else if ((k === 'delete' || k === 'backspace') && selected) deleteSelected();
  else if (k === 'z' && (e.metaKey || e.ctrlKey)) (e.shiftKey ? $('b-redo') : $('b-undo')).click();
});

function startStroke(cx, cy) {
  const g = pickGround(cx, cy);
  if (!g) return;
  pushUndo();
  stroke = { cx, cy, target: terrain.height(g.x, g.z), last: performance.now(), meshT: 0 };
}
function endStroke() {
  if (!stroke) return;
  stroke = null;
  ring.visible = false;
  rebuildWorld();    // full normals + structures follow the new ground
  markChanged(false);
}

// ------------------------------------------------------------------ UI: tools + panes
function setTool(t) {
  tool = t;
  for (const b of document.querySelectorAll('#tools [data-tool]')) b.classList.toggle('on', b.dataset.tool === t);
  $('p-sculpt').classList.toggle('on', SCULPT.includes(t));
  $('p-place').classList.toggle('on', t === 'place');
  $('p-select').classList.toggle('on', t === 'select');
  if (t !== 'select' && selected) { selected = null; showSelection(); positionLabels(); }
  if (!SCULPT.includes(t)) ring.visible = false;
  labelsEl.classList.toggle('passive', SCULPT.includes(t));   // sculpting goes through the labels
  const hints = {
    raise: 'Drag to raise ground. Hold longer to go higher.', lower: 'Drag to dig down.',
    flatten: 'Drag to level ground to the height where you started.', smooth: 'Drag to soften bumps and cliffs.',
  };
  if (hints[t]) $('s-hint').textContent = `${hints[t]} Two fingers move the camera.`;
  dirty = true;
}
for (const b of document.querySelectorAll('#tools [data-tool]')) b.addEventListener('click', () => setTool(b.dataset.tool));

$('s-size').addEventListener('input', (e) => { brushSize = +e.target.value; $('s-size-v').textContent = `${brushSize} m`; });
$('s-str').addEventListener('input', (e) => { brushStr = +e.target.value; $('s-str-v').textContent = `${brushStr}`; });

function chip(label, on, cls, fn) {
  const b = document.createElement('button');
  b.className = `chip ${cls || ''} ${on ? 'on' : ''}`;
  b.textContent = label;
  b.addEventListener('click', fn);
  return b;
}
function renderPlacePane() {
  const types = $('place-types');
  types.innerHTML = '';
  for (const t of OBJ_ORDER) {
    types.appendChild(chip(OBJ_TYPES[t].name, placeType === t, t === 'att' ? 'att' : t === 'def' ? 'def' : '', () => {
      placeType = t;
      // New spawns go to the first sector that still needs one.
      if (t === 'att' || t === 'def') {
        const n = Math.max(1, sectorsOf(map));
        for (let s = 0; s <= Math.min(n, MAX_SECTORS - 1); s++) if (!map.objects.some((o) => o.t === t && o.s === s)) { placeSector = s; break; }
      }
      renderPlacePane();
    }));
  }
  const secs = $('place-sectors');
  secs.innerHTML = '';
  const showSec = needsSector(placeType);
  for (const el of document.querySelectorAll('#p-place .lbl:not(.team-only), #place-sectors')) el.style.display = showSec ? '' : 'none';
  for (let s = 0; s < MAX_SECTORS; s++) secs.appendChild(chip(String(s + 1), placeSector === s, '', () => { placeSector = s; renderPlacePane(); }));
  const team = $('place-team');
  team.innerHTML = '';
  team.appendChild(chip('ATTACK', placeTeam === 'att', 'att', () => { placeTeam = 'att'; renderPlacePane(); }));
  team.appendChild(chip('DEFEND', placeTeam === 'def', 'def', () => { placeTeam = 'def'; renderPlacePane(); }));
  for (const el of document.querySelectorAll('#p-place .team-only')) el.style.display = placeType === 'station' ? '' : 'none';
  $('place-hint').textContent = `${OBJ_TYPES[placeType].hint} Tap the ground to place.`;
}

function showSelection() {
  const o = selected;
  $('sel-none').classList.toggle('hidden', !!o);
  $('sel-some').classList.toggle('hidden', !o);
  if (!o) return;
  $('sel-name').textContent = objLabel(o);
  const secs = $('sel-sectors');
  secs.innerHTML = '';
  const showSec = needsSector(o.t);
  for (const el of document.querySelectorAll('#sel-some .sec-only')) el.style.display = showSec ? '' : 'none';
  for (let s = 0; s < MAX_SECTORS; s++) {
    secs.appendChild(chip(String(s + 1), o.s === s, '', () => { pushUndo(); o.s = s; rebuildWorld(); markChanged(false); showSelection(); }));
  }
  for (const el of document.querySelectorAll('#sel-some .team-only')) el.style.display = o.t === 'station' ? '' : 'none';
  const team = $('sel-team');
  team.innerHTML = '';
  team.appendChild(chip('ATT', o.team !== 'def', 'att', () => { pushUndo(); o.team = 'att'; rebuildWorld(); markChanged(false); showSelection(); }));
  team.appendChild(chip('DEF', o.team === 'def', 'def', () => { pushUndo(); o.team = 'def'; rebuildWorld(); markChanged(false); showSelection(); }));
  let deg = Math.round(((o.yaw || 0) * 180) / Math.PI);
  deg = ((deg + 540) % 360) - 180;
  $('sel-yaw').value = deg;
}
function rotateSel(deltaDeg, absolute = null) {
  if (!selected) return;
  const deg = absolute ?? (((selected.yaw || 0) * 180) / Math.PI + deltaDeg);
  selected.yaw = (deg * Math.PI) / 180;
  rebuildWorld();
  markChanged(false);
  showSelection();
}
$('sel-rl').onclick = () => { pushUndo(); rotateSel(15); };
$('sel-rr').onclick = () => { pushUndo(); rotateSel(-15); };
let yawDragStarted = false;
$('sel-yaw').addEventListener('input', (e) => {
  if (!selected) return;
  if (!yawDragStarted) { pushUndo(); yawDragStarted = true; }
  selected.yaw = (+e.target.value * Math.PI) / 180;
  clearTimeout(yawTimer);
  yawTimer = setTimeout(() => { rebuildWorld(); markChanged(false); }, 120);
});
let yawTimer = 0;
$('sel-yaw').addEventListener('change', () => { yawDragStarted = false; rebuildWorld(); markChanged(false); });
$('sel-dup').onclick = () => {
  if (!selected) return;
  pushUndo();
  const c = { ...selected, x: Math.min(EDGE, selected.x + 30), z: Math.min(EDGE, selected.z + 30) };
  map.objects.push(c);
  rebuildWorld();
  markChanged(false);
  select(c);
};
function deleteSelected() {
  if (!selected) return;
  pushUndo();
  map.objects = map.objects.filter((o) => o !== selected);
  selected = null;
  rebuildWorld();
  markChanged(false);
  showSelection();
}
$('sel-del').onclick = deleteSelected;

// ------------------------------------------------------------------ check
function updateCheck() {
  const v = validateMap(map);
  const b = $('b-check');
  b.classList.toggle('bad', !v.ok);
  b.classList.toggle('good', v.ok);
  b.textContent = v.ok ? `✓ ${v.sectors} SECTOR${v.sectors === 1 ? '' : 'S'}` : `✗ ${v.errors.length} TO FIX`;
  return v;
}
function msgList(v) {
  const li = [
    ...v.errors.map((m) => `<li class="err">✗ ${esc(m)}</li>`),
    ...v.warnings.map((m) => `<li class="warn">! ${esc(m)}</li>`),
  ];
  if (v.ok) li.unshift(`<li class="ok">✓ Ready to play: ${v.sectors} sector${v.sectors === 1 ? '' : 's'}, ${map.objects.filter((o) => OBJ_TYPES[o.t].group === 'objective').length} objectives.</li>`);
  return `<ul class="msgs">${li.join('')}</ul>`;
}
$('b-check').onclick = () => {
  const v = updateCheck();
  openSheet('Check', `${msgList(v)}<p class="hint">Rush rules: every sector needs at least one objective (up to 3), an attacker spawn and a defender spawn. Attackers arm the objectives; when all of a sector's objectives blow, the fight moves to the next sector.</p>`);
};

// ------------------------------------------------------------------ play
$('b-play').onclick = () => {
  const v = updateCheck();
  if (!v.ok) { openSheet('Not ready yet', `${msgList(v)}`); return; }
  save();
  const go = (role) => { location.href = `index.html?mode=rush&map=${encodeURIComponent(map.id)}&role=${role}`; };
  openSheet('Play this map', `
    <div class="big">
      <button class="att" id="pl-att">ATTACK<small>arm every objective, sector by sector</small></button>
      <button class="def" id="pl-def">DEFEND<small>hold them until the tickets run out</small></button>
    </div>
    <p class="hint">Play with friends: start the map, pause, and tap INVITE FRIENDS. Their phones download this map from yours when they join.</p>`);
  $('pl-att').onclick = () => go('attack');
  $('pl-def').onclick = () => go('defend');
};

// ------------------------------------------------------------------ settings sheet
$('b-name').onclick = openSettings;
$('b-settings').onclick = openSettings;
function openSettings() {
  const P = PRESETS[map.preset];
  openSheet('Map settings', `
    <div class="form">
      <span>Name</span><input id="f-name" type="text" maxlength="40" value="${esc(map.name)}">
      <span>Author</span><input id="f-author" type="text" maxlength="30" value="${esc(map.author || '')}">
      <span>Briefing</span><textarea id="f-brief" maxlength="400" placeholder="Shown before the match.">${esc(map.brief || '')}</textarea>
      <span>Terrain</span><span><select id="f-preset">${PRESET_ORDER.map((k) => `<option value="${k}" ${k === map.preset ? 'selected' : ''}>${PRESETS[k].name}</option>`).join('')}</select>
        <span class="val" id="f-preset-d">${esc(P.desc)}</span></span>
      <span>Seed</span><span><button id="f-seed" class="sm" ${P.seeded ? '' : 'disabled'}>NEW SEED</button><span class="val" id="f-seed-v">${map.seed}</span> <span class="val">Sculpting is kept on top.</span></span>
      <span>Weather</span><select id="f-weather">${WEATHER_ORDER.map((k) => `<option value="${k}" ${k === map.weather ? 'selected' : ''}>${WEATHER[k].name}</option>`).join('')}</select>
      <span>Tickets</span><span><input id="f-tickets" type="range" min="10" max="200" step="5" value="${map.tickets}"></span>
      <span>Allies</span><span><input id="f-allies" type="range" min="0" max="7" value="${map.allies}"></span>
      <span>Enemies</span><span><input id="f-enemies" type="range" min="0" max="8" value="${map.enemies}"></span>
      <span>Bot skill</span><span><input id="f-skill" type="range" min="20" max="100" step="5" value="${Math.round(map.skill * 100)}"></span>
      <span>Trees</span><select id="f-trees">${['None', 'Some', 'Lots'].map((l, i) => `<option value="${i}" ${i === map.trees ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span>Rocks</span><select id="f-rocks">${['None', 'Some', 'Lots'].map((l, i) => `<option value="${i}" ${i === map.rocks ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span>Snow line</span><span><input id="f-snow" type="range" min="10" max="400" step="5" value="${map.snowLine}"></span>
    </div>
    <p class="hint">Allies and enemies are bot counts besides you; friends who join take over bots. The attackers lose when their tickets run out.</p>`);
  const show = () => {
    const vals = { tickets: map.tickets, allies: map.allies, enemies: map.enemies, skill: `${Math.round(map.skill * 100)}%`, snow: `${map.snowLine} m` };
    for (const k in vals) {
      const inp = $(`f-${k}`);
      let v = inp.parentElement.querySelector('.val');
      if (!v) { v = document.createElement('span'); v.className = 'val'; inp.parentElement.appendChild(v); }
      v.textContent = vals[k];
    }
  };
  show();
  const on = (id, ev, fn) => $(id).addEventListener(ev, (e) => { fn(e.target.value); show(); markChanged(false); });
  on('f-name', 'input', (v) => { map.name = v.slice(0, 40) || 'Untitled'; $('b-name').textContent = map.name; });
  on('f-author', 'input', (v) => { map.author = v.slice(0, 30); });
  on('f-brief', 'input', (v) => { map.brief = v.slice(0, 400); });
  on('f-preset', 'change', (v) => { map.preset = v; $('f-preset-d').textContent = PRESETS[v].desc; $('f-seed').disabled = !PRESETS[v].seeded; rebuildWorld(); });
  $('f-seed').onclick = () => { map.seed = Math.floor(Math.random() * 1e6); $('f-seed-v').textContent = map.seed; rebuildWorld(); markChanged(false); };
  on('f-weather', 'change', (v) => { map.weather = v; applyWeather(); });
  on('f-tickets', 'input', (v) => { map.tickets = +v; });
  on('f-allies', 'input', (v) => { map.allies = +v; });
  on('f-enemies', 'input', (v) => { map.enemies = +v; });
  on('f-skill', 'input', (v) => { map.skill = +v / 100; });
  on('f-trees', 'change', (v) => { map.trees = +v; rebuildWorld(); });
  on('f-rocks', 'change', (v) => { map.rocks = +v; rebuildWorld(); });
  on('f-snow', 'input', (v) => { map.snowLine = +v; terrainGroup.userData.uSnow.value = map.snowLine; dirty = true; });
  $('f-snow').addEventListener('change', () => rebuildWorld());
}

// ------------------------------------------------------------------ menu sheet
$('b-menu').onclick = openMenu;
function openMenu() {
  const maps = listMaps();
  openSheet('Maps', `
    <div class="big">
      <button id="m-new">NEW MAP<small>start from a terrain preset</small></button>
      <button id="m-game">BACK TO GAME<small>your map is saved</small></button>
      <button id="m-export">EXPORT FILE<small>save or AirDrop a .json</small></button>
      <button id="m-import">IMPORT FILE<small>open a map file</small></button>
      <button id="m-code">COPY MAP CODE<small>paste it in a message</small></button>
      <button id="m-paste">PASTE MAP CODE<small>from a friend</small></button>
    </div>
    <h2 style="margin-top:12px">Your maps</h2>
    <div class="list">${maps.map((m) => `
      <div class="item"><b>${esc(m.name)}${m.id === map.id ? ' (open)' : ''}</b><small>${m.sectors || 0} sectors · ${new Date(m.updated).toLocaleDateString()}</small>
        <button class="sm" data-open="${m.id}">OPEN</button><button class="sm danger" data-del="${m.id}">DELETE</button></div>`).join('') || '<span class="hint">No saved maps yet.</span>'}
    </div>`);
  $('m-game').onclick = () => { save(); location.href = 'index.html'; };
  $('m-new').onclick = () => openNew();
  $('m-export').onclick = exportFile;
  $('m-import').onclick = () => $('file-in').click();
  $('m-code').onclick = copyCode;
  $('m-paste').onclick = pasteCode;
  for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => { save(); location.href = `editor.html?id=${b.dataset.open}`; };
  for (const b of document.querySelectorAll('[data-del]')) b.onclick = () => {
    const id = b.dataset.del;
    const m = maps.find((q) => q.id === id);
    if (!confirm(`Delete "${m ? m.name : 'this map'}"? This can't be undone.`)) return;
    deleteMap(id);
    if (id === map.id) { location.href = 'editor.html?new=1'; return; }
    openMenu();
  };
}
function openNew() {
  openSheet('New map', `
    <div class="list">${PRESET_ORDER.map((k) => `<div class="item"><b>${PRESETS[k].name}</b><small>${esc(PRESETS[k].desc)}</small><button class="sm" data-preset="${k}">CREATE</button></div>`).join('')}</div>
    <p class="hint">New maps start with a small playable two-sector layout you can move, delete or build on.</p>`);
  for (const b of document.querySelectorAll('[data-preset]')) b.onclick = () => {
    save();
    const m = newMap({ preset: b.dataset.preset });
    map = m;
    try { saveMap(m); localStorage.setItem(LAST_KEY, m.id); } catch { /* ignore */ }
    location.href = `editor.html?id=${m.id}`;
  };
}

// ------------------------------------------------------------------ sharing
function fileName() { return `${(map.name || 'map').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'map'}.spiresmap.json`; }
async function exportFile() {
  save();
  const blob = new Blob([JSON.stringify(map)], { type: 'application/json' });
  const file = new File([blob], fileName(), { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: map.name }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName();
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  toast('Map file saved.', 1.5);
}
async function copyCode() {
  save();
  const code = await mapToCode(map);
  let ok = false;
  try { await navigator.clipboard.writeText(code); ok = true; } catch { /* show it instead */ }
  openSheet('Map code', `<p class="hint">${ok ? 'Copied! ' : ''}Send this to a friend. They open the editor, tap ☰ → PASTE MAP CODE. (${(code.length / 1024).toFixed(1)} KB)</p>
    <textarea class="code" readonly>${esc(code)}</textarea>`);
  const ta = document.querySelector('textarea.code');
  ta.focus(); ta.select();
}
function pasteCode() {
  openSheet('Paste a map code', `<textarea class="code" id="code-in" placeholder="SPM1:…"></textarea>
    <div class="buttons"><button id="code-go">OPEN MAP</button></div>`);
  $('code-go').onclick = async () => {
    try { await importMap(await codeToMap($('code-in').value)); } catch (e) { toast(e.message || 'That code did not work.', 2.5); }
  };
}
$('file-in').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try { await importMap(await codeToMap(await f.text())); } catch (err) { toast(`Could not open that file: ${err.message}`, 3); }
});
async function importMap(m) {
  m = normalizeMap(m);
  if (listMaps().some((q) => q.id === m.id)) m.id = makeId();   // never overwrite one of yours
  save();
  saveMap(m);
  localStorage.setItem(LAST_KEY, m.id);
  location.href = `editor.html?id=${m.id}`;
}

// ------------------------------------------------------------------ sheet + toast helpers
function openSheet(title, html) {
  $('sheet-title').textContent = title;
  $('sheet-body').innerHTML = html;
  $('sheet').classList.remove('hidden');
}
$('sheet-close').onclick = () => $('sheet').classList.add('hidden');
$('sheet').addEventListener('pointerdown', (e) => { if (e.target.id === 'sheet') $('sheet').classList.add('hidden'); });
let toastT = 0;
function toast(t, secs = 1.6) {
  const el = $('toast');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), secs * 1000);
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// ------------------------------------------------------------------ loop
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (stroke) {
    const g = pickGround(stroke.cx, stroke.cy);
    if (g) {
      const rect = applyBrush(g.x, g.z, dt);
      mapHeights(map, delta, terrain.h);
      stroke.meshT -= dt;
      if (stroke.meshT <= 0) { stroke.meshT = 1 / 30; refreshTerrainMesh(terrainGroup, terrain, rect); }
      showRing(g.x, g.z, brushSize);
      positionLabels();
    }
    dirty = true;
  }
  if (dirty) {
    if (sky) sky.position.copy(camera.position);
    positionLabels();
    renderer.render(scene, camera);
    dirty = false;
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ start
$('b-name').textContent = map.name;
resize();
applyWeather();
rebuildWorld();
// Start looking at the first sector.
{
  const a = map.objects.find((o) => o.t === 'att' && o.s === 0);
  if (a) { cam.x = a.x * 0.5; cam.z = a.z * 0.5; }
}
placeCamera();
setTool('select');
renderPlacePane();
showSelection();
updateUndo();
try { localStorage.setItem(LAST_KEY, map.id); saveMap(map); } catch { /* ignore */ }
$('loading').classList.add('hidden');
requestAnimationFrame(frame);
window.__ed = { get map() { return map; }, terrain, camera, pickGround, placeAt, setTool, select, rebuildWorld, validate: () => validateMap(map), cam, placeCamera,
  get delta() { return delta; }, applyBrush: (x, z, dt) => applyBrush(x, z, dt), startStroke, endStroke, save };
