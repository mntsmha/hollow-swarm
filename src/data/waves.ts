import { WaveDefinition } from '../core/types';

export const WAVE_DURATION_SECONDS = 30;

const HANDCRAFTED_WAVES: readonly WaveDefinition[] = [
  {
    wave: 1,
    duration: WAVE_DURATION_SECONDS,
    spawnIntervalStart: 1.35,
    spawnIntervalEnd: 0.88,
    packSizeMin: 2,
    packSizeMax: 3,
    maxAlive: 22,
    hpMultiplier: 1.0,
    speedMultiplier: 1.0,
    weights: [
      { archetype: 'swarmer', weight: 84 },
      { archetype: 'spitter', weight: 16 },
    ],
    subtitle: 'First Skitter',
  },
  {
    wave: 2,
    duration: WAVE_DURATION_SECONDS,
    spawnIntervalStart: 1.2,
    spawnIntervalEnd: 0.78,
    packSizeMin: 2,
    packSizeMax: 4,
    maxAlive: 28,
    hpMultiplier: 1.12,
    speedMultiplier: 1.03,
    weights: [
      { archetype: 'swarmer', weight: 62 },
      { archetype: 'charger', weight: 18 },
      { archetype: 'spitter', weight: 20 },
    ],
    subtitle: 'Horned Vanguard',
  },
  {
    wave: 3,
    duration: WAVE_DURATION_SECONDS,
    spawnIntervalStart: 1.05,
    spawnIntervalEnd: 0.68,
    packSizeMin: 3,
    packSizeMax: 5,
    maxAlive: 36,
    hpMultiplier: 1.26,
    speedMultiplier: 1.06,
    weights: [
      { archetype: 'swarmer', weight: 52 },
      { archetype: 'charger', weight: 22 },
      { archetype: 'spitter', weight: 26 },
    ],
    subtitle: 'Venom Brood',
  },
  {
    wave: 4,
    duration: WAVE_DURATION_SECONDS,
    spawnIntervalStart: 0.94,
    spawnIntervalEnd: 0.58,
    packSizeMin: 3,
    packSizeMax: 6,
    maxAlive: 44,
    hpMultiplier: 1.42,
    speedMultiplier: 1.1,
    weights: [
      { archetype: 'swarmer', weight: 48 },
      { archetype: 'charger', weight: 28 },
      { archetype: 'spitter', weight: 24 },
    ],
    subtitle: 'Stampede Hollow',
  },
  {
    wave: 5,
    duration: WAVE_DURATION_SECONDS,
    spawnIntervalStart: 0.85,
    spawnIntervalEnd: 0.52,
    packSizeMin: 4,
    packSizeMax: 7,
    maxAlive: 52,
    hpMultiplier: 1.62,
    speedMultiplier: 1.13,
    weights: [
      { archetype: 'swarmer', weight: 46 },
      { archetype: 'charger', weight: 27 },
      { archetype: 'spitter', weight: 27 },
    ],
    subtitle: 'Chitin Frenzy',
  },
];

/**
 * Returns handcrafted waves 1–5 and smoothly escalates endless waves for Wave 6+.
 */
export function getWaveDefinition(waveNumber: number): WaveDefinition {
  if (waveNumber >= 1 && waveNumber <= HANDCRAFTED_WAVES.length) {
    return HANDCRAFTED_WAVES[waveNumber - 1];
  }

  const extra = Math.max(0, waveNumber - HANDCRAFTED_WAVES.length);
  return {
    wave: waveNumber,
    duration: WAVE_DURATION_SECONDS,
    spawnIntervalStart: Math.max(0.45, 0.82 - extra * 0.045),
    spawnIntervalEnd: Math.max(0.28, 0.48 - extra * 0.03),
    packSizeMin: Math.min(8, 4 + Math.floor(extra / 2)),
    packSizeMax: Math.min(12, 7 + Math.floor((extra + 1) / 2)),
    maxAlive: Math.min(85, 52 + extra * 6),
    hpMultiplier: 1.62 * Math.pow(1.18, extra),
    speedMultiplier: Math.min(1.42, 1.13 + extra * 0.03),
    weights: [
      { archetype: 'swarmer', weight: 44 },
      { archetype: 'charger', weight: 28 },
      { archetype: 'spitter', weight: 28 },
    ],
    subtitle: `Abyssal Tide ${waveNumber}`,
  };
}
