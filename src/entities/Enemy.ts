import {
  ArenaBounds,
  EnemyArchetypeId,
  EnemyBehaviorState,
  EnemyDefinition,
  clamp,
  normalize,
  randRange,
} from '../core/types';
import { GAME_FEEL_CONFIG } from '../data/config';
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
    }
  | { type: 'burrow_dive'; x: number; y: number }
  | { type: 'burrow_trail'; x1: number; y1: number; x2: number; y2: number }
  | {
      type: 'burrow_emerge';
      x: number;
      y: number;
      damage: number;
      pebbleSpeed: number;
      pebbleDamage: number;
      aimAngle: number;
    }
  | {
      type: 'ember_fire';
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      speed: number;
      damage: number;
    }
  | { type: 'drone_buzz'; x: number; y: number }
  | { type: 'drone_beep'; x: number; y: number; progress: number }
  | {
      type: 'drone_explode';
      x: number;
      y: number;
      radius: number;
      playerDamage: number;
      enemyDamage: number;
      xpValue: number;
      shardValue: number;
      enemyId: number;
    }
  | { type: 'boss_charge_telegraph'; x: number; y: number }
  | { type: 'boss_charge_launch'; x: number; y: number; dirX: number; dirY: number }
  | {
      type: 'boss_volley';
      x: number;
      y: number;
      aimAngle: number;
      count: number;
      spreadAngle: number;
      speed: number;
      damage: number;
    }
  | {
      type: 'boss_slam';
      x: number;
      y: number;
      radius: number;
      damage: number;
      summonCount: number;
    };

let nextEnemyId = 1;

export class Enemy {
  public readonly id: number;
  public readonly archetype: EnemyArchetypeId;
  public readonly def: EnemyDefinition;
  public readonly waveNumber: number;
  public readonly isFlying: boolean;
  public readonly isBoss: boolean;
  public readonly bossTier: number;
  public isCoopBoss = false;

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
  public wingPhase: number;
  public moveSpeedRatio = 0;
  public readonly weaveSeed: number;

  public state: EnemyBehaviorState = 'chase';
  public stateTimer = 0;
  public actionCooldown: number;

  // Stealth-confusion wander state
  private wanderAngle = Math.random() * Math.PI * 2;
  private wanderTimer = 0;

  // Charger & Boss Charge telegraph state
  public telegraphDirX = 1;
  public telegraphDirY = 0;
  public telegraphLength = 270;
  public telegraphProgress = 0;
  public chargeTrailTimer = 0;
  public chargeBackstep = 0;
  public chargeBrakeTimer = 0;
  public chargeDustTimer = 0;
  public stepDustTimer = 0.25;

  // Brood Queen Boss attack cycle state (v0.9)
  public bossAttackIndex = 0;
  public bossSlamRadius = 142;
  public bossSlamProgress = 0;
  public bossVolleyProgress = 0;

  // Spitter sac inflation & recoil state
  public spitChargeRatio = 0;
  public spitSacInflate = 0;
  public spitRecoilTimer = 0;

  // Burrower underground tunneling state
  public burrowDiveProgress = 0;
  public burrowWarnProgress = 0;
  public burrowTrailTimer = 0;
  public burrowLastX = 0;
  public burrowLastY = 0;
  public burrowTargetX = 0;
  public burrowTargetY = 0;

  // Ember Flyer fire-charge & burst state
  public emberChargeRatio = 0;
  public emberBurstRemaining = 0;
  public emberBurstTimer = 0;

  // Kamikaze Drone acceleration & detonation prime state
  public droneAccel = 0.85;
  public droneSparkTimer = 0.1;
  public droneBuzzCooldown = 0.8;
  public primeProgress = 0;
  public droneBeepStep = 0;
  public triggeredByDeath = false;

