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
// Live big-swell packet state, written by the swell system each frame and
// read by both this sampler and the ocean uniforms. One source of truth.
export const swellState = {
  amp: 0,
  dirX: 0,
  dirZ: 1,
  wavelength: 90,
  center: 0, // scalar position along (dirX, dirZ)
  sigma: 26,
};

/**
 * 4-point buoyancy read for any floating hull: mean surface height plus the
 * pitch/roll the samples imply at the given heading and footprint.
 */
export function sampleAttitude(
  x: number,
  z: number,
  heading: number,
  halfLength: number,
  halfBeam: number,
  t: number,
): { waterY: number; pitch: number; roll: number } {
  const fx = -Math.sin(heading);
  const fz = -Math.cos(heading);
  const rx = -fz;
  const rz = fx;
  const bowY = sampleWaveHeight(x + fx * halfLength, z + fz * halfLength, t);
  const sternY = sampleWaveHeight(x - fx * halfLength, z - fz * halfLength, t);
  const stbdY = sampleWaveHeight(x + rx * halfBeam, z + rz * halfBeam, t);
  const portY = sampleWaveHeight(x - rx * halfBeam, z - rz * halfBeam, t);
  return {
    waterY: (bowY + sternY + stbdY + portY) / 4,
    pitch: Math.atan2(bowY - sternY, 2 * halfLength),
    roll: Math.atan2(stbdY - portY, 2 * halfBeam),
  };
}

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
  if (swellState.amp > 0.001) {
    const k = (2 * Math.PI) / swellState.wavelength;
    const omega = Math.sqrt(9.81 * k) * TUNING.ocean.waveSpeedMul;
    const proj = swellState.dirX * x + swellState.dirZ * z;
    const env = Math.exp(-((proj - swellState.center) ** 2) / swellState.sigma ** 2);
    y += swellState.amp * env * Math.sin(k * proj - omega * timeSeconds);
  }
  return y;
}
