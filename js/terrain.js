// Heightfield terrain. Pure JS (no Three.js) so physics can run anywhere.
// The render mesh is built from the SAME grid and triangle split, so what you
// see is exactly what you ski on.

import { CFG } from './config.js';
import { makeNoise2D } from './noise.js';

const nA = makeNoise2D(1337);
const nB = makeNoise2D(4242);
const nC = makeNoise2D(777);

// Two bases on plateaus at opposite ends of a long valley.
// facing = yaw that points the base's local +Z toward the map centre.
function mkBase(team, x, z, h) {
  return { team, x, z, h, facing: Math.atan2(-x, -z) };
}
export const BASES = {
  blue: mkBase('blue', -110, 560, 66),
  red: mkBase('red', 120, -560, 66),
};
const BASE_LIST = [BASES.blue, BASES.red];

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function fbm(noise, x, z, oct) {
  let a = 1, f = 1, s = 0, n = 0;
  for (let o = 0; o < oct; o++) {
    s += a * noise(x * f, z * f);
    n += a; a *= 0.5; f *= 2.03;
  }
  return s / n;
}

// The shape of the world. Tuned for long, readable ski slopes.
// Highland Valley without the two bases flattened in (map editor preset).
export function highlandBase(x, z) {
  let h = 0;

  // Long valley: low in the middle, climbing toward each base.
  const t = Math.abs(z) / 560;
  h += 50 * smoothstep(0.08, 1.05, t);

  // Big rolling hills = long ski lines.
  h += fbm(nA, x * 0.0026 + 3.1, z * 0.0026 - 1.7, 3) * 52;

  // Ridges that run across the valley = natural launch ramps.
  // (1 - n^2 keeps the crest rounded, so you launch instead of tripping.)
  const rn = nB(x * 0.0042, z * 0.0034);
  const r = 1 - rn * rn;
  h += r * r * r * r * 30 - 12;

  // Small surface detail (kept tiny so skiing stays smooth).
  h += nC(x * 0.028, z * 0.028) * 1.2;

  // Mountain walls on the east/west edges.
  const ax = Math.min(1.5, Math.max(0, Math.abs(x) - 420) / 320);
  h += ax * ax * 170 + Math.abs(fbm(nC, x * 0.008, z * 0.008, 2)) * ax * 70;

  // Mountains behind each base (ski down from them into your base).
  const az = Math.min(1.3, Math.max(0, Math.abs(z) - 690) / 230);
  h += az * az * 170 + Math.abs(fbm(nB, x * 0.009, z * 0.009, 2)) * az * 60;

  // Flatten plateaus for the bases.
  return h;
}

export function rawHeight(x, z) {
  let h = highlandBase(x, z);
  for (const b of BASE_LIST) {
    const d = Math.hypot(x - b.x, z - b.z);
    const w = 1 - smoothstep(72, 160, d);
    h = h * (1 - w) + b.h * w;
  }
  return h;
}

export class Terrain {
  // A terrain from a ready-made height grid (custom maps).
  static fromArray(h) {
    const t = Object.create(Terrain.prototype);
    const { size, segments } = CFG.world;
    Object.assign(t, { size, seg: segments, cell: size / segments, half: size / 2, n: segments + 1, h });
    t.updateRange();
    return t;
  }

  updateRange() {
    let min = Infinity, max = -Infinity;
    for (const v of this.h) { if (v < min) min = v; if (v > max) max = v; }
    this.min = min; this.max = max;
  }

  constructor(heightFn = rawHeight) {
    const { size, segments } = CFG.world;
    this.size = size;
    this.seg = segments;
    this.cell = size / segments;
    this.half = size / 2;
    this.n = segments + 1;
    const n = this.n;
    this.h = new Float32Array(n * n);
    let min = Infinity, max = -Infinity;
    for (let j = 0; j < n; j++) {
      const z = -this.half + j * this.cell;
      for (let i = 0; i < n; i++) {
        const x = -this.half + i * this.cell;
        const v = heightFn(x, z);
        this.h[j * n + i] = v;
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    this.min = min;
    this.max = max;
  }

  // Exact height of the rendered triangle under (x,z). Writes the triangle
  // normal into `out` if given. Triangles per cell: (a,c,b) and (b,c,d).
  sample(x, z, out) {
    const { n, cell, half, seg, h } = this;
    let fx = (x + half) / cell;
    let fz = (z + half) / cell;
    if (fx < 0) fx = 0; else if (fx > seg - 1e-4) fx = seg - 1e-4;
    if (fz < 0) fz = 0; else if (fz > seg - 1e-4) fz = seg - 1e-4;
    const i = fx | 0, j = fz | 0;
    const u = fx - i, v = fz - j;
    const ha = h[j * n + i];
    const hb = h[j * n + i + 1];
    const hc = h[(j + 1) * n + i];
    const hd = h[(j + 1) * n + i + 1];
    let y, dx, dz;
    if (u + v <= 1) {
      dx = hb - ha; dz = hc - ha;
      y = ha + dx * u + dz * v;
    } else {
      dx = hd - hc; dz = hd - hb;
      y = hd - dx * (1 - u) - dz * (1 - v);
    }
    if (out) {
      const nx = -dx / cell, nz = -dz / cell;
      const l = Math.hypot(nx, 1, nz);
      out.x = nx / l; out.y = 1 / l; out.z = nz / l;
    }
    return y;
  }

  height(x, z) { return this.sample(x, z, null); }
}
