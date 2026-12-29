import { clamp, distSq, normalize } from '../core/types';
import { ARENA_CONFIG, GAME_FEEL_CONFIG, PALETTE, PLAYER_CONFIG } from '../data/config';
import { ENEMIES } from '../data/enemies';
import { AcidPuddle } from '../entities/Projectile';
import { CombatContext, CombatSystem } from './CombatSystem';

export interface CollisionCallbacks {
  onPlayerDamaged: (amount: number) => void;
  onPlayerLevelUp: (newLevel: number) => void;
}

export class CollisionSystem {
  public update(
    dt: number,
    ctx: CombatContext,
    combat: CombatSystem,
    callbacks: CollisionCallbacks
  ): void {
    this.resolveSwarmSeparation(dt, ctx);
    this.resolveProjectiles(ctx, combat, callbacks);
    this.resolveAcidPuddles(dt, ctx, callbacks);
    this.resolveEnemyContactWithPlayer(ctx, callbacks);
    this.resolveXpGems(ctx, callbacks);
  }

  /**
   * Soft Boids separation steering + non-overlapping shell constraint.
   * Keeps insects flowing like a living flanking swarm instead of collapsing into one blob.
   */
  private resolveSwarmSeparation(dt: number, ctx: CombatContext): void {
    const { enemies } = ctx;
    const len = enemies.length;
    const maxSepSpeed = 165;

    for (let i = 0; i < len; i++) {
      const a = enemies[i];
      if (!a.alive) continue;

      for (let j = i + 1; j < len; j++) {
        const b = enemies[j];
        if (!b.alive) continue;

        const minShell = a.radius + b.radius + 4;
        const softRange = minShell * 1.95;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;

        if (dSq >= softRange * softRange) continue;

        const d = Math.max(0.001, Math.sqrt(dSq));
        const nx = dx / d;
        const ny = dy / d;

        // 1. Soft boids repulsion force with smooth falloff + slight organic flank tangent
        const falloff = 1 - d / softRange;
        const pushAccel = falloff * falloff * 540 * dt;
        const tangentSign = ((a.id + b.id) & 1) === 0 ? 1 : -1;
        const tx = -ny * tangentSign * 0.22;
        const ty = nx * tangentSign * 0.22;

        const aMobility = a.archetype === 'charger' ? 0.35 : 1;
        const bMobility = b.archetype === 'charger' ? 0.35 : 1;

        a.sepVx = clamp(a.sepVx - (nx + tx) * pushAccel * aMobility, -maxSepSpeed, maxSepSpeed);
        a.sepVy = clamp(a.sepVy - (ny + ty) * pushAccel * aMobility, -maxSepSpeed, maxSepSpeed);
        b.sepVx = clamp(b.sepVx + (nx + tx) * pushAccel * bMobility, -maxSepSpeed, maxSepSpeed);
        b.sepVy = clamp(b.sepVy + (ny + ty) * pushAccel * bMobility, -maxSepSpeed, maxSepSpeed);

        // 2. Firm anti-overlap correction so carapaces never stack into one ugly lump
        if (d < minShell) {
          const overlap = (minShell - d) * 0.55;
          const aWeight = a.state === 'charge' ? 0.12 : aMobility;
          const bWeight = b.state === 'charge' ? 0.12 : bMobility;
          const sum = aWeight + bWeight;

          a.x -= nx * overlap * (aWeight / sum) * 2;
          a.y -= ny * overlap * (aWeight / sum) * 2;
          b.x += nx * overlap * (bWeight / sum) * 2;
          b.y += ny * overlap * (bWeight / sum) * 2;
        }
      }
    }
  }

