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

  // M2 scripted motion — just enough movement to evidence buoyancy and heel.
  // The real sailing model replaces this at M3.
  ship: {
    testSpeed: 4, // m/s straight-line drift
    rudderPeriodS: 9, // scripted rudder: full left-right sine cycle
    maxYawRateDeg: 11, // deg/s at rudder extremes
    heelIntoTurnDeg: 8, // heel at max yaw rate and test speed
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
