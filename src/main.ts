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
import { createCannons, type CannonSide, type Shootable } from './systems/cannon';
import { createMerchant } from './systems/merchant';
import { createCargo } from './systems/cargo';
import { createFreeport } from './systems/freeport';

// Debug convenience: lets Playwright (and the console) poke feel constants.
declare global {
  interface Window {
    __TUNING?: typeof TUNING;
    /** Smoke-script hook: park the avatar beside a station. */
    __teleport?: (name: StationName) => void;
    /** Smoke-script hook: step between decks (in-game boarding needs a
     * surrendered merchant alongside). */
    __board?: (where: 'ship' | 'hulk' | 'merchant') => void;
    __questStage?: () => number;
    /** Gunnery read for the smoke script's aim-walking. */
    __gunnery?: () => {
      muzzleBearingDeg: number;
      targetBearingDeg: number;
      elevationDeg: number;
      targetDist: number;
    };
    /** Avatar deck-local position, for the smoke script's repair walk. */
    __avatarLocal?: () => { x: number; z: number };
    /** Ship world position, for the smoke script's navigation legs. */
    __shipPos?: () => { x: number; z: number };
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

// M5: the prize, the plunder, and the place to fence it.
const cargo = createCargo(ship.group, audio.play);
scene.add(cargo.group);

const merchant = createMerchant(
  { smoke: muzzleSmoke, play: audio.play },
  (where, lost) => cargo.spawnFloating(where, lost),
);
scene.add(merchant.group);

const freeport = createFreeport();
scene.add(freeport.group);

const shootables: Shootable[] = [
  {
    group: merchant.group,
    get halfBeam() {
      return TUNING.merchant.halfBeam;
    },
    get halfLength() {
      return TUNING.merchant.halfLength;
    },
    get sideHeight() {
      return TUNING.merchant.sideHeight;
    },
    get rigTop() {
      return TUNING.merchant.rigTop;
    },
    active: () => merchant.mode() !== 'sunk',
    onBallHull: (local) => {
      merchant.damage.addHoleLocal(local);
      merchant.alarm();
    },
    onChainRig: () => merchant.onChainRig(),
    onGrapeDeck: () => merchant.onGrapeDeck(),
  },
  {
    group: hulk.group,
    get halfBeam() {
      return TUNING.hulk.halfBeam;
    },
    get halfLength() {
      return TUNING.hulk.halfLength;
    },
    get sideHeight() {
      return TUNING.hulk.sideHeight;
    },
    active: () => hulk.state() !== 'sunk',
    onBallHull: (local) => hulk.addHoleLocal(local),
  },
];

const cannons = createCannons(ship, shootables, {
  splash: (t, at, dir, scale) => spray.burstAt(t, at, dir, scale),
  splinters,
  muzzleSmoke,
  play: audio.play,
});
ship.group.add(cannons.group);
scene.add(cannons.ballGroup);

// Which deck the avatar stands on.
let aboard: 'ship' | 'hulk' | 'merchant' = 'ship';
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
const merchantBounds: DeckBounds = {
  get deckY() {
    return TUNING.merchant.deckY;
  },
  get halfWidth() {
    return TUNING.merchant.deckHalfWidth;
  },
  get minZ() {
    return TUNING.merchant.deckMinZ;
  },
  get maxZ() {
    return TUNING.merchant.deckMaxZ;
  },
};
window.__board = (where) => {
  aboard = where;
  if (where === 'hulk') avatar.attachTo(hulk.group, hulkBounds);
  else if (where === 'merchant') avatar.attachTo(merchant.group, merchantBounds);
  else avatar.attachTo(ship.group, sloopBounds);
};

window.__avatarLocal = () => {
  const p = avatar.localPosition();
  return { x: p.x, z: p.z };
};

window.__shipPos = () => ({ x: ship.position.x, z: ship.position.z });

window.__gunnery = () => {
  const side: CannonSide =
    stations.active() === 'cannonPort' ? 'port' : 'starboard';
  const ray = cannons.aimRay(side);
  // Aim at the live prize if she floats, else the practice hulk.
  const targetPos = merchant.mode() !== 'sunk' ? merchant.position : hulk.position;
  const to = targetPos.clone().sub(ray.origin);
  return {
    muzzleBearingDeg: THREE.MathUtils.radToDeg(Math.atan2(ray.dir.x, ray.dir.z)),
    targetBearingDeg: THREE.MathUtils.radToDeg(Math.atan2(to.x, to.z)),
    elevationDeg: THREE.MathUtils.radToDeg(
      Math.asin(THREE.MathUtils.clamp(ray.dir.y, -1, 1)),
    ),
    targetDist: Math.hypot(to.x, to.z),
  };
};

// --- the raid, as a quest the HUD narrates (M5) ------------------------------
let questStage = 0; // 0 spot · 1 cripple · 2 take cargo · 3 sell · 4 paid
window.__questStage = () => questStage;
const questText = (): string => {
  const mode = merchant.mode();
  if (questStage === 0) {
    if (mode !== 'cruising' || ship.position.distanceTo(merchant.position) < 200) {
      questStage = 1;
    } else {
      return 'A merchant rides low on the trade lane — run her down';
    }
  }
  if (questStage === 1) {
    if (mode === 'surrendered' || mode === 'sinking' || mode === 'sunk') {
      questStage = 2;
    } else {
      return 'Chain into her rig — cripple her sails';
    }
  }
  if (questStage === 2) {
    if (cargo.crates() > 0) {
      questStage = 3;
    } else if (mode === 'surrendered') {
      return "She's struck her colors — lay alongside and swing over for her cargo";
    } else {
      return "She's going down — pluck her cargo from the water; sunk cargo pays nobody";
    }
  }
  if (questStage === 3) {
    if (cargo.gold() > 0) {
      questStage = 4;
    } else {
      return 'Sell the plunder at the freeport pier';
    }
  }
  return `Paid: ${cargo.gold()} gold. The sweet trade.`;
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
  merchant.update(t, dt, windFrom, ship.position);
  cargo.update(t, dt, wind.travelDir());
  freeport.update(t);

  // A boarded prize that starts going down is no place to stand around.
  if (aboard === 'merchant' && (merchant.mode() === 'sunk')) {
    aboard = 'ship';
    avatar.attachTo(ship.group, sloopBounds);
  }

  // Interactions belong to whichever deck the avatar stands on.
  let deckPrompt = { prompt: '', hint: '' };
  if (aboard === 'ship') {
    stations.update(t, dt);
  } else if (aboard === 'hulk') {
    deckPrompt = hulk.repairUpdate(dt, input, avatar);
  } else {
    // On the prize: winch crates first, then patch/bail her if you care to
    // keep her afloat, else swing home.
    const ap = avatar.localPosition();
    const nearCrate = merchant
      .crateLocals()
      .some((cl) => Math.hypot(cl.x - ap.x, cl.z - ap.z) < 1.7);
    if (nearCrate) {
      deckPrompt = {
        prompt: `E — Winch a crate across (${merchant.cratesLeft()} left)`,
        hint: 'The winch does the work — stay out of the pinch',
      };
      if (input.consume('KeyE') && merchant.takeCrateNear(ap.x, ap.z)) {
        cargo.addCrate();
      }
    } else {
      deckPrompt = merchant.damage.repairUpdate(dt, input, avatar);
      if (!deckPrompt.prompt) {
        deckPrompt = {
          prompt: 'E — Swing back to your ship',
          hint: merchant.cratesLeft() > 0 ? 'Crates remain forward' : '',
        };
        if (input.consume('KeyE')) {
          aboard = 'ship';
          avatar.attachTo(ship.group, sloopBounds);
        }
      }
    }
  }
  avatar.update(t, dt, aboard === 'ship' && stations.active() !== null);

  // Roaming the sloop's deck: boarding, salvage, and selling prompts (one at
  // a time, and only when no station wants the E key).
  if (aboard === 'ship' && stations.active() === null && stations.prompt() === '') {
    const alongside =
      merchant.mode() === 'surrendered' &&
      ship.position.distanceTo(merchant.position) < TUNING.merchant.boardRadius;
    const floatingCrate = cargo.nearestFloating(ship.position);
    const atPier =
      cargo.crates() > 0 &&
      ship.position.distanceTo(freeport.position) < TUNING.freeport.sellRadius;
    if (alongside) {
      deckPrompt = { prompt: 'E — Swing across to the prize', hint: '' };
      if (input.consume('KeyE')) {
        aboard = 'merchant';
        avatar.attachTo(merchant.group, merchantBounds);
      }
    } else if (floatingCrate) {
      deckPrompt = { prompt: 'E — Haul the crate aboard', hint: '' };
      if (input.consume('KeyE')) cargo.haulAboard(floatingCrate);
    } else if (atPier) {
      deckPrompt = { prompt: `E — Sell ${cargo.crates()} crates`, hint: '' };
      if (input.consume('KeyE')) cargo.sell();
    }
  }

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
  } else if (aboard === 'merchant') {
    followCamera.update(t, dt, merchant.position, merchant.heading());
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

  if (aboard === 'ship' && (stations.prompt() || stations.controlsHint())) {
    hud.setPrompt(stations.prompt());
    hud.setControls(stations.controlsHint());
  } else {
    hud.setPrompt(deckPrompt.prompt);
    hud.setControls(deckPrompt.hint);
  }
  hud.setReticle(
    mannedGun !== null,
    mannedGun !== null && cannons.reloadFraction(mannedGun) > 0,
  );
  hud.setQuest(questText());
  hud.setHold(cargo.crates(), cargo.gold());
  hud.setHotbar(mannedGun !== null, cannons.ammo());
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
