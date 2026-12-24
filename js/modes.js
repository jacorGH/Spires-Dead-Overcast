// Everything that is not the campaign: Last Light (survival), Ridge Trials
// (gate races), bot Capture the Flag, and the Free Company's daily contracts.
// Each one is a mission object like the ones in campaign.js, built from the same
// stages, so the HUD, the bots and the Director treat them all alike. Pure JS.

import { mulberry32 } from './noise.js';
import { WEAPONS, WEAPON_ORDER } from './loadout.js';
import { SQUAD } from './match.js';
import { holdStage, huntStage, carryStage, makePath, pathAt, pathPos } from './stages.js';

const H = Math.hypot;
const V = (x, z, T, up = 0) => ({ x, y: T.height(x, z) + up, z });

// ================================================================== Last Light
export const LIGHT_MAPS = {
  ridge: { name: 'Sunlit Ridge', lamp: [10, 62], foes: null },
  crash: { name: "Kestrel's Fall", lamp: [-6, 40], foes: null },
  candle: { name: 'Candlemere', lamp: [0, 46], foes: null },
};
const BUY = [
  { id: 'burr', cost: 1, from: 1, w: 3 }, { id: 'warden', cost: 2.6, from: 1, w: 4 }, { id: 'shrike', cost: 1.7, from: 2, w: 3 }, { id: 'lantern', cost: 3.6, from: 3, w: 1 },
  { id: 'bulwark', cost: 4, from: 4, w: 1.6 }, { id: 'longsight', cost: 3.6, from: 5, w: 1.1 }, { id: 'reaver', cost: 4, from: 6, w: 1.6 },
];
// The cards between waves. `n`: how many times you can take it.
export const UPGRADES = [
  { id: 'hands', name: 'Hot Hands', desc: 'Every weapon fires 12% faster.', n: 5, do: (B) => { B.refire = (B.refire || 1) * 0.88; } },
  { id: 'edge', name: 'Honed', desc: 'Everything you do hurts 14% more.', n: 5, do: (B, me) => { me.baseOut = (me.baseOut || 1) * 1.14; me.dmgOut = me.baseOut; } },
  { id: 'coat', name: 'Thick Coat', desc: 'You take 12% less damage.', n: 4, do: (B, me) => { me.dmgIn = (me.dmgIn ?? 1) * 0.88; } },
  { id: 'soup', name: 'Bram\'s Soup', desc: 'You heal 3 health a second when nobody is hitting you.', n: 3, do: (B) => { B.mend = (B.mend || 0) + 3; } },
  { id: 'leech', name: 'Borrowed Warmth', desc: '8% of the damage you deal comes back as health.', n: 3, do: (B) => { B.leech = (B.leech || 0) + 0.08; } },
  { id: 'boots', name: 'Iron Boots', desc: 'Body slams hit 45% harder.', n: 3, do: (B) => { B.slam = (B.slam || 1) * 1.45; } },
  { id: 'magnet', name: 'Ember Pockets', desc: 'Embers give you, and the lamp, 50% more.', n: 3, do: (B) => { B.ember = (B.ember || 1) * 1.5; } },
  { id: 'tank', name: 'Second Tank', desc: '25% more jet energy, and it fills faster.', n: 3, do: (B) => { B.energy = (B.energy || 1) * 1.25; B.regen = (B.regen || 1) * 1.15; } },
  { id: 'jets', name: 'Hotter Jets', desc: 'Your jets push 12% harder.', n: 3, do: (B) => { B.jet = (B.jet || 1) * 1.12; } },
  { id: 'wing', name: 'Borrowed Wing', desc: 'Hold JUMP in the air to glide, whatever pack you wear.', n: 1, do: (B) => { B.wing = true; } },
  { id: 'wick', name: 'Longer Wick', desc: 'The lamp burns 25% slower.', n: 3, lamp: (S) => { S.drain *= 0.75; } },
  { id: 'oil', name: 'Lamp Oil', desc: 'Fill the lamp back up by half, right now.', n: 9, lamp: (S) => { S.thing.hp = Math.min(S.thing.max, S.thing.hp + S.thing.max * 0.5); } },
  { id: 'glass', name: 'Wide Glass', desc: 'The lamp\'s light reaches 20% further.', n: 3, lamp: (S) => { S.reach *= 1.2; } },
  { id: 'turret', name: 'Moth\'s Turret', desc: 'Moth sets up another turret by the lamp.', n: 4, turret: true },
  { id: 'friend', name: 'Somebody Turns Up', desc: 'One of Kestrel Squad fights beside you from now on.', n: 3, friend: true },
];

