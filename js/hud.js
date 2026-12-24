// HUD: speed, energy, timer, score, objective waypoint, minimap, banners.

import { fmtTime } from './game.js';
import { PACKS, CLASSES } from './loadout.js';
import { computeLead } from './lead.js';

const $ = (id) => document.getElementById(id);
const FINE = () => matchMedia('(pointer: fine)').matches;
const NAMES = { drone: 'SENTRY DRONE', turret: 'TURRET', gen: 'GENERATOR', objective: 'RELAY' };
// Set text or HTML only when it changed: the HUD runs every frame.
function put(el, html) { if (el._h !== html) { el._h = html; el.innerHTML = html; } }
function txt(el, s) { if (el._t !== s) { el._t = s; el.textContent = s; } }

// First-time help. [touch text, keyboard text, button to light up]
export const HINTS = {
  move: ['Left thumb moves. Drag anywhere on the right to look.', 'WASD moves. The mouse looks.', null],
  ski: ['Tap SKI, then point downhill.', 'Press Q (or hold Space) to ski, then point downhill.', 'btn-ski'],
  jet: ['Hold JET. Drag on it to steer.', 'Hold right mouse or Shift for jets.', 'btn-jet'],
  fire: ['Hold FIRE to draw, let go to shoot.', 'Hold left mouse to draw, let go to shoot.', 'btn-fire'],
  arm: ['Stand on the deck by the console.', 'Stand on the deck by the console.', null],
  grind: ['SKI on, ride the jump pad onto the cable.', 'Skis on (Q), ride the jump pad onto the cable.', 'btn-ski'],
  run: ['SKI. JET. Do not stop.', 'Ski, jet, do not stop.', 'btn-ski'],
  beams: ['Ski round WITH the beams, or JUMP them. Jump the rings too.', 'Ski round with the beams, or jump them (Space). Jump the rings too.', 'btn-jump'],
  gear: ['Stand on a supply station and tap GEAR to change weapons.', 'Stand on a supply station and press I to change gear.', null],
  throw: ['PACK throws what you carry. It slides downhill.', 'G throws what you carry. It slides downhill.', 'btn-item'],
  sunrun: ['Speed, clean landings and good hits fill the gold bar under your speed.', 'Speed, clean landings and good hits fill the gold bar under your speed.', null],
};

export class Hud {
  constructor(terrain, world, opts = {}) {
    this.snowLine = opts.snowLine ?? 140;
    const th = opts.theme, rgb = (q) => q.map((v) => v * 255);
    this.mapTheme = th ? rgb(th.a) : null; this.mapRock = th ? rgb(th.rock) : null;
    this.el = {
      speed: $('speed'), energy: $('energy-fill'), energyBox: $('energy'),
      timer: $('timer'), best: $('best'), score: $('score'),
      flow: $('flow'), flowFill: document.querySelector('#flow i'), flowText: document.querySelector('#flow b'), medals: $('medals'), hint: $('hint'),
      boss: $('bossbar'), bossName: document.querySelector('#bossbar b'), bossSub: document.querySelector('#bossbar small'), bossFill: document.querySelector('#bossbar i'),
      mbar: $('mbar'), mbarLabel: document.querySelector('#mbar span'), mbarFill: document.querySelector('#mbar i'),
      banner: $('banner'), flag: $('flag-icon'),
      health: $('health-fill'), healthBox: $('health'),
      weapon: $('weapon-name'), ammo: $('weapon-ammo'), pack: $('pack-name'),
      hit: $('hitmark'), vig: $('vignette'), dmgDir: $('dmg-dir'), toast: $('toast'), feed: $('feed'),
      tbar: $('tbar'), tbarFill: document.querySelector('#tbar i'), tbarLabel: document.querySelector('#tbar span'),
      loadoutBtn: $('btn-loadout'), kills: $('kills'), packBtn: $('btn-pack'),
    };
    this.wps = []; this.locks = []; this.hintT = 0;
    this.hitT = 0; this.vigT = 0; this.toastT = 0; this.tbarT = 0; this.dmgT = 0;
    this.dmgYaw = 0;
    this.world = world;
    this.terrain = terrain;
    this.bannerT = 0;
    this.mapT = 0;
    this.initMinimap();
  }

