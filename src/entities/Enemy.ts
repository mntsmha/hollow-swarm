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
  | { type: 'charge_dust'; x: number; y: number; dirX: number; dirY: number; heavy: boolean }
  | {
      type: 'spit_fire';
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      speed: number;
      damage: number;
    };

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

  // Soft boids swarm-separation steering force accumulated each frame by CollisionSystem
  public sepVx = 0;
  public sepVy = 0;

  public hp: number;
  public maxHp: number;
  public radius: number;
  public speed: number;
  public alive = true;

  public facingAngle = 0;
  public hitFlashTimer = 0;
  public squashTimer = 0;
  public animPhase: number;
  public strideDistance = 0;
  public moveSpeedRatio = 0;
  public readonly weaveSeed: number;

  // Behavior state machine
  public state: EnemyBehaviorState = 'chase';
  public stateTimer = 0;
  public actionCooldown: number;

  // Charger telegraph & braking animation state
  public telegraphDirX = 1;
  public telegraphDirY = 0;
  public telegraphLength = 290;
  public telegraphProgress = 0;
  public chargeTrailTimer = 0;
  public chargeBackstep = 0;
  public chargeBrakeTimer = 0;
  public chargeDustTimer = 0;

  // Spitter venom sac inflation & firing recoil state
  public spitChargeRatio = 0;
  public spitSacInflate = 0;
  public spitRecoilTimer = 0;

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
        ? 1.0 + Math.random() * 0.9
        : archetype === 'spitter'
          ? 0.8 + Math.random() * 0.85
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
    if (this.chargeBrakeTimer > 0) {
      this.chargeBrakeTimer = Math.max(0, this.chargeBrakeTimer - dt);
    }
    if (this.spitRecoilTimer > 0) {
      this.spitRecoilTimer = Math.max(0, this.spitRecoilTimer - dt);
    }

    let event: EnemyActionEvent | null = null;

    if (this.archetype === 'swarmer') {
      this.updateSwarmer(dt, playerX, playerY);
    } else if (this.archetype === 'charger') {
      event = this.updateCharger(dt, playerX, playerY);
    } else if (this.archetype === 'spitter') {
      event = this.updateSpitter(dt, playerX, playerY, playerVx, playerVy);
    }

    // Apply soft Boids separation except during Charger's committed windup/charge
    const sepWeight =
      this.archetype === 'charger' && (this.state === 'windup' || this.state === 'charge')
        ? 0.08
        : 1.0;

    const totalVx = this.vx + this.sepVx * sepWeight + this.kbX;
    const totalVy = this.vy + this.sepVy * sepWeight + this.kbY;

    const prevX = this.x;
    const prevY = this.y;
    this.x += totalVx * dt;
    this.y += totalVy * dt;

    // Smoothly decay separation impulse & knockback
    const sepDecay = Math.exp(-10 * dt);
    this.sepVx *= sepDecay;
    this.sepVy *= sepDecay;

    const kbDecay = Math.exp(-11 * dt);
    this.kbX *= kbDecay;
    this.kbY *= kbDecay;
    if (Math.abs(this.kbX) < 1) this.kbX = 0;
    if (Math.abs(this.kbY) < 1) this.kbY = 0;

    // Keep inside rocky cavern arena bounds
    const pad = ARENA_CONFIG.wallPadding + this.radius;
    const unclampedX = this.x;
    const unclampedY = this.y;
    this.x = clamp(this.x, pad, ARENA_CONFIG.width - pad);
    this.y = clamp(this.y, pad, ARENA_CONFIG.height - pad);

    if (
      this.archetype === 'charger' &&
      this.state === 'charge' &&
      (unclampedX !== this.x || unclampedY !== this.y)
    ) {
      this.state = 'recover';
      this.stateTimer = (this.def.chargeRecover ?? 0.72) * 1.1;
      this.chargeBrakeTimer = 0.36;
      this.chargeDustTimer = 0;
      this.vx = 0;
      this.vy = 0;
    }

    // Advance procedural leg gait directly proportional to real ground speed
    const stepped = Math.hypot(this.x - prevX, this.y - prevY);
    this.strideDistance += stepped;
    const actualSpeed = dt > 0.0001 ? stepped / dt : 0;
    const targetSpeedRatio = clamp(actualSpeed / Math.max(1, this.speed), 0, 1.8);
    this.moveSpeedRatio += (targetSpeedRatio - this.moveSpeedRatio) * (1 - Math.exp(-12 * dt));

    const gaitScale =
      this.archetype === 'charger'
        ? this.state === 'windup'
          ? 0.22
          : 0.16
        : this.archetype === 'spitter'
          ? 0.24
          : 0.36;
    const windupScuttle =
      this.archetype === 'charger' && this.state === 'windup'
        ? dt * (8 + this.telegraphProgress * 12)
        : 0;
    this.animPhase += stepped * gaitScale + windupScuttle + dt * 1.6;

    return event;
  }

  private updateSwarmer(dt: number, playerX: number, playerY: number): void {
    const dir = normalize(playerX - this.x, playerY - this.y);
    const perpX = -dir.y;
    const perpY = dir.x;
    const weave = Math.sin(this.animPhase * 0.65 + this.weaveSeed) * 0.34;
    const steer = normalize(dir.x + perpX * weave, dir.y + perpY * weave);

    const smooth = 1 - Math.exp(-9.5 * dt);
    this.vx += (steer.x * this.speed - this.vx) * smooth;
    this.vy += (steer.y * this.speed - this.vy) * smooth;

    const faceVx = this.vx + this.sepVx * 0.45;
    const faceVy = this.vy + this.sepVy * 0.45;
    if (Math.hypot(faceVx, faceVy) > 12) {
      this.facingAngle = Math.atan2(faceVy, faceVx);
    }
  }

  private updateCharger(dt: number, playerX: number, playerY: number): EnemyActionEvent | null {
    const distance = dist(this.x, this.y, playerX, playerY);
    const triggerRange = this.def.chargeTriggerRange ?? 325;
    const windupTime = this.def.chargeWindup ?? 0.74;
    const chargeDuration = this.def.chargeDuration ?? 0.52;
    const chargeSpeed = this.def.chargeSpeed ?? 540;
    const recoverTime = this.def.chargeRecover ?? 0.72;

    if (this.state === 'chase') {
      this.telegraphProgress = 0;
      this.chargeBackstep += (0 - this.chargeBackstep) * (1 - Math.exp(-10 * dt));
      const dir = normalize(playerX - this.x, playerY - this.y);
      const smooth = 1 - Math.exp(-5.5 * dt);
      this.vx += (dir.x * this.speed - this.vx) * smooth;
      this.vy += (dir.y * this.speed - this.vy) * smooth;
      this.facingAngle = Math.atan2(dir.y, dir.x);

      if (distance <= triggerRange && distance > 60 && this.actionCooldown <= 0) {
        this.state = 'windup';
        this.stateTimer = windupTime;
        this.telegraphDirX = dir.x;
        this.telegraphDirY = dir.y;
        this.telegraphLength = chargeSpeed * chargeDuration;
        this.telegraphProgress = 0;
        this.chargeBackstep = 0;
        this.chargeDustTimer = 0.08;
        this.facingAngle = Math.atan2(dir.y, dir.x);
        this.vx *= 0.14;
        this.vy *= 0.14;
        return { type: 'charge_telegraph', x: this.x, y: this.y };
      }
      return null;
    }

    if (this.state === 'windup') {
      this.stateTimer -= dt;
      this.telegraphProgress = clamp(1 - this.stateTimer / windupTime, 0, 1);

      // Clear physical backstep coil before launching the charge
      if (this.telegraphProgress < 0.55) {
        const backSpeed = 48 * (1 - this.telegraphProgress / 0.55);
        this.vx = -this.telegraphDirX * backSpeed;
        this.vy = -this.telegraphDirY * backSpeed;
      } else {
        this.vx *= Math.exp(-16 * dt);
        this.vy *= Math.exp(-16 * dt);
      }
      this.chargeBackstep = Math.sin(this.telegraphProgress * Math.PI * 0.85);

      if (this.telegraphProgress < 0.34) {
        const dir = normalize(playerX - this.x, playerY - this.y);
        this.telegraphDirX = dir.x;
        this.telegraphDirY = dir.y;
        this.facingAngle = Math.atan2(dir.y, dir.x);
      }

      this.chargeDustTimer -= dt;
      let dustEvent: EnemyActionEvent | null = null;
      if (this.chargeDustTimer <= 0) {
        this.chargeDustTimer = 0.15;
        dustEvent = {
          type: 'charge_dust',
          x: this.x - this.telegraphDirX * this.radius * 0.4,
          y: this.y - this.telegraphDirY * this.radius * 0.4,
          dirX: -this.telegraphDirX,
          dirY: -this.telegraphDirY,
          heavy: false,
        };
      }

      if (this.stateTimer <= 0) {
        this.state = 'charge';
        this.stateTimer = chargeDuration;
        this.telegraphProgress = 0;
        this.chargeBackstep = 0;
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
      return dustEvent;
    }

    if (this.state === 'charge') {
      this.stateTimer -= dt;
      this.vx = this.telegraphDirX * chargeSpeed;
      this.vy = this.telegraphDirY * chargeSpeed;
      if (this.stateTimer <= 0) {
        this.state = 'recover';
        this.stateTimer = recoverTime;
        this.chargeBrakeTimer = 0.36;
        this.chargeDustTimer = 0;
        this.actionCooldown = this.def.chargeCooldown ?? 3.3;
        return {
          type: 'charge_dust',
          x: this.x + this.telegraphDirX * this.radius * 0.85,
          y: this.y + this.telegraphDirY * this.radius * 0.85,
          dirX: this.telegraphDirX,
          dirY: this.telegraphDirY,
          heavy: true,
        };
      }
      return null;
    }

    // Braking recovery skid with stone dust puffs
    this.stateTimer -= dt;
    const brake = Math.exp(-8.5 * dt);
    this.vx *= brake;
    this.vy *= brake;

    let brakeDust: EnemyActionEvent | null = null;
    if (this.chargeBrakeTimer > 0.08 && Math.hypot(this.vx, this.vy) > 55) {
      this.chargeDustTimer -= dt;
      if (this.chargeDustTimer <= 0) {
        this.chargeDustTimer = 0.08;
        brakeDust = {
          type: 'charge_dust',
          x: this.x + this.telegraphDirX * this.radius * 0.7,
          y: this.y + this.telegraphDirY * this.radius * 0.7,
          dirX: this.telegraphDirX,
          dirY: this.telegraphDirY,
          heavy: false,
        };
      }
    }

    if (this.stateTimer <= 0) {
      this.state = 'chase';
    }
    return brakeDust;
  }

  private updateSpitter(
    dt: number,
    playerX: number,
    playerY: number,
    playerVx: number,
    playerVy: number
  ): EnemyActionEvent | null {
    const distance = dist(this.x, this.y, playerX, playerY);
    const preferred = this.def.preferredRange ?? 290;
    const retreat = this.def.retreatRange ?? 155;
    const windup = this.def.spitWindup ?? 0.62;
    const dir = normalize(playerX - this.x, playerY - this.y);

    this.facingAngle = Math.atan2(dir.y, dir.x);

    if (this.state === 'aim') {
      this.stateTimer -= dt;
      this.vx *= Math.exp(-10 * dt);
      this.vy *= Math.exp(-10 * dt);
      this.spitChargeRatio = clamp(1 - this.stateTimer / windup, 0, 1);
      // Venom sac visibly inflates and throbs as pressure builds
      const throb = Math.sin(this.spitChargeRatio * Math.PI * 5) * 0.1 * this.spitChargeRatio;
      const targetInflate = Math.pow(this.spitChargeRatio, 0.75) + throb;
      this.spitSacInflate += (targetInflate - this.spitSacInflate) * (1 - Math.exp(-18 * dt));

      if (this.stateTimer <= 0) {
        this.state = 'chase';
        this.spitChargeRatio = 0;
        this.actionCooldown = this.def.spitCooldown ?? 2.55;

        const projSpeed = this.def.spitProjectileSpeed ?? 300;
        const leadTime = clamp(distance / projSpeed, 0, 0.4) * 0.42;
        const aimDir = normalize(
          playerX + playerVx * leadTime - this.x,
          playerY + playerVy * leadTime - this.y
        );

        // Crisp physical backward recoil + sudden sac deflation at launch moment
        this.kbX -= aimDir.x * 130;
        this.kbY -= aimDir.y * 130;
        this.spitRecoilTimer = 0.22;
        this.spitSacInflate = -0.38;

        return {
          type: 'spit_fire',
          x: this.x + aimDir.x * (this.radius + 4),
          y: this.y + aimDir.y * (this.radius + 4),
          dirX: aimDir.x,
          dirY: aimDir.y,
          speed: projSpeed,
          damage: this.def.spitProjectileDamage ?? 13,
        };
      }
      return null;
    }

    this.spitChargeRatio = 0;
    this.spitSacInflate += (0 - this.spitSacInflate) * (1 - Math.exp(-9 * dt));

    if (distance < retreat) {
      this.state = 'retreat';
      const strafeSign = this.weaveSeed > Math.PI ? 1 : -1;
      const moveDir = normalize(
        -dir.x + -dir.y * 0.45 * strafeSign,
        -dir.y + dir.x * 0.45 * strafeSign
      );
      const smooth = 1 - Math.exp(-7 * dt);
      this.vx += (moveDir.x * this.speed * 0.92 - this.vx) * smooth;
      this.vy += (moveDir.y * this.speed * 0.92 - this.vy) * smooth;
    } else if (distance > preferred + 35) {
      this.state = 'chase';
      const smooth = 1 - Math.exp(-7 * dt);
      this.vx += (dir.x * this.speed - this.vx) * smooth;
      this.vy += (dir.y * this.speed - this.vy) * smooth;
    } else {
      const strafeSign = this.weaveSeed > Math.PI ? 1 : -1;
      const strafeX = -dir.y * strafeSign;
      const strafeY = dir.x * strafeSign;
      const smooth = 1 - Math.exp(-6 * dt);
      this.vx += (strafeX * this.speed * 0.55 - this.vx) * smooth;
      this.vy += (strafeY * this.speed * 0.55 - this.vy) * smooth;
    }

    if (distance <= preferred + 100 && this.actionCooldown <= 0) {
      this.state = 'aim';
      this.stateTimer = windup;
      this.spitChargeRatio = 0;
    }

    return null;
  }
}