  constructor(
    archetype: EnemyArchetypeId,
    x: number,
    y: number,
    hpMultiplier = 1,
    speedMultiplier = 1,
    targetX?: number,
    waveNumber = 1,
    isCoop = false
  ) {
    this.id = nextEnemyId++;
    this.archetype = archetype;
    this.def = ENEMIES[archetype];
    this.waveNumber = waveNumber;
    this.isFlying = Boolean(this.def.isFlying);
    this.isBoss = Boolean(this.def.isBoss);
    this.bossTier = Math.max(1, Math.floor(waveNumber / 5));
    this.isCoopBoss = this.isBoss && isCoop;

    this.x = x;
    this.y = y;
    if (this.isBoss) {
      // Escalate cleanly on Wave 5 (tier 1), Wave 10 (tier 2), Wave 15 (tier 3)... + proportionate Co-op scaling!
      const tierHpScale = 1 + (this.bossTier - 1) * 0.82;
      const coopHpScale = isCoop ? 1.75 : 1.0;
      this.maxHp = Math.round(this.def.maxHp * tierHpScale * coopHpScale);
      this.speed = this.def.speed * (1 + (this.bossTier - 1) * 0.08);
    } else {
      this.maxHp = Math.round(this.def.maxHp * hpMultiplier);
      this.speed = this.def.speed * speedMultiplier;
    }
    this.hp = this.maxHp;
    this.radius = this.def.radius;

    if (targetX !== undefined) {
      const dx = targetX - x;
      if (Math.abs(dx) > 1) {
        this.facingSign = dx >= 0 ? 1 : -1;
        this.facingAngle = dx >= 0 ? 0 : Math.PI;
      }
    }

    this.animPhase = Math.random() * Math.PI * 2;
    this.wingPhase = Math.random() * Math.PI * 2;
    this.weaveSeed = Math.random() * Math.PI * 2;

    if (archetype === 'boss_brood_queen') {
      this.actionCooldown = 1.65;
      this.spawnPopTimer = 0.28;
    } else if (archetype === 'charger') {
      this.actionCooldown =
        waveNumber <= 2 ? 1.65 + Math.random() * 0.9 : 1.0 + Math.random() * 0.85;
    } else if (archetype === 'spitter') {
      this.actionCooldown = 0.8 + Math.random() * 0.8;
    } else if (archetype === 'burrower') {
      this.actionCooldown = 1.15 + Math.random() * 0.75;
    } else if (archetype === 'flyer') {
      this.actionCooldown = 0.75 + Math.random() * 0.7;
    } else {
      this.actionCooldown = 0;
    }
  }

  /**
   * True when weapons, projectiles, and contact collisions can interact with this enemy.
   * Burrowed Tunnel Burrowers are invulnerable underground; primed Kamikaze Drones are
   * already counting down to explode so auto-aim weapons immediately switch to active threats.
   */
  public get isTargetable(): boolean {
    if (!this.alive) return false;
    if (this.state === 'burrowed' || this.state === 'burrow_warn') return false;
    if (this.state === 'prime') return false;
    return true;
  }

  /**
   * True when this enemy can deal physical contact damage to the player.
   */
  public get canDealContactDamage(): boolean {
    if (!this.alive) return false;
    if (this.state === 'burrowed' || this.state === 'burrow_warn' || this.state === 'burrow_dive') {
      return false;
    }
    if (this.state === 'prime') return false;
    return true;
  }

  public startDronePrime(byDeath: boolean): void {
    if (this.archetype !== 'drone' || !this.alive || this.state === 'prime') return;
    this.state = 'prime';
    this.stateTimer = this.def.dronePrimeDuration ?? 0.55;
    this.primeProgress = 0;
    this.droneBeepStep = 0;
    this.triggeredByDeath = byDeath;
    this.vx *= 0.2;
    this.vy *= 0.2;
    this.kbX *= 0.25;
    this.kbY *= 0.25;
  }

  public takeDamage(amount: number, knockDirX = 0, knockDirY = 0, knockForce = 140): boolean {
    if (!this.alive) return false;
    if (this.state === 'burrowed' || this.state === 'burrow_warn' || this.state === 'prime') {
      return false;
    }

    this.hp -= amount;
    // Exact 75ms 100% solid #FFFFFF white flash
    this.hitFlashTimer = GAME_FEEL_CONFIG.hitFlashDuration;
    this.squashTimer = 0.11;

    const resist =
      this.state === 'charge'
        ? 0.88
        : this.state === 'burrow_dive'
          ? 0.75
          : this.def.knockbackResist;
    const impulse = knockForce * (1 - resist);
    this.kbX += knockDirX * impulse;
    this.kbY += knockDirY * impulse;

    if (this.hp <= 0) {
      if (this.archetype === 'drone') {
        // Kamikaze Drone primes for 0.55s upon lethal damage instead of instantly vanishing!
        this.hp = 1;
        this.startDronePrime(true);
        return false;
      }
      this.hp = 0;
      this.alive = false;
      return true;
    }
    return false;
  }

