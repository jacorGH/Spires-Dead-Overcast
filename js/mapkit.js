// Building blocks for the story maps. Pure data (no Three): the same pieces
// drive the picture and the collisions, like world.js and rushmap.js.

import { mulberry32 } from './noise.js';
import { COLORS, box, cyl, cone, prism, slab, placePieces, rotYXZ } from './world.js';
import { bunker, tower, fortress, spawnPad, local, BUNKER_OBJ, BUNKER_TURRETS, TOWER_OBJ, TOWER_TURRETS, FORT_OBJ, FORT_TURRETS } from './rushmap.js';
import { emptyFields, makeCable, cableAt } from './fields.js';
import { CFG } from './config.js';

export function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
export const gauss = (d, s) => Math.exp(-(d * d) / (2 * s * s));
export function fbm(noise, x, z, oct) {
  let a = 1, f = 1, s = 0, n = 0;
  for (let o = 0; o < oct; o++) { s += a * noise(x * f, z * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

// Level the ground under things. flats: { key: { x, z, r0, r1, up? } } -> fills in h.
export function withFlats(base, flats) {
  const list = Object.values(flats);
  for (const f of list) if (f.h === undefined) f.h = base(f.x, f.z) + (f.up || 0);
  return (x, z) => {
    let h = base(x, z);
    for (const f of list) {
      const dx = x - f.x, dz = z - f.z;
      if (dx > f.r1 || dx < -f.r1 || dz > f.r1 || dz < -f.r1) continue;
      const w = 1 - smooth(f.r0, f.r1, Math.hypot(dx, dz));
      h = h * (1 - w) + f.h * w;
    }
    return h;
  };
}

// ------------------------------------------------------------------ pieces
const WOOD = 0x7a5a42, WOOD2 = 0x5f4634, PLASTER = 0xd9d3c4, ROOF_A = 0x54627a, ROOF_B = 0x7a4a44, WARM = 0xffd27a, SPIRE = 0x1a1d25, SEAM = 0xff3b30, HULL = 0x8a93a3;

// A Reach house: walls, a roof you can ski over, warm windows.
export function house(o = {}) {
  const w = o.w || 4.4, l = o.l || 6, h = o.h || 4.6, ridge = h + w * 0.82, col = o.wall || PLASTER, roof = o.roof || ROOF_A, lit = o.lit === false ? 0x3a4250 : WARM;
  const P = [];
  P.push(box([0, h / 2 - 0.6, 0], [w, h / 2 + 0.6, l], col));
  P.push(prism([0, h + (ridge - h) / 2 - 0.05, 0], [w, (ridge - h) / 2, l - 0.1], col));
  for (const s of [-1, 1]) P.push(slab([0, ridge + 0.35, 0], [s * (w + 1.5), h - 0.85, 0], l + 0.9, 0.5, roof, { ext: 0.05 }));
  P.push(box([w * 0.5, ridge + 0.3, -l * 0.45], [0.55, 1.4, 0.55], 0x6b6f7a, { collide: false }));
  for (const s of [-1, 1]) {
    P.push(box([s * (w + 0.02), 2.4, -l * 0.42], [0.06, 0.8, 0.7], lit, { collide: false, glow: true }));
    P.push(box([s * (w + 0.02), 2.4, l * 0.42], [0.06, 0.8, 0.7], lit, { collide: false, glow: true }));
    P.push(box([s * w * 0.55, 2.5, l + 0.02], [0.6, 0.75, 0.06], lit, { collide: false, glow: true }));
  }
  P.push(box([0, 1.5, l + 0.03], [0.85, 1.5, 0.1], WOOD2, { collide: false }));
  P.push(box([0, h - 0.25, l + 0.05], [w + 0.1, 0.16, 0.12], WOOD, { collide: false }));
  P.push(box([0, h - 0.25, -l - 0.05], [w + 0.1, 0.16, 0.12], WOOD, { collide: false }));
  return P;
}

// Village hall: bigger house with a square bell tower. The relay goes on top.
export function hall() {
  const P = house({ w: 7, l: 12, h: 6.4, roof: ROOF_B });
  P.push(box([0, 9, -15.4], [3.6, 10.4, 3.6], PLASTER));
  P.push(box([0, 19.7, -15.4], [5, 0.35, 5], WOOD));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.push(box([x * 4.6, 20.6, -15.4 + z * 4.6], [0.2, 0.6, 0.2], WOOD2, { collide: false }));
  P.push(box([0, 14.6, -11.72], [1.3, 1.3, 0.1], WARM, { collide: false, glow: true }));
  P.push(slab([5, 20, -15.4], [30, 0, -15.4], 2.2, 0.8, WOOD));              // ramp up the tower, skiable
  return P;
}
export const HALL_TOP = [0, 20.05, -15.4];

// Anchor relay / broadcast mast: a low deck with a console and a tall antenna.
export function mast(T, opt = {}) {
  const P = [];
  P.push(box([0, 0.5, 0], [5.4, 1.1, 5.4], COLORS.metal));
  P.push(slab([0, 1.6, 5.4], [0, 0, 11], 2.6, 0.8, COLORS.concreteDark));
  P.push(slab([0, 1.6, -5.4], [0, 0, -11], 2.6, 0.8, COLORS.concreteDark));
  for (const s of [-1, 1]) P.push(box([s * 5.1, 2.4, 0], [0.35, 0.9, 5.4], T, {}));
  P.push(box([0, 8.4, -4], [0.5, 7.2, 0.5], opt.dark ? SPIRE : COLORS.concrete));
  P.push(box([0, 12.4, -4], [2.6, 0.18, 0.18], COLORS.concrete, { collide: false }));
  P.push(box([0, 14.4, -4], [1.7, 0.16, 0.16], COLORS.concrete, { collide: false }));
  P.push(box([0, 16.1, -4], [0.35, 0.35, 0.35], opt.dark ? SEAM : T, { collide: false, glow: true }));
  return P;
}
export const MAST_OBJ = [0, 2.75, -1.6];

// Old ski-lift pylon with a cross-arm; the cable sits at LIFT_H.
export const LIFT_H = 15;
// ---- things to ride (the built-in maps and the map editor both use these; Y is a height function)
export function makeGate(Y, x, z, yaw, { up = 4.2, r = 5.2, boost = 14, y = null, n = null } = {}) { return { x, z, y: (y === null ? Y(x, z) : y) + up, yaw, r, boost, n }; }
export function makePad(Y, x, z, yaw, { power = 40, lift = 0.72, y = null } = {}) {
  const c = Math.sqrt(1 - lift * lift);
  return { x, y: y === null ? Y(x, z) : y, z, r: 2.7, dx: -Math.sin(yaw) * c, dy: lift, dz: -Math.cos(yaw) * c, power, yaw };
}
// Throws you past the first pylon and onto the cable.
export function makeLiftPad(Y, c, at = 16) {
  const Q = cableAt(c, at), L = Math.hypot(Q.tx, Q.tz) || 1, ux = Q.tx / L, uz = Q.tz / L, g = CFG.gravity, S = c.pts[0];
  const x = S.x - ux * 9 - uz * 4.2, z = S.z - uz * 9 + ux * 4.2, y = Y(x, z);
  const vy = Math.sqrt(2 * g * Math.max(5, Q.y + 0.4 - y)), dx = Q.x - x, dz = Q.z - z, vh = (Math.hypot(dx, dz) * g) / vy, power = Math.hypot(vy, vh);
  return makePad(Y, x, z, Math.atan2(-dx, -dz), { power, lift: vy / power });
}

export function pylon(h = LIFT_H) {
  return [
    box([0, h / 2 - 1.5, 0], [0.42, h / 2 + 1.3, 0.42], COLORS.metal),
    box([0, h - 0.35, 0], [2.8, 0.22, 0.3], COLORS.metal, { collide: false }),
    box([0, 0, 0], [1.3, 0.7, 1.3], COLORS.concreteDark),
    cyl([2.4, h - 0.1, 0], 0.34, 0.14, COLORS.hazard, { sides: 8 }), cyl([-2.4, h - 0.1, 0], 0.34, 0.14, COLORS.hazard, { sides: 8 }),
  ];
}

// A wall across a road with a gate in it, and two stubby towers.
export function checkpoint(T, half = 34, gap = 9) {
  const P = [], w = (half - gap) / 2;
  for (const s of [-1, 1]) {
    P.push(box([s * (gap + w), 3.6, 0], [w, 4.6, 1.3], COLORS.concrete));
    P.push(box([s * (gap + w), 8.4, 0], [w + 0.1, 0.22, 1.4], T, { collide: false }));
    P.push(box([s * (gap + 1.8), 6, 0], [2.6, 7, 2.6], COLORS.concreteDark));
    P.push(box([s * (gap + 1.8), 13.2, 0], [3.2, 0.3, 3.2], COLORS.metal));
    P.push(box([s * (gap + 1.8), 8.5, 2.66], [1, 2.6, 0.08], T, { collide: false }));
    P.push(slab([s * (half - 4), 8.2, 1.3], [s * (half - 4), 0, 18], 2.4, 0.9, COLORS.metal));
  }
  P.push(box([0, 12.4, 0], [gap + 1, 0.7, 0.9], COLORS.metal));
  P.push(box([0, 11.5, 0], [gap - 0.6, 0.14, 0.3], SEAM, { collide: false, glow: true }));
  return P;
}
export const checkpointTurrets = (gap = 9) => [[-(gap + 1.8), 13.5, 0], [gap + 1.8, 13.5, 0]];

// Wren's lift, nose down in the snow.
export function wreck() {
  const P = [], tilt = rotYXZ(0.5, 0.16, 0.12);
  P.push(box([0, 2.6, 0], [2.7, 2.1, 8], HULL, { m: tilt }));
  P.push(box([0.3, 5, 1.6], [1.6, 0.5, 4], 0x2f7bf6, { m: tilt, collide: false }));
  P.push(box([-4.4, 2.2, -7.2], [2.2, 1.6, 2.6], 0x6b7381, { m: rotYXZ(0.7, 0.3, 0.2) }));
  P.push(box([-3.9, 2.9, -8.9], [1.4, 0.7, 0.5], 0x9ef0ff, { m: rotYXZ(0.7, 0.3, 0.2), collide: false }));
  P.push(box([8, 1.6, 4], [6, 0.35, 2.1], HULL, { m: rotYXZ(-0.3, 0.05, 0.34) }));
  P.push(box([-7.2, 0.9, 5.6], [4.4, 0.35, 1.9], HULL, { m: rotYXZ(1.1, -0.1, -0.12) }));
  P.push(cyl([4.6, 1.6, -4.6], 1.3, 1.9, 0x3a4250, { sides: 8 }));
  P.push(box([13, 0.6, -6], [1.4, 1, 1.1], 0x6b7381, { m: rotYXZ(0.9, 0.2, 0.5) }));
  P.push(box([-12, 0.5, -3], [1, 0.8, 1.5], 0x6b7381, { m: rotYXZ(2.1, 0.2, 0.3) }));
  return P;
}

// Landing pad for the evac lift.
export function evacPad(T) {
  const P = [box([0, -0.5, 0], [8, 0.9, 8], COLORS.metal)];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    P.push(box([x * 7.2, 1.4, z * 7.2], [0.25, 1.4, 0.25], COLORS.concrete, { collide: false }));
    P.push(box([x * 7.2, 3, z * 7.2], [0.4, 0.3, 0.4], T, { collide: false, glow: true }));
  }
  for (const s of [-1, 1]) { P.push(box([0, 0.44, s * 5.6], [4.2, 0.05, 0.3], COLORS.hazard, { collide: false, glow: true })); P.push(box([s * 5.6, 0.44, 0], [0.3, 0.05, 4.2], COLORS.hazard, { collide: false, glow: true })); }
  return P;
}

// A shard of Spire stone growing out of the ground.
export function shard(h = 24, r = 4, seams = true) {
  const m = rotYXZ(0.4, 0.12, 0.08);
  const P = [cone([0, h / 2 - 3, 0], r, h / 2 + 2, SPIRE, { sides: 5, m }), box([0, 2.5, 0], [r * 0.62, 4, r * 0.62], SPIRE, {})];
  if (seams) P.push(cone([0, h * 0.42, 0], r * 0.68, 0.18, SEAM, { sides: 5, top: r * 0.66, m, glow: true }));
  return P;
}

// Weather station: round hut, dome, instrument mast.
export function weatherStation() {
  const P = [];
  P.push(box([0, 2.2, 0], [5, 3, 5], COLORS.concrete), box([0, 2.2, 0], [6.4, 2.6, 3], COLORS.concrete));
  P.push(cone([0, 6.4, 0], 4.6, 1.4, 0xdfe6ef, { sides: 10, top: 2 }), box([0, 5.4, 0], [5.4, 0.25, 5.4], COLORS.metal));
  P.push(box([8.4, 5, -3], [0.2, 6, 0.2], COLORS.concrete, { collide: false }), box([8.4, 10.6, -3], [1.6, 0.1, 0.1], COLORS.concrete, { collide: false }));
  P.push(cyl([9.8, 11, -3], 0.3, 0.3, COLORS.red, { sides: 6 }), cyl([7, 11, -3], 0.3, 0.3, COLORS.red, { sides: 6 }));
  for (const s of [-1, 1]) P.push(box([s * 2.4, 2.6, 5.05], [0.9, 0.8, 0.06], WARM, { collide: false, glow: true }));
  P.push(box([0, 1.5, 5.08], [0.9, 1.6, 0.1], WOOD2, { collide: false }));
  return P;
}

export function crates() {
  return [box([0, 0.8, 0], [1.4, 1, 1.1], 0x6b7a5a), box([2.4, 0.6, 0.6], [0.9, 0.8, 0.9], 0x586170, { m: rotYXZ(0.4) }), box([0.3, 2.5, 0.1], [1, 0.7, 0.8], 0x586170, { m: rotYXZ(0.2) })];
}
// Natural arch over a road: two legs and a lintel of rock.
export function arch(half = 26, h = 30, col = 0x6a4f5e) {
  return [
    box([-half, h * 0.42, 0], [6, h * 0.55, 6], col, { m: rotYXZ(0.2, 0.05, -0.1) }), box([half, h * 0.42, 0], [6.5, h * 0.55, 7], col, { m: rotYXZ(-0.3, 0.04, 0.12) }),
    box([0, h, 0], [half + 5, 4.2, 5.4], col, { m: rotYXZ(0.1, 0.02, 0.05) }), box([-half * 0.3, h + 4.6, 1], [half * 0.5, 2.4, 4], col, { m: rotYXZ(0.3, 0, 0.09) }),
  ];
}

// ------------------------------------------------------------------ the kit
// Collects a map and hands back the same world shape as buildRushWorld.
export class Kit {
  constructor(terrain, attTeam = 'blue', defTeam = 'red', seed = 5) {
    Object.assign(this, { T: terrain, attTeam, defTeam, rnd: mulberry32(seed) });
    this.pieces = []; this.objectives = []; this.turrets = []; this.stations = []; this.rocks = []; this.trees = [];
    this.fields = emptyFields(); this.sectors = []; this.keepOut = []; this.drones = []; this.marks = {}; this.logs = []; this.smoke = [];
  }
  col(team) { return COLORS[team] || team; }
  y(x, z) { return this.T.height(x, z); }
  put(list, x, z, yaw = 0, { y = null, clear = 16, tag = 'rush' } = {}) {
    const h = y === null ? this.y(x, z) : y;
    placePieces(list, [x, h, z], yaw, this.pieces, tag);
    if (clear) this.keepOut.push({ x, z, r: clear });
    return { x, z, h, yaw };
  }
  at(f, v) { return local(f, f.yaw || 0, v); }

  // An objective the Rush rules (or a mission) can use.
  objective(kind, x, z, yaw, sector, letter, { team = this.defTeam, hp = null, turrets = true, pieces = true, y = null } = {}) {
    const f = { x, z, h: y === null ? this.y(x, z) : y, yaw };
    const B = { bunker: [bunker, BUNKER_OBJ, BUNKER_TURRETS, 34], tower: [tower, TOWER_OBJ, TOWER_TURRETS, 50], fortress: [fortress, FORT_OBJ, FORT_TURRETS, 60], mast: [mast, MAST_OBJ, [], 18], bare: [() => [], [0, 1.15, 0], [], 10] }[kind];
    if (pieces) this.put(B[0](this.col(team)), x, z, yaw, { y: f.h, clear: B[3] });
    const o = local(f, yaw, B[1]);
    const reactor = kind === 'fortress';
    const O = {
      id: `${sector + 1}${letter}`, letter, sector, type: kind, yaw, x: o.x, y: o.y, z: o.z,
      he: reactor ? [4.4, 6.2, 4.4] : [1.3, 1.15, 0.8], hp: hp || (reactor ? 1600 : 900), team,
      armPoint: reactor ? local(f, yaw, [0, 0, 6]) : { x: o.x, y: o.y - 1.1, z: o.z },
    };
    this.objectives.push(O);
    if (turrets) for (const t of B[2]) this.turrets.push({ ...local(f, yaw, t), team, group: null, sector, respawnTime: 45 });
    return O;
  }
  turret(x, y, z, sector = 0, team = this.defTeam) { this.turrets.push({ x, y, z, team, group: null, sector, respawnTime: 45 }); }
  spawnPad(team, x, z, yaw, big = false) {
    const f = this.put(spawnPad(this.col(team), big), x, z, yaw, { clear: big ? 26 : 14 });
    this.stations.push({ x, y: f.h, z, fixed: true, team });
    return { x, y: f.h, z, yaw };
  }
  station(team, x, z, yaw = 0, y = null) {
    const f = this.put([box([0, -0.4, 0], [3.4, 0.8, 3.4], COLORS.metal)], x, z, yaw, { y, clear: 10 });
    this.stations.push({ x, y: f.h + 0.4, z, fixed: true, team, yaw });
  }
  // Movement toys
  gate(x, z, yaw, o = {}) { const g = makeGate((a, b) => this.y(a, b), x, z, yaw, o); this.fields.gates.push(g); return g; }
  vent(x, z, { r = 7, h = 90, power = 27 } = {}) { const v = { x, y: this.y(x, z), z, r, h, power }; this.fields.vents.push(v); this.keepOut.push({ x, z, r: r + 6 }); return v; }
  pad(x, z, yaw, o = {}) { const p = makePad((a, b) => this.y(a, b), x, z, yaw, o); this.fields.pads.push(p); this.keepOut.push({ x, z, r: 8 }); return p; }
  // A lift line through [x, z] points: pylons + a cable you can grind.
  lift(points, h = LIFT_H, { pad = true } = {}) {
    const tops = points.map(([x, z, hh]) => {
      const H = hh || h, y = this.y(x, z), n = points.length;
      const i = points.findIndex((q) => q[0] === x && q[1] === z), a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
      this.put(pylon(H), x, z, Math.atan2(b[0] - a[0], b[1] - a[1]), { clear: 7 });
      return { x, y: y + H + 0.25, z };
    });
    const c = makeCable(tops);
    this.fields.cables.push(c);
    if (pad) this.liftPad(c);
    return c;
  }
  // A pad that throws you past the first pylon and onto the cable.
  liftPad(c, at = 16) { const p = makeLiftPad((a, b) => this.y(a, b), c, at); this.fields.pads.push(p); this.keepOut.push({ x: p.x, z: p.z, r: 8 }); return p; }
  // Signal logs to find (story collectibles).
  log(id, x, z, up = 1.4, y = null) { this.logs.push({ id, x, z, y: (y === null ? this.y(x, z) : y) + up }); }

  scatter({ rocks = 70, trees = 200, bx = 480, bz = 860, rockMax = 6, treeTop = 140, ok = null, treeOk = null } = {}) {
    const rnd = this.rnd, n = { x: 0, y: 1, z: 0 };
    const clear = (x, z, r) => this.keepOut.every((k) => Math.hypot(x - k.x, z - k.z) > k.r + r) && (!ok || ok(x, z));
    for (let i = 0, c = 0; c < rocks && i < 5000; i++) {
      const x = (rnd() - 0.5) * 2 * bx, z = (rnd() - 0.5) * 2 * bz, r = 1.2 + Math.pow(rnd(), 2.2) * rockMax;
      if (!clear(x, z, r)) continue;
      const y = this.T.sample(x, z, n);
      this.rocks.push({ x, y: y - r * 0.35, z, r, rot: rnd() * 6.28, squash: 0.6 + rnd() * 0.4 });
      c++;
    }
    for (let i = 0, c = 0; c < trees && i < 9000; i++) {
      const gx = (rnd() - 0.5) * 2 * bx, gz = (rnd() - 0.5) * 2 * bz, m = 3 + Math.floor(rnd() * 6);
      for (let k = 0; k < m && c < trees; k++) {
        const x = gx + (rnd() - 0.5) * 50, z = gz + (rnd() - 0.5) * 50;
        if (!clear(x, z, 8) || (treeOk && !treeOk(x, z))) continue;
        const y = this.T.sample(x, z, n);
        if (n.y < 0.84 || y > treeTop) continue;
        const s = 0.75 + rnd() * 0.7;
        this.trees.push({ x, y, z, s, r: 0.55 * s, top: y + 10 * s });
        c++;
      }
    }
  }

  finish(extra = {}) {
    for (const o of this.objectives) {
      if (o.type !== 'fortress') this.pieces.push({ ...box([o.x, o.y, o.z], o.he, COLORS.metal), m: rotYXZ(o.yaw), tag: 'console', invisible: true });
    }
    const boxes = [];
    for (const p of this.pieces) if (p.collide && p.shape === 'box') boxes.push({ c: p.c, he: p.he, m: p.m, br: Math.hypot(p.he[0], p.he[1], p.he[2]) });
    if (!this.sectors.length) { const s = { x: 0, y: this.y(0, 0), z: 0, yaw: 0 }; this.sectors.push({ att: s, def: s }); }
    return {
      pieces: this.pieces.filter((p) => !p.invisible), boxes, rocks: this.rocks, trees: this.trees, stations: this.stations, objectives: this.objectives, sectors: this.sectors,
      defense: { gens: [], turrets: this.turrets, drones: this.drones }, flags: null, spawn: this.sectors[0].att, attTeam: this.attTeam, defTeam: this.defTeam,
      fields: this.fields, marks: this.marks, logs: this.logs, smoke: this.smoke, ...extra,
    };
  }
}
