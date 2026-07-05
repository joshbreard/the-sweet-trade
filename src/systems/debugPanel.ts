import GUI from 'lil-gui';
import { TUNING } from '../config/tuning';

/**
 * Runtime tuning panel (CLAUDE.md rule 5). Hidden by default; toggle with `~`
 * (the Backquote key). Every TUNING group gets a folder here as it appears.
 * One shared onChange: systems re-read TUNING wholesale (ocean also samples
 * sky colors for reflections, so any change refreshes everything).
 */
export function initDebugPanel(onChange: () => void): GUI {
  const gui = new GUI({ title: 'tuning' });
  gui.hide();

  const sky = gui.addFolder('sky');
  sky.addColor(TUNING.sky, 'zenithColor');
  sky.addColor(TUNING.sky, 'midColor');
  sky.addColor(TUNING.sky, 'horizonColor');
  sky.addColor(TUNING.sky, 'sunGlowColor');
  sky.add(TUNING.sky, 'horizonFalloff', 0.1, 5, 0.05);
  sky.add(TUNING.sky, 'sunAzimuthDeg', -180, 180, 1);
  sky.add(TUNING.sky, 'sunElevationDeg', 0, 90, 1);
  sky.add(TUNING.sky, 'sunGlowTightness', 1, 64, 0.5);

  const ocean = gui.addFolder('ocean');
  ocean.addColor(TUNING.ocean, 'shallowColor');
  ocean.addColor(TUNING.ocean, 'deepColor');
  ocean.addColor(TUNING.ocean, 'foamColor');
  ocean.addColor(TUNING.ocean, 'specColor');
  ocean.addColor(TUNING.ocean, 'hazeColor');
  ocean.add(TUNING.ocean, 'deepDepth', 2, 80, 1);
  ocean.add(TUNING.ocean, 'depthFalloff', 0.01, 0.5, 0.005);
  ocean.add(TUNING.ocean, 'fresnelPower', 1, 8, 0.1);
  ocean.add(TUNING.ocean, 'fresnelStrength', 0, 1, 0.01);
  ocean.add(TUNING.ocean, 'shininess', 8, 600, 1);
  ocean.add(TUNING.ocean, 'specStrength', 0, 3, 0.05);
  ocean.add(TUNING.ocean, 'foamCrestMin', 0, 2, 0.01);
  ocean.add(TUNING.ocean, 'foamCrestMax', 0, 3, 0.01);
  ocean.add(TUNING.ocean, 'shoreFoamDepth', 0, 10, 0.1);
  ocean.add(TUNING.ocean, 'foamStrength', 0, 1, 0.01);
  ocean.add(TUNING.ocean, 'waveSpeedMul', 0, 3, 0.05);
  ocean.close();

  const shoal = ocean.addFolder('shoal');
  shoal.add(TUNING.ocean.shoal, 'x', -400, 400, 5);
  shoal.add(TUNING.ocean.shoal, 'z', -500, 0, 5);
  shoal.add(TUNING.ocean.shoal, 'radius', 10, 250, 5);
  shoal.add(TUNING.ocean.shoal, 'height', 0, 30, 0.5);

  TUNING.ocean.octaves.forEach((octave, i) => {
    const f = ocean.addFolder(`swell ${i}`);
    f.add(octave, 'dirDeg', -180, 180, 1);
    f.add(octave, 'wavelength', 3, 120, 0.5);
    f.add(octave, 'amplitude', 0, 2, 0.01);
    f.add(octave, 'steepness', 0, 1, 0.01);
    f.close();
  });

  const buoyancy = gui.addFolder('buoyancy');
  buoyancy.add(TUNING.buoyancy, 'heightOffset', -2, 1, 0.01);
  buoyancy.add(TUNING.buoyancy, 'sampleHalfLength', 1, 8, 0.1);
  buoyancy.add(TUNING.buoyancy, 'sampleHalfBeam', 0.5, 4, 0.1);
  buoyancy.add(TUNING.buoyancy, 'posLerpRate', 0.2, 12, 0.1);
  buoyancy.add(TUNING.buoyancy, 'rotLerpRate', 0.2, 12, 0.1);
  buoyancy.add(TUNING.buoyancy, 'pitchScale', 0, 2, 0.05);
  buoyancy.add(TUNING.buoyancy, 'rollScale', 0, 2, 0.05);
  buoyancy.close();

  const wind = gui.addFolder('wind');
  wind.add(TUNING.wind, 'speed', 0, 20, 0.5);
  wind.add(TUNING.wind, 'startDirDeg', -180, 360, 1);
  wind.add(TUNING.wind, 'driftDegPerSec', 0, 2, 0.01);
  wind.add(TUNING.wind, 'shiftEveryS', 20, 600, 5);
  wind.add(TUNING.wind, 'shiftMaxDeg', 0, 120, 1);
  wind.add(TUNING.wind, 'shiftDurationS', 2, 60, 1);
  wind.add(TUNING.wind, 'streakAlpha', 0, 1, 0.01);
  wind.close();

  const sail = gui.addFolder('sail');
  sail.add(TUNING.sail, 'maxSpeed', 1, 20, 0.5);
  sail.add(TUNING.sail, 'accelRate', 0.05, 3, 0.05);
  sail.add(TUNING.sail, 'decelRate', 0.05, 3, 0.05);
  sail.add(TUNING.sail, 'runningMult', 0, 1.5, 0.05);
  sail.add(TUNING.sail, 'beamMult', 0, 1.5, 0.05);
  sail.add(TUNING.sail, 'closeHauledMult', 0, 1.5, 0.05);
  sail.add(TUNING.sail, 'trimToleranceDeg', 1, 40, 1);
  sail.add(TUNING.sail, 'trimFalloffDeg', 5, 120, 1);
  sail.add(TUNING.sail, 'trimEffFloor', 0, 0.6, 0.01);
  sail.add(TUNING.sail, 'luffBelowEff', 0, 1, 0.01);
  sail.add(TUNING.sail, 'whumpAboveEff', 0, 1, 0.01);
  sail.add(TUNING.sail, 'surgeBoost', 1, 2, 0.05);
  sail.add(TUNING.sail, 'surgeDecayS', 0.2, 5, 0.1);
  sail.add(TUNING.sail, 'rudderLagS', 0, 3, 0.05);
  sail.add(TUNING.sail, 'maxTurnRateDeg', 2, 40, 0.5);
  sail.add(TUNING.sail, 'minSteerageSpeed', 0, 4, 0.1);
  sail.add(TUNING.sail, 'heelTurnDeg', 0, 25, 0.5);
  sail.add(TUNING.sail, 'heelWindDeg', 0, 25, 0.5);
  sail.add(TUNING.sail, 'anchorRaiseS', 1, 20, 0.5);
  sail.add(TUNING.sail, 'anchorDragMult', 0, 0.5, 0.01);
  sail.add(TUNING.sail, 'anchorTurnWhipDeg', 0, 120, 1);
  sail.add(TUNING.sail, 'anchorTurnMinSpeed', 0, 8, 0.25);
  sail.close();

  const avatar = gui.addFolder('avatar');
  avatar.add(TUNING.avatar, 'walkSpeed', 0.5, 8, 0.1);
  avatar.add(TUNING.avatar, 'staggerS', 0, 2, 0.05);
  avatar.add(TUNING.avatar, 'interactRadius', 0.5, 4, 0.1);
  avatar.close();

  const wake = gui.addFolder('wake');
  wake.add(TUNING.wake, 'maxRate', 0, 80, 1);
  wake.add(TUNING.wake, 'lifetimeS', 0.5, 10, 0.1);
  wake.add(TUNING.wake, 'size', 0.05, 2, 0.05);
  wake.add(TUNING.wake, 'spread', 0, 3, 0.05);
  wake.add(TUNING.wake, 'alpha', 0, 1, 0.01);
  wake.close();

  const swell = gui.addFolder('big swell');
  swell.add(TUNING.swell, 'minIntervalS', 5, 300, 5);
  swell.add(TUNING.swell, 'maxIntervalS', 10, 600, 5);
  swell.add(TUNING.swell, 'amplitude', 0, 4, 0.05);
  swell.add(TUNING.swell, 'wavelength', 20, 240, 5);
  swell.add(TUNING.swell, 'sigma', 5, 80, 1);
  swell.add(TUNING.swell, 'headOnDeg', 5, 90, 1);
  swell.add(TUNING.swell, 'speedBleed', 0, 1, 0.05);
  swell.add(TUNING.swell, 'shudderS', 0, 2, 0.05);
  swell.add(TUNING.swell, 'shudderAmp', 0, 1, 0.05);
  swell.close();

  const cannon = gui.addFolder('cannon');
  cannon.add(TUNING.cannon, 'muzzleSpeed', 10, 90, 1);
  cannon.add(TUNING.cannon, 'reloadS', 0.5, 12, 0.5);
  cannon.add(TUNING.cannon, 'traverseMaxDeg', 5, 80, 1);
  cannon.add(TUNING.cannon, 'traverseRateDeg', 5, 60, 1);
  cannon.add(TUNING.cannon, 'elevationMaxDeg', 5, 45, 1);
  cannon.add(TUNING.cannon, 'elevationRateDeg', 2, 40, 1);
  cannon.add(TUNING.cannon, 'recoilM', 0, 1, 0.05);
  cannon.close();

  const damage = gui.addFolder('damage');
  damage.add(TUNING.damage, 'floodPerHoleS', 0.005, 0.2, 0.005);
  damage.add(TUNING.damage, 'floodSplashMargin', 0, 1.5, 0.05);
  damage.add(TUNING.damage, 'bailPerS', 0.01, 0.3, 0.005);
  damage.add(TUNING.damage, 'hammerHitsToPatch', 1, 8, 1);
  damage.add(TUNING.damage, 'sinkDepthM', 0.5, 3, 0.1);
  damage.add(TUNING.damage, 'listMaxDeg', 0, 30, 1);
  damage.add(TUNING.damage, 'sinkDescentS', 2, 30, 1);
  damage.close();

  const merchant = gui.addFolder('merchant');
  merchant.add(TUNING.merchant, 'maxSpeed', 1, 12, 0.25);
  merchant.add(TUNING.merchant, 'ladenSpeedMult', 0.2, 1, 0.02);
  merchant.add(TUNING.merchant, 'ladenExtraDraft', 0, 1.2, 0.05);
  merchant.add(TUNING.merchant, 'turnRateDeg', 2, 25, 0.5);
  merchant.add(TUNING.merchant, 'fleeAtDist', 40, 500, 10);
  merchant.add(TUNING.merchant, 'fleeCloseHauledDeg', 20, 80, 1);
  merchant.add(TUNING.merchant, 'sailHitDamage', 0.1, 1, 0.02);
  merchant.add(TUNING.merchant, 'crippledBelow', 0, 1, 0.05);
  merchant.add(TUNING.merchant, 'surrenderDelayS', 0, 10, 0.5);
  merchant.add(TUNING.merchant, 'boardRadius', 5, 30, 1);
  merchant.close();

  const audio = gui.addFolder('audio');
  audio.add(TUNING.audio, 'masterVolume', 0, 1, 0.01);
  audio.add(TUNING.audio, 'ambienceVolume', 0, 1, 0.01);
  audio.add(TUNING.audio, 'shipVolume', 0, 1, 0.01);
  audio.add(TUNING.audio, 'luffMaxVolume', 0, 1, 0.01);
  audio.add(TUNING.audio, 'whumpVolume', 0, 1, 0.01);
  audio.add(TUNING.audio, 'pitchJitter', 0, 0.15, 0.005);
  audio.close();

  const spray = gui.addFolder('spray');
  spray.add(TUNING.spray, 'triggerDepth', 0, 1, 0.01);
  spray.add(TUNING.spray, 'minIntervalS', 0, 3, 0.05);
  spray.add(TUNING.spray, 'burstCount', 0, 80, 1);
  spray.add(TUNING.spray, 'speed', 0, 10, 0.1);
  spray.add(TUNING.spray, 'spread', 0, 5, 0.1);
  spray.add(TUNING.spray, 'lifetimeS', 0.1, 3, 0.05);
  spray.add(TUNING.spray, 'size', 0.02, 1, 0.01);
  spray.add(TUNING.spray, 'gravity', 0, 20, 0.5);
  spray.close();

  const lighting = gui.addFolder('lighting');
  lighting.addColor(TUNING.lighting, 'sunColor');
  lighting.add(TUNING.lighting, 'sunIntensity', 0, 6, 0.1);
  lighting.addColor(TUNING.lighting, 'skyFillColor');
  lighting.addColor(TUNING.lighting, 'waterFillColor');
  lighting.add(TUNING.lighting, 'fillIntensity', 0, 4, 0.05);
  lighting.close();

  const cam = gui.addFolder('camera');
  cam.add(TUNING.camera, 'distance', 4, 40, 0.5);
  cam.add(TUNING.camera, 'height', 1, 20, 0.5);
  cam.add(TUNING.camera, 'lagRate', 0.2, 10, 0.1);
  cam.add(TUNING.camera, 'lookAheadUp', 0, 6, 0.1);
  cam.add(TUNING.camera, 'minAboveWater', 0, 4, 0.1);
  cam.close();

  gui.onChange(onChange);

  let visible = false;
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Backquote') {
      visible = !visible;
      gui.show(visible);
    }
  });

  return gui;
}
