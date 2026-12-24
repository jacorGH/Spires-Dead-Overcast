// The menu: campaign, modes, armory, codex, settings. Everything is a button big
// enough for a thumb, and nothing needs more than two taps to reach.

import { WEAPONS, WEAPON_ORDER, MODS, CLASSES, CLASS_ORDER, PACKS, PACK_ORDER } from './loadout.js';
import { MISSIONS } from './campaign.js';
import { DIFFS, DIFF_ORDER } from './difficulty.js';
import { TRIALS, LIGHT_MAPS, contractsFor, MUTATORS, dayKey } from './modes.js';
import { MEDALS, MEDAL_ORDER } from './flow.js';
import { listMaps } from './mapdata.js';
import { story } from './story/index.js';
import { portrait } from './portraits.js';
import { playCut, playCredits, esc } from './storyUI.js';
import { MAP_NAMES } from './battlefield.js';
import { go } from './scenario.js';
import { fmtTime } from './game.js';

const $ = (id) => document.getElementById(id);
export const STAR_TEXT = ['Finish the mission', 'Finish with half your tickets left', 'Finish on Hard'];
export const starsHtml = (bits) => `<span class="stars">${[1, 2, 4].map((b) => `<i class="${bits & b ? 'on' : ''}"></i>`).join('')}</span>`;
const MEDAL = ['', 'bronze', 'silver', 'gold'];
const bar = (label, v, max = 5) => `<span class="stat"><em>${label}</em><u>${Array.from({ length: max }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</u></span>`;
const salv = (n) => `<b class="salv">${n}</b>`;

export class Hub {
  constructor({ save, input, sound, music, thumbs, onSettings }) {
    Object.assign(this, { save, input, sound, music, thumbs, onSettings });
    this.pics = new Map();
    this.root = $('hub'); this.tab = 'home'; this.sub = {}; this.diff = save.d.diff || 'normal';
    this.root.addEventListener('click', (e) => this.click(e));
    this.root.addEventListener('input', (e) => this.change(e)); this.root.addEventListener('change', (e) => this.change(e));
    for (const ev of ['keydown', 'keyup']) this.root.addEventListener(ev, (e) => { if (e.target.tagName === 'INPUT') e.stopPropagation(); });
  }
  open(tab = null) { this.root.classList.remove('hidden'); this.tab = tab || (location.hash || '').slice(1).split('/')[0] || 'home'; if (!this[`page_${this.tab}`]) this.tab = 'home'; this.render(); }
  close() { this.root.classList.add('hidden'); }

  render(keep = false) {
    const s = this.save, old = this.root.querySelector('.page'), y = keep && old ? old.scrollTop : 0;
    const nav = [['home', 'PLAY'], ['campaign', 'CAMPAIGN'], ['modes', 'MODES'], ['armory', 'ARMORY'], ['codex', 'CODEX'], ['settings', 'SETTINGS']];
    this.root.innerHTML = `<nav><div class="logo"><b>SPIRES</b><span>DEAD OVERCAST</span></div>${nav.map(([id, t]) => `<button class="${this.tab === id ? 'on' : ''}" data-tab="${id}">${t}</button>`).join('')}<div class="purse">${salv(s.d.salvage)}<small>salvage</small><b class="st">${s.totalStars}<i></i></b></div></nav><div class="page scroll ${this.tab}">${this[`page_${this.tab}`]()}</div>`;
    this.root.querySelector('.page').scrollTop = y;
    this.later();
  }
  // Pictures arrive a moment after the page, so opening a tab is instant.
  later() {
    clearTimeout(this.tm);
    const put = (im, u) => { if (u) { im.src = u; im.classList.add('in'); } this.pics.set(im.dataset.th, u); };
    const L = [...this.root.querySelectorAll('img[data-th]')].filter((im) => { if (!this.pics.has(im.dataset.th)) return true; put(im, this.pics.get(im.dataset.th)); return false; });
    L.sort((a, b) => b.classList.contains('shot') - a.classList.contains('shot'));      // the big one first
    const next = () => { const im = L.shift(); if (!im) return; const [k, id, a] = im.dataset.th.split(':'); put(im, k === 'w' ? this.thumbs.weapon(id) : k === 't' ? this.thumbs.trooper(id, a ? +a : undefined) : this.thumbs.unit(id)); this.tm = setTimeout(next, 0); };
    this.tm = setTimeout(next, 30);
  }

