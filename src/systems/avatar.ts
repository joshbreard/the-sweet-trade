import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import type { Input } from './input';

/**
 * The player: a chunky placeholder pirate built from primitives (the Kenney
 * pirate kit ships no characters — swap for a proper model later, noted in
 * docs/LOG.md). Lives as a child of the ship group, so the deck carries them;
 * movement is in ship-local space, clamped to the deck.
 */
export type DeckBounds = {
  deckY: number;
  halfWidth: number;
  minZ: number;
  maxZ: number;
};

export function createAvatar(input: Input): {
  group: THREE.Group;
  update: (t: number, dt: number, movementLocked: boolean) => void;
  stagger: () => void;
  localPosition: () => THREE.Vector3;
  setLocalPosition: (x: number, z: number) => void;
  /** Step onto another deck (M4 hulk repair; M5 boarding). Re-parents. */
  attachTo: (deck: THREE.Group, bounds: DeckBounds) => void;
} {
  const group = new THREE.Group();

  // Chunky pirate: boots/coat/head/hat, palette from DESIGN tokens.
  const coat = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.26, 0.62, 4, 10),
    new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.9 }),
  );
  coat.position.y = 0.75;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.8 }),
  );
  head.position.y = 1.38;
  const hat = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.22, 10),
    new THREE.MeshStandardMaterial({ color: 0xb33a2b, roughness: 0.85 }),
  );
  hat.position.y = 1.58;
  const sash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf4e8d0, roughness: 0.85 }),
  );
  sash.position.y = 0.98;
  group.add(coat, head, hat, sash);

  group.position.set(0.6, TUNING.avatar.deckY, 1.8); // start near the wheel

  // Live bounds of whichever deck we stand on (sloop by default).
  let bounds: DeckBounds = {
    get deckY() {
      return TUNING.avatar.deckY;
    },
    get halfWidth() {
      return TUNING.avatar.deckHalfWidth;
    },
    get minZ() {
      return TUNING.avatar.deckMinZ;
    },
    get maxZ() {
      return TUNING.avatar.deckMaxZ;
    },
  };

  let staggerRemaining = 0;
  let bobPhase = 0;

  const update = (_t: number, dt: number, movementLocked: boolean) => {
    const av = TUNING.avatar;
    group.position.y = bounds.deckY;

    if (staggerRemaining > 0) {
      staggerRemaining -= dt;
      // Small helpless shuffle while staggered.
      group.position.x += (Math.random() - 0.5) * 0.6 * dt;
      group.position.z += (Math.random() - 0.5) * 0.6 * dt;
    } else if (!movementLocked) {
      // WASD in ship-local axes (camera rides astern, so W = toward the bow).
      let mx = 0;
      let mz = 0;
      if (input.down('KeyW')) mz -= 1;
      if (input.down('KeyS')) mz += 1;
      if (input.down('KeyA')) mx -= 1;
      if (input.down('KeyD')) mx += 1;
      if (mx !== 0 || mz !== 0) {
        const inv = av.walkSpeed * dt / Math.hypot(mx, mz);
        group.position.x += mx * inv;
        group.position.z += mz * inv;
        group.rotation.y = Math.atan2(-mx, -mz) + Math.PI;
        bobPhase += dt * 11;
        group.position.y = bounds.deckY + Math.abs(Math.sin(bobPhase)) * 0.05;
      }
    }

    group.position.x = THREE.MathUtils.clamp(
      group.position.x,
      -bounds.halfWidth,
      bounds.halfWidth,
    );
    group.position.z = THREE.MathUtils.clamp(group.position.z, bounds.minZ, bounds.maxZ);
  };

  return {
    group,
    update,
    stagger: () => {
      staggerRemaining = TUNING.avatar.staggerS;
    },
    localPosition: () => group.position.clone(),
    setLocalPosition: (x: number, z: number) => {
      group.position.x = x;
      group.position.z = z;
    },
    attachTo: (deck: THREE.Group, newBounds: DeckBounds) => {
      deck.add(group);
      bounds = newBounds;
      group.position.set(0, newBounds.deckY, 0);
    },
  };
}

export type Avatar = ReturnType<typeof createAvatar>;
