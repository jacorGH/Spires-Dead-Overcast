// Movement toys that live in the world: old ski-lift cables you can grind,
// boost gates, thermal vents and jump pads. Pure JS; Player calls in here, so
// they work the same for you, bots and friends in co-op.
//
//   world.fields = { cables: [], gates: [], vents: [], pads: [] }

export function emptyFields() { return { cables: [], gates: [], vents: [], pads: [] }; }

// A cable through a list of pylon tops, hanging a little between each pair.
export function makeCable(tops, sag = 0.035) {
  const pts = [];
  for (let i = 0; i + 1 < tops.length; i++) {
    const a = tops[i], b = tops[i + 1];
    const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const n = Math.max(3, Math.ceil(L / 14));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - Math.sin(Math.PI * t) * L * sag, z: a.z + (b.z - a.z) * t });
    }
  }
  const e = tops[tops.length - 1];
  pts.push({ x: e.x, y: e.y, z: e.z });
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z));
  let lox = Infinity, hix = -Infinity, loz = Infinity, hiz = -Infinity;
  for (const p of pts) { lox = Math.min(lox, p.x); hix = Math.max(hix, p.x); loz = Math.min(loz, p.z); hiz = Math.max(hiz, p.z); }
  return { pts, at, total: at[at.length - 1], tops, lox, hix, loz, hiz };
}

// Position and direction at distance s along a cable.
export function cableAt(c, s) {
  s = Math.max(0, Math.min(c.total, s));
  let i = 1;
  while (i < c.at.length - 1 && c.at[i] < s) i++;
  const a = c.pts[i - 1], b = c.pts[i], L = c.at[i] - c.at[i - 1] || 1, t = (s - c.at[i - 1]) / L;
  return {
    x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
    tx: (b.x - a.x) / L, ty: (b.y - a.y) / L, tz: (b.z - a.z) / L,
  };
}

const GRIND_MIN = 34, GRIND_MAX = 78, REACH = 3;

// Catch a cable if the feet are close to one. Only while skis are on, so it is a choice.
export function catchCable(pl, world) {
  const F = world.fields;
  if (!F || !F.cables.length || pl.grindCd > 0 || pl.noToys) return false;
  const p = pl.pos;
  for (const c of F.cables) {
    if (p.x < c.lox - REACH || p.x > c.hix + REACH || p.z < c.loz - REACH || p.z > c.hiz + REACH) continue;
    let best = null, bd = REACH;
    for (let i = 1; i < c.pts.length; i++) {
      const a = c.pts[i - 1], b = c.pts[i];
      const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, L2 = abx * abx + aby * aby + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / L2));
      const d = Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t), p.z - (a.z + abz * t));
      if (d < bd) { bd = d; best = c.at[i - 1] + (c.at[i] - c.at[i - 1]) * t; }
    }
    if (best === null || best < 1.5 || best > c.total - 1.5) continue;
    const q = cableAt(c, best), v = pl.vel;
    let along = v.x * q.tx + v.y * q.ty + v.z * q.tz;
    if (Math.abs(along) < 3) {   // dropped straight onto it: go where you are looking
      along = (-Math.sin(pl.yaw) * q.tx - Math.cos(pl.yaw) * q.tz) >= 0 ? 3 : -3;
    }
    pl.grind = { c, s: best, dir: Math.sign(along) || 1, v: Math.max(Math.abs(along), Math.min(GRIND_MIN, pl.speed)), t: 0 };
    pl.events.grind = 'on';
    pl.grounded = false;
    return true;
  }
  return false;
}

