// The score, played live by a tiny sequencer (no audio files). Every theme is a
// chord loop plus patterns; `heat` (0 to 1) brings layers in as things get
// louder. The Overcast has one chord, and the music keeps answering it.

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// Chords are semitones above the root (D). Patterns are 16 steps: '.' rest.
const THEMES = {
  menu: { bpm: 72, root: 50, chords: [[0, 7, 12, 15], [-4, 3, 8, 15], [3, 10, 15, 19], [-2, 5, 10, 14]], pad: 0.5, bass: '0.......0.......', pluck: '0..2..1...3..2..', pv: 0.5, hats: 0, kick: '................', lead: [12, null, 15, 14, null, 10, 12, null], lv: 0.35 },
  calm: { bpm: 80, root: 50, chords: [[0, 7, 10, 15], [-4, 3, 8, 12], [-7, 0, 5, 8], [-2, 5, 10, 14]], pad: 0.42, bass: '0.......0...0...', pluck: '0..1..2..1..3...', pv: 0.4, hats: 0, kick: '................' },
  battle: { bpm: 124, root: 50, chords: [[0, 7, 12, 15], [0, 7, 12, 15], [-4, 3, 8, 15], [-2, 5, 10, 14]], pad: 0.3, bass: '0.00.00.0.00.0.0', pluck: '0.2.1.3.2.1.0.3.', pv: 0.34, hats: 0.5, kick: 'x...x...x...x.x.', snare: '....x.......x...', lead: [null, null, 12, 15, 19, null, 17, 15], lv: 0.3 },
  hold: { bpm: 104, root: 48, chords: [[0, 7, 12, 14], [1, 8, 13, 17], [-4, 3, 8, 12], [-5, 2, 7, 11]], pad: 0.36, bass: '0..0..0.0..0..0.', pluck: '..1...2...3...2.', pv: 0.3, hats: 0.35, kick: 'x..x..x...x..x..', snare: '........x.......' },
  chase: { bpm: 150, root: 50, chords: [[0, 7, 12, 15], [-2, 5, 10, 14], [-4, 3, 8, 12], [-5, 2, 7, 11]], pad: 0.22, bass: '0000000000000000', pluck: '0.3.2.3.1.3.2.3.', pv: 0.34, hats: 0.6, kick: 'x...x...x...x...', snare: '....x.......x..x', lead: [12, 14, 15, null, 19, 17, 15, 14], lv: 0.3 },
  boss: { bpm: 132, root: 45, chords: [[0, 6, 12, 13], [0, 6, 12, 15], [-1, 5, 11, 14], [1, 7, 13, 16]], pad: 0.4, bass: '0..00..00..00.0.', pluck: '3...2...3..21...', pv: 0.3, hats: 0.5, kick: 'x..xx...x..xx.x.', snare: '....x.......x...' },
  boss2: { bpm: 136, root: 50, chords: [[0, 7, 12, 15], [-4, 3, 8, 15], [3, 10, 15, 19], [-2, 5, 10, 14]], pad: 0.36, bass: '0.00.00.0.00.0.0', pluck: '0.2.1.3.2.1.0.3.', pv: 0.36, hats: 0.6, kick: 'x...x...x...x.x.', snare: '....x.......x...', lead: [12, null, 15, 17, 19, null, 22, 19], lv: 0.42 },
  sun: { bpm: 76, root: 50, chords: [[0, 7, 11, 16], [5, 9, 12, 16], [-3, 4, 9, 12], [-5, 2, 7, 14]], pad: 0.6, bass: '0.......0.......', pluck: '0.1.2.3.2.1.2.3.', pv: 0.35, hats: 0, kick: '................', lead: [16, null, 14, 12, 14, null, 11, null], lv: 0.42 },
  end: { bpm: 72, root: 50, chords: [[0, 7, 11, 16], [-3, 4, 9, 16], [5, 9, 12, 19], [-5, 2, 11, 14]], pad: 0.6, bass: '0.......0...0...', pluck: '0.1.2.3.2.3.1.2.', pv: 0.42, hats: 0, kick: '................', lead: [16, 14, 12, null, 19, 16, 14, null], lv: 0.5 },
  night: { bpm: 96, root: 47, chords: [[0, 7, 12, 15], [1, 8, 13, 16], [0, 7, 12, 15], [-2, 5, 10, 13]], pad: 0.36, bass: '0...0.0.0...0.0.', pluck: '..3...1...2...1.', pv: 0.26, hats: 0.35, kick: 'x.....x.x.....x.', snare: '....x.......x...' },
  quiet: { bpm: 60, root: 50, chords: [[0, 7, 12, 16]], pad: 0, bass: '................', pluck: '................', pv: 0, hats: 0, kick: '................' },
};

export class Music {
  constructor() { this.theme = null; this.heat = 0.4; this.vol = 0.8; this.on = true; this.step = 0; this.bar = 0; }

