import { WaveBeat, WaveDefinition, WaveHazardConfig } from '../core/types';
import { getWaveArenaScale } from './config';

export const WAVE_DURATION_SECONDS = 30;

const WAVE_3_METEORS: WaveHazardConfig = {
  meteors: {
    intervalMin: 3.1,
    intervalMax: 4.3,
    countMin: 1,
    countMax: 2,
    fireChance: 0.45,
    radius: 46,
    rockDamage: 20,
    fireDamage: 24,
    telegraphDuration: 1.45,
  },
};

const WAVE_4_LASER: WaveHazardConfig = {
  trackingBeam: {
    initialDelay: 4.2,
    cooldown: 6.4,
    telegraphDuration: 0.9,
    activeDuration: 3.5,
    beamRadius: 24,
    trackSpeed: 162,
    tickDamage: 12,
    tickInterval: 0.34,
  },
};

const HANDCRAFTED_WAVES: readonly WaveDefinition[] = [
  {
    // Wave 1 (100% arena): Pure Swarmers — tougher HP & wider separation, genuine warm-up
    wave: 1,
    duration: 28,
    arenaScale: getWaveArenaScale(1),
    hpMultiplier: 1.0,
    speedMultiplier: 1.0,
    caps: {
      maxTotal: 11,
      maxChargers: 0,
      maxSpitters: 0,
      maxBurrowers: 0,
      maxFlyers: 0,
      maxDrones: 0,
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
        breatherAfter: 2.2,
      },
      {
        pattern: 'skitter_arc',
        units: [{ archetype: 'swarmer', count: 5 }],
        breatherAfter: 2.1,
      },
      {
        pattern: 'encircle_ring',
        units: [{ archetype: 'swarmer', count: 6 }],
        breatherAfter: 2.3,
      },
    ],
  },
  {
    // Wave 2 (91% arena): Introduces Charger + Tunnel Burrower + Ember Flyer!
    wave: 2,
    duration: 30,
    arenaScale: getWaveArenaScale(2),
    hpMultiplier: 1.18,
    speedMultiplier: 1.04,
    caps: {
      maxTotal: 15,
      maxChargers: 2,
      maxSpitters: 0,
      maxBurrowers: 2,
      maxFlyers: 2,
      maxDrones: 0,
    },
    beats: [
      {
        pattern: 'skitter_arc',
        units: [
          { archetype: 'swarmer', count: 5 },
          { archetype: 'burrower', count: 1 },
        ],
        breatherAfter: 2.2,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'flyer', count: 1 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.5,
      },
      {
        pattern: 'flank_pincer',
        units: [
          { archetype: 'burrower', count: 2 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.3,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'flyer', count: 2 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.5,
      },
    ],
  },
  {
    // Wave 3 (83% arena): Introduces Spitter + Kamikaze Drone Bug + Falling Rocks & Fireballs!
    wave: 3,
    duration: 32,
    arenaScale: getWaveArenaScale(3),
    hpMultiplier: 1.36,
    speedMultiplier: 1.08,
    caps: {
      maxTotal: 18,
      maxChargers: 2,
      maxSpitters: 2,
      maxBurrowers: 3,
      maxFlyers: 3,
      maxDrones: 3,
    },
    hazards: WAVE_3_METEORS,
    beats: [
      {
        pattern: 'spitter_perimeter',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'flyer', count: 2 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.3,
      },
      {
        pattern: 'flank_pincer',
        units: [
          { archetype: 'drone', count: 2 },
          { archetype: 'burrower', count: 2 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.3,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 1 },
          { archetype: 'drone', count: 2 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.5,
      },
      {
        pattern: 'escort_screen',
        units: [
          { archetype: 'spitter', count: 1 },
          { archetype: 'flyer', count: 2 },
          { archetype: 'burrower', count: 1 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.4,
      },
    ],
  },
  {
    // Wave 4 (75% arena): Introduces Tracking Ceiling Laser Beam + Ember Flyer 2-shot bursts!
    wave: 4,
    duration: 34,
    arenaScale: getWaveArenaScale(4),
    hpMultiplier: 1.56,
    speedMultiplier: 1.12,
    caps: {
      maxTotal: 20,
      maxChargers: 3,
      maxSpitters: 3,
      maxBurrowers: 3,
      maxFlyers: 4,
      maxDrones: 4,
    },
    hazards: WAVE_4_LASER,
    beats: [
      {
        pattern: 'escort_screen',
        units: [
          { archetype: 'flyer', count: 2 },
          { archetype: 'burrower', count: 2 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.2,
      },
      {
        pattern: 'goliath_vanguard',
        units: [
          { archetype: 'charger', count: 2 },
          { archetype: 'drone', count: 3 },
          { archetype: 'swarmer', count: 4 },
        ],
        breatherAfter: 2.4,
      },
      {
        pattern: 'encircle_ring',
        units: [
          { archetype: 'spitter', count: 2 },
          { archetype: 'flyer', count: 2 },
          { archetype: 'burrower', count: 2 },
          { archetype: 'swarmer', count: 5 },
        ],
        breatherAfter: 2.3,
      },
    ],
  },
  {
    // Wave 5 (68% arena): FIRST TRUE BOSS — Brood Queen (ملكة الخنافس المدرّعة)!
    // Lighter supporting swarm caps so the Queen's 3 telegraphed attacks shine cleanly.
    wave: 5,
    duration: 45,
    arenaScale: getWaveArenaScale(5),
    hpMultiplier: 1.65,
    speedMultiplier: 1.12,
    isBossWave: true,
    caps: {
      maxTotal: 14,
      maxChargers: 0,
      maxSpitters: 2,
      maxBurrowers: 1,
      maxFlyers: 2,
      maxDrones: 1,
    },
    beats: [
      {
        pattern: 'skitter_arc',
        units: [{ archetype: 'swarmer', count: 3 }],
        breatherAfter: 4.5,
      },
      {
        pattern: 'flank_pincer',
        units: [
          { archetype: 'swarmer', count: 3 },
          { archetype: 'spitter', count: 1 },
        ],
        breatherAfter: 5.2,
      },
      {
        pattern: 'escort_screen',
        units: [
          { archetype: 'swarmer', count: 3 },
          { archetype: 'flyer', count: 1 },
        ],
        breatherAfter: 5.2,
      },
    ],
  },
];

export function getWaveDefinition(waveNumber: number): WaveDefinition {
  if (waveNumber >= 1 && waveNumber <= HANDCRAFTED_WAVES.length) {
    return HANDCRAFTED_WAVES[waveNumber - 1];
  }

  const isBossWave = waveNumber >= 5 && waveNumber % 5 === 0;
  const extra = Math.max(0, waveNumber - HANDCRAFTED_WAVES.length);
  const maxChargers = isBossWave ? 0 : Math.min(5, 3 + Math.floor((extra + 1) / 2));
  const maxSpitters = isBossWave ? 2 : Math.min(5, 4 + Math.floor(extra / 2));
  const maxBurrowers = isBossWave ? 2 : Math.min(5, 4 + Math.floor(extra / 2));
  const maxFlyers = isBossWave ? 2 : Math.min(6, 4 + Math.floor((extra + 1) / 2));
  const maxDrones = isBossWave ? 2 : Math.min(7, 5 + Math.floor((extra + 1) / 2));
  const maxTotal = isBossWave ? 12 : Math.min(30, 24 + extra * 2);
  const breatherBase = isBossWave ? 4.4 : Math.max(1.75, 2.2 - extra * 0.07);

  // Alternate / combine Sky Meteors and Tracking Laser Beam cleanly in Wave 6+ (kept subtle on Boss Waves)
  const useMeteors = !isBossWave && (waveNumber % 2 === 1 || waveNumber >= 7);
  const useBeam = !isBossWave && (waveNumber % 2 === 0 || waveNumber >= 6);
  const hazards: WaveHazardConfig = {};
  if (useMeteors) {
    hazards.meteors = {
      intervalMin: Math.max(1.9, 2.5 - extra * 0.12),
      intervalMax: Math.max(2.8, 3.5 - extra * 0.14),
      countMin: 2,
      countMax: Math.min(4, 3 + Math.floor(extra / 2)),
      fireChance: 0.6,
      radius: 48,
      rockDamage: 22 + extra * 2,
      fireDamage: 26 + extra * 2,
      telegraphDuration: 1.38,
    };
  }
  if (useBeam) {
    hazards.trackingBeam = {
      initialDelay: 4.0,
      cooldown: Math.max(4.8, 6.4 - extra * 0.25),
      telegraphDuration: 0.9,
      activeDuration: 3.5,
      beamRadius: 25,
      trackSpeed: Math.min(198, 174 + extra * 5),
      tickDamage: 14 + extra,
      tickInterval: 0.32,
    };
  }

  const beats: WaveBeat[] = isBossWave
    ? [
        {
          pattern: 'skitter_arc',
          units: [
            { archetype: 'swarmer', count: 3 },
            { archetype: 'spitter', count: 1 },
          ],
          breatherAfter: breatherBase,
        },
        {
          pattern: 'flank_pincer',
          units: [
            { archetype: 'swarmer', count: 3 },
            { archetype: 'flyer', count: 1 },
          ],
          breatherAfter: breatherBase + 0.5,
        },
      ]
    : [
        {
          pattern: 'escort_screen',
          units: [
            { archetype: 'flyer', count: Math.min(4, 2 + Math.floor((extra + 1) / 2)) },
            { archetype: 'spitter', count: Math.min(3, 2 + Math.floor(extra / 3)) },
            { archetype: 'burrower', count: Math.min(3, 2 + Math.floor(extra / 2)) },
            { archetype: 'swarmer', count: Math.min(8, 5 + Math.floor(extra / 2)) },
          ],
          breatherAfter: breatherBase,
        },
        {
          pattern: 'goliath_vanguard',
          units: [
            { archetype: 'charger', count: Math.min(4, 2 + Math.floor((extra + 1) / 2)) },
            { archetype: 'drone', count: Math.min(5, 3 + Math.floor((extra + 1) / 2)) },
            { archetype: 'swarmer', count: Math.min(8, 5 + Math.floor(extra / 2)) },
          ],
          breatherAfter: breatherBase + 0.25,
        },
        {
          pattern: 'encircle_ring',
          units: [
            { archetype: 'drone', count: Math.min(4, 2 + Math.floor(extra / 2)) },
            { archetype: 'burrower', count: Math.min(3, 2 + Math.floor(extra / 3)) },
            { archetype: 'flyer', count: Math.min(3, 2 + Math.floor(extra / 3)) },
            { archetype: 'swarmer', count: Math.min(9, 6 + Math.floor(extra / 2)) },
          ],
          breatherAfter: breatherBase + 0.2,
        },
      ];

  return {
    wave: waveNumber,
    duration: isBossWave ? 45 : 36,
    arenaScale: getWaveArenaScale(waveNumber),
    hpMultiplier: 1.78 * Math.pow(1.2, extra),
    speedMultiplier: Math.min(1.4, 1.16 + extra * 0.028),
    isBossWave,
    caps: {
      maxTotal,
      maxChargers,
      maxSpitters,
      maxBurrowers,
      maxFlyers,
      maxDrones,
    },
    hazards: Object.keys(hazards).length > 0 ? hazards : undefined,
    beats,
  };
}
