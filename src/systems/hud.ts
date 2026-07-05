/**
 * HUD is plain HTML/CSS overlaid on the canvas (no framework).
 * M3: fps counter, contextual station prompt + keybind hints, and the map
 * table's chart. Quest tracker / hotbar arrive at M5.
 */

export function createStationHud(): {
  setPrompt: (text: string) => void;
  setControls: (text: string) => void;
  setChartOpen: (open: boolean) => void;
  /** Aim ring while crewing a gun; turns red during reload. */
  setReticle: (visible: boolean, reloading?: boolean) => void;
  /** Quest tracker banner ('' hides it). */
  setQuest: (text: string) => void;
  /** Hold readout: crates aboard and gold earned. */
  setHold: (crates: number, gold: number) => void;
  /** Ammo hotbar while crewing a gun. */
  setHotbar: (visible: boolean, ammo: string) => void;
  drawChart: (
    shipX: number,
    shipZ: number,
    headingRad: number,
    windFromRad: number,
    shoal: { x: number; z: number; radius: number },
  ) => void;
} {
  const prompt = document.getElementById('prompt')!;
  const controls = document.getElementById('controls')!;
  const reticle = document.getElementById('reticle')!;
  const quest = document.getElementById('quest')!;
  const hold = document.getElementById('hold')!;
  const hotbar = document.getElementById('hotbar')!;
  const chart = document.getElementById('chart') as HTMLCanvasElement;
  const ctx = chart.getContext('2d')!;

  return {
    setPrompt: (text) => {
      prompt.style.display = text ? 'block' : 'none';
      if (text) prompt.textContent = text;
    },
    setControls: (text) => {
      controls.style.display = text ? 'block' : 'none';
      if (text) controls.textContent = text;
    },
    setChartOpen: (open) => {
      chart.style.display = open ? 'block' : 'none';
    },
    setReticle: (visible, reloading = false) => {
      reticle.style.display = visible ? 'block' : 'none';
      reticle.classList.toggle('reloading', reloading);
    },
    setQuest: (text) => {
      quest.style.display = text ? 'block' : 'none';
      if (text && quest.textContent !== text) quest.textContent = text;
    },
    setHold: (crates, gold) => {
      const show = crates > 0 || gold > 0;
      hold.style.display = show ? 'block' : 'none';
      if (show) hold.textContent = `⬛ ${crates} crates · ● ${gold} gold`;
    },
    setHotbar: (visible, ammo) => {
      hotbar.classList.toggle('visible', visible);
      if (visible) {
        for (const slot of hotbar.querySelectorAll('.slot')) {
          slot.classList.toggle(
            'active',
            (slot as HTMLElement).dataset.ammo === ammo,
          );
        }
      }
    },
    drawChart: (shipX, shipZ, headingRad, windFromRad, shoal) => {
      const w = chart.width;
      const h = chart.height;
      const scale = 0.35; // world meters → chart px
      const cx = w / 2 - shipX * scale;
      const cz = h / 2 - shipZ * scale;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#efe3c8';
      ctx.fillRect(0, 0, w, h);

      // Grid: honest chartwork, no numbers.
      ctx.strokeStyle = 'rgba(43,29,20,0.15)';
      ctx.lineWidth = 1;
      for (let g = 0; g < w; g += 42) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(w, g);
        ctx.stroke();
      }

      // The shoal — the beautiful, dangerous turquoise.
      ctx.beginPath();
      ctx.arc(cx + shoal.x * scale, cz + shoal.z * scale, shoal.radius * scale, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(62,203,191,0.5)';
      ctx.fill();

      // Ship: a small arrow at chart center pointing along heading.
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-headingRad); // world -Z (heading 0) = chart up
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(6, 8);
      ctx.lineTo(-6, 8);
      ctx.closePath();
      ctx.fillStyle = '#2b1d14';
      ctx.fill();
      ctx.restore();

      // Wind: feathered arrow in the corner showing where it blows toward.
      ctx.save();
      ctx.translate(w - 46, 46);
      ctx.rotate(-(windFromRad + Math.PI));
      ctx.strokeStyle = '#b33a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.lineTo(0, -18);
      ctx.moveTo(-6, -10);
      ctx.lineTo(0, -18);
      ctx.lineTo(6, -10);
      ctx.stroke();
      ctx.restore();
    },
  };
}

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
