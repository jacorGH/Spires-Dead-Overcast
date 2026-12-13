// Spires: Dead Overcast — Tribes-style ski & jet game.
// Copyright (c) 2026 Jacob Cooper. All rights reserved.

import * as THREE from 'three';
import { CFG } from './config.js';
import { Terrain } from './terrain.js';
import { buildWorld } from './world.js';
import { Player } from './physics.js';
import { FlagRun, fmtTime } from './game.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Sound } from './audio.js';
import { OUTLINE_SHARED } from './render/toon.js';
import { buildTerrainMesh } from './render/terrainMesh.js';
import { buildStructures } from './render/structures.js';
import { buildSky, buildClouds, buildFarMountains, buildRocks, buildTrees, buildEnemySpire } from './render/environment.js';
import { pickWeather, WEATHER, WEATHER_ORDER, save as saveWeather, load as loadWeather } from './weather.js';
import { buildPrecip } from './render/precip.js';
import { Flag, Ghost } from './render/actors.js';
import { loadAssets, setAssets, makeTrooperModel } from './assets.js';
import { Particles, SpeedStreaks, FX_SHARED } from './render/fx.js';
import { COLORS } from './world.js';
import { Loadout } from './loadout.js';
import { Combat } from './combat.js';
import { CombatView } from './render/combatView.js';
import { LoadoutUI } from './loadoutUI.js';
import { rushHeight, buildRushWorld } from './rushmap.js';
import { RushMatch } from './match.js';
import { MISSIONS, loadProgress, saveProgress } from './rush.js';
import { CLASSES } from './loadout.js';
import { NetHost, NetClient, inviteUrl, shareInvite, smsHref, copyText, cleanCode } from './net.js';
import { HostSync, ClientMatch } from './netsync.js';
import { loadMap, saveMap, listMaps, customMission, mapTerrain, buildCustomWorld, normalizeMap } from './mapdata.js';

// ---------------------------------------------------------------- mode
// ./            -> Flag Run sandbox
// ?mode=rush&m=2 -> Campaign mission 2 (Rush)
const params = new URLSearchParams(location.search);
// ?mode=rush&map=ID&role=defend -> a custom map from the editor
const MODE = params.get('mode') === 'rush' ? 'rush' : 'ctf';
// ?join=CODE -> a friend's invite link: this phone becomes a guest in their match.
const JOIN = MODE === 'rush' ? cleanCode(params.get('join')) : '';
const MAP_PARAM = MODE === 'rush' ? params.get('map') : null;
let bootNet = null;     // the connection used to download a host's custom map (kept for the match)
let CUSTOM = null;      // custom map data, when playing one
if (MAP_PARAM === 'host' && JOIN) ({ map: CUSTOM, net: bootNet } = await fetchHostMap(JOIN));
else if (MAP_PARAM) CUSTOM = loadMap(MAP_PARAM);
const ROLE = params.get('role') === 'defend' ? 'defend' : 'attack';
const MISSION = MODE === 'rush'
  ? (CUSTOM ? customMission(CUSTOM, ROLE) : (MISSIONS.find((m) => m.id === +params.get('m')) || MISSIONS[0]))
  : null;
const ATT = MISSION && MISSION.role === 'defend' ? 'red' : 'blue';

// Imported models from assets/manifest.json (none listed = the built-in troopers).
const ASSETS = await loadAssets({
  onProgress: (n, total) => { const m = document.querySelector('#loading span'); if (m) m.textContent = `Loading models ${n}/${total}…`; },
});
setAssets(ASSETS);

// A friend invited us to a custom map: connect first and download it, so we can
// build the same battlefield. The same connection is then used for the match.
async function fetchHostMap(code) {
  const msg = document.querySelector('#loading span');
  if (msg) msg.textContent = 'Downloading the map from your friend…';
  let got;
  const gotMap = new Promise((res) => { got = res; });
  const net = new NetClient(code, { onMsg: (m) => { if (m && m.k === 'map') got(m); } });
  try {
    await net.connect();
    net.send({ k: 'getmap' });
    const m = await Promise.race([gotMap, new Promise((_, rej) => setTimeout(() => rej(new Error('The host did not send the map.')), 15000))]);
    if (!m.map) throw new Error('The host is not playing a custom map any more.');
    const map = normalizeMap(m.map);
    // Keep a copy so they can replay it or open it in the editor later.
    try { if (!listMaps().some((q) => q.id === map.id)) saveMap(map); } catch { /* storage full: fine */ }
    return { map, net };
  } catch (e) {
    net.close();
    if (msg) msg.innerHTML = `${(e && e.message) || 'Could not reach the host.'}<br><a href="./" style="color:#ffd08a">Back to the menu</a>`;
    throw e;
  }
}

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;   // hard-edged shadows suit the toon look

const QUALITY = [2, 1.6, 1.3, 1.0];
let qLevel = QUALITY.findIndex((q) => q <= Math.min(window.devicePixelRatio || 1, 2));
if (qLevel < 0) qLevel = QUALITY.length - 1;

// Weather: ?w= in the URL, else the mission's own, else your saved pick for Flag Run.
const W = pickWeather(params, MISSION);
const CAMPAIGN = MODE === 'rush';
const STORMY = W.clouds === 'storm';
const SUN_DIR = new THREE.Vector3(...W.sunDir).normalize();
const PAL = {
  skyTop: new THREE.Color(W.sky.top), horizon: new THREE.Color(W.sky.horizon),
  ground: new THREE.Color(W.sky.ground), sun: W.sky.sun, sunDir: SUN_DIR,
};
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(PAL.horizon.clone(), W.fog[0], W.fog[1]);
scene.background = PAL.horizon.clone();

const camera = new THREE.PerspectiveCamera(CFG.camera.fov, 1, 0.15, 6000);
camera.rotation.order = 'YXZ';

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const pr = QUALITY[qLevel];
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  OUTLINE_SHARED.uResolution.value.set(w * pr, h * pr);
  OUTLINE_SHARED.uPx.value = pr;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));
resize();

// ---------------------------------------------------------------- lights
const HEMI_I = W.hemi[2], SUN_I = W.sun[1];
const hemi = new THREE.HemisphereLight(W.hemi[0], W.hemi[1], HEMI_I);
scene.add(hemi);
const sun = new THREE.DirectionalLight(W.sun[0], SUN_I);
sun.castShadow = true;
const SH = 110;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 1000 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.45;
scene.add(sun, sun.target);

// ---------------------------------------------------------------- world
const terrain = CUSTOM ? mapTerrain(CUSTOM) : MODE === 'rush' ? new Terrain(rushHeight) : new Terrain();
const world = CUSTOM ? buildCustomWorld(terrain, CUSTOM, ATT, ATT === 'blue' ? 'red' : 'blue')
  : MODE === 'rush' ? buildRushWorld(terrain, ATT, ATT === 'blue' ? 'red' : 'blue') : buildWorld(terrain);
