// Mission rules beyond Rush. A story mission is a list of stages played in
// order; each stage says when it is won, what the HUD shows, where the marker
// points and where bots should go. The builders below cover the campaign:
//
//   arm      break the relays of one sector (Rush rules)
//   hold     keep relays alive until the clock runs out
//   carry    take the core from A to B; it can be thrown, and it skis
//   protect  keep something alive until the clock runs out
//   hunt     knock out a list of machines or people
//   reach    get somewhere
//   escape   stay ahead of whatever is coming down the mountain behind you
//   wait     let the story breathe
//
// Pure JS. In co-op the host runs all of this; friends get hud() and ways().

import { RushMode } from './rush.js';

const H = Math.hypot;

// ------------------------------------------------------------------ paths
export function makePath(pts) {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + H(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  return { pts, at, total: at[at.length - 1] };
}
export function pathAt(P, s) {
  s = Math.max(0, Math.min(P.total, s));
  let i = 1;
  while (i < P.at.length - 1 && P.at[i] < s) i++;
  const a = P.pts[i - 1], b = P.pts[i], L = P.at[i] - P.at[i - 1] || 1, t = (s - P.at[i - 1]) / L;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L };
}
// How far along the path a point is. `hint` keeps it from jumping between loops.
export function pathPos(P, x, z, hint = null) {
  let best = 0, bd = Infinity;
  for (let i = 1; i < P.pts.length; i++) {
    const a = P.pts[i - 1], b = P.pts[i], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)), s = P.at[i - 1] + (P.at[i] - P.at[i - 1]) * t;
    const d = H(x - a.x - dx * t, z - a.z - dz * t) + (hint === null ? 0 : Math.max(0, Math.abs(s - hint) - 160) * 0.5);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

export function makeMode(world, combat, mission, match) { return new StageMode(world, combat, mission, match); }

// ------------------------------------------------------------------ the mode
export class StageMode extends RushMode {
  constructor(world, combat, mission, match) {
    super(world, combat, mission);
    this.staged = true;
    this.match = match;
    this.mine = match.humanTeam; this.foe = match.enemyTeam;
    this.index = -1;
    this.list = [];
    this.q = [];
    this.checkpoint = null;       // where you come back after a knock-out
    this.bossOf = null;           // { t, name } drawn as a big bar
    for (const o of this.objs) o.enabled = false;
  }

  begin(D) { this.D = D; this.list = this.m.stages(D, this); this.goTo(Math.min(this.list.length - 1, this.m.startStage || 0)); }
  get stage() { return this.list[this.index] || null; }

  goTo(i) {
    const old = this.stage;
    if (old && old.end) old.end();
    this.index = i;
    const s = this.stage;
    if (!s) { this.win(); return; }
    s.t = 0;
    if (s.start) s.start();
    if (!s.quiet) this.q.push({ type: 'stage', index: i, n: this.list.length, title: s.title, sub: s.sub || '' });
    this.D.fire('stage', { id: s.id, index: i });
  }
  next() { if (this.state === 'play') this.goTo(this.index + 1); }
  win() { if (this.state === 'play') this.finish(this.mine, this.q); }
  lose(why) { if (this.state !== 'play') return; this.why = why; this.finish(this.foe, this.q); }

  // Only real players' knock-outs cost tickets in story missions.
  onEvent(e) {
    if (this.state !== 'play') return;
    if (e.type === 'actorDeath' && e.actor.team === this.mine && (e.actor.human || e.actor.remote)) {
      this.tickets = Math.max(0, this.tickets - 1);
      if (this.tickets <= 0 && !(this.stage && this.stage.noFail)) this.lose('OUT OF TICKETS');
    }
    const s = this.stage;
    if (s && s.onEvent) s.onEvent(e);
  }
  canRespawn(a) {
    if (a.team === this.foe && this.stage && this.stage.noFoes) return false;
    return this.state === 'play' && (a.team !== this.mine || this.tickets > 0 || !(a.human || a.remote));
  }

