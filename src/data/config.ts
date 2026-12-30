import { ArenaBounds, clamp } from '../core/types';

export const ARENA_CONFIG = {
  width: 1760,
  height: 1120,
  wallPadding: 70,
  minShrinkScale: 0.58,
  shrinkAnimDuration: 1.05,
} as const;

/**
 * Progressive Shrinking Arena scale per wave:
 * Wave 1: 100%, Wave 2: 91%, Wave 3: 83%, Wave 4: 75%, Wave 5: 68%, Wave 6: 63%, Wave 7+: 58% min.
 */
export const ARENA_WAVE_SCALES: readonly number[] = [
  1.0,
  0.91,
  0.83,
  0.75,
  0.68,
  0.63,
  0.58,
];

export function getWaveArenaScale(waveNumber: number): number {
  const idx = Math.max(0, Math.min(ARENA_WAVE_SCALES.length - 1, Math.floor(waveNumber) - 1));
  return Math.max(ARENA_CONFIG.minShrinkScale, ARENA_WAVE_SCALES[idx]);
}

export function computeArenaBounds(scale: number): ArenaBounds {
  const s = clamp(scale, ARENA_CONFIG.minShrinkScale, 1.0);
  const basePlayableW = ARENA_CONFIG.width - ARENA_CONFIG.wallPadding * 2;
  const basePlayableH = ARENA_CONFIG.height - ARENA_CONFIG.wallPadding * 2;
  const w = basePlayableW * s;
  const h = basePlayableH * s;
  const cx = ARENA_CONFIG.width * 0.5;
  const cy = ARENA_CONFIG.height * 0.5;
  return {
    left: cx - w * 0.5,
    top: cy - h * 0.5,
    right: cx + w * 0.5,
    bottom: cy + h * 0.5,
    width: w,
    height: h,
    scale: s,
  };
}

export const PLAYER_CONFIG = {
  maxHp: 100,
  radius: 18,
  maxWeapons: 6,
  weaponRingRadiusX: 56,
  weaponRingRadiusY: 48,
  moveSpeed: 274,
  acceleration: 20,
  friction: 15,
  dashSpeed: 760,
  dashDuration: 0.16,
  dashIFrames: 0.26,
  dashCooldown: 1.15,
  postHitInvuln: 0.65,
  baseMagnetRadius: 132,
  pickupRadius: 28,
  baseXpToLevel: 105,
  xpLevelGrowth: 1.38,
} as const;

export function getOptimalDpr(): number {
  const raw = window.devicePixelRatio || 1;
  const isMobile =
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
    Math.min(window.innerWidth, window.innerHeight) <= 540 ||
    'ontouchstart' in window;
  return Math.min(Math.max(raw, 1), isMobile ? 1.5 : 2);
}

export const GAME_FEEL_CONFIG = {
  hitFlashDuration: 0.075, // Exact 75ms 100% solid #FFFFFF white flash
  hitStopLight: 0.015,
  hitStopHeavy: 0.036,
  hitStopPlayerHurt: 0.045,
  waveClearDelay: 0.85,
  burrowTelegraphDuration: 0.8, // Exact 0.8s pulsing red X spawn marker
  maxParticles: 100, // Strict 100-particle pool ceiling for locked 60 FPS
  maxDecals: 14,
  maxDamageNumbers: 36,
} as const;

export const POWERUP_CONFIG = {
  spawnIntervalMin: 14,
  spawnIntervalMax: 20,
  maxOnMap: 2,
  itemLifetime: 12,
  warnBlinkThreshold: 3,
  pickupRadius: 30,
  stealthDuration: 5,
  cloneDuration: 8,
  shieldDuration: 6,
  shieldMaxHits: 3,
  megaBombRadius: 330,
} as const;

export const COOP_CONFIG = {
  densityMultiplier: 1.65, // +65% enemy density & spawn volume
  enemyHpMultiplier: 1.4, // +40% enemy HP
  hazardTempoMultiplier: 0.72, // Faster meteors & laser cadence
  reviveRadius: 64,
  reviveDuration: 2.5,
  reviveHpFraction: 0.4,
  snapshotRateHz: 28,
} as const;