  banner(html, secs = 2.2, cls = '') {
    const b = this.el.banner;
    b.innerHTML = html;
    b.className = `show ${cls}`;
    this.bannerT = secs;
  }

  hitmark(kill, crit = false) {
    this.hitT = kill ? 0.35 : 0.18;
    this.el.hit.className = kill ? 'show kill' : crit ? 'show crit' : 'show';
  }
  // A medal: a gold pill that pops up and drifts off.
  medal(name, n = 1) {
    const d = document.createElement('div');
    d.className = 'medal';
    d.innerHTML = `<i></i>${name}${n > 1 ? ` <small>x${n}</small>` : ''}`;
    this.el.medals.appendChild(d);
    while (this.el.medals.children.length > 3) this.el.medals.firstChild.remove();
    setTimeout(() => d.classList.add('fade'), 1500);
    setTimeout(() => d.remove(), 2000);
  }
  // Help that points at the right button.
  hint(id, secs = 7) {
    const h = HINTS[id];
    document.body.classList.toggle('hinting', !!h);          // little messages move out from behind it
    if (this.hintBtn) this.hintBtn.classList.remove('glow');
    if (!h) { this.el.hint.className = ''; this.hintT = 0; return; }
    txt(this.el.hint, FINE() ? h[1] : h[0]);
    this.el.hint.className = 'show'; this.hintT = secs;
    this.hintBtn = h[2] ? $(h[2]) : null;
    if (this.hintBtn) this.hintBtn.classList.add('glow');
  }
  flow(frac, sun) {
    const e = this.el;
    e.flowFill.style.transform = `scaleX(${frac})`;
    if (this._sun !== sun) { this._sun = sun; e.flow.classList.toggle('sun', sun); txt(e.flowText, sun ? 'SUNRUN' : 'FLOW'); document.body.classList.toggle('sunrun', sun); }
  }
  hurt(player, sx, sz, shield) {
    this.vigT = 0.5;
    this.el.vig.className = shield ? 'show shield' : 'show';
    // Direction to the damage source, relative to where you're looking.
    const a = Math.atan2(sx - player.pos.x, sz - player.pos.z);
    const look = Math.atan2(-Math.sin(player.yaw), -Math.cos(player.yaw));
    this.dmgYaw = -(a - look);
    this.dmgT = 0.8;
  }
  danger(on) {
    const el = this.dangerEl || (this.dangerEl = document.getElementById('danger'));
    if (el) el.classList.toggle('show', on);
  }
  charge(f) {
    const el = this.chargeEl || (this.chargeEl = document.getElementById('charge'));
    if (!el) return;
    if (f < 0) { el.className = ''; return; }
    el.className = f >= 1 ? 'show full' : 'show';
    el.firstElementChild.style.transform = `scaleX(${Math.min(1, f)})`;
  }
  toast(text, secs = 1.4) {
    this.el.toast.textContent = text;
    this.el.toast.className = 'show';
    this.toastT = secs;
  }
  feed(html, cls = '') {
    const d = document.createElement('div');
    d.className = `item ${cls}`;
    d.innerHTML = html;
    this.el.feed.prepend(d);
    while (this.el.feed.children.length > 4) this.el.feed.lastChild.remove();
    setTimeout(() => d.classList.add('fade'), 2200);
    setTimeout(() => d.remove(), 2800);
  }
  target(kind, frac) {
    txt(this.el.tbarLabel, NAMES[kind] || kind);
    this.el.tbarFill.style.transform = `scaleX(${frac})`;
    this.el.tbar.className = 'show';
    this.tbarT = 1.6;
  }

