/**
 * M4 acceptance run: crew the starboard gun, walk fire onto the anchored
 * dummy hulk by reading the splashes (manual ballistic aim — elevation is
 * corrected shot by shot, and each shot waits for the deck roll to line up),
 * hole her, watch her flood and list, board her, save her with planks and a
 * bucket, then reopen the wounds and fight her all the way under. Asserts
 * the damage process end to end plus console/fps/luminance. Exits non-zero
 * on any failure.
 *
 * Evidence written to screenshots/: m4-*.png
 *
 * Usage: npm run smoke:m4   (HEADED=1 is unreliable here — OS focus loss
 * clears held keys by design; run headless.)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const PORT = 5199;
const URL = `http://localhost:${PORT}/`;
const failures = [];
const notes = [];

const wrapDeg = (a) => ((a + 540) % 360) - 180;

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

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: !process.env.HEADED,
    args: [
      '--use-angle=default',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-frame-rate-limit',
      '--disable-gpu-vsync',
    ],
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
  await page.waitForFunction(
    () => window.__shipReady && window.__hulkReady && window.__cannonsReady,
    { timeout: 15000 },
  );
  await page.mouse.click(640, 360); // audio unlock

  mkdirSync('screenshots', { recursive: true });
  const shot = (name) => page.screenshot({ path: `screenshots/m4-${name}.png` });

  const gunnery = () => page.evaluate(() => window.__gunnery());
  const cannonStats = () => page.evaluate(() => window.__cannonStats);
  const hulkStats = () => page.evaluate(() => window.__hulkStats());

  async function man(name) {
    await page.evaluate((n) => window.__teleport(n), name);
    await page.waitForTimeout(120);
    await page.keyboard.press('e');
    await page.waitForTimeout(120);
  }

  // In-page fps counter across the whole exchange (acceptance: 60 fps held).
  await page.evaluate(() => {
    window.__exchangeFrames = 0;
    window.__exchangeStart = performance.now();
    const loop = () => {
      window.__exchangeFrames += 1;
      if (!window.__exchangeStop) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });

  await shot('00-anchorage');

  // --- crew the starboard gun and lay it on the hulk -------------------------
  await man('cannonStarboard');
  await shot('01-aim-view');

  // Traverse until the muzzle bearing matches the target bearing.
  for (let i = 0; i < 60; i++) {
    const g = await gunnery();
    const err = wrapDeg(g.targetBearingDeg - g.muzzleBearingDeg);
    if (Math.abs(err) < 1.2) break;
    // Starboard gun: D swings toward the bow. Probe direction empirically on
    // the first pass by nudging and re-reading.
    const key = err > 0 ? 'd' : 'a';
    await page.keyboard.down(key);
    await page.waitForTimeout(Math.max(50, Math.min(500, Math.abs(err) * 40)));
    await page.keyboard.up(key);
    // If the error grew, the sign convention is flipped — swap once.
    const g2 = await gunnery();
    const err2 = wrapDeg(g2.targetBearingDeg - g2.muzzleBearingDeg);
    if (Math.abs(err2) > Math.abs(err) + 0.5) {
      const swap = err2 > 0 ? 'a' : 'd';
      await page.keyboard.down(swap);
      await page.waitForTimeout(Math.max(50, Math.min(600, Math.abs(err2) * 40)));
      await page.keyboard.up(swap);
    }
  }

  // First-guess elevation from flat-earth ballistics, then walk it by splash.
  const g0 = await gunnery();
  const v = await page.evaluate(() => window.__TUNING.cannon.muzzleSpeed);
  let elevTarget =
    (0.5 * Math.asin(Math.min(1, (g0.targetDist * 9.81) / (v * v))) * 180) / Math.PI;
  notes.push(`target ${g0.targetDist.toFixed(0)} m, first-guess elevation ${elevTarget.toFixed(1)}°`);

  async function setMeanElevation(deg) {
    // The deck rolls under the gun, so chase the average: several short reads.
    for (let i = 0; i < 40; i++) {
      const reads = [];
      for (let r = 0; r < 3; r++) {
        reads.push((await gunnery()).elevationDeg);
        await page.waitForTimeout(70);
      }
      const mean = reads.reduce((a, b) => a + b, 0) / reads.length;
      const err = deg - mean;
      if (Math.abs(err) < 0.7) return;
      const key = err > 0 ? 'w' : 's';
      await page.keyboard.down(key);
      await page.waitForTimeout(Math.max(40, Math.min(400, Math.abs(err) * 60)));
      await page.keyboard.up(key);
    }
  }

  async function fireWhenLevel(targetDeg) {
    // Wait for the roll to swing the barrel through the firing solution.
    for (let i = 0; i < 120; i++) {
      const g = await gunnery();
      if (Math.abs(g.elevationDeg - targetDeg) < 1.3) break;
      await page.waitForTimeout(60);
    }
    await page.keyboard.press('Space');
  }

  // --- the exchange: fire until she's properly holed --------------------------
  let splashShotTaken = false;
  const MAX_ROUNDS = 14;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const before = await cannonStats();
    await setMeanElevation(elevTarget);
    await fireWhenLevel(elevTarget);
    // Ball flight is ~2.5 s; wait for an outcome, then read the result.
    await page.waitForTimeout(300);
    if (!splashShotTaken) {
      await shot('02-ball-away');
    }
    await page
      .waitForFunction(
        (n) =>
          window.__cannonStats.splashes + window.__cannonStats.hulkHits >
          n.splashes + n.hulkHits,
        before,
        { timeout: 6000 },
      )
      .catch(() => {});
    const after = await cannonStats();
    if (after.hulkHits > before.hulkHits) {
      if (!splashShotTaken) {
        await shot('03-first-blood');
        splashShotTaken = true;
      }
      notes.push(`round ${round + 1}: HIT (${after.hulkHits} total)`);
    } else if (after.splashes > before.splashes) {
      const err = after.lastSplashDist - (await gunnery()).targetDist;
      elevTarget += err > 0 ? -0.8 : 0.8;
      elevTarget = Math.max(2, Math.min(21, elevTarget));
      notes.push(
        `round ${round + 1}: splash at ${after.lastSplashDist.toFixed(0)} m (${err > 0 ? 'over' : 'short'}), elevation → ${elevTarget.toFixed(1)}°`,
      );
    }
    const hs = await hulkStats();
    // The acceptance exchange is ≥6 rounds; don't stop early even if she's
    // already taking water.
    if (after.fired >= 6 && after.hulkHits >= 4 && hs.flood > 0.12) break;
    // Wait out the reload.
    await page.waitForTimeout(4200);
  }

  const exchange = await cannonStats();
  if (exchange.fired < 6) failures.push(`only ${exchange.fired} rounds fired (want ≥6 for the exchange)`);
  if (exchange.hulkHits < 2) failures.push(`only ${exchange.hulkHits} hits on the hulk (want ≥2)`);

  // fps held across the whole exchange window.
  const fps = await page.evaluate(() => {
    window.__exchangeStop = true;
    return (window.__exchangeFrames * 1000) / (performance.now() - window.__exchangeStart);
  });
  if (fps < 55) failures.push(`fps during exchange: ${fps.toFixed(1)} (want ≥55)`);

  // --- flooding: if the hits landed high, do what a gunner does — aim at her
  // waterline until the sea gets a way in ("between wind and water").
  let hs = await hulkStats();
  if (hs.flood < 0.12) {
    let lowElev = elevTarget - 1.0;
    for (let round = 0; round < 8; round++) {
      hs = await hulkStats();
      if (hs.flood >= 0.12) break;
      const before = await cannonStats();
      await setMeanElevation(lowElev);
      await fireWhenLevel(lowElev);
      await page
        .waitForFunction(
          (n) =>
            window.__cannonStats.splashes + window.__cannonStats.hulkHits >
            n.splashes + n.hulkHits,
          before,
          { timeout: 6000 },
        )
        .catch(() => {});
      const after = await cannonStats();
      if (after.splashes > before.splashes) {
        // Walk the splash onto the hull's base.
        const err = after.lastSplashDist - (await gunnery()).targetDist;
        lowElev += err > 3 ? -0.5 : err < -5 ? 0.5 : 0;
        notes.push(`waterline salvo: splash at ${after.lastSplashDist.toFixed(0)} m, elevation → ${lowElev.toFixed(1)}°`);
      } else {
        notes.push('waterline salvo: HIT');
      }
      await page.waitForTimeout(4300);
    }
  }
  await page
    .waitForFunction(() => window.__hulkStats().flood > 0.12, { timeout: 60000 })
    .catch(async () => {
      const s = await hulkStats();
      failures.push(
        `hulk never flooded past 0.12 (flood ${s.flood.toFixed(3)}, ${s.openHoles} open holes, ${s.submergedOpenHoles} submerged)`,
      );
    });
  hs = await hulkStats();
  notes.push(
    `after exchange: ${hs.holes} holes, flood ${hs.flood.toFixed(2)}, list ${hs.listDeg.toFixed(1)}°`,
  );
  await page.keyboard.press('e'); // step back from the gun
  await page.waitForTimeout(1800); // let the chase camera settle out of the hull
  await shot('04-holed-and-flooding');

  // --- board and save her -------------------------------------------------------
  await page.evaluate(() => window.__board('hulk'));
  await page.waitForTimeout(600);
  await shot('05-boarded');
  const floodAtBoarding = (await hulkStats()).flood;

  // Patch every open hole: walk the deck edge to each and hammer.
  for (let guard = 0; guard < 12; guard++) {
    hs = await hulkStats();
    const open = hs.holePositions.filter((p) => !p.patched);
    if (open.length === 0) break;
    const target = open[0];
    // Walk until the hammer prompt appears (deck clamp stops at the rail).
    for (let step = 0; step < 80; step++) {
      const prompt = await page.evaluate(
        () => document.getElementById('prompt')?.textContent ?? '',
      );
      if (prompt.includes('Hammer')) break;
      const ap = await page.evaluate(() => {
        const w = window;
        return w.__avatarLocal ? w.__avatarLocal() : null;
      });
      // Fall back to blind approach: strafe toward the hole side, then along z.
      const key =
        ap === null
          ? ['a', 'd', 'w', 's'][step % 4]
          : Math.abs(ap.x - target.x) > 1.0
            ? target.x > ap.x
              ? 'd'
              : 'a'
            : target.z > ap.z
              ? 's'
              : 'w';
      await page.keyboard.down(key);
      await page.waitForTimeout(140);
      await page.keyboard.up(key);
      await page.waitForTimeout(60);
    }
    // Swing until this hole is patched (prompt counts up, then vanishes).
    for (let swing = 0; swing < 8; swing++) {
      const before = (await hulkStats()).holePositions.filter((p) => !p.patched).length;
      await page.keyboard.press('e');
      await page.waitForTimeout(250);
      const now = (await hulkStats()).holePositions.filter((p) => !p.patched).length;
      if (now < before) break;
    }
  }
  hs = await hulkStats();
  if (hs.openHoles > 0) failures.push(`${hs.openHoles} holes still open after the plank pass`);
  await shot('06-patched');

  // Bail her out: hold Space away from the rail.
  await page.keyboard.press('w'); // step off any hole
  await page.keyboard.down('Space');
  const bailed = await page
    .waitForFunction(
      (start) => window.__hulkStats().flood < Math.max(start - 0.08, 0.01),
      floodAtBoarding,
      { timeout: 30000 },
    )
    .then(() => true)
    .catch(() => false);
  await page.keyboard.up('Space');
  if (!bailed) {
    failures.push(`bailing did not lower the flood (was ${floodAtBoarding.toFixed(2)})`);
  }
  hs = await hulkStats();
  notes.push(`saved by repair: flood ${floodAtBoarding.toFixed(2)} → ${hs.flood.toFixed(2)}, all holes patched`);
  await shot('07-bailing');

  // --- now sink her properly: the fight, not the click ---------------------------
  await page.evaluate(() => window.__board('ship'));
  await page.waitForTimeout(400);
  await man('cannonStarboard');
  for (let round = 0; round < 18; round++) {
    await setMeanElevation(elevTarget);
    await fireWhenLevel(elevTarget);
    await page.waitForTimeout(4400);
    hs = await hulkStats();
    if (hs.state !== 'afloat') break;
    if (hs.flood > 0.5 && round > 4) {
      // She's doomed and settling — let the sea finish it.
      break;
    }
  }
  const sinking = await page
    .waitForFunction(() => window.__hulkStats().state !== 'afloat', { timeout: 120000 })
    .then(() => true)
    .catch(() => false);
  if (!sinking) {
    hs = await hulkStats();
    failures.push(
      `hulk never started sinking (flood ${hs.flood.toFixed(2)}, ${hs.openHoles} open holes)`,
    );
  } else {
    // Ride her down: board the doomed hulk so the evidence shows the deck
    // going under, then step back to the sloop.
    await page.keyboard.press('e'); // leave the gun
    await page.evaluate(() => window.__board('hulk'));
    await page.waitForTimeout(1800);
    await shot('08-going-down');
    const total = await cannonStats();
    notes.push(`she went down after ${total.fired} rounds and ${total.hulkHits} hits — a fight, not a click`);
    await page.waitForTimeout(4000);
    await shot('09-awash');
    await page.evaluate(() => window.__board('ship'));
    await page
      .waitForFunction(() => window.__hulkStats().state === 'sunk', { timeout: 30000 })
      .catch(() => notes.push('slide-under still in progress at capture time'));
    await page.waitForTimeout(1500);
    await shot('10-gone');
  }

  const stats = await page.evaluate(() => window.__shipStats);
  const audioState = await page.evaluate(() => window.__audioState);
  await browser.close();

  // --- verdicts ------------------------------------------------------------------
  const { mean, min, max } = luminanceStats(
    PNG.sync.read(readFileSync('screenshots/m4-04-holed-and-flooding.png')),
  );
  if (consoleProblems.length > 0) {
    failures.push(`console not clean:\n  ${consoleProblems.join('\n  ')}`);
  }
  if (mean < 30) failures.push(`screenshot too dark (mean luminance ${mean.toFixed(1)})`);
  if (max - min < 20) failures.push(`screenshot is flat (range ${(max - min).toFixed(1)})`);
  if (!stats) failures.push('window.__shipStats missing');
  if (audioState?.unlocked && audioState.plays < 8) {
    failures.push(`only ${audioState.plays} one-shot sounds played during the fight`);
  }

  console.log(`fps during exchange: ${fps.toFixed(1)}`);
  console.log(`rounds fired: ${exchange.fired}, hits: ${exchange.hulkHits}, splashes: ${exchange.splashes}`);
  console.log(`mean luminance: ${mean.toFixed(1)} (range ${min.toFixed(0)}–${max.toFixed(0)})`);
  for (const n of notes) console.log(`note: ${n}`);
  console.log('evidence: screenshots/m4-*.png');
  console.log(failures.length === 0 ? 'SMOKE PASS' : `SMOKE FAIL\n${failures.join('\n')}`);
} catch (err) {
  failures.push(String(err));
  console.error('SMOKE FAIL', err);
} finally {
  vite.kill();
}

process.exit(failures.length === 0 ? 0 : 1);
