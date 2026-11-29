// HUD: speed, energy, timer, score, objective waypoint, minimap, banners.

import { fmtTime } from './game.js';
import { PACKS, CLASSES } from './loadout.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(terrain, world, opts = {}) {
    this.snowLine = opts.snowLine ?? 140;
    this.el = {
      speed: $('speed'), energy: $('energy-fill'), energyBox: $('energy'),
      timer: $('timer'), best: $('best'), score: $('score'),
      wp: $('wp'), wpLabel: document.querySelector('#wp .wp-label'), wpArrow: document.querySelector('#wp .wp-arrow'),
      banner: $('banner'), flag: $('flag-icon'),
      health: $('health-fill'), healthBox: $('health'),
      weapon: $('weapon-name'), ammo: $('weapon-ammo'), pack: $('pack-name'),
      hit: $('hitmark'), vig: $('vignette'), dmgDir: $('dmg-dir'), toast: $('toast'), feed: $('feed'),
      tbar: $('tbar'), tbarFill: document.querySelector('#tbar i'), tbarLabel: document.querySelector('#tbar span'),
      loadoutBtn: $('btn-loadout'), kills: $('kills'), packBtn: $('btn-pack'),
    };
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

  hitmark(kill) {
    this.hitT = kill ? 0.35 : 0.18;
    this.el.hit.className = kill ? 'show kill' : 'show';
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
    const names = { drone: 'SENTRY DRONE', turret: 'TURRET', gen: 'GENERATOR' };
    this.el.tbarLabel.textContent = names[kind] || kind;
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
        else if (nrm.y < 0.7) c = [118, 110, 102];
        else if (h < 6) c = [184, 172, 118];
        else c = [104, 146, 76];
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
    if (c && c.objectives.length) {
      for (const o of c.objectives) {
        if (o.done) continue;
        const [ox, oy] = this.toMap(o.x, o.z);
        ctx.fillStyle = o.armed ? '#ff9a3c' : o.enabled ? '#f4f7fb' : 'rgba(244,247,251,0.4)';
        ctx.strokeStyle = '#10141c'; ctx.lineWidth = 2;
        ctx.fillRect(ox - 5, oy - 5, 10, 10); ctx.strokeRect(ox - 5, oy - 5, 10, 10);
        ctx.fillStyle = '#10141c'; ctx.font = 'bold 8px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(o.letter, ox, oy + 0.5);
      }
      for (const a of c.actors) {
        if (a.human || a.dead) continue;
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
    e.energyBox.style.width = big ? '40vw' : '';
    e.energyBox.style.maxWidth = big ? '400px' : '';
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
    const hooked = combat && combat.human && combat.human.hook;
    if (!e.abName) { e.abName = document.getElementById('ab-name'); e.abCool = document.getElementById('ab-cool'); }
    if (e.abName) {
      const cd = lo.abilityCool || 0;
      e.abName.textContent = k.abilityName;
      e.abCool.textContent = k.ability === 'shield' ? (lo.shieldOn ? 'on' : 'off') : hooked ? 'release' : cd > 0 ? `${Math.ceil(cd)}s` : 'ready';
      e.packBtn.classList.toggle('cooling', cd > 0 && !hooked);
    }
    e.packBtn.classList.toggle('on', !!lo.shieldOn || !!hooked);
    e.loadoutBtn.classList.toggle('show', !!combat.onStation && !combat.dead);
    e.kills.textContent = `KILLS ${combat.kills}${combat.midairs ? ` · MA ${combat.midairs}` : ''}`;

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
      this.waypoint(camera, THREE, f.x, f.y + 2.5, f.z, `${game.carrying ? 'HOME' : 'FLAG'} ${Math.round(dist)}m`, game.carrying ? 'home' : 'enemy');
    }

    this.mapT -= dt;
    if (this.mapT <= 0) { this.mapT = 1 / 20; this.drawMinimap(player, game); }
  }

  // Screen-space objective marker that clamps to the screen edge with an arrow.
  waypoint(camera, THREE, wx, wy, wz, label, cls) {
    const e = this.el;
    if (!label) { e.wp.style.display = 'none'; return; }
    e.wp.style.display = '';
    const v = this._v || (this._v = new THREE.Vector3());
    v.set(wx, wy, wz);
    const cam = v.clone().applyMatrix4(camera.matrixWorldInverse);
    const behind = cam.z > 0;
    v.project(camera);
    let sx = v.x, sy = v.y;
    if (behind) { sx = -sx; sy = -sy; }
    let off = behind;
    const m = Math.max(Math.abs(sx), Math.abs(sy));
    if (m > 0.88 || behind) { const k = 0.88 / Math.max(m, 1e-3); sx *= k; sy *= k; off = true; }
    const W = window.innerWidth, H = window.innerHeight;
    e.wp.style.transform = `translate(${(sx * 0.5 + 0.5) * W}px, ${(-sy * 0.5 + 0.5) * H}px)`;
    e.wp.className = cls;
    e.wp.classList.toggle('off', off);
    e.wpArrow.style.transform = off ? `rotate(${Math.atan2(sx, sy)}rad)` : '';
    e.wpLabel.textContent = label;
  }

  // Lead indicator: a small diamond where to aim so your shot meets the enemy
  // nearest your crosshair. Uses the projectile's speed (and draw, for the
  // crossbow), the velocity it inherits from you, the target's velocity and drop.
  // Hitscan, spiral and black-hole weapons land where you aim, so no diamond.
  lead(camera, THREE, combat, player, lo) {
    if (!this.leadEl) {
      this.leadEl = document.createElement('div');
      this.leadEl.id = 'lead';
      document.getElementById('hud').appendChild(this.leadEl);
      this._lv = new THREE.Vector3(); this._lf = new THREE.Vector3(); this._lt = new THREE.Vector3();
    }
    const el = this.leadEl, w = lo.weapon;
    const hide = () => { if (el.style.display !== 'none') el.style.display = 'none'; };
    if (!combat || combat.dead || w.hitscan || w.spiral || w.well || !w.speed) return hide();
    let speed = w.speed;
    if (w.charge) {
      const c = lo.charging ? Math.min(1, lo.charge / w.charge) : 1;
      const mul = w.chargeMin + (1 - w.chargeMin) * c;
      speed = w.speed * (0.55 + 0.45 * mul);
    }
    const cam = camera.position, fwd = camera.getWorldDirection(this._lf);
    const range = (w.botRange || 150) * 1.4 * (combat.visMul || 1);
    // Pick the living enemy closest to the crosshair, inside a cone.
    let best = null, bestA = 0.22;
    for (const a of combat.actors) {
      if (a.dead || a.human || a.team === combat.human.team) continue;
      const p = a.p.pos;
      const dx = p.x - cam.x, dy = p.y + 0.9 - cam.y, dz = p.z - cam.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > range || d < 4) continue;
      const ang = Math.acos(Math.min(1, (dx * fwd.x + dy * fwd.y + dz * fwd.z) / d));
      if (ang < bestA && combat.los(cam.x, cam.y, cam.z, p.x, p.y + 0.9, p.z)) { bestA = ang; best = a; }
    }
    if (!best) return hide();
    // Solve |R + V t| = speed * t, with R = target - shooter and V = target vel - inherited vel.
    const tp = best.p.pos, tv = best.p.vel, sv = player.vel, inh = w.inherit || 0;
    const rx = tp.x - cam.x, ry = tp.y + 0.9 - cam.y, rz = tp.z - cam.z;
    const vx = tv.x - sv.x * inh, vy = tv.y - sv.y * inh, vz = tv.z - sv.z * inh;
    const A = vx * vx + vy * vy + vz * vz - speed * speed;
    const B = 2 * (rx * vx + ry * vy + rz * vz);
    const Cc = rx * rx + ry * ry + rz * rz;
    let t;
    if (Math.abs(A) < 1e-6) t = -Cc / B;
    else {
      const disc = B * B - 4 * A * Cc;
      if (disc < 0) return hide();
      const q = Math.sqrt(disc);
      const t1 = (-B - q) / (2 * A), t2 = (-B + q) / (2 * A);
      t = Math.min(t1, t2) > 0 ? Math.min(t1, t2) : Math.max(t1, t2);
    }
    if (!(t > 0) || t > 4) return hide();
    const drop = 0.5 * (w.grav || 0) * t * t;
    const v = this._lv.set(cam.x + rx + vx * t, cam.y + ry + vy * t + drop, cam.z + rz + vz * t).project(camera);
    if (v.z > 1) return hide();
    const W = window.innerWidth, H = window.innerHeight;
    const sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
    // Skip it when the lead is basically on the target (slow or close targets).
    const tt = this._lt.set(tp.x, tp.y + 0.9, tp.z).project(camera);
    const off = Math.hypot(sx - (tt.x * 0.5 + 0.5) * W, sy - (-tt.y * 0.5 + 0.5) * H);
    if (off < 6) return hide();
    el.style.display = 'block';
    el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) rotate(45deg)`;
    // Brighter when your crosshair is on the lead point.
    const onIt = Math.hypot(sx - W / 2, sy - H / 2) < 14;
    el.classList.toggle('hot', onIt);
  }

  // Little chevrons over every bot so you can read the fight on a phone screen.
  markers(camera, THREE, actors, myTeam) {
    const box = this.markBox || (this.markBox = document.getElementById('markers'));
    if (!this.markPool) this.markPool = [];
    const v = this._mv || (this._mv = new THREE.Vector3());
    const W = window.innerWidth, H = window.innerHeight;
    let n = 0;
    for (const a of actors) {
      if (a.human || a.dead) continue;
      v.set(a.p.pos.x, a.p.pos.y + 2.6, a.p.pos.z);
      const d = camera.position.distanceTo(v);
      if (d > 320) continue;
      v.applyMatrix4(camera.matrixWorldInverse);
      if (v.z > -1) continue;
      v.applyMatrix4(camera.projectionMatrix);
      if (Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      let el = this.markPool[n];
      if (!el) { el = document.createElement('div'); el.className = 'mk'; el.innerHTML = '<i></i><span></span>'; box.appendChild(el); this.markPool[n] = el; }
      el.style.display = '';
      el.className = `mk ${a.team === myTeam ? 'ally' : 'foe'}`;
      el.style.transform = `translate(${(v.x * 0.5 + 0.5) * W}px, ${(-v.y * 0.5 + 0.5) * H}px) scale(${Math.max(0.6, 1.2 - d / 300)})`;
      el.lastChild.textContent = d < 90 ? a.name : '';
      n++;
    }
    for (let i = n; i < this.markPool.length; i++) this.markPool[i].style.display = 'none';
  }

  rush(dt, match, camera, THREE) {
    const mode = match.mode, h = match.human;
    const e = this.rushEl || (this.rushEl = {
      bar: document.getElementById('rushbar'), arm: document.getElementById('arm'),
      armFill: document.querySelector('#arm i'), armLabel: document.querySelector('#arm span'),
    });
    const att = h.team === mode.attTeam;
    const objs = mode.active.map((o) => {
      const st = o.done ? 'done' : o.armed ? 'armed' : 'live';
      const t = o.armed ? ` ${Math.ceil(o.det)}` : '';
      return `<b class="ob ${st}">${o.id}${t}</b>`;
    }).join('');
    e.bar.innerHTML = `<span class="role ${att ? 'att' : 'def'}">${att ? 'ATTACK' : 'DEFEND'}</span>`
      + `<span>SECTOR ${Math.min(mode.sector + 1, mode.sectors.length)}/${mode.sectors.length}</span>`
      + `<span class="tix ${mode.tickets <= 10 ? 'low' : ''}">TICKETS ${mode.tickets}</span>${objs}`;
    const ho = mode.state === 'play' ? mode.humanObjective() : null;
    if (ho) {
      const o = ho.obj;
      const dist = Math.hypot(o.x - h.p.pos.x, o.y - h.p.pos.y, o.z - h.p.pos.z);
      this.waypoint(camera, THREE, o.armPoint.x, o.armPoint.y + 3, o.armPoint.z, `${ho.verb} ${o.id} ${Math.round(dist)}m`,
        o.armed ? 'armedwp' : att ? 'enemy' : 'home');
    } else this.waypoint(camera, THREE, 0, 0, 0, null);
    this.markers(camera, THREE, match.c.actors, h.team);
    if (this.armT > 0) { this.armT -= dt; if (this.armT <= 0) e.arm.className = ''; }
  }

  progress(p) {
    const e = this.rushEl;
    if (!e) return;
    e.arm.className = `show ${p.contested ? 'contested' : ''}`;
    e.armFill.style.transform = `scaleX(${Math.min(1, p.frac)})`;
    e.armLabel.textContent = p.contested ? `${p.kind} ${p.obj.id} — CONTESTED` : `${p.kind} ${p.obj.id}`;
    this.armT = 0.2;
  }
}
