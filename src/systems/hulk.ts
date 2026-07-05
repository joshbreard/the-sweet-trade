import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';
import type { BurstPool } from './spray';
import type { Input } from './input';
import type { Avatar } from './avatar';
import type { SoundName } from './audio';

/**
 * The target dummy: an anchored, de-rigged merchant hull that takes the M4
 * damage model. Sinking is a process, not an HP bar (DESIGN): every ball
 * strike opens a hole; holes under the waterline flood the hold; flooding
 * makes her ride lower and list, which puts MORE holes under — the doom
 * spiral you fight with planks and a bucket. The same component carries over
 * to the player ship and the merchant at M5.
 */

export type Hole = {
  local: THREE.Vector3; // on the hull side, hulk-local space
  patched: boolean;
  hammerHits: number;
  marker: THREE.Mesh;
};

type HulkState = 'afloat' | 'sinking' | 'sunk';

declare global {
  interface Window {
    __hulkStats?: () => {
      state: HulkState;
      flood: number;
      holes: number;
      openHoles: number;
      submergedOpenHoles: number;
      listDeg: number;
      holePositions: { x: number; z: number; patched: boolean }[];
    };
  }
}

const markerGeometry = new THREE.CircleGeometry(0.34, 14);
const holeMaterial = new THREE.MeshBasicMaterial({ color: 0x140b06, side: THREE.DoubleSide });
const patchMaterial = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9, side: THREE.DoubleSide });