export function lastLight(mapId = 'ridge', { waves = Infinity } = {}) {
  const M0 = LIGHT_MAPS[mapId] || LIGHT_MAPS.ridge;
  return {
    id: 'light', kind: 'light', name: 'Last Light', place: M0.name, map: mapId, role: 'defend', roleTag: waves < 99 ? 'CONTRACT' : 'LAST LIGHT', weather: 'lastlight', tier: 1, tickets: 99, squad: [], enemies: 0, enemySkill: 0.5, allySkill: 0.75, outro: 5, music: 'night', solo: true,
    brief: 'One lamp, no morning. Keep it lit: the Spires\' machines come for it in waves, and only embers keep it burning. Pick one card after every wave.',
    stages(D, M) {
      const c = D.c, T = D.T, me = D.me, L = V(M0.lamp[0], M0.lamp[1], T), F = D.world.marks.foes;
      const S = { wave: 0, state: 'rest', t: 6, queue: [], gap: 0, drain: 5.5, reach: 1, taken: {}, thing: null, lamp: null, cards: null, friends: [] };
      M.light = S;
      const spawn = (id) => {
        const at = D.far(F, 130), near = V(L.x + (at.x - L.x) * 0.42, L.z + (at.z - L.z) * 0.42, T), sk = Math.min(1.1, 0.42 + S.wave * 0.035) * D.k.foe;
        if (id === 'burr') return D.units('burr', 2, near, { exact: true, spread: 6, set: { skill: Math.min(1.5, 0.8 + S.wave * 0.05) * D.k.skill } });
        if (id === 'shrike' || id === 'lantern') return [c.spawnUnit(id, M.foe, near.x + (Math.random() - 0.5) * 60, near.y + 60, near.z + (Math.random() - 0.5) * 60, { skill: Math.min(1.6, 0.8 + S.wave * 0.05) * D.k.skill })];
        if (id === 'harrow') { const u = D.units('harrow', 1, near, { exact: true, spread: 0, set: { walk: 7 } })[0]; u.goal = { x: L.x, z: L.z }; D.boss(u, 'HARROW', () => 'break a leg, then hit the core'); u.onDeath = () => D.boss(null); D.say('ll_boss'); return [u]; }
        return [D.foe({ kind: id === 'warden' ? null : id, at: { ...near, yaw: Math.atan2(-(L.x - near.x), -(L.z - near.z)) }, skill: sk, tier: Math.min(4, Math.floor(S.wave / 3)) })];
      };
      const start = () => {
        S.wave++; S.state = 'wave'; S.t = 0; S.cards = null;
        let b = (3.6 + S.wave * 2.2 + Math.max(0, S.wave - 9) * 2) * D.k.n;
        const list = [];
        if (S.wave % 5 === 0) { list.push('harrow'); b *= 0.55; }
        const ok = BUY.filter((q) => q.from <= S.wave), W = ok.reduce((s, q) => s + q.w, 0);
        while (b > 0.9 && list.length < 40) { let r = Math.random() * W; const q = ok.find((o) => (r -= o.w) <= 0) || ok[0]; if (q.cost > b + 0.6) { list.push('burr'); b -= 1; continue; } list.push(q.id); b -= q.cost; }
        S.queue = list; S.gap = 0; S.total = list.length;
        D.banner(`WAVE ${S.wave}`, S.wave % 5 === 0 ? 'something big is with them' : '', 2.6, 'gold'); if (S.wave > 1 && S.wave % 3 === 0) D.say('ll_wave');
        D.push({ type: 'wave', n: S.wave });
      };
      const left = () => D.foes().length + c.units.filter((u) => u.alive && u.team === M.foe).length;
      const give = (U) => {
        S.taken[U.id] = (S.taken[U.id] || 0) + 1;
        if (U.do) { me.boon = me.boon || {}; U.do(me.boon, me); me.lo.applyTo(me.p, me.boon); }
        if (U.lamp) U.lamp(S);
        if (U.weapon) { const w = me.lo.weapons.slice(); if (w.length >= 3) w.splice(me.lo.cur, 1, U.weapon); else w.push(U.weapon); me.lo.persist = false; me.lo.set(w, me.lo.pack, me.lo.cls); me.lo.select(me.lo.weapons.indexOf(U.weapon)); }
        if (U.turret) { const a = Math.random() * 6.28, x = L.x + Math.cos(a) * 9, z = L.z + Math.sin(a) * 9; const t = { nid: ++c.nid, kind: 'turret', team: M.mine, x, y: T.height(x, z), z, hp: 160, max: 160, alive: true, respawn: 0, respawnTime: 25, cool: 1, yaw: 0, pitch: 0, enabled: true, small: true, owner: null, sentry: true, i: 700 + c.turrets.length }; c.turrets.push(t); c.targets.push(t); }
        if (U.friend) { const n = ['Bram', 'Wren', 'Moth'].find((q) => !S.friends.includes(q)); if (n) { S.friends.push(n); D.match.deploy(M.mine, { name: n, named: n, kit: SQUAD[n], accent: SQUAD[n].accent, at: { ...L, yaw: 0 }, skill: 0.8, oneLife: false, fromBench: false }); } }
      };
      M.choose = (i) => { const U = S.cards && S.cards[i]; if (!U) return; give(U); S.cards = null; S.state = 'rest'; S.t = 4; };
      const deal = () => {
        const pool = UPGRADES.filter((u) => (S.taken[u.id] || 0) < u.n && !(u.id === 'friend' && S.friends.length >= 3)), out = [];
        // Now and then a new gun turns up instead.
        const guns = WEAPON_ORDER.filter((w) => !me.lo.weapons.includes(w));
        if (S.wave % 3 === 1 && guns.length) { const w = guns[Math.floor(Math.random() * guns.length)]; out.push({ id: `gun:${w}`, name: WEAPONS[w].name, desc: `${WEAPONS[w].desc} ${me.lo.weapons.length >= 3 ? 'Replaces the weapon in your hands.' : ''}`, weapon: w }); }
        if (S.thing.hp < S.thing.max * 0.45 && pool.some((u) => u.id === 'oil')) out.push(pool.find((u) => u.id === 'oil'));
        while (out.length < 3 && pool.length) { const u = pool[Math.floor(Math.random() * pool.length)]; if (!out.includes(u)) out.push(u); }
        return out;
      };
      return [{
        id: 'light', title: 'KEEP IT LIT', sub: 'embers feed the lamp', noFail: true,
        start() {
          S.lamp = { nid: ++c.nid, x: L.x, y: L.y, z: L.z, r: 24, t: 0, life: Infinity, heal: 4, team: M.mine, by: null, big: true, power: 1, onBlock: () => { S.thing.hp -= S.thing.max * 0.015; } };
          c.lamps.push(S.lamp);
          S.thing = { kind: 'objective', type: 'lamp', name: 'THE LAMP', id: 'LAMP', team: M.mine, x: L.x, y: L.y + 1.6, z: L.z, yaw: 0, he: [0.7, 1.7, 0.7], hp: 4000, max: 4000, alive: true, enabled: true, respawn: 0, respawnTime: null };
          c.targets.push(S.thing);
          D.strikes({ every: [6, 10], aim: 'any', n: 1 }); D.say(1, 'll_start');
          S.embers = c.emberCount || 0;
        },
        update(dt) {
          const E = c.emberCount || 0;
          if (E > S.embers) { S.thing.hp = Math.min(S.thing.max, S.thing.hp + (E - S.embers) * 34 * ((me.boon && me.boon.ember) || 1)); S.embers = E; }
          if (S.state !== 'pick') S.thing.hp -= S.drain * dt;
          const f = Math.max(0, S.thing.hp / S.thing.max);
          S.lamp.r = (11 + 15 * f) * S.reach; S.lamp.power = 0.45 + f * 0.7;
          if (f < 0.28 && !S.warned) { S.warned = true; D.say('ll_low'); } else if (f > 0.5) S.warned = false;
          if (S.thing.hp <= 0 || !S.thing.alive) { S.lamp.life = 0; S.lamp.t = 1; c.lamps = c.lamps.filter((l) => l !== S.lamp); D.say('ll_end'); M.lose('THE LAMP WENT OUT'); return; }
          S.t -= S.state === 'rest' ? dt : -dt;
          if (S.state === 'rest' && S.t <= 0) start();
          else if (S.state === 'wave') {
            S.gap -= dt;
            if (S.queue.length && S.gap <= 0 && left() < 16) { const got = spawn(S.queue[0]); if (got && got[0]) S.queue.shift(); S.gap = Math.max(0.5, 2.1 - S.wave * 0.07); }
            // Tidy up stragglers so a wave always ends.
            if (!S.queue.length && S.t > 34 + S.total * 2.6) { for (const u of [...c.units]) if (u.alive && u.team === M.foe && !u.boss) c.killUnit(u, null, null, false); if (left() < 3) for (const a of D.foes()) c.killActor(a, null, null, false); }
            if (!S.queue.length && left() === 0) {
              D.push({ type: 'waveClear', n: S.wave });
              if (S.wave >= waves) { M.next(); return; }
              S.thing.hp = Math.min(S.thing.max, S.thing.hp + S.thing.max * 0.1); me.health = Math.min(me.maxHealth, me.health + 40); me.lo.refill();
              S.state = 'pick'; S.cards = deal(); D.push({ type: 'pick', cards: S.cards.map((u) => ({ id: u.id, name: u.name, desc: u.desc, gun: u.weapon || null })) });
            }
          }
        },
        onEvent(e) { if (e.type === 'actorDeath' && e.actor === me) S.thing.hp -= S.thing.max * 0.07; },
        spawn: (team) => (team === M.mine ? { ...V(L.x + 5, L.z + 7, T), yaw: 0 } : null),
        goal: (a) => { if (a.team === M.mine) { const k = a.id * 2.1 + Math.floor(D.time / 11); return { ...V(L.x + Math.cos(k) * 17, L.z + Math.sin(k) * 17, T), radius: 6, hold: false }; } a.siege = S.thing; const k = a.id * 1.9; return { x: L.x + Math.cos(k) * 17, y: L.y, z: L.z + Math.sin(k) * 17, radius: 8, hold: false }; },
        hud: () => ({ title: S.wave ? `WAVE ${S.wave}` : 'GET READY', score: S.state === 'wave' ? `${left() + S.queue.length} LEFT` : S.state === 'rest' && S.wave ? 'BREATHE' : null, bar: { label: 'LAMP', frac: Math.max(0, S.thing ? S.thing.hp / S.thing.max : 1), cls: S.thing && S.thing.hp < S.thing.max * 0.3 ? 'low' : 'good' } }),
        ways: () => {
          const W = [{ x: L.x, y: L.y + 6, z: L.z, label: 'LAMP', cls: 'home' }];
          // The last few of a wave are pointed out, so nobody has to go looking.
          if (S.state === 'wave' && !S.queue.length && left() < 4) { for (const u of c.units) if (u.alive && u.team === M.foe) W.push({ x: u.p.pos.x, y: u.p.pos.y + 3, z: u.p.pos.z, label: 'LAST ONES', cls: 'enemy' }); for (const a of D.foes()) W.push({ x: a.p.pos.x, y: a.p.pos.y + 3.4, z: a.p.pos.z, label: 'LAST ONES', cls: 'enemy' }); }
          return W;
        },
      }];
    },
  };
}

