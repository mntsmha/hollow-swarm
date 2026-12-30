import { WaveBeat, WaveDefinition } from '../core/types';

export const WAVE_DURATION_SECONDS = 30;

const HANDCRAFTED_WAVES: readonly WaveDefinition[] = [
  {
    // Wave 1: Pure Swarmers — fast, readable, fun to test melee + ranged + point-blank hits
    wave: 1,
    duration: 28,
    hpMultiplier: 1.0,
    speedMultiplier: 1.0,
    caps: {
      maxTotal: 16,
      maxChargers: 0,
      maxSpitters: 0,
    },
    beats: [
      {
        pattern: 'skitter_arc',
        units: [{ archetype: 'swarmer', count: 5 }],
        breatherAfter: 2.3,
      },
      {
        pattern: 'flank_pincer',
        units: [{ archetype: 'swarmer', count: 6 }],
        breatherAfter: 2.4,
      },
      {
        pattern: 'skitter_arc',
        units: [{ archetype: 'swarmer', count: 6 }],
        breatherAfter: 2.3,
      },
      {
        pattern: 'encircle_ring',
        units: [{ archetype: 'swarmer', count: 7 }],
        breatherAfter: 2.5,
      },
    ],
  },
  {
    // Wave 2: Introduces Horned Ram Beetle (Charger)
    wave: 2,
    duration: 30,
    hpMultiplier: 1.12,
    speedMultiplier: 1.03,
    caps: {
      maxTotal: 20,
      maxChargers: 2,
      maxSpitters: 0,
    },
    beats: [
      {
        pattern: 'skitter_arc',
        units: [{ archetype: 'swarmer', count: 6 }],
        breatherAfter: 2.3,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.7,
      },
      {
        pattern: 'flank_pincer',
        units: [{ archetype: 'swarmer', count: 7 }],
        breatherAfter: 2.3,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.8,
      },
    ],
  },
  {
    // Wave 3: Introduces Acid Bug (Spitter)
    wave: 3,
    duration: 32,
    hpMultiplier: 1.24,
    speedMultiplier: 1.06,
    caps: {
      maxTotal: 24,
      maxChargers: 2,
      maxSpitters: 3,
    },
    beats: [
      {
        pattern: 'spitter_perimeter',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.5,
      },
      {
        pattern: 'flank_pincer',
        units: [{ archetype: 'swarmer', count: 7 }],
        breatherAfter: 2.3,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'spitter', count: 1 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.7,
      },
      {
        pattern: 'escort_screen',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'swarmer', count: 6 },
        ],
        breatherAfter: 2.6,
      },
    ],
  },
  {
    wave: 4,
    duration: 34,
    hpMultiplier: 1.38,
    speedMultiplier: 1.09,
    caps: {
      maxTotal: 28,
      maxChargers: 3,
      maxSpitters: 4,
    },
    beats: [
      {
        pattern: 'escort_screen',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'swarmer', count: 6 },
        ],
        breatherAfter: 2.3,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.6,
      },
      {
        pattern: 'encircle_ring',
        units: [
          { archetype: 'swarmer', count: 8 },
          { archetype: 'spitter', count: 2 },
        ],
        breatherAfter: 2.4,
      },
    ],
  },
  {
    wave: 5,
    duration: 35,
    hpMultiplier: 1.54,
    speedMultiplier: 1.12,
    caps: {
      maxTotal: 32,
      maxChargers: 3,
      maxSpitters: 4,
    },
    beats: [
      {
        pattern: 'flank_pincer',
        units: [
          { archetype: 'swarmer', count: 8 },
          { archetype: 'spitter', count: 2 },
        ],
        breatherAfter: 2.2,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'swarmer', count: 6 },
        ],
        breatherAfter: 2.6,
      },
      {
        pattern: 'encircle_ring',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'spitter', count: 2 },
          { archetype: 'swarmer', count: 6 },
        ],
        breatherAfter: 2.6,
      },
    ],
  },
];

export function getWaveDefinition(waveNumber: number): WaveDefinition {
  if (waveNumber >= 1 && waveNumber <= HANDCRAFTED_WAVES.length) {
    return HANDCRAFTED_WAVES[waveNumber - 1];
  }

  const extra = Math.max(0, waveNumber - HANDCRAFTED_WAVES.length);
  const maxChargers = Math.min(4, 3 + Math.floor(extra / 3));
  const maxSpitters = Math.min(5, 4 + Math.floor(extra / 3));
  const maxTotal = Math.min(42, 32 + extra * 2);
  const breatherBase = Math.max(1.9, 2.4 - extra * 0.08);

  const beats: WaveBeat[] = [
    {
      pattern: 'escort_screen',
      units: [
        { archetype: 'spitter', count: Math.min(3, 2 + Math.floor(extra / 2)) },
        { archetype: 'swarmer', count: Math.min(10, 7 + Math.floor(extra / 2)) },
      ],
      breatherAfter: breatherBase,
    },
    {
      pattern: 'goliath_vanguard',
      units: [
        { archetype: 'charger', count: Math.min(3, 2 + Math.floor(extra / 3)) },
        { archetype: 'swarmer', count: Math.min(9, 6 + Math.floor(extra / 2)) },
      ],
      breatherAfter: breatherBase + 0.35,
    },
    {
      pattern: 'encircle_ring',
      units: [
        { archetype: 'charger', count: 2 },
        { archetype: 'spitter', count: 2 },
        { archetype: 'swarmer', count: Math.min(10, 7 + Math.floor(extra / 2)) },
      ],
      breatherAfter: breatherBase + 0.3,
    },
  ];

  return {
    wave: waveNumber,
    duration: 35,
    hpMultiplier: 1.54 * Math.pow(1.18, extra),
    speedMultiplier: Math.min(1.36, 1.12 + extra * 0.025),
    caps: {
      maxTotal,
      maxChargers,
      maxSpitters,
    },
    beats,
  };
}
