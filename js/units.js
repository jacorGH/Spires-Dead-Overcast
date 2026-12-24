// The Spires' own machines, and anything else that fights but isn't a trooper.
// Mixed into Combat (like arsenal.js). Pure JS, no Three.
//
//   shrike   dives at you out of the cloud, firing needles
//   burr     a spiked ball that rolls after you (faster downhill) and bursts
//   lantern  floats overhead and calls Overcast strikes down on you
//   harrow   a three-legged walker: stomps, sweeps a beam, spits burrs
//   sledge   the armoured convoy sled on the Glass Road
//   kestrel  the Falconer's bird (friendly)
//   anchor, balloon   see bosses.js

const len3 = Math.hypot;
const rnd = (a, b) => a + Math.random() * (b - a);

export const UNIT_KINDS = {
  shrike: { name: 'SHRIKE', hp: 42, r: 1.35, cy: 0, mass: 0.7, air: true, embers: 3, score: 60 },
  burr: { name: 'BURR', hp: 20, r: 0.95, cy: 0.8, mass: 0.6, embers: 2, score: 25 },
  lantern: { name: 'LANTERN', hp: 95, r: 2.1, cy: 0, mass: 3, air: true, embers: 6, score: 120 },
  harrow: { name: 'HARROW', hp: 1500, r: 3.4, cy: 11, mass: 60, embers: 14, score: 600, boss: true },
  sledge: { name: 'CONVOY SLEDGE', hp: 900, r: 4.2, cy: 2.6, mass: 90, embers: 10, score: 500, boss: true },
  kestrel: { name: 'KESTREL', hp: 1, r: 0.4, cy: 0, mass: 0.2, air: true, embers: 0, score: 0, ghost: true },
  anchor: { name: 'ROOT ANCHOR', hp: 3000, r: 6, cy: 24, mass: 999, embers: 30, score: 2000, boss: true },
  balloon: { name: 'BALLOON', hp: 1, r: 1.7, cy: 0, mass: 0.4, air: true, embers: 2, score: 5 },
};

export const UNIT_WEAPONS = {
  needle: { id: 'needle', color: 0xff5a5a, speed: 105, inherit: 0, grav: 0, radius: 0.18, hitRadius: 0.55, life: 1.8, splash: 0, dmg: 6, imp: 2, explodeOnExpire: false },
  burrpop: { id: 'burrpop', splash: 5.5, dmg: 26, imp: 19 },
  stomp: { id: 'stomp', splash: 15, dmg: 34, imp: 26 },
  hbeam: { id: 'hbeam', splash: 0, dmg: 5, imp: 3 },
};

// The bits of Player that shared code expects a target to have.
function body(x, y, z) {
  return {
    pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: false, airTime: 1, skiing: false, jetting: false, kbMul: 1,
    get speed() { return len3(this.vel.x, this.vel.y, this.vel.z); },
    get hSpeed() { return len3(this.vel.x, this.vel.z); },
    applyImpulse(a, b, c) { this.vel.x += a; this.vel.y += b; this.vel.z += c; },
  };
}

export class Unit {
  constructor(kind, team, x, y, z, opts = {}) {
    const K = UNIT_KINDS[kind];
    Object.assign(this, {
      unit: true, kind, team, name: K.name, r: K.r, cy: K.cy, mass: K.mass, air: !!K.air, ghost: !!K.ghost, boss: !!K.boss,
      p: body(x, y, z), hp: K.hp, max: K.hp, alive: true, enabled: true, t: 0, st: 'idle', stT: 0, cool: 1 + Math.random() * 2,
      scan: Math.random() * 0.4, tgt: null, parts: null, hurtT: 0, spin: Math.random() * 6, skill: 1, phase: Math.random() * 6.28,
    }, opts);
    if (opts.hp) this.max = opts.hp;
  }
  get dead() { return !this.alive; }
}

