// Weapons, weapon mods, classes, packs and a trooper's current loadout.
// Pure data + one small class, so the sim, the menus and the tests share it.
//
// Every weapon is original to Spires. `use` is how FIRE works on it:
//   (none)   one shot per pull (or held, for `auto`)
//   charge   hold to draw, release to loose (Arc Crossbow)
//   locks    hold to paint targets, release to launch (Sonde Swarm)
//   beam     hold for a steady beam (Sunlance)
// `ai` tells bots when it is a good pick: the range it likes, and whether it is
// for targets in the air (+), on the ground (-) or both (0).

export const WEAPONS = {
  // Hold to draw, release to fire. The wide crescent tip is forgiving on a phone.
  xbow: {
    id: 'xbow', name: 'Arc Crossbow', short: 'XBOW', color: 0x9ef0ff,
    speed: 100, inherit: 0.4, grav: 4, radius: 0.25, hitRadius: 1.15, life: 3,
    splash: 6.5, dmg: 58, imp: 17, selfDmg: 0.3,
    charge: 0.75, chargeMin: 0.42, refire: 0.35, ammo: 20, explodeOnExpire: false, botRange: 170,
    ai: [18, 150, 0, 1], bars: [4, 4, 2, 3], unlock: 0, tag: 'hold to draw',
    desc: 'Hold FIRE to draw, release to loose. A full draw is fast and hits hard, and the wide crescent tip forgives near misses. Shoot your feet mid-jump for a bolt jump.',
    lore: 'An avalanche-line launcher. It used to throw rescue ropes across crevasses.',
  },
  // Corkscrews out and back in to the point you aimed at, cutting anything on the way.
  glaive: {
    id: 'glaive', name: 'Spiral Glaive', short: 'GLAIVE', color: 0xffb347,
    spiral: true, flight: 1.0, spiralR: 7, loops: 2, stopRange: [12, 110],
    radius: 0.4, hitRadius: 1.3, life: 1.05, speed: 90, inherit: 0, grav: 0,
    dmg: 30, splash: 0, imp: 5, refire: 0.9, ammo: 16, botRange: 90,
    ai: [14, 85, -1, 0.8], bars: [3, 3, 3, 4], unlock: 2, tag: 'spiral sweep',
    desc: 'A blade that corkscrews in to the point you aim at, cutting everyone it passes, then bursts.',
    lore: 'A Warden survey tool. It drew perfect circles on maps before anyone thought to throw it.',
  },
  // Lobbed canister that blooms into a tiny storm cloud and rains lightning.
  thunder: {
    id: 'thunder', name: 'Thunderhead', short: 'THNDR', color: 0xb8c4ff,
    speed: 46, inherit: 0.4, grav: 18, radius: 0.45, life: 8, arm: 0.12, explodeOnExpire: true,
    cloud: true, cloudH: 14, cloudR: 9, cloudBolts: 7, cloudInterval: 0.28,
    splash: 4.5, dmg: 24, imp: 9, selfDmg: 0.3, refire: 1.7, ammo: 8, botRange: 120,
    ai: [22, 110, -1, 0.7], bars: [5, 3, 1, 5], unlock: 3, tag: 'lightning cloud',
    desc: 'Lobs a canister that blooms into a small storm cloud and calls down 7 lightning strikes. Great for clearing objectives.',
    lore: 'A canister of captured Overcast cloud. Bram says it hums in its sleep.',
  },
  // Crystal shards that ricochet once and hit 25% harder after the bounce.
  shard: {
    id: 'shard', name: 'Shard Repeater', short: 'SHARD', color: 0x7fffd4,
    speed: 170, inherit: 0.6, grav: 0, radius: 0.12, hitRadius: 0.5, life: 1.2,
    splash: 0, dmg: 9, imp: 1.5, selfDmg: 0, spread: 0.018, ricochet: 1,
    refire: 0.11, ammo: 180, explodeOnExpire: false, auto: true, botRange: 70,
    ai: [0, 55, 1, 1], bars: [2, 2, 5, 1], unlock: 0, tag: 'rapid, ricochets',
    desc: 'Hold to spray crystal shards. Each one ricochets once, and bank shots do 25% more damage.',
    lore: 'An ice-core drill with the safety cage off.',
  },
  bolt: {
    id: 'bolt', name: 'Lightning Rifle', short: 'BOLT', color: 0x9ef0ff,
    hitscan: true, range: 230, dmg: 34, chains: 2, chainRange: 15, chainMul: 0.55,
    energyCost: 24, refire: 0.85, ammo: Infinity, splash: 0, imp: 4, botRange: 200,
    ai: [20, 190, 1, 0.7], bars: [3, 5, 2, 2], unlock: 4, tag: 'chain arc, uses energy',
    desc: 'An instant beam that arcs to 2 more enemies nearby. Costs 24 jet energy per shot. +50% damage while you are airborne.',
    lore: 'Built from the lightning rods of nine dead weather stations.',
  },
  grav: {
    id: 'grav', name: 'Gravity Cannon', short: 'GRAV', color: 0xb072ff,
    speed: 72, inherit: 0.4, grav: 0, radius: 0.55, life: 2.4, stopRange: [8, 160],
    splash: 0, dmg: 0, imp: 0, refire: 1.9, ammo: 6, explodeOnExpire: true,
    well: true, wellR: 18, wellLife: 1.15, pull: 62, botRange: 120,
    ai: [25, 110, 0, 0.45], bars: [3, 4, 1, 5], unlock: 5, tag: 'black hole',
    desc: 'A black hole opens right where you aim, drags everyone within 18 m into it (you too), then bursts. Pull defenders off an objective, or slingshot yourself.',
    lore: 'Pulled from the core of a fallen Spire. Nobody has worked out where the things it eats go.',
  },

  // ------------------------------------------------------------ v1.0 weapons
  // The faster you go, the harder it hits. The whole game in one gun.
  lance: {
    id: 'lance', name: 'Comet Lance', short: 'LANCE', color: 0xffe27a,
    fire: 'lance', hitscan: true, range: 260, dmg: 24, speedDmg: 1.35, speedFrom: 9, maxDmg: 150, pierce: 3, width: 0.9,
    refire: 1.05, ammo: 20, splash: 0, imp: 9, botRange: 190,
    ai: [15, 180, 0, 0.75], bars: [5, 5, 2, 1], unlock: 3, tag: 'speed is damage',
    desc: 'A piercing rail that hits harder the faster you are moving: a tap at a standstill, 150 damage at full tilt. The number by your crosshair is what it will do right now.',
    lore: 'A ski-lift cable cutter. It borrows the runner\'s own momentum and gives it to someone else.',
  },
  // Point-blank wall of sound. Throws people, shots, and you.
  drum: {
    id: 'drum', name: 'Avalanche Drum', short: 'DRUM', color: 0xf4f7fb,
    fire: 'drum', range: 21, cone: 0.7, dmg: 44, imp: 34, selfKick: 17, reflect: true,
    refire: 0.95, ammo: 24, splash: 0, botRange: 19,
    ai: [0, 18, 0, 1.4], bars: [3, 1, 3, 5], unlock: 2, tag: 'shockwave, reflects shots',
    desc: 'A wall of sound that throws enemies, bats their shots back at them and kicks you the other way. Aim behind you for a burst of speed.',
    lore: 'Patrols used it to bring down snow on purpose, before it could fall by surprise.',
  },
  // Paint targets, let go, and the weather balloons do the rest.
  swarm: {
    id: 'swarm', name: 'Sonde Swarm', short: 'SONDE', color: 0xff9ad5,
    fire: 'swarm', use: 'locks', locks: 5, lockTime: 0.24, lockRange: 175, lockCone: 0.26,
    speed: 34, topSpeed: 86, inherit: 0.5, grav: 0, radius: 0.2, hitRadius: 0.9, life: 4.2, homing: 4.2,
    dmg: 17, splash: 3.2, imp: 6, selfDmg: 0.1, refire: 1.15, ammo: 40, explodeOnExpire: true, botRange: 150,
    ai: [25, 150, 1, 0.8], bars: [4, 4, 2, 2], unlock: 4, tag: 'hold to lock, homing',
    desc: 'Hold FIRE and sweep over enemies to lock up to 5 homing probes, then let go. No lock? They fly straight.',
    lore: 'Weather probes rewired to chase heat. Halley named every one of them.',
  },
  // Lays a ribbon of glass ice. You fly along it. They fall over on it.
  slip: {
    id: 'slip', name: 'Slipstream', short: 'SLIP', color: 0xbff4ff,
    speed: 58, inherit: 0.75, grav: 16, radius: 0.25, hitRadius: 0.9, life: 2.5, auto: true, spread: 0.02,
    patch: true, patchR: 5, patchLife: 9, patchBoost: 27, patchTop: 58,
    dmg: 5, splash: 0, imp: 2, selfDmg: 0, refire: 0.13, ammo: 110, explodeOnExpire: false, botRange: 45,
    ai: [6, 40, -1, 0.35], bars: [1, 2, 4, 5], unlock: 5, tag: 'speed ice',
    desc: 'Sprays a ribbon of glass ice on the ground. Ski it for a huge push, even uphill. Enemies who touch it lose their footing.',
    lore: 'A road crew\'s de-icer, run backwards.',
  },
  // Nails people to the mountain, or to each other.
  line: {
    id: 'line', name: 'Lifeline', short: 'LINE', color: 0xffd08a,
    speed: 135, inherit: 0.4, grav: 3, radius: 0.2, hitRadius: 1.0, life: 1.6,
    tether: true, tetherT: 4, tetherLen: 8, tieRange: 16, tieDmg: 30,
    dmg: 24, splash: 0, imp: 2, selfDmg: 0, refire: 1.0, ammo: 22, explodeOnExpire: false, botRange: 120,
    ai: [12, 110, 1, 0.6], bars: [2, 4, 3, 5], unlock: 6, tag: 'ropes them down',
    desc: 'A rescue rope with a hook on both ends. It pins an enemy to the ground for 4 s: no jets, no escape. If another is close, it ties the two together and slams them into each other.',
    lore: 'Forty years of pulling people off cliffs. It does not care which way.',
  },
  // Flares: burning ground, and light that cuts through any weather.
  flare: {
    id: 'flare', name: 'Firebreak', short: 'FLARE', color: 0xff8a3d,
    speed: 78, inherit: 0.4, grav: 13, radius: 0.25, hitRadius: 0.9, life: 5,
    flare: true, burnR: 6, burnLife: 6, burnDps: 15, burnT: 3.5, glowR: 42,
    dmg: 26, splash: 0, imp: 4, selfDmg: 0.2, refire: 0.75, ammo: 18, explodeOnExpire: true, botRange: 100,
    ai: [14, 90, -1, 0.7], bars: [4, 3, 3, 4], unlock: 6, tag: 'burning ground, reveals',
    desc: 'Rescue flares that stick and burn. The fire hurts anyone standing in it, and its light shows every enemy within 42 m through fog, snow and walls.',
    lore: 'Meant to tell the lift crews where you are. Now it tells everyone where they are.',
  },
  // An avalanche charge on glide plates. It skis.
  runaway: {
    id: 'runaway', name: 'Runaway Charge', short: 'RUNWY', color: 0xff6a5a,
    speed: 24, inherit: 0.85, grav: 20, radius: 0.35, life: 11, arm: 0.3, mine: true, sniff: 30, trigger: 3.2,
    dmg: 74, splash: 8.5, imp: 26, selfDmg: 0.3, refire: 1.35, ammo: 9, explodeOnExpire: true, botRange: 100,
    ai: [18, 90, -1, 0.6], bars: [5, 3, 1, 4], unlock: 7, tag: 'a mine that skis',
    desc: 'An avalanche charge on glide plates. It skis downhill like you do, sniffs out enemies, and the faster it is going the bigger the bang.',
    lore: 'Moth put the plates on as a joke. The joke got away from her and hit a Harrow.',
  },
  // Four notes. The fourth one shatters.
  chord: {
    id: 'chord', name: 'Chord Rifle', short: 'CHORD', color: 0xd7b8ff,
    fire: 'chord', hitscan: true, range: 200, dmg: 14, ring: 4, ringT: 4, width: 0.75,
    refire: 0.24, ammo: 72, splash: 0, imp: 1.5, botRange: 160,
    ai: [10, 150, 0, 1], bars: [4, 5, 4, 2], unlock: 8, tag: 'every 4th note shatters',
    desc: 'Each hit makes an enemy ring one note higher. The fourth note shatters: a burst that sets off everyone else still ringing nearby.',
    lore: 'Sela tuned Spire anchors with it. The Overcast hums one chord. This plays the one it hates.',
  },
  // Stored daylight.
  sun: {
    id: 'sun', name: 'Sunlance', short: 'SUN', color: 0xfff1a8,
    fire: 'beam', use: 'beam', hitscan: true, auto: true, range: 170, dmg: 7.8, width: 0.8, skyBonus: 1.3,
    energyCost: 3.6, refire: 0.08, ammo: Infinity, splash: 0, imp: 0.6, botRange: 120,
    ai: [10, 110, 0, 0.6], bars: [5, 4, 5, 2], unlock: 9, tag: 'burning beam, uses energy',
    desc: 'A beam of stored daylight that burns through everyone in line. It drinks jet energy while it runs, and it is stronger under an open sky.',
    lore: 'A splinter of the first Sunbreak in one of Halley\'s old lenses. It is always warm.',
  },
};
export const WEAPON_ORDER = ['xbow', 'shard', 'glaive', 'drum', 'thunder', 'lance', 'bolt', 'swarm', 'grav', 'slip', 'line', 'flare', 'runaway', 'chord', 'sun'];