  public clampToBounds(bounds: ArenaBounds): void {
    this.x = clamp(this.x, bounds.left + this.radius, bounds.right - this.radius);
    this.y = clamp(this.y, bounds.top + this.radius, bounds.bottom - this.radius);
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    playerVx: number,
    playerVy: number,
    bounds: ArenaBounds,
    targetVisible = true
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

    if (this.isFlying) {
      const wingRate = this.archetype === 'drone' ? (this.state === 'prime' ? 68 : 52) : 38;
      this.wingPhase += dt * wingRate;
    }

    let event: EnemyActionEvent | null = null;

    // When all players are Stealthed, enemies lose tracking & wander aimlessly!
    // (Primed drones still finish their countdown so they don't freeze mid-blast.)
    if (!targetVisible && this.state !== 'prime' && this.state !== 'burrow_warn') {
      this.updateStealthWander(dt, bounds);
    } else if (this.archetype === 'boss_brood_queen') {
      event = this.updateBroodQueen(dt, playerX, playerY);
    } else if (this.archetype === 'swarmer') {
      this.updateSwarmer(dt, playerX, playerY);
    } else if (this.archetype === 'charger') {
      event = this.updateCharger(dt, playerX, playerY);
    } else if (this.archetype === 'spitter') {
      event = this.updateSpitter(dt, playerX, playerY, playerVx, playerVy);
    } else if (this.archetype === 'burrower') {
      event = this.updateBurrower(dt, playerX, playerY);
    } else if (this.archetype === 'flyer') {
      event = this.updateFlyer(dt, playerX, playerY, playerVx, playerVy);
    } else if (this.archetype === 'drone') {
      event = this.updateDrone(dt, playerX, playerY);
    }

    if (!this.alive) {
      return event;
    }

    const sepWeight =
      this.isBoss ||
      (this.archetype === 'charger' && (this.state === 'windup' || this.state === 'charge')) ||
      this.state === 'burrowed' ||
      this.state === 'burrow_warn' ||
      this.state === 'burrow_dive' ||
      this.state === 'prime'
        ? 0.03
        : 1.0;

    const totalVx = this.vx + this.sepVx * sepWeight + this.kbX;
    const totalVy = this.vy + this.sepVy * sepWeight + this.kbY;

    const prevX = this.x;
    const prevY = this.y;
    this.x += totalVx * dt;
    this.y += totalVy * dt;

    const sepDecay = Math.exp(-9.5 * dt);
    this.sepVx *= sepDecay;
    this.sepVy *= sepDecay;

    const kbDecay = Math.exp(-10.5 * dt);
    this.kbX *= kbDecay;
    this.kbY *= kbDecay;
    if (Math.abs(this.kbX) < 1) this.kbX = 0;
    if (Math.abs(this.kbY) < 1) this.kbY = 0;

    const unclampedX = this.x;
    const unclampedY = this.y;
    this.clampToBounds(bounds);

    if (
      (this.archetype === 'charger' && this.state === 'charge') ||
      (this.archetype === 'boss_brood_queen' && this.state === 'boss_charge')
    ) {
      if (unclampedX !== this.x || unclampedY !== this.y) {
        this.state = 'recover';
        this.stateTimer = (this.def.chargeRecover ?? 0.7) * 1.05;
        this.chargeBrakeTimer = 0.34;
        this.chargeDustTimer = 0;
        this.vx = 0;
        this.vy = 0;
      }
    }

    const dxToPlayer = playerX - this.x;
    if (!targetVisible) {
      if (Math.abs(this.vx) > 8) {
        this.facingSign = this.vx >= 0 ? 1 : -1;
      }
    } else if (
      (this.archetype === 'charger' && (this.state === 'windup' || this.state === 'charge')) ||
      (this.archetype === 'boss_brood_queen' &&
        (this.state === 'boss_charge_windup' || this.state === 'boss_charge'))
    ) {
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

    const dxStep = this.x - prevX;
    const dyStep = this.y - prevY;
    const stepped = Math.sqrt(dxStep * dxStep + dyStep * dyStep);
    const voluntaryStep = Math.sqrt(this.vx * this.vx + this.vy * this.vy) * dt;
    const walkStep = Math.min(stepped, voluntaryStep);
    const walkSpeed = dt > 0.0001 ? walkStep / dt : 0;
    const targetSpeedRatio = clamp(walkSpeed / Math.max(1, this.speed), 0, 1.5);
    this.moveSpeedRatio += (targetSpeedRatio - this.moveSpeedRatio) * (1 - Math.exp(-14 * dt));

    const gaitScale =
      this.archetype === 'boss_brood_queen'
        ? 0.095
        : this.archetype === 'charger'
          ? 0.14
          : this.archetype === 'spitter'
            ? 0.19
            : this.archetype === 'burrower'
              ? 0.21
              : 0.23;
    this.animPhase += walkStep * gaitScale;

    if (!this.isFlying && this.state !== 'burrowed' && this.state !== 'burrow_warn' && !event && walkSpeed > 45) {
      this.stepDustTimer -= dt;
      if (this.stepDustTimer <= 0) {
        this.stepDustTimer = this.isBoss ? 0.2 : this.archetype === 'charger' ? 0.26 : 0.55;
        const inv = 1 / Math.max(1, walkSpeed);
        event = {
          type: 'charge_dust',
          x: this.x,
          y: this.y + this.radius * 0.55,
          dirX: -dxStep * inv,
          dirY: -dyStep * inv,
          heavy: this.isBoss || (this.archetype === 'charger' && this.state === 'charge'),
        };
      }
    }

    return event;
  }

  private updateStealthWander(dt: number, bounds: ArenaBounds): void {
    if (
      this.state === 'windup' ||
      this.state === 'aim' ||
      this.state === 'boss_charge_windup' ||
      this.state === 'boss_volley_windup' ||
      this.state === 'boss_slam_windup'
    ) {
      this.state = 'chase';
      this.telegraphProgress = 0;
      this.bossSlamProgress = 0;
      this.bossVolleyProgress = 0;
      this.spitChargeRatio = 0;
      this.emberChargeRatio = 0;
    }
    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0) {
      this.wanderTimer = randRange(0.75, 1.6);
      this.wanderAngle += randRange(-1.4, 1.4);
    }
    // Gently steer inward if wandering near walls
    const pad = 64;
    if (this.x < bounds.left + pad || this.x > bounds.right - pad || this.y < bounds.top + pad || this.y > bounds.bottom - pad) {
      const cx = (bounds.left + bounds.right) * 0.5;
      const cy = (bounds.top + bounds.bottom) * 0.5;
      this.wanderAngle = Math.atan2(cy - this.y, cx - this.x) + randRange(-0.5, 0.5);
    }
    const wanderSpeed = this.speed * 0.62;
    const smooth = 1 - Math.exp(-5.5 * dt);
    this.vx += (Math.cos(this.wanderAngle) * wanderSpeed - this.vx) * smooth;
    this.vy += (Math.sin(this.wanderAngle) * wanderSpeed - this.vy) * smooth;
    this.facingAngle = this.wanderAngle;
  }

