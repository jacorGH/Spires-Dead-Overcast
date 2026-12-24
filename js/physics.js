// Player movement: run, ski, jump, jet. Pure JS so it can be tested headless.
//
// Model: `pos` is the player's FEET. Terrain contact uses the feet point,
// buildings/rocks/trees use a sphere of radius R sitting on the feet.
//
// Feel notes:
//  - Running is Quake-style: strong accel toward the stick, real friction.
//  - Skiing removes friction and lets gravity pull you along the slope.
//    Velocity is always projected onto the surface, so you keep momentum
//    and naturally launch off crests.
//  - Jets push up, plus toward wherever the stick points.

import { CFG } from './config.js';
import { applyFields, catchCable, stepGrind } from './fields.js';

const N = { x: 0, y: 1, z: 0 };

export class Player {
  constructor() {
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.energy = CFG.energyMax;
    this.energyMax = CFG.energyMax;   // packs change these
    this.regenMul = 1;
    this.jetMul = 1;
    this.runMul = 1;
    this.kbMul = 1;
    this.grounded = false;
    this.gn = { x: 0, y: 1, z: 0 };   // ground normal
    this.jumpCd = 0;
    this.noStick = 0;
    this.jetting = false;
    this.skiing = false;
    this.airTime = 0;
    this.gravMul = 1;      // low-gravity mutator
    this.wing = false;     // Glide Wing pack
    this.gliding = false;
    this.jetBlock = 0;     // roped down by a Lifeline
    this.slick = 0;        // standing on an enemy's ice: no grip, no steering
    this.ice = 0;          // riding friendly ice: no friction even with skis off
    this.icy = false;      // the ground itself is glass or a frozen lake: boots slide
    this.grind = null;     // sliding along a lift cable
    this.grindCd = 0;
    this.toyT = 0;
    this.noToys = false;   // bots don't grab cables
    this.events = { land: 0, jump: false, jetStart: false, clean: 0, gate: null, pad: null, vent: null, grind: null };
  }

  spawn(p, yaw) {
    this.pos.x = p.x; this.pos.y = p.y + 0.05; this.pos.z = p.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.yaw = yaw; this.pitch = -0.05;
    this.energy = this.energyMax;
    this.grounded = false;
    this.jetting = false;
    this.grind = null; this.jetBlock = 0; this.slick = 0; this.ice = 0; this.airTime = 0;
  }

  // Explosion knockback (bolt jumps!). Unsticks you from the ground.
  applyImpulse(x, y, z) {
    const k = this.kbMul;
    x *= k; y *= k; z *= k;
    this.vel.x += x; this.vel.y += y; this.vel.z += z;
    if (y > 1) { this.grounded = false; this.noStick = 0.2; }
    if (this.grind && Math.abs(x) + Math.abs(y) + Math.abs(z) > 9) { this.grind = null; this.grindCd = 0.7; }   // knocked off the cable
  }

  get speed() { return Math.hypot(this.vel.x, this.vel.y, this.vel.z); }
  get hSpeed() { return Math.hypot(this.vel.x, this.vel.z); }