  initMinimap() {
    const c = $('minimap');
    const S = 150;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = S * dpr; c.height = S * dpr;
    this.mapCtx = c.getContext('2d');
    this.mapCtx.scale(dpr, dpr);
    this.mapS = S;
    // Pre-render a shaded, banded height map.
    const img = document.createElement('canvas');
    img.width = S; img.height = S;
    const g = img.getContext('2d');
    const data = g.createImageData(S, S);
    const T = this.terrain, half = T.size / 2, step = T.size / S;
    const nrm = { x: 0, y: 1, z: 0 };
    for (let j = 0; j < S; j++) {
      for (let i = 0; i < S; i++) {
        const x = -half + (i + 0.5) * step, z = -half + (j + 0.5) * step;
        const h = T.sample(x, z, nrm);
        const sh = Math.max(0, nrm.x * 0.5 + nrm.y * 0.75 + nrm.z * 0.3);
        let c;
        if (h > (this.snowLine ?? 140) && nrm.y > 0.58) c = [230, 236, 242];
        else if (nrm.y < 0.7) c = this.mapRock || [118, 110, 102];
        else if (h < 6 && !this.mapTheme) c = [184, 172, 118];
        else c = this.mapTheme || [104, 146, 76];
        const band = Math.floor(h / 24) % 2 ? 0.93 : 1;
        const k = (0.55 + 0.55 * sh) * band;
        const o = (j * S + i) * 4;
        data.data[o] = c[0] * k; data.data[o + 1] = c[1] * k; data.data[o + 2] = c[2] * k; data.data[o + 3] = 255;
      }
    }
    g.putImageData(data, 0, 0);
    this.mapImg = img;
  }

  toMap(x, z) {
    const S = this.mapS, half = this.terrain.size / 2;
    return [(x + half) / (2 * half) * S, (z + half) / (2 * half) * S];
  }

