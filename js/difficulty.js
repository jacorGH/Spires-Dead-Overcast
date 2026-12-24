// Easy / Normal / Hard. Used by missions (counts, health, timing) and by the
// match itself (how sharp bots are, how much you can take).
export const DIFFS = {
  easy: { id: 'easy', name: 'Easy', desc: 'Fewer, slower enemies. You take less damage and carry more tickets.' },
  normal: { id: 'normal', name: 'Normal', desc: 'The way it is meant to feel.' },
  hard: { id: 'hard', name: 'Hard', desc: 'Sharper Wardens, more of them, fewer tickets. Worth the third star.' },
};
export const DIFF_ORDER = ['easy', 'normal', 'hard'];
// n: how many · hp: machines' health · skill: machines' skill · foe: Wardens' skill
// tickets · hurt: damage you take · strike: time between strikes · chase: speed of what is behind you
// slow: how much longer their charges take to plant and to burn · siege: what a Harrow does to a relay
export const COUNTS = {
  easy: { n: 0.75, hp: 0.75, skill: 0.75, foe: 0.75, tickets: 1.5, hurt: 0.5, strike: 1.35, chase: 0.86, slow: 1.3, siege: 0.5 },
  normal: { n: 1, hp: 1, skill: 1, foe: 1, tickets: 1, hurt: 0.8, strike: 1, chase: 1, slow: 1, siege: 1 },
  hard: { n: 1.2, hp: 1.2, skill: 1.18, foe: 1.18, tickets: 0.85, hurt: 0.95, strike: 0.8, chase: 1.08, slow: 1, siege: 1 },
};
export function withDifficulty(m, diff) {
  const k = COUNTS[diff] || COUNTS.normal;
  return {
    ...m, diff,
    enemySkill: Math.min(1.1, (m.enemySkill || 0.6) * k.foe), tickets: Math.max(3, Math.round((m.tickets || 10) * (m.role === 'defend' && !m.stages ? 1 / Math.sqrt(k.tickets) : k.tickets))),
    ...(m.role === 'defend' && k.slow !== 1 ? { armTime: (m.armTime || 2.5) * k.slow, fuse: (m.fuse || 18) * k.slow } : null),
    enemies: m.enemies ? Math.max(1, Math.round(m.enemies * (0.5 + k.n * 0.5))) : 0,
  };
}
