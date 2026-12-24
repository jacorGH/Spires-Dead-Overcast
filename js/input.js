// Input: touch (floating stick + look-drag + buttons that ALSO steer the view),
// keyboard + mouse (pointer lock), and gamepad (works with iPhone controllers).

const SETTINGS_KEY = 'ridgerunner.settings'; // old project name kept so saves carry over

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.settings = Object.assign({ sens: 1, invertY: false }, loadSettings());

    // touch
    this.touches = new Map();
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.tJet = false; this.tJumpHeld = false; this.skiToggle = false;
    this.lookDX = 0; this.lookDY = 0;
    // edges
    this.jumpEdge = false; this.viewEdge = false; this.resetEdge = false; this.pauseEdge = false;
    this.tFire = false; this.nextEdge = false; this.packEdge = false; this.itemEdge = false; this.loadoutEdge = false; this.selIdx = -1;
    // keyboard / mouse
    this.keys = new Set();
    this.mouseJet = false;
    this.mouseFire = false;
    this.locked = false;
    // gamepad
    this.padPrev = {};
    this.usingPad = false;

    this.stickEl = document.getElementById('stick');
    this.knobEl = document.getElementById('knob');
    this.skiBtn = document.getElementById('btn-ski');

    this.bindTouch();
    this.bindKeys();
    this.bindMouse();
  }

  saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ }
  }

  // ---------------- touch ----------------
  bindTouch() {
    const layer = document.getElementById('touch');
    const opt = { passive: false };
    layer.addEventListener('touchstart', (e) => { e.preventDefault(); for (const t of e.changedTouches) this.tStart(t); }, opt);
    layer.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) this.tMove(t); }, opt);
    const end = (e) => { e.preventDefault(); for (const t of e.changedTouches) this.tEnd(t); };
    layer.addEventListener('touchend', end, opt);
    layer.addEventListener('touchcancel', end, opt);
    // Block iOS pinch/double-tap zoom everywhere.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  tStart(t) {
    const btn = t.target && t.target.closest ? t.target.closest('[data-btn]') : null;
    if (btn) {
      const name = btn.dataset.btn;
      btn.classList.add('down');
      this.press(name, true);
      this.touches.set(t.identifier, { kind: 'btn', name, el: btn, x: t.clientX, y: t.clientY, look: btn.dataset.look === '1' });
      return;
    }
    if (t.clientX < window.innerWidth * 0.45 && this.stick.id === null) {
      const s = this.stick;
      s.id = t.identifier; s.ox = t.clientX; s.oy = t.clientY; s.x = 0; s.y = 0;
      this.stickEl.style.display = 'block';
      this.stickEl.style.left = `${s.ox}px`;
      this.stickEl.style.top = `${s.oy}px`;
      this.knobEl.style.transform = 'translate(-50%,-50%)';
      this.touches.set(t.identifier, { kind: 'stick' });
      return;
    }
    this.touches.set(t.identifier, { kind: 'look', x: t.clientX, y: t.clientY });
  }

  tMove(t) {
    const r = this.touches.get(t.identifier);
    if (!r) return;
    if (r.kind === 'stick') {
      const R = 58;
      let dx = t.clientX - this.stick.ox, dy = t.clientY - this.stick.oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx = dx / l * R; dy = dy / l * R; }
      this.stick.x = dx / R; this.stick.y = dy / R;
      this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      return;
    }
    if (r.kind === 'look' || r.look) {
      this.lookDX += t.clientX - r.x;
      this.lookDY += t.clientY - r.y;
      r.x = t.clientX; r.y = t.clientY;
    }
  }

  tEnd(t) {
    const r = this.touches.get(t.identifier);
    if (!r) return;
    this.touches.delete(t.identifier);
    if (r.kind === 'stick') {
      this.stick.id = null; this.stick.x = 0; this.stick.y = 0;
      this.stickEl.style.display = 'none';
    } else if (r.kind === 'btn') {
      r.el.classList.remove('down');
      this.press(r.name, false);
    }
  }

  press(name, down) {
    switch (name) {
      case 'jet': this.tJet = down; break;
      case 'fire': this.tFire = down; break;
      case 'wpn': if (down) this.nextEdge = true; break;
      case 'pack': if (down) this.packEdge = true; break;
      case 'item': if (down) this.itemEdge = true; break;
      case 'loadout': if (down) this.loadoutEdge = true; break;
      case 'jump': this.tJumpHeld = down; if (down) this.jumpEdge = true; break;
      case 'ski': if (down) this.setSkiToggle(!this.skiToggle); break;
      case 'view': if (down) this.viewEdge = true; break;
      case 'reset': if (down) this.resetEdge = true; break;
      case 'pause': if (down) this.pauseEdge = true; break;
      default: break;
    }
  }

  setSkiToggle(v) {
    this.skiToggle = v;
    if (this.skiBtn) this.skiBtn.classList.toggle('on', v);
  }

  // ---------------- keyboard / mouse ----------------
  bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') { this.jumpEdge = true; e.preventDefault(); }
      if (e.code === 'KeyV') this.viewEdge = true;
      if (e.code === 'KeyR') this.resetEdge = true;
      if (e.code === 'KeyQ') this.setSkiToggle(!this.skiToggle);
      if (e.code === 'Escape' || e.code === 'KeyP') this.pauseEdge = true;
      if (e.code === 'KeyF') this.packEdge = true;
      if (e.code === 'KeyG') this.itemEdge = true;
      if (e.code === 'KeyC' || e.code === 'Tab') { this.nextEdge = true; e.preventDefault(); }
      if (e.code === 'KeyI' || e.code === 'KeyL') this.loadoutEdge = true;
      if (e.code === 'Digit1') this.selIdx = 0;
      if (e.code === 'Digit2') this.selIdx = 1;
      if (e.code === 'Digit3') this.selIdx = 2;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseJet = false; this.mouseFire = false; this.tJet = false; this.tFire = false; this.tJumpHeld = false; });
  }

  bindMouse() {
    const c = this.canvas;
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    // Mouse clicks on the small system buttons (desktop).
    document.getElementById('touch').addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-btn]');
      if (!btn) return;
      this.press(btn.dataset.btn, true);
      this.press(btn.dataset.btn, false);
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === c;
      if (!this.locked) { this.mouseJet = false; this.mouseFire = false; }
    });
    window.addEventListener('wheel', (e) => { if (this.locked && Math.abs(e.deltaY) > 2) this.nextEdge = true; }, { passive: true });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.lookDX += e.movementX * 0.55;
      this.lookDY += e.movementY * 0.55;
    });
    window.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 2) this.mouseJet = true;
      if (e.button === 0) this.mouseFire = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.mouseJet = false;
      if (e.button === 0) this.mouseFire = false;
    });
  }

  requestLock() {
    if (matchMedia('(pointer: fine)').matches && this.canvas.requestPointerLock) {
      try { this.canvas.requestPointerLock(); } catch { /* ignore */ }
    }
  }

  // ---------------- per-frame read ----------------
  read(dt) {
    const k = this.keys;
    let mx = this.stick.x, my = -this.stick.y;
    // stick dead zone + rescale
    const sl = Math.hypot(mx, my);
    if (sl < 0.12) { mx = 0; my = 0; } else { const s = Math.min(1, (sl - 0.12) / 0.88) / sl; mx *= s; my *= s; }

    if (k.has('KeyW') || k.has('ArrowUp')) my += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) my -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;

    const sens = this.settings.sens;
    const inv = this.settings.invertY ? -1 : 1;
    let lookX = this.lookDX * 0.0045 * sens;
    let lookY = this.lookDY * 0.0045 * sens * inv;
    this.lookDX = 0; this.lookDY = 0;

    let padJet = false, padSki = false, padJump = false, padFire = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const ax = (i) => { const v = gp.axes[i] || 0; return Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85; };
      const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4));
      mx += ax(0); my -= ax(1);
      const lx = ax(2), ly = ax(3);
      lookX += lx * Math.abs(lx) * 3.4 * sens * dt;
      lookY += ly * Math.abs(ly) * 2.6 * sens * dt * inv;
      padJet = b(6) || b(4);
      padFire = b(7);
      padSki = b(0);
      const prev = this.padPrev;
      if (b(0) && !prev.a) padJump = true;
      if (b(3) && !prev.y) this.viewEdge = true;
      if (b(2) && !prev.x) this.setSkiToggle(!this.skiToggle);
      if (b(1) && !prev.b) this.packEdge = true;
      if (b(5) && !prev.rb) this.nextEdge = true;
      if (b(12) && !prev.up) this.loadoutEdge = true;
      if (b(13) && !prev.down) this.itemEdge = true;
      if (b(8) && !prev.sel) this.resetEdge = true;
      if (b(9) && !prev.start) this.pauseEdge = true;
      this.padPrev = { a: b(0), b: b(1), y: b(3), x: b(2), rb: b(5), up: b(12), down: b(13), sel: b(8), start: b(9) };
      if (b(0) || b(7) || Math.abs(ax(0)) > 0) this.usingPad = true;
      break;
    }

    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }

    const out = {
      moveX: mx,
      moveY: my,
      lookX, lookY,
      ski: k.has('Space') || this.tJumpHeld || this.skiToggle || padSki,
      jet: k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyE') || this.mouseJet || this.tJet || padJet,
      fire: this.mouseFire || this.tFire || padFire || k.has('KeyJ'),
      hold: k.has('Space') || this.tJumpHeld || padSki,   // JUMP held (Glide Wing)
      jump: this.jumpEdge || padJump,
      view: this.viewEdge,
      reset: this.resetEdge,
      pause: this.pauseEdge,
      next: this.nextEdge,
      select: this.selIdx,
      pack: this.packEdge,
      item: this.itemEdge,
      loadout: this.loadoutEdge,
    };
    this.jumpEdge = false; this.viewEdge = false; this.resetEdge = false; this.pauseEdge = false;
    this.nextEdge = false; this.packEdge = false; this.itemEdge = false; this.loadoutEdge = false; this.selIdx = -1;
    return out;
  }

  releaseAll() {
    for (const [, r] of this.touches) if (r.kind === 'btn') r.el.classList.remove('down');
    this.touches.clear();
    this.stick.id = null; this.stick.x = 0; this.stick.y = 0;
    this.stickEl.style.display = 'none';
    this.tJet = false; this.tFire = false; this.tJumpHeld = false; this.mouseJet = false; this.mouseFire = false;
    for (const el of document.querySelectorAll('#touch .down')) el.classList.remove('down');
    this.keys.clear();
  }
}

function loadSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; }
}
