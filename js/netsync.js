// Multiplayer game sync on top of net.js.
//
// HostSync   - runs on the host. Turns friends' messages into actions on their
//              troopers and sends every phone a snapshot + events 20x a second.
// ClientMatch - runs on a friend's phone in place of RushMatch. It mirrors the
//              host's world into a local Combat (for the renderer and HUD),
//              runs the friend's own movement locally so it feels instant, and
//              sends fire / ability requests up to the host.

import { Player } from './physics.js';
import { Loadout, WEAPONS, BEACON, CLASSES, CLASS_ORDER } from './loadout.js';
import { ENEMY_WEAPONS } from './combat.js';
import { RushMode } from './rush.js';
import { NET_VERSION } from './net.js';

const SNAP_DT = 1 / 20;
const MODE_EVENTS = new Set(['armed', 'disarmed', 'objDestroyed', 'sector', 'end']);
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const TARGET_LISTS = { gen: 'gens', turret: 'turrets', drone: 'drones', objective: 'objectives' };

function projDef(id) { return WEAPONS[id] || ENEMY_WEAPONS[id] || (id === 'beacon' ? BEACON : null) || WEAPONS.shard; }

// ------------------------------------------------------------------ event (de)serialisation
// Events point at live objects (actors, turrets, strikes...). Over the wire they
// become small references the other side resolves against its own mirror.
function serEvent(e, c) {
  const out = {};
  for (const k in e) {
    const v = e[k];
    if (v === null || v === undefined || typeof v !== 'object') { out[k] = v; continue; }
    if (Array.isArray(v)) { out[k] = v; continue; }
    if (v.p && v.lo) { out[k] = { $a: v.id }; continue; }
    if (v.nid) { out[k] = { $n: v.nid }; continue; }
    const list = TARGET_LISTS[v.kind] || (v.letter ? 'objectives' : null);
    if (list) { out[k] = { $x: list, i: c[list].indexOf(v) }; continue; }
    const ci = c.crates.indexOf(v);
    if (ci >= 0) { out[k] = { $c: ci }; continue; }
    // Anything else is dropped (it would not survive JSON anyway).
  }
  return out;
}

// ------------------------------------------------------------------ host
export class HostSync {
  constructor({ net, match, combat, mission, weather, hostName, versus, onRoster, onToast, customMap = null }) {
    Object.assign(this, { net, match, c: combat, mission, weather, versus, onRoster, onToast, customMap });
    this.hostName = hostName || 'Host';
    this.clients = new Map(); // peerId -> { a, name }
    this.queue = [];
    this.acc = 0;
  }

  get code() { return this.net.code; }

  onMsg(peer, m) {
    if (!m || typeof m !== 'object') return;
    if (m.k === 'hello') return this.hello(peer, m);
    // A friend's phone fetching our custom map before it builds the battlefield.
    if (m.k === 'getmap') { this.net.send(peer, { k: 'map', map: this.customMap, role: this.mission.role, w: this.weather.id }); return; }
    const cl = this.clients.get(peer);
    if (!cl) return;
    const a = cl.a, c = this.c;
    switch (m.k) {
      case 'st': this.applyState(a, m.s); break;
      case 'fire': {
        if (a.dead) break;
        const i = a.lo.weapons.indexOf(m.w);
        if (i < 0) break;
        a.lo.cur = i;
        a.lo.cool = 0; // the friend's phone already enforced the refire rate
        c.tryFire(a, vec(m.o), vec(m.d), { charge: m.c, aimDist: m.ad });
        break;
      }
      case 'ab': if (!a.dead) c.useAbility(a, vec(m.o), vec(m.d)); break;
      case 'pack': c.usePack(a); break;
      case 'kit': {
        a.lo.set(m.weapons || a.lo.weapons, m.pack, m.cls);
        a.lo.applyTo(a.p);
        a.maxHealth = CLASSES[a.lo.cls].hp;
        a.health = Math.min(a.health, a.maxHealth);
        this.sendRoster();
        break;
      }
      case 'kill': if (!a.dead) c.hurt(a, 999, a.p.pos.x, a.p.pos.y, a.p.pos.z); break;
      default: break;
    }
  }