  // inp: { moveX, moveY, ski, jet, jump (edge) }
  update(dt, inp, world, terrain) {
    const E = this.events;
    E.land = 0; E.jump = false; E.jetStart = false; E.clean = 0;
    E.gate = null; E.pad = null; E.vent = null; E.grind = null;
    this.grindCd -= dt;
    this.jetBlock -= dt; this.slick -= dt; this.ice -= dt;
    if (this.grind) {
      this.skiing = true;
      if (stepGrind(this, dt, inp)) return;
    }
    const x0 = this.pos.x, y0 = this.pos.y, z0 = this.pos.z, air0 = this.airTime;

    const sp = this.speed;
    let steps = Math.max(Math.ceil(dt * 120), Math.ceil((sp * dt) / 0.35));
    if (steps > 32) steps = 32;
    const h = dt / steps;

    // Wish direction from stick + yaw (camera looks down -Z at yaw 0).
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let wx = fx * inp.moveY + rx * inp.moveX;
    let wz = fz * inp.moveY + rz * inp.moveX;
    const wl = Math.hypot(wx, wz);
    const wmag = Math.min(wl, 1);
    if (wl > 1e-4) { wx /= wl; wz /= wl; } else { wx = 0; wz = 0; }

    this.icy = !!(world.ice && this.grounded && world.ice(this.pos.x, this.pos.z));
    let jumpReq = !!inp.jump;
    for (let i = 0; i < steps; i++) {
      jumpReq = this.step(h, inp, world, terrain, wx, wz, wmag, jumpReq);
    }
    this.skiing = !!inp.ski;
    // Clean landing: come down along the slope instead of into it and you keep going.
    if (this.grounded && air0 > 0.7 && this.skiing && E.land > 0) {
      const now = this.speed;
      if (now > 17 && this.vel.y < -3 && E.land < now * 0.5) {   // onto a down-slope, not flat ground
        E.clean = air0;
        const k = Math.min(4, 1.5 + air0) / now;
        this.vel.x *= 1 + k; this.vel.y *= 1 + k; this.vel.z *= 1 + k;
      }
    }
    if (!this.grounded) this.airTime += dt; else this.airTime = 0;
    if (world.fields) {
      applyFields(this, dt, world, x0, y0, z0);
      if (this.skiing && !this.grounded) catchCable(this, world);
    }
  }

  accelerate(dx, dy, dz, wishSpeed, accel, h) {
    const v = this.vel;
    const cur = v.x * dx + v.y * dy + v.z * dz;
    const add = wishSpeed - cur;
    if (add <= 0) return;
    let as = accel * h * wishSpeed;
    if (as > add) as = add;
    v.x += dx * as; v.y += dy * as; v.z += dz * as;
  }

