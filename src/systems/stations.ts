import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import type { Input } from './input';
import type { Avatar } from './avatar';
import type { Ship } from './ship';

/**
 * The five physical stations (DESIGN): wheel, sail line, trim rope,
 * capstan/anchor, map table. The avatar walks up, presses E, and puts hands
 * on the object — no menus. Contextual keybinds render in the HUD.
 */

export type StationName =
  | 'wheel'
  | 'sailLine'
  | 'trimRope'
  | 'capstan'
  | 'mapTable'
  | 'cannonPort'
  | 'cannonStarboard';

type Station = {
  name: StationName;
  label: string;
  localPos: THREE.Vector3;
  /** Controls hint shown while manning the station. */
  controls: string;
};

const STATIONS: Station[] = [
  {
    name: 'wheel',
    label: 'Man the wheel',
    localPos: new THREE.Vector3(0, 0, 2.45),
    controls: 'A/D steer · Space lock wheel · E step away',
  },
  {
    name: 'sailLine',
    label: 'Work the sail line',
    localPos: new THREE.Vector3(-1.15, 0, 0.65),
    controls: 'W let out canvas · S take in · E step away',
  },
  {
    name: 'trimRope',
    label: 'Take the trim rope',
    localPos: new THREE.Vector3(1.15, 0, 0.65),
    controls: 'A/D trim the sail — listen to the canvas · E step away',
  },
  {
    name: 'capstan',
    label: 'Take the capstan',
    localPos: new THREE.Vector3(0, 0, -2.55),
    controls: 'Hold Space to crank the anchor up · F drop anchor · E step away',
  },
  {
    name: 'mapTable',
    label: 'Lean over the chart',
    localPos: new THREE.Vector3(-0.85, 0, 1.7),
    controls: 'E stand up',
  },
  {
    name: 'cannonPort',
    label: 'Crew the port gun',
    localPos: new THREE.Vector3(-0.5, 0, -0.9), // stand inboard of the carriage
    controls: 'A/D traverse · W/S elevation · Space fire · E step back',
  },
  {
    name: 'cannonStarboard',
    label: 'Crew the starboard gun',
    localPos: new THREE.Vector3(0.5, 0, -0.9),
    controls: 'A/D traverse · W/S elevation · Space fire · E step back',
  },
];

export function createStations(
  input: Input,
  avatar: Avatar,
  ship: Ship,
): {
  update: (t: number, dt: number) => void;
  /** null when roaming. */
  active: () => StationName | null;
  /** For the HUD: the prompt to draw this frame ('' if none). */
  prompt: () => string;
  controlsHint: () => string;
  mapOpen: () => boolean;
  /** Debug/smoke hook: teleport the avatar beside a station. */
  teleportTo: (name: StationName) => void;
} {
  let active: StationName | null = null;
  let prompt = '';
  let controlsHint = '';
  let mapOpen = false;

  const nearest = (): Station | null => {
    const p = avatar.localPosition();
    let best: Station | null = null;
    let bestD = TUNING.avatar.interactRadius;
    for (const st of STATIONS) {
      const d = Math.hypot(p.x - st.localPos.x, p.z - st.localPos.z);
      if (d < bestD) {
        bestD = d;
        best = st;
      }
    }
    return best;
  };

  const update = (_t: number, dt: number) => {
    prompt = '';
    controlsHint = '';

    if (active === null) {
      const near = nearest();
      if (near) {
        prompt = `E — ${near.label}`;
        if (input.consume('KeyE')) {
          active = near.name;
          avatar.setLocalPosition(near.localPos.x, near.localPos.z);
          if (active === 'mapTable') mapOpen = true;
        }
      }
      // Wheel eases back to center when unmanned and unlocked.
      if (!ship.state.wheelLocked) {
        ship.state.rudderTarget += (0 - ship.state.rudderTarget) * Math.min(dt * 0.8, 1);
      }
      return;
    }

    // --- manning a station ---------------------------------------------------
    const st = STATIONS.find((s) => s.name === active)!;
    controlsHint = st.controls;

    if (input.consume('KeyE')) {
      if (active === 'capstan') ship.pauseRaising();
      if (active === 'mapTable') mapOpen = false;
      active = null;
      return;
    }

    switch (active) {
      case 'wheel': {
        const turnRate = 0.9; // full lock-to-lock ~2.2 s of held key
        if (input.down('KeyA')) ship.state.rudderTarget -= turnRate * dt;
        if (input.down('KeyD')) ship.state.rudderTarget += turnRate * dt;
        ship.state.rudderTarget = THREE.MathUtils.clamp(ship.state.rudderTarget, -1, 1);
        if (input.consume('Space')) {
          ship.state.wheelLocked = !ship.state.wheelLocked;
        }
        break;
      }
      case 'sailLine': {
        const rate = 0.45; // full canvas in ~2.2 s
        if (input.down('KeyW')) ship.state.sailAmount += rate * dt;
        if (input.down('KeyS')) ship.state.sailAmount -= rate * dt;
        ship.state.sailAmount = THREE.MathUtils.clamp(ship.state.sailAmount, 0, 1);
        break;
      }
      case 'trimRope': {
        const rate = 40; // deg/s
        if (input.down('KeyA')) ship.state.trimDeg -= rate * dt;
        if (input.down('KeyD')) ship.state.trimDeg += rate * dt;
        ship.state.trimDeg = THREE.MathUtils.clamp(ship.state.trimDeg, -70, 70);
        break;
      }
      case 'capstan': {
        if (input.down('Space')) ship.startRaising();
        else ship.pauseRaising();
        if (input.consume('KeyF')) ship.dropAnchor();
        break;
      }
      case 'mapTable':
        break;
    }
  };

  return {
    update,
    active: () => active,
    prompt: () => prompt,
    controlsHint: () => controlsHint,
    mapOpen: () => mapOpen,
    teleportTo: (name) => {
      const st = STATIONS.find((s) => s.name === name)!;
      avatar.setLocalPosition(st.localPos.x + 0.4, st.localPos.z);
    },
  };
}

export type Stations = ReturnType<typeof createStations>;
