import * as THREE from 'three';
import { TUNING } from './config/tuning';
import { createSky } from './systems/sky';
import { createOcean } from './systems/ocean';
import { createShip } from './systems/ship';
import { createSpray } from './systems/spray';
import { createFollowCamera } from './systems/followCamera';
import { createFpsCounter, createStationHud } from './systems/hud';
import { initDebugPanel } from './systems/debugPanel';
import { createInput } from './systems/input';
import { createWind } from './systems/wind';
import { createAvatar } from './systems/avatar';
import { createStations, type StationName } from './systems/stations';
import { createSwellEvents } from './systems/swell';
import { createWake } from './systems/wake';
import { createAudio } from './systems/audio';

// Debug convenience: lets Playwright (and the console) poke feel constants.
declare global {
  interface Window {
    __TUNING?: typeof TUNING;
    /** Smoke-script hook: park the avatar beside a station. */
    __teleport?: (name: StationName) => void;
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

  stations.update(t, dt);
  avatar.update(t, dt, stations.active() !== null);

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

  followCamera.update(t, dt, ship.position, heading);
  const shudder = swell.shudder();
  if (shudder > 0) {
    const amp = TUNING.swell.shudderAmp * shudder;
    camera.position.x += (Math.random() - 0.5) * amp;
    camera.position.y += (Math.random() - 0.5) * amp;
    camera.position.z += (Math.random() - 0.5) * amp;
  }

  hud.setPrompt(stations.prompt());
  hud.setControls(stations.controlsHint());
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
