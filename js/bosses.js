// The Root Anchor (last boss) and the weather balloons Moth hangs up for target
// practice. Mixed into Combat like units.js. Pure JS, no Three.
//
// The Root Anchor stands in the middle of the crown, a banked bowl you circle on
// skis. Three locks have to go before the heart opens.
//   beams   sweep round the bowl: ski with them, or hop them
//   beat    a ring rolling out along the ground: be in the air when it passes
//   strikes the mission turns those up as the locks go

const len3 = Math.hypot;
const TAU = Math.PI * 2;

export const ANCHOR = { lockR: 34, lockY: 15, heartR: 31, heartY: 30, rim: 128, beamH: 2.5, beamDmg: 15, beatDmg: 20, beatV: 36 };
export const ANCHOR_WEAPONS = { rootbeam: { id: 'rootbeam', splash: 0, dmg: ANCHOR.beamDmg, imp: 9 }, beat: { id: 'beat', splash: 0, dmg: ANCHOR.beatDmg, imp: 14 } };

export const Bosses = {
  // ---------------------------------------------------------------- balloon
  ai_balloon(u, dt) {
    const P = u.p.pos, V = u.p.vel, h = u.home || (u.home = { ...P });
    V.x += ((h.x + Math.sin(u.t * 0.5 + u.phase) * 3 - P.x) * 0.8 - V.x) * dt; V.z += ((h.z + Math.cos(u.t * 0.4 + u.phase) * 3 - P.z) * 0.8 - V.z) * dt;
    V.y += ((h.y + Math.sin(u.t * 0.9 + u.phase) * 1.2 - P.y) * 1.2 - V.y) * dt;
    P.x += V.x * dt; P.y += V.y * dt; P.z += V.z * dt;
  },

  // ---------------------------------------------------------------- root anchor
  setupAnchor(u) {
    const mul = this.unitHp || 1;
    u.locks = [0, 1, 2].map((i) => ({ name: `lock${i}`, i, hp: 680 * mul, max: 680 * mul, broken: false }));
    u.ang = 0; u.dir = 1; u.beams = 0; u.spinV = 0; u.beat = null; u.beatT = 8; u.rest = 5; u.open = false;
    this.placeAnchor(u);
  },
  placeAnchor(u) {
    const P = u.p.pos, parts = [];
    for (const l of u.locks) {
      if (l.broken) continue;
      const a = (l.i / 3) * TAU + 0.35;
      parts.push({ name: l.name, link: l, share: 0, x: P.x + Math.sin(a) * ANCHOR.lockR, y: P.y + ANCHOR.lockY + Math.sin(u.t * 0.7 + l.i * 2) * 2.4, z: P.z + Math.cos(a) * ANCHOR.lockR, r: 3.1, mul: 1 });
    }
    if (u.open) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.35 + TAU / 6;
        parts.push({ name: 'heart', x: P.x + Math.sin(a) * ANCHOR.heartR, y: P.y + ANCHOR.heartY, z: P.z + Math.cos(a) * ANCHOR.heartR, r: 4, mul: 1.5 });
      }
    }
    u.parts = parts;
    u.left = u.locks.filter((l) => !l.broken).length;
  },
  ai_anchor(u, dt) {
    const P = u.p.pos, lost = 3 - u.left;
    u.rest -= dt;
    const on = u.rest <= 0;
    // Beams: two at first, one more for each lock, turning round when it is hurt.
    u.beams = !on ? 0 : [2, 3, 3, 4][lost];
    const want = on ? [0.2, 0.25, 0.3, 0.34][lost] * u.dir * (0.85 + 0.15 * u.skill) : 0;
    u.spinV += (want - u.spinV) * Math.min(1, dt * 1.2);
    u.ang += u.spinV * dt;
    if (on && lost >= 2) { u.flip = (u.flip ?? 11) - dt; if (u.flip <= 0) { u.flip = 9 + Math.random() * 5; u.dir *= -1; this.emit({ type: 'rootTurn', x: P.x, y: P.y + 20, z: P.z }); } }
    // The heartbeat.
    if (on) u.beatT -= dt;
    if (u.beatT <= 0 && !u.beat) {
      u.beat = { r: ANCHOR.lockR, hit: new Set() };
      u.beatT = [11, 9.5, 8, 6.5][lost] / u.skill;
      this.emit({ type: 'beat', x: P.x, y: P.y, z: P.z });
    }
    const B = u.beat;
    if (B) { B.r += ANCHOR.beatV * dt; if (B.r > ANCHOR.rim + 6) u.beat = null; }

    for (const a of this.actors) {
      if (a.dead || a.team === u.team) continue;
      const q = a.p.pos, dx = q.x - P.x, dz = q.z - P.z, r = len3(dx, dz);
      a.beamT = (a.beamT || 0) - dt;
      if (r < 20 || r > ANCHOR.rim + 8 || q.y > P.y + 40) continue;
      const up = q.y - this.terrain.height(q.x, q.z);
      if (u.beams && up < ANCHOR.beamH && a.beamT <= 0) {
        const th = Math.atan2(dx, dz);
        for (let i = 0; i < u.beams; i++) {
          let d = th - (u.ang + (i / u.beams) * TAU);
          d = Math.atan2(Math.sin(d), Math.cos(d));
          if (Math.abs(d) * r > 1.5) continue;
          a.beamT = 0.5;
          this.hurt(a, ANCHOR.beamDmg * u.skill, P.x, P.y + 1, P.z, u, ANCHOR_WEAPONS.rootbeam, false);
          a.p.applyImpulse((dx / r) * 4, 5, (dz / r) * 4);
          this.emit({ type: 'beamHit', x: q.x, y: q.y + 1, z: q.z });
          break;
        }
      }
      if (B && !B.hit.has(a.id) && Math.abs(r - B.r) < 2.2) {
        if (up < 1.6) {
          B.hit.add(a.id);
          this.hurt(a, ANCHOR.beatDmg * u.skill, P.x, P.y + 1, P.z, u, ANCHOR_WEAPONS.beat, false);
          a.p.applyImpulse((dx / r) * 9, 11, (dz / r) * 9);
        } else if (up < 14 && (a.human || a.remote)) { B.hit.add(a.id); this.emitTo(a, { type: 'hopped' }); }
      }
    }
    // The heart shuts for a breath now and then, so there is a rhythm to the end.
    if (!u.left) {
      u.openT = (u.openT ?? 14) - dt;
      if (u.openT <= 0) { u.open = !u.open; u.openT = u.open ? 13 : 5; this.emit({ type: u.open ? 'heartOpen' : 'heartShut', x: P.x, y: P.y + 30, z: P.z }); }
    }
    this.placeAnchor(u);
  },
  lockBroken(u, L, by) {
    const a = (L.i / 3) * TAU + 0.35, P = u.p.pos;
    const x = P.x + Math.sin(a) * ANCHOR.lockR, y = P.y + ANCHOR.lockY, z = P.z + Math.cos(a) * ANCHOR.lockR;
    u.rest = 4.5; u.dir *= -1; u.beat = null; u.beatT = 5;
    this.placeAnchor(u);
    if (!u.left) { u.open = true; u.openT = 16; u.bodyMul = 0; this.placeAnchor(u); }
    this.emit({ type: 'partBreak', kind: 'lock', x, y, z, left: u.left, by: by ? by.id : -1, human: !!(by && by.human) });
    this.explode(x, y, z, { id: 'overcast', splash: 9, dmg: 4, imp: 20 }, by ? by.team : 'none', by || null, null);
    this.dropEmbers(x, y - 6, z, 10);
  },
};
