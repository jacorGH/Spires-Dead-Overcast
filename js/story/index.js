// Story text for whichever language is picked. Add a language: copy en.js,
// translate the text (keep every id), and add it to LANGS.
import en from './en.js';

export const LANGS = { en };
let L = en;
let you = 'Runner';

export function setLang(id) { L = LANGS[id] || en; }
export function setCallSign(name) { you = (name || '').trim().slice(0, 14) || 'Runner'; }
export const fill = (s) => String(s || '').replaceAll('{you}', you);

export const story = {
  get lang() { return L.lang; },
  get acts() { return L.acts; },
  get end() { return L.end; },
  cast(id) { const c = L.cast[id] || en.cast[id] || { name: id, role: '', bio: '' }; return { ...c, name: fill(c.name) }; },
  castIds: Object.keys(en.cast),
  // A radio line: { who, text } or null.
  line(id) { const q = L.lines[id] || en.lines[id]; return q ? { id, who: q[0], text: fill(q[1]) } : null; },
  bark(kind) { const B = L.barks[kind] || en.barks[kind]; if (!B) return null; const i = Math.floor(Math.random() * B.length), q = B[i]; return { id: `bark-${kind}-${i}`, who: q[0], text: fill(q[1]) }; },
  mission(id) { const m = L.missions[id] || en.missions[id]; return m ? { ...m, cards: m.cards.map(([w, t]) => [w, fill(t)]), after: m.after.map(([w, t]) => [w, fill(t)]) } : null; },
  cut(id) { return (L.cuts[id] || en.cuts[id] || []).map(fill); },
  log(id) { const q = L.logs[id] || en.logs[id]; return q ? { id, title: q[0], text: fill(q[1]), by: q[2] } : null; },
  logIds: Object.keys(en.logs),
  codex(id) { const q = L.codex[id] || en.codex[id]; return q ? { id, name: q[0], text: q[1] } : null; },
  codexIds: Object.keys(en.codex),
};

// Voices are optional: put assets/voice/<id>.mp3 in place and add the id to
// assets/voice/list.json. The ids and lines are in assets/voice/script.json.
