// World layout: bases, field structures, rocks, trees. Pure data + colliders.
// Rendering reads the same piece list, so collision always matches visuals.

import { BASES } from './terrain.js';
import { mulberry32 } from './noise.js';

export const COLORS = {
  concrete: 0xc9ced6,
  concreteDark: 0x9198a6,
  metal: 0x586170,
  hazard: 0xf2c14e,
  blue: 0x2f7bf6,
  red: 0xe5484d,
  rock: 0x8a8079,
};

// ---------- tiny mat3 helpers (row-major) ----------
function mul3(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
}
export function rotYXZ(yaw = 0, pitch = 0, roll = 0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cz = Math.cos(roll), sz = Math.sin(roll);
  const Ry = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  const Rx = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const Rz = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  return mul3(mul3(Ry, Rx), Rz);
}
export function apply3(m, v) {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

// ---------- piece constructors (local space) ----------
export function box(c, he, color, opt = {}) {
  return { shape: 'box', c, he, m: opt.m || rotYXZ(), color, collide: opt.collide !== false, glow: !!opt.glow };
}
export function cyl(c, r, hy, color, opt = {}) {
  return { shape: 'cyl', c, he: [r, hy, r], m: rotYXZ(), color, collide: false, sides: opt.sides || 8, glow: !!opt.glow };
}
// Visual-only shapes: a cone (or cut-off cone), and a gable roof end.
export function cone(c, r, hy, color, opt = {}) {
  return { shape: 'cone', c, he: [r, hy, r], top: opt.top || 0, m: opt.m || rotYXZ(), color, collide: false, sides: opt.sides || 6, glow: !!opt.glow };
}
export function prism(c, he, color, opt = {}) {
  return { shape: 'prism', c, he, m: opt.m || rotYXZ(), color, collide: false, glow: !!opt.glow };
}
// A slab whose TOP surface centre-line runs from `from` to `to`.
export function slab(from, to, halfWidth, thick, color, opt = {}) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
  const L = Math.hypot(dx, dy, dz);
  const a = Math.atan2(dx, dz);
  const phi = Math.atan2(-dy, Math.hypot(dx, dz));
  const m = rotYXZ(a, phi, 0);
  const nrm = apply3(m, [0, 1, 0]);
  const ext = opt.ext ?? 0.6;
  const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
  const c = [mid[0] - nrm[0] * thick / 2, mid[1] - nrm[1] * thick / 2, mid[2] - nrm[2] * thick / 2];
  return { shape: 'box', c, he: [halfWidth, thick / 2, L / 2 + ext], m, color, collide: opt.collide !== false };
}

// ---------- base layout ----------
// Local frame: +Z points toward the middle of the map, y=0 is the plateau.
export const ROOF = 15;
export const FLAG_LOCAL = [0, ROOF, -8];

