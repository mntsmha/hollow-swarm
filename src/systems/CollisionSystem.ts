import { distSq, normalize } from '../core/types';
import { GAME_FEEL_CONFIG, PALETTE, PLAYER_CONFIG } from '../data/config';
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
    this.resolveEnemySeparation(dt, ctx);
    this.resolveProjectiles(ctx, combat, callbacks);
    this.resolveEnemyContactWithPlayer(ctx, callbacks);
    this.resolveXpGems(ctx, callbacks);
  }

  private resolveEnemySeparation(dt: number, ctx: CombatContext): void {
    const { enemies } = ctx;
    const len = enemies.length;
    for (let i = 0; i < len; i++) {
      const a = enemies[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < len; j++) {
        const b = enemies[j];
        if (!b.alive) continue;

        const minDist = a.radius + b.radius + 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;

        if (dSq > 0.001 && dSq < minDist * minDist) {
          const d = Math.sqrt(dSq);
          const overlap = (minDist - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          const push = Math.min(overlap, 110 * dt);

          const aWeight = a.state === 'charge' ? 0.15 : 1;
          const bWeight = b.state === 'charge' ? 0.15 : 1;
          const sum = aWeight + bWeight;

          a.x -= nx * push * (aWeight / sum) * 2;
          a.y -= ny * push * (aWeight / sum) * 2;
          b.x += nx * push * (bWeight / sum) * 2;
          b.y += ny * push * (bWeight / sum) * 2;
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

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const proj = projectiles[i];
      if (!proj.alive) {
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
        // Enemy acid projectile vs player
        const reach = proj.radius + player.radius * 0.82;
        if (distSq(proj.x, proj.y, player.x, player.y) <= reach * reach) {
          if (!player.isInvulnerable) {
            const hurt = player.takeDamage(proj.damage);
            if (hurt) {
              this.triggerPlayerHurtFeedback(proj.damage, proj.x, proj.y, ctx, callbacks);
            }
            proj.alive = false;
          }
        }
      }

      if (!proj.alive) {
        projectiles.splice(i, 1);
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
          // Push enemy slightly back on impact
          const away = normalize(enemy.x - player.x, enemy.y - player.y);
          enemy.kbX += away.x * 160;
          enemy.kbY += away.y * 160;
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
    ctx.camera.addTrauma(0.55, away.x, away.y);
    ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopPlayerHurt);
    ctx.audio.playPlayerHurt();
    ctx.particles.spawnShockwave(player.x, player.y, 62, PALETTE.crimson, 4, 0.28);
    ctx.particles.spawnHitSparks(player.x, player.y, away.x, away.y, PALETTE.crimson);
    ctx.particles.spawnFloatingText(player.x, player.y - 24, `-${damage}`, PALETTE.crimson, 1.25);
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
          ctx.particles.spawnShockwave(player.x, player.y, 110, PALETTE.cyanXp, 4.5, 0.4);
          ctx.particles.spawnFloatingText(
            player.x,
            player.y - 34,
            `LEVEL ${player.level}`,
            PALETTE.playerGlow,
            1.3
          );
          callbacks.onPlayerLevelUp(player.level);
        }
      }
    }
  }
}
