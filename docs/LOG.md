# LOG — build journal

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
