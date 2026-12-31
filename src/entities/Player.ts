import {
  ActivePowerUpBadge,
  ArenaBounds,
  HeroId,
  PlayerVariant,
  StarterWeaponId,
  UpgradeId,
  WeaponId,
  WeaponInstance,
  clamp,
  normalize,
  wrapAngleDiff,
} from '../core/types';
import { COOP_CONFIG, PLAYER_CONFIG, POWERUP_CONFIG } from '../data/config';
import { HEROES } from '../data/heroes';
import { ComputedMetaBonuses } from '../data/metaUpgrades';
import { WEAPONS, getWeaponTierCooldown, getWeaponTierDamage } from '../data/weapons';

export interface LevelUpResult {
  leveledUp: boolean;
  levelsGained: number;
}

export interface PlayerInitOptions {
  heroId?: HeroId;
  starterWeapon?: StarterWeaponId;
  metaBonuses?: ComputedMetaBonuses;
}

let nextWeaponUid = 1;

export class Player {
  public readonly playerId: 1 | 2;
  public readonly variant: PlayerVariant;
  public heroId: HeroId = 'classic';

  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public radius: number = PLAYER_CONFIG.radius;

  public hp: number = PLAYER_CONFIG.maxHp;
  public maxHp: number = PLAYER_CONFIG.maxHp;
  public invulnTimer = 0;
  public hitFlashTimer = 0;

  // Permanent Meta-Progression + Hero stats (v0.9)
  public metaDamageMult = 1;
  public metaSpeedMult = 1;
  public metaDashCdMult = 1;
  public revivesRemaining = 0;

  // Power-up states (v0.8 — Stealth completely untouched!)
  public stealthTimer = 0;
  public shieldTimer = 0;
  public shieldHits = 0;
  public cloneTimer = 0;

  // Co-op Downed / Revive state (v0.8)
  public downed = false;
  public reviveProgress = 0;

  public xp = 0;
  public xpToNext: number = PLAYER_CONFIG.baseXpToLevel;
  public level = 1;
  public shards = 0;

  // Brotato-style 2.5D character locomotion & expressive look state
  public facingSign: 1 | -1 = 1;
  public facingAngle = 0;
  public lookAngle = 0;
  public walkPhase = 0;
  public strideAmount = 0;
  public isMoving = false;
  public stepDustTimer = 0;

  // Dash state (+ Swift Spore toxic trail timer)
  public isDashing = false;
  public dashTimer = 0;
  public dashCooldownTimer = 0;
  public dashDirX = 1;
  public dashDirY = 0;
  public afterimageTimer = 0;
  public dashTrailSpawnTimer = 0;

  // Multi-Weapon Slots (up to 6 weapons arranged in a clean ring around the Shroom)
  public readonly weapons: WeaponInstance[] = [];

  // Upgrades & Stat Multipliers
  public readonly upgrades = new Map<UpgradeId, number>();

  constructor(
    startX: number,
    startY: number,
    variant: PlayerVariant = 'host',
    playerId: 1 | 2 = 1,
    opts?: PlayerInitOptions
  ) {
    this.playerId = playerId;
    this.variant = variant;
    this.x = startX;
    this.y = startY;

    this.heroId = opts?.heroId ?? 'classic';
    const heroDef = HEROES[this.heroId];
    const meta = opts?.metaBonuses;

    if (meta) {
      this.metaDamageMult = meta.damageMult;
      this.metaSpeedMult = meta.moveSpeedMult;
      this.metaDashCdMult = meta.dashCooldownMult;
      this.revivesRemaining = meta.extraRevives;
      this.shards = meta.startingShards;
    }

    this.maxHp = Math.max(50, PLAYER_CONFIG.maxHp + heroDef.maxHpBonus + (meta?.maxHpBonus ?? 0));
    this.hp = this.maxHp;

    const starter: StarterWeaponId = opts?.starterWeapon ?? 'spine_shooter';
    this.addWeapon(starter, 1);
    this.updateWeaponSlots();
  }

  public get heroDef() {
    return HEROES[this.heroId];
  }

  public getUpgradeStacks(id: UpgradeId): number {
    return this.upgrades.get(id) ?? 0;
  }

