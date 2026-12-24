// Custom maps: the file format, terrain presets, sculpting, and the world builder.
// Pure JS (no Three.js) so the game, the editor, the host and tests share it.
//
// A map is plain JSON:
//   { v, id, name, author, brief, preset, seed, weather, tickets, allies, enemies, skill,
//     trees, rocks, snowLine, delta, objects: [...] }
// delta    = sculpted height on top of the preset, per terrain grid cell, in 0.1 m steps,
//            run-length encoded (see encodeDelta).
// objects  = { t, x, z, yaw, s?, team? }. t is one of OBJ_TYPES below. s = sector (0-based).

import { CFG } from './config.js';
import { makeNoise2D, mulberry32 } from './noise.js';
import { Terrain, highlandBase } from './terrain.js';
import { COLORS, box, slab, placePieces, rotYXZ } from './world.js';
import { makeGate, makePad, makeLiftPad, pylon, LIFT_H } from './mapkit.js';
import { emptyFields, makeCable } from './fields.js';
import {
  baseHeight as spineBase, bunker, tower, fortress, spawnPad, local,
  BUNKER_OBJ, BUNKER_TURRETS, TOWER_OBJ, TOWER_TURRETS, FORT_OBJ, FORT_TURRETS,
} from './rushmap.js';

export const MAP_VERSION = 1;
export const GRID_N = CFG.world.segments + 1;
const CELL = CFG.world.size / CFG.world.segments;
const HALF = CFG.world.size / 2;
export const MAX_SECTORS = 4;
export const MAX_OBJECTIVES_PER_SECTOR = 3;
const LETTERS = 'ABC';

