# LOG — build journal

## 2026-07-04 — M4 Powder complete (automated gates); feel sign-off pending

**Built:** two broadside guns on the sloop as stations (`cannon.ts`) — man
one and the camera drops behind the muzzle; A/D traverse, W/S elevation,
Space to fire, and the deck's pitch/roll moves the barrel, so timing the
roll IS the aiming game. Balls fly a plain gravity arc, inherit the ship's
way, splash (spray burst + distance-delayed splash report) or hole the
target. The target is an anchored, de-rigged Kenney `ship-medium`
(`hulk.ts`) carrying the damage model: every strike opens a hole (dark
marker on the planks); holes take water when the sea reaches within
`floodSplashMargin` of them; flooding settles the hull (`sinkDepthM`) and
lists her toward the wounds (`listMaxDeg`), dragging more holes under — the
doom spiral. Flood ≥ 1 starts a slow slide-under (`sinkDescentS`), never a
pop. Repair verbs on the damaged deck: E hammers planks (3 swings a hole),
holding Space bails (`bailPerS` vs `floodPerHoleS` × open holes is the
design tension). Avatar can step between decks (`avatar.attachTo`; smoke
hook `__board` — physical grapple boarding is M5). Splinter and powder-smoke
bursts reuse the spray pool (`createBurstPool(color, gravity)`). Audio:
generic `play(name, {delayS})` with round-robin + jitter; cannon/whistle/
splash/wood/hammer/bail placeholders added to the generator. Evidence:
`m4-*.png` — aim view, first blood, flooding, boarded repair, going down,
gone. PASS: 6-round exchange at ~680 fps uncapped, holed → flooding →
saved by repair (flood 0.47 → 0.38, all holes patched) → reopened → sank
after 24 rounds / 10 hits.

**The design discovery — "between wind and water":** direct hull hits land
1.5–3 m up the planks, where the sea can't reach them; flooding plateaued
and the hulk was effectively unsinkable (first two smoke runs failed this
way honestly). Two changes fixed it *and* made the combat more period-true:
(1) waves slosh into holes within `floodSplashMargin` (0.45 m) of the
instantaneous surface, and (2) a plunging shot that splashes within
`waterlineGraceM` (1.8 m) of her side is not a miss — it's a waterline
breach right where the sea can use it. Consequence: aiming AT the waterline
is now the killing skill, and high hull hits are cosmetic until she settles.
The smoke's gunnery loop does exactly what a real gunner would: walk the
splashes onto her, and when she won't flood, deliberately drop the aim to
her waterline.

**Gotchas:**

- The station-manning camera swap lerps the chase camera *through* the hull
  for ~a second when you step back from the gun; harmless in play, ruins a
  screenshot. Evidence shots wait 1.8 s. A camera occlusion fix is M6 polish.
- Kenney node names don't always match mesh names — `getObjectByName('sail-a')`
  found nothing on ship-medium; de-rigging matches `/sail|flag/i` by traversal.
- The gunner's own hat blocked the aim view (avatar stands at the station
  point); the avatar is hidden while manning a gun, first-person style.
- `window.__hulkStats` sampling waves at `performance.now()` disagreed with
  the game clock's wave phase — stats now reuse the last update's `t`.

**Tuning that feels right (Claude's eyeball; human sign-off pending):**
muzzle 42 m/s, reload 4 s, traverse ±30° at 22°/s, elevation −2..22° at
12°/s, recoil 0.35 m / 0.9 s; flood 0.03/s per wet hole, bail 0.055/s,
3 hammer swings per hole, settle 1.6 m, list 15°, slide-under 10 s, splash
margin 0.45 m, waterline grace 1.8 m. Hulk anchored 96 m off the spawn
anchorage, abeam of the starboard battery.

**Scope notes:** chain/grape ammo, enemy return fire, and the muzzle-flash-
then-delayed-boom of *incoming* fire wait for M5's merchant (the delay
mechanism ships now — splash/hit reports arrive ~1 s per 300 m late).
Flooding gurgle loop and hull-creak audio from the manifest are still
unwritten (placeholder budget); fold them into the bespoke ElevenLabs pass.
M3's human gates (blind trim, Five-Minute Test) remain open.

## 2026-07-04 — M3 Canvas integrated, smoke passing; human gates pending

**Built (integration pass):** wired the seven M3 systems (input, wind, avatar,
stations, swell, wake, audio — all authored in the prior session) into
`main.ts`, which had still been at M2 state. Update order per frame: wind →
ocean → ship → swell → stations → avatar → spray/wake → audio → camera
(+ shudder) → HUD. Avatar is a child of the ship group so the deck carries
him; stations lock avatar movement while manned; the map-table chart draws to
an HTML canvas only while open. Camera shudder from the swell system jitters
the lens post-followCamera. Debug panel got folders for wind/sail/avatar/
wake/swell/audio (rule 5). `scripts/smoke.mjs` rewritten as the M3 acceptance
run: real key events man the capstan (anchor up), sail line (full canvas),
trim rope (bad trim → luff, sheet home → WHUMP), then a wheel-locked turn
with hands on the trim rope, then a forced head-on big-swell hit. Evidence:
`m3-run-*.png`. PASS: 7.1 m/s under canvas, 95° trimmed turn, heel 14°,
buoyancy inside margins, trim eff 0.47→1.00 with luff volume 0.36→0.00 and
1 whump, swell hit landed (spray burst + speed bleed + stagger), console
clean, ~750 fps uncapped headless.