  public get attackSpeedMult(): number {
    const atk = this.getUpgradeStacks('attack_speed');
    const reach = this.getUpgradeStacks('reach_boost');
    const allDmg = this.getUpgradeStacks('all_damage');
    const lvlBonus = (this.level - 1) * 0.04;
    return Math.max(0.55, 1 + atk * 0.15 + reach * 0.1 - allDmg * 0.05 + lvlBonus);
  }

  public get meleeDamageMult(): number {
    const mp = this.getUpgradeStacks('melee_power');
    const ad = this.getUpgradeStacks('all_damage');
    const lvl = 1 + (this.level - 1) * 0.08;
    return (1 + mp * 0.25 + ad * 0.2) * lvl * this.metaDamageMult;
  }

  public get rangedDamageMult(): number {
    const rp = this.getUpgradeStacks('ranged_power');
    const ad = this.getUpgradeStacks('all_damage');
    const lvl = 1 + (this.level - 1) * 0.08;
    return (1 + rp * 0.25 + ad * 0.2) * lvl * this.metaDamageMult;
  }

  public get rangeMult(): number {
    return 1 + this.getUpgradeStacks('reach_boost') * 0.15;
  }

  public get bonusPierce(): number {
    return this.getUpgradeStacks('piercing_shots');
  }

  public get projectileSpeedMult(): number {
    return 1 + this.getUpgradeStacks('piercing_shots') * 0.12;
  }

  // Optional Host-synced overrides for accurate Guest Client-Side Prediction
  public predictedMoveSpeed: number | null = null;
  public predictedDashCooldown: number | null = null;

  public get moveSpeed(): number {
    if (this.predictedMoveSpeed !== null) {
      return this.predictedMoveSpeed;
    }
    const swift = this.getUpgradeStacks('swift_legs');
    const heavy = this.getUpgradeStacks('melee_power');
    const lvlBonus = Math.min(0.2, (this.level - 1) * 0.025);
    return (
      PLAYER_CONFIG.moveSpeed *
      this.heroDef.moveSpeedMult *
      this.metaSpeedMult *
      Math.max(0.72, 1 + swift * 0.14 - heavy * 0.04 + lvlBonus)
    );
  }

  public get dashCooldownDuration(): number {
    if (this.predictedDashCooldown !== null) {
      return this.predictedDashCooldown;
    }
    const swift = this.getUpgradeStacks('swift_legs');
    return Math.max(
      0.38,
      PLAYER_CONFIG.dashCooldown *
        this.heroDef.dashCooldownMult *
        this.metaDashCdMult *
        Math.pow(0.85, swift)
    );
  }

  public get dashCooldownRatio(): number {
    if (this.dashCooldownTimer <= 0) return 1;
    return clamp(1 - this.dashCooldownTimer / this.dashCooldownDuration, 0, 1);
  }

  public get magnetRadius(): number {
    const mag = this.getUpgradeStacks('shard_magnet');
    return PLAYER_CONFIG.baseMagnetRadius * (1 + mag * 0.5);
  }

  public get xpAndShardMult(): number {
    const mag = this.getUpgradeStacks('shard_magnet');
    return 1 + mag * 0.2;
  }

  public get isInvulnerable(): boolean {
    return this.invulnTimer > 0 || this.downed;
  }

  public get isAlive(): boolean {
    return !this.downed && this.hp > 0;
  }

  public get isStealthed(): boolean {
    return this.stealthTimer > 0 && !this.downed;
  }

  public get hasShield(): boolean {
    return this.shieldTimer > 0 && this.shieldHits > 0 && !this.downed;
  }

  public activateStealth(): void {
    this.stealthTimer = POWERUP_CONFIG.stealthDuration;
  }

  public activateShield(): void {
    this.shieldTimer = POWERUP_CONFIG.shieldDuration;
    this.shieldHits = POWERUP_CONFIG.shieldMaxHits;
  }

  public tryBlockWithShield(): boolean {
    if (!this.hasShield || this.invulnTimer > 0) return false;
    this.shieldHits = Math.max(0, this.shieldHits - 1);
    if (this.shieldHits <= 0) {
      this.shieldTimer = 0;
    }
    this.invulnTimer = 0.36;
    return true;
  }

