import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';
import type { Ship } from './ship';
import type { Input } from './input';
import type { BurstPool } from './spray';
import type { SoundName } from './audio';

/**
 * Broadside guns (M4) with ammo-as-intent (M5, DESIGN): ball = hull,
 * chain = sails/speed, grape = crew. Climb in (station), aim by hand against
 * a deck that is pitching and rolling under you — the roll IS the aiming
 * game. Balls fly a plain gravity arc. Reports and splashes are
 * distance-delayed (audio as rangefinder).
 */

const BALL_POOL = 8;
const BALL_R = 0.13;

export type CannonSide = 'port' | 'starboard';
export type AmmoType = 'ball' | 'chain' | 'grape';

/** Anything afloat that can be shot at. */
export type Shootable = {
  group: THREE.Group;
  halfBeam: number;
  halfLength: number;
  sideHeight: number;
  /** Top of the rig zone; omit for de-rigged targets (no chain damage). */
  rigTop?: number;
  active: () => boolean;
  onBallHull: (local: THREE.Vector3, world: THREE.Vector3) => void;
  onChainRig?: (world: THREE.Vector3) => void;
  onGrapeDeck?: (world: THREE.Vector3) => void;
};

declare global {
  interface Window {
    __cannonStats?: {
      fired: number;
      hulkHits: number; // ball-on-hull hits (name kept for the M4 smoke)
      chainHits: number;
      grapeHits: number;
      splashes: number;
      ammo: AmmoType;
      /** Horizontal shot distance of the last splash — the gunner's read. */
      lastSplashDist: number;
    };
  }
}

