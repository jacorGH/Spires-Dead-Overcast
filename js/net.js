// Multiplayer transport: PeerJS (WebRTC data channels), host-authoritative.
// The host's phone runs the real match (combat, bots, Rush rules). Friends join
// with a link sent by text message; their phones run their own movement and send
// it up, and the host sends the world back down 20 times a second.
//
// For the App Store / Play Store build this same code runs inside Capacitor. The
// invite link becomes a universal link / app link that opens the app straight
// into the lobby, and we point PeerJS at our own PeerServer + TURN relay
// (see NET_CONFIG) instead of the free public broker.

export const NET_VERSION = 'v1.0';

// Whatever another phone sends is only ever text and numbers: anything that could
// turn into markup on this page is taken out before the game sees it.
export function scrub(v, depth = 0) {
  if (typeof v === 'string') return /[<>"]/.test(v) ? v.replace(/[<>"]/g, '') : v;
  if (!v || typeof v !== 'object' || ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return v;
  if (depth > 12) return null;
  for (const k in v) { const q = v[k]; if (typeof q === 'string' || (q && typeof q === 'object')) v[k] = scrub(q, depth + 1); }
  return v;
}
const PEER_LOCAL = 'js/vendor/peerjs/peerjs.min.js';   // bundled copy (offline / store builds)
const PEER_CDN = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const ID_PREFIX = 'spires-dead-overcast-';
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
export const MAX_TROOPERS = 12;

// Swap host/port/path here for our own PeerServer in production builds.
export const NET_CONFIG = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      // { urls: 'turn:turn.example.com:3478', username: '...', credential: '...' },
    ],
  },
};

let peerLib = null;
export function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (peerLib) return peerLib;
  const tryLoad = (src) => new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => (window.Peer ? resolve(window.Peer) : reject(new Error('PeerJS failed to load')));
    s.onerror = () => { s.remove(); reject(new Error('missing')); };
    document.head.appendChild(s);
  });
  // The bundled copy first, then the CDN.
  peerLib = tryLoad(PEER_LOCAL)
    .catch(() => tryLoad(PEER_CDN))
    .catch(() => { peerLib = null; throw new Error('Could not load the multiplayer library. Check your connection.'); });
  return peerLib;
}

export function makeCode() {
  let c = '';
  for (let i = 0; i < 5; i++) c += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return c;
}
export function cleanCode(c) {
  return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

// The link a friend taps. It carries the mission and weather so their phone
// builds the same battlefield before it even connects.
export function inviteUrl(code, missionId, weatherId, extra = {}) {
  const q = new URLSearchParams({ mode: 'rush', m: String(missionId), w: weatherId, ...extra, join: code });
  return `${location.origin}${location.pathname}?${q}`;
}

// Share sheet (iMessage, WhatsApp, ...) when the phone has one; otherwise copy.
export async function shareInvite(url, missionName, code) {
  const text = `Squad up in Spires: Dead Overcast. Mission: ${missionName}. Tap to join (code ${code}).`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Spires: Dead Overcast', text, url }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  if (await copyText(url)) return 'copied';
  return 'failed';
}
export function smsHref(url, code) {
  const body = encodeURIComponent(`Squad up in Spires: Dead Overcast (code ${code}): ${url}`);
  // iOS wants "sms:&body=", Android "sms:?body=". "sms:?&body=" works on both.
  return `sms:?&body=${body}`;
}
export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* fall through */ }
  try {
    const el = document.createElement('textarea');
    el.value = t; document.body.appendChild(el); el.select();
    const ok = document.execCommand('copy'); el.remove(); return ok;
  } catch { return false; }
}

// ------------------------------------------------------------------ host
export class NetHost {
  constructor({ onJoin, onLeave, onMsg, onError }) {
    this.cb = { onJoin, onLeave, onMsg, onError };
    this.conns = new Map(); // peerId -> DataConnection
    this.code = null;
    this.peer = null;
  }

