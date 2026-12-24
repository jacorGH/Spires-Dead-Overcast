// The campaign: ten missions in four acts. What happens, when, and to whom.
// The words are in js/story/<language>.js; the rules are in rush.js and
// stages.js; director.js is the toolbox the scripts use (the `D` below).
//
//   map      which battlefield (maps.js, or 'spine' for Spine Valley)
//   tier     what the Wardens carry (match.js, FOE_KITS)
//   tickets  Rush: the attackers' tickets. Story stages: how many times you may be knocked out
//   outro    seconds between winning and the results, for the last lines

import { holdChip, armStage, holdStage, carryStage, protectStage, huntStage, reachStage, escapeStage, waitStage, makeCargo, makePath, pathAt, pathPos } from './stages.js';

const H = Math.hypot;
const V = (x, z, T, up = 0) => ({ x, y: T.height(x, z) + up, z });

// A squad mate who skis ahead of you along a path instead of beside you.
function guide(D, M, path, ahead = 34) {
  const P = makePath(path);
  return (a) => {
    if (a.team !== M.mine) return null;
    const L = M.lead();
    if (!L) return null;
    const s = pathPos(P, L.p.pos.x, L.p.pos.z), me = pathPos(P, a.p.pos.x, a.p.pos.z);
    const gap = me - s;
    if (gap > ahead + 26) { const q = pathAt(P, s + ahead); return { ...V(q.x, q.z, D.T), radius: 16, hold: true }; }   // too far: wait up
    const q = pathAt(P, Math.min(P.total, s + ahead + 30));
    return { ...V(q.x + (a.id % 2 ? 7 : -7), q.z, D.T), radius: 4, hold: true };
  };
}

// Tickets running low, once. `mine`: whose tickets are being counted.
function lowTickets(D, id, frac) {
  let done = false;
  D.on('actorDeath', () => { const M = D.mode; if (!done && M.tickets <= M.maxTickets * frac) { done = true; D.say(id); } });
}
// The last lines, whichever way it went.
function ending(D, win, lose) { D.once('end', null, (e) => { D.calm(true); D.boss(null); for (const f of D.flows) if (f.stop) f.stop(); if (e.winner === D.match.humanTeam) win(); else D.say(lose); }); }

