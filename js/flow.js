// Flow: the reward for never stopping. Speed, clean landings, tricks and good
// hits fill a meter; full, it becomes a Sunrun: ten seconds of being the thing
// the Overcast should be afraid of. Also hands out medals. Pure JS.

export const MEDALS = {
  midair: { name: 'Midair', desc: 'Hit someone in the air with a direct shot.', pay: 3, flow: 26 },
  slam: { name: 'Body Check', desc: 'Knock someone out by skiing into them.', pay: 3, flow: 24 },
  long: { name: 'Long Shot', desc: 'Knock someone out from 120 m or more.', pay: 2, flow: 16 },
  double: { name: 'Double', desc: 'Two knock-outs within 4 seconds.', pay: 2, flow: 14 },
  triple: { name: 'Triple', desc: 'Three knock-outs within 4 seconds of each other.', pay: 4, flow: 20 },
  spree: { name: 'Avalanche', desc: 'Five knock-outs without falling.', pay: 4, flow: 20 },
  storm: { name: 'Whiteout', desc: 'Ten knock-outs without falling.', pay: 8, flow: 30 },
  lamp: { name: 'Lamplit', desc: 'Your Sunlamp swallowed an Overcast strike.', pay: 4, flow: 20 },
  clean: { name: 'Clean Line', desc: 'Three clean landings in a row at speed.', pay: 2, flow: 18 },
  fast: { name: 'Two Hundred', desc: 'Go faster than 200 km/h.', pay: 1, flow: 10, once: 30 },
  mach: { name: 'Three Hundred', desc: 'Go faster than 300 km/h.', pay: 5, flow: 26, once: 40 },
  grind: { name: 'Wire Act', desc: 'Knock someone out while riding a lift cable.', pay: 5, flow: 24 },
  chord: { name: 'Choir', desc: 'Shatter three enemies with one chord.', pay: 5, flow: 24 },
  tied: { name: 'Package Deal', desc: 'Tie two enemies together.', pay: 2, flow: 14 },
  saver: { name: 'Cold Hands', desc: 'Disarm a charge in its last 5 seconds.', pay: 5, flow: 26 },
  dodge: { name: 'Read the Weather', desc: 'Leave a strike ring in its last half second.', pay: 1, flow: 14, once: 6 },
  hop: { name: 'Hopscotch', desc: 'Clear the Root Anchor\'s heartbeat three times running.', pay: 4, flow: 20 },
  leg: { name: 'Table Manners', desc: 'Break a Harrow\'s leg.', pay: 3, flow: 20 },
  boss: { name: 'Bigger They Are', desc: 'Bring down something enormous.', pay: 10, flow: 50 },
  sunny: { name: 'Sunny Side', desc: 'Three knock-outs in one Sunrun.', pay: 5, flow: 0 },
  comeback: { name: 'Still Here', desc: 'Knock someone out with less than 15 health left.', pay: 3, flow: 20 },
  bank: { name: 'Hot Potato', desc: 'Throw the core to yourself and catch it.', pay: 3, flow: 20 },
  popper: { name: 'Pest Control', desc: 'Pop five Burrs in ten seconds.', pay: 4, flow: 20 },
  bird: { name: 'Falconer', desc: 'Knock out a target your kestrel marked.', pay: 2, flow: 14 },
};
export const MEDAL_ORDER = Object.keys(MEDALS);
export const SUNRUN = { secs: 10, dmg: 1.25, jet: 1.18, regen: 1.6 };

export class Flow {
  constructor(me, combat) {
    this.me = me; this.c = combat;
    this.v = 0; this.sun = 0; this.t = 0; this.idle = 0;
    this.kills = []; this.streak = 0; this.cleanN = 0; this.burrs = []; this.hops = 0; this.sunKills = 0; this.cooldowns = {};
    this.out = []; this.count = {}; this.pay = 0; this.top = 0; this.inRing = null; this.threw = 0; this.quiet = false;
  }
  take() { const o = this.out; this.out = []; return o; }
  add(n) { if (this.sun <= 0) this.v = Math.max(0, Math.min(100, this.v + n)); }
  award(id) {
    const M = MEDALS[id];
    if (!M || this.quiet) return;
    if (M.once) { if (this.t < (this.cooldowns[id] || 0)) return; this.cooldowns[id] = this.t + M.once; }
    this.count[id] = (this.count[id] || 0) + 1;
    this.pay += M.pay;
    this.add(M.flow);
    this.out.push({ type: 'medal', id, name: M.name, n: this.count[id] });
  }