const flagsOn = !!world.flags;
if (MODE === 'rush') document.body.classList.add('rush');

const sky = buildSky(PAL);
scene.add(sky);
scene.add(buildFarMountains());
const clouds = buildClouds(STORMY);
scene.add(clouds);
// The enemy Spire looms past the defenders' last line.
const enemySpire = !CAMPAIGN ? null : CUSTOM ? (() => {
  const a = world.sectors[0].att, d = world.sectors[world.sectors.length - 1].def;
  const dx = d.x - a.x, dz = d.z - a.z, L = Math.hypot(dx, dz) || 1;
  return buildEnemySpire(d.x + (dx / L) * 650, d.z + (dz / L) * 650);
})() : buildEnemySpire(40, -1250);
const precip = W.precip ? buildPrecip(W.precip, W.precipRate) : null;
if (precip) scene.add(precip);
if (enemySpire) scene.add(enemySpire);
let flash = 0;   // lightning / strike flash
// Flag Run: snowy highlands like the key art. Campaign: snow only up high.
const SNOW_LINE = (CUSTOM ? CUSTOM.snowLine || 120 : CAMPAIGN ? 120 : 58) - W.snowDrop;
scene.add(buildTerrainMesh(terrain, { snowLine: SNOW_LINE }));
scene.add(buildStructures(world));
scene.add(buildRocks(world.rocks));
scene.add(buildTrees(world.trees));

const blueFlag = new Flag(COLORS.blue);
const redFlag = new Flag(COLORS.red);
const flagHome = flagsOn ? {
  blue: new THREE.Vector3(world.flags.blue.x, world.flags.blue.y + 1.1, world.flags.blue.z),
  red: new THREE.Vector3(world.flags.red.x, world.flags.red.y + 1.1, world.flags.red.z),
} : null;
if (flagsOn) {
  blueFlag.group.position.copy(flagHome.blue);
  redFlag.group.position.copy(flagHome.red);
  scene.add(blueFlag.group, redFlag.group);
}

const model = makeTrooperModel(COLORS.blue);
scene.add(model.group);
const ghost = new Ghost();
scene.add(ghost.group);

const jetFx = new Particles(700, true);
const dustFx = new Particles(520, false);
scene.add(jetFx.points, dustFx.points);
const streaks = new SpeedStreaks();
scene.add(streaks.lines);

// ---------------------------------------------------------------- game state
const player = new Player();
const game = new FlagRun(world);
const input = new Input(canvas);
const hud = new Hud(terrain, world, { snowLine: SNOW_LINE });
const sound = new Sound();
const lo = new Loadout();
const combat = new Combat(world, terrain);
scene.add(camera); // the first-person weapon hangs off the camera
const me = combat.addActor({ team: 'blue', p: player, lo, human: true, name: 'You' });
const view = new CombatView(scene, camera, combat, { jet: jetFx, dust: dustFx });
const loUI = new LoadoutUI();
const callSign = () => (input.settings.name || '').trim() || `Trooper-${Math.floor(Math.random() * 900 + 100)}`;
let netClient = null, hostSync = null;
const match = MODE !== 'rush' ? null
  : JOIN ? new ClientMatch({
    world, terrain, combat, mission: MISSION, me, net: { send: (m) => netClient && netClient.send(m) }, name: callSign(),
    onRoster: () => { syncModels(); renderPlayers(); }, onStatus: (k, m) => netStatus(k, m),
  })
  : new RushMatch(world, terrain, combat, MISSION, me);
// One model per trooper that isn't you (bots, and friends in multiplayer).
function syncModels() {
  for (const a of combat.actors) if (a !== me && !view.actorModels.has(a)) view.addActorModel(a);
}
if (match) syncModels();
if (JOIN) { const s = match.mode.spawnFor(me.team); player.spawn(s, s.yaw); }
combat.overcast = W.strikes;
combat.visMul = W.vis;
combat.wind = W.wind;
let resultsShown = false;
let shake = 0;

let thirdPerson = false;
let running = false;
let started = false;
let camY = null;

function respawn() {
  if (match) {
    if (!match.humanCanRespawn()) return false;
    match.respawnHuman();
  } else {
    lo.applyTo(player);
    player.spawn(world.spawn, world.spawn.yaw);
    game.reset();
    combat.resetHuman();
  }
  camY = null;
  return true;
}
respawn();

// ---------------------------------------------------------------- menu
const menu = document.getElementById('menu');
const menuTitle = document.getElementById('menu-title');
const goBtn = document.getElementById('go');
const sensEl = document.getElementById('sens');
const sensVal = document.getElementById('sens-val');
const invEl = document.getElementById('invert');
sensEl.value = input.settings.sens;
sensVal.textContent = (+input.settings.sens).toFixed(2);
invEl.checked = !!input.settings.invertY;
sensEl.addEventListener('input', () => {
  input.settings.sens = +sensEl.value;
  sensVal.textContent = (+sensEl.value).toFixed(2);
  input.saveSettings();
});
invEl.addEventListener('change', () => { input.settings.invertY = invEl.checked; input.saveSettings(); });
const defEl = document.getElementById('defenses');
defEl.checked = input.settings.defenses !== false;
combat.enabled = MISSION ? true : defEl.checked;   // campaign defences are always on
defEl.addEventListener('change', () => {
  combat.enabled = defEl.checked;
  input.settings.defenses = defEl.checked;
  input.saveSettings();
  combat.proj = combat.proj.filter((p) => p.owner === me);
});
document.getElementById('clear-best').addEventListener('click', () => {
  game.clearBest();
  document.getElementById('clear-best').textContent = 'Cleared';
});
document.getElementById('restart').addEventListener('click', () => { respawn(); resume(); });

function resume() {
  sound.init();
  sound.resume();
  menu.classList.add('hidden');
  running = true;
  if (!started) {
    started = true;
    if (match) {
      const att = me.team === match.mode.attTeam;
      hud.banner(`${att ? 'ATTACK' : 'DEFEND'} &middot; ${MISSION.name.toUpperCase()}<br><small>${att ? 'arm the objectives, then protect the charge' : 'guard the objectives, disarm any charge'}</small>`, 4);
    } else {
      hud.banner('SKI DOWNHILL &middot; JET OFF THE CRESTS<br><small>grab the red flag, bring it home &middot; knock out their generators</small>', 3.5);
    }
  }
  input.requestLock();
}
function pause() {
  running = false;
  input.releaseAll();
  sound.suspend();
  menuTitle.textContent = MISSION ? `PAUSED · ${MISSION.name.toUpperCase()}` : 'PAUSED · FLAG RUN';
  goBtn.textContent = 'RESUME';
  document.getElementById('restart').style.display = '';
  menu.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}
