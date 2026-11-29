// Sets up and runs a Rush mission: teams of bots + the human, spawning,
// respawning and ticket rules. Pure JS (runs headless for testing).

import { Player } from './physics.js';
import { Loadout } from './loadout.js';
import { BotBrain, BOT_NAMES } from './bots.js';
import { RushMode } from './rush.js';

const ATT_KITS = [
  { weapons: ['disc', 'chain', 'grenade'], pack: 'energy' },
  { weapons: ['disc', 'chain', 'mortar'], pack: 'energy' },
  { weapons: ['disc', 'grenade', 'chain'], pack: 'shield' },
];
const DEF_KITS = [
  { weapons: ['disc', 'chain', 'grenade'], pack: 'energy' },
  { weapons: ['disc', 'chain', 'grenade'], pack: 'shield' },
  { weapons: ['chain', 'disc', 'grenade'], pack: 'repair' },
];
const ELITE_KIT = { weapons: ['bolt', 'disc', 'chain'], pack: 'energy' };

export class RushMatch {
  constructor(world, terrain, combat, mission, humanActor) {
    this.world = world;
    this.terrain = terrain;
    this.c = combat;
    this.mode = new RushMode(world, combat, mission);
    this.human = humanActor;
    this.bots = [];
    const humanTeam = humanActor ? humanActor.team : 'blue';
    const enemyTeam = humanTeam === 'blue' ? 'red' : 'blue';
    let n = 0;
    const add = (team, skill, i) => {
      const attacking = team === this.mode.attTeam;
      let kit = (attacking ? ATT_KITS : DEF_KITS)[i % 3];
      if (skill >= 0.8 && i % 3 === 0) kit = ELITE_KIT;
      const a = combat.addActor({ team, p: new Player(), lo: new Loadout(kit), name: BOT_NAMES[n++ % BOT_NAMES.length] });
      a.bot = new BotBrain(a, combat, terrain, skill * (0.85 + Math.random() * 0.3));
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
    const cev = this.c.update(dt);
    for (const e of cev) this.mode.onEvent(e);
    // Respawn bots (attackers need tickets).
    for (const a of this.bots) {
      if (a.dead && a.waiting && this.mode.canRespawn(a)) {
        const s = this.mode.spawnFor(a.team);
        this.c.respawnActor(a, s, s.yaw);
      }
    }
    const mev = this.mode.update(dt);
    return { combat: cev, mode: mev };
  }

  humanCanRespawn() { return this.human && this.mode.canRespawn(this.human); }
  respawnHuman() {
    const s = this.mode.spawnFor(this.human.team);
    this.c.respawnActor(this.human, s, s.yaw);
    return s;
  }
}
