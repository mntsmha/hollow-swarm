export interface Vec2 {
  x: number;
  y: number;
}

export type Language = 'ar' | 'en';
export type JoystickMode = 'free' | 'fixed';
export type TouchButtonSize = 'normal' | 'large';

export type HeroId = 'classic' | 'armored' | 'swift';
export type StarterWeaponId = 'spine_shooter' | 'bone_scythe' | 'ember_launcher';

export type MetaUpgradeId =
  | 'meta_max_hp'
  | 'meta_damage'
  | 'meta_move_speed'
  | 'meta_start_shards'
  | 'meta_dash_cd'
  | 'meta_revive';

export interface GameSettings {
  lang: Language;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  joystickMode: JoystickMode;
  touchSize: TouchButtonSize;
  screenShake: boolean;
  vibration: boolean;
  damageNumbers: boolean;
  showFps: boolean;
}

export interface MetaProgressionState {
  goldenSpores: number;
  upgrades: Record<MetaUpgradeId, number>;
  unlockedHeroes: HeroId[];
  selectedHero: HeroId;
  selectedWeapon: StarterWeaponId;
}

export interface PlayerLoadout {
  heroId: HeroId;
  starterWeapon: StarterWeaponId;
}

export type GameState =
  | 'MENU'
  | 'PLAYING'
  | 'WAVE_CLEAR'
  | 'UPGRADE'
  | 'PAUSED'
  | 'GAMEOVER';

export interface ArenaBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  scale: number;
}

export type ArenaLayout = 'open' | 'pillars' | 'cross' | 'pits';
export type BiomeId = 'fungal' | 'ember' | 'venom';

export interface ArenaPillar {
  x: number;
  y: number;
  radius: number;
  kind: 'pillar' | 'corner';
}

export interface ArenaHazardPit {
  x: number;
  y: number;
  rx: number;
  ry: number;
  kind: 'lava' | 'venom';
}

export type EliteKind = 'shielded' | 'splitter' | 'sniper';

export type EnemyArchetypeId =
  | 'swarmer'
  | 'charger'
  | 'spitter'
  | 'burrower'
  | 'flyer'
  | 'drone'
  | 'boss_brood_queen';

export type EnemyBehaviorState =
  | 'chase'
  | 'windup'
  | 'charge'
  | 'recover'
  | 'aim'
  | 'retreat'
  | 'burrow_dive'
  | 'burrowed'
  | 'burrow_warn'
  | 'prime'
  | 'boss_charge_windup'
  | 'boss_charge'
  | 'boss_volley_windup'
  | 'boss_slam_windup'
  | 'boss_entrance'
  | 'boss_phase_transition'
  | 'boss_tunnel_dive'
  | 'boss_tunnel'
  | 'boss_tunnel_warn'
  | 'boss_drone_windup';

export type WeaponKind = 'melee' | 'ranged';

export type MeleeStyle = 'thrust' | 'sweep' | 'slash';

export type ProjectileStyle =
  | 'ember'
  | 'spine'
  | 'venom'
  | 'enemy_acid'
  | 'enemy_ember'
  | 'enemy_pebble';

export type WeaponId =
  | 'mushroom_spear'
  | 'bone_scythe'
  | 'fast_claw'
  | 'ember_launcher'
  | 'spine_shooter'
  | 'venom_wand';

export type UpgradeId =
  | 'attack_speed'
  | 'max_hp'
  | 'melee_power'
  | 'ranged_power'
  | 'swift_legs'
  | 'shard_magnet'
  | 'piercing_shots'
  | 'all_damage'
  | 'heal_potion'
  | 'reach_boost';

export type FormationPattern =
  | 'skitter_arc'
  | 'flank_pincer'
  | 'goliath_vanguard'
  | 'spitter_perimeter'
  | 'encircle_ring'
  | 'escort_screen';

export interface StatLine {
  text: string;
  kind: 'pos' | 'neg' | 'neutral';
}

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  kind: WeaponKind;
  meleeStyle?: MeleeStyle;
  projectileStyle?: ProjectileStyle;
  baseDamage: number;
  baseCooldown: number; // seconds per attack
  range: number;
  knockback: number;
  baseCost: number;
  accentColor: string;
  // Melee-only geometry
  meleeHitWidth?: number;
  meleeArcSpan?: number;
  // Ranged-only projectile properties
  projectileSpeed?: number;
  projectileRadius?: number;
  projectileLifetime?: number;
  splashRadius?: number;
  colorCore?: string;
  colorGlow?: string;
}

export type WeaponAnimPhase = 'idle' | 'windup' | 'active' | 'recover';

export interface WeaponInstance {
  uid: number;
  weaponId: WeaponId;
  tier: number; // 1..4
  cooldown: number;
  aimAngle: number;
  hasTarget: boolean;
  animPhase: WeaponAnimPhase;
  animElapsed: number;
  animDuration: number;
  attackAngle: number;
  attackReach: number;
  sweepDir: 1 | -1;
  recoil: number; // 0..1 kickback for ranged weapons
  hitEnemyIds: Set<number>;
  slotX: number;
  slotY: number;
  slotAngle: number;
}