function basePieces(team) {
  const T = COLORS[team];
  const P = [];
  const R = ROOF;
  // Main keep (sunk 5 m into the plateau so it reads as built-in).
  P.push(box([0, 5, -6], [18, 10, 14], COLORS.concrete));
  // Back parapet + rear corner posts.
  P.push(box([0, R + 0.9, -19.3], [18, 0.9, 0.7], COLORS.concreteDark));
  P.push(box([17.3, R + 2.2, -19.3], [0.7, 2.2, 0.7], COLORS.metal));
  P.push(box([-17.3, R + 2.2, -19.3], [0.7, 2.2, 0.7], COLORS.metal));
  // Team trim on front face (below roof lip so it never bumps your skis).
  P.push(box([0, R - 0.7, 8.12], [18.05, 0.6, 0.2], T, { collide: false }));
  P.push(box([0, 9.4, 8.12], [18.05, 0.35, 0.2], T, { collide: false }));
  // Hanging team banners (after the key art).
  for (const sx of [-13, -7, 7, 13]) {
    P.push(box([sx, R - 4.4, 8.22], [1.15, 3.2, 0.08], T, { collide: false }));
    P.push(box([sx, R - 1.15, 8.3], [1.35, 0.12, 0.14], COLORS.metal, { collide: false }));
    P.push(box([sx, R - 7.75, 8.24], [0.6, 0.18, 0.06], T, { collide: false }));
  }
  for (const sx of [-1, 1]) {
    P.push(box([sx * 5.12, 22, -31], [0.08, 3.4, 1.2], T, { collide: false }));
  }
  // Doorway frame.
  P.push(box([0, 3.4, 8.2], [4.6, 3.4, 0.28], COLORS.metal, { collide: false }));
  P.push(box([0, 3.0, 8.3], [3.4, 3.0, 0.2], 0x2a2f38, { collide: false }));
  // Flag pedestal (visual only — so you can snag the flag at full speed).
  P.push(cyl([0, R + 0.5, -8], 1.8, 0.5, COLORS.metal, { sides: 6 }));
  P.push(cyl([0, R + 1.04, -8], 2.0, 0.06, T, { sides: 6, glow: true }));

  // Front ski ramp: roof edge -> plateau, pointing at the valley.
  P.push(slab([0, R, 8], [0, 0, 42], 6, 1.4, COLORS.metal));
  P.push(slab([5.75, R + 0.18, 8], [5.75, 0.18, 42], 0.3, 0.36, COLORS.hazard, { collide: false, ext: 0.3 }));
  P.push(slab([-5.75, R + 0.18, 8], [-5.75, 0.18, 42], 0.3, 0.36, COLORS.hazard, { collide: false, ext: 0.3 }));

  // Side buttress ramps (skiable both ways).
  P.push(slab([18, R, -6], [36, 0, -6], 6, 1.6, COLORS.concreteDark));
  P.push(slab([-18, R, -6], [-36, 0, -6], 6, 1.6, COLORS.concreteDark));

  // Rear tower — jet up for a big drop back into the valley.
  P.push(box([0, 19, -31], [5, 21, 5], COLORS.concrete));
  P.push(box([0, 40.5, -31], [8, 0.5, 8], COLORS.metal));
  P.push(box([0, 34, -31], [5.12, 1.0, 5.12], T, { collide: false }));
  P.push(box([0, 27, -31], [5.12, 0.5, 5.12], T, { collide: false }));
  P.push(box([5.5, 44.5, -36.5], [0.18, 3.5, 0.18], COLORS.metal, { collide: false }));
  P.push(box([5.5, 48.2, -36.5], [0.5, 0.25, 0.5], T, { collide: false, glow: true }));

  // Generator pods flanking the ramp. (Red's are live, destructible
  // generators built by combat.js, so they're not baked into the base mesh.)
  if (team !== 'red') {
    for (const sx of [-12, 12]) {
      P.push(box([sx, 1.6, 16], [2.6, 1.6, 2.6], COLORS.metal));
      P.push(box([sx, 3.32, 16], [2.2, 0.12, 2.2], T, { collide: false, glow: true }));
    }
  } else {
    // Turret mounts on the roof's front corners.
    for (const sx of [-14, 14]) P.push(box([sx, R + 0.5, 4.5], [1.3, 0.5, 1.3], COLORS.metal));
  }
  return P;
}

export function placePieces(local, origin, yaw, out, tag) {
  const Ry = rotYXZ(yaw);
  for (const p of local) {
    const wc = apply3(Ry, p.c);
    out.push({
      ...p,
      c: [origin[0] + wc[0], origin[1] + wc[1], origin[2] + wc[2]],
      m: mul3(Ry, p.m),
      tag,
    });
  }
}

export function baseToWorld(base, local) {
  const w = apply3(rotYXZ(base.facing), local);
  return { x: base.x + w[0], y: base.h + w[1], z: base.z + w[2] };
}

