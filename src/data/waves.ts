import { WaveBeat, WaveDefinition } from '../core/types';

export const WAVE_DURATION_SECONDS = 30;

const HANDCRAFTED_WAVES: readonly WaveDefinition[] = [
  {
    // Wave 1: Pure Skitter Mites — balanced for 1 starter weapon, 2-3 hits each with crisp knockback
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
        units: [{ archetype: 'swarmer', count: 4 }],
        breatherAfter: 2.2,
      },
      {
        pattern: 'flank_pincer',
        units: [{ archetype: 'swarmer', count: 5 }],
        breatherAfter: 2.3,
      },
      {
        pattern: 'skitter_arc',
        units: [{ archetype: 'swarmer', count: 5 }],
        breatherAfter: 2.2,
      },
      {
        pattern: 'encircle_ring',
        units: [{ archetype: 'swarmer', count: 6 }],
        breatherAfter: 2.4,
      },
    ],
  },
  {
    // Wave 2: Introduces Horned Goliath (97 HP -> 5-7 hits, real armored threat!)
    wave: 2,
    duration: 30,
    hpMultiplier: 1.18,
    speedMultiplier: 1.05,
    caps: {
      maxTotal: 22,
      maxChargers: 2,
      maxSpitters: 0,
    },
    beats: [
      {
        pattern: 'skitter_arc',
        units: [{ archetype: 'swarmer', count: 6 }],
        breatherAfter: 2.2,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.6,
      },
      {
        pattern: 'flank_pincer',
        units: [{ archetype: 'swarmer', count: 7 }],
        breatherAfter: 2.2,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.7,
      },
    ],
  },
  {
    // Wave 3: Introduces Acid Bug (Spitter) alongside escalating Swarmers & Chargers
    wave: 3,
    duration: 32,
    hpMultiplier: 1.36,
    speedMultiplier: 1.09,
    caps: {
      maxTotal: 26,
      maxChargers: 2,
      maxSpitters: 3,
    },
    beats: [
      {
        pattern: 'spitter_perimeter',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'swarmer', count: 6 },
        ],
        breatherAfter: 2.4,
      },
      {
        pattern: 'flank_pincer',
        units: [{ archetype: 'swarmer', count: 8 }],
        breatherAfter: 2.2,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'spitter', count: 1 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.6,
      },
      {
        pattern: 'escort_screen',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'swarmer', count: 7 },
        ],
        breatherAfter: 2.5,
      },
    ],
  },
  {
    wave: 4,
    duration: 34,
    hpMultiplier: 1.56,
    speedMultiplier: 1.13,
    caps: {
      maxTotal: 30,
      maxChargers: 3,
      maxSpitters: 4,
    },
    beats: [
      {
        pattern: 'escort_screen',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'swarmer', count: 7 },
        ],
        breatherAfter: 2.2,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'swarmer', count: 6 },
        ],
        breatherAfter: 2.5,
      },
      {
        pattern: 'encircle_ring',
        units: [
          { archetype: 'swarmer', count: 9 },
          { archetype: 'spitter', count: 2 },
        ],
        breatherAfter: 2.3,
      },
    ],
  },
  {
    wave: 5,
    duration: 36,
    hpMultiplier: 1.78,
    speedMultiplier: 1.17,
    caps: {
      maxTotal: 35,
      maxChargers: 3,
      maxSpitters: 5,
    },
    beats: [
      {
        pattern: 'flank_pincer',
        units: [
          { archetype: 'swarmer', count: 9 },
          { archetype: 'spitter', count: 2 },
        ],
        breatherAfter: 2.1,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'swarmer', count: 7 },
        ],
        breatherAfter: 2.4,
      },
      {
        pattern: 'encircle_ring',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'spitter', count: 3 },
          { archetype: 'swarmer', count: 7 },
        ],
        breatherAfter: 2.4,
      },
    ],
  },
];

export function getWaveDefinition(waveNumber: number): WaveDefinition {
  if (waveNumber >= 1 && waveNumber <= HANDCRAFTED_WAVES.length) {
    return HANDCRAFTED_WAVES[waveNumber - 1];
  }

  const extra = Math.max(0, waveNumber - HANDCRAFTED_WAVES.length);
  const maxChargers = Math.min(5, 3 + Math.floor((extra + 1) / 2));
  const maxSpitters = Math.min(6, 5 + Math.floor(extra / 2));
  const maxTotal = Math.min(46, 35 + extra * 3);
  const breatherBase = Math.max(1.8, 2.3 - extra * 0.08);

  const beats: WaveBeat[] = [
    {
      pattern: 'escort_screen',
      units: [
        { archetype: 'spitter', count: Math.min(4, 2 + Math.floor((extra + 1) / 2)) },
        { archetype: 'swarmer', count: Math.min(11, 8 + Math.floor(extra / 2)) },
      ],
      breatherAfter: breatherBase,
    },
    {
      pattern: 'goliath_vanguard',
      units: [
        { archetype: 'charger', count: Math.min(4, 2 + Math.floor((extra + 1) / 2)) },
        { archetype: 'swarmer', count: Math.min(10, 7 + Math.floor(extra / 2)) },
      ],
      breatherAfter: breatherBase + 0.3,
    },
    {
      pattern: 'encircle_ring',
      units: [
        { archetype: 'charger', count: Math.min(3, 2 + Math.floor(extra / 3)) },
        { archetype: 'spitter', count: Math.min(3, 2 + Math.floor(extra / 3)) },
        { archetype: 'swarmer', count: Math.min(11, 8 + Math.floor(extra / 2)) },
      ],
      breatherAfter: breatherBase + 0.25,
    },
  ];

  return {
    wave: waveNumber,
    duration: 36,
    hpMultiplier: 1.78 * Math.pow(1.2, extra),
    speedMultiplier: Math.min(1.4, 1.17 + extra * 0.028),
    caps: {
      maxTotal,
      maxChargers,
      maxSpitters,
    },
    beats,
  };
}