  spawnFor(team, actor = null) {
    const s = this.stage;
    const at = s && s.spawn ? s.spawn(team, actor) : null;
    const base = at || (team === this.mine && this.checkpoint) || null;
    if (!base) return super.spawnFor(team);
    const a = Math.random() * Math.PI * 2, r = Math.random() * 3.5, x = base.x + Math.cos(a) * r, z = base.z + Math.sin(a) * r;
    return { x, y: Math.max(base.y ?? -1e9, this.c.terrain.height(x, z)) + 0.3, z, yaw: base.yaw ?? 0 };
  }

  goalFor(a) {
    const s = this.stage;
    let g = s && s.goal ? s.goal(a) : null;
    if (!g && s && s.arms) return super.goalFor(a);
    if (!g) g = a.team === this.mine ? this.escort(a) : this.chase(a);
    return this.route(a, g);
  }
  // Friends stick near the lead player, spread out so they don't block shots.
  escort(a, r = 15) {
    const L = this.lead(a);
    if (!L) return null;
    const k = a.id * 2.4, v = L.p.vel;
    return { x: L.p.pos.x + v.x * 0.8 + Math.cos(k) * r, y: L.p.pos.y, z: L.p.pos.z + v.z * 0.8 + Math.sin(k) * r, radius: 7, hold: false };
  }
  lead() {
    const h = this.match.human;
    if (h && !h.dead) return h;
    return this.match.remotes.find((r) => !r.dead && r.team === this.mine) || h;
  }
  chase(a) {
    let best = null, bd = Infinity;
    for (const o of this.c.actors) {
      if (o.dead || o.team === a.team || o.calm) continue;
      const d = H(o.p.pos.x - a.p.pos.x, o.p.pos.z - a.p.pos.z) * (o.human || o.remote ? 0.8 : 1);
      if (d < bd) { bd = d; best = o; }
    }
    return best ? { x: best.p.pos.x, y: best.p.pos.y, z: best.p.pos.z, radius: 24, hold: false } : null;
  }
  // Follow the canyon instead of climbing over its walls.
  route(a, g) {
    const N = this.world.nav;
    if (!g || !N) return g;
    const p = a.p.pos, dz = g.z - p.z;
    if (Math.abs(dz) < 70) return g;
    const z = p.z + Math.sign(dz) * 46;
    return { x: N.mid(z), y: this.c.terrain.height(N.mid(z), z), z, radius: 4, hold: false };
  }

  update(dt) {
    const ev = this.q; this.q = [];
    if (this.state !== 'play') return ev;
    this.time += dt;
    const s = this.stage;
    if (s) {
      s.t += dt;
      if (s.arms) this.stepArms(dt, ev);
      if (s.update) s.update(dt, ev);
    }
    ev.push(...this.q); this.q = [];
    return ev;
  }

  // ---------------------------------------------------------------- what players see
  hud() {
    const s = this.stage;
    const h = { role: this.m.roleTag || (this.m.role === 'defend' ? 'DEFEND' : 'ATTACK'), att: this.m.role !== 'defend', title: s ? s.title : '', tickets: this.tickets, low: this.tickets <= 3, chips: [], timer: null, bar: null };
    if (s && s.hud) Object.assign(h, s.hud());
    const b = this.bossOf;
    if (b && b.t) {
      const t = b.t, hp = t.unit ? t.hp / t.max : t.health / t.maxHealth;
      if (t.unit ? t.alive : !t.dead) h.boss = { name: b.name, frac: Math.max(0, b.frac ? b.frac() : hp), sub: b.sub ? b.sub() : '' };
    }
    return h;
  }
  ways() {
    const s = this.stage;
    if (!s || !s.ways || this.state !== 'play') return [];
    return s.ways().filter(Boolean);
  }
}