export interface EnemyDefinition {
  id: EnemyArchetypeId;
  name: string;
  maxHp: number;
  speed: number;
  radius: number;
  contactDamage: number;
  xpValue: number;
  shardValue: number;
  xpTier: 'small' | 'medium' | 'large';
  knockbackResist: number;
  isFlying?: boolean;
  isBoss?: boolean;
  bodyColor: string;
  highlightColor: string;
  shadeColor: string;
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
  // Burrower-specific params
  burrowSurfaceDuration?: number;
  burrowDiveDuration?: number;
  burrowSpeedMult?: number;
  burrowMaxDuration?: number;
  burrowWarnDuration?: number;
  burrowEmergeRange?: number;
  burrowEmergeDamage?: number;
  burrowPebbleSpeed?: number;
  burrowPebbleDamage?: number;
  // Ember Flyer-specific params
  emberWindup?: number;
  emberCooldown?: number;
  emberProjectileSpeed?: number;
  emberProjectileDamage?: number;
  // Kamikaze Drone-specific params
  droneAccelRate?: number;
  droneMaxSpeedMult?: number;
  droneTriggerRange?: number;
  dronePrimeDuration?: number;
  droneBlastRadius?: number;
  droneBlastPlayerDamage?: number;
  droneBlastEnemyDamage?: number;
}

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  maxStacks: number;
  cost: number;
  accentColor: string;
  stats: readonly StatLine[];
}

export interface ShopWeaponOffer {
  offerId: string;
  kind: 'weapon';
  weaponId: WeaponId;
  tier: number;
  cost: number;
  purchased: boolean;
}

export interface ShopUpgradeOffer {
  offerId: string;
  kind: 'upgrade';
  upgradeId: UpgradeId;
  cost: number;
  purchased: boolean;
}

export type ShopOffer = ShopWeaponOffer | ShopUpgradeOffer;

export interface WaveLiveCaps {
  maxTotal: number;
  maxChargers: number;
  maxSpitters: number;
  maxBurrowers: number;
  maxFlyers: number;
  maxDrones: number;
}

export interface MeteorHazardConfig {
  intervalMin: number;
  intervalMax: number;
  countMin: number;
  countMax: number;
  fireChance: number;
  radius: number;
  rockDamage: number;
  fireDamage: number;
  telegraphDuration: number;
}

export interface TrackingBeamHazardConfig {
  initialDelay: number;
  cooldown: number;
  telegraphDuration: number;
  activeDuration: number;
  beamRadius: number;
  trackSpeed: number;
  tickDamage: number;
  tickInterval: number;
}

export interface WaveHazardConfig {
  meteors?: MeteorHazardConfig;
  trackingBeam?: TrackingBeamHazardConfig;
}

export interface FormationUnit {
  archetype: EnemyArchetypeId;
  count: number;
}

export interface WaveBeat {
  pattern: FormationPattern;
  units: FormationUnit[];
  breatherAfter: number;
}

export interface WaveDefinition {
  wave: number;
  duration: number;
  arenaScale: number;
  hpMultiplier: number;
  speedMultiplier: number;
  isBossWave?: boolean;
  caps: WaveLiveCaps;
  hazards?: WaveHazardConfig;
  beats: WaveBeat[];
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
}

export interface BossLootChest {
  id: number;
  x: number;
  y: number;
  shards: number;
  goldenSpores: number;
  healFraction: number;
  age: number;
  opened: boolean;
}

export interface SporeTrailCloud {
  id: number;
  ownerPlayerId: 1 | 2;
  x: number;
  y: number;
  radius: number;
  damage: number;
  lifetime: number;
  maxLifetime: number;
  tickTimer: number;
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
  mode: JoystickMode;
  fixedAnchorX: number;
  fixedAnchorY: number;
}

export type PowerUpKind = 'stealth' | 'clone' | 'shield' | 'mega_bomb';

export type PlayerVariant = 'host' | 'guest';

export type CoopRole = 'solo' | 'host' | 'guest';

export interface MapPowerUp {
  id: number;
  kind: PowerUpKind;
  x: number;
  y: number;
  lifetime: number;
  maxLifetime: number;
  bobOffset: number;
}

export interface ActivePowerUpBadge {
  kind: Exclude<PowerUpKind, 'mega_bomb'>;
  ratio: number; // 0..1 remaining time
  charges?: number; // shield hits left
}

export interface TeammateHudSnapshot {
  hp: number;
  maxHp: number;
  downed: boolean;
  reviveProgress: number;
  variant: PlayerVariant;
  heroId: HeroId;
}

export interface BossHudSnapshot {
  hp: number;
  maxHp: number;
  tier: number;
  phase?: number;
  armorBroken?: boolean;
  enraged?: boolean;
}

export interface RunStats {
  wave: number;
  kills: number;
  shards: number;
  timeSurvived: number;
  level: number;
  damageDealt: number;
  dashesUsed: number;
  weapons: { weaponId: WeaponId; tier: number }[];
  isCoop?: boolean;
  heroId: HeroId;
  bossesDefeated: number;
  goldenSporesEarned: number;
  totalGoldenSpores: number;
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
  isBossWave: boolean;
  boss: BossHudSnapshot | null;
  kills: number;
  shards: number;
  dashCooldownRatio: number;
  isDashing: boolean;
  downed?: boolean;
  revivesLeft: number;
  activePowerUps: ActivePowerUpBadge[];
  teammate: TeammateHudSnapshot | null;
  fps: number;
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

export function wrapAngleDiff(target: number, current: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Computes squared distance from point P(px, py) to line segment A(ax, ay) -> B(bx, by),
 * along with the closest parametric t in [0, 1].
 */
export function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { distSq: number; t: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq <= 0.000001) {
    const dx = px - ax;
    const dy = py - ay;
    return { distSq: dx * dx + dy * dy, t: 0 };
  }
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / abLenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  return { distSq: dx * dx + dy * dy, t };
}

export function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}
