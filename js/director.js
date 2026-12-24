// The Director runs a mission's script on the host's phone: who says what and
// when, where trouble comes from, what the sky does. Scripts are the
// `script(D)` functions in campaign.js; everything they can do is a method here.
//
// Nothing here draws or plays sound. It queues events ({ type: 'radio', ... })
// that main.js, the HUD and co-op friends all handle the same way.

import { COUNTS } from './difficulty.js';

const H = Math.hypot;

export class Director {
  constructor(match, opts = {}) {
    this.match = match; this.mode = match.mode; this.c = match.c; this.T = match.terrain; this.world = match.world; this.m = match.mission;
    this.me = match.human;
    this.k = COUNTS[opts.diff] || COUNTS.normal;
    this.marks = this.world.marks || {};
    this.out = []; this.timers = []; this.hooks = {}; this.flags = {}; this.flows = [];
    this.time = 0; this.safeT = 0;
    this.c.unitHp = this.k.hp;
    if (this.m.script) this.m.script(this);
    if (this.mode.begin) this.mode.begin(this);
    this.fire('start', {});
  }

  // ---------------------------------------------------------------- events
  take() { const o = this.out; this.out = []; return o; }
  push(e) { this.out.push(e); }
  on(type, fn) { (this.hooks[type] || (this.hooks[type] = [])).push(fn); }
  // Same, but only the first time `test` passes.
  once(type, test, fn) { let done = false; this.on(type, (e) => { if (done || (test && !test(e))) return; done = true; fn(e); }); }
  fire(type, e) { for (const f of this.hooks[type] || []) f(e); }
  onEvent(e) { this.fire(e.type, e); }

  // ---------------------------------------------------------------- time
  after(t, fn) { this.timers.push({ t, fn }); }
  every(t, fn, n = Infinity) { const tick = () => { if (n-- <= 0) return; if (fn() !== false) this.after(t, tick); }; this.after(t, tick); }

  update(dt) {
    this.time += dt;
    if (this.safeT > 0) { this.safeT -= dt; const on = this.safeT > 0; for (const a of [this.me, ...this.match.remotes]) if (a) a.invuln = on; }
    if (this.timers.length) {
      const due = [];
      this.timers = this.timers.filter((q) => { q.t -= dt; if (q.t > 0) return true; due.push(q); return false; });
      for (const q of due) q.fn();
    }
    for (const f of [...this.flows]) f.update(dt);
  }

  // ---------------------------------------------------------------- what players hear and see
  say(...ids) { let t = 0; for (const id of ids) { if (typeof id === 'number') { t += id; continue; } if (t > 0) { const q = id; this.after(t, () => this.push({ type: 'radio', id: q })); } else this.push({ type: 'radio', id }); } }
  banner(title, sub = '', secs = 3, cls = '') { this.push({ type: 'banner', title, sub, secs, cls }); }
  sky(id, secs = 6, tear = false) { this.push({ type: 'sky', id, secs, tear }); this.c.openSky = ['clear', 'dusk', 'dawn', 'above'].includes(id); }
  shake(n = 0.5, flash = 0) { this.push({ type: 'quake', n, flash }); }
  music(theme) { this.push({ type: 'music', theme }); }
  // A short film (see cine.js). Nobody can be hurt while it runs.
  cine(...shots) { this.safeT = shots.reduce((n, s) => n + s.secs, 0) + 0.6; this.push({ type: 'cine', shots }); }
  hint(id) { this.push({ type: 'hint', id }); }
  boss(t, name, sub = null, frac = null) { this.mode.bossOf = t ? { t, name, sub, frac } : null; }

  // ---------------------------------------------------------------- the Overcast
  strikes(cfg) {
    const c = this.c;
    if (!cfg) { c.overcast = false; return; }
    c.overcast = true;
    const e = cfg.every || c.strikeCfg.every;
    c.strikeCfg = { ...c.strikeCfg, ...cfg, every: e.map((v) => v * this.k.strike) };
    c.strikeT = Math.min(c.strikeT, c.strikeCfg.every[1]);
  }
  // A line of strikes marching across the ground.
  walk(x0, z0, x1, z1, n = 6, gap = 0.45, o = {}) {
    for (let i = 0; i < n; i++) this.after(i * gap, () => { const k = n > 1 ? i / (n - 1) : 0; this.c.strikeAt(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, { warn: 1.6, ...o }); });
  }

  // ---------------------------------------------------------------- people and machines
  who(name) { return this.match.who(name); }
  spot(at) { const L = Array.isArray(at) ? at : [at]; return L[Math.floor(Math.random() * L.length)]; }
  // Somewhere from the list that is not on top of a player.
  far(list, min = 90) {
    const P = [this.me, ...this.match.remotes].filter((a) => a && !a.dead);
    const ok = list.filter((q) => P.every((a) => H(a.p.pos.x - q.x, a.p.pos.z - q.z) > min));
    return this.spot(ok.length ? ok : list);
  }
  foe(spec = {}) { return this.match.deploy(this.match.enemyTeam, { at: this.spot(spec.at || this.marks.foes || [this.mode.sectors[0].att]), ...spec }); }
  units(kind, n, at, o = {}) {
    const out = [], q = this.spot(at), num = Math.max(1, Math.round(n * (o.exact ? 1 : this.k.n)));
    for (let i = 0; i < num; i++) {
      const a = (i / num) * Math.PI * 2, r = o.spread ?? 12;
      out.push(this.c.spawnUnit(kind, this.match.enemyTeam, q.x + Math.cos(a) * r, o.y ?? null, q.z + Math.sin(a) * r, { skill: this.k.skill, ...o.set }));
    }
    return out;
  }

