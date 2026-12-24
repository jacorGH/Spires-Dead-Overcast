// Combat for any number of actors on two teams.
// Projectiles, hitscan lightning, gravity wells, splash + knockback,
// health/shields/packs, supply stations, and static defenses
// (turrets, generators, drones, objectives). Pure JS — no Three.
//
// The human is just another actor (combat.human). Events are returned from
// update() for FX/HUD; "human-centric" events (hurt, death, hit, kill) are
// only emitted for things that involve the human.

import { GRAV_BLAST, GLAIVE_BURST, CLASSES, BEACON, PACKS } from './loadout.js';
import { Arsenal } from './arsenal.js';
import { Units } from './units.js';
import { Bosses } from './bosses.js';

export const ENEMY_WEAPONS = {
  plasma: { id: 'plasma', color: 0xff9a3c, speed: 72, inherit: 0, grav: 0, radius: 0.45, life: 3.5, splash: 5, dmg: 15, imp: 11, explodeOnExpire: false },
  // Engineer sentry: a fast cyan dart with a little splash.
  sentry: { id: 'sentry', color: 0x8fe9ff, speed: 150, inherit: 0, grav: 0, radius: 0.35, hitRadius: 0.8, life: 1.4, splash: 3.5, dmg: 18, imp: 7, explodeOnExpire: false },
  edisc: { id: 'edisc', color: 0xff5a5a, speed: 56, inherit: 0, grav: 0, radius: 0.35, life: 4, splash: 6.5, dmg: 17, imp: 14, explodeOnExpire: false },
};

const PAD = { drone: 1.5, turret: 1.3, gen: 2.6, objective: 2.0 };

// The Dead Overcast: strikes fall from the cloud on everyone, both teams.
export const OVERCAST_STRIKE = { id: 'overcast', splash: 11, dmg: 70, imp: 26, selfDmg: 1 };
const STRIKE_WARN = 2.4;

export class Combat {
  constructor(world, terrain) {
    this.world = world;
    this.terrain = terrain;
    this.enabled = true;          // defenses on/off (Free Ski)
    this.proj = [];
    this.wells = [];
    this.clouds = [];
    this.strikes = [];
    this.overcast = false;        // campaign turns this on
    this.strikeT = 8;
    this.ev = [];
    this.time = 0;
    this.actors = [];
    this.human = null;
    this.deployedList = [];       // supply stations troopers dropped (one each)
    this.crates = [];             // engineer ammo crates
    this.nid = 0;                 // network ids for projectiles, wells, strikes, clouds
    this.nextId = 0;
    this.units = [];              // Spire machines, bosses, the Falconer's bird (units.js)
    this.patches = [];            // Slipstream ice
    this.fires = [];              // Firebreak flares
    this.lamps = [];              // Lamplighter lamps (and story lamps)
    this.decoys = [];
    this.embers = [];
    this.emberTeam = 'blue';      // whose side picks embers up
    this.timers = [];
    this.openSky = false;         // clear weather: the Sunlance burns hotter
    this.enemyWeapons = ENEMY_WEAPONS;
    // How the Overcast behaves. Missions change this as the story moves.
    //   every: seconds between strikes · n: how many at once · aim: 'any' | 'blue' | 'red' | 'human'
    //   safe: { x, z, r } a circle of open sky no strike can reach
    this.strikeCfg = { every: [5, 10], n: 1, aim: 'any', warn: STRIKE_WARN, spread: 10, safe: null };
    this.visMul = 1;              // weather: how far bots and turrets can see
    this.wind = [0, 0];           // weather: push on airborne troopers (m/s²)

    const D = world.defense;
    this.gens = D.gens.map((g, i) => ({ ...g, kind: 'gen', i, hp: 300, max: 300, alive: true, respawn: 0, respawnTime: 60, enabled: true }));
    this.turrets = D.turrets.map((t, i) => ({ ...t, kind: 'turret', i, hp: 130, max: 130, alive: true, respawn: 0, respawnTime: t.respawnTime ?? 40, cool: 1 + i * 0.6, yaw: 0, pitch: 0, enabled: true }));
    this.drones = D.drones.map((d, i) => ({ ...d, kind: 'drone', team: d.team || 'red', i, hp: 60, max: 60, alive: true, respawn: 0, respawnTime: 22, cool: 2 + i, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, enabled: true }));
    this.objectives = (world.objectives || []).map((o, i) => ({ ...o, kind: 'objective', i, max: o.hp, alive: true, respawn: 0, respawnTime: null, enabled: false }));
    this.targets = [...this.gens, ...this.turrets, ...this.drones, ...this.objectives];
    this.stations = world.stations.map((s) => ({ ...s }));
    this.placeDrones(0);
  }

  // ---------------------------------------------------------------- actors
  addActor({ team, p, lo, human = false, name = 'Player', bot = null }) {
    const a = {
      id: this.nextId++, team, p, lo, human, name, bot,
      health: 100, maxHealth: 100, dead: false, deadT: 0, waiting: false, lastHurt: 99, hook: null, crateT: 0,
      kills: 0, deaths: 0, midairs: 0, onStation: null,
      dmgOut: 1, dmgIn: 1, hpMul: 1, boon: null, frontShield: false,
      tether: null, ringN: 0, ringT: 0, markT: 0, cloakT: 0,
    };
    if (bot || !human) p.noToys = true;
    lo.applyTo(p, a.boon);
    a.maxHealth = a.health = CLASSES[lo.cls].hp * a.hpMul;
    this.actors.push(a);
    if (human) this.human = a;
    return a;
  }

  respawnActor(a, pos, yaw) {
    a.lo.applyTo(a.p, a.boon);
    a.maxHealth = CLASSES[a.lo.cls].hp * (a.hpMul || 1);
    a.hook = null;
    this.clearStatus(a);
    a.p.spawn(pos, yaw);
    a.health = a.maxHealth;
    a.dead = false;
    a.waiting = false;
    a.lastHurt = 99;
    a.lo.refill();
    a.lo.shieldOn = false;
    a.lo.cool = 0;
    a.onStation = null;
  }

  // Human convenience getters (keeps the HUD/main code simple).
  get health() { return this.human.health; }
  set health(v) { this.human.health = v; }
  get maxHealth() { return this.human.maxHealth; }
  get dead() { return this.human.dead; }
  get kills() { return this.human.kills; }
  get midairs() { return this.human.midairs; }
  get deaths() { return this.human.deaths; }
  get onStation() { return this.human.onStation; }
  get powered() { return this.isPowered('red'); }
  get allStations() { return this.deployedList.length ? [...this.stations, ...this.deployedList] : this.stations; }
  get deployed() { return this.deployedList.find((s) => s.owner === this.human) || null; }

  isPowered(group) {
    if (!group) return true;
    let any = false;
    for (const g of this.gens) if (g.group === group) { any = true; if (g.alive) return true; }
    return !any;
  }

  emit(e) { this.ev.push(e); }

  resetHuman() {
    const a = this.human;
    a.health = a.maxHealth; a.dead = false; a.waiting = false; a.lastHurt = 99;
    a.lo.refill(); a.lo.shieldOn = false; a.lo.cool = 0;
    this.clearStatus(a);
    this.proj = this.proj.filter((p) => p.owner !== a);
  }

  enemiesOf(team) {
    return this.actors.filter((a) => a.team !== team && !a.dead);
  }