  hello(peer, m) {
    if (this.clients.has(peer)) return;
    if (m.ver !== NET_VERSION) {
      this.net.send(peer, { k: 'reject', why: `Version mismatch: host has ${NET_VERSION}, you have ${m.ver}. Reload the page.` });
      return;
    }
    const hostTeam = this.match.human ? this.match.human.team : 'blue';
    let team = hostTeam;
    if (this.versus) {
      // Put each new friend on the side with fewer humans (the host counts on theirs).
      const other = hostTeam === 'blue' ? 'red' : 'blue';
      let mine = 1, theirs = 0;
      for (const { a } of this.clients.values()) { if (a.team === hostTeam) mine++; else theirs++; }
      team = theirs < mine ? other : hostTeam;
    }
    const name = String(m.name || 'Trooper').replace(/[<>&"]/g, '').slice(0, 14) || 'Trooper';
    const kit = { cls: CLASSES[m.cls] ? m.cls : 'assault', weapons: Array.isArray(m.weapons) ? m.weapons.filter((w) => WEAPONS[w]).slice(0, 3) : ['xbow', 'shard', 'glaive'], pack: m.pack };
    if (!kit.weapons.length) kit.weapons = ['xbow', 'shard', 'glaive'];
    const a = this.match.addRemote(peer, name, team, kit);
    if (!a) { this.net.send(peer, { k: 'reject', why: 'The squad is full (12 troopers).' }); return; }
    this.clients.set(peer, { a, name });
    this.net.send(peer, {
      k: 'welcome', id: a.id, m: this.mission.id, w: this.weather.id, roster: this.roster(), versus: this.versus,
    });
    this.sendRoster();
    if (this.onToast) this.onToast(`${name} joined ${team === hostTeam ? 'your squad' : 'the other side'}`);
    if (this.onRoster) this.onRoster();
  }

  leave(peer) {
    const cl = this.clients.get(peer);
    if (!cl) return;
    this.clients.delete(peer);
    this.match.removeRemote(peer);
    this.sendRoster();
    if (this.onToast) this.onToast(`${cl.name} left — a bot takes over`);
    if (this.onRoster) this.onRoster();
  }

  roster() {
    return this.c.actors.map((a) => [a.id, a.team, a.human ? this.hostName : a.name, a.lo.cls, a.human || a.remote ? 1 : 0]);
  }
  sendRoster() { this.net.broadcast({ k: 'roster', roster: this.roster() }); }

  // A friend's own movement. Anything the host did to their velocity or energy
  // since the last report (knockback, wells, hooks, wind, shield drain) is kept
  // in pend* and sent back so their phone can apply it.
  applyState(a, s) {
    if (!Array.isArray(s) || s.length < 12 || a.dead) return;
    const p = a.p;
    a.pendV.x += p.vel.x - a.netV0.x; a.pendV.y += p.vel.y - a.netV0.y; a.pendV.z += p.vel.z - a.netV0.z;
    a.pendE += p.energy - a.netE0;
    p.pos.x = s[0]; p.pos.y = s[1]; p.pos.z = s[2];
    p.vel.x = s[3]; p.vel.y = s[4]; p.vel.z = s[5];
    p.yaw = s[6]; p.pitch = s[7];
    const f = s[8] | 0;
    p.grounded = !!(f & 2); p.jetting = !!(f & 4); p.skiing = !!(f & 8);
    p.energy = s[9]; p.gn.y = s[10]; p.airTime = s[11];
    a.netV0 = { x: p.vel.x, y: p.vel.y, z: p.vel.z };
    a.netE0 = p.energy;
  }

  // Call once per host frame with that frame's events.
  tick(dt, cev, mev) {
    for (const e of cev) if (e.to !== 'host' && e.type !== 'progress') this.queue.push(e);
    for (const e of mev) if (e.type !== 'progress') this.queue.push(e);
    this.acc += dt;
    if (this.acc < SNAP_DT) return;
    this.acc = 0;
    if (!this.clients.size) { this.queue.length = 0; return; }
    const c = this.c;
    const S = this.snapshot();
    const evs = this.queue.map((e) => [e.to || null, serEvent(e, c)]);
    this.queue.length = 0;
    for (const [peer, { a }] of this.clients) {
      const p = a.p;
      a.pendV.x += p.vel.x - a.netV0.x; a.pendV.y += p.vel.y - a.netV0.y; a.pendV.z += p.vel.z - a.netV0.z;
      a.pendE += p.energy - a.netE0;
      a.netV0 = { x: p.vel.x, y: p.vel.y, z: p.vel.z };
      a.netE0 = p.energy;
      const Y = {
        dv: [r2(a.pendV.x), r2(a.pendV.y), r2(a.pendV.z)], de: r2(a.pendE),
        hp: Math.ceil(a.health), mh: a.maxHealth, ammo: a.lo.ammo, ab: r2(a.lo.abilityCool || 0),
        sh: a.lo.shieldOn ? 1 : 0, pc: r2(a.lo.packCool || 0), os: a.onStation ? 1 : 0, k: a.kills, d: a.deaths, md: a.midairs,
      };
      a.pendV = { x: 0, y: 0, z: 0 }; a.pendE = 0;
      const E = [];
      for (const [to, e] of evs) if (!to || to === peer) E.push(e);
      this.net.send(peer, { k: 'snap', S, Y, E });
    }
  }

  snapshot() {
    const c = this.c, mode = this.match.mode;
    return {
      t: r2(c.time),
      a: c.actors.map((a) => {
        const p = a.p;
        const f = (a.dead ? 1 : 0) | (p.grounded ? 2 : 0) | (p.jetting ? 4 : 0) | (p.skiing ? 8 : 0) | (a.lo.shieldOn ? 16 : 0);
        return [a.id, r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.vel.x), r2(p.vel.y), r2(p.vel.z), r3(p.yaw), r3(p.pitch),
          Math.ceil(a.health), f, CLASS_ORDER.indexOf(a.lo.cls), a.hook ? [r2(a.hook.x), r2(a.hook.y), r2(a.hook.z)] : 0];
      }),
      p: c.proj.map((q) => [q.nid, q.def.id, r2(q.x), r2(q.y), r2(q.z), r2(q.vx), r2(q.vy), r2(q.vz), q.team]),
      w: c.wells.map((w) => [w.nid, r2(w.x), r2(w.y), r2(w.z), w.r, r2(w.t), w.life, w.team]),
      s: c.strikes.map((s) => [s.nid, r2(s.x), r2(s.y), r2(s.z), r2(s.t), s.warn, s.r, s.called ? 1 : 0]),
      k: c.clouds.map((k) => [k.nid, r2(k.x), r2(k.y), r2(k.z), r2(k.next), k.def.id]),
      tu: c.turrets.map((t) => [t.alive ? 1 : 0, r3(t.yaw), r3(t.pitch), r2(t.x), r2(t.y), r2(t.z), t.team, t.small ? 1 : 0, t.owner ? t.owner.id : -1, t.enabled ? 1 : 0, Math.ceil(t.hp)]),
      g: c.gens.map((g) => [g.alive ? 1 : 0, Math.ceil(g.hp)]),
      d: c.drones.map((d) => [d.alive ? 1 : 0, r2(d.x), r2(d.y), r2(d.z), r2(d.vx), r2(d.vz)]),
      o: c.objectives.map((o) => [o.alive ? 1 : 0, Math.ceil(o.hp), o.armed ? 1 : 0, r2(o.armT), r2(o.det), r2(o.disarmT), o.done ? 1 : 0, o.enabled ? 1 : 0]),
      c: c.crates.map((k) => [r2(k.x), r2(k.y), r2(k.z), k.team, r3(k.yaw || 0)]),
      ds: c.deployedList.map((s) => [s.owner ? s.owner.id : -1, r2(s.x), r2(s.y), r2(s.z), s.team, r3(s.yaw || 0)]),
      m: [mode.sector, mode.tickets, mode.state, mode.winner, r2(mode.time)],
    };
  }

  close() { this.net.close(); }
}

function vec(a) { return Array.isArray(a) ? { x: +a[0] || 0, y: +a[1] || 0, z: +a[2] || 0 } : { x: 0, y: 0, z: -1 }; }

// ------------------------------------------------------------------ client
export class ClientMatch {
  constructor({ world, terrain, combat, mission, me, net, name, onRoster, onStatus }) {
    Object.assign(this, { world, terrain, c: combat, mission, human: me, net, name, onRoster, onStatus });
    this.isClient = true;
    this.mode = new RushMode(world, combat, mission);
    this.bots = [];
    this.byId = new Map([[me.id, me]]);
    this.myId = null;
    this.ready = false;
    this.cev = []; this.mev = [];
    this.projMap = new Map(); this.wellMap = new Map(); this.strikeMap = new Map(); this.cloudMap = new Map();
    this.sendAcc = 0;
    this.lastSnap = 0;
    me.dead = true; // until the host places us
    combat.enabled = true;
  }