export const holdChip = (o, M) => { const c = chipOf(o); if (o === M.focus && c.s === 'live') c.s = 'live push'; return c; };
const chipOf = (o) => ({ t: o.armed ? `${o.letter} ${Math.ceil(o.det)}` : o.letter, s: o.done ? 'done' : o.armed ? 'armed' : 'live' });
const wayTo = (p, label, cls = 'gold', up = 3) => ({ x: p.x, y: (p.y ?? 0) + up, z: p.z, label, cls });

// ------------------------------------------------------------------ stage builders
// D is the mission's Director, M the StageMode. Every option object may add or
// override any stage field (start, update, goal, spawn...).

export function armStage(D, M, o) {
  return {
    id: o.id || `arm${o.sector}`, arms: true, title: 'BREAK THE RELAYS', sub: 'stand on them to arm, then guard the charge',
    start() {
      M.sector = o.sector; M.activate();
      for (const t of D.c.turrets) if (!t.small) t.enabled = t.sector === o.sector;
      if (o.onStart) o.onStart();
    },
    update() {
      if (M.active.length && M.active.every((q) => q.done)) {
        for (const t of D.c.turrets) if (t.sector === o.sector && !t.owner) { t.alive = false; t.respawn = Infinity; t.enabled = false; }
        if (o.onDone) o.onDone();
        M.next();
      }
    },
    hud: () => ({ chips: M.active.map(chipOf) }),
    ways: () => M.live.map((q) => wayTo(q.armPoint, `${q.armed ? 'GUARD' : 'BREAK'} ${q.letter}`, q.armed ? 'armedwp' : 'enemy')),
    ...o.with,
  };
}

export function holdStage(D, M, o) {
  let t = o.secs, ft = 0, last = null;
  // They push one relay at a time and everybody is told which.
  const refocus = () => {
    const L = M.live.filter((q) => q !== last || M.live.length === 1);
    if (!L.length) { M.focus = null; return; }
    last = M.focus = L[Math.floor(Math.random() * L.length)]; ft = o.push || 38;
    if (M.live.length > 1) M.q.push({ type: 'push', obj: M.focus });
  };
  return {
    id: o.id || 'hold', arms: true, title: 'HOLD THE RELAYS', sub: 'disarm any charge they plant',
    start() { M.sector = 0; M.activate(); M.focusShare = D.k.n > 1 ? 3 : 4; ft = 7; M.focus = null; if (o.onStart) o.onStart(); },
    end() { M.focus = null; },
    update(dt) {
      if (!o.frozen || !o.frozen()) t -= dt;
      ft -= dt;
      if (M.focus ? M.focus.done || (ft <= 0 && !M.focus.armed) : ft <= 0) refocus();
      if (o.onTick) o.onTick(o.secs - t, t);
      if (M.objs.length && M.objs.every((q) => q.done)) { M.lose('EVERY RELAY IS DOWN'); return; }
      if (t <= 0) { if (o.onDone) o.onDone(); M.next(); }
    },
    get left() { return t; },
    hud: () => ({ chips: M.objs.map((q) => holdChip(q, M)), timer: Math.max(0, t) }),
    ways: () => {
      const L = M.live.slice().sort((a, b) => (b.armed ? 1 : 0) - (a.armed ? 1 : 0));
      return L.map((q) => wayTo(q.armPoint, `${q.armed ? 'DISARM' : 'HOLD'} ${q.letter}`, q.armed ? 'armedwp' : q === M.focus ? 'home hot' : 'home'));
    },
    ...o.with,
  };
}