// ------------------------------------------------------------------ weapon mods
// Two per weapon, fit one. `set` overrides the weapon's numbers; the combat code
// reads any extra flags. Bought once with salvage, then free to swap.
export const MODS = {
  xbow: [
    { id: 'twin', name: 'Twin Crescent', cost: 60, set: { twin: true, dmg: 36 }, desc: 'Looses two bolts side by side.' },
    { id: 'quick', name: 'Quickdraw', cost: 50, set: { charge: 0.42, dmg: 52 }, desc: 'Draws 45% faster. Slightly less damage.' },
  ],
  glaive: [
    { id: 'wide', name: 'Wide Orbit', cost: 50, set: { spiralR: 11, loops: 3 }, desc: 'A bigger spiral with one more loop.' },
    { id: 'home', name: 'Homecoming', cost: 60, set: { refund: true, dmg: 34 }, desc: 'Comes back to you if it hits anyone: that throw is free.' },
  ],
  thunder: [
    { id: 'long', name: 'Long Storm', cost: 60, set: { cloudBolts: 12 }, desc: 'Five more lightning strikes per cloud.' },
    { id: 'chase', name: 'Storm Chaser', cost: 80, set: { cloudChase: 11 }, desc: 'The cloud drifts after the nearest enemy.' },
  ],
  shard: [
    { id: 'bank', name: 'Second Bounce', cost: 40, set: { ricochet: 2, life: 1.7 }, desc: 'Shards ricochet twice, getting stronger each time.' },
    { id: 'drum', name: 'Deep Core', cost: 40, set: { ammo: 300, spread: 0.009 }, desc: 'Bigger magazine and a tighter spray.' },
  ],
  bolt: [
    { id: 'fork', name: 'Forked', cost: 60, set: { chains: 4, chainRange: 19 }, desc: 'Arcs to four more enemies, further apart.' },
    { id: 'cell', name: 'Cold Cell', cost: 60, set: { energyCost: 15 }, desc: 'Costs 15 energy a shot instead of 24.' },
  ],
  grav: [
    { id: 'horizon', name: 'Event Horizon', cost: 80, set: { wellLife: 1.9, wellR: 23 }, desc: 'A wider hole that stays open longer.' },
    { id: 'sling', name: 'Slingshot', cost: 60, set: { sling: true, refire: 1.4 }, desc: 'The burst never hurts you and throws you twice as far.' },
  ],
  lance: [
    { id: 'tail', name: 'Tailwind', cost: 80, set: { speedDmg: 1.95, dmg: 16, maxDmg: 185 }, desc: 'Speed counts for far more, standing still for less.' },
    { id: 'snap', name: 'Snap Rail', cost: 60, set: { refire: 0.66, speedDmg: 1.05 }, desc: 'Fires 60% faster. A little less from speed.' },
  ],
  drum: [
    { id: 'big', name: 'Big Drum', cost: 60, set: { range: 30, cone: 0.55 }, desc: 'Reaches further and wider.' },
    { id: 'kick', name: 'Kick Drum', cost: 50, set: { selfKick: 27, refire: 0.8 }, desc: 'Kicks you much harder. For people who hate walking.' },
  ],
  swarm: [
    { id: 'flock', name: 'Whole Flock', cost: 80, set: { locks: 8, lockTime: 0.17 }, desc: 'Locks 8 probes, faster.' },
    { id: 'heavy', name: 'Hailstones', cost: 60, set: { dmg: 27, splash: 4.4, locks: 4 }, desc: 'Fewer probes that hit much harder.' },
  ],
  slip: [
    { id: 'jetstream', name: 'Jetstream', cost: 60, set: { patchBoost: 42, patchTop: 76 }, desc: 'The ice throws you much faster.' },
    { id: 'frost', name: 'Black Ice', cost: 60, set: { frost: 13, patchLife: 12 }, desc: 'Enemies on your ice freeze: steady damage while they slide.' },
  ],
  line: [
    { id: 'static', name: 'Static Line', cost: 70, set: { tetherDps: 14 }, desc: 'The rope shocks whoever it holds.' },
    { id: 'anchor', name: 'Deep Anchor', cost: 50, set: { tetherT: 6.5, tetherLen: 5 }, desc: 'Holds them longer on a shorter rope.' },
  ],
  flare: [
    { id: 'wild', name: 'Wildfire', cost: 70, set: { burnR: 9, burnLife: 9 }, desc: 'Bigger fires that burn longer.' },
    { id: 'hearth', name: 'Hearth', cost: 70, set: { hearth: 8 }, desc: 'Your fires warm your squad: allies in them heal.' },
  ],
  runaway: [
    { id: 'pair', name: 'Twins', cost: 70, set: { pair: true, dmg: 50 }, desc: 'Throws two smaller charges that fan out.' },
    { id: 'hound', name: 'Bloodhound', cost: 60, set: { sniff: 60, houndTurn: 2.4 }, desc: 'Sniffs out enemies from twice as far and turns much harder.' },
  ],
  chord: [
    { id: 'triad', name: 'Triad', cost: 80, set: { ring: 3, dmg: 12 }, desc: 'Shatters on the third note.' },
    { id: 'echo', name: 'Echo', cost: 70, set: { ringR: 15, ringDmg: 66 }, desc: 'A bigger, harder shatter.' },
  ],
  sun: [
    { id: 'noon', name: 'High Noon', cost: 100, set: { dmg: 10.6, range: 120 }, desc: 'Shorter and much hotter.' },
    { id: 'dawn', name: 'Long Dawn', cost: 80, set: { energyCost: 2.4 }, desc: 'Drinks a third less energy.' },
  ],
};
const modCache = new Map();
// A weapon with a mod fitted (same id, different numbers).
export function withMod(id, modId) {
  const w = WEAPONS[id];
  if (!w || !modId) return w;
  const key = `${id}:${modId}`;
  let d = modCache.get(key);
  if (!d) {
    const m = (MODS[id] || []).find((q) => q.id === modId);
    d = m ? { ...w, ...m.set, mod: modId } : w;
    modCache.set(key, d);
  }
  return d;
}