  private updateSwarmer(dt: number, playerX: number, playerY: number): void {
    const dx = playerX - this.x;
    const dy = playerY - this.y;
    const dSq = dx * dx + dy * dy;
    const flankStrength = dSq > 65 * 65 ? clamp((Math.sqrt(dSq) - 65) / 180, 0, 1) : 0;
    const flankOffset = Math.sin(this.weaveSeed * 2.3) * 0.42 * flankStrength;
    const baseAngle = Math.atan2(dy, dx);
    const weave = Math.sin(this.animPhase * 0.55 + this.weaveSeed) * 0.24;
    const moveAngle = baseAngle + flankOffset + weave;

    const steerX = Math.cos(moveAngle);
    const steerY = Math.sin(moveAngle);

    const smooth = 1 - Math.exp(-9.5 * dt);
    this.vx += (steerX * this.speed - this.vx) * smooth;
    this.vy += (steerY * this.speed - this.vy) * smooth;
    this.facingAngle = baseAngle;
  }

  private updateCharger(dt: number, playerX: number, playerY: number): EnemyActionEvent | null {
    const dx = playerX - this.x;
    const dy = playerY - this.y;
    const dSq = dx * dx + dy * dy;
    const isIntroWave = this.waveNumber <= 2;
    const triggerRange = this.def.chargeTriggerRange ?? 330;
    const windupTime = (this.def.chargeWindup ?? 0.72) + (isIntroWave ? 0.14 : 0);
    const chargeDuration = this.def.chargeDuration ?? 0.52;
    const chargeSpeed = this.def.chargeSpeed ?? 520;
    const recoverTime = (this.def.chargeRecover ?? 0.7) + (isIntroWave ? 0.18 : 0);

    if (this.state === 'chase') {
      this.telegraphProgress = 0;
      this.chargeBackstep += (0 - this.chargeBackstep) * (1 - Math.exp(-10 * dt));
      const dir = normalize(dx, dy);
      const smooth = 1 - Math.exp(-5.5 * dt);
      this.vx += (dir.x * this.speed - this.vx) * smooth;
      this.vy += (dir.y * this.speed - this.vy) * smooth;
      this.facingAngle = Math.atan2(dir.y, dir.x);

      if (dSq <= triggerRange * triggerRange && dSq > 60 * 60 && this.actionCooldown <= 0) {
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
        const dir = normalize(dx, dy);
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
        const baseCd = this.def.chargeCooldown ?? 3.15;
        this.actionCooldown = isIntroWave ? baseCd * 1.32 : baseCd;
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
    const dx = playerX - this.x;
    const dy = playerY - this.y;
    const dSq = dx * dx + dy * dy;
    const preferred = this.def.preferredRange ?? 280;
    const retreat = this.def.retreatRange ?? 148;
    const windup = this.def.spitWindup ?? 0.58;
    const dir = normalize(dx, dy);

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
        this.actionCooldown = this.def.spitCooldown ?? 2.35;

        const projSpeed = this.def.spitProjectileSpeed ?? 315;
        const leadTime = clamp(Math.sqrt(dSq) / projSpeed, 0, 0.4) * 0.4;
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
          damage: this.def.spitProjectileDamage ?? 15,
        };
      }
      return null;
    }

    this.spitChargeRatio = 0;
    this.spitSacInflate += (0 - this.spitSacInflate) * (1 - Math.exp(-9 * dt));

