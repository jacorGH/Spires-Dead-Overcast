// Spires: Dead Overcast — Asset Lab.
// Open a model (GLB / glTF / FBX / OBJ), see it in the game's toon look, paint
// its parts, set team and glow colours, add animations from another rig, name the
// clips the way the game expects, and export one finished GLB plus its manifest
// entry (or an OBJ + MTL pair for other apps such as Blockbench).
// Everything runs in the browser; nothing is uploaded.
// Copyright (c) 2026 Jacob Cooper. All rights reserved.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { prepareModel, GAME_CLIPS } from '../assets.js';
import { OUTLINE_SHARED, toonMaterial } from '../render/toon.js';
import { makePaintState, bakeOrder, floodTris, brushTris, setSlot } from './paint.js';
import { buildOBJ, safeName } from './objexport.js';
import { bonesOf, autoMap, retargetClip } from '../retarget.js';

const $ = (id) => document.getElementById(id);
const CLASSES = ['assault', 'scout', 'engineer', 'heavy'];
const TEAM_PREVIEW = 0x2f7bf6;

// ------------------------------------------------------------------ scene
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setClearColor(0x2b313d);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x2b313d, 30, 90);
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
camera.position.set(2.6, 1.8, -3.6);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.95, 0);
controls.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xd9ebff, 0x6c7d58, 1.2));
const sun = new THREE.DirectionalLight(0xfff2dc, 2.2);
sun.position.set(3, 6, -4);
scene.add(sun);
const grid = new THREE.GridHelper(10, 20, 0x5d6878, 0x3a4250);
scene.add(grid);
// The game's forward (-Z) and a 1.85 m reference pole.
const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0.02, 0), 1.4, 0x8fe9ff, 0.3, 0.18);
scene.add(arrow);
const pole = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.85, 0.04).translate(0, 0.925, 0), new THREE.MeshBasicMaterial({ color: 0x8a93a3 }));
pole.position.set(1.1, 0, 0);
scene.add(pole);

function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  const pr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pr);
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / Math.max(1, r.height);
  camera.updateProjectionMatrix();
  OUTLINE_SHARED.uResolution.value.set(r.width * pr, r.height * pr);
  OUTLINE_SHARED.uPx.value = pr;
}
addEventListener('resize', resize);
resize();

// ------------------------------------------------------------------ state
const S = {
  root: null,          // the model as loaded (what gets exported)
  clips: [],           // AnimationClips that will be exported
  game: new Map(),     // clip -> game name ('' = none)
  name: 'model',
  skinned: false,
  classes: new Set(),
  srcKind: 'gltf',     // 'gltf' | 'fbx' | 'obj' (decides which way texture v runs)
  meshes: new Map(),   // labId -> mesh in S.root
};
let preview = null, mixer = null, playing = null;

// ------------------------------------------------------------------ loading files
async function parseFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'glb' || ext === 'gltf') {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const buf = await file.arrayBuffer();
    const g = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
    return { root: g.scene || g.scenes[0], clips: g.animations || [] };
  }
  if (ext === 'fbx') {
    const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
    const root = new FBXLoader().parse(await file.arrayBuffer(), '');
    return { root, clips: root.animations || [] };
  }
  if (ext === 'obj') {
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
    const root = new OBJLoader().parse(await file.text());
    return { root, clips: [] };
  }
  throw new Error(`Can't open .${ext} files. Use GLB, glTF, FBX or OBJ.`);
}

$('b-open').onclick = () => $('f-model').click();
$('b-anim').onclick = () => $('f-anim').click();
$('f-model').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    toast('Opening…');
    const { root, clips } = await parseFile(f);
    if (PAINT.on) setPaintMode(false);
    S.root = root;
    S.srcKind = /\.fbx$/i.test(f.name) ? 'fbx' : /\.obj$/i.test(f.name) ? 'obj' : 'gltf';
    tagMeshes(root);
    resetPaint();
    S.clips = clips.slice();
    S.game = new Map();
    for (const c of S.clips) S.game.set(c, '');
    guessGameNames();
    S.name = f.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]+/gi, '_').toLowerCase() || 'model';
    $('o-name').value = S.name;
    S.skinned = false;
    root.traverse((o) => { if (o.isSkinnedMesh) S.skinned = true; });
    $('o-kind').value = S.skinned ? 'trooper' : 'prop';
    if (!S.skinned) {
      // Props keep their own size by default.
      root.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(root);
      $('o-height').value = Math.max(0.05, +(b.max.y - b.min.y).toFixed(2));
    } else $('o-height').value = 1.85;
    for (const id of ['s-look', 's-paint', 's-mats', 's-clips', 's-simp', 's-export']) $(id).classList.remove('off');
    $('b-anim').disabled = !S.skinned;
    $('b-simp').disabled = S.skinned;
    $('simp-hint').textContent = S.skinned
      ? 'This model has a skeleton, so it can\'t be reduced here (that would break its skinning). Reduce it before rigging, for example with Meshy\'s free polygon reducer.'
      : 'Reduce triangles on still models (props, weapons). Textures can smear a little at strong settings. Do this before painting: reducing clears the paint.';
    renderAll(true);
    toast(`Opened ${f.name}`);
  } catch (err) {
    console.error(err);
    toast(`Couldn't open that file: ${err.message || err}`, 4);
  }
});

