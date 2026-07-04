import * as THREE from 'three';
import { createSky } from './systems/sky';
import { createFpsCounter } from './systems/hud';
import { initDebugPanel } from './systems/debugPanel';

const app = document.getElementById('app');
if (!app) throw new Error('#app element missing from index.html');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();

// Deck-height camera looking out to sea; the horizon sits in the lower third
// like the reference render. Ocean plane arrives in M1.
const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  2000,
);
camera.position.set(0, 3, 0);
camera.lookAt(0, 4, -50);

const sky = createSky();
scene.add(sky.mesh);

const fpsCounter = createFpsCounter();
initDebugPanel(sky.refresh);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
  fpsCounter.tick();
});