  // Combat events that are about you.
  onEvent(e) {
    const me = this.me;
    if (e.type === 'kill') {
      const t = this.t;
      this.kills = this.kills.filter((k) => t - k < 4); this.kills.push(t);
      this.streak++;
      this.add(9);
      if (e.midair) this.award('midair');
      if (e.weapon === 'slam') this.award('slam');
      if (e.kind === 'actor' && e.dist >= 120) this.award('long');
      if (this.kills.length === 2) this.award('double'); else if (this.kills.length === 3) this.award('triple');
      if (this.streak === 5) this.award('spree'); else if (this.streak === 10) this.award('storm');
      if (me.p.grind) this.award('grind');
      if (me.health < 15 && !me.dead) this.award('comeback');
      if (e.boss) this.award('boss');
      if (e.unitKind === 'burr') { this.burrs = this.burrs.filter((k) => t - k < 10); this.burrs.push(t); if (this.burrs.length === 5) { this.award('popper'); this.burrs = []; } }
      if (this.sun > 0) { this.sunKills++; if (this.sunKills === 3) this.award('sunny'); this.sun = Math.min(SUNRUN.secs, this.sun + 1.2); }
      if (this.lastMark && t - this.lastMark < 4.5) { this.award('bird'); this.lastMark = 0; }
    } else if (e.type === 'hit') { if (!e.dot) this.add(e.direct ? 1.6 : 0.8); } else if (e.type === 'lampSave') this.award('lamp');
    else if (e.type === 'death') { this.v *= 0.35; this.streak = 0; this.sun = 0; this.cleanN = 0; this.hops = 0; } else if (e.type === 'ember') this.add(1.5);
    else if (e.type === 'shatter' && e.human) { this.rings = (this.rings || []).filter((k) => this.t - k < 0.7); this.rings.push(this.t); if (this.rings.length === 3) this.award('chord'); }
    else if (e.type === 'tied' && e.human) this.award('tied');
    else if (e.type === 'marked' && e.human) this.lastMark = this.t;
    else if (e.type === 'partBreak' && e.kind === 'leg' && e.human) this.award('leg');
    else if (e.type === 'hopped') { this.hops++; if (this.hops % 3 === 0) this.award('hop'); } else if (e.type === 'hurt' && e.weapon === 'beat') this.hops = 0;
    else if (e.type === 'cargoThrow' && e.actor === me) this.threw = this.t; else if (e.type === 'cargoUp' && e.actor === me && this.threw && this.t - this.threw < 8) { this.award('bank'); this.threw = 0; }
  }
  onMode(e) { if (e.type === 'disarmed' && e.by === this.me.id && e.obj && e.left <= 5) this.award('saver'); }

  // Once a frame, after the player has moved.
  update(dt, player) {
    this.t += dt;
    const s = player.speed, E = player.events, me = this.me;
    this.top = Math.max(this.top, s);
    if (me.dead) return;
    // Speed fills it, standing still drains it.
    if (s > 26) { this.add((s - 26) * 0.075 * dt); this.idle = 0; } else { this.idle += dt; if (this.idle > 1.2) this.add(-7 * dt); }
    if (E.clean) { this.cleanN++; this.add(5); this.out.push({ type: 'clean' }); if (this.cleanN % 3 === 0) this.award('clean'); }
    if (E.land > 14 && !E.clean) this.cleanN = 0;
    if (E.gate) this.add(6);
    if (E.pad) this.add(5);
    if (player.grind) this.add(7 * dt);
    if (s > 55.6) this.award('fast');
    if (s > 83.4) this.award('mach');
    // Getting out of a red ring at the last moment.
    let ring = null;
    for (const q of this.c.strikes) if (q.team !== me.team && Math.hypot(q.x - player.pos.x, q.z - player.pos.z) < q.r) ring = q;
    if (this.inRing && this.inRing !== ring && this.inRing.warn - this.inRing.t < 0.5 && !me.dead) this.award('dodge');
    this.inRing = ring;
    if (this.sun > 0) { this.sun -= dt; if (this.sun <= 0) { this.v = 0; this.end(); } }
    else if (this.v >= 100) this.start();
  }
  start() {
    this.sun = SUNRUN.secs; this.v = 100; this.sunKills = 0;
    this.me.dmgOut = (this.me.baseOut || 1) * SUNRUN.dmg;
    this.me.p.energy = this.me.p.energyMax;
    this.me.sunrun = true;
    this.me.lo.applyTo(this.me.p, { ...(this.me.boon || {}), jet: ((this.me.boon && this.me.boon.jet) || 1) * SUNRUN.jet, regen: ((this.me.boon && this.me.boon.regen) || 1) * SUNRUN.regen });
    this.out.push({ type: 'sunrun', on: true });
  }
  end() {
    this.me.dmgOut = this.me.baseOut || 1; this.me.sunrun = false;
    this.me.lo.applyTo(this.me.p, this.me.boon);
    this.out.push({ type: 'sunrun', on: false });
  }
  get frac() { return this.sun > 0 ? this.sun / SUNRUN.secs : this.v / 100; }
}
