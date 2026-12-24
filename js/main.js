// Spires: Dead Overcast. Ski, jet, never stop.
// Copyright (c) 2026 Jacob Cooper. All rights reserved.
//
// This file builds whatever scenario.js says we are playing and runs the frame
// loop. The rules live elsewhere: combat.js, rush.js and stages.js (what
// happens), campaign.js and modes.js (missions), render/ (what it looks like),
// hub.js and screens.js (menus).

import * as THREE from 'three';
import { CFG } from './config.js';
import { Player } from './physics.js';
import { FlagRun, fmtTime } from './game.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Sound } from './audio.js';
import { Music } from './music.js';
import { OUTLINE_SHARED } from './render/toon.js';
import { buildTerrainMesh } from './render/terrainMesh.js';
import { buildStructures } from './render/structures.js';
import { buildRocks, buildTrees, buildEnemySpire } from './render/environment.js';
import { SkyDirector } from './render/skyDirector.js';
import { FieldView } from './render/fieldView.js';
import { StoryView } from './render/storyView.js';
import { Thumbs } from './render/thumbs.js';
import { Flag, Ghost } from './render/actors.js';
import { Particles, SpeedStreaks, FX_SHARED } from './render/fx.js';
import { CombatView } from './render/combatView.js';
import { loadAssets, setAssets, makeTrooperModel } from './assets.js';
import { pickWeather, WEATHER } from './weather.js';
import { COLORS } from './world.js';
import { Loadout, CLASSES, WEAPONS, PACKS } from './loadout.js';
import { LoadoutUI } from './loadoutUI.js';
import { Combat } from './combat.js';
import { battlefield } from './battlefield.js';
import { RushMatch } from './match.js';
import { ClientMatch } from './netsync.js';
import { NetClient, cleanCode } from './net.js';
import { loadMap, saveMap, listMaps, normalizeMap } from './mapdata.js';
import { readScenario, go } from './scenario.js';
import { Save } from './save.js';
import { COUNTS } from './difficulty.js';
import { prepareTrial } from './modes.js';
import { Flow } from './flow.js';
import { Shooter } from './shooter.js';
import { Cine } from './cine.js';
import { Lobby } from './lobby.js';
import { Hub } from './hub.js';
import { fillBriefing, fillKit, pickCard, showResults } from './screens.js';
import { Radio, playCut, playCredits, loadStoryArt, esc } from './storyUI.js';
import { story, setCallSign } from './story/index.js';

const $ = (id) => document.getElementById(id);
const loadMsg = (t) => { const m = document.querySelector('#loading span'); if (m) m.textContent = t; };
const params = new URLSearchParams(location.search);
const save = new Save();

// ---------------------------------------------------------------- what are we playing?
const JOIN = cleanCode(params.get('join'));     // a friend's invite: this phone becomes a guest in their match
let bootNet = null, CUSTOM = null;
if (params.get('map') && params.get('mode') === 'rush') {
  if (params.get('map') === 'host' && JOIN) ({ map: CUSTOM, net: bootNet } = await fetchHostMap(JOIN)); else CUSTOM = loadMap(params.get('map'));
}
const S = readScenario(params, save, CUSTOM, JOIN);
const MISSION = S.mission, HUB = S.kind === 'hub', FLAG = S.kind === 'flag' || HUB;
const ATT = MISSION && MISSION.role === 'defend' ? 'red' : 'blue';

// Imported models and story art (none listed = the built-in ones).
const [ASSETS] = await Promise.all([loadAssets({ onProgress: (n, total) => loadMsg(`Loading models ${n}/${total}…`) }), loadStoryArt()]);
setAssets(ASSETS);

// A friend invited us to a custom map: connect first and download it, so we can
// build the same battlefield. The same connection is then used for the match.
async function fetchHostMap(code) {
  loadMsg('Downloading the map from your friend…');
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
    const msg = document.querySelector('#loading span');
    if (msg) msg.innerHTML = `${(e && e.message) || 'Could not reach the host.'}<br><a href="./" style="color:#ffd08a">Back to the menu</a>`;
    throw e;
  }
}

// ---------------------------------------------------------------- renderer
const canvas = $('game'), input = new Input(canvas), SET = input.settings;
setCallSign(SET.name);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: SET.quality !== 'low', powerPreference: 'high-performance' });
renderer.shadowMap.enabled = SET.quality !== 'low';
renderer.shadowMap.type = THREE.BasicShadowMap;   // hard-edged shadows suit the toon look
const QUALITY = [2, 1.6, 1.3, 1.0, 0.8];
let qLevel = { high: 0, mid: 2, low: 3 }[SET.quality] ?? QUALITY.findIndex((q) => q <= Math.min(window.devicePixelRatio || 1, 2));
if (qLevel < 0) qLevel = 3;

const W = pickWeather(params, MISSION);
const { terrain, world, look } = battlefield({ map: S.map, custom: CUSTOM, att: ATT });
if (MISSION && MISSION.trial) prepareTrial(MISSION.trial, world, terrain);
if (MISSION && MISSION.sky) Object.assign(look, MISSION.sky);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CFG.camera.fov, 1, 0.15, 6000);
camera.rotation.order = 'YXZ';
function resize() {
  const w = window.innerWidth, h = window.innerHeight, pr = Math.min(QUALITY[qLevel], (window.devicePixelRatio || 1) * (qLevel > 3 ? 0.8 : 1));
  renderer.setPixelRatio(pr); renderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  OUTLINE_SHARED.uResolution.value.set(w * pr, h * pr); OUTLINE_SHARED.uPx.value = pr;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));
resize();

// ---------------------------------------------------------------- the world
const sky = new SkyDirector(scene, renderer, W, look, { shadows: SET.quality === 'mid' ? 1024 : 2048 });
const SNOW_LINE = look.snowLine - W.snowDrop, THEME = look.theme || null;
const ground = buildTerrainMesh(terrain, { snowLine: SNOW_LINE, theme: THEME, tint: look.tint || null, sky: W.sky.horizon });
scene.add(ground, buildStructures(world), buildRocks(world.rocks), buildTrees(world.trees));
const enemySpire = look.spire ? buildEnemySpire(look.spire.x, look.spire.z, { y: look.spire.y ?? -40, big: look.spire.big, heart: look.spire.heart }) : null;
if (enemySpire) scene.add(enemySpire);
for (const id of save.d.logs) { const i = (world.logs || []).findIndex((l) => l.id === id); if (i >= 0) world.logs.splice(i, 1); }
if (HUB || S.kind === 'trial' || S.kind === 'ctf') world.logs = [];
const fields = new FieldView(scene, world, {});
document.body.classList.toggle('rush', !!MISSION);
document.body.classList.toggle('inhub', HUB);

