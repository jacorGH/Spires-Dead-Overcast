// "Spine Valley" — the Rush campaign map.
// Attackers push north (from +Z toward -Z) through three sectors.
// Each sector has two objectives; ridges between sectors are the ski launch points.

import { makeNoise2D, mulberry32 } from './noise.js';
import { COLORS, box, cyl, slab, placePieces, rotYXZ } from './world.js';
import { Kit } from './mapkit.js';

const nA = makeNoise2D(91), nB = makeNoise2D(5150), nC = makeNoise2D(23);
const gauss = (d, s) => Math.exp(-(d * d) / (2 * s * s));
function fbm(noise, x, z, oct) {
  let a = 1, f = 1, s = 0, n = 0;
  for (let o = 0; o < oct; o++) { s += a * noise(x * f, z * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

export function baseHeight(x, z) {
  let h = 18;
  h += 105 * gauss(z - 830, 120);                                         // attacker HQ hill
  h += 64 * gauss(z - 150, 70) * (0.8 + 0.2 * Math.cos(x * 0.004));       // ridge 1
  h += 72 * gauss(z + 300, 80) * (0.8 + 0.2 * Math.sin(x * 0.005 + 1));   // ridge 2
  h += 48 * gauss(z + 610, 130);                                          // fortress rise
  h += fbm(nA, x * 0.0032 + 7, z * 0.0032, 3) * 30;
  h += nB(x * 0.011, z * 0.011) * 5 + nC(x * 0.03, z * 0.03) * 1.0;
  const ax = Math.min(1.5, Math.max(0, Math.abs(x) - 430) / 300);
  h += ax * ax * 190 + Math.abs(fbm(nC, x * 0.008, z * 0.008, 2)) * ax * 60;
  const an = Math.min(1.4, Math.max(0, -z - 790) / 190);
  h += an * an * 200 + Math.abs(fbm(nB, x * 0.009, z * 0.009, 2)) * an * 50;
  const as = Math.min(1.2, Math.max(0, z - 930) / 150);
  h += as * as * 120;
  return h;
}

// Places that need flat ground. h is filled in from the natural terrain.
const FLATS = {
  hq:    { x: 0, z: 820, r0: 40, r1: 85 },
  att1:  { x: 0, z: 160, r0: 18, r1: 42 },
  att2:  { x: 0, z: -290, r0: 18, r1: 42 },
  def0:  { x: 0, z: 240, r0: 16, r1: 36 },
  def1:  { x: 40, z: -200, r0: 16, r1: 36 },
  def2:  { x: 0, z: -748, r0: 18, r1: 40 },
  s1a:   { x: -150, z: 380, r0: 28, r1: 58 },
  s1b:   { x: 170, z: 345, r0: 40, r1: 70 },
  s2a:   { x: -130, z: -60, r0: 28, r1: 58 },
  s2b:   { x: 150, z: -95, r0: 40, r1: 70 },
  s3a:   { x: 0, z: -600, r0: 46, r1: 88 },
  s3b:   { x: -190, z: -520, r0: 28, r1: 58 },
};
for (const k in FLATS) FLATS[k].h = baseHeight(FLATS[k].x, FLATS[k].z);
FLATS.hq.h += 6;

export function rushHeight(x, z) {
  let h = baseHeight(x, z);
  for (const k in FLATS) {
    const f = FLATS[k];
    const d = Math.hypot(x - f.x, z - f.z);
    if (d > f.r1) continue;
    const w = 1 - smoothstep(f.r0, f.r1, d);
    h = h * (1 - w) + f.h * w;
  }
  return h;
}

// ---------------------------------------------------------------- structures
export function bunker(T) {
  const P = [];
  P.push(box([0, -1.2, -2], [14, 1.4, 14], COLORS.concreteDark));               // floor slab
  P.push(box([0, 3.6, -14], [14, 3.6, 1], COLORS.concrete));                    // back wall
  P.push(box([13, 3.6, -6], [1, 3.6, 8], COLORS.concrete));                     // side walls
  P.push(box([-13, 3.6, -6], [1, 3.6, 8], COLORS.concrete));
  P.push(box([0, 7.6, -7], [14, 0.4, 7.4], COLORS.concrete));                   // roof (back half)
  P.push(box([0, 6.2, -14.1], [14.05, 0.5, 1.05], T, { collide: false }));      // team trim
  for (const sx of [-1, 1]) P.push(box([sx * 14.06, 3.8, -6], [0.08, 2.6, 1.1], T, { collide: false })); // banners
  P.push(slab([0, 8, 0.3], [0, 0, 22], 3.2, 1.2, COLORS.metal));                // roof ramp (ski off it!)
  P.push(slab([3, 8.16, 0.3], [3, 0.16, 22], 0.25, 0.3, COLORS.hazard, { collide: false, ext: 0.2 }));
  P.push(slab([-3, 8.16, 0.3], [-3, 0.16, 22], 0.25, 0.3, COLORS.hazard, { collide: false, ext: 0.2 }));
  return P;
}
export const BUNKER_OBJ = [0, 1.1, -8];
export const BUNKER_TURRETS = [[-10, 8, -11], [10, 8, -11]];

export function tower(T) {
  const P = [];
  P.push(box([0, 9, 0], [5, 11, 5], COLORS.concrete));
  P.push(box([0, 20.4, 0], [8.5, 0.4, 8.5], COLORS.metal));
  P.push(box([0, 21.5, -8.1], [8.5, 0.7, 0.4], COLORS.concreteDark));
  P.push(box([0, 16, 0], [5.1, 0.8, 5.1], T, { collide: false }));
  P.push(box([0, 11, 5.08], [1.3, 3.4, 0.08], T, { collide: false }));            // banners
  P.push(box([5.08, 11, 0], [0.08, 3.4, 1.3], T, { collide: false }));
  P.push(box([-5.08, 11, 0], [0.08, 3.4, 1.3], T, { collide: false }));
  P.push(slab([0, 20.8, 8.5], [0, 0, 46], 4, 1.3, COLORS.metal));               // long launch ramp
  P.push(slab([3.75, 20.96, 8.5], [3.75, 0.16, 46], 0.25, 0.3, COLORS.hazard, { collide: false, ext: 0.2 }));
  P.push(slab([-3.75, 20.96, 8.5], [-3.75, 0.16, 46], 0.25, 0.3, COLORS.hazard, { collide: false, ext: 0.2 }));
  P.push(box([-9, 2, -6], [3, 2, 5], COLORS.concreteDark));                     // cover blocks
  P.push(box([9, 2, -6], [3, 2, 5], COLORS.concreteDark));
  return P;
}
export const TOWER_OBJ = [0, 21.9, -3];
export const TOWER_TURRETS = [[6.5, 20.8, -6.5]];

export function fortress(T) {
  const P = [];
  P.push(box([0, -1.2, 0], [30, 1.4, 30], COLORS.concreteDark));
  const R = 27, segs = 10;
  for (let i = 0; i < segs; i++) {
    if (i === 0 || i === 5) continue; // gates front and back
    const a = (i / segs) * Math.PI * 2;
    const yaw = a;
    const m = rotYXZ(yaw);
    const cx = Math.sin(a) * R, cz = Math.cos(a) * R;
    P.push({ ...box([cx, 4.5, cz], [8.6, 4.5, 1.4], COLORS.concrete), m });
    P.push({ ...box([cx, 9.2, cz], [8.7, 0.25, 1.5], T, { collide: false }), m });
    P.push({ ...box([cx + Math.sin(a) * 1.45, 5.6, cz + Math.cos(a) * 1.45], [1.2, 2.8, 0.08], T, { collide: false }), m }); // banner
  }
  // Reactor core (collider; the glowing core itself is drawn by the rush view).
  P.push(box([0, 6, 0], [4.2, 6, 4.2], COLORS.metal));
  // Ramps up the outside of the wall.
  P.push(slab([-20, 9, 18], [-36, 0, 34], 3, 1.2, COLORS.metal));
  P.push(slab([20, 9, 18], [36, 0, 34], 3, 1.2, COLORS.metal));
  return P;
}
export const FORT_OBJ = [0, 6, 0];
export const FORT_TURRETS = [[-17, 9, -21], [17, 9, -21], [0, 9, -27]];

export function spawnPad(T, big) {
  const s = big ? 10 : 6;
  const P = [];
  P.push(box([0, -0.6, 0], [s, 0.8, s], COLORS.metal));
  P.push(box([0, 0.22, s - 0.4], [s, 0.06, 0.3], T, { collide: false, glow: true }));
  P.push(box([0, 0.22, -s + 0.4], [s, 0.06, 0.3], T, { collide: false, glow: true }));
  P.push(cyl([s - 1, 4, -s + 1], 0.15, 4, COLORS.concrete));
  P.push(box([s - 1 + 0.9, 7.2, -s + 1], [0.8, 0.5, 0.05], T, { collide: false, glow: true }));
  if (big) {
    P.push(box([-s - 1, 1.5, 0], [1, 1.5, s], COLORS.concreteDark));
    P.push(box([s + 1, 1.5, 0], [1, 1.5, s], COLORS.concreteDark));
  }
  return P;
}

export function local(f, yaw, v) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: f.x + v[0] * c + v[2] * s, y: f.h + v[1], z: f.z - v[0] * s + v[2] * c };
}

export function buildRushWorld(terrain, attTeam, defTeam) {
  const pieces = [];
  const objectives = [];
  const turrets = [];
  const stations = [];
  const TA = COLORS[attTeam], TD = COLORS[defTeam];

  const place = (key, build, yaw, team, tag = 'rush') => {
    const f = FLATS[key];
    placePieces(build(team === attTeam ? TA : TD), [f.x, f.h, f.z], yaw, pieces, tag);
    return f;
  };

  // Objectives: [flat, kind, sector, letter, yaw]
  const OBJ = [
    ['s1a', 'bunker', 0, 'A', 0.15], ['s1b', 'tower', 0, 'B', -0.2],
    ['s2a', 'bunker', 1, 'A', -0.1], ['s2b', 'tower', 1, 'B', 0.25],
    ['s3a', 'fortress', 2, 'A', 0], ['s3b', 'bunker', 2, 'B', 0.4],
  ];
  for (const [key, kind, sector, letter, yaw] of OBJ) {
    const f = FLATS[key];
    const fx = kind === 'tower' ? { ...f, z: f.z - 15 } : f; // tower sits behind its ramp
    const build = kind === 'bunker' ? bunker : kind === 'tower' ? tower : fortress;
    placePieces(build(TD), [fx.x, fx.h, fx.z], yaw, pieces, 'rush');
    const objLocal = kind === 'bunker' ? BUNKER_OBJ : kind === 'tower' ? TOWER_OBJ : FORT_OBJ;
    const o = local(fx, yaw, objLocal);
    const reactor = kind === 'fortress';
    objectives.push({
      id: `${sector + 1}${letter}`, letter, sector, type: kind, yaw, x: o.x, y: o.y, z: o.z,
      he: reactor ? [4.4, 6.2, 4.4] : [1.3, 1.15, 0.8], hp: reactor ? 1600 : 900, team: defTeam,
      armPoint: reactor ? local(fx, yaw, [0, 0, 6]) : { x: o.x, y: o.y - 1.1, z: o.z },
    });
    const tl = kind === 'bunker' ? BUNKER_TURRETS : kind === 'tower' ? TOWER_TURRETS : FORT_TURRETS;
    for (const t of tl) turrets.push({ ...local(fx, yaw, t), team: defTeam, group: null, sector, respawnTime: 45 });
  }
  // Console colliders for uplinks (the reactor core collider is in the fortress pieces).
  for (const o of objectives) {
    if (o.type !== 'fortress') pieces.push({ ...box([o.x, o.y, o.z], o.he, COLORS.metal), m: rotYXZ(o.yaw), tag: 'console', invisible: true });
  }

  // Spawns.
  const sp = (key, team, yaw, big) => {
    const f = place(key, (T) => spawnPad(T, big), yaw, team);
    stations.push({ x: f.x, y: f.h, z: f.z, fixed: true, team });
    return { x: f.x, y: f.h, z: f.z };
  };
  const hq = sp('hq', attTeam, 0, true);
  const a1 = sp('att1', attTeam, 0, false);
  const a2 = sp('att2', attTeam, 0, false);
  const d0 = sp('def0', defTeam, 0, false);
  const d1 = sp('def1', defTeam, 0, false);
  const d2 = sp('def2', defTeam, 0, false);
  // Attackers face north (-Z) => yaw 0. Defenders face south => yaw PI.
  const sectors = [
    { att: { ...hq, yaw: 0 }, def: { ...d0, yaw: Math.PI } },
    { att: { ...a1, yaw: 0 }, def: { ...d1, yaw: Math.PI } },
    { att: { ...a2, yaw: 0 }, def: { ...d2, yaw: Math.PI } },
  ];

  // Old lifts over both ridges, warm vents, launch pads and a few rings to ski through.
  const K = new Kit(terrain, attTeam, defTeam);
  K.pieces = pieces;
  K.lift([[-70, 292], [-66, 228], [-62, 165], [-60, 100], [-58, 34]]);
  K.lift([[96, -148], [93, -214], [89, -288], [85, -358], [80, -428]]);
  K.vent(-236, 196, { h: 95 }); K.vent(262, -226, { h: 95 }); K.vent(-286, -250, { h: 95 });
  K.pad(-58, 706, 0.05, { power: 44, lift: 0.6 }); K.pad(58, 706, -0.05, { power: 44, lift: 0.6 }); K.pad(-10, 82, 0.1, { power: 42, lift: 0.62 }); K.pad(-16, -372, 0, { power: 42, lift: 0.62 });
  for (const [x, z, y] of [[0, 660, 0], [-70, 500, 0.35], [80, 488, -0.4], [40, 34, -0.3], [-10, -440, 0.05]]) K.gate(x, z, y, { up: 3.8, r: 6, boost: 12 });
  K.log('l4', 24, 806); K.log('l5', -190, -500, 9.6); K.log('l6', 262, -226, 46); K.log('l7', -66, 228, 1.2, K.y(-66, 228) + 15.6);

  const boxes = [];
  for (const p of pieces) {
    if (!p.collide || p.shape !== 'box') continue;
    boxes.push({ c: p.c, he: p.he, m: p.m, br: Math.hypot(p.he[0], p.he[1], p.he[2]) });
  }
  const visiblePieces = pieces.filter((p) => !p.invisible);

  // Scatter rocks and trees away from structures.
  const rnd = mulberry32(404);
  const nrm = { x: 0, y: 1, z: 0 };
  const clear = (x, z, r) => {
    for (const k in FLATS) { const f = FLATS[k]; if (Math.hypot(x - f.x, z - f.z) < f.r1 + r) return false; }
    for (const k of K.keepOut) if (Math.hypot(x - k.x, z - k.z) < k.r + r) return false;
    return Math.abs(x) < 470;
  };
  const rocks = [];
  for (let i = 0; rocks.length < 80 && i < 4000; i++) {
    const x = (rnd() - 0.5) * 1000, z = (rnd() - 0.5) * 1800;
    const r = 1.2 + Math.pow(rnd(), 2.2) * 6;
    if (!clear(x, z, r)) continue;
    const y = terrain.sample(x, z, nrm);
    rocks.push({ x, y: y - r * 0.35, z, r, rot: rnd() * 6.28, squash: 0.6 + rnd() * 0.4 });
  }
  const trees = [];
  for (let i = 0; trees.length < 230 && i < 6000; i++) {
    const gx = (rnd() - 0.5) * 900, gz = (rnd() - 0.5) * 1700;
    const n = 3 + Math.floor(rnd() * 6);
    for (let k = 0; k < n && trees.length < 230; k++) {
      const x = gx + (rnd() - 0.5) * 50, z = gz + (rnd() - 0.5) * 50;
      if (!clear(x, z, 8)) continue;
      const y = terrain.sample(x, z, nrm);
      if (nrm.y < 0.86 || y > 130) continue;
      const s = 0.75 + rnd() * 0.7;
      trees.push({ x, y, z, s, r: 0.55 * s, top: y + 10 * s });
    }
  }

  return {
    pieces: visiblePieces, boxes, rocks, trees, stations, objectives, sectors,
    defense: { gens: [], turrets, drones: [] },
    flags: null,
    spawn: sectors[0].att,
    attTeam, defTeam,
    fields: K.fields, marks: {}, logs: K.logs, smoke: [],
  };
}
