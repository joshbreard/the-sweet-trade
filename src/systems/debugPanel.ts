import GUI from 'lil-gui';
import { TUNING } from '../config/tuning';

/**
 * Runtime tuning panel (CLAUDE.md rule 5). Hidden by default; toggle with `~`
 * (the Backquote key). Every TUNING group gets a folder here as it appears.
 */
export function initDebugPanel(onSkyChange: () => void): GUI {
  const gui = new GUI({ title: 'tuning' });
  gui.hide();

  const sky = gui.addFolder('sky');
  sky.addColor(TUNING.sky, 'zenithColor');
  sky.addColor(TUNING.sky, 'midColor');
  sky.addColor(TUNING.sky, 'horizonColor');
  sky.addColor(TUNING.sky, 'sunGlowColor');
  sky.add(TUNING.sky, 'horizonFalloff', 0.5, 5, 0.05);
  sky.add(TUNING.sky, 'sunAzimuthDeg', -180, 180, 1);
  sky.add(TUNING.sky, 'sunElevationDeg', 0, 90, 1);
  sky.add(TUNING.sky, 'sunGlowTightness', 1, 64, 0.5);
  sky.onChange(onSkyChange);

  let visible = false;
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Backquote') {
      visible = !visible;
      gui.show(visible);
    }
  });

  return gui;
}