export const Units = {
  spawnUnit(kind, team, x, y, z, opts = {}) {
    const g = this.terrain.height(x, z);
    if (y === null || y === undefined) y = UNIT_KINDS[kind].air ? g + 30 : g;
    const u = new Unit(kind, team, x, y, z, opts);
    u.nid = ++this.nid;
    const mul = this.unitHp || 1;
    if (!opts.hp) { u.hp *= mul; u.max *= mul; }
    if (kind === 'harrow') {
      u.legs = [0, 1, 2].map((i) => ({ name: `leg${i}`, i, hp: 230 * mul, max: 230 * mul, broken: false }));
      this.placeHarrow(u);
    }
    if (kind === 'sledge') {
      u.engines = [0, 1, 2].map((i) => ({ name: `engine${i}`, i, hp: 240 * mul, max: 240 * mul, broken: false }));
      this.placeSledge(u);
    }
    if (kind === 'anchor') this.setupAnchor(u);
    this.units.push(u);
    this.emit({ type: 'unitSpawn', kind, x, y: y + u.cy, z, unit: u });
    return u;
  },

  livingUnits(team, kind = null) { return this.units.filter((u) => u.alive && u.team === team && !u.ghost && (!kind || u.kind === kind)); },

  hurtUnit(u, dmg, x, y, z, by, def, direct, part) {
    if (!u.alive || dmg <= 0) return;
    if (u.invuln) { if (by && !def.dot) this.emitTo(by, { type: 'immune', kind: u.kind, text: u.immuneText || null }); return; }
    let mul = (by && by.dmgOut ? by.dmgOut : 1) * (u.markT > 0 ? 1.2 : 1);
    if (part) mul *= part.mul; else if (u.bodyMul !== undefined) mul *= u.bodyMul;
    dmg *= mul;
    const L = part && part.link;            // a leg or an engine with its own health
    if (L && !L.broken) {
      L.hp -= dmg;
      if (L.hp <= 0) { L.hp = 0; L.broken = true; this.partBroken(u, L, by); }
    }
    u.hp -= dmg * (part && part.share !== undefined ? part.share : 1);
    u.hurtT = 0.12;
    const crit = !!(part && part.mul > 1.4);
    if (by) this.emitTo(by, { type: 'hit', kind: 'unit', name: u.name, direct, frac: Math.max(0, L && !L.broken ? L.hp / L.max : u.hp / u.max), crit, dot: !!def.dot });
    if (u.hp <= 0) this.killUnit(u, by, def, direct);
  },

  killUnit(u, by, def, direct) {
    if (!u.alive) return;
    u.alive = false; u.hp = 0;
    const K = UNIT_KINDS[u.kind];
    const P = u.p.pos, y = P.y + u.cy;
    const mine = by && by.kills !== undefined ? by : null;
    if (mine) mine.kills++;
    const midair = !!(mine && u.kind === 'shrike' && direct && def && !def.auto && !def.dot);
    if (midair) mine.midairs++;
    this.emit({ type: 'unitDeath', kind: u.kind, x: P.x, y, z: P.z, r: u.r, attacker: mine, unit: u });
    if (mine) this.emitTo(mine, { type: 'kill', kind: 'unit', unitKind: u.kind, name: u.name, midair, x: P.x, y, z: P.z, weapon: def ? def.id : null, boss: u.boss });
    this.dropEmbers(P.x, y, P.z, K.embers);
    if (u.kind === 'burr' && def && def.id !== 'burrpop') this.explode(P.x, y, P.z, { ...UNIT_WEAPONS.burrpop, dmg: 14 }, mine ? mine.team : 'none', mine, null);
    if (u.onDeath) u.onDeath(mine);
  },

  updateUnits(dt) {
    if (!this.units.length) return;
    for (const u of this.units) {
      if (!u.alive) continue;
      u.t += dt; u.stT += dt; u.cool -= dt; u.hurtT -= dt; u.scan -= dt;
      this.statusOf(u, dt);
      if (u.scan <= 0) {
        u.scan = 0.35 + Math.random() * 0.15;
        if (u.kind !== 'kestrel') u.tgt = this.unitTarget(u);
      }
      if (u.tgt && u.tgt.dead) u.tgt = null;
      if (u.frozen) { u.p.vel.x *= 0.9; u.p.vel.z *= 0.9; continue; }
      const f = this[`ai_${u.kind}`];
      if (f) f.call(this, u, dt);
      if (u.brain) u.brain(u, dt);
    }
    if (this.units.some((u) => !u.alive)) this.units = this.units.filter((u) => u.alive);
  },

  // Nearest trooper it can go after. Decoys look like the best target in the world.
  unitTarget(u) {
    const P = u.p.pos;
    let best = null, bd = u.sight || 260;
    for (const d of this.decoys) if (d.team !== u.team) { const L = len3(d.p.pos.x - P.x, d.p.pos.z - P.z) * 0.5; if (L < bd) { bd = L; best = d; } }
    for (const a of this.actors) {
      if (a.dead || a.team === u.team) continue;
      let L = len3(a.p.pos.x - P.x, a.p.pos.z - P.z);
      if (a.cloakT > 0 && L > 14) continue;
      if (!a.human && !a.remote) L *= 1.25;                    // the real players get a little more attention
      if (L < bd) { bd = L; best = a; }
    }
    return best;
  },

  // ---------------------------------------------------------------- Shrike
  ai_shrike(u, dt) {
    const P = u.p.pos, V = u.p.vel, T = u.tgt;
    let wx, wy, wz, sp = 30, acc = 2.4;
    const ground = Math.max(this.terrain.height(P.x, P.z), this.terrain.height(P.x + V.x, P.z + V.z));
    if (!T) {
      const h = u.home || (u.home = { x: P.x, z: P.z });
      const a = u.t * 0.5 + u.phase;
      wx = h.x + Math.cos(a) * 40 - P.x; wz = h.z + Math.sin(a) * 40 - P.z; wy = ground + 30 - P.y; sp = 18;
      u.st = 'orbit';
    } else {
      const Q = T.p.pos, TV = T.p.vel;
      const dx = Q.x - P.x, dy = Q.y + 0.9 - P.y, dz = Q.z - P.z, d = len3(dx, dy, dz);
      if (u.st === 'dive') {
        const lead = Math.min(1, d / 60);
        wx = dx + TV.x * lead; wy = dy + 1.5; wz = dz + TV.z * lead; sp = 50; acc = 3.4;
        u.burst = (u.burst || 0) - dt;
        if (d < 85 && d > 10 && u.shots > 0 && u.burst <= 0) {
          u.burst = 0.13; u.shots--;
          const def = UNIT_WEAPONS.needle, a = this.aimAt(P.x, P.y, P.z, def, T, (1.4 + d * 0.035) / u.skill);
          this.spawn(def, u.team, u, P.x + a.x * 1.6, P.y + a.y * 1.6, P.z + a.z * 1.6, a.x * def.speed, a.y * def.speed, a.z * def.speed);
          this.emit({ type: 'enemyFire', kind: 'shrike', x: P.x, y: P.y, z: P.z });
        }
        if (d < 9 || u.stT > 2.6) { u.st = 'climb'; u.stT = 0; }
      } else if (u.st === 'climb') {
        wx = V.x; wz = V.z; wy = 30; sp = 40;
        if (u.stT > 1.3) { u.st = 'orbit'; u.stT = 0; u.cool = rnd(1.6, 3.4) / u.skill; }
      } else {
        const a = u.t * 0.7 + u.phase;
        wx = Q.x + Math.cos(a) * 44 - P.x; wz = Q.z + Math.sin(a) * 44 - P.z; wy = Q.y + 24 + Math.sin(u.t * 1.3 + u.phase) * 5 - P.y;
        sp = Math.max(30, len3(TV.x, TV.z) + 14);
        if (u.cool <= 0 && d < 150) { u.st = 'dive'; u.stT = 0; u.shots = 5; }
      }
    }
    const L = len3(wx, wy, wz) || 1, k = Math.min(1, acc * dt);
    V.x += ((wx / L) * sp - V.x) * k; V.y += ((wy / L) * sp - V.y) * k; V.z += ((wz / L) * sp - V.z) * k;
    P.x += V.x * dt; P.y += V.y * dt; P.z += V.z * dt;
    const low = ground + (u.st === 'dive' ? 2.5 : 8);
    if (P.y < low) { P.y += (low - P.y) * Math.min(1, dt * 6); if (V.y < 0) V.y *= 0.5; }
    u.p.yaw = Math.atan2(-V.x, -V.z);
    u.p.pitch = Math.asin(Math.max(-1, Math.min(1, V.y / (len3(V.x, V.y, V.z) || 1))));
  },

  // ---------------------------------------------------------------- Burr
  ai_burr(u, dt) {
    const P = u.p.pos, V = u.p.vel, T = u.tgt, N = this._bn || (this._bn = { x: 0, y: 1, z: 0 });
    u.p.grounded = false;
    V.y -= 20 * dt;
    P.x += V.x * dt; P.y += V.y * dt; P.z += V.z * dt;
    const g = this.terrain.sample(P.x, P.z, N);
    if (P.y <= g) {
      P.y = g;
      const vn = V.x * N.x + V.y * N.y + V.z * N.z;
      if (vn < 0) { V.x -= N.x * vn; V.y -= N.y * vn; V.z -= N.z * vn; }
      u.p.grounded = true;
    }
    const hit = this.collide({ def: { radius: 0.7 }, team: u.team, owner: u, worldOnly: true }, P.x, P.y + 0.9, P.z);
    if (hit && hit.kind === 'solid') {
      const vn = V.x * hit.nx + V.y * hit.ny + V.z * hit.nz;
      if (vn < 0) { V.x -= hit.nx * vn * 1.4; V.y -= hit.ny * vn * 1.4; V.z -= hit.nz * vn * 1.4; }
      P.x += hit.nx * 0.2; P.y += hit.ny * 0.2; P.z += hit.nz * 0.2;
      if (hit.ny > 0.6) u.p.grounded = true; else if (u.p.grounded) V.y = 9;
    }
    if (T) {
      const Q = T.p.pos, dx = Q.x + T.p.vel.x * 0.35 - P.x, dy = Q.y - P.y, dz = Q.z + T.p.vel.z * 0.35 - P.z, L = len3(dx, dz) || 1, d = len3(Q.x - P.x, dy, Q.z - P.z);
      if (u.p.grounded) {
        const s = len3(V.x, V.z), top = 23 + 5 * u.skill;
        const ux = dx / L, uz = dz / L, along = V.x * ux + V.z * uz;
        if (along < top) { V.x += ux * 30 * dt; V.z += uz * 30 * dt; }
        // bleed sideways slide so they curve in instead of sailing past
        const sx = V.x - ux * along, sz = V.z - uz * along, k = Math.min(1, 1.6 * dt);
        V.x -= sx * k; V.z -= sz * k;
        if (d < 12 && u.cool <= 0 && s > 6) { V.y = 7 + Math.max(0, Math.min(8, dy)); V.x += ux * 7; V.z += uz * 7; u.cool = 1.4; }
      }
      const reach = T.decoy ? 2.4 : 2.1;
      if (d < reach || (d < 3.6 && u.t > 1 && T.p.speed > 25)) {
        this.explode(P.x, P.y + 0.8, P.z, UNIT_WEAPONS.burrpop, u.team, u, T.decoy || T.unit ? null : T);
        if (T.decoy) this.popDecoy(T);
        this.killUnit(u, null, UNIT_WEAPONS.burrpop, false);
        return;
      }
    } else if (u.p.grounded) { V.x *= 1 - 0.8 * dt; V.z *= 1 - 0.8 * dt; }
    u.spin += len3(V.x, V.z) * dt;
    if (u.t > 70) this.killUnit(u, null, UNIT_WEAPONS.burrpop, false);
  },

  // ---------------------------------------------------------------- Lantern
  ai_lantern(u, dt) {
    const P = u.p.pos, V = u.p.vel, T = u.tgt;
    let wx = Math.cos(u.t * 0.3 + u.phase) * 6, wz = Math.sin(u.t * 0.3 + u.phase) * 6, base = this.terrain.height(P.x, P.z);
    u.aim = Math.max(0, (u.aim || 0) - dt * 0.7);
    if (T) {
      const Q = T.p.pos, dx = Q.x - P.x, dz = Q.z - P.z, d = len3(dx, dz);
      base = Math.max(base, Q.y);
      const s = Math.min(15 + 4 * u.skill, 4 + d * 0.8);
      if (d > 3) { wx = (dx / d) * s; wz = (dz / d) * s; } else { wx = T.p.vel.x * 0.4; wz = T.p.vel.z * 0.4; }
      if (d < 17 && u.cool <= 0) {
        u.aim += dt * 1.7;                                      // holding its light on you
        if (u.aim > 1.7) {
          u.aim = 0; u.cool = 5.5 / u.skill;
          this.strikeAt(Q.x + T.p.vel.x * 1.1, Q.z + T.p.vel.z * 1.1, { warn: 1.9, team: u.team, near: Q.y });
          this.emit({ type: 'lanternCall', x: P.x, y: P.y, z: P.z });
        }
      }
    }
    const k = Math.min(1, 1.8 * dt);
    V.x += (wx - V.x) * k; V.z += (wz - V.z) * k;
    V.y += ((base + 27 + Math.sin(u.t * 0.9 + u.phase) * 2 - P.y) * 1.2 - V.y) * k;
    P.x += V.x * dt; P.y += V.y * dt; P.z += V.z * dt;
    u.p.yaw += dt * 0.6;
  },

  // ---------------------------------------------------------------- Harrow
  // `goal` (x, z) is where it is walking to; otherwise it walks at whoever is near.
  placeHarrow(u) {
    const P = u.p.pos, y = P.y + u.cy + Math.sin(u.t * 1.6) * 0.35 - (u.st === 'stagger' ? 4.2 : u.st === 'stomp' ? Math.min(2.5, u.stT * 3) : 0);
    const c = Math.cos(u.p.yaw), s = Math.sin(u.p.yaw);
    const open = u.st === 'stagger' || u.st === 'charge' || u.st === 'beam';
    u.open = open;
    const core = { name: 'core', x: P.x - s * 2.7, y: y - 0.4, z: P.z - c * 2.7, r: 1.7, mul: open ? 2.4 : 0.55 };
    const parts = [core, { name: 'body', x: P.x, y: y + 0.4, z: P.z, r: 3.3, mul: 0.5 }];
    for (const l of u.legs) {
      if (l.broken) continue;
      const a = u.p.yaw + (l.i / 3) * Math.PI * 2 + Math.PI / 3;
      parts.push({ name: l.name, link: l, share: 0.35, x: P.x + Math.sin(a) * 6.4, y: P.y + 5.6, z: P.z + Math.cos(a) * 6.4, r: 1.5, mul: 1 });
    }
    u.parts = parts;
    u.eye = { x: core.x, y: core.y, z: core.z };
  },
  partBroken(u, part, by) {
    if (u.kind === 'harrow') {
      u.st = 'stagger'; u.stT = 0; u.beam = null;
      this.emit({ type: 'partBreak', kind: 'leg', x: u.p.pos.x, y: u.p.pos.y + 6, z: u.p.pos.z, by: by ? by.id : -1, human: !!(by && by.human) });
    } else if (u.kind === 'sledge') {
      const q = u.parts.find((o) => o.link === part) || u.p.pos;
      this.emit({ type: 'partBreak', kind: 'engine', x: q.x, y: q.y, z: q.z, left: u.engines.filter((e) => !e.broken).length, by: by ? by.id : -1, human: !!(by && by.human) });
      this.explode(q.x, q.y, q.z, { id: 'overcast', splash: 9, dmg: 10, imp: 18 }, by ? by.team : 'none', by || null, null);
      this.dropEmbers(q.x, q.y, q.z, 5);
    }
    if (u.kind === 'anchor') this.lockBroken(u, part, by);
    if (u.onPart) u.onPart(part, by);
  },
  ai_harrow(u, dt) {
    const P = u.p.pos, V = u.p.vel, T = u.tgt;
    let sp = 0;
    const face = (x, z, rate) => {
      let d = Math.atan2(-(x - P.x), -(z - P.z)) - u.p.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      u.p.yaw += Math.max(-rate * dt, Math.min(rate * dt, d));
      return Math.abs(d);
    };
    const dist = T ? len3(T.p.pos.x - P.x, T.p.pos.z - P.z) : Infinity;
    if (u.st === 'stagger') {
      if (u.stT > 5) { u.st = 'walk'; u.stT = 0; for (const l of u.legs) if (l.broken) { l.broken = false; l.hp = l.max * 0.8; } }
    } else if (u.st === 'stomp') {
      if (u.stT > 0.95) {
        this.explode(P.x, P.y + 1, P.z, UNIT_WEAPONS.stomp, u.team, u, null);
        this.emit({ type: 'stomp', x: P.x, y: P.y, z: P.z, r: UNIT_WEAPONS.stomp.splash });
        u.st = 'walk'; u.stT = 0; u.cool = rnd(2.2, 3.4) / u.skill;
      }
    } else if (u.st === 'charge') {
      if (T) face(T.p.pos.x, T.p.pos.z, 1.6);
      if (u.stT > 1.35) {
        u.st = 'beam'; u.stT = 0;
        const Q = T ? T.p.pos : { x: P.x, y: P.y, z: P.z - 30 };
        // Starts short and rakes through where you were heading.
        const L = Math.max(1, len3(Q.x - P.x, Q.z - P.z)), k = Math.max(0.2, (L - 26) / L);
        u.beam = { x: P.x + (Q.x - P.x) * k, z: P.z + (Q.z - P.z) * k, y: 0, tick: 0 };
      }
    } else if (u.st === 'beam') {
      const B = u.beam;
      if (!B || u.stT > 2.7) { u.st = 'walk'; u.stT = 0; u.beam = null; u.cool = rnd(2.6, 4.2) / u.skill; }
      else {
        if (T) {
          const Q = T.p.pos, dx = Q.x - B.x, dz = Q.z - B.z, L = len3(dx, dz) || 1, s = Math.min(L / dt, 19 + 7 * u.skill);
          B.x += (dx / L) * s * dt; B.z += (dz / L) * s * dt;
          B.y = Math.max(this.terrain.height(B.x, B.z), Math.min(Q.y, this.terrain.height(B.x, B.z) + 14));
          face(B.x, B.z, 1.4);
        }
        B.tick -= dt;
        if (B.tick <= 0) {
          B.tick = 0.1;
          const E = u.eye, dx = B.x - E.x, dy = B.y + 0.6 - E.y, dz = B.z - E.z, L = len3(dx, dy, dz) || 1;
          for (const a of this.actors) {
            if (a.dead || a.team === u.team) continue;
            const ax = a.p.pos.x - E.x, ay = a.p.pos.y + 0.9 - E.y, az = a.p.pos.z - E.z;
            const k = Math.max(0, Math.min(1, (ax * dx + ay * dy + az * dz) / (L * L)));
            const off = len3(ax - dx * k, ay - dy * k, az - dz * k);
            if (off < 1.7 || len3(a.p.pos.x - B.x, a.p.pos.y - B.y, a.p.pos.z - B.z) < 3.2) this.hurt(a, UNIT_WEAPONS.hbeam.dmg * u.skill, E.x, E.y, E.z, u, UNIT_WEAPONS.hbeam, false);
          }
          for (const d of [...this.decoys]) if (d.team !== u.team && len3(d.p.pos.x - B.x, d.p.pos.z - B.z) < 3.5) this.popDecoy(d);
        }
      }
    } else {
      u.st = 'walk';
      const G = u.goal && (!T || dist > 30) ? u.goal : T ? T.p.pos : u.goal;
      if (G) {
        const d = len3(G.x - P.x, G.z - P.z);
        const off = face(G.x, G.z, 0.7);
        if (d > (G === u.goal ? 4 : 12) && off < 0.7) sp = u.walk || 5.2;
      }
      if (T && u.cool <= 0) {
        if (dist < 13 && T.p.pos.y < P.y + 9) { u.st = 'stomp'; u.stT = 0; this.emit({ type: 'stompWind', x: P.x, y: P.y, z: P.z }); }
        else if (Math.random() < 0.3 && this.livingUnits(u.team, 'burr').length < 5) {
          for (let i = 0; i < 2; i++) {
            const b = this.spawnUnit('burr', u.team, P.x, P.y + 9, P.z, { skill: u.skill });
            const a = Math.atan2(T.p.pos.x - P.x, T.p.pos.z - P.z) + (i ? 0.35 : -0.35);
            b.p.vel.x = Math.sin(a) * 15; b.p.vel.z = Math.cos(a) * 15; b.p.vel.y = 9;
          }
          this.emit({ type: 'spit', x: P.x, y: P.y + 10, z: P.z });
          u.cool = rnd(2.4, 3.8) / u.skill;
        } else if (dist < 150 && this.los(u.eye.x, u.eye.y, u.eye.z, T.p.pos.x, T.p.pos.y + 0.9, T.p.pos.z)) {
          u.st = 'charge'; u.stT = 0; this.emit({ type: 'chargeWind', x: u.eye.x, y: u.eye.y, z: u.eye.z });
        } else u.cool = 0.6;
      }
    }
    const fx = -Math.sin(u.p.yaw), fz = -Math.cos(u.p.yaw), k = Math.min(1, dt * 3);
    V.x += (fx * sp - V.x) * k; V.z += (fz * sp - V.z) * k; V.y = 0;
    P.x += V.x * dt; P.z += V.z * dt;
    const g = this.terrain.height(P.x, P.z);
    P.y += (g - P.y) * Math.min(1, dt * 3);
    u.step = (u.step || 0) + len3(V.x, V.z) * dt;
    this.placeHarrow(u);
  },

  // ---------------------------------------------------------------- Convoy Sledge
  // Runs along `path` ([{x, z}, ...]); each lost engine slows it down.
  placeSledge(u) {
    const P = u.p.pos, c = Math.cos(u.p.yaw), s = Math.sin(u.p.yaw), parts = [];
    // Three cars nose to tail; the engines hang off alternate sides.
    for (const e of u.engines) {
      const back = -6 + e.i * 9, side = e.i % 2 ? -3.4 : 3.4;
      if (!e.broken) parts.push({ name: e.name, link: e, share: 0.4, x: P.x + side * c + back * s, y: P.y + 2.4, z: P.z - side * s + back * c, r: 1.7, mul: 1 });
    }
    parts.push({ name: 'body', x: P.x, y: P.y + 2.6, z: P.z, r: 3.6, mul: 0.05 });
    parts.push({ name: 'body2', x: P.x + 9 * s, y: P.y + 2.6, z: P.z + 9 * c, r: 3.6, mul: 0.05 });
    u.parts = parts;
  },
  ai_sledge(u, dt) {
    const P = u.p.pos, V = u.p.vel, path = u.path || [];
    const left = u.engines.filter((e) => !e.broken).length;
    const want = left === 0 ? 0 : (u.speedMax || 21) * (0.4 + 0.2 * left);
    u.sp = (u.sp || 0) + (want - (u.sp || 0)) * Math.min(1, dt * 0.8);
    u.wp = u.wp || 0;
    while (u.wp < path.length - 1 && len3(path[u.wp].x - P.x, path[u.wp].z - P.z) < 9) u.wp++;
    const W = path[u.wp];
    if (W) {
      let d = Math.atan2(-(W.x - P.x), -(W.z - P.z)) - u.p.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      u.p.yaw += Math.max(-0.7 * dt, Math.min(0.7 * dt, d));
    }
    const fx = -Math.sin(u.p.yaw), fz = -Math.cos(u.p.yaw);
    V.x = fx * u.sp; V.z = fz * u.sp;
    P.x += V.x * dt; P.z += V.z * dt;
    P.y += (this.terrain.height(P.x, P.z) - P.y) * Math.min(1, dt * 8);
    u.done = u.wp >= path.length - 1 && W && len3(W.x - P.x, W.z - P.z) < 12;
    // Its own guns: two quick plasma shots at whoever is chasing.
    if (left && u.cool <= 0 && u.tgt) {
      const T = u.tgt, sx = P.x, sy = P.y + 5.4, sz = P.z, d = len3(T.p.pos.x - sx, T.p.pos.y - sy, T.p.pos.z - sz);
      if (d < 170 && this.los(sx, sy, sz, T.p.pos.x, T.p.pos.y + 0.9, T.p.pos.z)) {
        const def = this.enemyWeapons.plasma, a = this.aimAt(sx, sy, sz, def, T, (2 + d * 0.04) / u.skill);
        this.spawn(def, u.team, u, sx + a.x * 2, sy + a.y * 2, sz + a.z * 2, a.x * def.speed, a.y * def.speed, a.z * def.speed);
        this.emit({ type: 'enemyFire', kind: 'turret', x: sx, y: sy, z: sz, team: u.team });
        u.shot = !u.shot;
        u.cool = u.shot ? 0.3 : rnd(1.3, 1.9) / u.skill;
      } else u.cool = 0.4;
    }
    // Shove troopers out of its way.
    for (const a of this.actors) {
      if (a.dead) continue;
      for (const k of [0, 9]) {
        const cx = P.x - fx * k, cz = P.z - fz * k, dx = a.p.pos.x - cx, dz = a.p.pos.z - cz, d = len3(dx, dz);
        if (d < 4.4 && a.p.pos.y < P.y + 4.6 && d > 0.01) {
          a.p.pos.x += (dx / d) * (4.4 - d); a.p.pos.z += (dz / d) * (4.4 - d);
          const vn = (a.p.vel.x - V.x) * dx / d + (a.p.vel.z - V.z) * dz / d;
          if (vn < 0) { a.p.vel.x -= (dx / d) * vn; a.p.vel.z -= (dz / d) * vn; }
        }
      }
    }
    this.placeSledge(u);
  },

  // ---------------------------------------------------------------- Kestrel (Falconer's bird)
  releaseKestrel(a, d) {
    for (const u of this.units) if (u.kind === 'kestrel' && u.owner === a) u.alive = false;
    const P = a.p.pos;
    const u = this.spawnUnit('kestrel', a.team, P.x, P.y + 2.2, P.z, { owner: a, life: 14 });
    u.p.vel.x = d.x * 30; u.p.vel.y = d.y * 30 + 6; u.p.vel.z = d.z * 30;
    u.want = this.nearCrosshair(a.team, { x: P.x, y: P.y + 1.6, z: P.z }, d, 160, 0.5);
    this.emit({ type: 'kestrel', x: P.x, y: P.y + 2, z: P.z, by: a.id, human: a.human });
    return u;
  },
  nearCrosshair(team, o, d, range, cone) {
    let best = null, ba = cone;
    this.eachFoe(team, (t, x, y, z) => {
      if (t.kind === 'objective') return;
      const dx = x - o.x, dy = y - o.y, dz = z - o.z, L = len3(dx, dy, dz);
      if (L < 2 || L > range) return;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * d.x + dy * d.y + dz * d.z) / L)));
      if (ang < ba) { ba = ang; best = t; }
    });
    return best;
  },
  ai_kestrel(u, dt) {
    const P = u.p.pos, V = u.p.vel, O = u.owner;
    if (u.t > u.life || !O || O.dead) { u.alive = false; return; }
    if (u.want && !this.alive(u.want)) u.want = null;
    if (!u.want && u.scan <= 0) {
      let bd = 110;
      u.want = null;
      this.eachFoe(u.team, (t, x, y, z) => {
        if (t.kind === 'objective' || (t.cloakT > 0)) return;
        const d = len3(x - O.p.pos.x, y - O.p.pos.y, z - O.p.pos.z);
        if (d < bd) { bd = d; u.want = t; }
      });
    }
    let wx, wy, wz, sp = 30;
    if (u.want && u.cool <= 0) {
      const T = u.want, c = T.p ? { x: T.p.pos.x, y: T.p.pos.y + (T.cy || 0.9), z: T.p.pos.z } : this.centerOf(T);
      wx = c.x - P.x; wy = c.y - P.y; wz = c.z - P.z; sp = 62;
      const d = len3(wx, wy, wz), r = T.r || 1.1;
      if (d < r + 1.2) {
        T.markT = 4;
        this.emit({ type: 'marked', x: c.x, y: c.y, z: c.z, by: O.id, human: O.human });
        this.hitAny(T, 17, O, { id: 'kestrel', imp: 3, splash: 0 }, c.x, c.y, c.z, true);
        V.y = 24; V.x *= 0.4; V.z *= 0.4; u.cool = 0.7;
      }
    } else {
      const a = u.t * 2.6;
      wx = O.p.pos.x + Math.cos(a) * 7 - P.x; wy = O.p.pos.y + 6 - P.y; wz = O.p.pos.z + Math.sin(a) * 7 - P.z;
      sp = Math.max(24, O.p.speed + 16);
    }
    const L = len3(wx, wy, wz) || 1, k = Math.min(1, dt * 5);
    V.x += ((wx / L) * sp - V.x) * k; V.y += ((wy / L) * sp - V.y) * k; V.z += ((wz / L) * sp - V.z) * k;
    P.x += V.x * dt; P.y += V.y * dt; P.z += V.z * dt;
    const g = this.terrain.height(P.x, P.z) + 1; if (P.y < g) P.y = g;
    u.p.yaw = Math.atan2(-V.x, -V.z);
    u.p.pitch = Math.asin(Math.max(-1, Math.min(1, V.y / (len3(V.x, V.y, V.z) || 1))));
  },
};
