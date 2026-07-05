import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';

/**
 * The freeport pier (M5): one dock, one palm, one buyer with deep pockets
 * and no questions. Sail alongside with crates and the loop closes —
 * raid, sell, repair, raid something bigger.
 */
export function createFreeport(): {
  group: THREE.Group;
  update: (t: number) => void;
  position: THREE.Vector3;
} {
  const f = TUNING.freeport;
  const group = new THREE.Group();
  group.position.set(f.x, 0, f.z);
  group.rotation.y = THREE.MathUtils.degToRad(f.headingDeg);

  new GLTFLoader().load('/assets/models/structure-platform-dock.glb', (gltf) => {
    gltf.scene.scale.setScalar(2.2); // read as a pier, not a bath toy
    group.add(gltf.scene);
    (window as unknown as { __freeportReady: boolean }).__freeportReady = true;
  });
  new GLTFLoader().load('/assets/models/palm-straight.glb', (gltf) => {
    gltf.scene.scale.setScalar(2.0);
    gltf.scene.position.set(-3.4, 0.8, -2.2);
    group.add(gltf.scene);
  });

  // The buyer: same chunky primitives as the player, different colors —
  // a merchant in a cream coat who never asks where the crates came from.
  const buyer = new THREE.Group();
  const coat = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.26, 0.62, 4, 10),
    new THREE.MeshStandardMaterial({ color: 0xf4e8d0, roughness: 0.9 }),
  );
  coat.position.y = 0.75;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.8 }),
  );
  head.position.y = 1.38;
  const hat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.16, 10),
    new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.85 }),
  );
  hat.position.y = 1.55;
  buyer.add(coat, head, hat);
  buyer.position.set(1.2, 1.6, 0.6); // standing on the planks
  group.add(buyer);

  const update = (t: number) => {
    // The pier itself is pilings-deep and fixed; just keep it sitting a
    // touch above the local mean so waves lap at it believably.
    const w = sampleWaveHeight(group.position.x, group.position.z, t);
    group.position.y = Math.max(0.4, w * 0.15 + 0.4);
  };

  return { group, update, position: group.position };
}

export type Freeport = ReturnType<typeof createFreeport>;