// ------------------------------------------------------------------ preview
function currentDef(raw = false) {
  return {
    kind: $('o-kind').value,
    height: +$('o-height').value || undefined,
    facing: $('o-facing').value,
    teamMaterials: ['team'],
    glowMaterials: ['glow'],
    outline: raw ? false : undefined,
  };
}

let previewMeshes = new Map();   // labId -> mesh in the preview
let previewHeight = 1.85;
function rebuildPreview(reframe = false) {
  if (preview) { scene.remove(preview); preview = null; }
  previewMeshes = new Map();
  PAINT.world.clear();
  if (mixer) { mixer.stopAllAction(); mixer = null; }
  if (!S.root) return;
  const clone = SkeletonUtils.clone(S.root);
  const toon = $('o-toon').checked;
  let prepared;
  if (toon) {
    prepared = prepareModel({ scene: clone, animations: S.clips }, currentDef());
    // Team parts in blue, like the game.
    prepared.scene.traverse((o) => { if (o.isMesh && o.material && o.material.userData && o.material.userData.team) { o.material = o.material.clone(); o.material.color.setHex(TEAM_PREVIEW); } });
  } else {
    // Original materials, just sized and turned like the game would.
    const def = currentDef(true);
    const wrap = new THREE.Group();
    wrap.add(clone);
    clone.rotation.y = def.facing === '+z' ? Math.PI : def.facing === '+x' ? Math.PI / 2 : def.facing === '-x' ? -Math.PI / 2 : 0;
    clone.updateMatrixWorld(true);
    if (def.height) {
      const b = new THREE.Box3().setFromObject(clone);
      clone.scale.multiplyScalar(def.height / Math.max(0.01, b.max.y - b.min.y));
      clone.updateMatrixWorld(true);
    }
    const b2 = new THREE.Box3().setFromObject(clone);
    clone.position.y -= b2.min.y;
    prepared = { scene: wrap };
  }
  preview = prepared.scene;
  scene.add(preview);
  preview.traverse((o) => { if (o.isMesh && !o.userData.isOutline && o.userData.labId != null) previewMeshes.set(o.userData.labId, o); });
  preview.updateMatrixWorld(true);
  const pb = new THREE.Box3().setFromObject(preview);
  previewHeight = isFinite(pb.max.y) ? Math.max(0.05, pb.max.y - pb.min.y, pb.max.x - pb.min.x, pb.max.z - pb.min.z) : 1.85;
  mixer = new THREE.AnimationMixer(clone);
  if (playing && S.clips.includes(playing) && !PAINT.on) play(playing);
  if (reframe) frame();
  pole.visible = $('o-kind').value === 'trooper';
  updateStats();
}

function frame() {
  if (!preview) return;
  const b = new THREE.Box3().setFromObject(preview);
  const h = Math.max(0.2, b.max.y - b.min.y);
  controls.target.set(0, h * 0.5, 0);
  const d = h * 2.4 + 1;
  camera.position.set(d * 0.55, h * 0.8, -d * 0.8);
  camera.near = Math.max(0.01, h / 100);
  camera.far = Math.max(100, d * 30);
  camera.updateProjectionMatrix();
  pole.visible = $('o-kind').value === 'trooper';
}

function updateStats() {
  let tris = 0, meshes = 0;
  S.root.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  const bones = bonesOf(S.root).length;
  const budget = $('o-kind').value === 'trooper' ? 8000 : 3000;
  $('stat').textContent = `${S.name}\n${Math.round(tris).toLocaleString()} triangles${tris > budget ? ` (over the ${budget.toLocaleString()} budget)` : ''}\n${meshes} meshes · ${bones} bones · ${S.clips.length} clips`;
}

function play(clip) {
  if (!mixer) return;
  mixer.stopAllAction();
  playing = clip;
  if (!clip) { $('playbar').classList.add('hidden'); return; }
  mixer.clipAction(clip).reset().play();
  $('pb-name').textContent = clip.name;
  $('playbar').classList.remove('hidden');
}
$('pb-stop').onclick = () => play(null);

$('o-toon').addEventListener('change', () => { renderAll(); });
for (const id of ['o-height', 'o-facing', 'o-kind']) $(id).addEventListener('change', () => { renderAll(true); });

// ------------------------------------------------------------------ materials
function materialsOf(root) {
  const set = new Set();
  root.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m && set.add(m)); });
  return [...set];
}
const roleOf = (m) => (/glow/i.test(m.name || '') ? 'glow' : /team/i.test(m.name || '') ? 'team' : 'normal');
function setRole(m, role) {
  const sl = m.userData && m.userData.paintSlot;
  if (sl && PAINT.slots[sl]) { PAINT.slots[sl].role = role === 'normal' ? 'toon' : role; refreshSlot(sl); return; }
  const base = (m.name || 'material').replace(/^(team|glow)[_\- ]*/i, '').replace(/[_\- ]*(team|glow)$/i, '') || 'material';
  m.name = role === 'normal' ? base : `${role}_${base}`;
}
function renderMaterials() {
  const box = $('mats');
  box.innerHTML = '';
  const mats = materialsOf(S.root);
  if (!mats.length) { box.innerHTML = '<span class="hint">No materials.</span>'; return; }
  mats.sort((a, b) => ((a.userData.paintSlot ? 1 : 0) - (b.userData.paintSlot ? 1 : 0)));
  for (const m of mats) {
    const row = document.createElement('div');
    row.className = 'item';
    const sw = document.createElement('span');
    sw.style.cssText = `width:16px;height:16px;border-radius:4px;border:2px solid #10141c;background:#${m.color ? m.color.getHexString() : 'ffffff'};flex:0 0 auto`;
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = m.name || '(unnamed)';
    row.append(sw, nm);
    for (const role of ['normal', 'team', 'glow']) {
      const b = document.createElement('button');
      b.className = `chip sm ${role} ${roleOf(m) === role ? 'on' : ''}`;
      b.textContent = role === 'normal' ? 'Toon' : role === 'team' ? 'Team' : 'Glow';
      b.onclick = () => { setRole(m, role); renderAll(); };
      row.appendChild(b);
    }
    box.appendChild(row);
  }
}