  private resolveProjectiles(
    ctx: CombatContext,
    combat: CombatSystem,
    callbacks: CollisionCallbacks
  ): void {
    const { projectiles, enemies, player } = ctx;
    const spitterDef = ENEMIES.spitter;

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const proj = projectiles[i];

      if (!proj.alive) {
        // Enemy acid globs splash into an evaporating bile puddle when they expire or hit wall
        if (proj.owner === 'enemy' && proj.expiredInArena) {
          this.spawnAcidSplash(proj.x, proj.y, ctx, spitterDef);
        }
        projectiles.splice(i, 1);
        continue;
      }

      if (proj.owner === 'player') {
        for (let j = 0; j < enemies.length; j++) {
          const enemy = enemies[j];
          if (!enemy.alive || proj.hitEnemyIds.has(enemy.id)) continue;

          const reach = proj.radius + enemy.radius;
          if (distSq(proj.x, proj.y, enemy.x, enemy.y) <= reach * reach) {
            proj.hitEnemyIds.add(enemy.id);
            const dir = normalize(proj.vx, proj.vy);
            combat.damageEnemy(enemy, proj.damage, dir.x, dir.y, 130, ctx);

            if (proj.pierceRemaining > 0) {
              proj.pierceRemaining -= 1;
            } else {
              proj.alive = false;
              break;
            }
          }
        }
      } else {
        const reach = proj.radius + player.radius * 0.82;
        if (distSq(proj.x, proj.y, player.x, player.y) <= reach * reach) {
          if (!player.isInvulnerable) {
            const hurt = player.takeDamage(proj.damage);
            if (hurt) {
              this.triggerPlayerHurtFeedback(proj.damage, proj.x, proj.y, ctx, callbacks);
            }
            this.spawnAcidSplash(proj.x, proj.y, ctx, spitterDef);
            proj.alive = false;
          }
        }
      }

      if (!proj.alive) {
        projectiles.splice(i, 1);
      }
    }
  }

  private spawnAcidSplash(
    rawX: number,
    rawY: number,
    ctx: CombatContext,
    spitterDef: typeof ENEMIES.spitter
  ): void {
    const pad = ARENA_CONFIG.wallPadding + 22;
    const x = clamp(rawX, pad, ARENA_CONFIG.width - pad);
    const y = clamp(rawY, pad, ARENA_CONFIG.height - pad);
    ctx.acidPuddles.push(
      new AcidPuddle(
        x,
        y,
        spitterDef.acidPuddleRadius ?? 34,
        spitterDef.acidPuddleDuration ?? 2.6,
        spitterDef.acidPuddleDps ?? 9
      )
    );
    ctx.particles.spawnAcidSplash(x, y);
  }

  private resolveAcidPuddles(
    dt: number,
    ctx: CombatContext,
    callbacks: CollisionCallbacks
  ): void {
    const { acidPuddles, player } = ctx;
    for (let i = acidPuddles.length - 1; i >= 0; i--) {
      const puddle = acidPuddles[i];
      const shouldTick = puddle.update(dt);
      if (!puddle.alive) {
        acidPuddles.splice(i, 1);
        continue;
      }

      if (Math.random() < dt * 4.5) {
        ctx.particles.spawnAcidVapor(puddle.x, puddle.y, puddle.radius * 0.7);
      }

      if (shouldTick) {
        puddle.tickTimer = 0.45;
        if (!player.isInvulnerable) {
          const lifeRatio = clamp(puddle.lifetime / puddle.maxLifetime, 0, 1);
          const effectiveRadius = puddle.radius * (0.45 + 0.55 * lifeRatio);
          const reach = effectiveRadius + player.radius * 0.5;
          if (distSq(puddle.x, puddle.y, player.x, player.y) <= reach * reach) {
            const dmg = Math.max(4, Math.round(puddle.dps * 0.65));
            if (player.takeDamage(dmg)) {
              this.triggerPlayerHurtFeedback(dmg, puddle.x, puddle.y, ctx, callbacks);
            }
          }
        }
      }
    }
  }

  private resolveEnemyContactWithPlayer(ctx: CombatContext, callbacks: CollisionCallbacks): void {
    const { enemies, player } = ctx;
    if (player.isInvulnerable) return;

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy.alive) continue;

      const reach = enemy.radius * 0.86 + player.radius * 0.82;
      if (distSq(enemy.x, enemy.y, player.x, player.y) <= reach * reach) {
        const hurt = player.takeDamage(enemy.def.contactDamage);
        if (hurt) {
          this.triggerPlayerHurtFeedback(enemy.def.contactDamage, enemy.x, enemy.y, ctx, callbacks);
          const away = normalize(enemy.x - player.x, enemy.y - player.y);
          enemy.kbX += away.x * 165;
          enemy.kbY += away.y * 165;
          break;
        }
      }
    }
  }

  private triggerPlayerHurtFeedback(
    damage: number,
    sourceX: number,
    sourceY: number,
    ctx: CombatContext,
    callbacks: CollisionCallbacks
  ): void {
    const { player } = ctx;
    const away = normalize(player.x - sourceX, player.y - sourceY);
    ctx.camera.addTrauma(0.52, away.x, away.y);
    ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopPlayerHurt);
    ctx.audio.playPlayerHurt();
    ctx.particles.spawnShockwave(player.x, player.y, 60, PALETTE.crimson, 3.6, 0.28);
    ctx.particles.spawnHitSparks(player.x, player.y, away.x, away.y, PALETTE.crimsonBright);
    ctx.particles.spawnFloatingText(
      player.x,
      player.y - 24,
      `-${damage}`,
      PALETTE.crimsonBright,
      1.22
    );
    callbacks.onPlayerDamaged(damage);
  }

  private resolveXpGems(ctx: CombatContext, callbacks: CollisionCallbacks): void {
    const { xpGems, player } = ctx;
    const pickupSq = (PLAYER_CONFIG.pickupRadius + 6) * (PLAYER_CONFIG.pickupRadius + 6);

    for (let i = xpGems.length - 1; i >= 0; i--) {
      const gem = xpGems[i];
      if (!gem.alive) {
        xpGems.splice(i, 1);
        continue;
      }

      if (distSq(gem.x, gem.y, player.x, player.y) <= pickupSq) {
        gem.alive = false;
        xpGems.splice(i, 1);

        const levelResult = player.addXp(gem.value);
        ctx.audio.playXpPickup();

        if (levelResult.leveledUp) {
          ctx.audio.playLevelUp();
          ctx.particles.spawnShockwave(player.x, player.y, 108, PALETTE.bone, 3.8, 0.42);
          ctx.particles.spawnFloatingText(
            player.x,
            player.y - 34,
            `LEVEL ${player.level}`,
            PALETTE.emberBright,
            1.28
          );
          callbacks.onPlayerLevelUp(player.level);
        }
      }
    }
  }
}
