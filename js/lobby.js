// Playing with friends: hosting, invites, joining, and what to do when the
// connection drops. The match itself is synced in netsync.js.

import { NetHost, NetClient, inviteUrl, shareInvite, smsHref, copyText } from './net.js';
import { HostSync } from './netsync.js';

const $ = (id) => document.getElementById(id);

export class Lobby {
  constructor(o) {
    Object.assign(this, o);             // { S, match, combat, me, weather, input, hud, callSign, syncModels, bootNet, pause, solo }
    this.host = null; this.client = null;
    const on = !!(this.match && !(this.S.mission && this.S.mission.solo));
    $('mp').classList.toggle('hidden', !on);
    if (!on) return;
    this.badge = document.createElement('div'); this.badge.id = 'netbadge'; $('hud').appendChild(this.badge);
    const name = $('mp-name'); name.value = this.input.settings.name || '';
    name.addEventListener('change', () => { this.input.settings.name = name.value.trim().slice(0, 14); this.input.saveSettings(); });
    for (const ev of ['keydown', 'keyup']) name.addEventListener(ev, (e) => e.stopPropagation());   // typing must not steer the trooper
    $('mp-host').addEventListener('click', () => this.startHosting());
    if (this.S.kind === 'story') document.querySelector('#mp-modes label:last-child').style.display = 'none';   // the story is co-op
    window.addEventListener('pagehide', () => { if (this.host) this.host.close(); if (this.client) this.client.close(); });
  }
  get online() { return !!(this.host || (this.match && this.match.isClient)); }
  say(t) { $('mp-status').textContent = t; }

  roster() {
    const box = $('mp-players');
    if (!this.match || !this.online) { box.innerHTML = ''; return; }
    box.innerHTML = this.combat.actors.filter((a) => a === this.me || a.remote || a.isPlayer || a.human).map((a) => `<li class="${a.team} ${a === this.me ? 'you' : ''}">${a === this.me ? `${this.callSign()} (you)` : a.name}</li>`).join('');
  }
  tick() {
    if (!this.badge) return;
    const on = !!(this.host || (this.match && this.match.isClient && this.match.ready));
    this.badge.classList.toggle('on', on);
    if (!on) return;
    const lag = !this.host && this.match.lagging;
    this.badge.textContent = this.host ? `HOSTING ${this.host.code} · ${this.host.clients.size} friend${this.host.clients.size === 1 ? '' : 's'}` : lag ? 'CONNECTION TROUBLE' : `SQUAD ${this.client ? this.client.code : ''}`;
    this.badge.classList.toggle('bad', lag);
  }

  async startHosting() {
    const { S, match, combat, weather } = this, M = S.mission, btn = $('mp-host');
    btn.disabled = true; this.say('Opening a game…');
    this.input.settings.name = $('mp-name').value.trim().slice(0, 14); this.input.saveSettings();
    const versus = S.kind !== 'story' && document.querySelector('input[name=mpmode]:checked').value === 'versus';
    try {
      const net = new NetHost({ onJoin: () => this.say('A friend is connecting…'), onMsg: (p, m) => this.host && this.host.onMsg(p, m), onLeave: (p) => this.host && this.host.leave(p), onError: (e) => this.say(`Network: ${e.type || e.message}`) });
      await net.start();
      this.host = new HostSync({ net, match, combat, mission: M, weather, hostName: this.callSign(), versus, customMap: S.custom, onRoster: () => { this.syncModels(); this.roster(); }, onToast: (t) => { this.hud.toast(t, 2); this.hud.feed(t); this.say(t); } });
      this.me.name = this.callSign();
      const url = S.custom ? inviteUrl(net.code, 'custom', weather.id, { map: 'host', role: M.role }) : inviteUrl(net.code, M.id, weather.id);
      $('mp-share').classList.remove('hidden'); $('mp-code').textContent = net.code; $('mp-sms').href = smsHref(url, net.code);
      $('mp-sharebtn').onclick = async () => { if ((await shareInvite(url, M.name, net.code)) === 'copied') this.say('Link copied. Paste it into a text.'); };
      $('mp-copy').onclick = async () => this.say((await copyText(url)) ? 'Link copied.' : url);
      $('mp-modes').style.display = 'none'; btn.style.display = 'none';
      this.say(`Hosting ${versus ? 'versus' : 'co-op'}. Send the link: friends drop in and take over bots. Keep this app open.`);
      this.roster();
      shareInvite(url, M.name, net.code).catch(() => {});       // the share sheet, right away: that is what the button promised
    } catch (e) { btn.disabled = false; this.say(e.message || 'Could not start multiplayer.'); }
  }

  // ---------------------------------------------------------------- guests
  status(kind, m) {
    const go = $('go');
    if (kind === 'joined') { this.say(`In the squad! ${m.versus ? 'Versus match.' : 'Co-op.'} Tap DROP IN.`); go.disabled = false; go.textContent = 'DROP IN'; this.roster(); if (this.onJoined) this.onJoined(m); } else if (kind === 'wrongMission') { const q = new URLSearchParams(location.search); q.set('m', m.m); q.set('w', m.w); location.search = q.toString(); } else if (kind === 'rejected') { this.say(m.why || 'The host turned the connection down.'); go.disabled = true; } else if (kind === 'hostLeft') this.gone();
  }
  gone() {
    this.hud.banner('HOST LEFT<br><small>the match is over</small>', 4, 'red'); this.say('The host left. You can play on alone.');
    setTimeout(() => { this.pause(); const go = $('go'); go.textContent = 'PLAY SOLO'; go.disabled = false; go.onclick = () => { location.search = this.solo; }; }, 2500);
  }
  async join(code, lo) {
    const go = $('go');
    $('mp-modes').style.display = 'none'; $('mp-host').style.display = 'none'; go.disabled = true; go.textContent = 'JOINING…'; $('menu-title').textContent = `Joining squad ${code}`; this.say('Connecting to your friend…');
    const cb = { onMsg: (m) => this.match.onMsg(m), onClose: () => this.gone(), onError: (e) => this.say(e.message) };
    try {
      if (this.bootNet) { this.client = this.bootNet; Object.assign(this.client.cb, cb); if (this.client.closed) throw new Error('Lost the connection to the host.'); } else { this.client = new NetClient(code, cb); await this.client.connect(); }
      this.say('Connected. Waiting for the host…'); this.match.name = this.callSign(); this.match.hello(lo);
    } catch (e) { this.say(`${e.message} You can still play it solo.`); go.disabled = false; go.textContent = 'PLAY SOLO'; go.onclick = () => { location.search = this.solo; }; }
  }
}
