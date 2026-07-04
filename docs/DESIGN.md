# DESIGN — The Toy and the First Raid

## Vision in two sentences

A stylized Caribbean where trade and plunder are one economy: banked wealth is safe,
cargo in motion is prey. The long-term game (banks, conquerable capitals, NPC labor,
blueprint IP, island building) is parked — none of it matters until the boat is fun,
because everything on top of the core loop is a multiplier, and multipliers amplify
values below one.

## The boat model: a person on a deck, tending a live animal

The player is an avatar who walks to physical stations and puts hands on objects.
No vehicle mode, no menus for sailing. Starter ship is a one-person sloop with all
stations within a few steps of each other.

**Stations (M3):**

- **Wheel** — real turns lock-to-lock; the hull answers ~0.7 s later and heels into
  the curve. Click to lock the wheel so the player can leave it.
- **Sail line** — how much canvas is set. This is the throttle.
- **Trim rope** — the sail's angle to the wind. *The star interaction:* mis-trimmed
  canvas visibly luffs and rustles, limp and ugly; drag the trim and the moment it
  catches, the sail fills with a deep WHUMP, the ship shoulders forward, and the
  camera feels the surge. Wind drifts slowly, so trim decays — the "tend the fire"
  loop that means the boat never fully stops needing you.
- **Capstan / anchor** — raising is a slow, vulnerable crank; dropping is instant.
  Dropping mid-turn whips the ship around (the anchor-turn — the skill move).
- **Map table** — a physical chart the avatar leans over. Not a pause menu.

**Combat verbs (M4+):** climb into a cannon and aim it by hand; hammer planks over
hull holes; bail rising water with a bucket.

## Wind (simplified, readable, asymmetric later)

One global wind vector, drifting slowly (full rotation on the order of 20–30 min,
with occasional larger shifts). Wind is *visible*: air streaks, the mast flag, and
the state of the canvas. No numeric wind readout.

Points of sail, square rig (starting multipliers — all in `tuning.ts`):

- Running (downwind): **1.0**
- Beam reach (across): **0.75**, plus visible heel
- Close-hauled / upwind: **0.45**

Ship-class asymmetry (galleon fastest downwind, sloop pointing higher upwind) is the
designed chase-resolver for later ships — noted here so nothing bakes it out.

## Ocean

Gerstner waves (2–4 summed octaves) with depth-based color: bright turquoise reads
as shallows — beautiful and dangerous, since deep drafts run aground there (draft is
the size-class rock-paper-scissors; the sloop's escape route is water a galleon
can't enter). Foam at shorelines and the bow. Periodic big swells (~every 45–90 s):
plow straight into one and it bursts over the bow — spray, hull shudder, ~30% speed
bleed, a 0.3 s avatar stagger. Quarter into it and you ride over clean. Empty ocean
is still a slalom read.

## Diegetic instrumentation

No speedometer, no wind gauge. Speed is read from the wake, bow spray, and the pitch
of wind in the rigging. Trim quality is read by ear (luff vs. whump). Depth is read
by water color. HUD is reserved for quest/objective, hotbar, minimap, and contextual
keybinds — match the mockup in `reference/`.

## Combat grammar (M4–M5)

- **Positioning is the skill.** Broadsides make *facing* the weapon; fights are
  minutes-long dances of angle and wind, low-twitch by design.
- **Ammo is intent:** ball = hull, chain = sails/speed, grape = crew. A raider who
  wants cargo shoots chain, not ball — sinking the prize is the clumsy, lossy outcome.
- **Sinking is a process, not an HP bar.** Holes below the waterline flood the hold;
  the player fights the sinking with planks and bucket. Comebacks are real.
- **Readable damage at range:** torn canvas, listing hull, smoke. The enemy's state
  is legible through a spyglass.
- **Sound is information:** muzzle flash first, the boom delayed by distance
  (~1 s per 300 m, scaled) — audio doubles as a rangefinder.

## The merchant and the raid (M5)

The NPC merchant sails a downwind trade lane, **riding visibly low when laden**
(low = loaded = slow = worth it). Attacked, it flees upwind — the counter-move the
wind rules grant it. Outmatched (sails crippled, crew grape-thinned, or plainly
outgunned), it **strikes colors**: surrenders and hands over cargo without a fight.
Fear is a mechanic. If it sinks instead, cargo floats — sinking is the *start* of
the payoff, never the end. Boarding is physical: grapple prompt alongside, swing
over, a short, lethal deck exchange, winch the cargo across. The loop closes at a
single freeport pier with one NPC buyer and a gold counter — raid, sell, repair,
raid something bigger. That's already a complete game; everything else is addition.

## Feel targets (tune in lil-gui, human signs off)

- Rudder lag 0.5–1.0 s (start 0.7)
- Heel 5–15° by speed and turn rate
- Wave-hit: spray burst + shudder + speed bleed + avatar stagger
- Third-person deck camera with slight smoothing/lag so the ship moves under you
- Port-to-port legs ~4–6 minutes; something on the horizon every ~30–60 s (M5+)

## Art direction tokens

- **Palette:** shallows turquoise `#3ECBBF`, deep sea `#0E5E7A`, golden-hour amber
  `#F2A65A`, sail cream `#F4E8D0`, tar black-brown `#2B1D14`, blood-flag red `#B33A2B`
  (accent, used sparingly).
- **Type:** Pirata One for display only (title, quest headers, used with restraint);
  Inter for all readable UI.
- **Signature element:** the water itself — glossy, painterly turquoise with visible
  shallows — plus the WHUMP moment. Spend the boldness there; keep the HUD quiet.
- **Rules:** painterly-stylized, chunky readable silhouettes, no photorealism, no
  film grain. `reference/target-render.png` is the north star. Laptop-first rendering
  is an aesthetic position, not an optimization chore.

## Out of scope for this repo (parked, on purpose)

Multiplayer/netcode, banks and economy, conquerable capitals, island/base building,
NPC hiring, freeform shipbuilding, blueprints, weather storms, day/night. Log ideas
in `docs/LOG.md`; build none of them.
