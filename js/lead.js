// Lead indicator math (pure JS, no Three.js, so it can be tested headless).
//
// Picks the enemy closest to the crosshair (troopers, and drones when base
// defences are on) and solves where your projectile and the target meet:
//   |R + V t| = speed * t
// where R = target - you, V = target velocity - the share of your velocity the
// shot inherits. The aim point is you + R + V t, raised by the drop for lobbed shots.

export function shotSpeed(w, lo) {
  if (!w.charge) return w.speed;
  const c = lo.charging ? Math.min(1, lo.charge / w.charge) : 1;
  const mul = w.chargeMin + (1 - w.chargeMin) * c;
  return w.speed * (0.55 + 0.45 * mul);
}

// Weapons that land exactly where you aim have no lead.
export function weaponLeads(w) {
  return !!w && !w.hitscan && !w.spiral && !w.well && !w.fire && !w.mine && !!w.speed;
}

// Candidates: { x, y, z, vx, vy, vz, ref }
export function leadCandidates(combat) {
  const out = [];
  const me = combat.human;
  for (const a of combat.actors) {
    if (a.dead || a === me || (me && a.team === me.team)) continue;
    const p = a.p;
    out.push({ x: p.pos.x, y: p.pos.y + 0.9, z: p.pos.z, vx: p.vel.x, vy: p.vel.y, vz: p.vel.z, ref: a });
  }
  for (const u of combat.units || []) {
    if (!u.alive || u.ghost || (me && u.team === me.team)) continue;
    const p = u.p, big = u.parts && (u.boss || u.kind === 'harrow');
    // Big machines: lead the part worth hitting (an open core, a leg, an engine, a lock).
    if (big) { for (const q of u.parts) if (q.mul >= 1) out.push({ x: q.x, y: q.y, z: q.z, vx: p.vel.x, vy: 0, vz: p.vel.z, ref: u }); } else out.push({ x: p.pos.x, y: p.pos.y + u.cy, z: p.pos.z, vx: p.vel.x, vy: p.vel.y, vz: p.vel.z, ref: u });
  }
  if (combat.enabled) {
    for (const d of combat.drones) {
      if (!d.alive || (me && d.team === me.team)) continue;
      out.push({ x: d.x, y: d.y, z: d.z, vx: d.vx || 0, vy: 0, vz: d.vz || 0, ref: d });
    }
  }
  return out;
}

// cam: {x,y,z}; fwd: unit vector; shooterVel: {x,y,z}.
// Returns { target, x, y, z, t } or null.
export function computeLead(combat, cam, fwd, shooterVel, w, lo, cone = 0.3) {
  if (!weaponLeads(w)) return null;
  const speed = shotSpeed(w, lo);
  const range = (w.botRange || 150) * 1.6;
  let best = null, bestA = cone;
  for (const c of leadCandidates(combat)) {
    const dx = c.x - cam.x, dy = c.y - cam.y, dz = c.z - cam.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > range || d < 3) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fwd.x + dy * fwd.y + dz * fwd.z) / d)));
    if (ang < bestA && combat.los(cam.x, cam.y, cam.z, c.x, c.y, c.z)) { bestA = ang; best = c; }
  }
  if (!best) return null;
  const inh = w.inherit || 0;
  const rx = best.x - cam.x, ry = best.y - cam.y, rz = best.z - cam.z;
  const vx = best.vx - shooterVel.x * inh, vy = best.vy - shooterVel.y * inh, vz = best.vz - shooterVel.z * inh;
  const A = vx * vx + vy * vy + vz * vz - speed * speed;
  const B = 2 * (rx * vx + ry * vy + rz * vz);
  const C = rx * rx + ry * ry + rz * rz;
  let t;
  if (Math.abs(A) < 1e-6) t = B < 0 ? -C / B : NaN;
  else {
    const disc = B * B - 4 * A * C;
    if (disc < 0) return null;
    const q = Math.sqrt(disc);
    const t1 = (-B - q) / (2 * A), t2 = (-B + q) / (2 * A);
    const lo2 = Math.min(t1, t2), hi = Math.max(t1, t2);
    t = lo2 > 0 ? lo2 : hi;
  }
  if (!(t > 0) || t > 5) return null;
  const drop = 0.5 * (w.grav || 0) * t * t;
  return { target: best, x: cam.x + rx + vx * t, y: cam.y + ry + vy * t + drop, z: cam.z + rz + vz * t, t };
}
