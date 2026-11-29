// Synthesised audio (no files): wind by speed, ski hiss, jet roar, UI blips.
// iOS needs a user tap before audio can start — init() is called from DROP IN.

export class Sound {
  constructor() { this.ctx = null; this.muted = false; }

  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };

    const chain = (src, type, freq, q) => {
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.master);
      return { f, g };
    };
    this.wind = chain(noise(), 'bandpass', 400, 0.6);
    this.ski = chain(noise(), 'highpass', 2200, 0.7);
    this.jet = chain(noise(), 'lowpass', 900, 0.9);
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 52;
    this.rumble = chain(osc, 'lowpass', 160, 1);
    osc.start();
  }

  set(node, v, tc = 0.06) {
    node.setTargetAtTime(v, this.ctx.currentTime, tc);
  }

  update(player, onGround) {
    if (!this.ctx) return;
    const s = player.speed;
    const w = Math.min(1, s / 90);
    this.set(this.wind.g.gain, w * w * 0.55 + 0.015);
    this.set(this.wind.f.frequency, 250 + s * 14);
    const sk = player.skiing && onGround ? Math.min(1, s / 50) : 0;
    this.set(this.ski.g.gain, sk * 0.16, 0.03);
    this.set(this.ski.f.frequency, 1600 + s * 25);
    const j = player.jetting ? 1 : 0;
    this.set(this.jet.g.gain, j * 0.42, 0.04);
    this.set(this.rumble.g.gain, j * 0.18, 0.05);
  }

  tone(freq, dur, type = 'square', vol = 0.12, when = 0, slide = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // Filtered noise burst with a frequency sweep (explosions, hisses).
  noise(dur, type, f0, f1, vol, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  // Positional-ish: volume falls off with distance.
  boom(dist, big) {
    const v = Math.max(0.02, 1 - dist / (big ? 500 : 320));
    this.noise(big ? 1.1 : 0.7, 'lowpass', big ? 900 : 1600, 60, 0.55 * v);
    this.tone(big ? 55 : 75, big ? 0.6 : 0.4, 'sine', 0.5 * v, 0, -30);
  }

  sfx(name, amount = 0) {
    if (!this.ctx) return;
    switch (name) {
      case 'fire_xbow': this.tone(720, 0.16, 'triangle', 0.22, 0, -480); this.noise(0.12, 'bandpass', 3200, 1200, 0.16); this.tone(160, 0.12, 'sine', 0.2, 0, -60); break;
      case 'fire_glaive': this.noise(0.5, 'bandpass', 600, 2400, 0.22); this.tone(300, 0.4, 'triangle', 0.08, 0, 500); break;
      case 'fire_thunder': this.tone(90, 0.3, 'sine', 0.45, 0, -40); this.noise(0.35, 'lowpass', 900, 150, 0.25); break;
      case 'fire_shard': this.tone(2400, 0.05, 'square', 0.05, 0, -900); this.noise(0.04, 'highpass', 5000, 3000, 0.08); break;
      case 'fire_bolt': this.noise(0.25, 'highpass', 6000, 1500, 0.3); this.tone(80, 0.2, 'sawtooth', 0.12, 0, -30); break;
      case 'fire_grav': this.tone(120, 0.5, 'sine', 0.35, 0, -80); this.tone(240, 0.4, 'triangle', 0.08, 0, -200); break;
      case 'hook':
        this.tone(1400, 0.08, 'square', 0.1, 0, -600);
        this.noise(0.12, 'highpass', 3000, 1500, 0.1);
        break;
      case 'zap': this.noise(0.18, 'highpass', 4000, 1200, 0.18 * amount + 0.02); break;
      case 'chargeFull': this.tone(1320, 0.08, 'triangle', 0.1); this.tone(1760, 0.1, 'triangle', 0.08, 0.06); break;
      case 'enemy_fire': this.tone(620, 0.22, 'sawtooth', 0.05 * amount, 0, -380); break;
      case 'hit': this.tone(1500, 0.05, 'square', 0.07); break;
      case 'kill': this.tone(880, 0.09, 'square', 0.08); this.tone(1320, 0.14, 'square', 0.08, 0.08); break;
      case 'midair': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.12, i * 0.06)); break;
      case 'hurt': this.tone(150, 0.14, 'square', 0.12, 0, -60); break;
      case 'shieldHit': this.tone(900, 0.16, 'sine', 0.14, 0, -300); break;
      case 'station': [523, 784, 1047].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.1, i * 0.06)); break;
      case 'deploy': this.tone(200, 0.25, 'square', 0.08, 0, 400); this.noise(0.3, 'lowpass', 900, 200, 0.2); break;
      case 'empty': this.tone(900, 0.03, 'square', 0.05); break;
      case 'bounce': this.tone(520, 0.04, 'triangle', 0.06); break;
      case 'swap': this.tone(440, 0.05, 'triangle', 0.05); this.tone(660, 0.05, 'triangle', 0.05, 0.05); break;
      case 'strikeWarn': this.tone(1400, 1.9, 'sine', 0.06 * amount + 0.01, 0, -1100); this.tone(1406, 1.9, 'sine', 0.04 * amount, 0, -1100); break;
      case 'thunder': this.noise(2.2, 'lowpass', 500, 40, 0.5 * amount + 0.05, 0.08); break;
      case 'death': this.noise(0.9, 'lowpass', 1200, 80, 0.5); this.tone(220, 0.7, 'sawtooth', 0.12, 0, -180); break;
      case 'start': this.tone(660, 0.08, 'square', 0.06); break;
      case 'jump': this.tone(220, 0.12, 'triangle', 0.08, 0, 180); break;
      case 'land': this.tone(90, 0.18, 'sine', Math.min(0.35, 0.05 + amount * 0.012), 0, -40); break;
      case 'grab':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, 'square', 0.07, i * 0.07));
        break;
      case 'capture':
        [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.22, 'square', 0.07, i * 0.08));
        break;
      case 'best':
        [1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.09, 0.55 + i * 0.1));
        break;
      default: break;
    }
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); }
}
