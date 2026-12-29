export const ARENA_CONFIG = {
  width: 1840,
  height: 1160,
  wallPadding: 34,
} as const;

export const PLAYER_CONFIG = {
  maxHp: 100,
  radius: 17,
  moveSpeed: 268,
  acceleration: 18,
  friction: 14,
  dashSpeed: 760,
  dashDuration: 0.17,
  dashIFrames: 0.27,
  dashCooldown: 1.2,
  postHitInvuln: 0.65,
  baseMagnetRadius: 122,
  pickupRadius: 24,
  baseXpToLevel: 55,
  xpLevelGrowth: 1.28,
} as const;

export const GAME_FEEL_CONFIG = {
  hitFlashDuration: 0.075,
  hitStopLight: 0.018,
  hitStopHeavy: 0.042,
  hitStopPlayerHurt: 0.055,
  waveClearDelay: 0.95, // time for satisfying end-of-wave XP vacuum before upgrade draft
  maxParticles: 340,
  maxDecals: 95,
  maxDamageNumbers: 70,
} as const;

export const PALETTE = {
  voidBg: '#08090c',
  floorBase: '#11141a',
  floorStoneLight: '#181c24',
  floorStoneDark: '#0d1015',
  wallOuter: '#07080b',
  wallEdge: '#272c36',
  wallAccent: '#f2b84b',
  ink: '#07080c',
  chitinRim: '#485164',
  playerCore: '#f6c453',
  playerGlow: '#ffe8a3',
  playerCloak: '#171b24',
  amber: '#ff962e',
  violet: '#b84dff',
  toxic: '#4dff7c',
  crimson: '#ff3352',
  cyanXp: '#44e5d7',
  goldXp: '#ffbf3c',
  violetXp: '#d16bff',
  fireCore: '#ffd166',
  fireOuter: '#ff5d2e',
} as const;
