// Which ground a match is fought on, and how it should look. One place for the
// game, the co-op guests and the tests to build the same battlefield.

import { Terrain } from './terrain.js';
import { buildWorld } from './world.js';
import { rushHeight, buildRushWorld } from './rushmap.js';
import { MAPS, THEMES } from './maps.js';
import { mapTerrain, buildCustomWorld } from './mapdata.js';

// Every map a mode can ask for by name.
export const MAP_NAMES = { spine: 'Spine Valley', highland: 'The Highlands', ...Object.fromEntries(Object.values(MAPS).map((m) => [m.id, m.name])) };

export function battlefield({ map = 'highland', custom = null, att = 'blue' }) {
  const def = att === 'blue' ? 'red' : 'blue';
  if (custom) {
    const terrain = mapTerrain(custom), world = buildCustomWorld(terrain, custom, att, def);
    const a = world.sectors[0].att, d = world.sectors[world.sectors.length - 1].def, dx = d.x - a.x, dz = d.z - a.z, L = Math.hypot(dx, dz) || 1;
    return { terrain, world, look: { snowLine: custom.snowLine || 120, theme: null, spire: { x: d.x + (dx / L) * 650, z: d.z + (dz / L) * 650 } } };
  }
  if (map === 'highland') {
    const terrain = new Terrain(), world = buildWorld(terrain), B = world.bases;
    const at = (b, yaw) => ({ x: b.x, y: b.h, z: b.z, yaw });
    Object.assign(world, { attTeam: 'blue', defTeam: 'red', sectors: [{ att: at(B.blue, 0), def: at(B.red, Math.PI) }] });
    return { terrain, world, look: { snowLine: 58, theme: null, spire: null } };
  }
  if (map === 'spine') { const terrain = new Terrain(rushHeight); return { terrain, world: buildRushWorld(terrain, att, def), look: { snowLine: 120, theme: null, spire: { x: 40, z: -1250 } } }; }
  const M = MAPS[map];
  if (!M) throw new Error(`No map called ${map}`);
  const terrain = new Terrain(M.height), world = M.build(terrain, att, def);
  return { terrain, world, look: { snowLine: M.snowLine, theme: THEMES[M.theme] || null, themeId: M.theme, tint: M.tint || null, cloudY: M.cloudY, cloudHole: M.cloudHole, spire: world.spire || null } };
}