  /**
   * Permanent Meta-Progression 1x Run Revive: saves the player from lethal damage once per run!
   */
  public tryAutoRevive(): boolean {
    if (this.revivesRemaining <= 0) return false;
    this.revivesRemaining -= 1;
    this.downed = false;
    this.hp = Math.max(1, Math.round(this.maxHp * 0.5));
    this.invulnTimer = 1.9;
    this.hitFlashTimer = 0.16;
    return true;
  }

  public enterDowned(): void {
    this.hp = 0;
    this.downed = true;
    this.reviveProgress = 0;
    this.vx = 0;
    this.vy = 0;
    this.isDashing = false;
    this.stealthTimer = 0;
    this.shieldTimer = 0;
    this.shieldHits = 0;
  }

  public completeRevive(): void {
    this.downed = false;
    this.reviveProgress = 0;
    this.hp = Math.max(1, Math.round(this.maxHp * COOP_CONFIG.reviveHpFraction));
    this.invulnTimer = 1.6;
    this.hitFlashTimer = 0.14;
  }

  public clearPowerUps(): void {
    this.stealthTimer = 0;
    this.shieldTimer = 0;
    this.shieldHits = 0;
    this.cloneTimer = 0;
  }

  public getActivePowerUpBadges(): ActivePowerUpBadge[] {
    const badges: ActivePowerUpBadge[] = [];
    if (this.shieldTimer > 0 && this.shieldHits > 0) {
      badges.push({
        kind: 'shield',
        ratio: clamp(this.shieldTimer / POWERUP_CONFIG.shieldDuration, 0, 1),
        charges: this.shieldHits,
      });
    }
    if (this.stealthTimer > 0) {
      badges.push({
        kind: 'stealth',
        ratio: clamp(this.stealthTimer / POWERUP_CONFIG.stealthDuration, 0, 1),
      });
    }
    if (this.cloneTimer > 0) {
      badges.push({
        kind: 'clone',
        ratio: clamp(this.cloneTimer / POWERUP_CONFIG.cloneDuration, 0, 1),
      });
    }
    return badges;
  }

  public getWeaponDamage(inst: WeaponInstance): number {
    const def = WEAPONS[inst.weaponId];
    const tierDmg = getWeaponTierDamage(def, inst.tier);
    const mult = def.kind === 'melee' ? this.meleeDamageMult : this.rangedDamageMult;
    return Math.max(1, Math.round(tierDmg * mult));
  }

  public getWeaponCooldown(inst: WeaponInstance): number {
    const def = WEAPONS[inst.weaponId];
    const tierCd = getWeaponTierCooldown(def, inst.tier);
    return Math.max(0.14, tierCd / this.attackSpeedMult);
  }

  public getWeaponRange(inst: WeaponInstance): number {
    const def = WEAPONS[inst.weaponId];
    return Math.round(def.range * this.rangeMult);
  }

  public findMergeTarget(weaponId: WeaponId, tier: number): WeaponInstance | null {
    if (tier >= 4) return null;
    for (let i = 0; i < this.weapons.length; i++) {
      const w = this.weapons[i];
      if (w.weaponId === weaponId && w.tier === tier) {
        return w;
      }
    }
    return null;
  }

  public addWeapon(weaponId: WeaponId, tier = 1): WeaponInstance | null {
    if (this.weapons.length >= PLAYER_CONFIG.maxWeapons) {
      return null;
    }
    const initAngle = this.facingSign > 0 ? 0 : Math.PI;
    const inst: WeaponInstance = {
      uid: nextWeaponUid++,
      weaponId,
      tier: clamp(tier, 1, 4),
      cooldown: 0.15 + this.weapons.length * 0.08,
      aimAngle: initAngle,
      hasTarget: false,
      animPhase: 'idle',
      animElapsed: 0,
      animDuration: 0,
      attackAngle: initAngle,
      attackReach: WEAPONS[weaponId].range,
      attackTargetDist: WEAPONS[weaponId].range * 0.72,
      attackStartX: 0,
      attackStartY: 0,
      attackStartAngle: initAngle,
      sweepDir: this.weapons.length % 2 === 0 ? 1 : -1,
      recoil: 0,
      recoilVel: 0,
      muzzleFlashTimer: 0,
      hitEnemyIds: new Set<number>(),
      slotX: this.x,
      slotY: this.y,
      slotAngle: 0,
      orbitX: this.x,
      orbitY: this.y,
      orbitVx: 0,
      orbitVy: 0,
    };
    this.weapons.push(inst);
    this.updateWeaponSlots(0, true);
    return inst;
  }

