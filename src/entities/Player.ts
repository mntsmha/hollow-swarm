import { UpgradeId, clamp, normalize } from '../core/types';
import { ARENA_CONFIG, PLAYER_CONFIG } from '../data/config';
import { ORBITAL_WISP_CONFIG, WEAPONS } from '../data/weapons';

export interface LevelUpResult {
  leveledUp: boolean;
  levelsGained: number;
}

export interface CloakNode {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
}

export type MeleePhase = 'idle' | 'anticipation' | 'swing' | 'followthrough';

const CLOAK_NODE_COUNT = 7;
const CLOAK_SEG_LEN = 6.6;

export const MELEE_ANTICIPATION_DURATION = 0.045;
export const MELEE_SWING_DURATION = 0.11;
export const MELEE_FOLLOWTHROUGH_DURATION = 0.12;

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
  public moveAngle = 0;
  public bodyAngle = 0;
  public aimAngle = 0;
  public hasTarget = false;
  public targetX = 0;
  public targetY = 0;
  public walkPhase = 0;
  public strideAmount = 0;
  public isMoving = false;
  public muzzleRecoil = 0;

  // Multi-joint Verlet cloth cloak ribbon trailing behind shoulders
  public readonly cloakNodes: CloakNode[] = [];
  public cloakAngle = 0;
  public cloakPhase = 0;

  // 3-Phase anchored melee scythe animation (anticipation -> active swing -> follow-through)
  public meleePhase: MeleePhase = 'idle';
  public meleePhaseElapsed = 0;
  public meleePhaseDuration = 0;
  public meleeSpeedScale = 1;
  public weaponSwingDir: 1 | -1 = 1;
  public meleeAimAngle = 0;
  public pendingStrikeRelease = false;

  // Dash state
  public isDashing = false;
  public dashTimer = 0;
  public dashCooldownTimer = 0;
  public dashDirX = 1;
  public dashDirY = 0;
  public dashTrailId = 0;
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
    this.moveAngle = this.facingAngle;
    this.bodyAngle = this.facingAngle;

    for (let i = 0; i < CLOAK_NODE_COUNT; i++) {
      const nx = startX - Math.cos(this.facingAngle) * (7 + i * CLOAK_SEG_LEN);
      const ny = startY - Math.sin(this.facingAngle) * (7 + i * CLOAK_SEG_LEN);
      this.cloakNodes.push({ x: nx, y: ny, prevX: nx, prevY: ny });
    }
  }

  public get meleePhaseProgress(): number {
    if (this.meleePhase === 'idle' || this.meleePhaseDuration <= 0.0001) return 0;
    return clamp(this.meleePhaseElapsed / this.meleePhaseDuration, 0, 1);
  }

  public startMeleeSwing(aimAngle: number): void {
    this.weaponSwingDir = this.weaponSwingDir === 1 ? -1 : 1;
    this.meleeAimAngle = aimAngle;
    // Compress 3-phase timing gracefully if Rapid Stinger accelerates attack speed
    const totalBase =
      MELEE_ANTICIPATION_DURATION + MELEE_SWING_DURATION + MELEE_FOLLOWTHROUGH_DURATION;
    const desiredWindow = 0.92 / Math.max(1, this.fireRate);
    this.meleeSpeedScale = clamp(totalBase / Math.max(0.12, desiredWindow), 1, 1.85);

    this.meleePhase = 'anticipation';
    this.meleePhaseElapsed = 0;
    this.meleePhaseDuration = MELEE_ANTICIPATION_DURATION / this.meleeSpeedScale;
    this.pendingStrikeRelease = false;
  }

  public consumeStrikeRelease(): boolean {
    if (this.pendingStrikeRelease) {
      this.pendingStrikeRelease = false;
      return true;
    }
    return false;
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
    this.dashTrailId += 1;
    this.facingAngle = Math.atan2(dir.y, dir.x);
    this.moveAngle = this.facingAngle;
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

    this.updateMeleeState(dt);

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
        this.moveAngle += wrapAngleDiff(desiredFacing, this.moveAngle) * (1 - Math.exp(-18 * dt));
      } else if (this.hasTarget) {
        this.facingAngle += wrapAngleDiff(this.aimAngle, this.facingAngle) * (1 - Math.exp(-11 * dt));
        this.moveAngle += wrapAngleDiff(this.aimAngle, this.moveAngle) * (1 - Math.exp(-8 * dt));
      }
    }

    // Upper torso & anchored scythe always rotate seamlessly toward combat aim so weapon never detaches
    const desiredBodyAngle =
      this.meleePhase !== 'idle'
        ? this.meleeAimAngle
        : this.hasTarget
          ? this.aimAngle
          : this.facingAngle;
    const bodyTurnRate = this.meleePhase === 'swing' ? 32 : this.hasTarget ? 22 : 14;
    this.bodyAngle +=
      wrapAngleDiff(desiredBodyAngle, this.bodyAngle) * (1 - Math.exp(-bodyTurnRate * dt));

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const pad = ARENA_CONFIG.wallPadding + this.radius;
    this.x = clamp(this.x, pad, ARENA_CONFIG.width - pad);
    this.y = clamp(this.y, pad, ARENA_CONFIG.height - pad);

    const speedMag = Math.hypot(this.vx, this.vy);
    const targetStride = this.isDashing ? 0.35 : clamp(speedMag / Math.max(1, this.moveSpeed), 0, 1);
    this.strideAmount += (targetStride - this.strideAmount) * (1 - Math.exp(-14 * dt));
    this.isMoving = speedMag > 18;
    if (this.isMoving) {
      this.walkPhase += (speedMag / 34) * dt * Math.PI;
    }

    this.updateCloakMotion(dt, speedMag);
  }

  private updateMeleeState(dt: number): void {
    if (this.meleePhase === 'idle') return;

    this.meleePhaseElapsed += dt;

    if (this.meleePhase === 'anticipation') {
      if (this.hasTarget) {
        this.meleeAimAngle += wrapAngleDiff(this.aimAngle, this.meleeAimAngle) * (1 - Math.exp(-26 * dt));
      }
      if (this.meleePhaseElapsed >= this.meleePhaseDuration) {
        this.meleePhase = 'swing';
        this.meleePhaseElapsed -= this.meleePhaseDuration;
        this.meleePhaseDuration = MELEE_SWING_DURATION / this.meleeSpeedScale;
        this.muzzleRecoil = 1;
        this.pendingStrikeRelease = true;
      }
      return;
    }

    if (this.meleePhase === 'swing') {
      if (this.meleePhaseElapsed >= this.meleePhaseDuration) {
        this.meleePhase = 'followthrough';
        this.meleePhaseElapsed -= this.meleePhaseDuration;
        this.meleePhaseDuration = MELEE_FOLLOWTHROUGH_DURATION / this.meleeSpeedScale;
      }
      return;
    }

    if (this.meleePhase === 'followthrough') {
      if (this.meleePhaseElapsed >= this.meleePhaseDuration) {
        this.meleePhase = 'idle';
        this.meleePhaseElapsed = 0;
        this.meleePhaseDuration = 0;
      }
    }
  }

  public updateCloakIdle(dt: number): void {
    this.isMoving = false;
    this.strideAmount = 0;
    this.bodyAngle = this.facingAngle;
    this.moveAngle = this.facingAngle;
    this.updateCloakMotion(dt, 0);
  }

  private updateCloakMotion(dt: number, speedMag: number): void {
    const billowRate = this.isDashing ? 18 : speedMag > 25 ? 9.5 : 3.4;
    this.cloakPhase += dt * billowRate;

    const trailTarget =
      speedMag > 30 ? Math.atan2(this.vy, this.vx) : this.bodyAngle;
    const lagRate = this.isDashing ? 16 : speedMag > 30 ? 8.5 : 5.5;
    this.cloakAngle += wrapAngleDiff(trailTarget, this.cloakAngle) * (1 - Math.exp(-lagRate * dt));

    // Anchor node 0 firmly tucked beneath the Hunter's broad armored shoulders
    const backDirX = -Math.cos(this.bodyAngle);
    const backDirY = -Math.sin(this.bodyAngle);
    const anchorX = this.x + backDirX * 7.5;
    const anchorY = this.y + backDirY * 7.5;

    const root = this.cloakNodes[0];
    root.x = anchorX;
    root.y = anchorY;
    root.prevX = anchorX;
    root.prevY = anchorY;

    // Directional cave draft / slipstream behind movement or shoulders
    const slipX = speedMag > 25 ? -this.vx / speedMag : backDirX;
    const slipY = speedMag > 25 ? -this.vy / speedMag : backDirY;
    const perpX = -slipY;
    const perpY = slipX;

    const damping = this.isDashing ? 0.88 : 0.78;
    const streamStrength = this.isDashing ? 740 : 120 + speedMag * 1.15;
    const flutterAmp = this.isDashing ? 95 : 42 + speedMag * 0.25;

    for (let i = 1; i < CLOAK_NODE_COUNT; i++) {
      const n = this.cloakNodes[i];
      const frac = i / (CLOAK_NODE_COUNT - 1);
      const vx = (n.x - n.prevX) * damping;
      const vy = (n.y - n.prevY) * damping;
      n.prevX = n.x;
      n.prevY = n.y;

      const flutter = Math.sin(this.cloakPhase * 1.55 - i * 0.82) * flutterAmp * frac;
      const fx = (slipX * streamStrength + perpX * flutter) * dt * dt * 16;
      const fy = (slipY * streamStrength + perpY * flutter) * dt * dt * 16;

      n.x += vx + fx;
      n.y += vy + fy;
    }

    // Distance constraint relaxation + collar alignment so cloak curves smoothly without kinking
    const idealNode1X = anchorX + backDirX * CLOAK_SEG_LEN;
    const idealNode1Y = anchorY + backDirY * CLOAK_SEG_LEN;
    const collarStiff = this.isDashing ? 0.36 : 0.26;
    this.cloakNodes[1].x += (idealNode1X - this.cloakNodes[1].x) * collarStiff;
    this.cloakNodes[1].y += (idealNode1Y - this.cloakNodes[1].y) * collarStiff;

    for (let iter = 0; iter < 4; iter++) {
      this.cloakNodes[0].x = anchorX;
      this.cloakNodes[0].y = anchorY;

      for (let i = 1; i < CLOAK_NODE_COUNT; i++) {
        const prev = this.cloakNodes[i - 1];
        const curr = this.cloakNodes[i];
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.0001) {
          curr.x = prev.x + backDirX * CLOAK_SEG_LEN;
          curr.y = prev.y + backDirY * CLOAK_SEG_LEN;
          continue;
        }
        const diff = (d - CLOAK_SEG_LEN) / d;
        if (i === 1) {
          curr.x -= dx * diff;
          curr.y -= dy * diff;
        } else {
          prev.x += dx * diff * 0.22;
          prev.y += dy * diff * 0.22;
          curr.x -= dx * diff * 0.78;
          curr.y -= dy * diff * 0.78;
        }
      }
    }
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
