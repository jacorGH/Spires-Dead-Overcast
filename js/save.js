// Everything the game remembers on this phone: campaign progress, stars,
// salvage, mods, medals, signal logs, best scores and settings that are not
// about controls. One key, plain JSON, so it is easy to back up or clear.

import { WEAPONS, MODS, CLASSES, PACKS, WEAPON_ORDER, CLASS_ORDER, PACK_ORDER } from './loadout.js';

const KEY = 'spires.save';
const FRESH = {
  v: 1, unlocked: 0, results: {}, diff: 'normal', salvage: 0, owned: [], fitted: {}, logs: [], medals: {}, seen: {}, best: {}, contracts: {},
  stats: { kills: 0, midairs: 0, slams: 0, deaths: 0, embers: 0, top: 0, time: 0 }, openAll: false, last: null,
};

const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

export class Save {
  constructor() {
    this.d = structuredClone(FRESH);
    this.isNew = true;
    const s = store();
    if (!s) return;
    try {
      const raw = s.getItem(KEY);
      if (raw) { Object.assign(this.d, JSON.parse(raw)); this.d.stats = { ...FRESH.stats, ...this.d.stats }; this.isNew = false; } else this.migrate(s);
    } catch { /* damaged save: start fresh rather than crash */ }
  }
  // Players of the three-mission version keep what they finished.
  migrate(s) {
    const old = JSON.parse(s.getItem('ridgerunner.campaign') || 'null');
    if (!old || !old.results) return;
    for (const id of Object.keys(old.results)) if (old.results[id].won) this.d.results[id] = { won: true, stars: 1, kills: old.results[id].kills || 0 };
    this.d.unlocked = Math.min(4, Math.max(0, old.unlocked || 0));
    if (this.d.unlocked > 1) this.isNew = false;
    this.write();
  }
  write() { const s = store(); if (!s) return; try { s.setItem(KEY, JSON.stringify(this.d)); } catch { /* storage full or private mode */ } }
  wipe() { this.d = structuredClone(FRESH); this.write(); }

  // ---------------------------------------------------------------- campaign
  won(id) { return !!(this.d.results[id] && this.d.results[id].won); }
  stars(id) { return (this.d.results[id] && this.d.results[id].stars) || 0; }     // a bit for each star: 1 won, 2 tickets, 4 hard
  starCount(id) { const b = this.stars(id); return (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1); }
  get totalStars() { return Object.keys(this.d.results).reduce((n, id) => n + this.starCount(id), 0); }
  isOpen(id) { return this.d.openAll || id <= this.d.unlocked; }
  // Returns { stars, fresh, salvage }: which stars are new, and what they paid.
  finish(id, { stars, kills = 0, time = 0 }) {
    const prev = this.d.results[id] || { won: false, stars: 0, kills: 0 }, fresh = stars & ~prev.stars;
    const n = (fresh & 1) + ((fresh >> 1) & 1) + ((fresh >> 2) & 1), pay = 20 + n * 20;
    this.d.results[id] = { won: true, stars: prev.stars | stars, kills: Math.max(prev.kills || 0, kills), time: prev.time ? Math.min(prev.time, time) : time };
    this.d.unlocked = Math.max(this.d.unlocked, id + 1);
    this.pay(pay);
    this.write();
    return { fresh, salvage: pay };
  }

  // ---------------------------------------------------------------- gear
  // What a weapon, class or pack needs: the mission that hands it out.
  has(thing) { return this.d.openAll || !thing || (thing.unlock || 0) === 0 || this.won(thing.unlock); }
  get weapons() { return WEAPON_ORDER.filter((id) => this.has(WEAPONS[id])); }
  get classes() { return CLASS_ORDER.filter((id) => this.has(CLASSES[id])); }
  get packs() { return PACK_ORDER.filter((id) => this.has(PACKS[id])); }
  // Things mission `id` gives you.
  rewards(id) {
    return [
      ...WEAPON_ORDER.filter((w) => WEAPONS[w].unlock === id && id > 0).map((w) => ({ kind: 'weapon', id: w, name: WEAPONS[w].name, desc: WEAPONS[w].desc })),
      ...CLASS_ORDER.filter((c) => CLASSES[c].unlock === id && id > 0).map((c) => ({ kind: 'class', id: c, name: `${CLASSES[c].name} class`, desc: CLASSES[c].desc })),
      ...PACK_ORDER.filter((p) => PACKS[p].unlock === id && id > 0).map((p) => ({ kind: 'pack', id: p, name: PACKS[p].name, desc: PACKS[p].desc })),
    ];
  }
  ownsMod(w, m) { return this.d.openAll || this.d.owned.includes(`${w}:${m}`); }
  buyMod(w, m) {
    const M = (MODS[w] || []).find((q) => q.id === m);
    if (!M || this.ownsMod(w, m) || this.d.salvage < M.cost) return false;
    this.d.salvage -= M.cost; this.d.owned.push(`${w}:${m}`); this.d.fitted[w] = m; this.write();
    return true;
  }
  fitMod(w, m) { if (m && !this.ownsMod(w, m)) return; if (m) this.d.fitted[w] = m; else delete this.d.fitted[w]; this.write(); }
  get mods() { const o = {}; for (const w of Object.keys(this.d.fitted)) if (this.ownsMod(w, this.d.fitted[w])) o[w] = this.d.fitted[w]; return o; }
  pay(n) { this.d.salvage = Math.max(0, Math.round(this.d.salvage + n)); }

  // ---------------------------------------------------------------- finds, medals, records
  findLog(id) { if (this.d.logs.includes(id)) return false; this.d.logs.push(id); this.pay(8); this.write(); return true; }
  medal(id) { this.d.medals[id] = (this.d.medals[id] || 0) + 1; }
  // Keep a best score. `low`: smaller is better. Returns true for a new record.
  record(key, value, low = false, extra = null) {
    const p = this.d.best[key];
    if (p && (low ? p.value <= value : p.value >= value)) return false;
    this.d.best[key] = { value, ...(extra || {}) }; this.write();
    return true;
  }
  best(key) { return this.d.best[key] || null; }
  addStats(s) { for (const k of Object.keys(s)) this.d.stats[k] = k === 'top' ? Math.max(this.d.stats.top, s.top) : (this.d.stats[k] || 0) + s[k]; this.write(); }
}