**Audio is placeholder.** The ElevenLabs MCP was not connected this session,
so the luff/whump/ambience trio is procedurally synthesized WAV
(`scripts/gen-placeholder-audio.mjs`, deterministic seeds, logged in
CREDITS.md). The trim-by-ear loop works mechanically — luff volume tracks
`sailAmount × (1 − trimEfficiency)`. **Bespoke ElevenLabs pass per
docs/AUDIO.md still owed**, ideally before the five-minute test since sound
is half the feel.

**Tried and rejected / gotchas:**

- Headless Chrome now throttles rAF to ~30 fps on this machine — the M2
  commit measures 30 too (it measured 60 when M2 shipped; Chrome updated).
  Harness, not the game: `--disable-frame-rate-limit --disable-gpu-vsync`
  un-caps it and the scene turns in ~700 fps. Suspect the harness first
  (rule 4) — this one nearly read as an M3 perf regression.
- HEADED=1 runs are invalid for input-driven tests here: the window never
  gets OS focus, `window` fires `blur`, and `input.ts` (correctly) clears
  held keys on blur. Held-key sequences silently die. Test headless.
- A locked wheel hard over **stalls the boat by design**: heading swings off
  the trimmed point of sail, drive dies, speed drops below steerage, turn
  freezes (deterministically ~24° from a beam start). First read as a bug;
  it's the toy teaching. The smoke now sails properly — wheel locked, avatar
  on the trim rope through the turn — and swings 95°+.
- The swell packet takes ~20 s to arrive from 240 m upwind and the wind keeps
  drifting/shifting meanwhile; a single mid-course steer correction keeps the
  bow in the 35° head-on window reliably.
- From dead astern the stern castle hides the avatar completely — deck
  evidence shot pulls the chase camera in via `__TUNING` and restores it.
- `createShip` returned station controls via `Object.assign` around an
  annotated return type — the annotation wins and TS hides the extra methods.
  Declare them in the type.