// The cargo: one thing people carry. It drops when its carrier is knocked out,
// can be thrown, and slides downhill by itself.
export function makeCargo(c, x, y, z, kind = 'core') {
  const g = { nid: ++c.nid, kind, x, y, z, vx: 0, vy: 0, vz: 0, by: null, loose: 0, home: { x, y, z } };
  c.cargo = g;
  return g;
}
export function stepCargo(c, g, dt, team, { bots = true } = {}) {
  if (g.by) {
    const a = g.by;
    if (a.dead || a.team !== team) { dropCargo(c, a.p.vel, 0.4); return null; }
    g.x = a.p.pos.x; g.y = a.p.pos.y + 1.1; g.z = a.p.pos.z;
    if (a.p.grounded) { g.sx = g.x; g.sy = g.y; g.sz = g.z; g.safe = true; }
    return null;
  }
  g.loose += dt;
  const N = g.N || (g.N = { x: 0, y: 1, z: 0 });
  g.vy -= 20 * dt;
  g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
  const h = c.terrain.sample(g.x, g.z, N) + 0.6;
  if (g.y < h) {
    g.y = h;
    const vn = g.vx * N.x + g.vy * N.y + g.vz * N.z;
    if (vn < 0) { g.vx -= N.x * vn; g.vy -= N.y * vn; g.vz -= N.z * vn; }
    const k = Math.pow(g.held ? 0.82 : 0.05, dt);        // nobody has touched it yet: it stays put
    g.vx *= k; g.vz *= k;
  }
  const hit = c.collide({ def: { radius: 0.5 }, team, owner: null, worldOnly: true }, g.x, g.y + 0.3, g.z);
  if (hit && hit.kind === 'solid') { const vn = g.vx * hit.nx + g.vy * hit.ny + g.vz * hit.nz; if (vn < 0) { g.vx -= hit.nx * vn * 1.4; g.vy -= hit.ny * vn * 1.4; g.vz -= hit.nz * vn * 1.4; } }
  if (g.loose < 0.55) return null;
  for (const a of c.actors) {
    if (a.dead || a.team !== team) continue;
    if (!(a.human || a.remote) && (!bots || g.loose < 3.5 || !g.held)) continue;
    const you = a.human || a.remote, dx = a.p.pos.x - g.x, dy = a.p.pos.y + 0.8 - g.y, dz = a.p.pos.z - g.z;
    // Handed over by somebody (Sela's plans): being on the roof above her will do.
    const handed = you && !g.held && g.tall && Math.hypot(dx, dz) < 7 && Math.abs(dy) < g.tall;
    if (!handed && H(dx, dy, dz) > (you ? 3.6 : 2.6)) continue;
    if (g.last === a && g.loose < 1.2) continue;
    g.by = a; g.held = true; g.last = a;
    c.emit({ type: 'cargoUp', actor: a, x: g.x, y: g.y, z: g.z });
    return a;
  }
  return null;
}
export function dropCargo(c, v = null, up = 0) {
  const g = c.cargo;
  if (!g || !g.by) return;
  const a = g.by;
  g.by = null; g.loose = 0; g.last = a;
  g.vx = v ? v.x : 0; g.vy = (v ? v.y : 0) + up * 10; g.vz = v ? v.z : 0;
  c.emit({ type: 'cargoDrop', actor: a, x: g.x, y: g.y, z: g.z });
}
export function throwCargo(c, a, d) {
  const g = c.cargo;
  if (!g || g.by !== a) return false;
  const v = a.p.vel;
  g.by = null; g.loose = 0; g.last = a;
  g.x = a.p.pos.x + d.x * 1.4; g.y = a.p.pos.y + 1.5; g.z = a.p.pos.z + d.z * 1.4;
  g.vx = v.x + d.x * 27; g.vy = v.y * 0.5 + d.y * 27 + 5; g.vz = v.z + d.z * 27;
  c.emit({ type: 'cargoThrow', actor: a, x: g.x, y: g.y, z: g.z });
  return true;
}