  step(h, inp, world, terrain, wx, wz, wmag, jumpReq) {
    const v = this.vel, p = this.pos, C = CFG;
    const n = this.gn;
    this.jumpCd -= h;
    this.noStick -= h;

    // --- Jump ---
    if (jumpReq && this.grounded && this.jumpCd <= 0) {
      const vn = v.x * n.x + v.y * n.y + v.z * n.z;
      if (vn < 0) { v.x -= n.x * vn; v.y -= n.y * vn; v.z -= n.z * vn; }
      let jx = n.x * 0.35, jy = 0.65 + n.y * 0.35, jz = n.z * 0.35;
      const jl = Math.hypot(jx, jy, jz);
      jx /= jl; jy /= jl; jz /= jl;
      v.x += jx * C.jump.speed; v.y += jy * C.jump.speed; v.z += jz * C.jump.speed;
      this.grounded = false;
      this.jumpCd = C.jump.cooldown;
      this.noStick = 0.2;
      this.events.jump = true;
      jumpReq = false;
    }

    // --- Gravity (always) ---
    v.y -= C.gravity * this.gravMul * h;

    if (this.slick > 0) wmag = 0;                         // no grip on enemy ice
    const wishSpeed = C.run.speed * this.runMul * wmag;
    const skiing = !!inp.ski || this.slick > 0 || this.ice > 0;
    const steep = this.grounded && n.y < 0.62;

    if (this.grounded) {
      // Wish direction laid onto the ground plane.
      const d = wx * n.x + wz * n.z;
      let px = wx - n.x * d, py = -n.y * d, pz = wz - n.z * d;
      const pl = Math.hypot(px, py, pz);
      if (pl > 1e-5) { px /= pl; py /= pl; pz /= pl; }

      const s = Math.hypot(v.x, v.y, v.z);
      if (!skiing && !steep) {
        // Running: friction then accelerate.
        if (s > 1e-3) {
          const fr = (s > C.run.speed * 1.25 ? C.run.fastFriction : C.run.friction) * (this.icy ? 0.2 : 1);
          const drop = Math.max(s, C.run.stopSpeed) * fr * h;
          const k = Math.max(s - drop, 0) / s;
          v.x *= k; v.y *= k; v.z *= k;
        }
        if (wmag > 0) this.accelerate(px, py, pz, wishSpeed, C.run.accel * (this.icy ? 0.32 : 1), h);
      } else {
        // Skiing / sliding: nearly frictionless, gravity does the work.
        if (s > 1e-3) {
          const k = Math.max(s - C.ski.friction * h, 0) / s;
          v.x *= k; v.y *= k; v.z *= k;
        }
        if (wmag > 0) this.accelerate(px, py, pz, wishSpeed, C.ski.accel, h);
      }
    } else {
      // Air control: small, horizontal only.
      if (wmag > 0) this.accelerate(wx, 0, wz, Math.min(wishSpeed, C.air.wish), C.air.accel, h);
    }

    // --- Glide Wing: hold JUMP while falling, trade the drop for forward speed ---
    this.gliding = this.wing && !this.grounded && !!inp.hold && v.y < -1.5 && this.airTime > 0.15;
    if (this.gliding) {
      const lost = (-v.y - 4.5) * Math.min(1, 2.6 * h);
      if (lost > 0) {
        v.y += lost;
        const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
        if (v.x * fx + v.z * fz < 75) { v.x += fx * lost * 0.75; v.z += fz * lost * 0.75; }
      }
    }

    // --- Jetpack ---
    const canJet = inp.jet && this.jetBlock <= 0 && this.energy > 0 && (this.jetting || this.energy > C.jet.minStart);
    if (canJet) {
      if (!this.jetting) {
        this.events.jetStart = true;
        if (this.grounded) v.y += C.jet.groundKick;
      }
      this.jetting = true;
      const moving = wmag > 0.1;
      v.y += (moving ? C.jet.upMoving : C.jet.up) * this.jetMul * h;
      if (moving) {
        const along = v.x * wx + v.z * wz;
        if (along < C.jet.sideCap) {
          v.x += wx * C.jet.side * this.jetMul * wmag * h;
          v.z += wz * C.jet.side * this.jetMul * wmag * h;
        }
      }
      this.energy = Math.max(0, this.energy - C.jet.drain * h);
      this.noStick = Math.max(this.noStick, 0.05);
    } else {
      this.jetting = false;
      this.energy = Math.min(this.energyMax, this.energy + C.jet.regen * this.regenMul * h);
    }

    // --- Drag + cap ---
    let s = Math.hypot(v.x, v.y, v.z);
    if (s > 1) {
      const k = Math.max(s - C.drag * s * s * h, 0) / s;
      v.x *= k; v.y *= k; v.z *= k;
      s *= k;
    }
    if (s > C.maxSpeed) { const k = C.maxSpeed / s; v.x *= k; v.y *= k; v.z *= k; }

    // --- Integrate ---
    p.x += v.x * h; p.y += v.y * h; p.z += v.z * h;

    // --- Collide ---
    const wasGrounded = this.grounded;
    this.grounded = false;
    let impact = 0;

    // Terrain (feet point).
    const th = terrain.sample(p.x, p.z, N);
    const vnT = v.x * N.x + v.y * N.y + v.z * N.z;
    if (p.y < th) {
      p.y = th;
      if (vnT < 0) { impact = Math.max(impact, -vnT); v.x -= N.x * vnT; v.y -= N.y * vnT; v.z -= N.z * vnT; }
      this.setGround(N);
    } else if (wasGrounded && this.noStick <= 0 && vnT < 1.5) {
      const stick = (skiing || N.y < 0.62) ? C.ski.stick : 0.7;
      if (p.y - th < stick) {
        p.y = th;
        v.x -= N.x * vnT; v.y -= N.y * vnT; v.z -= N.z * vnT;
        this.setGround(N);
      }
    }

    // Buildings, rocks, trees (sphere on the feet).
    impact = Math.max(impact, this.collideSolids(world));

    // Map bounds.
    const lim = CFG.world.size / 2 - 25;
    if (p.x > lim) { p.x = lim; if (v.x > 0) v.x = 0; }
    if (p.x < -lim) { p.x = -lim; if (v.x < 0) v.x = 0; }
    if (p.z > lim) { p.z = lim; if (v.z > 0) v.z = 0; }
    if (p.z < -lim) { p.z = -lim; if (v.z < 0) v.z = 0; }

    if (!wasGrounded && this.grounded && impact > this.events.land) this.events.land = impact;
    return jumpReq;
  }

