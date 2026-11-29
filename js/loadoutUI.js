// Supply station menu: pick 3 weapons + 1 pack.

import { WEAPONS, WEAPON_ORDER, PACKS, PACK_ORDER } from './loadout.js';

export class LoadoutUI {
  constructor() {
    this.root = document.getElementById('loadout');
    this.wEl = document.getElementById('lo-weapons');
    this.pEl = document.getElementById('lo-packs');
    this.desc = document.getElementById('lo-desc');
    this.isOpen = false;
    document.getElementById('lo-equip').addEventListener('click', () => this.close(true));
    document.getElementById('lo-cancel').addEventListener('click', () => this.close(false));
  }

  open(lo, onClose) {
    this.lo = lo;
    this.onClose = onClose;
    this.weapons = lo.weapons.slice();
    this.pack = lo.pack;
    this.isOpen = true;
    this.render();
    this.root.classList.remove('hidden');
  }

  close(apply) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.add('hidden');
    if (apply) this.lo.set(this.weapons, this.pack);
    if (this.onClose) this.onClose(apply);
  }

  render() {
    this.wEl.innerHTML = '';
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      const b = document.createElement('button');
      const slot = this.weapons.indexOf(id);
      b.className = `chip ${slot >= 0 ? 'on' : ''}`;
      const tag = {
        disc: 'splash 7.5m · 15 ammo', grenade: 'bounces · 20 ammo', mortar: 'splash 15m · 8 ammo',
        chain: 'rapid fire · 240 ammo', bolt: 'chain arc · uses energy', grav: 'black hole · 6 ammo',
      }[id];
      b.innerHTML = `<b>${w.name}${id === 'bolt' || id === 'grav' ? ' <em>NEW</em>' : ''}</b><small>${tag}</small>${slot >= 0 ? `<i>${slot + 1}</i>` : ''}`;
      b.addEventListener('click', () => {
        const i = this.weapons.indexOf(id);
        if (i >= 0) { if (this.weapons.length > 1) this.weapons.splice(i, 1); }
        else { this.weapons.push(id); if (this.weapons.length > 3) this.weapons.shift(); }
        this.desc.textContent = weaponDesc(id);
        this.render();
      });
      this.wEl.appendChild(b);
    }
    this.pEl.innerHTML = '';
    for (const id of PACK_ORDER) {
      const p = PACKS[id];
      const b = document.createElement('button');
      b.className = `chip ${this.pack === id ? 'on' : ''}`;
      b.innerHTML = `<b>${p.name}</b>`;
      b.addEventListener('click', () => { this.pack = id; this.desc.textContent = p.desc; this.render(); });
      this.pEl.appendChild(b);
    }
    if (!this.desc.textContent) this.desc.textContent = this.pack ? PACKS[this.pack].desc : 'No pack equipped.';
  }
}

function weaponDesc(id) {
  return {
    disc: 'Spinfusor: fast disc, big knockback. Shoot your feet mid-jump for a disc jump. Direct hits on drones = MIDAIR.',
    grenade: 'Grenade Launcher: bouncing grenades on a short fuse. Lob them over walls and onto generators.',
    mortar: 'Mortar: slow, huge splash. Arcs a long way. Great for knocking out generators from range.',
    chain: 'Chaingun: hold to spray. No splash, but shreds drones.',
    bolt: 'Lightning Rifle: instant beam that arcs to 2 more enemies nearby. Costs 24 jet energy per shot. +50% damage while you are airborne.',
    grav: 'Gravity Cannon: fires a black hole that drags everyone within 18m into it (you too) and then bursts. Pull defenders off an objective or slingshot yourself.',
  }[id];
}
