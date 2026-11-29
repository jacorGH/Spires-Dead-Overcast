// Solo capture-the-flag time trial + best-run ghost.

import { CFG } from './config.js';

const KEY_BEST = 'ridgerunner.best'; // old project name kept so saves carry over
const KEY_GHOST = 'ridgerunner.ghost'; // old project name kept so saves carry over
const GHOST_HZ = 20;

function load(key) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
}
function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* storage may be unavailable */ }
}

export class FlagRun {
  constructor(world) {
    this.world = world;
    this.state = 'ready';     // ready | running
    this.t = 0;
    this.score = 0;
    this.carrying = false;
    this.grabSplit = 0;
    this.best = load(KEY_BEST);
    this.ghost = load(KEY_GHOST);   // flat array [x,y,z,yaw, x,y,z,yaw, ...]
    this.rec = [];
    this.recAcc = 0;
    this.last = null;
  }

  reset() {
    this.state = 'ready';
    this.t = 0;
    this.carrying = false;
    this.rec = [];
  }

  near(p, f) {
    const dx = p.x - f.x, dz = p.z - f.z;
    const dy = (p.y + 0.9) - (f.y + 1.2);
    const r = CFG.flag.grabRadius;
    return dx * dx + dz * dz < r * r && Math.abs(dy) < 3.2;
  }

  update(dt, player) {
    const ev = [];
    const home = this.world.flags.blue, enemy = this.world.flags.red;
    const p = player.pos;
    const dHome = Math.hypot(p.x - home.x, p.z - home.z);

    if (this.state === 'ready') {
      if (dHome > CFG.flag.leaveHomeDist) {
        this.state = 'running';
        this.t = 0; this.rec = []; this.recAcc = 0;
        ev.push({ type: 'start' });
      }
    } else {
      this.t += dt;
      this.recAcc += dt;
      while (this.recAcc >= 1 / GHOST_HZ) {
        this.recAcc -= 1 / GHOST_HZ;
        this.rec.push(+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +player.yaw.toFixed(3));
      }
      // Came home without the flag: cancel the run quietly.
      if (!this.carrying && dHome < 4 && Math.abs(p.y - home.y) < 4 && this.t > 2) {
        this.state = 'ready';
        ev.push({ type: 'cancel' });
      }
    }

    if (!this.carrying && this.near(p, enemy)) {
      this.carrying = true;
      this.grabSplit = this.t;
      ev.push({ type: 'grab', split: this.t });
    }

    if (this.carrying && this.near(p, home)) {
      this.carrying = false;
      this.score++;
      const time = this.t;
      const isBest = this.best == null || time < this.best;
      if (isBest) {
        this.best = time;
        this.ghost = this.rec.slice();
        save(KEY_BEST, this.best);
        save(KEY_GHOST, this.ghost);
      }
      this.last = time;
      this.state = 'ready';
      ev.push({ type: 'capture', time, split: this.grabSplit, isBest });
    }
    return ev;
  }

  // Ghost position at the current run time (null if none / finished).
  ghostAt(t) {
    const g = this.ghost;
    if (!g || g.length < 8) return null;
    const f = t * GHOST_HZ;
    const i = Math.floor(f);
    const count = g.length / 4;
    if (i >= count - 1) return null;
    const a = i * 4, b = a + 4, k = f - i;
    return {
      x: g[a] + (g[b] - g[a]) * k,
      y: g[a + 1] + (g[b + 1] - g[a + 1]) * k,
      z: g[a + 2] + (g[b + 2] - g[a + 2]) * k,
      yaw: g[a + 3],
    };
  }

  clearBest() {
    this.best = null; this.ghost = null;
    try { localStorage.removeItem(KEY_BEST); localStorage.removeItem(KEY_GHOST); } catch { /* ignore */ }
  }
}

export function fmtTime(t) {
  if (t == null) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}