// One frame of sliding along a cable. Returns false when the rider lets go.
export function stepGrind(pl, dt, inp) {
  const g = pl.grind, v = pl.vel;
  g.t += dt;
  const q0 = cableAt(g.c, g.s);
  // Gravity along the cable plus the lift motor that still turns after eleven years.
  g.v += -q0.ty * g.dir * 20 * dt;
  g.v += (GRIND_MIN + 8 - g.v > 0 ? 26 : -1.5) * dt;
  g.v = Math.max(16, Math.min(GRIND_MAX, g.v));
  g.s += g.v * g.dir * dt;
  const q = cableAt(g.c, g.s);
  pl.pos.x = q.x; pl.pos.y = q.y + 0.12; pl.pos.z = q.z;
  v.x = q.tx * g.dir * g.v; v.y = q.ty * g.dir * g.v; v.z = q.tz * g.dir * g.v;
  pl.energy = Math.min(pl.energyMax, pl.energy + 30 * dt);
  pl.grounded = false; pl.jetting = false; pl.airTime += dt;
  const end = g.s <= 0.6 || g.s >= g.c.total - 0.6;
  const jump = inp.jump && g.t > 0.15, jet = inp.jet && g.t > 0.35;
  if (!end && !jump && !jet) return true;
  if (jump) v.y += 9; else if (end) v.y += 5; else v.y += 2;
  pl.pos.y += 0.4;
  pl.grind = null; pl.grindCd = 0.7; pl.noStick = 0.25;
  pl.events.grind = 'off';
  return false;
}

// Gates, vents and pads. (x0,y0,z0) is where the player was before this frame.
export function applyFields(pl, dt, world, x0, y0, z0) {
  const F = world.fields;
  if (!F) return;
  const p = pl.pos, v = pl.vel;
  pl.toyT -= dt;
  for (const g of F.gates) {
    const dx = p.x - g.x, dz = p.z - g.z;
    if (dx * dx + dz * dz > 900) continue;
    const fx = -Math.sin(g.yaw), fz = -Math.cos(g.yaw);
    const a = (x0 - g.x) * fx + (z0 - g.z) * fz, b = dx * fx + dz * fz;
    if (a * b > 0 || a === b) continue;                       // did not cross the ring's plane
    const t = a / (a - b);
    const cx = x0 + (p.x - x0) * t - g.x, cy = y0 + (p.y - y0) * t + 0.9 - g.y, cz = z0 + (p.z - z0) * t - g.z;
    if (cx * cx + cy * cy + cz * cz > g.r * g.r) continue;
    if (pl.toyT > 0 && pl.lastGate === g) continue;
    pl.lastGate = g; pl.toyT = 0.7;
    pl.events.gate = g;
    if (!g.boost) continue;
    const s = Math.hypot(v.x, v.z);
    const ux = s > 4 ? v.x / s : fx * Math.sign(b - a), uz = s > 4 ? v.z / s : fz * Math.sign(b - a);
    const add = Math.max(g.boost, 36 - s);
    v.x += ux * add; v.z += uz * add;
    pl.energy = Math.min(pl.energyMax, pl.energy + 30);
  }
  for (const o of F.vents) {
    const dx = p.x - o.x, dz = p.z - o.z, d2 = dx * dx + dz * dz;
    if (d2 > o.r * o.r || p.y < o.y - 3 || p.y > o.y + o.h) continue;
    const top = Math.min(1, (o.y + o.h - p.y) / 12);          // fades out near the top
    const want = o.power * top;
    if (v.y < want) v.y += Math.min(want - v.y, (75 + (v.y < 0 ? 60 : 0)) * dt);
    pl.grounded = false; pl.noStick = Math.max(pl.noStick, 0.12);
    pl.energy = Math.min(pl.energyMax, pl.energy + 45 * dt);
    pl.events.vent = o;
  }
  for (const o of F.pads) {
    const dx = p.x - o.x, dz = p.z - o.z;
    if (dx * dx + dz * dz > o.r * o.r || p.y < o.y - 1.5 || p.y > o.y + 2.2) continue;
    if (pl.toyT > 0 && pl.lastPad === o) continue;
    pl.lastPad = o; pl.toyT = 0.8;
    const keep = Math.max(0, v.x * o.dx + v.z * o.dz) * 0.6;
    const hl = Math.hypot(o.dx, o.dz) || 1;
    v.x = o.dx * o.power + (o.dx / hl) * keep; v.z = o.dz * o.power + (o.dz / hl) * keep; v.y = o.dy * o.power;
    pl.pos.y += 0.3;
    pl.grounded = false; pl.noStick = 0.3;
    pl.events.pad = o;
  }
}
