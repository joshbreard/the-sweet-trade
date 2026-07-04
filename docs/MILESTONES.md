# MILESTONES — build order of risk, not order of the world map

Each milestone ships when every acceptance item is checked, with evidence
screenshots in `screenshots/mX-*.png`. Do not start the next milestone early.

## M0 — Keel (scaffold)

**Build:** Vite + TS + Three.js boot; sky gradient; fps counter; lil-gui panel wired
to an empty `tuning.ts`; Playwright smoke script that loads the page and screenshots.
**Accept:** dev server runs; Playwright screenshot shows a non-black canvas with sky;
console clean; 60 fps.

## M1 — Water

**Build:** Gerstner ocean (2–4 octaves) as a custom shader; depth-based turquoise→deep
gradient; shoreline/bow foam hooks; palette from DESIGN tokens.
**Accept:** side-by-side screenshot vs `reference/target-render.png` — water hue and
sky mood plausibly match; wave motion visible across a 5-screenshot Playwright burst;
60 fps on the perf budget.

## M2 — Hull (buoyancy)

**Build:** import the Kenney sloop (GLB); 4-point wave-height sampling for buoyancy;
pitch/roll/heel from samples; bow spray particles on wave entry.
**Accept:** 10 s Playwright capture series shows the ship pitching and rolling with
the swell, never clipping under or hovering; heel visible in turns (fake a scripted
rudder input); tuning values exposed in lil-gui.

## M3 — Canvas (THE TOY — sailing)

**Build:** walkable avatar on deck; the five stations (wheel with 0.7 s lag + lock,
sail line, trim rope, capstan anchor with anchor-turn, map table); global drifting
wind + visible streaks + flag; points-of-sail multipliers; luff/whump audio pair;
big-swell event (spray, shudder, speed bleed, stagger); wake; no speedometer.
**Accept:**
1. Scripted Playwright run — raise anchor, set sail, trim, hold a beam-reach turn —
   with screenshots evidencing movement, heel, and wake.
2. Trim feedback works blind: with eyes on the sail only, a player can tell good trim
   from bad by sound.
3. **The Five-Minute Test (human):** a tester with no objective sails for five
   minutes and asks to keep going. This gate cannot be automated and cannot be waived.

## M4 — Powder (cannons & damage-as-process)

**Build:** enter/aim/fire cannon station with manual ballistic aim from a rolling
deck; cannonball arc + whistle + splash/hit; wood-splinter impacts; hull damage
states; below-waterline holes flood the hold; plank-hammer and bucket-bail verbs;
distance-delayed report on far cannon fire.
**Accept:** target dummy hulk can be holed, flooded, and saved by repair; sinking a
hulk takes a fight, not a click; Playwright evidence of damage states; 60 fps held
during a 6-cannonball exchange.

## M5 — The Prize (the raid, i.e. the screenshot)

**Build:** merchant AI on a downwind lane, riding low when laden; flee-upwind
behavior; chain (sail damage/slow) and grape (crew) ammo; strike-colors surrender
when outmatched; grapple + swing + short deck melee OR peaceful cargo transfer;
floating cargo on sink; freeport pier with one NPC buyer and a gold counter; HUD
quest tracker/hotbar/keybinds styled to the mockup.
**Accept:** the full arc — spot, chase through a wind shift, cripple, board or accept
surrender, sell at the pier — completable in 4–8 minutes; both endings (surrender
and sink-with-floating-cargo) reachable; the "cargo sunk vs. cargo stolen" objective
reads coherently (we score *stolen*).

## M6 — Shine

**Build:** full audio manifest with variants, round-robin + pitch jitter, layered
cannon composite; HUD icon pass (game-icons.net); Pirata One title screen —
**The Sweet Trade** — with click-to-board splash (which also unblocks audio);
CREDITS.md complete; perf audit against budget.
**Accept:** a stranger can go from URL → raiding in under two minutes with no
explanation; no console errors; 60 fps on an integrated-GPU laptop.
