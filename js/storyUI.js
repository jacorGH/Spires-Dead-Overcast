// How the story reaches you: radio lines while you play, comic panels between
// missions, the briefing before a drop, and the credits.

import { story } from './story/index.js';
import { portrait, setPortraitArt } from './portraits.js';
import { drawPanel, PANELS } from './comics.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html = '') => { const d = document.createElement(tag); if (cls) d.className = cls; d.innerHTML = html; return d; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// Optional art and voices. Missing files are fine: everything has a drawn or silent fallback.
let panelArt = {}, voices = new Set();
export async function loadStoryArt() {
  const get = async (u) => { try { const r = await fetch(u); return r.ok ? await r.json() : null; } catch { return null; } };
  const [a, v] = await Promise.all([get('assets/story/list.json'), get('assets/voice/list.json')]);
  if (a) { setPortraitArt(a.portraits); panelArt = a.panels || {}; }
  if (Array.isArray(v)) voices = new Set(v);
}

// ------------------------------------------------------------------ radio
export class Radio {
  constructor(sound) {
    this.sound = sound; this.q = []; this.cur = null; this.t = 0; this.barkT = 8; this.log = [];
    this.box = $('radio'); this.enabled = true;
  }
  // A story line by id. Always heard, in order.
  play(id) { const L = story.line(id); if (L) this.q.push(L); }
  // A throwaway remark. Only when nobody is talking, and not too often.
  bark(kind, force = false) {
    if (this.cur || this.q.length || (this.barkT > 0 && !force)) return;
    const L = story.bark(kind);
    if (!L) return;
    this.barkT = 13 + Math.random() * 9;
    this.q.push({ ...L, bark: true });
  }
  clear() { this.q = []; this.cur = null; this.box.className = ''; if (this.audio) { this.audio.stop(); this.audio = null; } }
  update(dt) {
    this.barkT -= dt;
    if (this.cur) {
      this.t += dt;
      const L = this.cur, n = Math.min(L.text.length, Math.floor(this.t * 46));
      if (n !== this.n) { this.n = n; this.textEl.textContent = L.text.slice(0, n); if (n < L.text.length && n % 3 === 0 && !this.audio) this.sound.sfx('type', L.pitch); }
      if (this.audio && this.audio.len) L.secs = Math.max(L.secs, this.audio.len + 0.3);
      const talking = n < L.text.length;
      if (this.talk !== talking) { this.talk = talking; this.box.classList.toggle('talking', talking); }
      if (this.t > L.secs * (this.q.length > 2 && !this.audio ? 0.72 : 1)) { this.cur = null; this.box.className = ''; this.gap = 0.22; this.sound.sfx('radioOut'); }
      return;
    }
    this.gap = (this.gap || 0) - dt;
    if (!this.q.length || this.gap > 0 || !this.enabled) return;
    const L = this.cur = this.q.shift(), c = story.cast(L.who);
    L.secs = L.bark ? 2.3 : Math.max(2.5, 1.35 + L.text.split(' ').length * 0.31);
    L.pitch = { Varga: 3, Wren: 7, Bram: 0, Moth: 6, Halley: 2, Kase: 1, Sela: 5, Tarn: 2 }[L.who] ?? 4;
    this.t = 0; this.n = -1; this.talk = null;
    this.box.innerHTML = `${portrait(L.who, { talk: true })}<div><b>${esc(c.name.replace(/^(Captain|Old|Warden-Marshal) /, '').replace(/ \(.*/, ''))}</b><p></p></div>`;
    this.textEl = this.box.querySelector('p');
    this.box.className = `show ${L.who === 'Kase' ? 'foe' : ''}`;
    this.log.push(L); if (this.log.length > 40) this.log.shift();
    this.sound.sfx('radioIn');
    if (this.audio) this.audio.stop();
    this.audio = L.id && voices.has(L.id) ? this.sound.voice(`assets/voice/${L.id}.mp3`, { radio: true }) : null;
  }
}

