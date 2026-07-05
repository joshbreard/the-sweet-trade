import * as THREE from 'three';
import { TUNING } from '../config/tuning';

/**
 * Audio engine (docs/AUDIO.md): Three's AudioListener on the camera,
 * round-robin variants with ±pitch jitter on everything repeating, simple
 * buses via per-group volume constants in TUNING.audio.
 *
 * Autoplay gotcha: the context resumes on the first user gesture (M6 moves
 * this to the title screen's "click to board").
 */

type Variant = { buffer: AudioBuffer };
type SoundDef = { urls: string[]; volume: number };

export type SoundName =
  | 'luffLoop'
  | 'whump'
  | 'ambience'
  | 'cannonFire'
  | 'whistle'
  | 'splash'
  | 'woodHit'
  | 'hammer'
  | 'bail'
  | 'coin';

// Placeholder WAVs from scripts/gen-placeholder-audio.mjs; the bespoke
// ElevenLabs pass (docs/AUDIO.md) swaps these for .ogg/.mp3 pairs.
const MANIFEST: Record<SoundName, SoundDef> = {
  ambience: { urls: ['/assets/audio/ocean-ambience.wav'], volume: 1 },
  luffLoop: { urls: ['/assets/audio/sail-luff-loop.wav'], volume: 1 },
  whump: {
    urls: [
      '/assets/audio/sail-whump-1.wav',
      '/assets/audio/sail-whump-2.wav',
      '/assets/audio/sail-whump-3.wav',
    ],
    volume: 1,
  },
  cannonFire: {
    urls: [
      '/assets/audio/cannon-fire-1.wav',
      '/assets/audio/cannon-fire-2.wav',
      '/assets/audio/cannon-fire-3.wav',
    ],
    volume: 1,
  },
  whistle: {
    urls: ['/assets/audio/ball-whistle-1.wav', '/assets/audio/ball-whistle-2.wav'],
    volume: 0.4,
  },
  splash: {
    urls: [
      '/assets/audio/splash-1.wav',
      '/assets/audio/splash-2.wav',
      '/assets/audio/splash-3.wav',
    ],
    volume: 0.8,
  },
  woodHit: {
    urls: [
      '/assets/audio/wood-hit-1.wav',
      '/assets/audio/wood-hit-2.wav',
      '/assets/audio/wood-hit-3.wav',
    ],
    volume: 0.9,
  },
  hammer: {
    urls: ['/assets/audio/hammer-1.wav', '/assets/audio/hammer-2.wav'],
    volume: 0.8,
  },
  bail: {
    urls: ['/assets/audio/bail-1.wav', '/assets/audio/bail-2.wav'],
    volume: 0.7,
  },
  coin: {
    urls: ['/assets/audio/coin-1.wav', '/assets/audio/coin-2.wav'],
    volume: 0.9,
  },
};

declare global {
  interface Window {
    __audioState?: {
      unlocked: boolean;
      luffVolume: number;
      whumps: number;
      plays: number;
    };
  }
}

export function createAudio(camera: THREE.Camera): {
  update: (dt: number, luffAmount: number) => void;
  playWhump: () => void;
  /**
   * One-shot with round-robin + pitch jitter. `delayS` is the DESIGN
   * rangefinder: distant events flash now and sound later (~1 s per 300 m —
   * pass distance × TUNING.cannon.ballSoundDelayPerM).
   */
  play: (name: SoundName, opts?: { volume?: number; delayS?: number }) => void;
  attachLuffTo: (obj: THREE.Object3D) => void;
} {
  const listener = new THREE.AudioListener();
  camera.add(listener);

  const state = { unlocked: false, luffVolume: 0, whumps: 0, plays: 0 };
  window.__audioState = state;

  const buffers = new Map<SoundName, Variant[]>();
  const loader = new THREE.AudioLoader();
  (Object.keys(MANIFEST) as SoundName[]).forEach((name) => {
    buffers.set(name, []);
    for (const url of MANIFEST[name].urls) {
      loader.load(
        url,
        (buffer) => buffers.get(name)!.push({ buffer }),
        undefined,
        () => {
          /* missing audio file is non-fatal pre-M6; logged by the network panel */
        },
      );
    }
  });

  // Looping sounds.
  let ambience: THREE.Audio | null = null;
  const luff = new THREE.PositionalAudio(listener);
  luff.setRefDistance(6);
  luff.setLoop(true);
  let luffStarted = false;
  let currentLuffVol = 0;

  const roundRobin = new Map<SoundName, number>();

  const jitteredRate = () =>
    1 + (Math.random() * 2 - 1) * TUNING.audio.pitchJitter;

  const unlock = () => {
    if (state.unlocked) return;
    const ctx = listener.context;
    if (ctx.state === 'suspended') void ctx.resume();
    state.unlocked = true;
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  const play = (
    name: SoundName,
    opts: { volume?: number; delayS?: number } = {},
  ) => {
    const variants = buffers.get(name) ?? [];
    if (variants.length === 0 || !state.unlocked) return;
    const idx = (roundRobin.get(name) ?? 0) % variants.length;
    roundRobin.set(name, idx + 1);
    const snd = new THREE.Audio(listener);
    snd.setBuffer(variants[idx].buffer);
    snd.setVolume(
      MANIFEST[name].volume *
        (opts.volume ?? 1) *
        TUNING.audio.shipVolume *
        TUNING.audio.masterVolume,
    );
    snd.setPlaybackRate(jitteredRate());
    snd.play(opts.delayS ?? 0);
    state.plays += 1;
  };

  const playWhump = () => {
    play('whump', { volume: TUNING.audio.whumpVolume });
    state.whumps += 1;
  };

  const update = (dt: number, luffAmount: number) => {
    const a = TUNING.audio;

    // Ambience: start once the context is unlocked and the buffer is here.
    if (!ambience && state.unlocked) {
      const amb = buffers.get('ambience') ?? [];
      if (amb.length > 0) {
        ambience = new THREE.Audio(listener);
        ambience.setBuffer(amb[0].buffer);
        ambience.setLoop(true);
        ambience.setVolume(a.ambienceVolume * a.masterVolume);
        ambience.play();
      }
    }

    // Luff loop: volume tracks mis-trim (this is UI — you sail by ear).
    if (!luffStarted && state.unlocked) {
      const lb = buffers.get('luffLoop') ?? [];
      if (lb.length > 0) {
        luff.setBuffer(lb[0].buffer);
        luff.play();
        luffStarted = true;
      }
    }
    const targetVol = luffAmount * a.luffMaxVolume * a.shipVolume * a.masterVolume;
    currentLuffVol += (targetVol - currentLuffVol) * Math.min(dt * 8, 1);
    if (luffStarted) luff.setVolume(currentLuffVol);
    state.luffVolume = currentLuffVol;
  };

  return {
    update,
    playWhump,
    play,
    attachLuffTo: (obj) => obj.add(luff),
  };
}