// ------------------------------------------------------------------ paint parts
// Tap or drag on the model to give its triangles a colour. Each colour becomes a
// material (team_… and glow_… names set the game roles), so the exported GLB has
// one primitive per colour.
const PAINT = {
  on: false,
  tool: 'brush',                  // brush | fill | piece
  cur: 1,                         // current slot (0 = original material)
  slots: [null],                  // slot -> { name, color, role: toon|team|glow }
  mats: new Map(),                // slot -> exported material
  conv: new Map(),                // material -> preview material
  states: new Map(),              // labId -> paint state
  world: new Map(),               // labId -> { C, N } world centres and normals for the brush
  undo: [],
};
const DEFAULT_SLOTS = [
  { name: 'armor', color: '#2f7bf6', role: 'team' },
  { name: 'trim', color: '#eef1f5', role: 'toon' },
  { name: 'suit', color: '#3b404b', role: 'toon' },
  { name: 'metal', color: '#8a94a3', role: 'toon' },
  { name: 'visor', color: '#8fe9ff', role: 'glow' },
  { name: 'accent', color: '#ff8a3d', role: 'toon' },
];
const TOOLS = [['brush', 'Brush'], ['fill', 'Fill area'], ['piece', 'Whole piece']];

function tagMeshes(root) {
  S.meshes = new Map();
  const seenGeo = new Set();
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    // Two meshes sharing one geometry can't be painted apart, so give each its own.
    if (seenGeo.has(o.geometry)) o.geometry = o.geometry.clone();
    seenGeo.add(o.geometry);
    o.userData.labId = ++n;
    S.meshes.set(n, o);
  });
}
function resetPaint(keepSlots = false) {
  PAINT.states.clear();
  PAINT.world.clear();
  PAINT.undo = [];
  if (!keepSlots) {
    PAINT.slots = [null, ...DEFAULT_SLOTS.map((x) => ({ ...x }))];
    PAINT.mats.clear();
    PAINT.cur = 1;
  }
  PAINT.conv.clear();
  renderPaintUI();
}
function stateFor(id) {
  const mesh = S.meshes.get(id);
  if (!mesh) return null;
  let st = PAINT.states.get(id);
  if (st && st.geo === mesh.geometry) return st;
  const g = mesh.geometry, pa = g.attributes.position;
  const P = new Float32Array(pa.count * 3);
  for (let i = 0; i < pa.count; i++) { P[i * 3] = pa.getX(i); P[i * 3 + 1] = pa.getY(i); P[i * 3 + 2] = pa.getZ(i); }
  const origMats = Array.isArray(mesh.material) ? mesh.material.slice() : [mesh.material];
  st = makePaintState(P, g.index ? g.index.array : null, g.groups, origMats.length);
  st.geo = g; st.mesh = mesh; st.id = id; st.origMats = origMats;
  PAINT.states.set(id, st);
  return st;
}
function slotMaterial(sl) {
  const s = PAINT.slots[sl];
  let m = PAINT.mats.get(sl);
  if (!m) { m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }); m.userData.paintSlot = sl; PAINT.mats.set(sl, m); }
  const base = safeName(s.name, `colour${sl}`).replace(/^(team|glow)_*/i, '') || `colour${sl}`;
  m.name = s.role === 'team' ? `team_${base}` : s.role === 'glow' ? `glow_${base}` : base;
  m.color.set(s.color);
  m.emissive.set(s.role === 'glow' ? s.color : '#000000');
  return m;
}
function previewMat(m) {
  if (!$('o-toon').checked) return m;
  let out = PAINT.conv.get(m);
  if (out) return out;
  if (/glow/i.test(m.name || '')) {
    const c = m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0 ? m.emissive : (m.color || new THREE.Color(0x8fe9ff));
    out = new THREE.MeshBasicMaterial({ color: c.clone(), map: m.emissiveMap || m.map || null });
  } else {
    out = toonMaterial({ color: m.color ? m.color.clone() : new THREE.Color(0xffffff), map: m.map || null, vertexColors: !!m.vertexColors });
    if (/team/i.test(m.name || '')) out.color.setHex(TEAM_PREVIEW);
  }
  PAINT.conv.set(m, out);
  return out;
}
// Write a mesh's paint into its geometry (index order + groups) and materials.
function applyPaint(st) {
  const { index, groups } = bakeOrder(st);
  const g = st.mesh.geometry;
  g.setIndex(new THREE.BufferAttribute(st.V > 65535 ? index : new Uint16Array(index), 1));
  g.clearGroups();
  const mats = [];
  for (const gr of groups) { g.addGroup(gr.start, gr.count, mats.length); mats.push(gr.slot ? slotMaterial(gr.slot) : st.origMats[gr.orig]); }
  st.mesh.material = mats;
  const pm = previewMeshes.get(st.id);
  if (pm) pm.material = mats.map(previewMat);
}
function snapshot() { return new Map([...PAINT.states].map(([id, st]) => [id, st.slot.slice()])); }
function pushUndo(snap) { PAINT.undo.push(snap); if (PAINT.undo.length > 40) PAINT.undo.shift(); renderPaintUI(); }
function undoPaint() {
  const snap = PAINT.undo.pop();
  if (!snap) return;
  for (const [id, st] of PAINT.states) {
    const old = snap.get(id);
    if (old) st.slot.set(old); else st.slot.fill(0);
    applyPaint(st);
  }
  afterPaint();
  renderPaintUI();
}
function afterPaint() { renderMaterials(); }

