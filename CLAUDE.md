# The Sweet Trade (working title)

A stylized, laptop-first, browser-based pirate game. Long-term vision: an open-sea
world where wealth at rest is safe and wealth in motion is at risk. Current reality:
we are building **the toy** — sailing that feels so good you'd do it with no reward
attached — then one complete cargo raid on an NPC merchant.

**Read `docs/DESIGN.md` before touching gameplay code. `docs/MILESTONES.md` defines
the current scope — never build ahead of the active milestone.**

## Tech stack

- Three.js + TypeScript + Vite. No framework. HUD is plain HTML/CSS overlaid on the canvas.
- Audio: Three's native `AudioListener` / `PositionalAudio` (WebAudio). Pipeline in `docs/AUDIO.md`.
- Assets: GLB models, 1 unit = 1 meter. Sources & licenses in `docs/ASSETS.md`.

## Commands

- `npm run dev` — Vite dev server (default http://localhost:5173)
- `npm run build` — production build
- `npx playwright install chromium` — one-time browser install for the MCP

## Repo layout

```
src/systems/     one system per file: ocean, wind, ship, buoyancy, input, cannon, ai, hud, audio
src/shaders/     GLSL as .glsl or template strings
src/config/tuning.ts   every feel constant lives here (see Working rules)
public/assets/   models/ textures/ audio/ icons/
reference/       target-render.png (visual north star) and any mockups
screenshots/     Playwright evidence per milestone (committed)
docs/            DESIGN, MILESTONES, ASSETS, AUDIO, LOG
```

## Working rules

1. **Scope discipline.** One milestone at a time. If a task tempts you toward a later
   milestone's feature, note it in `docs/LOG.md` and stay put.
2. **Visual iteration loop (Playwright MCP).** After any change that affects rendering:
   load the dev server in the browser, screenshot the canvas, and *look at the image*.
   Compare against `reference/target-render.png` for palette, water color, and mood.
   Iterate without asking the human to describe what's wrong.
3. **Console first.** A black or blank canvas is almost always a console story: shader
   compile errors, 404 assets, or the audio autoplay block. Read browser console logs
   via Playwright before changing code.
4. **Headless WebGL gotcha.** If Playwright screenshots come back black or artifacted
   while the human's browser looks fine, relaunch headed or enable GPU/ANGLE flags —
   suspect the harness before the shader.
5. **Feel constants are sacred and centralized.** Rudder lag, heel angle, wave amplitude,
   points-of-sail multipliers, camera smoothing — all live in `src/config/tuning.ts`
   with comments, and are exposed at runtime through a lil-gui debug panel (toggle: `~`).
   Claude tunes for correctness; the **human signs off on feel**. Never bury a magic
   number in a system file.
6. **Audio pipeline.** Generate bespoke SFX via the ElevenLabs MCP per `docs/AUDIO.md`
   (variants, normalization, layering). Commodity sounds come from libraries. Every
   sound gets a `CREDITS.md` line.
7. **License hygiene.** Every imported asset — model, texture, icon, font, sound —
   appends a line to `CREDITS.md` (name, source URL, license, date) at import time.
   Prefer CC0. CC-BY is allowed with attribution. Nothing unlicensed, ever.
8. **Performance budget is a design pillar.** Target 60 fps on integrated graphics:
   keep draw calls under ~150 for the slice, textures ≤ 1024px, whole scene under
   ~300k triangles. When in doubt, choose the cheaper technique — this game's thesis
   is that it runs on a potato.
9. **Log as you go.** After each milestone (and any significant dead end), append a
   dated entry to `docs/LOG.md`: what was built, what was tried and rejected, current
   tuning values that feel right.
10. **Milestone gates.** A milestone is done when every acceptance item in
    `docs/MILESTONES.md` is checked, with evidence screenshots saved to `screenshots/`.

## MCP setup (human does this once)

Servers are declared in `.mcp.json` at the repo root (project scope — approve the
prompt on first launch). Requirements:

- **Playwright:** Node + `npx @playwright/mcp@latest` (declared already). Run
  `npx playwright install chromium` once.
- **ElevenLabs:** official `elevenlabs-mcp` server (Python, run via `uvx`). Set
  `ELEVENLABS_API_KEY` in your shell before launching Claude Code.

Verify inside a session with `/mcp` — both servers should show as connected. If the
ElevenLabs server is missing, add it manually:
`claude mcp add elevenlabs --env ELEVENLABS_API_KEY=YOUR_KEY -- uvx elevenlabs-mcp`

## Definition of the finish line for this repo

A playtester with no objective sails for five minutes and wants to keep going; then
they spot a merchant riding low, chase it through a wind shift, cripple its sails,
take its cargo, and limp home patching leaks. That whole arc, at 60 fps, in a browser
tab. Everything else in the vision doc waits until this exists.
