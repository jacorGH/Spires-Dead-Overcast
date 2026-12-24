// Short film moments: the camera leaves your eyes for a few seconds, bars come
// down, and nobody can hurt you. A scene is a list of shots:
//   { secs, from: [x,y,z], to: [x,y,z], look: [x,y,z], look2: [x,y,z],
//     on: id,          follow this trooper or machine (then all points are offsets)
//     face: true,      and the offsets turn with it: -z is in front of its nose
//     fov, title, sub }
// `from` drifts to `to`, `look` drifts to `look2`. Heights are never under the snow.

const ease = (k) => k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;

export class Cine {
  constructor(THREE, camera, terrain, combat, hud) {
    Object.assign(this, { THREE, camera, terrain, combat, hud });
    this.list = null; this.v = new THREE.Vector3(); this.fov0 = 0;
  }
  get on() { return !!this.list; }
  play(shots) {
    if (!shots || !shots.length) return;
    this.list = shots.map((s) => ({ ...s })); this.i = -1; this.t = 0;
    if (!this.fov0) this.fov0 = this.camera.fov;
    document.body.classList.add('cine');
    this.next();
  }
  next() {
    this.i++; this.t = 0;
    const s = this.list && this.list[this.i];
    if (!s) { this.stop(); return; }
    this.camera.fov = s.fov || 58; this.camera.updateProjectionMatrix();
    if (s.title) this.hud.banner(`${s.title}${s.sub ? `<br><small>${s.sub}</small>` : ''}`, s.secs - 0.3, 'gold');
  }
  stop() {
    if (!this.list) return;
    this.list = null;
    document.body.classList.remove('cine');
    if (this.fov0) { this.camera.fov = this.fov0; this.camera.updateProjectionMatrix(); this.fov0 = 0; }
  }
  target(id) { return this.combat.actors.find((a) => a.id === id) || this.combat.units.find((u) => u.nid === id || u.id === id) || null; }

  // Moves the camera. Returns false once the scene is over.
  update(dt) {
    if (!this.list) return false;
    const s = this.list[this.i];
    this.t += dt;
    const k = ease(Math.min(1, this.t / s.secs)), cam = this.camera;
    let ox = 0, oy = 0, oz = 0;
    if (s.on !== undefined) {
      const q = this.target(s.on), p = q && q.p ? q.p.pos : null;
      if (p) s.last = { x: p.x, y: p.y, z: p.z };
      if (s.last) { ox = s.last.x; oy = s.last.y; oz = s.last.z; }
      if (s.face && s.yaw === undefined && q && q.p) s.yaw = q.p.yaw;
    }
    const a = s.from, b = s.to || a, c = s.look, d = s.look2 || c, w = s.yaw || 0, cw = Math.cos(w), sw = Math.sin(w);
    const px = lerp(a[0], b[0], k), pz = lerp(a[2], b[2], k);
    let x = px * cw + pz * sw + ox, y = lerp(a[1], b[1], k) + oy, z = -px * sw + pz * cw + oz;
    y = Math.max(y, this.terrain.height(x, z) + 1.6);
    cam.position.set(x, y, z);
    cam.lookAt(this.v.set(lerp(c[0], d[0], k) + ox, lerp(c[1], d[1], k) + oy, lerp(c[2], d[2], k) + oz));
    cam.updateMatrixWorld();
    if (this.t >= s.secs) this.next();
    return true;
  }
}
