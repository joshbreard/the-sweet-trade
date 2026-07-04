/**
 * M0 smoke test: boot the dev server, load the page in Chromium, and verify
 * the acceptance items — console clean, ~60 fps, non-black canvas with sky.
 * Saves evidence to screenshots/m0-smoke.png. Exits non-zero on any failure.
 *
 * Usage: npm run smoke
 * Headless WebGL gotcha (CLAUDE.md rule 4): if the screenshot fails the
 * brightness check but the page works in a real browser, re-run headed:
 *   HEADED=1 npm run smoke
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const PORT = 5199;
const URL = `http://localhost:${PORT}/`;
const SCREENSHOT = 'screenshots/m0-smoke.png';
const failures = [];

// --- start vite ---------------------------------------------------------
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

  // --- load page, capture console --------------------------------------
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

  // --- fps: count rAF frames over 3 s (skip the first second of warmup) --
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

  // --- screenshot evidence ----------------------------------------------
  mkdirSync('screenshots', { recursive: true });
  await page.screenshot({ path: SCREENSHOT });
  await browser.close();

  // --- verify the screenshot is a sky, not a black canvas ----------------
  const png = PNG.sync.read(readFileSync(SCREENSHOT));
  let sum = 0;
  let min = 255;
  let max = 0;
  const pixels = png.width * png.height;
  for (let i = 0; i < png.data.length; i += 4) {
    const lum = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
    sum += lum;
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  const meanLum = sum / pixels;

  // --- verdicts -----------------------------------------------------------
  if (consoleProblems.length > 0) {
    failures.push(`console not clean:\n  ${consoleProblems.join('\n  ')}`);
  }
  if (fps < 55) failures.push(`fps too low: ${fps.toFixed(1)} (want ~60)`);
  if (meanLum < 30) failures.push(`screenshot too dark (mean luminance ${meanLum.toFixed(1)}) — black canvas?`);
  if (max - min < 20) failures.push(`screenshot is flat (range ${(max - min).toFixed(1)}) — no gradient visible`);

  console.log(`fps: ${fps.toFixed(1)}`);
  console.log(`mean luminance: ${meanLum.toFixed(1)} (range ${min.toFixed(0)}–${max.toFixed(0)})`);
  console.log(`screenshot: ${SCREENSHOT}`);
  console.log(failures.length === 0 ? 'SMOKE PASS' : `SMOKE FAIL\n${failures.join('\n')}`);
} catch (err) {
  failures.push(String(err));
  console.error('SMOKE FAIL', err);
} finally {
  vite.kill();
}

process.exit(failures.length === 0 ? 0 : 1);