const flagsOn = !!world.flags && (S.kind === 'flag' || S.kind === 'ctf' || HUB);
const flags = { blue: new Flag(COLORS.blue), red: new Flag(COLORS.red) };
if (flagsOn) for (const t of ['blue', 'red']) { flags[t].home = new THREE.Vector3(world.flags[t].x, world.flags[t].y + 1.1, world.flags[t].z); flags[t].group.position.copy(flags[t].home); scene.add(flags[t].group); }
const model = makeTrooperModel(COLORS.blue); scene.add(model.group);
const ghost = new Ghost(); scene.add(ghost.group);
const jetFx = new Particles(900, true), dustFx = new Particles(900, false), streaks = new SpeedStreaks();
scene.add(jetFx.points, dustFx.points, streaks.lines, camera);     // the first-person weapon hangs off the camera

// ---------------------------------------------------------------- the match
const player = new Player(), game = FLAG ? new FlagRun(world) : null, sound = new Sound(), music = new Music(), lo = new Loadout();
sound.setVolume(SET.sfx ?? 1); music.vol = SET.music ?? 0.8; music.on = music.vol > 0;
// Gear you have not earned yet stays in the locker (the menus only offer what you have).
const FREE = S.kind === 'custom' || S.kind === 'ctf' || S.kind === 'flag' || !!JOIN;     // sandbox modes hand everything out
const allow = (kind, id) => FREE || save.has({ weapon: WEAPONS, class: CLASSES, pack: PACKS }[kind][id]);
{
  const w = lo.weapons.filter((id) => allow('weapon', id));
  if (w.length !== lo.weapons.length || !allow('class', lo.cls) || (lo.pack && !allow('pack', lo.pack))) { const p = lo.persist; lo.persist = false; lo.set(w.length ? w : ['xbow', 'shard'], lo.pack && allow('pack', lo.pack) ? lo.pack : 'energy', allow('class', lo.cls) ? lo.cls : 'assault'); lo.persist = p; }
  lo.mods = save.mods;
}
const hud = new Hud(terrain, world, { snowLine: SNOW_LINE, theme: THEME });
const combat = new Combat(world, terrain);
const cine = new Cine(THREE, camera, terrain, combat, hud);
window.addEventListener('pointerdown', () => { if (cine.on && cine.t > 0.7) cine.next(); });   // tap to skip a shot
const me = combat.addActor({ team: 'blue', p: player, lo, human: true, name: 'You' });
me.dmgIn = COUNTS[S.diff].hurt; me.baseOut = 1;
combat.enabled = MISSION ? true : SET.defenses !== false;
combat.overcast = W.strikes; combat.visMul = W.vis; combat.wind = W.wind; combat.openSky = ['clear', 'dusk', 'sunbreak'].includes(W.id);
if (world.light) combat.strikeCfg.safe = world.light;
const view = new CombatView(scene, camera, combat, { jet: jetFx, dust: dustFx });
const storyView = new StoryView(scene, world, terrain, combat, { jet: jetFx, dust: dustFx }, view.C, { spire: enemySpire });
const thumbs = new Thumbs(renderer, view), radio = new Radio(sound), flow = new Flow(me, combat);
radio.enabled = true; flow.quiet = !!(MISSION && (MISSION.id === 0 || S.kind === 'trial'));
const loUI = new LoadoutUI({ allow, thumbs });
const callSign = () => (SET.name || '').trim() || `Runner-${Math.floor(Math.random() * 900 + 100)}`;
let lobby = null;
const match = !MISSION ? null
  : JOIN ? new ClientMatch({ world, terrain, combat, mission: MISSION, me, net: { send: (m) => lobby && lobby.client && lobby.client.send(m) }, name: callSign(), onRoster: () => { syncModels(); if (lobby) lobby.roster(); }, onStatus: (k, m) => lobby.status(k, m) })
    : new RushMatch(world, terrain, combat, MISSION, me, { diff: S.diff });
// One model per trooper that is not you (bots, reinforcements, friends).
function syncModels() { for (const a of combat.actors) if (a !== me && !view.actorModels.has(a)) view.addActorModel(a); }
if (match) syncModels();
if (JOIN) { const s = match.mode.staged ? { ...world.spawn, yaw: world.spawn.yaw || 0 } : match.mode.spawnFor(me.team); player.spawn(s, s.yaw); }

let resultsShown = false, shake = 0, thirdPerson = !!SET.third, running = false, started = false, camY = null, intro = 0, slowT = 0, over = null, picking = false;
const tmpN = { x: 0, y: 1, z: 0 };

function respawn() {
  if (match) {
    if (match.mode.restart && S.kind === 'trial') { match.mode.restart(); camY = null; return true; }
    if (!match.humanCanRespawn()) return false;
    match.respawnHuman();
  } else { lo.applyTo(player); player.spawn(world.spawn, world.spawn.yaw); game.reset(); combat.resetHuman(); }
  camY = null;
  return true;
}
if (!JOIN) respawn();
const shooter = new Shooter({ camera, player, me, lo, combat, view, terrain, sound, hud, jetFx, match, third: () => thirdPerson });

// ---------------------------------------------------------------- menus
const menu = $('menu'), goBtn = $('go');
const hub = new Hub({ save, input, sound, music, thumbs, onSettings: applySetting });
hub.loadout = lo;
function applySetting(k, v) {
  if (k === 'sfx') sound.setVolume(v); else if (k === 'music') music.setVolume(v); else if (k === 'name') setCallSign(v); else if (k === 'third') thirdPerson = v; else if (k === 'quality' && !HUB) hud.toast('Takes effect on the next mission');
}
if (HUB) { hub.open(); $('touch').style.display = 'none'; } else {
  fillBriefing(S, lo);
  menu.classList.remove('hidden');
  // The opening plays once, before the first briefing.
  if (MISSION && MISSION.cutBefore && !save.d.seen[MISSION.cutBefore] && !JOIN && !MISSION.resumed) {
    menu.classList.add('hidden');
    playCut(MISSION.cutBefore, { sound, music }).then(() => { save.d.seen[MISSION.cutBefore] = true; save.write(); menu.classList.remove('hidden'); });
  }
}
lobby = new Lobby({ S, match, combat, me, weather: W, input, hud, callSign, syncModels, bootNet, pause: () => pause(), solo: CUSTOM ? `?mode=rush&map=${encodeURIComponent(CUSTOM.id)}&role=${MISSION.role}` : MISSION ? `?mode=${S.kind === 'ctf' ? 'ctf' : 'story'}&m=${MISSION.id}` : '' });
lobby.onJoined = (m) => { if (m.sky) sky.go(m.sky, 1); if (m.music) music.play(m.music); };
if (JOIN) lobby.join(JOIN, lo);