export function createCannons(
  ship: Ship,
  targets: Shootable[],
  effects: {
    splash: (t: number, at: THREE.Vector3, dir: THREE.Vector3, scale: number) => void;
    splinters: BurstPool;
    muzzleSmoke: BurstPool;
    play: (name: SoundName, opts?: { volume?: number; delayS?: number }) => void;
  },
): {
  group: THREE.Group; // child of the ship group
  ballGroup: THREE.Group; // world-space
  update: (t: number, dt: number, manned: CannonSide | null, input: Input) => void;
  aimRay: (side: CannonSide) => { origin: THREE.Vector3; dir: THREE.Vector3 };
  reloadFraction: (side: CannonSide) => number;
  ammo: () => AmmoType;
} {
  const c = () => TUNING.cannon;
  const group = new THREE.Group();
  const ballGroup = new THREE.Group();

  let currentAmmo: AmmoType = 'ball';
  const stats = {
    fired: 0,
    hulkHits: 0,
    chainHits: 0,
    grapeHits: 0,
    splashes: 0,
    ammo: 'ball' as AmmoType,
    lastSplashDist: 0,
  };
  window.__cannonStats = stats;

  // --- the two guns ---------------------------------------------------------
  type Gun = {
    side: CannonSide;
    yaw: THREE.Group;
    pitch: THREE.Group;
    baseYawRad: number;
    traverseDeg: number;
    elevationDeg: number;
    recoil: number;
    reloadLeft: number;
    muzzleBase: THREE.Object3D;
    muzzleTip: THREE.Object3D;
  };

  const makeGun = (side: CannonSide): Gun => {
    const baseYawRad = side === 'starboard' ? Math.PI / 2 : -Math.PI / 2;
    const yaw = new THREE.Group();
    yaw.position.set(side === 'starboard' ? 0.85 : -0.85, 1.7, -0.9);
    const pitch = new THREE.Group();
    pitch.position.y = 0.45; // trunnion height above the carriage base
    yaw.add(pitch);
    const muzzleBase = new THREE.Object3D();
    muzzleBase.position.set(0, 0.3, 0.35);
    const muzzleTip = new THREE.Object3D();
    muzzleTip.position.set(0, 0.3, 1.05);
    pitch.add(muzzleBase, muzzleTip);
    group.add(yaw);
    return {
      side,
      yaw,
      pitch,
      baseYawRad,
      traverseDeg: 0,
      elevationDeg: 8,
      recoil: 0,
      reloadLeft: 0,
      muzzleBase,
      muzzleTip,
    };
  };

  const guns: Record<CannonSide, Gun> = {
    port: makeGun('port'),
    starboard: makeGun('starboard'),
  };

  new GLTFLoader().load('/assets/models/cannon.glb', (gltf) => {
    for (const gun of Object.values(guns)) {
      const model = gltf.scene.clone(true);
      model.position.y = -0.45; // carriage base sits under the trunnion pivot
      gun.pitch.add(model);
    }
    (window as unknown as { __cannonsReady: boolean }).__cannonsReady = true;
  });

  // --- cannonballs ------------------------------------------------------------
  const ballGeometry = new THREE.SphereGeometry(BALL_R, 10, 8);
  const ballMaterial = new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.55 });
  type Ball = { mesh: THREE.Mesh; vel: THREE.Vector3; ammo: AmmoType; active: boolean };
  const balls: Ball[] = [];
  for (let i = 0; i < BALL_POOL; i++) {
    const mesh = new THREE.Mesh(ballGeometry, ballMaterial);
    mesh.visible = false;
    ballGroup.add(mesh);
    balls.push({ mesh, vel: new THREE.Vector3(), ammo: 'ball', active: false });
  }

  const fire = (t: number, gun: Gun) => {
    const ball = balls.find((b) => !b.active);
    if (!ball) return;
    const origin = new THREE.Vector3();
    const tip = new THREE.Vector3();
    gun.muzzleBase.getWorldPosition(origin);
    gun.muzzleTip.getWorldPosition(tip);
    const dir = tip.clone().sub(origin).normalize();

    ball.active = true;
    ball.ammo = currentAmmo;
    ball.mesh.visible = true;
    ball.mesh.position.copy(tip);
    ball.vel.copy(dir).multiplyScalar(c().muzzleSpeed);
    // Inherit the ship's way so shooting under sail leads naturally.
    const heading = ship.state.heading;
    ball.vel.x += -Math.sin(heading) * ship.state.speed;
    ball.vel.z += -Math.cos(heading) * ship.state.speed;

    gun.recoil = c().recoilM;
    gun.reloadLeft = c().reloadS;
    stats.fired += 1;

    effects.play('cannonFire');
    effects.play('whistle', { delayS: 0.15 });
    effects.muzzleSmoke.burstAt(t, tip, dir, 0.8);
  };

  const local = new THREE.Vector3();
  const inverse = new THREE.Matrix4();

  /** Try every zone of one target; true if the ball was consumed. */
  const strikeTarget = (
    t: number,
    ball: Ball,
    target: Shootable,
    listenAt: THREE.Vector3,
  ): boolean => {
    const p = ball.mesh.position;
    inverse.copy(target.group.matrixWorld).invert();
    local.copy(p).applyMatrix4(inverse);
    const inFootprint =
      Math.abs(local.x) < target.halfBeam + BALL_R &&
      Math.abs(local.z) < target.halfLength + BALL_R;
    if (!inFootprint) return false;
    const dist = p.distanceTo(listenAt);
    const delay = dist * c().ballSoundDelayPerM;

    // Rig zone: chain tears canvas. Ball and grape whistle straight through.
    if (
      ball.ammo === 'chain' &&
      target.onChainRig &&
      target.rigTop !== undefined &&
      local.y >= target.sideHeight &&
      local.y < target.rigTop
    ) {
      target.onChainRig(p.clone());
      // Torn canvas: a cream puff where the chain went through.
      effects.splash(t, p.clone(), new THREE.Vector3(0, 0.4, 0), 0.5);
      effects.play('whump', { delayS: delay }); // canvas crack reads right
      stats.chainHits += 1;
      return true;
    }

    // Deck zone: grape sweeps the rail.
    if (
      ball.ammo === 'grape' &&
      target.onGrapeDeck &&
      local.y >= target.sideHeight - 0.6 &&
      local.y < target.sideHeight + 1.8
    ) {
      target.onGrapeDeck(p.clone());
      effects.splinters.burstAt(t, p.clone(), new THREE.Vector3(0, 0.5, 0), 0.5);
      effects.play('woodHit', { delayS: delay });
      stats.grapeHits += 1;
      return true;
    }

    // Hull: ball holes her; chain and grape just chew the planks.
    if (local.y > -1.2 && local.y < target.sideHeight) {
      const away = ball.vel.clone().setY(0).normalize().negate();
      effects.splinters.burstAt(t, p.clone(), away, 0.8);
      effects.play('woodHit', { delayS: delay });
      if (ball.ammo === 'ball') {
        const side = Math.sign(local.x) || 1;
        target.onBallHull(
          new THREE.Vector3(
            side * (target.halfBeam + 0.02),
            THREE.MathUtils.clamp(local.y, 0.35, target.sideHeight - 0.4),
            THREE.MathUtils.clamp(local.z, -target.halfLength + 0.6, target.halfLength - 0.6),
          ),
          p.clone(),
        );
        stats.hulkHits += 1;
      }
      return true;
    }

    return false;
  };

  const update = (t: number, dt: number, manned: CannonSide | null, input: Input) => {
    // --- ammo selection -------------------------------------------------------
    if (manned) {
      if (input.consume('Digit1')) currentAmmo = 'ball';
      if (input.consume('Digit2')) currentAmmo = 'chain';
      if (input.consume('Digit3')) currentAmmo = 'grape';
      stats.ammo = currentAmmo;
    }

    // --- aiming / firing ------------------------------------------------------
    for (const gun of Object.values(guns)) {
      if (manned === gun.side) {
        if (input.down('KeyA')) gun.traverseDeg -= c().traverseRateDeg * dt;
        if (input.down('KeyD')) gun.traverseDeg += c().traverseRateDeg * dt;
        if (input.down('KeyW')) gun.elevationDeg += c().elevationRateDeg * dt;
        if (input.down('KeyS')) gun.elevationDeg -= c().elevationRateDeg * dt;
        gun.traverseDeg = THREE.MathUtils.clamp(
          gun.traverseDeg,
          -c().traverseMaxDeg,
          c().traverseMaxDeg,
        );
        gun.elevationDeg = THREE.MathUtils.clamp(
          gun.elevationDeg,
          c().elevationMinDeg,
          c().elevationMaxDeg,
        );
        if (input.consume('Space') && gun.reloadLeft <= 0) fire(t, gun);
      }
      gun.reloadLeft = Math.max(0, gun.reloadLeft - dt);
      gun.recoil = Math.max(0, gun.recoil - (c().recoilM / c().recoilReturnS) * dt);

      // Traverse sign: mirror so D always swings the muzzle toward the bow
      // (starboard base is +X where increasing yaw approaches -Z; port is
      // -X where it's the decreasing direction).
      const sideSign = gun.side === 'starboard' ? 1 : -1;
      gun.yaw.rotation.y =
        gun.baseYawRad + THREE.MathUtils.degToRad(gun.traverseDeg) * sideSign;
      gun.pitch.rotation.x = -THREE.MathUtils.degToRad(gun.elevationDeg);
      gun.pitch.position.z = -gun.recoil; // kick straight back along the barrel
    }

    // --- ball flight -------------------------------------------------------------
    const listenAt = ship.position;
    for (const ball of balls) {
      if (!ball.active) continue;
      ball.vel.y -= 9.81 * dt;
      ball.mesh.position.addScaledVector(ball.vel, dt);
      const p = ball.mesh.position;

      let consumed = false;
      for (const target of targets) {
        if (!target.active()) continue;
        if (strikeTarget(t, ball, target, listenAt)) {
          consumed = true;
          break;
        }
      }
      if (consumed) {
        ball.active = false;
        ball.mesh.visible = false;
        continue;
      }

      // Water?
      const waveY = sampleWaveHeight(p.x, p.z, t);
      if (p.y < waveY) {
        ball.active = false;
        ball.mesh.visible = false;

        // Plunging BALL right at a hull's side: not a miss — hulled between
        // wind and water, the breach right where the sea can use it.
        if (ball.ammo === 'ball') {
          let breached = false;
          for (const target of targets) {
            if (!target.active()) continue;
            inverse.copy(target.group.matrixWorld).invert();
            local.copy(p).applyMatrix4(inverse);
            if (
              Math.abs(local.x) < target.halfBeam + c().waterlineGraceM &&
              Math.abs(local.z) < target.halfLength
            ) {
              stats.hulkHits += 1;
              const side = Math.sign(local.x) || 1;
              target.onBallHull(
                new THREE.Vector3(
                  side * (target.halfBeam + 0.02),
                  0.9 + Math.random() * 0.4, // right at the waterline
                  THREE.MathUtils.clamp(
                    local.z,
                    -target.halfLength + 0.6,
                    target.halfLength - 0.6,
                  ),
                ),
                p.clone(),
              );
              const away = ball.vel.clone().setY(0).normalize().negate();
              effects.splinters.burstAt(t, p.clone().setY(waveY + 0.5), away, 0.8);
              effects.splash(t, new THREE.Vector3(p.x, waveY, p.z), new THREE.Vector3(0, 1, 0), 1.2);
              const d = p.distanceTo(listenAt);
              effects.play('woodHit', { delayS: d * c().ballSoundDelayPerM });
              breached = true;
              break;
            }
          }
          if (breached) continue;
        }

        stats.splashes += 1;
        stats.lastSplashDist = Math.hypot(p.x - listenAt.x, p.z - listenAt.z);
        const up = new THREE.Vector3(0, 1, 0);
        effects.splash(t, new THREE.Vector3(p.x, waveY, p.z), up, 1.6);
        const dist = p.distanceTo(listenAt);
        effects.play('splash', { delayS: dist * c().ballSoundDelayPerM });
      }
    }
  };

  const aimRay = (side: CannonSide) => {
    const gun = guns[side];
    const origin = new THREE.Vector3();
    const tip = new THREE.Vector3();
    gun.muzzleBase.getWorldPosition(origin);
    gun.muzzleTip.getWorldPosition(tip);
    return { origin, dir: tip.sub(origin).normalize() };
  };

  return {
    group,
    ballGroup,
    update,
    aimRay,
    reloadFraction: (side) => guns[side].reloadLeft / c().reloadS,
    ammo: () => currentAmmo,
  };
}
