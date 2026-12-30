import { AudioEngine } from '../audio/AudioEngine';
import { Camera } from '../core/Camera';
import { GameLoop } from '../core/GameLoop';
import {
  ArenaBounds,
  WeaponInstance,
  angleBetween,
  clamp,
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
  players: Player[];
  enemies: Enemy[];
  projectiles: Projectile[];
  acidPuddles: AcidPuddle[];
  xpGems: XpGem[];
  particles: ParticleSystem;
  camera: Camera;
  loop: GameLoop;
  audio: AudioEngine;
  onKill: () => void;
  onBossKilled?: (boss: Enemy) => void;
  onDamageDealt: (amount: number) => void;
  onNetVfx?: (
    kind: string,
    x: number,
    y: number,
    a?: number,
    b?: number,
    c?: number,
    s?: string
  ) => void;
}

/**
 * Multi-Weapon Combat System (v0.8):
 * - Supports Solo, 2-Player Co-op, and autonomous Shroom Clones identically!
 * - Squared-distance range & hitbox checks (zero unnecessary Math.sqrt).
 * - Strict separation between Melee (thrust/sweep/slash) and Ranged (barrel muzzle spawn).
 */
export class CombatSystem {
  public update(dt: number, ctx: CombatContext): void {
    for (let i = 0; i < ctx.players.length; i++) {
      const actor = ctx.players[i];
      if (!actor.isAlive) continue;
      this.updateActorWeapons(dt, actor, ctx);
    }
  }

