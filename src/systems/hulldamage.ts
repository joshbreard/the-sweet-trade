import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';
import type { BurstPool } from './spray';
import type { Input } from './input';
import type { Avatar } from './avatar';
import type { SoundName } from './audio';

/**
 * The damage-as-process component (DESIGN): holes, flooding, list, settle,
 * slide-under — plus the plank-hammer and bucket-bail verbs for whoever is
 * standing on the deck. Hosted by any floating hull (M4 hulk, M5 merchant;
 * the player ship when someone shoots back).
 */

export type HullState = 'afloat' | 'sinking' | 'sunk';

type Hole = {
  local: THREE.Vector3;
  patched: boolean;
  hammerHits: number;
  marker: THREE.Mesh;
};

const markerGeometry = new THREE.CircleGeometry(0.34, 14);
const holeMaterial = new THREE.MeshBasicMaterial({ color: 0x140b06, side: THREE.DoubleSide });
const patchMaterial = new THREE.MeshStandardMaterial({
  color: 0x8a6a48,
  roughness: 0.9,
  side: THREE.DoubleSide,
});

export function createHullDamage(
  host: THREE.Group,
  dims: { deckY: number },
  effects: {
    smoke: BurstPool;
    play: (name: SoundName, opts?: { volume?: number; delayS?: number }) => void;
  },
): {
  update: (t: number, dt: number) => void;
  addHoleLocal: (local: THREE.Vector3) => void;
  repairUpdate: (dt: number, input: Input, avatar: Avatar) => { prompt: string; hint: string };
  /** Back to sound and dry — for respawning hosts. */
  reset: () => void;
  /** Extra draft from flooding + the final slide-under, meters. */
  floodDraft: () => number;
  /** Smoothed list toward the wounded side, radians (host adds to roll). */
  listRad: () => number;
  flood: () => number;
  state: () => HullState;
  holeInfo: () => { x: number; z: number; patched: boolean }[];
  openHoles: () => number;
  submergedOpenHoles: () => number;
} {
  const holes: Hole[] = [];
  let flood = 0;
  let state: HullState = 'afloat';
  let sinkProgress = 0;
  let listSmoothed = 0;
  let smokeClock = 0;
  let bailClock = 0;
  let lastT = 0;

  const worldPos = new THREE.Vector3();
  const countSubmergedOpen = (t: number): number => {
    let n = 0;
    for (const hole of holes) {
      if (hole.patched) continue;
      worldPos.copy(hole.local).applyMatrix4(host.matrixWorld);
      const waterAt =
        sampleWaveHeight(worldPos.x, worldPos.z, t) + TUNING.damage.floodSplashMargin;
      if (worldPos.y < waterAt) n += 1;
    }
    return n;
  };

  const addHoleLocal = (local: THREE.Vector3) => {
    const marker = new THREE.Mesh(markerGeometry, holeMaterial);
    marker.position.copy(local);
    marker.rotation.y = local.x >= 0 ? Math.PI / 2 : -Math.PI / 2;
    marker.position.x += Math.sign(local.x) * 0.06; // sit just proud of the planks
    host.add(marker);
    holes.push({ local: local.clone(), patched: false, hammerHits: 0, marker });
  };

  const update = (t: number, dt: number) => {
    const d = TUNING.damage;
    lastT = t;

    if (state === 'afloat') {
      flood += countSubmergedOpen(t) * d.floodPerHoleS * dt;
      flood = THREE.MathUtils.clamp(flood, 0, 1);
      if (flood >= 1) state = 'sinking';
    } else if (state === 'sinking') {
      sinkProgress += dt / d.sinkDescentS;
      if (sinkProgress >= 1) {
        state = 'sunk';
        host.visible = false;
      }
    }

    // List toward the flooded side: signed sum of open-hole sides.
    let sideBias = 0;
    for (const hole of holes) if (!hole.patched) sideBias += Math.sign(hole.local.x);
    sideBias = THREE.MathUtils.clamp(sideBias / 2, -1, 1);
    const targetList =
      THREE.MathUtils.degToRad(d.listMaxDeg) * sideBias * (flood + sinkProgress * 0.8);
    listSmoothed += (targetList - listSmoothed) * Math.min(dt * 1.2, 1);

    // Distress smoke once flooding is serious.
    if (state !== 'sunk' && flood > d.smokeAboveFlood) {
      smokeClock -= dt;
      if (smokeClock <= 0) {
        smokeClock = 0.5;
        const origin = host.position.clone().add(new THREE.Vector3(0, dims.deckY + 1.2, 0));
        effects.smoke.burstAt(t, origin, new THREE.Vector3(0, 1, 0), 0.25);
      }
    }
  };

  const repairUpdate = (
    dt: number,
    input: Input,
    avatar: Avatar,
  ): { prompt: string; hint: string } => {
    const d = TUNING.damage;
    if (state !== 'afloat') return { prompt: '', hint: '' };
    const ap = avatar.localPosition();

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
        effects.play('hammer');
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
          effects.play('bail');
        }
        return { prompt: 'Bailing…', hint: 'Space — keep bailing · walk to a hole to patch it' };
      }
      return { prompt: 'Hold Space — bail the hold', hint: 'The water is rising' };
    }

    return { prompt: '', hint: '' };
  };

  return {
    update,
    addHoleLocal,
    repairUpdate,
    /** Back to sound and dry — for respawning hosts. */
    reset: () => {
      for (const hole of holes) hole.marker.removeFromParent();
      holes.length = 0;
      flood = 0;
      state = 'afloat';
      sinkProgress = 0;
      listSmoothed = 0;
      host.visible = true;
    },
    floodDraft: () => flood * TUNING.damage.sinkDepthM + sinkProgress * 6,
    listRad: () => listSmoothed,
    flood: () => flood,
    state: () => state,
    holeInfo: () =>
      holes.map((x) => ({ x: x.local.x, z: x.local.z, patched: x.patched })),
    openHoles: () => holes.filter((x) => !x.patched).length,
    submergedOpenHoles: () => countSubmergedOpen(lastT),
  };
}

export type HullDamage = ReturnType<typeof createHullDamage>;
