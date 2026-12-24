// Sets up and runs a match: your squad, the other side, spawning, respawning,
// reinforcements and the mission script. Pure JS (runs headless for testing).

import { Player } from './physics.js';
import { Loadout, CLASSES } from './loadout.js';
import { BotBrain, BOT_NAMES } from './bots.js';
import { RushMode } from './rush.js';
import { makeMode, throwCargo } from './stages.js';
import { Director } from './director.js';
import { applyMutators } from './modes.js';

export const TROOP_CAP = 12;

// The people you fight beside. Kits grow as the story hands out gear.
export const SQUAD = {
  Wren: { cls: 'scout', weapons: ['shard', 'xbow', 'line'], pack: 'energy', accent: 0xf2c14e },
  Bram: { cls: 'heavy', weapons: ['drum', 'thunder', 'shard'], pack: 'repair', accent: 0xff9a3c },
  Moth: { cls: 'engineer', weapons: ['xbow', 'runaway', 'shard'], pack: 'energy', accent: 0x7ee07a },
  Tarn: { cls: 'assault', weapons: ['xbow', 'shard', 'glaive'], pack: 'energy', accent: 0xb8c4ff },
  Sela: { cls: 'engineer', weapons: ['chord'], pack: 'energy', accent: 0xd7b8ff },
};

// What the other side carries, by how far the war has gone (tier 0 to 4).
const FOE_KITS = [
  [
    { cls: 'assault', weapons: ['xbow', 'shard'], pack: 'energy' }, { cls: 'scout', weapons: ['shard', 'xbow'], pack: 'energy' },
    { cls: 'engineer', weapons: ['xbow', 'shard'], pack: 'energy' }, { cls: 'assault', weapons: ['shard', 'glaive'], pack: 'energy' },
  ],
  [
    { cls: 'engineer', weapons: ['xbow', 'shard', 'glaive'], pack: 'energy' }, { cls: 'assault', weapons: ['xbow', 'shard', 'thunder'], pack: 'energy' },
    { cls: 'heavy', weapons: ['shard', 'drum', 'glaive'], pack: 'repair' }, { cls: 'scout', weapons: ['xbow', 'shard', 'glaive'], pack: 'energy' },
  ],
  [
    { cls: 'scout', weapons: ['lance', 'shard', 'xbow'], pack: 'boost' }, { cls: 'assault', weapons: ['bolt', 'xbow', 'shard'], pack: 'energy' },
    { cls: 'heavy', weapons: ['drum', 'thunder', 'shard'], pack: 'repair' }, { cls: 'engineer', weapons: ['xbow', 'glaive', 'shard'], pack: 'energy' },
  ],
  [
    { cls: 'assault', weapons: ['flare', 'shard', 'bolt'], pack: 'energy' }, { cls: 'scout', weapons: ['lance', 'line', 'shard'], pack: 'boost' },
    { cls: 'heavy', weapons: ['drum', 'grav', 'shard'], pack: 'repair' }, { cls: 'lamplighter', weapons: ['swarm', 'shard'], pack: 'energy' },
  ],
  [
    { cls: 'falconer', weapons: ['chord', 'xbow', 'shard'], pack: 'decoy' }, { cls: 'assault', weapons: ['chord', 'flare', 'drum'], pack: 'energy' },
    { cls: 'heavy', weapons: ['swarm', 'drum', 'thunder'], pack: 'repair' }, { cls: 'scout', weapons: ['lance', 'line', 'shard'], pack: 'boost' },
  ],
];
const SQUAD_KITS = [
  { cls: 'scout', weapons: ['xbow', 'shard', 'glaive'], pack: 'energy' }, { cls: 'heavy', weapons: ['xbow', 'shard', 'thunder'], pack: 'repair' },
  { cls: 'engineer', weapons: ['xbow', 'glaive', 'shard'], pack: 'energy' }, { cls: 'assault', weapons: ['xbow', 'shard', 'lance'], pack: 'energy' },
];
const ELITE_KIT = { cls: 'scout', weapons: ['bolt', 'xbow', 'shard'], pack: 'energy' };

