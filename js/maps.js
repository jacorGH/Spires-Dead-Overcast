// The story maps: terrain shapes, look, and what stands on them.
//   slope    The Long Slope      training run, trials
//   ridge    Sunlit Ridge        mission 4 (Highland country, daylight)
//   glass    The Glass Road      mission 5 (canyon the strikes melted to glass)
//   crash    Kestrel's Fall      mission 6 (Highland country, dusk)
//   steps    The Frozen Steps    mission 7 (a staircase of ice)
//   candle   Candlemere          mission 8 (a Tithe village under the Spire)
//   spire    The Spire           mission 9 (a mountain with a road wound round it)
// Attackers face north (-Z, yaw 0) unless a map says otherwise.

import { makeNoise2D } from './noise.js';
import { Terrain, highlandBase } from './terrain.js';
import { COLORS, box, cone, slab } from './world.js';
import {
  Kit, withFlats, smooth, gauss, fbm, house, hall, HALL_TOP, mast, checkpoint, checkpointTurrets, wreck, evacPad, shard, weatherStation, crates, arch,
} from './mapkit.js';
import { bunker, tower, spawnPad } from './rushmap.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const sq = (v) => v * v;
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ looks
// Ground colours (sRGB 0-1): two meadows, dry valley, rock, steep rock, snow, snow fringe,
// plus `glass` (tint x) and `seam` (tint y, glowing).
const c = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
export const THEMES = {
  meadow: null,   // the terrain shader's own colours
  glass: { plain: 0x82757f, a: c(0x8a7f86), b: c(0x7a6f7a), dry: c(0x94857c), rock: c(0x7b5a68), steep: c(0x5c4152), snow: c(0xe8e6ee), fringe: c(0xcfc6d2), glass: c(0x1b3140), seam: c(0x6fd8ff) },
  ice: { plain: 0xd3e0ec, a: c(0xe9f0f8), b: c(0xdbe6f2), dry: c(0xcfdceb), rock: c(0xa9cfe6), steep: c(0x74aed2), snow: c(0xf4f8fd), fringe: c(0xe2ecf6), glass: c(0x8fd0ee), seam: c(0xbdf3ff), cut: [0.93, 0.83] },
  frost: { plain: 0x93a186, a: c(0x9aa88c), b: c(0x8a9a80), dry: c(0xb9bda8), rock: c(0x8f8b88), steep: c(0x6f6c6e), snow: c(0xeef2f7), fringe: c(0xd3dbe2), glass: c(0xa9d3e8), seam: c(0xe8f4fb) },
  basalt: { plain: 0x42454f, a: c(0x4a4d58), b: c(0x42454f), dry: c(0x5a5a60), rock: c(0x33353f), steep: c(0x24262f), snow: c(0xc9d0da), fringe: c(0x7d828e), glass: c(0x555a68), seam: c(0xff3b30) },
};

// ------------------------------------------------------------------ the Long Slope
const sA = makeNoise2D(311), sB = makeNoise2D(722), sC = makeNoise2D(95);
export const slopeMid = (z) => 78 * Math.sin(z * 0.0041 + 0.4) + 34 * Math.sin(z * 0.0093 + 1.1);
function slopeBase(x, z) {
  const p = clamp01((z + 870) / 1740), d = Math.abs(x - slopeMid(z));
  let h = 14 + 300 * (0.72 * p + 0.28 * p * p);
  h += 10 * Math.sin(z * 0.0262 + 0.6) * smooth(-820, -700, z) * (1 - smooth(740, 830, z));     // rollers to launch off
  h += 46 * smooth(62, 210, d) + 0.12 * Math.max(0, d - 210);
  h += fbm(sA, x * 0.005, z * 0.005, 3) * 14 * smooth(40, 160, d);
  h += sB(x * 0.012, z * 0.012) * 2.4 + sC(x * 0.03, z * 0.03) * 0.6;
  h -= 30 * gauss(z - 214, 17) * (1 - smooth(130, 220, d));                                        // the gap
  h += sq(clamp01((Math.abs(x) - 460) / 280) * 1.3) * 150;
  h += sq(clamp01((-z - 890) / 100)) * 120 + sq(clamp01((z - 900) / 90)) * 60;
  return h;
}
const SLOPE_FLATS = {
  top: { x: slopeMid(820), z: 820, r0: 30, r1: 70 },
  lodge: { x: slopeMid(70) + 6, z: 70, r0: 44, r1: 86 },
  end: { x: slopeMid(-820), z: -826, r0: 34, r1: 74 },
};
const slopeHeight = withFlats(slopeBase, SLOPE_FLATS);

// ------------------------------------------------------------------ Highland country, two places in it
function ridgeBase(x, z) {
  let h = highlandBase(x * 0.92 + 40, z * 0.8 + 60) * 0.9;
  h += 46 * Math.exp(-(x * x) / (2 * 260 * 260) - sq(z - 20) / (2 * 150 * 150));                   // a long sunlit back
  return h;
}
const RIDGE_FLATS = {
  hq: { x: 10, z: 250, r0: 26, r1: 60 },
  a: { x: -190, z: 60, r0: 20, r1: 50 }, b: { x: 20, z: -40, r0: 22, r1: 54, up: 3 }, c: { x: 210, z: 40, r0: 20, r1: 50 },
  n1: { x: -120, z: -560, r0: 18, r1: 44 }, n2: { x: 190, z: -540, r0: 18, r1: 44 }, w: { x: -420, z: 180, r0: 14, r1: 36 }, e: { x: 420, z: 160, r0: 14, r1: 36 },
};
const ridgeHeight = withFlats(ridgeBase, RIDGE_FLATS);