goBtn.addEventListener('click', resume);

// Campaign / mode picker.
(function buildModeMenu() {
  const pr = loadProgress();
  const box = document.getElementById('missions');
  for (const m of MISSIONS) {
    const locked = m.id > pr.unlocked;
    const done = pr.results[m.id] && pr.results[m.id].won;
    const b = document.createElement('button');
    b.className = `mission ${locked ? 'locked' : ''} ${MISSION && MISSION.id === m.id ? 'current' : ''}`;
    b.innerHTML = `<i>${m.id}</i><b>${m.name}</b><small>${m.role === 'attack' ? 'ATTACK' : 'DEFEND'}${done ? ' · ✓' : ''}${locked ? ' · locked' : ''}</small>`;
    b.disabled = locked;
    b.addEventListener('click', () => { location.search = `?mode=rush&m=${m.id}`; });
    box.appendChild(b);
  }
  // Weather picker: Flag Run remembers your pick; a mission uses its own unless you override it.
  const wBox = document.getElementById('weather-chips');
  const wDesc = document.getElementById('weather-desc');
  wDesc.textContent = `${W.name}: ${W.desc}`;
  const chosen = params.get('w') || (MISSION && MISSION.weather) || loadWeather() || 'clear';
  for (const id of [...WEATHER_ORDER, 'random']) {
    const b = document.createElement('button');
    b.className = `wchip ${chosen === id ? 'on' : ''}`;
    b.textContent = id === 'random' ? 'Random' : WEATHER[id].name;
    b.addEventListener('click', () => {
      const q = new URLSearchParams(location.search);
      if (!CAMPAIGN) saveWeather(id);
      q.set('w', id);
      location.search = q.toString();
    });
    wBox.appendChild(b);
  }
  const ctf = document.getElementById('to-ctf');
  ctf.textContent = MODE === 'ctf' ? 'Flag Run (playing)' : 'Flag Run sandbox';
  ctf.addEventListener('click', () => { if (MODE !== 'ctf') location.search = ''; });
  // Custom maps from the editor: play either side, or edit.
  const cm = document.getElementById('custom-maps');
  for (const m of listMaps()) {
    const row = document.createElement('div');
    row.className = `cmap ${CUSTOM && CUSTOM.id === m.id ? 'current' : ''}`;
    const name = document.createElement('b');
    name.textContent = m.name;
    row.appendChild(name);
    const small = document.createElement('small');
    small.textContent = `${m.sectors || 0} sector${m.sectors === 1 ? '' : 's'}`;
    row.appendChild(small);
    for (const [label, role] of [['ATTACK', 'attack'], ['DEFEND', 'defend']]) {
      const b = document.createElement('button');
      b.textContent = label;
      b.className = role === 'attack' ? 'att' : 'def';
      b.disabled = !m.sectors;
      b.addEventListener('click', () => { location.search = `?mode=rush&map=${encodeURIComponent(m.id)}&role=${role}`; });
      row.appendChild(b);
    }
    const e = document.createElement('button');
    e.textContent = 'EDIT';
    e.className = 'ghost';
    e.addEventListener('click', () => { location.href = `editor.html?id=${encodeURIComponent(m.id)}`; });
    row.appendChild(e);
    cm.appendChild(row);
  }
  if (!cm.children.length) cm.innerHTML = '<small class="cm-empty">No custom maps yet. Open the editor to build one.</small>';
  document.getElementById('to-editor').addEventListener('click', () => { location.href = 'editor.html'; });

  if (CUSTOM) {
    menuTitle.textContent = `CUSTOM: ${MISSION.name.toUpperCase()}`;
    document.querySelector('.panel .tag').textContent = `${MISSION.role === 'attack' ? 'ATTACK' : 'DEFEND'} · rush · ${world.sectors.length} sectors · ${MISSION.tickets} tickets · ${MISSION.allies} allies vs ${MISSION.enemies}`;
    document.getElementById('brief').textContent = MISSION.brief;
    document.getElementById('defenses-row').style.display = 'none';
    document.getElementById('clear-best').style.display = 'none';
  } else if (MISSION) {
    menuTitle.textContent = `MISSION ${MISSION.id}: ${MISSION.name.toUpperCase()}`;
    document.querySelector('.panel .tag').textContent = `${MISSION.role === 'attack' ? 'ATTACK' : 'DEFEND'} · rush · ${MISSION.tickets} tickets · ${MISSION.allies} allies vs ${MISSION.enemies}`;
    document.getElementById('brief').textContent = MISSION.brief;
    document.getElementById('defenses-row').style.display = 'none';
    document.getElementById('clear-best').style.display = 'none';
  }
})();
document.addEventListener('visibilitychange', () => { if (document.hidden && running) pause(); });
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && running && !loUI.isOpen && matchMedia('(pointer: fine)').matches && !input.usingPad) pause();
});

// ---------------------------------------------------------------- camera
let fov = CFG.camera.fov;
let landDip = 0;
let bobPhase = 0;
let roll = 0;
const tmpV = new THREE.Vector3();
const tmpN = { x: 0, y: 1, z: 0 };

function updateCamera(dt) {
  const p = player.pos;
  const eyeY = p.y + CFG.player.eye;
  if (camY === null) camY = eyeY;
  camY += (eyeY - camY) * Math.min(1, dt * 30);
  if (Math.abs(eyeY - camY) > 0.5) camY = eyeY - Math.sign(eyeY - camY) * 0.5;

  const sp = player.speed;
  let bob = 0;
  if (player.grounded) {
    if (player.skiing && sp > 4) {
      bobPhase += dt * 2.4 * Math.PI * 2;
      bob = Math.sin(bobPhase) * 0.055 * Math.min(sp / 25, 1);
    } else if (player.hSpeed > 2) {
      bobPhase += dt * player.hSpeed * 0.75;
      bob = Math.abs(Math.sin(bobPhase)) * 0.07 - 0.035;
    }
  }
  landDip = Math.max(0, landDip - dt * 3);

  // Lean the horizon a touch when carving.
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  const side = player.vel.x * rx + player.vel.z * rz;
  const targetRoll = player.grounded && player.skiing ? -Math.max(-1, Math.min(1, side / 30)) * 0.05 : 0;
  roll += (targetRoll - roll) * Math.min(1, dt * 6);

  const targetFov = CFG.camera.fov + CFG.camera.fovBoost * THREE.MathUtils.smoothstep(sp, 12, 85);
  fov += (targetFov - fov) * Math.min(1, dt * 4);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }

  camera.rotation.set(player.pitch, player.yaw, roll);
  if (!thirdPerson) {
    camera.position.set(p.x, camY + bob - landDip, p.z);
  } else {
    const cp = Math.cos(player.pitch);
    const fx = -Math.sin(player.yaw) * cp, fy = Math.sin(player.pitch), fz = -Math.cos(player.yaw) * cp;
    const d = CFG.camera.thirdPersonDist;
    let x = p.x - fx * d, y = camY + 0.6 - fy * d - landDip, z = p.z - fz * d;
    const g = terrain.sample(x, z, tmpN) + 0.7;
    if (y < g) y = g;
    camera.position.set(x, y, z);
  }
  // Explosion / hit shake.
  if (shake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    camera.position.z += (Math.random() - 0.5) * shake;
    shake *= Math.pow(0.004, dt);
  }
  camera.updateMatrixWorld();
  // Keep the camera out of hillsides in first person too.
  const gh = terrain.height(camera.position.x, camera.position.z) + 0.35;
  if (camera.position.y < gh) { camera.position.y = gh; camera.updateMatrixWorld(); }
}