  // ---------------------------------------------------------------- firing
  // opts: { charge: 0..1 (crossbow draw), aimDist: metres to what you're aiming at }
  tryFire(a, origin, dir, opts = {}) {
    if (a.dead || a.lo.cool > 0) return false;
    const lo = a.lo, w = lo.weapon;
    a.cloakT = 0;                                   // shooting gives you away
    if (w.energyCost) {
      if (a.p.energy < w.energyCost) {
        lo.cool = 0.25;
        this.emitTo(a, { type: 'msg', text: 'NOT ENOUGH ENERGY' });
        return false;
      }
      a.p.energy -= w.energyCost;
    } else {
      if ((lo.ammo[w.id] || 0) <= 0) { lo.cool = 0.35; this.emitTo(a, { type: 'empty' }); return false; }
      lo.ammo[w.id]--;
    }
    lo.cool = w.refire * (a.boon && a.boon.refire ? a.boon.refire : 1);
    if (w.fire) {
      this[`fire_${w.fire}`](a, origin, dir, w, opts);
      this.emit({ type: 'fire', weapon: w.id, human: a.human, by: a.id, x: origin.x, y: origin.y, z: origin.z });
      return true;
    }
    if (w.hitscan) {
      this.fireBolt(a, origin, dir, w);
      this.emit({ type: 'fire', weapon: w.id, human: a.human, by: a.id, x: origin.x, y: origin.y, z: origin.z });
      return true;
    }
    let dx = dir.x, dy = dir.y, dz = dir.z;
    if (w.spread) {
      dx += (Math.random() - 0.5) * w.spread * 2;
      dy += (Math.random() - 0.5) * w.spread * 2;
      dz += (Math.random() - 0.5) * w.spread * 2;
      const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    }
    const v = a.p.vel;
    let mul = 1, speed = w.speed;
    if (w.charge) {
      const c = Math.min(1, Math.max(0, opts.charge ?? 1));
      mul = w.chargeMin + (1 - w.chargeMin) * c;
      speed = w.speed * (0.55 + 0.45 * mul);
    }
    const p = this.spawn(w, a.team, a, origin.x, origin.y, origin.z,
      dx * speed + v.x * w.inherit, dy * speed + v.y * w.inherit, dz * speed + v.z * w.inherit);
    if (w.twin || w.pair) {
      // Two at once: side by side (crossbow) or fanned out (runaway charge).
      const rx = Math.cos(a.p.yaw), rz = -Math.sin(a.p.yaw), gap = w.pair ? 0.5 : 0.75, fan = w.pair ? 5 : 0;
      const q = this.spawn(w, a.team, a, origin.x - rx * gap, origin.y, origin.z - rz * gap, p.vx - rx * fan, p.vy, p.vz - rz * fan);
      p.x += rx * gap; p.z += rz * gap; p.vx += rx * fan; p.vz += rz * fan;
      q.mul = mul; q.dist = 0;
    }
    p.mul = mul;
    p.dist = 0;
    if (w.stopRange) {
      const want = opts.aimDist ?? w.stopRange[1];
      p.stopAt = Math.min(w.stopRange[1], Math.max(w.stopRange[0], want));
    }
    if (w.spiral) this.setupSpiral(p, origin, { x: dx, y: dy, z: dz });
    this.emit({ type: 'fire', weapon: w.id, human: a.human, by: a.id, x: origin.x, y: origin.y, z: origin.z, charge: mul });
    return true;
  }

  // Spiral Glaive path: corkscrews out from the muzzle and tightens onto the aim point.
  setupSpiral(p, o, d) {
    const w = p.def;
    p.O = { x: o.x, y: o.y, z: o.z };
    p.C = { x: o.x + d.x * p.stopAt, y: o.y + d.y * p.stopAt, z: o.z + d.z * p.stopAt };
    // Basis perpendicular to the throw direction.
    let ux = -d.z, uy = 0, uz = d.x;
    let ul = Math.hypot(ux, uy, uz);
    if (ul < 1e-3) { ux = 1; uy = 0; uz = 0; ul = 1; }
    ux /= ul; uz /= ul;
    const wx = d.y * uz - d.z * uy, wy = d.z * ux - d.x * uz, wz = d.x * uy - d.y * ux;
    p.U = { x: ux, y: uy, z: uz };
    p.W = { x: wx, y: wy, z: wz };
    p.phase = Math.random() * Math.PI * 2;
    p.R = Math.min(w.spiralR, 2 + p.stopAt * 0.12);
    p.hits = new Set();
  }

  spiralAt(p, s) {
    const w = p.def;
    const r = p.R * Math.pow(Math.sin(Math.PI * Math.min(s, 1)), 0.8);
    const th = p.phase + Math.PI * 2 * w.loops * s;
    // Flattened like a boomerang's arc: wide side-to-side, shallow up-and-down.
    const c = Math.cos(th) * r, sn = Math.sin(th) * r * 0.3;
    const x = p.O.x + (p.C.x - p.O.x) * s + p.U.x * c + p.W.x * sn;
    const z = p.O.z + (p.C.z - p.O.z) * s + p.U.z * c + p.W.z * sn;
    let y = p.O.y + (p.C.y - p.O.y) * s + p.U.y * c + p.W.y * sn;
    const floor = this.terrain.height(x, z) + 0.8;   // skims over the ground instead of digging in
    if (y < floor) y = floor;
    return { x, y, z };
  }

