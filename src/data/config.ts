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
  baseXpToLevel: 50,
  xpLevelGrowth: 1.3,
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
 * Brotato-inspired High-Contrast Cartoon Color Palette:
 * Calm matte earthy gray-brown floor (#574e48 -> #4a423d) with crisp thick black outlines
 * so the Grumpy Cave Shroom, weapons, projectiles, and enemies pop effortlessly.
 */
export const PALETTE = {
  outline: '#0b0a0c',
  voidBg: '#24201d',
  wallOuter: '#2d2724',
  wallRim: '#3c3430',
  floorBase: '#534a44',
  floorLight: '#5a514a',
  floorDark: '#4a423d',
  pebbleLight: '#6a6058',
  pebbleDark: '#3f3834',

  // Player: Grumpy Cave Shroom
  shroomCap: '#9e2b52',
  shroomCapHi: '#c43e6b',
  shroomCapShade: '#691936',
  shroomSpot: '#f3e9d2',
  shroomStalk: '#f2e8d4',
  shroomStalkShade: '#d9ccb2',
  shroomFoot: '#d6c5a9',

  // Core UI & Combat Colors
  white: '#ffffff',
  hpRed: '#d93838',
  xpGreen: '#4cc952',
  shardGreen: '#5ee864',
  shardGold: '#ffd447',
  spawnRed: '#e83535',

  // Combat VFX
  ember: '#ff7b29',
  emberBright: '#ffd24d',
  emberDeep: '#c73e16',
  crimson: '#e03c4c',
  crimsonBright: '#ff5e6c',
  venom: '#76db42',
  venomBright: '#b5ff6e',
  venomDark: '#3b7d22',
  bone: '#f2ead8',
  boneShade: '#cfc3ab',
} as const;

export const TIER_COLORS: readonly string[] = [
  '#d2d4dc', // Tier 1
  '#56a8ff', // Tier 2
  '#b46cff', // Tier 3
  '#ff5454', // Tier 4
];