export function createHulk(
  smoke: BurstPool,
  playSound: (name: SoundName, opts?: { volume?: number; delayS?: number }) => void,
): {
  group: THREE.Group;
  update: (t: number, dt: number) => void;
  addHoleLocal: (local: THREE.Vector3) => void;
  /** Repair verbs while the avatar stands on this deck. Returns HUD strings. */
  repairUpdate: (dt: number, input: Input, avatar: Avatar) => { prompt: string; hint: string };
  flood: () => number;
  state: () => HulkState;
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

  const holes: Hole[] = [];
  let flood = 0;
  let state: HulkState = 'afloat';
  let sinkProgress = 0; // 0..1 during the final slide-under
  let listSmoothed = 0;
  let smokeClock = 0;
  let bailClock = 0;
  let smoothedY = 0;
  let smoothedPitch = 0;
  let smoothedRoll = 0;
  let firstUpdate = true;
  let currentListDeg = 0;
  let lastT = 0; // game clock, so stats sample the same sea as update()

  window.__hulkStats = () => ({
    state,
    flood,
    holes: holes.length,
    openHoles: holes.filter((x) => !x.patched).length,
    submergedOpenHoles: countSubmergedOpen(lastT),
    listDeg: currentListDeg,
    holePositions: holes.map((x) => ({
      x: x.local.x,
      z: x.local.z,
      patched: x.patched,
    })),
  });

  const worldPos = new THREE.Vector3();
  const countSubmergedOpen = (t: number): number => {
    let n = 0;
    for (const hole of holes) {
      if (hole.patched) continue;
      worldPos.copy(hole.local).applyMatrix4(group.matrixWorld);
      const waterAt =
        sampleWaveHeight(worldPos.x, worldPos.z, t) + TUNING.damage.floodSplashMargin;
      if (worldPos.y < waterAt) n += 1;
    }
    return n;
  };

  const addHoleLocal = (local: THREE.Vector3) => {
    const marker = new THREE.Mesh(markerGeometry, holeMaterial);
    marker.position.copy(local);
    // Face outward from the hull side.
    marker.rotation.y = local.x >= 0 ? Math.PI / 2 : -Math.PI / 2;
    marker.position.x += Math.sign(local.x) * 0.06; // sit just proud of the planks
    group.add(marker);
    holes.push({ local: local.clone(), patched: false, hammerHits: 0, marker });
  };

  const update = (t: number, dt: number) => {
    const d = TUNING.damage;
    lastT = t;

    // --- flooding ------------------------------------------------------------
    if (state === 'afloat') {
      flood += countSubmergedOpen(t) * d.floodPerHoleS * dt;
      flood = THREE.MathUtils.clamp(flood, 0, 1);
      if (flood >= 1) state = 'sinking';
    } else if (state === 'sinking') {
      sinkProgress += dt / d.sinkDescentS;
      if (sinkProgress >= 1) {
        state = 'sunk';
        group.visible = false;
      }
    }

    // --- ride height: 4-point buoyancy, minus flood draft ---------------------
    const fwd = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const p = group.position;
    const bowY = sampleWaveHeight(p.x + fwd.x * h.halfLength, p.z + fwd.z * h.halfLength, t);
    const sternY = sampleWaveHeight(p.x - fwd.x * h.halfLength, p.z - fwd.z * h.halfLength, t);
    const stbdY = sampleWaveHeight(p.x + right.x * h.halfBeam, p.z + right.z * h.halfBeam, t);
    const portY = sampleWaveHeight(p.x - right.x * h.halfBeam, p.z - right.z * h.halfBeam, t);
    const waterY = (bowY + sternY + stbdY + portY) / 4;

    const floodDraft = flood * d.sinkDepthM + sinkProgress * 6; // the slide under
    const targetY = waterY + h.draft - floodDraft;
    const targetPitch = Math.atan2(bowY - sternY, 2 * h.halfLength);

    // List toward the flooded side: signed sum of open-hole sides.
    let sideBias = 0;
    for (const hole of holes) if (!hole.patched) sideBias += Math.sign(hole.local.x);
    sideBias = THREE.MathUtils.clamp(sideBias / 2, -1, 1);
    const targetList =
      THREE.MathUtils.degToRad(d.listMaxDeg) * sideBias * (flood + sinkProgress * 0.8);
    listSmoothed += (targetList - listSmoothed) * Math.min(dt * 1.2, 1);
    currentListDeg = THREE.MathUtils.radToDeg(listSmoothed);
    const targetRoll = Math.atan2(stbdY - portY, 2 * h.halfBeam) + listSmoothed;

    if (firstUpdate) {
      smoothedY = targetY;
      smoothedPitch = targetPitch;
      smoothedRoll = targetRoll;
      firstUpdate = false;
    }
    const alpha = 1 - Math.exp(-2.0 * dt);
    smoothedY = THREE.MathUtils.lerp(smoothedY, targetY, alpha);
    smoothedPitch = THREE.MathUtils.lerp(smoothedPitch, targetPitch, alpha);
    smoothedRoll = THREE.MathUtils.lerp(smoothedRoll, targetRoll, alpha);
    group.position.y = smoothedY;
    group.rotation.set(smoothedPitch, heading, smoothedRoll, 'YXZ');

    // --- distress smoke once flooding is serious -------------------------------
    if (state !== 'sunk' && flood > d.smokeAboveFlood) {
      smokeClock -= dt;
      if (smokeClock <= 0) {
        smokeClock = 0.5;
        const origin = group.position.clone().add(new THREE.Vector3(0, h.deckY + 1.2, 0));
        smoke.burstAt(t, origin, new THREE.Vector3(0, 1, 0), 0.25);
      }
    }
  };

  // --- repair verbs (avatar stands on this deck) ------------------------------
  const repairUpdate = (
    dt: number,
    input: Input,
    avatar: Avatar,
  ): { prompt: string; hint: string } => {
    const d = TUNING.damage;
    if (state !== 'afloat') return { prompt: '', hint: '' };
    const ap = avatar.localPosition();

    // Nearest open hole within arm's reach (deck-plan distance).
    let target: Hole | null = null;
    let bestD = 1.6;
    for (const hole of holes) {
      if (hole.patched) continue;
      const dist = Math.hypot(ap.x - hole.local.x, ap.z - hole.local.z);
      if (dist < bestD) {
        bestD = dist;
        target = hole;
      }
    }

    if (target) {
      if (input.consume('KeyE')) {
        target.hammerHits += 1;
        playSound('hammer');
        if (target.hammerHits >= d.hammerHitsToPatch) {
          target.patched = true;
          target.marker.material = patchMaterial;
        }
      }
      return {
        prompt: `E — Hammer planks (${target.hammerHits}/${d.hammerHitsToPatch})`,
        hint: 'Patch the hole before the sea wins',
      };
    }

    if (flood > 0.02) {
      if (input.down('Space')) {
        flood = Math.max(0, flood - d.bailPerS * dt);
        bailClock -= dt;
        if (bailClock <= 0) {
          bailClock = 0.9;
          playSound('bail');
        }
        return { prompt: 'Bailing…', hint: 'Space — keep bailing · walk to a hole to patch it' };
      }
      return { prompt: 'Hold Space — bail the hold', hint: 'The water is rising' };
    }

    return { prompt: '', hint: '' };
  };

  return {
    group,
    update,
    addHoleLocal,
    repairUpdate,
    flood: () => flood,
    state: () => state,
    position: group.position,
    heading,
  };
}

export type Hulk = ReturnType<typeof createHulk>;