  public updateActorWeapons(dt: number, actor: Player, ctx: CombatContext): void {
    const { enemies } = ctx;

    // Expressive eyes track closest targetable enemy
    let closestOverall: Enemy | null = null;
    let closestOverallDistSq = 460 * 460;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.isTargetable) continue;
      const dSq = distSq(actor.x, actor.y, e.x, e.y);
      if (dSq < closestOverallDistSq) {
        closestOverallDistSq = dSq;
        closestOverall = e;
      }
    }
    if (closestOverall) {
      const targetLook = angleBetween(actor.x, actor.y, closestOverall.x, closestOverall.y);
      actor.lookAngle += wrapAngleDiff(targetLook, actor.lookAngle) * (1 - Math.exp(-14 * dt));
    } else {
      actor.lookAngle += wrapAngleDiff(actor.facingAngle, actor.lookAngle) * (1 - Math.exp(-10 * dt));
    }

    for (let i = 0; i < actor.weapons.length; i++) {
      const w = actor.weapons[i];
      const def = WEAPONS[w.weaponId];

      if (w.cooldown > 0) {
        w.cooldown = Math.max(0, w.cooldown - dt);
      }
      if (w.recoil > 0) {
        w.recoil = Math.max(0, w.recoil - dt * 6.5);
      }

      const effectiveRange = actor.getWeaponRange(w);
      const nearest = this.findNearestEnemyInRange(actor.x, actor.y, effectiveRange, enemies);

      if (nearest) {
        w.hasTarget = true;
        let desiredAngle: number;
        if (def.kind === 'ranged' && distSq(w.slotX, w.slotY, nearest.x, nearest.y) > 36 * 36) {
          desiredAngle = angleBetween(w.slotX, w.slotY, nearest.x, nearest.y);
        } else {
          desiredAngle =
            distSq(actor.x, actor.y, nearest.x, nearest.y) < 1
              ? actor.facingAngle
              : angleBetween(actor.x, actor.y, nearest.x, nearest.y);
        }
        w.aimAngle += wrapAngleDiff(desiredAngle, w.aimAngle) * (1 - Math.exp(-22 * dt));
      } else {
        w.hasTarget = false;
        const restAngle = actor.facingSign >= 0 ? 0 : Math.PI;
        w.aimAngle += wrapAngleDiff(restAngle, w.aimAngle) * (1 - Math.exp(-8 * dt));
      }

      if (def.kind === 'melee') {
        this.updateMeleeWeapon(dt, actor, w, nearest, effectiveRange, ctx);
      } else {
        this.updateRangedWeapon(actor, w, nearest, effectiveRange, ctx);
      }
    }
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
      ctx.audio.playDroneBeep(0);
    } else {
      if (enemy.archetype === 'boss_brood_queen') {
        ctx.audio.playHit(true);
      } else {
        ctx.audio.playHit(enemy.archetype === 'charger');
      }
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
    ctx.onNetVfx?.('exp', x, y, radius, style === 'ember' ? 1 : 2);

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
    onPlayerHit: (target: Player, amount: number, sourceX: number, sourceY: number) => void
  ): void {
    ctx.onKill();
    ctx.audio.playDroneExplode();
    ctx.camera.addTrauma(0.36);
    ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopHeavy);

    ctx.particles.spawnExplosion(x, y, radius, '#e63737', PALETTE.emberBright);
    ctx.particles.spawnScorchDecal(x, y, radius * 0.45);
    ctx.xpGems.push(new XpGem(x, y, xpValue, shardValue, 'medium'));
    ctx.onNetVfx?.('exp', x, y, radius, 0);

    // 1. Check ALL living players inside blast circle (respects Shield & Dash i-frames!)
    for (let p = 0; p < ctx.players.length; p++) {
      const pl = ctx.players[p];
      if (!pl.isAlive || pl.isInvulnerable) continue;
      const pReach = radius + pl.radius * 0.52;
      if (distSq(x, y, pl.x, pl.y) <= pReach * pReach) {
        onPlayerHit(pl, playerDamage, x, y);
      }
    }

    // 2. Friendly-fire collateral blast to all nearby targetable enemies!
    const { enemies } = ctx;
    for (let i = 0; i < enemies.length; i++) {
      const other = enemies[i];
      if (!other.isTargetable || other.id === sourceEnemyId) continue;
      const eReach = radius + other.radius;
      if (distSq(x, y, other.x, other.y) <= eReach * eReach) {
        const away = normalize(other.x - x, other.y - y);
        const dx = away.x === 0 && away.y === 0 ? 1 : away.x;
        if (other.isBoss) {
          other.triggerBossArmorBreak(3.0);
          ctx.particles.spawnShockwave(other.x, other.y, other.radius + 38, PALETTE.amberBright, 4.5, 0.32, 'ground');
          ctx.particles.spawnFloatingText(other.x, other.y - other.radius - 16, '-25% ARMOR', PALETTE.amberBright, 1.35);
        }
        this.damageEnemy(
          other,
          other.isBoss ? Math.round(enemyDamage * 1.45) : enemyDamage,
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
    const archIdx =
      enemy.archetype === 'swarmer'
        ? 0
        : enemy.archetype === 'charger'
          ? 1
          : enemy.archetype === 'spitter'
            ? 2
            : enemy.archetype === 'burrower'
              ? 3
              : enemy.archetype === 'flyer'
                ? 4
                : enemy.archetype === 'drone'
                  ? 5
                  : 6;
    ctx.onNetVfx?.('die', enemy.x, enemy.y, archIdx);

    if (enemy.archetype === 'boss_brood_queen') {
      ctx.particles.spawnExplosion(enemy.x, enemy.y, 125, '#8f2956', PALETTE.amberBright);
      ctx.camera.addTrauma(0.55);
      ctx.loop.triggerHitStop(0.06);
      ctx.onBossKilled?.(enemy);
      return;
    }

    // Splitter Elite bursts into 3 very fast mini swarmers on death!
    if (enemy.eliteKind === 'splitter' && !enemy.isMiniSplitter) {
      for (let s = 0; s < 3; s++) {
        const a = (s * Math.PI * 2) / 3 + Math.random() * 0.4;
        const mx = enemy.x + Math.cos(a) * 20;
        const my = enemy.y + Math.sin(a) * 20;
        const mini = new Enemy('swarmer', mx, my, 0.72, 1.48, ctx.player.x, enemy.waveNumber);
        mini.isMiniSplitter = true;
        mini.radius = Math.max(10, Math.round(mini.radius * 0.76));
        mini.kbX = Math.cos(a) * 180;
        mini.kbY = Math.sin(a) * 180;
        ctx.enemies.push(mini);
      }
      ctx.particles.spawnShockwave(enemy.x, enemy.y, 58, '#8a4bc4', 3.5, 0.28, 'ground');
    }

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
      ctx.camera.addTrauma(0.24);
      ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopHeavy);
    } else {
      ctx.camera.addTrauma(0.04);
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

  private updateMeleeWeapon(
    dt: number,
    actor: Player,
    w: WeaponInstance,
    nearest: Enemy | null,
    effectiveRange: number,
    ctx: CombatContext
  ): void {
    const def = WEAPONS[w.weaponId];

    if (w.animPhase === 'idle' && w.cooldown <= 0 && nearest) {
      w.cooldown = actor.getWeaponCooldown(w);
      w.hitEnemyIds.clear();
      w.attackReach = effectiveRange;
      w.sweepDir = w.sweepDir === 1 ? -1 : 1;

      const dSq = distSq(actor.x, actor.y, nearest.x, nearest.y);
      w.attackAngle =
        dSq < 1 ? actor.facingAngle : angleBetween(actor.x, actor.y, nearest.x, nearest.y);
      w.aimAngle = w.attackAngle;

      const speedScale = clamp(actor.attackSpeedMult, 1, 2.0);
      w.animPhase = 'windup';
      w.animElapsed = 0;
      w.animDuration =
        (def.meleeStyle === 'slash' ? 0.02 : def.meleeStyle === 'thrust' ? 0.028 : 0.036) /
        speedScale;
      return;
    }

    if (w.animPhase === 'idle') return;

    w.animElapsed += dt;
    const speedScale = clamp(actor.attackSpeedMult, 1, 2.0);

    if (w.animPhase === 'windup') {
      if (w.animElapsed >= w.animDuration) {
        w.animPhase = 'active';
        w.animElapsed = 0;
        w.animDuration =
          (def.meleeStyle === 'slash' ? 0.085 : def.meleeStyle === 'thrust' ? 0.1 : 0.13) /
          speedScale;

        ctx.audio.playMeleeSwing(def.meleeStyle ?? 'thrust');

        if (def.meleeStyle === 'thrust') {
          const sx = actor.x + Math.cos(w.attackAngle) * 16;
          const sy = actor.y + Math.sin(w.attackAngle) * 16;
          const tipX = actor.x + Math.cos(w.attackAngle) * w.attackReach;
          const tipY = actor.y + Math.sin(w.attackAngle) * w.attackReach;
          ctx.particles.spawnThrustStreak(sx, sy, tipX, tipY, PALETTE.white);
          ctx.onNetVfx?.('thr', sx, sy, tipX, tipY);
        } else {
          const isClaw = def.meleeStyle === 'slash';
          const span = def.meleeArcSpan ?? Math.PI * 0.85;
          // Match Bone Scythe cutting crescent tightly to physical blade edge (zero overhanging outer line)
          const visualRadius = isClaw ? w.attackReach : Math.round(w.attackReach * 0.76);
          ctx.particles.spawnSlashArc(
            actor.x,
            actor.y,
            w.attackAngle,
            visualRadius,
            isClaw ? span : span * 0.86,
            isClaw ? '#ffdbe3' : '#ffffff',
            w.sweepDir,
            isClaw ? 'slash' : 'sweep'
          );
          ctx.onNetVfx?.(
            'sl',
            actor.x,
            actor.y,
            w.attackAngle,
            visualRadius,
            isClaw ? w.sweepDir * 2 : w.sweepDir
          );
        }

        this.applyMeleeHitbox(actor, w, 0.4, ctx);
      }
      return;
    }

    if (w.animPhase === 'active') {
      const progress = clamp(w.animElapsed / Math.max(0.001, w.animDuration), 0, 1);
      this.applyMeleeHitbox(actor, w, progress, ctx);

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

  private applyMeleeHitbox(
    actor: Player,
    w: WeaponInstance,
    progress: number,
    ctx: CombatContext
  ): void {
    const def = WEAPONS[w.weaponId];
    const { enemies } = ctx;
    const damage = actor.getWeaponDamage(w);
    const hitWidth = def.meleeHitWidth ?? 24;
    const cos = Math.cos(w.attackAngle);
    const sin = Math.sin(w.attackAngle);
    const pointBlankBase = actor.radius + hitWidth;

    if (def.meleeStyle === 'thrust') {
      const currentReach = Math.max(actor.radius + 26, w.attackReach * clamp(progress * 1.15, 0.35, 1));
      const tipX = actor.x + cos * currentReach;
      const tipY = actor.y + sin * currentReach;

      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.isTargetable || w.hitEnemyIds.has(e.id)) continue;

        const pbR = pointBlankBase + e.radius;
        const dPlayerSq = distSq(actor.x, actor.y, e.x, e.y);
        let hit = dPlayerSq <= pbR * pbR;

        if (!hit) {
          const seg = pointToSegmentDistSq(e.x, e.y, actor.x, actor.y, tipX, tipY);
          const segR = hitWidth + e.radius;
          hit = seg.distSq <= segR * segR;
        }

        if (hit) {
          w.hitEnemyIds.add(e.id);
          const away = normalize(e.x - actor.x, e.y - actor.y);
          const kx = away.x === 0 && away.y === 0 ? cos : away.x * 0.55 + cos * 0.45;
          const ky = away.x === 0 && away.y === 0 ? sin : away.y * 0.55 + sin * 0.45;
          const kn = normalize(kx, ky);
          this.damageEnemy(e, damage, kn.x, kn.y, def.knockback, ctx, PALETTE.white, 1.05);
        }
      }
      return;
    }

    const halfArc = (def.meleeArcSpan ?? Math.PI * 0.85) * 0.5;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.isTargetable || w.hitEnemyIds.has(e.id)) continue;

      const dSq = distSq(actor.x, actor.y, e.x, e.y);
      const maxReach = w.attackReach + e.radius;
      if (dSq > maxReach * maxReach) continue;

      const pbR = pointBlankBase + e.radius;
      let hit = dSq <= pbR * pbR;

      if (!hit) {
        const d = Math.sqrt(dSq);
        const angToEnemy = angleBetween(actor.x, actor.y, e.x, e.y);
        const diff = Math.abs(wrapAngleDiff(angToEnemy, w.attackAngle));
        const radiusPad = Math.asin(clamp(e.radius / Math.max(1, d), 0, 1));
        hit = diff <= halfArc + radiusPad;
      }

      if (hit) {
        w.hitEnemyIds.add(e.id);
        const away = normalize(e.x - actor.x, e.y - actor.y);
        const kn = away.x === 0 && away.y === 0 ? { x: cos, y: sin } : away;
        this.damageEnemy(e, damage, kn.x, kn.y, def.knockback, ctx, PALETTE.white, 1.08);
      }
    }
  }

  private updateRangedWeapon(
    actor: Player,
    w: WeaponInstance,
    nearest: Enemy | null,
    _effectiveRange: number,
    ctx: CombatContext
  ): void {
    if (!nearest || w.cooldown > 0) return;

    const def = WEAPONS[w.weaponId];
    const { projectiles } = ctx;

    w.cooldown = actor.getWeaponCooldown(w);
    w.recoil = 1;

    let fireAngle: number;
    if (distSq(w.slotX, w.slotY, nearest.x, nearest.y) > 36 * 36) {
      fireAngle = angleBetween(w.slotX, w.slotY, nearest.x, nearest.y);
    } else {
      const dSq = distSq(actor.x, actor.y, nearest.x, nearest.y);
      fireAngle =
        dSq < 1 ? actor.facingAngle : angleBetween(actor.x, actor.y, nearest.x, nearest.y);
    }
    w.aimAngle = fireAngle;

    const cos = Math.cos(fireAngle);
    const sin = Math.sin(fireAngle);
    const speed = (def.projectileSpeed ?? 620) * actor.projectileSpeedMult;
    const damage = actor.getWeaponDamage(w);
    const style = def.projectileStyle ?? 'spine';
    const muzzle = getRangedWeaponMuzzle(w, ctx.time, fireAngle);

    projectiles.push(
      new Projectile({
        owner: 'player',
        style,
        x: muzzle.x,
        y: muzzle.y,
        pointBlankStartX: actor.x,
        pointBlankStartY: actor.y,
        vx: cos * speed,
        vy: sin * speed,
        radius: def.projectileRadius ?? 7,
        damage,
        knockback: def.knockback,
        lifetime: (def.projectileLifetime ?? 0.65) * actor.rangeMult,
        pierce: actor.bonusPierce,
        splashRadius: def.splashRadius ? def.splashRadius * (1 + (w.tier - 1) * 0.1) : 0,
        colorCore: def.colorCore ?? PALETTE.white,
        colorGlow: def.colorGlow ?? def.accentColor,
      })
    );

    if (style === 'ember' || style === 'spine' || style === 'venom') {
      ctx.particles.spawnMuzzleFlash(muzzle.x, muzzle.y, cos, sin, style);
    }

    ctx.audio.playRangedShot(style);
    if (actor.playerId === ctx.player.playerId) {
      ctx.camera.addTrauma(style === 'ember' ? 0.032 : 0.015, -cos, -sin);
    }
  }
}
