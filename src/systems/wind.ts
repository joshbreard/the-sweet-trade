import * as THREE from 'three';
import { TUNING } from '../config/tuning';

/**
 * One global wind vector, drifting slowly with occasional larger shifts
 * (DESIGN). Wind is visible — air streaks here, flag + canvas on the ship.
 * No numeric readout anywhere.
 */
declare global {
  interface Window {
    /** Smoke-script hook: trigger an eased wind shift now (signed degrees). */
    __forceWindShift?: (deg?: number) => void;
  }
}
export function createWind(): {
  streaks: THREE.LineSegments;
  update: (t: number, dt: number, focus: THREE.Vector3) => void;
  /** Radians; direction the wind blows FROM (meteorological). */
  fromAngle: () => number;
  /** Unit vector of wind travel (where it blows TO). */
  travelDir: () => THREE.Vector3;
};
export function createWind() {
  const w = TUNING.wind;
  let fromAngle = THREE.MathUtils.degToRad(w.startDirDeg);

  // Larger shift state.
  let nextShiftAt = w.shiftEveryS * (0.6 + Math.random() * 0.8);
  let shiftRemaining = 0;
  let shiftRate = 0;

  window.__forceWindShift = (deg) => {
    const delta = THREE.MathUtils.degToRad(
      deg ?? (Math.random() < 0.5 ? -1 : 1) * TUNING.wind.shiftMaxDeg,
    );
    shiftRemaining = TUNING.wind.shiftDurationS;
    shiftRate = delta / TUNING.wind.shiftDurationS;
  };

  // --- visible air streaks: short line segments riding the wind ----------
  const positions = new Float32Array(w.streakCount * 2 * 3);
  const seeds = new Float32Array(w.streakCount * 3);
  for (let i = 0; i < w.streakCount; i++) {
    seeds[i * 3] = (Math.random() - 0.5) * 240;
    seeds[i * 3 + 1] = 2 + Math.random() * w.streakHeight;
    seeds[i * 3 + 2] = (Math.random() - 0.5) * 240;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: w.streakAlpha,
    depthWrite: false,
  });
  const streaks = new THREE.LineSegments(geometry, material);
  streaks.frustumCulled = false;

  const travel = new THREE.Vector3();

  const update = (t: number, dt: number, focus: THREE.Vector3) => {
    // Slow drift.
    fromAngle += THREE.MathUtils.degToRad(TUNING.wind.driftDegPerSec) * dt;

    // Occasional eased shift.
    if (shiftRemaining <= 0 && t > nextShiftAt) {
      const delta = THREE.MathUtils.degToRad(
        (Math.random() * 2 - 1) * TUNING.wind.shiftMaxDeg,
      );
      shiftRemaining = TUNING.wind.shiftDurationS;
      shiftRate = delta / TUNING.wind.shiftDurationS;
      nextShiftAt = t + TUNING.wind.shiftEveryS * (0.6 + Math.random() * 0.8);
    }
    if (shiftRemaining > 0) {
      fromAngle += shiftRate * dt;
      shiftRemaining -= dt;
    }

    // Streaks: drift with the wind inside a box around the focus (the ship),
    // wrapping so the field never runs out. Travel direction must match the
    // ship/swell convention (heading a → (-sin a, -cos a)), i.e. angle f+π.
    travel.set(Math.sin(fromAngle), 0, Math.cos(fromAngle)); // blows toward
    const speed = TUNING.wind.speed * 1.6; // streaks read faster than the sea
    for (let i = 0; i < TUNING.wind.streakCount; i++) {
      seeds[i * 3] += travel.x * speed * dt;
      seeds[i * 3 + 2] += travel.z * speed * dt;
      // wrap into a 240m box centered on focus
      let dx = seeds[i * 3] - focus.x;
      let dz = seeds[i * 3 + 2] - focus.z;
      if (dx > 120) seeds[i * 3] -= 240;
      if (dx < -120) seeds[i * 3] += 240;
      if (dz > 120) seeds[i * 3 + 2] -= 240;
      if (dz < -120) seeds[i * 3 + 2] += 240;
      const x = seeds[i * 3];
      const y = seeds[i * 3 + 1];
      const z = seeds[i * 3 + 2];
      const len = 2.2;
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x - travel.x * len;
      positions[i * 6 + 4] = y;
      positions[i * 6 + 5] = z - travel.z * len;
    }
    geometry.attributes.position.needsUpdate = true;
    material.opacity = TUNING.wind.streakAlpha;
  };

  return {
    streaks,
    update,
    fromAngle: () => fromAngle,
    travelDir: () => travel.clone(),
  };
}
