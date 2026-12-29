import {
  EnemyArchetypeId,
  EnemyBehaviorState,
  EnemyDefinition,
  clamp,
  dist,
  normalize,
} from '../core/types';
import { ARENA_CONFIG, GAME_FEEL_CONFIG } from '../data/config';
import { ENEMIES } from '../data/enemies';

export type EnemyActionEvent =
  | { type: 'charge_telegraph'; x: number; y: number }
  | { type: 'charge_launch'; x: number; y: number; dirX: number; dirY: number }
  | { type: 'spit_fire'; x: number; y: number; dirX: number; dirY: number; speed: number; damage: number };

let nextEnemyId = 1;

export class Enemy {
  public readonly id: number;
  public readonly archetype: EnemyArchetypeId;
  public readonly def: EnemyDefinition;

  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public kbX = 0;
  public kbY = 0;

  public hp: number;
  public maxHp: number;
  public radius: number;
  public speed: number;
  public alive = true;

  public facingAngle = 0;
  public hitFlashTimer = 0;
  public squashTimer = 0;
  public animPhase: number;
  public readonly weaveSeed: number;

  // Behavior state machine
  public state: EnemyBehaviorState = 'chase';
  public stateTimer = 0;
  public actionCooldown: number;

  // Charger telegraph state
  public telegraphDirX = 1;
  public telegraphDirY = 0;
  public telegraphLength = 290;
  public telegraphProgress = 0; // 0..1 during windup
  public chargeTrailTimer = 0;

  // Spitter telegraph state
  public spitChargeRatio = 0; // 0..1 during aim

  constructor(
    archetype: EnemyArchetypeId,
    x: number,
    y: number,
    hpMultiplier = 1,
    speedMultiplier = 1
  ) {
    this.id = nextEnemyId++;
    this.archetype = archetype;
    this.def = ENEMIES[archetype];

    this.x = x;
    this.y = y;
    this.maxHp = Math.round(this.def.maxHp * hpMultiplier);
    this.hp = this.maxHp;
    this.radius = this.def.radius;
    this.speed = this.def.speed * speedMultiplier;

    this.animPhase = Math.random() * Math.PI * 2;
    this.weaveSeed = Math.random() * Math.PI * 2;
    this.actionCooldown =
      archetype === 'charger'
        ? 0.9 + Math.random() * 1.1
        : archetype === 'spitter'
          ? 0.7 + Math.random() * 0.9
          : 0;
  }