// ------------------------------------------------------------------ comic cutscenes
// Resolves when it is over or skipped. Tap anywhere for the next panel.
export function playCut(id, { sound = null, music = null, theme = 'menu' } = {}) {
  const lines = story.cut(id);
  if (!lines.length) return Promise.resolve();
  return new Promise((done) => {
    const root = $('cut');
    root.innerHTML = '<canvas></canvas><div class="cut-cap"><p></p></div><button class="cut-skip">SKIP</button><div class="cut-next">tap</div>';
    root.className = 'show';
    const cv = root.querySelector('canvas'), g = cv.getContext('2d'), cap = root.querySelector('p');
    const imgs = {};
    let i = -1, t = 0, last = performance.now(), typed = 0, raf = 0, over = false, voice = null;
    const size = () => { const d = Math.min(2, window.devicePixelRatio || 1); cv.width = (cv.clientWidth || root.clientWidth) * d; cv.height = (cv.clientHeight || root.clientHeight) * d; };
    size(); window.addEventListener('resize', size);
    if (music) music.play(theme);
    const hush = () => { if (voice) voice.stop(); voice = null; };
    const end = () => { if (over) return; over = true; hush(); cancelAnimationFrame(raf); window.removeEventListener('resize', size); root.className = ''; root.innerHTML = ''; done(); };
    const next = () => {
      if (i >= 0 && typed < lines[i].length) { typed = lines[i].length; cap.textContent = lines[i]; return; }   // first tap finishes the line
      i++; t = 0; typed = 0; hush();
      if (i >= lines.length) { end(); return; }
      if (sound && voices.has(`cut-${id}-${i}`)) voice = sound.voice(`assets/voice/cut-${id}-${i}.mp3`);
      cap.textContent = '';
      cv.classList.remove('in'); void cv.offsetWidth; cv.classList.add('in');
      if (sound) sound.sfx('ui');
      const art = panelArt[`${id}-${i}`];
      if (art && !imgs[i]) { imgs[i] = new Image(); imgs[i].src = `assets/story/${art}`; }
    };
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      if (i < 0 || i >= lines.length) return;
      const im = imgs[i];
      if (im && im.complete && im.naturalWidth) { const k = Math.max(cv.width / im.naturalWidth, cv.height / im.naturalHeight) * (1.06 + t * 0.006), w = im.naturalWidth * k, h = im.naturalHeight * k; g.drawImage(im, (cv.width - w) / 2 - t * 3, (cv.height - h) / 2, w, h); } else drawPanel(g, cv.width, cv.height, id, Math.min(i, (PANELS[id] || [0]).length - 1), t);
      const n = Math.min(lines[i].length, Math.floor(t * 44));
      if (n > typed) { typed = n; cap.textContent = lines[i].slice(0, n); if (sound && !voice && n % 4 === 0) sound.sfx('type', 1); }
      root.classList.toggle('ready', typed >= lines[i].length);
      if (music) music.update(dt, 0.2);
    };
    root.onpointerdown = (e) => { e.preventDefault(); if (e.target.classList.contains('cut-skip')) { end(); return; } next(); };
    next(); raf = requestAnimationFrame(loop);
  });
}

// ------------------------------------------------------------------ credits
export function playCredits({ music = null, stats = [] } = {}) {
  return new Promise((done) => {
    const root = $('cut'), E = story.end;
    const cast = story.castIds.filter((id) => id !== 'You' && id !== 'Overcast').map((id) => { const c = story.cast(id); return `<li>${portrait(id)}<b>${esc(c.name)}</b><small>${esc(c.role)}</small></li>`; }).join('');
    root.innerHTML = `<div class="credits"><h1>${E.title}</h1><h3>${E.sub}</h3><ul>${cast}</ul><p>${stats.map(esc).join('<br>')}</p><p>${E.made}</p><p>${E.thanks}</p><h2>${E.next}</h2></div><button class="cut-skip">DONE</button>`;
    root.className = 'show dark';
    if (music) music.play('end');
    let raf = 0, last = performance.now();
    const loop = (now) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (music) music.update(dt, 0.2); };
    raf = requestAnimationFrame(loop);
    const end = () => { cancelAnimationFrame(raf); root.className = ''; root.innerHTML = ''; root.onpointerdown = null; done(); };
    root.onpointerdown = (e) => { if (e.target.classList.contains('cut-skip')) { e.preventDefault(); end(); } };
  });
}

// ------------------------------------------------------------------ cards with a face on them
export function talkCards(cards) {
  const box = el('div', 'talks');
  for (const [who, text] of cards) { const c = story.cast(who); box.appendChild(el('div', `talk ${who === 'Kase' ? 'foe' : ''}`, `${portrait(who, { talk: false })}<div><b>${esc(c.name.replace(/ \(.*/, ''))}</b><p>${esc(text)}</p></div>`)); }
  return box;
}
export { el, esc };
