import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';

/**
 * M2 hull: Kenney sloop riding the Gerstner sea on 4-point buoyancy.
 * Motion is a scripted drift + sine rudder purely to evidence pitch/roll/heel
 * for the milestone capture — the real sailing model replaces it at M3.
 */

// Buoyancy deviation stats exposed for the Playwright smoke script.
type ShipStats = {
  minDev: number;
  maxDev: number;
  maxHeelDeg: number;
  heightOffset: number;
};

declare global {
  interface Window {
    __shipReady?: boolean;
    __shipStats?: ShipStats;
  }
}

export function createShip(): {
  group: THREE.Group;
  update: (t: number, dt: number) => void;
  /** World position for the camera to chase. */
  position: THREE.Vector3;
  heading: () => number;
} {
  const group = new THREE.Group();

  new GLTFLoader().load('/assets/models/ship-pirate-small.glb', (gltf) => {
    // Kenney's bow points +Z; our ship-local forward is -Z.
    gltf.scene.rotation.y = Math.PI;
    group.add(gltf.scene);
    window.__shipReady = true;
  });

  let heading = 0; // radians, 0 = -Z (into the frame)
  let smoothedY = 0;
  let smoothedPitch = 0;
  let smoothedRoll = 0;
  let firstUpdate = true;

  const stats: ShipStats = {
    minDev: Infinity,
    maxDev: -Infinity,
    maxHeelDeg: 0,
    heightOffset: TUNING.buoyancy.heightOffset,
  };
  window.__shipStats = stats;

  const update = (t: number, dt: number) => {
    const b = TUNING.buoyancy;
    const s = TUNING.ship;

    // --- scripted rudder: snake left-right to show heel -------------------
    const maxYawRate = THREE.MathUtils.degToRad(s.maxYawRateDeg);
    const yawRate = maxYawRate * Math.sin((2 * Math.PI * t) / s.rudderPeriodS);
    heading += yawRate * dt;

    const forward = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    group.position.addScaledVector(forward, s.testSpeed * dt);

    // --- 4-point wave sampling --------------------------------------------
    const p = group.position;
    const bowP = p.clone().addScaledVector(forward, b.sampleHalfLength);
    const sternP = p.clone().addScaledVector(forward, -b.sampleHalfLength);
    const starboardP = p.clone().addScaledVector(right, b.sampleHalfBeam);
    const portP = p.clone().addScaledVector(right, -b.sampleHalfBeam);

    const bowY = sampleWaveHeight(bowP.x, bowP.z, t);
    const sternY = sampleWaveHeight(sternP.x, sternP.z, t);
    const starboardY = sampleWaveHeight(starboardP.x, starboardP.z, t);
    const portY = sampleWaveHeight(portP.x, portP.z, t);

    const waterY = (bowY + sternY + starboardY + portY) / 4;
    // Signs: +rotation.x raises the bow (-Z); +rotation.z raises starboard (+X).
    const targetPitch = Math.atan2(bowY - sternY, 2 * b.sampleHalfLength) * b.pitchScale;
    const targetRoll = Math.atan2(starboardY - portY, 2 * b.sampleHalfBeam) * b.rollScale;

    // --- heel into the scripted turn ---------------------------------------
    const heelDeg =
      s.heelIntoTurnDeg * (yawRate / maxYawRate) * Math.min(s.testSpeed / 4, 1);
    const heel = THREE.MathUtils.degToRad(heelDeg);

    // --- smooth toward targets (heavy-boat lag) -----------------------------
    if (firstUpdate) {
      // Start on the water, not lerping down from y=0.
      smoothedY = waterY + b.heightOffset;
      smoothedPitch = targetPitch;
      smoothedRoll = targetRoll;
      firstUpdate = false;
    }
    const posAlpha = 1 - Math.exp(-b.posLerpRate * dt);
    const rotAlpha = 1 - Math.exp(-b.rotLerpRate * dt);
    smoothedY = THREE.MathUtils.lerp(smoothedY, waterY + b.heightOffset, posAlpha);
    smoothedPitch = THREE.MathUtils.lerp(smoothedPitch, targetPitch, rotAlpha);
    smoothedRoll = THREE.MathUtils.lerp(smoothedRoll, targetRoll + heel, rotAlpha);

    group.position.y = smoothedY;
    group.rotation.set(smoothedPitch, heading, smoothedRoll, 'YXZ');

    // --- stats for the smoke script -----------------------------------------
    const dev = smoothedY - waterY; // should hover near heightOffset
    stats.minDev = Math.min(stats.minDev, dev);
    stats.maxDev = Math.max(stats.maxDev, dev);
    stats.maxHeelDeg = Math.max(stats.maxHeelDeg, Math.abs(heelDeg));
    stats.heightOffset = b.heightOffset;
  };

  return { group, update, position: group.position, heading: () => heading };
}
