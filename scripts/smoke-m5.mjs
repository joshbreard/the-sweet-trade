/**
 * M5 acceptance run — the full raid, twice:
 *
 * Ending A (surrender): spot the laden merchant on her downwind lane, raise
 * anchor, run her down through a forced wind shift, chain into her rig until
 * she strikes her colors, lay alongside, swing over, winch the cargo across,
 * and sell it at the freeport pier. Timed — must fit the 4–8 minute arc.
 *
 * Ending B (sink + floating cargo): a fresh merchant, crippled and then
 * hulled at the waterline until she goes down; her cargo floats; we haul it
 * from the water. We score cargo STOLEN — gold only ever comes from crates
 * hauled aboard and sold.
 *
 * Evidence written to screenshots/: m5-*.png
 * Usage: npm run smoke:m5   (headless only — held keys die on window blur)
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
    () =>
      window.__shipReady &&
      window.__merchantReady &&
      window.__cannonsReady &&
      window.__freeportReady,
    { timeout: 15000 },
  );
  await page.mouse.click(640, 360);

  mkdirSync('screenshots', { recursive: true });
  const shot = (name) => page.screenshot({ path: `screenshots/m5-${name}.png` });

  const sailing = () => page.evaluate(() => window.__sailing);
  const merchant = () => page.evaluate(() => window.__merchantStats());
  const gunnery = () => page.evaluate(() => window.__gunnery());
  const cannonStats = () => page.evaluate(() => window.__cannonStats);
  const cargoStats = () => page.evaluate(() => window.__cargoStats());
  const promptText = () =>
    page.evaluate(() => document.getElementById('prompt')?.textContent ?? '');
  const questText = () =>
    page.evaluate(() => document.getElementById('quest')?.textContent ?? '');

  async function man(name) {
    await page.evaluate((n) => window.__teleport(n), name);
    await page.waitForTimeout(120);
    await page.keyboard.press('e');
    await page.waitForTimeout(120);
  }
  const stepAway = async () => {
    await page.keyboard.press('e');
    await page.waitForTimeout(120);
  };

  const holdKey = async (key, ms) => {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
  };

  // Man the wheel and bring the bow to desiredDeg, then center the rudder.
  async function steerTo(desiredDeg) {
    await man('wheel');
    for (let i = 0; i < 90; i++) {
      const s = await sailing();
      const headingDeg = (s.heading * 180) / Math.PI;
      const err = wrapDeg(desiredDeg - headingDeg);
      if (Math.abs(err) < 6) break;
      await holdKey(err > 0 ? 'd' : 'a', 350);
      await page.waitForTimeout(200);
    }
    for (let i = 0; i < 30; i++) {
      const s = await sailing();
      if (Math.abs(s.rudderTarget) < 0.08) break;
      await holdKey(s.rudderTarget > 0 ? 'a' : 'd', 120);
    }
    await stepAway();
  }

  async function trim() {
    await man('trimRope');
    for (let i = 0; i < 40; i++) {
      const s = await sailing();
      const ideal = Math.max(-65, Math.min(65, s.relWindDeg / 2));
      const err = ideal - s.trimDeg;
      if (Math.abs(err) < 2.5) break;
      await holdKey(err > 0 ? 'd' : 'a', Math.max(60, Math.min(600, (Math.abs(err) / 40) * 1000)));
    }
    await stepAway();
  }

  async function setCanvas(amount) {
    await man('sailLine');
    for (let i = 0; i < 20; i++) {
      const s = await sailing();
      const err = amount - s.sailAmount;
      if (Math.abs(err) < 0.06) break;
      await holdKey(err > 0 ? 'w' : 's', Math.max(80, (Math.abs(err) / 0.45) * 1000));
    }
    await stepAway();
  }

  // --- boot state -------------------------------------------------------------
  let m = await merchant();
  if (m.mode !== 'cruising') failures.push(`merchant should boot cruising, got ${m.mode}`);
  if (m.cratesLeft !== 3) failures.push(`merchant should carry 3 crates, got ${m.cratesLeft}`);
  const q0 = await questText();
  if (!/run her down/i.test(q0)) failures.push(`boot quest reads "${q0}"`);
  await shot('00-spot');
  const arcStart = Date.now();

  // --- get under way ------------------------------------------------------------
  await man('capstan');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => window.__sailing.anchor === 'up', { timeout: 12000 });
  await page.keyboard.up('Space');
  await stepAway();
  await setCanvas(1.0);
  await trim();

  // --- the chase: intercept, with a wind shift forced mid-way --------------------
  let shifted = false;
  let windBefore = 0;
  let dist = Infinity;
  for (let leg = 0; leg < 40; leg++) {
    const g = await gunnery(); // targetBearing/Dist track the merchant
    dist = g.targetDist;
    if (dist < 110) break;
    m = await merchant();
    // Lead the chase: aim at where she'll be in dist/6 seconds.
    const lead = dist / 6;
    const mrad = (m.headingDeg * Math.PI) / 180;
    const aheadX = m.x + -Math.sin(mrad) * m.speed * lead;
    const aheadZ = m.z + -Math.cos(mrad) * m.speed * lead;
    // Bearing to that point from the gun origin is close enough to the bow's.
    const s = await sailing();
    const headingDeg = (s.heading * 180) / Math.PI;
    // World bearing of the intercept point relative to us: reuse gunnery's
    // frame by nudging: steer toward target bearing adjusted by the lead.
    const bearingNow = g.targetBearingDeg;
    const leadAdjust = wrapDeg(
      (Math.atan2(aheadX - m.x, aheadZ - m.z) * 180) / Math.PI - m.headingDeg,
    );
    const desired = bearingNow + Math.max(-25, Math.min(25, leadAdjust * 0.4));
    if (Math.abs(wrapDeg(desired - headingDeg)) > 10) await steerTo(desired);
    await trim();
    if (!shifted && dist < 330) {
      windBefore = (await sailing()).relWindDeg;
      await page.evaluate(() => window.__forceWindShift(38));
      shifted = true;
      notes.push('wind shift forced mid-chase');
    }
    await page.waitForTimeout(3500);
  }
  if (dist >= 110) failures.push(`never closed on the merchant (dist ${dist.toFixed(0)} m)`);
  m = await merchant();
  if (m.mode !== 'fleeing') {
    failures.push(`merchant should be fleeing with a pirate this close, got ${m.mode}`);
  }
  if (shifted) {
    const relNow = (await sailing()).relWindDeg;
    notes.push(`relative wind ${windBefore.toFixed(0)}° → ${relNow.toFixed(0)}° across the shift`);
  }
  await shot('01-the-chase');

  // --- the fight: chain into her rig ------------------------------------------
  // Match her course so the broadside holds its bearing, shorten canvas.
  m = await merchant();
  await steerTo(m.headingDeg);
  await setCanvas(0.5);
  await trim();

  const gunSide = async () => {
    // Whichever beam she's on.
    const g = await gunnery();
    const s = await sailing();
    const rel = wrapDeg(g.targetBearingDeg - (s.heading * 180) / Math.PI);
    return rel > 0 ? 'cannonStarboard' : 'cannonPort';
  };

  await man(await gunSide());
  await page.keyboard.press('2'); // chain
  let cs = await cannonStats();
  if (cs.ammo !== 'chain') failures.push(`ammo select failed (got ${cs.ammo})`);

  async function traverseToLead(leadDeg) {
    for (let i = 0; i < 40; i++) {
      const g = await gunnery();
      const err = wrapDeg(g.targetBearingDeg + leadDeg - g.muzzleBearingDeg);
      if (Math.abs(err) < 1.2) return true;
      const before = err;
      await holdKey(err > 0 ? 'd' : 'a', Math.max(50, Math.min(450, Math.abs(err) * 40)));
      const g2 = await gunnery();
      const err2 = wrapDeg(g2.targetBearingDeg + leadDeg - g2.muzzleBearingDeg);
      if (Math.abs(err2) > Math.abs(before) + 0.5) {
        await holdKey(err2 > 0 ? 'a' : 'd', Math.max(50, Math.min(500, Math.abs(err2) * 40)));
      }
    }
    return false;
  }

  async function setElevation(deg) {
    for (let i = 0; i < 30; i++) {
      const reads = [];
      for (let r = 0; r < 3; r++) {
        reads.push((await gunnery()).elevationDeg);
        await page.waitForTimeout(60);
      }
      const mean = reads.reduce((a, b) => a + b, 0) / reads.length;
      const err = deg - mean;
      if (Math.abs(err) < 0.7) return;
      await holdKey(err > 0 ? 'w' : 's', Math.max(40, Math.min(400, Math.abs(err) * 60)));
    }
  }

  const flatElevation = (d, bias) =>
    Math.max(2, Math.min(21, (0.5 * Math.asin(Math.min(1, (d * 9.81) / (42 * 42))) * 180) / Math.PI + bias));

  let elevBias = 1.0; // aim for the rig, a touch above the waterline solution
  let struck = false;
  for (let round = 0; round < 24 && !struck; round++) {
    m = await merchant();
    if (m.mode === 'surrendered') break;
    const g = await gunnery();
    // Off the traverse arc? Re-match her course first.
    const s = await sailing();
    const rel = wrapDeg(g.targetBearingDeg - (s.heading * 180) / Math.PI);
    if (Math.abs(Math.abs(rel) - 90) > 26) {
      await stepAway();
      m = await merchant();
      await steerTo(m.headingDeg);
      await trim();
      await man(await gunSide());
      await page.keyboard.press('2');
    }
    // Lead: her lateral speed across our line of sight.
    const losDeg = g.targetBearingDeg;
    const crossing = Math.sin(((m.headingDeg - losDeg) * Math.PI) / 180) * m.speed;
    const leadDeg = (-(crossing * (g.targetDist / 40)) / g.targetDist) * (180 / Math.PI);
    await traverseToLead(leadDeg);
    await setElevation(flatElevation(g.targetDist, elevBias));
    const before = await cannonStats();
    await page.keyboard.press('Space');
    await page
      .waitForFunction(
        (n) =>
          window.__cannonStats.splashes +
            window.__cannonStats.chainHits +
            window.__cannonStats.hulkHits >
          n.splashes + n.chainHits + n.hulkHits,
        before,
        { timeout: 6000 },
      )
      .catch(() => {});
    const after = await cannonStats();
    if (after.chainHits > before.chainHits) {
      m = await merchant();
      notes.push(`chain round ${round + 1}: RIG HIT — sail health ${m.sailHealth.toFixed(2)}`);
      if (round === 0) await shot('02-chain-into-the-rig');
    } else if (after.splashes > before.splashes) {
      const err = after.lastSplashDist - (await gunnery()).targetDist;
      elevBias += err > 0 ? -0.5 : 0.5;
      elevBias = Math.max(-1, Math.min(4, elevBias));
    } else if (after.hulkHits > before.hulkHits) {
      elevBias += 0.6; // struck the hull — the rig is higher
    }
    m = await merchant();
    if (m.mode === 'surrendered') {
      struck = true;
      break;
    }
    await page.waitForTimeout(4200);
  }
  await page
    .waitForFunction(() => window.__merchantStats().mode === 'surrendered', {
      timeout: 20000,
    })
    .catch(() => {});
  m = await merchant();
  if (m.mode !== 'surrendered') {
    failures.push(`she never struck her colors (mode ${m.mode}, sails ${m.sailHealth.toFixed(2)})`);
  } else {
    notes.push(`she struck her colors (sails ${m.sailHealth.toFixed(2)}, crew ${m.crew})`);
  }
  await stepAway();
  await page.waitForTimeout(1800);
  await shot('03-struck-colors');

  // --- lay alongside and take the cargo ------------------------------------------
  m = await merchant();
  let g = await gunnery();
  await setCanvas(0.35);
  await steerTo(g.targetBearingDeg);
  await trim();
  for (let i = 0; i < 60; i++) {
    g = await gunnery();
    if (g.targetDist < 12.5) break;
    if (g.targetDist > 30) {
      const s = await sailing();
      const headingDeg = (s.heading * 180) / Math.PI;
      if (Math.abs(wrapDeg(g.targetBearingDeg - headingDeg)) > 12) {
        await steerTo(g.targetBearingDeg);
        await trim();
      }
    } else {
      await setCanvas(0.12); // glide the last length
    }
    await page.waitForTimeout(1500);
  }
  await man('capstan');
  await page.keyboard.press('f'); // hook down — hold station alongside
  await stepAway();
  g = await gunnery();
  if (g.targetDist > 14) failures.push(`never laid alongside (${g.targetDist.toFixed(0)} m off)`);

  await page
    .waitForFunction(
      () => (document.getElementById('prompt')?.textContent ?? '').includes('Swing across'),
      { timeout: 8000 },
    )
    .catch(async () => failures.push(`no boarding prompt (prompt: "${await promptText()}")`));
  await page.keyboard.press('e');
  await page.waitForTimeout(600);
  await shot('04-swung-across');

  // Winch every crate: walk the deck to each one.
  for (let guard = 0; guard < 6; guard++) {
    m = await merchant();
    if (m.cratesLeft === 0) break;
    const target = m.crateLocals[0];
    for (let step = 0; step < 90; step++) {
      const p = await promptText();
      if (p.includes('Winch')) break;
      const ap = await page.evaluate(() => window.__avatarLocal());
      const key =
        Math.abs(target.x - ap.x) > 0.5
          ? target.x > ap.x
            ? 'd'
            : 'a'
          : target.z > ap.z
            ? 's'
            : 'w';
      await holdKey(key, 130);
      await page.waitForTimeout(50);
    }
    const before = (await cargoStats()).crates;
    await page.keyboard.press('e');
    await page.waitForTimeout(300);
    if ((await cargoStats()).crates === before) {
      notes.push('winch press missed — retrying');
    }
  }
  const held = (await cargoStats()).crates;
  if (held < 3) failures.push(`only winched ${held}/3 crates`);
  await shot('05-cargo-winched');

  // Swing home: walk clear of the crates' spots, then E.
  for (let i = 0; i < 40; i++) {
    const p = await promptText();
    if (p.includes('Swing back')) break;
    await holdKey('w', 140);
  }
  await page.keyboard.press('e');
  await page.waitForTimeout(400);

  // --- to the freeport, and the payoff -------------------------------------------
  await man('capstan');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => window.__sailing.anchor === 'up', { timeout: 12000 });
  await page.keyboard.up('Space');
  await stepAway();
  await setCanvas(1.0);

  // Expose the pier bearing through the merchant-independent route: steer by
  // world coordinates using __shipPos (added for this run) — fall back to the
  // freeport constants against the sailing heading.
  const pier = await page.evaluate(() => ({
    x: window.__TUNING.freeport.x,
    z: window.__TUNING.freeport.z,
    radius: window.__TUNING.freeport.sellRadius,
  }));
  let pierDist = Infinity;
  for (let leg = 0; leg < 50; leg++) {
    const pos = await page.evaluate(() => window.__shipPos());
    pierDist = Math.hypot(pier.x - pos.x, pier.z - pos.z);
    if (pierDist < pier.radius - 4) break;
    const bearing = (Math.atan2(-(pier.x - pos.x), -(pier.z - pos.z)) * 180) / Math.PI;
    const s = await sailing();
    const headingDeg = (s.heading * 180) / Math.PI;
    if (Math.abs(wrapDeg(bearing - headingDeg)) > 12) {
      await steerTo(bearing);
      await trim();
    } else if (leg % 3 === 0) {
      await trim();
    }
    if (pierDist < 60) await setCanvas(0.35);
    await page.waitForTimeout(3000);
  }
  if (pierDist >= pier.radius) {
    failures.push(`never reached the pier (${pierDist.toFixed(0)} m out)`);
  }
  await man('capstan');
  await page.keyboard.press('f');
  await stepAway();
  await page
    .waitForFunction(
      () => (document.getElementById('prompt')?.textContent ?? '').includes('Sell'),
      { timeout: 8000 },
    )
    .catch(async () => failures.push(`no sell prompt at the pier ("${await promptText()}")`));
  await page.keyboard.press('e');
  await page.waitForTimeout(500);
  const afterSale = await cargoStats();
  if (afterSale.gold < 30) failures.push(`sale paid ${afterSale.gold} gold (want 30)`);
  const arcMinutes = (Date.now() - arcStart) / 60000;
  if (arcMinutes > 8.5) failures.push(`arc took ${arcMinutes.toFixed(1)} min (want 4–8)`);
  notes.push(`ending A complete: ${afterSale.gold} gold in ${arcMinutes.toFixed(1)} min`);
  await shot('06-paid-at-the-pier');

  // --- ending B: sink her and take the cargo from the sea -------------------------
  const posB = await page.evaluate(() => window.__shipPos());
  const sB = await sailing();
  const rightX = -(-Math.cos(sB.heading));
  const rightZ = -Math.sin(sB.heading);
  await page.evaluate(
    ([x, z]) => window.__respawnMerchant(x, z),
    [posB.x + Math.cos(sB.heading) * 0 + rightX * 85, posB.z + rightZ * 85],
  );
  await page.waitForTimeout(500);
  m = await merchant();
  notes.push(`ending B: fresh merchant ${(await gunnery()).targetDist.toFixed(0)} m off`);

  // Chain her to a stop first (a stationary target sinks honestly), then
  // ball her at the waterline until the sea takes her.
  await man(await gunSide());
  await page.keyboard.press('2');
  for (let round = 0; round < 20; round++) {
    m = await merchant();
    if (m.mode === 'surrendered') break;
    g = await gunnery();
    const s = await sailing();
    const rel = wrapDeg(g.targetBearingDeg - (s.heading * 180) / Math.PI);
    if (Math.abs(rel) > 88 + 26 || Math.abs(rel) < 88 - 26) {
      // Anchored: swap beams if she crosses our bow/stern line.
      await stepAway();
      await man(await gunSide());
      await page.keyboard.press('2');
    }
    const crossing = Math.sin(((m.headingDeg - g.targetBearingDeg) * Math.PI) / 180) * m.speed;
    const leadDeg = (-(crossing * (g.targetDist / 40)) / g.targetDist) * (180 / Math.PI);
    await traverseToLead(leadDeg);
    await setElevation(flatElevation(g.targetDist, elevBias));
    await page.keyboard.press('Space');
    await page.waitForTimeout(4300);
  }
  m = await merchant();
  if (m.mode !== 'surrendered') failures.push(`ending B: never stopped her (${m.mode})`);

  await page.keyboard.press('1'); // ball
  for (let round = 0; round < 22; round++) {
    m = await merchant();
    if (m.mode === 'sinking' || m.mode === 'sunk') break;
    g = await gunnery();
    await traverseToLead(0);
    await setElevation(flatElevation(g.targetDist, -0.3)); // at her waterline
    await page.keyboard.press('Space');
    await page.waitForTimeout(4300);
  }
  const sank = await page
    .waitForFunction(
      () => ['sinking', 'sunk'].includes(window.__merchantStats().mode),
      { timeout: 90000 },
    )
    .then(() => true)
    .catch(() => false);
  if (!sank) {
    m = await merchant();
    failures.push(`ending B: she never went down (flood ${m.flood.toFixed(2)})`);
  } else {
    await shot('07-going-down-with-cargo');
    await page.waitForFunction(() => window.__merchantStats().mode === 'sunk', {
      timeout: 40000,
    });
    await page.waitForTimeout(800);
    const floating = (await cargoStats()).floating;
    if (floating.length < 3) {
      failures.push(`only ${floating.length} crates floating after the sink`);
    } else {
      notes.push(`she went down; ${floating.length} crates in the water`);
    }
    await shot('08-cargo-floats');

    // Haul one aboard: raise anchor, drift down on the nearest crate.
    await stepAway();
    await man('capstan');
    await page.keyboard.down('Space');
    await page.waitForFunction(() => window.__sailing.anchor === 'up', { timeout: 12000 });
    await page.keyboard.up('Space');
    await stepAway();
    await setCanvas(0.5);
    let hauled = false;
    for (let leg = 0; leg < 40; leg++) {
      const c = await cargoStats();
      const pos = await page.evaluate(() => window.__shipPos());
      if (c.floating.length === 0) break;
      let best = c.floating[0];
      let bestD = Infinity;
      for (const f of c.floating) {
        const d = Math.hypot(f.x - pos.x, f.z - pos.z);
        if (d < bestD) {
          bestD = d;
          best = f;
        }
      }
      const p = await promptText();
      if (p.includes('Haul')) {
        const before = c.crates;
        await page.keyboard.press('e');
        await page.waitForTimeout(300);
        if ((await cargoStats()).crates > before) {
          hauled = true;
          break;
        }
      }
      const bearing = (Math.atan2(-(best.x - pos.x), -(best.z - pos.z)) * 180) / Math.PI;
      const s = await sailing();
      const headingDeg = (s.heading * 180) / Math.PI;
      if (bestD > 25 && Math.abs(wrapDeg(bearing - headingDeg)) > 14) {
        await steerTo(bearing);
        await trim();
      }
      if (bestD < 20) await setCanvas(0.15);
      await page.waitForTimeout(1800);
    }
    if (!hauled) failures.push('ending B: never hauled a floating crate aboard');
    else notes.push('ending B: cargo stolen from the sea — sunk cargo pays nobody');
    await shot('09-hauled-from-the-sea');
  }

  const audioState = await page.evaluate(() => window.__audioState);
  await browser.close();

  // --- verdicts --------------------------------------------------------------------
  const { mean, min, max } = luminanceStats(
    PNG.sync.read(readFileSync('screenshots/m5-03-struck-colors.png')),
  );
  if (consoleProblems.length > 0) {
    failures.push(`console not clean:\n  ${consoleProblems.join('\n  ')}`);
  }
  if (mean < 30) failures.push(`screenshot too dark (mean ${mean.toFixed(1)})`);
  if (max - min < 20) failures.push(`screenshot is flat (range ${(max - min).toFixed(1)})`);
  if (audioState?.unlocked && audioState.plays < 15) {
    failures.push(`only ${audioState.plays} one-shots played across two raids`);
  }

  for (const n of notes) console.log(`note: ${n}`);
  console.log(`luminance: ${mean.toFixed(1)} (range ${min.toFixed(0)}–${max.toFixed(0)})`);
  console.log('evidence: screenshots/m5-*.png');
  console.log(failures.length === 0 ? 'SMOKE PASS' : `SMOKE FAIL\n${failures.join('\n')}`);
} catch (err) {
  failures.push(String(err));
  console.error('SMOKE FAIL', err);
} finally {
  vite.kill();
}

process.exit(failures.length === 0 ? 0 : 1);