  onMsg(m) {
    if (!m || typeof m !== 'object') return;
    switch (m.k) {
      case 'welcome': {
        if (m.m !== this.mission.id) { this.onStatus && this.onStatus('wrongMission', m); return; }
        this.myId = m.id;
        this.human.id = m.id;
        this.byId.clear();
        this.byId.set(m.id, this.human);
        this.applyRoster(m.roster);
        this.ready = true;
        this.onStatus && this.onStatus('joined', m);
        break;
      }
      case 'roster': if (this.ready) this.applyRoster(m.roster); break;
      case 'snap': if (this.ready) this.applySnap(m); break;
      case 'reject': this.onStatus && this.onStatus('rejected', m); break;
      case 'full': this.onStatus && this.onStatus('rejected', { why: 'The squad is full.' }); break;
      case 'bye': this.onStatus && this.onStatus('hostLeft', m); break;
      default: break;
    }
  }

  hello(lo) {
    this.net.send({ k: 'hello', ver: NET_VERSION, name: this.name, cls: lo.cls, weapons: lo.weapons, pack: lo.pack });
  }
  sendKit(lo) { this.net.send({ k: 'kit', cls: lo.cls, weapons: lo.weapons, pack: lo.pack }); }
  suicide() { this.net.send({ k: 'kill' }); }

