import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { swellState } from './waves';
import type { Ship } from './ship';

/**
 * Periodic big swells (DESIGN): every 45–90 s a long wave packet rolls in
 * from upwind. Plow straight into it and it bursts over the bow — spray,
 * hull shudder, ~30% speed bleed, an avatar stagger. Quarter into it and you
 * ride over clean. Empty ocean stays a slalom read.
 */
declare global {
  interface Window {
    __forceSwell?: () => void;
    __swellHits?: number;
  }
}

export function createSwellEvents(
  ship: Ship,
  hooks: {
    onBurst: (bowWorld: THREE.Vector3) => void; // spray + audio + camera shudder
    onStagger: () => void;
  },
): { update: (t: number, dt: number, windFromAngle: number) => void; shudder: () => number } {
  let nextAt = 20; // first swell comes early so the mechanic teaches itself
  let activeUntil = -1;
  let travelAngle = 0; // direction the packet travels (radians)
  let speed = 0;
  let hitDone = false;
  let shudderRemaining = 0;

  window.__swellHits = 0;
  window.__forceSwell = () => {
    nextAt = -Infinity;
  };

  const spawn = (t: number, windFromAngle: number) => {
    const sw = TUNING.swell;
    travelAngle = windFromAngle + Math.PI; // rolls downwind
    const k = (2 * Math.PI) / sw.wavelength;
    speed = Math.sqrt(9.81 / k) * TUNING.ocean.waveSpeedMul;

    swellState.amp = sw.amplitude;
    swellState.wavelength = sw.wavelength;
    swellState.sigma = sw.sigma;
    // Travel direction as a plane direction vector.
    swellState.dirX = -Math.sin(travelAngle);
    swellState.dirZ = -Math.cos(travelAngle);
    // Start the packet upwind of the ship and let it roll through.
    const shipProj =
      swellState.dirX * ship.position.x + swellState.dirZ * ship.position.z;
    swellState.center = shipProj - sw.spawnDist;

    const travelTime = (sw.spawnDist * 2.2) / speed;
    activeUntil = t + travelTime;
    hitDone = false;
  };

  const update = (t: number, dt: number, windFromAngle: number) => {
    const sw = TUNING.swell;
    shudderRemaining = Math.max(0, shudderRemaining - dt);

    if (activeUntil < 0 || t > activeUntil) {
      if (swellState.amp > 0) {
        swellState.amp = Math.max(0, swellState.amp - dt * 0.8); // fade out
      }
      if (t > nextAt && activeUntil < t) {
        spawn(t, windFromAngle);
        nextAt = t + sw.minIntervalS + Math.random() * (sw.maxIntervalS - sw.minIntervalS);
      }
      return;
    }

    swellState.center += speed * dt;

    // Has the crest reached the ship?
    const shipProj =
      swellState.dirX * ship.position.x + swellState.dirZ * ship.position.z;
    const dist = Math.abs(shipProj - swellState.center);
    if (!hitDone && dist < sw.sigma * 0.4) {
      hitDone = true;
      // Angle between the bow and the oncoming swell (packet travels toward
      // the ship from upwind; head-on means bow points INTO the travel).
      const bowAngle = ship.state.heading;
      const oncoming = travelAngle + Math.PI;
      const rel = Math.abs(
        Math.atan2(Math.sin(bowAngle - oncoming), Math.cos(bowAngle - oncoming)),
      );
      const headOn = rel < THREE.MathUtils.degToRad(sw.headOnDeg);
      if (headOn && ship.state.speed > 1.5) {
        ship.state.speed *= sw.speedBleed;
        shudderRemaining = sw.shudderS;
        window.__swellHits = (window.__swellHits ?? 0) + 1;
        const forward = new THREE.Vector3(
          -Math.sin(ship.state.heading),
          0,
          -Math.cos(ship.state.heading),
        );
        const bow = ship.position
          .clone()
          .addScaledVector(forward, TUNING.buoyancy.sampleHalfLength + 0.5);
        bow.y = ship.position.y + 1.4;
        hooks.onBurst(bow);
        hooks.onStagger();
      }
    }
  };

  return {
    update,
    /** 0..1 shudder envelope for the camera. */
    shudder: () =>
      TUNING.swell.shudderS > 0
        ? Math.max(0, shudderRemaining / TUNING.swell.shudderS)
        : 0,
  };
}