  public acquireWeapon(weaponId: WeaponId, tier: number): 'added' | 'merged' | 'full' {
    if (this.weapons.length < PLAYER_CONFIG.maxWeapons) {
      this.addWeapon(weaponId, tier);
      return 'added';
    }
    const target = this.findMergeTarget(weaponId, tier);
    if (target && target.tier < 4) {
      target.tier += 1;
      return 'merged';
    }
    return 'full';
  }

  public sellWeapon(uid: number): number {
    if (this.weapons.length <= 1) return 0;
    const idx = this.weapons.findIndex((w) => w.uid === uid);
    if (idx === -1) return 0;
    const removed = this.weapons.splice(idx, 1)[0];
    this.updateWeaponSlots(0, true);
    const def = WEAPONS[removed.weaponId];
    return Math.max(8, Math.round(def.baseCost * removed.tier * 0.45));
  }

  public applyUpgrade(id: UpgradeId): number {
    const next = this.getUpgradeStacks(id) + 1;
    this.upgrades.set(id, next);

    if (id === 'max_hp') {
      this.maxHp += 20;
      this.hp = Math.min(this.maxHp, this.hp + 20);
    } else if (id === 'ranged_power') {
      this.maxHp = Math.max(40, this.maxHp - 5);
      this.hp = Math.min(this.maxHp, this.hp);
    } else if (id === 'heal_potion') {
      this.maxHp += 10;
      this.hp = Math.min(this.maxHp, this.hp + 45);
    }

    return next;
  }

  /**
   * Computes evenly-distributed orbit slots around the Shroom and integrates smooth
   * Brotato-style Spring-Follow Orbit inertia so weapons glide smoothly behind movement & dashes!
   */
  public updateWeaponSlots(dt = 0, snap = false): void {
    const count = this.weapons.length;
    if (count === 0) return;

    const rx = PLAYER_CONFIG.weaponRingRadiusX;
    const ry = PLAYER_CONFIG.weaponRingRadiusY;
    const stepDt = Math.min(dt, 0.05);
    const stiffness = 175;
    const damping = 22;
    const maxLag = 38;
    const maxLagSq = maxLag * maxLag;

    for (let i = 0; i < count; i++) {
      let angle: number;
      if (count === 1) {
        angle = 0;
      } else if (count === 2) {
        angle = i === 0 ? 0 : Math.PI;
      } else if (count === 3) {
        const angles3 = [-Math.PI * 0.16, Math.PI + Math.PI * 0.16, Math.PI * 0.5];
        angle = angles3[i];
      } else {
        const base = count === 4 ? -Math.PI * 0.25 : count === 6 ? -Math.PI / 6 : -Math.PI * 0.5;
        angle = base + (i * Math.PI * 2) / count;
      }

      const w = this.weapons[i];
      w.slotAngle = angle;
      w.slotX = this.x + Math.cos(angle) * rx;
      w.slotY = this.y + Math.sin(angle) * ry;

      if (snap || stepDt <= 0) {
        w.orbitX = w.slotX;
        w.orbitY = w.slotY;
        w.orbitVx = 0;
        w.orbitVy = 0;
      } else {
        const dx = w.slotX - w.orbitX;
        const dy = w.slotY - w.orbitY;
        // If teleported far away (e.g. wave start / reconnect), snap cleanly
        if (dx * dx + dy * dy > 220 * 220) {
          w.orbitX = w.slotX;
          w.orbitY = w.slotY;
          w.orbitVx = 0;
          w.orbitVy = 0;
        } else {
          w.orbitVx += (dx * stiffness - w.orbitVx * damping) * stepDt;
          w.orbitVy += (dy * stiffness - w.orbitVy * damping) * stepDt;
          w.orbitX += w.orbitVx * stepDt;
          w.orbitY += w.orbitVy * stepDt;

          const lagX = w.orbitX - w.slotX;
          const lagY = w.orbitY - w.slotY;
          const lagSq = lagX * lagX + lagY * lagY;
          if (lagSq > maxLagSq) {
            const inv = maxLag / Math.sqrt(lagSq);
            w.orbitX = w.slotX + lagX * inv;
            w.orbitY = w.slotY + lagY * inv;
          }
        }
      }
    }
  }

