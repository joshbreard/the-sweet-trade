import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { swellState } from './waves';
import {
  OCEAN_WAVE_COUNT,
  oceanVertexShader,
  oceanFragmentShader,
} from '../shaders/ocean';

// Near mesh: dense grid that carries the Gerstner displacement.
const NEAR_SIZE = 600; // meters square
const NEAR_SEGMENTS = 300; // 2 m vertex spacing, ~180k tris (budget: <300k scene)
// Far ring: flat, waves faded out by then; sells the horizon for 4 tris/segment.
const FAR_INNER = 300;
const FAR_OUTER = 5500;

function sunDirectionFromTuning(): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(TUNING.sky.sunAzimuthDeg);
  const el = THREE.MathUtils.degToRad(TUNING.sky.sunElevationDeg);
  return new THREE.Vector3(
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    -Math.cos(el) * Math.cos(az),
  ).normalize();
}

export function createOcean(): {
  group: THREE.Group;
  update: (elapsedSeconds: number) => void;
  refresh: () => void;
} {
  const o = TUNING.ocean;

  const uniforms = {
    uTime: { value: 0 },
    uWaveSpeedMul: { value: o.waveSpeedMul },
    uFadeStart: { value: o.fadeStart },
    uFadeEnd: { value: o.fadeEnd },
    uWaveDir: { value: o.octaves.map(() => new THREE.Vector2()) },
    uWaveAmp: { value: o.octaves.map((w) => w.amplitude) },
    uWaveLen: { value: o.octaves.map((w) => w.wavelength) },
    uWaveSteep: { value: o.octaves.map((w) => w.steepness) },

    uShallowColor: { value: new THREE.Color(o.shallowColor) },
    uDeepColor: { value: new THREE.Color(o.deepColor) },
    uFoamColor: { value: new THREE.Color(o.foamColor) },
    uSpecColor: { value: new THREE.Color(o.specColor) },
    uHazeColor: { value: new THREE.Color(o.hazeColor) },
    uSkyZenith: { value: new THREE.Color(TUNING.sky.zenithColor) },
    uSkyMid: { value: new THREE.Color(TUNING.sky.midColor) },
    uSunDirection: { value: sunDirectionFromTuning() },

    uDeepDepth: { value: o.deepDepth },
    uDepthFalloff: { value: o.depthFalloff },
    uShoalCenter: { value: new THREE.Vector2(o.shoal.x, o.shoal.z) },
    uShoalRadius: { value: o.shoal.radius },
    uShoalHeight: { value: o.shoal.height },

    uFresnelPower: { value: o.fresnelPower },
    uFresnelStrength: { value: o.fresnelStrength },
    uShininess: { value: o.shininess },
    uSpecStrength: { value: o.specStrength },

    uFoamCrestMin: { value: o.foamCrestMin },
    uFoamCrestMax: { value: o.foamCrestMax },
    uShoreFoamDepth: { value: o.shoreFoamDepth },
    uFoamStrength: { value: o.foamStrength },

    uHazeStart: { value: o.hazeStart },
    uHazeEnd: { value: o.hazeEnd },

    uSwellAmp: { value: 0 },
    uSwellDir: { value: new THREE.Vector2(0, 1) },
    uSwellLen: { value: 90 },
    uSwellCenter: { value: 0 },
    uSwellSigma: { value: 26 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: oceanVertexShader,
    fragmentShader: oceanFragmentShader,
  });

  const near = new THREE.Mesh(
    new THREE.PlaneGeometry(NEAR_SIZE, NEAR_SIZE, NEAR_SEGMENTS, NEAR_SEGMENTS),
    material,
  );
  near.rotation.x = -Math.PI / 2;
  near.frustumCulled = false; // displaced in the vertex shader

  const far = new THREE.Mesh(new THREE.RingGeometry(FAR_INNER, FAR_OUTER, 64, 1), material);
  far.rotation.x = -Math.PI / 2;
  far.position.y = -0.02; // avoid z-fighting where the ring underlaps the square's corners

  const group = new THREE.Group();
  group.add(near, far);

  const refresh = () => {
    uniforms.uWaveSpeedMul.value = o.waveSpeedMul;
    uniforms.uFadeStart.value = o.fadeStart;
    uniforms.uFadeEnd.value = o.fadeEnd;
    o.octaves.forEach((w, i) => {
      const rad = THREE.MathUtils.degToRad(w.dirDeg);
      (uniforms.uWaveDir.value[i] as THREE.Vector2).set(Math.sin(rad), -Math.cos(rad));
      uniforms.uWaveAmp.value[i] = w.amplitude;
      uniforms.uWaveLen.value[i] = w.wavelength;
      uniforms.uWaveSteep.value[i] = w.steepness;
    });

    uniforms.uShallowColor.value.set(o.shallowColor);
    uniforms.uDeepColor.value.set(o.deepColor);
    uniforms.uFoamColor.value.set(o.foamColor);
    uniforms.uSpecColor.value.set(o.specColor);
    uniforms.uHazeColor.value.set(o.hazeColor);
    uniforms.uSkyZenith.value.set(TUNING.sky.zenithColor);
    uniforms.uSkyMid.value.set(TUNING.sky.midColor);
    uniforms.uSunDirection.value.copy(sunDirectionFromTuning());

    uniforms.uDeepDepth.value = o.deepDepth;
    uniforms.uDepthFalloff.value = o.depthFalloff;
    uniforms.uShoalCenter.value.set(o.shoal.x, o.shoal.z);
    uniforms.uShoalRadius.value = o.shoal.radius;
    uniforms.uShoalHeight.value = o.shoal.height;

    uniforms.uFresnelPower.value = o.fresnelPower;
    uniforms.uFresnelStrength.value = o.fresnelStrength;
    uniforms.uShininess.value = o.shininess;
    uniforms.uSpecStrength.value = o.specStrength;

    uniforms.uFoamCrestMin.value = o.foamCrestMin;
    uniforms.uFoamCrestMax.value = o.foamCrestMax;
    uniforms.uShoreFoamDepth.value = o.shoreFoamDepth;
    uniforms.uFoamStrength.value = o.foamStrength;

    uniforms.uHazeStart.value = o.hazeStart;
    uniforms.uHazeEnd.value = o.hazeEnd;
  };
  refresh();

  if (o.octaves.length !== OCEAN_WAVE_COUNT) {
    throw new Error(
      `TUNING.ocean.octaves must have exactly ${OCEAN_WAVE_COUNT} entries (shader is compiled for that count)`,
    );
  }

  const update = (elapsedSeconds: number) => {
    uniforms.uTime.value = elapsedSeconds;
    // Mirror the CPU-side swell packet (single source of truth in waves.ts).
    uniforms.uSwellAmp.value = swellState.amp;
    (uniforms.uSwellDir.value as THREE.Vector2).set(swellState.dirX, swellState.dirZ);
    uniforms.uSwellLen.value = swellState.wavelength;
    uniforms.uSwellCenter.value = swellState.center;
    uniforms.uSwellSigma.value = swellState.sigma;
  };

  return { group, update, refresh };
}