// ---------------------------------------------------------------- shooting
const _abDir = new THREE.Vector3();
let hookHintT = 0;
const _aim = new THREE.Vector3(), _org = new THREE.Vector3(), _dir = new THREE.Vector3();
function fireWeapon(charge = 1) {
  const cp = Math.cos(player.pitch);
  const fx = -Math.sin(player.yaw) * cp, fy = Math.sin(player.pitch), fz = -Math.cos(player.yaw) * cp;
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  // Where is the crosshair pointing? March the terrain to find out.
  const c = camera.position;
  let dist = 400;
  for (let d = 4; d < 400; d += 4) {
    if (c.y + fy * d < terrain.height(c.x + fx * d, c.z + fz * d)) { dist = d; break; }
  }
  // An enemy sitting on the crosshair is a closer aim point (glaive / gravity cannon use it).
  for (const a of combat.actors) {
    if (a.dead || a.team === me.team) continue;
    const ex = a.p.pos.x - c.x, ey = a.p.pos.y + 0.9 - c.y, ez = a.p.pos.z - c.z;
    const along = ex * fx + ey * fy + ez * fz;
    if (along < 3 || along > dist) continue;
    const off = Math.hypot(ex - fx * along, ey - fy * along, ez - fz * along);
    if (off < 2.5 + along * 0.02) dist = along;
  }
  _aim.set(c.x + fx * dist, c.y + fy * dist, c.z + fz * dist);
  if (!thirdPerson) _org.set(c.x + rx * 0.22 + fx * 0.5, c.y - 0.16 + fy * 0.5, c.z + rz * 0.22 + fz * 0.5);
  else _org.set(player.pos.x + rx * 0.35 + fx * 0.6, player.pos.y + 1.5 + fy * 0.6, player.pos.z + rz * 0.35 + fz * 0.6);
  _dir.subVectors(_aim, _org).normalize();
  const id = lo.weapon.id;
  const opts = { charge, aimDist: _aim.distanceTo(_org) };
  if (match && match.isClient ? match.fire(me, _org, _dir, opts) : combat.tryFire(me, _org, _dir, opts)) {
    view.kick(id);
    const col = view.C[id];
    for (let i = 0; i < 4; i++) {
      jetFx.spawn(_org.x + _dir.x * 0.3, _org.y + _dir.y * 0.3, _org.z + _dir.z * 0.3,
        _dir.x * 6 + (Math.random() - 0.5) * 3, _dir.y * 6 + (Math.random() - 0.5) * 3, _dir.z * 6 + (Math.random() - 0.5) * 3,
        0.08, id === 'shard' ? 0.12 : 0.25, 0.05, col, 1, 0, 0);
    }
  }
}

function distTo(e) { return Math.hypot(e.x - player.pos.x, e.y - player.pos.y, e.z - player.pos.z); }

function handleCombatEvent(e) {
  if (e.to && e.to !== 'host') return;   // meant for a friend's phone
  view.handle(e);
  switch (e.type) {
    case 'fire':
      if (e.human) { sound.sfx(`fire_${e.weapon}`); if (model.oneShot) model.oneShot('fire'); }
      else { const d = distTo(e); if (d < 150) sound.sfx('enemy_fire', 0.6 * (1 - d / 150)); }
      break;
    case 'enemyFire': { const d = distTo(e); if (d < 220) sound.sfx('enemy_fire', 1 - d / 220); break; }
    case 'explode': {
      const d = distTo(e);
      if (e.r > 0) sound.boom(d, e.r >= 12);
      shake = Math.max(shake, Math.max(0, 1 - d / (e.r * 4 + 12)) * (0.12 + e.r * 0.03));
      break;
    }
    case 'hit': hud.hitmark(false); sound.sfx('hit'); hud.target(e.kind === 'actor' ? e.name.toUpperCase() : e.kind, e.frac); break;
    case 'kill': {
      hud.hitmark(true);
      hud.target(e.kind === 'actor' ? e.name.toUpperCase() : e.kind, 0);
      sound.sfx(e.midair ? 'midair' : 'kill');
      const names = { drone: 'SENTRY DRONE', turret: 'TURRET', gen: 'GENERATOR', objective: 'OBJECTIVE' };
      if (e.kind === 'actor') hud.feed(`<b>You</b> &rarr; ${e.name}${e.midair ? ' &middot; MIDAIR' : ''}`, e.midair ? 'gold' : 'mine');
      else hud.feed(`<b>${names[e.kind] || e.kind}</b> destroyed`, e.midair ? 'gold' : '');
      if (e.midair) hud.banner('MIDAIR!', 1.2, 'gold');
      break;
    }
    case 'actorDeath':
      if (match && !(e.attacker && e.attacker.human) && !e.actor.human) {
        const who = e.weapon === 'overcast' ? 'the Overcast' : e.attacker && e.attacker !== e.actor ? e.attacker.name : 'terrain';
        hud.feed(`${who} &rarr; ${e.actor.name}`, e.actor.team === me.team ? 'loss' : '');
      }
      break;
    case 'hook': if (e.human) sound.sfx('hook'); break;
    case 'beaconThrow': if (e.human) { sound.sfx('fire_glaive'); hud.toast('BEACON OUT — STRIKE INCOMING', 1.5); } break;
    case 'deployTurret': if (e.human) { sound.sfx('deploy'); hud.toast('SENTRY TURRET DEPLOYED', 1.5); } break;
    case 'moveTurret': if (e.turret.owner === me) { sound.sfx('deploy'); hud.toast('SENTRY MOVED', 1.2); } break;
    case 'deployCrate': if (e.human) { sound.sfx('deploy'); hud.toast('AMMO CRATE DEPLOYED — HEALS AND RELOADS YOUR TEAM', 2); } break;
    case 'crate': sound.sfx('station'); hud.toast('RESUPPLIED', 1); break;
    case 'immune': hud.toast('NOT ACTIVE YET — HIT THE CURRENT SECTOR', 1); break;
    case 'bolt': if (e.storm) { const d = distTo({ x: e.segs[0][3], y: e.segs[0][4], z: e.segs[0][5] }); if (d < 160) sound.sfx('zap', 1 - d / 160); } break;
    case 'cloudStart': { const d = distTo(e.cloud); if (d < 200) sound.sfx('thunder', 0.5 * (1 - d / 200)); break; }
    case 'strikeWarn': {
      const d = distTo(e);
      if (d < 120) sound.sfx('strikeWarn', 1 - d / 120);
      break;
    }
    case 'strike': {
      const d = distTo(e);
      sound.boom(d, true);
      if (d < 260) sound.sfx('thunder', 1 - d / 260);
      flash = Math.max(flash, d < 150 ? 1 : 0.5);
      shake = Math.max(shake, Math.max(0, 1 - d / 90) * 0.5);
      break;
    }
    case 'power':
      hud.banner(e.on ? 'ENEMY POWER RESTORED<br><small>turrets back online</small>' : 'GENERATORS DOWN<br><small>turrets offline</small>', 2.4, e.on ? 'red' : 'blue');
      break;
    case 'hurt': hud.hurt(player, e.sx, e.sz, false); sound.sfx('hurt'); shake = Math.max(shake, 0.12); break;
    case 'shieldHit': hud.hurt(player, e.sx, e.sz, true); sound.sfx('shieldHit'); break;
    case 'shield': hud.toast(e.on ? 'SHIELD ON' : 'SHIELD OFF'); break;
    case 'death':
      player.vel.x = player.vel.y = player.vel.z = 0;
      player.jetting = false;
      sound.sfx('death');
      hud.banner(`DESTROYED${e.killer ? `<br><small>by ${e.killer}</small>` : ''}`, 2, 'red');
      if (!match) {
        if (game.carrying) hud.feed('red flag returned');
        game.carrying = false;
        game.state = 'ready';
      }
      break;
    case 'respawn':
      if (respawn()) hud.toast(match ? 'REDEPLOYED' : 'RESPAWNED AT BASE');
      else hud.banner('OUT OF TICKETS<br><small>your team is on its own</small>', 3, 'red');
      break;
    case 'station':
      sound.sfx('station');
      hud.toast(matchMedia('(pointer: fine)').matches ? 'RESUPPLIED · press I to change gear' : 'RESUPPLIED · tap GEAR to change loadout', 2);
      break;
    case 'deploy': if (e.human) { sound.sfx('deploy'); hud.toast(e.moved ? 'SUPPLY STATION MOVED' : 'SUPPLY STATION DEPLOYED — step on it to resupply or change gear', 2); } break;
    case 'msg': hud.toast(e.text); break;
    case 'respawned': camY = null; hud.toast('REDEPLOYED'); break;
    case 'empty': sound.sfx('empty'); hud.toast('OUT OF AMMO — swap or resupply', 1.2); break;
    case 'bounce': sound.sfx('bounce'); break;
    default: break;
  }
}

