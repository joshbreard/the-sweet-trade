import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';
import type { SoundName } from './audio';

/**
 * Cargo (M5): the hold (crates + gold), the visible crate stack on the
 * sloop's deck, and crates bobbing free after a sink — sinking is the start
 * of the payoff. We score cargo STOLEN, not sunk: gold only exists once
 * crates are hauled aboard and sold.
 */

declare global {
  interface Window {
    __cargoStats?: () => {
      crates: number;
      gold: number;
      floating: { x: number; z: number }[];
    };
  }
}

export function createCargo(
  shipGroup: THREE.Group,
  play: (name: SoundName, opts?: { volume?: number; delayS?: number }) => void,
): {
  group: THREE.Group; // world-space floating crates
  update: (t: number, dt: number, windTravelDir: THREE.Vector3) => void;
  spawnFloating: (center: THREE.Vector3, n: number) => void;
  /** Nearest floating crate within pickup range of the ship, or null. */
  nearestFloating: (shipPos: THREE.Vector3) => THREE.Object3D | null;
  haulAboard: (crate: THREE.Object3D) => void;
  addCrate: () => void;
  sell: () => number; // gold earned
  crates: () => number;
  gold: () => number;
} {
  const group = new THREE.Group();
  const floating: THREE.Object3D[] = [];
  const deckStack: THREE.Object3D[] = [];
  let crateTemplate: THREE.Object3D | null = null;
  let crates = 0;
  let gold = 0;

  new GLTFLoader().load('/assets/models/crate.glb', (gltf) => {
    crateTemplate = gltf.scene;
  });

  // Visible plunder: crates stack on the sloop's afterdeck as they come aboard.
  const DECK_SPOTS = [
    new THREE.Vector3(-0.9, 1.55, 1.1),
    new THREE.Vector3(0.9, 1.55, 1.4),
    new THREE.Vector3(-0.4, 1.55, 0.2),
    new THREE.Vector3(0.55, 1.55, -0.2),
  ];
  const refreshDeckStack = () => {
    if (!crateTemplate) return;
    while (deckStack.length < Math.min(crates, DECK_SPOTS.length)) {
      const crate = crateTemplate.clone(true);
      crate.scale.setScalar(0.8); // the sloop's deck is a tight fit
      crate.position.copy(DECK_SPOTS[deckStack.length]);
      shipGroup.add(crate);
      deckStack.push(crate);
    }
    while (deckStack.length > Math.min(crates, DECK_SPOTS.length)) {
      deckStack.pop()!.removeFromParent();
    }
  };

  window.__cargoStats = () => ({
    crates,
    gold,
    floating: floating.map((f) => ({ x: f.position.x, z: f.position.z })),
  });

  const update = (t: number, dt: number, windTravelDir: THREE.Vector3) => {
    for (const crate of floating) {
      // Bob on the sea and drift slowly downwind.
      crate.position.addScaledVector(windTravelDir, 0.25 * dt);
      crate.position.y =
        sampleWaveHeight(crate.position.x, crate.position.z, t) - 0.1;
      crate.rotation.y += dt * 0.15;
      crate.rotation.z = Math.sin(t * 1.2 + crate.id) * 0.12;
    }
    refreshDeckStack();
  };

  return {
    group,
    update,
    spawnFloating: (center, n) => {
      if (!crateTemplate) return;
      for (let i = 0; i < n; i++) {
        const crate = crateTemplate.clone(true);
        const angle = (i / n) * Math.PI * 2;
        crate.position.set(
          center.x + Math.cos(angle) * (2 + Math.random() * 3),
          0,
          center.z + Math.sin(angle) * (2 + Math.random() * 3),
        );
        group.add(crate);
        floating.push(crate);
      }
    },
    nearestFloating: (shipPos) => {
      let best: THREE.Object3D | null = null;
      let bestD = TUNING.cargo.pickupRadius;
      for (const crate of floating) {
        const d = Math.hypot(crate.position.x - shipPos.x, crate.position.z - shipPos.z);
        if (d < bestD) {
          bestD = d;
          best = crate;
        }
      }
      return best;
    },
    haulAboard: (crate) => {
      const i = floating.indexOf(crate);
      if (i < 0) return;
      floating.splice(i, 1);
      crate.removeFromParent();
      crates += 1;
    },
    addCrate: () => {
      crates += 1;
    },
    sell: () => {
      if (crates === 0) return 0;
      const earned = crates * TUNING.freeport.pricePerCrate;
      gold += earned;
      crates = 0;
      play('coin');
      return earned;
    },
    crates: () => crates,
    gold: () => gold,
  };
}

export type Cargo = ReturnType<typeof createCargo>;