    if (dSq < retreat * retreat) {
      this.state = 'retreat';
      const strafeSign = this.weaveSeed > Math.PI ? 1 : -1;
      const moveDir = normalize(
        -dir.x + -dir.y * 0.45 * strafeSign,
        -dir.y + dir.x * 0.45 * strafeSign
      );
      const smooth = 1 - Math.exp(-7 * dt);
      this.vx += (moveDir.x * this.speed * 0.92 - this.vx) * smooth;
      this.vy += (moveDir.y * this.speed * 0.92 - this.vy) * smooth;
    } else if (dSq > (preferred + 35) * (preferred + 35)) {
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

    if (dSq <= (preferred + 95) * (preferred + 95) && this.actionCooldown <= 0) {
      this.state = 'aim';
      this.stateTimer = windup;
      this.spitChargeRatio = 0;
    }

    return null;
  }

  private updateBurrower(dt: number, playerX: number, playerY: number): EnemyActionEvent | null {
    const dx = playerX - this.x;
    const dy = playerY - this.y;
    const dSq = dx * dx + dy * dy;
    const diveDur = this.def.burrowDiveDuration ?? 0.32;
    const warnDur = this.def.burrowWarnDuration ?? 0.5;
    const burrowSpeed = this.speed * (this.def.burrowSpeedMult ?? 2.08);
    const emergeRange = this.def.burrowEmergeRange ?? 72;

    if (this.state === 'chase') {
      this.burrowDiveProgress = 0;
      this.burrowWarnProgress = 0;
      const dir = normalize(dx, dy);
      const smooth = 1 - Math.exp(-8 * dt);
      this.vx += (dir.x * this.speed - this.vx) * smooth;
      this.vy += (dir.y * this.speed - this.vy) * smooth;
      this.facingAngle = Math.atan2(dir.y, dir.x);

      if (this.actionCooldown <= 0 && dSq > 88 * 88) {
        this.state = 'burrow_dive';
        this.stateTimer = diveDur;
        this.burrowDiveProgress = 0;
        this.vx *= 0.2;
        this.vy *= 0.2;
        return { type: 'burrow_dive', x: this.x, y: this.y };
      }
      return null;
    }

    if (this.state === 'burrow_dive') {
      this.stateTimer -= dt;
      this.burrowDiveProgress = clamp(1 - this.stateTimer / diveDur, 0, 1);
      this.vx *= Math.exp(-12 * dt);
      this.vy *= Math.exp(-12 * dt);

      if (this.stateTimer <= 0) {
        this.state = 'burrowed';
        this.stateTimer = this.def.burrowMaxDuration ?? 2.45;
        this.burrowTrailTimer = 0.04;
        this.burrowLastX = this.x;
        this.burrowLastY = this.y;
        this.kbX = 0;
        this.kbY = 0;
      }
      return null;
    }

    if (this.state === 'burrowed') {
      this.stateTimer -= dt;
      const dir = normalize(dx, dy);
      const smooth = 1 - Math.exp(-6.5 * dt);
      this.vx += (dir.x * burrowSpeed - this.vx) * smooth;
      this.vy += (dir.y * burrowSpeed - this.vy) * smooth;
      this.facingAngle = Math.atan2(dir.y, dir.x);

      let trailEv: EnemyActionEvent | null = null;
      this.burrowTrailTimer -= dt;
      if (this.burrowTrailTimer <= 0) {
        this.burrowTrailTimer = 0.07;
        const x1 = this.burrowLastX;
        const y1 = this.burrowLastY;
        this.burrowLastX = this.x;
        this.burrowLastY = this.y;
        trailEv = {
          type: 'burrow_trail',
          x1,
          y1,
          x2: this.x,
          y2: this.y,
        };
      }

      if (dSq <= emergeRange * emergeRange || this.stateTimer <= 0) {
        this.state = 'burrow_warn';
        this.stateTimer = warnDur;
        this.burrowWarnProgress = 0;
        this.vx = 0;
        this.vy = 0;
        const x1 = this.burrowLastX;
        const y1 = this.burrowLastY;
        this.burrowLastX = this.x;
        this.burrowLastY = this.y;
        return {
          type: 'burrow_trail',
          x1,
          y1,
          x2: this.x,
          y2: this.y,
        };
      }
      return trailEv;
    }

    if (this.state === 'burrow_warn') {
      this.stateTimer -= dt;
      this.burrowWarnProgress = clamp(1 - this.stateTimer / warnDur, 0, 1);
      this.vx = 0;
      this.vy = 0;

      if (this.stateTimer <= 0) {
        this.state = 'chase';
        this.burrowWarnProgress = 0;
        this.burrowDiveProgress = 0;
        this.spawnPopTimer = 0.22;
        const baseSurf = this.def.burrowSurfaceDuration ?? 3.6;
        this.actionCooldown = randRange(baseSurf * 0.85, baseSurf * 1.15);
        return {
          type: 'burrow_emerge',
          x: this.x,
          y: this.y,
          damage: this.def.burrowEmergeDamage ?? 18,
          pebbleSpeed: this.def.burrowPebbleSpeed ?? 285,
          pebbleDamage: this.def.burrowPebbleDamage ?? 11,
          aimAngle: Math.atan2(playerY - this.y, playerX - this.x),
        };
      }
      return null;
    }

    this.state = 'chase';
    return null;
  }