  public tryDash(moveX: number, moveY: number): boolean {
    if (this.downed || this.isDashing || this.dashCooldownTimer > 0) {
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
    if (Math.abs(dir.x) > 0.1) {
      this.facingSign = dir.x >= 0 ? 1 : -1;
    }
    this.invulnTimer = Math.max(this.invulnTimer, PLAYER_CONFIG.dashIFrames);
    this.afterimageTimer = 0;
    this.dashTrailSpawnTimer = 0;
    return true;
  }

  public clampToBounds(bounds: ArenaBounds): void {
    this.x = clamp(this.x, bounds.left + this.radius, bounds.right - this.radius);
    this.y = clamp(this.y, bounds.top + this.radius, bounds.bottom - this.radius);
  }

  public update(dt: number, moveX: number, moveY: number, bounds: ArenaBounds): boolean {
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }
    if (this.dashCooldownTimer > 0) {
      this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
    }
    if (this.stealthTimer > 0) {
      this.stealthTimer = Math.max(0, this.stealthTimer - dt);
    }
    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer <= 0) {
        this.shieldHits = 0;
      }
    }
    if (this.cloneTimer > 0) {
      this.cloneTimer = Math.max(0, this.cloneTimer - dt);
    }

    if (this.downed) {
      this.vx *= Math.exp(-12 * dt);
      this.vy *= Math.exp(-12 * dt);
      this.strideAmount *= Math.exp(-10 * dt);
      this.isMoving = false;
      this.clampToBounds(bounds);
      this.updateWeaponSlots(dt, false);
      return false;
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
        if (Math.abs(moveX) > 0.08) {
          this.facingSign = moveX >= 0 ? 1 : -1;
        }
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.clampToBounds(bounds);

    const speedMag = Math.hypot(this.vx, this.vy);
    const targetStride = this.isDashing ? 0.35 : clamp(speedMag / Math.max(1, this.moveSpeed), 0, 1);
    this.strideAmount += (targetStride - this.strideAmount) * (1 - Math.exp(-14 * dt));
    this.isMoving = speedMag > 22;

    let emitStepDust = false;
    if (this.isMoving && !this.isDashing) {
      this.walkPhase += (speedMag / 22) * dt * Math.PI * 0.72;
      this.stepDustTimer -= dt;
      if (this.stepDustTimer <= 0) {
        this.stepDustTimer = 0.14;
        emitStepDust = true;
      }
    } else {
      this.stepDustTimer = Math.min(this.stepDustTimer, 0.06);
    }

    this.updateWeaponSlots(dt, false);
    return emitStepDust;
  }

  public takeDamage(amount: number): number {
    if (this.invulnTimer > 0 || this.downed || this.hp <= 0) {
      return 0;
    }
    // Apply Armored Shroom's flat damage resistance cleanly!
    const reduced = Math.max(1, Math.round(amount * (1 - this.heroDef.damageResist)));
    this.hp = Math.max(0, this.hp - reduced);
    this.invulnTimer = PLAYER_CONFIG.postHitInvuln;
    this.hitFlashTimer = 0.11;
    return reduced;
  }

  public addXpAndShards(rawXp: number, rawShards: number): LevelUpResult {
    const mult = this.xpAndShardMult;
    const gainedXp = Math.max(1, Math.round(rawXp * mult));
    const gainedShards = rawShards > 0 ? Math.max(1, Math.round(rawShards * mult)) : 0;

    this.shards += gainedShards;
    this.xp += gainedXp;
    let levelsGained = 0;

    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      levelsGained += 1;
      this.xpToNext = Math.round(
        PLAYER_CONFIG.baseXpToLevel * Math.pow(PLAYER_CONFIG.xpLevelGrowth, this.level - 1)
      );
      this.maxHp += 8;
      if (!this.downed) {
        this.hp = Math.min(this.maxHp, this.hp + 18);
      }
    }

    return {
      leveledUp: levelsGained > 0,
      levelsGained,
    };
  }
}