function crashBase(x, z) {
  let h = highlandBase(-x * 0.95 - 150, -z * 0.85 + 130) * 0.92;
  const r = Math.hypot(x, z);
  h = h * smooth(90, 330, r) + (30 + 0.0006 * r * r) * (1 - smooth(90, 330, r));                   // a bowl round the wreck
  h += 26 * gauss(x + 150, 46) * gauss(z - 40, 90) + 20 * gauss(x - 175, 50) * gauss(z + 60, 80);
  return h;
}
const CRASH_FLATS = {
  wreck: { x: 0, z: 0, r0: 18, r1: 44 }, camp: { x: -34, z: 74, r0: 14, r1: 36 }, pad: { x: 118, z: 150, r0: 20, r1: 46 },
  n: { x: -60, z: -470, r0: 16, r1: 40 }, s: { x: 60, z: 520, r0: 16, r1: 40 }, e: { x: 430, z: -120, r0: 14, r1: 36 }, w: { x: -430, z: 60, r0: 14, r1: 36 },
};
const crashHeight = withFlats(crashBase, CRASH_FLATS);

// ------------------------------------------------------------------ the Glass Road
const gA = makeNoise2D(1501), gB = makeNoise2D(88), gC = makeNoise2D(412);
export const glassMid = (z) => 150 * Math.sin(z * 0.0036 + 0.5) + 58 * Math.sin(z * 0.0085 + 0.2);
const ROAD_HALF = 17;
export function glassRoadY(z) {
  const p = clamp01((z + 880) / 1760);
  return 16 + 175 * (0.78 * p + 0.22 * p * p) + 4.5 * Math.sin(z * 0.021);
}
function glassBase(x, z) {
  // Distance to the road measured across it, not along x, so bends keep their width.
  const m = glassMid(z), slope = (glassMid(z + 4) - glassMid(z - 4)) / 8;
  const d = Math.abs(x - m) / Math.hypot(1, slope);
  let h = glassRoadY(z);
  h += 13 * smooth(ROAD_HALF, 72, d);
  h += (96 + 30 * gB(x * 0.004, z * 0.004)) * smooth(74, 150, d);
  h += fbm(gA, x * 0.007, z * 0.007, 3) * 20 * smooth(20, 90, d) + 0.05 * Math.max(0, d - 150);
  h += gC(x * 0.03, z * 0.03) * 0.8 * smooth(ROAD_HALF, 40, d);
  // Ledges on the shoulders to launch off.
  h += 7 * Math.max(0, Math.sin(z * 0.019 + Math.sign(x - m) * 1.4)) * gauss(d - 46, 13);
  h += sq(clamp01((Math.abs(x) - 640) / 250)) * 90 + sq(clamp01((-z - 900) / 90)) * 130 + sq(clamp01((z - 905) / 80)) * 90;
  return h;
}
const GLASS_FLATS = {
  start: { x: glassMid(850) - 44, z: 850, r0: 14, r1: 34, up: 6 },
  mouth: { x: glassMid(-820), z: -826, r0: 34, r1: 66 },
};
const glassHeight = withFlats(glassBase, GLASS_FLATS);

// ------------------------------------------------------------------ the Frozen Steps
const iA = makeNoise2D(640), iB = makeNoise2D(17), iC = makeNoise2D(903);
const STEP_N = 8, STEP_A = 0.8;
export const stepsMid = (z) => 70 * Math.sin(z * 0.0046 + 2.1);
function stepsBase(x, z) {
  // North (z = -870) is the top. The edges of the steps wander.
  const s = z + 58 * Math.sin(x * 0.0085 + 0.7) + 30 * iA(x * 0.004, z * 0.002);
  const q = clamp01((850 - s) / 1720) * STEP_N, f = q - Math.floor(q);
  const tread = f < STEP_A ? (0.2 * f) / STEP_A : 0.2 + 0.8 * smooth(0, 1, (f - STEP_A) / (1 - STEP_A));
  let h = 16 + ((Math.floor(q) + tread) / STEP_N) * 292;
  h += iB(x * 0.01, z * 0.01) * 2.2 + iC(x * 0.032, z * 0.032) * 0.6;
  const d = Math.abs(x - stepsMid(z));
  h += 34 * smooth(210, 400, d) + sq(clamp01((Math.abs(x) - 420) / 270) * 1.3) * 160;
  h += sq(clamp01((-z - 890) / 100)) * 150 + sq(clamp01((z - 900) / 90)) * 70;
  return h;
}
const STEPS_FLATS = {
  drop: { x: 210, z: -700, r0: 20, r1: 46 }, works: { x: -40, z: -752, r0: 40, r1: 80 }, jamA: { x: -210, z: -600, r0: 26, r1: 54 }, jamB: { x: 150, z: -560, r0: 30, r1: 58 },
  mid: { x: stepsMid(-60), z: -60, r0: 22, r1: 50 }, pad: { x: stepsMid(815), z: 815, r0: 30, r1: 62 },
};
const stepsHeight = withFlats(stepsBase, STEPS_FLATS);