// ------------------------------------------------------------------ terrain presets
const gauss = (d, s) => Math.exp(-(d * d) / (2 * s * s));
function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function fbm(noise, x, z, oct) {
  let a = 1, f = 1, s = 0, n = 0;
  for (let o = 0; o < oct; o++) { s += a * noise(x * f, z * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
// Mountains past the edges keep everyone in the play area.
function rim(x, z, bx, bz, noise) {
  const ax = Math.min(1.5, Math.max(0, Math.abs(x) - bx) / 280);
  const az = Math.min(1.5, Math.max(0, Math.abs(z) - bz) / 240);
  const k = ax * ax + az * az;
  return k * 175 + (k > 0 ? Math.abs(fbm(noise, x * 0.008, z * 0.008, 2)) * Math.sqrt(k) * 60 : 0);
}

export const PRESETS = {
  rolling: {
    name: 'Rolling hills', desc: 'Seeded hills and ridges, good for skiing everywhere.', seeded: true, bounds: { x: 560, z: 860 },
    make(seed) {
      const a = makeNoise2D(seed), b = makeNoise2D(seed + 1), c = makeNoise2D(seed + 2);
      return (x, z) => {
        let h = 24 + fbm(a, x * 0.0031, z * 0.0031, 4) * 62;
        const r = 1 - Math.abs(b(x * 0.0045, z * 0.0038));
        h += r * r * r * 34 - 10;
        h += c(x * 0.03, z * 0.03) * 1.1;
        return h + rim(x, z, 560, 860, c);
      };
    },
  },
  plains: {
    name: 'Open plains', desc: 'Gentle ground: sculpt your own hills and ramps.', seeded: true, bounds: { x: 600, z: 880 },
    make(seed) {
      const a = makeNoise2D(seed), c = makeNoise2D(seed + 2);
      return (x, z) => 16 + fbm(a, x * 0.0025, z * 0.0025, 3) * 16 + c(x * 0.03, z * 0.03) * 0.8 + rim(x, z, 600, 880, c);
    },
  },
  canyon: {
    name: 'Canyon run', desc: 'A winding valley between steep walls, north to south.', seeded: true, bounds: { x: 520, z: 880 },
    make(seed) {
      const a = makeNoise2D(seed), b = makeNoise2D(seed + 1), c = makeNoise2D(seed + 2);
      return (x, z) => {
        const mid = b(z * 0.0016, 3.7) * 170;
        const d = Math.abs(x - mid);
        let h = 14 + 130 * smoothstep(70, 260, d) + fbm(a, x * 0.004, z * 0.004, 3) * 26;
        h += 40 * gauss(z - 300, 60) * (1 - smoothstep(60, 200, d)) + 34 * gauss(z + 300, 60) * (1 - smoothstep(60, 200, d));
        return h + c(x * 0.03, z * 0.03) * 1.0 + rim(x, z, 520, 880, c);
      };
    },
  },
  spine: {
    name: 'Spine Valley', desc: 'The campaign valley, without its bases. Fixed layout.', seeded: false, bounds: { x: 430, z: 900 },
    make() { return spineBase; },
  },
  highland: {
    name: 'Highland Valley', desc: 'The Flag Run highlands, without its bases. Fixed layout.', seeded: false, bounds: { x: 420, z: 690 },
    make() { return highlandBase; },
  },
};
export const PRESET_ORDER = ['rolling', 'plains', 'canyon', 'spine', 'highland'];

// ------------------------------------------------------------------ object types
// flat: [r0, r1, offsetZ] ground levelled under it (offsetZ in local space, for towers' ramps).
export const OBJ_TYPES = {
  bunker:   { name: 'Bunker uplink', group: 'objective', flat: [28, 58, 0], hint: 'Objective. Arm it at the console inside. Faces its open front.' },
  tower:    { name: 'Tower uplink', group: 'objective', flat: [40, 70, 18], hint: 'Objective on a tall tower with a long launch ramp.' },
  fortress: { name: 'Fortress reactor', group: 'objective', flat: [46, 88, 0], hint: 'Big objective: a walled reactor with two gates.' },
  att:      { name: 'Attacker spawn', group: 'spawn', flat: [18, 42, 0], hint: 'Where attackers redeploy while this sector is live. Sector 1 is their HQ.' },
  def:      { name: 'Defender spawn', group: 'spawn', flat: [16, 36, 0], hint: 'Where defenders redeploy while this sector is live.' },
  turret:   { name: 'Turret', group: 'defense', flat: [6, 14, 0], hint: 'Defender turret, live with its sector.' },
  station:  { name: 'Supply station', group: 'defense', flat: [6, 14, 0], hint: 'Heal, reload and change gear. Set its team.' },
  ramp:     { name: 'Ski ramp', group: 'prop', flat: null, hint: 'A kicker: ski up it, launch off the high end.' },
  wall:     { name: 'Wall', group: 'prop', flat: null, hint: 'Cover. 24 m long.' },
  block:    { name: 'Platform', group: 'prop', flat: null, hint: 'A 14 m concrete block to stand and fight on.' },
  perch:    { name: 'Jump tower', group: 'prop', flat: [14, 30, 0], hint: 'A tall tower with a launch ramp, no objective.' },
  gate:     { name: 'Boost ring', group: 'toy', flat: null, hint: 'Go through it for a shove, the way it faces.' },
  vent:     { name: 'Warm vent', group: 'toy', flat: null, hint: 'Rising air: step in and it carries you up.' },
  pad:      { name: 'Launch pad', group: 'toy', flat: null, hint: 'Throws you up and forwards, the way it faces.' },
  lift:     { name: 'Ski lift', group: 'toy', flat: null, hint: 'Pylons and a cable to ride, 225 m the way it faces.' },
  rock:     { name: 'Boulder', group: 'nature', flat: null, hint: 'One big rock.' },
  grove:    { name: 'Tree grove', group: 'nature', flat: null, hint: 'A cluster of pines.' },
};
export const OBJ_ORDER = ['bunker', 'tower', 'fortress', 'att', 'def', 'turret', 'station', 'gate', 'vent', 'pad', 'lift', 'ramp', 'wall', 'block', 'perch', 'rock', 'grove'];
export const needsSector = (t) => OBJ_TYPES[t].group === 'objective' || OBJ_TYPES[t].group === 'spawn' || t === 'turret';

// ------------------------------------------------------------------ new map
export function newMap(opts = {}) {
  const seed = opts.seed ?? Math.floor(Math.random() * 1e6);
  const m = {
    v: MAP_VERSION, id: makeId(), name: opts.name || 'New map', author: opts.author || '', brief: '',
    preset: opts.preset || 'rolling', seed, weather: 'clear',
    tickets: 60, allies: 3, enemies: 4, skill: 0.55, trees: 1, rocks: 1, snowLine: 120,
    delta: [], objects: [],
    created: Date.now(), updated: Date.now(),
  };
  // A playable two-sector starter layout: attackers push from south (+Z) to north.
  const o = (t, x, z, s, yaw = 0, extra = {}) => m.objects.push({ t, x, z, yaw, ...(s !== undefined ? { s } : {}), ...extra });
  o('att', 0, 640, 0);
  o('def', 0, 120, 0, Math.PI);
  o('bunker', -150, 300, 0, 0.1);
  o('tower', 160, 260, 0, -0.15);
  o('att', 0, 60, 1);
  o('def', 20, -560, 1, Math.PI);
  o('bunker', 140, -280, 1, -0.1);
  o('fortress', -60, -380, 1, 0);
  o('turret', -30, -330, 1, 0);
  o('ramp', 0, 420, undefined, 0);
  return m;
}
export function makeId() { return Math.random().toString(36).slice(2, 10); }

// ------------------------------------------------------------------ heights
// Base heights for a preset (cached per preset+seed: the editor sculpts on top).
const baseCache = new Map();
export function baseGrid(map) {
  const P = PRESETS[map.preset] || PRESETS.rolling;
  const key = `${map.preset}:${P.seeded ? map.seed : 0}`;
  let g = baseCache.get(key);
  if (g) return g;
  const fn = P.make(map.seed | 0);
  g = new Float32Array(GRID_N * GRID_N);
  for (let j = 0; j < GRID_N; j++) {
    const z = -HALF + j * CELL;
    for (let i = 0; i < GRID_N; i++) g[j * GRID_N + i] = fn(-HALF + i * CELL, z);
  }
  if (baseCache.size > 6) baseCache.clear();
  baseCache.set(key, g);
  return g;
}

// Delta: Float32Array(GRID_N²) of metres  <->  run-length list of 0.1 m steps.
export function decodeDelta(list) {
  const d = new Float32Array(GRID_N * GRID_N);
  if (!Array.isArray(list)) return d;
  let k = 0;
  for (let i = 0; i + 1 < list.length; i += 2) {
    k += list[i] | 0;
    if (k >= d.length) break;
    d[k++] = (list[i + 1] | 0) / 10;
  }
  return d;
}
export function encodeDelta(d) {
  const out = [];
  let zeros = 0;
  for (let k = 0; k < d.length; k++) {
    const q = Math.round(d[k] * 10);
    if (q === 0) { zeros++; continue; }
    out.push(zeros, Math.max(-32000, Math.min(32000, q)));
    zeros = 0;
  }
  return out;
}

export function gridIndex(x, z) {
  const i = Math.round((x + HALF) / CELL), j = Math.round((z + HALF) / CELL);
  return [Math.max(0, Math.min(GRID_N - 1, i)), Math.max(0, Math.min(GRID_N - 1, j))];
}
export const gridX = (i) => -HALF + i * CELL;
export const gridZ = (j) => -HALF + j * CELL;
export const CELL_SIZE = CELL;

function bilinear(g, x, z) {
  let fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
  fx = Math.max(0, Math.min(GRID_N - 1.001, fx)); fz = Math.max(0, Math.min(GRID_N - 1.001, fz));
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
  const a = g[j * GRID_N + i], b = g[j * GRID_N + i + 1], c = g[(j + 1) * GRID_N + i], d = g[(j + 1) * GRID_N + i + 1];
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

// Flat pads for objects that need level ground. Returns [{x, z, r0, r1, h}].
export function flatsFor(map, sculpted) {
  const out = [];
  for (const o of map.objects) {
    const T = OBJ_TYPES[o.t];
    if (!T || !T.flat) continue;
    let [r0, r1, oz] = T.flat;
    if (o.t === 'att' && o.s === 0) { r0 = 28; r1 = 62; }   // the attackers' HQ is bigger
    const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0);
    const x = o.x + oz * s, z = o.z + oz * c;
    out.push({ x, z, r0, r1, h: bilinear(sculpted, x, z) + (o.t === 'att' && o.s === 0 ? 3 : 0) });
  }
  return out;
}

// Final heights = preset + sculpt, with pads levelled under structures.
// `out` may be passed to reuse an array (the editor does every brush tick).
export function mapHeights(map, delta = decodeDelta(map.delta), out = null) {
  const base = baseGrid(map);
  const h = out || new Float32Array(base.length);
  for (let k = 0; k < h.length; k++) h[k] = base[k] + delta[k];
  const flats = flatsFor(map, h);
  for (const f of flats) {
    const i0 = Math.max(0, Math.floor((f.x - f.r1 + HALF) / CELL)), i1 = Math.min(GRID_N - 1, Math.ceil((f.x + f.r1 + HALF) / CELL));
    const j0 = Math.max(0, Math.floor((f.z - f.r1 + HALF) / CELL)), j1 = Math.min(GRID_N - 1, Math.ceil((f.z + f.r1 + HALF) / CELL));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(gridX(i) - f.x, gridZ(j) - f.z);
        if (d > f.r1) continue;
        const w = 1 - smoothstep(f.r0, f.r1, d);
        const k = j * GRID_N + i;
        h[k] = h[k] * (1 - w) + f.h * w;
      }
    }
  }
  return h;
}

export function mapTerrain(map) { return Terrain.fromArray(mapHeights(map)); }

// ------------------------------------------------------------------ validation
export function sectorsOf(map) {
  let n = 0;
  for (const o of map.objects) if (needsSector(o.t) && Number.isInteger(o.s)) n = Math.max(n, o.s + 1);
  return n;
}

export function validateMap(map) {
  const errors = [], warnings = [];
  const n = sectorsOf(map);
  if (!n) errors.push('Place at least one objective (bunker, tower or fortress) with an attacker and defender spawn.');
  for (let s = 0; s < n; s++) {
    const objs = map.objects.filter((o) => o.s === s && OBJ_TYPES[o.t].group === 'objective');
    const att = map.objects.filter((o) => o.s === s && o.t === 'att');
    const def = map.objects.filter((o) => o.s === s && o.t === 'def');
    const L = `Sector ${s + 1}`;
    if (!objs.length) errors.push(`${L} has no objective.`);
    if (objs.length > MAX_OBJECTIVES_PER_SECTOR) errors.push(`${L} has ${objs.length} objectives (max ${MAX_OBJECTIVES_PER_SECTOR}).`);
    if (!att.length) errors.push(`${L} has no attacker spawn.`);
    if (!def.length) errors.push(`${L} has no defender spawn.`);
    if (att.length > 1) warnings.push(`${L} has ${att.length} attacker spawns; the first one is used.`);
    if (def.length > 1) warnings.push(`${L} has ${def.length} defender spawns; the first one is used.`);
    for (const o of objs) {
      const a = att[0];
      if (a && Math.hypot(a.x - o.x, a.z - o.z) < 60) warnings.push(`${L}: an objective is very close to the attacker spawn.`);
    }
  }
  const lim = HALF - 40;
  if (map.objects.some((o) => Math.abs(o.x) > lim || Math.abs(o.z) > lim)) errors.push('Something is outside the map edge.');
  return { ok: !errors.length, errors, warnings, sectors: n };
}

// ------------------------------------------------------------------ mission + world
export function customMission(map, role) {
  return {
    id: 'custom', custom: true, mapId: map.id, name: map.name || 'Custom map', role: role === 'defend' ? 'defend' : 'attack',
    weather: map.weather || 'clear', tickets: clampInt(map.tickets, 10, 300, 60),
    allies: clampInt(map.allies, 0, 7, 3), enemies: clampInt(map.enemies, 0, 8, 4),
    enemySkill: clampNum(map.skill, 0.2, 1, 0.55), allySkill: 0.65,
    brief: map.brief || `A custom map${map.author ? ` by ${map.author}` : ''}. ${role === 'defend' ? 'Hold every objective until the attackers run out of tickets.' : 'Arm every objective, sector by sector, and protect the charges.'}`,
  };
}
function clampInt(v, a, b, d) { v = Math.round(+v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; }
function clampNum(v, a, b, d) { v = +v; return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; }

// Prop builders (local space, forward = -Z).
function rampPieces() {
  const P = [];
  P.push(slab([0, 0.2, 13], [0, 7.5, -13], 4, 1.2, COLORS.metal));
  P.push(slab([3.75, 0.36, 13], [3.75, 7.66, -13], 0.25, 0.3, COLORS.hazard, { collide: false, ext: 0.2 }));
  P.push(slab([-3.75, 0.36, 13], [-3.75, 7.66, -13], 0.25, 0.3, COLORS.hazard, { collide: false, ext: 0.2 }));
  P.push(box([0, 3.4, -12], [3.6, 3.6, 1.2], COLORS.concreteDark));
  P.push(box([0, -1, 0], [4.4, 1.2, 14], COLORS.concreteDark));
  return P;
}
function wallPieces() {
  return [box([0, 3.5, 0], [12, 3.5, 1.2], COLORS.concrete), box([0, 7.1, 0], [12.1, 0.2, 1.3], COLORS.metal), box([0, -1, 0], [12, 1, 1.2], COLORS.concreteDark)];
}
function blockPieces() {
  return [box([0, 3.5, 0], [7, 4.5, 7], COLORS.concrete), box([0, 8.2, 0], [7.2, 0.2, 7.2], COLORS.metal),
    slab([0, 8, 7.2], [0, 0, 22], 2.6, 1, COLORS.metal)];
}

// Same world shape as buildRushWorld, so RushMode, bots and the renderer just work.
export function buildCustomWorld(terrain, map, attTeam, defTeam) {
  const pieces = [], objectives = [], turrets = [], stations = [], rocks = [], trees = [], fields = emptyFields();
  const TA = COLORS[attTeam], TD = COLORS[defTeam];
  const y0 = (x, z) => terrain.height(x, z);
  const nSec = Math.max(1, sectorsOf(map));
  const flats = flatsFor(map, terrain.h);
  const flatAt = (x, z) => { for (const f of flats) if (Math.hypot(f.x - x, f.z - z) < 1) return f.h; return y0(x, z); };

  // Objectives, numbered A/B/C per sector in placement order.
  const letterCount = {};
  for (const o of map.objects) {
    if (OBJ_TYPES[o.t] && OBJ_TYPES[o.t].group === 'objective' && Number.isInteger(o.s) && o.s < nSec) {
      const kind = o.t, yaw = o.yaw || 0;
      const n = letterCount[o.s] = (letterCount[o.s] || 0) + 1;
      if (n > MAX_OBJECTIVES_PER_SECTOR) continue;
      const letter = LETTERS[n - 1];
      const T = OBJ_TYPES[kind];
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      const fh = flatAt(o.x + T.flat[2] * sn, o.z + T.flat[2] * c);
      const f = { x: o.x, z: o.z, h: fh };
      const build = kind === 'bunker' ? bunker : kind === 'tower' ? tower : fortress;
      placePieces(build(TD), [f.x, f.h, f.z], yaw, pieces, 'rush');
      const objLocal = kind === 'bunker' ? BUNKER_OBJ : kind === 'tower' ? TOWER_OBJ : FORT_OBJ;
      const p = local(f, yaw, objLocal);
      const reactor = kind === 'fortress';
      objectives.push({
        id: `${o.s + 1}${letter}`, letter, sector: o.s, type: kind, yaw, x: p.x, y: p.y, z: p.z,
        he: reactor ? [4.4, 6.2, 4.4] : [1.3, 1.15, 0.8], hp: reactor ? 1600 : 900, team: defTeam,
        armPoint: reactor ? local(f, yaw, [0, 0, 6]) : { x: p.x, y: p.y - 1.1, z: p.z },
      });
      const tl = kind === 'bunker' ? BUNKER_TURRETS : kind === 'tower' ? TOWER_TURRETS : FORT_TURRETS;
      for (const t of tl) turrets.push({ ...local(f, yaw, t), team: defTeam, group: null, sector: o.s, respawnTime: 45 });
    }
  }
  for (const o of objectives) {
    if (o.type !== 'fortress') pieces.push({ ...box([o.x, o.y, o.z], o.he, COLORS.metal), m: rotYXZ(o.yaw), tag: 'console', invisible: true });
  }

  // Spawns: one per side per sector, each with its own station. They face their sector's objectives.
  const sectors = [];
  for (let s = 0; s < nSec; s++) {
    const objs = objectives.filter((o) => o.sector === s);
    const cx = objs.reduce((a, o) => a + o.x, 0) / Math.max(1, objs.length);
    const cz = objs.reduce((a, o) => a + o.z, 0) / Math.max(1, objs.length);
    const mk = (t, team) => {
      const so = map.objects.find((q) => q.t === t && q.s === s);
      if (!so) return null;
      const big = t === 'att' && s === 0;
      const y = flatAt(so.x, so.z);
      placePieces(spawnPad(team === attTeam ? TA : TD, big), [so.x, y, so.z], so.yaw || 0, pieces, 'rush');
      stations.push({ x: so.x, y, z: so.z, fixed: true, team });
      return { x: so.x, y, z: so.z, yaw: objs.length ? Math.atan2(-(cx - so.x), -(cz - so.z)) : so.yaw || 0 };
    };
    const att = mk('att', attTeam), def = mk('def', defTeam);
    sectors.push({ att: att || def || { x: 0, y: y0(0, 0), z: 0, yaw: 0 }, def: def || att || { x: 0, y: y0(0, 0), z: 0, yaw: 0 } });
  }

  // Everything else.
  const rnd = mulberry32((map.seed | 0) + 77);
  for (const o of map.objects) {
    const yaw = o.yaw || 0;
    if (o.t === 'turret') {
      const y = flatAt(o.x, o.z);
      placePieces([box([0, -0.4, 0], [3, 0.8, 3], COLORS.concreteDark)], [o.x, y, o.z], yaw, pieces, 'rush');
      turrets.push({ x: o.x, y: y + 0.4, z: o.z, team: defTeam, group: null, sector: Number.isInteger(o.s) ? Math.min(o.s, nSec - 1) : 0, respawnTime: 45 });
    } else if (o.t === 'station') {
      const y = flatAt(o.x, o.z);
      const team = o.team === 'def' ? defTeam : attTeam;
      placePieces([box([0, -0.4, 0], [3.4, 0.8, 3.4], COLORS.metal)], [o.x, y, o.z], yaw, pieces, 'rush');
      stations.push({ x: o.x, y: y + 0.4, z: o.z, fixed: true, team, yaw });
    } else if (o.t === 'ramp' || o.t === 'wall' || o.t === 'block') {
      const P = o.t === 'ramp' ? rampPieces() : o.t === 'wall' ? wallPieces() : blockPieces();
      placePieces(P, [o.x, y0(o.x, o.z), o.z], yaw, pieces, 'rush');
    } else if (o.t === 'gate') fields.gates.push(makeGate(y0, o.x, o.z, yaw));
    else if (o.t === 'vent') fields.vents.push({ x: o.x, y: y0(o.x, o.z), z: o.z, r: 7, h: 90, power: 27 });
    else if (o.t === 'pad') fields.pads.push(makePad(y0, o.x, o.z, yaw));
    else if (o.t === 'lift') {
      const tops = [0, 75, 150, 225].map((d) => { const x = o.x - Math.sin(yaw) * d, z = o.z - Math.cos(yaw) * d, y = y0(x, z); placePieces(pylon(LIFT_H), [x, y, z], yaw + Math.PI, pieces, 'rush'); return { x, y: y + LIFT_H + 0.25, z }; });
      const c = makeCable(tops); fields.cables.push(c); fields.pads.push(makeLiftPad(y0, c));
    } else if (o.t === 'perch') {
      placePieces(tower(COLORS.concreteDark), [o.x, flatAt(o.x, o.z), o.z], yaw, pieces, 'rush');
    } else if (o.t === 'rock') {
      const r = 7;
      rocks.push({ x: o.x, y: y0(o.x, o.z) - r * 0.35, z: o.z, r, rot: yaw, squash: 0.75 });
    } else if (o.t === 'grove') {
      const g = mulberry32(Math.round(o.x * 13 + o.z * 7));
      for (let k = 0; k < 9; k++) {
        const a = g() * Math.PI * 2, d = 3 + g() * 20;
        const x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
        const s = 0.8 + g() * 0.6, y = y0(x, z);
        trees.push({ x, y, z, s, r: 0.55 * s, top: y + 10 * s });
      }
    }
  }

  const boxes = [];
  for (const p of pieces) {
    if (!p.collide || p.shape !== 'box') continue;
    boxes.push({ c: p.c, he: p.he, m: p.m, br: Math.hypot(p.he[0], p.he[1], p.he[2]) });
  }

  // Scatter rocks and trees inside the play area, away from everything placed.
  const B = (PRESETS[map.preset] || PRESETS.rolling).bounds;
  const keepOut = [...flats.map((f) => ({ x: f.x, z: f.z, r: f.r1 })),
    ...map.objects.filter((o) => !OBJ_TYPES[o.t].flat).map((o) => ({ x: o.x, z: o.z, r: 26 }))];
  const clear = (x, z, r) => keepOut.every((k) => Math.hypot(x - k.x, z - k.z) > k.r + r);
  const nrm = { x: 0, y: 1, z: 0 };
  const rockN = [0, 70, 150][map.rocks ?? 1] || 0;
  for (let i = 0, n = 0; n < rockN && i < 4000; i++) {
    const x = (rnd() - 0.5) * 2 * B.x, z = (rnd() - 0.5) * 2 * B.z;
    const r = 1.2 + Math.pow(rnd(), 2.2) * 6;
    if (!clear(x, z, r)) continue;
    const y = terrain.sample(x, z, nrm);
    rocks.push({ x, y: y - r * 0.35, z, r, rot: rnd() * 6.28, squash: 0.6 + rnd() * 0.4 });
    n++;
  }
  const treeN = [0, 220, 480][map.trees ?? 1] || 0;
  for (let i = 0, n = 0; n < treeN && i < 8000; i++) {
    const gx = (rnd() - 0.5) * 2 * B.x, gz = (rnd() - 0.5) * 2 * B.z;
    const k = 3 + Math.floor(rnd() * 6);
    for (let q = 0; q < k && n < treeN; q++) {
      const x = gx + (rnd() - 0.5) * 50, z = gz + (rnd() - 0.5) * 50;
      if (!clear(x, z, 8)) continue;
      const y = terrain.sample(x, z, nrm);
      if (nrm.y < 0.86 || y > (map.snowLine || 120) + 10) continue;
      const s = 0.75 + rnd() * 0.7;
      trees.push({ x, y, z, s, r: 0.55 * s, top: y + 10 * s });
      n++;
    }
  }

  return {
    pieces: pieces.filter((p) => !p.invisible), boxes, rocks, trees, stations, objectives, sectors, fields,
    defense: { gens: [], turrets, drones: [] },
    flags: null,
    spawn: sectors[0].att,
    attTeam, defTeam,
    custom: true,
  };
}

// ------------------------------------------------------------------ storage + sharing
const INDEX_KEY = 'spires.maps';
const MAP_KEY = (id) => `spires.map.${id}`;

export function listMaps() {
  try { return JSON.parse(localStorage.getItem(INDEX_KEY)) || []; } catch { return []; }
}
export function loadMap(id) {
  try { const m = JSON.parse(localStorage.getItem(MAP_KEY(id))); return m ? normalizeMap(m) : null; } catch { return null; }
}
export function saveMap(map) {
  map.updated = Date.now();
  const json = JSON.stringify(map);
  localStorage.setItem(MAP_KEY(map.id), json);   // throws if storage is full: callers show it
  const idx = listMaps().filter((e) => e.id !== map.id);
  idx.unshift({ id: map.id, name: map.name, updated: map.updated, sectors: sectorsOf(map), preset: map.preset });
  localStorage.setItem(INDEX_KEY, JSON.stringify(idx));
  return json.length;
}
export function deleteMap(id) {
  try {
    localStorage.removeItem(MAP_KEY(id));
    localStorage.setItem(INDEX_KEY, JSON.stringify(listMaps().filter((e) => e.id !== id)));
  } catch { /* ignore */ }
}

// Fill in anything missing / clamp anything odd (imports, older versions, network).
export function normalizeMap(m) {
  if (!m || typeof m !== 'object') throw new Error('Not a map file.');
  const d = newMap({ seed: m.seed });
  const out = {
    ...d, ...m,
    preset: PRESETS[m.preset] ? m.preset : 'rolling',
    name: String(m.name || 'Custom map').slice(0, 40),
    author: String(m.author || '').slice(0, 30),
    brief: String(m.brief || '').slice(0, 400),
    delta: Array.isArray(m.delta) ? m.delta : [],
    objects: Array.isArray(m.objects) ? m.objects.filter((o) => o && OBJ_TYPES[o.t] && Number.isFinite(o.x) && Number.isFinite(o.z)).slice(0, 400)
      .map((o) => ({ t: o.t, x: +o.x, z: +o.z, yaw: +o.yaw || 0, ...(Number.isInteger(o.s) ? { s: Math.max(0, Math.min(MAX_SECTORS - 1, o.s)) } : {}), ...(o.team ? { team: o.team === 'def' ? 'def' : 'att' } : {}) }))
      : [],
  };
  out.id = String(out.id || makeId()).replace(/[^a-z0-9]/gi, '').slice(0, 16) || makeId();
  return out;
}

// Share codes: "SPM1:" + base64(gzip(json)) when the browser can compress, else "SPM0:" + base64(json).
export async function mapToCode(map) {
  const json = JSON.stringify(map);
  if (typeof CompressionStream !== 'undefined') {
    const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    return `SPM1:${b64(new Uint8Array(buf))}`;
  }
  return `SPM0:${b64(new TextEncoder().encode(json))}`;
}
export async function codeToMap(code) {
  code = String(code || '').trim();
  if (code.startsWith('{')) return normalizeMap(JSON.parse(code));
  const m = /^SPM([01]):([A-Za-z0-9+/=_-]+)$/.exec(code.replace(/\s+/g, ''));
  if (!m) throw new Error('That is not a Spires map code.');
  const bytes = unb64(m[2]);
  let json;
  if (m[1] === '1') {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open compressed map codes.');
    json = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  } else json = new TextDecoder().decode(bytes);
  return normalizeMap(JSON.parse(json));
}
function b64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
