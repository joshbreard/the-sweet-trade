# ASSETS — sources, licenses, conventions

The look is carried by the water shader, ship motion, and lighting — which are code.
Models only need to be style-consistent and charming. Use kits; commission nothing
for the slice.

## Sources (in order of preference)

| Source | What for | License | Notes |
|---|---|---|---|
| Kenney Pirate Kit (kenney.nl) | ships, docks, crates, palms, cannons, characters | CC0 | primary kit; one zip; style-consistent |
| Quaternius (quaternius.com) | gap-filling low-poly props/nature | CC0 | matches Kenney's chunky style |
| Poly Pizza (poly.pizza) | search engine for low-poly models | varies — **filter CC0** | check per-model license |
| Poly Haven / ambientCG | wood, canvas, rope textures; HDRIs | CC0 | for bespoke materials only |
| game-icons.net | HUD icons (cutlass, cannonball, anchor…) | **CC BY 3.0 — attribution required** | credit authors in CREDITS.md |
| Google Fonts | Pirata One (display), Inter (UI) | OFL | self-host, don't hotlink |
| Freesound (freesound.org) | commodity SFX: gulls, footsteps, generic splashes | varies — **filter CC0** | bespoke sounds come from ElevenLabs instead |
| Sonniss GDC audio bundles | large ambience/foley library | royalty-free (per Sonniss license) | huge downloads; grab selectively |
| Meshy (later, sparingly) | bespoke hero assets kits lack (e.g. laden merchant galleon) | per Meshy terms | mark as AI-generated in CREDITS; use low-poly mode; decimate if heavy |

## Import conventions

- Format: **GLB** into `public/assets/models/`; textures ≤ 1024px; **1 unit = 1 meter**.
- Budgets: hero ship < 30k tris; props < 5k; whole scene < 300k; draw calls < 150.
- Normalize orientation (+Z forward, +Y up) and scale at import; never compensate in code.
- Keep source zips out of git; keep a `tools/fetch-assets.md` note of exact download URLs
  so the project rebuilds from a clean clone.

## CREDITS.md policy (non-negotiable)

Every imported asset appends one line at import time:

`- <asset name> — <source URL> — <license> — imported <YYYY-MM-DD>`

AI-generated content (ElevenLabs SFX, Meshy models) is logged the same way with the
generator named. Five seconds now beats a forensic nightmare if this ever goes
commercial. Prefer CC0 > CC-BY > everything else; nothing unlicensed, ever.