// ================================================================== Ridge Trials
// gates: 'map' uses the rings already standing there, in order along `dir`.
const loop = (n, rx, rz, x = 0, z = 0, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * Math.PI * 2; return [x + Math.sin(a) * rx, z + Math.cos(a) * rz]; });
export const TRIALS = [
  { id: 'slope', name: 'The Long Slope', map: 'slope', weather: 'clear', from: 'start', gates: 'map', dir: -1, medals: [27, 33, 46] },
  { id: 'valley', name: 'Valley Run', map: 'spine', weather: 'clear', start: [0, 800, 0], gates: [[0, 700], [-52, 590], [-84, 470], [-28, 360], [54, 262], [70, 150], [24, 40], [-46, -60], [-30, -180], [30, -290], [54, -400], [16, -500]], medals: [36, 45, 62] },
  { id: 'glass', name: 'Glass Road', map: 'glass', weather: 'dusk', from: 'start', gates: 'map', dir: -1, medals: [36, 44, 60] },
  { id: 'steps', name: 'Frozen Steps', map: 'steps', weather: 'clear', from: 'lab', gates: 'map', dir: 1, medals: [28, 36, 50] },
  { id: 'highland', name: 'Highland Loop', map: 'highland', weather: 'clear', start: null, gates: loop(14, 300, 430, 0, 0, Math.PI * 0.12), loop: true, medals: [52, 66, 90] },
  { id: 'spire', name: 'Off the Spire', map: 'spire', weather: 'spire', from: 's2', gates: 'map', order: 'given', medals: [38, 48, 66] },
];
export const trialById = (id) => TRIALS.find((t) => t.id === id) || TRIALS[0];

