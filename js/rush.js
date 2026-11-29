// Rush: attackers arm objectives sector by sector; defenders hold them off
// until the attackers run out of tickets. (Bad Company 2 meets Tribes.)

export const MISSIONS = [
  {
    id: 1, name: 'Ridgefall', role: 'attack', weather: 'overcast', tickets: 70, allies: 3, enemies: 4, enemySkill: 0.45, allySkill: 0.65,
    brief: 'The Dead Overcast has settled over Spine Valley and the enemy Spire looms at its north end. Ski off the HQ hill and push north. Arm both uplinks in each sector and hold them until they blow. Watch for red rings: the strikes from the cloud hit both sides.',
  },
  {
    id: 2, name: 'Hold the Spine', role: 'defend', weather: 'snow', tickets: 36, allies: 4, enemies: 6, enemySkill: 0.5, allySkill: 0.65,
    brief: 'They\'re coming down the valley under the cloud. Stay near your uplinks and disarm any charge they plant. Every attacker you drop costs them a ticket. Burn their tickets to zero, and stay out of the red rings.',
  },
  {
    id: 3, name: 'Anchor Break', role: 'attack', weather: 'overcast', tickets: 50, allies: 3, enemies: 7, enemySkill: 0.85, allySkill: 0.75,
    brief: 'The fortress reactor anchors the Spire\'s beachhead. Elite defenders, fewer tickets. Use the lightning rifle off your jets, gravity wells to drag them off the uplinks, and mortar the anchor until it breaks.',
  },
];

const ARM_TIME = 2.5;
const DISARM_TIME = 3;
const FUSE = 18;
const SECTOR_BONUS = 25;
const KEY = 'ridgerunner.campaign'; // old project name kept so saves carry over

export function loadProgress() {
  try { return Object.assign({ unlocked: 1, results: {} }, JSON.parse(localStorage.getItem(KEY))); } catch { return { unlocked: 1, results: {} }; }
}
export function saveProgress(pr) {
  try { localStorage.setItem(KEY, JSON.stringify(pr)); } catch { /* ignore */ }
}

export class RushMode {
  constructor(world, combat, mission) {
    this.world = world;
    this.c = combat;
    this.m = mission;
    this.attTeam = world.attTeam;
    this.defTeam = world.defTeam;
    this.sector = 0;
    this.tickets = mission.tickets;
    this.maxTickets = mission.tickets;
    this.state = 'play';  // play | won | lost (from the attackers' view: winner field)
    this.winner = null;
    this.time = 0;
    this.objs = combat.objectives;
    for (const o of this.objs) { o.armT = 0; o.armed = false; o.det = 0; o.disarmT = 0; o.done = false; }
    this.wander = new Map();
    this.activate();
  }

  get sectors() { return this.world.sectors; }
  get active() { return this.objs.filter((o) => o.sector === this.sector); }
  get live() { return this.active.filter((o) => !o.done); }

  activate() {
    for (const o of this.objs) o.enabled = o.sector === this.sector && !o.done;
  }

  spawnFor(team) {
    const s = this.sectors[Math.min(this.sector, this.sectors.length - 1)];
    const base = team === this.attTeam ? s.att : s.def;
    const a = Math.random() * Math.PI * 2, r = Math.random() * 4;
    return { x: base.x + Math.cos(a) * r, y: base.y + 0.3, z: base.z + Math.sin(a) * r, yaw: base.yaw };
  }

  canRespawn(actor) {
    if (this.state !== 'play') return false;
    return actor.team !== this.attTeam || this.tickets > 0;
  }

