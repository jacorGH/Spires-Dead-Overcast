// What the v1.0 weapons, abilities and packs actually do. Mixed into Combat
// (see the bottom of combat.js), so `this` is the Combat instance everywhere.
// Pure JS: no Three, runs headless in tests and on the co-op host.

import { Player } from './physics.js';
import { CLASSES, PACKS, CHORD_BURST, SLAM, BURN, FROST, SHOCK } from './loadout.js';

const TARGET_R = { drone: 1.6, turret: 1.6, gen: 2.6, objective: 1.9 };
const len3 = Math.hypot;

export const Arsenal = {
  // ---------------------------------------------------------------- finding and hurting things
  // Calls fn(target, x, y, z, radius, part) for everything `team` can hurt.
  eachFoe(team, fn) {
    for (const a of this.actors) if (!a.dead && a.team !== team) fn(a, a.p.pos.x, a.p.pos.y + 0.9, a.p.pos.z, 1.05, null);
    for (const d of this.decoys) if (d.team !== team) fn(d, d.p.pos.x, d.p.pos.y + 0.9, d.p.pos.z, 1.05, null);
    for (const u of this.units) {
      if (!u.alive || u.team === team || u.ghost) continue;
      if (u.parts) for (const q of u.parts) fn(u, q.x, q.y, q.z, q.r, q);
      else fn(u, u.p.pos.x, u.p.pos.y + u.cy, u.p.pos.z, u.r, null);
    }
    for (const t of this.targets) {
      if (!t.alive || t.team === team || (!this.enabled && t.kind !== 'objective')) continue;
      const c = this.centerOf(t);
      fn(t, c.x, c.y, c.z, TARGET_R[t.kind] || 1.5, null);
    }
  },

  hitAny(t, dmg, by, def, x, y, z, direct = true, part = null) {
    if (t.unit) this.hurtUnit(t, dmg, x, y, z, by, def, direct, part);
    else if (t.decoy) this.popDecoy(t);
    else if (t.p) this.hurt(t, dmg, x, y, z, by, def, direct);
    else this.damageTarget(t, dmg, direct, def.id, by);
  },

  pushAny(t, x, y, z) {
    if (t.unit) { const m = 1 / (t.mass || 1); t.p.vel.x += x * m; t.p.vel.y += y * m; t.p.vel.z += z * m; if (t.onPush) t.onPush(); }
    else if (t.p) t.p.applyImpulse(x, y, z);
  },

  // Everything a straight shot passes through before it hits the world.
  // Returns { stop, x, y, z, hits: [{ t, x, y, z, d, part }] } sorted by distance.
  rayHits(o, d, range, team, width = 0.8) {
    const probe = { def: { radius: 0.12 }, team, owner: null, worldOnly: true };
    let stop = range;
    for (let s = 1.2; s <= range; s += 1.2) {
      if (this.collide(probe, o.x + d.x * s, o.y + d.y * s, o.z + d.z * s)) { stop = s; break; }
    }
    const best = new Map();
    this.eachFoe(team, (t, x, y, z, r, part) => {
      const dx = x - o.x, dy = y - o.y, dz = z - o.z;
      const along = dx * d.x + dy * d.y + dz * d.z;
      if (along < 0.5 || along > stop + r + 0.6) return;
      const off = len3(dx - d.x * along, dy - d.y * along, dz - d.z * along);
      if (off > r + width + along * 0.004) return;
      const at = Math.max(0.5, along - r * 0.7);
      const prev = best.get(t);
      if (prev && prev.d <= at && !(part && part.mul > 1 && off < part.r)) return;   // a weak point in line wins
      best.set(t, { t, d: at, x: o.x + d.x * at, y: o.y + d.y * at, z: o.z + d.z * at, part });
    });
    const hits = [...best.values()].sort((a, b) => a.d - b.d);
    return { stop, x: o.x + d.x * stop, y: o.y + d.y * stop, z: o.z + d.z * stop, hits };
  },

  // Short names for targets that survive a network trip: a = trooper, u = unit, t = base defence.
  refOf(t) {
    if (!t) return null;
    if (t.unit) return `u${t.nid}`;
    if (t.p) return `a${t.id}`;
    const i = this.targets.indexOf(t);
    return i >= 0 ? `t${i}` : null;
  },
  byRef(r) {
    if (typeof r !== 'string') return null;
    const n = +r.slice(1);
    if (r[0] === 'a') return this.actors.find((a) => a.id === n && !a.dead) || null;
    if (r[0] === 'u') return this.units.find((u) => u.nid === n && u.alive) || null;
    return this.targets[n] && this.targets[n].alive ? this.targets[n] : null;
  },
  alive(t) { return !!t && (t.unit || !t.p ? t.alive : !t.dead); },

  // ---------------------------------------------------------------- Comet Lance
  lancePower(a, w = a.lo.weapon) {
    return Math.min(w.maxDmg, w.dmg + w.speedDmg * Math.max(0, a.p.speed - w.speedFrom));
  },
  fire_lance(a, o, d, w) {
    const R = this.rayHits(o, d, w.range, a.team, w.width);
    let dmg = this.lancePower(a, w), left = w.pierce, end = R.stop;
    for (const h of R.hits) {
      this.hitAny(h.t, dmg, a, w, h.x, h.y, h.z, true, h.part);
      this.pushAny(h.t, d.x * w.imp, d.y * w.imp + 3, d.z * w.imp);
      dmg *= 0.75;
      if (--left <= 0) { end = h.d; break; }
    }
    const pow = this.lancePower(a, w) / w.maxDmg;
    this.emit({ type: 'lance', x: o.x, y: o.y, z: o.z, x2: o.x + d.x * end, y2: o.y + d.y * end, z2: o.z + d.z * end, power: pow, team: a.team, by: a.id, human: a.human });
    if (!R.hits.length) this.emit({ type: 'spark', x: R.x, y: R.y, z: R.z, color: 'lance' });
  },

  // ---------------------------------------------------------------- Avalanche Drum
  fire_drum(a, o, d, w) {
    let n = 0;
    const done = new Set();
    this.eachFoe(a.team, (t, x, y, z, r, part) => {
      if (done.has(t)) return;
      const dx = x - o.x, dy = y - o.y, dz = z - o.z, L = Math.max(0.01, len3(dx, dy, dz));
      const dist = L - r;
      if (dist > w.range) return;
      if (L > 3.5 && (dx * d.x + dy * d.y + dz * d.z) / L < w.cone) return;
      done.add(t);
      const f = 1 - Math.max(0, dist / w.range) * 0.65;
      this.hitAny(t, w.dmg * f, a, w, x, y, z, true, part);
      this.pushAny(t, d.x * w.imp * f, (d.y * 0.6 + 0.28) * w.imp * f, d.z * w.imp * f);
      n++;
    });
    // Bat enemy shots straight back.
    let back = 0;
    for (const p of this.proj) {
      if (p.team === a.team || p.def.well || p.def.beacon) continue;
      const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, L = Math.max(0.01, len3(dx, dy, dz));
      if (L > w.range || (L > 3 && (dx * d.x + dy * d.y + dz * d.z) / L < w.cone * 0.8)) continue;
      const sp = Math.max(70, len3(p.vx, p.vy, p.vz) * 1.4);
      // Toward whoever fired it, if they are roughly where you are aiming.
      let ux = d.x, uy = d.y, uz = d.z;
      const s = p.owner && p.owner.p && this.alive(p.owner) ? p.owner.p.pos : null;
      if (s) {
        const sx = s.x - p.x, sy = s.y + 0.9 - p.y, sz = s.z - p.z, sl = len3(sx, sy, sz) || 1;
        if ((sx * d.x + sy * d.y + sz * d.z) / sl > 0.75) { ux = sx / sl; uy = sy / sl; uz = sz / sl; }
      }
      p.vx = ux * sp; p.vy = uy * sp; p.vz = uz * sp;
      p.team = a.team; p.owner = a; p.reflected = true; p.t = 0; p.tgt = null; p.mul = (p.mul || 1) * 1.6; p.dist = 0; p.stopAt = null;
      back++;
    }
    const k = w.selfKick / Math.max(0.5, a.p.kbMul);
    a.p.applyImpulse(-d.x * k, -d.y * k + (a.p.grounded ? 3.5 : 0), -d.z * k);
    this.emit({ type: 'drum', x: o.x, y: o.y, z: o.z, dx: d.x, dy: d.y, dz: d.z, range: w.range, hits: n, back, by: a.id, human: a.human });
    if (back) this.emitTo(a, { type: 'reflect', n: back });
  },

  // ---------------------------------------------------------------- Chord Rifle
  fire_chord(a, o, d, w) {
    const R = this.rayHits(o, d, w.range, a.team, w.width);
    const h = R.hits[0];
    const end = h ? h.d : R.stop;
    let note = 0;
    if (h) {
      const t = h.t;
      this.hitAny(t, w.dmg, a, w, h.x, h.y, h.z, true, h.part);
      if (this.alive(t) && t.kind !== 'objective') {
        t.ringN = (t.ringT > 0 ? t.ringN || 0 : 0) + 1;
        t.ringT = w.ringT;
        note = t.ringN;
        if (t.ringN >= w.ring) this.shatter(t, a, w, h);
      } else note = 1;
    } else this.emit({ type: 'spark', x: R.x, y: R.y, z: R.z, color: 'chord' });
    this.emit({ type: 'chord', x: o.x, y: o.y, z: o.z, x2: o.x + d.x * end, y2: o.y + d.y * end, z2: o.z + d.z * end, note, max: w.ring, team: a.team, by: a.id, human: a.human });
  },
  shatter(t, by, w, at = null) {
    t.ringN = 0; t.ringT = 0;
    const c = t.p ? { x: t.p.pos.x, y: t.p.pos.y + (t.cy || 0.9), z: t.p.pos.z } : this.centerOf(t);
    const def = w.ringR ? { ...CHORD_BURST, splash: w.ringR, dmg: w.ringDmg } : CHORD_BURST;
    this.emit({ type: 'shatter', x: c.x, y: c.y, z: c.z, r: def.splash, by: by ? by.id : -1, human: !!(by && by.human) });
    // Everyone still ringing in range goes off a moment later.
    const more = [];
    this.eachFoe(by.team, (o, x, y, z) => {
      if (o === t || more.includes(o) || !(o.ringT > 0) || !(o.ringN > 0)) return;
      if (len3(x - c.x, y - c.y, z - c.z) < def.splash + 4) more.push(o);
    });
    this.explode(at ? at.x : c.x, at ? at.y : c.y, at ? at.z : c.z, def, by.team, by, t);
    more.forEach((o, i) => this.later(0.14 * (i + 1), () => { if (this.alive(o) && o.ringN > 0) this.shatter(o, by, w); }));
  },

  // ---------------------------------------------------------------- Sunlance
  fire_beam(a, o, d, w) {
    const R = this.rayHits(o, d, w.range, a.team, w.width);
    const dmg = w.dmg * (this.openSky ? w.skyBonus : 1);
    for (const h of R.hits.slice(0, 5)) {
      this.hitAny(h.t, dmg, a, w, h.x, h.y, h.z, true, h.part);
      this.pushAny(h.t, d.x * w.imp, d.y * w.imp, d.z * w.imp);
    }
    this.emit({ type: 'beam', x: o.x, y: o.y, z: o.z, x2: R.x, y2: R.y, z2: R.z, hit: R.hits.length > 0, team: a.team, by: a.id, human: a.human });
  },

  // ---------------------------------------------------------------- Sonde Swarm
  // Enemies a lock-on could grab right now, nearest to the crosshair first.
  lockTargets(team, o, d, w) {
    const out = [];
    const seen = new Set();
    this.eachFoe(team, (t, x, y, z) => {
      if (seen.has(t) || t.kind === 'objective') return;
      const dx = x - o.x, dy = y - o.y, dz = z - o.z, L = len3(dx, dy, dz);
      if (L < 4 || L > w.lockRange) return;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * d.x + dy * d.y + dz * d.z) / L)));
      if (ang > w.lockCone || !this.los(o.x, o.y, o.z, x, y, z)) return;
      seen.add(t);
      out.push({ t, ang });
    });
    return out.sort((a, b) => a.ang - b.ang).map((q) => q.t);
  },
  fire_swarm(a, o, d, w, opts) {
    const locks = (opts.locks || []).filter((t) => this.alive(t)).slice(0, w.locks);
    const n = Math.max(1, Math.min(locks.length || 2, a.lo.ammo[w.id] + 1));
    a.lo.ammo[w.id] = Math.max(0, a.lo.ammo[w.id] - (n - 1));   // tryFire already took one
    const rx = Math.cos(a.p.yaw), rz = -Math.sin(a.p.yaw);
    for (let i = 0; i < n; i++) {
      const side = (i - (n - 1) / 2) * 0.55, up = 0.42 + Math.random() * 0.3;
      let ux = d.x + rx * side * 0.6, uy = d.y + up, uz = d.z + rz * side * 0.6;
      if (!locks.length) { ux = d.x + rx * side * 0.08; uy = d.y; uz = d.z + rz * side * 0.08; }
      const L = len3(ux, uy, uz), v = a.p.vel;
      const p = this.spawn(w, a.team, a, o.x + rx * side * 0.4, o.y + 0.1, o.z + rz * side * 0.4,
        (ux / L) * w.speed + v.x * w.inherit, (uy / L) * w.speed + v.y * w.inherit, (uz / L) * w.speed + v.z * w.inherit);
      p.tgt = locks[i] || null;
      p.sp = w.speed;
      if (!locks.length) p.sp = w.topSpeed;
    }
  },
  steer(p, dt) {
    const w = p.def;
    p.sp = Math.min(w.topSpeed, p.sp + 62 * dt);
    if (p.tgt && !this.alive(p.tgt)) p.tgt = null;
    let vx = p.vx, vy = p.vy, vz = p.vz;
    const L = len3(vx, vy, vz) || 1;
    vx /= L; vy /= L; vz /= L;
    if (p.tgt && p.t > 0.18) {
      const c = p.tgt.p ? { x: p.tgt.p.pos.x, y: p.tgt.p.pos.y + (p.tgt.cy || 0.9), z: p.tgt.p.pos.z } : this.centerOf(p.tgt);
      const v = p.tgt.p ? p.tgt.p.vel : null;
      const D = len3(c.x - p.x, c.y - p.y, c.z - p.z), T = Math.min(0.8, D / p.sp);
      let dx = c.x + (v ? v.x * T : 0) - p.x, dy = c.y + (v ? v.y * T * 0.6 : 0) - p.y, dz = c.z + (v ? v.z * T : 0) - p.z;
      const l = len3(dx, dy, dz) || 1;
      const k = Math.min(1, w.homing * dt * (1 + p.t));
      vx += (dx / l - vx) * k; vy += (dy / l - vy) * k; vz += (dz / l - vz) * k;
      const m = len3(vx, vy, vz) || 1;
      vx /= m; vy /= m; vz /= m;
    }
    p.vx = vx * p.sp; p.vy = vy * p.sp; p.vz = vz * p.sp;
  },

  // ---------------------------------------------------------------- Slipstream
  addPatch(x, y, z, def, team, by) {
    for (const q of this.patches) {
      if (q.team === team && len3(q.x - x, q.y - y, q.z - z) < def.patchR * 0.55) { q.t = 0; return; }
    }
    this.patches.push({ nid: ++this.nid, x, y, z, r: def.patchR, t: 0, life: def.patchLife, boost: def.patchBoost, top: def.patchTop, frost: def.frost || 0, team, by });
    if (this.patches.length > 70) this.patches.shift();
  },
  updatePatches(dt) {
    if (!this.patches.length) return;
    this.patches = this.patches.filter((q) => (q.t += dt) < q.life);
    for (const a of this.actors) {
      if (a.dead) continue;
      const p = a.p, P = p.pos;
      let mine = null, theirs = null;
      for (const q of this.patches) {
        const dx = P.x - q.x, dz = P.z - q.z;
        if (dx * dx + dz * dz > q.r * q.r || Math.abs(P.y - q.y) > 2.2) continue;
        if (q.team === a.team) { if (!mine || q.boost > mine.boost) mine = q; } else theirs = q;
      }
      if (mine && p.grounded) {
        p.ice = 0.22;
        const v = p.vel, s = len3(v.x, v.y, v.z);
        if (s < mine.top) {
          let ux = -Math.sin(p.yaw), uy = 0, uz = -Math.cos(p.yaw);
          if (s > 5) { ux = v.x / s; uy = v.y / s; uz = v.z / s; }
          v.x += ux * mine.boost * dt; v.y += uy * mine.boost * dt; v.z += uz * mine.boost * dt;
        }
      } else if (theirs && p.grounded) {
        p.slick = 0.35;
        if (theirs.frost) this.dot(a, theirs.frost, dt, theirs.by, FROST);
      }
    }
  },

  // ---------------------------------------------------------------- Lifeline
  tether(p, t, x, y, z) {
    const w = p.def, by = p.owner;
    if (!t.p) return;                                         // turrets and relays are tied down already
    // Someone else close by? Tie them together and slam them into each other.
    let mate = null, md = w.tieRange;
    this.eachFoe(p.team, (o, ox, oy, oz) => {
      if (o === t || !o.p || o.decoy || (o.mass || 1) > 6) return;
      const d = len3(ox - x, oy - y, oz - z);
      if (d < md) { md = d; mate = o; }
    });
    const rope = (q, ax, ay, az, len) => { q.tether = { x: ax, y: ay, z: az, len, t: w.tetherT, dps: w.tetherDps || 0, by }; };
    if (mate && (t.mass || 1) <= 6) {
      const A = t.p.pos, B = mate.p.pos;
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 + 0.5, mz = (A.z + B.z) / 2;
      for (const q of [t, mate]) {
        const P = q.p.pos, dx = mx - P.x, dy = my - P.y, dz = mz - P.z, L = len3(dx, dy, dz) || 1;
        const k = Math.min(30, 10 + L * 2.2);
        this.pushAny(q, (dx / L) * k, (dy / L) * k + 4, (dz / L) * k);
        rope(q, mx, my, mz, 3);
      }
      this.later(0.3, () => { for (const q of [t, mate]) if (this.alive(q)) this.hitAny(q, w.tieDmg, by, w, mx, my, mz, false); });
      this.emit({ type: 'tied', x: mx, y: my, z: mz, by: by ? by.id : -1, human: !!(by && by.human) });
      return;
    }
    if (t.decoy) return;
    const P = t.p.pos;
    rope(t, P.x, this.terrain.height(P.x, P.z), P.z, w.tetherLen);
    if (!t.unit || t.air) this.pushAny(t, 0, -14 * (t.mass || 1), 0);
    this.emit({ type: 'roped', x, y, z, by: by ? by.id : -1, human: !!(by && by.human) });
  },

  // ---------------------------------------------------------------- Firebreak
  addFire(x, y, z, def, team, by) {
    this.fires.push({ nid: ++this.nid, x, y, z, r: def.burnR, t: 0, life: def.burnLife, dps: def.burnDps, glow: def.glowR, hearth: def.hearth || 0, team, by });
    if (this.fires.length > 14) this.fires.shift();
    this.emit({ type: 'flareLand', x, y, z, by: by ? by.id : -1, human: !!(by && by.human) });
  },
  updateFires(dt) {
    if (!this.fires.length) return;
    this.fires = this.fires.filter((f) => (f.t += dt) < f.life);
    for (const f of this.fires) {
      const seen = new Set();
      this.eachFoe(f.team, (t, x, y, z, r) => {
        if (seen.has(t) || t.kind === 'objective') return;
        if (len3(x - f.x, z - f.z) > f.r + r * 0.5 || Math.abs(y - f.y) > 4.5) return;
        seen.add(t);
        this.dot(t, f.dps, dt, f.by, BURN);
      });
      if (f.hearth) for (const a of this.actors) if (!a.dead && a.team === f.team && len3(a.p.pos.x - f.x, a.p.pos.z - f.z) < f.r + 1) this.heal(a, f.hearth * dt);
    }
  },
  // Lit up by one of `team`'s flares or marked by a kestrel: shows through anything.
  revealed(t, team) {
    if (t.markT > 0) return true;
    const P = t.p ? t.p.pos : t;
    for (const f of this.fires) if (f.team === team && len3(P.x - f.x, P.y - f.y, P.z - f.z) < f.glow) return true;
    return false;
  },

  heal(a, n) { a.health = Math.min(a.maxHealth, a.health + n); },

  // Damage over time: collected per target and dealt four times a second.
  dot(t, dps, dt, by, def) {
    t.dotAcc = (t.dotAcc || 0) + dps * dt;
    t.dotT = (t.dotT || 0) + dt;
    if (t.dotT < 0.25) return;
    const n = t.dotAcc;
    t.dotAcc = 0; t.dotT = 0;
    const c = t.p ? { x: t.p.pos.x, y: t.p.pos.y + 0.9, z: t.p.pos.z } : this.centerOf(t);
    this.hitAny(t, n, by && this.actors.includes(by) ? by : null, def, c.x, c.y, c.z, false);
  },

  // ---------------------------------------------------------------- Runaway Charge
  // Skis like a trooper: gravity along the slope, launches off crests, hunts.
  stepMine(p, dt) {
    const w = p.def, N = this._mn || (this._mn = { x: 0, y: 1, z: 0 });
    const n = Math.max(1, Math.min(8, Math.ceil((len3(p.vx, p.vy, p.vz) * dt) / 1.2))), h = dt / n;
    for (let i = 0; i < n; i++) {
      p.vy -= 20 * h;
      p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
      const g = this.terrain.sample(p.x, p.z, N);
      p.ground = p.y <= g + 0.35;
      if (p.ground) {
        p.y = g + 0.3;
        const vn = p.vx * N.x + p.vy * N.y + p.vz * N.z;
        if (vn < 0) { p.vx -= N.x * vn; p.vy -= N.y * vn; p.vz -= N.z * vn; }
      }
      const hit = this.collide({ def: { radius: 0.3 }, team: p.team, owner: p.owner, worldOnly: true }, p.x, p.y + 0.4, p.z);
      if (hit && hit.kind === 'solid') {
        const vn = p.vx * hit.nx + p.vy * hit.ny + p.vz * hit.nz;
        if (vn < 0) { const e = hit.ny > 0.6 ? 1 : 1.5; p.vx -= hit.nx * vn * e; p.vy -= hit.ny * vn * e; p.vz -= hit.nz * vn * e; }
        p.x += hit.nx * 0.15; p.y += hit.ny * 0.15; p.z += hit.nz * 0.15;
      }
    }
    if (p.t > w.arm) {
      let near = null, nd = w.sniff;
      this.eachFoe(p.team, (t, x, y, z, r) => {
        if (t.kind === 'objective' && nd < 12) return;
        const d = len3(x - p.x, y - p.y, z - p.z) - r;
        if (d < nd) { nd = d; near = { x, y, z, t }; }
      });
      if (near) {
        if (nd < w.trigger) return true;
        // Turn toward them without losing speed.
        const s = Math.max(14, len3(p.vx, p.vz)), dx = near.x - p.x, dz = near.z - p.z, L = len3(dx, dz) || 1;
        const k = Math.min(1, (w.houndTurn || 1.3) * dt * 2);
        let ux = p.vx / s, uz = p.vz / s;
        ux += (dx / L - ux) * k; uz += (dz / L - uz) * k;
        const m = len3(ux, uz) || 1;
        p.vx = (ux / m) * s; p.vz = (uz / m) * s;
        if (p.ground && near.y - p.y > 5 && nd < 16) p.vy = 13;   // hop at someone above
      }
    }
    return false;
  },
  mineMul(p) { return Math.max(0.75, Math.min(2, 0.7 + len3(p.vx, p.vy, p.vz) / 55)); },

  // ---------------------------------------------------------------- Sunlamp (Lamplighter)
  addLamp(a, x, y, z) {
    this.lamps = this.lamps.filter((l) => l.by !== a);
    this.lamps.push({ nid: ++this.nid, x, y, z, r: 12, t: 0, life: 12, heal: 9, team: a.team, by: a });
    this.emit({ type: 'lampOn', x, y, z, by: a.id, human: a.human });
  },
  updateLamps(dt) {
    if (!this.lamps.length) return;
    this.lamps = this.lamps.filter((l) => l.life === Infinity || (l.t += dt) < l.life);
    for (const l of this.lamps) {
      for (const a of this.actors) {
        if (a.dead || a.team !== l.team) continue;
        const P = a.p.pos;
        if (len3(P.x - l.x, P.y - l.y, P.z - l.z) < l.r) { this.heal(a, l.heal * dt); a.p.energy = Math.min(a.p.energyMax, a.p.energy + 10 * dt); }
      }
    }
  },
  lampOver(x, y, z) { return this.lamps.find((l) => len3(x - l.x, z - l.z) < l.r + 2 && Math.abs(y - l.y) < l.r + 6) || null; },

  // ---------------------------------------------------------------- packs with a button
  packBoost(a, d) {
    const P = PACKS.boost, v = a.p.vel;
    if (a.p.grind) { a.p.grind = null; a.p.grindCd = 0.7; }
    v.x += d.x * P.power; v.y += d.y * P.power + 5; v.z += d.z * P.power;
    a.p.grounded = false; a.p.noStick = 0.3;
    a.lo.packCool = P.cooldown;
    this.emit({ type: 'boost', x: a.p.pos.x, y: a.p.pos.y + 0.8, z: a.p.pos.z, dx: d.x, dy: d.y, dz: d.z, by: a.id, human: a.human });
    return true;
  },
  packDecoy(a) {
    const p = new Player();
    p.spawn(a.p.pos, a.p.yaw);
    p.noToys = true;
    const s = Math.max(12, a.p.hSpeed), fx = -Math.sin(a.p.yaw), fz = -Math.cos(a.p.yaw);
    p.vel.x = a.p.hSpeed > 8 ? a.p.vel.x : fx * s; p.vel.y = a.p.vel.y; p.vel.z = a.p.hSpeed > 8 ? a.p.vel.z : fz * s;
    this.decoys = this.decoys.filter((d) => d.by !== a);
    this.decoys.push({ nid: ++this.nid, decoy: true, team: a.team, p, by: a, cls: a.lo.cls, t: 0, life: PACKS.decoy.life });
    a.lo.packCool = PACKS.decoy.cooldown;
    this.emit({ type: 'decoy', x: p.pos.x, y: p.pos.y + 1, z: p.pos.z, by: a.id, human: a.human });
    return true;
  },
  popDecoy(d) {
    const i = this.decoys.indexOf(d);
    if (i < 0) return;
    this.decoys.splice(i, 1);
    const P = d.p.pos;
    this.emit({ type: 'decoyPop', x: P.x, y: P.y + 1, z: P.z });
    // A burst of snow in the face for whoever fell for it.
    this.explode(P.x, P.y + 0.8, P.z, { id: 'decoy', splash: 7, dmg: 18, imp: 16, selfDmg: 0 }, d.team, d.by, null);
  },
  updateDecoys(dt) {
    for (const d of [...this.decoys]) {
      d.t += dt;
      if (d.t > d.life) { this.popDecoy(d); continue; }
      d.p.update(dt, { moveX: 0, moveY: 1, ski: true, jet: d.p.vel.y < -6 && d.p.energy > 30, jump: false, hold: false }, this.world, this.terrain);
    }
  },
  packCloak(a) {
    a.cloakT = PACKS.cloak.life;
    a.lo.packCool = PACKS.cloak.cooldown;
    this.emit({ type: 'cloak', x: a.p.pos.x, y: a.p.pos.y + 1, z: a.p.pos.z, by: a.id, human: a.human });
    return true;
  },

  // ---------------------------------------------------------------- body slams
  // Ski into someone fast enough and they are the one who gets hurt.
  updateSlams(dt) {
    for (const a of this.actors) {
      a.slamT = (a.slamT || 0) - dt;
      if (a.dead || !(a.human || a.remote || a.slams) || a.slamT > 0) continue;
      const v = a.p.vel, s = len3(v.x, v.y, v.z);
      if (s < 16) continue;
      const X = a.p.pos.x, Y = a.p.pos.y + 0.9, Z = a.p.pos.z;
      let hit = null;
      this.eachFoe(a.team, (t, x, y, z, r, part) => {
        if (hit || !t.p || t.decoy) return;
        const dx = x - X, dy = y - Y, dz = z - Z, d = len3(dx, dy, dz);
        if (d > r + 1.5) return;
        const tv = t.p.vel, rel = ((v.x - tv.x) * dx + (v.y - tv.y) * dy + (v.z - tv.z) * dz) / (d || 1);
        if (rel > 13) hit = { t, rel, x, y, z, part };
      });
      if (!hit) continue;
      const dmg = Math.min(110, (hit.rel - 9) * 2.4) * (a.boon && a.boon.slam ? a.boon.slam : 1);
      a.slamT = 0.45;
      this.pushAny(hit.t, v.x * 0.75, 9 + s * 0.12, v.z * 0.75);
      const heavy = (hit.t.mass || 1) > 6;
      v.x *= heavy ? -0.35 : 0.86; v.z *= heavy ? -0.35 : 0.86;
      if (heavy) v.y = Math.max(v.y, 9);
      this.emit({ type: 'slam', x: hit.x, y: hit.y, z: hit.z, dmg, by: a.id, human: a.human });
      this.hitAny(hit.t, dmg, a, SLAM, hit.x, hit.y, hit.z, true, hit.part);
    }
  },

  // ---------------------------------------------------------------- embers
  // Warmth the Spires drank, let go again. Ski through it for health and energy.
  dropEmbers(x, y, z, n) {
    for (let i = 0; i < n && this.embers.length < 60; i++) {
      const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 6;
      this.embers.push({ nid: ++this.nid, x, y: y + 0.5, z, vx: Math.cos(a) * s, vy: 7 + Math.random() * 6, vz: Math.sin(a) * s, t: 0, life: 14 });
    }
  },
  updateEmbers(dt) {
    if (!this.embers.length) return;
    const keep = [];
    for (const e of this.embers) {
      e.t += dt;
      if (e.t > e.life) continue;
      let got = null, pull = null, pd = 13;
      if (e.t > 0.35) {
        for (const a of this.actors) {
          if (a.dead || a.team !== this.emberTeam || !(a.human || a.remote)) continue;
          const d = len3(a.p.pos.x - e.x, a.p.pos.y + 0.8 - e.y, a.p.pos.z - e.z);
          if (d < 2.2) { got = a; break; }
          const reach = 11 + a.p.speed * 0.12;
          if (d < Math.max(pd, reach) && d < reach) { pd = d; pull = a; }
        }
      }
      if (got) {
        const m = got.boon && got.boon.ember ? got.boon.ember : 1;
        this.heal(got, 5 * m);
        got.p.energy = Math.min(got.p.energyMax, got.p.energy + 12 * m);
        this.emitTo(got, { type: 'ember' });
        this.emberCount = (this.emberCount || 0) + 1;
        continue;
      }
      if (pull) {
        const P = pull.p.pos, dx = P.x - e.x, dy = P.y + 0.8 - e.y, dz = P.z - e.z, L = len3(dx, dy, dz) || 1, s = 26 + pull.p.speed;
        const k = Math.min(1, dt * 9);
        e.vx += ((dx / L) * s - e.vx) * k; e.vy += ((dy / L) * s - e.vy) * k; e.vz += ((dz / L) * s - e.vz) * k;
      } else {
        e.vy -= 18 * dt;
        const d = Math.pow(0.25, dt);
        e.vx *= d; e.vz *= d;
      }
      e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      const g = this.terrain.height(e.x, e.z) + 0.7;
      if (e.y < g) { e.y = g; if (e.vy < 0) e.vy *= -0.35; }
      keep.push(e);
    }
    this.embers = keep;
  },

  // ---------------------------------------------------------------- timers and statuses
  later(t, fn) { this.timers.push({ t, fn }); },
  updateTimers(dt) {
    if (!this.timers.length) return;
    const due = [];
    this.timers = this.timers.filter((q) => { q.t -= dt; if (q.t > 0) return true; due.push(q); return false; });
    for (const q of due) q.fn();
  },
  // Ropes, ringing, marks and cloaks wearing off.
  statusOf(t, dt) {
    if (t.ringT > 0) { t.ringT -= dt; if (t.ringT <= 0) t.ringN = 0; }
    if (t.markT > 0) t.markT -= dt;
    const r = t.tether;
    if (!r) return;
    r.t -= dt;
    if (r.t <= 0) { t.tether = null; return; }
    if (!t.p) return;
    const P = t.p.pos, v = t.p.vel;
    if (t.p.jetBlock !== undefined) { t.p.jetBlock = 0.12; t.p.jetting = false; }
    const dx = r.x - P.x, dy = r.y - P.y, dz = r.z - P.z, d = len3(dx, dy, dz);
    if (d > r.len) {
      const ux = dx / d, uy = dy / d, uz = dz / d, out = -(v.x * ux + v.y * uy + v.z * uz);
      if (out > 0) { v.x += ux * out; v.y += uy * out; v.z += uz * out; }
      const k = Math.min(40, (d - r.len) * 9) * dt * 4;
      v.x += ux * k; v.y += uy * k; v.z += uz * k;
    }
    if (r.dps) this.dot(t, r.dps, dt, r.by, SHOCK);
  },
  clearStatus(t) { t.tether = null; t.ringN = 0; t.ringT = 0; t.markT = 0; t.dotAcc = 0; t.dotT = 0; t.cloakT = 0; },
};

export function abilityOf(a) { return CLASSES[a.lo.cls]; }
