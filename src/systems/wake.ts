import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';

/**
 * Stern wake: foam points shed at the waterline while the ship has way on.
 * Rides the wave surface (no gravity), grows and fades. One draw call.
 * Speed is read from the wake — there is no speedometer (DESIGN).
 */
const POOL = 420;

const wakeVertexShader = /* glsl */ `
attribute float aAlpha;
attribute float aSize;
varying float vAlpha;

void main() {
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * 300.0 / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const wakeFragmentShader = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;

void main() {
  float d = length(gl_PointCoord - 0.5);
  float mask = smoothstep(0.5, 0.2, d);
  gl_FragColor = vec4(uColor, vAlpha * mask);
}
`;

export function createWake(): {
  points: THREE.Points;
  update: (
    t: number,
    dt: number,
    sternWorld: THREE.Vector3,
    rightWorld: THREE.Vector3,
    speed: number,
    maxSpeed: number,
  ) => void;
} {
  const positions = new Float32Array(POOL * 3);
  const birth = new Float32Array(POOL).fill(-1e9);
  const alphas = new Float32Array(POOL);
  const sizes = new Float32Array(POOL);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(TUNING.ocean.foamColor) } },
    vertexShader: wakeVertexShader,
    fragmentShader: wakeFragmentShader,
    transparent: true,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  let cursor = 0;
  let spawnDebt = 0;

  const update = (
    t: number,
    dt: number,
    sternWorld: THREE.Vector3,
    rightWorld: THREE.Vector3,
    speed: number,
    maxSpeed: number,
  ) => {
    const wk = TUNING.wake;

    spawnDebt += wk.maxRate * (speed / maxSpeed) * dt;
    while (spawnDebt >= 1) {
      spawnDebt -= 1;
      const i = cursor;
      cursor = (cursor + 1) % POOL;
      const side = (Math.random() - 0.5) * 2;
      positions[i * 3] = sternWorld.x + rightWorld.x * side * wk.spread;
      positions[i * 3 + 2] = sternWorld.z + rightWorld.z * side * wk.spread;
      positions[i * 3 + 1] = 0; // set below from the wave
      birth[i] = t;
      sizes[i] = wk.size * (0.7 + Math.random() * 0.6);
    }

    for (let i = 0; i < POOL; i++) {
      const age = t - birth[i];
      if (age > wk.lifetimeS) {
        alphas[i] = 0;
        continue;
      }
      const frac = age / wk.lifetimeS;
      alphas[i] = wk.alpha * (1 - frac);
      sizes[i] += dt * 0.35; // foam spreads
      positions[i * 3 + 1] =
        sampleWaveHeight(positions[i * 3], positions[i * 3 + 2], t) + 0.06;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.aAlpha.needsUpdate = true;
    geometry.attributes.aSize.needsUpdate = true;
    (material.uniforms.uColor.value as THREE.Color).set(TUNING.ocean.foamColor);
  };

  return { points, update };
}
