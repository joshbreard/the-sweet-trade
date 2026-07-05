/**
 * Every feel constant lives here (CLAUDE.md rule 5). Systems read from this
 * object; the lil-gui debug panel (toggle: `~`) writes to it live. Claude tunes
 * for correctness; the human signs off on feel.
 *
 * M0 only carries the sky — sailing/camera/wave constants arrive with their
 * milestones so we never build ahead of scope.
 */
export const TUNING = {
  sky: {
    // Golden-hour Caribbean, matched by eye against reference/target-render.png.
    zenithColor: '#3f8ed0', // saturated cerulean overhead
    midColor: '#a9d2e8', // pale luminous blue between horizon warmth and zenith
    horizonColor: '#f7d9a8', // warm cream where sky meets sea
    sunGlowColor: '#f6c37c', // golden-hour bleed around the sun (bright, not rusty)
    // How quickly the horizon warmth falls off with altitude. Higher = thinner band.
    horizonFalloff: 0.35,
    // Sun direction (azimuth/elevation, degrees). Low sun = golden hour.
    sunAzimuthDeg: 35,
    sunElevationDeg: 18,
    // Radius of the amber glow around the sun disc, as a dot-product exponent.
    sunGlowTightness: 28.0,
  },

  ocean: {
    // Palette tokens from docs/DESIGN.md.
    shallowColor: '#3ecbbf', // bright turquoise — beautiful and dangerous
    deepColor: '#0e5e7a', // deep sea
    foamColor: '#f4e8d0', // sail cream doubles as foam
    specColor: '#ffe6b3', // golden-hour glint
    hazeColor: '#c8dfe8', // pale aerial-perspective fade at the horizon

    // Procedural seabed: flat floor at deepDepth plus one gaussian sandbank
    // so the turquoise gradient reads in-frame.
    deepDepth: 14, // meters of water over the flat floor — shallow enough that
    // a hint of turquoise survives everywhere (the stylized, luminous look)
    depthFalloff: 0.1, // color absorption per meter of depth
    shoal: { x: -70, z: -150, radius: 60, height: 12.4 },

    // Surface response. Fresnel kept tight to grazing angles — at deck height
    // most of the frame is grazing, and a loose fresnel buries the turquoise.
    fresnelPower: 5.0,
    fresnelStrength: 0.28,
    shininess: 300,
    specStrength: 0.9,

    // Foam hooks (crest + shore now; bow foam reuses these at M2).
    foamCrestMin: 1.0,
    foamCrestMax: 1.7,
    shoreFoamDepth: 2.5, // meters — foam where water is shallower than this
    foamStrength: 0.85,

    // Wave motion. Amplitude fades between fadeStart/fadeEnd so the near
    // mesh meets the flat far ring without a seam.
    waveSpeedMul: 1.0,
    fadeStart: 220,
    fadeEnd: 300,
    hazeStart: 400,
    hazeEnd: 4500,

    // Gerstner octaves: gentle Caribbean swell + chop. Order: big → small.
    octaves: [
      { dirDeg: 15, wavelength: 46, amplitude: 0.55, steepness: 0.28 },
      { dirDeg: -20, wavelength: 23, amplitude: 0.25, steepness: 0.35 },
      { dirDeg: 42, wavelength: 12, amplitude: 0.1, steepness: 0.45 },
      { dirDeg: -60, wavelength: 7, amplitude: 0.05, steepness: 0.5 },
    ],
  },

  buoyancy: {
    // Vertical offset of the hull origin (keel bottom) below the sampled
    // water surface — this is the draft.
    heightOffset: -1.3,
    // Where the 4 samples sit in ship-local space (bow/stern, port/starboard).
    sampleHalfLength: 3.6,
    sampleHalfBeam: 1.9,
    // How fast the hull chases the water (per-second exponential rates).
    // Lower = heavier-feeling boat.
    posLerpRate: 3.0,
    rotLerpRate: 2.5,
    // Multipliers on the sampled pitch/roll angles.
    // Slightly >1: stylized exaggeration so the swell reads on screen.
    pitchScale: 1.25,
    rollScale: 1.35,
  },

  wind: {
    speed: 8, // abstract m/s; scales boat speed via sail model
    startDirDeg: 210, // where the wind blows FROM at boot
    driftDegPerSec: 0.22, // slow global rotation (~27 min full circle)
    shiftEveryS: 160, // occasional larger shift cadence
    shiftMaxDeg: 45,
    shiftDurationS: 22,
    streakCount: 90, // visible air streaks
    streakHeight: 6, // meters above water
    streakAlpha: 0.28,
  },

  sail: {
    maxSpeed: 9, // m/s hull speed: full canvas, running, perfect trim
    accelRate: 0.4, // per-second approach toward target speed
    decelRate: 0.9,
    // Points of sail (square rig) — DESIGN tokens.
    runningMult: 1.0,
    beamMult: 0.75,
    closeHauledMult: 0.45,
    // Trim: efficiency 1 inside tolerance, falls to floor across falloff.
    trimToleranceDeg: 12,
    trimFalloffDeg: 55,
    trimEffFloor: 0.12,
    luffBelowEff: 0.55, // below this the canvas visibly/audibly luffs
    whumpAboveEff: 0.82, // crossing up through this = WHUMP + surge
    surgeBoost: 1.3, // brief speed multiplier on the whump
    surgeDecayS: 1.4,
    // Steering.
    rudderLagS: 0.7, // hull answers this much later (DESIGN feel target)
    maxTurnRateDeg: 16, // deg/s at full rudder and full speed
    minSteerageSpeed: 0.8, // below this the rudder barely bites
    heelTurnDeg: 9, // heel at max yaw & speed
    heelWindDeg: 8, // heel at full sail, beam wind, good trim
    // Anchor.
    anchorRaiseS: 6, // slow, vulnerable crank
    anchorDragMult: 0.05, // speed cap multiplier while anchor is down
    anchorTurnWhipDeg: 55, // extra yaw impulse when dropped at speed (the skill move)
    anchorTurnMinSpeed: 3,
  },

  avatar: {
    walkSpeed: 3.2, // m/s on deck
    deckHalfWidth: 1.45,
    deckMinZ: -3.2, // toward bow (local -Z)
    deckMaxZ: 2.9, // toward stern
    deckY: 1.72, // stand height above keel origin
    staggerS: 0.35, // control freeze on a head-on swell hit
    interactRadius: 1.5,
  },

  wake: {
    maxRate: 26, // particles/s at max speed
    lifetimeS: 3.8,
    size: 0.55,
    spread: 0.8,
    alpha: 0.45,
  },

  swell: {
    minIntervalS: 45,
    maxIntervalS: 90,
    amplitude: 1.7,
    wavelength: 90,
    sigma: 26, // gaussian packet half-width (m)
    travelFromDeg: 0, // set at spawn: comes from upwind
    headOnDeg: 35, // within this of the bow = burst event
    speedBleed: 0.7, // multiply speed on a head-on hit (~30% bleed)
    shudderS: 0.5, // camera shake duration
    shudderAmp: 0.35,
    spawnDist: 240, // packet starts this far upwind of the ship
  },

  audio: {
    masterVolume: 0.9,
    ambienceVolume: 0.45,
    shipVolume: 0.9,
    uiVolume: 0.8,
    luffMaxVolume: 0.85,
    whumpVolume: 1.0,
    pitchJitter: 0.04, // ±4% random pitch on repeating sounds
  },

  spray: {
    triggerDepth: 0.12, // bow this far under the local wave = burst
    minIntervalS: 0.45, // don't machine-gun bursts on chop
    burstCount: 40,
    speed: 4.0, // initial particle speed
    spread: 2.0, // lateral randomization (wide enough to read from astern)
    lifetimeS: 1.1,
    size: 0.32, // world-space particle size at 1m
    gravity: 9.8,
  },

  cannon: {
    muzzleSpeed: 42, // m/s — ~125 m reach at full elevation
    reloadS: 4,
    traverseMaxDeg: 30, // swivel each way from the broadside perpendicular
    traverseRateDeg: 22, // deg/s while holding A/D
    elevationMinDeg: -2,
    elevationMaxDeg: 22,
    elevationRateDeg: 12, // deg/s while holding W/S
    recoilM: 0.35,
    recoilReturnS: 0.9,
    aimCamBack: 3.4, // aim view: camera this far behind the muzzle
    aimCamUp: 1.5,
    ballSoundDelayPerM: 1 / 300, // s of report delay per meter (DESIGN rangefinder)
    // A splash this close alongside is a waterline breach, not a miss —
    // "between wind and water" is the shot that sinks ships.
    waterlineGraceM: 1.8,
  },

  damage: {
    floodPerHoleS: 0.03, // flood fraction gained per second per submerged hole
    // "Between wind and water": waves slosh into holes this far above the
    // instantaneous surface, so near-waterline hits seed the flooding that
    // settles the hull and drags higher holes under — the doom spiral.
    floodSplashMargin: 0.45,
    bailPerS: 0.055, // flood fraction removed per second of bucket work
    hammerHitsToPatch: 3, // plank swings to close one hole
    sinkDepthM: 1.6, // extra draft at flood = 1 (rides visibly low)
    listMaxDeg: 15, // list at heavy one-sided flooding
    sinkDescentS: 10, // slide-under duration once flood hits 1 — a process, not a pop
    smokeAboveFlood: 0.45, // distress smoke once flooding passes this
  },

  hulk: {
    // Anchored dummy merchant within cannon reach of the spawn anchorage,
    // near enough abeam that the starboard battery bears from the anchorage.
    x: 95,
    z: -20,
    headingDeg: 115,
    draft: -1.0,
    // Local-space hit box (ship-medium hull) and walkable deck bounds.
    halfLength: 5.4,
    halfBeam: 2.3,
    sideHeight: 3.6,
    deckY: 1.9,
    deckHalfWidth: 1.6,
    deckMinZ: -3.8,
    deckMaxZ: 3.8,
  },

  merchant: {
    // She spawns upwind on the trade lane and runs downwind past the anchorage.
    spawnX: 300,
    spawnZ: 250,
    maxSpeed: 6.5, // unladen hull speed
    ladenSpeedMult: 0.62, // riding low = loaded = slow = worth it (DESIGN)
    ladenExtraDraft: 0.45, // visibly low in the water
    draft: -1.0,
    turnRateDeg: 9, // deg/s at full crew
    accelRate: 0.35,
    fleeAtDist: 180, // pirate closing this near sends her upwind
    fleeCloseHauledDeg: 42, // bow this far off the eye of the wind when fleeing
    surrenderDelayS: 2.5, // she fights the helm a moment before striking colors
    sailHitDamage: 0.34, // sail health lost per chain hit into the rig
    crippledBelow: 0.35, // sail health below this = can't run = strikes colors
    crew: 3, // grape thins this; ≤1 strikes colors
    crates: 3,
    // Hit zones (hulk-style local box + the rig above it).
    halfLength: 5.3,
    halfBeam: 2.4,
    sideHeight: 3.6,
    rigTop: 9.8,
    deckY: 1.9,
    deckHalfWidth: 1.6,
    deckMinZ: -3.8,
    deckMaxZ: 3.8,
    boardRadius: 14, // lay alongside this close to swing over
  },

  freeport: {
    x: -260,
    z: -60,
    headingDeg: 40,
    sellRadius: 26,
    pricePerCrate: 10,
  },

  cargo: {
    pickupRadius: 7, // haul floating crates aboard from this close
    bobHeight: 0.12,
  },

  lighting: {
    // Lights only affect imported models (sky/ocean are unlit custom shaders).
    sunColor: '#ffe0b0', // golden-hour key light, aligned with sky sun
    sunIntensity: 2.6,
    skyFillColor: '#a9d2e8', // hemisphere fill from above
    waterFillColor: '#0e5e7a', // bounce from below
    fillIntensity: 1.1,
  },

  camera: {
    // Third-person follow with lag so the ship visibly moves under the view.
    distance: 15,
    height: 4.5,
    lagRate: 2.5, // per-second exponential chase rate (lower = floatier)
    lookAheadUp: 2.0, // aim point above the deck
    minAboveWater: 1.0, // hard floor over the sampled wave surface
  },
};

export type Tuning = typeof TUNING;