  // Keep the pressure on: up to `alive` Wardens at once until `total` have come.
  //   mix: { bulwark: 0.2, longsight: 0.1 }  chance of a specialist each time
  pressure({ alive = 4, total = 16, every = 3, at = null, mix = {}, first = 0, spec = {}, onSpawn = null }) {
    const D = this, team = this.match.enemyTeam;
    const F = {
      left: Math.round(total * this.k.n), cap: Math.max(2, Math.round(alive * this.k.n)), t: first, on: true, mine: new Set(),
      get alive() { let n = 0; for (const a of F.mine) if (!a.dead && a.team === team) n++; return n; },
      get done() { return F.left <= 0 && F.alive === 0; },
      stop() { F.on = false; F.left = 0; },
      update(dt) {
        F.t -= dt;
        if (!F.on || F.left <= 0 || F.t > 0 || F.alive >= F.cap) return;
        let kind = null, r = Math.random();
        for (const k of Object.keys(mix)) { r -= mix[k]; if (r < 0) { kind = k; break; } }
        if (kind === 'longsight' && [...F.mine].filter((a) => a.role === 'sniper' && !a.dead).length >= 2) kind = null;
        const a = D.foe({ kind, at: D.far(at || D.marks.foes), ...spec });
        F.t = every * (0.75 + Math.random() * 0.5);
        if (!a) return;
        F.mine.add(a); F.left--;
        if (onSpawn) onSpawn(a);
      },
    };
    this.flows.push(F);
    return F;
  }

  // Machines falling out of the cloud ahead of the lead player.
  drop(kind, n, { ahead = 90, up = 95, spread = 26, set = {}, exact = false } = {}) {
    const L = this.mode.lead ? this.mode.lead() : this.me;
    if (!L) return [];
    const p = L.p.pos, v = L.p.vel, s = H(v.x, v.z), fx = s > 6 ? v.x / s : -Math.sin(L.p.yaw), fz = s > 6 ? v.z / s : -Math.cos(L.p.yaw);
    const out = [], num = Math.max(1, Math.round(n * (exact ? 1 : this.k.n)));
    for (let i = 0; i < num; i++) {
      const x = p.x + fx * ahead + (Math.random() - 0.5) * spread * 2, z = p.z + fz * ahead + (Math.random() - 0.5) * spread * 2;
      const y = kind === 'burr' ? null : Math.max(p.y, this.T.height(x, z)) + up + Math.random() * 14;
      out.push(this.c.spawnUnit(kind, this.match.enemyTeam, x, y, z, { skill: this.k.skill, ...set }));
    }
    return out;
  }
  // A Harrow that walks from relay to relay and leans on them until they break.
  siegeWalk(u, targets, dps = 70) {
    const D = this;
    const F = {
      update(dt) {
        if (!u.alive) { D.flows.splice(D.flows.indexOf(F), 1); return; }
        const live = targets().filter((o) => !o.done && o.alive);
        if (!live.length) { u.goal = null; return; }
        let best = null, bd = Infinity;
        for (const o of live) { const d = H(o.x - u.p.pos.x, o.z - u.p.pos.z); if (d < bd) { bd = d; best = o; } }
        u.goal = { x: best.x, z: best.z };
        if (bd < 19 && u.st !== 'stagger') { best.hp -= dps * (D.k.siege || 1) * dt; if (best.hp <= 0) { best.hp = 0; best.alive = false; } }
      },
    };
    this.flows.push(F);
    return F;
  }
  // They have had enough: ski off the map. Nobody shoots at them, they shoot at nobody.
  retreat(list, to) {
    for (const a of list) {
      if (!a || a.dead || a.human || a.remote) continue;
      a.truce = true; a.calm = false; a.focus = null; a.siege = null; a.oneLife = true;
      a.goal = { x: to.x, y: this.T.height(to.x, to.z), z: to.z, radius: 6, hold: true };
      this.after(9 + Math.random() * 3, () => { if (!a.dead && a.truce) { a.dead = true; a.waiting = true; a.deadT = 0; a.truce = false; a.goal = null; this.c.emit({ type: 'left', actor: a }); } });
    }
  }
  foes() { return this.c.actors.filter((a) => a.team === this.match.enemyTeam && !a.dead); }

  // Everyone on the other side lowers their weapons for a while.
  calm(on = true) { for (const a of this.c.actors) if (a.team === this.match.enemyTeam && !a.boss) a.calm = on; }

  // Hurt feelings aside: is anybody near this spot?
  near(p, r, team = this.match.humanTeam) { return this.c.actors.some((a) => !a.dead && a.team === team && H(a.p.pos.x - p.x, a.p.pos.z - p.z) < r); }
}
