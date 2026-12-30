import { clamp, distSq, normalize, pointToSegmentDistSq } from '../core/types';
import { ARENA_CONFIG, GAME_FEEL_CONFIG, PALETTE, PLAYER_CONFIG } from '../data/config';
import { ENEMIES } from '../data/enemies';
import { AcidPuddle } from '../entities/Projectile';
import { CombatContext, CombatSystem } from './CombatSystem';

export interface CollisionCallbacks {
  onPlayerDamaged: (amount: number) => void;
  onPlayerLevelUp: (newLevel: number) => void;
}

/**
 * Rock-Solid Collision System (v0.5):
 * 1. Swept Segment-to-Circle projectile detection starting from player center (offset = 0)
 *    with closest-t hit ordering — eliminates point-blank misses & fast-bullet tunneling.
 * 2. Continuous soft separation between enemies and player center (minSeparation) even during
 *    post-hit i-frames (paused only during active Dash so player can dash cleanly through crowds).
 * 3. Crisp respect for player i-frames on contact & acid hazards.
 */
export class CollisionSystem {
  public update(
    dt: number,
    ctx: CombatContext,
    combat: CombatSystem,
    callbacks: CollisionCallbacks
  ): void {
    this.resolveSwarmSeparation(dt, ctx);
    this.resolvePlayerEnemySoftSeparation(ctx);
    this.resolveProjectiles(ctx, combat, callbacks);
    this.resolveAcidPuddles(dt, ctx, callbacks);
    this.resolveEnemyContactWithPlayer(ctx, callbacks);
    this.resolveXpGems(ctx, callbacks);
  }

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
        const softRange = minShell * 1.9;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;

        if (dSq >= softRange * softRange) continue;

        const d = Math.max(0.001, Math.sqrt(dSq));
        const nx = dx / d;
        const ny = dy / d;

        const falloff = 1 - d / softRange;
        const pushAccel = falloff * falloff * 520 * dt;
        const tangentSign = ((a.id + b.id) & 1) === 0 ? 1 : -1;
        const tx = -ny * tangentSign * 0.2;
        const ty = nx * tangentSign * 0.2;

        const aMobility = a.archetype === 'charger' ? 0.35 : 1;
        const bMobility = b.archetype === 'charger' ? 0.35 : 1;

        a.sepVx = clamp(a.sepVx - (nx + tx) * pushAccel * aMobility, -maxSepSpeed, maxSepSpeed);
        a.sepVy = clamp(a.sepVy - (ny + ty) * pushAccel * aMobility, -maxSepSpeed, maxSepSpeed);
        b.sepVx = clamp(b.sepVx + (nx + tx) * pushAccel * bMobility, -maxSepSpeed, maxSepSpeed);
        b.sepVy = clamp(b.sepVy + (ny + ty) * pushAccel * bMobility, -maxSepSpeed, maxSepSpeed);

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

