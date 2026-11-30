// Supply station menu: pick a class, 3 weapons and 1 mod.

import { WEAPONS, WEAPON_ORDER, PACKS, PACK_ORDER, CLASSES, CLASS_ORDER } from './loadout.js';

export class LoadoutUI {
  constructor() {
    this.root = document.getElementById('loadout');
    this.wEl = document.getElementById('lo-weapons');
    this.pEl = document.getElementById('lo-packs');
    this.cEl = document.getElementById('lo-classes');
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
    this.cls = lo.cls;
    this.desc.textContent = CLASSES[this.cls].desc;
    this.isOpen = true;
    this.render();
    this.root.classList.remove('hidden');
  }

  close(apply) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.add('hidden');
    if (apply) this.lo.set(this.weapons, this.pack, this.cls);
    if (this.onClose) this.onClose(apply);
  }

  render() {
    this.cEl.innerHTML = '';
    for (const id of CLASS_ORDER) {
      const k = CLASSES[id];
      const b = document.createElement('button');
      b.className = `chip ${this.cls === id ? 'on' : ''}`;
      b.innerHTML = `<b>${k.name}</b><small>${k.hp} hp · ${k.abilityName.toLowerCase()}</small>`;
      b.addEventListener('click', () => { this.cls = id; this.desc.textContent = k.desc; this.render(); });
      this.cEl.appendChild(b);
    }
    this.wEl.innerHTML = '';
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      const b = document.createElement('button');
      const slot = this.weapons.indexOf(id);
      b.className = `chip ${slot >= 0 ? 'on' : ''}`;
      const tag = {
        xbow: 'hold to draw · 20 ammo', glaive: 'spiral sweep · 16 ammo', thunder: 'lightning cloud · 8 ammo',
        shard: 'ricochets · 180 ammo', bolt: 'chain arc · uses energy', grav: 'black hole · 6 ammo',
      }[id];
      b.innerHTML = `<b>${w.name}</b><small>${tag}</small>${slot >= 0 ? `<i>${slot + 1}</i>` : ''}`;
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
      b.innerHTML = `<b>${p.name}</b><small>${p.active ? 'PACK button' : 'always on'}</small>`;
      b.addEventListener('click', () => {
        this.pack = this.pack === id ? null : id;
        this.desc.textContent = this.pack ? p.desc : 'No pack equipped.';
        this.render();
      });
      this.pEl.appendChild(b);
    }

  }
}

function weaponDesc(id) {
  return {
    xbow: 'Arc Crossbow: hold FIRE to draw, release to loose. A full draw is fast and hits hard. The wide crescent tip forgives near misses. Shoot your feet mid-jump for a bolt jump.',
    glaive: 'Spiral Glaive: throws a blade that corkscrews out and tightens onto the point you aimed at, cutting everyone along the way, then bursts.',
    thunder: 'Thunderhead: lobs a canister that blooms into a small storm cloud and calls down 7 lightning strikes around it. Great for clearing objectives and generators.',
    shard: 'Shard Repeater: hold to spray crystal shards. Each shard ricochets once, and bank shots do 25% more damage.',
    bolt: 'Lightning Rifle: instant beam that arcs to 2 more enemies nearby. Costs 24 jet energy per shot. +50% damage while you are airborne.',
    grav: 'Gravity Cannon: the black hole opens right where you aim (up to 160m), drags everyone within 18m into it (you too), then bursts. Pull defenders off an objective or slingshot yourself.',
  }[id];
}