// Wardens with a job. Used by mission scripts through deploy({ role }).
export const ROLES = {
  longsight: { role: 'sniper', kit: { cls: 'scout', weapons: ['shard'], pack: 'energy' }, name: 'Longsight', hpMul: 0.8, sight: 1.8 },
  bulwark: { role: 'bulwark', kit: { cls: 'heavy', weapons: ['drum', 'shard'], pack: 'repair' }, name: 'Bulwark', frontShield: true, hpMul: 1.1 },
  reaver: { role: 'reaver', kit: { cls: 'scout', weapons: ['lance', 'drum'], pack: 'boost' }, name: 'Reaver', slams: true },
};

export class RushMatch {
  constructor(world, terrain, combat, mission, humanActor, opts = {}) {
    this.world = world;
    this.terrain = terrain;
    this.c = combat;
    this.mission = mission;
    this.human = humanActor;
    this.bots = [];
    this.remotes = [];
    this.nameN = Math.floor(Math.random() * BOT_NAMES.length);
    const humanTeam = humanActor ? humanActor.team : 'blue';
    this.humanTeam = humanTeam;
    this.enemyTeam = humanTeam === 'blue' ? 'red' : 'blue';
    combat.emberTeam = humanTeam;
    this.mode = mission.stages ? makeMode(world, combat, mission, this) : new RushMode(world, combat, mission);
    this.tier = mission.tier ?? 1;

    // Your squad: named people in the story, whoever turns up otherwise.
    const squad = mission.squad || [];
    for (let i = 0; i < Math.max(mission.allies || 0, squad.length); i++) {
      const n = squad[i];
      const s = this.mode.spawnFor(humanTeam);
      const out = mission.allyDmg ?? 0.8;      // your squad helps; you are the one who finishes things
      if (n) this.addBot({ team: humanTeam, skill: mission.allySkill, name: n, kit: { ...SQUAD[n], ...(mission.squadKits && mission.squadKits[n]) }, named: n, accent: SQUAD[n].accent, dmgOut: out, at: s });
      else this.addBot({ team: humanTeam, skill: mission.allySkill, kit: SQUAD_KITS[i % 4], dmgOut: out, at: s });
    }
    for (let i = 0; i < (mission.enemies || 0); i++) {
      const elite = mission.enemySkill >= 0.8 && i % 3 === 0;
      const set = FOE_KITS[Math.min(FOE_KITS.length - 1, this.tier)];
      const a = this.addBot({ team: this.enemyTeam, skill: mission.enemySkill * (0.85 + Math.random() * 0.3), kit: elite && this.tier < 2 ? ELITE_KIT : set[i % set.length], at: this.mode.spawnFor(this.enemyTeam) });
      a.elite = elite;
    }
    if (humanActor) {
      const s = this.mode.spawnFor(humanTeam);
      combat.respawnActor(humanActor, s, s.yaw);
    }
    this.director = opts.noScript ? null : new Director(this, opts);
    this.mutate = mission.muts && mission.muts.length ? applyMutators(this, mission.muts) : null;
  }

  freshName() { return BOT_NAMES[this.nameN++ % BOT_NAMES.length]; }

  // Create a bot (or friend-to-be). spec: { team, skill, kit, name, at, role..., hpMul, ... }
  addBot(spec) {
    const { team, skill = 0.6, kit = SQUAD_KITS[0], at } = spec;
    const a = this.c.addActor({ team, p: new Player(), lo: new Loadout(kit), name: spec.name || this.freshName(), bot: {} });
    this.dress(a, spec);
    a.bot = new BotBrain(a, this.c, this.terrain, skill);
    if (at) this.c.respawnActor(a, at, at.yaw || 0); else { a.dead = true; a.waiting = true; }
    this.bots.push(a);
    return a;
  }
  // Give an actor its role, toughness and look.
  dress(a, spec) {
    a.role = spec.role || null; a.named = spec.named || null; a.accent = spec.accent || null;
    a.hpMul = spec.hpMul || 1; a.frontShield = !!spec.frontShield; a.slams = !!spec.slams; a.sight = spec.sight || 1;
    a.boss = !!spec.boss; a.oneLife = !!spec.oneLife; a.goal = spec.goal || null; a.siege = spec.siege || null; a.calm = false; a.truce = false; a.focus = null; a.invuln = !!spec.invuln;
    a.dmgIn = spec.dmgIn ?? 1; a.dmgOut = spec.dmgOut ?? 1; a.floor = spec.floor || 0; a.onFloor = spec.onFloor || null;
    a.fromBench = false;
  }

