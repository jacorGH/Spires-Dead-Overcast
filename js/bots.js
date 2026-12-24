// Skiing bots. They drive the exact same Player physics as you, so they
// ski downhill, jet up slopes, launch off crests and disc-jump their way in.

import { CLASSES, PACKS } from './loadout.js';

export const BOT_NAMES = ['Vex', 'Kade', 'Rook', 'Nyx', 'Brass', 'Juno', 'Hex', 'Mako', 'Pike', 'Sable', 'Teal', 'Wick', 'Onyx', 'Dax', 'Lux', 'Moss', 'Ash', 'Bryn', 'Cole', 'Fenn', 'Gale', 'Harl', 'Ivo', 'Joss', 'Lark', 'Odd', 'Perr', 'Rue', 'Skye', 'Tove'];

const ZERO = { x: 0, y: 0, z: 0 };

export class BotBrain {
  constructor(actor, combat, terrain, skill = 0.6) {
    this.a = actor;
    this.c = combat;
    this.t = terrain;
    this.skill = skill;
    this.thinkT = Math.random() * 0.2;
    this.target = null;
    this.seenT = 0;
    this.jetHold = false;
    this.jetMode = '';
    this.jetT = 0;
    this.stuckT = 0;
    this.goal = null;
    this.moveX = 0; this.moveZ = 0;    // desired world move dir
    this.inp = { moveX: 0, moveY: 0, ski: false, jet: false, jump: false };
    this.wantYaw = actor.p.yaw;
    this.wantPitch = 0;
    this.fireWant = false;
    this.fireOpts = {};
    this.aimDir = { x: 0, y: 0, z: -1 };
    this.strafe = Math.random() < 0.5 ? 1 : -1;
    this.strafeT = 0;
    this.time = Math.random() * 10;
  }

  // goal: { x, y, z, radius, hold } — supplied by the game mode.
  update(dt, goal) {
    const a = this.a, p = a.p;
    this.time += dt;
    if (a.dead) return null;
    if (a.calm) {                          // lowered weapons: standing and looking up
      this.fireWant = false; this.target = null;
      p.pitch += (0.5 - p.pitch) * Math.min(1, dt * 2);
      return { moveX: 0, moveY: 0, ski: false, jet: false, jump: false };
    }
    this.goal = goal;
    if (a.role === 'sniper') this.longsight(dt);
    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.thinkT = 0.15 + Math.random() * 0.05; this.think(); }

    // Turn toward the desired facing at a skill-limited rate (bots aren't aimbots).
    const rate = (3 + this.skill * 7) * dt;
    let dy = this.wantYaw - p.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    p.yaw += Math.max(-rate, Math.min(rate, dy));
    p.pitch += Math.max(-rate, Math.min(rate, this.wantPitch - p.pitch));

    // World move direction -> stick input relative to where we're facing.
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    this.inp.moveY = this.moveX * fx + this.moveZ * fz;
    this.inp.moveX = this.moveX * rx + this.moveZ * rz;