function resume() {
  sound.init(); sound.resume();
  if (sound.ctx) music.init(sound.ctx, sound.out, sound.noiseBuf);
  menu.classList.add('hidden'); running = true;
  if (!started) {
    started = true; intro = S.kind === 'trial' || JOIN ? 0 : 1; save.d.last = location.search; save.write();
    music.play((MISSION && MISSION.music) || 'calm');
    if (match && !match.mode.staged) { const att = me.team === match.mode.attTeam; hud.banner(`${att ? 'ATTACK' : 'DEFEND'}<br><small>${att ? 'arm both relays, then guard the charge' : 'guard the relays, disarm any charge'}</small>`, 3.6, 'gold'); } else if (!match) hud.banner('SKI DOWNHILL. JET OFF THE CRESTS.<br><small>grab the red flag, bring it home</small>', 3.5);
    if (S.kind === 'story' && MISSION.id === 1) setTimeout(() => running && hud.hint('sunrun', 6), 15000);
  }
  input.requestLock();
}
function pause() {
  if (HUB) return;
  running = false; input.releaseAll(); shooter.drop();
  if (!lobby.online) sound.suspend();
  $('menu-title').textContent = 'Paused'; goBtn.textContent = 'RESUME'; $('b-cards').innerHTML = '';
  // A recap for anyone who was looking at the mountain while people were talking.
  if (radio.log.length) $('b-cards').innerHTML = `<div class="recap"><small>LAST HEARD</small>${radio.log.filter((l) => !l.bark).slice(-4).map((l) => `<p><b>${esc(story.cast(l.who).name.replace(/ \(.*/, ''))}:</b> ${esc(l.text)}</p>`).join('')}</div>`;
  $('restart').classList.toggle('hidden', !!(match && match.isClient)); $('b-kit').classList.add('hidden');
  menu.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}
goBtn.addEventListener('click', () => { if (!goBtn.onclick) resume(); });
$('restart').addEventListener('click', () => { if (S.kind === 'trial' || !match) { respawn(); resume(); } else location.reload(); });
$('quit').addEventListener('click', () => { location.href = location.pathname; });
$('opts').addEventListener('click', () => {
  const box = $('b-set'), open = box.classList.toggle('hidden');
  if (!open) { box.innerHTML = hub.page_settings().split('<h3>PROGRESS</h3>')[0]; box.scrollIntoView({ block: 'nearest' }); }
});
for (const ev of ['input', 'change']) $('b-set').addEventListener(ev, (e) => hub.change(e));
$('b-kit').addEventListener('click', (e) => { if (e.target.id !== 'b-gear') return; loUI.open(lo, (ok) => { if (ok) { gearChanged(); fillKit(lo); } }); });
document.addEventListener('visibilitychange', () => { if (document.hidden && running) pause(); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && running && !loUI.isOpen && !picking && matchMedia('(pointer: fine)').matches && !input.usingPad) pause(); });

function gearChanged() {
  lo.applyTo(player, me.boon); player.energy = player.energyMax;
  me.maxHealth = CLASSES[lo.cls].hp * (me.hpMul || 1); me.health = me.maxHealth;
  if (match && match.isClient) match.sendKit(lo);
}
function openLoadout() {
  input.releaseAll();
  if (document.pointerLockElement) document.exitPointerLock();
  loUI.open(lo, (ok) => { if (ok) { gearChanged(); sound.sfx('swap'); hud.toast('GEAR EQUIPPED'); } input.releaseAll(); input.requestLock(); });
}

// ---------------------------------------------------------------- camera
let fov = CFG.camera.fov, landDip = 0, bobPhase = 0, roll = 0;
function shakeCam(dt) {
  if (shake > 0.001) {
    const s = shake * (SET.shake ?? 1);
    camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; camera.position.z += (Math.random() - 0.5) * s;
    shake *= Math.pow(0.004, dt);
  }
  camera.updateMatrixWorld();
}
function updateCamera(dt, t) {
  if (cine.on && cine.update(dt)) { shakeCam(dt); camY = null; return; }
  if (HUB) {                                         // a slow flight round the Highlands behind the menu
    const a = t * 0.028 + 0.6, r = 430, x = Math.cos(a) * r, z = Math.sin(a) * r * 1.1, y = Math.max(terrain.height(x, z) + 34, 96);
    camY = camY === null ? y : camY + (y - camY) * Math.min(1, dt * 0.5);
    camera.position.set(x, camY, z); camera.rotation.set(-0.17, Math.atan2(Math.sin(a) + 0.55 * Math.cos(a), -Math.cos(a) * 1.1 + 0.55 * Math.sin(a)) + Math.PI * 0.5 + 0.9, 0); camera.updateMatrixWorld();
    return;
  }
  const p = player.pos, eyeY = p.y + CFG.player.eye;
  if (camY === null) camY = eyeY;
  camY += (eyeY - camY) * Math.min(1, dt * 30);
  if (Math.abs(eyeY - camY) > 0.5) camY = eyeY - Math.sign(eyeY - camY) * 0.5;
  const sp = player.speed;
  let bob = 0;
  if (player.grounded) {
    if (player.skiing && sp > 4) { bobPhase += dt * 2.4 * Math.PI * 2; bob = Math.sin(bobPhase) * 0.055 * Math.min(sp / 25, 1); } else if (player.hSpeed > 2) { bobPhase += dt * player.hSpeed * 0.75; bob = Math.abs(Math.sin(bobPhase)) * 0.07 - 0.035; }
  }
  landDip = Math.max(0, landDip - dt * 3);
  // Lean the horizon a touch when carving.
  const side = player.vel.x * Math.cos(player.yaw) - player.vel.z * Math.sin(player.yaw);
  roll += ((player.grounded && player.skiing ? -Math.max(-1, Math.min(1, side / 30)) * 0.05 : 0) - roll) * Math.min(1, dt * 6);
  const target = CFG.camera.fov + CFG.camera.fovBoost * THREE.MathUtils.smoothstep(sp, 12, 85) + (flow.sun > 0 ? 5 : 0) + (player.grind ? 4 : 0);
  fov += (target - fov) * Math.min(1, dt * 4);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.rotation.set(player.pitch, player.yaw, roll);
  const cp = Math.cos(player.pitch), fx = -Math.sin(player.yaw) * cp, fy = Math.sin(player.pitch), fz = -Math.cos(player.yaw) * cp;
  if (!thirdPerson && intro <= 0) camera.position.set(p.x, camY + bob - landDip, p.z);
  else {
    // Third person, and the short fall from the lift at the start of a mission.
    const k = intro > 0 ? intro * intro * (3 - 2 * intro) : 0, d = (thirdPerson ? CFG.camera.thirdPersonDist : 0) + k * 34;
    let x = p.x - fx * d, y = camY + 0.6 - fy * d - landDip + k * 20, z = p.z - fz * d;
    y = Math.max(y, terrain.sample(x, z, tmpN) + 0.7);
    camera.position.set(x, y, z);
    if (k > 0) camera.rotation.x -= k * 0.42;
  }
  shakeCam(dt);
  const gh = terrain.height(camera.position.x, camera.position.z) + 0.35;   // keep out of hillsides
  if (camera.position.y < gh) { camera.position.y = gh; camera.updateMatrixWorld(); }
}

