// The panels round a match: the briefing before it, the pause menu during it,
// the cards between Last Light waves, and the results after it.

import { WEAPONS, CLASSES, PACKS } from './loadout.js';
import { DIFFS } from './difficulty.js';
import { MISSIONS } from './campaign.js';
import { MEDALS } from './flow.js';
import { MUTATORS, trialMedal } from './modes.js';
import { story } from './story/index.js';
import { talkCards, esc } from './storyUI.js';
import { fmtTime } from './game.js';
import { fmtClock } from './hud.js';
import { STAR_TEXT } from './hub.js';

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ briefing and pause
export function fillBriefing(S, lo) {
  const M = S.mission, T = S.kind === 'story' ? story.mission(M.id) : null;
  $('b-act').textContent = T ? `${story.acts[M.act]} · ${DIFFS[S.diff].name.toUpperCase()}` : { custom: 'YOUR MAP', ctf: 'WITH OR WITHOUT FRIENDS', light: 'SURVIVAL', trial: 'RIDGE TRIAL', contract: 'FREE COMPANY CONTRACT', flag: 'SANDBOX' }[S.kind] || '';
  $('menu-title').textContent = T ? `${M.id ? `${M.id}. ` : ''}${T.name}` : M ? M.name : 'Flag Run';
  $('b-place').textContent = M ? M.place || '' : 'The Highlands';
  let text = M ? M.brief || '' : 'Grab the red flag and bring it home as fast as you can. Knock out their generators to shut the turrets off.';
  if (S.kind === 'story' && M.resumed) text = `Carrying on from ${M.stages ? 'where you fell' : `sector ${S.from + 1}`}. ${text}`;
  $('brief').innerHTML = `${esc(text)}${M && M.muts && M.muts.length ? `<br>${M.muts.map((m) => `<b>${MUTATORS[m].name}:</b> ${esc(MUTATORS[m].desc)}`).join('<br>')}` : ''}${S.kind === 'trial' ? `<br><b>Gold ${M.trial.medals[0]} s · Silver ${M.trial.medals[1]} s · Bronze ${M.trial.medals[2]} s</b>` : ''}`;
  const C = $('b-cards'); C.innerHTML = '';
  if (T && !S.join) C.appendChild(talkCards(T.cards));
  fillKit(lo);
}
export function fillKit(lo) {
  $('b-kit').innerHTML = `<span><b>${CLASSES[lo.cls].name}</b> · ${lo.weapons.map((w) => WEAPONS[w].name).join(' · ')} · ${lo.pack ? PACKS[lo.pack].name : 'no pack'}</span><button id="b-gear">CHANGE GEAR</button>`;
}

// ------------------------------------------------------------------ Last Light: pick one of three
export function pickCard(cards, sound) {
  return new Promise((done) => {
    const root = $('pick');
    root.innerHTML = `<div><h2>PICK ONE</h2><div class="cards">${cards.map((c, i) => `<button data-i="${i}" class="${c.gun ? 'gun' : ''}"><small>${c.gun ? 'NEW WEAPON' : 'UPGRADE'}</small><b>${esc(c.name)}</b><p>${esc(c.desc)}</p></button>`).join('')}</div></div>`;
    root.className = '';
    const ready = performance.now() + 450;                     // so a thumb still on FIRE does not pick for you
    root.onclick = (e) => { const b = e.target.closest('button'); if (!b || performance.now() < ready) return; root.onclick = null; root.className = 'hidden'; sound.sfx('uiGood'); done(+b.dataset.i); };
  });
}