export function carryStage(D, M, o) {
  const c = D.c, to = o.to, R = o.r || 11;
  let g = null;
  return {
    id: o.id || 'carry', title: 'CARRY THE CORE', sub: 'PACK throws it ahead of you',
    start() { g = c.cargo || makeCargo(c, o.at.x, (o.at.y ?? c.terrain.height(o.at.x, o.at.z)) + 0.7, o.at.z, o.kind); if (o.tall) g.tall = o.tall; if (o.onStart) o.onStart(g); },
    update(dt) {
      const up = stepCargo(c, g, dt, M.mine);
      if (up && o.onPick) o.onPick(up);
      if (g.y < c.terrain.height(g.x, g.z) - 6 || Math.abs(g.x) > 980 || Math.abs(g.z) > 980) Object.assign(g, g.home, { vx: 0, vy: 0, vz: 0 });
      // Lying somewhere nobody can get at it: back to where it was last carried on foot.
      if (!g.by && g.held && g.loose > 40 && g.safe) { Object.assign(g, { x: g.sx, y: g.sy + 1, z: g.sz, vx: 0, vy: 0, vz: 0, loose: 0.6 }); }
      if (o.onTick) o.onTick(this.t, g);
      if (H(g.x - to.x, g.z - to.z) < R && (g.by || g.held)) {
        if (o.ready && !o.ready()) return;
        c.emit({ type: 'cargoHome', x: g.x, y: g.y, z: g.z });
        c.cargo = null;
        if (o.onDone) o.onDone();
        M.next();
      }
    },
    // Wardens go for the core. Your squad runs with it, or picks it up.
    goal(a) {
      if (a.team === M.mine) {
        if (g.by === a) return { x: to.x, y: to.y ?? 0, z: to.z, radius: 3, hold: true };
        if (!g.by && g.held && g.loose > 2.5) return { x: g.x, y: g.y, z: g.z, radius: 1, hold: true };
        return M.escort(a, 13);
      }
      const v = g.by ? g.by.p.vel : g, s = 1.6;
      return { x: g.x + (v.x ?? v.vx) * s, y: g.y, z: g.z + (v.z ?? v.vz) * s, radius: 16, hold: false };
    },
    hud: () => ({ chips: [{ t: g && g.by ? g.by.name.toUpperCase() : 'LOOSE', by: g && g.by ? g.by.id : -1, s: g && g.by ? 'armed' : 'live' }] }),
    ways: () => (!g ? [] : g.by && g.by === D.me ? [wayTo(to, o.label || 'TAKE IT HOME', 'home', 6)] : [wayTo({ x: g.x, y: g.y, z: g.z }, g.by ? `COVER ${g.by.name.toUpperCase()}` : `GRAB THE ${g.kind === 'plans' ? 'PLANS' : 'CORE'}`, 'gold', 2), wayTo(to, o.label || 'HOME', 'home', 6)]),
    ...o.with,
  };
}

export function protectStage(D, M, o) {
  const c = D.c, q = o.target;
  let t = o.secs;
  return {
    id: o.id || 'protect', title: o.title || 'PROTECT THE WRECK', sub: o.sub || 'nothing gets through',
    start() { q.enabled = true; if (o.onStart) o.onStart(); },
    update(dt) {
      t -= dt;
      if (o.onTick) o.onTick(o.secs - t, t);
      if (!q.alive) { M.lose(o.lost || 'THE WRECK IS GONE'); return; }
      if (t <= 0) { if (o.onDone) o.onDone(); M.next(); }
    },
    goal(a) {
      if (a.team !== M.mine) { a.siege = q; const k = a.id * 1.7; return { x: q.x + Math.cos(k) * 20, y: q.y, z: q.z + Math.sin(k) * 20, radius: 9, hold: false }; }
      const k = a.id * 2.1 + Math.floor(M.time / 14);
      return { x: q.x + Math.cos(k) * 24, y: q.y, z: q.z + Math.sin(k) * 24, radius: 6, hold: false };
    },
    hud: () => ({ timer: Math.max(0, t), bar: { label: o.barLabel || 'WRECK', frac: Math.max(0, q.hp / q.max), cls: q.hp / q.max < 0.35 ? 'low' : '' } }),
    ways: () => [wayTo(q, o.label || 'PROTECT', 'home', 6)],
    ...o.with,
  };
}