// ------------------------------------------------------------------ Candlemere
const cA = makeNoise2D(2210), cB = makeNoise2D(51), cC = makeNoise2D(1288);
function candleBase(x, z) {
  const r = Math.hypot(x * 0.92, z - 40);
  let h = 14 + 36 * (1 - smooth(95, 265, r));                                                      // the village hill
  h += 74 * smooth(300, 560, r) + fbm(cA, x * 0.0042, z * 0.0042, 3) * 34 * smooth(170, 380, r);   // ridges to ski in from
  h += 26 * gauss(z + 380, 55) * (0.7 + 0.3 * Math.sin(x * 0.012));                                // north ridge: the Wardens' launch ramp
  h += cB(x * 0.012, z * 0.012) * 2.2 + cC(x * 0.03, z * 0.03) * 0.7;
  h += sq(clamp01((Math.abs(x) - 520) / 260) * 1.2) * 150 + sq(clamp01((Math.abs(z) - 760) / 200) * 1.2) * 150;
  return h;
}
export const LAKE = { x: 250, z: 250, r: 92 };
const CANDLE_FLATS = {
  square: { x: 0, z: 40, r0: 74, r1: 120 }, mill: { x: -205, z: 96, r0: 20, r1: 48, up: 2 }, school: { x: 196, z: -44, r0: 22, r1: 50, up: 2 },
  lake: { x: LAKE.x, z: LAKE.z, r0: 84, r1: 126, up: -4 }, spawn: { x: 20, z: 330, r0: 20, r1: 46 },
  n: { x: -40, z: -560, r0: 24, r1: 56 }, ne: { x: 380, z: -400, r0: 18, r1: 44 }, nw: { x: -400, z: -330, r0: 18, r1: 44 },
};
const candleHeight = withFlats(candleBase, CANDLE_FLATS);

// ------------------------------------------------------------------ the Spire
// A mountain of basalt with one road wound round it, clockwise and up.
const pA = makeNoise2D(3003), pB = makeNoise2D(611), pC = makeNoise2D(77);
export const SPIRE = { R0: 690, P: 235, H0: 22, HT: 150, turns: 2.05, half: 27, crown: 128, crownH: 372, core: 30 };
// Where the road is after `t` turns.
export function spireRoad(t) {
  const a = t * TAU + Math.PI / 2;                       // starts at the south (+Z), climbs toward the west
  const r = SPIRE.R0 - SPIRE.P * t;
  return { x: -Math.cos(a) * r * -1, z: Math.sin(a) * r, y: SPIRE.H0 + SPIRE.HT * t, r, a };
}
function spireBase(x, z) {
  const r = Math.hypot(x, z) || 1;
  // turns at this bearing, 0..1, matching spireRoad
  let th = Math.atan2(z, x) - Math.PI / 2;
  th = ((th % TAU) + TAU) % TAU / TAU;
  const rough = pB(x * 0.012, z * 0.012) * 2.2 + pC(x * 0.034, z * 0.034) * 0.7;
  const plain = 16 + fbm(pA, x * 0.004, z * 0.004, 3) * 16 * smooth(720, 860, r) + sq(clamp01((r - 900) / 190)) * 120;
  const { R0, P, H0, HT, turns, half } = SPIRE;
  // Height of the road (or the slope between two loops) straight below/above here.
  const at = (k) => { const t = Math.min(turns, Math.max(0, k + th)); return { r: R0 - P * t, h: H0 + HT * t }; };
  let h = plain;
  const last = at(Math.floor(turns - th));
  if (r < last.r + half) {
    // inside the innermost loop: the wall up to the crown
    const k = smooth(last.r - half, SPIRE.crown + 6, r) , inner = last.r - half;
    h = r > inner ? last.h : last.h + (SPIRE.crownH - last.h) * clamp01((inner - r) / Math.max(1, inner - SPIRE.crown - 6));
    void k;
  } else {
    let lo = null, hi = null;                             // loop just outside, loop just inside
    for (let k = Math.floor(turns - th); k >= 0; k--) { const q = at(k); if (q.r - half >= r || k === Math.floor(turns - th)) hi = hi || q; if (q.r + half >= r && q.r - half <= r) { lo = q; hi = q; break; } if (q.r + half < r) hi = q; else { lo = q; break; } }
    if (lo && hi && lo === hi) h = lo.h;
    else if (lo) { const a = lo.r - half, b = hi.r + half; h = lo.h + (hi.h - lo.h) * clamp01((a - r) / Math.max(1, a - b)); }
    else { const b = hi.r + half; h = plain + (hi.h - plain) * clamp01(1 - (r - b) / Math.max(40, (hi.h - 14) * 1.15)); }
  }
  // Crown: a banked bowl round the root of the Spire, so you can circle it without stopping.
  if (r < SPIRE.crown + 6) h = SPIRE.crownH + 13 * sq(clamp01((r - 52) / (SPIRE.crown - 52))) - 1.5 * (1 - smooth(30, 52, r));
  return h + rough * (r < SPIRE.crown ? 0.25 : 1);
}
const SPIRE_FLATS = {
  base: { x: 40, z: 846, r0: 26, r1: 56 },
};
const spireHeight = withFlats(spireBase, SPIRE_FLATS);

export const HEIGHTS = { slope: slopeHeight, ridge: ridgeHeight, crash: crashHeight, glass: glassHeight, steps: stepsHeight, candle: candleHeight, spire: spireHeight };

// ------------------------------------------------------------------ helpers
const yawOf = (dx, dz) => Math.atan2(-dx, -dz);                 // yaw that faces along (dx, dz)
// Heading of a mid-line function going north (-Z) or south (+Z) at z.
const along = (mid, z, dir = -1) => yawOf((mid(z + dir * 6) - mid(z - dir * 6)), dir * 12);
function line(mid, z0, z1, step = 20) {
  const out = [], s = Math.sign(z1 - z0);
  for (let z = z0; s * (z1 - z) >= 0; z += s * step) out.push({ x: mid(z), z });
  return out;
}
const mark = (K, x, z, yaw = 0) => ({ x, y: K.y(x, z), z, yaw });

