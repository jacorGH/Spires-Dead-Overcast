// Particles (jet exhaust, ski spray, landing dust) + speed streaks.

import * as THREE from 'three';

export const FX_SHARED = { uScale: { value: 500 } };

const PVERT = /* glsl */`
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vColor = aColor;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    // Fade puffs that end up right in front of the lens (they'd fill the screen).
    vAlpha = aAlpha * smoothstep(1.2, 3.5, -mvPosition.z);
    gl_PointSize = aSize * uScale / max(-mvPosition.z, 0.1);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const PFRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    if (r > 0.5) discard;              // hard-edged toon puff
    vec3 c = r < 0.22 ? min(vColor * 1.35 + 0.1, vec3(1.0)) : vColor;
    gl_FragColor = vec4(c, vAlpha);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export class Particles {
  constructor(max, additive) {
    this.max = max;
    this.p = [];
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uScale: FX_SHARED.uScale },
      vertexShader: PVERT, fragmentShader: PFRAG,
      transparent: true, depthWrite: false, fog: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
  }

  spawn(x, y, z, vx, vy, vz, life, s0, s1, color, a0 = 1, grav = 0, drag = 0) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push({ x, y, z, vx, vy, vz, t: 0, life, s0, s1, r: color.r, g: color.g, b: color.b, a0, grav, drag });
  }

  update(dt) {
    const keep = [];
    for (const q of this.p) {
      q.t += dt;
      if (q.t >= q.life) continue;
      const k = Math.max(0, 1 - q.drag * dt);
      q.vx *= k; q.vy = q.vy * k - q.grav * dt; q.vz *= k;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      keep.push(q);
    }
    this.p = keep;
    for (let i = 0; i < keep.length; i++) {
      const q = keep[i], f = q.t / q.life;
      this.pos[i * 3] = q.x; this.pos[i * 3 + 1] = q.y; this.pos[i * 3 + 2] = q.z;
      this.col[i * 3] = q.r; this.col[i * 3 + 1] = q.g; this.col[i * 3 + 2] = q.b;
      this.size[i] = q.s0 + (q.s1 - q.s0) * f;
      this.alpha[i] = q.a0 * (1 - f * f);
    }
    for (const n of ['position', 'aColor', 'aSize', 'aAlpha']) this.geo.attributes[n].needsUpdate = true;
    this.geo.setDrawRange(0, keep.length);
  }
}

// World-space wind streaks that wrap around the camera and stretch with velocity.
export class SpeedStreaks {
  constructor(count = 260, size = 90) {
    const pos = new Float32Array(count * 6);
    const end = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * size, y = (Math.random() - 0.5) * size, z = (Math.random() - 0.5) * size;
      pos.set([x, y, z, x, y, z], i * 6);
      end[i * 2] = 0; end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.uniforms = {
      uCenter: { value: new THREE.Vector3() },
      uVel: { value: new THREE.Vector3() },
      uSize: { value: size },
      uLen: { value: 0.05 },
      uOpacity: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute float aEnd;
        uniform vec3 uCenter, uVel;
        uniform float uSize, uLen;
        varying float vA;
        void main() {
          vec3 p = mod(position - uCenter + 0.5 * uSize, uSize) - 0.5 * uSize + uCenter;
          float dc = length(p - uCenter);
          vA = (1.0 - smoothstep(uSize * 0.3, uSize * 0.5, dc)) * smoothstep(3.0, 9.0, dc) * (1.0 - aEnd);
          p += uVel * aEnd * uLen;   // tail points where the dust "came from" relative to you
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uOpacity;
        varying float vA;
        void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, vA * uOpacity); }`,
      transparent: true, depthWrite: false,
    });
    this.lines = new THREE.LineSegments(g, mat);
    this.lines.frustumCulled = false;
  }

  update(camPos, vel, speed) {
    this.uniforms.uCenter.value.copy(camPos);
    this.uniforms.uVel.value.set(vel.x, vel.y, vel.z);
    const t = Math.min(1, Math.max(0, (speed - 22) / 50));
    this.uniforms.uOpacity.value = t * 0.75;
    this.lines.visible = t > 0.01;
  }
}