  /**
   * Ember Flyer (دبور الجمر الطائر):
   * Fast airborne wasp hovering visibly above the floor, swooping at medium range,
   * charging its fiery mouth for 0.35s, and firing swift ember fireballs (2-shot burst in Wave 4+!).
   */
  private updateFlyer(
    dt: number,
    playerX: number,
    playerY: number,
    playerVx: number,
    playerVy: number
  ): EnemyActionEvent | null {
    const dx = playerX - this.x;
    const dy = playerY - this.y;
    const dSq = dx * dx + dy * dy;
    const preferred = this.def.preferredRange ?? 235;
    const retreat = this.def.retreatRange ?? 135;
    const windup = this.def.emberWindup ?? 0.35;
    const dir = normalize(dx, dy);
    this.facingAngle = Math.atan2(dir.y, dir.x);

    if (this.emberBurstRemaining > 0) {
      this.emberBurstTimer -= dt;
      if (this.emberBurstTimer <= 0) {
        this.emberBurstRemaining -= 1;
        this.emberBurstTimer = 0.16;
        const projSpeed = this.def.emberProjectileSpeed ?? 385;
        const leadTime = clamp(Math.sqrt(dSq) / projSpeed, 0, 0.3) * 0.35;
        const aimDir = normalize(
          playerX + playerVx * leadTime - this.x,
          playerY + playerVy * leadTime - this.y
        );
        this.kbX -= aimDir.x * 75;
        this.kbY -= aimDir.y * 75;
        return {
          type: 'ember_fire',
          x: this.x + aimDir.x * (this.radius + 5),
          y: this.y - 16 + aimDir.y * (this.radius + 5),
          dirX: aimDir.x,
          dirY: aimDir.y,
          speed: projSpeed,
          damage: this.def.emberProjectileDamage ?? 14,
        };
      }
    }

    if (this.state === 'aim') {
      this.stateTimer -= dt;
      this.vx *= Math.exp(-8 * dt);
      this.vy *= Math.exp(-8 * dt);
      this.emberChargeRatio = clamp(1 - this.stateTimer / windup, 0, 1);

      if (this.stateTimer <= 0) {
        this.state = 'chase';
        this.emberChargeRatio = 0;
        this.actionCooldown = (this.def.emberCooldown ?? 2.1) * randRange(0.88, 1.15);

        const projSpeed = this.def.emberProjectileSpeed ?? 385;
        const leadTime = clamp(Math.sqrt(dSq) / projSpeed, 0, 0.32) * 0.32;
        const aimDir = normalize(
          playerX + playerVx * leadTime - this.x,
          playerY + playerVy * leadTime - this.y
        );

        if (this.waveNumber >= 4) {
          this.emberBurstRemaining = 1;
          this.emberBurstTimer = 0.17;
        }

        this.kbX -= aimDir.x * 85;
        this.kbY -= aimDir.y * 85;
        return {
          type: 'ember_fire',
          x: this.x + aimDir.x * (this.radius + 5),
          y: this.y - 16 + aimDir.y * (this.radius + 5),
          dirX: aimDir.x,
          dirY: aimDir.y,
          speed: projSpeed,
          damage: this.def.emberProjectileDamage ?? 14,
        };
      }
      return null;
    }

    this.emberChargeRatio = 0;
    const strafeSign = this.weaveSeed > Math.PI ? 1 : -1;
    const swoop = Math.sin(this.wingPhase * 0.08 + this.weaveSeed) * 0.35;
    const perpX = -dir.y * strafeSign;
    const perpY = dir.x * strafeSign;

    let moveX: number;
    let moveY: number;
    if (dSq < retreat * retreat) {
      moveX = -dir.x * 0.85 + perpX * 0.65;
      moveY = -dir.y * 0.85 + perpY * 0.65;
    } else if (dSq > (preferred + 45) * (preferred + 45)) {
      moveX = dir.x * 0.92 + perpX * (0.45 + swoop);
      moveY = dir.y * 0.92 + perpY * (0.45 + swoop);
    } else {
      moveX = perpX * 0.9 + dir.x * swoop * 0.5;
      moveY = perpY * 0.9 + dir.y * swoop * 0.5;
    }

    const norm = normalize(moveX, moveY);
    const smooth = 1 - Math.exp(-8.5 * dt);
    this.vx += (norm.x * this.speed - this.vx) * smooth;
    this.vy += (norm.y * this.speed - this.vy) * smooth;

    if (dSq <= (preferred + 125) * (preferred + 125) && this.actionCooldown <= 0) {
      this.state = 'aim';
      this.stateTimer = windup;
      this.emberChargeRatio = 0;
    }

    return null;
  }

