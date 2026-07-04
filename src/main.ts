import * as THREE from 'three';
import { createSky } from './systems/sky';
import { createOcean } from './systems/ocean';
import { createFpsCounter } from './systems/hud';
import { initDebugPanel } from './systems/debugPanel';

const app = document.getElementById('app');
if (!app) throw new Error('#app element missing from index.html');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();

// Deck-height camera pitched slightly down: horizon in the upper third,
// water carrying the frame, like the reference render.
const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  6000,
);
camera.position.set(0, 4.5, 0);
camera.lookAt(0, -6, -60);

const sky = createSky();
scene.add(sky.mesh);

const ocean = createOcean();
scene.add(ocean.group);

const fpsCounter = createFpsCounter();
initDebugPanel(() => {
  sky.refresh();
  ocean.refresh(); // ocean reads sky colors (reflection, sun) too
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const startTime = performance.now();

renderer.setAnimationLoop(() => {
  ocean.update((performance.now() - startTime) / 1000);
  renderer.render(scene, camera);
  fpsCounter.tick();
});