// Put a trial's own rings on the map (before anything is drawn).
export function prepareTrial(tr, world, terrain) {
  const F = world.fields || (world.fields = { cables: [], gates: [], vents: [], pads: [] });
  if (tr.gates === 'map') { if (tr.order !== 'given') F.gates.sort((a, b) => (a.z - b.z) * tr.dir); for (const g of F.gates) { g.y += 1.6; g.r = 8.5; } return; }
  F.gates = tr.gates.map(([x, z], i) => {
    const n = tr.gates[i + 1] || (tr.loop ? tr.gates[0] : null), p = tr.gates[i - 1] || null, dx = n ? n[0] - x : x - p[0], dz = n ? n[1] - z : z - p[1];
    const ax = p && n ? n[0] - p[0] : dx, az = p && n ? n[1] - p[1] : dz;
    return { x, z, y: terrain.height(x, z) + 6, yaw: Math.atan2(-ax, -az), r: 8.5, boost: 10, n: i };
  });
  // No rings at the bottom of a pit: lift them to where the line between their neighbours runs.
  F.gates.forEach((g, i, G) => { const a = G[i - 1] || (tr.loop ? G[G.length - 1] : g), b = G[i + 1] || (tr.loop ? G[0] : g); g.y = Math.max(g.y, (a.y + b.y) / 2 - 12); });
}

