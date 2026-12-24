// Weather presets. Pure data (no Three.js) so the sim and tests can read it.
// Each preset sets the look (sky, fog, lights, clouds, precipitation) and a few
// gameplay knobs: how far bots and turrets can see, wind on airborne troopers,
// and whether the Dead Overcast is calling strikes down.

export const WEATHER = {
  clear: {
    id: 'clear', name: 'Clear', desc: 'Blue sky, long sight lines.',
    sky: { top: 0x3d7fd9, horizon: 0xcfe3f2, ground: 0x8fa3b3, sun: true },
    fog: [260, 2600], hemi: [0xd9ebff, 0x6c7d58, 1.1], sun: [0xfff2dc, 2.3], sunDir: [0.55, 0.72, 0.42],
    clouds: 'fair', precip: null, vis: 1, wind: [0, 0], strikes: false, lightning: 0, snowDrop: 0,
  },
  overcast: {
    id: 'overcast', name: 'Dead Overcast', desc: 'The lid of cloud. Light rain and Overcast strikes from above.',
    sky: { top: 0x2b313d, horizon: 0x8c96a5, ground: 0x4d5562, sun: false },
    fog: [180, 1900], hemi: [0xb8c3d4, 0x4a5444, 1.35], sun: [0xd8dfea, 1.45], sunDir: [0.55, 0.72, 0.42],
    clouds: 'storm', precip: 'rain', precipRate: 0.5, vis: 0.9, wind: [3, 1], strikes: true, lightning: 0.08, snowDrop: 0,
  },
  snow: {
    id: 'snow', name: 'Snowstorm', desc: 'White-out flurries and a crosswind that pushes you in the air. Snow down to the valley.',
    sky: { top: 0x8e9aab, horizon: 0xdfe5ec, ground: 0xc4ccd6, sun: false },
    fog: [40, 560], hemi: [0xe8eef6, 0x8a94a2, 1.55], sun: [0xe6ecf4, 1.1], sunDir: [0.4, 0.8, 0.45],
    clouds: 'storm', precip: 'snow', precipRate: 1, vis: 0.55, wind: [9, -3], strikes: false, lightning: 0, snowDrop: 46,
  },
  fog: {
    id: 'fog', name: 'Valley Fog', desc: 'Thick fog in the valleys. Ambush weather: you hear them before you see them.',
    sky: { top: 0x9fb0bf, horizon: 0xc6cfd5, ground: 0xb3bcc3, sun: true },
    fog: [25, 380], hemi: [0xdfe7ee, 0x76806c, 1.3], sun: [0xf4f0e6, 1.5], sunDir: [0.5, 0.78, 0.38],
    clouds: 'fair', precip: null, vis: 0.42, wind: [0, 0], strikes: false, lightning: 0, snowDrop: 0,
  },
  dusk: {
    id: 'dusk', name: 'Dusk', desc: 'Low warm sun, long shadows, and a violet sky.',
    sky: { top: 0x352f63, horizon: 0xf0a06a, ground: 0x6a5160, sun: true },
    fog: [200, 2200], hemi: [0xc9b3d8, 0x5a4a3a, 0.95], sun: [0xffb070, 2.4], sunDir: [0.78, 0.2, 0.35],
    clouds: 'fair', precip: null, vis: 0.85, wind: [0, 0], strikes: false, lightning: 0, snowDrop: 0,
  },
  // ---- skies the story uses (not in the weather picker) ----
  sunbreak: {
    id: 'sunbreak', name: 'Sunbreak', story: true, desc: 'A hole in the lid, and daylight falling through it.',
    sky: { top: 0x4a86d8, horizon: 0xd6dfe8, ground: 0x7b8797, sun: true },
    fog: [240, 2100], hemi: [0xdfeaf8, 0x6c7d58, 1.05], sun: [0xffefcf, 2.35], sunDir: [0.42, 0.82, 0.3],
    clouds: 'storm', precip: null, vis: 1, wind: [0, 0], strikes: true, lightning: 0.02, snowDrop: 0,
  },
  stillness: {
    id: 'stillness', name: 'Stillness', story: true, desc: 'Under a Spire\'s shadow. No wind, no strikes, no warmth.',
    sky: { top: 0x4b5563, horizon: 0xb9bfc2, ground: 0x8b9296, sun: false },
    fog: [130, 1500], hemi: [0xcdd6de, 0x6a6f70, 1.45], sun: [0xe4e2d6, 1.05], sunDir: [-0.35, 0.74, 0.5],
    clouds: 'storm', precip: 'snow', precipRate: 0.35, vis: 0.95, wind: [0, 0], strikes: false, lightning: 0, snowDrop: 0,
  },
  spire: {
    id: 'spire', name: 'Under the Spire', story: true, desc: 'Ash, red seams, and the loudest hum there is.',
    sky: { top: 0x14161e, horizon: 0x625862, ground: 0x2b2a33, sun: false },
    fog: [150, 1500], hemi: [0xaeb0c4, 0x4a3236, 1.5], sun: [0xe2cfd0, 1.35], sunDir: [0.5, 0.7, 0.45],
    clouds: 'storm', precip: 'ash', precipRate: 0.4, vis: 0.95, wind: [2, 1], strikes: true, lightning: 0.12, snowDrop: 0,
  },
  above: {
    id: 'above', name: 'Above the Lid', story: true, desc: 'Nobody has been here in eleven years.',
    sky: { top: 0x2c62c8, horizon: 0xf6dcb8, ground: 0xc3cad6, sun: true },
    fog: [420, 3600], hemi: [0xe6eeff, 0x8a8790, 1.15], sun: [0xffe3b4, 2.5], sunDir: [0.62, 0.42, 0.5],
    clouds: 'storm', precip: null, vis: 1, wind: [0, 0], strikes: false, lightning: 0, snowDrop: 0,
  },
  freed: {
    id: 'freed', name: 'The Lid Opens', story: true, desc: 'Morning.',
    sky: { top: 0x3f7fdc, horizon: 0xffdcae, ground: 0x9aa7ae, sun: true },
    fog: [320, 3400], hemi: [0xe8f0ff, 0x7a7466, 1.2], sun: [0xffe2b0, 2.5], sunDir: [0.55, 0.5, 0.52],
    clouds: 'storm', precip: null, vis: 1, wind: [0, 0], strikes: false, lightning: 0, snowDrop: 0,
  },
  lastlight: {
    id: 'lastlight', name: 'Last Light', story: true, desc: 'Night under the lid. One lamp.',
    sky: { top: 0x0d1220, horizon: 0x3a4258, ground: 0x1c2130, sun: false },
    fog: [60, 620], hemi: [0x8b9ac4, 0x2a2c38, 1.25], sun: [0xb9c6ea, 1.1], sunDir: [-0.4, 0.7, 0.35],
    clouds: 'storm', precip: 'snow', precipRate: 0.5, vis: 0.8, wind: [2, 0], strikes: false, lightning: 0.05, snowDrop: 30,
  },
};
export const WEATHER_ORDER = ['clear', 'overcast', 'snow', 'fog', 'dusk'];

const KEY = 'ridgerunner.weather';

// Which weather to use: URL ?w= wins, then the mission's own, then the saved pick.
// 'random' picks one each load.
export function pickWeather(params, mission) {
  let id = params.get('w') || (mission && mission.weather) || load() || 'clear';
  if (id === 'random') id = WEATHER_ORDER[Math.floor(Math.random() * WEATHER_ORDER.length)];
  return WEATHER[id] || WEATHER.clear;
}

export function load() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
export function save(id) {
  try { localStorage.setItem(KEY, id); } catch { /* ignore */ }
}