  // Where should a bot go? (wrapped so nobody gets trapped inside a bunker)
  goalFor(actor) {
    const g = this.rawGoal(actor);
    if (!g) return g;
    const p = actor.p.pos;
    for (const o of this.objs) {
      if (o.type !== 'bunker') continue;
      const dx = p.x - o.x, dz = p.z - o.z;
      if (dx * dx + dz * dz > 400) continue;
      const c = Math.cos(o.yaw), sn = Math.sin(o.yaw);
      const lx = dx * c - dz * sn, lz = dx * sn + dz * c - 8;
      const inside = Math.abs(lx) < 13 && lz > -14 && lz < 1 && p.y < o.armPoint.y + 6;
      if (!inside) continue;
      if (Math.hypot(g.x - o.armPoint.x, g.z - o.armPoint.z) < 6) return g; // it's our objective
      const side = lx >= 0 ? 1 : -1;
      return { x: o.x + side * 8 * c + (12 + 8) * sn, y: o.armPoint.y, z: o.z - side * 8 * sn + (12 + 8) * c, radius: 3, hold: false };
    }
    return g;
  }

  rawGoal(actor) {
    const live = this.live;
    if (!live.length) return null;
    const armed = live.filter((o) => o.armed);
    const pick = (list) => list[actor.id % list.length];
    if (actor.team === this.attTeam) {
      if (armed.length && actor.id % 2 === 0) {
        const o = pick(armed);
        return this.wanderAround(actor, o.armPoint, 16, 7);
      }
      const unarmed = live.filter((o) => !o.armed);
      const o = pick(unarmed.length ? unarmed : live);
      return this.routeTo(actor, o, 2.2, true);
    }
    if (armed.length) return this.routeTo(actor, pick(armed), 2.2, true);
    // Threatened objective? Collapse onto it to contest the arm.
    for (const o of live) {
      for (const a of this.c.actors) {
        if (a.dead || a.team !== this.attTeam) continue;
        if (Math.hypot(a.p.pos.x - o.armPoint.x, a.p.pos.z - o.armPoint.z) < 45) {
          return this.routeTo(actor, o, 5, false);
        }
      }
    }
    return this.wanderAround(actor, pick(live).armPoint, 14, 10);
  }

  // Route around bunker walls: come in through the open front, never via the roof.
  routeTo(actor, o, radius, hold) {
    const direct = { x: o.armPoint.x, y: o.armPoint.y, z: o.armPoint.z, radius, hold };
    if (o.type !== 'bunker') return direct;
    const p = actor.p.pos;
    const dx = p.x - o.x, dz = p.z - o.z;
    if (Math.hypot(dx, dz) > 70) return direct;
    const c = Math.cos(o.yaw), sn = Math.sin(o.yaw);
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c - 8; // relative to bunker centre
    const toWorld = (x, z) => ({ x: o.x + x * c + (z + 8) * sn, z: o.z - x * sn + (z + 8) * c }); // z is bunker-centre relative
    const side = lx >= 0 ? 1 : -1;
    let w = null;
    if (p.y > o.armPoint.y + 4 && Math.abs(lx) < 15 && lz < 2 && lz > -16) w = toWorld(side * 9, 14);   // on the roof: hop off the front
    else if (lz < -15) w = toWorld(side * 22, -2);                                                 // behind: go round the side
    else if (lz < 4 && Math.abs(lx) > 12.5) w = toWorld(side * 9, 9);                              // beside: swing to the doorway
    if (!w) return direct;
    return { x: w.x, y: o.armPoint.y, z: w.z, radius: 3, hold: false };
  }

  wanderAround(actor, p, r, period) {
    let w = this.wander.get(actor);
    if (!w || w.t <= this.time || w.base !== p) {
      const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * r;
      w = { base: p, t: this.time + period * (0.6 + Math.random() * 0.8), x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d };
      this.wander.set(actor, w);
    }
    return { x: w.x, y: p.y, z: w.z, radius: 4, hold: false };
  }

  near(a, o, r = 4.2, h = 3.5) {
    const p = a.p.pos;
    return Math.hypot(p.x - o.armPoint.x, p.z - o.armPoint.z) < r && Math.abs(p.y - o.armPoint.y) < h;
  }

  onEvent(e) {
    if (this.state !== 'play') return;
    if (e.type === 'actorDeath' && e.actor.team === this.attTeam) {
      this.tickets = Math.max(0, this.tickets - 1);
    }
  }

