// Spires: Dead Overcast — Asset Lab.
// Open a model (GLB / glTF / FBX / OBJ), see it in the game's toon look, set its
// team and glow colours, add animations from another rig, name the clips the way
// the game expects, and export one finished GLB plus its manifest entry.
// Everything runs in the browser; nothing is uploaded.
// Copyright (c) 2026 Jacob Cooper. All rights reserved.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { prepareModel, GAME_CLIPS } from '../assets.js';
import { OUTLINE_SHARED } from '../render/toon.js';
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
    S.root = root;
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
    for (const id of ['s-look', 's-mats', 's-clips', 's-simp', 's-export']) $(id).classList.remove('off');
    $('b-anim').disabled = !S.skinned;
    $('b-simp').disabled = S.skinned;
    $('simp-hint').textContent = S.skinned
      ? 'This model has a skeleton, so it can\'t be reduced here (that would break its skinning). Reduce it before rigging, for example with Meshy\'s free polygon reducer.'
      : 'Reduce triangles on still models (props, weapons). Textures can smear a little at strong settings.';
    renderAll();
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

function rebuildPreview() {
  if (preview) { scene.remove(preview); preview = null; }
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
  mixer = new THREE.AnimationMixer(clone);
  if (playing && S.clips.includes(playing)) play(playing);
  frame();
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

for (const id of ['o-toon', 'o-height', 'o-facing', 'o-kind']) $(id).addEventListener('change', () => { renderAll(); });

// ------------------------------------------------------------------ materials
function materialsOf(root) {
  const set = new Set();
  root.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m && set.add(m)); });
  return [...set];
}
const roleOf = (m) => (/glow/i.test(m.name || '') ? 'glow' : /team/i.test(m.name || '') ? 'team' : 'normal');
function setRole(m, role) {
  const base = (m.name || 'material').replace(/^(team|glow)[_\- ]*/i, '').replace(/[_\- ]*(team|glow)$/i, '') || 'material';
  m.name = role === 'normal' ? base : `${role}_${base}`;
}
function renderMaterials() {
  const box = $('mats');
  box.innerHTML = '';
  const mats = materialsOf(S.root);
  if (!mats.length) { box.innerHTML = '<span class="hint">No materials.</span>'; return; }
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
    if (remove > 0) o.geometry = mod.modify(o.geometry, remove);
  });
  $('o-simp').value = 100; $('o-simp-v').textContent = '100%';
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
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = `${name}.glb`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
    toast(`Saved ${name}.glb (${(glb.byteLength / 1024).toFixed(0)} KB)`);
  } catch (err) {
    console.error(err);
    toast(`Export failed: ${err.message || err}`, 4);
  }
};

// ------------------------------------------------------------------ helpers
function renderAll() {
  if (!S.root) return;
  rebuildPreview();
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
window.__lab = { S, rebuildPreview, retargetClip, autoMap };
