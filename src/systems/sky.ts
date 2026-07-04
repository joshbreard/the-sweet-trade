import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { skyVertexShader, skyFragmentShader } from '../shaders/sky';

function sunDirectionFromTuning(): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(TUNING.sky.sunAzimuthDeg);
  const el = THREE.MathUtils.degToRad(TUNING.sky.sunElevationDeg);
  return new THREE.Vector3(
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    -Math.cos(el) * Math.cos(az),
  ).normalize();
}

export function createSky(): { mesh: THREE.Mesh; refresh: () => void } {
  const uniforms = {
    uZenithColor: { value: new THREE.Color(TUNING.sky.zenithColor) },
    uMidColor: { value: new THREE.Color(TUNING.sky.midColor) },
    uHorizonColor: { value: new THREE.Color(TUNING.sky.horizonColor) },
    uSunGlowColor: { value: new THREE.Color(TUNING.sky.sunGlowColor) },
    uHorizonFalloff: { value: TUNING.sky.horizonFalloff },
    uSunDirection: { value: sunDirectionFromTuning() },
    uSunGlowTightness: { value: TUNING.sky.sunGlowTightness },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: skyVertexShader,
    fragmentShader: skyFragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
  });

  // Radius just needs to enclose the camera — depth is pinned to the far
  // plane in the vertex shader, so the dome never clips world geometry.
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), material);
  mesh.frustumCulled = false;

  // Re-read TUNING into uniforms; called by the debug panel on any sky change.
  const refresh = () => {
    uniforms.uZenithColor.value.set(TUNING.sky.zenithColor);
    uniforms.uMidColor.value.set(TUNING.sky.midColor);
    uniforms.uHorizonColor.value.set(TUNING.sky.horizonColor);
    uniforms.uSunGlowColor.value.set(TUNING.sky.sunGlowColor);
    uniforms.uHorizonFalloff.value = TUNING.sky.horizonFalloff;
    uniforms.uSunDirection.value.copy(sunDirectionFromTuning());
    uniforms.uSunGlowTightness.value = TUNING.sky.sunGlowTightness;
  };

  return { mesh, refresh };
}