/**
 * Original "Fungal Depths" (الأعماق الفطرية) High-Contrast Flat-Matte 2D Cartoon Palette:
 * Harmonized around the Grumpy Cave Shroom over clean matte cavern stone & rocky cave walls.
 */
export const PALETTE = {
  outline: '#0b0a0c',
  voidBg: '#1a1621',
  wallOuter: '#1b1721',
  wallDeep: '#221d28',
  wallMid: '#2d2733',
  wallRim: '#3a343b',
  rockBase: '#3c363c',
  rockHighlight: '#504950',
  rockShadow: '#262227',
  floorBase: '#4c4548',
  floorLight: '#585053',
  floorDark: '#3f393c',
  pebbleLight: '#665d61',
  pebbleDark: '#383236',
  crackDark: '#2c262a',
  edgeMoss: '#4b5e47',
  edgeMossHi: '#627a5c',
  edgeFungus: '#7a3145',

  // Player 1 (Host): Grumpy Cave Shroom (LOCKED style reference — untouched!)
  shroomCap: '#9e2b52',
  shroomCapHi: '#c43e6b',
  shroomCapShade: '#691936',
  shroomSpot: '#f3e9d2',
  shroomStalk: '#f2e8d4',
  shroomStalkShade: '#d9ccb2',
  shroomFoot: '#d6c5a9',

  // Player 2 (Guest): Turquoise-Azure Shroom Cap w/ Golden Spots & Amber Adventurer Bandana
  p2Cap: '#1c8ea6',
  p2CapHi: '#3bc2db',
  p2CapShade: '#105669',
  p2Spot: '#f7cf59',
  p2Bandana: '#e69b28',
  p2BandanaShade: '#a66812',
  p2Ring: '#3bc2db',
  p1Ring: '#d44b5e',

  // Power-ups & Clone Palette
  stealthPurple: '#9b6bff',
  stealthDeep: '#5b34a8',
  cloneCyan: '#5eead4',
  cloneDeep: '#1d8a8a',
  shieldBlue: '#4dc4ff',
  shieldDeep: '#1f70a8',
  bombRed: '#e84338',
  bombGold: '#ffd24d',

  // Fungal Depths Signature Identity Colors (Flat Matte)
  fungalCrimson: '#b53447',
  fungalCrimsonHi: '#d44b5e',
  charcoalPurple: '#1a1621',
  warmBone: '#f0e6d2',
  amberGold: '#d4922a',
  amberBright: '#f2cf7e',
  sporeViolet: '#d4922a',
  sporeGlow: '#f2cf7e',

  // Core UI & Combat Colors
  white: '#ffffff',
  hpRed: '#b53447',
  xpGreen: '#d4922a',
  shardGreen: '#d4922a',
  shardGold: '#f2cf7e',
  spawnRed: '#db3842',

  // Combat & Hazard VFX
  ember: '#e87028',
  emberBright: '#f7c948',
  emberDeep: '#b83c18',
  crimson: '#b53447',
  crimsonBright: '#e35d6b',
  venom: '#6dc43b',
  venomBright: '#a5e862',
  venomDark: '#397321',
  bone: '#f0e6d2',
  boneShade: '#cfc3ab',
  dirtDark: '#3b2c23',
  dirtMid: '#6b503a',
  dirtLight: '#947152',
  laserCore: '#fff6d6',
  laserOuter: '#ff4238',
  laserScorch: '#ff8a2b',
} as const;

export const TIER_COLORS: readonly string[] = [
  '#e6dbc6', // Tier 1 - Warm Bone
  '#63a89a', // Tier 2 - Matte Cave Teal
  '#d4922a', // Tier 3 - Matte Ochre Gold
  '#c4464b', // Tier 4 - Matte Terracotta Crimson
];
