import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';

/**
 * M3 sailing model: the boat is a live animal you tend.
 * - sailAmount (canvas set) is the throttle
 * - trim vs the wind is the star interaction (luff ↔ WHUMP)
 * - the rudder answers ~0.7 s late and the hull heels into turns and wind
 * - the anchor is instant down / slow up, and dropping at speed whips the bow
 * Buoyancy (4-point sampling) carries over from M2.
 */

export type SailingState = {
  heading: number; // radians, 0 = -Z
  speed: number; // m/s over ground
  rudderTarget: number; // -1..1 (wheel position)
  rudderActual: number; // lags rudderTarget by sail.rudderLagS
  wheelLocked: boolean;
  sailAmount: number; // 0..1 canvas set
  trimDeg: number; // sail yaw relative to centerline, -70..70
  trimEfficiency: number; // 0..1 computed each frame
  luffing: boolean;
  relWindDeg: number; // signed angle wind-travel vs bow (0 = running exactly)
  anchor: 'up' | 'down' | 'raising';
  anchorProgress: number; // 0..1 while raising
  heelDeg: number;
};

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
    __sailing?: SailingState;
  }
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createShip(): {
  group: THREE.Group;
  state: SailingState;
  update: (t: number, dt: number, windFromAngle: number) => void;
  position: THREE.Vector3;
  /** Called by the whump/surge handler in audio-land; exposed for stations. */
  events: { onWhump: (() => void)[] };
  dropAnchor: () => void;
  startRaising: () => void;
  pauseRaising: () => void;
} {
  const group = new THREE.Group();
  let sailNode: THREE.Object3D | null = null;
  let flagNodes: THREE.Object3D[] = [];
  let sailTopLocal = 4.72; // mesh-local top of the canvas (measured from GLB)

  new GLTFLoader().load('/assets/models/ship-pirate-small.glb', (gltf) => {
    gltf.scene.rotation.y = Math.PI; // Kenney bow is +Z; ours is -Z
    sailNode = gltf.scene.getObjectByName('sail-a') ?? null;
    flagNodes = ['flag-b', 'flag-a']
      .map((n) => gltf.scene.getObjectByName(n))
      .filter((n): n is THREE.Object3D => Boolean(n));
    group.add(gltf.scene);
    window.__shipReady = true;
  });

  const state: SailingState = {
    heading: 0,
    speed: 0,
    rudderTarget: 0,
    rudderActual: 0,
    wheelLocked: false,
    sailAmount: 0,
    trimDeg: 0,
    trimEfficiency: 0,
    luffing: false,
    relWindDeg: 0,
    anchor: 'down', // you begin at rest, riding the hook
    anchorProgress: 0,
    heelDeg: 0,
  };
  window.__sailing = state;

  const stats: ShipStats = {
    minDev: Infinity,
    maxDev: -Infinity,
    maxHeelDeg: 0,
    heightOffset: TUNING.buoyancy.heightOffset,
  };
  window.__shipStats = stats;

  const events = { onWhump: [] as (() => void)[] };

  let smoothedY = 0;
  let smoothedPitch = 0;
  let smoothedRoll = 0;
  let firstUpdate = true;
  let surge = 0; // 0..1 whump surge envelope
  let prevEff = 0;
  let anchorWhip = 0; // radians of yaw impulse remaining

  const update = (t: number, dt: number, windFromAngle: number) => {
    const b = TUNING.buoyancy;
    const s = TUNING.sail;

    // --- wind geometry -----------------------------------------------------
    // Wind travels toward windFromAngle + π. relWind = signed angle between
    // the wind's travel direction and the bow. 0 = dead run, ±π = beating.
    const windTravel = windFromAngle + Math.PI;
    const rel = wrapAngle(windTravel - state.heading);
    state.relWindDeg = THREE.MathUtils.radToDeg(rel);

    // Points of sail: blend running → beam → close-hauled on |rel|.
    const a = Math.abs(rel);
    const half = Math.PI / 2;
    const posMult =
      a <= half
        ? THREE.MathUtils.lerp(s.runningMult, s.beamMult, a / half)
        : THREE.MathUtils.lerp(s.beamMult, s.closeHauledMult, (a - half) / half);

    // Trim: square rig — ideal canvas angle is about half the relative wind.
    const idealTrim = THREE.MathUtils.clamp(
      THREE.MathUtils.radToDeg(rel) / 2,
      -65,
      65,
    );
    const trimErr = Math.abs(state.trimDeg - idealTrim);
    const eff =
      trimErr <= s.trimToleranceDeg
        ? 1
        : Math.max(
            1 -
              ((trimErr - s.trimToleranceDeg) / s.trimFalloffDeg) *
                (1 - s.trimEffFloor),
            s.trimEffFloor,
          );
    state.trimEfficiency = eff;
    state.luffing = state.sailAmount > 0.08 && eff < s.luffBelowEff;

    // WHUMP: trim catches (crossing up through the threshold with canvas set).
    if (
      state.sailAmount > 0.2 &&
      prevEff < s.whumpAboveEff &&
      eff >= s.whumpAboveEff
    ) {
      surge = 1;
      for (const fn of events.onWhump) fn();
    }
    prevEff = eff;
    surge = Math.max(0, surge - dt / s.surgeDecayS);

    // --- anchor --------------------------------------------------------------
    if (state.anchor === 'raising') {
      state.anchorProgress += dt / s.anchorRaiseS;
      if (state.anchorProgress >= 1) {
        state.anchor = 'up';
        state.anchorProgress = 1;
      }
    }
    const anchorFactor =
      state.anchor === 'up' ? 1 : state.anchor === 'raising' ? 0.15 : s.anchorDragMult;

    // --- speed ----------------------------------------------------------------
    const surgeMult = 1 + (s.surgeBoost - 1) * surge;
    const target =
      s.maxSpeed *
      state.sailAmount *
      posMult *
      eff *
      surgeMult *
      (TUNING.wind.speed / 8) *
      anchorFactor;
    const rate = target > state.speed ? s.accelRate : s.decelRate;
    state.speed += (target - state.speed) * (1 - Math.exp(-rate * dt));

    // --- steering ---------------------------------------------------------------
    const lagAlpha = 1 - Math.exp(-dt / Math.max(s.rudderLagS, 0.01));
    state.rudderActual += (state.rudderTarget - state.rudderActual) * lagAlpha;

    const steerage = THREE.MathUtils.clamp(
      state.speed / Math.max(s.minSteerageSpeed * 4, 0.1),
      state.speed > s.minSteerageSpeed ? 0.25 : 0,
      1,
    );
    let yawRate =
      THREE.MathUtils.degToRad(s.maxTurnRateDeg) * state.rudderActual * steerage;

    // Anchor-turn: dropping the hook at speed whips the ship around.
    if (anchorWhip !== 0) {
      const whipStep = anchorWhip * Math.min(dt * 2.2, 1);
      state.heading += whipStep;
      anchorWhip -= whipStep;
      if (Math.abs(anchorWhip) < 0.01) anchorWhip = 0;
    }

    state.heading += yawRate * dt;

    const forward = new THREE.Vector3(
      -Math.sin(state.heading),
      0,
      -Math.cos(state.heading),
    );
    group.position.addScaledVector(forward, state.speed * dt);

    // --- buoyancy (M2) ------------------------------------------------------------
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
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
    const targetPitch =
      Math.atan2(bowY - sternY, 2 * b.sampleHalfLength) * b.pitchScale;
    const targetRoll =
      Math.atan2(starboardY - portY, 2 * b.sampleHalfBeam) * b.rollScale;

    // --- heel: into the turn + away from a beam wind -------------------------------
    const turnHeel =
      s.heelTurnDeg *
      (yawRate / Math.max(THREE.MathUtils.degToRad(s.maxTurnRateDeg), 1e-6)) *
      Math.min(state.speed / s.maxSpeed, 1);
    // Beam wind pushes the masthead downwind: sin(rel) is the beam component,
    // sign gives which side. Heel away from the wind source.
    const windHeel =
      -s.heelWindDeg * Math.sin(rel) * state.sailAmount * eff;
    state.heelDeg = turnHeel + windHeel;
    const heel = THREE.MathUtils.degToRad(state.heelDeg);

    // --- smooth + apply ---------------------------------------------------------------
    if (firstUpdate) {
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
    group.rotation.set(smoothedPitch, state.heading, smoothedRoll, 'YXZ');

    // --- sail & flag visuals --------------------------------------------------------
    if (sailNode) {
      // Trim rotates the yard; note the model is flipped π, so mirror the sign.
      let visTrim = THREE.MathUtils.degToRad(-state.trimDeg);
      if (state.luffing) {
        visTrim += Math.sin(t * 15) * 0.06; // nervous flutter
      }
      sailNode.rotation.y = visTrim;
      // Canvas set: gather the sail up to the yard as it furls.
      const sy = THREE.MathUtils.clamp(state.sailAmount, 0.12, 1);
      sailNode.scale.y = sy;
      sailNode.position.y = 3.13852 + sailTopLocal * (1 - sy);
      if (state.luffing) {
        sailNode.scale.x = 1 + Math.sin(t * 18) * 0.05;
      } else {
        sailNode.scale.x = 1;
      }
    }
    for (const flag of flagNodes) {
      // Stream downwind (relative to the flipped model): flutter included.
      flag.rotation.y =
        wrapAngle(windTravel - state.heading) + Math.PI + Math.sin(t * 6) * 0.15;
    }

    // --- stats -------------------------------------------------------------------------
    const dev = smoothedY - waterY;
    stats.minDev = Math.min(stats.minDev, dev);
    stats.maxDev = Math.max(stats.maxDev, dev);
    stats.maxHeelDeg = Math.max(stats.maxHeelDeg, Math.abs(state.heelDeg));
    stats.heightOffset = b.heightOffset;
  };

  // --- anchor controls (called by the capstan station) ---------------------
  const dropAnchor = () => {
    if (state.anchor !== 'up' && state.anchor !== 'raising') return;
    state.anchor = 'down';
    state.anchorProgress = 0;
    // The anchor-turn: dropped with way on, the bow whips toward the rudder.
    if (state.speed > TUNING.sail.anchorTurnMinSpeed) {
      const side = state.rudderActual !== 0 ? Math.sign(state.rudderActual) : 1;
      anchorWhip =
        THREE.MathUtils.degToRad(TUNING.sail.anchorTurnWhipDeg) *
        side *
        Math.min(state.speed / TUNING.sail.maxSpeed, 1);
    }
  };
  const startRaising = () => {
    // Resumes from wherever the crank was left — interruption costs time, not progress.
    if (state.anchor === 'down') state.anchor = 'raising';
  };
  const pauseRaising = () => {
    if (state.anchor === 'raising') state.anchor = 'down';
  };

  return {
    group,
    state,
    update,
    position: group.position,
    events,
    dropAnchor,
    startRaising,
    pauseRaising,
  };
}

export type Ship = ReturnType<typeof createShip>;
