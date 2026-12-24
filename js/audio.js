// Synthesised audio (no files): wind by speed, ski hiss, jet roar, UI blips.
// iOS needs a user tap before audio can start — init() is called from DROP IN.

export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.vol = 1; this.last = {}; }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = 0.7 * v; }

  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.7 * this.vol;
    // A gentle limiter: a dozen explosions at once should be loud, not crackly.
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -14; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.18;
    this.master.connect(lim); lim.connect(ctx.destination);
    this.out = lim;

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
    this.wire = chain(noise(), 'bandpass', 1500, 6);        // lift cable under your skis
    this.quake = chain(noise(), 'lowpass', 120, 0.8);       // the mountain coming down
    const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 98;
    this.sun = chain(hum, 'bandpass', 900, 3); hum.start();  // Sunlance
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
    this.set(this.wire.g.gain, player.grind ? 0.3 : 0, 0.03);
    if (player.grind) this.set(this.wire.f.frequency, 900 + s * 26);
    this.set(this.quake.g.gain, this.quakeV || 0, 0.25);
    this.beamT = (this.beamT || 0) - 1 / 60;
    this.set(this.sun.g.gain, this.beamT > 0 ? 0.32 : 0, 0.03);
  }
  // No more than one of a kind every `gap` seconds (thirty embers should not be thirty pings).
  limited(name, gap) { const t = this.ctx ? this.ctx.currentTime : 0; if (t - (this.last[name] || -9) < gap) return false; this.last[name] = t; return true; }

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

  // Speech from a file, through the same output as everything else (so iPhones allow it).
  // Returns a handle: stop() ends it, len is its length once it is loaded.
  // `radio`: squeeze it into a walkie-talkie's narrow band first.
  voice(url, { vol = 1, radio = false } = {}) {
    if (!this.ctx) return null;
    const h = { len: 0, dead: false, src: null, stop() { this.dead = true; if (this.src) { try { this.src.stop(); } catch { /* already over */ } } } };
    fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('missing')))).then((b) => this.ctx.decodeAudioData(b)).then((buf) => {
      if (h.dead) return;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
      s.buffer = buf; g.gain.value = radio ? vol * 1.5 : vol; g.connect(this.master);
      if (radio) {
        const hi = this.ctx.createBiquadFilter(), lo = this.ctx.createBiquadFilter();
        hi.type = 'highpass'; hi.frequency.value = 380; lo.type = 'lowpass'; lo.frequency.value = 3200;
        s.connect(hi); hi.connect(lo); lo.connect(g);
      } else s.connect(g);
      s.start(); h.src = s; h.len = buf.duration;
    }).catch(() => { h.dead = true; });
    return h;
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
      case 'fire_lance': this.noise(0.3, 'highpass', 2500 + amount * 4000, 700, 0.2 + amount * 0.2); this.tone(880 + amount * 500, 0.35, 'sawtooth', 0.07 + amount * 0.06, 0, -760); this.tone(70, 0.22, 'sine', 0.2 + amount * 0.3, 0, -30); break;
      case 'fire_drum': this.tone(120, 0.34, 'sine', 0.75, 0, -85); this.noise(0.16, 'bandpass', 900, 240, 0.4); this.noise(0.5, 'lowpass', 700, 90, 0.3, 0.02); break;
      case 'fire_swarm': for (let i = 0; i < 3; i++) this.noise(0.3, 'bandpass', 900 + i * 300, 2800, 0.13, i * 0.05); break;
      case 'fire_slip': if (this.limited('slip', 0.07)) this.noise(0.12, 'highpass', 5200, 2600, 0.1); break;
      case 'fire_line': this.noise(0.16, 'bandpass', 1800, 700, 0.25); this.tone(320, 0.3, 'triangle', 0.14, 0, 420); break;
      case 'fire_flare': this.tone(180, 0.18, 'square', 0.12, 0, -90); this.noise(0.6, 'bandpass', 700, 2600, 0.2); break;
      case 'fire_runaway': this.tone(110, 0.16, 'square', 0.14, 0, -40); this.noise(0.4, 'highpass', 2400, 1300, 0.12, 0.06); break;
      case 'fire_chord': { const f = [294, 294, 370, 440, 554, 740][Math.min(5, Math.round(amount))]; this.tone(f, 0.5, 'triangle', 0.15); this.tone(f * 2.01, 0.35, 'sine', 0.06); this.tone(f * 3, 0.12, 'square', 0.02); break; }
      case 'fire_sun': this.beamT = 0.14; break;
      case 'lock': this.tone(1100 + amount * 140, 0.05, 'square', 0.06); break;
      case 'shatter': [587, 740, 880, 1175, 1480].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.1, i * 0.025)); this.noise(0.5, 'highpass', 6000, 2500, 0.25); break;
      case 'slam': this.tone(95, 0.22, 'sine', 0.6, 0, -50); this.noise(0.14, 'lowpass', 2400, 300, 0.4); break;
      case 'boost': this.noise(0.45, 'bandpass', 500, 3200, 0.35); this.tone(140, 0.3, 'sawtooth', 0.1, 0, 260); break;
      case 'decoy': this.noise(0.35, 'highpass', 3500, 1200, 0.2); this.tone(700, 0.2, 'sine', 0.08, 0, -300); break;
      case 'cloak': this.tone(520, 0.5, 'sine', 0.09, 0, -380); this.noise(0.6, 'highpass', 5000, 1500, 0.1); break;
      case 'lampOn': [440, 554, 659].forEach((f, i) => this.tone(f, 0.6, 'sine', 0.1, i * 0.08)); break;
      case 'lampSave': [659, 880, 1109, 1319].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.1, i * 0.06)); this.noise(0.7, 'lowpass', 900, 100, 0.3); break;
      case 'kestrel': this.tone(2100, 0.12, 'sine', 0.1, 0, 500); this.tone(2600, 0.22, 'sine', 0.1, 0.13, -900); break;
      case 'marked': this.tone(1760, 0.06, 'square', 0.05); this.tone(2349, 0.09, 'square', 0.05, 0.05); break;
      case 'ember': if (this.limited('ember', 0.045)) { this.emberN = (this.ctx.currentTime - (this.emberAt || 0) < 0.9 ? (this.emberN || 0) + 1 : 0) % 8; this.emberAt = this.ctx.currentTime; this.tone([659, 740, 880, 988, 1109, 1319, 1480, 1760][this.emberN], 0.16, 'sine', 0.09); } break;
      case 'gate': this.noise(0.4, 'bandpass', 900, 3600, 0.25); this.tone(523, 0.16, 'triangle', 0.13); this.tone(784, 0.26, 'triangle', 0.13, 0.05); break;
      case 'pad': this.tone(150, 0.3, 'sine', 0.35, 0, 320); this.noise(0.3, 'bandpass', 600, 2400, 0.22); break;
      case 'vent': if (this.limited('vent', 0.5)) this.noise(0.7, 'lowpass', 500, 1400, 0.18); break;
      case 'grindOn': this.noise(0.14, 'highpass', 5000, 2200, 0.25); this.tone(990, 0.1, 'square', 0.05); break;
      case 'grindOff': this.tone(700, 0.12, 'triangle', 0.08, 0, 300); break;
      case 'clean': this.tone(988, 0.08, 'triangle', 0.09); this.tone(1319, 0.14, 'triangle', 0.09, 0.05); break;
      case 'medal': [1047, 1319, 1760].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.09, 0.05 + i * 0.055)); break;
      case 'sunrun': [294, 440, 587, 740, 880, 1175].forEach((f, i) => { this.tone(f, 0.7, 'sawtooth', 0.045, i * 0.045); this.tone(f, 0.7, 'triangle', 0.1, i * 0.045); }); this.noise(0.9, 'bandpass', 400, 4200, 0.3); break;
      case 'sunEnd': this.tone(587, 0.4, 'triangle', 0.08, 0, -200); break;
      case 'reflect': this.tone(1568, 0.14, 'square', 0.08); this.tone(2093, 0.2, 'square', 0.08, 0.05); break;
      case 'blocked': if (this.limited('blocked', 0.12)) { this.tone(240, 0.09, 'square', 0.1, 0, -80); this.noise(0.06, 'highpass', 5000, 3000, 0.1); } break;
      case 'laser': this.tone(1900, 0.38, 'square', 0.05 * amount + 0.01); break;
      case 'stomp': this.tone(60, 0.7, 'sine', 0.75 * amount + 0.08, 0, -30); this.noise(0.8, 'lowpass', 500, 50, 0.6 * amount + 0.05); break;
      case 'wind': this.tone(70, 0.9, 'sawtooth', 0.14 * amount, 0, 90); break;
      case 'charge': this.tone(160, 1.3, 'sawtooth', 0.12 * amount + 0.01, 0, 900); break;
      case 'lantern': this.tone(740, 0.5, 'sine', 0.13 * amount + 0.02, 0, -420); this.tone(745, 0.5, 'sine', 0.1 * amount, 0, -420); break;
      case 'beat': this.tone(52, 0.5, 'sine', 0.8, 0, -16); this.tone(52, 0.5, 'sine', 0.6, 0.24, -16); break;
      case 'lockBreak': [196, 247, 294, 392].forEach((f, i) => this.tone(f, 1, 'sawtooth', 0.09, i * 0.07)); this.noise(1.2, 'lowpass', 1500, 60, 0.6); break;
      case 'cargo': [440, 587, 880].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.12, i * 0.07)); break;
      case 'throw': this.noise(0.25, 'bandpass', 700, 2200, 0.25); break;
      case 'log': [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.09, i * 0.1)); break;
      case 'radioIn': this.noise(0.07, 'highpass', 3000, 2000, 0.09); this.tone(1250, 0.05, 'square', 0.025, 0.04); break;
      case 'radioOut': this.noise(0.09, 'highpass', 2000, 3500, 0.07); break;
      case 'type': if (this.limited('type', 0.05)) this.tone(300 + amount * 60, 0.03, 'triangle', 0.035); break;
      case 'ui': this.tone(660, 0.05, 'triangle', 0.08); break;
      case 'uiGood': this.tone(660, 0.07, 'triangle', 0.09); this.tone(988, 0.12, 'triangle', 0.09, 0.06); break;
      case 'uiBad': this.tone(220, 0.12, 'square', 0.06, 0, -40); break;
      case 'star': this.tone(784 + amount * 200, 0.35, 'triangle', 0.14); this.tone((784 + amount * 200) * 1.5, 0.5, 'triangle', 0.1, 0.07); break;
      case 'win': [294, 370, 440, 587, 740, 880].forEach((f, i) => this.tone(f, 0.9, 'triangle', 0.11, i * 0.11)); break;
      case 'lose': [440, 415, 349, 294].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.1, i * 0.2)); break;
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
