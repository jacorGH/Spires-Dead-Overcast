// Weapons, packs and the player's current loadout.

export const WEAPONS = {
  // Hold to draw, release to fire. The wide crescent tip is forgiving on a phone.
  xbow: {
    id: 'xbow', name: 'Arc Crossbow', short: 'XBOW', color: 0x9ef0ff,
    speed: 100, inherit: 0.4, grav: 4, radius: 0.25, hitRadius: 1.15, life: 3,
    splash: 6.5, dmg: 58, imp: 17, selfDmg: 0.3,
    charge: 0.75, chargeMin: 0.42, refire: 0.35, ammo: 20, explodeOnExpire: false, botRange: 170,
  },
  // Corkscrews out and back in to the point you aimed at, cutting anything on the way.
  glaive: {
    id: 'glaive', name: 'Spiral Glaive', short: 'GLAIVE', color: 0xffb347,
    spiral: true, flight: 1.0, spiralR: 7, loops: 2, stopRange: [12, 110],
    radius: 0.4, hitRadius: 1.3, life: 1.05, speed: 90, inherit: 0, grav: 0,
    dmg: 30, splash: 0, imp: 5, refire: 0.9, ammo: 16, botRange: 90,
  },
  // Lobbed canister that blooms into a tiny storm cloud and rains lightning.
  thunder: {
    id: 'thunder', name: 'Thunderhead', short: 'THNDR', color: 0xb8c4ff,
    speed: 46, inherit: 0.4, grav: 18, radius: 0.45, life: 8, arm: 0.12, explodeOnExpire: true,
    cloud: true, cloudH: 14, cloudR: 9, cloudBolts: 7, cloudInterval: 0.28,
    splash: 4.5, dmg: 24, imp: 9, selfDmg: 0.3, refire: 1.7, ammo: 8, botRange: 120,
  },
  // Crystal shards that ricochet once — and hit 25% harder after the bounce.
  shard: {
    id: 'shard', name: 'Shard Repeater', short: 'SHARD', color: 0x7fffd4,
    speed: 170, inherit: 0.6, grav: 0, radius: 0.12, hitRadius: 0.5, life: 1.2,
    splash: 0, dmg: 9, imp: 1.5, selfDmg: 0, spread: 0.018, ricochet: 1,
    refire: 0.11, ammo: 180, explodeOnExpire: false, auto: true, botRange: 70,
  },
  bolt: {
    id: 'bolt', name: 'Lightning Rifle', short: 'BOLT', color: 0x9ef0ff,
    hitscan: true, range: 230, dmg: 34, chains: 2, chainRange: 15, chainMul: 0.55,
    energyCost: 24, refire: 0.85, ammo: Infinity, splash: 0, imp: 4, botRange: 200,
  },
  // Now flies far and opens the black hole right where you aimed.
  grav: {
    id: 'grav', name: 'Gravity Cannon', short: 'GRAV', color: 0xb072ff,
    speed: 72, inherit: 0.4, grav: 0, radius: 0.55, life: 2.4, stopRange: [8, 160],
    splash: 0, dmg: 0, imp: 0, refire: 1.9, ammo: 6, explodeOnExpire: true,
    well: true, wellR: 18, wellLife: 1.15, pull: 62, botRange: 120,
  },
};
export const WEAPON_ORDER = ['xbow', 'glaive', 'thunder', 'shard', 'bolt', 'grav'];

// Older saves used the Tribes-style weapon ids.
const LEGACY = { disc: 'xbow', grenade: 'glaive', mortar: 'thunder', chain: 'shard' };

// Burst at the end of a glaive's spiral, and each lightning strike from a Thunderhead cloud.
export const GLAIVE_BURST = { id: 'glaive', splash: 6, dmg: 30, imp: 14, selfDmg: 0.3 };

// The gravity well's final burst.
export const GRAV_BLAST = { id: 'gravblast', splash: 12, dmg: 45, imp: 30, selfDmg: 0.15 };

// Classes change your body and give you one ability (the PACK button).
export const CLASSES = {
  scout: {
    id: 'scout', name: 'Scout', hp: 75, run: 1.15, jet: 1.15, energy: 120, regen: 1.25, kb: 1.1,
    ability: 'skyhook', abilityName: 'SKYHOOK', cooldown: 2.5, hookRange: 140,
    desc: 'Light and fast with the strongest jets. SKYHOOK fires a grapple up to 140 m that yanks you to the spot; tap again to let go early. Aim at a roof, tower or ridge.',
  },
  assault: {
    id: 'assault', name: 'Assault', hp: 100, run: 1, jet: 1, energy: 100, regen: 1, kb: 1,
    ability: 'shield', abilityName: 'SHIELD', cooldown: 0.4,
    desc: 'The all-rounder. SHIELD toggles a barrier: damage drains your energy instead of your health.',
  },
  engineer: {
    id: 'engineer', name: 'Engineer', hp: 100, run: 1, jet: 0.95, energy: 100, regen: 1, kb: 1,
    ability: 'deploy', abilityName: 'DEPLOY', cooldown: 5,
    desc: 'Builds. DEPLOY drops a Sentry Turret, then an Ammo Crate that heals and reloads your team. Deploy again to move the turret.',
  },
  heavy: {
    id: 'heavy', name: 'Heavy', hp: 160, run: 0.85, jet: 0.85, energy: 140, regen: 0.9, kb: 0.6,
    ability: 'beacon', abilityName: 'BEACON', cooldown: 25,
    desc: 'Tough and hard to knock around, but slow. BEACON throws a marker that calls an Overcast strike onto that spot.',
  },
};
export const CLASS_ORDER = ['scout', 'assault', 'engineer', 'heavy'];

