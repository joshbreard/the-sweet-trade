import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';

/**
 * Third-person chase camera with exponential lag so the ship visibly moves
 * under the view (DESIGN feel target). Constants in TUNING.camera.
 */
export function createFollowCamera(camera: THREE.PerspectiveCamera): {
  update: (t: number, dt: number, shipPos: THREE.Vector3, shipHeading: number) => void;
} {
  const currentTarget = new THREE.Vector3();
  let initialized = false;

  const update = (t: number, dt: number, shipPos: THREE.Vector3, shipHeading: number) => {
    const c = TUNING.camera;
    const behind = new THREE.Vector3(
      Math.sin(shipHeading),
      0,
      Math.cos(shipHeading),
    );
    const desired = shipPos
      .clone()
      .addScaledVector(behind, c.distance)
      .add(new THREE.Vector3(0, c.height, 0));
    const desiredTarget = shipPos.clone().add(new THREE.Vector3(0, c.lookAheadUp, 0));

    if (!initialized) {
      camera.position.copy(desired);
      currentTarget.copy(desiredTarget);
      initialized = true;
    } else {
      const alpha = 1 - Math.exp(-c.lagRate * dt);
      camera.position.lerp(desired, alpha);
      currentTarget.lerp(desiredTarget, alpha);
    }

    // Never dunk the lens: the ocean is front-face-only, so an underwater
    // camera sees straight through the sea to the sky dome.
    const waveY = sampleWaveHeight(camera.position.x, camera.position.z, t);
    camera.position.y = Math.max(camera.position.y, waveY + c.minAboveWater);

    camera.lookAt(currentTarget);
  };

  return { update };
}
