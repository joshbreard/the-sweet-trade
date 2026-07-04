# LOG — build journal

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