export const MISSIONS = [
  // ================================================================== 0
  {
    id: 0, act: 0, map: 'slope', role: 'attack', roleTag: 'TRAINING', weather: 'overcast', tier: 0, tickets: 99, fuse: 9, squad: ['Wren'], enemies: 0,
    enemySkill: 0.4, allySkill: 0.9, outro: 6, cutBefore: 'intro', music: 'calm',
    stages(D, M) {
      const T = D.T, W = D.world, path = W.path, go = guide(D, M, path), G = D.marks.train;
      const at = (z) => { let b = path[0]; for (const q of path) if (Math.abs(q.z - z) < Math.abs(b.z - z)) b = q; return V(b.x, b.z, T); };
      const L = D.marks.lodge, A = M.objs[0];
      const south = path.filter((q) => q.z <= -262);
      const cp = (z) => { M.checkpoint = { ...at(z), yaw: 0 }; };
      return [
        reachStage(D, M, { id: 'walk', title: 'COME TO THE EDGE', to: at(792), r: 9, label: 'HERE', onStart: () => { D.say('m0_walk', 5.5, 'm0_walk2'); D.hint('move'); }, with: { goal: () => ({ ...at(784), radius: 6, hold: true }) } }),
        reachStage(D, M, {
          id: 'ski', title: 'SKI', sub: 'tap SKI and point downhill', to: at(322), r: 40, label: 'DOWNHILL', high: 60,
          onStart: () => { cp(784); D.say('m0_ski'); D.hint('ski'); let n = 0; D.on('gate', () => { if (M.stage.id !== 'ski') return; n++; if (n === 1) D.say('m0_ski2'); if (n === 2) D.say('m0_gate'); if (n === 4) D.say('m0_fast'); }); },
          with: { goal: go, ways: () => { const p = D.me.p.pos, g = G.find((q) => q.z < p.z - 4); return g ? [{ x: g.x, y: g.y, z: g.z, label: 'THROUGH THE RING', cls: 'home' }] : []; } },
        }),
        reachStage(D, M, { id: 'jump', title: 'JUMP THE GAP', sub: 'hold JET before the edge', to: at(150), r: 60, high: 90, label: 'JET ACROSS', onStart: () => { cp(330); D.say('m0_jet', 4, 'm0_jet2'); D.hint('jet'); }, with: { goal: go } }),
        huntStage(D, M, {
          id: 'balloons', title: 'POP THE BALLOONS', sub: 'hold FIRE to draw, let go to shoot', label: 'POP',
          onStart: () => { M.checkpoint = { ...L, yaw: 0 }; D.say('m0_shoot', 4, 'm0_shoot2'); D.hint('fire'); },
          list: () => [[-22, 10, 9], [16, -4, 12], [-6, -34, 15], [30, -26, 10], [-34, -20, 17]].map(([x, z, up]) => D.c.spawnUnit('balloon', M.foe, L.x + x, T.height(L.x + x, L.z + z) + up, L.z + z)),
          onDone: () => D.say('m0_shoot3'), with: { goal: () => ({ x: L.x + 12, y: L.y, z: L.z + 10, radius: 5, hold: true }) },
        }),
        armStage(D, M, {
          id: 'arm', sector: 0, onStart: () => { D.say('m0_arm'); D.hint('arm'); D.once('armed', null, () => D.say('m0_arm2')); }, onDone: () => D.say('m0_arm3'),
          with: { title: 'BREAK THE RELAY', sub: 'stand on the deck to arm it', goal: () => ({ x: A.x + 18, y: A.y, z: A.z + 20, radius: 5, hold: true }) },
        }),
        reachStage(D, M, {
          id: 'lift', title: 'RIDE THE LIFT', sub: 'skis on, land on the cable', to: at(-270), r: 90, high: 200, label: 'RIDE THE CABLE',
          onStart: () => { D.say('m0_lift', 3.5, 'm0_lift2'); D.hint('grind'); },
          with: { goal: go, ways: () => { const me = D.me.p, up = me.grind || me.pos.z < -120, q = up ? at(-300) : W.fields.pads[0]; return [{ x: q.x, y: q.y + (up ? 12 : 2.5), z: q.z, label: up ? 'HOLD ON' : 'JUMP PAD', cls: 'gold' }]; } },
        }),
        escapeStage(D, M, {
          id: 'run', kind: 'strikes', path: south, title: 'RUN', sub: 'to the shelter at the bottom', v0: 10, speed: 25, lead: 160, width: 100, barLabel: 'THE OVERCAST',
          onStart: () => { M.checkpoint = { ...at(-290), yaw: 0 }; D.sky('overcast', 2); D.shake(0.5, 1); D.music('chase'); D.say('m0_hum', 3, 'm0_run', 4, 'm0_run2', 9, 'm0_run3'); D.hint('run'); },
          with: { goal: go },
        }),
      ];
    },
    script(D) {
      D.strikes(null);
      D.on('actorDeath', (e) => { if (e.actor === D.me) D.say('m0_fall'); });
      ending(D, () => D.say(0.8, 'm0_end'), 'm0_fall');
    },
  },

  // ================================================================== 1
  {
    id: 1, act: 1, map: 'spine', role: 'attack', weather: 'overcast', tier: 0, tickets: 70, squad: ['Wren', 'Bram', 'Moth'], allies: 3, enemies: 4, enemySkill: 0.45, allySkill: 0.65, outro: 5, music: 'battle',
    squadKits: { Wren: { weapons: ['shard', 'xbow'] }, Bram: { weapons: ['shard', 'xbow'] }, Moth: { weapons: ['xbow', 'shard'] } },
    script(D) {
      D.strikes({ every: [7, 12], aim: 'any' });
      D.say(1.5, 'm1_start', 4.5, 'm1_start2');
      D.once('armed', null, () => D.say('m1_arm'));
      D.once('objDestroyed', null, () => D.say('m1_first'));
      D.on('sector', (e) => {
        if (e.sector === 1) {
          D.say('m1_s2');
          D.after(16, () => { D.say('m1_shrike', 4.5, 'm1_shrike2'); D.drop('shrike', 2); D.every(38, () => { if (D.mode.sector > 2 || D.mode.state !== 'play') return false; if (D.c.livingUnits(D.match.enemyTeam, 'shrike').length < 2) D.drop('shrike', D.mode.sector > 1 ? 2 : 1); return true; }); });
        }
        if (e.sector === 2) {
          D.say('m1_s3', 6, 'm1_listen', 4, 'm1_listen2');
          D.strikes({ every: [4.5, 7.5], aim: D.match.humanTeam });
          D.after(24, () => { D.say('m1_lantern', 4, 'm1_lantern2'); D.drop('lantern', 1, { up: 60, exact: true }); });
        }
      });
      lowTickets(D, 'm1_low', 20 / 70);
      ending(D, () => { D.strikes(null); D.say(1, 'm1_end'); }, 'm1_lose');
    },
  },

  // ================================================================== 2
  {
    id: 2, act: 1, map: 'spine', role: 'defend', weather: 'snow', tier: 1, tickets: 30, squad: ['Wren', 'Bram', 'Moth', 'Tarn'], allies: 4, enemies: 5, enemySkill: 0.42, allySkill: 0.74, outro: 5, music: 'battle', armTime: 4.5, fuse: 26, bonus: 6,
    star2: { text: 'Keep them off the last sector', test: (mode) => mode.sector < 2 },
    script(D) {
      const M = D.mode;
      // Things happen after so many of them have fallen, whoever is winning.
      let gone = 0;
      D.on('actorDeath', (e) => { if (e.actor.team === D.match.enemyTeam) gone++; });
      const left = (f, fn) => { let done = false; D.on('actorDeath', () => { if (!done && M.state === 'play' && gone >= M.maxTickets * (1 - f)) { done = true; fn(); } }); };
      D.strikes(null);
      D.say(1.5, 'm2_start', 5, 'm2_start2');
      D.once('armed', null, () => D.say('m2_armed'));
      D.once('disarmed', null, () => D.say('m2_disarm'));
      left(0.88, () => { D.foe({ kind: 'bulwark', at: M.sectors[M.sector].att }); D.after(5, () => D.say('m2_bulwark')); });
      left(0.72, () => {
        D.say('m2_kase1', 4.5, 'm2_kase2', 4.5, 'm2_kase3', 6, 'm2_tarn1', 4, 'm2_tarn2');
        D.after(23, () => {
          const t = D.who('Tarn'); if (!t || M.state !== 'play') return;
          if (t.dead) { const s = M.spawnFor(t.team); D.c.respawnActor(t, s, s.yaw); }
          t.named = null;                                   // his name comes off the squad list
          D.retreat([t], V(120, 640, D.T));
          D.say('m2_wren', 4, 'm2_varga');
        });
      });
      left(0.42, () => {
        D.say('m2_harrow', 5, 'm2_harrow2', 7, 'm2_harrow3');
        D.after(5, () => {
          if (M.state !== 'play') return;
          const s = M.sectors[M.sector].att, u = D.units('harrow', 1, V(s.x + 26, s.z, D.T), { exact: true, spread: 0 })[0];
          D.boss(u, 'HARROW', () => 'break a leg, then hit the core');
          D.siegeWalk(u, () => M.live);
          D.shake(0.4); D.music('boss');
          D.cine({ on: u.nid, secs: 3.2, from: [24, 3, -26], to: [17, 5, -21], look: [0, 6, 0], look2: [0, 9, 0], fov: 62, title: 'HARROW', sub: 'break a leg, then hit the core' });
          u.onDeath = () => { D.say('m2_harrowdown'); D.boss(null); D.music('battle'); M.tickets = Math.max(1, M.tickets - 3); };
        });
      });
      left(0.16, () => D.say('m2_low'));
      ending(D, () => D.say(1, 'm2_end'), 'm2_lose');
    },
  },

  // ================================================================== 3
  {
    id: 3, act: 1, map: 'spine', role: 'attack', weather: 'overcast', tier: 2, tickets: 75, squad: ['Wren', 'Bram', 'Moth'], allies: 3, enemies: 5, enemySkill: 0.54, allySkill: 0.8, outro: 17, cutAfter: 'light', music: 'battle', sky: { tear: true, cloudX: 0, cloudZ: -600 },
    script(D) {
      const M = D.mode, ridge = [[-60, 150], [90, 168], [-170, 130], [30, -300], [-90, -320], [130, -290]];
      D.strikes({ every: [5, 8.5], aim: 'any' });
      D.say(1.5, 'm3_start', 5, 'm3_start2');
      const snipers = (from) => D.pressure({ alive: 1, total: 40, every: 16, first: 9, at: ridge.slice(from, from + 3).map(([x, z]) => V(x, z, D.T)), spec: { kind: 'longsight', goal: null } });
      let F = snipers(0);
      D.after(14, () => D.say('m3_snipe'));
      D.on('sector', (e) => {
        F.stop();
        if (e.sector === 1) {
          D.say('m3_s2'); F = snipers(3);
          D.after(12, () => {
            const u = D.units('harrow', 1, V(20, -170, D.T), { exact: true, spread: 0 })[0];
            u.goal = { x: 10, z: -96 }; u.hp = u.max = u.max * 0.7;
            D.say('m3_harrow'); D.boss(u, 'HARROW', () => 'break a leg, then hit the core'); D.music('boss');
            u.onDeath = () => { D.boss(null); D.music('battle'); };
          });
        }
        if (e.sector === 2) { D.say('m3_s3', 5, 'm3_kase', 6, 'm3_react'); D.strikes({ every: [3.6, 6.5], aim: D.match.humanTeam }); D.drop('shrike', 3); D.music('boss'); }
      });
      D.on('objDestroyed', (e) => { if (e.obj.type === 'fortress') { D.flags.anchor = true; D.shake(1.2, 1); } });
      ending(D, () => {
        // The first sunlight in eleven years.
        D.strikes(null); D.music('sun');
        for (const u of D.c.units) if (u.alive && u.team === D.match.enemyTeam) u.frozen = true;
        D.shake(1, 1); D.sky('sunbreak', 7, true);
        const f = M.objs.find((o) => o.type === 'fortress') || M.objs[0], g = D.T.height(f.x + 125, f.z + 253);
        D.after(1, () => D.cine(
          { secs: 3.4, from: [f.x + 130, g + 8, f.z + 260], to: [f.x + 118, g + 12, f.z + 248], look: [f.x, f.y + 16, f.z], look2: [f.x, f.y + 58, f.z], fov: 62 },
          { secs: 10.4, from: [f.x + 210, f.y + 72, f.z + 350], to: [f.x + 60, f.y + 34, f.z + 270], look: [f.x, f.y + 105, f.z], look2: [f.x, f.y + 72, f.z], fov: 60 }));
        D.say(1.2, 'm3_break', 4.5, 'm3_light', 3, 'm3_light2', 3.6, 'm3_light3');
      }, 'm3_lose');
    },
  },

  // ================================================================== 4
  {
    id: 4, act: 2, map: 'ridge', role: 'defend', roleTag: 'HOLD', weather: 'sunbreak', tier: 2, tickets: 10, squad: ['Wren', 'Bram', 'Moth'], enemies: 0, enemySkill: 0.62, allySkill: 0.75, outro: 6, music: 'hold', armTime: 5, fuse: 30, sky: { cloudHole: 330, cloudX: 10, cloudZ: 60 },
    stages(D, M) {
      const L = D.world.light, S = D.flags, F = D.marks.foes, c = D.c;
      const set = (r) => { L.r = r; c.strikeCfg.safe = L; };
      const did = {};
      const once = (k, on, fn) => { if (on && !did[k]) { did[k] = true; fn(); } };
      let flow = null;
      return [holdStage(D, M, {
        secs: 285,
        onStart: () => {
          set(340); D.strikes({ every: [3, 5.5], n: 2, aim: 'any', spread: 60, safe: L });
          D.say(1.5, 'm4_start', 5, 'm4_start2');
          flow = D.pressure({ alive: 4, total: 60, every: 3.4, first: 4, mix: { bulwark: 0.16, longsight: 0.08 } });
        },
        onTick: (e, left) => {
          set(340 - 130 * Math.min(1, e / 285));
          once('lift', e > 24, () => D.say('m4_lift'));
          once('shrike', e > 58, () => { D.say('m4_shrike'); D.drop('shrike', 3); });
          once('edge', e > 92, () => D.say('m4_edge'));
          // Half time: everybody stops and looks up.
          once('calm', e > 128, () => {
            flow.on = false; D.calm(true); S.calm = true; D.music('sun');
            D.say('m4_calm1', 3.4, 'm4_calm2', 4, 'm4_calm3', 4, 'm4_calm4', 5, 'm4_calm5');
          });
          once('over', e > 150, () => {
            S.calm = false; D.music('boss'); D.shake(0.6, 0.7);
            D.say('m4_over1', 3.4, 'm4_over2', 5, 'm4_kase');
            D.drop('shrike', 3); D.units('burr', 4, F[0]); D.units('burr', 3, F[1]);
            D.after(5, () => { const L2 = D.foes(); for (const a of L2) a.calm = false; D.retreat(L2, { x: 60, z: -720 }); });
          });
          once('burr', e > 163, () => D.say('m4_burr'));
          for (const t of [176, 192, 208, 226, 243, 259]) once(`w${t}`, e > t, () => { D.units('burr', 3, D.far(F, 120)); if (t % 4 === 0) D.drop('shrike', 2); });
          once('harrow', e > 200, () => {
            const u = D.units('harrow', 1, F[0], { exact: true, spread: 0, set: { walk: 7.5 } })[0];
            D.say('m4_harrow'); D.boss(u, 'HARROW', () => 'burning in the light'); D.siegeWalk(u, () => M.live, 55);
            u.onDeath = () => D.boss(null);
          });
          once('last', left < 60, () => D.say('m4_last'));
          for (const u of c.units) if (u.kind === 'harrow' && u.alive && H(u.p.pos.x - L.x, u.p.pos.z - L.z) < L.r) u.hp = Math.max(60, u.hp - 5 * 0.0167);
        },
        onDone: () => { for (const u of [...c.units]) if (u.alive && u.team === M.foe) c.killUnit(u, null, null, false); },
        with: {
          goal: (a) => (S.calm && a.team === M.mine ? { ...V(a.p.pos.x, a.p.pos.z, D.T), radius: 9, hold: true } : null),
          sub: 'stay inside the light',
        },
      })];
    },
    script(D) { ending(D, () => { D.strikes(null); D.music('sun'); D.say(1.2, 'm4_end'); }, 'm4_lose'); },
  },

  // ================================================================== 5
  {
    id: 5, act: 2, map: 'glass', role: 'attack', roleTag: 'CHASE', weather: 'fog', tier: 3, tickets: 9, squad: ['Wren', 'Bram', 'Moth'], enemies: 3, enemySkill: 0.62, allySkill: 0.78, allyDmg: 0.45, outro: 5, music: 'chase',
    stages(D, M) {
      const c = D.c, T = D.T, K = D.marks;
      let sled = null, hold = 0, next = 2.5, waitT = 0;
      const wreck = () => (sled ? { x: sled.p.pos.x + 6, z: sled.p.pos.z + 6 } : { x: D.world.nav.mid(40) + 6, z: 46 });   // carrying on from here: the sledge is already gone
      const behind = () => { const s = sled.p; return { x: s.pos.x + Math.sin(s.yaw) * 30, z: s.pos.z + Math.cos(s.yaw) * 30 }; };
      return [
        huntStage(D, M, {
          id: 'chase', title: 'CATCH THE CONVOY', sub: 'shoot off its three engines', label: 'ENGINES',
          list: () => {
            const P = K.convoy, a = P[0];
            sled = c.spawnUnit('sledge', M.foe, a.x, null, a.z, { path: P, speedMax: 16 * (D.k.chase * 0.5 + 0.55), skill: D.k.skill });
            sled.p.yaw = Math.atan2(-(P[1].x - a.x), -(P[1].z - a.z));
            let n = 0;
            sled.onPart = () => { n++; D.say(['m5_eng1', 'm5_eng2', 'm5_eng3'][n - 1]); if (n === 3) sled.invuln = true; };
            D.boss(sled, 'CONVOY SLEDGE', () => `${sled.engines.filter((e) => !e.broken).length} engines left`, () => sled.engines.reduce((s, e) => s + e.hp, 0) / sled.engines.reduce((s, e) => s + e.max, 0));
            return [sled];
          },
          onStart: () => { D.strikes({ every: [7, 12], aim: 'any' }); D.say(1, 'm5_start', 4.5, 'm5_start2'); D.after(26, () => { if (M.stage.id === 'chase') { D.say('m5_shrike'); D.drop('shrike', 3); } }); },
          onTick: () => {
            if (!sled || !sled.alive) return;
            if (sled.wp > sled.path.length * 0.68 && !D.flags.far) { D.flags.far = true; D.say('m5_far'); }
            if (sled.done) { waitT += 1 / 60; if (waitT > 24) M.lose('THE CONVOY GOT AWAY'); }
          },
          with: {
            update() {
              if (this.t > 0.2) {
                const e = sled && sled.engines.some((q) => !q.broken);
                if (sled && !e && sled.sp < 1.5) { D.boss(null); M.next(); return; }
              }
              D.flags.tick && D.flags.tick();
              if (sled && sled.wp > sled.path.length * 0.68 && !D.flags.far) { D.flags.far = true; D.say('m5_far'); }
              if (sled && sled.done) { waitT += 1 / 60; if (waitT > 24) M.lose('THE CONVOY GOT AWAY'); }
            },
            ways: () => (sled ? (sled.parts || []).filter((q) => q.link).map((q) => ({ x: q.x, y: q.y + 2.4, z: q.z, label: 'ENGINE', cls: 'enemy' })).slice(0, 1) : []),
            goal: (a) => { if (!sled) return null; const b = behind(); return a.team === M.mine ? { ...V(b.x + (a.id % 3 - 1) * 9, b.z, T), radius: 8, hold: false } : { ...V(b.x + (a.id % 3 - 1) * 12, b.z + 24, T), radius: 14, hold: false }; },
            // Come back in ahead of where you fell, not at the top of the canyon.
            spawn: (team, a) => { if (!sled) return null; const s = sled.p, k = team === M.mine ? 95 : 40, N = D.world.nav, z = Math.min(842, s.pos.z + k); return { ...V(N.mid(z) + (a && a.id % 2 ? 9 : -9), z, T), yaw: 0 }; },
          },
        }),
        carryStage(D, M, {
          id: 'core', at: { get x() { return wreck().x; }, get z() { return wreck().z; } }, to: K.pad, r: 12, label: 'LANDING PAD',
          onStart: () => { D.boss(null); D.music('battle'); D.pressure({ alive: 4, total: 26, every: 4, first: 5, at: [V(D.world.nav.mid(-380) + 26, -400, T), V(D.world.nav.mid(-560), -590, T), V(D.world.nav.mid(60) - 24, 60, T)], mix: { reaver: 0.25 } }); },
          onPick: () => { if (!D.flags.core) { D.flags.core = true; D.say('m5_core', 4, 'm5_core2', 3.5, 'm5_core3', 7, 'm5_throw', 10, 'm5_kase'); D.shake(0.3, 0.6); } hold = 0; },
          // It knows who is holding it: the longer one person carries, the closer the strikes.
          onTick: (t, g) => {
            const dt = 1 / 60;
            if (g.by) hold += dt; else hold = Math.max(0, hold - dt * 2);
            next -= dt * (1 + Math.min(1.6, hold / 9)) / D.k.strike;
            if (g.by && next <= 0) {
              next = 2.6;
              const v = g.by.p.vel, off = Math.max(2, 13 - hold);
              c.strikeAt(g.x + v.x * 1.55 + (Math.random() - 0.5) * off, g.z + v.z * 1.55 + (Math.random() - 0.5) * off, { warn: 1.7 });
            }
            if (g.z < -580 && !D.flags.gate) { D.flags.gate = true; D.say('m5_gate'); }
          },
          with: { spawn: (team, a) => { const g = c.cargo; if (!g || team !== M.mine) return null; const z = Math.min(842, g.z + 60), N = D.world.nav; return { ...V(N.mid(z) + (a && a.id % 2 ? 8 : -8), z, T), yaw: 0 }; } },
        }),
      ];
    },
    script(D) { ending(D, () => { D.strikes(null); D.say(0.8, 'm5_end'); }, 'm5_lose'); },
  },

  // ================================================================== 6
  {
    id: 6, act: 2, map: 'crash', role: 'defend', roleTag: 'PROTECT', weather: 'dusk', tier: 3, tickets: 9, squad: ['Bram', 'Moth'], enemies: 0, enemySkill: 0.68, allySkill: 0.8, outro: 10, cutAfter: 'dusk', music: 'hold',
    stages(D, M) {
      const c = D.c, K = D.marks, F = K.foes, did = {}, O = M.objs[0], T = D.T;
      const once = (k, on, fn) => { if (on && !did[k]) { did[k] = true; fn(); } };
      let f1 = null, f2 = null;
      return [
        protectStage(D, M, {
          target: O, secs: 225, label: 'WREN', barLabel: "WREN'S LIFT",
          onStart: () => {
            D.strikes(null); D.say(1.2, 'm6_start', 5, 'm6_start2', 5, 'm6_moth');
            for (const [x, z] of [[-14, -14], [15, 11]]) { const y = T.height(x, z); c.turrets.push({ nid: ++c.nid, kind: 'turret', team: M.mine, x, y, z, hp: 200, max: 200, alive: true, respawn: 0, respawnTime: 40, cool: 1, yaw: 0, pitch: 0, enabled: true, small: true, owner: null, sentry: true, i: 900 + z }); c.targets.push(c.turrets[c.turrets.length - 1]); }
            f1 = D.pressure({ alive: 3, total: 40, every: 4, first: 3, at: [F[0], F[2]], mix: { bulwark: 0.18 } });
          },
          onTick: (e, left) => {
            once('south', e > 44, () => { D.say('m6_south'); f2 = D.pressure({ alive: 2, total: 26, every: 5, at: [F[1], F[3]], mix: { reaver: 0.2 } }); });
            once('snipe', e > 72, () => { D.say('m6_snipe'); D.pressure({ alive: D.k.n > 1 ? 2 : 1, total: 5, every: 14, at: [V(-190, -120, T), V(215, 40, T)], spec: { kind: 'longsight' } }); });
            once('talk', e > 92, () => D.say('m6_wren1', 3.5, 'm6_wren2', 4, 'm6_wren3'));
            once('tarn', e > 116, () => D.say('m6_tarn1', 4, 'm6_tarn2'));
            once('half', e > 130, () => D.say('m6_half'));
            once('burr', e > 145, () => { D.say('m6_burr'); D.units('burr', 5, F[0]); D.after(8, () => D.units('burr', 4, F[3])); });
            once('burr2', e > 178, () => { D.units('burr', 4, F[2]); D.drop('shrike', 2); });
            once('low', O.hp < O.max * 0.45, () => D.say('m6_low'));
            once('near', left < 55, () => { D.say('m6_near'); D.music('boss'); });
          },
          onDone: () => { M.checkpoint = { ...V(-10, 20, T), yaw: 0 }; },
        }),
        carryStage(D, M, {
          id: 'wren', kind: 'wren', at: { x: 5, z: 12 }, to: K.pad, r: 9, label: 'EVAC LIFT',
          onStart: () => {
            D.flags.evac = true; O.enabled = false;
            D.say('m6_carry', 4.5, 'm6_carry2');
            D.push({ type: 'evac', on: true, x: K.pad.x, y: K.pad.y, z: K.pad.z });
            const b = D.who('Bram');
            if (b) { if (b.dead) c.respawnActor(b, V(-6, 18, T, 0.3), 0); b.goal = { ...K.pass, radius: 4, hold: true }; b.floor = 1; b.dmgIn = 0.25; b.stand = true; }
            D.after(9, () => D.say('m6_bram1', 5, 'm6_bram2', 3.5, 'm6_bram3'));
            f1 && f1.stop(); f2 && f2.stop();
            D.pressure({ alive: 5, total: 40, every: 2.4, at: [F[0], F[3], F[1]], mix: { reaver: 0.2 } });
          },
          onDone: () => { D.push({ type: 'evac', on: false }); },
          with: {
            title: 'GET WREN OUT', sub: 'carry her to the lift',
            goal: (a) => {
              const g = c.cargo;
              if (!g) return null;
              if (a.team === M.mine) return g.by === a ? { x: K.pad.x, y: K.pad.y, z: K.pad.z, radius: 3, hold: true } : M.escort(a, 12);
              return { x: g.x, y: g.y, z: g.z, radius: 15, hold: false };
            },
            ways: () => { const g = c.cargo; if (!g) return []; const pad = { x: K.pad.x, y: K.pad.y + 7, z: K.pad.z, label: 'EVAC LIFT', cls: 'home' }; return g.by === D.me ? [pad] : [{ x: g.x, y: g.y + 2, z: g.z, label: g.by ? 'COVER WREN' : 'PICK WREN UP', cls: 'gold' }, pad]; },
          },
        }),
      ];
    },
    script(D) { ending(D, () => { const p = D.marks.pad; D.music('calm'); D.say(0.8, 'm6_aboard', 4.5, 'm6_end'); D.retreat(D.foes(), D.marks.foes[0]); D.cine({ secs: 6.5, from: [p.x - 24, p.y + 3, p.z - 22], to: [p.x - 30, p.y + 6, p.z - 28], look: [p.x, p.y + 4, p.z], look2: [p.x + 60, p.y + 74, p.z + 96], fov: 62 }); }, 'm6_lose'); },
  },

  // ================================================================== 7
  {
    id: 7, act: 3, map: 'steps', role: 'attack', roleTag: 'RESCUE', weather: 'snow', tier: 3, tickets: 12, squad: ['Bram', 'Moth'], enemies: 4, enemySkill: 0.62, allySkill: 0.8, outro: 7, music: 'battle', fuse: 13,
    squadKits: { Bram: { pack: 'boost' } },
    stages(D, M) {
      const c = D.c, T = D.T, K = D.marks, path = D.world.path;
      const rest = path.filter((q) => q.z >= K.rest.z - 8);
      let n = 0;
      return [
        armStage(D, M, {
          id: 'jam', sector: 0,
          onStart: () => { D.strikes(null); D.say(1.2, 'm7_start', 5, 'm7_start2'); D.on('objDestroyed', () => { n++; if (n === 1) D.say('m7_jam'); }); D.after(30, () => D.drop('shrike', 2)); },
          with: { title: 'BREAK THE JAMMERS', sub: 'one either side of the works' },
          onDone: () => D.say('m7_jam2'),
        }),
        reachStage(D, M, { id: 'lab', title: 'GET SELA', sub: 'the lab, in the middle', to: K.lab, r: 6, label: 'SELA', high: 9, onStart: () => { M.checkpoint = { ...K.foe, yaw: 0 }; }, onDone: () => D.say('m7_lab', 3.6, 'm7_lab2', 3.6, 'm7_lab3') }),
        carryStage(D, M, {
          id: 'plans', kind: 'plans', at: K.lab, tall: 12, to: K.rest, r: 20, label: 'DOWN THE STEPS',
          onStart: () => {
            D.music('chase');
            const s = D.match.deploy(M.mine, { name: 'Sela', named: 'Sela', kit: { cls: 'engineer', weapons: ['chord'], pack: 'energy' }, accent: 0xd7b8ff, at: { ...K.lab, yaw: Math.PI }, skill: 0.6, oneLife: false, fromBench: false });
            if (s) s.dmgIn = 0.5;
            D.pressure({ alive: 4, total: 30, every: 4.5, first: 6, at: [K.foe, V(path[20].x + 40, path[20].z, T), V(path[28].x - 50, path[28].z, T)], mix: { reaver: 0.3 } });
            D.after(12, () => D.say('m7_run', 4.5, 'm7_run2', 4.5, 'm7_run3', 3.5, 'm7_run4'));
            D.after(34, () => { if (M.stage && M.stage.id === 'plans') D.say('m7_kase'); });
          },
          with: {
            title: 'RUN THE PLANS OUT', sub: 'PACK throws them ahead',
            spawn: (team) => { const g = c.cargo; if (!g || team !== M.mine) return null; const z = Math.max(-745, g.z - 50); let b = path[0]; for (const q of path) if (Math.abs(q.z - z) < Math.abs(b.z - z)) b = q; return { ...V(b.x, b.z, T), yaw: Math.PI }; },
          },
        }),
        escapeStage(D, M, {
          id: 'avalanche', kind: 'avalanche', path, title: 'AVALANCHE', sub: 'straight down. do not turn', v0: 6, speed: 38, lead: 222, creep: 22, creepTo: 70, width: 420, grace: 9.2, r: 22, barLabel: 'THE MOUNTAIN',
          onStart: () => {
            for (const f of D.flows) if (f.stop) f.stop();
            M.checkpoint = { ...K.rest, yaw: Math.PI };
            D.say('m7_rest', 2.5, 'm7_kase2', 3.4, 'm7_ava', 3, 'm7_ava2', 8, 'm7_ava3'); D.shake(0.9, 0.3); D.after(3, () => D.shake(1.1)); D.after(6, () => D.shake(0.7));
            const r = K.rest;
            D.after(3.2, () => D.cine({ secs: 3.9, from: [r.x + 30, r.y + 5, r.z + 46], to: [r.x + 22, r.y + 8, r.z + 42], look: [r.x + 2, r.y + 26, r.z - 72], look2: [r.x + 2, r.y + 34, r.z - 72], fov: 62, title: 'AVALANCHE', sub: 'straight down. do not turn' }));
            D.retreat(D.foes(), { x: 420, z: -200 });
          },
        }),
      ];
    },
    script(D) { ending(D, () => { D.music('calm'); D.say(0.8, 'm7_end', 3.6, 'm7_end2'); }, 'm7_lose'); },
  },

  // ================================================================== 8
  {
    id: 8, act: 3, map: 'candle', role: 'defend', roleTag: 'GUARD', weather: 'stillness', tier: 4, tickets: 9, squad: ['Bram', 'Moth', 'Sela'], enemies: 0, enemySkill: 0.72, allySkill: 0.8, outro: 11, cutAfter: 'candle', music: 'hold', armTime: 5, fuse: 28,
    stages(D, M) {
      const c = D.c, T = D.T, K = D.marks, F = K.foes, did = {};
      const once = (k, on, fn) => { if (on && !did[k]) { did[k] = true; fn(); } };
      let msg = 0, flow = null, kase = null, over = false;
      const TOTAL = 235;                                    // seconds of message with every relay standing
      return [holdStage(D, M, {
        id: 'signal', secs: 9999,
        onStart: () => {
          D.strikes(null); D.say(1.2, 'm8_start', 5, 'm8_start2');
          flow = D.pressure({ alive: 4, total: 70, every: 3.2, first: 4, mix: { bulwark: 0.15, longsight: 0.08, reaver: 0.14 } });
        },
        onTick: () => {
          const up = M.live.filter((o) => !o.armed).length;
          if (!over) msg += (1 / 60) * [0, 0.45, 0.75, 1][Math.min(3, up)];
          const p = msg / TOTAL;
          once('m1', p > 0.06, () => D.say('m8_msg1'));
          once('m2', p > 0.17, () => D.say('m8_msg2'));
          once('m3', p > 0.29, () => D.say('m8_msg3'));
          once('m4', p > 0.38, () => D.say('m8_msg4', 6, 'm8_doors'));
          once('walk', p > 0.45, () => { D.push({ type: 'walk', on: true }); D.say('m8_walk', 5, 'm8_kase'); D.music('sun'); });
          // Wardens start changing coats.
          once('turn', p > 0.56, () => {
            D.say('m8_tarn1', 3.6, 'm8_tarn2', 3.4, 'm8_tarn3', 4, 'm8_tarn4');
            D.after(3.6, () => {
              flow.cap = Math.max(2, flow.cap - 1);
              const L = D.foes().filter((a) => !a.boss);
              let t = L[0] || D.foe({ at: F[0] });
              if (t) { D.match.turn(t, M.mine); t.name = 'Tarn'; t.named = 'Tarn'; t.accent = 0xb8c4ff; t.role = null; t.frontShield = false; t.maxHealth = t.health = 150; t.lo.set(['flare', 'xbow', 'shard'], 'energy', 'assault'); }
              if (L[1]) { D.match.turn(L[1], M.mine); L[1].role = null; L[1].frontShield = false; }
              D.music('battle');
            });
          });
          once('turn2', p > 0.68, () => { const a = D.foes().find((q) => !q.boss && q !== kase); if (a) D.match.turn(a, M.mine); D.say('m8_kase2'); });
          once('kase', p > 0.76, () => {
            D.say('m8_duel', 3.5, 'm8_duel2'); D.music('boss');
            D.after(3, () => {
              flow.cap = 2;
              kase = D.match.deploy(M.foe, { name: 'Marshal Kase', named: 'Kase', boss: true, at: F[0], kit: { cls: 'falconer', weapons: ['chord', 'drum', 'thunder'], pack: 'boost' }, accent: 0xffd27a, hpMul: 5 * D.k.hp, skill: 0.95, slams: true, dmgOut: 0.85, floor: 60, oneLife: false });
              if (!kase) { const v = D.foes()[0]; if (v) { c.killActor(v, null, null, false); } D.after(5.2, () => { did.kase = false; }); return; }
              kase.maxHealth = kase.health = 110 * 5 * D.k.hp; kase.floor = 60;
              kase.goalFn = true; kase.focus = D.me;
              D.boss(kase, 'MARSHAL KASE', () => 'he will not give up the relays');
              D.cine({ on: kase.id, face: true, secs: 3, from: [3.2, 1.2, -6.4], to: [2, 1.7, -4.4], look: [0, 1.2, 0], look2: [0, 1.6, 0], fov: 50, title: 'MARSHAL KASE', sub: 'he will not give up the relays' });
              kase.onFloor = () => {
                over = true; kase.calm = true; kase.invuln = true; D.boss(null); D.music('sun');
                flow.stop(); D.calm(true);
                D.say(0.5, 'm8_yield1', 5, 'm8_yield2', 5, 'm8_yield3');
                D.after(16, () => { M.next(); });
              };
            });
          });
          // The message cannot finish while he is still fighting it.
          if (!over && did.kase) msg = Math.min(msg, TOTAL * 0.985);
        },
        with: {
          title: 'KEEP THE MESSAGE PLAYING', sub: 'every relay that stands makes it louder',
          goal: (a) => {
            if (a === kase) { const L = M.lead(); return L && !L.dead ? { x: L.p.pos.x, y: L.p.pos.y, z: L.p.pos.z, radius: 26, hold: false } : null; }
            return over && a.team === M.mine ? M.escort(a, 9) : null;
          },
          hud: () => ({ chips: M.objs.map((o) => holdChip(o, M)), bar: { label: over ? 'STAND DOWN' : 'SIGNAL', frac: over ? 1 : msg / TOTAL, cls: 'good' } }),
        },
      })];
    },
    script(D) { ending(D, () => { D.push({ type: 'walk', on: true }); D.say(0.8, 'm8_end'); }, 'm8_lose'); },
  },

  // ================================================================== 9
  {
    id: 9, act: 3, map: 'spire', role: 'attack', roleTag: 'CLIMB', weather: 'spire', tier: 4, tickets: 12, squad: ['Bram', 'Moth', 'Tarn'], enemies: 4, enemySkill: 0.7, allySkill: 0.85, allyDmg: 0.5, outro: 3, cutAfter: 'ending', music: 'battle', fuse: 14,
    stages(D, M) {
      const c = D.c, T = D.T, K = D.marks, crown = K.crown, did = {};
      const once = (k, on, fn) => { if (on && !did[k]) { did[k] = true; fn(); } };
      let U = null;
      return [
        armStage(D, M, {
          id: 'ring1', sector: 0,
          onStart: () => { D.strikes({ every: [4.5, 7.5], aim: M.mine, n: 1 }); D.say(1.5, 'm9_start', 4.5, 'm9_arm', 6, 'm9_start2'); D.after(35, () => D.drop('shrike', 2)); D.after(50, () => D.drop('lantern', 1, { up: 60, exact: true })); },
          onDone: () => { D.say('m9_r1', 5, 'm9_r2'); M.checkpoint = { ...K.s1 }; },
          with: { title: 'FIRST RING', sub: 'break both relays' },
        }),
        armStage(D, M, {
          id: 'ring2', sector: 1,
          onStart: () => {
            D.strikes({ every: [3.4, 6], aim: M.mine, n: 1 });
            const u = D.units('harrow', 1, K.f1, { exact: true, spread: 0, set: { goal: { x: K.f1.x, z: K.f1.z } } })[0];
            D.after(12, () => { if (u.alive) { D.say('m9_harrow'); D.boss(u, 'HARROW', () => 'break a leg, then hit the core'); } });
            u.onDeath = () => D.boss(null);
            D.after(26, () => D.drop('shrike', 3));
            D.pressure({ alive: 1, total: 5, every: 15, first: 10, at: [K.d2], spec: { kind: 'longsight' } });
          },
          onDone: () => { D.say('m9_r2done'); M.checkpoint = { ...K.s2 }; D.boss(null); for (const f of D.flows) if (f.stop) f.stop(); },
          with: { title: 'SECOND RING', sub: 'ride the vents straight up' },
        }),
        reachStage(D, M, {
          id: 'cloud', title: 'INTO THE CLOUD', sub: 'the crown is above it', to: crown, r: 34, high: 30, label: 'THE CROWN',
          onStart: () => { D.strikes(null); D.music('calm'); D.say(3, 'm9_cloud'); for (const u of [...c.units]) if (u.team === M.foe && u.alive) c.killUnit(u, null, null, false); D.retreat(D.foes(), K.d2); M.checkpoint = { ...K.s2 }; },
          with: { noFoes: true },
          onTick: () => { const y = D.me.p.pos.y; once('above', y > 330, () => { D.sky('above', 2.6); D.music('sun'); D.say('m9_above', 4.5, 'm9_above2'); }); },
        }),
        huntStage(D, M, {
          id: 'root', title: 'THE ROOT ANCHOR', sub: 'three locks, then the heart', label: 'LOCK', min: 2,
          list: () => {
            U = c.spawnUnit('anchor', M.foe, 0, crown.y - 13 * 0.0, 0, { skill: 0.85 + 0.15 * D.k.skill });
            U.p.pos.y = T.height(0, 60); U.invuln = true; U.immuneText = 'IT IS STILL WAKING UP'; D.after(6.5, () => { U.invuln = false; });
            let n = 0;
            U.onPart = () => {
              n++;
              if (n === 1) { D.say('m9_lock1'); D.drop('shrike', 3, { up: 70 }); }
              if (n === 2) {
                D.say('m9_lock2', 6, 'm9_help1', 4, 'm9_help2', 4, 'm9_help3');
                D.after(12, () => {
                  D.push({ type: 'music', theme: 'boss2' });
                  for (const [i, nm] of ['Kase', 'Warden', 'Warden'].entries()) {
                    const q = V(crown.x - 24 + i * 24, crown.z + 8, T);
                    D.match.deploy(M.mine, { name: nm, named: i ? null : 'Kase', kit: i ? { cls: 'heavy', weapons: ['swarm', 'drum', 'thunder'], pack: 'repair' } : { cls: 'falconer', weapons: ['chord', 'drum', 'thunder'], pack: 'boost' }, accent: 0xffd27a, coat: 'red', at: { ...q, yaw: 0 }, skill: 0.85, oneLife: false, fromBench: false });
                  }
                });
              }
              if (n === 3) D.say('m9_lock3', 4, 'm9_heart');
            };
            D.boss(U, 'ROOT ANCHOR', () => (U.left ? `${U.left} lock${U.left > 1 ? 's' : ''} left` : U.open ? 'HIT THE HEART' : 'the heart is closed'), () => (U.left ? (U.left - 1 + U.locks.reduce((s, l) => s + (l.broken ? 0 : l.hp / l.max), 0) / Math.max(1, U.left)) / 3 : U.hp / U.max));
            U.onDeath = () => { D.boss(null); D.shake(1.6, 1); };
            return [U];
          },
          onStart: () => {
            const gy = T.height(0, 60);
            if (!did.above) { did.above = true; D.sky('above', 0.5); }
            D.cine({ secs: 2.8, from: [92, gy + 7, 78], to: [70, gy + 12, 92], look: [0, gy + 16, 0], look2: [0, gy + 30, 0], fov: 58 }, { secs: 2.9, from: [-34, gy + 4, 74], to: [-20, gy + 20, 82], look: [0, gy + 8, 0], look2: [0, gy + 26, 0], fov: 60, title: 'THE ROOT ANCHOR', sub: 'three locks, then the heart' });
            M.checkpoint = { ...crown }; D.music('boss'); D.say(1, 'm9_boss', 6, 'm9_boss2'); D.strikes({ every: [6, 9], aim: M.mine, n: 1 }); D.after(7, () => D.hint('beams'));
          },
          onTick: (t) => {
            const n = U ? U.left : 3;
            once('adds', n <= 2 && t > 40, () => D.drop('shrike', 2, { up: 70 }));
            for (const k of [70, 105, 140, 180, 220]) once(`a${k}`, t > k, () => { if (c.livingUnits(M.foe, 'shrike').length < 3) D.drop('shrike', 2, { up: 60 }); });
          },
          with: {
            noFoes: true,
            ways: () => (U && U.parts ? U.parts.map((q) => ({ x: q.x, y: q.y + q.r + 1.4, z: q.z, label: q.name === 'heart' ? 'HEART' : 'LOCK', cls: 'enemy' })) : []),
            goal: (a) => { if (a.team !== M.mine) return null; const w = (D.time * 0.25 + a.id * 1.3) % (Math.PI * 2); return { ...V(Math.sin(w) * 88, Math.cos(w) * 88, T), radius: 8, hold: false }; },
          },
        }),
        waitStage(D, M, {
          id: 'clamp', title: 'THE ROOT IS CUT', noFail: true, noFoes: true, secs: 15.5,
          onStart: () => { D.strikes(null); D.music('calm'); for (const u of [...c.units]) if (u.team === M.foe && u.alive) c.killUnit(u, null, null, false); D.say('m9_break', 4.6, 'm9_kase1', 3.6, 'm9_kase2', 3, 'm9_kase3'); const k = D.who('Kase'); if (k) { k.goal = { x: 0, y: crown.y, z: 44, radius: 2, hold: true }; k.calm = false; k.stand = true; } },
          with: { goal: (a) => (a.team === M.mine ? M.escort(a, 10) : null) },
        }),
        escapeStage(D, M, {
          id: 'down', kind: 'collapse', path: K.escape, title: 'GET OFF THE SPIRE', sub: 'down the road and over the edge', v0: 14, speed: 40, lead: 170, width: 70, grace: 4, r: 40, barLabel: 'THE SPIRE',
          onStart: () => {
            D.music('chase'); D.shake(1.4, 0.8); D.sky('spire', 3); M.checkpoint = { ...K.s2 };
            D.say('m9_run', 5, 'm9_run2'); D.every(3.2, () => { if (M.stage && M.stage.id !== 'down') return false; D.shake(0.5); return true; });
            const k = D.who('Kase'); if (k) { k.gone = true; k.named = null; k.dead = true; k.waiting = true; k.oneLife = true; }
          },
          with: { noFoes: true },
          onTick: (t, ch, f) => { once('edge', f > 0.8, () => D.say('m9_run3')); once('out', f > 0.93, () => D.say('m9_out')); },
        }),
        waitStage(D, M, {
          id: 'quiet', title: '', noFail: true, noFoes: true, secs: 27,
          onStart: () => {
            D.shake(2, 1); D.push({ type: 'fall' }); D.music('quiet'); D.sky('freed', 12, 2.4);
            const q = D.me.p.pos, L = Math.hypot(q.x, q.z) || 1, ux = q.x / L, uz = q.z / L, g = T.height(q.x, q.z);
            D.cine({ secs: 7.5, from: [q.x + ux * 14 + uz * 6, g + 3, q.z + uz * 14 - ux * 6], to: [q.x + ux * 24 + uz * 10, g + 7, q.z + uz * 24 - ux * 10], look: [0, 440, 0], look2: [0, 330, 0], fov: 46 },
              { secs: 5.5, from: [ux * 900 + uz * 200, 150, uz * 900 - ux * 200], to: [ux * 880 - uz * 60, 170, uz * 880 + ux * 60], look: [0, 270, 0], look2: [0, 250, 0], fov: 50 });
            D.after(13.5, () => D.push({ type: 'quiet' }));

            D.say(4.5, 'm9_quiet', 4, 'm9_quiet2', 5, 'm9_stop', 4.5, 'm9_still', 4.5, 'm9_still2');
            D.after(6, () => D.music('end'));
          },
          with: { goal: (a) => (a.team === M.mine ? M.escort(a, 8) : null) },
        }),
      ];
    },
    script(D) { ending(D, () => {}, 'm9_lose'); },
  },
];

export const missionById = (id) => MISSIONS.find((m) => m.id === id) || null;
