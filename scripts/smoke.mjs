/**
 * M2 smoke test: boot the dev server, load the page in Chrome, and verify the
 * acceptance items — console clean, ~60 fps, and a 10 s capture series of the
 * ship riding the swell. Buoyancy is asserted numerically via window.__shipStats
 * (never clipping under / hovering) and heel via maxHeelDeg during the
 * scripted rudder cycle. Exits non-zero on any failure.
 *
 * Evidence written to screenshots/: m2-series-00..10.png
 *
 * Usage: npm run smoke
 * Headless WebGL gotcha (CLAUDE.md rule 4): if screenshots fail the
 * brightness check but the page works in a real browser, re-run headed:
 *   HEADED=1 npm run smoke
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const PORT = 5199;
const URL = `http://localhost:${PORT}/`;
const SERIES_COUNT = 11; // 10 s at 1 s intervals
const SERIES_INTERVAL_MS = 1000;
// Buoyancy deviation (ship y minus water y) must stay within this margin of
// the tuned draft — beyond it the hull is visibly clipping under or hovering.
const DEV_MARGIN_M = 1.0;
const MIN_HEEL_DEG = 4;
const failures = [];

function luminanceStats(png) {
  let sum = 0;
  let min = 255;
  let max = 0;
  const count = png.width * png.height;
  for (let i = 0; i < png.data.length; i += 4) {
    const lum = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
    sum += lum;
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  return { mean: sum / count, min, max };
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
  await page.waitForFunction(() => window.__shipReady === true, { timeout: 15000 });

  // --- fps: count rAF frames over 3 s ------------------------------------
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

  // --- 10 s capture series -------------------------------------------------
  mkdirSync('screenshots', { recursive: true });
  const seriesPaths = [];
  for (let i = 0; i < SERIES_COUNT; i++) {
    const path = `screenshots/m2-series-${String(i).padStart(2, '0')}.png`;
    await page.screenshot({ path });
    seriesPaths.push(path);
    if (i < SERIES_COUNT - 1) await page.waitForTimeout(SERIES_INTERVAL_MS);
  }

  const stats = await page.evaluate(() => window.__shipStats);
  await browser.close();

  // --- verdicts -------------------------------------------------------------
  const { mean, min, max } = luminanceStats(PNG.sync.read(readFileSync(seriesPaths[5])));

  if (consoleProblems.length > 0) {
    failures.push(`console not clean:\n  ${consoleProblems.join('\n  ')}`);
  }
  if (fps < 55) failures.push(`fps too low: ${fps.toFixed(1)} (want ~60)`);
  if (mean < 30) failures.push(`screenshot too dark (mean luminance ${mean.toFixed(1)})`);
  if (max - min < 20) failures.push(`screenshot is flat (range ${(max - min).toFixed(1)})`);

  if (!stats) {
    failures.push('window.__shipStats missing — ship system not running');
  } else {
    const lo = stats.heightOffset - DEV_MARGIN_M;
    const hi = stats.heightOffset + DEV_MARGIN_M;
    if (stats.minDev < lo) {
      failures.push(`hull clips under: min deviation ${stats.minDev.toFixed(2)} m < ${lo.toFixed(2)} m`);
    }
    if (stats.maxDev > hi) {
      failures.push(`hull hovers: max deviation ${stats.maxDev.toFixed(2)} m > ${hi.toFixed(2)} m`);
    }
    if (stats.maxHeelDeg < MIN_HEEL_DEG) {
      failures.push(`no visible heel: max ${stats.maxHeelDeg.toFixed(1)}° < ${MIN_HEEL_DEG}°`);
    }
  }

  console.log(`fps: ${fps.toFixed(1)}`);
  console.log(`mean luminance: ${mean.toFixed(1)} (range ${min.toFixed(0)}–${max.toFixed(0)})`);
  if (stats) {
    console.log(
      `buoyancy dev: ${stats.minDev.toFixed(2)}..${stats.maxDev.toFixed(2)} m (draft ${stats.heightOffset} m), max heel ${stats.maxHeelDeg.toFixed(1)}°`,
    );
  }
  console.log(`evidence: ${seriesPaths[0]} .. ${seriesPaths.at(-1)}`);
  console.log(failures.length === 0 ? 'SMOKE PASS' : `SMOKE FAIL\n${failures.join('\n')}`);
} catch (err) {
  failures.push(String(err));
  console.error('SMOKE FAIL', err);
} finally {
  vite.kill();
}

process.exit(failures.length === 0 ? 0 : 1);
