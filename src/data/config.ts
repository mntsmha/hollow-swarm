export const ARENA_CONFIG = {
  width: 1840,
  height: 1160,
  wallPadding: 54,
} as const;

export const PLAYER_CONFIG = {
  maxHp: 100,
  radius: 17,
  moveSpeed: 272,
  acceleration: 19,
  friction: 14.5,
  dashSpeed: 775,
  dashDuration: 0.17,
  dashIFrames: 0.28,
  dashCooldown: 1.18,
  postHitInvuln: 0.68,
  baseMagnetRadius: 126,
  pickupRadius: 25,
  baseXpToLevel: 55,
  xpLevelGrowth: 1.28,
} as const;

export const GAME_FEEL_CONFIG = {
  hitFlashDuration: 0.072,
  hitStopLight: 0.018,
  hitStopHeavy: 0.044,
  hitStopPlayerHurt: 0.055,
  waveClearDelay: 1.0,
  burrowTelegraphDuration: 0.85, // 0.85s ground crack telegraph before enemy emerges
  maxParticles: 340,
  maxDecals: 105,
  maxDamageNumbers: 48,
} as const;

/**
 * Subterranean Ink, Bone & Ember color bible.
 * Grounded dark charcoal cavern stone with warm bone-ivory, ember amber, deep crimson, and muted bile green.
 */
export const PALETTE = {
  voidBg: '#090708',
  floorBase: '#120f11',
  floorStoneLight: '#181416',
  floorStoneDark: '#0e0c0d',
  wallOuter: '#080607',
  wallRockBody: '#1b1618',
  wallRockHighlight: '#352d30',
  wallCrevice: '#070506',

  ink: '#090708',
  chitinDark: '#1b1719',
  chitinPlate: '#272224',
  chitinRim: '#625855',
  chitinSpecular: '#c4b8ab',

  bone: '#e8dec8',
  boneHighlight: '#f7f0e2',
  boneMuted: '#a99e8d',

  ember: '#e68a2e',
  emberBright: '#f5b55d',
  emberDeep: '#b34d1a',

  crimson: '#c4283c',
  crimsonBright: '#e84d5e',

  venom: '#7fa650',
  venomBright: '#a4c772',
  venomDark: '#475e2c',

  violetDusk: '#915278',
  violetDuskBright: '#ba739c',

  xpBoneShard: '#d8cfb8',
  xpEmberShard: '#e69b42',
  xpDuskShard: '#b87098',
} as const;
