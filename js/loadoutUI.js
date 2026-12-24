// Changing gear on a supply station: class, up to three weapons, one pack.
// Tapping a thing equips it and tells you what it does. Mods are fitted in the
// Armory on the main menu and come along by themselves.

import { WEAPONS, WEAPON_ORDER, PACKS, PACK_ORDER, CLASSES, CLASS_ORDER, MODS } from './loadout.js';
import { esc } from './storyUI.js';

export class LoadoutUI {
  // allow(kind, id) says whether this player has something yet. thumbs draws the pictures.
  constructor({ allow = () => true, thumbs = null } = {}) {
    this.root = document.getElementById('loadout'); this.allow = allow; this.thumbs = thumbs; this.isOpen = false;
    this.root.addEventListener('click', (e) => this.click(e));
  }
  open(lo, onClose) {
    Object.assign(this, { lo, onClose, weapons: lo.weapons.slice(), pack: lo.pack, cls: lo.cls, isOpen: true, sel: ['weapon', lo.weapons[lo.cur]] });
    this.render(); this.root.classList.remove('hidden');
  }
  close(apply) {
    if (!this.isOpen) return;
    this.isOpen = false; this.root.classList.add('hidden');
    if (apply) this.lo.set(this.weapons, this.pack, this.cls);
    if (this.onClose) this.onClose(apply);
  }
  render() {
    const [k, id] = this.sel, q = { weapon: WEAPONS, class: CLASSES, pack: PACKS }[k][id], old = this.root.querySelector('.scroll'), y = old ? old.scrollTop : 0;
    const chip = (kind, i, name, small, on, n) => `<button class="chip ${on ? 'on' : ''} ${k === kind && id === i ? 'sel' : ''}" data-k="${kind}" data-id="${i}"><b>${name}</b><small>${small}</small>${n ? `<i>${n}</i>` : ''}</button>`;
    const W = WEAPON_ORDER.filter((w) => this.allow('weapon', w)), C = CLASS_ORDER.filter((c) => this.allow('class', c)), P = PACK_ORDER.filter((p) => this.allow('pack', p));
    const mod = k === 'weapon' && this.lo.mods[id] ? (MODS[id] || []).find((m) => m.id === this.lo.mods[id]) : null;
    this.root.innerHTML = `<div class="panel gear"><div class="scroll"><div class="sub">WEAPONS <small>up to 3. The number is the slot</small></div><div class="chips">${W.map((w) => { const s = this.weapons.indexOf(w); return chip('weapon', w, WEAPONS[w].name, WEAPONS[w].tag, s >= 0, s >= 0 ? s + 1 : 0); }).join('')}</div>
      <div class="sub">CLASS</div><div class="chips">${C.map((c) => chip('class', c, CLASSES[c].name, `${CLASSES[c].hp} hp · ${CLASSES[c].abilityName.toLowerCase()}`, this.cls === c)).join('')}</div>
      <div class="sub">PACK</div><div class="chips">${P.map((p) => chip('pack', p, PACKS[p].name, PACKS[p].active ? 'PACK button' : 'always on', this.pack === p)).join('')}</div></div>
      <div class="gfoot"><p><b>${q.name}${mod ? ` + ${mod.name}` : ''}</b> ${esc(q.desc)}</p><div class="buttons"><button data-go="1">EQUIP</button><button class="ghost" data-go="0">Cancel</button></div></div></div>`;
    this.root.querySelector('.scroll').scrollTop = y;
  }
  click(e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.go) { this.close(b.dataset.go === '1'); return; }
    const { k, id } = b.dataset;
    if (k === 'weapon') { const i = this.weapons.indexOf(id); if (i >= 0) { if (this.weapons.length > 1) this.weapons.splice(i, 1); } else { this.weapons.push(id); if (this.weapons.length > 3) this.weapons.shift(); } } else if (k === 'class') this.cls = id; else this.pack = this.pack === id ? null : id;
    this.sel = [k, id]; this.render();
  }
}
