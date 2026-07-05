import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../config/tuning';
import { sampleWaveHeight } from './waves';
import type { Ship } from './ship';
import type { Hulk } from './hulk';
import type { Input } from './input';
import type { BurstPool } from './spray';
import type { SoundName } from './audio';

/**
 * Broadside guns (M4). Climb in (station), aim by hand — traverse and
 * elevation against a deck that is pitching and rolling under you; the roll
 * IS the aiming game. Fire, recoil, reload. Balls fly a plain gravity arc:
 * hit water = splash, hit the hulk = splinters + a hole at the strike point.
 * Reports and splashes are distance-delayed (audio as rangefinder, DESIGN).
 */

const BALL_POOL = 8;
const BALL_R = 0.13;

export type CannonSide = 'port' | 'starboard';

declare global {
  interface Window {
    __cannonStats?: {
      fired: number;
      hulkHits: number;
      splashes: number;
      /** Horizontal shot distance of the last splash — the gunner's read. */
      lastSplashDist: number;
    };
  }
}

export function createCannons(
  ship: Ship,
  hulk: Hulk,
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
  /** World-space aim ray of a side's gun (for the aim camera). */
  aimRay: (side: CannonSide) => { origin: THREE.Vector3; dir: THREE.Vector3 };
  reloadFraction: (side: CannonSide) => number; // 0 ready … 1 just fired
} {
  const c = () => TUNING.cannon;
  const group = new THREE.Group();
  const ballGroup = new THREE.Group();

  const stats = { fired: 0, hulkHits: 0, splashes: 0, lastSplashDist: 0 };
  window.__cannonStats = stats;

  // --- the two guns ---------------------------------------------------------
  type Gun = {
    side: CannonSide;
    yaw: THREE.Group; // traverse pivot (also carries recoil)
    pitch: THREE.Group; // elevation pivot
    baseYawRad: number;
    traverseDeg: number;
    elevationDeg: number;
    recoil: number; // meters of current kickback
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
  type Ball = { mesh: THREE.Mesh; vel: THREE.Vector3; active: boolean };
  const balls: Ball[] = [];
  for (let i = 0; i < BALL_POOL; i++) {
    const mesh = new THREE.Mesh(ballGeometry, ballMaterial);
    mesh.visible = false;
    ballGroup.add(mesh);
    balls.push({ mesh, vel: new THREE.Vector3(), active: false });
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

  const hulkLocal = new THREE.Vector3();
  const inverseHulk = new THREE.Matrix4();

  const update = (t: number, dt: number, manned: CannonSide | null, input: Input) => {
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
    inverseHulk.copy(hulk.group.matrixWorld).invert();
    const listenAt = ship.position;
    for (const ball of balls) {
      if (!ball.active) continue;
      ball.vel.y -= 9.81 * dt;
      ball.mesh.position.addScaledVector(ball.vel, dt);
      const p = ball.mesh.position;

      // Hulk hit? (oriented-box test in hulk-local space)
      if (hulk.state() !== 'sunk') {
        hulkLocal.copy(p).applyMatrix4(inverseHulk);
        const h = TUNING.hulk;
        if (
          Math.abs(hulkLocal.x) < h.halfBeam + BALL_R &&
          Math.abs(hulkLocal.z) < h.halfLength + BALL_R &&
          hulkLocal.y > -1.2 &&
          hulkLocal.y < h.sideHeight
        ) {
          ball.active = false;
          ball.mesh.visible = false;
          stats.hulkHits += 1;
          // Pin the hole to whichever side the ball came through.
          const side = Math.sign(hulkLocal.x) || 1;
          hulk.addHoleLocal(
            new THREE.Vector3(
              side * (h.halfBeam + 0.02),
              THREE.MathUtils.clamp(hulkLocal.y, 0.35, h.sideHeight - 0.4),
              THREE.MathUtils.clamp(hulkLocal.z, -h.halfLength + 0.6, h.halfLength - 0.6),
            ),
          );
          const away = ball.vel.clone().setY(0).normalize().negate();
          effects.splinters.burstAt(t, p.clone(), away, 0.8);
          const dist = p.distanceTo(listenAt);
          effects.play('woodHit', { delayS: dist * c().ballSoundDelayPerM });
          continue;
        }
      }

      // Water?
      const waveY = sampleWaveHeight(p.x, p.z, t);
      if (p.y < waveY) {
        ball.active = false;
        ball.mesh.visible = false;

        // Plunging shot right at her side: that's not a miss, that's the
        // deadliest hit there is — hulled between wind and water. The breach
        // sits at the waterline where the sea can use it.
        if (hulk.state() !== 'sunk') {
          hulkLocal.copy(p).applyMatrix4(inverseHulk);
          const h = TUNING.hulk;
          if (
            Math.abs(hulkLocal.x) < h.halfBeam + TUNING.cannon.waterlineGraceM &&
            Math.abs(hulkLocal.z) < h.halfLength
          ) {
            stats.hulkHits += 1;
            const side = Math.sign(hulkLocal.x) || 1;
            hulk.addHoleLocal(
              new THREE.Vector3(
                side * (h.halfBeam + 0.02),
                0.9 + Math.random() * 0.4, // right at the waterline
                THREE.MathUtils.clamp(hulkLocal.z, -h.halfLength + 0.6, h.halfLength - 0.6),
              ),
            );
            const away = ball.vel.clone().setY(0).normalize().negate();
            effects.splinters.burstAt(t, p.clone().setY(waveY + 0.5), away, 0.8);
            effects.splash(t, new THREE.Vector3(p.x, waveY, p.z), new THREE.Vector3(0, 1, 0), 1.2);
            const d = p.distanceTo(listenAt);
            effects.play('woodHit', { delayS: d * c().ballSoundDelayPerM });
            continue;
          }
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
  };
}
