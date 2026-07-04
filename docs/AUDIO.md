# AUDIO — pipeline and manifest

Sound is half the boat's feel (the luff/WHUMP pair *teaches* sailing) and doubles as
information (distance-delayed cannon reports are a rangefinder). Treat it as gameplay.

## Pipeline (Claude runs this via the ElevenLabs MCP)

1. Generate **3–4 variants** per bespoke sound from the manifest below, using the
   text-to-sound-effects tool. Prompt recipe: **material + action + space + character**
   — e.g. "heavy iron cannon fired from a wooden ship deck, close, punchy, short tail".
2. For big sounds, generate **layers** and mix: cannon = boom + wood rattle + distant
   echo. Layered composites beat single generations.
3. Post with ffmpeg: loudness-normalize (`loudnorm`), trim silence padding, export
   both `.ogg` and `.mp3` (Safari fallback) into `public/assets/audio/`.
4. QA split: Claude verifies the *technical* layer (no clipping, sane duration,
   loudness within ~±2 LU of the bus target). **Whether it sounds mighty is the
   human's call** — present variants, take notes ("more bass, shorter tail"), regenerate.
5. Log every file in `CREDITS.md` (generator: ElevenLabs). Commodity sounds (gulls,
   footsteps, generic splashes) come from Freesound/Sonniss instead — don't spend
   generation credits on seagulls.

## Engine rules

- `THREE.AudioListener` on the camera; `PositionalAudio` for anything in the world.
- **Round-robin variants with ±3–5% random pitch** on every repeating sound. The
  fastest way to sound cheap is the identical creak every four seconds.
- Distance-delay far cannon fire: flash immediately, boom after ~1 s per 300 m (scaled).
- **Autoplay gotcha:** browsers block audio until first user gesture. Resume the
  AudioContext on the title screen's "click to board" — otherwise you will debug a
  silent game for an hour.
- Simple buses: ambience / ship / combat / UI, each with a volume constant in `tuning.ts`.

## Manifest v1

| Sound | Source | Variants | Notes |
|---|---|---|---|
| ocean ambience loop | ElevenLabs | 1 long | seamless loop, low mid energy |
| wave slap on hull | ElevenLabs | 3 | positional, near waterline |
| big-swell burst + spray | ElevenLabs | 2 | pairs with speed-bleed event |
| hull creak | ElevenLabs | 4 | slow random scheduler, louder in turns |
| sail luff (flapping) loop | ElevenLabs | 1 | plays while mis-trimmed — this is UI |
| sail WHUMP (catching wind) | ElevenLabs | 3 | the reward sound; deep, chesty |
| trim-rope / rigging creak | ElevenLabs | 2 | on trim interaction |
| wheel spin / rudder groan | ElevenLabs | 2 | tie to turn rate |
| anchor drop / chain run | ElevenLabs | 2 | big, decisive |
| capstan crank loop | ElevenLabs | 1 | vulnerable-feeling, rhythmic |
| cannon fire (layered) | ElevenLabs | 3 sets | boom + rattle + distant echo layers |
| cannonball whistle (passing) | ElevenLabs | 2 | doppler-ish, brief |
| wood splinter impact | ElevenLabs | 3 | pairs with hit decals |
| water splash (miss) | Freesound CC0 | 3 | commodity |
| flooding gurgle loop | ElevenLabs | 1 | volume scales with water level in hold |
| plank hammering | ElevenLabs | 3 | repair verb |
| bucket scoop / pour | ElevenLabs | 2 | bail verb |
| grapple throw + bite | ElevenLabs | 2 | M5 |
| cutlass clash | ElevenLabs | 3 | short deck melee |
| coin jingle / sale | ElevenLabs | 2 | the payoff sound at the pier |
| gull calls | Freesound CC0 | 3+ | ambient, sparse |
| footsteps on wet wood | Freesound CC0 | 4+ | avatar movement |

## Voice (parked until M5+, noted so it isn't forgotten)

ElevenLabs TTS can voice crew callouts ("Sail ho!", "We're taking water!") and the
merchant's hail / strike-colors surrender line — the surrender mechanic with a
literal voice. Keep lines short, generate 2–3 read variants each.