**Tuning that feels right (Claude's eyeball/ear; human sign-off pending):**
sail maxSpeed 9, accel 0.4/decel 0.9, points-of-sail 1.0/0.75/0.45, trim
tolerance 12° falloff 55° floor 0.12, luff <0.55 eff, whump ≥0.82 eff, surge
1.3×/1.4 s, rudder lag 0.7 s, turn 16°/s, heel 9° turn + 8° wind, anchor
raise 6 s / whip 55°, wind 8 m/s drift 0.22°/s shift ≤45° per ~160 s, swell
every 45–90 s amp 1.7 λ90 bleed 0.7.

**Still open before M3 closes (human gates, cannot be automated or waived):**
acceptance 2 — trim readable by ear alone (needs the bespoke audio pass to be
fair); acceptance 3 — the Five-Minute Test. Avatar is placeholder primitives
(Kenney pirate kit ships no characters) — fine for the toy, revisit at M6.

## 2026-07-04 — M2 Hull complete

**Built:** Kenney sloop (`ship-pirate-small.glb`, CC0, meter-scale — no rescale
needed) riding 4-point buoyancy: bow/stern/port/starboard sampled from a CPU
mirror of the Gerstner shader (`src/systems/waves.ts`), pitch/roll from sample
diffs, heel injected from a scripted sine rudder, all smoothed with exponential
rates. Bow spray particle pool (one draw call, soft round sprites). Follow
camera with lag + a hard floor above the wave surface. Directional + hemisphere
lights added (imported models need them; sky/ocean are unlit). Smoke asserts
buoyancy numerically via `window.__shipStats` (dev stayed in −1.46..−1.17 m
around a −1.3 m draft) and heel ≥4° (hit 8°). Evidence: `m2-series-*.png`.

**Tried and rejected / gotchas:**

- Kenney bow points **+Z**; ours is −Z — `gltf.scene.rotation.y = π` at load.
- My first pitch/roll signs were inverted. Three YXZ: `+rotation.x` raises the
  bow (−Z), `+rotation.z` raises starboard (+X). Derive, don't guess.
- The GLB references an external `Textures/colormap.png` — copy it next to the
  model or GLTFLoader 404s the console (fails the smoke).
- "Ship floats above the water" was **two** illusions, not a buoyancy bug:
  (1) chase camera dipped under wave crests — the ocean is front-face-only, so
  an underwater lens sees the amber sky dome through the sea (fixed: camera
  clamps to wave height + 1 m); (2) at high camera angles the waterline contact
  hides behind the hull flare with no foam/shadow cues. A deck-height debug
  shot showed the draft was correct all along. Contact cues (wake) come at M3.
- `smoothedY` must initialize to the water target on frame one or the smoke's
  hover assertion catches the boat lerping down from y=0.

**Tuning that feels right:** draft −1.3 m, posLerp 3.0/s, rotLerp 2.5/s,
pitch/roll scale 1.25/1.35 (stylized exaggeration so the swell reads), camera
15 m back / 4.5 m up / lag 2.5. `window.__TUNING` exposed for Playwright pokes.

## 2026-07-04 — M1 Water complete

**Built:** Gerstner ocean, 4 octaves summed in the vertex shader with analytic
normals (GPU Gems ch.1), on two meshes: a dense 600 m near grid (2 m spacing,
~180k tris) plus a flat far ring out to 5.5 km — wave amplitude fades to zero
between `fadeStart`/`fadeEnd` so the seam never shows. Fragment shader does
depth-based color from a procedural seabed (flat floor + one gaussian shoal),
fresnel sky reflection, sun glitter, crest + shore foam hooks, and aerial haze.
All constants in `TUNING.ocean`, fully wired to lil-gui (per-octave folders).
Smoke script now does a 5-shot motion burst + composes `m1-side-by-side.png`
against the reference. Evidence: `screenshots/m1-*.png` (60 fps, motion diff ~6).

**Tried and rejected / gotchas:**

- First render came out khaki/tan: fresnel at deck-height grazing angles covers
  most of the frame, and it was reflecting the *cream horizon* sky color. Fix
  was two-fold: reflect the pale mid-blue (`sky.midColor`) instead, and keep
  fresnel tight (power 5, strength ~0.28). At deck height fresnel is the main
  thing standing between you and the turquoise — treat it with suspicion.
- 30 m seabed made everything navy. Stylized luminous teal needs a shallow
  world: `deepDepth` 14 m so ~25% shallow tint survives everywhere.
- Crest-foam threshold below ~1.0 produces giant white blobs, not crest lines.
- `THREE.Clock` is deprecated in r185 (console warning fails the smoke) — use
  `performance.now()`.

**Tuning that feels right (ocean):** deepDepth 14, falloff 0.10, fresnel 5.0 /
0.28, shininess 300, spec 0.9, foam crest 1.0–1.7, octaves 46 m/0.55/15°,
23 m/0.25/-20°, 12 m/0.10/42°, 7 m/0.05/-60° (steepness .28/.35/.45/.5).
Human sign-off on feel still pending (lil-gui `~`).

**Noted for later:** shoal gaussian is single and hardcoded-ish in tuning — when
islands arrive (M5+) the seabed needs a real heightfield; the depth-color path
already only needs `depth`, so only the `shoal()` term changes. Bow foam at M2
should reuse `uFoamColor` + the shore-foam smoothstep shape.

## 2026-07-04 — M0 Keel complete

**Built:** Vite + TS + Three.js scaffold. Sky-dome gradient shader (template-string
GLSL), HTML fps counter, lil-gui panel (toggle `~`) wired to `src/config/tuning.ts`,
Playwright smoke script (`npm run smoke`) that boots vite, checks console/fps,
screenshots, and verifies the image isn't black. Evidence: `screenshots/m0-smoke.png`
(60 fps, console clean).

**Tried and rejected / gotchas:**

- Sky dome was first built as a unit sphere — the camera at deck height sat
  *outside* it and the canvas rendered black. Radius is now 500 with depth pinned
  to the far plane (`gl_Position = clipPos.xyww`), so radius never matters again.
- A straight blue→cream lerp grays out in the middle (complementary hues). The
  gradient now routes through a pale `midColor` stop — keep this pattern when the
  water shader blends turquoise→deep in M1.
- Playwright's Chromium download was painfully slow on this connection; the smoke
  script drives the locally installed Google Chrome instead (`channel: 'chrome'`),
  matching the Playwright MCP config in `.mcp.json`. No browser download needed.
- Favicon 404 dirtied the console — silenced with `<link rel="icon" href="data:,">`.
- Renamed `mcp.json` → `.mcp.json` (Claude Code only picks up the dotted name).

**Tuning that feels right (sky):** zenith `#3f8ed0`, mid `#a9d2e8`, horizon
`#f7d9a8`, glow `#f6c37c`, horizonFalloff `0.35`, sun az/el `35°/18°`, glow
tightness `28`. Human hasn't signed off on feel yet — these are Claude's eyeball
match against `reference/target-render.png`.

**Noted for later (scope discipline):** below the horizon the dome is flat amber —
M1's ocean plane covers it; don't pre-tint it. Kenney Pirate Kit is unzipped at the
repo root and gitignored; import path + license line happen at M2 per `docs/ASSETS.md`.