  applyRoster(list) {
    const c = this.c;
    const actors = [];
    for (const [id, team, name, cls, isHuman] of list) {
      let a = this.byId.get(id);
      if (!a) {
        const p = new Player();
        const lo = new Loadout({ cls, weapons: ['xbow'], pack: null });
        a = {
          id, team, p, lo, human: false, name, bot: null, health: 100, maxHealth: CLASSES[cls] ? CLASSES[cls].hp : 100,
          dead: true, deadT: 0, waiting: false, lastHurt: 99, hook: null, crateT: 0, kills: 0, deaths: 0, midairs: 0, onStation: null,
          net: null,
        };
        this.byId.set(id, a);
      }
      a.team = team;
      if (a !== this.human) { a.name = name; a.lo.cls = CLASSES[cls] ? cls : 'assault'; a.isPlayer = !!isHuman; }
      actors[id] = a;
    }
    c.actors = actors.filter(Boolean);
    c.human = this.human;
    this.bots = c.actors.filter((a) => a !== this.human);
    if (this.onRoster) this.onRoster();
  }

  ref(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    const c = this.c;
    if ('$a' in v) return this.byId.get(v.$a) || null;
    if ('$n' in v) return this.projMap.get(v.$n) || this.wellMap.get(v.$n) || this.strikeMap.get(v.$n) || this.cloudMap.get(v.$n) || null;
    if ('$x' in v) return (c[v.$x] || [])[v.i] || null;
    if ('$c' in v) return c.crates[v.$c] || null;
    return v;
  }