  /**
   * Soft Separation (`minSeparation`):
   * Prevents enemies from permanently parking on the exact same pixel as the player's center,
   * while still allowing the player to Dash cleanly through crowds.
   */
  private resolvePlayerEnemySoftSeparation(ctx: CombatContext): void {
    const { enemies, player } = ctx;
    if (player.isDashing) return;

    const pad = ARENA_CONFIG.wallPadding;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;

      const minSeparation = (player.radius + e.radius) * 0.78;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dSq = dx * dx + dy * dy;

      if (dSq < minSeparation * minSeparation) {
        const d = Math.sqrt(dSq);
        let nx: number;
        let ny: number;
        if (d > 0.001) {
          nx = dx / d;
          ny = dy / d;
        } else {
          // Deterministic radial push if enemy somehow spawned/reached exact pixel (player.x, player.y)
          const fallbackA = (e.id * 2.39996) % (Math.PI * 2);
          nx = Math.cos(fallbackA);
          ny = Math.sin(fallbackA);
        }

        const push = (minSeparation - d) * 0.65;
        e.x = clamp(e.x + nx * push, pad + e.radius, ARENA_CONFIG.width - pad - e.radius);
        e.y = clamp(e.y + ny * push, pad + e.radius, ARENA_CONFIG.height - pad - e.radius);
      }
    }
  }

  /**
   * Swept Segment-to-Circle Projectile Resolution:
   * Checks the entire swept path from (prevX, prevY) -> (x, y) (starting at player center offset = 0
   * on the first frame!) and sorts multiple candidates by parametric t ascending so point-blank
   * enemies at t = 0 are ALWAYS hit first!
   */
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
        if (proj.owner === 'enemy' && proj.expiredInArena) {
          this.spawnAcidSplash(proj.x, proj.y, ctx, spitterDef);
        }
        projectiles.splice(i, 1);
        continue;
      }

      if (proj.owner === 'player') {
        // Collect all swept-segment hits on this tick and sort by earliest parametric progress along path.
        // On frame 1, also sweep Player -> Muzzle so enemies hugging the player NEVER slip inside the barrel!
        const hits: { enemy: (typeof enemies)[number]; t: number }[] = [];
        const doPointBlankSweep =
          !proj.checkedPointBlank &&
          proj.pointBlankStartX !== null &&
          proj.pointBlankStartY !== null;
        const firstFramePad = doPointBlankSweep ? 6 : 0;

        for (let j = 0; j < enemies.length; j++) {
          const enemy = enemies[j];
          if (!enemy.alive || proj.hitEnemyIds.has(enemy.id)) continue;

          const reach = proj.radius + enemy.radius + firstFramePad;
          const reachSq = reach * reach;
          let bestT = Infinity;

          if (doPointBlankSweep) {
            const pbSeg = pointToSegmentDistSq(
              enemy.x,
              enemy.y,
              proj.pointBlankStartX!,
              proj.pointBlankStartY!,
              proj.prevX,
              proj.prevY
            );
            if (pbSeg.distSq <= reachSq) {
              bestT = pbSeg.t; // [0, 1]: strictly before muzzle!
            }
          }

          const seg = pointToSegmentDistSq(
            enemy.x,
            enemy.y,
            proj.prevX,
            proj.prevY,
            proj.x,
            proj.y
          );
          if (seg.distSq <= reachSq) {
            const flightT = 1 + seg.t; // [1, 2]: muzzle -> current position
            if (flightT < bestT) {
              bestT = flightT;
            }
          }

          if (bestT < Infinity) {
            hits.push({ enemy, t: bestT });
          }
        }

        if (doPointBlankSweep) {
          proj.checkedPointBlank = true;
        }

        if (hits.length > 1) {
          hits.sort((a, b) => a.t - b.t);
        }

        const dir = normalize(proj.vx, proj.vy);
        for (let h = 0; h < hits.length; h++) {
          const { enemy } = hits[h];
          if (!enemy.alive) continue;

          proj.hitEnemyIds.add(enemy.id);
          const dmgColor =
            proj.style === 'ember'
              ? PALETTE.emberBright
              : proj.style === 'venom'
                ? PALETTE.venomBright
                : PALETTE.white;
          combat.damageEnemy(enemy, proj.damage, dir.x, dir.y, proj.knockback, ctx, dmgColor, 1.0);

          if (proj.splashRadius > 0 && (proj.style === 'ember' || proj.style === 'venom')) {
            combat.triggerProjectileSplash(
              enemy.x,
              enemy.y,
              proj.splashRadius,
              proj.damage,
              proj.knockback,
              proj.style,
              enemy.id,
              ctx
            );
          }

          if (proj.pierceRemaining > 0) {
            proj.pierceRemaining -= 1;
          } else {
            proj.alive = false;
            break;
          }
        }
      } else {
        // Enemy acid projectile vs player (swept segment check)
        const reach = proj.radius + player.radius * 0.8;
        const seg = pointToSegmentDistSq(
          player.x,
          player.y,
          proj.prevX,
          proj.prevY,
          proj.x,
          proj.y
        );
        if (seg.distSq <= reach * reach) {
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
        spitterDef.acidPuddleDuration ?? 2.5,
        spitterDef.acidPuddleDps ?? 8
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

      if (shouldTick) {
        puddle.tickTimer = 0.48;
        if (!player.isInvulnerable) {
          const lifeRatio = clamp(puddle.lifetime / puddle.maxLifetime, 0, 1);
          const effectiveRadius = puddle.radius * (0.5 + 0.5 * lifeRatio);
          const reach = effectiveRadius + player.radius * 0.45;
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

      const reach = enemy.radius * 0.86 + player.radius * 0.84;
      if (distSq(enemy.x, enemy.y, player.x, player.y) <= reach * reach) {
        const hurt = player.takeDamage(enemy.def.contactDamage);
        if (hurt) {
          this.triggerPlayerHurtFeedback(enemy.def.contactDamage, enemy.x, enemy.y, ctx, callbacks);
          const away = normalize(enemy.x - player.x, enemy.y - player.y);
          const kx = away.x === 0 && away.y === 0 ? 1 : away.x;
          const ky = away.y;
          enemy.kbX += kx * 180;
          enemy.kbY += ky * 180;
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
    ctx.camera.addTrauma(0.45, away.x, away.y);
    ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopPlayerHurt);
    ctx.audio.playPlayerHurt();
    ctx.particles.spawnShockwave(player.x, player.y, 54, PALETTE.hpRed, 3.6, 0.24);
    ctx.particles.spawnFloatingText(
      player.x,
      player.y - 26,
      `-${damage}`,
      PALETTE.crimsonBright,
      1.2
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

        const levelResult = player.addXpAndShards(gem.xpValue, gem.shardValue);
        ctx.audio.playXpPickup();

        if (levelResult.leveledUp) {
          ctx.audio.playLevelUp();
          ctx.particles.spawnLevelUpSparks(player.x, player.y);
          callbacks.onPlayerLevelUp(player.level);
        }
      }
    }
  }
}