// World-space centres and normals of a mesh's triangles, for the brush.
function worldTris(id) {
  let w = PAINT.world.get(id);
  if (w) return w;
  const st = stateFor(id), pm = previewMeshes.get(id);
  if (!st || !pm) return null;
  const v = new THREE.Vector3();
  const W = new Float32Array(st.V * 3);
  for (let i = 0; i < st.V; i++) {
    if (pm.getVertexPosition) pm.getVertexPosition(i, v); else v.fromBufferAttribute(pm.geometry.attributes.position, i);
    v.applyMatrix4(pm.matrixWorld);
    W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z;
  }
  const C = new Float32Array(st.T * 3), N = new Float32Array(st.T * 3);
  for (let t = 0; t < st.T; t++) {
    const a = st.tri[t * 3] * 3, b = st.tri[t * 3 + 1] * 3, c = st.tri[t * 3 + 2] * 3;
    for (let k = 0; k < 3; k++) C[t * 3 + k] = (W[a + k] + W[b + k] + W[c + k]) / 3;
    const ux = W[b] - W[a], uy = W[b + 1] - W[a + 1], uz = W[b + 2] - W[a + 2];
    const vx = W[c] - W[a], vy = W[c + 1] - W[a + 1], vz = W[c + 2] - W[a + 2];
    N[t * 3] = uy * vz - uz * vy; N[t * 3 + 1] = uz * vx - ux * vz; N[t * 3 + 2] = ux * vy - uy * vx;
  }
  w = { C, N, T: st.T };
  PAINT.world.set(id, w);
  return w;
}

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function hitAt(clientX, clientY) {
  if (!previewMeshes.size) return null;
  const r = canvas.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects([...previewMeshes.values()], false);
  for (const h of hits) if (h.object.userData.labId != null && h.faceIndex != null) return h;
  return null;
}
// Paint at a screen point with the current tool. Returns how many triangles changed.
function paintTris(clientX, clientY) {
  const h = hitAt(clientX, clientY);
  if (!h) return 0;
  const id = h.object.userData.labId;
  const st = stateFor(id);
  if (!st) return 0;
  const t0 = st.order[h.faceIndex];
  let changed = 0;
  if (PAINT.tool === 'brush') {
    const r = previewHeight * (+$('o-brush').value / 100) * 0.5;
    for (const mid of previewMeshes.keys()) {
      const w = worldTris(mid);
      const s2 = stateFor(mid);
      if (!w || !s2) continue;
      const tris = brushTris(w.C, w.N, w.T, h.point.x, h.point.y, h.point.z, r, camera.position);
      if (mid === id && !tris.includes(t0)) tris.push(t0);
      const n = setSlot(s2, tris, PAINT.cur);
      if (n) { applyPaint(s2); changed += n; }
    }
  } else {
    const tris = floodTris(st, t0, PAINT.tool === 'piece' ? 180 : +$('o-edge').value);
    changed = setSlot(st, tris, PAINT.cur);
    if (changed) applyPaint(st);
  }
  return changed;
}
function paintEverything(slot) {
  const snap = snapshot();
  let n = 0;
  for (const id of S.meshes.keys()) {
    const st = stateFor(id);
    if (!st) continue;
    const c = setSlot(st, Array.from({ length: st.T }, (_, i) => i), slot);
    if (c) { applyPaint(st); n += c; }
  }
  if (n) { // the snapshot was taken before every state existed; fill the gaps with "unpainted"
    for (const [id, st] of PAINT.states) if (!snap.has(id)) snap.set(id, new Uint16Array(st.T));
    pushUndo(snap); afterPaint();
  }
}