// ---------------------------------------------------------------- things that happened
const distTo = (e) => Math.hypot(e.x - player.pos.x, e.y - player.pos.y, e.z - player.pos.z);
const near = (e, r) => Math.max(0, 1 - distTo(e) / r);
const NAMES = { drone: 'SENTRY DRONE', turret: 'TURRET', gen: 'GENERATOR', objective: 'RELAY' };
function handleCombatEvent(e) {
  if (e.to && e.to !== 'host') return;               // meant for a friend's phone
  view.handle(e); flow.onEvent(e);
  switch (e.type) {
    case 'fire':
      if (e.human) { sound.sfx(`fire_${e.weapon}`, e.weapon === 'lance' ? Math.min(1, player.speed / 60) : 0); if (model.oneShot) model.oneShot('fire'); } else { const k = near(e, 150); if (k > 0) sound.sfx('enemy_fire', 0.6 * k); }
      break;
    case 'enemyFire': { const k = near(e, 220); if (k > 0) sound.sfx('enemy_fire', k); break; }
    case 'chord': if (e.human) sound.sfx('fire_chord', e.note); break;
    case 'explode': { const d = distTo(e); if (e.r > 0) sound.boom(d, e.r >= 12); shake = Math.max(shake, Math.max(0, 1 - d / (e.r * 4 + 12)) * (0.12 + e.r * 0.03)); break; }
    case 'hit': hud.hitmark(false, e.crit); if (!e.dot || sound.limited('dot', 0.18)) sound.sfx('hit'); hud.target(e.name ? e.name.toUpperCase() : e.kind, e.frac); break;
    case 'kill': {
      const name = e.kind === 'actor' ? e.name : e.kind === 'unit' ? e.name : NAMES[e.kind] || e.kind;
      hud.hitmark(true); hud.target(name.toUpperCase(), 0); sound.sfx(e.midair ? 'midair' : 'kill');
      hud.feed(`<b>You</b> &rarr; ${name}${e.midair ? ' &middot; MIDAIR' : ''}`, e.midair ? 'gold' : 'mine');
      if (e.midair && !lobby.online) slowT = 0.32;
      radio.bark(e.midair ? 'midair' : e.weapon === 'slam' ? 'slam' : flow.kills.length >= 3 ? 'multi' : 'none', e.midair && Math.random() < 0.5);
      break;
    }
    case 'actorDeath':
      if (match && !(e.attacker && e.attacker.human) && !e.actor.human) { const who = e.weapon === 'overcast' ? 'The Overcast' : e.weapon === 'sentry' ? 'A turret' : e.attacker && e.attacker !== e.actor ? e.attacker.name : 'The mountain'; hud.feed(`${who} &rarr; ${e.actor.name}`, e.actor.team === me.team ? 'loss' : ''); }
      break;
    case 'hook': if (e.human) sound.sfx('hook'); break;
    case 'beaconThrow': if (e.human) { sound.sfx('fire_glaive'); hud.toast('BEACON OUT. STRIKE INCOMING', 1.5); } break;
    case 'deployTurret': if (e.human) { sound.sfx('deploy'); hud.toast('SENTRY TURRET UP', 1.5); } break;
    case 'moveTurret': if (e.turret && e.turret.owner === me) { sound.sfx('deploy'); hud.toast('SENTRY MOVED', 1.2); } break;
    case 'deployCrate': if (e.human) { sound.sfx('deploy'); hud.toast('AMMO CRATE DOWN: HEALS AND RELOADS YOUR SQUAD', 2); } break;
    case 'crate': sound.sfx('station'); hud.toast('RESUPPLIED', 1); break;
    case 'immune': if (sound.limited('immune', 0.8)) hud.toast(e.text || 'NOT YET: HIT WHAT THE MARKER SHOWS', 1.2); break;
    case 'blocked': sound.sfx('blocked'); if (sound.limited('blockmsg', 3)) hud.toast('SHIELD UP FRONT: GO ROUND', 1.2); break;
    case 'bolt': if (e.storm) { const k = near({ x: e.segs[0][3], y: e.segs[0][4], z: e.segs[0][5] }, 160); if (k > 0) sound.sfx('zap', k); } break;
    case 'cloudStart': if (e.cloud) { const k = near(e.cloud, 200); if (k > 0) sound.sfx('thunder', 0.5 * k); } break;
    case 'strikeWarn': { const k = near(e, 120); if (k > 0) sound.sfx('strikeWarn', k); if (k > 0.85) radio.bark('strike'); break; }
    case 'strike': { const d = distTo(e); sound.boom(d, true); if (d < 260) sound.sfx('thunder', 1 - d / 260); sky.flash = Math.max(sky.flash, d < 150 ? 1 : 0.5); shake = Math.max(shake, Math.max(0, 1 - d / 90) * 0.5); break; }
    case 'power': hud.banner(e.on ? 'ENEMY POWER RESTORED<br><small>turrets back online</small>' : 'GENERATORS DOWN<br><small>turrets offline</small>', 2.4, e.on ? 'red' : 'blue'); break;
    case 'hurt': if (!e.dot || sound.limited('burn', 0.3)) { hud.hurt(player, e.sx, e.sz, false); sound.sfx('hurt'); shake = Math.max(shake, 0.12); } if (me.health < 28) radio.bark('low'); break;
    case 'shieldHit': hud.hurt(player, e.sx, e.sz, true); sound.sfx('shieldHit'); break;
    case 'shield': hud.toast(e.on ? 'SHIELD ON' : 'SHIELD OFF'); break;
    case 'death':
      player.vel.x = player.vel.y = player.vel.z = 0; player.jetting = false; shooter.drop(); lo.release();
      sound.sfx('death'); hud.banner(`KNOCKED OUT${e.killer ? `<br><small>by ${e.killer}</small>` : ''}`, 2, 'red'); radio.bark('down', Math.random() < 0.6);
      if (!match) { if (game.carrying) hud.feed('red flag returned'); game.carrying = false; game.state = 'ready'; }
      break;
    case 'respawn': if (over !== null) break; if (respawn()) { hud.toast(match ? 'BACK UP' : 'RESPAWNED AT BASE'); } else hud.banner('OUT OF TICKETS<br><small>your squad is on its own</small>', 3, 'red'); break;
    case 'station': if (S.kind === 'trial') break; sound.sfx('station'); hud.toast(matchMedia('(pointer: fine)').matches ? 'RESUPPLIED. Press I to change gear' : 'RESUPPLIED. Tap GEAR to change weapons', 2); break;
    case 'deploy': if (e.human) { sound.sfx('deploy'); hud.toast(e.moved ? 'SUPPLY STATION MOVED' : 'SUPPLY STATION DOWN: step on it to resupply or change gear', 2); } break;
    case 'msg': hud.toast(e.text); break;
    case 'respawned': camY = null; hud.toast('BACK UP'); break;
    case 'empty': sound.sfx('empty'); hud.toast('OUT OF AMMO: swap or resupply', 1.2); break;
    case 'bounce': sound.sfx('bounce'); break;
    // The newer toys
    case 'reflect': sound.sfx('reflect'); hud.toast(e.n > 1 ? `${e.n} SHOTS RETURNED` : 'SHOT RETURNED', 1); break;
    case 'shatter': if (near(e, 160) > 0) sound.sfx('shatter'); break;
    case 'slam': if (e.human) { sound.sfx('slam'); shake = Math.max(shake, 0.4); } break;
    case 'boost': if (e.human) { sound.sfx('boost'); shake = Math.max(shake, 0.2); } break;
    case 'decoy': if (e.human) sound.sfx('decoy'); break;
    case 'cloak': if (e.human) { sound.sfx('cloak'); hud.toast('CLOAKED: firing gives you away', 1.6); } break;
    case 'lampOn': if (e.human) sound.sfx('lampOn'); break;
    case 'lampBlock': if (near(e, 200) > 0) { sound.sfx('lampSave'); shake = Math.max(shake, 0.25); } break;
    case 'lampSave': radio.bark('lamp', true); break;
    case 'kestrel': if (e.human) sound.sfx('kestrel'); break;
    case 'marked': if (e.human) sound.sfx('marked'); break;
    case 'ember': sound.sfx('ember'); break;
    case 'laserLock': { const k = near(e, 30); if (k > 0) sound.sfx('laser', k); break; }
    case 'stompWind': { const k = near(e, 60); if (k > 0) sound.sfx('wind', k); break; }
    case 'stomp': { const k = near(e, 140); sound.sfx('stomp', k); shake = Math.max(shake, k * 0.7); break; }
    case 'chargeWind': { const k = near(e, 170); if (k > 0) sound.sfx('charge', k); break; }
    case 'lanternCall': sound.sfx('lantern', near(e, 120)); break;
    case 'spit': if (near(e, 150) > 0) sound.sfx('fire_flare'); break;
    case 'partBreak': sound.sfx(e.kind === 'lock' ? 'lockBreak' : 'midair'); shake = Math.max(shake, near(e, 160) * 0.8); if (e.human) hud.hitmark(true); hud.banner({ leg: 'LEG BROKEN<br><small>the core is open: hit it</small>', engine: `ENGINE OUT<br><small>${e.left} to go</small>`, lock: `LOCK BROKEN<br><small>${e.left ? `${e.left} to go` : 'hit the heart'}</small>` }[e.kind] || '', 1.8, 'gold'); break;
    case 'unitDeath': { const k = near(e, 260); if (k > 0) sound.boom(distTo(e), ['harrow', 'sledge', 'anchor'].includes(e.kind)); if (e.kind === 'anchor') { sky.flash = 1; shake = 1.4; } break; }
    case 'beat': sound.sfx('beat'); shake = Math.max(shake, 0.12); break;
    case 'beamHit': shake = Math.max(shake, near(e, 6) * 0.4); break;
    case 'heartOpen': hud.toast('THE HEART IS OPEN', 1.4); break;
    case 'hopped': sound.sfx('clean'); break;
    case 'cargoUp': sound.sfx('cargo'); if (e.actor === me) { hud.hint('throw', 5); hud.toast('YOU HAVE IT', 1.2); } break;
    case 'cargoThrow': if (e.actor === me) sound.sfx('throw'); break;
    case 'cargoHome': sound.sfx('capture'); break;
    case 'turned': hud.feed(`<b>${e.actor.name}</b> changed coats`, 'gold'); sound.sfx('station'); break;
    default: break;
  }
}

