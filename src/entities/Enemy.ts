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

  public sepVx = 0;
  public sepVy = 0;

  public hp: number;
  public maxHp: number;
  public radius: number;
  public speed: number;
  public alive = true;

  public facingAngle = 0;
  public facingSign: 1 | -1 = 1;
  public hitFlashTimer = 0;
  public squashTimer = 0;
  public spawnPopTimer = 0.16;
  public animPhase: number;
  public moveSpeedRatio = 0;
  public readonly weaveSeed: number;

  public state: EnemyBehaviorState = 'chase';
  public stateTimer = 0;
  public actionCooldown: number;

  // Charger telegraph state
  public telegraphDirX = 1;
  public telegraphDirY = 0;
  public telegraphLength = 270;
  public telegraphProgress = 0;
  public chargeTrailTimer = 0;
  public chargeBackstep = 0;
  public chargeBrakeTimer = 0;
  public chargeDustTimer = 0;
  public stepDustTimer = 0.25;

  // Spitter sac inflation & recoil state
  public spitChargeRatio = 0;
  public spitSacInflate = 0;
  public spitRecoilTimer = 0;

  constructor(
    archetype: EnemyArchetypeId,
    x: number,
    y: number,
    hpMultiplier = 1,
    speedMultiplier = 1,
    targetX?: number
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

    if (targetX !== undefined) {
      const dx = targetX - x;
      if (Math.abs(dx) > 1) {
        this.facingSign = dx >= 0 ? 1 : -1;
        this.facingAngle = dx >= 0 ? 0 : Math.PI;
      }
    }

    this.animPhase = Math.random() * Math.PI * 2;
    this.weaveSeed = Math.random() * Math.PI * 2;
    this.actionCooldown =
      archetype === 'charger'
        ? 1.0 + Math.random() * 0.85
        : archetype === 'spitter'
          ? 0.8 + Math.random() * 0.8
          : 0;
  }

  public takeDamage(amount: number, knockDirX = 0, knockDirY = 0, knockForce = 140): boolean {
    if (!this.alive) return false;
    this.hp -= amount;
    // Exact 75ms 100% solid #FFFFFF white flash
    this.hitFlashTimer = GAME_FEEL_CONFIG.hitFlashDuration;
    this.squashTimer = 0.11;

    const resist = this.state === 'charge' ? 0.88 : this.def.knockbackResist;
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

    if (this.spawnPopTimer > 0) {
      this.spawnPopTimer = Math.max(0, this.spawnPopTimer - dt);
    }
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

    const sepDecay = Math.exp(-10 * dt);
    this.sepVx *= sepDecay;
    this.sepVy *= sepDecay;

    const kbDecay = Math.exp(-10.5 * dt);
    this.kbX *= kbDecay;
    this.kbY *= kbDecay;
    if (Math.abs(this.kbX) < 1) this.kbX = 0;
    if (Math.abs(this.kbY) < 1) this.kbY = 0;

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
      this.stateTimer = (this.def.chargeRecover ?? 0.7) * 1.1;
      this.chargeBrakeTimer = 0.34;
      this.chargeDustTimer = 0;
      this.vx = 0;
      this.vy = 0;
    }

    // Moonwalk Fix: face horizontally toward the player while pursuing/aiming,
    // or strictly along charge direction during Charger windup/charge.
    const dxToPlayer = playerX - this.x;
    if (this.archetype === 'charger' && (this.state === 'windup' || this.state === 'charge')) {
      if (Math.abs(this.telegraphDirX) > 0.04) {
        this.facingSign = this.telegraphDirX >= 0 ? 1 : -1;
      }
    } else if (this.archetype === 'spitter' && this.state === 'retreat') {
      if (Math.abs(this.vx) > 15) {
        this.facingSign = this.vx >= 0 ? 1 : -1;
      } else if (Math.abs(dxToPlayer) > 3) {
        this.facingSign = dxToPlayer >= 0 ? 1 : -1;
      }
    } else {
      if (Math.abs(dxToPlayer) > 3) {
        this.facingSign = dxToPlayer >= 0 ? 1 : -1;
      } else if (Math.abs(this.vx) > 10) {
        this.facingSign = this.vx >= 0 ? 1 : -1;
      }
    }

    // Sync leg gait cleanly to voluntary walking movement (never spinning backwards during knockback!)
    const stepped = Math.hypot(this.x - prevX, this.y - prevY);
    const voluntaryStep = Math.hypot(this.vx, this.vy) * dt;
    const walkStep = Math.min(stepped, voluntaryStep);
    const walkSpeed = dt > 0.0001 ? walkStep / dt : 0;
    const targetSpeedRatio = clamp(walkSpeed / Math.max(1, this.speed), 0, 1.5);
    this.moveSpeedRatio += (targetSpeedRatio - this.moveSpeedRatio) * (1 - Math.exp(-14 * dt));

    const gaitScale = this.archetype === 'charger' ? 0.14 : this.archetype === 'spitter' ? 0.19 : 0.23;
    this.animPhase += walkStep * gaitScale;

    if (!event && walkSpeed > 45) {
      this.stepDustTimer -= dt;
      if (this.stepDustTimer <= 0) {
        this.stepDustTimer = this.archetype === 'charger' ? 0.26 : 0.55;
        const inv = 1 / Math.max(1, walkSpeed);
        event = {
          type: 'charge_dust',
          x: this.x,
          y: this.y + this.radius * 0.55,
          dirX: -(this.x - prevX) * inv,
          dirY: -(this.y - prevY) * inv,
          heavy: this.archetype === 'charger' && this.state === 'charge',
        };
      }
    }

    return event;
  }

  private updateSwarmer(dt: number, playerX: number, playerY: number): void {
    const dir = normalize(playerX - this.x, playerY - this.y);
    const perpX = -dir.y;
    const perpY = dir.x;
    const weave = Math.sin(this.animPhase * 0.6 + this.weaveSeed) * 0.28;
    const steer = normalize(dir.x + perpX * weave, dir.y + perpY * weave);

    const smooth = 1 - Math.exp(-9.5 * dt);
    this.vx += (steer.x * this.speed - this.vx) * smooth;
    this.vy += (steer.y * this.speed - this.vy) * smooth;
    this.facingAngle = Math.atan2(dir.y, dir.x);
  }

  private updateCharger(dt: number, playerX: number, playerY: number): EnemyActionEvent | null {
    const distance = dist(this.x, this.y, playerX, playerY);
    const triggerRange = this.def.chargeTriggerRange ?? 330;
    const windupTime = this.def.chargeWindup ?? 0.72;
    const chargeDuration = this.def.chargeDuration ?? 0.52;
    const chargeSpeed = this.def.chargeSpeed ?? 520;
    const recoverTime = this.def.chargeRecover ?? 0.7;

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

      if (this.telegraphProgress < 0.55) {
        const backSpeed = 46 * (1 - this.telegraphProgress / 0.55);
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
        this.chargeBrakeTimer = 0.34;
        this.chargeDustTimer = 0;
        this.actionCooldown = this.def.chargeCooldown ?? 3.2;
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

    this.stateTimer -= dt;
    const brake = Math.exp(-8.5 * dt);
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
    const preferred = this.def.preferredRange ?? 285;
    const retreat = this.def.retreatRange ?? 150;
    const windup = this.def.spitWindup ?? 0.6;
    const dir = normalize(playerX - this.x, playerY - this.y);

    this.facingAngle = Math.atan2(dir.y, dir.x);

    if (this.state === 'aim') {
      this.stateTimer -= dt;
      this.vx *= Math.exp(-10 * dt);
      this.vy *= Math.exp(-10 * dt);
      this.spitChargeRatio = clamp(1 - this.stateTimer / windup, 0, 1);
      const throb = Math.sin(this.spitChargeRatio * Math.PI * 5) * 0.1 * this.spitChargeRatio;
      const targetInflate = Math.pow(this.spitChargeRatio, 0.75) + throb;
      this.spitSacInflate += (targetInflate - this.spitSacInflate) * (1 - Math.exp(-18 * dt));

      if (this.stateTimer <= 0) {
        this.state = 'chase';
        this.spitChargeRatio = 0;
        this.actionCooldown = this.def.spitCooldown ?? 2.5;

        const projSpeed = this.def.spitProjectileSpeed ?? 295;
        const leadTime = clamp(distance / projSpeed, 0, 0.4) * 0.4;
        const aimDir = normalize(
          playerX + playerVx * leadTime - this.x,
          playerY + playerVy * leadTime - this.y
        );

        this.kbX -= aimDir.x * 115;
        this.kbY -= aimDir.y * 115;
        this.spitRecoilTimer = 0.2;
        this.spitSacInflate = -0.35;

        return {
          type: 'spit_fire',
          x: this.x + aimDir.x * (this.radius + 4),
          y: this.y + aimDir.y * (this.radius + 4),
          dirX: aimDir.x,
          dirY: aimDir.y,
          speed: projSpeed,
          damage: this.def.spitProjectileDamage ?? 12,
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

    if (distance <= preferred + 95 && this.actionCooldown <= 0) {
      this.state = 'aim';
      this.stateTimer = windup;
      this.spitChargeRatio = 0;
    }

    return null;
  }
}