// Pointer handling: one pointer paints; a second one cancels the stroke so the
// two-finger turn and zoom can take over.
const pointers = new Set();
let stroke = null, pending = null;
canvas.addEventListener('pointerdown', (e) => {
  pointers.add(e.pointerId);
  if (!PAINT.on) return;
  if (pointers.size > 1) { cancelStroke(); return; }
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  for (const id of previewMeshes.keys()) stateFor(id);
  stroke = { id: e.pointerId, snap: snapshot(), changed: 0 };
  stroke.changed += paintTris(e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', (e) => {
  if (!stroke || e.pointerId !== stroke.id || PAINT.tool !== 'brush') return;
  if (!pending) requestAnimationFrame(() => { if (stroke && pending) stroke.changed += paintTris(pending.x, pending.y); pending = null; });
  pending = { x: e.clientX, y: e.clientY };
});
function endPointer(e) {
  pointers.delete(e.pointerId);
  if (!stroke || e.pointerId !== stroke.id) return;
  if (stroke.changed) { pushUndo(stroke.snap); afterPaint(); }
  stroke = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('contextmenu', (e) => { if (PAINT.on) e.preventDefault(); });
function cancelStroke() {
  if (!stroke) return;
  if (stroke.changed) {
    for (const [id, st] of PAINT.states) { const old = stroke.snap.get(id); if (old) st.slot.set(old); else st.slot.fill(0); applyPaint(st); }
  }
  stroke = null; pending = null;
}

function setPaintMode(on) {
  PAINT.on = on;
  if (on) {
    play(null);
    rebuildPreview(false);   // fresh rest pose to paint on
    controls.touches.ONE = null;
    controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    controls.mouseButtons.LEFT = null;
    controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
  } else {
    cancelStroke();
    controls.touches.ONE = THREE.TOUCH.ROTATE;
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    if (S.root) renderAll();  // rebuild outlines around the new colours
  }
  renderPaintUI();
}

function renderPaintUI() {
  const on = PAINT.on;
  $('b-paint').textContent = on ? 'DONE PAINTING' : 'START PAINTING';
  $('paintbar').classList.toggle('hidden', !on);
  $('b-undo').disabled = !PAINT.undo.length;
  $('pbar-undo').disabled = !PAINT.undo.length;
  // tools
  const tb = $('tools');
  tb.innerHTML = '';
  for (const [k, label] of TOOLS) {
    const b = document.createElement('button');
    b.className = `chip ${PAINT.tool === k ? 'on' : ''}`;
    b.textContent = label;
    b.onclick = () => { PAINT.tool = k; renderPaintUI(); };
    tb.appendChild(b);
  }
  $('r-brush').style.display = PAINT.tool === 'brush' ? '' : 'none';
  $('r-edge').style.display = PAINT.tool === 'fill' ? '' : 'none';
  // swatches
  const sw = $('swatches');
  sw.innerHTML = '';
  PAINT.slots.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = `swatch ${PAINT.cur === i ? 'on' : ''} ${i === 0 ? 'erase' : ''}`;
    b.title = i === 0 ? 'Original (erase paint)' : s.name;
    if (i) b.style.background = s.color;
    if (i === 0) b.textContent = '⌫';
    else if (s.role !== 'toon') b.innerHTML = `<span class="tag">${s.role === 'team' ? 'T' : 'G'}</span>`;
    b.onclick = () => { PAINT.cur = i; renderPaintUI(); };
    sw.appendChild(b);
  });
  // editor for the current colour
  const ed = $('slot-edit');
  ed.innerHTML = '';
  const s = PAINT.slots[PAINT.cur];
  if (!s) {
    ed.innerHTML = '<span class="nm">Eraser: puts back the original material.</span>';
  } else {
    const nm = document.createElement('input');
    nm.type = 'text'; nm.value = s.name; nm.maxLength = 24;
    nm.onchange = () => { s.name = nm.value.trim() || `colour${PAINT.cur}`; refreshSlot(PAINT.cur); };
    const col = document.createElement('input');
    col.type = 'color'; col.value = s.color;
    col.oninput = () => { s.color = col.value; refreshSlot(PAINT.cur, true); };
    col.onchange = () => refreshSlot(PAINT.cur);
    ed.append(nm, col);
    for (const [role, label] of [['toon', 'Toon'], ['team', 'Team'], ['glow', 'Glow']]) {
      const b = document.createElement('button');
      b.className = `chip sm ${role === 'toon' ? '' : role} ${s.role === role ? 'on' : ''}`;
      b.textContent = label;
      b.onclick = () => { s.role = role; refreshSlot(PAINT.cur); };
      ed.appendChild(b);
    }
  }
  const cur = PAINT.slots[PAINT.cur];
  $('pbar-sw').style.background = cur ? cur.color : 'repeating-linear-gradient(45deg,#fff 0 4px,#d9d4c6 4px 8px)';
  $('pbar-t').textContent = `${TOOLS.find((x) => x[0] === PAINT.tool)[1]} · ${cur ? cur.name : 'eraser'}`;
}
// A colour's name, colour or role changed: update its material everywhere.
function refreshSlot(sl, light = false) {
  const m = PAINT.mats.get(sl);
  if (m) {
    slotMaterial(sl);
    const old = PAINT.conv.get(m);
    PAINT.conv.delete(m);
    if (old) old.dispose();
    for (const st of PAINT.states.values()) {
      const pm = previewMeshes.get(st.id);
      if (pm && Array.isArray(st.mesh.material)) pm.material = st.mesh.material.map(previewMat);
    }
  }
  if (!light) { renderPaintUI(); renderMaterials(); }
  else { $('pbar-sw').style.background = PAINT.slots[sl].color; }
}

