// The cast, drawn in code as little ink-and-flat-colour portraits (SVG text).
// Want painted art instead? Put a square picture in assets/story/ and name it in
// assets/story/list.json: { "portraits": { "Varga": "varga.png" } }.

const INK = '#141924';
const st = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const P = (d, fill, extra = st) => `<path d="${d}" fill="${fill}" ${extra}/>`;
const C = (x, y, r, fill, extra = st) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const E = (x, y, rx, ry, fill, extra = st) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const L = (d, w = 3, col = INK) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const eyes = (y, dx = 13, o = {}) => `<g class="eyes">${[-1, 1].map((s) => `${E(50 + s * dx, y, o.rx || 4.2, o.ry || 5.2, '#fff', `stroke="${INK}" stroke-width="2"`)}${C(50 + s * dx + (o.look || 0), y + 0.6, 2.5, o.iris || INK, '')}`).join('')}</g>`;
const brows = (y, tilt = 0, col = INK, w = 3.6, dx = 13) => [-1, 1].map((s) => L(`M${50 + s * (dx - 6)} ${y + tilt} L${50 + s * (dx + 6)} ${y - tilt}`, w, col)).join('');
const mouth = (y, w = 14, curve = 3, open = 5) => `<g class="mouth" style="transform-origin:50px ${y}px">${`<path d="M${50 - w / 2} ${y} Q50 ${y + curve * 2} ${50 + w / 2} ${y} Q50 ${y + curve * 2 + open} ${50 - w / 2} ${y}Z" fill="#5a1f24" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`}</g>`;
const nose = (y, skin) => L(`M50 ${y - 7} L47 ${y} L51 ${y + 1}`, 2.2, skin);
const face = (fill, w = 25, top = 30, chin = 78) => P(`M${50 - w} ${top + 14} Q${50 - w} ${top - 8} 50 ${top - 8} Q${50 + w} ${top - 8} ${50 + w} ${top + 14} L${50 + w - 3} ${chin - 17} Q${50 + w - 7} ${chin} 50 ${chin} Q${50 - w + 7} ${chin} ${50 - w + 3} ${chin - 17}Z`, fill);
const body = (fill, trim, extra = '') => `${P('M8 104 Q10 80 34 76 L50 84 L66 76 Q90 80 92 104Z', fill)}${P('M34 76 L50 90 L66 76 L62 71 L38 71Z', trim)}${extra}`;