export function trial(id) {
  const tr = trialById(id);
  return {
    id: `trial:${tr.id}`, kind: 'trial', trial: tr, name: tr.name, map: tr.map, role: 'attack', roleTag: 'TRIAL', weather: tr.weather, tier: 0, tickets: 99, squad: [], enemies: 0, enemySkill: 0.5, allySkill: 0.5, outro: 1.6, music: 'chase', solo: true, noFoes: true,
    brief: 'Every ring, in order, as fast as you can. Each ring gives you a shove. Miss one and it costs you two seconds.',
    stages(D, M) {
      const G = D.world.fields.gates, T = D.T, me = D.me;
      const g0 = G[0], K = D.marks, s = tr.from ? K[tr.from] : tr.start ? { ...V(tr.start[0], tr.start[1], T), yaw: tr.start[2] } : null;
      const back = s || (() => { const a = G[0], b = G[1], L = H(b.x - a.x, b.z - a.z); const x = a.x - ((b.x - a.x) / L) * 50, z = a.z - ((b.z - a.z) / L) * 50; return { ...V(x, z, T) }; })();
      const start = { x: back.x, y: back.y, z: back.z, yaw: Math.atan2(-(g0.x - back.x), -(g0.z - back.z)) };
      const R = M.race = { i: 0, t: 0, run: false, miss: 0, splits: [], rec: [], acc: 0, over: false, n: G.length };
      const px = { x: start.x, y: start.y, z: start.z };
      M.restart = () => { Object.assign(R, { i: 0, t: 0, run: false, miss: 0, splits: [], rec: [], acc: 0, over: false }); D.c.respawnActor(me, start, start.yaw); Object.assign(px, me.p.pos); D.push({ type: 'raceReset' }); };
      return [{
        id: 'race', title: tr.name.toUpperCase(), sub: 'through every ring', quiet: false, noFail: true,
        start() { M.checkpoint = start; me.p.vel.x = me.p.vel.y = me.p.vel.z = 0; D.push({ type: 'gate', i: 0, n: R.n }); },
        update(dt) {
          const p = me.p.pos;
          if (!R.run && !me.dead && H(p.x - start.x, p.z - start.z) > 5) { R.run = true; D.push({ type: 'raceGo' }); }
          if (R.run) {
            R.t += dt; R.acc += dt;
            while (R.acc >= 0.05) { R.acc -= 0.05; R.rec.push(+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), +me.p.yaw.toFixed(2)); }
          }
          const g = G[R.i];
          if (g) {
            const fx = -Math.sin(g.yaw), fz = -Math.cos(g.yaw), a = (px.x - g.x) * fx + (px.z - g.z) * fz, b = (p.x - g.x) * fx + (p.z - g.z) * fz;
            if (a <= 0 && b > 0) {
              const k = a / (a - b), cx = px.x + (p.x - px.x) * k - g.x, cy = px.y + (p.y - px.y) * k + 0.9 - g.y, cz = px.z + (p.z - px.z) * k - g.z, d = H(cx, cy, cz);
              if (d < 90) {
                const hit = d < g.r * 1.12;
                if (!hit) { R.miss++; R.t += 2; }
                R.splits.push(R.t); R.i++;
                D.push({ type: 'gate', i: R.i, n: R.n, hit, t: R.t });
                if (R.i >= R.n) { R.over = true; M.next(); return; }
              }
            }
          }
          Object.assign(px, p);
        },
        spawn: (team) => (team === M.mine ? start : null),
        hud: () => { const m = R.t <= tr.medals[0] ? 'GOLD' : R.t <= tr.medals[1] ? 'SILVER' : R.t <= tr.medals[2] ? 'BRONZE' : 'FINISH', lim = tr.medals[Math.min(2, ['GOLD', 'SILVER', 'BRONZE'].indexOf(m) < 0 ? 2 : ['GOLD', 'SILVER', 'BRONZE'].indexOf(m))]; return { title: '', score: `${R.t.toFixed(1)} s`, chips: [{ t: `${R.i}/${R.n}`, s: 'live' }, { t: m === 'FINISH' ? 'FINISH' : `${m} ${lim}`, s: `live m-${m.toLowerCase()}` }] }; },
        ways: () => { const g = G[R.i], h = G[R.i + 1]; return g ? [{ x: g.x, y: g.y, z: g.z, label: R.i === R.n - 1 ? 'FINISH' : 'RING', cls: 'gold' }, h ? { x: h.x, y: h.y, z: h.z, label: '', cls: 'next' } : null].filter(Boolean) : []; },
      }];
    },
  };
}
export const trialMedal = (tr, t) => (t <= tr.medals[0] ? 3 : t <= tr.medals[1] ? 2 : t <= tr.medals[2] ? 1 : 0);