  // ---------------------------------------------------------------- pages
  page_home() {
    const s = this.save, next = MISSIONS.find((m) => m.id === Math.min(s.d.unlocked, 9) && !s.won(m.id)) || null, T = next ? story.mission(next.id) : null;
    const C = contractsFor(), done = (s.d.contracts || {})[dayKey()] || {};
    const hero = next ? `<button class="hero" data-act="story:${next.id}"><small>${story.acts[next.act]}</small><b>${s.isNew && next.id === 0 ? 'NEW GAME' : `${next.id ? `MISSION ${next.id}: ` : ''}${T.name.toUpperCase()}`}</b><p>${esc(T.goal)}</p><span>${s.isNew ? 'START' : 'CONTINUE'}</span></button>`
      : `<button class="hero" data-tab="campaign"><small>CAMPAIGN COMPLETE</small><b>THE LID IS OPEN</b><p>${s.totalStars} of 30 stars. The Overcast still remembers you: try Hard, or keep a lamp lit.</p><span>REPLAY</span></button>`;
    return `${hero}<h3>TODAY'S CONTRACTS <small>new ones every day</small></h3><div class="row3">${C.map((c) => this.contractCard(c, done)).join('')}</div>
      <h3>QUICK PLAY</h3><div class="row3"><button class="card" data-act="light:ridge"><b>Last Light</b><small>survive with one lamp</small></button><button class="card" data-act="trial:slope"><b>Ridge Trials</b><small>race the clock</small></button><button class="card" data-act="ctf"><b>Capture the Flag</b><small>4 on 4, with friends</small></button></div>`;
  }
  contractCard(c, done) {
    const d = done[c.i];
    return `<button class="card contract ${d ? 'done' : ''}" data-act="contract:${c.id}"><b>${c.name}</b><small>${MAP_NAMES[c.map]} · ${{ raid: c.role === 'attack' ? 'break a sector' : 'hold a sector', hold: 'hold the relays', convoy: 'stop the convoy', hunt: 'big game', courier: 'delivery', vigil: 'five waves' }[c.kind]}</small><em>${c.muts.map((m) => `<i title="${MUTATORS[m].desc}">${MUTATORS[m].name}</i>`).join('')}</em>${d ? '<u>PAID</u>' : `<u>${salv(c.pay)}</u>`}</button>`;
  }

  page_campaign() {
    const s = this.save, sel = this.sub.mission ?? null;
    if (sel !== null) {
      const m = MISSIONS.find((q) => q.id === sel), T = story.mission(sel), bits = s.stars(sel), cut = m.cutAfter && s.won(sel) ? m.cutAfter : null, R = s.rewards(sel);
      return `<button class="back" data-act="mission:">&#8249; ALL MISSIONS</button><div class="detail"><div><small>${story.acts[m.act]}</small><h2>${sel ? `${sel}. ` : ''}${T.name}</h2><p class="place">${T.place}</p><p>${esc(T.goal)}</p>
        <ul class="goals">${STAR_TEXT.map((t, i) => `<li class="${bits & (1 << i) ? 'on' : ''}">${i === 1 && m.star2 ? m.star2.text : t}</li>`).join('')}</ul>${R.length ? `<div class="gives"><small>GIVES YOU</small>${R.map((r) => `<b>${r.name}</b>`).join('')}</div>` : ''}</div>
        <div class="side">${this.diffChips()}<button class="big" data-act="story:${sel}">${s.won(sel) ? 'PLAY AGAIN' : 'PLAY'}</button>${m.cutBefore ? `<button class="ghost" data-act="cut:${m.cutBefore}">Watch the opening</button>` : ''}${cut ? `<button class="ghost" data-act="cut:${cut}">Watch the ending scene</button>` : ''}${sel === 0 && !s.won(0) ? '<button class="ghost" data-act="skip">Skip training</button>' : ''}</div></div>`;
    }
    return story.acts.map((a, i) => `<h3>${a}</h3><div class="missions">${MISSIONS.filter((m) => m.act === i).map((m) => { const T = story.mission(m.id), open = s.isOpen(m.id); return `<button class="mcard ${open ? '' : 'locked'} ${m.id === s.d.unlocked && !s.won(m.id) ? 'next' : ''}" ${open ? `data-act="mission:${m.id}"` : 'disabled'}><i>${m.id || '&#9733;'}</i><b>${T.name}</b><small>${T.place}</small>${open ? starsHtml(s.stars(m.id)) : '<em>locked</em>'}</button>`; }).join('')}</div>`).join('');
  }
  diffChips() { return `<div class="diff">${DIFF_ORDER.map((d) => `<button class="${this.diff === d ? 'on' : ''}" data-act="diff:${d}">${DIFFS[d].name}</button>`).join('')}</div><p class="dd">${DIFFS[this.diff].desc}</p>`; }