// ------------------------------------------------------------------ what stands on each map
function buildSlope(T, att, def) {
  const K = new Kit(T, att, def, 41), F = SLOPE_FLATS, m = slopeMid;
  const start = K.spawnPad(att, F.top.x, F.top.z, 0);
  K.put(weatherStation(), F.top.x + 22, F.top.z + 8, -0.7);
  K.put(crates(), F.top.x - 13, F.top.z + 3, 0.5, { clear: 6 });
  K.marks.start = { ...start, yaw: 0 };
  K.marks.train = [];
  [702, 610, 516, 418, 318].forEach((z, i) => K.marks.train.push(K.gate(m(z), z, along(m, z), { up: 3.4, r: 6, boost: i > 1 ? 9 : 0, n: i })));
  // A broken road bridge over the gap.
  const gy = K.y(m(262), 262);
  K.put([slab([0, 0.6, 14], [0, 3.6, -10], 5, 1.2, COLORS.concreteDark), slab([4.7, 0.8, 14], [4.7, 3.8, -10], 0.3, 0.4, COLORS.hazard, { collide: false }), slab([-4.7, 0.8, 14], [-4.7, 3.8, -10], 0.3, 0.4, COLORS.hazard, { collide: false })], m(256), 256, along(m, 256), { y: gy - 0.6, clear: 14 });
  // Halfway Lodge: practice relay, stations, houses.
  const L = F.lodge;
  K.put(house({ w: 6, l: 9, h: 5.6 }), L.x - 26, L.z + 6, 1.3);
  K.put(house(), L.x + 27, L.z + 16, -1.1);
  K.put(house({ roof: 0x7a4a44 }), L.x - 20, L.z - 24, 2.2);
  K.station(att, L.x + 10, L.z + 12);
  K.objective('mast', L.x, L.z - 18, 0, 0, 'A', { team: def, turrets: false });
  K.marks.lodge = mark(K, L.x, L.z + 22);
  const lift = [];
  for (let z = 34; z >= -286; z -= 64) lift.push([m(z) + 52, z]);
  K.lift(lift);
  K.marks.lift = mark(K, lift[0][0], lift[0][1]);
  [-330, -440, -550, -660, -750].forEach((z) => K.gate(m(z), z, along(m, z), { up: 3.6, r: 6.5, boost: 13 }));
  K.put(bunker(COLORS[att]), F.end.x, F.end.z, 0, { clear: 34 });
  K.marks.end = mark(K, F.end.x, F.end.z + 2);
  K.pad(m(-250) - 30, -250, along(m, -250), { power: 40 });
  for (const [z, s] of [[640, 1], [470, -1], [-60, -1], [-400, 1], [-610, -1]]) K.put(house({ lit: false, wall: 0xb9b3a6 }), m(z) + s * 86, z, s * 1.2 + 0.4);
  K.log('l1', F.top.x + 21, F.top.z + 20); K.log('l2', m(470) - 86, 484); K.log('l3', lift[2][0], lift[2][1], 1.2, K.y(lift[2][0], lift[2][1]) + 15.6);
  K.sectors.push({ att: K.marks.start, def: mark(K, F.end.x, F.end.z + 40, Math.PI) });
  K.scatter({ rocks: 60, trees: 330, bx: 330, bz: 850, treeTop: 300, ok: (x, z) => Math.abs(x - m(z)) > 40 });
  return K.finish({ path: line(m, 868, F.end.z + 18), spire: { x: 420, z: -1500 } });
}

function buildRidge(T, att, def) {
  const K = new Kit(T, att, def, 77), F = RIDGE_FLATS;
  const home = K.spawnPad(def, F.hq.x, F.hq.z, 0, true);
  K.objective('mast', F.a.x, F.a.z, 0.3, 0, 'A', { hp: 1300, turrets: false });
  K.objective('mast', F.b.x, F.b.z, 0, 0, 'B', { hp: 1300, turrets: false });
  K.objective('mast', F.c.x, F.c.z, -0.3, 0, 'C', { hp: 1300, turrets: false });
  K.station(def, F.a.x + 15, F.a.z + 16); K.station(def, F.c.x - 15, F.c.z + 16); K.station(def, F.b.x, F.b.z + 24);
  // The old summit lift still runs from relay to relay: the quickest way across.
  K.lift([[F.a.x - 26, F.a.z + 8], [F.a.x + 62, F.a.z - 26], [F.b.x - 52, F.b.z - 16], [F.b.x + 30, F.b.z - 20], [F.b.x + 112, F.b.z + 26], [F.c.x + 24, F.c.z + 6]]);
  K.vent(-96, 178, { h: 80 }); K.vent(124, 186, { h: 80 });
  K.pad(F.hq.x - 18, F.hq.z - 30, 0.75, { power: 44 }); K.pad(F.hq.x + 18, F.hq.z - 30, -0.7, { power: 44 });
  K.put(weatherStation(), 60, 176, 2.4);
  K.put(house(), -58, 214, 0.8); K.put(crates(), 34, 232, 0.2, { clear: 6 });
  K.marks.foes = [mark(K, F.n1.x, F.n1.z, Math.PI), mark(K, F.n2.x, F.n2.z, Math.PI), mark(K, F.w.x, F.w.z, -Math.PI / 2), mark(K, F.e.x, F.e.z, Math.PI / 2)];
  for (const q of [F.n1, F.n2]) K.put(spawnPad(COLORS[att], false), q.x, q.z, Math.PI);
  K.log('l8', 62, 186); K.log('l9', F.a.x - 60, F.a.z - 70); K.log('l10', -340, -240);
  K.sectors.push({ att: K.marks.foes[0], def: { ...home, yaw: 0 } });
  K.scatter({ rocks: 90, trees: 260, bx: 430, bz: 680, treeTop: 96 });
  return K.finish({ spire: { x: 90, z: -1500 }, light: { x: 10, z: 60, r: 340 } });
}