    // Fire once our facing is close to the aim.
    if (this.fireWant && Math.abs(dy) < 0.12 && a.lo.cool <= 0) {
      const o = { x: p.pos.x, y: p.pos.y + 1.5, z: p.pos.z };
      this.c.tryFire(a, o, this.aimDir, this.fireOpts);
    }
    const out = { ...this.inp };
    this.inp.jump = false;
    return out;
  }

  think() {
    const a = this.a, p = a.p, c = this.c, T = this.t, g = this.goal;
    const px = p.pos.x, py = p.pos.y, pz = p.pos.z;

    // ---- target ----
    const range = (110 + this.skill * 60) * (a.sight || 1);
    const tgt = a.focus && !a.focus.dead && Math.hypot(a.focus.p.pos.x - px, a.focus.p.pos.z - pz) < range ? a.focus
      : c.nearestVisibleEnemy(a.team, px, py + 1.5, pz, range);
    if (tgt && tgt === this.target) this.seenT += 0.15; else { this.target = tgt; this.seenT = 0; }
    // Told to break something (a wreck, a relay): shoot at it in turns with the people defending it.
    let aimAt = this.target;
    const S = a.siege;
    if (S && S.alive && (!aimAt || this.time % 6 < 3)) {
      const dx = S.x - px, dy = S.y - py, dz = S.z - pz, L = Math.hypot(dx, dy, dz) || 1, r = Math.max(...(S.he || [2])) + 1.4;
      if (L < 105 && L > r && c.los(px, py + 1.5, pz, S.x - (dx / L) * r, S.y + 0.6 - (dy / L) * r, S.z - (dz / L) * r)) aimAt = { p: { pos: S, vel: ZERO, grounded: true }, cy: 0, thing: true };
    }

    // ---- movement ----
    let mx = 0, mz = 0, dist = 0;
    if (g) {
      mx = g.x - px; mz = g.z - pz;
      dist = Math.hypot(mx, mz);
      if (dist > 0.01) { mx /= dist; mz /= dist; }
    }
    const atGoal = g && dist < (g.radius || 3);
    if (atGoal) {
      mx = 0; mz = 0;
      if (this.target || !g.hold) {
        // Dodge around while holding the point.
        this.strafeT -= 0.15;
        if (this.strafeT <= 0) { this.strafe *= -1; this.strafeT = 0.8 + Math.random() * 1.2; }
        const rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw);
        mx = rx * this.strafe * 0.7; mz = rz * this.strafe * 0.7;
      }
    }
    // Get out from under an incoming strike.
    let dodging = false;
    for (const st of c.strikes) {
      const dx = px - st.x, dz = pz - st.z, d = Math.hypot(dx, dz);
      if (d >= st.r + 3) continue;
      // Each bot decides once per strike whether it noticed in time.
      if (!st.noticed) st.noticed = new Map();
      if (!st.noticed.has(this)) st.noticed.set(this, Math.random() < 0.3 + this.skill * 0.5);
      if (st.noticed.get(this)) {
        mx = d > 0.1 ? dx / d : 1; mz = d > 0.1 ? dz / d : 0;
        dodging = true;
        break;
      }
    }
    this.moveX = mx; this.moveZ = mz;

    // Ski when heading downhill or already fast; plant feet near the goal.
    const here = T.height(px, pz);
    const ahead = T.height(px + mx * 22, pz + mz * 22);
    const downhill = ahead < here - 1.2;
    const fast = p.hSpeed > 14;
    // Going somewhere to stand still: skis off in time to stop there.
    const brake = g && g.hold ? 14 + Math.max(0, p.hSpeed - 12) * 1.25 : 25;
    this.inp.ski = !dodging && !atGoal && dist > brake && (downhill || fast);

    // Jets: climb slopes, cross gaps, glide toward far goals, get unstuck.
    const rise = g ? g.y - py : 0;
    const goalAbove = g && rise > 4 && dist < 70;
    const climb = (ahead > here + 3 && dist > 25) || goalAbove;
    // Right under a high goal (tower top): go straight up first, then step over.
    if (g && rise > 3 && dist < 14 && !atGoal) {
      if (this.jetHold || !p.grounded) { this.moveX = 0; this.moveZ = 0; }
      else { this.moveX = -mx * 0.4; this.moveZ = -mz * 0.4; } // back off the wall while charging
    }
    const wantMove = mx !== 0 || mz !== 0;
    if (wantMove && p.hSpeed < 2 && p.grounded) this.stuckT += 0.15; else this.stuckT = 0;
    const stuck = this.stuckT > 0.9;
    const need = goalAbove ? Math.min(p.energyMax * 0.92, 40 + rise * 4) : 55;
    this.jetT += 0.15;
    if (this.jetHold) {
      const m = this.jetMode;
      let stop = p.energy < 6;
      if (m === 'climb') stop = stop || (goalAbove ? py > g.y + 2.5 : (!climb && (p.grounded || p.vel.y > 6))) || p.vel.y > 14 || py - here > 45;
      if (m === 'glide') stop = stop || p.vel.y > 0 || p.energy < 25;
      if (m === 'evade' || m === 'stuck') stop = stop || this.jetT > 0.6;
      if (stop) this.jetHold = false;
    } else if (p.energy > need && (climb || stuck)) {
      this.jetHold = true; this.jetMode = stuck ? 'stuck' : 'climb'; this.jetT = 0;
    } else if (!p.grounded && p.vel.y < -8 && dist > 60 && p.energy > 70) {
      this.jetHold = true; this.jetMode = 'glide'; this.jetT = 0; // stretch a jump into a long glide
    } else if (this.target && p.grounded && p.energy > 85 && Math.random() < 0.06 * this.skill) {
      this.jetHold = true; this.jetMode = 'evade'; this.jetT = 0; // evasive hop
    }
    this.inp.jet = this.jetHold;
    if (stuck) { this.inp.jump = true; this.stuckT = 0; }

    // ---- class abilities ----
    this.useAbilities(g, dist, rise, here);

    // ---- aiming ----
    this.fireWant = false;
    if (a.truce) aimAt = null;
    if (aimAt && (aimAt.thing || this.seenT >= 0.45 / this.skill)) {
      const tp = aimAt.p.pos;
      const d = Math.hypot(tp.x - px, tp.y - py, tp.z - pz);
      const lo = a.lo;
      const want = this.pickWeapon(d, !aimAt.p.grounded, tp.y - py);
      const idx = lo.weapons.indexOf(want);
      if (idx !== lo.cur) lo.select(idx);
      let def = lo.def(want);
      const cy = aimAt.cy ?? 0.9;
      const err = (1.2 + d * 0.05) / this.skill;
      const o = { x: px, y: py + 1.5, z: pz };
      // Bots draw the crossbow harder the better they are.
      const charge = 0.45 + this.skill * 0.55;
      if (def.charge) {
        const m = def.chargeMin + (1 - def.chargeMin) * charge;
        def = { ...def, speed: def.speed * (0.55 + 0.45 * m) };
      }
      const straight = def.hitscan || def.spiral || def.well || def.mine || def.fire;
      const e = straight && def.hitscan ? err * 0.75 : err;
      const low = def.patch ? -0.8 : 0;                         // ice goes under their feet
      const dir = straight
        ? norm(tp.x - o.x + (Math.random() - 0.5) * e, tp.y + cy - o.y + (Math.random() - 0.5) * e, tp.z - o.z + (Math.random() - 0.5) * e)
        : c.aimAt(o.x, o.y + low, o.z, def, aimAt, err, p.vel);
      this.aimDir = dir;
      this.fireOpts = { charge, aimDist: d };
      if (def.use === 'locks') { const n = 2 + Math.round(this.skill * 3); this.fireOpts.locks = Array.from({ length: n }, () => (aimAt.thing ? S : aimAt)); }
      this.wantYaw = Math.atan2(-dir.x, -dir.z);
      this.wantPitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
      this.fireWant = d < (def.botRange || 150) && a.role !== 'sniper';
    } else if (mx !== 0 || mz !== 0) {
      this.wantYaw = Math.atan2(-mx, -mz);
      this.wantPitch = 0;
    }
  }
}