// Mission events: relays, stages, and everything the Director queues up.
function handleModeEvent(e) {
  if (!match) return;
  const att = me.team === match.mode.attTeam, L = e.obj ? e.obj.letter || e.obj.id : '';
  switch (e.type) {
    case 'progress': hud.progress(e); break;
    case 'armed': sound.sfx('grab'); hud.banner(`${L} ARMED<br><small>${att ? 'guard the charge!' : 'get on it and disarm!'}</small>`, 2.2, att ? 'gold' : 'red'); break;
    case 'disarmed': sound.sfx('station'); hud.banner(`${L} DISARMED`, 1.8, att ? 'red' : 'blue'); flow.onMode(e); break;
    case 'objDestroyed': { const d = Math.hypot(e.obj.x - player.pos.x, e.obj.z - player.pos.z); sound.boom(d, true); shake = Math.max(shake, Math.max(0, 1 - d / 200) * 0.6); hud.banner(`${L} DESTROYED`, 2, att ? 'gold' : 'red'); break; }
    case 'push': sound.sfx('wind', 0.8); hud.toast(`THEY ARE GOING FOR ${L}`, 2.2); break;
    case 'sector': sound.sfx('capture'); hud.banner(`SECTOR ${e.sector + 1}<br><small>${att ? 'push on: new spawn, more tickets' : 'fall back to the next line!'}</small>`, 3, att ? 'gold' : 'red'); break;
    case 'stage': if (started) { sound.sfx('start'); if (e.title) hud.banner(`${e.title}${e.sub ? `<br><small>${e.sub}</small>` : ''}`, 3, 'gold'); } else firstStage = e; break;
    case 'radio': radio.play(e.id); break;
    case 'banner': hud.banner(`${e.title}${e.sub ? `<br><small>${e.sub}</small>` : ''}`, e.secs, e.cls); break;
    case 'hint': hud.hint(e.id, e.id === 'beams' ? 9 : 7); break;
    case 'sky': sky.go(e.id, e.secs, e.tear, e.x ?? null, e.z ?? null); if (e.tear === true) storyView.tear(look.cloudX || 0, look.cloudZ || 0, 130, e.secs + 1, (look.cloudY || 250) + 60); if (WEATHER[e.id]) { combat.wind = WEATHER[e.id].wind; combat.openSky = ['clear', 'dusk', 'sunbreak', 'above', 'freed'].includes(e.id); } break;
    case 'quake': shake = Math.max(shake, e.n); if (e.flash) sky.flash = Math.max(sky.flash, e.flash); if (e.n >= 0.5) sound.sfx('stomp', Math.min(1, e.n)); break;
    case 'music': music.play(e.theme); break;
    case 'cine': if (!combat.dead) { input.releaseAll(); cine.play(e.shots); } break;
    case 'evac': storyView.evac(e.on, e.x, e.y, e.z); break;
    case 'walk': storyView.walk(e.on); break;
    case 'fall': storyView.fall(); break;
    case 'quiet': document.body.classList.add('quiet'); break;       // the end: only the snow and the radio
    case 'wave': sound.sfx('wind', 1); break;
    case 'waveClear': sound.sfx('capture'); break;
    case 'pick': picking = true; input.releaseAll(); if (document.pointerLockElement) document.exitPointerLock(); pickCard(e.cards, sound).then((i) => { picking = false; match.mode.choose(i); input.requestLock(); }); break;
    case 'gate': if (e.hit !== undefined) { sound.sfx(e.hit ? 'gate' : 'uiBad'); if (!e.hit) hud.banner('MISSED<br><small>+2 seconds</small>', 1.2, 'red'); } paintGates(e.i); break;
    case 'raceGo': sound.sfx('start'); break;
    case 'raceReset': paintGates(0); camY = null; break;
    case 'flag': {
      const ours = e.team === me.team, mine = e.who === me.id;
      sound.sfx({ take: ours ? 'uiBad' : 'grab', drop: 'throw', return: 'station', cap: 'capture' }[e.what]);
      const T = { take: ours ? 'OUR FLAG IS GONE' : mine ? 'YOU HAVE THE FLAG' : 'WE HAVE THEIR FLAG', drop: ours ? 'OUR FLAG IS DOWN' : 'THEIR FLAG IS DOWN', return: ours ? 'OUR FLAG IS HOME' : 'THEY GOT IT BACK', cap: ours ? 'THEY SCORED' : 'WE SCORED' }[e.what];
      hud.banner(T, 1.8, (e.what === 'take' && !ours) || (e.what === 'cap' && !ours) || (e.what === 'return' && ours) ? 'gold' : 'red');
      break;
    }
    case 'end': if (over === null) { over = e.winner === me.team; hud.hint(null); endIn = Math.max(1.5, (over ? MISSION.outro : 3.5) || 3); } break;
    default: break;
  }
}
let firstStage = null, endIn = 0;      // endIn: seconds of story left before the results come up
function paintGates(i) { if (S.kind === 'trial') world.fields.gates.forEach((g, k) => { fields.setGate(k, k === i ? 0xffffff : k < i ? 0x4a5160 : 0xf2c14e, k === i ? 0x8fe9ff : k < i ? 0x4a5160 : 0xf2c14e); }); }

