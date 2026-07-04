/**
 * HUD is plain HTML/CSS overlaid on the canvas (no framework).
 * M0: just the fps counter. Quest tracker / hotbar / minimap arrive at M5.
 */
export function createFpsCounter(): { tick: () => void } {
  const el = document.getElementById('fps');
  if (!el) throw new Error('#fps element missing from index.html');

  let frames = 0;
  let last = performance.now();
  let fps = 0;

  const tick = () => {
    frames += 1;
    const now = performance.now();
    const elapsed = now - last;
    if (elapsed >= 500) {
      fps = (frames * 1000) / elapsed;
      el.textContent = `${fps.toFixed(0)} fps`;
      frames = 0;
      last = now;
      // Exposed for the Playwright smoke script (scripts/smoke.mjs).
      (window as unknown as { __fps: number }).__fps = fps;
    }
  };

  return { tick };
}