  init(ctx, out, noiseBuf) {
    if (this.ctx) return;
    this.ctx = ctx; this.noiseBuf = noiseBuf;
    this.bus = ctx.createGain(); this.bus.gain.value = 0; this.bus.connect(out);
    // The pad: four voices, two slightly detuned saws each, through one filter.
    this.padF = ctx.createBiquadFilter(); this.padF.type = 'lowpass'; this.padF.frequency.value = 500; this.padF.Q.value = 0.6;
    this.padG = ctx.createGain(); this.padG.gain.value = 0; this.padF.connect(this.padG); this.padG.connect(this.bus);
    this.pad = [0, 1, 2, 3].map((i) => [-5, 6].map((det) => { const o = ctx.createOscillator(); o.type = i > 1 ? 'triangle' : 'sawtooth'; o.detune.value = det; const g = ctx.createGain(); g.gain.value = i > 1 ? 0.13 : 0.075; o.connect(g); g.connect(this.padF); o.start(); return o; }));
    // A little echo for the plucks.
    this.echo = ctx.createDelay(1); this.echo.delayTime.value = 0.33; const fb = ctx.createGain(); fb.gain.value = 0.34; const wet = ctx.createGain(); wet.gain.value = 0.4;
    this.echo.connect(fb); fb.connect(this.echo); this.echo.connect(wet); wet.connect(this.bus);
    this.next = ctx.currentTime + 0.1;
    if (this.want) { const w = this.want; this.want = null; this.play(w); }
    this.level();
  }
  level() { if (this.bus) this.bus.gain.setTargetAtTime(this.on && this.theme ? this.vol * 0.55 : 0, this.ctx.currentTime, 0.6); }
  setVolume(v) { this.vol = v; this.on = v > 0; this.level(); }

  play(name) {
    if (!THEMES[name] || this.name === name) return;
    if (!this.ctx) { this.want = name; return; }
    this.name = name; this.theme = THEMES[name]; this.step = 0; this.bar = 0;
    this.next = this.ctx.currentTime + 0.12;
    this.echo.delayTime.setTargetAtTime((60 / this.theme.bpm) * 0.75, this.ctx.currentTime, 0.1);
    this.level(); this.chord();
  }
  chord() {
    const T = this.theme, C = T.chords[this.bar % T.chords.length], t = this.ctx.currentTime;
    this.pad.forEach((pair, i) => pair.forEach((o) => o.frequency.setTargetAtTime(midi(T.root + C[i % C.length]), t, 0.14)));
    this.padG.gain.setTargetAtTime(T.pad * 0.55, t, 0.7);
    this.padF.frequency.setTargetAtTime(420 + this.heat * 1500, t, 0.5);
  }
  tone(f, t, dur, type, vol, cut = 0, echo = false) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = o;
    if (cut) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(cut, t); q.frequency.exponentialRampToValueAtTime(Math.max(80, cut * 0.3), t + dur); o.connect(q); n = q; }
    n.connect(g); g.connect(this.bus); if (echo) g.connect(this.echo);
    o.start(t); o.stop(t + dur + 0.03);
  }
  hit(t, dur, type, f0, f1, vol) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.bus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  kick(t, v) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.26);
  }

  // Call every frame. Schedules a little ahead so slow frames do not stutter.
  update(dt, heat = null) {
    if (heat !== null) this.heat += (heat - this.heat) * Math.min(1, dt * 0.7);
    if (!this.ctx || !this.theme || !this.on || this.ctx.state !== 'running') return;
    const T = this.theme, now = this.ctx.currentTime, sixteenth = 60 / T.bpm / 4;
    if (this.next < now - 0.3) this.next = now + 0.05;          // came back from a pause
    while (this.next < now + 0.2) { this.play16(this.next, sixteenth); this.next += sixteenth; }
  }
  play16(t, len) {
    const T = this.theme, i = this.step, C = T.chords[this.bar % T.chords.length], h = this.heat;
    const b = T.bass[i];
    if (b !== '.') this.tone(midi(T.root - 12 + C[+b]), t, len * 1.7, 'sawtooth', 0.2 + h * 0.1, 260 + h * 620);
    const p = T.pluck[i];
    if (p !== '.' && T.pv) this.tone(midi(T.root + 12 + C[+p % C.length]), t, 0.42, 'triangle', T.pv * (0.14 + h * 0.12), 0, true);
    if (T.kick[i] === 'x' && h > 0.12) this.kick(t, 0.5 + h * 0.35);
    if (T.snare && T.snare[i] === 'x' && h > 0.3) { this.hit(t, 0.17, 'highpass', 1400, 900, 0.16 + h * 0.13); this.tone(190, t, 0.1, 'triangle', 0.12); }
    if (T.hats && h > 0.42 && (i % 2 === 0 || h > 0.75)) this.hit(t, 0.045, 'highpass', 8000, 7000, T.hats * (i % 4 === 2 ? 0.16 : 0.08) * h);
    // A slow tune over the top, one note every half bar, resting every other loop.
    if (T.lead && i % 8 === 0 && Math.floor(this.bar / 4) % 2 === 1 && (h > 0.25 || T.kick.indexOf('x') < 0)) {
      const n = T.lead[(this.bar % 4) * 2 + i / 8];
      if (n !== null && n !== undefined) { this.tone(midi(T.root + 12 + n), t, len * 9, 'triangle', T.lv * 0.3, 0, true); this.tone(midi(T.root + 24 + n), t, len * 6, 'sine', T.lv * 0.09, 0, true); }
    }
    if (++this.step >= 16) { this.step = 0; this.bar++; this.chord(); }
  }
}