function buildCrash(T, att, def) {
  const K = new Kit(T, att, def, 113), F = CRASH_FLATS;
  K.put(wreck(), F.wreck.x, F.wreck.z, 0.4, { clear: 24 });
  const O = K.objective('bare', F.wreck.x, F.wreck.z, 0.4, 0, 'W', { hp: 4200, turrets: false });
  O.type = 'wreck'; O.he = [3.4, 2.6, 8.4]; O.y += 1.4;
  const home = K.spawnPad(def, F.camp.x, F.camp.z, 0);
  K.put(crates(), F.camp.x + 14, F.camp.z + 4, 0.7, { clear: 6 }); K.put(crates(), -16, 24, 1.9, { clear: 6 });
  K.put([box([0, 1.4, 0], [4, 1.6, 0.6], COLORS.concreteDark)], -20, -22, 0.7, { clear: 6 });
  K.put([box([0, 1.4, 0], [4, 1.6, 0.6], COLORS.concreteDark)], 22, -24, -0.6, { clear: 6 });
  K.put([box([0, 1.4, 0], [4, 1.6, 0.6], COLORS.concreteDark)], 28, 16, -1.5, { clear: 6 });
  K.put(evacPad(COLORS[def]), F.pad.x, F.pad.z, 0.3, { clear: 22 });
  K.marks.pad = mark(K, F.pad.x, F.pad.z);
  K.station(def, F.pad.x - 18, F.pad.z + 10);
  K.vent(-128, -70, { h: 70 }); K.pad(46, 66, yawOf(72, 84), { power: 36 }); K.pad(-60, -44, 0.4, { power: 44 });
  K.marks.foes = [mark(K, F.n.x, F.n.z, Math.PI), mark(K, F.s.x, F.s.z, 0), mark(K, F.e.x, F.e.z, Math.PI / 2), mark(K, F.w.x, F.w.z, -Math.PI / 2)];
  K.marks.pass = mark(K, 66, 78);                                 // where Bram makes his stand
  K.smoke.push({ x: 4, y: K.y(4, -4) + 2, z: -4 }, { x: -4, y: K.y(-4, 6) + 3, z: 6 });
  K.put(house({ lit: false }), 236, 238, 0.6); K.put(house({ lit: false, roof: 0x7a4a44 }), 262, 214, -0.5);
  K.log('l14', 236, 252); K.log('l15', -128, -70, 40); K.log('l16', -150, 40);
  K.sectors.push({ att: K.marks.foes[0], def: { ...home, yaw: 0.2 } });
  K.scatter({ rocks: 100, trees: 270, bx: 430, bz: 640, treeTop: 92 });
  return K.finish({ spire: { x: -260, z: -1550 } });
}

function buildGlass(T, att, def) {
  const K = new Kit(T, att, def, 151), F = GLASS_FLATS, m = glassMid;
  const start = K.spawnPad(att, F.start.x, F.start.z, along(m, 850) - 0.35);
  K.marks.start = start;
  K.put(crates(), F.start.x - 9, F.start.z + 8, 0.4, { clear: 6 });
  for (const z of [560, 285, -150, -590]) K.put(arch(30, 34), m(z), z, along(m, z), { y: glassRoadY(z) - 1, clear: 0 });
  for (const z of [90, -380]) {
    const f = K.put(checkpoint(COLORS[def], 40, 9.5), m(z), z, along(m, z) + Math.PI, { y: glassRoadY(z), clear: 30 });
    for (const t of checkpointTurrets(9.5)) { const q = K.at(f, t); K.turret(q.x, q.y, q.z, z > 0 ? 0 : 1); }
  }
  for (const z of [745, 640, 470, 360, 190, -20, -240, -480, -680]) K.gate(m(z), z, along(m, z), { up: 3.6, r: 6.5, boost: 15 });
  for (const [z, s] of [[600, 1], [250, -1], [20, 1], [-90, -1], [-300, 1], [-540, -1], [-720, 1]]) K.put(shard(18 + (z % 7) * 2, 3.4), m(z) + s * 52, z, z, { clear: 9 });
  for (const [z, s] of [[430, -1], [-60, 1], [-450, -1]]) K.vent(m(z) + s * 50, z, { h: 90, r: 6.5 });
  for (const [z, s] of [[520, 1], [160, -1], [-200, 1], [-620, 1]]) K.pad(m(z) + s * 34, z, along(m, z) + s * 0.12, { power: 46, lift: 0.6 });
  K.put(evacPad(COLORS[att]), F.mouth.x, F.mouth.z, 0, { clear: 24 });
  K.marks.pad = mark(K, F.mouth.x, F.mouth.z);
  K.station(att, m(300) - 40, 300); K.station(att, m(-300) + 42, -300);
  K.marks.convoy = line(m, 470, F.mouth.z + 40, 16);
  K.log('l11', m(560) + 30, 560, 1.6, glassRoadY(560) + 38); K.log('l12', m(20) + 60, 28); K.log('l13', m(-640) - 62, -640);
  K.sectors.push({ att: start, def: { ...mark(K, m(60) + 30, 40), yaw: along(m, 60) + Math.PI } });
  K.scatter({ rocks: 90, trees: 60, bx: 330, bz: 860, treeTop: 260, ok: (x, z) => { const d = Math.abs(x - m(z)); return d > 26 && d < 150; } });
  // The strikes melted it: everything slides on the road.
  const ice = (x, z) => Math.abs(x - m(z)) < ROAD_HALF + 1 && Math.abs(z) < 850;
  return K.finish({ path: line(m, 850, F.mouth.z + 12), ice, spire: { x: 60, z: -1650 }, nav: { mid: m, half: 60 } });
}

