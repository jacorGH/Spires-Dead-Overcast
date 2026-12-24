// The player's trigger finger: aiming from the crosshair, drawing the crossbow,
// painting targets for the Sonde Swarm, holding the Sunlance, and a light touch
// of aim assist for thumbs.

import * as THREE from 'three';
import { computeLead, leadCandidates } from './lead.js';

const _aim = new THREE.Vector3(), _org = new THREE.Vector3(), _dir = new THREE.Vector3(), _f = new THREE.Vector3();

export class Shooter {
  constructor(o) { Object.assign(this, o); this.lockT = 0; this.zone = 0; this.offT = 0; }

  // Where the shot starts, where it goes, and how far away the thing you aim at is.
  line(third) {
    const { player, camera, terrain, combat, me } = this;
    const cp = Math.cos(player.pitch), fx = -Math.sin(player.yaw) * cp, fy = Math.sin(player.pitch), fz = -Math.cos(player.yaw) * cp, rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw), c = camera.position;
    let dist = 400;
    for (let d = 4; d < 400; d += 4) if (c.y + fy * d < terrain.height(c.x + fx * d, c.z + fz * d)) { dist = d; break; }
    // An enemy sitting on the crosshair is a closer aim point (glaive and gravity cannon use it).
    combat.eachFoe(me.team, (t, x, y, z, r) => {
      if (t.kind === 'objective' && t.type !== 'lamp') return;
      const ex = x - c.x, ey = y - c.y, ez = z - c.z, along = ex * fx + ey * fy + ez * fz;
      if (along < 3 || along > dist) return;
      if (Math.hypot(ex - fx * along, ey - fy * along, ez - fz * along) < r + 1.4 + along * 0.02) dist = along;
    });
    _aim.set(c.x + fx * dist, c.y + fy * dist, c.z + fz * dist);
    if (!third) _org.set(c.x + rx * 0.22 + fx * 0.5, c.y - 0.16 + fy * 0.5, c.z + rz * 0.22 + fz * 0.5);
    else _org.set(player.pos.x + rx * 0.35 + fx * 0.6, player.pos.y + 1.5 + fy * 0.6, player.pos.z + rz * 0.35 + fz * 0.6);
    _dir.subVectors(_aim, _org).normalize();
    return _aim.distanceTo(_org);
  }

  fire(charge = 1, extra = {}) {
    const { lo, me, combat, view, jetFx, match } = this, dist = this.line(this.third());
    const id = lo.weapon.id, opts = { charge, aimDist: dist, ...extra };
    const ok = match && match.isClient ? match.fire(me, _org, _dir, opts) : combat.tryFire(me, _org, _dir, opts);
    if (!ok) return false;
    view.kick(id);
    const col = view.C[id];
    if (col && id !== 'sun') for (let i = 0; i < 4; i++) jetFx.spawn(_org.x + _dir.x * 0.3, _org.y + _dir.y * 0.3, _org.z + _dir.z * 0.3, _dir.x * 6 + (Math.random() - 0.5) * 3, _dir.y * 6 + (Math.random() - 0.5) * 3, _dir.z * 6 + (Math.random() - 0.5) * 3, 0.08, id === 'shard' ? 0.12 : 0.25, 0.05, col, 1, 0, 0);
    return true;
  }

  // Once a frame while you are up and playing.
  update(dt, inp) {
    const { lo, hud, sound, combat, me, camera } = this, w = lo.weapon, ammo = lo.ammo[w.id] || 0;
    lo.beaming = false;
    if (w.charge) {                                            // hold to draw, release to loose
      const ready = lo.cool <= 0 && ammo > 0;
      if (inp.fire && ready) {
        lo.charging = true; lo.charge = Math.min(w.charge, lo.charge + dt);
        if (lo.charge >= w.charge && !lo.fullTick) { lo.fullTick = true; sound.sfx('chargeFull'); }
      } else if (lo.charging && !inp.fire) {
        this.fire(lo.charge / w.charge); lo.charging = false; lo.charge = 0; lo.fullTick = false;
      } else if (inp.fire && !ready && ammo <= 0) this.fire(0);  // the empty click
      hud.charge(lo.charging ? lo.charge / w.charge : -1);
      return;
    }
    hud.charge(-1);
    if (w.use === 'locks') {                                   // hold to paint, release to launch
      if (inp.fire && lo.cool <= 0 && ammo > 0) {
        this.painting = true; this.lockT -= dt;
        for (let i = lo.locks.length - 1; i >= 0; i--) if (!combat.alive(lo.locks[i])) lo.locks.splice(i, 1);
        if (this.lockT <= 0 && lo.locks.length < Math.min(w.locks, ammo)) {
          const T = combat.lockTargets(me.team, camera.position, camera.getWorldDirection(_f), w);
          if (T.length) {
            // Spread them out first, then pile on.
            const n = (t) => lo.locks.filter((q) => q === t).length, t = T.slice().sort((a, b) => n(a) - n(b))[0];
            lo.locks.push(t); sound.sfx('lock', lo.locks.length); this.lockT = w.lockTime;
          } else this.lockT = 0.05;
        }
      } else if (this.painting && !inp.fire) { this.fire(1, { locks: lo.locks.slice() }); this.painting = false; lo.locks.length = 0; this.lockT = 0; } else if (inp.fire && ammo <= 0) this.fire(1);
      return;
    }
    this.painting = false;
    if (w.use === 'beam') { if (inp.fire && this.player.energy > w.energyCost) { lo.beaming = true; this.fire(1); } else if (inp.fire && lo.cool <= 0) this.fire(1); return; }
    if (inp.fire) this.fire(1);
  }
  drop() { this.painting = false; this.lo.locks.length = 0; }

  // Thumbs are slower than mice: look speed eases off over a target, and the view
  // leans a little toward where the shot should go. Never fires for you, never snaps.
  assist(dt, inp) {
    const { combat, camera, player, lo, me } = this, w = lo.weapon;
    if (combat.dead) return;
    const cam = camera.position, f = camera.getWorldDirection(_f);
    let P = computeLead(combat, cam, f, player.vel, w, lo, 0.12);
    if (!P) {                                                  // instant weapons: the target itself
      let ba = 0.1;
      for (const c of leadCandidates(combat)) {
        const dx = c.x - cam.x, dy = c.y - cam.y, dz = c.z - cam.z, d = Math.hypot(dx, dy, dz);
        if (d < 4 || d > (w.botRange || 150) * 1.4) continue;
        const a = Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dy * f.y + dz * f.z) / d)));
        if (a < ba && combat.los(cam.x, cam.y, cam.z, c.x, c.y, c.z)) { ba = a; P = c; }
      }
    }
    if (!P) { this.zone += (0 - this.zone) * Math.min(1, dt * 10); return; }
    const dx = P.x - cam.x, dy = P.y - cam.y, dz = P.z - cam.z, d = Math.hypot(dx, dy, dz) || 1;
    let ey = Math.atan2(-dx, -dz) - player.yaw; ey = Math.atan2(Math.sin(ey), Math.cos(ey));
    const ep = Math.asin(Math.max(-1, Math.min(1, dy / d))) - player.pitch, off = Math.hypot(ey, ep), cone = 0.045 + 2.2 / d;
    const k = Math.max(0, 1 - off / cone);
    this.zone += (k - this.zone) * Math.min(1, dt * 14);
    inp.lookX *= 1 - 0.42 * this.zone; inp.lookY *= 1 - 0.42 * this.zone;
    if (k > 0 && (inp.fire || Math.abs(inp.lookX) + Math.abs(inp.lookY) > 0.0004 || Math.hypot(inp.moveX, inp.moveY) > 0.3)) {
      const pull = Math.min(1, dt * 3.1) * k * (inp.fire ? 1 : 0.6), max = 0.75 * dt;
      player.yaw += Math.max(-max, Math.min(max, ey * pull)); player.pitch += Math.max(-max, Math.min(max, ep * pull));
    }
    void me;
  }
}
