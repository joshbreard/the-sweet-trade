import * as THREE from 'three';
import { TUNING } from '../config/tuning';

/**
 * CPU-side mirror of the Gerstner vertex shader (src/shaders/ocean.ts) so
 * buoyancy sees the same sea the GPU draws. Vertical term only — the
 * horizontal Gerstner pinch is ignored, which under-reads steep crests by a
 * few cm at our steepness values; invisible next to the buoyancy smoothing.
 *
 * NOTE: the shader also fades amplitude beyond TUNING.ocean.fadeStart from
 * the camera. The ship lives well inside that radius, so no fade here.
 */
export function sampleWaveHeight(x: number, z: number, timeSeconds: number): number {
  let y = 0;
  for (const w of TUNING.ocean.octaves) {
    const rad = THREE.MathUtils.degToRad(w.dirDeg);
    const dx = Math.sin(rad);
    const dz = -Math.cos(rad);
    const k = (2 * Math.PI) / w.wavelength;
    const omega = Math.sqrt(9.81 * k) * TUNING.ocean.waveSpeedMul;
    y += w.amplitude * Math.sin(k * (dx * x + dz * z) - omega * timeSeconds);
  }
  return y;
}