function buildSteps(T, att, def) {
  const K = new Kit(T, att, def, 207), F = STEPS_FLATS, m = stepsMid;
  const start = K.spawnPad(att, F.drop.x, F.drop.z, yawOf(-1, 0.5));
  K.marks.start = start;
  // The anchor works: Sela's lab in the middle, a jammer either side.
  K.put(bunker(COLORS[def]), F.works.x, F.works.z, 0, { clear: 36 });
  K.marks.lab = mark(K, F.works.x, F.works.z - 5, Math.PI);
  K.put(house({ wall: 0x9198a6, roof: 0x3a4250 }), F.works.x - 30, F.works.z + 22, 0.4); K.put(house({ wall: 0x9198a6, roof: 0x3a4250 }), F.works.x + 32, F.works.z + 18, -0.5);
  K.put(shard(34, 5), F.works.x - 44, F.works.z - 12, 0.4); K.put(shard(28, 4.4), F.works.x + 46, F.works.z - 16, 1.6);
  K.objective('bunker', F.jamA.x, F.jamA.z, 0.3, 0, 'A');
  K.objective('tower', F.jamB.x, F.jamB.z, -0.2, 0, 'B');
  K.station(att, F.drop.x + 16, F.drop.z - 8);
  K.marks.foe = mark(K, F.works.x + 6, F.works.z + 34, Math.PI);
  K.put(spawnPad(COLORS[def], false), K.marks.foe.x, K.marks.foe.z, Math.PI);
  // Down the Steps.
  for (const z of [-470, -330, -200, -60, 90, 230, 370, 510, 650]) K.gate(m(z), z, along(m, z, 1), { up: 3.8, r: 7, boost: 13 });
  for (const [z, s] of [[-400, 1], [-120, -1], [160, 1], [440, -1]]) K.pad(m(z) + s * 40, z, along(m, z, 1), { power: 46, lift: 0.55 });
  for (const [z, s] of [[-430, -1], [-10, 1], [300, -1]]) K.vent(m(z) + s * 110, z, { h: 100 });
  const lift = [];
  for (let z = -510; z <= 330; z += 105) lift.push([m(z) - 74, z]);
  K.lift(lift, 17);
  // Frozen falls: columns of ice on the risers.
  for (let i = 0; i < 46; i++) {
    const z = -560 + (i % 23) * 60, s = i < 23 ? 1 : -1, x = m(z) + s * (92 + ((i * 37) % 60));
    const h = 9 + ((i * 53) % 12), y = K.y(x, z);
    K.pieces.push({ ...cone([x, y + h * 0.35, z], 2.6 + (i % 3), h, i % 2 ? 0xb9e2f5 : 0x9fd2ec, { sides: 5 }), tag: 'rush' });
  }
  K.put(evacPad(COLORS[att]), F.pad.x, F.pad.z, 0, { clear: 24 });
  K.marks.pad = mark(K, F.pad.x, F.pad.z);
  K.marks.rest = mark(K, F.mid.x, F.mid.z, Math.PI);
  K.station(att, F.mid.x + 20, F.mid.z);
  K.log('l17', F.works.x - 30, F.works.z + 36); K.log('l18', lift[5][0], lift[5][1], 1.2, K.y(lift[5][0], lift[5][1]) + 17.6); K.log('l19', m(300) - 110, 300, 60);
  K.sectors.push({ att: start, def: K.marks.foe });
  K.scatter({ rocks: 110, trees: 90, bx: 360, bz: 850, rockMax: 5, treeTop: 200, ok: (x, z) => Math.abs(x - m(z)) > 34 || z < -520 });
  return K.finish({ path: line(m, -740, F.pad.z - 6), spire: { x: 0, z: -1420 } });
}

