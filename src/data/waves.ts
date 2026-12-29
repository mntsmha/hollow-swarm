import { WaveBeat, WaveDefinition } from '../core/types';
import { STRINGS } from './strings';

export const WAVE_DURATION_SECONDS = 32;

const HANDCRAFTED_WAVES: readonly WaveDefinition[] = [
  {
    // Wave 1: Pure Skitter Mites in tidy rhythmic formations to learn movement & Dash
    wave: 1,
    duration: 30,
    hpMultiplier: 1.0,
    speedMultiplier: 1.0,
    caps: {
      maxTotal: 14,
      maxChargers: 0,
      maxSpitters: 0,
    },
    beats: [
      {
        pattern: 'skitter_arc',
        units: [{ archetype: 'swarmer', count: 4 }],
        breatherAfter: 2.8,
      },
      {
        pattern: 'flank_pincer',
        units: [{ archetype: 'swarmer', count: 5 }],
        breatherAfter: 2.7,
      },
      {
        pattern: 'skitter_arc',
        units: [{ archetype: 'swarmer', count: 5 }],
        breatherAfter: 2.6,
      },
      {
        pattern: 'encircle_ring',
        units: [{ archetype: 'swarmer', count: 6 }],
        breatherAfter: 2.8,
      },
    ],
    subtitle: STRINGS.waves.subtitles[0],
  },
  {
    // Wave 2: Introduces Horned Goliath (max 1-2 alive at any moment) as a dramatic tension beat
    wave: 2,
    duration: 32,
    hpMultiplier: 1.08,
    speedMultiplier: 1.02,
    caps: {
      maxTotal: 18,
      maxChargers: 2,
      maxSpitters: 0,
    },
    beats: [
      {
        pattern: 'skitter_arc',
        units: [{ archetype: 'swarmer', count: 5 }],
        breatherAfter: 2.5,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'swarmer', count: 3 },
        ],
        breatherAfter: 3.0,
      },
      {
        pattern: 'flank_pincer',
        units: [{ archetype: 'swarmer', count: 6 }],
        breatherAfter: 2.4,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.9,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'swarmer', count: 3 },
        ],
        breatherAfter: 3.0,
      },
    ],
    subtitle: STRINGS.waves.subtitles[1],
  },
  {
    // Wave 3: Introduces Venom Tick Spitters along the arena perimeter with strict caps
    wave: 3,
    duration: 32,
    hpMultiplier: 1.2,
    speedMultiplier: 1.05,
    caps: {
      maxTotal: 22,
      maxChargers: 2,
      maxSpitters: 3,
    },
    beats: [
      {
        pattern: 'spitter_perimeter',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.7,
      },
      {
        pattern: 'flank_pincer',
        units: [{ archetype: 'swarmer', count: 6 }],
        breatherAfter: 2.4,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'spitter', count: 1 },
          { archetype: 'swarmer', count: 3 },
        ],
        breatherAfter: 2.9,
      },
      {
        pattern: 'escort_screen',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.8,
      },
    ],
    subtitle: STRINGS.waves.subtitles[2],
  },
  {
    // Wave 4: Tactical ambushes, pincers, and shielded spitter screens
    wave: 4,
    duration: 34,
    hpMultiplier: 1.34,
    speedMultiplier: 1.08,
    caps: {
      maxTotal: 26,
      maxChargers: 2,
      maxSpitters: 4,
    },
    beats: [
      {
        pattern: 'escort_screen',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.5,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.9,
      },
      {
        pattern: 'encircle_ring',
        units: [
          { archetype: 'swarmer', count: 7 },
          { archetype: 'spitter', count: 2 },
        ],
        breatherAfter: 2.6,
      },
      {
        pattern: 'flank_pincer',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'spitter', count: 1 },
          { archetype: 'swarmer', count: 6 },
        ],
        breatherAfter: 2.7,
      },
    ],
    subtitle: STRINGS.waves.subtitles[3],
  },
  {
    // Wave 5: Coordinated Chitin Siege with disciplined caps for readability
    wave: 5,
    duration: 35,
    hpMultiplier: 1.5,
    speedMultiplier: 1.11,
    caps: {
      maxTotal: 30,
      maxChargers: 3,
      maxSpitters: 4,
    },
    beats: [
      {
        pattern: 'flank_pincer',
        units: [
          { archetype: 'swarmer', count: 7 },
          { archetype: 'spitter', count: 2 },
        ],
        breatherAfter: 2.4,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.8,
      },
      {
        pattern: 'escort_screen',
        units: [
          { archetype: 'spitter', count: 3 },
          { archetype: 'swarmer', count: 6 },
        ],
        breatherAfter: 2.5,
      },
      {
        pattern: 'encircle_ring',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'spitter', count: 1 },
          { archetype: 'swarmer', count: 6 },
        ],
        breatherAfter: 2.8,
      },
    ],
    subtitle: STRINGS.waves.subtitles[4],
  },
];

/**
 * Returns handcrafted Wave Director definitions for Waves 1–5 and disciplined endless beats for Wave 6+.
 */
export function getWaveDefinition(waveNumber: number): WaveDefinition {
  if (waveNumber >= 1 && waveNumber <= HANDCRAFTED_WAVES.length) {
    return HANDCRAFTED_WAVES[waveNumber - 1];
  }

  const extra = Math.max(0, waveNumber - HANDCRAFTED_WAVES.length);
  const maxChargers = Math.min(4, 3 + Math.floor(extra / 3));
  const maxSpitters = Math.min(5, 4 + Math.floor(extra / 3));
  const maxTotal = Math.min(38, 30 + extra * 2);
  const breatherBase = Math.max(2.0, 2.5 - extra * 0.08);

  const beats: WaveBeat[] = [
    {
      pattern: 'escort_screen',
      units: [
        { archetype: 'spitter', count: Math.min(3, 2 + Math.floor(extra / 2)) },
        { archetype: 'swarmer', count: Math.min(9, 6 + Math.floor(extra / 2)) },
      ],
      breatherAfter: breatherBase,
    },
    {
      pattern: 'goliath_vanguard',
      units: [
        { archetype: 'charger', count: Math.min(3, 2 + Math.floor(extra / 3)) },
        { archetype: 'swarmer', count: Math.min(8, 5 + Math.floor(extra / 2)) },
      ],
      breatherAfter: breatherBase + 0.4,
    },
    {
      pattern: 'flank_pincer',
      units: [
        { archetype: 'swarmer', count: Math.min(10, 7 + Math.floor(extra / 2)) },
        { archetype: 'spitter', count: 2 },
      ],
      breatherAfter: breatherBase,
    },
    {
      pattern: 'encircle_ring',
      units: [
        { archetype: 'charger', count: 2 },
        { archetype: 'spitter', count: 2 },
        { archetype: 'swarmer', count: Math.min(9, 6 + Math.floor(extra / 2)) },
      ],
      breatherAfter: breatherBase + 0.35,
    },
  ];

  return {
    wave: waveNumber,
    duration: 35,
    hpMultiplier: 1.5 * Math.pow(1.16, extra),
    speedMultiplier: Math.min(1.36, 1.11 + extra * 0.025),
    caps: {
      maxTotal,
      maxChargers,
      maxSpitters,
    },
    beats,
    subtitle: STRINGS.waves.endlessSubtitle(waveNumber),
  };
}