  private updateDrone(dt: number, playerX: number, playerY: number): EnemyActionEvent | null {
    const dx = playerX - this.x;
    const dy = playerY - this.y;
    const dSq = dx * dx + dy * dy;
    const triggerRange = this.def.droneTriggerRange ?? 66;
    const primeDuration = this.def.dronePrimeDuration ?? 0.55;

    if (this.state === 'prime') {
      this.stateTimer -= dt;
      this.primeProgress = clamp(1 - this.stateTimer / primeDuration, 0, 1);
      this.vx *= Math.exp(-14 * dt);
      this.vy *= Math.exp(-14 * dt);

      if (this.stateTimer <= 0) {
        this.alive = false;
        return {
          type: 'drone_explode',
          x: this.x,
          y: this.y,
          radius: this.def.droneBlastRadius ?? 110,
          playerDamage: this.def.droneBlastPlayerDamage ?? 32,
          enemyDamage: this.def.droneBlastEnemyDamage ?? 54,
          xpValue: this.def.xpValue,
          shardValue: this.def.shardValue,
          enemyId: this.id,
        };
      }

      const beepThresholds = [0.02, 0.28, 0.54, 0.78];
      if (
        this.droneBeepStep < beepThresholds.length &&
        this.primeProgress >= beepThresholds[this.droneBeepStep]
      ) {
        this.droneBeepStep += 1;
        return {
          type: 'drone_beep',
          x: this.x,
          y: this.y,
          progress: this.primeProgress,
        };
      }
      return null;
    }

    const accelRate = this.def.droneAccelRate ?? 0.42;
    const maxMult = this.def.droneMaxSpeedMult ?? 1.48;
    this.droneAccel = Math.min(maxMult, this.droneAccel + accelRate * dt);

    const dir = normalize(dx, dy);
    const targetSpeed = this.speed * this.droneAccel;
    const smooth = 1 - Math.exp(-7.5 * dt);
    this.vx += (dir.x * targetSpeed - this.vx) * smooth;
    this.vy += (dir.y * targetSpeed - this.vy) * smooth;
    this.facingAngle = Math.atan2(dir.y, dir.x);

    if (dSq <= triggerRange * triggerRange) {
      this.startDronePrime(false);
      this.droneBeepStep = 1;
      return {
        type: 'drone_beep',
        x: this.x,
        y: this.y,
        progress: 0,
      };
    }

    this.droneBuzzCooldown -= dt;
    if (this.droneBuzzCooldown <= 0 && dSq < 260 * 260) {
      this.droneBuzzCooldown = 1.15;
      return { type: 'drone_buzz', x: this.x, y: this.y };
    }

    return null;
  }