// Older saves used the Tribes-style weapon ids.
const LEGACY = { disc: 'xbow', grenade: 'glaive', mortar: 'thunder', chain: 'shard' };

// Burst at the end of a glaive's spiral, and each lightning strike from a Thunderhead cloud.
export const GLAIVE_BURST = { id: 'glaive', splash: 6, dmg: 30, imp: 14, selfDmg: 0.3 };
// The gravity well's final burst.
export const GRAV_BLAST = { id: 'gravblast', splash: 12, dmg: 45, imp: 30, selfDmg: 0.15 };
// The Chord Rifle's last note.
export const CHORD_BURST = { id: 'chordburst', splash: 10, dmg: 46, imp: 15, selfDmg: 0 };
// Body slam: skiing into someone at speed.
export const SLAM = { id: 'slam', splash: 0, dmg: 0, imp: 0 };
export const BURN = { id: 'burn', splash: 0, dmg: 0, imp: 0, dot: true };
export const FROST = { id: 'frost', splash: 0, dmg: 0, imp: 0, dot: true };
export const SHOCK = { id: 'shock', splash: 0, dmg: 0, imp: 0, dot: true };

// ------------------------------------------------------------------ classes
// Classes change your body and give you one ability (the ABILITY button).
export const CLASSES = {
  scout: {
    id: 'scout', name: 'Scout', hp: 75, run: 1.15, jet: 1.15, energy: 120, regen: 1.25, kb: 1.1,
    ability: 'skyhook', abilityName: 'SKYHOOK', cooldown: 2.5, hookRange: 140, unlock: 0,
    desc: 'Light and fast with the strongest jets. SKYHOOK fires a grapple up to 140 m that yanks you to the spot; tap again to let go early. Aim at a roof, tower or ridge.',
  },
  assault: {
    id: 'assault', name: 'Assault', hp: 100, run: 1, jet: 1, energy: 100, regen: 1, kb: 1,
    ability: 'shield', abilityName: 'SHIELD', cooldown: 0.4, unlock: 0,
    desc: 'The all-rounder. SHIELD toggles a barrier: damage drains your energy instead of your health.',
  },
  engineer: {
    id: 'engineer', name: 'Engineer', hp: 100, run: 1, jet: 0.95, energy: 100, regen: 1, kb: 1,
    ability: 'deploy', abilityName: 'DEPLOY', cooldown: 5, unlock: 2,
    desc: 'Builds. DEPLOY drops a Sentry Turret, then an Ammo Crate that heals and reloads your team. Deploy again to move the turret.',
  },
  heavy: {
    id: 'heavy', name: 'Heavy', hp: 160, run: 0.85, jet: 0.85, energy: 140, regen: 0.9, kb: 0.6,
    ability: 'beacon', abilityName: 'BEACON', cooldown: 25, unlock: 3,
    desc: 'Tough and hard to knock around, but slow. BEACON throws a marker that calls an Overcast strike onto that spot.',
  },
  lamplighter: {
    id: 'lamplighter', name: 'Lamplighter', hp: 110, run: 1, jet: 1, energy: 100, regen: 1.1, kb: 1,
    ability: 'lamp', abilityName: 'SUNLAMP', cooldown: 22, unlock: 4,
    desc: 'Carries the light. SUNLAMP plants a lamp that heals your squad for 12 s, and no Overcast strike can land inside its glow.',
  },
  falconer: {
    id: 'falconer', name: 'Falconer', hp: 90, run: 1.08, jet: 1.06, energy: 110, regen: 1.1, kb: 1.05,
    ability: 'kestrel', abilityName: 'KESTREL', cooldown: 18, unlock: 7,
    desc: 'Flies a clockwork kestrel. It hunts for 14 s, diving at the enemy nearest your crosshair and marking them: marked enemies take 20% more damage from everyone.',
  },
};
export const CLASS_ORDER = ['scout', 'assault', 'engineer', 'heavy', 'lamplighter', 'falconer'];