// ------------------------------------------------------------------ results
// Works out stars, pays salvage, saves, and shows it all. Returns nothing; `go` handles the buttons.
export function showResults({ S, won, match, me, flow, save, sound, music, go, after }) {
  const M = S.mission, mode = match.mode, el = $('results'), time = mode.time, secs = Math.round(time);
  let title = won ? 'VICTORY' : 'DEFEAT', sub = '', stars = null, extra = '', next = null, nextText = 'CONTINUE', pay = flow.pay, resume = 0;
  for (const id of Object.keys(flow.count)) save.d.medals[id] = (save.d.medals[id] || 0) + flow.count[id];
  save.addStats({ kills: me.kills, midairs: me.midairs, slams: flow.count.slam || 0, deaths: me.deaths, embers: match.c.emberCount || 0, top: flow.top, time });
  if (S.kind === 'story') {
    const T = story.mission(M.id), full = !M.resumed;
    if (won) {
      const two = M.star2 ? M.star2.test(mode, match) : mode.tickets >= mode.maxTickets / 2, bits = 1 | (two && full ? 2 : 0) | (S.diff === 'hard' && full ? 4 : 0), had = save.won(M.id);
      const r = save.finish(M.id, { stars: bits, kills: me.kills, time: secs });
      stars = { bits, fresh: r.fresh }; pay += r.salvage;
      const R = had ? [] : save.rewards(M.id);
      extra = (R.length ? `<div class="gives"><small>NEW GEAR</small>${R.map((q) => `<b>${q.name}</b>`).join('')}</div>` : '');
      title = T.name.toUpperCase(); sub = 'MISSION COMPLETE';
      const nx = MISSIONS.find((q) => q.id === M.id + 1);
      nextText = M.cutAfter ? 'CONTINUE' : nx ? 'NEXT MISSION' : 'MENU';
      next = () => after(M, nx);
    } else { title = 'FALL BACK'; sub = mode.why || 'OUT OF TICKETS'; resume = M.stages ? (mode.index > 0 && M.id !== 4 && M.id !== 8 && M.id !== 6 ? mode.index : 0) : mode.sector || 0; }
  } else if (S.kind === 'trial') {
    const t = mode.race.t, m = trialMedal(M.trial, t), b = save.best(`trial:${M.trial.id}`), rec = save.record(`trial:${M.trial.id}`, +t.toFixed(2), true, { medal: Math.max(m, b ? b.medal || 0 : 0), ghost: mode.race.rec });
    if (!rec && b && m > (b.medal || 0)) { b.medal = m; save.write(); }
    title = fmtTime(t); sub = `${['NO MEDAL', 'BRONZE', 'SILVER', 'GOLD'][m]}${rec ? ' · NEW BEST' : b ? ` · BEST ${fmtTime(b.value)}` : ''}`; pay += m * 8 + (rec ? 4 : 0);
    extra = `<div class="tm ${['', 'bronze', 'silver', 'gold'][m]}"></div>${mode.race.miss ? `<p>${mode.race.miss} ring${mode.race.miss > 1 ? 's' : ''} missed: +${mode.race.miss * 2} s</p>` : ''}`;
  } else if (S.kind === 'light') {
    const w = Math.max(0, mode.light.wave - 1), rec = save.record(`light:${M.map}`, w); title = `${w} WAVE${w === 1 ? '' : 'S'}`; sub = rec ? 'NEW BEST' : `BEST ${(save.best(`light:${M.map}`) || { value: w }).value}`; pay += w * 6;
  } else if (S.kind === 'ctf') { const s = mode.score || { blue: 0, red: 0 }; title = won ? 'YOU WIN' : s.blue === s.red ? 'DRAW' : 'THEY WIN'; sub = `${s[match.human.team]} : ${s[match.human.team === 'blue' ? 'red' : 'blue']}`; pay += won ? 30 : 10; } else if (S.kind === 'contract') {
    const C = M.contract, D = save.d.contracts, today = D[C.day] || {}; title = won ? 'PAID IN FULL' : 'NO PAY TODAY'; sub = C.name.toUpperCase();
    if (won && !today[C.i]) { pay += C.pay; save.d.contracts = { [C.day]: { ...today, [C.i]: true } }; } else if (won) sub += ' · ALREADY PAID TODAY';
  }
  pay = Math.round(pay); if (S.kind !== 'story' || !won) save.pay(pay); else save.pay(flow.pay);
  save.write();
  const med = Object.keys(flow.count).map((id) => `<span><i></i>${MEDALS[id].name}${flow.count[id] > 1 ? ` <small>x${flow.count[id]}</small>` : ''}</span>`).join('');
  el.innerHTML = `<div class="panel res"><small class="sub">${sub}</small><h1 class="${won ? 'win' : 'lose'}">${title}</h1><div class="scroll">
    ${stars ? `<ul class="bigstars">${[1, 2, 4].map((b, i) => `<li class="${stars.bits & b ? 'on' : ''} ${stars.fresh & b ? 'fresh' : ''}" style="--i:${i}"><i></i><small>${i === 1 && M.star2 ? M.star2.text : STAR_TEXT[i]}</small></li>`).join('')}</ul>` : ''}${extra}
    <div class="stats"><div><b>${me.kills}</b>knock-outs</div><div><b>${me.midairs}</b>midairs</div><div><b>${me.deaths}</b>falls</div><div><b>${Math.round(flow.top * 3.6)}</b>top km/h</div><div><b>${fmtClock(secs)}</b>time</div><div class="pay"><b>+${pay}</b>salvage</div></div>
    ${med ? `<div class="medrow">${med}</div>` : ''}<div id="res-after"></div></div>
    <div class="buttons">${next ? `<button id="res-next">${nextText}</button>` : ''}${resume ? `<button id="res-resume">CARRY ON FROM ${M.stages ? 'HERE' : `SECTOR ${resume + 1}`}</button>` : ''}<button id="res-retry" class="${next || resume ? 'ghost' : ''}">${won ? 'AGAIN' : 'TRY AGAIN'}</button>${S.kind === 'custom' ? '<button id="res-swap" class="ghost">SWAP SIDES</button><button id="res-edit" class="ghost">EDIT MAP</button>' : ''}<button id="res-menu" class="ghost">MENU</button></div></div>`;
  if (S.kind === 'story' && won) { const T = story.mission(M.id); if (T.after.length) $('res-after').appendChild(talkCards(T.after)); }
  el.classList.remove('hidden');
  sound.sfx(won ? 'win' : 'lose'); if (music) music.play(won ? 'calm' : 'menu');
  if (stars) [1, 2, 4].forEach((b, i) => { if (stars.bits & b) setTimeout(() => sound.sfx('star', i), 500 + i * 320); });
  const on = (id, f) => { const b = $(id); if (b) b.onclick = () => { sound.sfx('ui'); f(); }; };
  on('res-next', next); on('res-retry', () => location.reload()); on('res-menu', () => go.hub(''));
  on('res-resume', () => go.story(M.id, S.diff, resume));
  if (S.kind === 'custom') { on('res-swap', () => go.custom(S.custom.id, M.role === 'attack' ? 'defend' : 'attack')); on('res-edit', () => { location.href = `editor.html?id=${encodeURIComponent(S.custom.id)}`; }); }
}
