// Weapons, packs and the player's current loadout.

export const WEAPONS = {
  disc: {
    id: 'disc', name: 'Spinfusor', short: 'DISC', color: 0x9ef0ff,
    speed: 70, inherit: 0.4, grav: 0, radius: 0.35, life: 4,
    splash: 7.5, dmg: 50, imp: 15, selfDmg: 0.3,
    refire: 1.0, ammo: 15, explodeOnExpire: false,
  },
  grenade: {
    id: 'grenade', name: 'Grenade Launcher', short: 'GREN', color: 0x7bd96b,
    speed: 42, inherit: 0.4, grav: 20, radius: 0.22, life: 1.6,
    splash: 8, dmg: 42, imp: 12, selfDmg: 0.3, bounce: 0.45,
    refire: 0.6, ammo: 20, explodeOnExpire: true,
  },
  mortar: {
    id: 'mortar', name: 'Mortar', short: 'MORT', color: 0x9dff5a,
    speed: 50, inherit: 0.4, grav: 18, radius: 0.45, life: 9,
    splash: 15, dmg: 95, imp: 22, selfDmg: 0.35, arm: 0.12,
    refire: 1.6, ammo: 8, explodeOnExpire: true,
  },
  chain: {
    id: 'chain', name: 'Chaingun', short: 'CHAIN', color: 0xffe27a,
    speed: 330, inherit: 1, grav: 0, radius: 0.12, life: 1.1,
    splash: 0, dmg: 6, imp: 1.2, selfDmg: 0, spread: 0.022,
    refire: 0.085, ammo: 240, explodeOnExpire: false, auto: true,
  },
  bolt: {
    id: 'bolt', name: 'Lightning Rifle', short: 'BOLT', color: 0x9ef0ff,
    hitscan: true, range: 230, dmg: 34, chains: 2, chainRange: 15, chainMul: 0.55,
    energyCost: 24, refire: 0.85, ammo: Infinity, splash: 0, imp: 4,
  },
  grav: {
    id: 'grav', name: 'Gravity Cannon', short: 'GRAV', color: 0xb072ff,
    speed: 40, inherit: 0.4, grav: 0, radius: 0.55, life: 1.3,
    splash: 0, dmg: 0, imp: 0, refire: 1.9, ammo: 6, explodeOnExpire: true,
    well: true, wellR: 18, wellLife: 1.15, pull: 62,
  },
};
export const WEAPON_ORDER = ['disc', 'grenade', 'mortar', 'chain', 'bolt', 'grav'];

// The gravity well's final burst.
export const GRAV_BLAST = { id: 'gravblast', splash: 12, dmg: 45, imp: 30, selfDmg: 0.15 };

export const PACKS = {
  energy: { id: 'energy', name: 'Energy Pack', short: 'ENERGY', desc: 'Bigger tank, faster recharge, stronger jets. Longer boosts.' },
  shield: { id: 'shield', name: 'Shield Pack', short: 'SHIELD', desc: 'Tap PACK to toggle. Damage drains energy instead of health.' },
  repair: { id: 'repair', name: 'Repair Pack', short: 'REPAIR', desc: 'Slowly heals you when you have not been hit for a moment.' },
  ammo: { id: 'ammo', name: 'Ammo Pack', short: 'AMMO', desc: 'Doubles the ammo you can carry.' },
  station: { id: 'station', name: 'Inventory Deployable', short: 'DEPLOY', desc: 'Tap PACK on flat ground to drop a supply station anywhere.' },
};
export const PACK_ORDER = ['energy', 'shield', 'repair', 'ammo', 'station'];

const KEY = 'ridgerunner.loadout'; // old project name kept so saves carry over

export class Loadout {
  constructor(preset = null) {
    let saved = preset;
    this.persist = !preset;
    if (!preset) { try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* ignore */ } }
    this.weapons = (saved && Array.isArray(saved.weapons) && saved.weapons.filter((w) => WEAPONS[w]).slice(0, 3)) || ['disc', 'grenade', 'chain'];
    if (!this.weapons.length) this.weapons = ['disc'];
    this.pack = saved && 'pack' in saved
      ? (saved.pack === null || PACKS[saved.pack] ? saved.pack : 'energy')
      : 'energy';
    this.cur = 0;
    this.ammo = {};
    this.cool = 0;
    this.shieldOn = false;
    this.refill();
  }

  save() {
    if (!this.persist) return;
    try { localStorage.setItem(KEY, JSON.stringify({ weapons: this.weapons, pack: this.pack })); } catch { /* ignore */ }
  }

  maxAmmo(id) { return WEAPONS[id].ammo * (this.pack === 'ammo' ? 2 : 1); }
  refill() { for (const id of this.weapons) this.ammo[id] = this.maxAmmo(id); }

  get weapon() { return WEAPONS[this.weapons[this.cur]]; }

  set(weapons, pack) {
    const curId = this.weapons[this.cur];
    this.weapons = weapons.slice(0, 3);
    this.pack = pack;
    this.cur = Math.max(0, this.weapons.indexOf(curId));
    this.shieldOn = false;
    this.refill();
    this.save();
  }

  cycle(dir = 1) {
    const n = this.weapons.length;
    this.cur = (this.cur + dir + n) % n;
    this.cool = Math.max(this.cool, 0.25);
  }
  select(i) {
    if (i >= 0 && i < this.weapons.length && i !== this.cur) { this.cur = i; this.cool = Math.max(this.cool, 0.25); }
  }

  // Apply pack stat changes to the player (energy pack = longer boosts).
  applyTo(player) {
    const e = this.pack === 'energy';
    player.energyMax = e ? 160 : 100;
    player.regenMul = e ? 1.6 : 1;
    player.jetMul = e ? 1.12 : 1;
    if (player.energy > player.energyMax) player.energy = player.energyMax;
  }
}