function finish(won) {
  if (resultsShown) return;
  resultsShown = true; running = false; input.releaseAll(); radio.clear(); cine.stop();
  if (document.pointerLockElement) document.exitPointerLock();
  if (S.join) save.pay(flow.pay);
  showResults({ S, won, match, me, flow, save, sound, music, go, after: async (M, next) => {
    $('results').classList.add('hidden');
    if (M.cutAfter) { save.d.seen[M.cutAfter] = true; save.write(); await playCut(M.cutAfter, { sound, music, theme: M.id === 9 || M.id === 3 ? 'end' : 'calm' }); }
    if (M.id === 9) { await playCredits({ music, stats: [`${save.d.stats.kills} knock-outs · ${save.totalStars} of 30 stars`, `Fastest: ${Math.round(save.d.stats.top * 3.6)} km/h`] }); location.href = location.pathname; return; }
    if (next) go.story(next.id, S.diff); else location.href = location.pathname;
  } });
}

// ---------------------------------------------------------------- particles that follow you
const col = (h) => new THREE.Color(h), C_JET = col(0x8fe9ff), C_JET2 = col(0xffd27a), C_SNOW = col(0xf4f7fb), C_DUST = col(THEME && THEME.plain ? THEME.plain : 0xd9d2bf), C_SUN = col(0xfff1a8), C_ICE = col(0xdff7ff);
const R = () => Math.random() - 0.5;
function spawnFx(dt) {
  const p = player.pos, v = player.vel, bx = Math.sin(player.yaw) * 0.45, bz = Math.cos(player.yaw) * 0.45, sun = flow.sun > 0;
  if (player.jetting) {
    const n = Math.ceil(dt * 120);
    for (let i = 0; i < n; i++) {
      // Spawn a frame "behind" so the puff cannot drift ahead of the first-person camera.
      const s = (i % 2 ? -0.16 : 0.16), lag = 0.6 * dt + 0.02, x = p.x + bx + Math.cos(player.yaw) * s - v.x * lag, z = p.z + bz - Math.sin(player.yaw) * s - v.z * lag;
      jetFx.spawn(x, p.y + 0.7 - Math.max(0, v.y) * lag, z, v.x * 0.6 + R() * 2, v.y * 0.6 - 12 - Math.random() * 6, v.z * 0.6 + R() * 2, 0.35 + Math.random() * 0.2, 0.35, 1.1, sun ? C_SUN : Math.random() < 0.7 ? C_JET : C_JET2, 0.9, 0, 2.5);
    }
  }
  if (match) for (const b of match.bots) {
    if (b.dead) continue;
    const q = b.p.pos;
    if (Math.abs(q.x - p.x) > 220 || Math.abs(q.z - p.z) > 220) continue;
    if (b.p.jetting) jetFx.spawn(q.x + Math.sin(b.p.yaw) * 0.45, q.y + 0.7, q.z + Math.cos(b.p.yaw) * 0.45, b.p.vel.x * 0.6, b.p.vel.y * 0.6 - 12, b.p.vel.z * 0.6, 0.3, 0.35, 1, b.team === 'red' ? C_JET2 : C_JET, 0.9, 0, 2.5);
    if (b.p.skiing && b.p.grounded && b.p.hSpeed > 16 && Math.random() < 0.7) dustFx.spawn(q.x + R(), q.y + 0.2, q.z + R(), R() * 4, 3 + Math.random() * 3, R() * 4, 0.6, 0.5, 1.8, C_SNOW, 0.75, 8, 1.5);
  }
  const sp = player.speed;
  if (player.grounded && player.skiing && sp > 10) {
    const h = terrain.sample(p.x, p.z, tmpN), snow = h > SNOW_LINE - 14 && tmpN.y > 0.58, ice = player.ice > 0 || player.slick > 0, c = sun ? C_SUN : ice ? C_ICE : snow || (THEME && look.themeId === 'ice') ? C_SNOW : C_DUST;
    // In first person the spray leaves from behind your boots, so it never fills the view.
    const fpv = !thirdPerson, bk = fpv ? 1.5 + sp * 0.03 : 0, dx = fpv ? (v.x / sp) * bk : 0, dz = fpv ? (v.z / sp) * bk : 0;
    for (let i = 0, n = Math.min(5, Math.ceil(sp / 16)); i < n; i++) dustFx.spawn(p.x - dx + R() * 1.2, p.y + 0.15, p.z - dz + R() * 1.2, -v.x * 0.15 + R() * 4, 2 + Math.random() * 3 + sp * 0.04, -v.z * 0.15 + R() * 4, 0.5 + Math.random() * 0.4, 0.4, 1.4, c, 0.85, 9, 1.5);
  }
  if (player.grind) for (let i = 0; i < 3; i++) jetFx.spawn(p.x + R() * 0.4, p.y, p.z + R() * 0.4, v.x * 0.5 + R() * 9, 2 + Math.random() * 6, v.z * 0.5 + R() * 9, 0.3, 0.22, 0.04, C_JET2, 1, 22, 0);
  if (player.gliding) jetFx.spawn(p.x + bx * 2 + R() * 2, p.y + 1.4, p.z + bz * 2 + R() * 2, v.x * 0.3, v.y * 0.3, v.z * 0.3, 0.5, 0.16, 0.02, C_ICE, 0.7, 0, 0);
  if (sun) jetFx.spawn(p.x + bx * 2 + R(), p.y + Math.random() * 1.6, p.z + bz * 2 + R(), v.x * 0.4, 1, v.z * 0.4, 0.6, 0.4, 0.05, C_SUN, 0.9, 0, 0);
}
function landFx(impact) {
  const p = player.pos;
  for (let i = 0, n = Math.min(24, Math.floor(impact)); i < n; i++) { const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * impact * 0.3; dustFx.spawn(p.x, p.y + 0.2, p.z, Math.cos(a) * s, 1 + Math.random() * 3, Math.sin(a) * s, 0.5 + Math.random() * 0.3, 0.6, 1.8, C_DUST, 0.8, 6, 3); }
}

