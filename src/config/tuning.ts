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
};

export type Tuning = typeof TUNING;
