/**
 * Procedural placeholder SFX for M3 (ocean ambience, sail luff loop, whump ×3).
 * The real pipeline is bespoke ElevenLabs generation per docs/AUDIO.md — the
 * MCP server wasn't connected when M3 shipped, so these self-generated WAVs
 * keep the luff/WHUMP trim feedback audible until the bespoke pass replaces
 * them (tracked in docs/LOG.md). Deterministic seed so re-runs are stable.
 *
 * Usage: node scripts/gen-placeholder-audio.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 44100;

// Deterministic PRNG (mulberry32) so generated assets don't churn in git.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toWav(samples) {
  // Peak-normalize to -3 dBFS.
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const gain = peak > 0 ? 0.7 / peak : 1;

  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i] * gain)) * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** Crossfade the tail into the head so loops are seamless. */
function makeLoop(samples, fadeS) {
  const n = Math.floor(fadeS * RATE);
  const len = samples.length - n;
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = samples[i];
    if (i < n) {
      const a = i / n;
      out[i] = samples[i] * a + samples[len + i] * (1 - a);
    }
  }
  return out;
}

// --- ocean ambience: slow-breathing filtered brown noise --------------------
function oceanAmbience() {
  const rand = rng(1717);
  const dur = 10;
  const s = new Float32Array(dur * RATE);
  let brown = 0;
  let lp = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    brown = (brown + (rand() * 2 - 1) * 0.02) * 0.997;
    lp += (brown - lp) * 0.12;
    // Two slow swells breathing against each other, never fully silent.
    const swell = 0.55 + 0.3 * Math.sin(2 * Math.PI * 0.11 * t) + 0.15 * Math.sin(2 * Math.PI * 0.043 * t + 1.7);
    s[i] = lp * swell;
  }
  return makeLoop(s, 1.5);
}

// --- sail luff: irregular canvas flaps (this loop IS the trim UI) -----------
function luffLoop() {
  const rand = rng(4242);
  const dur = 5;
  const s = new Float32Array(dur * RATE);
  // Pre-plan flap times: 6–9 per second, irregular.
  const flaps = [];
  let t = 0.02;
  while (t < dur) {
    flaps.push(t);
    t += 0.09 + rand() * 0.09;
  }
  let lp = 0;
  let lp2 = 0;
  for (const ft of flaps) {
    const start = Math.floor(ft * RATE);
    const len = Math.floor((0.05 + rand() * 0.04) * RATE);
    const punch = 0.6 + rand() * 0.4;
    for (let i = 0; i < len && start + i < s.length; i++) {
      const env = Math.exp(-i / (len * 0.25)) * (i < 40 ? i / 40 : 1);
      s[start + i] += (rand() * 2 - 1) * env * punch;
    }
  }
  // Band-shape the crackle toward canvas-slap (difference of two lowpasses).
  for (let i = 0; i < s.length; i++) {
    lp += (s[i] - lp) * 0.35;
    lp2 += (lp - lp2) * 0.04;
    s[i] = lp - lp2;
  }
  return makeLoop(s, 0.4);
}

// --- WHUMP: canvas catching — deep thud + air push, 3 variants --------------
function whump(seed) {
  const rand = rng(seed);
  const dur = 0.7;
  const s = new Float32Array(dur * RATE);
  const f0 = 105 + rand() * 25;
  const f1 = 48 + rand() * 10;
  let phase = 0;
  let lp = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    // Pitch drops fast: the chesty "whump" body.
    const f = f1 + (f0 - f1) * Math.exp(-t * 18);
    phase += (2 * Math.PI * f) / RATE;
    const body = Math.sin(phase) * Math.exp(-t * 9);
    // Air/canvas layer: lowpassed noise burst decaying faster.
    lp += ((rand() * 2 - 1) - lp) * 0.18;
    const air = lp * Math.exp(-t * 16) * 1.6;
    const attack = t < 0.008 ? t / 0.008 : 1;
    s[i] = (body * 1.2 + air) * attack;
  }
  return s;
}

// --- cannon fire: crack + chesty boom + rumble tail (M4) ---------------------
function cannonFire(seed) {
  const rand = rng(seed);
  const dur = 1.6;
  const s = new Float32Array(dur * RATE);
  const f0 = 150 + rand() * 40;
  let phase = 0;
  let lp = 0;
  let rumble = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    // Crack: near-white noise, gone in ~30 ms.
    const crack = (rand() * 2 - 1) * Math.exp(-t * 90) * 2.2;
    // Boom body: fast-dropping pitch.
    const f = 42 + (f0 - 42) * Math.exp(-t * 22);
    phase += (2 * Math.PI * f) / RATE;
    const boom = Math.sin(phase) * Math.exp(-t * 5) * 1.5;
    // Rumble tail: heavily lowpassed noise, slow decay.
    rumble += ((rand() * 2 - 1) - rumble) * 0.045;
    const tail = rumble * Math.exp(-t * 2.2) * 2.4;
    lp += (crack + boom + tail - lp) * 0.6;
    const attack = t < 0.004 ? t / 0.004 : 1;
    s[i] = lp * attack;
  }
  return s;
}

// --- cannonball whistle: falling narrowband hiss (M4) ------------------------
function whistle(seed) {
  const rand = rng(seed);
  const dur = 1.1;
  const s = new Float32Array(dur * RATE);
  let phase = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    const f = 1900 - 900 * (t / dur) + rand() * 30; // doppler-ish fall
    phase += (2 * Math.PI * f) / RATE;
    const env = Math.sin((Math.PI * t) / dur) ** 1.5; // swell in, fade out
    s[i] = (Math.sin(phase) * 0.7 + (rand() * 2 - 1) * 0.3) * env;
  }
  return s;
}

