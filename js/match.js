// Sets up and runs a Rush mission: teams of bots + the human, spawning,
// respawning and ticket rules. Pure JS (runs headless for testing).

import { Player } from './physics.js';
import { Loadout, CLASSES } from './loadout.js';
import { BotBrain, BOT_NAMES } from './bots.js';
import { RushMode } from './rush.js';

const ATT_KITS = [
  { cls: 'scout', weapons: ['xbow', 'shard', 'glaive'], pack: 'energy' },
  { cls: 'heavy', weapons: ['xbow', 'shard', 'thunder'], pack: 'repair' },
  { cls: 'engineer', weapons: ['xbow', 'glaive', 'shard'], pack: 'energy' },
  { cls: 'assault', weapons: ['xbow', 'shard', 'glaive'], pack: 'energy' },
];
const DEF_KITS = [
  { cls: 'engineer', weapons: ['xbow', 'shard', 'glaive'], pack: 'energy' },
  { cls: 'assault', weapons: ['xbow', 'shard', 'thunder'], pack: 'energy' },
  { cls: 'heavy', weapons: ['shard', 'xbow', 'glaive'], pack: 'repair' },
  { cls: 'scout', weapons: ['xbow', 'shard', 'glaive'], pack: 'energy' },
];
const ELITE_KIT = { cls: 'scout', weapons: ['bolt', 'xbow', 'shard'], pack: 'energy' };

export class RushMatch {
  constructor(world, terrain, combat, mission, humanActor) {
    this.world = world;
    this.terrain = terrain;
    this.c = combat;
    this.mode = new RushMode(world, combat, mission);
    this.human = humanActor;
    this.bots = [];
    this.remotes = [];
    const humanTeam = humanActor ? humanActor.team : 'blue';
    const enemyTeam = humanTeam === 'blue' ? 'red' : 'blue';
    let n = 0;
    const add = (team, skill, i) => {
      const attacking = team === this.mode.attTeam;
      let kit = (attacking ? ATT_KITS : DEF_KITS)[i % 4];
      const elite = skill >= 0.8 && i % 3 === 0;
      if (elite) kit = ELITE_KIT;
      const a = combat.addActor({ team, p: new Player(), lo: new Loadout(kit), name: BOT_NAMES[n++ % BOT_NAMES.length] });
      a.bot = new BotBrain(a, combat, terrain, skill * (0.85 + Math.random() * 0.3));
      a.elite = elite;
      const s = this.mode.spawnFor(team);
      combat.respawnActor(a, s, s.yaw);
      this.bots.push(a);
    };
    for (let i = 0; i < mission.allies; i++) add(humanTeam, mission.allySkill, i);
    for (let i = 0; i < mission.enemies; i++) add(enemyTeam, mission.enemySkill, i);
    if (humanActor) {
      const s = this.mode.spawnFor(humanTeam);
      combat.respawnActor(humanActor, s, s.yaw);
    }
  }

  // Call after the human's physics. Returns { combat: [...], mode: [...] }.
  update(dt) {
    for (const a of this.bots) {
      if (a.dead) continue;
      const inp = a.bot.update(dt, this.mode.goalFor(a));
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
    }
    const cev = this.c.update(dt);
    for (const e of cev) this.mode.onEvent(e);
    // Respawn bots (attackers need tickets).
    for (const a of this.bots) {
      if (a.dead && a.waiting && this.mode.canRespawn(a)) {
        const s = this.mode.spawnFor(a.team);
        this.c.respawnActor(a, s, s.yaw);
      }
    }
    // Remote humans redeploy on their own after the death timer, like bots.
    for (const a of this.remotes) {
      if (a.dead && a.waiting && this.mode.canRespawn(a)) {
        const s = this.mode.spawnFor(a.team);
        this.c.respawnActor(a, s, s.yaw);
        a.netV0 = { x: 0, y: 0, z: 0 }; a.pendV = { x: 0, y: 0, z: 0 }; a.pendE = 0; a.netE0 = a.p.energy;
        this.c.emitTo(a, { type: 'respawned', x: s.x, y: s.y, z: s.z, yaw: s.yaw });
      }
    }
    const mev = this.mode.update(dt);
    return { combat: cev, mode: mev };
  }

  // ------------------------------------------------------------ multiplayer (host side)
  // A friend joins: they take over a bot on their team so the fight stays the same size.
  // If that team has no bot left, they get a fresh trooper (up to 12 in all).
  addRemote(peer, name, team, kit) {
    let a = this.bots.find((b) => b.team === team && !b.elite);
    if (a) {
      this.bots.splice(this.bots.indexOf(a), 1);
      a.bot = null;
    } else {
      if (this.c.actors.length >= 12) return null;
      a = this.c.addActor({ team, p: new Player(), lo: new Loadout(kit), name });
      const s = this.mode.spawnFor(team);
      this.c.respawnActor(a, s, s.yaw);
    }
    a.remote = peer;
    a.name = name;
    a.lo.set(kit.weapons, kit.pack, kit.cls);
    a.lo.applyTo(a.p);
    a.maxHealth = CLASSES[a.lo.cls].hp;
    // Respawn them fresh at their spawn.
    const s = this.mode.spawnFor(team);
    this.c.respawnActor(a, s, s.yaw);
    a.netV0 = { x: 0, y: 0, z: 0 }; a.pendV = { x: 0, y: 0, z: 0 }; a.pendE = 0; a.netE0 = a.p.energy;
    this.remotes.push(a);
    this.c.emitTo(a, { type: 'respawned', x: s.x, y: s.y, z: s.z, yaw: s.yaw });
    return a;
  }

  // They left: a bot takes their trooper back.
  removeRemote(peer) {
    const a = this.remotes.find((r) => r.remote === peer);
    if (!a) return null;
    this.remotes.splice(this.remotes.indexOf(a), 1);
    a.remote = null;
    a.name = BOT_NAMES[(a.id + 3) % BOT_NAMES.length];
    a.bot = new BotBrain(a, this.c, this.terrain, 0.6);
    this.bots.push(a);
    return a;
  }

  humanCanRespawn() { return this.human && this.mode.canRespawn(this.human); }
  respawnHuman() {
    const s = this.mode.spawnFor(this.human.team);
    this.c.respawnActor(this.human, s, s.yaw);
    return s;
  }
}
