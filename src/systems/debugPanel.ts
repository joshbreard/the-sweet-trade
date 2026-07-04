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