// ---------------------------------------------------------------- Rush events
function handleModeEvent(e) {
  if (!match) return;
  const att = me.team === match.mode.attTeam;
  switch (e.type) {
    case 'progress': hud.progress(e); break;
    case 'armed':
      sound.sfx('grab');
      hud.banner(att ? `${e.obj.id} ARMED<br><small>protect the charge!</small>` : `${e.obj.id} ARMED<br><small>get on it and disarm!</small>`, 2.4, att ? 'gold' : 'red');
      break;
    case 'disarmed':
      sound.sfx('station');
      hud.banner(`${e.obj.id} DISARMED`, 2, att ? 'red' : 'blue');
      break;
    case 'objDestroyed': {
      const d = Math.hypot(e.obj.x - player.pos.x, e.obj.z - player.pos.z);
      sound.boom(d, true);
      shake = Math.max(shake, Math.max(0, 1 - d / 200) * 0.6);
      hud.banner(`${e.obj.id} DESTROYED`, 2.4, att ? 'gold' : 'red');
      break;
    }
    case 'sector':
      sound.sfx('capture');
      hud.banner(`SECTOR ${e.sector + 1}<br><small>${att ? 'push forward — new spawn unlocked' : 'fall back to the next line!'}</small>`, 3, att ? 'blue' : 'red');
      break;
    case 'end': setTimeout(() => showResults(e.winner === me.team), 2200); break;
    default: break;
  }
}

function showResults(won) {
  if (resultsShown) return;
  resultsShown = true;
  running = false;
  input.releaseAll();
  sound.suspend();
  if (document.pointerLockElement) document.exitPointerLock();
  const pr = loadProgress();
  if (won && !MISSION.custom) {
    pr.unlocked = Math.max(pr.unlocked, MISSION.id + 1);
    const prev = pr.results[MISSION.id];
    pr.results[MISSION.id] = { won: true, kills: Math.max(me.kills, prev ? prev.kills : 0) };
  }
  saveProgress(pr);
  const next = MISSION.custom ? null : MISSIONS.find((m) => m.id === MISSION.id + 1);
  const el = document.getElementById('results');
  const mins = Math.floor(match.mode.time / 60), secs = Math.floor(match.mode.time % 60);
  el.querySelector('h1').textContent = won ? 'VICTORY' : 'DEFEAT';
  el.querySelector('h1').className = won ? 'win' : 'lose';
  el.querySelector('.stats').innerHTML =
    `<div><b>${me.kills}</b>kills</div><div><b>${me.midairs}</b>midairs</div><div><b>${me.deaths}</b>deaths</div>`
    + `<div><b>${match.mode.tickets}</b>tickets left</div><div><b>${mins}:${String(secs).padStart(2, '0')}</b>time</div>`;
  const nextBtn = document.getElementById('res-next');
  nextBtn.style.display = (won && next) || MISSION.custom ? '' : 'none';
  if (next) nextBtn.onclick = () => { location.search = `?mode=rush&m=${next.id}`; };
  if (MISSION.custom) {
    // Custom maps: swap sides or go back to the editor.
    const other = MISSION.role === 'attack' ? 'defend' : 'attack';
    nextBtn.textContent = `PLAY AS ${other === 'attack' ? 'ATTACKER' : 'DEFENDER'}`;
    nextBtn.onclick = () => { location.search = `?mode=rush&map=${encodeURIComponent(CUSTOM.id)}&role=${other}`; };
    if (!JOIN) {
      const ed = document.getElementById('res-edit') || Object.assign(document.createElement('button'), { id: 'res-edit', className: 'ghost', textContent: 'EDIT MAP' });
      ed.onclick = () => { location.href = `editor.html?id=${encodeURIComponent(CUSTOM.id)}`; };
      if (!ed.parentElement) nextBtn.parentElement.appendChild(ed);
    }
  }
  document.getElementById('res-retry').onclick = () => { location.reload(); };
  document.getElementById('res-menu').onclick = () => { location.search = ''; };
  el.classList.remove('hidden');
}

