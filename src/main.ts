import * as THREE from 'three';
import { TUNING } from './config/tuning';
import { createSky } from './systems/sky';
import { createOcean } from './systems/ocean';
import { createShip } from './systems/ship';
import { createSpray, createBurstPool } from './systems/spray';
import { createFollowCamera } from './systems/followCamera';
import { createFpsCounter, createStationHud } from './systems/hud';
import { initDebugPanel } from './systems/debugPanel';
import { createInput } from './systems/input';
import { createWind } from './systems/wind';
import { createAvatar, type DeckBounds } from './systems/avatar';
import { createStations, type StationName } from './systems/stations';
import { createSwellEvents } from './systems/swell';
import { createWake } from './systems/wake';
import { createAudio } from './systems/audio';
import { createHulk } from './systems/hulk';
import { createCannons, type CannonSide } from './systems/cannon';

// Debug convenience: lets Playwright (and the console) poke feel constants.
declare global {
  interface Window {
    __TUNING?: typeof TUNING;
    /** Smoke-script hook: park the avatar beside a station. */
    __teleport?: (name: StationName) => void;
    /** Smoke-script hook: step between decks (in-fiction boarding lands at M5). */
    __board?: (where: 'ship' | 'hulk') => void;
    /** Gunnery read for the smoke script's aim-walking. */
    __gunnery?: () => {
      muzzleBearingDeg: number;
      targetBearingDeg: number;
      elevationDeg: number;
      targetDist: number;
    };
    /** Avatar deck-local position, for the smoke script's repair walk. */
    __avatarLocal?: () => { x: number; z: number };
  }
}
window.__TUNING = TUNING;

const app = document.getElementById('app');
if (!app) throw new Error('#app element missing from index.html');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  6000,
);

const sky = createSky();
scene.add(sky.mesh);

const ocean = createOcean();
scene.add(ocean.group);

const input = createInput();

const wind = createWind();
scene.add(wind.streaks);

const ship = createShip();
scene.add(ship.group);

// The player rides the deck: child of the ship group, moves in ship-local space.
const avatar = createAvatar(input);
ship.group.add(avatar.group);

const stations = createStations(input, avatar, ship);
window.__teleport = (name) => stations.teleportTo(name);

const spray = createSpray();
scene.add(spray.points);

const wake = createWake();
scene.add(wake.points);

const audio = createAudio(camera);
audio.attachLuffTo(ship.group);
ship.events.onWhump.push(() => audio.playWhump());

// M4: combat particle pools — wood splinters and grey powder smoke.
const splinters = createBurstPool(
  () => '#4a3220',
  () => 7,
);
const muzzleSmoke = createBurstPool(
  () => '#b8b2a6',
  () => 1.2,
);
scene.add(splinters.points, muzzleSmoke.points);

const hulk = createHulk(muzzleSmoke, audio.play);
scene.add(hulk.group);

const cannons = createCannons(ship, hulk, {
  splash: (t, at, dir, scale) => spray.burstAt(t, at, dir, scale),
  splinters,
  muzzleSmoke,
  play: audio.play,
});
ship.group.add(cannons.group);
scene.add(cannons.ballGroup);