  // Reinforcements: reuse someone who is out of the fight, or add a trooper if
  // there is room. Returns the actor, or null if the field is full.
  deploy(team, spec = {}) {
    const R = spec.kind ? ROLES[spec.kind] : null;
    const set = FOE_KITS[Math.min(FOE_KITS.length - 1, spec.tier ?? this.tier)];
    const full = { ...(R || {}), ...spec, team, kit: spec.kit || (R ? R.kit : set[Math.floor(Math.random() * set.length)]), name: spec.name || (R ? R.name : null) };
    const skill = (spec.skill ?? this.mission.enemySkill ?? 0.6) * (0.9 + Math.random() * 0.2);
    let a = this.bots.find((b) => b.team === team && b.dead && b.fromBench !== false && b.oneLife && b.waiting);
    if (!a && this.c.actors.length >= TROOP_CAP) a = this.bots.find((b) => b.team === team && b.dead && b.oneLife && b.waiting) || null;
    if (!a) {
      if (this.c.actors.length >= TROOP_CAP) return null;
      return this.addBot({ oneLife: true, ...full, skill, name: full.name || this.freshName() });
    }
    a.lo.set(full.kit.weapons, full.kit.pack, full.kit.cls);
    a.name = full.name || this.freshName();
    this.dress(a, { oneLife: true, ...full });
    a.bot = new BotBrain(a, this.c, this.terrain, skill);
    this.c.respawnActor(a, full.at, full.at.yaw || 0);
    return a;
  }

  aliveOf(team) { let n = 0; for (const a of this.c.actors) if (a.team === team && !a.dead) n++; return n; }
  who(name) { return this.c.actors.find((a) => a.named === name) || null; }

  // Someone changes sides mid-match.
  turn(a, team) {
    a.team = team;
    a.focus = null; a.goal = null; a.siege = null; a.calm = false; a.oneLife = false;
    if (a.bot) { a.bot.target = null; a.bot.seenT = 0; }
    for (const t of this.c.turrets) if (t.owner === a) t.team = team;
    this.c.emit({ type: 'turned', actor: a, team, x: a.p.pos.x, y: a.p.pos.y + 1, z: a.p.pos.z });
  }

  // Call after the human's physics. Returns { combat: [...], mode: [...] }.
  update(dt) {
    if (this.mutate) this.mutate();
    for (const a of this.bots) {
      if (a.dead) continue;
      const inp = a.bot.update(dt, a.goal || this.mode.goalFor(a));
      if (inp) a.p.update(dt, inp, this.world, this.terrain);
    }
    // Friends' troopers: glide along their last reported velocity between updates.
    for (const a of this.remotes) {
      if (a.dead) continue;
      const p = a.p;
      p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
      if (!p.grounded) p.pos.y += p.vel.y * dt;
      const g = this.terrain.height(p.pos.x, p.pos.z);
      if (p.pos.y < g) p.pos.y = g;
      p.jetBlock -= dt; p.slick -= dt; p.ice -= dt;
    }
    if (this.director && this.human && this.human.p.events.gate) this.director.fire('gate', { gate: this.human.p.events.gate });
    const cev = this.c.update(dt);
    for (const e of cev) {
      this.mode.onEvent(e);
      // Wardens holding ground take longer to come back than Wardens attacking it.
      if (e.type === 'actorDeath' && e.actor.team === this.enemyTeam && e.actor.bot) e.actor.deadT = this.mission.foeRespawn ?? (this.mission.role === 'defend' ? 5 : 10);
    }
    if (this.director) for (const e of cev) this.director.onEvent(e);
    // Nobody else has to stop for ammunition.
    this.restock = (this.restock || 0) - dt;
    if (this.restock <= 0) {
      this.restock = 8;
      for (const a of this.bots) if (!a.dead && a.lo.weapons.some((id) => { const w = a.lo.def(id); return !w.energyCost && (a.lo.ammo[id] || 0) < 2; })) a.lo.refill();
    }
    // Respawn bots (attackers need tickets).
    for (const a of this.bots) {
      if (a.dead && a.waiting && !a.oneLife && !a.gone && this.mode.canRespawn(a)) {
        const s = this.mode.spawnFor(a.team, a);
        this.c.respawnActor(a, s, s.yaw);
      }
    }
    // Remote humans redeploy on their own after the death timer, like bots.
    for (const a of this.remotes) {
      if (a.dead && a.waiting && this.mode.canRespawn(a)) this.placeRemote(a);
    }
    const mev = this.mode.update(dt);
    if (mev.some((e) => e.type === 'sector')) this.regroup();
    if (this.director) {
      for (const e of mev) this.director.onEvent(e);
      this.director.update(dt);
      mev.push(...this.director.take());
    }
    return { combat: cev, mode: mev };
  }