function openLoadout() {
  input.releaseAll();
  if (document.pointerLockElement) document.exitPointerLock();
  loUI.open(lo, (applied) => {
    if (applied) {
      lo.applyTo(player); player.energy = player.energyMax; sound.sfx('swap'); hud.toast('GEAR EQUIPPED');
      me.maxHealth = CLASSES[lo.cls].hp; me.health = me.maxHealth;
      if (match && match.isClient) match.sendKit(lo);
    }
    input.releaseAll();
    input.requestLock();
  });
}

// Shadow camera follows the player, snapped to texels to stop shimmering.
const UP = new THREE.Vector3(0, 1, 0);
const lightFwd = SUN_DIR.clone().negate();
const lightRight = new THREE.Vector3().crossVectors(lightFwd, UP).normalize();
const lightUp = new THREE.Vector3().crossVectors(lightRight, lightFwd).normalize();
function updateSun() {
  const c = tmpV.set(player.pos.x, player.pos.y, player.pos.z);
  const texel = (2 * SH) / sun.shadow.mapSize.x;
  const r = Math.round(c.dot(lightRight) / texel) * texel;
  const u = Math.round(c.dot(lightUp) / texel) * texel;
  const f = c.dot(lightFwd);
  const s = new THREE.Vector3()
    .addScaledVector(lightRight, r)
    .addScaledVector(lightUp, u)
    .addScaledVector(lightFwd, f);
  sun.target.position.copy(s);
  sun.position.copy(s).addScaledVector(SUN_DIR, 450);
  sun.target.updateMatrixWorld();
}

// ---------------------------------------------------------------- FX helpers
const C_JET = new THREE.Color(0x8fe9ff);
const C_JET2 = new THREE.Color(0xffd27a);
const C_SNOW = new THREE.Color(0xf4f7fb);
const C_DUST = new THREE.Color(0xd9d2bf);

function spawnFx(dt) {
  const p = player.pos, v = player.vel;
  const bx = Math.sin(player.yaw) * 0.45, bz = Math.cos(player.yaw) * 0.45; // behind the back
  if (player.jetting) {
    const n = Math.ceil(dt * 120);
    for (let i = 0; i < n; i++) {
      const s = (i % 2 ? -0.16 : 0.16);
      // Spawn a frame "behind" so the puff (which inherits 60% of your speed) can't
      // drift ahead of the first-person camera at high speed.
      const lag = 0.6 * dt + 0.02;
      const x = p.x + bx + Math.cos(player.yaw) * s - v.x * lag, z = p.z + bz - Math.sin(player.yaw) * s - v.z * lag;
      jetFx.spawn(
        x, p.y + 0.7 - Math.max(0, v.y) * lag, z,
        v.x * 0.6 + (Math.random() - 0.5) * 2, v.y * 0.6 - 12 - Math.random() * 6, v.z * 0.6 + (Math.random() - 0.5) * 2,
        0.35 + Math.random() * 0.2, 0.35, 1.1, Math.random() < 0.7 ? C_JET : C_JET2, 0.9, 0, 2.5,
      );
    }
  }
  if (match) {
    for (const b of match.bots) {
      if (b.dead || !b.p.jetting) continue;
      const q = b.p.pos;
      if (Math.abs(q.x - p.x) > 200 || Math.abs(q.z - p.z) > 200) continue;
      jetFx.spawn(q.x + Math.sin(b.p.yaw) * 0.45, q.y + 0.7, q.z + Math.cos(b.p.yaw) * 0.45,
        b.p.vel.x * 0.6, b.p.vel.y * 0.6 - 12, b.p.vel.z * 0.6, 0.3, 0.35, 1, b.team === 'red' ? C_JET2 : C_JET, 0.9, 0, 2.5);
    }
  }
  const sp = player.speed;
  if (player.grounded && player.skiing && sp > 10) {
    const n = Math.min(4, Math.ceil(sp / 18));
    for (let i = 0; i < n; i++) {
      const h = terrain.sample(p.x, p.z, tmpN);
      const isSnow = h > SNOW_LINE - 14 && tmpN.y > 0.58;
      dustFx.spawn(
        p.x + (Math.random() - 0.5) * 1.2, p.y + 0.15, p.z + (Math.random() - 0.5) * 1.2,
        -v.x * 0.15 + (Math.random() - 0.5) * 4, 2 + Math.random() * 3 + sp * 0.04, -v.z * 0.15 + (Math.random() - 0.5) * 4,
        0.5 + Math.random() * 0.4, 0.4, 1.4, isSnow ? C_SNOW : C_DUST, 0.85, 9, 1.5,
      );
    }
  }
}

function landFx(impact) {
  const p = player.pos;
  const n = Math.min(24, Math.floor(impact));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * impact * 0.3;
    dustFx.spawn(p.x, p.y + 0.2, p.z, Math.cos(a) * s, 1 + Math.random() * 3, Math.sin(a) * s,
      0.5 + Math.random() * 0.3, 0.6, 1.8, C_DUST, 0.8, 6, 3);
  }
}

function stepMatch(dt) {
  const r = match.update(dt);
  if (hostSync) hostSync.tick(dt, r.combat, r.mode);
  for (const e of r.combat) handleCombatEvent(e);
  for (const e of r.mode) handleModeEvent(e);
}

// ---------------------------------------------------------------- multiplayer lobby
const mpName = document.getElementById('mp-name');
const mpStatus = document.getElementById('mp-status');
const mpPlayers = document.getElementById('mp-players');
const mpHostBtn = document.getElementById('mp-host');
const netBadge = MISSION ? document.createElement('div') : null;
if (netBadge) { netBadge.id = 'netbadge'; document.getElementById('hud').appendChild(netBadge); }
document.getElementById('mp-off').classList.toggle('hidden', !!MISSION);
document.getElementById('mp-on').classList.toggle('hidden', !MISSION);
mpName.value = input.settings.name || '';
mpName.addEventListener('change', () => { input.settings.name = mpName.value.trim().slice(0, 14); input.saveSettings(); });
// Typing a call sign must not steer the trooper.
for (const ev of ['keydown', 'keyup']) mpName.addEventListener(ev, (e) => e.stopPropagation());

function renderPlayers() {
  if (!match || !(hostSync || match.isClient)) { mpPlayers.innerHTML = ''; return; }
  const humans = combat.actors.filter((a) => a === me || a.remote || a.isPlayer || a.human);
  mpPlayers.innerHTML = humans.map((a) => `<li class="${a.team} ${a === me ? 'you' : ''}">${a === me ? `${callSign()} (you)` : a.name}</li>`).join('');
}