const ART = {
  Varga: ['#30506f', () => body('#24476b', '#e9ecf2', `${P('M16 88 L28 82 L31 90 L19 96Z', '#f2c14e')}${P('M84 88 L72 82 L69 90 L81 96Z', '#f2c14e')}`)
    + P('M22 46 Q18 14 50 12 Q82 14 78 46 L74 62 L70 40 Q50 28 30 40 L26 62Z', '#3b3f49') + face('#c98f68', 23, 32, 77) + P('M27 44 Q28 22 50 21 Q72 22 73 44 Q64 30 52 31 Q36 30 27 44Z', '#3b3f49') + P('M52 21 Q66 24 70 38 Q62 30 52 30Z', '#aeb6c2') + eyes(50, 11, { ry: 4 }) + brows(42, -1.6, '#2b2e36') + nose(60, '#8a5a3c') + L('M66 52 L70 64', 2.4, '#8a4a3a') + mouth(68, 13, 1, 4)],
  Wren: ['#7a4a2a', () => body('#2f6fd6', '#f2c14e') + P('M20 50 Q14 16 50 10 Q86 16 80 50 L72 44 Q50 26 28 44Z', '#e2702c') + face('#f0c4a0', 23, 32, 76) + P('M24 46 L20 22 L34 30 L38 12 L50 26 L62 10 L66 30 L80 22 L76 46 Q66 32 50 33 Q34 32 24 46Z', '#e2702c')
    + P('M25 33 Q50 24 75 33 L74 42 Q50 34 26 42Z', '#2c323d') + E(39, 35, 9, 5.5, '#7fe6ff') + E(61, 35, 9, 5.5, '#7fe6ff') + eyes(53, 11, { iris: '#2f6b3a' }) + brows(46, 1.4, '#a34e1c') + [[34, 61], [38, 63], [62, 63], [66, 61]].map(([x, y]) => C(x, y, 1.1, '#c98058', '')).join('') + nose(61, '#c98f68') + mouth(68, 16, 4, 5)],
  Bram: ['#5a4630', () => body('#3a5a86', '#ff9a3c') + face('#7a4e34', 27, 32, 82) + P('M23 56 Q24 86 50 87 Q76 86 77 56 Q72 66 62 66 Q50 61 38 66 Q28 66 23 56Z', '#2a2320') + P('M20 40 Q18 12 50 10 Q82 12 80 40 Q50 30 20 40Z', '#c9502e') + P('M18 42 Q50 31 82 42 L82 33 Q50 22 18 33Z', '#e9ecf2') + C(50, 9, 6, '#e9ecf2') + eyes(51, 12, { ry: 4.4 }) + brows(44, 1.2, '#2a2320', 4.4) + nose(61, '#4c2e1e') + mouth(70, 14, 3, 4)],
  Moth: ['#3f6a4c', () => body('#4f8f5e', '#e9ecf2', L('M22 98 L34 84', 4, '#7ee07a')) + P('M18 54 Q8 24 34 14 Q50 4 68 14 Q92 24 82 54 Q78 66 74 66 L72 42 L28 42 L26 66 Q22 66 18 54Z', '#6b4a8a') + face('#e8c8a8', 22, 32, 75) + P('M25 44 Q30 24 48 26 L42 36 L56 26 L60 36 L70 28 Q76 34 75 44 Q50 36 25 44Z', '#6b4a8a') + L('M47 52 L53 52', 3) + [38, 62].map((x) => C(x, 52, 10.5, 'rgba(190,240,255,.55)')).join('') + eyes(52, 12, { rx: 3.4, ry: 4.6 }) + brows(39, -2.4, '#4a3263') + nose(63, '#b98f70') + mouth(69, 11, -1, 5)],
  Halley: ['#4a5566', () => body('#6b7381', '#d9d3c4') + face('#e2b896', 23, 32, 80) + P('M26 40 Q26 18 50 17 Q74 18 74 40 Q70 30 60 28 Q50 34 40 28 Q30 30 26 40Z', '#eef2f7') + P('M30 68 Q40 60 50 66 Q60 60 70 68 Q62 76 50 71 Q38 76 30 68Z', '#eef2f7') + L('M20 50 Q18 8 50 8 Q82 8 80 50', 5, '#2c323d') + P('M13 44 h12 v20 h-12Z', '#e5484d') + P('M75 44 h12 v20 h-12Z', '#e5484d') + eyes(51, 11, { ry: 3.6 }) + brows(43, 1.8, '#cfd6de', 4.4) + nose(62, '#b08060') + L('M30 57 L36 58 M64 58 L70 57', 1.6, '#b08060') + mouth(74, 10, 1, 4)],
  Tarn: ['#46506e', () => body('#3f567e', '#b8c4ff') + P('M16 70 Q10 18 50 12 Q90 18 84 70 L74 76 L72 42 Q50 26 28 42 L26 76Z', '#52648c') + face('#d8ae88', 22, 34, 77) + P('M28 44 Q34 30 50 31 Q66 30 72 44 Q62 36 54 40 Q44 34 28 44Z', '#231f22') + eyes(53, 11, { ry: 3.8, look: -0.8 }) + brows(46, -1.6, '#231f22') + nose(62, '#a87c5a') + mouth(69, 11, -1.4, 3)],
  Kase: ['#5a2428', () => body('#b03038', '#1d2029', `${P('M50 104 L50 88', 'none')}${P('M22 100 L30 90 L38 100 L34 100 L30 95 L26 100Z', '#f4f7fb', '')}`) + P('M20 82 L24 60 L36 74 L50 80 L64 74 L76 60 L80 82 L66 84 L50 92 L34 84Z', '#8a2229') + face('#cfae92', 21, 30, 79) + P('M28 40 Q26 16 50 15 Q74 16 72 40 L68 30 Q50 22 32 30Z', '#8d939e') + P('M29 40 L31 54 L34 38Z', '#8d939e') + P('M71 40 L69 54 L66 38Z', '#8d939e') + eyes(50, 10.5, { ry: 3.4, iris: '#5a6f8a' }) + brows(43, -2.2, '#5d626c', 4) + nose(62, '#94745a') + L('M35 57 Q38 60 42 58 M58 58 Q62 60 65 57', 1.8, '#94745a') + mouth(70, 13, -1.4, 3)],
  Sela: ['#5b4a7a', () => body('#e9ecf2', '#7a62b0') + C(50, 13, 11, '#2b2430') + P('M22 50 Q18 16 50 15 Q82 16 78 50 L73 40 Q50 24 27 40Z', '#2b2430') + face('#a8744f', 22, 32, 76) + P('M27 43 Q32 24 50 25 Q68 24 73 43 Q60 30 50 34 Q40 30 27 43Z', '#2b2430') + eyes(52, 11, { iris: '#3a2a5a' }) + brows(44, -1.8, '#2b2430') + nose(61, '#7a4e34') + mouth(68, 11, 0.6, 4) + L('M72 60 Q82 66 74 74', 2.4, '#7fe6ff') + C(73, 75, 2.6, '#7fe6ff')],
  You: ['#2a4f8a', () => body('#2f7bf6', '#e9ecf2') + P('M22 52 Q20 16 50 14 Q80 16 78 52 L74 72 Q62 82 50 82 Q38 82 26 72Z', '#2f7bf6') + P('M45 14 h10 v22 h-10Z', '#f2c14e') + P('M26 44 Q50 36 74 44 L72 62 Q50 70 28 62Z', '#0d1424') + L('M34 50 L58 47', 3, '#7fe6ff') + L('M34 56 L46 54', 2, '#7fe6ff') + P('M40 72 L60 72 L57 80 L43 80Z', '#e9ecf2')],
  Overcast: ['#16181f', () => P('M-4 34 Q10 18 24 30 Q34 12 52 26 Q66 10 80 28 Q94 20 106 36 L106 -6 L-4 -6Z', '#343a47') + [40, 54, 68, 82].map((y, i) => `<path class="hum" style="animation-delay:${i * 0.12}s" d="M4 ${y} Q15 ${y - 7} 26 ${y} T48 ${y} T70 ${y} T96 ${y}" fill="none" stroke="#ff3b30" stroke-width="${3.4 - i * 0.5}" opacity="${1 - i * 0.18}"/>`).join('')],
};

let over = {};
export function setPortraitArt(map) { over = map || {}; }
// Returns HTML for a square portrait. `talk`: the mouth moves.
export function portrait(id, { talk = false, cls = '' } = {}) {
  if (over[id]) return `<span class="pt ${talk ? 'talk' : ''} ${cls}"><img alt="" src="assets/story/${over[id]}"></span>`;
  const [bg, f] = ART[id] || ART.You;
  return `<span class="pt ${talk ? 'talk' : ''} ${cls}"><svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${bg}"/><circle cx="50" cy="46" r="42" fill="#fff" opacity="0.09"/>${f()}</svg></span>`;
}