  page_modes() {
    const s = this.save, C = contractsFor(), done = (s.d.contracts || {})[dayKey()] || {}, maps = listMaps();
    return `${this.diffChips()}
      <h3>LAST LIGHT <small>one lamp, endless waves, a card after each</small></h3><div class="row3">${Object.keys(LIGHT_MAPS).map((id) => { const b = s.best(`light:${id}`); return `<button class="card" data-act="light:${id}"><b>${LIGHT_MAPS[id].name}</b><small>${b ? `best: wave ${b.value}` : 'not tried yet'}</small></button>`; }).join('')}</div>
      <h3>RIDGE TRIALS <small>every ring, as fast as you can</small></h3><div class="row3">${TRIALS.map((t) => { const b = s.best(`trial:${t.id}`); return `<button class="card trial" data-act="trial:${t.id}"><b>${t.name}</b><small>${b ? fmtTime(b.value) : `gold: ${t.medals[0]} s`}</small><s class="${b ? MEDAL[b.medal || 0] : ''}"></s></button>`; }).join('')}</div>
      <h3>CONTRACTS <small>three a day, same for everyone</small></h3><div class="row3">${C.map((c) => this.contractCard(c, done)).join('')}</div>
      <h3>MORE</h3><div class="row3"><button class="card" data-act="ctf"><b>Capture the Flag</b><small>4 on 4 in the Highlands · invite friends</small></button><button class="card" data-act="flag"><b>Flag Run</b><small>solo sandbox: grab it, get home</small></button><button class="card" data-act="editor"><b>Map Editor</b><small>build your own battlefields</small></button></div>
      <h3>YOUR MAPS</h3><div class="maps">${maps.length ? maps.map((m) => `<div class="cmap"><b>${esc(m.name)}</b><small>${m.sectors || 0} sector${m.sectors === 1 ? '' : 's'}</small><button class="att" ${m.sectors ? '' : 'disabled'} data-act="custom:${m.id}:attack">ATTACK</button><button class="def" ${m.sectors ? '' : 'disabled'} data-act="custom:${m.id}:defend">DEFEND</button><button data-act="edit:${m.id}">EDIT</button></div>`).join('') : '<p class="dim">None yet. The Map Editor makes them.</p>'}</div>
      <p class="dim">Playing with friends: open any mission, Capture the Flag or one of your maps, then tap INVITE FRIENDS on its start screen.</p>`;
  }