// Rings, pads, vents, cables and landings: sound and sparkle.
let lastGrind = false, emptyLight = 0;
function playerFeel() {
  const E = player.events;
  if (E.jump) sound.sfx('jump');
  if (E.land > 7) { sound.sfx('land', E.land); landDip = Math.min(0.45, E.land * 0.012); if (E.land > 12) landFx(E.land); }
  if (E.gate) { if (S.kind !== 'trial') sound.sfx('gate'); fields.passed(E.gate); shake = Math.max(shake, 0.12); }
  if (E.pad) { sound.sfx('pad'); shake = Math.max(shake, 0.2); }
  if (E.vent) sound.sfx('vent');
  const g = !!player.grind; if (g !== lastGrind) { sound.sfx(g ? 'grindOn' : 'grindOff'); lastGrind = g; }
}
function handleFlow() {
  for (const e of flow.take()) {
    if (e.type === 'medal') { hud.medal(e.name, e.n); sound.sfx('medal'); if (e.id === 'fast') radio.bark('fast'); } else if (e.type === 'clean') { sound.sfx('clean'); if (Math.random() < 0.12) radio.bark('clean'); } else if (e.type === 'sunrun') {
      if (match && match.isClient) match.sendSun(e.on);
      if (e.on) { sound.sfx('sunrun'); hud.banner('SUNRUN', 1.6, 'gold'); sky.flash = Math.max(sky.flash, 0.3); radio.bark('sunrun', true); } else sound.sfx('sunEnd');
    }
  }
}
// Signal logs: ski within reach and it is yours.
let logT = 0;
function findLogs() {
  if (!world.logs || !world.logs.length || combat.dead) return;
  for (const l of [...world.logs]) {
    if (Math.hypot(l.x - player.pos.x, l.y - player.pos.y - 0.9, l.z - player.pos.z) > 4.2) continue;
    world.logs.splice(world.logs.indexOf(l), 1); fields.hideLog(l.id); save.findLog(l.id); sound.sfx('log');
    const q = story.log(l.id), box = $('lognote');
    box.innerHTML = `<small>SIGNAL LOG ${save.d.logs.length}/${story.logIds.length}</small><b>${esc(q.title)}</b><p>${esc(q.text)}</p>`; box.className = 'show'; logT = 9;
  }
}

function stepMatch(dt) {
  const r = match.update(dt);
  if (lobby.host) lobby.host.tick(dt, r.combat, r.mode);
  if (match.bots.length + 1 + (match.remotes ? match.remotes.length : 0) !== view.actorModels.size + 1) syncModels();
  for (const e of r.combat) handleCombatEvent(e);
  for (const e of r.mode) handleModeEvent(e);
}

// ---------------------------------------------------------------- loop
let last = performance.now(), t = 0, perfAcc = 0, perfFrames = 0, perfClock = 0, hookT = 0;
const _ab = new THREE.Vector3();
const lookDir = () => { const f = camera.getWorldDirection(_ab); return { x: f.x, y: f.y, z: f.z }; };

function play(dt) {
  const raw = input.read(dt), client = match && match.isClient;
  if (raw.pause) { pause(); return; }
  // While a film runs your trooper keeps gliding, but your thumbs do nothing.
  const inp = cine.on ? { ...raw, moveX: 0, moveY: 0, lookX: 0, lookY: 0, jet: false, jump: false, hold: false, fire: false, item: false, pack: false, next: false, select: -1, reset: false, loadout: false, view: false } : raw;
  if (inp.view) thirdPerson = !thirdPerson;
  if (inp.reset) {
    if (client) match.suicide(); else if (S.kind === 'trial') { respawn(); hud.banner('AGAIN', 0.8); } else if (match) { if (!combat.dead && over === null) combat.hurt(me, 9999, player.pos.x, player.pos.y, player.pos.z); } else { respawn(); hud.banner('RESET', 1); }
  }
  if (inp.loadout) { if (combat.onStation && !combat.dead) openLoadout(); else hud.toast('STAND ON A SUPPLY STATION TO CHANGE GEAR'); }
  if (inp.next) { lo.cycle(1); sound.sfx('swap'); }
  if (inp.select >= 0) { lo.select(inp.select); sound.sfx('swap'); }
  if (!combat.dead) {
    if (inp.item) {                                  // throw what you carry, or use your pack
      const d = lookDir();
      if (client) match.usePack(d); else if (combat.cargo && combat.cargo.by === me) match.throwCargo(me, d); else combat.usePack(me, d);
    }
    if (inp.pack) { const c = camera.position, o = { x: c.x, y: c.y, z: c.z }; if (client) match.ability(o, lookDir()); else combat.useAbility(me, o, lookDir()); }
  }
  if (SET.assist !== false && !input.locked) shooter.assist(dt, inp);
  player.yaw -= inp.lookX; player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - inp.lookY));
  if (!combat.dead) {
    if (S.kind === 'trial' && !match.mode.race.run) inp.jet = inp.jet && Math.hypot(inp.moveX, inp.moveY) > 0;
    player.update(dt, inp, world, terrain);
    shooter.update(dt, inp);
  } else { for (const k of Object.keys(player.events)) player.events[k] = typeof player.events[k] === 'number' ? 0 : null; hud.charge(-1); }
  flow.update(dt, player); handleFlow();
  if (match) stepMatch(dt); else for (const e of combat.update(dt)) handleCombatEvent(e);
  playerFeel(); findLogs();
  if (logT > 0) { logT -= dt; if (logT <= 0) $('lognote').className = ''; }
  if (game && !combat.dead) for (const e of game.update(dt, player)) {
    if (e.type === 'start') sound.sfx('start');
    if (e.type === 'grab') { sound.sfx('grab'); hud.banner(`FLAG TAKEN <b>${fmtTime(e.split)}</b><br><small>get it home!</small>`, 2.2, 'red'); }
    if (e.type === 'capture') { sound.sfx('capture'); if (e.isBest) sound.sfx('best'); hud.banner(`CAPTURED <b>${fmtTime(e.time)}</b><br><small>${e.isBest ? 'NEW BEST RUN!' : `best ${fmtTime(game.best)}`}</small>`, 3.2, e.isBest ? 'gold' : 'blue'); }
  }
  spawnFx(dt);
}

