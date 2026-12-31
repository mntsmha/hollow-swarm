import {
  ArenaBounds,
  EliteKind,
  EnemyArchetypeId,
  EnemyBehaviorState,
  EnemyDefinition,
  clamp,
  normalize,
  randRange,
} from '../core/types';
import { GAME_FEEL_CONFIG } from '../data/config';
import { ENEMIES } from '../data/enemies';
import { ArenaSystem } from '../systems/ArenaSystem';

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
      isSpread?: boolean;
    }
  | {
      type: 'sniper_fire';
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
    };

let nextEnemyId = 1;

export class Enemy {
  public readonly id: number;
  public readonly archetype: EnemyArchetypeId;
  public readonly def: EnemyDefinition;
  public readonly waveNumber: number;
  public readonly isFlying: boolean;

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

  // Tactical AI & Elite state (preserved!)
  public eliteKind: EliteKind | null = null;
  public isInterceptor = false;
  public isMiniSplitter = false;
  public sniperAimProgress = 0;
  public sniperAimTimer = 0;
  public sniperAngle = 0;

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
    waveNumber = 1
  ) {
    this.id = nextEnemyId++;
    this.archetype = archetype;
    this.def = ENEMIES[archetype];
    this.waveNumber = waveNumber;
    this.isFlying = Boolean(this.def.isFlying);

    // 40% of fast bugs (swarmer & drone) intercept player velocity (+0.55s lead)!
    if (archetype === 'swarmer' || archetype === 'drone') {
      this.isInterceptor = Math.random() < 0.4;
    }

    this.x = x;
    this.y = y;
    this.maxHp = Math.round(this.def.maxHp * hpMultiplier);
    this.speed = this.def.speed * speedMultiplier;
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

    if (archetype === 'charger') {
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

  public get isTargetable(): boolean {
    if (!this.alive) return false;
    if (this.state === 'burrowed' || this.state === 'burrow_warn') {
      return false;
    }
    if (this.state === 'prime') return false;
    return true;
  }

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

  /**
   * Promotes a regular bug into a Tactical Elite:
   * - shielded: 1.25x larger with frontal bone shield blocking 80% frontal damage!
   * - splitter: dark purple; splits into 3 fast mini-swarmers on death!
   * - sniper: keeps range, draws 0.9s laser aim line, fires high-speed high-dmg shot!
   */
  public promoteToElite(kind: EliteKind): void {
    this.eliteKind = kind;
    if (kind === 'shielded') {
      this.radius = Math.round(this.def.radius * 1.25);
      this.maxHp = Math.round(this.maxHp * 2.1);
      this.hp = this.maxHp;
    } else if (kind === 'splitter') {
      this.radius = Math.round(this.def.radius * 1.15);
      this.maxHp = Math.round(this.maxHp * 1.75);
      this.hp = this.maxHp;
    } else if (kind === 'sniper') {
      this.radius = Math.round(this.def.radius * 1.12);
      this.maxHp = Math.round(this.maxHp * 1.55);
      this.hp = this.maxHp;
      this.actionCooldown = 1.6;
    }
  }

  public takeDamage(amount: number, knockDirX = 0, knockDirY = 0, knockForce = 140): boolean {
    if (!this.alive) return false;
    if (this.state === 'burrowed' || this.state === 'burrow_warn' || this.state === 'prime') {
      return false;
    }

    let finalDmg = amount;
    // Shielded Elite: blocks 80% of incoming damage from the front!
    if (this.eliteKind === 'shielded' && (knockDirX !== 0 || knockDirY !== 0)) {
      const fx = Math.cos(this.facingAngle);
      const fy = Math.sin(this.facingAngle);
      const dot = knockDirX * fx + knockDirY * fy;
      if (dot < -0.25) {
        finalDmg = Math.max(1, Math.round(finalDmg * 0.2));
      }
    }

    this.hp -= finalDmg;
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
    targetVisible = true,
    arena?: ArenaSystem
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

    if (!targetVisible && this.state !== 'prime' && this.state !== 'burrow_warn') {
      this.updateStealthWander(dt, bounds);
    } else if (this.eliteKind === 'sniper') {
      event = this.updateSniperElite(dt, playerX, playerY);
    } else if (this.archetype === 'swarmer') {
      const tx = this.isInterceptor ? playerX + playerVx * 0.55 : playerX;
      const ty = this.isInterceptor ? playerY + playerVy * 0.55 : playerY;
      this.updateSwarmer(dt, tx, ty);
    } else if (this.archetype === 'charger') {
      event = this.updateCharger(dt, playerX, playerY);
    } else if (this.archetype === 'spitter') {
      event = this.updateSpitter(dt, playerX, playerY, playerVx, playerVy);
    } else if (this.archetype === 'burrower') {
      event = this.updateBurrower(dt, playerX, playerY);
    } else if (this.archetype === 'flyer') {
      event = this.updateFlyer(dt, playerX, playerY, playerVx, playerVy);
    } else if (this.archetype === 'drone') {
      const tx = this.isInterceptor ? playerX + playerVx * 0.55 : playerX;
      const ty = this.isInterceptor ? playerY + playerVy * 0.55 : playerY;
      event = this.updateDrone(dt, tx, ty);
    }

    if (!this.alive) {
      return event;
    }

    // Smart ground-enemy volcanic/venom pool avoidance: steer cleanly around lava pits!
    if (
      arena &&
      !this.isFlying &&
      this.state !== 'charge' &&
      this.state !== 'burrowed' &&
      this.state !== 'burrow_warn' &&
      this.state !== 'burrow_dive' &&
      arena.hazardPits.length > 0
    ) {
      const avoid = arena.computeHazardAvoidance(this.x, this.y, this.radius, playerX, playerY);
      if (avoid.x !== 0 || avoid.y !== 0) {
        const steerBlend = 1 - Math.exp(-10 * dt);
        const targetAvoidVx = avoid.x * this.speed * 1.15;
        const targetAvoidVy = avoid.y * this.speed * 1.15;
        this.vx += (targetAvoidVx - this.vx * 0.35) * steerBlend;
        this.vy += (targetAvoidVy - this.vy * 0.35) * steerBlend;
        const curSpd = Math.hypot(this.vx, this.vy);
        const maxSpd = this.speed * 1.18;
        if (curSpd > maxSpd) {
          this.vx = (this.vx / curSpd) * maxSpd;
          this.vy = (this.vy / curSpd) * maxSpd;
        }
      }
    }

    const sepWeight =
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
    let hitWallOrRock = false;

    if (arena && !this.isFlying && this.state !== 'burrowed') {
      const res = arena.resolveArenaConstraints(this.x, this.y, this.radius, bounds);
      this.x = res.x;
      this.y = res.y;
      hitWallOrRock = res.collided;
      if (res.collided && (res.normalX !== 0 || res.normalY !== 0)) {
        const vn = this.vx * res.normalX + this.vy * res.normalY;
        if (vn < 0) {
          this.vx -= vn * res.normalX;
          this.vy -= vn * res.normalY;
        }
      }
    } else {
      this.clampToBounds(bounds);
      hitWallOrRock = unclampedX !== this.x || unclampedY !== this.y;
    }

    if (this.archetype === 'charger' && this.state === 'charge' && hitWallOrRock) {
      this.state = 'recover';
      this.stateTimer = (this.def.chargeRecover ?? 0.7) * 1.05;
      this.chargeBrakeTimer = 0.34;
      this.chargeDustTimer = 0;
      this.vx = 0;
      this.vy = 0;
    }

    const dxToPlayer = playerX - this.x;
    if (!targetVisible) {
      if (Math.abs(this.vx) > 8) {
        this.facingSign = this.vx >= 0 ? 1 : -1;
      }
    } else if (this.archetype === 'charger' && (this.state === 'windup' || this.state === 'charge')) {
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
      this.archetype === 'charger'
        ? 0.14
        : this.archetype === 'spitter'
          ? 0.19
          : this.archetype === 'burrower'
            ? 0.21
            : 0.23;
    this.animPhase += walkStep * gaitScale;

    if (
      !this.isFlying &&
      this.state !== 'burrowed' &&
      this.state !== 'burrow_warn' &&
      !event &&
      walkSpeed > 45
    ) {
      this.stepDustTimer -= dt;
      if (this.stepDustTimer <= 0) {
        this.stepDustTimer = this.archetype === 'charger' ? 0.26 : 0.55;
        const inv = 1 / Math.max(1, walkSpeed);
        event = {
          type: 'charge_dust',
          x: this.x,
          y: this.y + this.radius * 0.55,
          dirX: -dxStep * inv,
          dirY: -dyStep * inv,
          heavy: this.archetype === 'charger' && this.state === 'charge',
        };
      }
    }

    return event;
  }

  private updateStealthWander(dt: number, bounds: ArenaBounds): void {
    if (this.state === 'windup' || this.state === 'aim') {
      this.state = 'chase';
      this.telegraphProgress = 0;
      this.spitChargeRatio = 0;
      this.emberChargeRatio = 0;
      this.sniperAimProgress = 0;
    }
    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0) {
      this.wanderTimer = randRange(0.75, 1.6);
      this.wanderAngle += randRange(-1.4, 1.4);
    }
    const pad = 64;
    if (
      this.x < bounds.left + pad ||
      this.x > bounds.right - pad ||
      this.y < bounds.top + pad ||
      this.y > bounds.bottom - pad
    ) {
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

  private updateSniperElite(dt: number, playerX: number, playerY: number): EnemyActionEvent | null {
    const dx = playerX - this.x;
    const dy = playerY - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const dirX = dx / d;
    const dirY = dy / d;
    this.facingAngle = Math.atan2(dy, dx);

    if (this.state === 'aim') {
      this.stateTimer -= dt;
      this.vx *= Math.exp(-12 * dt);
      this.vy *= Math.exp(-12 * dt);
      this.sniperAimProgress = clamp(1 - this.stateTimer / 0.9, 0, 1);
      if (this.sniperAimProgress < 0.72) {
        this.sniperAngle = Math.atan2(dy, dx);
      }
      if (this.stateTimer <= 0) {
        this.state = 'chase';
        this.sniperAimProgress = 0;
        this.actionCooldown = 2.65;
        return {
          type: 'sniper_fire',
          x: this.x + Math.cos(this.sniperAngle) * (this.radius + 8),
          y: this.y + Math.sin(this.sniperAngle) * (this.radius + 8),
          dirX: Math.cos(this.sniperAngle),
          dirY: Math.sin(this.sniperAngle),
          speed: 780,
          damage: 26,
        };
      }
      return null;
    }

    this.sniperAimProgress = 0;
    const smooth = 1 - Math.exp(-6.5 * dt);
    if (d < 300) {
      this.vx += (-dirX * this.speed * 0.95 - this.vx) * smooth;
      this.vy += (-dirY * this.speed * 0.95 - this.vy) * smooth;
    } else if (d > 460) {
      this.vx += (dirX * this.speed * 0.85 - this.vx) * smooth;
      this.vy += (dirY * this.speed * 0.85 - this.vy) * smooth;
    } else {
      const sign = this.weaveSeed > Math.PI ? 1 : -1;
      this.vx += (-dirY * sign * this.speed * 0.55 - this.vx) * smooth;
      this.vy += (dirX * sign * this.speed * 0.55 - this.vy) * smooth;
    }

    if (this.actionCooldown <= 0 && d < 620) {
      this.state = 'aim';
      this.stateTimer = 0.9;
      this.sniperAngle = Math.atan2(dy, dx);
      this.sniperAimProgress = 0;
    }
    return null;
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
          isSpread: this.waveNumber >= 2 && Math.random() < 0.42,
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
}