export function huntStage(D, M, o) {
  let list = [];
  const alive = (u) => (u.unit ? u.alive : !u.dead);
  return {
    id: o.id || 'hunt', title: o.title || 'KNOCK THEM OUT', sub: o.sub || '',
    start() { list = (o.list ? o.list() : []) || []; if (o.onStart) o.onStart(list); },
    update() {
      if (o.onTick) o.onTick(this.t, list);
      if (this.t > (o.min || 0.5) && !list.some(alive) && (!o.done || o.done())) { if (o.onDone) o.onDone(); M.next(); }
    },
    add(u) { list.push(u); },
    hud: () => ({ chips: list.length > 1 ? [{ t: `${list.filter((u) => !alive(u)).length}/${list.length}`, s: 'live' }] : [] }),
    ways: () => list.filter(alive).map((u) => wayTo({ x: u.p.pos.x, y: u.p.pos.y + (u.cy || 1), z: u.p.pos.z }, o.label || u.name, 'enemy', (u.r || 1) + 2)),
    ...o.with,
  };
}

export function reachStage(D, M, o) {
  const to = o.to, R = o.r || 8;
  return {
    id: o.id || 'reach', title: o.title || 'KEEP MOVING', sub: o.sub || '',
    start() { if (o.onStart) o.onStart(); },
    update() {
      if (o.onTick) o.onTick(this.t);
      const L = [D.me, ...D.match.remotes].filter((a) => a && !a.dead);
      if (L.some((a) => H(a.p.pos.x - to.x, a.p.pos.z - to.z) < R && Math.abs(a.p.pos.y - (to.y ?? a.p.pos.y)) < (o.high || 14)) && (!o.ready || o.ready())) { if (o.onDone) o.onDone(); M.next(); }
    },
    goal(a) { return a.team === M.mine && o.lead ? { x: to.x, y: to.y ?? 0, z: to.z, radius: 4, hold: true } : null; },
    ways: () => [wayTo(to, o.label || 'GO', o.cls || 'home', 4)],
    ...o.with,
  };
}