  applySnap({ S, Y, E }) {
    const c = this.c, me = this.human, now = performance.now();
    this.lastSnap = now;
    c.time = S.t;

    // Troopers.
    for (const row of S.a) {
      const [id, x, y, z, vx, vy, vz, yaw, pitch, hp, f, ci, hk] = row;
      const a = this.byId.get(id);
      if (!a) continue;
      const wasDead = a.dead;
      a.dead = !!(f & 1);
      a.lo.shieldOn = !!(f & 16);
      a.hook = hk ? { x: hk[0], y: hk[1], z: hk[2] } : null;
      if (a === me) continue;
      a.health = hp;
      a.lo.cls = CLASS_ORDER[ci] || a.lo.cls;
      const p = a.p;
      p.grounded = !!(f & 2); p.jetting = !!(f & 4); p.skiing = !!(f & 8);
      a.net = { x, y, z, vx, vy, vz, yaw, pitch, t: now };
      if (!a.seen || wasDead !== a.dead || Math.hypot(p.pos.x - x, p.pos.y - y, p.pos.z - z) > 25) {
        p.pos.x = x; p.pos.y = y; p.pos.z = z; p.yaw = yaw; a.seen = true;
      }
      p.vel.x = vx; p.vel.y = vy; p.vel.z = vz;
    }

    // Projectiles, wells, strikes, clouds: keep stable objects per network id.
    c.proj = this.sync(this.projMap, S.p, ([nid, id, x, y, z, vx, vy, vz, team], o) => {
      if (!o) o = { nid, def: projDef(id), team };
      o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz;
      return o;
    });
    c.wells = this.sync(this.wellMap, S.w, ([nid, x, y, z, r, t, life, team], o) => {
      if (!o) o = { nid, team, pull: 0 };
      Object.assign(o, { x, y, z, r, t, life });
      return o;
    });
    c.strikes = this.sync(this.strikeMap, S.s, ([nid, x, y, z, t, warn, r, called], o) => {
      if (!o) o = { nid, called: !!called };
      Object.assign(o, { x, y, z, t, warn, r });
      return o;
    });
    c.clouds = this.sync(this.cloudMap, S.k, ([nid, x, y, z, next, id], o) => {
      if (!o) o = { nid, def: WEAPONS[id] || WEAPONS.thunder };
      Object.assign(o, { x, y, z, next });
      return o;
    });

    // Defences and objectives.
    S.tu.forEach(([alive, yaw, pitch, x, y, z, team, small, owner, enabled, hp], i) => {
      let t = c.turrets[i];
      if (!t) {
        t = { kind: 'turret', i, team, group: null, small: !!small, hp, max: small ? 110 : hp || 100, alive: true, respawn: 0, cool: 1, yaw, pitch, enabled: true };
        c.turrets.push(t); c.targets.push(t);
      }
      Object.assign(t, { alive: !!alive, yaw, pitch, x, y, z, team, enabled: !!enabled, hp, owner: owner >= 0 ? this.byId.get(owner) || null : null });
    });
    S.g.forEach(([alive, hp], i) => { const g = c.gens[i]; if (g) { g.alive = !!alive; g.hp = hp; } });
    S.d.forEach(([alive, x, y, z, vx, vz], i) => { const d = c.drones[i]; if (d) Object.assign(d, { alive: !!alive, x, y, z, vx, vz }); });
    S.o.forEach(([alive, hp, armed, armT, det, disarmT, done, enabled], i) => {
      const o = c.objectives[i];
      if (o) Object.assign(o, { alive: !!alive, hp, armed: !!armed, armT, det, disarmT, done: !!done, enabled: !!enabled });
    });
    S.c.forEach(([x, y, z, team, yaw], i) => { if (!c.crates[i]) c.crates.push({ x, y, z, team, yaw, owner: null }); });
    // Dropped supply stations: keep one object per owner so meshes follow moves.
    if (S.ds) {
      const keep = [];
      for (const [oid, x, y, z, team, yaw] of S.ds) {
        const owner = this.byId.get(oid) || null;
        let s = c.deployedList.find((d) => d.owner === owner);
        if (!s) s = { owner, fixed: false };
        Object.assign(s, { x, y, z, team, yaw });
        keep.push(s);
      }
      c.deployedList = keep;
    }

    // Rush state.
    const [sector, tickets, state, winner, time] = S.m;
    const mode = this.mode;
    if (sector !== mode.sector) { mode.sector = sector; mode.activate(); }
    mode.tickets = tickets; mode.state = state; mode.winner = winner; mode.time = time;

    // My own numbers from the host.
    if (Y) {
      if (!me.dead) {
        me.p.vel.x += Y.dv[0]; me.p.vel.y += Y.dv[1]; me.p.vel.z += Y.dv[2];
        me.p.energy = Math.max(0, Math.min(me.p.energyMax, me.p.energy + Y.de));
        if (Y.dv[1] > 2) me.p.grounded = false;
      }
      me.health = Y.hp; me.maxHealth = Y.mh;
      for (const k in Y.ammo) me.lo.ammo[k] = Y.ammo[k];
      me.lo.abilityCool = Y.ab;
      me.lo.shieldOn = !!Y.sh;
      me.lo.packCool = Y.pc || 0;
      me.onStation = Y.os ? (me.onStation || {}) : null;
      me.kills = Y.k; me.deaths = Y.d; me.midairs = Y.md;
    }

    // Events (resolve references now that the mirror is up to date).
    for (const raw of E || []) {
      const e = {};
      for (const k in raw) e[k] = this.ref(raw[k]);
      delete e.to;
      if (e.by !== undefined) {
        e.human = e.by === this.myId;
        if (e.type === 'fire' && e.human) continue; // we already played our own shot
      } else if ('human' in e) e.human = false;
      if (e.type === 'respawn' || e.type === 'respawnReady') continue; // the host redeploys us
      if (e.type === 'respawned') {
        me.p.spawn({ x: e.x, y: e.y, z: e.z }, e.yaw);
        me.lo.applyTo(me.p);
        me.lo.refill();
        me.dead = false;
        me.health = me.maxHealth;
      }
      (MODE_EVENTS.has(e.type) ? this.mev : this.cev).push(e);
    }
  }