  // The line moved: defenders who were left behind turn up at the new one.
  regroup() {
    const M = this.mode, live = M.live;
    if (!live.length) return;
    for (const a of this.bots) {
      if (a.team !== M.defTeam || a.oneLife || a.gone) continue;
      if (!a.dead && live.some((o) => Math.hypot(o.x - a.p.pos.x, o.z - a.p.pos.z) < 230)) continue;
      const s = M.spawnFor(a.team, a);
      this.c.respawnActor(a, s, s.yaw);
    }
  }

  placeRemote(a) {
    const s = this.mode.spawnFor(a.team, a);
    this.c.respawnActor(a, s, s.yaw);
    a.netV0 = { x: 0, y: 0, z: 0 }; a.pendV = { x: 0, y: 0, z: 0 }; a.pendE = 0; a.netE0 = a.p.energy;
    this.c.emitTo(a, { type: 'respawned', x: s.x, y: s.y, z: s.z, yaw: s.yaw });
  }

  // ------------------------------------------------------------ multiplayer (host side)
  // A friend joins: they take over a bot on their team so the fight stays the same size.
  // If that team has no bot left, they get a fresh trooper (up to 12 in all).
  addRemote(peer, name, team, kit) {
    let a = this.bots.find((b) => b.team === team && !b.elite && !b.named && !b.role && !b.boss) || this.bots.find((b) => b.team === team && !b.boss && !b.role);
    if (a) {
      this.bots.splice(this.bots.indexOf(a), 1);
      a.bot = null;
      if (a.named) { a.wasNamed = a.named; a.wasAccent = a.accent; a.named = null; a.accent = null; }
    } else {
      if (this.c.actors.length >= TROOP_CAP) return null;
      a = this.c.addActor({ team, p: new Player(), lo: new Loadout(kit), name });
    }
    a.remote = peer;
    a.name = name;
    a.oneLife = false; a.goal = null; a.siege = null; a.calm = false; a.gone = false;
    a.lo.set(kit.weapons, kit.pack, kit.cls, kit.mods || {});
    a.lo.applyTo(a.p, a.boon);
    a.maxHealth = CLASSES[a.lo.cls].hp;
    this.remotes.push(a);
    this.placeRemote(a);
    return a;
  }

  // They left: a bot takes their trooper back.
  removeRemote(peer) {
    const a = this.remotes.find((r) => r.remote === peer);
    if (!a) return null;
    this.remotes.splice(this.remotes.indexOf(a), 1);
    a.remote = null;
    if (a.wasNamed) { a.named = a.wasNamed; a.name = a.wasNamed; a.accent = a.wasAccent; a.wasNamed = null; } else a.name = this.freshName();
    a.p.noToys = true;
    a.bot = new BotBrain(a, this.c, this.terrain, 0.6);
    this.bots.push(a);
    return a;
  }

  throwCargo(a, d) { return throwCargo(this.c, a, d); }
  humanCanRespawn() { return this.human && this.mode.canRespawn(this.human); }
  respawnHuman() {
    const s = this.mode.spawnFor(this.human.team, this.human);
    this.c.respawnActor(this.human, s, s.yaw);
    return s;
  }
}