  /**
   * Wave 5+ Boss — Brood Queen (ملكة الخنافس المدرّعة):
   * 3 fair, clearly telegraphed attacks cycling rhythmically:
   * 1) Fast Armored Charge Lunge with clear floor trajectory warning lane (0.85s windup)
   * 2) Spread Venom/Ember Orb Volley with dodgeable gaps (0.68s windup)
   * 3) Seismic Ground Slam with red circular danger zone (0.95s windup) + summons 3-4 Swarmer brood!
   */
  private updateBroodQueen(dt: number, playerX: number, playerY: number): EnemyActionEvent | null {
    const dx = playerX - this.x;
    const dy = playerY - this.y;
    const dir = normalize(dx, dy);
    const tierBoost = 1 + (this.bossTier - 1) * 0.1;

    const chargeWindup = 0.85;
    const chargeDuration = 0.62;
    const chargeSpeed = (this.def.chargeSpeed ?? 560) * Math.min(1.25, tierBoost);
    const volleyWindup = 0.68;
    const slamWindup = 0.95;
    const recoverTime = 0.68;
    const nextCooldown = Math.max(1.45, 2.25 - (this.bossTier - 1) * 0.18);

    if (this.state === 'chase') {
      this.telegraphProgress = 0;
      this.bossSlamProgress = 0;
      this.bossVolleyProgress = 0;
      this.chargeBackstep += (0 - this.chargeBackstep) * (1 - Math.exp(-10 * dt));

      const smooth = 1 - Math.exp(-5.0 * dt);
      this.vx += (dir.x * this.speed - this.vx) * smooth;
      this.vy += (dir.y * this.speed - this.vy) * smooth;
      this.facingAngle = Math.atan2(dir.y, dir.x);

      if (this.actionCooldown <= 0) {
        const pattern = this.bossAttackIndex % 3;
        this.bossAttackIndex += 1;
        this.vx *= 0.15;
        this.vy *= 0.15;

        if (pattern === 0) {
          // Attack 1: Fast Lunge with clear lane telegraph
          this.state = 'boss_charge_windup';
          this.stateTimer = chargeWindup;
          this.telegraphDirX = dir.x;
          this.telegraphDirY = dir.y;
          this.telegraphLength = chargeSpeed * chargeDuration;
          this.telegraphProgress = 0;
          this.chargeBackstep = 0;
          this.facingAngle = Math.atan2(dir.y, dir.x);
          return { type: 'boss_charge_telegraph', x: this.x, y: this.y };
        } else if (pattern === 1) {
          // Attack 2: Spread Molten/Venom Volley
          this.state = 'boss_volley_windup';
          this.stateTimer = volleyWindup;
          this.bossVolleyProgress = 0;
          this.facingAngle = Math.atan2(dir.y, dir.x);
          return null;
        } else {
          // Attack 3: Seismic Slam + Summon 3-4 small bugs!
          this.state = 'boss_slam_windup';
          this.stateTimer = slamWindup;
          this.bossSlamProgress = 0;
          this.bossSlamRadius = this.isCoopBoss ? 156 : 142;
          return null;
        }
      }
      return null;
    }

    if (this.state === 'boss_charge_windup') {
      this.stateTimer -= dt;
      this.telegraphProgress = clamp(1 - this.stateTimer / chargeWindup, 0, 1);

      if (this.telegraphProgress < 0.36) {
        this.telegraphDirX = dir.x;
        this.telegraphDirY = dir.y;
        this.facingAngle = Math.atan2(dir.y, dir.x);
      }

      if (this.telegraphProgress < 0.5) {
        const backSpeed = 48 * (1 - this.telegraphProgress / 0.5);
        this.vx = -this.telegraphDirX * backSpeed;
        this.vy = -this.telegraphDirY * backSpeed;
      } else {
        this.vx *= Math.exp(-15 * dt);
        this.vy *= Math.exp(-15 * dt);
      }
      this.chargeBackstep = Math.sin(this.telegraphProgress * Math.PI * 0.85);

      if (this.stateTimer <= 0) {
        this.state = 'boss_charge';
        this.stateTimer = chargeDuration;
        this.telegraphProgress = 0;
        this.chargeBackstep = 0;
        this.vx = this.telegraphDirX * chargeSpeed;
        this.vy = this.telegraphDirY * chargeSpeed;
        return {
          type: 'boss_charge_launch',
          x: this.x,
          y: this.y,
          dirX: this.telegraphDirX,
          dirY: this.telegraphDirY,
        };
      }
      return null;
    }

    if (this.state === 'boss_charge') {
      this.stateTimer -= dt;
      this.vx = this.telegraphDirX * chargeSpeed;
      this.vy = this.telegraphDirY * chargeSpeed;
      if (this.stateTimer <= 0) {
        this.state = 'recover';
        this.stateTimer = recoverTime;
        this.actionCooldown = nextCooldown;
        return {
          type: 'charge_dust',
          x: this.x + this.telegraphDirX * this.radius * 0.8,
          y: this.y + this.telegraphDirY * this.radius * 0.8,
          dirX: this.telegraphDirX,
          dirY: this.telegraphDirY,
          heavy: true,
        };
      }
      return null;
    }

    if (this.state === 'boss_volley_windup') {
      this.stateTimer -= dt;
      this.bossVolleyProgress = clamp(1 - this.stateTimer / volleyWindup, 0, 1);
      this.vx *= Math.exp(-12 * dt);
      this.vy *= Math.exp(-12 * dt);
      this.facingAngle = Math.atan2(dir.y, dir.x);

      if (this.stateTimer <= 0) {
        this.state = 'recover';
        this.stateTimer = 0.45;
        this.bossVolleyProgress = 0;
        this.actionCooldown = nextCooldown;
        const count = this.isCoopBoss ? 7 : 5;
        return {
          type: 'boss_volley',
          x: this.x + dir.x * (this.radius * 0.72),
          y: this.y + dir.y * (this.radius * 0.72),
          aimAngle: Math.atan2(dy, dx),
          count,
          spreadAngle: this.isCoopBoss ? 1.55 : 1.24,
          speed: 325 * Math.min(1.22, tierBoost),
          damage: Math.round(16 * tierBoost),
        };
      }
      return null;
    }

    if (this.state === 'boss_slam_windup') {
      this.stateTimer -= dt;
      this.bossSlamProgress = clamp(1 - this.stateTimer / slamWindup, 0, 1);
      this.vx *= Math.exp(-12 * dt);
      this.vy *= Math.exp(-12 * dt);

      if (this.stateTimer <= 0) {
        this.state = 'recover';
        this.stateTimer = 0.62;
        this.bossSlamProgress = 0;
        this.actionCooldown = nextCooldown + 0.35;
        return {
          type: 'boss_slam',
          x: this.x,
          y: this.y,
          radius: this.bossSlamRadius,
          damage: Math.round(24 * tierBoost),
          summonCount: this.isCoopBoss ? 4 : 3,
        };
      }
      return null;
    }

    // Recover phase
    this.stateTimer -= dt;
    const brake = Math.exp(-8.5 * dt);
    this.vx *= brake;
    this.vy *= brake;
    if (this.stateTimer <= 0) {
      this.state = 'chase';
    }
    return null;
  }
}