  // Returns true when the glaive is finished.
  stepSpiral(p, dt) {
    const w = p.def;
    const s = Math.min(1, p.t / w.flight);
    const q = this.spiralAt(p, s);
    const len = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    const n = Math.max(1, Math.ceil(len / 0.8));
    const px = p.x, py = p.y, pz = p.z;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const x = px + (q.x - px) * k, y = py + (q.y - py) * k, z = pz + (q.z - pz) * k;
      const hit = this.collide(p, x, y, z);
      if (!hit) continue;
      if (hit.kind === 'target') {
        if (!p.hits.has(hit.target)) {
          p.hits.add(hit.target);
          this.applyDirect(hit.target, w.dmg, p.owner, w, x, y, z, hit.part);
          if (w.refund && !p.paid && p.owner && p.owner.lo) { p.paid = true; p.owner.lo.ammo[w.id] = Math.min(p.owner.lo.maxAmmo(w.id), (p.owner.lo.ammo[w.id] || 0) + 1); }
          this.emit({ type: 'spark', x, y, z, color: 'glaive' });
        }
        continue; // cuts straight through people
      }
      if (hit.kind === 'solid' && p.t > 0.08) { this.explode(x, y + 0.3, z, GLAIVE_BURST, p.team, p.owner, null); return true; }
    }
    if (dt > 0) { p.vx = (q.x - px) / dt; p.vy = (q.y - py) / dt; p.vz = (q.z - pz) / dt; }
    p.x = q.x; p.y = q.y; p.z = q.z;
    if (s >= 1) { this.explode(q.x, q.y, q.z, GLAIVE_BURST, p.team, p.owner, null); return true; }
    return false;
  }

  // Thunderhead: a small cloud that rains lightning around where the canister landed.
  makeCloud(x, y, z, def, team, owner) {
    const c = { x, y: y + def.cloudH, z, gy: y, t: 0, next: 0.2, left: def.cloudBolts, def, team, owner };
    c.nid = ++this.nid;
    this.clouds.push(c);
    this.emit({ type: 'cloudStart', cloud: c });
  }

  updateClouds(dt) {
    const keep = [];
    for (const c of this.clouds) {
      c.t += dt;
      c.next -= dt;
      if (c.def.cloudChase) {                       // Storm Chaser mod: drift after someone
        let near = null, nd = 45;
        this.eachFoe(c.team, (t, x, y, z) => { const d = Math.hypot(x - c.x, z - c.z); if (d < nd) { nd = d; near = { x, z }; } });
        if (near && nd > 1) { const k = Math.min(1, (c.def.cloudChase * dt) / nd); c.x += (near.x - c.x) * k; c.z += (near.z - c.z) * k; c.gy = this.terrain.height(c.x, c.z); }
      }
      if (c.left > 0 && c.next <= 0) {
        const first = c.left === c.def.cloudBolts;
        const a = Math.random() * Math.PI * 2, r = first ? 0 : Math.sqrt(Math.random()) * c.def.cloudR;
        const px = c.x + Math.cos(a) * r, pz = c.z + Math.sin(a) * r;
        const ground = this.terrain.height(px, pz);
        const py = r < 5 && c.gy > ground + 1.5 ? c.gy : ground; // land on the roof it hit
        this.emit({ type: 'bolt', segs: [[px + (Math.random() - 0.5) * 3, c.y, pz + (Math.random() - 0.5) * 3, px, py, pz]], team: c.team, human: false, storm: true });
        this.explode(px, py + 0.4, pz, c.def, c.team, c.owner, null);
        c.left--;
        c.next = c.def.cloudInterval;
      }
      if (c.left <= 0 && c.next < -0.6) { this.emit({ type: 'cloudEnd', cloud: c }); continue; }
      keep.push(c);
    }
    this.clouds = keep;
  }

  spawn(def, team, owner, x, y, z, vx, vy, vz) {
    const p = { def, team, owner, x, y, z, vx, vy, vz, t: 0 };
    p.nid = ++this.nid;
    this.proj.push(p);
    return p;
  }

  // Lightning Rifle: instant beam, arcs to nearby enemies. Bonus when airborne.
  fireBolt(a, o, d, w) {
    const probe = { def: { radius: 0.25 }, team: a.team, owner: a };
    let hit = null, hx = o.x + d.x * w.range, hy = o.y + d.y * w.range, hz = o.z + d.z * w.range;
    for (let s = 1.5; s <= w.range; s += 1.5) {
      const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s;
      const h = this.collide(probe, x, y, z);
      if (h) { hit = h; hx = x; hy = y; hz = z; break; }
    }
    const air = !a.p.grounded && a.p.airTime > 0.25;
    const mult = air ? 1.5 : 1;
    const segs = [[o.x, o.y, o.z, hx, hy, hz]];
    if (hit && hit.kind === 'target') {
      const used = new Set([hit.target]);
      this.applyDirect(hit.target, w.dmg * mult, a, w, hx, hy, hz, hit.part);
      let fx = hx, fy = hy, fz = hz;
      for (let k = 0; k < w.chains; k++) {
        let best = null, bd = w.chainRange;
        for (const c of this.livingEnemies(a.team)) {
          if (used.has(c)) continue;
          const cp = this.centerOf(c);
          const dd = Math.hypot(cp.x - fx, cp.y - fy, cp.z - fz);
          if (dd < bd) { bd = dd; best = c; }
        }
        if (!best) break;
        used.add(best);
        const cp = this.centerOf(best);
        segs.push([fx, fy, fz, cp.x, cp.y, cp.z]);
        this.applyDirect(best, w.dmg * w.chainMul * mult, a, w, cp.x, cp.y, cp.z);
        fx = cp.x; fy = cp.y; fz = cp.z;
      }
    } else if (hit) {
      this.emit({ type: 'spark', x: hx, y: hy, z: hz, color: 'bolt' });
    }
    this.emit({ type: 'bolt', segs, team: a.team, human: a.human, by: a.id, airshock: air && !!(hit && hit.kind === 'target') });
  }

  livingEnemies(team) {
    const out = [];
    for (const a of this.actors) if (a.team !== team && !a.dead) out.push(a);
    for (const u of this.units) if (u.alive && u.team !== team && !u.ghost) out.push(u);
    if (this.enabled) for (const t of this.targets) if (t.team !== team && t.alive && t.enabled) out.push(t);
    return out;
  }

  centerOf(t) {
    if (t.p) return { x: t.p.pos.x, y: t.p.pos.y + (t.cy ?? 0.9), z: t.p.pos.z };
    if (t.kind === 'turret') return { x: t.x, y: t.y + 1.4, z: t.z };
    return { x: t.x, y: t.y, z: t.z };
  }

  applyDirect(t, dmg, attacker, def, x, y, z, part = null) {
    if (t.unit || t.decoy) {
      this.hitAny(t, dmg, attacker, def, x, y, z, true, part);
      if (t.unit) this.pushAny(t, 0, def.imp || 0, 0);
    } else if (t.p) {
      this.hurt(t, dmg, x, y, z, attacker, def, true);
      t.p.applyImpulse(0, def.imp || 0, 0);
    } else this.damageTarget(t, dmg, true, def.id, attacker);
  }

  // Events meant for one trooper: the local human gets them as-is; a remote
  // human (multiplayer) gets them tagged with their peer so the host can forward them.
  emitTo(a, e) {
    if (!a) return;
    if (a.human) { e.to = 'host'; this.emit(e); }
    else if (a.remote) { e.to = a.remote; this.emit(e); }
  }

  // ---------------------------------------------------------------- class abilities
  // origin/dir = where the player is aiming (Skyhook and Beacon use them).
  useAbility(a, origin = null, dir = null) {
    if (a.dead) return false;
    const lo = a.lo, p = a.p, k = CLASSES[lo.cls];
    const say = (text) => this.emitTo(a, { type: 'msg', text });
    if (k.ability === 'skyhook' && a.hook) { this.releaseHook(a); return true; }
    if (k.ability === 'shield') {
      if (!lo.shieldOn && p.energy < 8) { say('NOT ENOUGH ENERGY'); return false; }
      lo.shieldOn = !lo.shieldOn;
      this.emitTo(a, { type: 'shield', on: lo.shieldOn });
      return true;
    }
    if (lo.abilityCool > 0) { say(`${k.abilityName} READY IN ${Math.ceil(lo.abilityCool)}s`); return false; }
    const o = origin || { x: p.pos.x, y: p.pos.y + 1.6, z: p.pos.z };
    const d = dir || { x: -Math.sin(p.yaw) * Math.cos(p.pitch), y: Math.sin(p.pitch), z: -Math.cos(p.yaw) * Math.cos(p.pitch) };
    if (k.ability === 'skyhook') {
      const hit = this.hookProbe(o, d, k.hookRange, a);
      if (!hit) { say(`NOTHING TO HOOK WITHIN ${k.hookRange} m`); return false; }
      const { x, y, z } = hit;
      a.hook = { x, y, z, t: 0 };
      lo.abilityCool = k.cooldown;
      // Yank: pop off the ground and get an instant tug toward the point.
      const dx = x - p.pos.x, dy = y - (p.pos.y + 1), dz = z - p.pos.z, dd = Math.hypot(dx, dy, dz) || 1;
      const tug = 14;
      p.vel.x += (dx / dd) * tug; p.vel.y += (dy / dd) * tug + 5; p.vel.z += (dz / dd) * tug;
      if (p.grounded) p.pos.y += 0.15;
      p.grounded = false; p.noStick = 0.3;
      this.emit({ type: 'hook', actor: a, x, y, z, human: a.human, by: a.id });
      return true;
    }
    if (k.ability === 'beacon') {
      const v = p.vel;
      this.spawn(BEACON, a.team, a, o.x, o.y, o.z, d.x * BEACON.speed + v.x * 0.5, d.y * BEACON.speed + v.y * 0.5 + 4, d.z * BEACON.speed + v.z * 0.5);
      lo.abilityCool = k.cooldown;
      this.emit({ type: 'beaconThrow', x: o.x, y: o.y, z: o.z, human: a.human, by: a.id });
      return true;
    }
    if (k.ability === 'deploy') return this.deploy(a);
    if (k.ability === 'lamp') {
      const player = a.p, P = player.pos;
      if (!player.grounded || player.gn.y < 0.7) { say('PLANT THE LAMP ON THE GROUND'); return false; }
      this.addLamp(a, P.x - Math.sin(player.yaw) * 1.6, P.y, P.z - Math.cos(player.yaw) * 1.6);
      lo.abilityCool = k.cooldown;
      return true;
    }
    if (k.ability === 'kestrel') {
      this.releaseKestrel(a, d);
      lo.abilityCool = k.cooldown;
      return true;
    }
    return false;
  }

  // Where a grapple fired from o along d would bite (terrain, buildings, rocks), or null.
  hookProbe(o, d, range = 140, a = null) {
    const probe = { def: { radius: 0.2 }, team: a ? a.team : null, owner: a, worldOnly: true };
    let prev = 0;
    for (let s = 2; s <= range; s += 1.5) {
      const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s;
      if (this.collide(probe, x, y, z)) {
        // Back off to just outside the surface so the hook sits on it.
        const b = Math.max(prev, s - 0.6);
        return { x: o.x + d.x * b, y: o.y + d.y * b, z: o.z + d.z * b, dist: b };
      }
      prev = s;
    }
    return null;
  }

  releaseHook(a) {
    if (!a.hook) return;
    a.hook = null;
    this.emit({ type: 'hookEnd', actor: a });
  }

  updateHooks(dt) {
    for (const a of this.actors) {
      const h = a.hook;
      if (!h) continue;
      if (a.dead) { a.hook = null; continue; }
      h.t += dt;
      const p = a.p;
      const dx = h.x - p.pos.x, dy = h.y - (p.pos.y + 1), dz = h.z - p.pos.z;
      const d = Math.hypot(dx, dy, dz);
      const ux = dx / d, uy = dy / d, uz = dz / d;
      if (d < 4 || h.t > 3) {
        // Arrive with a little hop so you sail over the lip of a roof or ridge.
        if (d < 4) p.vel.y = Math.max(p.vel.y, 7);
        this.releaseHook(a);
        continue;
      }
      // Reel in hard, but cap the closing speed so it stays controllable.
      const closing = p.vel.x * ux + p.vel.y * uy + p.vel.z * uz;
      const acc = closing < 60 ? 95 : 20;
      p.vel.x += ux * acc * dt;
      p.vel.y += uy * acc * dt + 20 * dt; // cancels gravity while reeling
      p.vel.z += uz * acc * dt;
      // Damp sideways swing so you go where you aimed.
      const sx = p.vel.x - ux * closing, sy = p.vel.y - uy * closing, sz = p.vel.z - uz * closing;
      const damp = Math.min(1, dt * 2.5);
      p.vel.x -= sx * damp; p.vel.y -= sy * damp; p.vel.z -= sz * damp;
      p.grounded = false;
      p.noStick = 0.15;
    }
  }

  // Engineer: turret first, then ammo crate; after that, deploying moves the turret.
  deploy(a) {
    const player = a.p, p = player.pos;
    if (!player.grounded || player.gn.y < 0.75 || player.hSpeed > 20) {
      this.emitTo(a, { type: 'msg', text: 'DEPLOY ON FLAT GROUND' });
      return false;
    }
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const x = p.x + fx * 3.2, z = p.z + fz * 3.2;
    const onTerrain = Math.abs(p.y - this.terrain.height(p.x, p.z)) < 0.4;
    const y = onTerrain ? this.terrain.height(x, z) : p.y;
    if (Math.abs(y - p.y) > 1.8) { this.emitTo(a, { type: 'msg', text: 'TOO STEEP TO DEPLOY' }); return false; }
    const k = CLASSES[a.lo.cls];
    const mine = this.turrets.find((t) => t.owner === a && t.alive);
    const crate = this.crates.find((c) => c.owner === a);
    if (!mine || (crate && mine)) {
      if (mine) { mine.x = x; mine.y = y; mine.z = z; this.emit({ type: 'moveTurret', turret: mine }); }
      else {
        const t = {
          kind: 'turret', i: this.turrets.length, x, y, z, team: a.team, group: null, owner: a, small: true,
          hp: 110, max: 110, alive: true, respawn: 0, respawnTime: null, cool: 1, yaw: player.yaw + Math.PI, pitch: 0, enabled: true,
        };
        this.turrets.push(t); this.targets.push(t);
        this.emit({ type: 'deployTurret', turret: t, human: a.human, by: a.id });
      }
    } else {
      const c = { x, y, z, team: a.team, owner: a, yaw: player.yaw };
      this.crates.push(c);
      this.emit({ type: 'deployCrate', crate: c, human: a.human, by: a.id });
    }
    a.lo.abilityCool = k.cooldown;
    return true;
  }

  // Ammo crates top up teammates standing next to them (bots too).
  updateCrates(dt) {
    for (const a of this.actors) {
      a.crateT -= dt;
      if (a.dead || a.crateT > 0) continue;
      for (const c of this.crates) {
        if (c.team !== a.team) continue;
        if (Math.hypot(a.p.pos.x - c.x, a.p.pos.z - c.z) > 3.2 || Math.abs(a.p.pos.y - c.y) > 3) continue;
        a.health = Math.min(a.maxHealth, a.health + a.maxHealth * 0.5);
        a.lo.refill();
        a.p.energy = a.p.energyMax;
        a.crateT = 4;
        this.emitTo(a, { type: 'crate' });
        break;
      }
    }
  }

  // ---------------------------------------------------------------- packs (PACK button)
  usePack(a, dir = null) {
    if (a.dead) return false;
    const pk = a.lo.pack;
    if (!pk || !PACKS[pk].active) {
      this.emitTo(a, { type: 'msg', text: pk ? 'YOUR PACK IS PASSIVE — it is always on' : 'NO PACK EQUIPPED' });
      return false;
    }
    if (a.lo.packCool > 0) { this.emitTo(a, { type: 'msg', text: `${PACKS[pk].short} READY IN ${Math.ceil(a.lo.packCool)}s` }); return false; }
    const p = a.p;
    const d = dir || { x: -Math.sin(p.yaw) * Math.cos(p.pitch), y: Math.sin(p.pitch), z: -Math.cos(p.yaw) * Math.cos(p.pitch) };
    if (pk === 'boost') return this.packBoost(a, d);
    if (pk === 'decoy') return this.packDecoy(a);
    if (pk === 'cloak') return this.packCloak(a);
    return this.deployStation(a);
  }

  deployStation(a) {
    const player = a.p, p = player.pos;
    if (!player.grounded || player.gn.y < 0.8 || player.hSpeed > 15) {
      this.emitTo(a, { type: 'msg', text: 'DEPLOY ON FLAT GROUND' });
      return false;
    }
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const x = p.x + fx * 2.6, z = p.z + fz * 2.6;
    const onTerrain = Math.abs(p.y - this.terrain.height(p.x, p.z)) < 0.4;
    const y = onTerrain ? this.terrain.height(x, z) : p.y;
    if (Math.abs(y - p.y) > 1.5) { this.emitTo(a, { type: 'msg', text: 'TOO STEEP TO DEPLOY' }); return false; }
    const nearSpawn = this.stations.some((s) => Math.hypot(s.x - x, s.z - z) < 12);
    if (nearSpawn) { this.emitTo(a, { type: 'msg', text: 'TOO CLOSE TO A STATION' }); return false; }
    let s = this.deployedList.find((d) => d.owner === a);
    const moved = !!s;
    if (!s) { s = { owner: a, team: a.team, fixed: false }; this.deployedList.push(s); }
    Object.assign(s, { x, y, z, yaw: player.yaw });
    a.onStation = null;
    a.lo.packCool = PACKS.station.cooldown;
    this.emit({ type: 'deploy', station: s, x, y, z, moved, human: a.human, by: a.id });
    return true;
  }

  // ---------------------------------------------------------------- damage
  hurt(a, dmg, sx, sy, sz, attacker = null, def = null, direct = false) {
    if (a.dead || dmg <= 0 || a.invuln || a.truce) return;
    const lo = a.lo, p = a.p;
    dmg *= (attacker && attacker !== a && attacker.dmgOut ? attacker.dmgOut : 1) * (a.dmgIn ?? 1) * (a.markT > 0 ? 1.2 : 1) * (a.tether ? 1.15 : 1);
    // Bulwarks: almost nothing gets through the front plate. Go round, or over.
    if (a.frontShield && !(def && def.dot) && def !== OVERCAST_STRIKE) {
      const dx = sx - p.pos.x, dz = sz - p.pos.z, L = Math.hypot(dx, dz) || 1;
      if ((dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / L > 0.45 && L > 0.6) {
        dmg *= 0.18;
        this.emit({ type: 'block', x: p.pos.x + (dx / L) * 0.9, y: p.pos.y + 1.1, z: p.pos.z + (dz / L) * 0.9 });
        if (attacker) this.emitTo(attacker, { type: 'blocked' });
      }
    }
    const dot = !!(def && def.dot);
    if (lo.shieldOn && p.energy > 0) {   // the Assault's ability
      const cost = dmg * 1.3;
      if (p.energy >= cost) {
        p.energy -= cost;
        this.emitTo(a, { type: 'shieldHit', sx, sy, sz });
        return;
      }
      dmg -= p.energy / 1.3;
      p.energy = 0;
      lo.shieldOn = false;
      this.emitTo(a, { type: 'shield', on: false });
    }
    a.health -= dmg;
    a.lastHurt = 0;
    a.lastBy = attacker && attacker !== a ? attacker : a.lastBy;
    this.emitTo(a, { type: 'hurt', dmg, sx, sy, sz, dot });
    if (attacker && attacker !== a) {
      this.emitTo(attacker, { type: 'hit', kind: 'actor', name: a.name, direct, dot, frac: Math.max(0, a.health / a.maxHealth) });
      if (attacker.boon && attacker.boon.leech && !attacker.dead) this.heal(attacker, dmg * attacker.boon.leech);
    }
    // Some people don't fall: they reach a line and the story takes over.
    if (a.floor && a.health <= a.floor) { a.health = a.floor; if (a.onFloor) { const f = a.onFloor; a.onFloor = null; f(attacker); } return; }
    if (a.health <= 0) this.killActor(a, attacker, def, direct);
  }

  killActor(a, attacker, def, direct) {
    const p = a.p;
    const midair = !!(direct && def && !def.auto && !def.dot && def.id !== 'slam' && !p.grounded && p.airTime > 0.3);
    a.health = 0;
    a.cloakT = 0;
    a.dead = true;
    a.deadT = a.human || a.remote ? 3 : 5;
    a.waiting = false;
    a.deaths++;
    a.lo.shieldOn = false;
    const x = p.pos.x, y = p.pos.y + 1, z = p.pos.z;
    p.vel.x = p.vel.y = p.vel.z = 0;
    p.jetting = false;
    p.grind = null;
    if (attacker && attacker !== a && attacker.kills !== undefined) { attacker.kills++; if (midair) attacker.midairs++; }
    if (a.team !== this.emberTeam) this.dropEmbers(x, y, z, a.boss ? 14 : 3);
    this.emit({ type: 'actorDeath', actor: a, attacker, midair, x, y, z, weapon: def ? def.id : null });
    this.emitTo(a, { type: 'death', x, y, z, killer: attacker && attacker !== a ? attacker.name : null });
    if (attacker && attacker !== a) {
      const d = attacker.p ? Math.hypot(attacker.p.pos.x - x, attacker.p.pos.y - y, attacker.p.pos.z - z) : 0;
      this.emitTo(attacker, { type: 'kill', kind: 'actor', name: a.name, midair, x, y, z, weapon: def ? def.id : null, dist: Math.round(d), boss: !!a.boss, vid: a.id });
    }
  }

  damageTarget(t, amt, direct, weapon, attacker) {
    if (!t.alive || amt <= 0) return;
    if (!t.enabled) {
      if (attacker) this.emitTo(attacker, { type: 'immune', kind: t.kind });
      return;
    }
    amt *= attacker && attacker.dmgOut ? attacker.dmgOut : 1;
    t.hp -= amt;
    const pos = this.centerOf(t);
    if (attacker) this.emitTo(attacker, { type: 'hit', kind: t.kind, x: pos.x, y: pos.y, z: pos.z, direct, frac: Math.max(0, t.hp / t.max), id: t.id });
    if (t.hp > 0) return;
    t.alive = false;
    t.hp = 0;
    t.respawn = t.respawnTime ?? Infinity;
    const midair = t.kind === 'drone' && direct && weapon !== 'shard';
    if (attacker && attacker.kills !== undefined) { attacker.kills++; if (midair) attacker.midairs++; }
    if (t.team !== this.emberTeam && t.kind !== 'objective') this.dropEmbers(pos.x, pos.y, pos.z, 3);
    this.emit({ type: 'targetDestroyed', target: t, attacker, x: pos.x, y: pos.y, z: pos.z });
    if (attacker) this.emitTo(attacker, { type: 'kill', kind: t.kind, x: pos.x, y: pos.y, z: pos.z, midair, weapon });
    if (t.kind === 'gen' && !this.isPowered(t.group)) this.emit({ type: 'power', on: false, group: t.group });
  }

  // mul scales damage (charged crossbow, ricochet bonus); knockback scales more gently.
  explode(x, y, z, def, team, owner, direct, mul = 1) {
    const R = def.splash;
    const dmgMul = mul, impMul = 0.5 + 0.5 * Math.min(mul, 1.5);
    this.emit({ type: 'explode', x, y, z, r: R, weapon: def.id, team });
    for (const a of this.actors) {
      if (a.dead) continue;
      const self = a === owner;
      if (!self && a.team === team) continue; // no friendly fire
      let dx = a.p.pos.x - x, dy = a.p.pos.y + 0.9 - y, dz = a.p.pos.z - z;
      let d = Math.hypot(dx, dy, dz);
      const isDirect = direct === a;
      if (!isDirect && !(R > 0 && d < R)) continue;
      const f = isDirect ? 1 : 1 - d / R;
      if (d < 1e-3) { dx = 0; dy = 1; dz = 0; d = 1; }
      const k = (def.imp * impMul * f * (self && def.sling ? 2 : 1)) / d;
      const om = owner && owner.p ? 1 : 0.8;
      a.p.applyImpulse(dx * k * om, (dy * k + def.imp * impMul * f * 0.25) * om, dz * k * om);
      const dmg = def.dmg * dmgMul * f * (self ? (def.selfDmg ?? 0.3) : 1);
      this.hurt(a, dmg, x, y, z, owner && owner.p ? owner : null, def, isDirect);
    }
    const by = owner && owner.p ? owner : null;
    for (const d of [...this.decoys]) {
      if (d.team === team) continue;
      if (direct === d || Math.hypot(d.p.pos.x - x, d.p.pos.y + 0.9 - y, d.p.pos.z - z) < R) this.popDecoy(d);
    }
    for (const u of this.units) {
      if (!u.alive || u.team === team || u.ghost) continue;
      const isDirect = direct === u;
      // Big machines: the blast hits whichever part is nearest.
      let part = null, d = Infinity;
      for (const q of u.parts || [{ x: u.p.pos.x, y: u.p.pos.y + u.cy, z: u.p.pos.z, r: u.r, none: true }]) {
        const L = Math.max(0, Math.hypot(q.x - x, q.y - y, q.z - z) - q.r);
        if (L < d) { d = L; part = q.none ? null : q; }
      }
      if (!isDirect && !(R > 0 && d < R)) continue;
      const f = isDirect ? 1 : 1 - d / R;
      const c = this.centerOf(u), dx = c.x - x, dy = c.y - y, dz = c.z - z, L = Math.hypot(dx, dy, dz) || 1, k = (def.imp * impMul * f) / L;
      this.pushAny(u, dx * k, dy * k, dz * k);
      this.hurtUnit(u, def.dmg * dmgMul * f, x, y, z, by, def, isDirect, part);
    }
    if (!this.enabled && !(this.objectives.length)) return;
    for (const t of this.targets) {
      if (!t.alive || t.team === team) continue;
      if (!this.enabled && t.kind !== 'objective') continue;
      if (direct === t) { this.damageTarget(t, def.dmg * dmgMul * (t.kind === 'drone' && !def.auto ? 1.4 : 1), true, def.id, owner); continue; }
      if (R <= 0) continue;
      const p = this.centerOf(t);
      const d = Math.max(0, Math.hypot(p.x - x, p.y - y, p.z - z) - PAD[t.kind]);
      if (d < R) this.damageTarget(t, def.dmg * dmgMul * (1 - d / R), false, def.id, owner);
    }
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    this.time += dt;
    this.updateTimers(dt);
    const [wx, wz] = this.wind;
    for (const a of this.actors) {
      a.lo.cool -= dt;
      if ((wx || wz) && !a.dead && !a.p.grounded) { a.p.vel.x += wx * dt * 0.35; a.p.vel.z += wz * dt * 0.35; }
      if (a.dead) {
        a.deadT -= dt;
        if (a.deadT <= 0 && !a.waiting) {
          a.waiting = true;
          this.emit({ type: 'respawnReady', actor: a });
          this.emitTo(a, { type: 'respawn' });
        }
        continue;
      }
      a.lastHurt += dt;
      if (a.cloakT > 0) { a.cloakT -= dt; if (a.cloakT <= 0) this.emitTo(a, { type: 'msg', text: 'CLOAK OFF' }); }
      this.statusOf(a, dt);
      const mend = (a.lo.pack === 'repair' ? 7 : 0) + (a.boon && a.boon.mend ? a.boon.mend : 0);
      if (mend && a.lastHurt > 2.5 && a.health < a.maxHealth) {
        a.health = Math.min(a.maxHealth, a.health + mend * dt);
      }
      if (a.lo.shieldOn) {
        a.p.energy -= 4 * dt;
        if (a.p.energy <= 0) {
          a.p.energy = 0; a.lo.shieldOn = false;
          this.emitTo(a, { type: 'shield', on: false });
        }
      }
    }
    for (const a of this.actors) if ((a.human || a.remote) && !a.dead) this.updateStations(a);
    for (const a of this.actors) {
      a.lo.abilityCool = Math.max(0, (a.lo.abilityCool || 0) - dt);
      a.lo.packCool = Math.max(0, (a.lo.packCool || 0) - dt);
    }
    this.updateHooks(dt);
    this.updateCrates(dt);
    this.updatePatches(dt);
    this.updateFires(dt);
    this.updateLamps(dt);
    this.updateDecoys(dt);
    this.updateSlams(dt);

    this.updateUnits(dt);
    this.updateDefenses(dt);
    this.updateWells(dt);
    this.updateClouds(dt);
    this.updateStrikes(dt);
    this.updateProjectiles(dt);
    this.updateEmbers(dt);
    const out = this.ev;
    this.ev = [];
    return out;
  }

  updateStations(a) {
    const p = a.p.pos;
    let on = null;
    for (const s of this.allStations) {
      if (s.team && s.team !== a.team) continue;
      if (Math.hypot(p.x - s.x, p.z - s.z) < 2.6 && Math.abs(p.y - s.y) < 2.6) { on = s; break; }
    }
    if (on && on !== a.onStation) {
      a.health = a.maxHealth;
      a.lo.refill();
      a.p.energy = a.p.energyMax;
      this.emitTo(a, { type: 'station', fixed: on.fixed });
    }
    a.onStation = on;
  }

  placeDrones(time) {
    for (const d of this.drones) {
      const ang = d.phase + d.w * time;
      const x = d.cx + Math.cos(ang) * d.r, z = d.cz + Math.sin(ang) * d.r;
      const ground = Math.max(this.terrain.height(x, z), this.terrain.height(x + Math.cos(ang) * 30, z + Math.sin(ang) * 30));
      const y = ground + d.h + Math.sin(time * 1.1 + d.phase) * 5;
      d.vx = x - d.x; d.vy = y - d.y; d.vz = z - d.z;
      d.x = x; d.y = y; d.z = z;
    }
  }

  los(ax, ay, az, bx, by, bz) {
    const d = Math.hypot(bx - ax, by - ay, bz - az);
    const n = Math.ceil(d / 5);
    for (let i = 1; i < n; i++) {
      const k = i / n;
      const x = ax + (bx - ax) * k, y = ay + (by - ay) * k, z = az + (bz - az) * k;
      if (this.terrain.height(x, z) > y + 0.3) return false;
    }
    return true;
  }

  // Lead a moving actor. shooterVel/inherit compensate for velocity inheritance.
  aimAt(sx, sy, sz, def, target, sloppiness, shooterVel = null) {
    const tp = target.p;
    const cy = target.cy ?? 0.9;
    let tx = tp.pos.x, ty = tp.pos.y + cy, tz = tp.pos.z, t = 0;
    for (let i = 0; i < 3; i++) {
      t = Math.hypot(tx - sx, ty - sy, tz - sz) / def.speed;
      tx = tp.pos.x + tp.vel.x * t;
      ty = tp.pos.y + cy + tp.vel.y * t * (tp.grounded ? 0.3 : 1);
      tz = tp.pos.z + tp.vel.z * t;
    }
    if (def.grav) ty += 0.5 * def.grav * t * t;
    const e = sloppiness;
    tx += (Math.random() - 0.5) * e; ty += (Math.random() - 0.5) * e * 0.6; tz += (Math.random() - 0.5) * e;
    let vx = (tx - sx) / Math.max(t, 0.05), vy = (ty - sy) / Math.max(t, 0.05), vz = (tz - sz) / Math.max(t, 0.05);
    if (shooterVel && def.inherit) { vx -= shooterVel.x * def.inherit; vy -= shooterVel.y * def.inherit; vz -= shooterVel.z * def.inherit; }
    const l = Math.hypot(vx, vy, vz) || 1;
    return { x: vx / l, y: vy / l, z: vz / l };
  }

  nearestVisibleEnemy(team, x, y, z, range) {
    let best = null, bd = range * this.visMul;   // fog and snow shorten everyone's eyes
    for (const d of this.decoys) {               // decoys look closer than they are
      if (d.team === team) continue;
      const L = Math.hypot(d.p.pos.x - x, d.p.pos.y + 0.9 - y, d.p.pos.z - z) * 0.5;
      if (L < bd && this.los(x, y, z, d.p.pos.x, d.p.pos.y + 0.9, d.p.pos.z)) { bd = L; best = d; }
    }
    for (const a of this.actors) {
      if (a.dead || a.team === team || a.calm || a.truce) continue;
      const d = Math.hypot(a.p.pos.x - x, a.p.pos.y + 0.9 - y, a.p.pos.z - z);
      if (a.cloakT > 0 && d > 14) continue;
      if (d < bd && this.los(x, y, z, a.p.pos.x, a.p.pos.y + 0.9, a.p.pos.z)) { bd = d; best = a; }
    }
    for (const u of this.units) {
      if (!u.alive || u.team === team || u.ghost || u.invuln) continue;
      if (u.kind === 'anchor') {                 // aim at whichever lock (or window on the heart) is in view
        u.parts.forEach((q, i) => {
          const d = Math.hypot(q.x - x, q.y - y, q.z - z) * 1.2, key = `${q.name}${i}`;
          if (d >= bd || !this.los(x, y, z, q.x, q.y, q.z)) return;
          const A = u.aims || (u.aims = {});
          const t = A[key] || (A[key] = { p: { pos: null, vel: { x: 0, y: 0, z: 0 }, grounded: true, speed: 0 }, cy: 0, unit: true, of: u, get dead() { return !u.alive; } });
          t.p.pos = q; bd = d; best = t;
        });
        continue;
      }
      const cy = u.p.pos.y + u.cy, d = Math.hypot(u.p.pos.x - x, cy - y, u.p.pos.z - z) * (u.boss ? 1.3 : 1);
      if (d < bd && this.los(x, y, z, u.p.pos.x, cy, u.p.pos.z)) { bd = d; best = u; }
    }
    return best;
  }

  updateDefenses(dt) {
    const powerBefore = new Map();
    for (const g of this.gens) if (!powerBefore.has(g.group)) powerBefore.set(g.group, this.isPowered(g.group));
    for (const t of this.targets) {
      if (t.alive || t.respawnTime == null || !Number.isFinite(t.respawn)) continue;
      t.respawn -= dt;
      if (t.respawn <= 0 && (t.kind !== 'turret' || this.isPowered(t.group))) {
        t.alive = true; t.hp = t.max;
        this.emit({ type: 'respawnTarget', kind: t.kind });
      }
    }
    for (const [group, was] of powerBefore) {
      if (!was && this.isPowered(group)) this.emit({ type: 'power', on: true, group });
    }

    this.placeDrones(this.time);
    this.updateSentries(dt);
    if (!this.enabled) return;

    for (const d of this.drones) {
      if (!d.alive) continue;
      d.cool -= dt;
      if (d.cool > 0) continue;
      const tgt = this.nearestVisibleEnemy(d.team, d.x, d.y, d.z, 150);
      if (!tgt) { d.cool = 0.6; continue; }
      const dist = Math.hypot(tgt.p.pos.x - d.x, tgt.p.pos.y - d.y, tgt.p.pos.z - d.z);
      const def = ENEMY_WEAPONS.edisc;
      const a = this.aimAt(d.x, d.y, d.z, def, tgt, 1 + dist * 0.035);
      this.spawn(def, d.team, null, d.x + a.x * 2, d.y + a.y * 2, d.z + a.z * 2, a.x * def.speed, a.y * def.speed, a.z * def.speed);
      this.emit({ type: 'enemyFire', kind: 'drone', x: d.x, y: d.y, z: d.z });
      d.cool = 2.3 + Math.random() * 1.2;
    }

    for (const t of this.turrets) {
      if (t.small) continue;   // engineer sentries run in updateSentries
      const hx = t.x, hy = t.y + 1.4, hz = t.z;
      const k = Math.min(1, dt * 4);
      const on = t.alive && t.enabled && this.isPowered(t.group);
      // Re-acquire a target a few times a second.
      t.scan = (t.scan || 0) - dt;
      if (on && t.scan <= 0) { t.scan = 0.3; t.tgt = this.nearestVisibleEnemy(t.team, hx, hy, hz, t.small ? 110 : 180); }
      if (!on) t.tgt = null;
      const tgt = t.tgt && !t.tgt.dead ? t.tgt : null;
      if (tgt) {
        const px = tgt.p.pos.x, py = tgt.p.pos.y + 0.9, pz = tgt.p.pos.z;
        const tyaw = Math.atan2(px - hx, pz - hz);
        const tpitch = Math.atan2(py - hy, Math.hypot(px - hx, pz - hz));
        let dy = tyaw - t.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        t.yaw += dy * k; t.pitch += (tpitch - t.pitch) * k;
      } else if (!on) {
        t.pitch += (-0.5 - t.pitch) * k * 0.5;
      }
      if (!on || !tgt) continue;
      t.cool -= dt;
      if (t.cool > 0) continue;
      const dist = Math.hypot(tgt.p.pos.x - hx, tgt.p.pos.y - hy, tgt.p.pos.z - hz);
      const def = ENEMY_WEAPONS.plasma;
      const a = this.aimAt(hx, hy, hz, def, tgt, 1.5 + dist * 0.03);
      const own = t.owner && !t.owner.dead ? t.owner : null;   // the engineer gets the kill
      this.spawn(def, t.team, own, hx + a.x * 1.8, hy + a.y * 1.8, hz + a.z * 1.8, a.x * def.speed, a.y * def.speed, a.z * def.speed);
      this.emit({ type: 'enemyFire', kind: 'turret', x: hx, y: hy, z: hz, team: t.team });
      t.cool = t.small ? 1.1 + Math.random() * 0.4 : 1.7 + Math.random() * 0.5;
    }
  }

  // Engineer sentries: always switched on (even with base defences off). They shoot
  // enemy troopers first, then enemy drones, turrets and generators in range.
  sentryTarget(t, hx, hy, hz) {
    const range = 110 * this.visMul;
    const a = this.nearestVisibleEnemy(t.team, hx, hy, hz, 110);
    if (a) return { a, x: a.p.pos.x, y: a.p.pos.y + 0.9, z: a.p.pos.z, vx: a.p.vel.x, vy: a.p.vel.y, vz: a.p.vel.z };
    if (!this.enabled) return null;   // base defences off: structures can't be hurt
    let best = null, bd = range;
    for (const s of this.targets) {
      if (!s.alive || s.team === t.team || s.kind === 'objective' || s === t) continue;
      const sy = s.kind === 'turret' ? s.y + 1.4 : s.y;
      const d = Math.hypot(s.x - hx, sy - hy, s.z - hz);
      if (d < bd && this.los(hx, hy, hz, s.x, sy, s.z)) { bd = d; best = { s, x: s.x, y: sy, z: s.z, vx: s.vx || 0, vy: 0, vz: s.vz || 0 }; }
    }
    return best;
  }

  updateSentries(dt) {
    for (const t of this.turrets) {
      if (!t.small) continue;
      const hx = t.x, hy = t.y + 1.4, hz = t.z;
      const k = Math.min(1, dt * 5);
      t.scan = (t.scan || 0) - dt;
      if (!t.alive) { t.tgt = null; continue; }
      if (t.scan <= 0) { t.scan = 0.25; t.tgt = this.sentryTarget(t, hx, hy, hz); }
      let g = t.tgt;
      if (g && g.a && g.a.dead) g = t.tgt = null;
      if (g && g.s && !g.s.alive) g = t.tgt = null;
      if (!g) { t.yaw += dt * 0.6; t.pitch += (0 - t.pitch) * k; continue; }   // idle sweep
      // Track live positions.
      if (g.a) { const P = g.a.p; g.x = P.pos.x; g.y = P.pos.y + 0.9; g.z = P.pos.z; g.vx = P.vel.x; g.vy = P.vel.y; g.vz = P.vel.z; }
      else if (g.s.kind === 'drone') { g.x = g.s.x; g.y = g.s.y; g.z = g.s.z; g.vx = g.s.vx || 0; g.vz = g.s.vz || 0; }
      const def = ENEMY_WEAPONS.sentry;
      const dist = Math.hypot(g.x - hx, g.y - hy, g.z - hz);
      let dir;
      if (g.a) dir = this.aimAt(hx, hy, hz, def, g.a, 0.4 + dist * 0.008);
      else {
        const tt = dist / def.speed;
        const ax = g.x + g.vx * tt, ay = g.y, az = g.z + g.vz * tt;
        const L = Math.hypot(ax - hx, ay - hy, az - hz) || 1;
        dir = { x: (ax - hx) / L, y: (ay - hy) / L, z: (az - hz) / L };
      }
      const tyaw = Math.atan2(dir.x, dir.z);
      const tpitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
      let dy = tyaw - t.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      t.yaw += dy * k; t.pitch += (tpitch - t.pitch) * k;
      t.cool -= dt;
      if (t.cool > 0 || Math.abs(dy) > 0.35) continue;
      const dx = dir.x, dyv = dir.y, dz = dir.z;
      const own = t.owner && !t.owner.dead ? t.owner : null;   // the engineer gets the kill
      this.spawn(def, t.team, own, hx + dx * 1.8, hy + dyv * 1.8, hz + dz * 1.8, dx * def.speed, dyv * def.speed, dz * def.speed);
      this.emit({ type: 'enemyFire', kind: 'turret', x: hx, y: hy, z: hz, team: t.team, sentry: true });
      t.cool = 0.55 + Math.random() * 0.2;
    }
  }

  // Telegraphed strikes from the overcast. Aimed where someone is heading.
  updateStrikes(dt) {
    const C = this.strikeCfg;
    if (this.overcast) {
      this.strikeT -= dt;
      if (this.strikeT <= 0) {
        this.strikeT = C.every[0] + Math.random() * (C.every[1] - C.every[0]);
        const live = this.actors.filter((a) => !a.dead && !a.calm && !a.truce && (C.aim === 'any' || a.team === C.aim || (C.aim === 'human' && (a.human || a.remote))));
        for (let i = 0; i < C.n && live.length; i++) {
          const a = live[Math.floor(Math.random() * live.length)];
          const p = a.p.pos, v = a.p.vel;
          const ang = Math.random() * Math.PI * 2, off = 4 + Math.random() * C.spread;
          this.strikeAt(p.x + v.x * 1.2 + Math.cos(ang) * off, p.z + v.z * 1.2 + Math.sin(ang) * off, { near: a.p.grounded ? p.y : null, warn: C.warn, polite: true });
        }
      }
    }
    const keep = [];
    for (const s of this.strikes) {
      s.t += dt;
      if (s.t >= s.warn) {
        const lamp = !s.owner ? this.lampOver(s.x, s.y, s.z) : null;
        if (lamp) {                                 // a Sunlamp swallows it
          this.emit({ type: 'lampBlock', x: s.x, y: s.y, z: s.z });
          if (lamp.by) this.emitTo(lamp.by, { type: 'lampSave' });
          if (lamp.onBlock) lamp.onBlock();
          continue;
        }
        this.explode(s.x, s.y + 0.5, s.z, s.def || OVERCAST_STRIKE, s.team || 'overcast', s.owner || null, null);
        this.emit({ type: 'strike', x: s.x, y: s.y, z: s.z });
        continue;
      }
      keep.push(s);
    }
    this.strikes = keep;
  }

  // Call one strike down at (x, z). `polite` ones keep away from spawns and open sky.
  strikeAt(x, z, { warn = STRIKE_WARN, team = null, owner = null, near = null, polite = false, called = false, def = null } = {}) {
    const S = this.strikeCfg.safe;
    if (polite) {
      if (this.stations.some((s) => Math.hypot(s.x - x, s.z - z) < 30)) return null;
      if (S && Math.hypot(x - S.x, z - S.z) < S.r) return null;
    }
    const ground = this.terrain.height(x, z);
    const y = near !== null && near > ground + 2 ? near : ground;   // land on roofs too
    const s = { nid: ++this.nid, x, y, z, t: 0, warn, r: (def || OVERCAST_STRIKE).splash, team, owner, called, def };
    this.strikes.push(s);
    this.emit({ type: 'strikeWarn', strike: s, x, y, z, called, team });
    return s;
  }

  // Gravity wells pull every actor (you too — use it to slingshot) and bend projectiles.
  makeWell(x, y, z, def, team, owner) {
    this.wells.push({ nid: ++this.nid, x, y, z, t: 0, life: def.wellLife, r: def.wellR, pull: def.pull, team, owner, sling: !!def.sling });
    this.emit({ type: 'wellStart', x, y, z, r: def.wellR, life: def.wellLife });
  }

  updateWells(dt) {
    const keep = [];
    for (const w of this.wells) {
      w.t += dt;
      for (const a of this.actors) {
        if (a.dead) continue;
        const dx = w.x - a.p.pos.x, dy = w.y - (a.p.pos.y + 0.9), dz = w.z - a.p.pos.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > w.r || d < 0.5) continue;
        const acc = w.pull * (0.35 + 0.65 * (1 - d / w.r));
        const v = a.p.vel;
        v.x += (dx / d) * acc * dt; v.y += (dy / d) * acc * dt; v.z += (dz / d) * acc * dt;
        if (dy / d > 0.15) { a.p.grounded = false; a.p.noStick = 0.15; }
        if (d < 2.5) { const damp = Math.max(0, 1 - 3 * dt); v.x *= damp; v.y *= damp; v.z *= damp; }
      }
      for (const p of this.proj) {
        if (p.def.well) continue;
        const dx = w.x - p.x, dy = w.y - p.y, dz = w.z - p.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > w.r * 1.3 || d < 0.5) continue;
        const acc = w.pull * 0.8;
        p.vx += (dx / d) * acc * dt; p.vy += (dy / d) * acc * dt; p.vz += (dz / d) * acc * dt;
      }
      for (const u of this.units) {
        if (!u.alive || u.ghost || u.mass > 6) continue;
        const dx = w.x - u.p.pos.x, dy = w.y - (u.p.pos.y + u.cy), dz = w.z - u.p.pos.z, d = Math.hypot(dx, dy, dz);
        if (d > w.r || d < 0.5) continue;
        const acc = w.pull * 1.2 * dt;
        u.p.vel.x += (dx / d) * acc; u.p.vel.y += (dy / d) * acc; u.p.vel.z += (dz / d) * acc;
      }
      if (w.t >= w.life) {
        this.explode(w.x, w.y, w.z, w.sling ? { ...GRAV_BLAST, selfDmg: 0, sling: true } : GRAV_BLAST, w.team, w.owner, null);
        this.emit({ type: 'wellEnd', x: w.x, y: w.y, z: w.z });
        continue;
      }
      keep.push(w);
    }
    this.wells = keep;
  }

  // Returns null or { kind: 'terrain'|'solid'|'target', nx, ny, nz, target }
  collide(p, x, y, z) {
    const r = p.def.radius;
    const rh = p.def.hitRadius ?? r;   // wide tips hit people more easily than walls
    const N = { x: 0, y: 1, z: 0 };
    const th = this.terrain.sample(x, z, N);
    if (y < th + r * 0.5) return { kind: 'terrain', nx: N.x, ny: N.y, nz: N.z };

    // Enemy actors (a Skyhook only grabs the world).
    if (!p.worldOnly) for (const a of this.actors) {
      if (a.dead || a.team === p.team || a === p.owner) continue;
      const P = a.p.pos;
      const dx = x - P.x, dy = y - (P.y + 0.9), dz = z - P.z, rr = 1.05 + rh;
      if (dx * dx + dy * dy + dz * dz < rr * rr) return { kind: 'target', target: a, nx: 0, ny: 1, nz: 0 };
    }
    if (!p.worldOnly) for (const d of this.decoys) {
      if (d.team === p.team) continue;
      const dx = x - d.p.pos.x, dy = y - (d.p.pos.y + 0.9), dz = z - d.p.pos.z, rr = 1.1 + rh;
      if (dx * dx + dy * dy + dz * dz < rr * rr) return { kind: 'target', target: d, nx: 0, ny: 1, nz: 0 };
    }
    if (!p.worldOnly) for (const u of this.units) {
      if (!u.alive || u.ghost || u.team === p.team || u === p.owner) continue;
      let hit = null;
      if (u.parts) {
        for (const q of u.parts) {
          const dx = x - q.x, dy = y - q.y, dz = z - q.z, rr = q.r + rh;
          if (dx * dx + dy * dy + dz * dz < rr * rr && (!hit || q.mul > hit.mul)) hit = q;
        }
        if (!hit) continue;
      } else {
        const dx = x - u.p.pos.x, dy = y - (u.p.pos.y + u.cy), dz = z - u.p.pos.z, rr = u.r + rh;
        if (dx * dx + dy * dy + dz * dz >= rr * rr) continue;
      }
      return { kind: 'target', target: u, part: hit, nx: 0, ny: 1, nz: 0 };
    }
    // Enemy structures.
    if (!p.worldOnly) for (const t of this.targets) {
      if (!t.alive || t.team === p.team) continue;
      if (!this.enabled && t.kind !== 'objective') continue;
      if (t.kind === 'drone') {
        const dx = x - t.x, dy = y - t.y, dz = z - t.z, rr = 1.6 + rh;
        if (dx * dx + dy * dy + dz * dz < rr * rr) return { kind: 'target', target: t, nx: 0, ny: 1, nz: 0 };
      } else if (t.kind === 'turret') {
        const dx = x - t.x, dy = y - (t.y + 1.4), dz = z - t.z, rr = 1.5 + rh;
        if (dx * dx + dy * dy + dz * dz < rr * rr) return { kind: 'target', target: t, nx: 0, ny: 1, nz: 0 };
      } else {
        const dx = x - t.x, dy = y - t.y, dz = z - t.z;
        const cy = Math.cos(t.yaw || 0), sy = Math.sin(t.yaw || 0);
        const lx = cy * dx - sy * dz, lz = sy * dx + cy * dz;
        if (Math.abs(lx) < t.he[0] + rh && Math.abs(dy) < t.he[1] + rh && Math.abs(lz) < t.he[2] + rh) {
          return { kind: 'target', target: t, nx: 0, ny: 1, nz: 0 };
        }
      }
    }

    for (const b of this.world.boxes) {
      const dx = x - b.c[0], dy = y - b.c[1], dz = z - b.c[2];
      const rr = b.br + r;
      if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
      const m = b.m;
      const lx = m[0] * dx + m[3] * dy + m[6] * dz;
      const ly = m[1] * dx + m[4] * dy + m[7] * dz;
      const lz = m[2] * dx + m[5] * dy + m[8] * dz;
      const hx = b.he[0] + r, hy = b.he[1] + r, hz = b.he[2] + r;
      if (Math.abs(lx) > hx || Math.abs(ly) > hy || Math.abs(lz) > hz) continue;
      const ax = Math.abs(lx) / hx, ay = Math.abs(ly) / hy, az = Math.abs(lz) / hz;
      let ex = 0, ey = 0, ez = 0;
      if (ay >= ax && ay >= az) ey = Math.sign(ly) || 1; else if (ax >= az) ex = Math.sign(lx) || 1; else ez = Math.sign(lz) || 1;
      return {
        kind: 'solid',
        nx: m[0] * ex + m[1] * ey + m[2] * ez,
        ny: m[3] * ex + m[4] * ey + m[5] * ez,
        nz: m[6] * ex + m[7] * ey + m[8] * ez,
      };
    }
    for (const k of this.world.rocks) {
      const dx = x - k.x, dy = y - k.y, dz = z - k.z;
      const rr = k.r * 0.85 + r;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < rr * rr) { const d = Math.sqrt(d2) || 1; return { kind: 'solid', nx: dx / d, ny: dy / d, nz: dz / d }; }
    }
    if (!p.def.spiral) for (const t of this.world.trees) {
      if (y > t.top || y < t.y - 1) continue;
      const dx = x - t.x, dz = z - t.z;
      const rr = t.r + 0.6 + r;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr) { const d = Math.sqrt(d2) || 1; return { kind: 'solid', nx: dx / d, ny: 0, nz: dz / d }; }
    }
    return null;
  }

  updateProjectiles(dt) {
    const keep = [];
    for (const p of this.proj) {
      const def = p.def;
      p.t += dt;
      if (def.spiral) {
        if (!this.stepSpiral(p, dt)) keep.push(p);
        continue;
      }
      if (def.mine) {
        if (p.t >= def.life || this.stepMine(p, dt)) this.explode(p.x, p.y + 0.3, p.z, def, p.team, p.owner, null, this.mineMul(p));
        else keep.push(p);
        continue;
      }
      if (p.t >= def.life) {
        this.finishProjectile(p, p.x, p.y, p.z, null, true);
        continue;
      }
      if (def.homing) this.steer(p, dt);
      const sp = Math.hypot(p.vx, p.vy, p.vz);
      const n = Math.max(1, Math.min(14, Math.ceil((sp * dt) / 0.8)));
      const h = dt / n;
      let dead = false;
      for (let i = 0; i < n && !dead; i++) {
        p.vy -= def.grav * h;
        const nx = p.x + p.vx * h, ny = p.y + p.vy * h, nz = p.z + p.vz * h;
        p.dist = (p.dist || 0) + Math.hypot(p.vx, p.vy, p.vz) * h;
        if (p.stopAt && p.dist >= p.stopAt) {     // gravity cannon: open where you aimed
          this.finishProjectile(p, nx, ny, nz, null, true);
          dead = true; break;
        }
        const hit = this.collide(p, nx, ny, nz);
        if (!hit) { p.x = nx; p.y = ny; p.z = nz; continue; }
        if (hit.kind !== 'target' && def.bounce) {
          const vn = p.vx * hit.nx + p.vy * hit.ny + p.vz * hit.nz;
          if (vn < 0) {
            p.vx = (p.vx - 2 * vn * hit.nx) * def.bounce;
            p.vy = (p.vy - 2 * vn * hit.ny) * def.bounce;
            p.vz = (p.vz - 2 * vn * hit.nz) * def.bounce;
            if (Math.abs(vn) > 6) this.emit({ type: 'bounce', x: p.x, y: p.y, z: p.z });
          }
          continue;
        }
        if (hit.kind !== 'target' && def.ricochet && (p.bounces || 0) < def.ricochet) {
          // Shard ricochet: bank shots hit harder.
          const vn = p.vx * hit.nx + p.vy * hit.ny + p.vz * hit.nz;
          p.vx = (p.vx - 2 * vn * hit.nx) * 0.9;
          p.vy = (p.vy - 2 * vn * hit.ny) * 0.9;
          p.vz = (p.vz - 2 * vn * hit.nz) * 0.9;
          p.bounces = (p.bounces || 0) + 1;
          p.mul = (p.mul || 1) * 1.25;
          this.emit({ type: 'spark', x: p.x, y: p.y, z: p.z, color: 'shard', ricochet: true });
          continue;
        }
        if (def.arm && p.t < def.arm && hit.kind !== 'target') { p.x = nx; p.y = ny; p.z = nz; continue; }
        const bx = p.x + (hit.nx || 0) * 0.3, by = p.y + (hit.ny || 0) * 0.3, bz = p.z + (hit.nz || 0) * 0.3;
        this.finishProjectile(p, bx, by, bz, hit, false);
        dead = true;
      }
      if (!dead) keep.push(p);
    }
    this.proj = keep;
  }

  finishProjectile(p, x, y, z, hit, expired) {
    const def = p.def;
    if (def.beacon) {
      const s = { x, y: Math.max(y - 0.3, this.terrain.height(x, z)), z, t: 0, warn: STRIKE_WARN, r: OVERCAST_STRIKE.splash, team: p.team, owner: p.owner, called: true };
      this.strikes.push(s);
      this.emit({ type: 'strikeWarn', strike: s, x: s.x, y: s.y, z: s.z, called: true, team: p.team });
      return;
    }
    if (def.patch) {
      if (hit && hit.kind === 'target') {
        this.explode(x, y, z, def, p.team, p.owner, hit.target);
        if (hit.target.p && hit.target.p.slick !== undefined) hit.target.p.slick = 0.8;
        y = this.terrain.height(x, z);
      }
      if (hit) this.addPatch(x, Math.max(y - 0.25, this.terrain.height(x, z)), z, def, p.team, p.owner);
      return;
    }
    if (def.flare) {
      if (hit && hit.kind === 'target') {
        this.explode(x, y, z, def, p.team, p.owner, hit.target);
      }
      this.addFire(x, Math.max(y - 0.2, this.terrain.height(x, z)), z, def, p.team, p.owner);
      return;
    }
    if (def.tether && hit && hit.kind === 'target') {
      this.hitAny(hit.target, def.dmg * (p.mul || 1), p.owner, def, x, y, z, true, hit.part);
      if (this.alive(hit.target)) this.tether(p, hit.target, x, y, z);
      return;
    }
    if (def.well) { this.makeWell(x, y + (expired ? 0 : 0.5), z, def, p.team, p.owner); return; }
    if (def.cloud) {
      if (hit && hit.kind === 'target') this.explode(x, y, z, def, p.team, p.owner, hit.target, p.mul || 1);
      this.makeCloud(x, y, z, def, p.team, p.owner);
      return;
    }
    if (expired) {
      if (def.explodeOnExpire) this.explode(x, y, z, def, p.team, p.owner, null, p.mul || 1);
      return;
    }
    if (def.splash > 0 || (hit && hit.kind === 'target')) this.explode(x, y, z, def, p.team, p.owner, hit ? hit.target || null : null, p.mul || 1);
    else this.emit({ type: 'spark', x, y, z });
  }
}

Object.assign(Combat.prototype, Arsenal, Units, Bosses);