function updateNetBadge() {
  const on = !!(hostSync || (match && match.isClient && match.ready));
  netBadge.classList.toggle('on', on);
  if (!on) return;
  if (hostSync) {
    netBadge.textContent = `HOSTING ${hostSync.code} · ${hostSync.clients.size} friend${hostSync.clients.size === 1 ? '' : 's'}`;
    netBadge.classList.remove('bad');
  } else {
    const lag = match.lagging;
    netBadge.textContent = lag ? 'CONNECTION TROUBLE…' : `SQUAD ${netClient ? netClient.code : ''}`;
    netBadge.classList.toggle('bad', lag);
  }
}

async function startHosting() {
  mpHostBtn.disabled = true;
  mpStatus.textContent = 'Opening a game…';
  input.settings.name = mpName.value.trim().slice(0, 14); input.saveSettings();
  const versus = document.querySelector('input[name=mpmode]:checked').value === 'versus';
  try {
    const net = new NetHost({
      onJoin: () => { mpStatus.textContent = 'A friend is connecting…'; },
      onMsg: (peer, m) => hostSync && hostSync.onMsg(peer, m),
      onLeave: (peer) => hostSync && hostSync.leave(peer),
      onError: (e) => { mpStatus.textContent = `Network: ${e.type || e.message}`; },
    });
    await net.start();
    hostSync = new HostSync({
      net, match, combat, mission: MISSION, weather: W, hostName: callSign(), versus, customMap: CUSTOM,
      onRoster: () => { syncModels(); renderPlayers(); },
      onToast: (t) => { hud.toast(t, 2); hud.feed(t); mpStatus.textContent = t; },
    });
    me.name = callSign();
    const url = CUSTOM
      ? inviteUrl(net.code, 'custom', W.id, { map: 'host', role: MISSION.role })
      : inviteUrl(net.code, MISSION.id, W.id);
    document.getElementById('mp-share').classList.remove('hidden');
    document.getElementById('mp-code').textContent = net.code;
    document.getElementById('mp-sms').href = smsHref(url, net.code);
    document.getElementById('mp-sharebtn').onclick = async () => {
      const r = await shareInvite(url, MISSION.name, net.code);
      if (r === 'copied') mpStatus.textContent = 'Link copied — paste it into a text.';
    };
    document.getElementById('mp-copy').onclick = async () => {
      mpStatus.textContent = (await copyText(url)) ? 'Link copied.' : url;
    };
    document.getElementById('mp-modes').style.display = 'none';
    mpHostBtn.style.display = 'none';
    mpStatus.textContent = `Hosting ${versus ? 'versus' : 'co-op'}. Send the link — friends drop in and take over bots. Keep this app open.`;
    renderPlayers();
    // Open the share sheet right away; that's what the button promised.
    shareInvite(url, MISSION.name, net.code).catch(() => {});
  } catch (e) {
    mpHostBtn.disabled = false;
    mpStatus.textContent = e.message || 'Could not start multiplayer.';
  }
}
mpHostBtn.addEventListener('click', startHosting);

function netStatus(kind, m) {
  if (kind === 'joined') {
    mpStatus.textContent = `In the squad! ${m.versus ? 'Versus match.' : 'Co-op vs bots.'} Tap DROP IN.`;
    goBtn.disabled = false;
    goBtn.textContent = 'DROP IN';
    renderPlayers();
  } else if (kind === 'wrongMission') {
    const q = new URLSearchParams(location.search); q.set('m', m.m); q.set('w', m.w);
    location.search = q.toString();
  } else if (kind === 'rejected') {
    mpStatus.textContent = m.why || 'The host turned the connection down.';
    goBtn.disabled = true;
  } else if (kind === 'hostLeft') {
    hostGone();
  }
}

// Play this same battlefield alone (custom maps were saved when we downloaded them).
function soloSearch() {
  return CUSTOM ? `?mode=rush&map=${encodeURIComponent(CUSTOM.id)}&role=${MISSION.role}` : `?mode=rush&m=${MISSION.id}`;
}

function hostGone() {
  hud.banner('HOST LEFT<br><small>the match is over</small>', 4, 'red');
  mpStatus.textContent = 'The host left. Open the menu to play solo.';
  setTimeout(() => { pause(); goBtn.textContent = 'PLAY SOLO'; goBtn.disabled = false; goBtn.onclick = () => { location.search = soloSearch(); }; }, 2500);
}

async function joinGame() {
  document.getElementById('mp-modes').style.display = 'none';
  mpHostBtn.style.display = 'none';
  goBtn.disabled = true;
  goBtn.textContent = 'JOINING…';
  menuTitle.textContent = `JOINING SQUAD ${JOIN}`;
  mpStatus.textContent = 'Connecting to your friend…';
  const cb = {
    onMsg: (m) => match.onMsg(m),
    onClose: () => hostGone(),
    onError: (e) => { mpStatus.textContent = e.message; },
  };
  try {
    if (bootNet) {
      // Already connected: that's how we downloaded the custom map.
      netClient = bootNet;
      Object.assign(netClient.cb, cb);
      if (netClient.closed) throw new Error('Lost the connection to the host.');
    } else {
      netClient = new NetClient(JOIN, cb);
      await netClient.connect();
    }
    mpStatus.textContent = 'Connected. Waiting for the host…';
    match.name = callSign();
    match.hello(lo);
  } catch (e) {
    mpStatus.textContent = `${e.message} You can still play the mission solo.`;
    goBtn.disabled = false;
    goBtn.textContent = 'PLAY SOLO';
    goBtn.onclick = () => { location.search = soloSearch(); };
  }
}
if (JOIN) joinGame();
window.addEventListener('pagehide', () => { if (hostSync) hostSync.close(); if (netClient) netClient.close(); });

