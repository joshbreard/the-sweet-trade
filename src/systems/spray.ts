import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';

/**
 * CPU particle pools, cheap by design (one draw call each, fixed pool, soft
 * round sprites). `createSpray` is the bow-spray instance that self-triggers
 * when the bow digs in; `createBurstPool` is the general-purpose burst pool
 * behind it, reused for wood splinters and muzzle smoke at M4.
 */
const POOL = 240;

const sprayVertexShader = /* glsl */ `
attribute float aAlpha;
attribute float aSize;
varying float vAlpha;

void main() {
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * 300.0 / -mv.z; // perspective-scaled world size
  gl_Position = projectionMatrix * mv;
}
`;

const sprayFragmentShader = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;

void main() {
  // Soft round sprite, no texture fetch.
  float d = length(gl_PointCoord - 0.5);
  float mask = smoothstep(0.5, 0.15, d);
  gl_FragColor = vec4(uColor, vAlpha * mask);
}
`;

export type BurstPool = {
  points: THREE.Points;
  update: (t: number, dt: number) => void;
  burstAt: (
    t: number,
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    scale?: number,
  ) => void;
};

/**
 * @param color live getter so lil-gui edits apply; defaults to foam cream.
 * @param gravity m/s² pulling particles down (small for smoke, big for chips).
 */
export function createBurstPool(
  color: () => string = () => TUNING.ocean.foamColor,
  gravity: () => number = () => TUNING.spray.gravity,
): BurstPool {
  const positions = new Float32Array(POOL * 3);
  const velocities = new Float32Array(POOL * 3);
  const life = new Float32Array(POOL); // seconds remaining; <=0 = dead
  const alphas = new Float32Array(POOL);
  const sizes = new Float32Array(POOL);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color()) } },
    vertexShader: sprayVertexShader,
    fragmentShader: sprayFragmentShader,
    transparent: true,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  let cursor = 0;

  const burstAt = (
    _t: number,
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    scale = 1,
  ) => {
    const sp = TUNING.spray;
    const count = Math.round(sp.burstCount * scale);
    for (let n = 0; n < count; n++) {
      const i = cursor;
      cursor = (cursor + 1) % POOL;
      positions[i * 3] = origin.x + (Math.random() - 0.5) * 0.8;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.8;
      velocities[i * 3] =
        forward.x * sp.speed * 0.6 + (Math.random() - 0.5) * sp.spread;
      velocities[i * 3 + 1] = sp.speed * (0.7 + Math.random() * 0.6);
      velocities[i * 3 + 2] =
        forward.z * sp.speed * 0.6 + (Math.random() - 0.5) * sp.spread;
      life[i] = sp.lifetimeS * (0.7 + Math.random() * 0.3);
      sizes[i] = sp.size * (0.7 + Math.random() * 0.6);
    }
  };

  const update = (_t: number, dt: number) => {
    const sp = TUNING.spray;
    const g = gravity();
    for (let i = 0; i < POOL; i++) {
      if (life[i] <= 0) {
        alphas[i] = 0;
        continue;
      }
      life[i] -= dt;
      velocities[i * 3 + 1] -= g * dt;
      positions[i * 3] += velocities[i * 3] * dt;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
      alphas[i] = Math.max(life[i] / sp.lifetimeS, 0) * 0.9;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.aAlpha.needsUpdate = true;
    geometry.attributes.aSize.needsUpdate = true;
    (material.uniforms.uColor.value as THREE.Color).set(color());
  };

  return { points, update, burstAt };
}

export function createSpray(): {
  points: THREE.Points;
  update: (
    t: number,
    dt: number,
    bowWorld: THREE.Vector3,
    bowForward: THREE.Vector3,
  ) => void;
  burstAt: (
    t: number,
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    scale?: number,
  ) => void;
} {
  const pool = createBurstPool();

  let wasAbove = true;
  let lastBurstT = -Infinity;
  let burstCount = 0;
  (window as unknown as { __sprayBursts: () => number }).__sprayBursts = () => burstCount;

  const update = (
    t: number,
    dt: number,
    bowWorld: THREE.Vector3,
    bowForward: THREE.Vector3,
  ) => {
    const sp = TUNING.spray;

    // Trigger: bow crossing under the local wave surface.
    const waterAtBow = sampleWaveHeight(bowWorld.x, bowWorld.z, t);
    const submerged = bowWorld.y < waterAtBow - sp.triggerDepth;
    if (submerged && wasAbove && t - lastBurstT > sp.minIntervalS) {
      lastBurstT = t;
      burstCount += 1;
      pool.burstAt(t, new THREE.Vector3(bowWorld.x, waterAtBow, bowWorld.z), bowForward);
    }
    wasAbove = !submerged;

    pool.update(t, dt);
  };

  return {
    points: pool.points,
    update,
    /** Manual burst (big-swell over-the-bow moment, cannon splashes). */
    burstAt: (t, origin, forward, scale = 1) => {
      burstCount += 1;
      pool.burstAt(t, origin, forward, scale);
    },
  };
}