$('b-paint').onclick = () => setPaintMode(!PAINT.on);
$('pbar-done').onclick = () => setPaintMode(false);
$('b-undo').onclick = undoPaint;
$('pbar-undo').onclick = undoPaint;
$('b-fillall').onclick = () => { if (PAINT.cur) paintEverything(PAINT.cur); else toast('Pick a colour first (the eraser is selected).'); };
$('b-clearpaint').onclick = () => paintEverything(0);
$('b-addcol').onclick = () => {
  const hue = Math.floor(Math.random() * 360);
  const c = new THREE.Color().setHSL(hue / 360, 0.6, 0.55);
  PAINT.slots.push({ name: `colour${PAINT.slots.length}`, color: `#${c.getHexString()}`, role: 'toon' });
  PAINT.cur = PAINT.slots.length - 1;
  renderPaintUI();
};
$('o-brush').addEventListener('input', (e) => { $('o-brush-v').textContent = `${e.target.value}%`; });
$('o-edge').addEventListener('input', (e) => { $('o-edge-v').textContent = `${e.target.value}°`; });
resetPaint();

// ------------------------------------------------------------------ clips
function guessGameName(name) {
  const n = name.toLowerCase();
  if (/idle|stand/.test(n)) return 'idle';
  if (/back/.test(n) && /(run|walk|jog)/.test(n)) return 'back';
  if (/strafe|(left|right).*(run|walk)|(run|walk).*(left|right)/.test(n)) return 'strafe';
  if (/sprint|run|jog/.test(n)) return 'run';
  if (/ski|slide/.test(n)) return 'ski';
  if (/jet|fly|hover/.test(n)) return 'jet';
  if (/fall|jump.*(loop|idle)|air/.test(n)) return 'fall';
  if (/land/.test(n)) return 'land';
  if (/shoot|fire|attack|aim/.test(n)) return 'fire';
  if (/throw/.test(n)) return 'throw';
  if (/interact|pick|crouch|place/.test(n)) return 'deploy';
  if (/death|die|dying|dead/.test(n)) return 'death';
  if (/victory|cheer|dance|wave/.test(n)) return 'victory';
  return '';
}
function guessGameNames() {
  const used = new Set([...S.game.values()].filter(Boolean));
  for (const c of S.clips) {
    if (S.game.get(c)) continue;
    const g = guessGameName(c.name);
    if (g && !used.has(g)) { S.game.set(c, g); used.add(g); }
  }
}
function renderClips() {
  const box = $('clips');
  box.innerHTML = '';
  if (!S.clips.length) {
    box.innerHTML = `<span class="hint">${S.skinned ? 'No animations yet. Use ADD ANIMATIONS to bring some in from another rigged file.' : 'Still models don\'t need animations.'}</span>`;
    return;
  }
  for (const c of S.clips) {
    const row = document.createElement('div');
    row.className = 'item';
    const pb = document.createElement('button');
    pb.className = 'sm';
    pb.textContent = playing === c ? '■' : '▶';
    pb.onclick = () => { play(playing === c ? null : c); renderClips(); };
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.innerHTML = `${esc(c.name)} <small>${c.duration.toFixed(1)}s</small>`;
    const sel = document.createElement('select');
    sel.innerHTML = `<option value="">—</option>${GAME_CLIPS.map((g) => `<option value="${g}">${g}</option>`).join('')}`;
    sel.value = S.game.get(c) || '';
    sel.onchange = () => {
      // One clip per game name.
      for (const [k, v] of S.game) if (v === sel.value && k !== c) S.game.set(k, '');
      S.game.set(c, sel.value);
      renderClips();
    };
    const del = document.createElement('button');
    del.className = 'sm';
    del.textContent = '✕';
    del.onclick = () => { S.clips = S.clips.filter((k) => k !== c); S.game.delete(c); if (playing === c) play(null); renderAll(); };
    row.append(pb, nm, sel, del);
    box.appendChild(row);
  }
}

// ------------------------------------------------------------------ add animations from another rig
$('f-anim').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f || !S.root) return;
  const box = $('retarget');
  try {
    toast('Reading animations…');
    const src = await parseFile(f);
    if (!src.clips.length) throw new Error('That file has no animations.');
    const pairs = autoMap(bonesOf(S.root), bonesOf(src.root));
    const total = bonesOf(S.root).length;
    if (pairs.size < 6) throw new Error(`Only ${pairs.size} bones matched by name, so these skeletons are too different to copy between.`);
    // Pick which clips to bring in (libraries can hold 100+).
    box.innerHTML = `<b>${esc(f.name)}</b>: ${src.clips.length} clips, ${pairs.size} of ${total} bones matched.
      Tick the ones you want, then import.<div class="list" id="pick"></div>
      <div class="row"><button id="pick-go" class="primary">IMPORT SELECTED</button><button id="pick-none">CLEAR</button></div>`;
    const pick = $('pick');
    const taken = new Set([...S.game.values()].filter(Boolean));
    src.clips.forEach((c, i) => {
      const g = guessGameName(c.name);
      const row = document.createElement('label');
      row.className = 'item';
      row.innerHTML = `<input type="checkbox" data-i="${i}" ${g && !taken.has(g) ? 'checked' : ''}><span class="nm">${esc(c.name)} <small>${c.duration.toFixed(1)}s${g ? ` · ${g}` : ''}</small></span>`;
      if (g) taken.add(g);
      pick.appendChild(row);
    });
    $('pick-none').onclick = () => pick.querySelectorAll('input').forEach((i) => { i.checked = false; });
    $('pick-go').onclick = async () => {
      const chosen = [...pick.querySelectorAll('input:checked')].map((i) => src.clips[+i.dataset.i]);
      if (!chosen.length) { toast('Tick at least one clip.'); return; }
      let n = 0;
      for (const c of chosen) {
        try {
          const out = retargetClip(src.root, c, S.root, { pairs });
          S.clips.push(out);
          S.game.set(out, '');
          n++;
        } catch (err) { log(`${c.name}: ${err.message}`); }
        await new Promise((r) => setTimeout(r, 0));   // keep the page responsive
      }
      guessGameNames();
      box.innerHTML = `Imported ${n} clip${n === 1 ? '' : 's'} from ${esc(f.name)}. If arms look rotated, the two characters' rest poses differ (T-pose vs A-pose).`;
      renderAll();
      toast(`Added ${n} animations`);
    };
  } catch (err) {
    console.error(err);
    box.textContent = '';
    toast(err.message || String(err), 4);
  }
});

