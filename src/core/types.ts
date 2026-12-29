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

export type FormationPattern =
  | 'skitter_arc'
  | 'flank_pincer'
  | 'goliath_vanguard'
  | 'spitter_perimeter'
  | 'encircle_ring'
  | 'escort_screen';

export interface WeaponDefinition {
  id: string;
  name: string;
  damage: number;
  fireRate: number; // shots per second
  range: number;
  projectileSpeed: number;
  projectileRadius: number;
  projectileLifetime: number;
  spreadAngle: number;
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
  knockbackResist: number;
  bodyColor: string;
  plateColor: string;
  rimColor: string;
  specularColor: string;
  accentColor: string;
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
  acidPuddleRadius?: number;
  acidPuddleDuration?: number;
  acidPuddleDps?: number;
}

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  epithet: string; // mythic flavor subtitle instead of SaaS category badge
  maxStacks: number;
  accentColor: string;
  iconSvg: string;
  shortEffect: string;
  description: (nextStack: number) => string;
}

export interface WaveLiveCaps {
  maxTotal: number;
  maxChargers: number;
  maxSpitters: number;
}

export interface FormationUnit {
  archetype: EnemyArchetypeId;
  count: number;
}

export interface WaveBeat {
  pattern: FormationPattern;
  units: FormationUnit[];
  breatherAfter: number; // 2.0 - 3.0s calm breathing pause after formation spawns
}

export interface WaveDefinition {
  wave: number;
  duration: number;
  hpMultiplier: number;
  speedMultiplier: number;
  caps: WaveLiveCaps;
  beats: WaveBeat[];
  subtitle: string;
}

export interface PendingBurrow {
  id: number;
  archetype: EnemyArchetypeId;
  x: number;
  y: number;
  elapsed: number;
  duration: number;
  hpMultiplier: number;
  speedMultiplier: number;
  seed: number;
  dustTimer: number;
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
  dashCooldownRatio: number;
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

export function toRoman(num: number): string {
  const map: [number, string][] = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, Math.floor(num));
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}