  sync(map, rows, make) {
    const out = [];
    const seen = new Set();
    for (const row of rows) {
      const o = make(row, map.get(row[0]));
      map.set(row[0], o);
      seen.add(row[0]);
      out.push(o);
    }
    for (const k of map.keys()) if (!seen.has(k)) map.delete(k);
    return out;
  }

  // The friend's own shot: check it locally (feels instant), ask the host to fire it.
  fire(a, o, d, opts = {}) {
    const lo = a.lo, w = lo.weapon;
    if (a.dead || lo.cool > 0) return false;
    if (w.energyCost) {
      if (a.p.energy < w.energyCost) { lo.cool = 0.25; this.cev.push({ type: 'msg', text: 'NOT ENOUGH ENERGY' }); return false; }
    } else {
      if ((lo.ammo[w.id] || 0) <= 0) { lo.cool = 0.35; this.cev.push({ type: 'empty' }); return false; }
      lo.ammo[w.id]--;
    }
    lo.cool = w.refire;
    this.net.send({ k: 'fire', w: w.id, o: [r2(o.x), r2(o.y), r2(o.z)], d: [r3(d.x), r3(d.y), r3(d.z)], c: opts.charge ?? 1, ad: r2(opts.aimDist ?? 100) });
    this.cev.push({ type: 'fire', weapon: w.id, human: true, x: o.x, y: o.y, z: o.z });
    return true;
  }

  usePack() { if (!this.human.dead) this.net.send({ k: 'pack' }); }

  ability(o, d) {
    if (this.human.dead) return;
    this.net.send({ k: 'ab', o: [r2(o.x), r2(o.y), r2(o.z)], d: [r3(d.x), r3(d.y), r3(d.z)] });
  }

  humanCanRespawn() { return false; }
  respawnHuman() { return null; }

  update(dt) {
    const c = this.c, me = this.human, now = performance.now();
    me.lo.cool -= dt;
    me.lo.abilityCool = Math.max(0, (me.lo.abilityCool || 0) - dt);
    me.lo.packCool = Math.max(0, (me.lo.packCool || 0) - dt);

    // Smooth everyone else toward where the host says they are (plus a little lookahead).
    for (const a of c.actors) {
      if (a === me || !a.net || a.dead) continue;
      const n = a.net, age = Math.min(0.25, (now - n.t) / 1000);
      const p = a.p, k = Math.min(1, dt * 12);
      p.pos.x += (n.x + n.vx * age - p.pos.x) * k;
      p.pos.y += (n.y + n.vy * age - p.pos.y) * k;
      p.pos.z += (n.z + n.vz * age - p.pos.z) * k;
      let dy = n.yaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      p.yaw += dy * k;
      p.pitch += (n.pitch - p.pitch) * k;
    }
    // Keep projectiles and timers moving between snapshots.
    for (const q of c.proj) {
      if (q.def.spiral) continue;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.vy -= (q.def.grav || 0) * dt;
    }
    for (const w of c.wells) w.t = Math.min(w.life, w.t + dt);
    for (const s of c.strikes) s.t = Math.min(s.warn, s.t + dt);
    for (const k of c.clouds) { k.next -= dt; if (k.next < 0) k.next += k.def.cloudInterval; }

    // Arming / disarming bar for me (the host only tracks its own).
    if (!me.dead && this.mode.state === 'play') {
      const att = me.team === this.mode.attTeam;
      for (const o of this.mode.live) {
        if (!this.mode.near(me, o)) continue;
        if (!o.armed && att) this.mev.push({ type: 'progress', obj: o, kind: 'ARMING', frac: o.armT / 2.5, contested: false });
        else if (o.armed && !att) this.mev.push({ type: 'progress', obj: o, kind: 'DISARMING', frac: o.disarmT / 3, contested: false });
        break;
      }
    }

    // Send my movement up.
    this.sendAcc += dt;
    if (this.sendAcc >= SNAP_DT && this.ready && !me.dead) {
      this.sendAcc = 0;
      const p = me.p;
      const f = (p.grounded ? 2 : 0) | (p.jetting ? 4 : 0) | (p.skiing ? 8 : 0);
      this.net.send({ k: 'st', s: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.vel.x), r2(p.vel.y), r2(p.vel.z), r3(p.yaw), r3(p.pitch), f, r2(p.energy), r3(p.gn.y), r2(p.airTime || 0)] });
    }

    const out = { combat: this.cev, mode: this.mev };
    this.cev = []; this.mev = [];
    return out;
  }

  get lagging() { return this.ready && performance.now() - this.lastSnap > 2500; }
}