// ------------------------------------------------------------------ simplify (still models)
$('o-simp').addEventListener('input', (e) => { $('o-simp-v').textContent = `${e.target.value}%`; });
$('b-simp').onclick = async () => {
  if (S.skinned) return;
  const keep = +$('o-simp').value / 100;
  if (keep >= 1) return;
  const { SimplifyModifier } = await import('three/addons/modifiers/SimplifyModifier.js');
  const mod = new SimplifyModifier();
  S.root.traverse((o) => {
    if (!o.isMesh) return;
    const count = o.geometry.attributes.position.count;
    const remove = Math.floor(count * (1 - keep));
    if (remove > 0) {
      o.geometry = mod.modify(o.geometry, remove);
      // The reduced mesh comes back as one piece, so keep one material for it.
      if (Array.isArray(o.material) && !o.geometry.groups.length) o.material = o.material[0];
    }
  });
  $('o-simp').value = 100; $('o-simp-v').textContent = '100%';
  resetPaint(true);
  renderAll();
  toast('Reduced');
};

// ------------------------------------------------------------------ classes
function renderClasses() {
  const box = $('classes');
  box.innerHTML = '';
  const show = $('o-kind').value === 'trooper';
  box.style.display = show ? '' : 'none';
  $('classes-hint').style.display = show ? '' : 'none';
  for (const c of CLASSES) {
    const b = document.createElement('button');
    b.className = `chip ${S.classes.has(c) ? 'on' : ''}`;
    b.textContent = c[0].toUpperCase() + c.slice(1);
    b.onclick = () => { if (S.classes.has(c)) S.classes.delete(c); else S.classes.add(c); renderClasses(); renderManifest(); };
    box.appendChild(b);
  }
}

// ------------------------------------------------------------------ export
function exportClips() {
  const seen = new Set();
  return S.clips.map((c) => {
    let name = S.game.get(c) || c.name || 'clip';
    while (seen.has(name)) name = `${name}_2`;
    seen.add(name);
    const out = c.clone();
    out.name = name;
    return out;
  });
}
function manifestEntry() {
  const name = ($('o-name').value || 'model').replace(/[^a-z0-9_-]+/gi, '_').toLowerCase();
  const e = { file: `models/${name}.glb`, kind: $('o-kind').value, height: +$('o-height').value || undefined, facing: $('o-facing').value };
  if (e.kind === 'trooper' && S.classes.size) e.classes = [...S.classes];
  return { [name]: e };
}
function renderManifest() {
  if (!S.root) return;
  const out = $('manifest-out');
  out.textContent = JSON.stringify(manifestEntry(), null, 2).replace(/^\{\n|\n\}$/g, '');
  out.style.display = 'block';
}
$('o-name').addEventListener('input', renderManifest);
$('b-manifest').onclick = async () => {
  renderManifest();
  try { await navigator.clipboard.writeText($('manifest-out').textContent); toast('Copied. Paste it inside "models" in assets/manifest.json'); }
  catch { toast('Select the text below and copy it.'); }
};
$('b-export').onclick = async () => {
  if (!S.root) return;
  try {
    play(null);
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const glb = await new Promise((res, rej) => new GLTFExporter().parse(S.root, res, rej, { binary: true, animations: exportClips(), onlyVisible: false }));
    const name = ($('o-name').value || 'model').replace(/[^a-z0-9_-]+/gi, '_').toLowerCase();
    const file = new File([glb], `${name}.glb`, { type: 'model/gltf-binary' });
    renderManifest();
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: `${name}.glb` }); return; }
    } catch (err) { if (err && err.name === 'AbortError') return; }
    download(file);
    toast(`Saved ${name}.glb (${(glb.byteLength / 1024).toFixed(0)} KB)`);
  } catch (err) {
    console.error(err);
    toast(`Export failed: ${err.message || err}`, 4);
  }
};

function download(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
}