// ---------- the whole world ----------
export function buildWorld(terrain) {
  const pieces = [];
  for (const team of ['blue', 'red']) {
    const b = BASES[team];
    placePieces(basePieces(team), [b.x, b.h, b.z], b.facing, pieces, team);
  }

  // Field structures: kicker ramps and a midfield gate, laid along the route.
  const A = BASES.blue, B = BASES.red;
  const dirX = B.x - A.x, dirZ = B.z - A.z;
  const len = Math.hypot(dirX, dirZ);
  const ux = dirX / len, uz = dirZ / len;     // blue -> red
  const px = -uz, pz = ux;                    // perpendicular

  const kickers = [
    { t: 0.30, off: -70, toward: 1 },
    { t: 0.70, off: 70, toward: -1 },
    { t: 0.42, off: 150, toward: 1 },
    { t: 0.58, off: -150, toward: -1 },
  ];
  for (const k of kickers) {
    const cx = A.x + dirX * k.t + px * k.off;
    const cz = A.z + dirZ * k.t + pz * k.off;
    const fx = ux * k.toward, fz = uz * k.toward;
    const g0 = terrain.height(cx, cz) - 0.25;
    const L = 22, rise = Math.tan(15 * Math.PI / 180) * L;
    const end = [cx + fx * L, g0 + rise, cz + fz * L];
    const local = [];
    local.push(slab([cx, g0, cz], end, 7, 1.6, COLORS.metal));
    local.push(slab([cx + px * 6.7, g0 + 0.2, cz + pz * 6.7], [end[0] + px * 6.7, end[1] + 0.2, end[2] + pz * 6.7], 0.3, 0.4, COLORS.hazard, { collide: false, ext: 0.2 }));
    local.push(slab([cx - px * 6.7, g0 + 0.2, cz - pz * 6.7], [end[0] - px * 6.7, end[1] + 0.2, end[2] - pz * 6.7], 0.3, 0.4, COLORS.hazard, { collide: false, ext: 0.2 }));
    // Support wall under the lip.
    const gEnd = terrain.height(end[0], end[2]);
    const wallH = (end[1] - 1.6) - (gEnd - 4);
    if (wallH > 0) {
      local.push(box([end[0] - fx * 0.9, gEnd - 4 + wallH / 2, end[2] - fz * 0.9], [7, wallH / 2, 0.8], COLORS.concreteDark, { m: rotYXZ(Math.atan2(fx, fz)) }));
    }
    for (const p of local) pieces.push({ ...p, tag: 'field' });
  }

  // Midfield gate: two pillars + lintel. Fly through it.
  {
    const cx = A.x + dirX * 0.5, cz = A.z + dirZ * 0.5;
    const yaw = Math.atan2(ux, uz);
    const m = rotYXZ(yaw);
    const g = Math.min(terrain.height(cx + px * 16, cz + pz * 16), terrain.height(cx - px * 16, cz - pz * 16), terrain.height(cx, cz));
    for (const s of [-1, 1]) {
      pieces.push({ ...box([cx + px * 16 * s, g + 10, cz + pz * 16 * s], [2.2, 22, 2.2], COLORS.concrete, { m }), tag: 'field' });
      pieces.push({ ...box([cx + px * 16 * s, g + 24, cz + pz * 16 * s], [2.4, 0.8, 2.4], COLORS.hazard, { m, collide: false }), tag: 'field' });
    }
    pieces.push({ ...box([cx, g + 33, cz], [19, 1.2, 2.6], COLORS.metal, { m }), tag: 'field' });
    pieces.push({ ...box([cx, g + 33, cz], [19.1, 0.4, 2.7], COLORS.hazard, { m, collide: false }), tag: 'field' });
  }

  // Colliders (boxes) with a cheap bounding radius for broad-phase.
  const boxes = [];
  for (const p of pieces) {
    if (!p.collide || p.shape !== 'box') continue;
    boxes.push({ c: p.c, he: p.he, m: p.m, br: Math.hypot(p.he[0], p.he[1], p.he[2]) });
  }

  // Scatter rocks and trees (seeded, so the map is always the same).
  const rnd = mulberry32(99);
  const nrm = { x: 0, y: 1, z: 0 };
  const farFromStuff = (x, z, r) => {
    for (const b of [A, B]) if (Math.hypot(x - b.x, z - b.z) < 175 + r) return false;
    for (const p of pieces) if (p.tag === 'field' && Math.hypot(x - p.c[0], z - p.c[2]) < 40 + r) return false;
    return true;
  };
  const rocks = [];
  for (let tries = 0; rocks.length < 110 && tries < 4000; tries++) {
    const x = (rnd() - 0.5) * 1800, z = (rnd() - 0.5) * 1800;
    const r = 1.2 + Math.pow(rnd(), 2.2) * 6.5;
    if (!farFromStuff(x, z, r)) continue;
    const y = terrain.sample(x, z, nrm);
    rocks.push({ x, y: y - r * 0.35, z, r, rot: rnd() * 6.28, squash: 0.6 + rnd() * 0.4 });
  }
  const trees = [];
  for (let tries = 0; trees.length < 320 && tries < 8000; tries++) {
    // Cluster trees into groves for nicer silhouettes.
    const gx = (rnd() - 0.5) * 1700, gz = (rnd() - 0.5) * 1700;
    const count = 3 + Math.floor(rnd() * 7);
    for (let k = 0; k < count && trees.length < 320; k++) {
      const x = gx + (rnd() - 0.5) * 60, z = gz + (rnd() - 0.5) * 60;
      if (!farFromStuff(x, z, 6)) continue;
      const y = terrain.sample(x, z, nrm);
      if (nrm.y < 0.86 || y > 125 || y < 2) continue;
      const s = 0.75 + rnd() * 0.7;
      trees.push({ x, y, z, s, r: 0.55 * s, top: y + 10 * s });
    }
  }

  // Defenses (red base) — positions only; combat.js owns their state.
  const RB = BASES.red;
  const defense = {
    gens: [-12, 12].map((sx) => ({ ...baseToWorld(RB, [sx, 1.6, 16]), he: [2.6, 1.6, 2.6], yaw: RB.facing, team: 'red', group: 'red' })),
    turrets: [
      baseToWorld(RB, [-14, ROOF + 1, 4.5]),
      baseToWorld(RB, [14, ROOF + 1, 4.5]),
      baseToWorld(RB, [0, 41, -31]),
    ].map((t) => ({ ...t, team: 'red', group: 'red' })),
    drones: [
      // Midfield patrol around the gate.
      { cx: A.x + dirX * 0.5, cz: A.z + dirZ * 0.5, r: 120, h: 45, w: 0.17, phase: 0 },
      { cx: A.x + dirX * 0.5, cz: A.z + dirZ * 0.5, r: 160, h: 70, w: -0.12, phase: 2.5 },
      // Close escort around the red base.
      { cx: RB.x, cz: RB.z, r: 75, h: 38, w: 0.26, phase: 1 },
      { cx: RB.x, cz: RB.z, r: 110, h: 55, w: -0.2, phase: 4 },
    ],
  };
  for (const g of defense.gens) {
    boxes.push({ c: [g.x, g.y, g.z], he: g.he, m: rotYXZ(g.yaw), br: Math.hypot(...g.he) });
  }

  // Supply stations at home (you can deploy more in the field).
  const stations = [
    { ...baseToWorld(BASES.blue, [-12, ROOF, -14]), fixed: true, team: 'blue' },
    { ...baseToWorld(BASES.blue, [12, ROOF, -14]), fixed: true, team: 'blue' },
    { ...baseToWorld(BASES.blue, [-24, 0, 30]), fixed: true, team: 'blue' },
  ];

  const flags = {
    blue: baseToWorld(BASES.blue, FLAG_LOCAL),
    red: baseToWorld(BASES.red, FLAG_LOCAL),
  };
  const spawnPos = baseToWorld(BASES.blue, [0, ROOF, 0]);
  const spawn = { ...spawnPos, yaw: BASES.blue.facing + Math.PI };

  return { pieces, boxes, rocks, trees, flags, spawn, bases: BASES, defense, stations, objectives: [], sectors: [] };
}