  // Returns mode events: armed, disarmed, objDestroyed, sector, end, armProgress (human)
  update(dt) {
    const ev = [];
    if (this.state !== 'play') return ev;
    this.time += dt;
    const human = this.c.human;
    let humanProgress = null;

    for (const o of this.live) {
      // Shot down (reactor / heavy damage).
      if (!o.alive) { this.destroy(o, ev, 'shot'); continue; }
      let att = 0, def = 0, defOn = 0;
      for (const a of this.c.actors) {
        if (a.dead) continue;
        if (a.team === this.attTeam) { if (this.near(a, o)) att++; }
        else if (this.near(a, o, 6, 5)) { def++; if (this.near(a, o)) defOn++; }
      }
      const humanHere = human && !human.dead && this.near(human, o);
      if (!o.armed) {
        if (att > 0 && def === 0) {
          o.armT += dt;
          if (o.armT >= ARM_TIME) {
            o.armed = true; o.det = FUSE; o.armT = 0; o.disarmT = 0;
            ev.push({ type: 'armed', obj: o });
          }
        } else o.armT = Math.max(0, o.armT - dt * 0.5);
        if (humanHere && human.team === this.attTeam) humanProgress = { obj: o, kind: 'ARMING', frac: o.armT / ARM_TIME, contested: def > 0 };
      } else {
        o.det -= dt;
        if (defOn > 0 && att === 0) {
          o.disarmT += dt;
          if (o.disarmT >= DISARM_TIME) {
            o.armed = false; o.disarmT = 0; o.armT = 0;
            ev.push({ type: 'disarmed', obj: o });
          }
        } else o.disarmT = Math.max(0, o.disarmT - dt * 0.5);
        if (humanHere && human.team === this.defTeam) humanProgress = { obj: o, kind: 'DISARMING', frac: o.disarmT / DISARM_TIME, contested: att > 0 };
        if (o.armed && o.det <= 0) this.destroy(o, ev, 'charge');
      }
    }
    if (humanProgress) ev.push({ type: 'progress', ...humanProgress });

    // Sector cleared?
    if (this.active.length && this.active.every((o) => o.done)) {
      for (const t of this.c.turrets) if (t.sector === this.sector) { t.alive = false; t.respawn = Infinity; t.enabled = false; }
      this.sector++;
      if (this.sector >= this.sectors.length) {
        this.finish(this.attTeam, ev);
      } else {
        this.tickets = Math.min(this.maxTickets + 20, this.tickets + SECTOR_BONUS);
        this.activate();
        ev.push({ type: 'sector', sector: this.sector });
      }
    }

    // Out of tickets with nothing armed = defenders win.
    if (this.state === 'play' && this.tickets <= 0 && !this.live.some((o) => o.armed)) {
      this.finish(this.defTeam, ev);
    }
    return ev;
  }

  destroy(o, ev, how) {
    o.done = true; o.armed = false; o.enabled = false;
    if (o.alive) { o.alive = false; o.hp = 0; }
    ev.push({ type: 'objDestroyed', obj: o, how });
  }

  finish(winner, ev) {
    this.state = 'over';
    this.winner = winner;
    ev.push({ type: 'end', winner });
  }

  // Where should the human's waypoint point?
  humanObjective() {
    const h = this.c.human;
    const live = this.live;
    if (!live.length) return null;
    const armed = live.filter((o) => o.armed);
    const list = armed.length ? armed : live;
    let best = list[0], bd = Infinity;
    for (const o of list) {
      const d = Math.hypot(o.x - h.p.pos.x, o.z - h.p.pos.z);
      if (d < bd) { bd = d; best = o; }
    }
    const attacking = h.team === this.attTeam;
    const verb = best.armed ? (attacking ? 'PROTECT' : 'DISARM') : (attacking ? 'ARM' : 'DEFEND');
    return { obj: best, verb };
  }
}