function buildCandle(T, att, def) {
  const K = new Kit(T, att, def, 263), F = CANDLE_FLATS, q = F.square;
  K.keepOut.push({ x: LAKE.x, z: LAKE.z, r: LAKE.r + 6 });
  // The hall and its tower, houses in two rings round the square, streets left open to ski through.
  const H = K.put(hall(), q.x, q.z - 40, 0, { clear: 26 });
  const top = K.at(H, HALL_TOP);
  K.objective('bare', top.x, top.z, 0, 0, 'A', { y: top.y, turrets: false, hp: 1500 });
  K.put(mast(COLORS[def]), F.mill.x, F.mill.z, 1.3, { clear: 16 }); K.put(mast(COLORS[def]), F.school.x, F.school.z, -1.2, { clear: 16 });
  K.objective('mast', F.mill.x, F.mill.z, 1.3, 0, 'B', { pieces: false, turrets: false, hp: 1500 });
  K.objective('mast', F.school.x, F.school.z, -1.2, 0, 'C', { pieces: false, turrets: false, hp: 1500 });
  const roofs = [0x54627a, 0x7a4a44, 0x4f6a5a], walls = [0xd9d3c4, 0xc9c2b4, 0xe2dccd];
  let n = 0;
  for (const [r, count, off] of [[52, 7, 0.55], [92, 10, 0.2]]) {
    for (let i = 0; i < count; i++) {
      const a = off + (i / count) * TAU, x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r;
      if (Math.abs(Math.sin(a)) < 0.42 && Math.cos(a) < 0) continue;      // the hall is here
      n++;
      K.put(house({ w: 4 + (n % 3) * 0.7, l: 5.4 + (n % 2) * 1.6, h: 4.4 + (n % 3) * 0.5, roof: roofs[n % 3], wall: walls[n % 3] }), x, z, a + Math.PI + ((n * 7) % 5 - 2) * 0.08, { clear: 11 });
    }
  }
  K.put(house({ w: 6, l: 8, roof: roofs[1] }), F.mill.x - 24, F.mill.z + 10, 0.9); K.put(house({ w: 6, l: 9, roof: roofs[2] }), F.school.x + 24, F.school.z - 6, -0.6);
  // The Long Candle: a lamp nobody has let go out in eleven years.
  K.put([box([0, 0.5, 0], [3, 0.9, 3], COLORS.concreteDark), box([0, 4.4, 0], [0.9, 3.6, 0.9], 0xe9e2d2), cone([0, 9, 0], 0.62, 1.3, 0xffd27a, { sides: 6, glow: true }), cone([0, 8.6, 0], 1.6, 0.14, COLORS.hazard, { sides: 8, top: 1.6 })], q.x, q.z + 6, 0, { clear: 8 });
  K.marks.candle = mark(K, q.x, q.z + 6);
  const home = K.spawnPad(def, F.spawn.x, F.spawn.z, 0);
  K.station(def, q.x + 26, q.z + 22); K.station(def, F.mill.x + 17, F.mill.z + 12); K.station(def, F.school.x - 16, F.school.z + 12);
  K.lift([[F.mill.x - 14, F.mill.z - 22], [-120, 22], [-46, -34], [44, -52], [118, -58], [F.school.x + 6, F.school.z - 24]], 19);
  K.vent(-150, -60, { h: 74 }); K.vent(140, 120, { h: 74 }); K.pad(F.spawn.x, F.spawn.z - 34, 0.04, { power: 46, lift: 0.6 });
  K.marks.foes = [mark(K, F.n.x, F.n.z, Math.PI), mark(K, F.ne.x, F.ne.z, yawOf(-1, 1)), mark(K, F.nw.x, F.nw.z, yawOf(1, 1))];
  for (const f of [F.n, F.ne, F.nw]) K.put(spawnPad(COLORS[att], false), f.x, f.z, 0);
  K.put(shard(46, 7), -120, -470, 0.3); K.put(shard(38, 6), 96, -500, 1.2);
  // People on the move once the message starts to land (drawn by the mission).
  K.marks.walk = [mark(K, q.x + 8, q.z + 62), mark(K, F.spawn.x - 16, F.spawn.z + 10), mark(K, 0, 560)];
  K.log('l20', F.school.x + 24, F.school.z + 10); K.log('l21', LAKE.x, LAKE.z, 1.2); K.log('l22', q.x, q.z - 40, 1, K.y(q.x, q.z - 40) + 13.4);
  K.sectors.push({ att: K.marks.foes[0], def: { ...home, yaw: 0 } });
  K.scatter({ rocks: 70, trees: 260, bx: 520, bz: 740, treeTop: 110, ok: (x, z) => Math.hypot(x, z - 40) > 150 });
  const ice = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r - 6;
  return K.finish({ spire: { x: -30, z: -930, big: true }, ice });
}