  async start(tries = 3) {
    const Peer = await loadPeerJS();
    for (let i = 0; i < tries; i++) {
      const code = makeCode();
      try {
        await this.open(Peer, code);
        this.code = code;
        return code;
      } catch (e) {
        if (!(e && e.type === 'unavailable-id')) throw e;
      }
    }
    throw new Error('Could not get a game code. Try again.');
  }

  open(Peer, code) {
    return new Promise((resolve, reject) => {
      const peer = new Peer(ID_PREFIX + code, NET_CONFIG);
      let opened = false;
      peer.on('open', () => { opened = true; this.peer = peer; resolve(); });
      peer.on('error', (e) => {
        if (!opened) { peer.destroy(); reject(e); return; }
        if (this.cb.onError) this.cb.onError(e);
      });
      peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
      peer.on('connection', (conn) => {
        conn.on('open', () => {
          if (this.conns.size >= MAX_TROOPERS - 1) { conn.send({ k: 'full' }); setTimeout(() => conn.close(), 300); return; }
          this.conns.set(conn.peer, conn);
          if (this.cb.onJoin) this.cb.onJoin(conn.peer);
        });
        conn.on('data', (m) => { if (this.conns.has(conn.peer) && this.cb.onMsg) this.cb.onMsg(conn.peer, scrub(m)); });
        const gone = () => {
          if (!this.conns.has(conn.peer)) return;
          this.conns.delete(conn.peer);
          if (this.cb.onLeave) this.cb.onLeave(conn.peer);
        };
        conn.on('close', gone);
        conn.on('error', gone);
      });
    });
  }

  send(peerId, m) {
    const c = this.conns.get(peerId);
    if (c && c.open) { try { c.send(m); } catch { /* channel closing */ } }
  }
  broadcast(m) { for (const id of this.conns.keys()) this.send(id, m); }
  kick(peerId) { const c = this.conns.get(peerId); if (c) c.close(); }
  close() {
    this.broadcast({ k: 'bye' });
    setTimeout(() => { if (this.peer) this.peer.destroy(); }, 200);
  }
}

// ------------------------------------------------------------------ client
export class NetClient {
  constructor(code, { onMsg, onClose, onError }) {
    this.code = cleanCode(code);
    this.cb = { onMsg, onClose, onError };
    this.conn = null;
    this.peer = null;
    this.closed = false;
  }

  async connect(timeoutMs = 15000) {
    const Peer = await loadPeerJS();
    return new Promise((resolve, reject) => {
      const peer = new Peer(NET_CONFIG);
      this.peer = peer;
      const timer = setTimeout(() => reject(new Error('Could not reach the host. Ask them to send a new link.')), timeoutMs);
      peer.on('error', (e) => {
        clearTimeout(timer);
        const msg = e && e.type === 'peer-unavailable' ? 'That game is not running any more.' : `Connection error (${e && e.type ? e.type : 'unknown'})`;
        if (!this.conn || !this.conn.open) reject(new Error(msg));
        else if (this.cb.onError) this.cb.onError(new Error(msg));
      });
      peer.on('open', () => {
        const conn = peer.connect(ID_PREFIX + this.code, { reliable: true, serialization: 'json' });
        this.conn = conn;
        conn.on('open', () => { clearTimeout(timer); resolve(); });
        conn.on('data', (m) => { if (this.cb.onMsg) this.cb.onMsg(scrub(m)); });
        conn.on('close', () => this.lost());
        conn.on('error', () => this.lost());
      });
    });
  }

  lost() {
    if (this.closed) return;
    this.closed = true;
    if (this.cb.onClose) this.cb.onClose();
  }
  send(m) { if (this.conn && this.conn.open) { try { this.conn.send(m); } catch { /* closing */ } } }
  close() { this.closed = true; if (this.peer) this.peer.destroy(); }
}