// --- water splash: bright noise burst with a bloop under it (M4) --------------
function splash(seed) {
  const rand = rng(seed);
  const dur = 1.0;
  const s = new Float32Array(dur * RATE);
  let lp = 0;
  let lp2 = 0;
  let phase = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    lp += ((rand() * 2 - 1) - lp) * 0.5;
    lp2 += (lp - lp2) * 0.12;
    const wash = (lp - lp2) * Math.exp(-t * 5) * 2.2;
    const f = 220 * Math.exp(-t * 9) + 60;
    phase += (2 * Math.PI * f) / RATE;
    const bloop = Math.sin(phase) * Math.exp(-t * 12) * 0.9;
    const attack = t < 0.006 ? t / 0.006 : 1;
    s[i] = (wash + bloop) * attack;
  }
  return s;
}

// --- wood hit: sharp crack + splinter rattle (M4) ------------------------------
function woodHit(seed) {
  const rand = rng(seed);
  const dur = 0.55;
  const s = new Float32Array(dur * RATE);
  let bp = 0;
  let bp2 = 0;
  // A few discrete splinter ticks after the crack.
  const ticks = [];
  for (let k = 0; k < 5; k++) ticks.push(0.03 + rand() * 0.3);
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    bp += ((rand() * 2 - 1) - bp) * 0.55;
    bp2 += (bp - bp2) * 0.2;
    let v = (bp - bp2) * Math.exp(-t * 28) * 3.0;
    for (const tk of ticks) {
      if (t > tk) v += (rand() * 2 - 1) * Math.exp(-(t - tk) * 120) * 0.8;
    }
    const attack = t < 0.002 ? t / 0.002 : 1;
    s[i] = v * attack;
  }
  return s;
}

// --- plank hammer: dull knock (M4 repair verb) ---------------------------------
function hammer(seed) {
  const rand = rng(seed);
  const dur = 0.3;
  const s = new Float32Array(dur * RATE);
  let phase = 0;
  let lp = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    const f = 180 * Math.exp(-t * 30) + 70;
    phase += (2 * Math.PI * f) / RATE;
    lp += ((rand() * 2 - 1) - lp) * 0.3;
    const knock = Math.sin(phase) * Math.exp(-t * 22) + lp * Math.exp(-t * 45) * 0.8;
    const attack = t < 0.002 ? t / 0.002 : 1;
    s[i] = knock * attack;
  }
  return s;
}

// --- bucket bail: scoop swish + pour (M4 repair verb) ---------------------------
function bail(seed) {
  const rand = rng(seed);
  const dur = 0.9;
  const s = new Float32Array(dur * RATE);
  let lp = 0;
  let lp2 = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    lp += ((rand() * 2 - 1) - lp) * 0.4;
    lp2 += (lp - lp2) * 0.1;
    // Scoop swish first, pour wash after.
    const swish = (lp - lp2) * Math.exp(-((t - 0.08) ** 2) / 0.004) * 1.6;
    const pour = (lp - lp2) * Math.exp(-((t - 0.5) ** 2) / 0.03) * 1.9;
    s[i] = swish + pour;
  }
  return s;
}

// --- coin jingle: the payoff sound at the pier (M5) ---------------------------
function coin(seed) {
  const rand = rng(seed);
  const dur = 0.7;
  const s = new Float32Array(dur * RATE);
  // A quick cascade of bright metallic plinks.
  const plinks = [];
  let t = 0.01;
  while (t < 0.45) {
    plinks.push({ at: t, f: 1500 + rand() * 2400 });
    t += 0.05 + rand() * 0.06;
  }
  for (const p of plinks) {
    const start = Math.floor(p.at * RATE);
    let phase = 0;
    for (let i = 0; i < 0.25 * RATE && start + i < s.length; i++) {
      const tt = i / RATE;
      phase += (2 * Math.PI * p.f) / RATE;
      // Two partials for a coin-ish shimmer.
      s[start + i] +=
        (Math.sin(phase) + 0.5 * Math.sin(phase * 2.76)) * Math.exp(-tt * 26) * 0.5;
    }
  }
  return s;
}

mkdirSync('public/assets/audio', { recursive: true });
const files = {
  'ocean-ambience.wav': oceanAmbience(),
  'sail-luff-loop.wav': luffLoop(),
  'sail-whump-1.wav': whump(11),
  'sail-whump-2.wav': whump(23),
  'sail-whump-3.wav': whump(37),
  'cannon-fire-1.wav': cannonFire(101),
  'cannon-fire-2.wav': cannonFire(211),
  'cannon-fire-3.wav': cannonFire(307),
  'ball-whistle-1.wav': whistle(401),
  'ball-whistle-2.wav': whistle(503),
  'splash-1.wav': splash(601),
  'splash-2.wav': splash(701),
  'splash-3.wav': splash(809),
  'wood-hit-1.wav': woodHit(907),
  'wood-hit-2.wav': woodHit(1009),
  'wood-hit-3.wav': woodHit(1103),
  'hammer-1.wav': hammer(1201),
  'hammer-2.wav': hammer(1301),
  'bail-1.wav': bail(1409),
  'bail-2.wav': bail(1511),
  'coin-1.wav': coin(1601),
  'coin-2.wav': coin(1723),
};
for (const [name, samples] of Object.entries(files)) {
  writeFileSync(`public/assets/audio/${name}`, toWav(samples));
  console.log(`wrote public/assets/audio/${name} (${(samples.length / RATE).toFixed(2)}s)`);
}