function buildSpire(T, att, def) {
  const K = new Kit(T, att, def, 331), F = SPIRE_FLATS;
  const on = (t, side = 0) => { const q = spireRoad(t), r = q.r + side; return { x: Math.cos(q.a) * r, z: Math.sin(q.a) * r, a: q.a }; };
  // yaw facing along the road, uphill (+1) or downhill (-1)
  const face = (t, dir = 1) => { const a = on(t - 0.004), b = on(t + 0.004); return yawOf((b.x - a.x) * dir, (b.z - a.z) * dir); };
  const base = K.spawnPad(att, F.base.x, F.base.z, 0, true);
  K.marks.base = base;
  const road = (t, build, side = 0, dir = 1, o = {}) => { const q = on(t, side); return K.put(build, q.x, q.z, face(t, dir), o); };
  const obj = (kind, t, side, sector, letter) => { const q = on(t, side); return K.objective(kind, q.x, q.z, q.a - Math.PI / 2, sector, letter, { turrets: kind !== 'mast' }); };
  // First ring
  obj('mast', 0.07, 6, 0, 'A'); obj('mast', 0.165, 4, 0, 'B');
  // Second ring, straight above the first
  obj('mast', 0.955, 4, 1, 'A'); obj('mast', 1.075, 4, 1, 'B');
  const s1 = on(0.03), s2 = on(2.0, 2), d1 = on(0.27), d2 = on(1.19), f1 = on(1.0, -4);
  K.marks.s1 = K.spawnPad(att, s1.x, s1.z, face(0.03)); K.marks.s2 = K.spawnPad(att, s2.x, s2.z, 0);
  K.marks.d1 = K.spawnPad(def, d1.x, d1.z, face(0.27, -1)); K.marks.d2 = K.spawnPad(def, d2.x, d2.z, face(1.19, -1));
  K.marks.crown = mark(K, 0, 96, 0); K.marks.f1 = mark(K, f1.x, f1.z);
  for (const t of [0.13, 1.02]) { const f = road(t, checkpoint(COLORS[def], 27, 8), 0, 1, { clear: 22 }); for (const q of checkpointTurrets(8)) { const w = K.at(f, q); K.turret(w.x, w.y, w.z, t < 1 ? 0 : 1); } }
  // The mountain breathes. Ride it up from ring to ring.
  for (const [t, side, h] of [[0.0, -44, 190], [0.1, -44, 190], [1.98, 54, 120], [2.03, -44, 110], [0.985, -46, 190], [1.09, -46, 190]]) { const q = on(t, side); K.vent(q.x, q.z, { h, r: 8.5, power: 36 }); }
  // The way down: boost gates back round the second ring, for the escape.
  K.marks.escape = [];
  for (let t = 2.0; t >= 1.06; t -= 0.012) { const q = on(t); K.marks.escape.push({ x: q.x, z: q.z }); }
  for (let k = 0; k < 10; k++) { const a = on(1.05), b = { x: F.base.x, z: F.base.z - 10 }, f = k / 9; K.marks.escape.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }); }
  for (let t = 1.93; t > 1.1; t -= 0.105) { const q = on(t); K.gate(q.x, q.z, face(t, -1), { up: 3.8, r: 7, boost: 15 }); }
  for (const t of [0.22, 0.42, 0.62, 0.82, 1.3, 1.5, 1.7]) { const q = on(t, 19); K.put(shard(20 + (t * 100) % 9, 3.6), q.x, q.z, t * 9, { clear: 8 }); }
  for (const [x, z] of [[-140, 760], [210, 780], [-330, 700], [340, 660], [120, 900]]) K.put(shard(26, 4.4), x, z, x);
  K.station(att, 26, 104); K.station(att, -88, -60);
  K.put(crates(), F.base.x + 16, F.base.z + 6, 0.4, { clear: 6 }); K.station(att, F.base.x - 20, F.base.z - 4);
  // The root of the Spire fills the middle of the crown.
  const core = SPIRE.core;
  for (let i = 0; i < 3; i++) K.pieces.push({ ...box([0, SPIRE.crownH + 34, 0], [core * 0.86, 44, core * 0.5], 0x14161d), m: rot(i * Math.PI / 3), tag: 'rush' });
  K.pieces.push({ ...cone([0, SPIRE.crownH + 20, 0], core + 5, 26, 0x1a1d25, { sides: 6, top: core * 0.8 }), tag: 'rush' });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5, r = SPIRE.crown - 6, x = Math.cos(a) * r, z = Math.sin(a) * r; K.put(shard(30, 5), x, z, a, { clear: 10 }); }
  const st = on(2.0, -34); K.pad(st.x, st.z, 0, { power: 38, lift: 0.86 }); K.station(att, s2.x + 14, s2.z);
  K.log('l23', on(0.5).x, on(0.5).z); K.log('l24', on(1.5).x, on(1.5).z); K.log('l25', 0, -100);
  K.sectors.push({ att: base, def: K.marks.d1 }, { att: K.marks.s1, def: K.marks.d2 }, { att: K.marks.s2, def: K.marks.d2 });
  K.scatter({ rocks: 110, trees: 0, bx: 800, bz: 900, rockMax: 5, ok: (x, z) => Math.hypot(x, z) > 700 && Math.hypot(x, z) < 900 });
  return K.finish({ spire: { x: 0, z: 0, y: SPIRE.crownH - 6, heart: true } });
}
const rot = (yaw) => { const co = Math.cos(yaw), si = Math.sin(yaw); return [co, 0, si, 0, 1, 0, -si, 0, co]; };

// ------------------------------------------------------------------ ground tint (glass, ice lakes, glowing seams)
const seamN = makeNoise2D(909);
const TINTS = {
  glass: (x, z) => [Math.abs(z) > 850 ? 0 : 1 - smooth(ROAD_HALF - 1, ROAD_HALF + 5, Math.abs(x - glassMid(z))), 0],
  candle: (x, z) => [1 - smooth(LAKE.r - 8, LAKE.r - 1, Math.hypot(x - LAKE.x, z - LAKE.z)), 0],
  spire: (x, z) => { const r = Math.hypot(x, z); return [0, r < 880 ? smooth(0.86, 0.97, 1 - Math.abs(seamN(x * 0.0075, z * 0.0075))) * (1 - smooth(700, 860, r)) : 0]; },
};

export const MAPS = {
  slope: { id: 'slope', name: 'The Long Slope', height: slopeHeight, build: buildSlope, theme: 'meadow', snowLine: 170, cloudY: 430 },
  ridge: { id: 'ridge', name: 'Sunlit Ridge', height: ridgeHeight, build: buildRidge, theme: 'meadow', snowLine: 74 },
  crash: { id: 'crash', name: "Kestrel's Fall", height: crashHeight, build: buildCrash, theme: 'meadow', snowLine: 66 },
  glass: { id: 'glass', name: 'The Glass Road', height: glassHeight, build: buildGlass, theme: 'glass', snowLine: 290, tint: TINTS.glass, cloudY: 380 },
  steps: { id: 'steps', name: 'The Frozen Steps', height: stepsHeight, build: buildSteps, theme: 'ice', snowLine: 900, cloudY: 440 },
  candle: { id: 'candle', name: 'Candlemere', height: candleHeight, build: buildCandle, theme: 'frost', snowLine: 62, tint: TINTS.candle },
  spire: { id: 'spire', name: 'The Spire', height: spireHeight, build: buildSpire, theme: 'basalt', snowLine: 420, tint: TINTS.spire, cloudY: 292, cloudHole: 270 },
};
export function mapTerrainOf(id) { return new Terrain(MAPS[id].height); }
export { tower };
