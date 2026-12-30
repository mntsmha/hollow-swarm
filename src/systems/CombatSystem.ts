import { AudioEngine } from '../audio/AudioEngine';
import { Camera } from '../core/Camera';
import { GameLoop } from '../core/GameLoop';
import {
  ArenaBounds,
  WeaponInstance,
  angleBetween,
  clamp,
  dist,
  distSq,
  normalize,
  pointToSegmentDistSq,
  wrapAngleDiff,
} from '../core/types';
import { GAME_FEEL_CONFIG, PALETTE } from '../data/config';
import { WEAPONS } from '../data/weapons';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { AcidPuddle, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import { getRangedWeaponMuzzle } from './BrotatoArt';
import { ParticleSystem } from './ParticleSystem';

export interface CombatContext {
  time: number;
  bounds: ArenaBounds;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  acidPuddles: AcidPuddle[];
  xpGems: XpGem[];
  particles: ParticleSystem;
  camera: Camera;
  loop: GameLoop;
  audio: AudioEngine;
  onKill: () => void;
  onDamageDealt: (amount: number) => void;
}

/**
 * Multi-Weapon Combat System (up to 6 independent weapons):
 * - Strict separation between Melee (physical thrust / sweep / fast slash, ZERO projectiles)
 *   and Ranged (aim + recoil + projectile launch with origin-0 collision sweep).
 * - Respects untargetable states (burrowed Tunnel Burrowers, primed Kamikaze Drones).
 * - Supports Kamikaze Drone friendly-fire blast damaging nearby enemies!
 */
export class CombatSystem {
  public update(dt: number, ctx: CombatContext): void {
    this.updateWeapons(dt, ctx);
  }

  public damageEnemy(
    enemy: Enemy,
    amount: number,
    knockDirX: number,
    knockDirY: number,
    knockForce: number,
    ctx: CombatContext,
    color: string = PALETTE.white,
    scale = 1
  ): void {
    if (!enemy.isTargetable) return;

    const actualDamage = Math.max(1, Math.round(amount));
    const wasPrimedBefore = enemy.state === 'prime';
    const killed = enemy.takeDamage(actualDamage, knockDirX, knockDirY, knockForce);
    ctx.onDamageDealt(actualDamage);

    ctx.particles.spawnFloatingText(
      enemy.x,
      enemy.y - enemy.radius * 0.85,
      `${actualDamage}`,
      color,
      scale
    );
    ctx.particles.spawnHitDroplets(
      enemy.x,
      enemy.y,
      knockDirX,
      knockDirY,
      enemy.def.bodyColor,
      enemy.def.ichorColor
    );

    if (killed) {
      this.handleEnemyDeath(enemy, knockDirX, knockDirY, ctx);
    } else if (!wasPrimedBefore && enemy.state === 'prime') {
      // Kamikaze Drone just entered 0.55s self-destruct countdown upon lethal blow!
      ctx.audio.playDroneBeep(0);
    } else {
      ctx.audio.playHit(enemy.archetype === 'charger');
    }
  }

  public triggerProjectileSplash(
    x: number,
    y: number,
    radius: number,
    damage: number,
    knockback: number,
    style: 'ember' | 'venom',
    excludeEnemyId: number,
    ctx: CombatContext
  ): void {
    const splashColor = style === 'ember' ? PALETTE.ember : PALETTE.venom;
    const coreColor = style === 'ember' ? PALETTE.emberBright : PALETTE.venomBright;
    ctx.particles.spawnExplosion(x, y, radius, splashColor, coreColor);
    ctx.audio.playExplosion();
    ctx.camera.addTrauma(style === 'ember' ? 0.14 : 0.08);

    const splashDmg = Math.max(1, Math.round(damage * 0.72));
    for (let i = 0; i < ctx.enemies.length; i++) {
      const other = ctx.enemies[i];
      if (!other.isTargetable || other.id === excludeEnemyId) continue;
      const reach = radius + other.radius;
      if (distSq(x, y, other.x, other.y) <= reach * reach) {
        const away = normalize(other.x - x, other.y - y);
        const dirX = away.x === 0 && away.y === 0 ? 1 : away.x;
        const dirY = away.y;
        this.damageEnemy(
          other,
          splashDmg,
          dirX,
          dirY,
          knockback * 0.75,
          ctx,
          coreColor,
          1.05
        );
      }
    }
  }

  /**
   * Kamikaze Drone detonation:
   * - Deals heavy blast damage to the player if inside radius (dodgeable with Dash!).
   * - SMART MECHANIC: Also blasts and damages ALL nearby enemies inside the explosion radius!
   */
  public triggerDroneExplosion(
    x: number,
    y: number,
    radius: number,
    playerDamage: number,
    enemyDamage: number,
    xpValue: number,
    shardValue: number,
    sourceEnemyId: number,
    ctx: CombatContext,
    onPlayerDamaged: (amount: number, sourceX: number, sourceY: number) => void
  ): void {
    ctx.onKill();
    ctx.audio.playDroneExplode();
    ctx.camera.addTrauma(0.38);
    ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopHeavy);

    ctx.particles.spawnExplosion(x, y, radius, '#e63737', PALETTE.emberBright);
    ctx.particles.spawnScorchDecal(x, y, radius * 0.56);
    ctx.xpGems.push(new XpGem(x, y, xpValue, shardValue, 'medium'));

    // 1. Check player inside blast circle (respects Dash i-frames!)
    const { player, enemies } = ctx;
    const pReach = radius + player.radius * 0.52;
    if (distSq(x, y, player.x, player.y) <= pReach * pReach && !player.isInvulnerable) {
      if (player.takeDamage(playerDamage)) {
        onPlayerDamaged(playerDamage, x, y);
      }
    }

    // 2. Friendly-fire collateral blast to all nearby targetable enemies!
    for (let i = 0; i < enemies.length; i++) {
      const other = enemies[i];
      if (!other.isTargetable || other.id === sourceEnemyId) continue;
      const eReach = radius + other.radius;
      if (distSq(x, y, other.x, other.y) <= eReach * eReach) {
        const away = normalize(other.x - x, other.y - y);
        const dx = away.x === 0 && away.y === 0 ? 1 : away.x;
        this.damageEnemy(
          other,
          enemyDamage,
          dx,
          away.y,
          340,
          ctx,
          PALETTE.emberBright,
          1.18
        );
      }
    }
  }

  private handleEnemyDeath(
    enemy: Enemy,
    hitDirX: number,
    hitDirY: number,
    ctx: CombatContext
  ): void {
    ctx.onKill();
    ctx.particles.spawnEnemyDeathBurst(
      enemy.x,
      enemy.y,
      enemy.def.bodyColor,
      enemy.def.ichorColor,
      enemy.radius,
      hitDirX,
      hitDirY
    );
    ctx.audio.playEnemyDeath(enemy.archetype);

    ctx.xpGems.push(
      new XpGem(
        enemy.x,
        enemy.y,
        enemy.def.xpValue,
        enemy.def.shardValue,
        enemy.def.xpTier
      )
    );

    if (enemy.archetype === 'charger') {
      ctx.camera.addTrauma(0.26);
      ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopHeavy);
    } else {
      ctx.camera.addTrauma(0.045);
    }
  }

  private updateWeapons(dt: number, ctx: CombatContext): void {
    const { player, enemies } = ctx;

    // Update Grumpy Shroom's expressive eyes to glance at the closest active enemy
    let closestOverall: Enemy | null = null;
    let closestOverallDistSq = 460 * 460;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.isTargetable) continue;
      const dSq = distSq(player.x, player.y, e.x, e.y);
      if (dSq < closestOverallDistSq) {
        closestOverallDistSq = dSq;
        closestOverall = e;
      }
    }
    if (closestOverall) {
      const targetLook = angleBetween(player.x, player.y, closestOverall.x, closestOverall.y);
      player.lookAngle += wrapAngleDiff(targetLook, player.lookAngle) * (1 - Math.exp(-14 * dt));
    } else {
      player.lookAngle += wrapAngleDiff(player.facingAngle, player.lookAngle) * (1 - Math.exp(-10 * dt));
    }

    // Update each weapon slot independently (up to 6 slots!)
    for (let i = 0; i < player.weapons.length; i++) {
      const w = player.weapons[i];
      const def = WEAPONS[w.weaponId];

      if (w.cooldown > 0) {
        w.cooldown = Math.max(0, w.cooldown - dt);
      }
      if (w.recoil > 0) {
        w.recoil = Math.max(0, w.recoil - dt * 6.5);
      }

      const effectiveRange = player.getWeaponRange(w);
      const nearest = this.findNearestEnemyInRange(player.x, player.y, effectiveRange, enemies);

      if (nearest) {
        w.hasTarget = true;
        let desiredAngle: number;
        if (def.kind === 'ranged' && distSq(w.slotX, w.slotY, nearest.x, nearest.y) > 36 * 36) {
          desiredAngle = angleBetween(w.slotX, w.slotY, nearest.x, nearest.y);
        } else {
          desiredAngle =
            distSq(player.x, player.y, nearest.x, nearest.y) < 1
              ? player.facingAngle
              : angleBetween(player.x, player.y, nearest.x, nearest.y);
        }
        w.aimAngle += wrapAngleDiff(desiredAngle, w.aimAngle) * (1 - Math.exp(-22 * dt));
      } else {
        w.hasTarget = false;
        const restAngle = player.facingSign >= 0 ? 0 : Math.PI;
        w.aimAngle += wrapAngleDiff(restAngle, w.aimAngle) * (1 - Math.exp(-8 * dt));
      }

      if (def.kind === 'melee') {
        this.updateMeleeWeapon(dt, w, nearest, effectiveRange, ctx);
      } else {
        this.updateRangedWeapon(w, nearest, effectiveRange, ctx);
      }
    }
  }

  private findNearestEnemyInRange(
    px: number,
    py: number,
    range: number,
    enemies: Enemy[]
  ): Enemy | null {
    let best: Enemy | null = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.isTargetable) continue;
      const dSq = distSq(px, py, e.x, e.y);
      const maxReach = range + e.radius;
      if (dSq <= maxReach * maxReach && dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }

    return best;
  }

  /**
   * Pure Melee Weapon State Machine (Thrust / Sweep / Fast Slash).
   * STRICT RULE: NEVER creates any projectiles or fireballs!
   */
  private updateMeleeWeapon(
    dt: number,
    w: WeaponInstance,
    nearest: Enemy | null,
    effectiveRange: number,
    ctx: CombatContext
  ): void {
    const def = WEAPONS[w.weaponId];
    const { player } = ctx;

    // Trigger melee attack ONLY when idle, off cooldown, and an enemy is strictly within melee range
    if (w.animPhase === 'idle' && w.cooldown <= 0 && nearest) {
      w.cooldown = player.getWeaponCooldown(w);
      w.hitEnemyIds.clear();
      w.attackReach = effectiveRange;
      w.sweepDir = w.sweepDir === 1 ? -1 : 1;

      const dSq = distSq(player.x, player.y, nearest.x, nearest.y);
      w.attackAngle =
        dSq < 1 ? player.facingAngle : angleBetween(player.x, player.y, nearest.x, nearest.y);
      w.aimAngle = w.attackAngle;

      const speedScale = clamp(player.attackSpeedMult, 1, 2.0);
      w.animPhase = 'windup';
      w.animElapsed = 0;
      w.animDuration =
        (def.meleeStyle === 'slash' ? 0.02 : def.meleeStyle === 'thrust' ? 0.028 : 0.036) /
        speedScale;
      return;
    }

    if (w.animPhase === 'idle') return;

    w.animElapsed += dt;
    const speedScale = clamp(player.attackSpeedMult, 1, 2.0);

    if (w.animPhase === 'windup') {
      if (w.animElapsed >= w.animDuration) {
        w.animPhase = 'active';
        w.animElapsed = 0;
        w.animDuration =
          (def.meleeStyle === 'slash' ? 0.085 : def.meleeStyle === 'thrust' ? 0.1 : 0.13) /
          speedScale;

        // Crisp melee-only visual & audio feedback (ZERO projectiles!)
        ctx.audio.playMeleeSwing(def.meleeStyle ?? 'thrust');

        if (def.meleeStyle === 'thrust') {
          const tipX = player.x + Math.cos(w.attackAngle) * w.attackReach;
          const tipY = player.y + Math.sin(w.attackAngle) * w.attackReach;
          ctx.particles.spawnThrustStreak(
            player.x + Math.cos(w.attackAngle) * 16,
            player.y + Math.sin(w.attackAngle) * 16,
            tipX,
            tipY,
            PALETTE.white
          );
        } else {
          const isClaw = def.meleeStyle === 'slash';
          ctx.particles.spawnSlashArc(
            player.x,
            player.y,
            w.attackAngle,
            w.attackReach,
            def.meleeArcSpan ?? Math.PI * 0.85,
            isClaw ? '#ffdbe3' : PALETTE.warmBone,
            w.sweepDir,
            isClaw ? 'slash' : 'sweep'
          );
        }

        // Immediate frame-0 melee hit check so point-blank enemies take damage instantaneously!
        this.applyMeleeHitbox(w, 0.4, ctx);
      }
      return;
    }

    if (w.animPhase === 'active') {
      const progress = clamp(w.animElapsed / Math.max(0.001, w.animDuration), 0, 1);
      this.applyMeleeHitbox(w, progress, ctx);

      if (w.animElapsed >= w.animDuration) {
        w.animPhase = 'recover';
        w.animElapsed = 0;
        w.animDuration =
          (def.meleeStyle === 'slash' ? 0.07 : def.meleeStyle === 'thrust' ? 0.13 : 0.12) /
          speedScale;
      }
      return;
    }

    if (w.animPhase === 'recover') {
      if (w.animElapsed >= w.animDuration) {
        w.animPhase = 'idle';
        w.animElapsed = 0;
        w.animDuration = 0;
      }
    }
  }

  /**
   * POINT-BLANK-SAFE Melee Collision:
   * - Always checks from PLAYER CENTER (distance = 0) to weapon tip!
   * - Includes an unconditional point-blank safety circle around the player
   *   (`player.radius + weaponHitWidth + enemy.radius`) so any enemy hugging the player
   *   is guaranteed 100% to be hit and knocked cleanly backward!
   */
  private applyMeleeHitbox(w: WeaponInstance, progress: number, ctx: CombatContext): void {
    const def = WEAPONS[w.weaponId];
    const { player, enemies } = ctx;
    const damage = player.getWeaponDamage(w);
    const hitWidth = def.meleeHitWidth ?? 24;
    const cos = Math.cos(w.attackAngle);
    const sin = Math.sin(w.attackAngle);

    // Point-blank safety circle radius around player center
    const pointBlankBase = player.radius + hitWidth;

    if (def.meleeStyle === 'thrust') {
      const currentReach = Math.max(player.radius + 26, w.attackReach * clamp(progress * 1.15, 0.35, 1));
      const tipX = player.x + cos * currentReach;
      const tipY = player.y + sin * currentReach;

      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.isTargetable || w.hitEnemyIds.has(e.id)) continue;

        // 1. Unconditional point-blank safety circle around player center
        const pbR = pointBlankBase + e.radius;
        const dPlayerSq = distSq(player.x, player.y, e.x, e.y);
        let hit = dPlayerSq <= pbR * pbR;

        // 2. Full thrust segment strictly starting at player center (distance = 0) -> spear tip
        if (!hit) {
          const seg = pointToSegmentDistSq(e.x, e.y, player.x, player.y, tipX, tipY);
          const segR = hitWidth + e.radius;
          hit = seg.distSq <= segR * segR;
        }

        if (hit) {
          w.hitEnemyIds.add(e.id);
          const away = normalize(e.x - player.x, e.y - player.y);
          const kx = away.x === 0 && away.y === 0 ? cos : away.x * 0.55 + cos * 0.45;
          const ky = away.x === 0 && away.y === 0 ? sin : away.y * 0.55 + sin * 0.45;
          const kn = normalize(kx, ky);
          this.damageEnemy(e, damage, kn.x, kn.y, def.knockback, ctx, PALETTE.white, 1.05);
        }
      }
      return;
    }

    // Sweep (Bone Scythe) & Fast Slash (Fast Claw)
    const halfArc = (def.meleeArcSpan ?? Math.PI * 0.85) * 0.5;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.isTargetable || w.hitEnemyIds.has(e.id)) continue;

      const d = dist(player.x, player.y, e.x, e.y);
      const maxReach = w.attackReach + e.radius;
      if (d > maxReach) continue;

      // 1. Unconditional point-blank safety circle around player center (distance = 0 -> player.radius + hitWidth)
      let hit = d <= pointBlankBase + e.radius;

      // 2. Wide melee arc check with angular padding for enemy radius
      if (!hit) {
        const angToEnemy = angleBetween(player.x, player.y, e.x, e.y);
        const diff = Math.abs(wrapAngleDiff(angToEnemy, w.attackAngle));
        const radiusPad = Math.asin(clamp(e.radius / Math.max(1, d), 0, 1));
        hit = diff <= halfArc + radiusPad;
      }

      if (hit) {
        w.hitEnemyIds.add(e.id);
        const away = normalize(e.x - player.x, e.y - player.y);
        const kn =
          away.x === 0 && away.y === 0 ? { x: cos, y: sin } : away;
        this.damageEnemy(e, damage, kn.x, kn.y, def.knockback, ctx, PALETTE.white, 1.08);
      }
    }
  }

  /**
   * Pure Ranged Weapon Handler (Ember Launcher, Spine Shooter, Venom Wand):
   * - Computes exact world-space barrel muzzle from orbital slot + aim angle + bob.
   * - Spawns projectiles directly from the weapon muzzle with crisp muzzle flash & recoil.
   * - Passes player center for Frame-1 Player->Muzzle collision sweep so hugging enemies NEVER miss!
   */
  private updateRangedWeapon(
    w: WeaponInstance,
    nearest: Enemy | null,
    _effectiveRange: number,
    ctx: CombatContext
  ): void {
    if (!nearest || w.cooldown > 0) return;

    const def = WEAPONS[w.weaponId];
    const { player, projectiles } = ctx;

    w.cooldown = player.getWeaponCooldown(w);
    w.recoil = 1;

    let fireAngle: number;
    if (distSq(w.slotX, w.slotY, nearest.x, nearest.y) > 36 * 36) {
      fireAngle = angleBetween(w.slotX, w.slotY, nearest.x, nearest.y);
    } else {
      const dSq = distSq(player.x, player.y, nearest.x, nearest.y);
      fireAngle =
        dSq < 1 ? player.facingAngle : angleBetween(player.x, player.y, nearest.x, nearest.y);
    }
    w.aimAngle = fireAngle;

    const cos = Math.cos(fireAngle);
    const sin = Math.sin(fireAngle);
    const speed = (def.projectileSpeed ?? 620) * player.projectileSpeedMult;
    const damage = player.getWeaponDamage(w);
    const style = def.projectileStyle ?? 'spine';

    // Exact barrel tip of the orbiting ranged weapon!
    const muzzle = getRangedWeaponMuzzle(w, ctx.time, fireAngle);

    projectiles.push(
      new Projectile({
        owner: 'player',
        style,
        x: muzzle.x,
        y: muzzle.y,
        pointBlankStartX: player.x,
        pointBlankStartY: player.y,
        vx: cos * speed,
        vy: sin * speed,
        radius: def.projectileRadius ?? 7,
        damage,
        knockback: def.knockback,
        lifetime: (def.projectileLifetime ?? 0.65) * player.rangeMult,
        pierce: player.bonusPierce,
        splashRadius: def.splashRadius ? def.splashRadius * (1 + (w.tier - 1) * 0.1) : 0,
        colorCore: def.colorCore ?? PALETTE.white,
        colorGlow: def.colorGlow ?? def.accentColor,
      })
    );

    if (style === 'ember' || style === 'spine' || style === 'venom') {
      ctx.particles.spawnMuzzleFlash(muzzle.x, muzzle.y, cos, sin, style);
    }

    ctx.audio.playRangedShot(style);
    ctx.camera.addTrauma(style === 'ember' ? 0.032 : 0.015, -cos, -sin);
  }
}