  page_armory() {
    const s = this.save, lo = this.lo(), tab = this.sub.arm || 'weapon', id = this.sub[tab] || (tab === 'weapon' ? lo.weapons[0] : tab === 'class' ? lo.cls : lo.pack || 'energy');
    const T = { weapon: [WEAPONS, WEAPON_ORDER], class: [CLASSES, CLASS_ORDER], pack: [PACKS, PACK_ORDER] }[tab], q = T[0][id], open = s.has(q);
    const list = T[1].map((k) => { const w = T[0][k], has = s.has(w), slot = tab === 'weapon' ? lo.weapons.indexOf(k) : -1, on = tab === 'weapon' ? slot >= 0 : tab === 'class' ? lo.cls === k : lo.pack === k; return `<button class="item ${id === k ? 'sel' : ''} ${has ? '' : 'locked'} ${on ? 'worn' : ''}" data-act="pick:${tab}:${k}">${tab === 'pack' ? `<i class="pk">${w.short.slice(0, 2)}</i>` : `<img alt="" data-th="${tab === 'weapon' ? 'w' : 't'}:${k}">`}<b>${w.name}</b>${slot >= 0 ? `<u>${slot + 1}</u>` : on ? '<u>&#10003;</u>' : ''}</button>`; }).join('');
    let more = '';
    if (tab === 'weapon') {
      const fit = s.d.fitted[id];
      more = `<div class="stats">${['Power', 'Range', 'Speed', 'Easy to use'].map((n, i) => bar(n, q.bars[i])).join('')}</div>${open ? `<h4>MODS <small>fit one</small></h4><div class="mods">${MODS[id].map((m) => { const own = s.ownsMod(id, m.id), on = own && fit === m.id; return `<button class="mod ${on ? 'on' : ''}" data-act="mod:${id}:${m.id}"><b>${m.name}</b><small>${m.desc}</small><u>${on ? 'FITTED' : own ? 'FIT' : salv(m.cost)}</u></button>`; }).join('')}</div>` : ''}`;
    } else if (tab === 'class') more = `<div class="stats">${bar('Health', Math.round(q.hp / 32))}${bar('Speed', Math.round(q.run * 3.6 - 0.6))}${bar('Jets', Math.round(q.jet * 3.6 - 0.6))}${bar('Tank', Math.round(q.energy / 28))}</div><p class="ab"><b>${q.abilityName}</b> on the ABILITY button.</p>`;
    else more = `<p class="ab">${q.active ? 'Uses the gold <b>PACK</b> button.' : 'Always on.'}</p>`;
    const worn = tab === 'weapon' ? lo.weapons.includes(id) : tab === 'class' ? lo.cls === id : lo.pack === id;
    return `<div class="tabs">${[['weapon', 'WEAPONS'], ['class', 'CLASSES'], ['pack', 'PACKS']].map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-act="arm:${k}">${t}</button>`).join('')}<span class="kit">${tab === 'weapon' ? `carrying ${lo.weapons.length} of 3` : tab === 'class' ? `wearing ${CLASSES[lo.cls].name}` : lo.pack ? `wearing ${PACKS[lo.pack].name}` : 'no pack on'}</span></div>
      <div class="arm"><div class="items scroll">${list}</div><div class="info">${tab === 'pack' ? '' : `<img alt="" class="shot" data-th="${tab === 'weapon' ? 'w' : 't'}:${id}">`}<h2>${q.name}</h2><p>${esc(q.desc)}</p>${q.lore ? `<p class="lore">${esc(q.lore)}</p>` : ''}${more}
      ${open ? `<button class="big" data-act="wear:${tab}:${id}">${worn ? (tab === 'weapon' ? 'TAKE OFF' : tab === 'pack' ? 'TAKE OFF' : 'WEARING IT') : tab === 'weapon' && lo.weapons.length >= 3 ? 'EQUIP (drops the first)' : 'EQUIP'}</button>` : `<p class="lockd">Finish <b>${q.unlock}. ${story.mission(q.unlock).name}</b> to get this.</p>`}</div></div>`;
  }

  page_codex() {
    const s = this.save, tab = this.sub.codex || 'people', S = s.d.stats;
    let body = '';
    if (tab === 'people') { const seen = Math.max(...Object.keys(s.d.results).map(Number), -1); const at = { Varga: -1, Wren: -1, Halley: -1, Bram: 0, Moth: 0, Tarn: 1, Kase: 1, Sela: 6, Overcast: -1, You: -1 }; body = `<div class="people">${story.castIds.filter((id) => s.d.openAll || seen >= at[id]).map((id) => { const c = story.cast(id); return `<div class="person">${portrait(id)}<div><b>${esc(c.name)}</b><small>${esc(c.role)}</small><p>${esc(c.bio)}</p></div></div>`; }).join('')}</div>`; }
    if (tab === 'field') { const pic = ['shrike', 'burr', 'lantern', 'harrow']; body = `<div class="people">${story.codexIds.map((id) => { const c = story.codex(id); return `<div class="person">${pic.includes(id) ? `<img alt="" class="shot" data-th="u:${id}">` : ''}<div><b>${esc(c.name)}</b><p>${esc(c.text)}</p></div></div>`; }).join('')}</div>`; }
    if (tab === 'logs') { const id = this.sub.log && s.d.logs.includes(this.sub.log) ? this.sub.log : null, L = id ? story.log(id) : null; body = `<p class="dim">Signal logs are glowing recorders hidden around the maps. ${s.d.logs.length} of ${story.logIds.length} found.</p>${L ? `<div class="note"><b>${esc(L.title)}</b><p>${esc(L.text)}</p><small>${esc(L.by)}</small></div>` : ''}<div class="logs">${story.logIds.map((k) => { const has = s.d.logs.includes(k), q = story.log(k); return `<button ${has ? `data-act="log:${k}"` : 'disabled'} class="${k === id ? 'on' : ''}">${has ? esc(q.title) : '. . .'}</button>`; }).join('')}</div>`; }
    if (tab === 'medals') body = `<div class="medals">${MEDAL_ORDER.map((k) => { const n = s.d.medals[k] || 0; return `<div class="${n ? 'on' : ''}"><i></i><b>${MEDALS[k].name}</b><small>${MEDALS[k].desc}</small><u>${n || ''}</u></div>`; }).join('')}</div>`;
    if (tab === 'records') { const F = (n) => Math.round(n).toLocaleString('en-US'); body = `<div class="recs">${[['Knock-outs', F(S.kills)], ['Midairs', F(S.midairs)], ['Body slams', F(S.slams)], ['Times knocked out', F(S.deaths)], ['Embers', F(S.embers)], ['Top speed', `${Math.round(S.top * 3.6)} km/h`], ['Time in the field', `${Math.floor(S.time / 3600)} h ${Math.floor((S.time % 3600) / 60)} min`], ['Stars', `${s.totalStars} / 30`]].map(([a, b]) => `<div><b>${b}</b><small>${a}</small></div>`).join('')}</div>${s.won(9) ? '<button class="ghost" data-act="credits">Watch the credits</button>' : ''}`; }
    return `<div class="tabs">${[['people', 'PEOPLE'], ['field', 'FIELD GUIDE'], ['logs', 'SIGNAL LOGS'], ['medals', 'MEDALS'], ['records', 'RECORDS']].map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-act="codex:${k}">${t}</button>`).join('')}</div>${body}`;
  }

  page_settings() {
    const S = this.input.settings, sl = (k, label, min, max, step, v) => `<label class="srow"><span>${label}</span><input type="range" data-set="${k}" min="${min}" max="${max}" step="${step}" value="${v}"><b>${(+v).toFixed(step < 0.1 ? 2 : 1)}</b></label>`, ck = (k, label, v, note = '') => `<label class="srow"><span>${label}${note ? `<small>${note}</small>` : ''}</span><input type="checkbox" data-set="${k}" ${v ? 'checked' : ''}></label>`;
    return `<h3>YOU</h3><label class="srow"><span>Call sign</span><input type="text" maxlength="14" data-set="name" value="${esc(S.name || '')}" placeholder="Runner" autocomplete="off" spellcheck="false"></label>
      <h3>CONTROLS</h3>${sl('sens', 'Look sensitivity', 0.3, 2.5, 0.05, S.sens)}${ck('invertY', 'Invert look up and down', S.invertY)}${ck('assist', 'Aim assist', S.assist !== false, 'slows your thumb over a target')}${ck('third', 'Start in third person', S.third)}
      <h3>SOUND AND PICTURE</h3>${sl('sfx', 'Sound', 0, 1, 0.1, S.sfx ?? 1)}${sl('music', 'Music', 0, 1, 0.1, S.music ?? 0.8)}${sl('shake', 'Screen shake', 0, 1, 0.1, S.shake ?? 1)}${ck('radio', 'Radio chatter', S.radio !== false, 'squad remarks between the story lines')}
      <label class="srow"><span>Picture quality<small>Auto lowers it only if the game slows down</small></span><select data-set="quality">${[['auto', 'Auto'], ['high', 'High'], ['mid', 'Medium'], ['low', 'Battery saver']].map(([k, t]) => `<option value="${k}" ${(S.quality || 'auto') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <h3>PROGRESS</h3>${ck('openAll', 'Unlock everything', this.save.d.openAll, 'all missions and gear, for sandbox fun. Stars still have to be earned')}<button class="ghost" data-act="wipe">${this.sub.wipe ? 'Tap again to erase all progress' : 'Erase progress'}</button>
      <h3>HOW TO PLAY</h3><div class="howto"><p><b>Ski</b> downhill, <b>jet</b> up the next slope, never stop. Skis have no brakes: turn them off to stop.</p><p><b>FIRE</b>, <b>JET</b> and <b>JUMP</b> also steer the view if you drag on them.</p><p><b>Red ring on the ground?</b> A strike lands there in two and a half seconds. Leave.</p><p><b>Orange sparks</b> are embers: warmth from broken machines. They heal you and fill your jets.</p><p><b>The gold bar</b> under your speed is Flow. Speed, clean landings and good hits fill it. Full, it becomes a <b>Sunrun</b>: ten seconds of hotter jets and 25% more damage.</p><p><b>Ski into people.</b> At speed you hit harder than most guns.</p><p><b>Toys:</b> gold rings shove you forward, blue columns of air lift you, striped plates throw you, and ski-lift cables can be ridden with skis on.</p><p class="dim">Keyboard: WASD, mouse, click to fire, right-click or Shift for jets, Space jump, Q skis, C weapon, F ability, G pack, I gear, V camera, R respawn. Controllers work too.</p></div>`;
  }

  // ---------------------------------------------------------------- doing things
  lo() { return this.loadout; }
  click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    this.sound.init(); this.sound.resume();
    const s = this.save;
    if (b.dataset.tab) { this.sound.sfx('ui'); this.tab = b.dataset.tab; this.sub.mission = null; this.sub.wipe = false; history.replaceState(null, '', `#${this.tab}`); this.render(); return; }
    const [act, a, x] = (b.dataset.act || '').split(':');
    if (!act) return;
    if (act !== 'mod' && act !== 'wear') this.sound.sfx('ui');
    switch (act) {
      case 'story': this.leave(() => go.story(+a, this.diff)); break;
      case 'light': this.leave(() => go.light(a, this.diff)); break;
      case 'trial': this.leave(() => go.trial(a)); break;
      case 'ctf': this.leave(() => go.ctf(this.diff)); break;
      case 'contract': this.leave(() => go.contract(`${a}:${x}`, this.diff)); break;
      case 'custom': this.leave(() => go.custom(a, x)); break;
      case 'flag': this.leave(() => go.flag()); break;
      case 'editor': location.href = 'editor.html'; break;
      case 'edit': location.href = `editor.html?id=${encodeURIComponent(a)}`; break;
      case 'mission': this.sub.mission = a === '' ? null : +a; this.render(); break;
      case 'diff': this.diff = a; s.d.diff = a; s.write(); this.render(true); break;
      case 'cut': playCut(a, { sound: this.sound, music: this.music }).then(() => this.music.play('menu')); break;
      case 'credits': playCredits({ music: this.music }).then(() => this.music.play('menu')); break;
      case 'skip': s.d.unlocked = Math.max(1, s.d.unlocked); s.write(); this.sub.mission = 1; this.render(); break;
      case 'arm': this.sub.arm = a; this.render(); break;
      case 'pick': this.sub[a] = x; { const it = this.root.querySelector('.items'), t = it ? it.scrollTop : 0; this.render(true); const n = this.root.querySelector('.items'); if (n) n.scrollTop = t; } break;
      case 'wear': this.wear(a, x); break;
      case 'mod': {
        if (s.ownsMod(a, x)) { s.fitMod(a, s.d.fitted[a] === x ? null : x); this.sound.sfx('swap'); } else if (s.buyMod(a, x)) this.sound.sfx('uiGood'); else { this.sound.sfx('uiBad'); b.classList.add('no'); setTimeout(() => b.classList.remove('no'), 400); return; }
        const lo = this.lo(); lo.mods = s.mods; lo.save(); this.render(true); break;
      }
      case 'codex': this.sub.codex = a; this.render(); break;
      case 'log': this.sub.log = a; this.render(); break;
      case 'wipe': if (this.sub.wipe) { s.wipe(); location.href = location.pathname; } else { this.sub.wipe = true; this.render(true); } break;
      default: break;
    }
  }
  leave(fn) { this.root.classList.add('leaving'); setTimeout(fn, 160); }
  wear(kind, id) {
    const lo = this.lo();
    let w = lo.weapons.slice(), pack = lo.pack, cls = lo.cls;
    if (kind === 'weapon') { const i = w.indexOf(id); if (i >= 0) { if (w.length > 1) w.splice(i, 1); } else { w.push(id); if (w.length > 3) w = w.slice(1); } } else if (kind === 'class') cls = id; else pack = pack === id ? null : id;
    lo.set(w, pack, cls, this.save.mods); this.sound.sfx('swap'); this.render(true);
  }
  change(e) {
    const k = e.target.dataset && e.target.dataset.set; if (!k) return;
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value;
    if (k === 'openAll') { this.save.d.openAll = v; this.save.write(); this.render(true); return; }
    this.input.settings[k] = v; this.input.saveSettings();
    if (e.target.type === 'range') e.target.nextElementSibling.textContent = (+v).toFixed(+e.target.step < 0.1 ? 2 : 1);
    if (this.onSettings) this.onSettings(k, v);
  }
}