  drawMinimap(player, game) {
    const ctx = this.mapCtx, S = this.mapS;
    ctx.clearRect(0, 0, S, S);
    ctx.globalAlpha = 0.92;
    ctx.drawImage(this.mapImg, 0, 0, S, S);
    ctx.globalAlpha = 1;
    const flags = this.world.flags;
    const dot = (x, z, col, r) => {
      const [px, py] = this.toMap(x, z);
      ctx.fillStyle = col; ctx.strokeStyle = '#10141c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    };
    const c = this.combat;
    if (c && c.enabled) {
      for (const d of c.drones) if (d.alive) dot(d.x, d.z, '#ff9a3c', 2.5);
    }
    if (c && c.deployed) dot(c.deployed.x, c.deployed.z, '#f2c14e', 3.5);
    if (flags) {
      dot(flags.blue.x, flags.blue.z, '#2f7bf6', 5);
      if (!game || !game.carrying) dot(flags.red.x, flags.red.z, '#e5484d', 5);
    }
    const L = this.world.light;
    if (L) { const [lx, ly] = this.toMap(L.x, L.z); ctx.strokeStyle = 'rgba(255,226,150,0.95)'; ctx.fillStyle = 'rgba(255,226,150,0.16)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(lx, ly, (L.r / this.terrain.size) * S, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    if (c) for (const u of c.units) if (u.alive && !u.ghost && u.kind !== 'balloon') dot(u.p.pos.x, u.p.pos.z, u.team === (c.human && c.human.team) ? '#6fa8ff' : u.boss ? '#ff3b30' : '#ff8a5a', u.boss ? 5 : 2.2);
    if (c && c.cargo) dot(c.cargo.x, c.cargo.z, '#c9a2ff', 4.5);
    if (this.mapMarks) for (const q of this.mapMarks) dot(q.x, q.z, q.color || '#f2c14e', q.r || 3.5);
    if (c && (c.objectives.length || this.rushOn)) {
      for (const o of c.objectives) {
        if (o.done || o.type === 'wreck') continue;
        const [ox, oy] = this.toMap(o.x, o.z);
        ctx.fillStyle = o.armed ? '#ff9a3c' : o.enabled ? '#f4f7fb' : 'rgba(244,247,251,0.4)';
        ctx.strokeStyle = '#10141c'; ctx.lineWidth = 2;
        ctx.fillRect(ox - 5, oy - 5, 10, 10); ctx.strokeRect(ox - 5, oy - 5, 10, 10);
        ctx.fillStyle = '#10141c'; ctx.font = 'bold 8px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(o.letter, ox, oy + 0.5);
      }
      for (const a of c.actors) {
        if (a.human || a.dead || (a.cloakT > 0 && a.team !== c.human.team)) continue;
        dot(a.p.pos.x, a.p.pos.z, a.team === c.human.team ? '#6fa8ff' : '#ff6a6a', 2.6);
      }
    }
    // player arrow
    const [px, py] = this.toMap(player.pos.x, player.pos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-player.yaw);
    ctx.fillStyle = game && game.carrying ? '#e5484d' : '#ffffff';
    ctx.strokeStyle = '#10141c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  update(dt, player, game, camera, THREE, combat, lo) {
    const e = this.el;
    this.combat = combat;
    e.speed.textContent = Math.round(player.speed * 3.6);
    const ef = player.energy / player.energyMax;
    const big = player.energyMax > 100; // energy pack = visibly bigger tank
    if (this._big !== big) { this._big = big; e.energyBox.style.width = big ? '36vw' : ''; e.energyBox.style.maxWidth = big ? '350px' : ''; }
    const hf = combat.health / combat.maxHealth;
    e.health.style.transform = `scaleX(${hf})`;
    e.healthBox.classList.toggle('low', hf < 0.3);
    const w = lo.weapon;
    e.weapon.textContent = w.name.toUpperCase();
    if (w.charge && lo.charging) {
      e.ammo.textContent = `${lo.ammo[w.id] ?? 0}`;
      e.ammo.classList.remove('empty');
    } else if (w.energyCost) {
      e.ammo.textContent = `⚡${w.energyCost}`;
      e.ammo.classList.toggle('empty', player.energy < w.energyCost);
    } else {
      e.ammo.textContent = lo.ammo[w.id] ?? 0;
      e.ammo.classList.toggle('empty', (lo.ammo[w.id] ?? 0) === 0);
    }
    const k = CLASSES[lo.cls];
    e.pack.textContent = `${k.name.toUpperCase()}${lo.pack ? ' · ' + PACKS[lo.pack].short : ''}`;
    e.pack.classList.toggle('on', !!lo.shieldOn);
    // PACK button only when the pack does something on a tap (the Supply Station).
    if (!e.item) { e.item = document.getElementById('btn-item'); e.itemCool = document.getElementById('item-cool'); }
    if (e.item) {
      const active = !!(lo.pack && PACKS[lo.pack].active);
      e.item.classList.toggle('hidden', !active && !(combat && combat.cargo && combat.cargo.by === combat.human));
      if (active) {
        const pc = lo.packCool || 0;
        txt(e.itemCool, pc > 0 ? `${Math.ceil(pc)}s` : lo.pack === 'station' && combat && combat.deployed ? 'move' : PACKS[lo.pack].verb || 'use');
        e.item.classList.toggle('cooling', pc > 0);
      }
      // Carrying something: the same button throws it.
      const g = combat && combat.cargo, mine = g && g.by === combat.human;
      if (mine) { e.item.classList.remove('hidden', 'cooling'); txt(e.itemCool, 'throw'); }
      e.item.classList.toggle('carry', !!mine);
    }
    const hooked = combat && combat.human && combat.human.hook;
    if (!e.abName) { e.abName = document.getElementById('ab-name'); e.abCool = document.getElementById('ab-cool'); }
    if (e.abName) {
      const cd = lo.abilityCool || 0;
      txt(e.abName, k.abilityName);
      e.abCool.textContent = k.ability === 'shield' ? (lo.shieldOn ? 'on' : 'off') : hooked ? 'release' : cd > 0 ? `${Math.ceil(cd)}s` : 'ready';
      e.packBtn.classList.toggle('cooling', cd > 0 && !hooked);
    }
    e.packBtn.classList.toggle('on', !!lo.shieldOn || !!hooked);
    const gear = !!combat.onStation && !combat.dead;
    if (gear !== this._gear) { this._gear = gear; e.loadoutBtn.classList.toggle('show', gear); document.body.classList.toggle('gearup', gear); }
    txt(e.kills, `KO ${combat.kills}${combat.midairs ? ` · MIDAIR ${combat.midairs}` : ''}`);
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.hint(null); }

    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) e.hit.className = ''; }
    if (this.vigT > 0) { this.vigT -= dt; if (this.vigT <= 0) e.vig.className = ''; }
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) e.toast.className = ''; }
    if (this.tbarT > 0) { this.tbarT -= dt; if (this.tbarT <= 0) e.tbar.className = ''; }
    if (this.dmgT > 0) {
      this.dmgT -= dt;
      e.dmgDir.style.opacity = Math.min(1, this.dmgT * 2);
      e.dmgDir.style.transform = `rotate(${this.dmgYaw}rad)`;
    } else e.dmgDir.style.opacity = 0;
    e.energy.style.transform = `scaleX(${ef})`;
    e.energyBox.classList.toggle('low', ef < 0.2);
    e.energyBox.classList.toggle('jet', player.jetting);

    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) e.banner.className = '';
    }

    if (game) {
      e.timer.textContent = fmtTime(game.state === 'running' ? game.t : (game.last ?? 0));
      e.timer.classList.toggle('live', game.state === 'running');
      e.best.textContent = `BEST ${fmtTime(game.best)}`;
      e.score.textContent = `CAPS ${game.score}`;
      e.flag.classList.toggle('show', game.carrying);
      const f = game.carrying ? this.world.flags.blue : this.world.flags.red;
      const dist = Math.hypot(f.x - player.pos.x, f.y - player.pos.y, f.z - player.pos.z);
      this.waypoints(camera, THREE, [{ x: f.x, y: f.y + 2.5, z: f.z, label: `${game.carrying ? 'HOME' : 'FLAG'} ${Math.round(dist)}m`, cls: game.carrying ? 'home' : 'enemy' }]);
    }

    this.mapT -= dt;
    if (this.mapT <= 0) { this.mapT = 1 / 20; this.drawMinimap(player, game); }
  }

  // Markers that clamp to the edge of the screen with an arrow. list: [{ x, y, z, label, cls }]
  waypoints(camera, THREE, list, from = null) {
    const v = this._v || (this._v = new THREE.Vector3()), W = window.innerWidth, H = window.innerHeight;
    // Several of the same thing: only the nearest one keeps its words.
    const near = {};
    if (from && list.length > 1) for (const q of list) { q.d = Math.hypot(q.x - from.x, q.y - from.y, q.z - from.z); if (!(q.label in near) || q.d < near[q.label]) near[q.label] = q.d; }
    for (let i = 0; i < Math.max(list.length, this.wps.length); i++) {
      let e = this.wps[i];
      const q = i < 5 ? list[i] : null;
      if (!q) { if (e) e.el.style.display = 'none'; continue; }
      if (!e) {
        const el = document.createElement('div'); el.className = 'wp'; el.innerHTML = '<div class="wp-arrow"></div><div class="wp-label"></div>';
        document.getElementById('wps').appendChild(el);
        e = this.wps[i] = { el, arrow: el.firstChild, label: el.lastChild };
      }
      v.set(q.x, q.y, q.z).applyMatrix4(camera.matrixWorldInverse);
      const behind = v.z > 0;
      v.applyMatrix4(camera.projectionMatrix);
      let sx = v.x, sy = v.y;
      if (behind) { sx = -sx; sy = -sy; }
      let off = behind;
      // Off screen: an arrow on a ring round the crosshair, clear of the buttons, the map and the top bar.
      let px = (sx * 0.5 + 0.5) * W, py = (-sy * 0.5 + 0.5) * H;
      if (Math.abs(px - W / 2) < 180) py = Math.min(py, H - 92);            // never under the weapon name
      if (behind || Math.abs(sx) > 0.92 || sy > 0.8 || sy < -0.86) { const a = Math.atan2(sy * H, sx * W); px = W * (0.5 + Math.cos(a) * 0.3); py = H * (0.41 - Math.sin(a) * 0.28); off = true; }
      e.el.style.display = '';
      e.el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      const cls = `wp ${q.cls || ''}${off ? ' off' : ''}`;
      if (e.cls !== cls) { e.cls = cls; e.el.className = cls; }
      e.arrow.style.transform = off ? `rotate(${Math.atan2(sx * W, sy * H)}rad)` : '';
      const d = from ? q.d ?? Math.hypot(q.x - from.x, q.y - from.y, q.z - from.z) : 0;
      // Two labels on top of each other: the first one wins.
      let clash = false; e.px = px; e.py = py;
      for (let j = 0; j < i; j++) { const o = this.wps[j]; if (o.shown && Math.abs(o.px - px) < 86 && Math.abs(o.py - py) < 16) { clash = true; break; } }
      e.shown = !clash;
      if (clash) { txt(e.label, ''); continue; }
      txt(e.label, !from || (q.cls && q.cls.includes('raw')) ? q.label : list.length > 1 && d > near[q.label] + 0.01 ? '' : `${q.label} ${Math.round(d)}m`);
    }
  }

  // Sonde Swarm: a bracket on everything you have painted.
  lockMarks(camera, THREE, list) {
    const v = this._kv || (this._kv = new THREE.Vector3()), W = window.innerWidth, H = window.innerHeight;
    for (let i = 0; i < Math.max(list.length, this.locks.length); i++) {
      let el = this.locks[i];
      const t = list[i];
      if (!t) { if (el) el.style.display = 'none'; continue; }
      if (!el) { el = document.createElement('div'); el.className = 'lockmark'; document.getElementById('wps').appendChild(el); this.locks[i] = el; }
      const p = t.p ? t.p.pos : t;
      v.set(p.x, p.y + (t.cy ?? 0.9), p.z).applyMatrix4(camera.matrixWorldInverse);
      if (v.z > -1) { el.style.display = 'none'; continue; }
      v.applyMatrix4(camera.projectionMatrix);
      el.style.display = '';
      el.style.transform = `translate(${((v.x * 0.5 + 0.5) * W + (i % 3) * 3).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * H - (i % 2) * 3).toFixed(1)}px)`;
    }
  }

  // Lead indicator: a gold diamond where to aim so your shot meets the enemy
  // nearest your crosshair, joined to them by a thin line (math in lead.js).
  lead(camera, THREE, combat, player, lo) {
    if (!this.leadEl) {
      const hud = document.getElementById('hud');
      this.leadLine = document.createElement('div'); this.leadLine.id = 'lead-line';
      this.leadEl = document.createElement('div'); this.leadEl.id = 'lead';
      hud.appendChild(this.leadLine); hud.appendChild(this.leadEl);
      this._lv = new THREE.Vector3(); this._lf = new THREE.Vector3(); this._lt = new THREE.Vector3();
    }
    const el = this.leadEl, line = this.leadLine;
    const hide = () => { if (el.style.display !== 'none') { el.style.display = 'none'; line.style.display = 'none'; } };
    if (!combat || combat.dead) return hide();
    const cam = camera.position, fwd = camera.getWorldDirection(this._lf);
    const L = computeLead(combat, cam, fwd, player.vel, lo.weapon, lo);
    if (!L) return hide();
    const v = this._lv.set(L.x, L.y, L.z).project(camera);
    const tt = this._lt.set(L.target.x, L.target.y, L.target.z).project(camera);
    if (v.z > 1 || tt.z > 1) return hide();
    const W = window.innerWidth, H = window.innerHeight;
    const sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
    const tx = (tt.x * 0.5 + 0.5) * W, ty = (-tt.y * 0.5 + 0.5) * H;
    el.style.display = 'block';
    el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) rotate(45deg)`;
    el.classList.toggle('hot', Math.hypot(sx - W / 2, sy - H / 2) < 16);
    // Connector from the target to the lead point.
    const len = Math.hypot(sx - tx, sy - ty);
    if (len > 12) {
      line.style.display = 'block';
      line.style.width = `${(len - 10).toFixed(1)}px`;
      line.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotate(${Math.atan2(sy - ty, sx - tx)}rad)`;
    } else line.style.display = 'none';
  }

  // Scout: shows at the crosshair whether a Skyhook would bite, and how far.
  hookHint(text, ok) {
    if (!this.hookEl) {
      this.hookEl = document.createElement('div'); this.hookEl.id = 'hookhint';
      document.getElementById('hud').appendChild(this.hookEl);
    }
    const el = this.hookEl;
    if (!text) { if (el.style.display !== 'none') el.style.display = 'none'; return; }
    el.style.display = 'block';
    if (el.textContent !== text) el.textContent = text;
    el.classList.toggle('ok', !!ok);
  }

  // Little chevrons over every bot so you can read the fight on a phone screen.
  markers(camera, THREE, actors, myTeam) {
    const box = this.markBox || (this.markBox = document.getElementById('markers'));
    if (!this.markPool) this.markPool = [];
    const v = this._mv || (this._mv = new THREE.Vector3());
    const W = window.innerWidth, H = window.innerHeight;
    let n = 0;
    for (const a of actors) {
      if (a.human || a.dead || a.waitingRoom || (a.cloakT > 0 && a.team !== myTeam)) continue;
      if (a.unit && (a.ghost || a.boss || a.kind === 'balloon')) continue;
      v.set(a.p.pos.x, a.p.pos.y + (a.unit ? a.cy + a.r + 1 : 2.6), a.p.pos.z);
      const d = camera.position.distanceTo(v);
      if (d > 320) continue;
      v.applyMatrix4(camera.matrixWorldInverse);
      if (v.z > -1) continue;
      v.applyMatrix4(camera.projectionMatrix);
      if (Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      let el = this.markPool[n];
      if (!el) { el = document.createElement('div'); el.className = 'mk'; el.innerHTML = '<i></i><span></span>'; box.appendChild(el); this.markPool[n] = el; }
      el.style.display = '';
      const cls = `mk ${a.team === myTeam ? 'ally' : a.markT > 0 ? 'foe marked' : 'foe'}${a.named ? ' named' : ''}${a.calm || a.truce ? ' calm' : ''}`;
      if (el._c !== cls) { el._c = cls; el.className = cls; }
      const sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
      el.style.transform = `translate(${sx}px, ${sy}px) scale(${Math.max(0.6, 1.2 - d / 300)})`;
      // A name under a waypoint is only clutter: the waypoint wins.
      const under = !a.unit && this.wps.some((w) => w.el.style.display !== 'none' && Math.abs(w.px - sx) < 58 && sy - w.py > -2 && sy - w.py < 62);
      txt(el.lastChild, a.unit || under ? '' : a.named || a.role ? a.name : d < 90 ? a.name : '');
      n++;
    }
    for (let i = n; i < this.markPool.length; i++) this.markPool[i].style.display = 'none';
  }

  // The strip at the top, the mission bar, the boss bar and the markers.
  rush(dt, match, camera, THREE) {
    this.rushOn = true;
    const mode = match.mode, h = match.human, E = this.el;
    const e = this.rushEl || (this.rushEl = {
      bar: document.getElementById('rushbar'), arm: document.getElementById('arm'),
      armFill: document.querySelector('#arm i'), armLabel: document.querySelector('#arm span'),
    });
    if (mode.staged) {
      const q = mode.hud(), over = mode.state !== 'play';
      const chips = (q.chips || []).map((c) => `<b class="ob ${c.s}">${c.by === h.id ? 'YOU HAVE IT' : c.t}</b>`).join('');
      put(e.bar, `<span class="role ${q.att ? 'att' : 'def'}">${q.role}</span>${q.title ? `<span class="stg">${q.title}</span>` : ''}`
        + (q.timer !== null && q.timer !== undefined && !over ? `<span class="tix ${q.timer < 30 ? 'low' : ''}">${fmtClock(q.timer)}</span>` : '')
        + (q.score ? `<span class="score">${q.score}</span>` : '') + (q.tickets < 90 ? `<span class="lives ${q.low ? 'low' : ''}">${q.tickets}</span>` : '') + chips);
      const b = over ? null : q.bar;
      E.mbar.classList.toggle('show', !!b);
      if (b) { txt(E.mbarLabel, b.label); E.mbarFill.style.transform = `scaleX(${b.frac})`; const c = `show ${b.cls || ''}`; if (E.mbar._c !== c) { E.mbar._c = c; E.mbar.className = c; } }
      this.bossBar(over ? null : q.boss);
      this.waypoints(camera, THREE, mode.ways(), h.p.pos);
    } else {
      const att = h.team === mode.attTeam;
      const objs = mode.active.map((o) => {
        const st = o.done ? 'done' : o.armed ? 'armed' : 'live';
        return `<b class="ob ${st}">${o.id}${o.armed ? ` ${Math.ceil(o.det)}` : ''}</b>`;
      }).join('');
      put(e.bar, `<span class="role ${att ? 'att' : 'def'}">${att ? 'ATTACK' : 'DEFEND'}</span>`
        + `<span>SECTOR ${Math.min(mode.sector + 1, mode.sectors.length)}/${mode.sectors.length}</span>`
        + `<span class="tix ${mode.tickets <= 10 ? 'low' : ''}">${att ? 'TICKETS' : 'THEIR TICKETS'} ${mode.tickets}</span>${objs}`);
      const B = mode.bossOf, t = B && B.t, live = t && (t.unit ? t.alive : !t.dead);
      this.bossBar(live ? { name: B.name, frac: B.frac ? B.frac() : t.unit ? t.hp / t.max : t.health / t.maxHealth, sub: B.sub ? B.sub() : '' } : mode.bossMsg || null);
      const ho = mode.state === 'play' ? mode.humanObjective() : null, o = ho && ho.obj;
      this.waypoints(camera, THREE, ho ? [{ x: o.armPoint.x, y: o.armPoint.y + 3, z: o.armPoint.z, label: `${ho.verb} ${o.id}`, cls: o.armed ? 'armedwp' : att ? 'enemy' : 'home' }] : [], h.p.pos);
    }
    this.markers(camera, THREE, match.c.units.length ? [...match.c.actors, ...match.c.units] : match.c.actors, h.team);
    if (this.armT > 0) { this.armT -= dt; if (this.armT <= 0) e.arm.className = ''; }
  }
  bossBar(b) {
    const E = this.el;
    if (!b) { if (E.boss._on) { E.boss._on = false; E.boss.className = ''; } return; }
    if (!E.boss._on) { E.boss._on = true; E.boss.className = 'show'; }
    txt(E.bossName, b.name); txt(E.bossSub, b.sub || '');
    E.bossFill.style.transform = `scaleX(${Math.max(0, Math.min(1, b.frac))})`;
  }

  progress(p) {
    const e = this.rushEl;
    if (!e) return;
    e.arm.className = `show ${p.contested ? 'contested' : ''}`;
    e.armFill.style.transform = `scaleX(${Math.min(1, p.frac)})`;
    txt(e.armLabel, p.contested ? `${p.kind} ${p.obj.letter || p.obj.id}: CONTESTED` : `${p.kind} ${p.obj.letter || p.obj.id}`);
    this.armT = 0.2;
  }
}
export function fmtClock(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