// ================================================================== Capture the Flag
export function captureFlag({ size = 4, caps = 3, mins = 8 } = {}) {
  return {
    id: 'ctf', kind: 'ctf', name: 'Capture the Flag', place: 'The Highlands', map: 'highland', role: 'attack', roleTag: 'CTF', weather: 'clear', tier: 1, tickets: 99, allies: size - 1, enemies: size, enemySkill: 0.6, allySkill: 0.65, outro: 5, music: 'battle', foeRespawn: 6, noDefenses: true,
    brief: `Take the red flag from their roof and bring it home while yours is still there. First to ${caps}, or whoever leads after ${mins} minutes.`,
    stages(D, M) {
      const c = D.c, W = D.world.flags, T = D.T;
      const mk = (team) => ({ team, home: { ...W[team] }, x: W[team].x, y: W[team].y, z: W[team].z, at: 'home', by: null, t: 0 });
      const F = M.flags = { blue: mk('blue'), red: mk('red') }, S = M.score = { blue: 0, red: 0 };
      let left = mins * 60, sudden = false;
      const other = (t) => (t === 'blue' ? 'red' : 'blue');
      const near = (a, q, r = 3.6) => H(a.p.pos.x - q.x, a.p.pos.z - q.z) < r && Math.abs(a.p.pos.y - q.y) < 4.5;
      const home = (f) => { Object.assign(f, { x: f.home.x, y: f.home.y, z: f.home.z, at: 'home', by: null, t: 0 }); };
      const base = { blue: W.blue, red: W.red };
      return [{
        id: 'ctf', title: '', sub: 'bring it home', noFail: true,
        start() { c.enabled = false; D.strikes(null); },
        update(dt) {
          left -= dt;
          for (const f of [F.blue, F.red]) {
            if (f.by && (f.by.dead || f.by.team === f.team)) { f.at = 'dropped'; f.t = 0; f.y = T.height(f.x, f.z); D.push({ type: 'flag', what: 'drop', team: f.team, who: f.by.id }); f.by = null; }
            if (f.by) { f.x = f.by.p.pos.x; f.y = f.by.p.pos.y; f.z = f.by.p.pos.z; continue; }
            if (f.at === 'dropped') { f.t += dt; if (f.t > 20) { home(f); D.push({ type: 'flag', what: 'return', team: f.team, who: -1 }); continue; } }
            for (const a of c.actors) {
              if (a.dead || !near(a, f)) continue;
              if (a.team !== f.team) { f.by = a; f.at = 'taken'; D.push({ type: 'flag', what: 'take', team: f.team, who: a.id }); break; }
              if (f.at === 'dropped') { home(f); D.push({ type: 'flag', what: 'return', team: f.team, who: a.id }); break; }
            }
          }
          for (const t of ['blue', 'red']) {
            const f = F[other(t)], a = f.by;
            if (a && a.team === t && F[t].at === 'home' && near(a, F[t].home, 4.2)) {
              S[t]++; home(f); D.push({ type: 'flag', what: 'cap', team: f.team, who: a.id, score: { ...S } });
              if (S[t] >= caps || sudden) { M.finish(t, M.q); return; }
            }
          }
          if (left <= 0 && !sudden) { if (S.blue !== S.red) { M.finish(S.blue > S.red ? 'blue' : 'red', M.q); return; } sudden = true; left = 0; D.banner('NEXT FLAG WINS', '', 3, 'gold'); }
        },
        spawn(team) { const b = base[team]; return { x: b.x, y: b.y, z: b.z + (team === 'blue' ? -6 : 6), yaw: team === 'blue' ? 0 : Math.PI }; },
        // Half the team goes for the flag, one guards, the rest make trouble.
        goal(a) {
          const mine = F[a.team], theirs = F[other(a.team)], job = a.id % 4;
          a.focus = null;
          if (theirs.by === a) return { x: mine.home.x, y: mine.home.y, z: mine.home.z, radius: 1.5, hold: true };
          if (mine.by && (job >= 2 || H(mine.x - a.p.pos.x, mine.z - a.p.pos.z) < 180)) { a.focus = mine.by; return { x: mine.x + mine.by.p.vel.x, y: mine.y, z: mine.z + mine.by.p.vel.z, radius: 12, hold: false }; }
          if (mine.at === 'dropped' && (job >= 1)) return { x: mine.x, y: mine.y, z: mine.z, radius: 1, hold: true };
          if (theirs.by && theirs.by.team === a.team) { const q = theirs.by.p.pos; return { x: q.x + Math.cos(a.id * 2) * 13, y: q.y, z: q.z + Math.sin(a.id * 2) * 13, radius: 7, hold: false }; }
          if (job === 3) return M.wanderAround(a, mine.home, 18, 9);
          if (job === 2) { const e = M.chase(a); if (e) return e; }
          return { x: theirs.x, y: theirs.y, z: theirs.z, radius: 1.2, hold: true };
        },
        hud: () => { const st = (f) => (f.at === 'home' ? 'live' : f.at === 'taken' ? 'armed' : 'done'); return { role: 'CTF', timer: sudden ? null : Math.max(0, left), title: `${S[M.mine]} : ${S[M.foe]}`, chips: [{ t: 'OURS', s: st(F[M.mine]) }, { t: 'THEIRS', s: st(F[M.foe]) }] }; },
        ways() {
          const me = D.me, o = F[M.mine], t = F[M.foe], out = [];
          if (t.by === me) out.push({ x: o.home.x, y: o.home.y + 4, z: o.home.z, label: o.at === 'home' ? 'BRING IT HOME' : 'WAIT FOR OUR FLAG', cls: 'home' });
          else out.push({ x: t.x, y: t.y + 4, z: t.z, label: t.by ? 'COVER THEM' : 'THEIR FLAG', cls: 'enemy' });
          if (o.at !== 'home') out.push({ x: o.x, y: o.y + 4, z: o.z, label: o.by ? 'STOP THEM' : 'TOUCH OUR FLAG', cls: 'armedwp' });
          return out;
        },
      }];
    },
  };
}

