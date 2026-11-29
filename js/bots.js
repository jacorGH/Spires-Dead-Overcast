// Skiing bots. They drive the exact same Player physics as you, so they
// ski downhill, jet up slopes, launch off crests and disc-jump their way in.

import { WEAPONS, CLASSES } from './loadout.js';

export const BOT_NAMES = ['Vex', 'Kade', 'Rook', 'Nyx', 'Brass', 'Juno', 'Hex', 'Mako', 'Pike', 'Sable', 'Tarn', 'Wren', 'Onyx', 'Dax', 'Lux', 'Moss'];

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
    this.goal = goal;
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
    const range = 110 + this.skill * 60;
    const tgt = c.nearestVisibleEnemy(a.team, px, py + 1.5, pz, range);
    if (tgt && tgt === this.target) this.seenT += 0.15; else { this.target = tgt; this.seenT = 0; }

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
    this.inp.ski = !dodging && !atGoal && dist > 25 && (downhill || fast);

    // Jets: climb slopes, cross gaps, glide toward far goals, get unstuck.
    const rise = g ? g.y - py : 0;
    const goalAbove = g && rise > 4 && dist < 70;
    const climb = (ahead > here + 3 && dist > 25) || goalAbove;
    // Right under a high goal (tower top): go straight up first, then step over.
    if (g && rise > 1.5 && dist < 14 && !atGoal) {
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
    if (this.target && this.seenT >= 0.45 / this.skill) {
      const tp = this.target.p.pos;
      const d = Math.hypot(tp.x - px, tp.y - py, tp.z - pz);
      // Pick a weapon for the range.
      const lo = a.lo;
      const tgrounded = this.target.p.grounded;
      let want = 'xbow';
      if (d < 24 || (!tgrounded && d < 50)) want = 'shard';
      else if (tgrounded && d > 15 && d < 80 && (this.target.id + a.id) % 2 === 0) want = 'glaive';
      else if (tp.y < py - 8 && d < 110) want = 'thunder';
      const has = (w) => lo.weapons.includes(w) && (WEAPONS[w].energyCost ? p.energy >= WEAPONS[w].energyCost : (lo.ammo[w] ?? 0) > 0);
      if (!has(want)) want = lo.weapons.find(has) || lo.weapons[0];
      const idx = lo.weapons.indexOf(want);
      if (idx !== lo.cur) lo.select(idx);
      let def = WEAPONS[want];
      const err = (1.2 + d * 0.05) / this.skill;
      const o = { x: px, y: py + 1.5, z: pz };
      // Bots draw the crossbow harder the better they are.
      const charge = 0.45 + this.skill * 0.55;
      if (def.charge) {
        const m = def.chargeMin + (1 - def.chargeMin) * charge;
        def = { ...def, speed: def.speed * (0.55 + 0.45 * m) };
      }
      const straight = def.hitscan || def.spiral || def.well;
      const dir = straight
        ? norm(tp.x - o.x + (Math.random() - 0.5) * err, tp.y + 0.9 - o.y + (Math.random() - 0.5) * err, tp.z - o.z + (Math.random() - 0.5) * err)
        : c.aimAt(o.x, o.y, o.z, def, this.target, err, p.vel);
      this.aimDir = dir;
      this.fireOpts = { charge, aimDist: d };
      this.wantYaw = Math.atan2(-dir.x, -dir.z);
      this.wantPitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
      this.fireWant = d < (def.botRange || 150);
    } else if (mx !== 0 || mz !== 0) {
      this.wantYaw = Math.atan2(-mx, -mz);
      this.wantPitch = 0;
    }
  }
}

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
  }
};

function norm(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}
