export const ARENA_CONFIG = {
  width: 1760,
  height: 1120,
  wallPadding: 70,
} as const;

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
  baseXpToLevel: 115,
  xpLevelGrowth: 1.4,
} as const;

export const GAME_FEEL_CONFIG = {
  hitFlashDuration: 0.075, // Exact 75ms 100% solid #FFFFFF white flash
  hitStopLight: 0.015,
  hitStopHeavy: 0.036,
  hitStopPlayerHurt: 0.045,
  waveClearDelay: 0.85,
  burrowTelegraphDuration: 0.8, // Exact 0.8s pulsing red X spawn marker
  maxParticles: 280,
  maxDecals: 32,
  maxDamageNumbers: 56,
} as const;

/**
 * Original "Fungal Depths" (الأعماق الفطرية) High-Contrast Flat-Matte 2D Cartoon Palette:
 * Harmonized around the Grumpy Cave Shroom over clean matte cavern stone & rocky cave walls.
 */
export const PALETTE = {
  outline: '#0b0a0c',
  voidBg: '#19161b',
  wallOuter: '#1c181d',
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

  // Player: Grumpy Cave Shroom (LOCKED style reference — untouched!)
  shroomCap: '#9e2b52',
  shroomCapHi: '#c43e6b',
  shroomCapShade: '#691936',
  shroomSpot: '#f3e9d2',
  shroomStalk: '#f2e8d4',
  shroomStalkShade: '#d9ccb2',
  shroomFoot: '#d6c5a9',

  // Fungal Depths Signature Identity Colors (Flat Matte)
  fungalCrimson: '#b53447',
  fungalCrimsonHi: '#d44b5e',
  charcoalPurple: '#211d24',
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

  // Combat VFX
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
} as const;

export const TIER_COLORS: readonly string[] = [
  '#e6dbc6', // Tier 1 - Warm Bone
  '#63a89a', // Tier 2 - Matte Cave Teal
  '#d4922a', // Tier 3 - Matte Ochre Gold
  '#c4464b', // Tier 4 - Matte Terracotta Crimson
];
