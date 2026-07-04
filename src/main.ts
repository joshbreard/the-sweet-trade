import * as THREE from 'three';
import { TUNING } from './config/tuning';
import { createSky } from './systems/sky';
import { createOcean } from './systems/ocean';
import { createShip } from './systems/ship';
import { createSpray } from './systems/spray';
import { createFollowCamera } from './systems/followCamera';
import { createFpsCounter } from './systems/hud';
import { initDebugPanel } from './systems/debugPanel';

// Debug convenience: lets Playwright (and the console) poke feel constants.
declare global {
  interface Window {
    __TUNING?: typeof TUNING;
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

const ship = createShip();
scene.add(ship.group);

const spray = createSpray();
scene.add(spray.points);

const followCamera = createFollowCamera(camera);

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

  ocean.update(t);
  ship.update(t, dt);

  const heading = ship.heading();
  const forward = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
  const bow = ship.position
    .clone()
    .addScaledVector(forward, TUNING.buoyancy.sampleHalfLength + 0.5)
    .add(new THREE.Vector3(0, 1.1, 0)); // ~bow freeboard above the keel origin
  spray.update(t, dt, bow, forward);

  followCamera.update(t, dt, ship.position, heading);

  renderer.render(scene, camera);
  fpsCounter.tick();
});