// ------------------------------------------------------------------ packs
// Passive ones are always on. Active ones use the gold PACK button.
export const PACKS = {
  energy: { id: 'energy', name: 'Energy Mod', short: 'ENERGY', unlock: 0, desc: 'Bigger tank, faster recharge, stronger jets. Longer boosts.' },
  repair: { id: 'repair', name: 'Repair Mod', short: 'REPAIR', unlock: 0, desc: 'Slowly heals you when you have not been hit for a moment.' },
  ammo: { id: 'ammo', name: 'Ammo Mod', short: 'AMMO', unlock: 1, desc: 'Doubles the ammo you can carry.' },
  wing: { id: 'wing', name: 'Glide Wing', short: 'WING', unlock: 1, desc: 'Hold JUMP while falling to glide: you drop slowly and trade height for speed.' },
  station: {
    id: 'station', name: 'Supply Station', short: 'STATION', active: true, cooldown: 3, unlock: 2, verb: 'station',
    desc: 'Tap PACK on flat ground to drop your own supply station: heal, reload, and change class, weapons and pack on it. Drop it again to move it. Teammates can use it too.',
  },
  boost: {
    id: 'boost', name: 'Booster', short: 'BOOST', active: true, cooldown: 6, unlock: 3, power: 25, verb: 'boost',
    desc: 'Tap PACK for a hard kick in the direction you are looking.',
  },
  decoy: {
    id: 'decoy', name: 'Decoy', short: 'DECOY', active: true, cooldown: 15, unlock: 6, life: 9, verb: 'decoy',
    desc: 'Tap PACK to leave a copy of yourself skiing on ahead. Enemies chase it. It pops when it is hit.',
  },
  cloak: {
    id: 'cloak', name: 'Snow Cloak', short: 'CLOAK', active: true, cooldown: 20, unlock: 7, life: 7, verb: 'cloak',
    desc: 'Tap PACK to vanish for 7 s. Enemies only see you up close. Firing ends it.',
  },
};
export const PACK_ORDER = ['energy', 'repair', 'ammo', 'wing', 'station', 'boost', 'decoy', 'cloak'];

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
    if (!this.weapons.length) this.weapons = ['xbow', 'shard'];
    this.mods = saved && saved.mods && typeof saved.mods === 'object' ? { ...saved.mods } : {};
    this.charge = 0;
    this.charging = false;
    this.locks = [];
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
    try { localStorage.setItem(KEY, JSON.stringify({ weapons: this.weapons, pack: this.pack, cls: this.cls, mods: this.mods })); } catch { /* ignore */ }
  }

  // The weapon's numbers with this trooper's mod fitted.
  def(id) { return withMod(id, this.mods[id]); }
  maxAmmo(id) { return this.def(id).ammo * (this.pack === 'ammo' ? 2 : 1); }
  refill() { for (const id of this.weapons) this.ammo[id] = this.maxAmmo(id); }

  get weapon() { return this.def(this.weapons[this.cur]); }

  get klass() { return CLASSES[this.cls]; }

  set(weapons, pack, cls = this.cls, mods = null) {
    this.cls = CLASSES[cls] ? cls : 'assault';
    const curId = this.weapons[this.cur];
    const ids = weapons.map((w) => LEGACY[w] || w).filter((w) => WEAPONS[w]);
    this.weapons = (ids.length ? [...new Set(ids)] : ['xbow']).slice(0, 3);
    if (mods) this.mods = { ...mods };
    this.pack = PACKS[pack] ? pack : null;
    this.cur = Math.max(0, this.weapons.indexOf(curId));
    this.shieldOn = false;
    this.release();
    this.refill();
    this.save();
  }

  // Forget a half-drawn shot (swapping weapons, dying, menus).
  release() { this.charge = 0; this.charging = false; this.locks.length = 0; }

  cycle(dir = 1) {
    const n = this.weapons.length;
    this.cur = (this.cur + dir + n) % n;
    this.cool = Math.max(this.cool, 0.25);
    this.release();
  }
  select(i) {
    if (i >= 0 && i < this.weapons.length && i !== this.cur) {
      this.cur = i; this.cool = Math.max(this.cool, 0.25);
      this.release();
    }
  }

  // Class body + pack stats onto the player (the energy mod = longer boosts).
  // `boon` holds extra multipliers from survival upgrades and mutators.
  applyTo(player, boon = null) {
    const k = this.klass, e = this.pack === 'energy', b = boon || {};
    player.energyMax = k.energy * (e ? 1.6 : 1) * (b.energy || 1);
    player.regenMul = k.regen * (e ? 1.6 : 1) * (b.regen || 1);
    player.jetMul = k.jet * (e ? 1.12 : 1) * (b.jet || 1);
    player.runMul = k.run * (b.run || 1);
    player.kbMul = k.kb * (b.kb || 1);
    player.wing = this.pack === 'wing' || !!b.wing;
    if (player.energy > player.energyMax) player.energy = player.energyMax;
  }
}