// ================================================================== contracts
export const MUTATORS = {
  thin: { name: 'Thin Air', desc: 'Everyone\'s jets are a third weaker.', boon: { jet: 0.68 } },
  feather: { name: 'Feather Day', desc: 'Gravity is a third lighter.', grav: 0.66 },
  hail: { name: 'Hail', desc: 'The Overcast strikes three times as often.', hail: true },
  glass: { name: 'Glass Bones', desc: 'All damage is up by 60%, both ways.', dmg: 1.6 },
  ice: { name: 'Black Ice', desc: 'Every slope is ice. Nobody can stop.', ice: true },
  herd: { name: 'Herd Season', desc: 'Half as many machines again.', herd: 1.5 },
  last: { name: 'No Stretcher', desc: 'You can only be knocked out twice.', lives: 2 },
  hurry: { name: 'Fast Hands', desc: 'Everyone fires 30% faster.', boon: { refire: 0.7 } },
  white: { name: 'Whiteout', desc: 'A blizzard. Nobody sees far.', weather: 'snow' },
};
const TITLES = { raid: ['Broken Relay', 'Loose Wires', 'A Short Fuse', 'Noise Complaint'], hold: ['Hold the Door', 'One More Hour', 'Lights On', 'Night Shift'], convoy: ['Special Delivery', 'Runaway Freight', 'No Refunds'], hunt: ['Big Game', 'Three Legs Bad', 'Table for One'], courier: ['Rush Order', 'Hot Potato', 'Downhill Post'], vigil: ['Five Waves', 'A Long Evening', 'Keep It Lit'] };
const PLACES = { raid: ['spine'], hold: ['ridge', 'candle'], convoy: ['glass'], hunt: ['ridge', 'crash', 'candle'], courier: ['slope', 'steps'], vigil: ['ridge', 'crash', 'candle'] };

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Three jobs a day, the same for everybody.
export function contractsFor(day = dayKey()) {
  let h = 2166136261; for (const ch of day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const R = mulberry32(h >>> 0), pick = (L) => L[Math.floor(R() * L.length)], kinds = Object.keys(TITLES), out = [];
  for (let i = 0; i < 3; i++) {
    const kind = kinds.splice(Math.floor(R() * kinds.length), 1)[0], muts = [], pool = Object.keys(MUTATORS).filter((m) => !(kind === 'vigil' && (m === 'last' || m === 'white')) && !(m === 'herd' && !['hunt', 'vigil', 'hold'].includes(kind)));
    for (let k = 0; k < 1 + (i === 2 ? 1 : 0); k++) muts.push(pool.splice(Math.floor(R() * pool.length), 1)[0]);
    out.push({ id: `${day}:${i}`, i, day, kind, name: pick(TITLES[kind]), map: pick(PLACES[kind]), sector: Math.floor(R() * 3), role: R() < 0.5 ? 'attack' : 'defend', muts, pay: 35 + muts.length * 15 + i * 10 });
  }
  return out;
}
const JOB = {
  raid: (C) => ({ role: C.role, tickets: C.role === 'attack' ? 30 : 18, allies: 3, enemies: 4, startSector: C.sector, lastSector: C.sector, bonus: 0, weather: 'overcast', text: C.role === 'attack' ? 'Break both relays in one sector of Spine Valley.' : 'Hold one sector of Spine Valley until their tickets run out.' }),
  hold: () => ({ role: 'defend', tickets: 7, squad: ['Bram', 'Moth'], enemies: 0, weather: 'overcast', text: 'Keep at least one relay standing for two and a half minutes.', stages: (D, M) => [holdStage(D, M, { secs: 150, onStart: () => { D.pressure({ alive: 4, total: 60, every: 3, first: 3, mix: { bulwark: 0.14, reaver: 0.12 } }); D.every(40, () => { if (M.state !== 'play') return false; D.units('burr', 3, D.far(D.marks.foes)); return true; }); } })] }),
  convoy: () => ({
    role: 'attack', tickets: 8, squad: ['Wren', 'Bram'], enemies: 3, allyDmg: 0.75, weather: 'dusk', text: 'Shoot the engines off a convoy before it leaves the canyon.',
    stages: (D, M) => {
      let s = null, w = 0;
      return [huntStage(D, M, {
        title: 'STOP THE CONVOY', sub: 'three engines',
        list: () => { const P = D.marks.convoy; s = D.c.spawnUnit('sledge', M.foe, P[0].x, null, P[0].z, { path: P, speedMax: 14, skill: D.k.skill }); D.boss(s, 'CONVOY SLEDGE', () => `${s.engines.filter((e) => !e.broken).length} engines left`, () => s.engines.reduce((q, e) => q + e.hp, 0) / s.engines.reduce((q, e) => q + e.max, 0)); return [s]; },
        with: {
          update() { if (!s) return; if (s.engines.every((e) => e.broken)) { D.boss(null); M.next(); return; } if (s.done) { w += 1 / 60; if (w > 15) M.lose('IT GOT AWAY'); } },
          ways: () => (s && s.parts ? s.parts.filter((q) => q.link).slice(0, 1).map((q) => ({ x: q.x, y: q.y + 2.4, z: q.z, label: 'ENGINE', cls: 'enemy' })) : []),
          spawn: (team, a) => { if (!s) return null; const N = D.world.nav, z = Math.min(842, s.p.pos.z + (team === M.mine ? 95 : 40)); return { ...V(N.mid(z) + (a && a.id % 2 ? 9 : -9), z, D.T), yaw: 0 }; },
          goal: (a) => { if (!s) return null; const Y = s.p.yaw; return { ...V(s.p.pos.x + Math.sin(Y) * 28 + (a.id % 3 - 1) * 9, s.p.pos.z + Math.cos(Y) * 28, D.T), radius: 9, hold: false }; },
        },
      })];
    },
  }),
  hunt: () => ({ role: 'defend', tickets: 6, squad: ['Bram'], enemies: 0, weather: 'dusk', text: 'A Harrow has been seen. Bring it down, and whatever is with it.', stages: (D, M) => [huntStage(D, M, { title: 'BRING IT DOWN', sub: 'legs first, then the core', label: 'HARROW', list: () => { const F = D.marks.foes, u = D.units('harrow', 1, V(F[0].x * 0.4, F[0].z * 0.4, D.T), { exact: true, spread: 0 }); D.boss(u[0], 'HARROW', () => 'break a leg, then hit the core'); D.pressure({ alive: 2, total: 8, every: 9, first: 6, mix: { bulwark: 0.3 } }); D.every(22, () => { if (M.state !== 'play') return false; D.drop('shrike', 2); return true; }); return u; } })] }),
  courier: (C) => ({
    role: 'attack', tickets: 6, squad: ['Wren'], enemies: 0, weather: 'overcast', text: 'Carry a Spire core to the bottom before the Overcast works out who has it.',
    stages: (D, M) => {
      const P = D.world.path, top = C.map === 'slope' ? D.marks.start : D.marks.rest, end = C.map === 'slope' ? D.marks.end : D.marks.pad; let next = 2;
      return [carryStage(D, M, {
        at: { x: top.x + 6, z: top.z + (C.map === 'slope' ? -14 : 10) }, to: end, r: 14, label: 'DELIVER IT',
        onStart: () => { M.checkpoint = { ...top }; D.pressure({ alive: 3, total: 20, every: 5, first: 6, at: [0.35, 0.55, 0.75].map((k) => { const q = pathAt(makePath(P), makePath(P).total * k); return V(q.x + 26, q.z, D.T); }), mix: { reaver: 0.3 } }); },
        onTick: (t, g) => { next -= 1 / 60; if (g.by && next <= 0) { next = 2.1; const v = g.by.p.vel; D.c.strikeAt(g.x + v.x * 1.5, g.z + v.z * 1.5, { warn: 1.6 }); } },
        with: { spawn: (team) => { const g = D.c.cargo; if (!g || team !== M.mine) return null; const Q = makePath(P), q = pathAt(Q, Math.max(0, pathPos(Q, g.x, g.z) - 40)); return { ...V(q.x, q.z, D.T), yaw: Math.atan2(-q.tx, -q.tz) }; } },
      })];
    },
  }),
  vigil: (C) => ({ ...lastLight(C.map, { waves: 5 }), text: 'Keep the lamp lit for five waves.' }),
};
export function contract(C) {
  const J = JOB[C.kind](C), wx = C.muts.map((m) => MUTATORS[m].weather).find(Boolean), lives = C.muts.map((m) => MUTATORS[m].lives).find(Boolean);
  return {
    enemySkill: 0.62, allySkill: 0.75, tier: 2, outro: 5, music: 'battle', ...J, id: C.id, kind: 'contract', contract: C, job: C.kind, name: C.name, map: C.map, muts: C.muts, roleTag: 'CONTRACT', brief: J.text,
    weather: wx || J.weather, tickets: lives && J.stages && C.kind !== 'vigil' ? lives : J.tickets,
    script(D) { if (J.script) J.script(D); D.once('end', null, (e) => { D.calm(true); if (e.winner === D.match.humanTeam) D.say(0.8, 'co_end'); }); if (C.kind !== 'vigil') D.say(1, 'co_start'); },
  };
}

// Bend the rules of a match (contracts). Called once by the match, then every frame.
export function applyMutators(match, ids) {
  const L = ids.map((m) => MUTATORS[m]).filter(Boolean), c = match.c;
  const G = L.map((m) => m.grav).find(Boolean) || null, hail = L.some((m) => m.hail), ice = L.some((m) => m.ice), dmg = L.map((m) => m.dmg).find(Boolean) || 1, herd = L.map((m) => m.herd).find(Boolean) || 1, seen = new WeakSet();
  if (herd > 1 && match.director) match.director.k = { ...match.director.k, n: match.director.k.n * herd };
  if (hail) { c.overcast = true; const S = c.strikeCfg; c.strikeCfg = { ...S, every: S.every.map((v) => v / 3) }; }
  return () => {
    if (hail && c.strikeT > 3) c.strikeT = 3 * Math.random();
    for (const a of c.actors) {
      if (G) a.p.gravMul = G;
      if (ice && a.p.grounded) a.p.ice = 0.15;
      if (seen.has(a)) continue;
      seen.add(a);
      for (const m of L) if (m.boon) { a.boon = { ...(a.boon || {}) }; for (const k of Object.keys(m.boon)) a.boon[k] = (a.boon[k] || 1) * m.boon[k]; }
      if (dmg !== 1) { a.dmgIn = (a.dmgIn ?? 1) * dmg; }
      a.lo.applyTo(a.p, a.boon);
    }
  };
}
