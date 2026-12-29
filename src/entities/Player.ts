import { UpgradeId, clamp, normalize } from '../core/types';
import { ARENA_CONFIG, PLAYER_CONFIG } from '../data/config';
import { ORBITAL_WISP_CONFIG, WEAPONS } from '../data/weapons';

export interface LevelUpResult {
  leveledUp: boolean;
  levelsGained: number;
}

function wrapAngleDiff(target: number, current: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class Player {
  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public radius: number = PLAYER_CONFIG.radius;

  public hp: number = PLAYER_CONFIG.maxHp;
  public maxHp: number = PLAYER_CONFIG.maxHp;
  public invulnTimer = 0;
  public hitFlashTimer = 0;

  public xp = 0;
  public xpToNext: number = PLAYER_CONFIG.baseXpToLevel;
  public level = 1;

  public facingAngle = 0;
  public aimAngle = 0;
  public hasTarget = false;
  public targetX = 0;
  public targetY = 0;
  public walkPhase = 0;
  public isMoving = false;
  public muzzleRecoil = 0;

  // Heavy tattered cloth cloak orientation & billowing frame phase (no worm ribbon!)
  public cloakAngle = 0;
  public cloakPhase = 0;

  // Curved scythe-needle melee/launch weapon swing kinematics
  public weaponSwingTimer = 0;
  public readonly weaponSwingDuration = 0.16;
  public weaponSwingDir: 1 | -1 = 1;

  // Dash state
  public isDashing = false;
  public dashTimer = 0;
  public dashCooldownTimer = 0;
  public dashDirX = 1;
  public dashDirY = 0;
  public emberSpawnTimer = 0;
  public afterimageTimer = 0;

  // Combat state
  public fireCooldown = 0;
  public orbitalAngle = 0;
  public readonly orbitalHitCooldowns = new Map<number, number>();

  public readonly upgrades = new Map<UpgradeId, number>();

  constructor(startX: number, startY: number) {
    this.x = startX;
    this.y = startY;
    this.cloakAngle = this.facingAngle;
  }

  public triggerWeaponSwing(): void {
    this.weaponSwingDir = this.weaponSwingDir === 1 ? -1 : 1;
    this.weaponSwingTimer = this.weaponSwingDuration;
    this.muzzleRecoil = 1;
  }

  public getUpgradeStacks(id: UpgradeId): number {
    return this.upgrades.get(id) ?? 0;
  }

  public applyUpgrade(id: UpgradeId): number {
    const next = this.getUpgradeStacks(id) + 1;
    this.upgrades.set(id, next);

    if (id === 'carapace_surge') {
      this.maxHp += 25;
      this.hp = Math.min(this.maxHp, this.hp + 25);
    }

    return next;
  }

  public get moveSpeed(): number {
    const surge = this.getUpgradeStacks('carapace_surge');
    return PLAYER_CONFIG.moveSpeed * (1 + surge * 0.14);
  }

  public get dashCooldownDuration(): number {
    const surge = this.getUpgradeStacks('carapace_surge');
    return PLAYER_CONFIG.dashCooldown * Math.pow(0.9, surge);
  }

  public get dashCooldownRatio(): number {
    if (this.dashCooldownTimer <= 0) return 1;
    return clamp(1 - this.dashCooldownTimer / this.dashCooldownDuration, 0, 1);
  }

  public get weaponDamage(): number {
    const base = WEAPONS.chitin_needle.damage;
    const pierceStacks = this.getUpgradeStacks('piercing_fang');
    const levelBonus = 1 + (this.level - 1) * 0.06;
    return Math.round(base * (1 + pierceStacks * 0.12) * levelBonus);
  }

  public get fireRate(): number {
    const rapid = this.getUpgradeStacks('rapid_stinger');
    return WEAPONS.chitin_needle.fireRate * (1 + rapid * 0.24);
  }

  public get projectileSpeed(): number {
    const rapid = this.getUpgradeStacks('rapid_stinger');
    return WEAPONS.chitin_needle.projectileSpeed * (1 + rapid * 0.12);
  }

  public get projectileCount(): number {
    return 1 + this.getUpgradeStacks('split_volley');
  }

  public get pierceCount(): number {
    return this.getUpgradeStacks('piercing_fang');
  }

  public get attackRange(): number {
    return WEAPONS.chitin_needle.range;
  }

  public get magnetRadius(): number {
    const pull = this.getUpgradeStacks('abyssal_pull');
    return PLAYER_CONFIG.baseMagnetRadius * (1 + pull * 0.55);
  }

  public get xpMultiplier(): number {
    const pull = this.getUpgradeStacks('abyssal_pull');
    return 1 + pull * 0.15;
  }

  public get orbitalCount(): number {
    return this.getUpgradeStacks('orbital_wisps');
  }

  public get orbitalAngularSpeed(): number {
    return (
      ORBITAL_WISP_CONFIG.baseAngularSpeed +
      Math.max(0, this.orbitalCount - 1) * ORBITAL_WISP_CONFIG.speedPerStack
    );
  }

  public get orbitalDamage(): number {
    const levelBonus = 1 + (this.level - 1) * 0.06;
    return Math.round(
      (ORBITAL_WISP_CONFIG.baseDamage +
        Math.max(0, this.orbitalCount - 1) * ORBITAL_WISP_CONFIG.damagePerStack) *
        levelBonus
    );
  }

  public get emberWakeStacks(): number {
    return this.getUpgradeStacks('ember_wake');
  }

  public get volatileIchorStacks(): number {
    return this.getUpgradeStacks('volatile_ichor');
  }

  public get isInvulnerable(): boolean {
    return this.invulnTimer > 0;
  }

  public tryDash(moveX: number, moveY: number): boolean {
    if (this.isDashing || this.dashCooldownTimer > 0) {
      return false;
    }

    let dir = normalize(moveX, moveY);
    if (dir.x === 0 && dir.y === 0) {
      dir = {
        x: Math.cos(this.facingAngle),
        y: Math.sin(this.facingAngle),
      };
    }

    this.isDashing = true;
    this.dashTimer = PLAYER_CONFIG.dashDuration;
    this.dashCooldownTimer = this.dashCooldownDuration;
    this.dashDirX = dir.x;
    this.dashDirY = dir.y;
    this.facingAngle = Math.atan2(dir.y, dir.x);
    this.invulnTimer = Math.max(this.invulnTimer, PLAYER_CONFIG.dashIFrames);
    this.emberSpawnTimer = 0;
    this.afterimageTimer = 0;
    return true;
  }

  public update(dt: number, moveX: number, moveY: number): void {
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }
    if (this.dashCooldownTimer > 0) {
      this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
    }
    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }
    if (this.muzzleRecoil > 0) {
      this.muzzleRecoil = Math.max(0, this.muzzleRecoil - dt * 7);
    }
    if (this.weaponSwingTimer > 0) {
      this.weaponSwingTimer = Math.max(0, this.weaponSwingTimer - dt);
    }

    for (const [enemyId, timer] of this.orbitalHitCooldowns) {
      const next = timer - dt;
      if (next <= 0) {
        this.orbitalHitCooldowns.delete(enemyId);
      } else {
        this.orbitalHitCooldowns.set(enemyId, next);
      }
    }

    if (this.orbitalCount > 0) {
      this.orbitalAngle = (this.orbitalAngle + this.orbitalAngularSpeed * dt) % (Math.PI * 2);
    }

    if (this.isDashing) {
      this.dashTimer -= dt;
      this.vx = this.dashDirX * PLAYER_CONFIG.dashSpeed;
      this.vy = this.dashDirY * PLAYER_CONFIG.dashSpeed;
      if (this.dashTimer <= 0) {
        this.isDashing = false;
        this.vx *= 0.45;
        this.vy *= 0.45;
      }
    } else {
      const targetVx = moveX * this.moveSpeed;
      const targetVy = moveY * this.moveSpeed;
      const hasInput = Math.abs(moveX) > 0.01 || Math.abs(moveY) > 0.01;
      const rate = hasInput ? PLAYER_CONFIG.acceleration : PLAYER_CONFIG.friction;
      const factor = 1 - Math.exp(-rate * dt);

      this.vx += (targetVx - this.vx) * factor;
      this.vy += (targetVy - this.vy) * factor;

      if (hasInput) {
        const desiredFacing = Math.atan2(moveY, moveX);
        this.facingAngle += wrapAngleDiff(desiredFacing, this.facingAngle) * (1 - Math.exp(-16 * dt));
      } else if (this.hasTarget) {
        this.facingAngle += wrapAngleDiff(this.aimAngle, this.facingAngle) * (1 - Math.exp(-10 * dt));
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const pad = ARENA_CONFIG.wallPadding + this.radius;
    this.x = clamp(this.x, pad, ARENA_CONFIG.width - pad);
    this.y = clamp(this.y, pad, ARENA_CONFIG.height - pad);

    const speedMag = Math.hypot(this.vx, this.vy);
    this.isMoving = speedMag > 20;
    if (this.isMoving) {
      this.walkPhase += (speedMag / 54) * dt * Math.PI;
    }

    this.updateCloakMotion(dt, speedMag);
  }

  public updateCloakIdle(dt: number): void {
    this.isMoving = false;
    this.updateCloakMotion(dt, 0);
  }

  private updateCloakMotion(dt: number, speedMag: number): void {
    // Cloak sprite billows softly in idle cave breeze and vigorously when striding or dashing
    const billowRate = this.isDashing ? 16 : speedMag > 25 ? 8.5 : 3.2;
    this.cloakPhase += dt * billowRate;

    // Cloak lags slightly behind movement/facing direction for natural heavy cloth inertia
    const trailTarget =
      speedMag > 30 ? Math.atan2(this.vy, this.vx) : this.facingAngle;
    const lagRate = this.isDashing ? 14 : speedMag > 30 ? 7.5 : 5.0;
    this.cloakAngle += wrapAngleDiff(trailTarget, this.cloakAngle) * (1 - Math.exp(-lagRate * dt));
  }

  public takeDamage(amount: number): boolean {
    if (this.invulnTimer > 0 || this.hp <= 0) {
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = PLAYER_CONFIG.postHitInvuln;
    this.hitFlashTimer = 0.14;
    return true;
  }

  public addXp(rawAmount: number): LevelUpResult {
    const gained = Math.max(1, Math.round(rawAmount * this.xpMultiplier));
    this.xp += gained;
    let levelsGained = 0;

    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      levelsGained += 1;
      this.xpToNext = Math.round(
        PLAYER_CONFIG.baseXpToLevel * Math.pow(PLAYER_CONFIG.xpLevelGrowth, this.level - 1)
      );
      this.hp = Math.min(this.maxHp, this.hp + 8);
    }

    return {
      leveledUp: levelsGained > 0,
      levelsGained,
    };
  }
}