// ------------------------------------------------------------------ export OBJ + MTL
// For other apps (Blockbench, Wax, printers). Uses the model's own size and
// facing, not the game's. Each colour run becomes its own object.
const srgb = (c) => { const h = c ? c.getHexString() : 'cccccc'; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
async function texturePNG(tex) {
  const img = tex && tex.image;
  const w = img && (img.naturalWidth || img.width), h = img && (img.naturalHeight || img.height);
  if (!w || !h) return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0);
  return await new Promise((res) => c.toBlob(res, 'image/png'));
}
function objParts() {
  S.root.updateMatrixWorld(true);
  const parts = [], mats = [], matName = new Map();
  const nameFor = (m) => {
    if (matName.has(m)) return matName.get(m);
    let n = safeName(m.name || `material_${mats.length + 1}`), k = 2;
    while (mats.some((x) => x.name === n)) n = `${safeName(m.name || 'material')}_${k++}`;
    matName.set(m, n);
    mats.push({ name: n, m });
    return n;
  };
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  S.root.traverse((o) => {
    if (!o.isMesh || o.userData.isOutline || !o.geometry.attributes.position) return;
    const g = o.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, V = pa.count;
    const P = new Float32Array(V * 3);
    for (let i = 0; i < V; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
    let N = null, UV = null;
    if (na) {
      nm.getNormalMatrix(o.matrixWorld);
      N = new Float32Array(V * 3);
      for (let i = 0; i < V; i++) { v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z; }
    }
    if (ua) { UV = new Float32Array(V * 2); for (let i = 0; i < V; i++) { UV[i * 2] = ua.getX(i); UV[i * 2 + 1] = ua.getY(i); } }
    const idx = g.index ? g.index.array : Uint32Array.from({ length: V }, (_, i) => i);
    const matsOf = Array.isArray(o.material) ? o.material : [o.material];
    const groups = g.groups.length ? g.groups : [{ start: 0, count: idx.length, materialIndex: 0 }];
    // A mirrored transform flips the winding; put it back so faces point out.
    const flip = o.matrixWorld.determinant() < 0;
    for (const gr of groups) {
      const m = matsOf[gr.materialIndex] || matsOf[0];
      if (!m) continue;
      const tris = idx.slice(gr.start, Math.min(idx.length, gr.start + gr.count));
      if (flip) for (let i = 0; i + 2 < tris.length; i += 3) { const t = tris[i + 1]; tris[i + 1] = tris[i + 2]; tris[i + 2] = t; }
      const mn = nameFor(m);
      parts.push({ name: `${safeName(o.name, 'mesh')}_${mn}`, mat: mn, P, N, UV, tris });
    }
  });
  return { parts, mats };
}
$('b-obj').onclick = async () => {
  if (!S.root) return;
  try {
    if (PAINT.on) setPaintMode(false);
    play(null);
    toast('Writing OBJ…');
    const name = ($('o-name').value || 'model').replace(/[^a-z0-9_-]+/gi, '_').toLowerCase();
    const { parts, mats } = objParts();
    const files = [];
    const texName = new Map();
    const mtlMats = [];
    for (const { name: n, m } of mats) {
      const glow = /glow/i.test(m.name || '');
      const e = { name: n, kd: srgb(m.color), d: m.transparent ? (m.opacity ?? 1) : 1 };
      if (glow) e.ke = m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0 ? srgb(m.emissive) : e.kd;
      if (m.map) {
        if (!texName.has(m.map)) {
          const blob = await texturePNG(m.map).catch(() => null);
          const fn = blob ? `${name}_${n}.png` : null;
          texName.set(m.map, fn);
          if (blob) files.push(new File([blob], fn, { type: 'image/png' }));
        }
        if (texName.get(m.map)) e.map = texName.get(m.map);
      }
      mtlMats.push(e);
    }
    const { obj, mtl } = buildOBJ({
      mtlFile: `${name}.mtl`, parts, mats: mtlMats, flipV: S.srcKind === 'gltf',
      header: `${name} — exported from the Spires: Dead Overcast Asset Lab`,
    });
    files.unshift(new File([obj], `${name}.obj`, { type: 'text/plain' }), new File([mtl], `${name}.mtl`, { type: 'text/plain' }));
    try {
      if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files, title: `${name}.obj` }); return; }
    } catch (err) { if (err && err.name === 'AbortError') return; }
    // No share sheet: one zip with everything in it.
    const { zipSync } = await import('three/addons/libs/fflate.module.js');
    const entries = {};
    for (const fl of files) entries[fl.name] = new Uint8Array(await fl.arrayBuffer());
    download(new File([zipSync(entries)], `${name}_obj.zip`, { type: 'application/zip' }));
    toast(`Saved ${name}_obj.zip (${files.map((x) => x.name).join(', ')})`, 3);
  } catch (err) {
    console.error(err);
    toast(`OBJ export failed: ${err.message || err}`, 4);
  }
};

// ------------------------------------------------------------------ helpers
function renderAll(reframe = false) {
  if (!S.root) return;
  rebuildPreview(reframe);
  renderMaterials();
  renderClips();
  renderClasses();
  renderManifest();
}
let toastT = 0;
function toast(t, secs = 2) {
  const el = $('toast');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), secs * 1000);
}
function log(t) { $('log').textContent += `${t}\n`; }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(0.05, clock.getDelta());
  if (mixer) mixer.update(dt);
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
loop();
window.__lab = { S, PAINT, rebuildPreview, retargetClip, autoMap, objParts, paintTris, setPaintMode };
