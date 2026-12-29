import { AudioEngine } from '../audio/AudioEngine';
import { Camera } from '../core/Camera';
import { GameLoop } from '../core/GameLoop';
import { angleBetween, distSq, normalize } from '../core/types';
import { GAME_FEEL_CONFIG, PALETTE } from '../data/config';
import {
  EMBER_WAKE_CONFIG,
  ORBITAL_WISP_CONFIG,
  VOLATILE_ICHOR_CONFIG,
  WEAPONS,
} from '../data/weapons';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { AcidPuddle, FirePatch, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import { ParticleSystem } from './ParticleSystem';

export interface CombatContext {
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  firePatches: FirePatch[];
  acidPuddles: AcidPuddle[];
  xpGems: XpGem[];
  particles: ParticleSystem;
  camera: Camera;
  loop: GameLoop;
  audio: AudioEngine;
  onKill: () => void;
  onDamageDealt: (amount: number) => void;
}

export class CombatSystem {
  public update(dt: number, ctx: CombatContext): void {
    this.updateAutoAimAndFire(ctx);
    this.updateDashTrailsAndEmbers(dt, ctx);
    this.updateFirePatches(dt, ctx);
    this.updateOrbitalWisps(ctx);
  }

  public damageEnemy(
    enemy: Enemy,
    amount: number,
    knockDirX: number,
    knockDirY: number,
    knockForce: number,
    ctx: CombatContext,
    color: string = PALETTE.boneHighlight,
    scale = 1,
    explosionDepth = 0
  ): void {
    if (!enemy.alive) return;

    const actualDamage = Math.max(1, Math.round(amount));
    const killed = enemy.takeDamage(actualDamage, knockDirX, knockDirY, knockForce);
    ctx.onDamageDealt(actualDamage);

    ctx.particles.spawnFloatingText(
      enemy.x,
      enemy.y - enemy.radius * 0.7,
      `${actualDamage}`,
      color,
      scale
    );
    ctx.particles.spawnHitSparks(enemy.x, enemy.y, knockDirX, knockDirY, enemy.def.accentColor);

    if (killed) {
      this.handleEnemyDeath(enemy, ctx, explosionDepth);
    } else {
      ctx.audio.playHit(enemy.archetype === 'charger');
    }
  }

  private handleEnemyDeath(enemy: Enemy, ctx: CombatContext, explosionDepth: number): void {
    ctx.onKill();
    ctx.particles.spawnEnemyDeathBurst(
      enemy.x,
      enemy.y,
      enemy.def.accentColor,
      enemy.def.ichorColor,
      enemy.radius
    );
    ctx.audio.playEnemyDeath(enemy.archetype);

    ctx.xpGems.push(new XpGem(enemy.x, enemy.y, enemy.def.xpValue, enemy.def.xpTier));

    if (enemy.archetype === 'charger') {
      ctx.camera.addTrauma(0.32);
      ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopHeavy);
    } else {
      ctx.camera.addTrauma(0.06);
    }

    const ichorStacks = ctx.player.volatileIchorStacks;
    if (ichorStacks > 0 && explosionDepth < 2) {
      const blastRadius =
        VOLATILE_ICHOR_CONFIG.baseRadius + (ichorStacks - 1) * VOLATILE_ICHOR_CONFIG.radiusPerStack;
      const blastDamage = Math.round(
        (VOLATILE_ICHOR_CONFIG.baseDamage +
          (ichorStacks - 1) * VOLATILE_ICHOR_CONFIG.damagePerStack) *
          (1 + (ctx.player.level - 1) * 0.06)
      );

      ctx.particles.spawnExplosion(enemy.x, enemy.y, blastRadius, PALETTE.crimsonBright);
      ctx.audio.playExplosion();
      ctx.camera.addTrauma(0.24);
      ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopLight);

      for (let i = 0; i < ctx.enemies.length; i++) {
        const other = ctx.enemies[i];
        if (!other.alive || other.id === enemy.id) continue;
        const reach = blastRadius + other.radius;
        if (distSq(enemy.x, enemy.y, other.x, other.y) <= reach * reach) {
          const dir = normalize(other.x - enemy.x, other.y - enemy.y);
          this.damageEnemy(
            other,
            blastDamage,
            dir.x,
            dir.y,
            235,
            ctx,
            PALETTE.emberBright,
            1.16,
            explosionDepth + 1
          );
        }
      }
    }
  }

  private updateAutoAimAndFire(ctx: CombatContext): void {
    const { player, enemies } = ctx;
    const rangeSq = player.attackRange * player.attackRange;

    let nearest: Enemy | null = null;
    let bestDistSq = rangeSq;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      const dSq = distSq(player.x, player.y, e.x, e.y);
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        nearest = e;
      }
    }

    if (nearest) {
      player.hasTarget = true;
      player.targetX = nearest.x;
      player.targetY = nearest.y;
      player.aimAngle = angleBetween(player.x, player.y, nearest.x, nearest.y);

      if (player.fireCooldown <= 0) {
        this.firePrimaryVolley(ctx);
      }
    } else {
      player.hasTarget = false;
      player.aimAngle = player.facingAngle;
    }
  }

  private firePrimaryVolley(ctx: CombatContext): void {
    const { player, projectiles } = ctx;
    const weapon = WEAPONS.chitin_needle;
    const count = player.projectileCount;
    const spread = weapon.spreadAngle;
    const speed = player.projectileSpeed;
    const damage = player.weaponDamage;
    const pierce = player.pierceCount;

    player.fireCooldown = 1 / player.fireRate;
    player.triggerWeaponSwing();

    // Crisp sweeping slash flash synced with Hunter's curved scythe-needle strike
    ctx.particles.spawnSlashArc(
      player.x + Math.cos(player.aimAngle) * (player.radius + 14),
      player.y + Math.sin(player.aimAngle) * (player.radius + 14),
      player.aimAngle,
      pierce > 0 ? PALETTE.emberBright : PALETTE.boneHighlight,
      player.weaponSwingDir
    );

    const startOffset = -((count - 1) * spread) * 0.5;
    for (let i = 0; i < count; i++) {
      const angle = player.aimAngle + startOffset + i * spread;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const spawnDist = player.radius + 10;

      projectiles.push(
        new Projectile({
          owner: 'player',
          x: player.x + cos * spawnDist,
          y: player.y + sin * spawnDist,
          vx: cos * speed,
          vy: sin * speed,
          radius: weapon.projectileRadius + (pierce > 0 ? 1 : 0),
          damage,
          lifetime: weapon.projectileLifetime,
          pierce,
          colorCore: weapon.colorCore,
          colorGlow: pierce > 0 ? PALETTE.emberBright : weapon.colorGlow,
        })
      );
    }

    ctx.audio.playShot();
    ctx.camera.addTrauma(0.025, -Math.cos(player.aimAngle), -Math.sin(player.aimAngle));
  }

  private updateDashTrailsAndEmbers(dt: number, ctx: CombatContext): void {
    const { player } = ctx;
    if (!player.isDashing) return;

    player.afterimageTimer -= dt;
    if (player.afterimageTimer <= 0) {
      player.afterimageTimer = 0.024;
      ctx.particles.spawnAfterimage(
        player.x,
        player.y,
        player.radius,
        player.facingAngle,
        player.emberWakeStacks > 0 ? PALETTE.ember : PALETTE.bone,
        'player',
        0.24
      );
    }

    const emberStacks = player.emberWakeStacks;
    if (emberStacks > 0) {
      player.emberSpawnTimer -= dt;
      if (player.emberSpawnTimer <= 0) {
        player.emberSpawnTimer = EMBER_WAKE_CONFIG.spawnInterval;
        const radius =
          EMBER_WAKE_CONFIG.baseRadius + (emberStacks - 1) * EMBER_WAKE_CONFIG.radiusPerStack;
        const duration =
          EMBER_WAKE_CONFIG.baseDuration + (emberStacks - 1) * EMBER_WAKE_CONFIG.durationPerStack;
        const dps =
          (EMBER_WAKE_CONFIG.baseDps + (emberStacks - 1) * EMBER_WAKE_CONFIG.dpsPerStack) *
          (1 + (player.level - 1) * 0.06);

        ctx.firePatches.push(new FirePatch(player.x, player.y, radius, duration, dps));
      }
    }
  }

  private updateFirePatches(dt: number, ctx: CombatContext): void {
    for (let i = ctx.firePatches.length - 1; i >= 0; i--) {
      const patch = ctx.firePatches[i];
      const shouldTick = patch.update(dt);

      if (!patch.alive) {
        ctx.firePatches.splice(i, 1);
        continue;
      }

      if (Math.random() < dt * 7) {
        ctx.particles.spawnEmberPuff(patch.x, patch.y);
      }

      if (shouldTick) {
        patch.tickTimer = EMBER_WAKE_CONFIG.tickInterval;
        const tickDamage = Math.max(2, Math.round(patch.dps * EMBER_WAKE_CONFIG.tickInterval));

        for (let j = 0; j < ctx.enemies.length; j++) {
          const enemy = ctx.enemies[j];
          if (!enemy.alive) continue;
          const reach = patch.radius + enemy.radius * 0.7;
          if (distSq(patch.x, patch.y, enemy.x, enemy.y) <= reach * reach) {
            const dir = normalize(enemy.x - patch.x, enemy.y - patch.y);
            this.damageEnemy(
              enemy,
              tickDamage,
              dir.x,
              dir.y,
              22,
              ctx,
              PALETTE.emberBright,
              0.92
            );
          }
        }
      }
    }
  }

  private updateOrbitalWisps(ctx: CombatContext): void {
    const { player, enemies } = ctx;
    const orbCount = player.orbitalCount;
    if (orbCount <= 0) return;

    const orbitRadius = ORBITAL_WISP_CONFIG.orbitRadius;
    const orbRadius = ORBITAL_WISP_CONFIG.orbRadius;
    const damage = player.orbitalDamage;

    for (let i = 0; i < orbCount; i++) {
      const angle = player.orbitalAngle + (i * Math.PI * 2) / orbCount;
      const ox = player.x + Math.cos(angle) * orbitRadius;
      const oy = player.y + Math.sin(angle) * orbitRadius;

      for (let j = 0; j < enemies.length; j++) {
        const enemy = enemies[j];
        if (!enemy.alive) continue;
        if (player.orbitalHitCooldowns.has(enemy.id)) continue;

        const reach = orbRadius + enemy.radius;
        if (distSq(ox, oy, enemy.x, enemy.y) <= reach * reach) {
          player.orbitalHitCooldowns.set(enemy.id, ORBITAL_WISP_CONFIG.hitCooldownPerEnemy);
          const dir = normalize(enemy.x - player.x, enemy.y - player.y);
          this.damageEnemy(enemy, damage, dir.x, dir.y, 165, ctx, PALETTE.bone, 1.05);
        }
      }
    }
  }
}