// Which deck the avatar stands on. Physical boarding is an M5 verb; for M4
// the hook exists so repair-on-the-hulk can be exercised (and the smoke run).
let aboard: 'ship' | 'hulk' = 'ship';
const sloopBounds: DeckBounds = {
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
const hulkBounds: DeckBounds = {
  get deckY() {
    return TUNING.hulk.deckY;
  },
  get halfWidth() {
    return TUNING.hulk.deckHalfWidth;
  },
  get minZ() {
    return TUNING.hulk.deckMinZ;
  },
  get maxZ() {
    return TUNING.hulk.deckMaxZ;
  },
};
window.__board = (where) => {
  aboard = where;
  if (where === 'hulk') avatar.attachTo(hulk.group, hulkBounds);
  else avatar.attachTo(ship.group, sloopBounds);
};

window.__avatarLocal = () => {
  const p = avatar.localPosition();
  return { x: p.x, z: p.z };
};

window.__gunnery = () => {
  const side: CannonSide =
    stations.active() === 'cannonPort' ? 'port' : 'starboard';
  const ray = cannons.aimRay(side);
  const toHulk = hulk.position.clone().sub(ray.origin);
  return {
    muzzleBearingDeg: THREE.MathUtils.radToDeg(Math.atan2(ray.dir.x, ray.dir.z)),
    targetBearingDeg: THREE.MathUtils.radToDeg(Math.atan2(toHulk.x, toHulk.z)),
    elevationDeg: THREE.MathUtils.radToDeg(
      Math.asin(THREE.MathUtils.clamp(ray.dir.y, -1, 1)),
    ),
    targetDist: Math.hypot(toHulk.x, toHulk.z),
  };
};

const swell = createSwellEvents(ship, {
  onBurst: (bowWorld) => {
    const heading = ship.state.heading;
    const forward = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    spray.burstAt(prevT, bowWorld, forward, 3); // over-the-bow soak
  },
  onStagger: () => avatar.stagger(),
});

const followCamera = createFollowCamera(camera);
const hud = createStationHud();

// Lights for imported models (sky/ocean are unlit custom shaders).
const sunLight = new THREE.DirectionalLight();
const fillLight = new THREE.HemisphereLight();
scene.add(sunLight, fillLight);

function refreshLights() {
  const l = TUNING.lighting;
  const az = THREE.MathUtils.degToRad(TUNING.sky.sunAzimuthDeg);
  const el = THREE.MathUtils.degToRad(TUNING.sky.sunElevationDeg);
  sunLight.color.set(l.sunColor);
  sunLight.intensity = l.sunIntensity;
  sunLight.position.set(
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    -Math.cos(el) * Math.cos(az),
  );
  fillLight.color.set(l.skyFillColor);
  fillLight.groundColor.set(l.waterFillColor);
  fillLight.intensity = l.fillIntensity;
}
refreshLights();

const fpsCounter = createFpsCounter();
initDebugPanel(() => {
  sky.refresh();
  ocean.refresh(); // ocean reads sky colors (reflection, sun) too
  refreshLights();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const startTime = performance.now();
let prevT = 0;

renderer.setAnimationLoop(() => {
  const t = (performance.now() - startTime) / 1000;
  const dt = Math.min(t - prevT, 0.1); // clamp tab-switch spikes
  prevT = t;

  wind.update(t, dt, ship.position);
  const windFrom = wind.fromAngle();

  ocean.update(t);
  ship.update(t, dt, windFrom);
  swell.update(t, dt, windFrom);
  hulk.update(t, dt);

  // Interactions belong to whichever deck the avatar stands on.
  let repairPrompt = { prompt: '', hint: '' };
  if (aboard === 'ship') {
    stations.update(t, dt);
  } else {
    repairPrompt = hulk.repairUpdate(dt, input, avatar);
  }
  avatar.update(t, dt, aboard === 'ship' && stations.active() !== null);

  const mannedGun: CannonSide | null =
    aboard !== 'ship'
      ? null
      : stations.active() === 'cannonPort'
        ? 'port'
        : stations.active() === 'cannonStarboard'
          ? 'starboard'
          : null;
  cannons.update(t, dt, mannedGun, input);
  splinters.update(t, dt);
  muzzleSmoke.update(t, dt);

  const heading = ship.state.heading;
  const forward = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
  const right = new THREE.Vector3(-forward.z, 0, forward.x);

  const bow = ship.position
    .clone()
    .addScaledVector(forward, TUNING.buoyancy.sampleHalfLength + 0.5)
    .add(new THREE.Vector3(0, 1.1, 0)); // ~bow freeboard above the keel origin
  spray.update(t, dt, bow, forward);

  const stern = ship.position
    .clone()
    .addScaledVector(forward, -(TUNING.buoyancy.sampleHalfLength + 0.4));
  wake.update(t, dt, stern, right, ship.state.speed, TUNING.sail.maxSpeed);

  // Luff loudness IS the trim UI: mis-trim with canvas set = flapping canvas.
  audio.update(dt, ship.state.sailAmount * (1 - ship.state.trimEfficiency));

  // First-person convention: the gunner doesn't see themselves down the barrel.
  avatar.group.visible = mannedGun === null;

  if (mannedGun) {
    // Aim view: eye just behind the muzzle, looking down the barrel. The
    // deck's pitch and roll move this view — that IS the aiming game.
    const ray = cannons.aimRay(mannedGun);
    camera.position
      .copy(ray.origin)
      .addScaledVector(ray.dir, -TUNING.cannon.aimCamBack)
      .add(new THREE.Vector3(0, TUNING.cannon.aimCamUp, 0));
    camera.lookAt(ray.origin.clone().addScaledVector(ray.dir, 60));
  } else if (aboard === 'hulk') {
    followCamera.update(t, dt, hulk.position, hulk.heading);
  } else {
    followCamera.update(t, dt, ship.position, heading);
  }
  const shudder = swell.shudder();
  if (shudder > 0) {
    const amp = TUNING.swell.shudderAmp * shudder;
    camera.position.x += (Math.random() - 0.5) * amp;
    camera.position.y += (Math.random() - 0.5) * amp;
    camera.position.z += (Math.random() - 0.5) * amp;
  }

  if (aboard === 'ship') {
    hud.setPrompt(stations.prompt());
    hud.setControls(stations.controlsHint());
  } else {
    hud.setPrompt(repairPrompt.prompt);
    hud.setControls(repairPrompt.hint);
  }
  hud.setReticle(
    mannedGun !== null,
    mannedGun !== null && cannons.reloadFraction(mannedGun) > 0,
  );
  hud.setChartOpen(stations.mapOpen());
  if (stations.mapOpen()) {
    hud.drawChart(
      ship.position.x,
      ship.position.z,
      heading,
      windFrom,
      TUNING.ocean.shoal,
    );
  }

  renderer.render(scene, camera);
  fpsCounter.tick();
});