  public takeDamage(amount: number, knockDirX = 0, knockDirY = 0, knockForce = 120): boolean {
    if (!this.alive) return false;
    this.hp -= amount;
    this.hitFlashTimer = GAME_FEEL_CONFIG.hitFlashDuration;
    this.squashTimer = 0.11;

    const resist = this.state === 'charge' ? 0.92 : this.def.knockbackResist;
    const impulse = knockForce * (1 - resist);
    this.kbX += knockDirX * impulse;
    this.kbY += knockDirY * impulse;

    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      return true;
    }
    return false;
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    playerVx: number,
    playerVy: number
  ): EnemyActionEvent | null {
    if (!this.alive) return null;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }
    if (this.squashTimer > 0) {
      this.squashTimer = Math.max(0, this.squashTimer - dt);
    }
    if (this.actionCooldown > 0) {
      this.actionCooldown = Math.max(0, this.actionCooldown - dt);
    }

    let event: EnemyActionEvent | null = null;

    if (this.archetype === 'swarmer') {
      this.updateSwarmer(dt, playerX, playerY);
    } else if (this.archetype === 'charger') {
      event = this.updateCharger(dt, playerX, playerY);
    } else if (this.archetype === 'spitter') {
      event = this.updateSpitter(dt, playerX, playerY, playerVx, playerVy);
    }

    // Apply movement + knockback decay
    this.x += (this.vx + this.kbX) * dt;
    this.y += (this.vy + this.kbY) * dt;

    const kbDecay = Math.exp(-11 * dt);
    this.kbX *= kbDecay;
    this.kbY *= kbDecay;
    if (Math.abs(this.kbX) < 1) this.kbX = 0;
    if (Math.abs(this.kbY) < 1) this.kbY = 0;

    // Keep inside arena bounds
    const pad = ARENA_CONFIG.wallPadding + this.radius;
    const prevX = this.x;
    const prevY = this.y;
    this.x = clamp(this.x, pad, ARENA_CONFIG.width - pad);
    this.y = clamp(this.y, pad, ARENA_CONFIG.height - pad);

    // If charger slams into arena wall during charge, transition to brief recovery
    if (this.archetype === 'charger' && this.state === 'charge' && (prevX !== this.x || prevY !== this.y)) {
      this.state = 'recover';
      this.stateTimer = (this.def.chargeRecover ?? 0.65) * 1.1;
      this.vx = 0;
      this.vy = 0;
    }

    const moveMag = Math.hypot(this.vx, this.vy);
    const legRate = this.state === 'charge' ? 24 : Math.max(3, moveMag / 16);
    this.animPhase += dt * legRate;

    return event;
  }

  private updateSwarmer(dt: number, playerX: number, playerY: number): void {
    const dir = normalize(playerX - this.x, playerY - this.y);
    // Subtle insectoid sinusoidal darting so packs feel organic
    const perpX = -dir.y;
    const perpY = dir.x;
    const weave = Math.sin(this.animPhase * 0.55 + this.weaveSeed) * 0.34;
    const steer = normalize(dir.x + perpX * weave, dir.y + perpY * weave);

    const smooth = 1 - Math.exp(-9 * dt);
    this.vx += (steer.x * this.speed - this.vx) * smooth;
    this.vy += (steer.y * this.speed - this.vy) * smooth;
    this.facingAngle = Math.atan2(this.vy, this.vx);
  }

  private updateCharger(dt: number, playerX: number, playerY: number): EnemyActionEvent | null {
    const distance = dist(this.x, this.y, playerX, playerY);
    const triggerRange = this.def.chargeTriggerRange ?? 315;
    const windupTime = this.def.chargeWindup ?? 0.68;
    const chargeDuration = this.def.chargeDuration ?? 0.5;
    const chargeSpeed = this.def.chargeSpeed ?? 550;
    const recoverTime = this.def.chargeRecover ?? 0.65;

    if (this.state === 'chase') {
      this.telegraphProgress = 0;
      const dir = normalize(playerX - this.x, playerY - this.y);
      const smooth = 1 - Math.exp(-6 * dt);
      this.vx += (dir.x * this.speed - this.vx) * smooth;
      this.vy += (dir.y * this.speed - this.vy) * smooth;
      this.facingAngle = Math.atan2(dir.y, dir.x);

      if (distance <= triggerRange && distance > 55 && this.actionCooldown <= 0) {
        this.state = 'windup';
        this.stateTimer = windupTime;
        this.telegraphDirX = dir.x;
        this.telegraphDirY = dir.y;
        this.telegraphLength = chargeSpeed * chargeDuration;
        this.telegraphProgress = 0;
        this.facingAngle = Math.atan2(dir.y, dir.x);
        this.vx *= 0.2;
        this.vy *= 0.2;
        return { type: 'charge_telegraph', x: this.x, y: this.y };
      }
      return null;
    }

    if (this.state === 'windup') {
      this.stateTimer -= dt;
      this.vx *= Math.exp(-12 * dt);
      this.vy *= Math.exp(-12 * dt);
      this.telegraphProgress = clamp(1 - this.stateTimer / windupTime, 0, 1);

      // Gently track player during first 35% of windup, then lock line firmly so player can dodge fairly!
      if (this.telegraphProgress < 0.35) {
        const dir = normalize(playerX - this.x, playerY - this.y);
        this.telegraphDirX = dir.x;
        this.telegraphDirY = dir.y;
        this.facingAngle = Math.atan2(dir.y, dir.x);
      }

      if (this.stateTimer <= 0) {
        this.state = 'charge';
        this.stateTimer = chargeDuration;
        this.telegraphProgress = 0;
        this.vx = this.telegraphDirX * chargeSpeed;
        this.vy = this.telegraphDirY * chargeSpeed;
        this.chargeTrailTimer = 0;
        return {
          type: 'charge_launch',
          x: this.x,
          y: this.y,
          dirX: this.telegraphDirX,
          dirY: this.telegraphDirY,
        };
      }
      return null;
    }

    if (this.state === 'charge') {
      this.stateTimer -= dt;
      this.vx = this.telegraphDirX * chargeSpeed;
      this.vy = this.telegraphDirY * chargeSpeed;
      if (this.stateTimer <= 0) {
        this.state = 'recover';
        this.stateTimer = recoverTime;
        this.actionCooldown = this.def.chargeCooldown ?? 3.0;
      }
      return null;
    }

    // Recover state: decelerates and briefly pauses
    this.stateTimer -= dt;
    const brake = Math.exp(-8 * dt);
    this.vx *= brake;
    this.vy *= brake;
    if (this.stateTimer <= 0) {
      this.state = 'chase';
    }
    return null;
  }

  private updateSpitter(
    dt: number,
    playerX: number,
    playerY: number,
    playerVx: number,
    playerVy: number
  ): EnemyActionEvent | null {
    const distance = dist(this.x, this.y, playerX, playerY);
    const preferred = this.def.preferredRange ?? 275;
    const retreat = this.def.retreatRange ?? 145;
    const windup = this.def.spitWindup ?? 0.56;
    const dir = normalize(playerX - this.x, playerY - this.y);

    this.facingAngle = Math.atan2(dir.y, dir.x);

    if (this.state === 'aim') {
      this.stateTimer -= dt;
      this.vx *= Math.exp(-10 * dt);
      this.vy *= Math.exp(-10 * dt);
      this.spitChargeRatio = clamp(1 - this.stateTimer / windup, 0, 1);

      if (this.stateTimer <= 0) {
        this.state = 'chase';
        this.spitChargeRatio = 0;
        this.actionCooldown = this.def.spitCooldown ?? 2.35;

        // Subtle lead prediction so moving feels dynamic without being unfair
        const projSpeed = this.def.spitProjectileSpeed ?? 315;
        const leadTime = clamp(distance / projSpeed, 0, 0.42) * 0.45;
        const aimDir = normalize(
          playerX + playerVx * leadTime - this.x,
          playerY + playerVy * leadTime - this.y
        );

        return {
          type: 'spit_fire',
          x: this.x + aimDir.x * (this.radius + 4),
          y: this.y + aimDir.y * (this.radius + 4),
          dirX: aimDir.x,
          dirY: aimDir.y,
          speed: projSpeed,
          damage: this.def.spitProjectileDamage ?? 14,
        };
      }
      return null;
    }

    this.spitChargeRatio = 0;

    if (distance < retreat) {
      // Back away while weaving sideways
      this.state = 'retreat';
      const strafeSign = this.weaveSeed > Math.PI ? 1 : -1;
      const moveDir = normalize(-dir.x + -dir.y * 0.45 * strafeSign, -dir.y + dir.x * 0.45 * strafeSign);
      const smooth = 1 - Math.exp(-7 * dt);
      this.vx += (moveDir.x * this.speed * 0.92 - this.vx) * smooth;
      this.vy += (moveDir.y * this.speed * 0.92 - this.vy) * smooth;
    } else if (distance > preferred + 35) {
      this.state = 'chase';
      const smooth = 1 - Math.exp(-7 * dt);
      this.vx += (dir.x * this.speed - this.vx) * smooth;
      this.vy += (dir.y * this.speed - this.vy) * smooth;
    } else {
      // Orbit gently at ideal spit range
      const strafeSign = this.weaveSeed > Math.PI ? 1 : -1;
      const strafeX = -dir.y * strafeSign;
      const strafeY = dir.x * strafeSign;
      const smooth = 1 - Math.exp(-6 * dt);
      this.vx += (strafeX * this.speed * 0.55 - this.vx) * smooth;
      this.vy += (strafeY * this.speed * 0.55 - this.vy) * smooth;
    }

    if (distance <= preferred + 95 && this.actionCooldown <= 0) {
      this.state = 'aim';
      this.stateTimer = windup;
      this.spitChargeRatio = 0;
    }

    return null;
  }
}