// Something enormous is behind you. `kind`: 'strikes' | 'avalanche' | 'collapse'.
export function escapeStage(D, M, o) {
  const c = D.c, P = makePath(o.path);
  let ch = null, back = 0;
  const pos = (a) => { a.pathS = pathPos(P, a.p.pos.x, a.p.pos.z, a.pathS ?? null); return a.pathS; };
  return {
    id: o.id || 'escape', title: o.title || 'RUN', sub: o.sub || 'do not stop',
    start() {
      ch = { nid: ++c.nid, kind: o.kind, path: P, s: -(o.lead || 130), v: o.v0 || 14, width: o.width || 90, grace: o.grace ?? 2, placed: false };
      c.chaser = ch;
      if (o.onStart) o.onStart(ch);
      const q = M.checkpoint; back = q ? pathPos(P, q.x, q.z) : 0;      // carrying on from here: start at the right place
    },
    end() { c.chaser = null; },
    update(dt) {
      if (!ch.placed) {                 // first tick: everyone is standing where the stage really starts
        ch.placed = true;
        const all = [D.me, ...D.match.remotes].filter(Boolean); for (const a of all) a.pathS = null;
        ch.s = Math.max(0, Math.min(...all.map(pos))) - (o.lead || 130);
      }
      ch.grace -= dt;
      if (ch.grace < 0) ch.run = (ch.run || 0) + dt;
      const L = [D.me, ...D.match.remotes].filter((a) => a && !a.dead && a.team === M.mine);
      const front = L.length ? Math.max(...L.map(pos)) : ch.s + 120, slow = L.length ? Math.min(...L.map(pos)) : ch.s + 120;
      if (ch.grace >= 0 && o.creep && slow - ch.s > o.creepTo) ch.s += o.creep * dt;      // rolling into view
      if (ch.grace < 0) {
        // It never lets a fast runner relax, and gives a stumble a second chance.
        const gap = slow - ch.s, base = (o.speed || 34) * D.k.chase, pace = L.length ? Math.max(...L.map((a) => a.p.hSpeed)) : 0;
        let want = gap > 95 ? Math.max(base, pace + (gap - 95) * 0.3) : gap < 45 ? base * 0.72 : base;
        if (ch.run < 5) want = Math.min(want, pace + 4);        // let them get moving first
        ch.v += (want - ch.v) * Math.min(1, dt * 1.4);
        ch.s = Math.min(P.total, ch.s + ch.v * dt);
      }
      ch.gap = slow - ch.s;
      if (o.kind === 'strikes' && ch.grace < 1.2) {
        ch.hit = (ch.hit || 0) - dt;
        if (ch.hit <= 0) {
          ch.hit = 0.17;
          const q = pathAt(P, ch.s + 14 + Math.random() * 26), w = (Math.random() - 0.5) * ch.width;
          c.strikeAt(q.x - q.tz * w, q.z + q.tx * w, { warn: 0.85 });
        }
      }
      for (const a of L) {
        const d = pos(a) - ch.s;
        if (d < 4 && ch.grace < 0) c.hurt(a, 70 * dt * 3, a.p.pos.x, a.p.pos.y, a.p.pos.z + 5, null, { id: o.kind === 'strikes' ? 'overcast' : o.kind, dot: true });
      }
      if (o.onTick) o.onTick(this.t, ch, front / P.total);
      if (L.some((a) => P.total - pos(a) < (o.r || 14))) { if (o.onDone) o.onDone(); M.next(); }
    },
    onEvent(e) {
      // Caught: come back a little further on with a head start.
      if (e.type === 'actorDeath' && (e.actor.human || e.actor.remote) && ch) { back = Math.max(0, pos(e.actor) - 20); ch.grace = 5.5; ch.run = 0; ch.s = Math.min(ch.s, back - 130); ch.v = 12; }
    },
    spawn(team, a) {
      if (team !== M.mine || !ch) return null;
      const lead = a && (a.human || a.remote) ? back : Math.max(back, ch.s + 150);
      const q = pathAt(P, lead);
      if (a) a.pathS = lead;
      return { x: q.x, z: q.z, yaw: Math.atan2(-q.tx, -q.tz) };
    },
    goal(a) {
      if (a.team !== M.mine) return null;
      const q = pathAt(P, pos(a) + 60);
      return { x: q.x, y: c.terrain.height(q.x, q.z), z: q.z, radius: 3, hold: false };
    },
    hud: () => ({ bar: { label: o.barLabel || 'IT IS BEHIND YOU', frac: ch ? Math.max(0, Math.min(1, (ch.gap ?? 100) / 180)) : 1, cls: ch && ch.gap < 60 ? 'low' : 'chase' } }),
    ways: () => { const s = Math.max(0, ...[D.me, ...D.match.remotes].map((a) => (a && a.pathS) || 0)), q = pathAt(P, Math.min(P.total, s + 110));      // ahead of whoever is in front
      return [wayTo({ x: q.x, y: c.terrain.height(q.x, q.z), z: q.z }, `${Math.max(0, Math.round(P.total - s))} m TO GO`, 'home raw', 5)]; },
    ...o.with,
  };
}

export function waitStage(D, M, o) {
  return {
    id: o.id || 'wait', title: o.title || '', sub: o.sub || '', quiet: !o.title, noFail: !!o.noFail, noFoes: !!o.noFoes,
    start() { if (o.onStart) o.onStart(); },
    update() { if (o.onTick) o.onTick(this.t); if (o.until ? o.until(this.t) : this.t >= (o.secs || 3)) { if (o.onDone) o.onDone(); M.next(); } },
    ways: () => [],
    ...o.with,
  };
}
