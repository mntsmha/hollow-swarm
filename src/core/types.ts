export interface Vec2 {
  x: number;
  y: number;
}

export type GameState =
  | 'MENU'
  | 'PLAYING'
  | 'WAVE_CLEAR'
  | 'UPGRADE'
  | 'PAUSED'
  | 'GAMEOVER';

export type EnemyArchetypeId = 'swarmer' | 'charger' | 'spitter';

export type EnemyBehaviorState =
  | 'chase'
  | 'windup'
  | 'charge'
  | 'recover'
  | 'aim'
  | 'retreat';

export type UpgradeId =
  | 'split_volley'
  | 'ember_wake'
  | 'rapid_stinger'
  | 'volatile_ichor'
  | 'abyssal_pull'
  | 'carapace_surge'
  | 'piercing_fang'
  | 'orbital_wisps';

export type UpgradeCategory = 'OFFENSE' | 'MOBILITY' | 'SURVIVAL' | 'UTILITY';

export interface WeaponDefinition {
  id: string;
  name: string;
  damage: number;
  fireRate: number; // shots per second
  range: number;
  projectileSpeed: number;
  projectileRadius: number;
  projectileLifetime: number;
  spreadAngle: number; // radians between extra projectiles
  colorCore: string;
  colorGlow: string;
}

export interface EnemyDefinition {
  id: EnemyArchetypeId;
  name: string;
  maxHp: number;
  speed: number;
  radius: number;
  contactDamage: number;
  xpValue: number;
  xpTier: 'small' | 'medium' | 'large';
  knockbackResist: number; // 0 = full knockback, 1 = immune
  bodyColor: string;
  rimColor: string;
  glowColor: string;
  ichorColor: string;
  // Charger-specific params
  chargeTriggerRange?: number;
  chargeWindup?: number;
  chargeDuration?: number;
  chargeSpeed?: number;
  chargeRecover?: number;
  chargeCooldown?: number;
  // Spitter-specific params
  preferredRange?: number;
  retreatRange?: number;
  spitWindup?: number;
  spitCooldown?: number;
  spitProjectileSpeed?: number;
  spitProjectileDamage?: number;
}

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  category: UpgradeCategory;
  maxStacks: number;
  accentColor: string;
  iconSvg: string;
  shortTag: string;
  description: (nextStack: number) => string;
}

export interface WaveSpawnWeight {
  archetype: EnemyArchetypeId;
  weight: number;
}

export interface WaveDefinition {
  wave: number;
  duration: number; // seconds (default 30)
  spawnIntervalStart: number; // seconds between spawns at start of wave
  spawnIntervalEnd: number; // seconds between spawns near end of wave
  packSizeMin: number;
  packSizeMax: number;
  maxAlive: number;
  hpMultiplier: number;
  speedMultiplier: number;
  weights: WaveSpawnWeight[];
  subtitle: string;
}

export interface TouchJoystickState {
  active: boolean;
  pointerId: number | null;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  vectorX: number;
  vectorY: number;
  maxRadius: number;
}

export interface RunStats {
  wave: number;
  kills: number;
  timeSurvived: number;
  level: number;
  damageDealt: number;
  dashesUsed: number;
  upgrades: Map<UpgradeId, number>;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  wave: number;
  waveTimeRemaining: number;
  waveDuration: number;
  kills: number;
  dashCooldownRatio: number; // 1 = ready, 0 = just used
  isDashing: boolean;
  upgrades: Map<UpgradeId, number>;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function normalize(x: number, y: number): Vec2 {
  const len = Math.hypot(x, y);
  if (len <= 0.00001) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}

export function angleBetween(ax: number, ay: number, bx: number, by: number): number {
  return Math.atan2(by - ay, bx - ax);
}

export function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function randInt(min: number, max: number): number {
  return Math.floor(randRange(min, max + 1));
}

export function pickWeighted<T extends { weight: number }>(items: readonly T[]): T {
  let total = 0;
  for (let i = 0; i < items.length; i++) {
    total += items[i].weight;
  }
  let roll = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= items[i].weight;
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}
