import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../config/tuning';
import { sampleAttitude } from './waves';
import { createHullDamage, type HullDamage } from './hulldamage';
import type { BurstPool } from './spray';
import type { SoundName } from './audio';

/**
 * The prize (M5): an NPC merchant running a downwind trade lane, riding
 * visibly low when laden. Attacked or crowded, she flees upwind — the
 * counter-move the wind rules grant her. Cripple her rig with chain or thin
 * her crew with grape and she strikes her colors: sails furled, white flag,
 * dead in the water, cargo yours for the winching. Hole her instead and the
 * shared damage component takes her down — cargo floats (sinking is the
 * START of the payoff, never the end).
 */

export type MerchantMode = 'cruising' | 'fleeing' | 'surrendered' | 'sinking' | 'sunk';

declare global {
  interface Window {
    /** Smoke/debug hook: a fresh laden merchant at (x, z). */
    __respawnMerchant?: (x: number, z: number) => void;
    __merchantStats?: () => {
      mode: MerchantMode;
      x: number;
      z: number;
      headingDeg: number;
      speed: number;
      sailHealth: number;
      crew: number;
      flood: number;
      cratesLeft: number;
      crateLocals: { x: number; z: number }[];
    };
  }
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createMerchant(
  effects: {
    smoke: BurstPool;
    play: (name: SoundName, opts?: { volume?: number; delayS?: number }) => void;
  },
  onSunk: (where: THREE.Vector3, cratesLost: number) => void,
): {
  group: THREE.Group;
  update: (t: number, dt: number, windFrom: number, playerPos: THREE.Vector3) => void;
  mode: () => MerchantMode;
  heading: () => number;
  position: THREE.Vector3;
  damage: HullDamage;
  /** Chain into the rig: tears canvas, slows her, pushes her toward striking. */
  onChainRig: () => void;
  /** Grape across the deck: thins the crew. */
  onGrapeDeck: () => void;
  /** Any hit means she knows she's under attack. */
  alarm: () => void;
  sailHealth: () => number;
  crew: () => number;
  /** Winch the crate nearest the avatar's deck position; true if one moved. */
  takeCrateNear: (localX: number, localZ: number) => boolean;
  cratesLeft: () => number;
  crateLocals: () => { x: number; z: number }[];
} {
  const m = TUNING.merchant;
  const group = new THREE.Group();
  group.position.set(m.spawnX, 0, m.spawnZ);

  let mode: MerchantMode = 'cruising';
  let heading = 0;
  let speed = 0;
  let sailHealth = 1;
  let crew = m.crew;
  let surrenderTimer = -1;
  let fleeTack = 0; // ±1, chosen when the flight starts
  let sunkFired = false;

  const sailNodes: THREE.Object3D[] = [];
  const crates: THREE.Object3D[] = [];

  // White flag, hoisted at the strike. A plain plane; flutters in update.
  const strikeFlag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.7),
    new THREE.MeshStandardMaterial({
      color: 0xf4e8d0,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  strikeFlag.position.set(0, 9.4, 0);
  strikeFlag.visible = false;
  group.add(strikeFlag);

  new GLTFLoader().load('/assets/models/ship-medium.glb', (gltf) => {
    gltf.scene.rotation.y = Math.PI; // Kenney bow is +Z; ours is -Z
    gltf.scene.traverse((node) => {
      if (/sail/i.test(node.name)) sailNodes.push(node);
    });
    group.add(gltf.scene);
    (window as unknown as { __merchantReady: boolean }).__merchantReady = true;
  });

  new GLTFLoader().load('/assets/models/crate.glb', (gltf) => {
    // crateSpots is declared below; this callback runs well after module init.
    for (let i = 0; i < m.crates; i++) {
      const crate = gltf.scene.clone(true);
      crate.position.copy(crateSpots[i % crateSpots.length]);
      group.add(crate);
      crates.push(crate);
    }
  });

  const damage = createHullDamage(group, { deckY: m.deckY }, effects);

  const crateSpots = [
    new THREE.Vector3(0.85, m.deckY, 1.6),
    new THREE.Vector3(-0.85, m.deckY, 1.6),
    new THREE.Vector3(0, m.deckY, -1.9),
  ];
  window.__respawnMerchant = (x, z) => {
    damage.reset();
    mode = 'cruising';
    heading = 0;
    speed = 0;
    sailHealth = 1;
    crew = m.crew;
    surrenderTimer = -1;
    fleeTack = 0;
    sunkFired = false;
    strikeFlag.visible = false;
    group.position.set(x, 0, z);
    firstUpdate = true;
    crates.forEach((c, i) => {
      c.position.copy(crateSpots[i % crateSpots.length]);
      if (c.parent !== group) group.add(c);
    });
  };

  const strike = () => {
    if (mode === 'surrendered' || mode === 'sinking' || mode === 'sunk') return;
    if (surrenderTimer < 0) surrenderTimer = m.surrenderDelayS;
  };

  const alarm = () => {
    if (mode === 'cruising') {
      mode = 'fleeing';
      fleeTack = 0; // pick on the first fleeing update
    }
  };

  const onChainRig = () => {
    sailHealth = Math.max(0, sailHealth - m.sailHitDamage);
    alarm();
    if (sailHealth < m.crippledBelow) strike(); // can't run — strike colors
  };

  const onGrapeDeck = () => {
    crew = Math.max(0, crew - 1);
    alarm();
    if (crew <= 1) strike();
  };

  let smoothedY = 0;
  let smoothedPitch = 0;
  let smoothedRoll = 0;
  let firstUpdate = true;

  window.__merchantStats = () => ({
    mode,
    x: group.position.x,
    z: group.position.z,
    headingDeg: THREE.MathUtils.radToDeg(heading),
    speed,
    sailHealth,
    crew,
    flood: damage.flood(),
    cratesLeft: crates.filter((c) => c.parent === group).length,
    crateLocals: crates
      .filter((c) => c.parent === group)
      .map((c) => ({ x: c.position.x, z: c.position.z })),
  });

  const update = (
    t: number,
    dt: number,
    windFrom: number,
    playerPos: THREE.Vector3,
  ) => {
    damage.update(t, dt);

    // Damage states flow into behavior.
    if (damage.state() === 'sinking' && mode !== 'sinking' && mode !== 'sunk') {
      mode = 'sinking';
    }
    if (damage.state() === 'sunk' && mode !== 'sunk') {
      mode = 'sunk';
      if (!sunkFired) {
        sunkFired = true;
        const lost = crates.filter((c) => c.parent === group).length;
        for (const c of crates) if (c.parent === group) c.removeFromParent();
        onSunk(group.position.clone(), lost);
      }
      return;
    }
    if (mode === 'sunk') return;

    // The strike takes a moment — she fights the helm, then gives it up.
    if (surrenderTimer >= 0 && mode !== 'sinking') {
      surrenderTimer -= dt;
      if (surrenderTimer < 0) {
        mode = 'surrendered';
        strikeFlag.visible = true;
      }
    }

    // Pirates crowding her lane send her upwind even before the first shot.
    const distToPlayer = group.position.distanceTo(playerPos);
    if (mode === 'cruising' && distToPlayer < m.fleeAtDist) alarm();

    // --- helm ---------------------------------------------------------------
    const windTravel = windFrom + Math.PI;
    let desired = heading;
    if (mode === 'cruising') {
      desired = windTravel; // the downwind lane
    } else if (mode === 'fleeing') {
      if (fleeTack === 0) {
        // Keep the tack she's closer to — no pointless jibe under fire.
        const off = wrapAngle(heading - windFrom);
        fleeTack = off >= 0 ? 1 : -1;
      }
      desired = windFrom + fleeTack * THREE.MathUtils.degToRad(m.fleeCloseHauledDeg);
    }
    const crewMult = 0.4 + 0.6 * (crew / m.crew);
    const maxTurn = THREE.MathUtils.degToRad(m.turnRateDeg) * crewMult * dt;
    heading += THREE.MathUtils.clamp(wrapAngle(desired - heading), -maxTurn, maxTurn);

    // --- canvas -------------------------------------------------------------
    const rel = wrapAngle(windTravel - heading);
    const a = Math.abs(rel);
    const half = Math.PI / 2;
    const s = TUNING.sail;
    const posMult =
      a <= half
        ? THREE.MathUtils.lerp(s.runningMult, s.beamMult, a / half)
        : THREE.MathUtils.lerp(s.beamMult, s.closeHauledMult, (a - half) / half);
    const sailMult = Math.max(sailHealth, 0.15);
    const stopped = mode === 'surrendered' || mode === 'sinking';
    const target = stopped
      ? 0
      : m.maxSpeed * m.ladenSpeedMult * posMult * sailMult * (TUNING.wind.speed / 8);
    const rate = target > speed ? m.accelRate : 0.7;
    speed += (target - speed) * (1 - Math.exp(-rate * dt));

    const forward = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    group.position.addScaledVector(forward, speed * dt);

    // --- ride ---------------------------------------------------------------
    const att = sampleAttitude(
      group.position.x,
      group.position.z,
      heading,
      m.halfLength,
      m.halfBeam,
      t,
    );
    const targetY =
      att.waterY + m.draft - m.ladenExtraDraft - damage.floodDraft();
    const targetRoll = att.roll + damage.listRad();
    if (firstUpdate) {
      smoothedY = targetY;
      smoothedPitch = att.pitch;
      smoothedRoll = targetRoll;
      firstUpdate = false;
    }
    const alpha = 1 - Math.exp(-2.0 * dt);
    smoothedY = THREE.MathUtils.lerp(smoothedY, targetY, alpha);
    smoothedPitch = THREE.MathUtils.lerp(smoothedPitch, att.pitch, alpha);
    smoothedRoll = THREE.MathUtils.lerp(smoothedRoll, targetRoll, alpha);
    group.position.y = smoothedY;
    group.rotation.set(smoothedPitch, heading, smoothedRoll, 'YXZ');

    // --- canvas visuals: torn by chain, furled at the strike -----------------
    const canvasSet = stopped ? 0.15 : 0.3 + 0.7 * sailHealth;
    for (const sail of sailNodes) {
      sail.scale.y = canvasSet;
      if (sailHealth < 1 && !stopped) {
        sail.scale.x = 1 + Math.sin(t * 14 + sail.id) * 0.06 * (1 - sailHealth);
      }
    }
    if (strikeFlag.visible) {
      strikeFlag.rotation.y = wrapAngle(windTravel - heading) + Math.sin(t * 5) * 0.2;
    }
  };

  return {
    group,
    update,
    mode: () => mode,
    heading: () => heading,
    position: group.position,
    damage,
    onChainRig,
    onGrapeDeck,
    alarm,
    sailHealth: () => sailHealth,
    crew: () => crew,
    takeCrateNear: (localX, localZ) => {
      let best: THREE.Object3D | null = null;
      let bestD = 1.8;
      for (const c of crates) {
        if (c.parent !== group) continue;
        const d = Math.hypot(c.position.x - localX, c.position.z - localZ);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (!best) return false;
      best.removeFromParent();
      return true;
    },
    cratesLeft: () => crates.filter((c) => c.parent === group).length,
    crateLocals: () =>
      crates
        .filter((c) => c.parent === group)
        .map((c) => ({ x: c.position.x, z: c.position.z })),
  };
}

export type Merchant = ReturnType<typeof createMerchant>;
