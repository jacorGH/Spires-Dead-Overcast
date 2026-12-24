// What are we playing? Reads the address bar and answers with one object that
// main.js builds the match from.
//
//   ./                        the menu, over a slow flight around the Highlands
//   ?mode=story&m=4&d=hard    campaign mission 4 on Hard   (&s=1: carry on from sector/stage 2)
//   ?mode=light&map=ridge     Last Light
//   ?mode=trial&t=glass       a Ridge Trial
//   ?mode=ctf                 Capture the Flag
//   ?mode=contract&c=DAY:0    a Free Company contract
//   ?mode=rush&map=ID&role=   a map from the editor
//   ?mode=flag                the Flag Run sandbox
//   &join=CODE                a friend's invite · &w=snow  force the weather

import { missionById } from './campaign.js';
import { withDifficulty, DIFFS } from './difficulty.js';
import { lastLight, trial, captureFlag, contractsFor, contract, LIGHT_MAPS } from './modes.js';
import { customMission } from './mapdata.js';
import { story } from './story/index.js';

export function readScenario(params, save, custom = null, join = '') {
  const mode = params.get('mode'), diff = DIFFS[params.get('d')] ? params.get('d') : save.d.diff || 'normal', from = Math.max(0, +(params.get('s') || 0) || 0);
  const S = { kind: 'hub', diff, join, custom, mission: null, map: 'highland', from };
  if (custom) { S.kind = 'custom'; S.mission = withDifficulty(customMission(custom, params.get('role') === 'defend' ? 'defend' : 'attack'), diff); S.map = null; return S; }
  const m = params.get('m');
  if (mode === 'ctf' || (mode === 'rush' && m === 'ctf')) { S.kind = 'ctf'; S.mission = withDifficulty(captureFlag(), diff); } else if (mode === 'light') { S.kind = 'light'; const id = LIGHT_MAPS[params.get('map')] ? params.get('map') : 'ridge'; S.mission = withDifficulty(lastLight(id), diff); } else if (mode === 'trial') { S.kind = 'trial'; S.mission = trial(params.get('t')); } else if (mode === 'contract') {
    const [day, i] = String(params.get('c') || '').split(':'), C = contractsFor(/^\d{4}-\d\d-\d\d$/.test(day) ? day : undefined)[+i || 0];
    S.kind = 'contract'; S.mission = withDifficulty(contract(C), diff);
  } else if (mode === 'story' || mode === 'rush') {
    const M = missionById(+(m ?? 1)) || missionById(1), T = story.mission(M.id);
    S.kind = 'story'; S.mission = { ...withDifficulty(M, diff), name: T.name, place: T.place, brief: T.goal, startSector: M.stages ? undefined : from, startStage: M.stages ? from : 0, resumed: from > 0 };
  } else if (mode === 'flag' || mode === 'ctf0') S.kind = 'flag';
  if (S.mission && S.mission.map) S.map = S.mission.map;
  return S;
}

// The address for a scenario, for buttons.
export const go = {
  hub: (tab = '') => { location.href = location.pathname + (tab ? `#${tab}` : ''); if (location.search === '' && tab !== null) location.reload(); },
  story: (id, d, s = 0) => { location.search = `?mode=story&m=${id}&d=${d}${s ? `&s=${s}` : ''}`; },
  light: (map, d) => { location.search = `?mode=light&map=${map}&d=${d}`; },
  trial: (t) => { location.search = `?mode=trial&t=${t}`; },
  ctf: (d) => { location.search = `?mode=ctf&d=${d}`; },
  contract: (id, d) => { location.search = `?mode=contract&c=${id}&d=${d}`; },
  custom: (id, role) => { location.search = `?mode=rush&map=${encodeURIComponent(id)}&role=${role}`; },
  flag: () => { location.search = '?mode=flag'; },
};