  setGround(n) {
    // Keep the flattest contact as "the ground" this step.
    if (!this.grounded || n.y > this.gn.y) {
      this.gn.x = n.x; this.gn.y = n.y; this.gn.z = n.z;
    }
    this.grounded = true;
  }

  // Resolve sphere vs boxes/rocks/trees. Returns the largest impact speed.
  collideSolids(world) {
    const R = CFG.player.radius;
    const p = this.pos, v = this.vel;
    let impact = 0;
    const nrm = { x: 0, y: 0, z: 0 };

    const resolve = (nx, ny, nz, pen) => {
      p.x += nx * pen; p.y += ny * pen; p.z += nz * pen;
      const vn = v.x * nx + v.y * ny + v.z * nz;
      if (vn < 0) {
        impact = Math.max(impact, -vn);
        v.x -= nx * vn; v.y -= ny * vn; v.z -= nz * vn;
      }
      if (ny > 0.6) { nrm.x = nx; nrm.y = ny; nrm.z = nz; this.setGround(nrm); }
    };

    for (let iter = 0; iter < 2; iter++) {
      const cx = p.x, cy = p.y + R, cz = p.z;
      // Boxes (oriented).
      for (const b of world.boxes) {
        const dx = cx - b.c[0], dy = cy - b.c[1], dz = cz - b.c[2];
        const rr = b.br + R;
        if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
        const m = b.m;
        // world -> local = transpose(m)
        const lx = m[0] * dx + m[3] * dy + m[6] * dz;
        const ly = m[1] * dx + m[4] * dy + m[7] * dz;
        const lz = m[2] * dx + m[5] * dy + m[8] * dz;
        const hx = b.he[0], hy = b.he[1], hz = b.he[2];
        const qx = Math.max(-hx, Math.min(hx, lx));
        const qy = Math.max(-hy, Math.min(hy, ly));
        const qz = Math.max(-hz, Math.min(hz, lz));
        let ex = lx - qx, ey = ly - qy, ez = lz - qz;
        const d2 = ex * ex + ey * ey + ez * ez;
        let pen;
        if (d2 > 1e-10) {
          if (d2 >= R * R) continue;
          const d = Math.sqrt(d2);
          ex /= d; ey /= d; ez /= d;
          pen = R - d;
        } else {
          // Centre inside the box: push out along the shallowest axis.
          const px = hx - Math.abs(lx), py = hy - Math.abs(ly), pz = hz - Math.abs(lz);
          ex = ey = ez = 0;
          if (py <= px && py <= pz) { ey = Math.sign(ly) || 1; pen = py + R; }
          else if (px <= pz) { ex = Math.sign(lx) || 1; pen = px + R; }
          else { ez = Math.sign(lz) || 1; pen = pz + R; }
        }
        // local normal -> world
        const nx = m[0] * ex + m[1] * ey + m[2] * ez;
        const ny = m[3] * ex + m[4] * ey + m[5] * ez;
        const nz = m[6] * ex + m[7] * ey + m[8] * ez;
        resolve(nx, ny, nz, pen);
      }
      // Rocks (spheres).
      for (const r of world.rocks) {
        const cy2 = p.y + R;
        const dx = p.x - r.x, dy = cy2 - r.y, dz = p.z - r.z;
        const rr = r.r * 0.85 + R;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= rr * rr || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        resolve(dx / d, dy / d, dz / d, rr - d);
      }
      // Trees (vertical cylinders).
      for (const t of world.trees) {
        if (p.y > t.top || p.y + 2 * R < t.y - 1) continue;
        const dx = p.x - t.x, dz = p.z - t.z;
        const rr = t.r + R * 0.6;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        resolve(dx / d, 0, dz / d, rr - d);
      }
    }
    return impact;
  }
}