// Best weapon in hand for this range. Each weapon says what it likes in its `ai` numbers.
BotBrain.prototype.pickWeapon = function pickWeapon(d, airborne, rise) {
  const lo = this.a.lo, p = this.a.p;
  let best = lo.weapons[0], bs = -1;
  for (const id of lo.weapons) {
    const w = lo.def(id);
    if (w.energyCost ? p.energy < w.energyCost + 10 : (lo.ammo[id] ?? 0) <= 0) continue;
    const [lo2, hi, air, weight] = w.ai || [0, 120, 0, 0.5];
    let s = weight;
    if (d < lo2) s *= Math.max(0.05, d / Math.max(1, lo2)); else if (d > hi) s *= Math.max(0.02, 1 - (d - hi) / 60);
    if (air > 0) s *= airborne ? 1.4 : 0.85; else if (air < 0) s *= airborne ? 0.3 : 1.15;
    if (w.cloud && rise < -8) s *= 1.5;
    if (id === 'lance') s *= 0.5 + Math.min(1.3, p.speed / 32);
    s *= 0.8 + ((this.a.id * 7 + id.length * 13 + Math.floor(this.time / 6)) % 5) * 0.1;   // everyone has favourites, and they drift
    if (lo.weapons[lo.cur] === id) s *= 1.15;
    if (s > bs) { bs = s; best = id; }
  }
  return best;
};