// ---------------------------------------------------------------- loop
let last = performance.now();
let t = 0;
let perfAcc = 0, perfFrames = 0, perfClock = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  if (dt <= 0) dt = 1 / 60;

  if (running && !loUI.isOpen) {
    t += dt;
    const inp = input.read(dt);
    if (inp.pause) { pause(); }
    if (inp.view) thirdPerson = !thirdPerson;
    if (inp.reset) {
      if (match && match.isClient) match.suicide();
      else if (match) { if (!combat.dead) combat.hurt(me, 999, player.pos.x, player.pos.y, player.pos.z); }
      else { respawn(); hud.banner('RESET', 1); }
    }
    if (inp.loadout) {
      if (combat.onStation && !combat.dead) openLoadout();
      else hud.toast('STAND ON A SUPPLY STATION TO CHANGE GEAR');
    }
    if (inp.next) { lo.cycle(1); sound.sfx('swap'); }
    if (inp.select >= 0) { lo.select(inp.select); sound.sfx('swap'); }
    if (inp.item) {
      if (match && match.isClient) match.usePack();
      else combat.usePack(me);
    }
    if (inp.pack) {
      // Abilities aim where you look (Skyhook, Beacon).
      const cp = camera.position, f = camera.getWorldDirection(_abDir);
      if (match && match.isClient) match.ability(cp, f);
      else combat.useAbility(me, { x: cp.x, y: cp.y, z: cp.z }, { x: f.x, y: f.y, z: f.z });
    }

    player.yaw -= inp.lookX;
    player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - inp.lookY));

    if (!combat.dead) {
      player.update(dt, inp, world, terrain);
      const w = lo.weapon;
      if (w.charge) {
        // Crossbow: hold to draw, release to loose.
        const ready = lo.cool <= 0 && (lo.ammo[w.id] || 0) > 0;
        if (inp.fire && ready) {
          lo.charging = true;
          lo.charge = Math.min(w.charge, lo.charge + dt);
          if (lo.charge >= w.charge && !lo.fullTick) { lo.fullTick = true; sound.sfx('chargeFull'); }
        } else if (lo.charging && !inp.fire) {
          fireWeapon(lo.charge / w.charge);
          lo.charging = false; lo.charge = 0; lo.fullTick = false;
        } else if (inp.fire && !ready && (lo.ammo[w.id] || 0) <= 0) {
          fireWeapon(0); // triggers the empty click
        }
        hud.charge(lo.charging ? lo.charge / w.charge : -1);
      } else {
        hud.charge(-1);
        if (inp.fire) fireWeapon();
      }
    } else {
      player.events.land = 0; player.events.jump = false;
    }
    if (match) {
      stepMatch(dt);
    } else {
      for (const e of combat.update(dt)) handleCombatEvent(e);
    }

    if (player.events.jump) sound.sfx('jump');
    if (player.events.land > 7) {
      sound.sfx('land', player.events.land);
      landDip = Math.min(0.45, player.events.land * 0.012);
      if (player.events.land > 12) landFx(player.events.land);
    }

    for (const e of (combat.dead || match ? [] : game.update(dt, player))) {
      if (e.type === 'start') sound.sfx('start');
      if (e.type === 'grab') {
        sound.sfx('grab');
        hud.banner(`FLAG TAKEN <b>${fmtTime(e.split)}</b><br><small>get it home!</small>`, 2.2, 'red');
      }
      if (e.type === 'capture') {
        sound.sfx('capture');
        if (e.isBest) sound.sfx('best');
        hud.banner(`CAPTURED <b>${fmtTime(e.time)}</b><br><small>${e.isBest ? 'NEW BEST RUN!' : `best ${fmtTime(game.best)}`}</small>`, 3.2, e.isBest ? 'gold' : 'blue');
      }
    }

    spawnFx(dt);
  } else if (match && (hostSync || match.isClient)) {
    // Multiplayer never pauses: the host keeps running the match for everyone.
    stepMatch(dt);
  }
  if (netBadge) updateNetBadge();

  // Flags.
  if (flagsOn) blueFlag.update(t);
  if (!flagsOn) { /* Rush has no flags */ } else if (game.carrying) {
    const bx = Math.sin(player.yaw), bz = Math.cos(player.yaw);
    redFlag.group.position.set(player.pos.x + bx * 0.55, player.pos.y + 0.2, player.pos.z + bz * 0.55);
    redFlag.group.rotation.y = player.yaw - Math.PI / 2; // cloth trails behind
    redFlag.group.visible = thirdPerson;
    redFlag.beam.visible = false;
    redFlag.update(t, player.speed);
  } else {
    redFlag.group.position.copy(flagHome.red);
    redFlag.group.rotation.y = 0;
    redFlag.group.visible = true;
    redFlag.beam.visible = true;
    redFlag.update(t);
  }

  model.group.visible = thirdPerson && !combat.dead;
  model.update(player, t);
  view.update(dt, t, player, lo, !thirdPerson && !combat.dead);
  ghost.set(!match && game.state === 'running' ? game.ghostAt(game.t) : null);

  updateCamera(dt);
  updateSun();
  sky.position.copy(camera.position);
  clouds.rotation.y = t * (STORMY ? 0.006 : 0.0025);
  if (precip) precip.userData.update(t, camera.position, W.wind);
  {
    // Random sheet lightning inside the overcast, plus strike flashes.
    if (running && Math.random() < dt * W.lightning) flash = Math.max(flash, 0.35 + Math.random() * 0.4);
    flash = Math.max(0, flash - dt * 3.5);
    sky.material.uniforms.uFlash.value = flash;
    hemi.intensity = HEMI_I + flash * 1.6;
    if (enemySpire) enemySpire.userData.glow.color.setHex(Math.sin(t * 2) > 0.6 ? 0xff6a5a : 0xff3b30);
    // Warn the player when they're standing in a strike zone.
    let inZone = false;
    for (const st of combat.strikes) {
      if (Math.hypot(st.x - player.pos.x, st.z - player.pos.z) < st.r + 1.5) { inZone = true; break; }
    }
    hud.danger(inZone);
  }

  jetFx.update(dt);
  dustFx.update(dt);
  streaks.update(camera.position, player.vel, player.speed);
  FX_SHARED.uScale.value = (renderer.domElement.height) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));

  hud.update(dt, player, match ? null : game, camera, THREE, combat, lo);
  if (match) hud.rush(dt, match, camera, THREE);
  hud.lead(camera, THREE, combat, player, lo);
  // Scout: probe the Skyhook a few times a second so the crosshair says if it will bite.
  hookHintT -= dt;
  if (hookHintT <= 0) {
    hookHintT = 0.1;
    const k = CLASSES[lo.cls];
    if (k.ability === 'skyhook' && !combat.dead && running) {
      if (me.hook) hud.hookHint('RELEASE: tap SKYHOOK', true);
      else {
        const f = camera.getWorldDirection(_abDir);
        const h = combat.hookProbe(camera.position, f, k.hookRange, me);
        hud.hookHint(h ? `HOOK ${Math.round(h.dist)} m` : 'OUT OF RANGE', !!h);
      }
    } else hud.hookHint(null);
  }
  sound.update(player, player.grounded);

  renderer.render(scene, camera);

  // Adaptive resolution: step down if we can't hold ~50 fps.
  if (running) {
    perfAcc += dt; perfFrames++; perfClock += dt;
    if (perfClock > 2.5) {
      const avg = perfAcc / perfFrames;
      if (avg > 1 / 50 && qLevel < QUALITY.length - 1 && t > 4) { qLevel++; resize(); }
      perfAcc = 0; perfFrames = 0; perfClock = 0;
    }
  }
}
requestAnimationFrame(frame);

document.getElementById('loading').remove();
// Handy for poking at things from a desktop console.
window.__rr = { player, combat, lo, game, world, match, me };
