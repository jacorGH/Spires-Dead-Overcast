// Falling snow and rain. All motion happens in the vertex shader: each flake has
// a fixed spot in a box that scrolls with time and wraps around the camera, so
// there is no per-frame CPU work no matter how many flakes there are.

import * as THREE from 'three';
import { FX_SHARED } from './fx.js';

const BOX = 80;

export function buildPrecip(kind, rate = 1) {
  const ash = kind === 'ash', snow = kind === 'snow' || ash;    // ash falls like snow, only darker and slower
  const n = Math.round((snow ? 2600 : 1800) * rate);
  const verts = snow ? 1 : 2;
  const pos = new Float32Array(n * verts * 3);
  const tail = new Float32Array(n * verts);
  const seed = new Float32Array(n * verts);
  for (let i = 0; i < n; i++) {
    const x = Math.random() * BOX, y = Math.random() * BOX, z = Math.random() * BOX, s = Math.random();
    for (let v = 0; v < verts; v++) {
      const k = i * verts + v;
      pos.set([x, y, z], k * 3);
      tail[k] = v;
      seed[k] = s;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aTail', new THREE.BufferAttribute(tail, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

  const uniforms = {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uFall: { value: new THREE.Vector3(0, ash ? -2.6 : snow ? -4.5 : -38, 0) },
    uBox: { value: BOX },
    uScale: FX_SHARED.uScale,
    uColor: { value: new THREE.Color(ash ? 0x6f6a72 : snow ? 0xffffff : 0xc9d6e6) },
    uOpacity: { value: snow ? 0.95 : 0.45 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */`
      attribute float aTail, aSeed;
      uniform float uTime, uBox, uScale;
      uniform vec3 uCam, uFall;
      varying float vFade;
      void main() {
        vec3 fall = uFall * (0.75 + aSeed * 0.5);
        vec3 p = position + fall * uTime;
        // Snow flutters side to side.
        p.x += sin(uTime * 1.3 + aSeed * 40.0) * 0.9 * step(-10.0, uFall.y);
        p.z += cos(uTime * 1.1 + aSeed * 30.0) * 0.9 * step(-10.0, uFall.y);
        p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
        p -= fall * 0.035 * aTail;        // rain streak tail
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vFade = smoothstep(0.6, 3.0, d) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, length(p - uCam)));
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((0.09 + aSeed * 0.07) * uScale / max(d, 0.1), 1.0, 24.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vFade;
      void main() {
        #ifdef IS_POINTS
          if (length(gl_PointCoord - 0.5) > 0.5) discard;   // hard round flake
        #endif
        gl_FragColor = vec4(uColor, uOpacity * vFade);
      }`,
    defines: snow ? { IS_POINTS: 1 } : {},
  });
  const obj = snow ? new THREE.Points(geo, mat) : new THREE.LineSegments(geo, mat);
  obj.frustumCulled = false;
  obj.renderOrder = 5;
  obj.userData.full = uniforms.uOpacity.value;
  obj.userData.fade = (k) => { uniforms.uOpacity.value = obj.userData.full * k; obj.visible = k > 0.01; };
  obj.userData.update = (t, cam, wind) => {
    uniforms.uTime.value = t;
    uniforms.uCam.value.copy(cam);
    uniforms.uFall.value.x = wind[0] * (snow ? 1 : 0.5);
    uniforms.uFall.value.z = wind[1] * (snow ? 1 : 0.5);
  };
  return obj;
}