// Longsight: a laser settles on you, freezes, then the shot follows it.
// Change direction once it stops moving and it misses.
BotBrain.prototype.longsight = function longsight(dt) {
  const a = this.a, p = a.p, c = this.c;
  this.shotT = (this.shotT ?? 2) - dt;
  const o = { x: p.pos.x, y: p.pos.y + 1.6, z: p.pos.z };
  if (!this.laser) {
    a.laser = null;
    if (this.shotT > 0) return;
    const t = c.nearestVisibleEnemy(a.team, o.x, o.y, o.z, 280);
    if (!t) { this.shotT = 0.5; return; }
    this.laser = { t: 0, tgt: t, lock: null };
  }
  const L = this.laser;
  L.t += dt;
  const T = L.tgt;
  if (T.dead || (!L.lock && !c.los(o.x, o.y, o.z, T.p.pos.x, T.p.pos.y + 0.9, T.p.pos.z))) { this.laser = null; a.laser = null; this.shotT = 1.2; return; }
  const settle = 1.5 / (0.7 + this.skill * 0.5);
  if (!L.lock && L.t > settle) {
    const lead = 0.42;
    L.lock = { x: T.p.pos.x + T.p.vel.x * lead, y: T.p.pos.y + 0.9 + T.p.vel.y * lead * 0.6, z: T.p.pos.z + T.p.vel.z * lead };
    c.emit({ type: 'laserLock', x: L.lock.x, y: L.lock.y, z: L.lock.z });
  }
  const q = L.lock || { x: T.p.pos.x, y: T.p.pos.y + 0.9, z: T.p.pos.z };
  a.laser = { x: q.x, y: q.y, z: q.z, hot: !!L.lock };
  p.yaw = Math.atan2(-(q.x - o.x), -(q.z - o.z)); this.wantYaw = p.yaw;
  if (L.lock && L.t > settle + 0.42) {
    const d = norm(q.x - o.x, q.y - o.y, q.z - o.z);
    const R = c.rayHits(o, d, 300, a.team, 0.35);
    const h = R.hits[0], end = h ? h.d : R.stop;
    if (h) c.hitAny(h.t, h.t.human || h.t.remote ? 42 : 26, a, LONGSHOT, h.x, h.y, h.z, true, h.part);
    c.emit({ type: 'lance', x: o.x, y: o.y, z: o.z, x2: o.x + d.x * end, y2: o.y + d.y * end, z2: o.z + d.z * end, power: 0.5, team: a.team, by: a.id, human: false, long: true });
    this.laser = null; a.laser = null; this.shotT = 3.4 / (0.6 + this.skill * 0.6);
  }
};
const LONGSHOT = { id: 'longshot', splash: 0, dmg: 44, imp: 8 };

BotBrain.prototype.useAbilities = function useAbilities(g, dist, rise) {
  const a = this.a, p = a.p, c = this.c, lo = a.lo, k = CLASSES[lo.cls];
  if (!k) return;
  const ready = (lo.abilityCool || 0) <= 0;
  const eye = { x: p.pos.x, y: p.pos.y + 1.6, z: p.pos.z };
  if (k.ability === 'deploy' && ready && g && dist < 28 && p.grounded) {
    const mine = c.turrets.find((t) => t.owner === a && t.alive);
    const crate = c.crates.find((cr) => cr.owner === a);
    if (!mine || !crate) c.useAbility(a);
  } else if (k.ability === 'beacon' && ready && this.target) {
    const tp = this.target.p.pos;
    const d = Math.hypot(tp.x - eye.x, tp.z - eye.z);
    if (d > 25 && d < 80) {
      // Lob it: aim above the target to land on it.
      const up = d * 0.012 + 0.25;
      c.useAbility(a, eye, norm(tp.x - eye.x, tp.y - eye.y + d * up, tp.z - eye.z));
    }
  } else if (k.ability === 'skyhook' && ready && !a.hook && g && rise > 8 && dist < 70) {
    c.useAbility(a, eye, norm(g.x - eye.x, g.y + 2 - eye.y, g.z - eye.z));
  } else if (k.ability === 'shield') {
    if (!lo.shieldOn && a.health < 55 && p.energy > 60 && this.target) c.useAbility(a);
    else if (lo.shieldOn && (p.energy < 15 || !this.target)) c.useAbility(a);
  } else if (k.ability === 'lamp' && ready && p.grounded && p.hSpeed < 14) {
    const hurt = c.actors.some((o) => !o.dead && o.team === a.team && o.health < o.maxHealth * 0.6 && Math.hypot(o.p.pos.x - p.pos.x, o.p.pos.z - p.pos.z) < 14);
    const strike = c.strikes.some((s) => Math.hypot(s.x - p.pos.x, s.z - p.pos.z) < 12);
    if (hurt || strike) c.useAbility(a);
  } else if (k.ability === 'kestrel' && ready && this.target && this.seenT > 0.5) {
    c.useAbility(a, eye, norm(this.target.p.pos.x - eye.x, this.target.p.pos.y - eye.y, this.target.p.pos.z - eye.z));
  }
  // Packs with a button.
  const pk = PACKS[lo.pack];
  if (pk && pk.active && lo.packCool <= 0) {
    if (lo.pack === 'boost' && g && dist > 60 && p.hSpeed < 26 && p.grounded) c.usePack(a, norm(g.x - eye.x, 6, g.z - eye.z));
    else if (lo.pack === 'decoy' && this.target && a.health < a.maxHealth * 0.6) c.usePack(a);
    else if (lo.pack === 'cloak' && g && dist > 40 && !this.target) c.usePack(a);
  }
};

function norm(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}
