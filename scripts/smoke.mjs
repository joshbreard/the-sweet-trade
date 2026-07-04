/**
 * M1 smoke test: boot the dev server, load the page in Chrome, and verify the
 * acceptance items — console clean, ~60 fps, wave motion visible across a
 * 5-screenshot burst, and a side-by-side composite against the reference
 * render for the eyeball check. Exits non-zero on any failure.
 *
 * Evidence written to screenshots/: m1-burst-0..4.png, m1-side-by-side.png
 *
 * Usage: npm run smoke
 * Headless WebGL gotcha (CLAUDE.md rule 4): if screenshots fail the
 * brightness check but the page works in a real browser, re-run headed:
 *   HEADED=1 npm run smoke
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const PORT = 5199;
const URL = `http://localhost:${PORT}/`;
const BURST_COUNT = 5;
const BURST_INTERVAL_MS = 350;
const failures = [];

// --- helpers -------------------------------------------------------------
function luminanceStats(png, fromRow = 0) {
  let sum = 0;
  let min = 255;
  let max = 0;
  const start = fromRow * png.width * 4;
  const count = png.width * (png.height - fromRow);
  for (let i = start; i < png.data.length; i += 4) {
    const lum = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
    sum += lum;
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  return { mean: sum / count, min, max };
}

// Mean absolute luminance difference between two same-size frames, lower
// region only (that's where the water lives).
function motionBetween(a, b, fromRowFraction = 0.45) {
  const fromRow = Math.floor(a.height * fromRowFraction);
  let sum = 0;
  const start = fromRow * a.width * 4;
  const count = a.width * (a.height - fromRow);
  for (let i = start; i < a.data.length; i += 4) {
    const la = 0.2126 * a.data[i] + 0.7152 * a.data[i + 1] + 0.0722 * a.data[i + 2];
    const lb = 0.2126 * b.data[i] + 0.7152 * b.data[i + 1] + 0.0722 * b.data[i + 2];
    sum += Math.abs(la - lb);
  }
  return sum / count;
}

function scaleToHeight(png, targetH) {
  const targetW = Math.round((png.width * targetH) / png.height);
  const out = new PNG({ width: targetW, height: targetH });
  for (let y = 0; y < targetH; y++) {
    const sy = Math.floor((y * png.height) / targetH);
    for (let x = 0; x < targetW; x++) {
      const sx = Math.floor((x * png.width) / targetW);
      const si = (sy * png.width + sx) * 4;
      const di = (y * targetW + x) * 4;
      out.data[di] = png.data[si];
      out.data[di + 1] = png.data[si + 1];
      out.data[di + 2] = png.data[si + 2];
      out.data[di + 3] = 255;
    }
  }
  return out;
}

function composeSideBySide(left, right) {
  const out = new PNG({ width: left.width + right.width, height: Math.max(left.height, right.height) });
  for (const [img, xOff] of [
    [left, 0],
    [right, left.width],
  ]) {
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const si = (y * img.width + x) * 4;
        const di = (y * out.width + x + xOff) * 4;
        out.data[di] = img.data[si];
        out.data[di + 1] = img.data[si + 1];
        out.data[di + 2] = img.data[si + 2];
        out.data[di + 3] = 255;
      }
    }
  }
  return out;
}

// --- start vite ----------------------------------------------------------
const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], {
  stdio: 'pipe',
});
vite.stderr.on('data', (d) => process.stderr.write(d));

async function waitForServer(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(URL);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`dev server not reachable at ${URL} within ${timeoutMs}ms`);
}

try {
  await waitForServer();

  // channel: 'chrome' drives the locally installed Google Chrome — no
  // Playwright browser download needed (matches the MCP config in .mcp.json).
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: !process.env.HEADED,
    args: ['--use-angle=default'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

  const consoleProblems = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      consoleProblems.push(`[${msg.type()}] ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => consoleProblems.push(`[pageerror] ${err.message}`));
  page.on('requestfailed', (req) =>
    consoleProblems.push(`[requestfailed] ${req.url()} — ${req.failure()?.errorText}`),
  );

  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('canvas');

  // --- fps: count rAF frames over 3 s (skip the first second of warmup) ---
  await page.waitForTimeout(1000);
  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let frames = 0;
        const start = performance.now();
        const loop = () => {
          frames += 1;
          const elapsed = performance.now() - start;
          if (elapsed < 3000) requestAnimationFrame(loop);
          else resolve((frames * 1000) / elapsed);
        };
        requestAnimationFrame(loop);
      }),
  );

  // --- burst screenshots for the wave-motion check -------------------------
  mkdirSync('screenshots', { recursive: true });
  const burstPaths = [];
  for (let i = 0; i < BURST_COUNT; i++) {
    const path = `screenshots/m1-burst-${i}.png`;
    await page.screenshot({ path });
    burstPaths.push(path);
    if (i < BURST_COUNT - 1) await page.waitForTimeout(BURST_INTERVAL_MS);
  }
  await browser.close();

  const frames = burstPaths.map((p) => PNG.sync.read(readFileSync(p)));

  // --- side-by-side composite vs the reference render ----------------------
  const reference = PNG.sync.read(readFileSync('reference/target-render.png'));
  const sideBySide = composeSideBySide(scaleToHeight(reference, frames[2].height), frames[2]);
  writeFileSync('screenshots/m1-side-by-side.png', PNG.sync.write(sideBySide));

  // --- verdicts -------------------------------------------------------------
  const { mean, min, max } = luminanceStats(frames[2]);
  const motions = [];
  for (let i = 1; i < frames.length; i++) motions.push(motionBetween(frames[i - 1], frames[i]));
  const meanMotion = motions.reduce((a, b) => a + b, 0) / motions.length;

  if (consoleProblems.length > 0) {
    failures.push(`console not clean:\n  ${consoleProblems.join('\n  ')}`);
  }
  if (fps < 55) failures.push(`fps too low: ${fps.toFixed(1)} (want ~60)`);
  if (mean < 30) failures.push(`screenshot too dark (mean luminance ${mean.toFixed(1)}) — black canvas?`);
  if (max - min < 20) failures.push(`screenshot is flat (range ${(max - min).toFixed(1)})`);
  if (meanMotion < 1.0) {
    failures.push(`no visible wave motion (mean frame diff ${meanMotion.toFixed(2)} in water region)`);
  }

  console.log(`fps: ${fps.toFixed(1)}`);
  console.log(`mean luminance: ${mean.toFixed(1)} (range ${min.toFixed(0)}–${max.toFixed(0)})`);
  console.log(`wave motion (mean frame diff): ${meanMotion.toFixed(2)} across ${BURST_COUNT} frames`);
  console.log(`evidence: ${burstPaths.join(', ')}, screenshots/m1-side-by-side.png`);
  console.log(failures.length === 0 ? 'SMOKE PASS' : `SMOKE FAIL\n${failures.join('\n')}`);
} catch (err) {
  failures.push(String(err));
  console.error('SMOKE FAIL', err);
} finally {
  vite.kill();
}

process.exit(failures.length === 0 ? 0 : 1);
