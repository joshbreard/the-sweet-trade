import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../config/tuning';
import { sampleAttitude } from './waves';
import { createHullDamage, type HullState } from './hulldamage';
import type { BurstPool } from './spray';
import type { Input } from './input';
import type { Avatar } from './avatar';
import type { SoundName } from './audio';

/**
 * The target dummy: an anchored, de-rigged merchant hull hosting the shared
 * damage-as-process component (src/systems/hulldamage.ts). Kept beyond M4 as
 * gunnery practice off the anchorage.
 */

declare global {
  interface Window {
    __hulkStats?: () => {
      state: HullState;
      flood: number;
      holes: number;
      openHoles: number;
      submergedOpenHoles: number;
      listDeg: number;
      holePositions: { x: number; z: number; patched: boolean }[];
    };
  }
}

export function createHulk(
  smoke: BurstPool,
  playSound: (name: SoundName, opts?: { volume?: number; delayS?: number }) => void,
): {
  group: THREE.Group;
  update: (t: number, dt: number) => void;
  addHoleLocal: (local: THREE.Vector3) => void;
  repairUpdate: (dt: number, input: Input, avatar: Avatar) => { prompt: string; hint: string };
  flood: () => number;
  state: () => HullState;
  position: THREE.Vector3;
  heading: number;
} {
  const h = TUNING.hulk;
  const group = new THREE.Group();
  const heading = THREE.MathUtils.degToRad(h.headingDeg);
  group.position.set(h.x, 0, h.z);

  new GLTFLoader().load('/assets/models/ship-medium.glb', (gltf) => {
    gltf.scene.rotation.y = Math.PI; // Kenney bow is +Z; ours is -Z
    // De-rig her: a stripped hulk reads as a target, not a crewed ship.
    // (Match by traversal — node names don't always mirror mesh names.)
    const rigging: THREE.Object3D[] = [];
    gltf.scene.traverse((node) => {
      if (/sail|flag/i.test(node.name)) rigging.push(node);
    });
    for (const node of rigging) node.removeFromParent();
    group.add(gltf.scene);
    (window as unknown as { __hulkReady: boolean }).__hulkReady = true;
  });

  const damage = createHullDamage(group, { deckY: h.deckY }, { smoke, play: playSound });

  let smoothedY = 0;
  let smoothedPitch = 0;
  let smoothedRoll = 0;
  let firstUpdate = true;

  window.__hulkStats = () => ({
    state: damage.state(),
    flood: damage.flood(),
    holes: damage.holeInfo().length,
    openHoles: damage.openHoles(),
    submergedOpenHoles: damage.submergedOpenHoles(),
    listDeg: THREE.MathUtils.radToDeg(damage.listRad()),
    holePositions: damage.holeInfo(),
  });

  const update = (t: number, dt: number) => {
    damage.update(t, dt);

    const att = sampleAttitude(
      group.position.x,
      group.position.z,
      heading,
      h.halfLength,
      h.halfBeam,
      t,
    );
    const targetY = att.waterY + h.draft - damage.floodDraft();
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
  };

  return {
    group,
    update,
    addHoleLocal: damage.addHoleLocal,
    repairUpdate: damage.repairUpdate,
    flood: damage.flood,
    state: damage.state,
    position: group.position,
    heading,
  };
}

export type Hulk = ReturnType<typeof createHulk>;
