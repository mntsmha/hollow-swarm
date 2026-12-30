export const ARENA_CONFIG = {
  width: 1760,
  height: 1120,
  wallPadding: 54,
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
 * Original "Fungal Depths" (الأعماق الفطرية) High-Contrast 2D Cartoon Palette:
 * Harmonized around the Grumpy Cave Shroom (fungal crimson #c92a53, charcoal purple #1a1621,
 * warm bone #f0e6d2, amber shards #f5a623) over a clean matte cavern-stone floor.
 */
export const PALETTE = {
  outline: '#0b0a0c',
  voidBg: '#16121d',
  wallOuter: '#1c1724',
  wallRim: '#2e2638',
  floorBase: '#4c4448',
  floorLight: '#584f54',
  floorDark: '#3f383d',
  pebbleLight: '#655b60',
  pebbleDark: '#373035',
  crackDark: '#2c252b',
  edgeMoss: '#4a5d48',
  edgeMossHi: '#627a5d',
  edgeFungus: '#7a2e49',

  // Player: Grumpy Cave Shroom (LOCKED style reference — untouched!)
  shroomCap: '#9e2b52',
  shroomCapHi: '#c43e6b',
  shroomCapShade: '#691936',
  shroomSpot: '#f3e9d2',
  shroomStalk: '#f2e8d4',
  shroomStalkShade: '#d9ccb2',
  shroomFoot: '#d6c5a9',

  // Fungal Depths Signature Identity Colors
  fungalCrimson: '#c92a53',
  fungalCrimsonHi: '#e64770',
  charcoalPurple: '#1a1621',
  warmBone: '#f0e6d2',
  amberGold: '#f5a623',
  amberBright: '#ffd76a',
  sporeViolet: '#b478ff',
  sporeGlow: '#e1c4ff',

  // Core UI & Combat Colors
  white: '#ffffff',
  hpRed: '#c92a53',
  xpGreen: '#b478ff',
  shardGreen: '#f5a623',
  shardGold: '#ffe066',
  spawnRed: '#e8354a',

  // Combat VFX
  ember: '#ff7b29',
  emberBright: '#ffd24d',
  emberDeep: '#c73e16',
  crimson: '#c92a53',
  crimsonBright: '#ff5e7e',
  venom: '#76db42',
  venomBright: '#b5ff6e',
  venomDark: '#3b7d22',
  bone: '#f0e6d2',
  boneShade: '#cfc3ab',
} as const;

export const TIER_COLORS: readonly string[] = [
  '#e6dbc6', // Tier 1 - Warm Bone
  '#56c2eb', // Tier 2 - Spore Cyan
  '#b874ff', // Tier 3 - Abyssal Violet
  '#ff5478', // Tier 4 - Fungal Crimson
];