function drawFlags(dt) {
  const F = match && match.mode.flags;
  for (const k of ['blue', 'red']) {
    const f = flags[k];
    let by = null, x = f.home.x, y = f.home.y, z = f.home.z;
    if (F) { by = F[k].by; if (F[k].at !== 'home') { x = F[k].x; y = F[k].y + (by ? 0 : 0.1); z = F[k].z; } } else if (k === 'red' && game && game.carrying) by = me;
    if (by) { const P = by.p, bx = Math.sin(P.yaw), bz = Math.cos(P.yaw); f.group.position.set(P.pos.x + bx * 0.55, P.pos.y + 0.2, P.pos.z + bz * 0.55); f.group.rotation.y = P.yaw - Math.PI / 2; f.group.visible = by !== me || thirdPerson; f.beam.visible = by !== me; f.update(t, P.speed); } else { f.group.position.set(x, y, z); f.group.rotation.y = 0; f.group.visible = true; f.beam.visible = true; f.update(t); }
  }
}
let ghostData = null;
if (S.kind === 'trial') { const b = save.best(`trial:${MISSION.trial.id}`); if (b && b.ghost) ghostData = b.ghost; paintGates(0); }
function ghostNow() {
  if (!ghostData || !match.mode.race.run) return null;
  const f = match.mode.race.t * 20, i = Math.floor(f) * 4, k = f - Math.floor(f), g = ghostData;
  return i + 7 < g.length ? { x: g[i] + (g[i + 4] - g[i]) * k, y: g[i + 1] + (g[i + 5] - g[i + 1]) * k, z: g[i + 2] + (g[i + 6] - g[i + 2]) * k, yaw: g[i + 3] } : null;
}

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.05) dt = 0.05; if (dt <= 0) dt = 1 / 60;
  const real = dt;
  if (slowT > 0) { slowT -= dt; dt *= 0.42; }                 // a breath of slow motion on a midair
  if (HUB) { t += dt; if (sound.ctx) { music.init(sound.ctx, sound.out, sound.noiseBuf); music.play('menu'); music.update(dt, 0.15); } } else if (running && !loUI.isOpen && !picking) {
    t += dt; if (intro > 0) intro = Math.max(0, intro - real / 1.7);
    if (firstStage) { const e = firstStage; firstStage = null; handleModeEvent(e); }
    play(dt); radio.update(real);
    const foes = match ? match.bots.some((b) => !b.dead && b.team !== me.team && Math.abs(b.p.pos.x - player.pos.x) + Math.abs(b.p.pos.z - player.pos.z) < 150) : false;
    music.update(real, Math.min(1, 0.22 + flow.v * 0.0035 + (flow.sun > 0 ? 0.35 : 0) + (foes || me.lastHurt < 5 ? 0.3 : 0) + Math.min(0.2, combat.units.length * 0.05) + player.speed * 0.0025));
  } else if (match && lobby.online && started) { stepMatch(dt); music.update(real, 0.2); }   // with friends the world does not stop for a menu
  lobby.tick();
  if (endIn > 0 && (running || lobby.online)) { endIn -= real; if (endIn <= 0) finish(over); }

  if (flagsOn) drawFlags(dt);
  model.group.visible = !HUB && (thirdPerson || intro > 0.25 || cine.on) && !combat.dead; model.update(player, t); if (model.setClass) model.setClass(lo.cls);
  const fp = !HUB && !thirdPerson && !combat.dead && intro <= 0.25 && !cine.on;
  view.update(dt, t, player, lo, fp);
  storyView.update(dt, t, me, fp);
  fields.update(dt, t);
  ghost.set(game && !match && game.state === 'running' && !HUB ? game.ghostAt(game.t) : match && match.mode.race ? ghostNow() : null);
  updateCamera(dt, t);
  if (world.light && S.kind === 'story') sky.squeeze = 0.55 + 0.45 * (world.light.r / 340);
  sky.update(dt, t, camera, HUB ? { pos: camera.position } : player, { running, wind: combat.wind });
  if (enemySpire) enemySpire.userData.glow.color.setHex(Math.sin(t * 2) > 0.6 ? 0xff6a5a : 0xff3b30);
  if (ground.userData.uSeam) ground.userData.uSeam.value = (0.85 + Math.sin(t * 1.6) * 0.25) * (storyView.falling ? Math.max(0.06, 1 - storyView.falling.t / 10) : 1);
  sound.quakeV = combat.chaser ? Math.max(0.05, 0.75 - (combat.chaser.gap || 120) / 260) : 0;

  jetFx.update(dt); dustFx.update(dt); streaks.update(camera.position, HUB ? { x: 0, y: 0, z: 0 } : player.vel, HUB ? 0 : player.speed);
  FX_SHARED.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));

  if (!HUB) {
    // Standing in a strike zone, or outside the light when it matters?
    let zone = false;
    for (const s of combat.strikes) if (s.team !== me.team && Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < s.r + 1.5) { zone = true; break; }
    hud.danger(zone && !combat.dead);
    if (world.light && combat.overcast && Math.hypot(player.pos.x - world.light.x, player.pos.z - world.light.z) > world.light.r + 6) { emptyLight += real; if (emptyLight > 1.5) { emptyLight = -4; hud.toast('YOU ARE OUT OF THE LIGHT', 1.6); } }
    hud.update(real, player, S.kind === 'flag' ? game : null, camera, THREE, combat, lo);
    hud.flow(flow.frac, flow.sun > 0);
    if (match) hud.rush(real, match, camera, THREE);
    hud.lead(camera, THREE, combat, player, lo);
    hud.lockMarks(camera, THREE, lo.locks);
    // Scout: probe the Skyhook a few times a second so the crosshair says if it will bite.
    hookT -= real;
    if (hookT <= 0) {
      hookT = 0.1;
      const k = CLASSES[lo.cls];
      if (k.ability === 'skyhook' && !combat.dead && running) {
        if (me.hook) hud.hookHint('RELEASE: tap SKYHOOK', true); else { const h = combat.hookProbe(camera.position, camera.getWorldDirection(_ab), k.hookRange, me); hud.hookHint(h ? `HOOK ${Math.round(h.dist)} m` : 'OUT OF RANGE', !!h); }
      } else hud.hookHint(null);
    }
    sound.update(player, player.grounded);
  }
  renderer.render(scene, camera);

  // Adaptive resolution: step down if we cannot hold about 50 frames a second.
  if (running && (SET.quality || 'auto') === 'auto') {
    perfAcc += real; perfFrames++; perfClock += real;
    if (perfClock > 2.5) { if (perfAcc / perfFrames > 1 / 50 && qLevel < QUALITY.length - 1 && t > 4) { qLevel++; resize(); } perfAcc = 0; perfFrames = 0; perfClock = 0; }
  }
}
requestAnimationFrame(frame);
$('loading').remove();
// Handy for poking at things from a desktop console, and for the tests.
window.__rr = { player, combat, lo, game, world, match, me, flow, sky, radio, view, storyView, sound, music, save, S, hub, hud, cine, scene, camera, renderer, input, resume, finish, handleModeEvent, handleCombatEvent, set third(v) { thirdPerson = v; }, terrain };