// Packs: passive ones, plus the deployable Supply Station (its own PACK button,
// separate from the class ability).
export const PACKS = {
  energy: { id: 'energy', name: 'Energy Mod', short: 'ENERGY', desc: 'Bigger tank, faster recharge, stronger jets. Longer boosts.' },
  repair: { id: 'repair', name: 'Repair Mod', short: 'REPAIR', desc: 'Slowly heals you when you have not been hit for a moment.' },
  ammo: { id: 'ammo', name: 'Ammo Mod', short: 'AMMO', desc: 'Doubles the ammo you can carry.' },
  station: {
    id: 'station', name: 'Supply Station', short: 'STATION', active: true, cooldown: 3,
    desc: 'Tap PACK on flat ground to drop your own supply station: heal, reload, and change class, weapons and pack on it. Drop it again to move it. Teammates can use it too.',
  },
};
export const PACK_ORDER = ['energy', 'repair', 'ammo', 'station'];

// Heavy's beacon: a thrown marker that calls a strike where it lands.
export const BEACON = {
  id: 'beacon', speed: 34, inherit: 0.5, grav: 18, radius: 0.3, life: 6, splash: 0, dmg: 0, imp: 0, beacon: true, explodeOnExpire: true,
};

const KEY = 'ridgerunner.loadout'; // old project name kept so saves carry over

export class Loadout {
  constructor(preset = null) {
    let saved = preset;
    this.persist = !preset;
    if (!preset) { try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* ignore */ } }
    const ids = saved && Array.isArray(saved.weapons) ? saved.weapons.map((w) => LEGACY[w] || w).filter((w) => WEAPONS[w]) : [];
    this.weapons = [...new Set(ids)].slice(0, 3);
    if (!this.weapons.length) this.weapons = ['xbow', 'glaive', 'shard'];
    this.charge = 0;
    this.charging = false;
    // Old saves: the shield pack became the Assault ability.
    const oldPack = saved ? saved.pack : undefined;
    this.cls = saved && CLASSES[saved.cls] ? saved.cls : 'assault';
    this.pack = oldPack === undefined ? 'energy' : PACKS[oldPack] ? oldPack : oldPack === null ? null : 'energy';
    this.abilityCool = 0;
    this.packCool = 0;
    this.cur = 0;
    this.ammo = {};
    this.cool = 0;
    this.shieldOn = false;
    this.refill();
  }

  save() {
    if (!this.persist) return;
    try { localStorage.setItem(KEY, JSON.stringify({ weapons: this.weapons, pack: this.pack, cls: this.cls })); } catch { /* ignore */ }
  }

  maxAmmo(id) { return WEAPONS[id].ammo * (this.pack === 'ammo' ? 2 : 1); }
  refill() { for (const id of this.weapons) this.ammo[id] = this.maxAmmo(id); }

  get weapon() { return WEAPONS[this.weapons[this.cur]]; }

  get klass() { return CLASSES[this.cls]; }

  set(weapons, pack, cls = this.cls) {
    this.cls = CLASSES[cls] ? cls : 'assault';
    const curId = this.weapons[this.cur];
    const ids = weapons.map((w) => LEGACY[w] || w).filter((w) => WEAPONS[w]);
    this.weapons = (ids.length ? [...new Set(ids)] : ['xbow']).slice(0, 3);
    this.pack = PACKS[pack] ? pack : null;
    this.cur = Math.max(0, this.weapons.indexOf(curId));
    this.shieldOn = false;
    this.charge = 0; this.charging = false;
    this.refill();
    this.save();
  }

  cycle(dir = 1) {
    const n = this.weapons.length;
    this.cur = (this.cur + dir + n) % n;
    this.cool = Math.max(this.cool, 0.25);
    this.charge = 0; this.charging = false;
  }
  select(i) {
    if (i >= 0 && i < this.weapons.length && i !== this.cur) {
      this.cur = i; this.cool = Math.max(this.cool, 0.25);
      this.charge = 0; this.charging = false;
    }
  }

  // Class body + mod stats onto the player (the energy mod = longer boosts).
  applyTo(player) {
    const k = this.klass, e = this.pack === 'energy';
    player.energyMax = k.energy * (e ? 1.6 : 1);
    player.regenMul = k.regen * (e ? 1.6 : 1);
    player.jetMul = k.jet * (e ? 1.12 : 1);
    player.runMul = k.run;
    player.kbMul = k.kb;
    if (player.energy > player.energyMax) player.energy = player.energyMax;
  }
}
