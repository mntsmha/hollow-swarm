import { clamp, distSq, normalize, pointToSegmentDistSq } from '../core/types';
import { GAME_FEEL_CONFIG, PALETTE, PLAYER_CONFIG } from '../data/config';
import { ENEMIES } from '../data/enemies';
import { STRINGS } from '../data/strings';
import { AcidPuddle } from '../entities/Projectile';
import { CombatContext, CombatSystem } from './CombatSystem';

export interface CollisionCallbacks {
  onPlayerDamaged: (amount: number) => void;
  onPlayerLevelUp: (newLevel: number) => void;
}

/**
 * Rock-Solid Collision System (v0.7):
 * 1. Strong Ground-vs-Ground Separation Force (plus separate Flying-vs-Flying separation)
 *    so insects never stack inside the exact same pixel and get deleted in one scythe swing.
 * 2. Respects shrinking ArenaBounds on all entity pushes and acid splashes.
 * 3. Swept Segment-to-Circle projectile detection respecting untargetable burrowed/primed enemies,
 *    with distinct expiry effects for enemy_acid (puddle), enemy_ember (ember pop), and enemy_pebble (stone dust).
 * 4. Celebratory tangible Level-Up callout feedback on XP pickups.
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

  public triggerPlayerHurtFeedback(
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

  private resolveSwarmSeparation(dt: number, ctx: CombatContext): void {
    const { enemies, bounds } = ctx;
    const len = enemies.length;
    const maxSepSpeed = 248;

    // Pass 1: Strong soft steering separation + first overlap resolution
    for (let i = 0; i < len; i++) {
      const a = enemies[i];
      if (!a.isTargetable) continue;

      for (let j = i + 1; j < len; j++) {
        const b = enemies[j];
        if (!b.isTargetable) continue;

        // Flying enemies (Ember Flyer, Kamikaze Drone) hover cleanly above ground swarms!
        if (a.isFlying !== b.isFlying) continue;

        const minShell = a.radius + b.radius + (a.isFlying ? 8 : 11);
        const softRange = minShell * 2.25;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;

        if (dSq >= softRange * softRange) continue;

        let nx: number;
        let ny: number;
        let d: number;
        if (dSq > 0.0001) {
          d = Math.sqrt(dSq);
          nx = dx / d;
          ny = dy / d;
        } else {
          d = 0.01;
          const fallbackA = ((a.id * 1.7 + b.id * 2.9) % (Math.PI * 2));
          nx = Math.cos(fallbackA);
          ny = Math.sin(fallbackA);
        }

        const falloff = 1 - d / softRange;
        const pushAccel = falloff * falloff * (a.isFlying ? 720 : 1120) * dt;
        const tangentSign = ((a.id + b.id) & 1) === 0 ? 1 : -1;
        const tx = -ny * tangentSign * 0.28;
        const ty = nx * tangentSign * 0.28;

        const aMobility = a.archetype === 'charger' ? 0.42 : 1;
        const bMobility = b.archetype === 'charger' ? 0.42 : 1;

        a.sepVx = clamp(a.sepVx - (nx + tx) * pushAccel * aMobility, -maxSepSpeed, maxSepSpeed);
        a.sepVy = clamp(a.sepVy - (ny + ty) * pushAccel * aMobility, -maxSepSpeed, maxSepSpeed);
        b.sepVx = clamp(b.sepVx + (nx + tx) * pushAccel * bMobility, -maxSepSpeed, maxSepSpeed);
        b.sepVy = clamp(b.sepVy + (ny + ty) * pushAccel * bMobility, -maxSepSpeed, maxSepSpeed);

        if (d < minShell) {
          const overlap = (minShell - d) * 0.82;
          const aWeight = a.state === 'charge' ? 0.14 : aMobility;
          const bWeight = b.state === 'charge' ? 0.14 : bMobility;
          const sum = aWeight + bWeight;

          a.x -= nx * overlap * (aWeight / sum) * 2;
          a.y -= ny * overlap * (aWeight / sum) * 2;
          b.x += nx * overlap * (bWeight / sum) * 2;
          b.y += ny * overlap * (bWeight / sum) * 2;

          a.clampToBounds(bounds);
          b.clampToBounds(bounds);
        }
      }
    }

    // Pass 2: Quick hard-overlap relaxation on ground packs so bugs stay visibly distinct
    for (let i = 0; i < len; i++) {
      const a = enemies[i];
      if (!a.isTargetable || a.isFlying) continue;
      for (let j = i + 1; j < len; j++) {
        const b = enemies[j];
        if (!b.isTargetable || b.isFlying) continue;
        const minShell = a.radius + b.radius + 7;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;
        if (dSq >= minShell * minShell) continue;
        const d = Math.max(0.01, Math.sqrt(dSq));
        const nx = dx / d;
        const ny = dy / d;
        const push = (minShell - d) * 0.5;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        a.clampToBounds(bounds);
        b.clampToBounds(bounds);
      }
    }
  }

  /**
   * Soft Separation (`minSeparation`):
   * Prevents enemies from permanently parking on the exact same pixel as the player's center,
   * while still allowing the player to Dash cleanly through crowds.
   */
  private resolvePlayerEnemySoftSeparation(ctx: CombatContext): void {
    const { enemies, player, bounds } = ctx;
    if (player.isDashing) return;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.canDealContactDamage) continue;

      const minSeparation = (player.radius + e.radius) * 0.82;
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
          const fallbackA = (e.id * 2.39996) % (Math.PI * 2);
          nx = Math.cos(fallbackA);
          ny = Math.sin(fallbackA);
        }

        const push = (minSeparation - d) * 0.68;
        e.x = clamp(e.x + nx * push, bounds.left + e.radius, bounds.right - e.radius);
        e.y = clamp(e.y + ny * push, bounds.top + e.radius, bounds.bottom - e.radius);
      }
    }
  }

  /**
   * Swept Segment-to-Circle Projectile Resolution.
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
          this.handleEnemyProjectileExpiry(proj.style, proj.x, proj.y, ctx, spitterDef);
        }
        projectiles.splice(i, 1);
        continue;
      }

      if (proj.owner === 'player') {
        const hits: { enemy: (typeof enemies)[number]; t: number }[] = [];
        const doPointBlankSweep =
          !proj.checkedPointBlank &&
          proj.pointBlankStartX !== null &&
          proj.pointBlankStartY !== null;
        const firstFramePad = doPointBlankSweep ? 6 : 0;

        for (let j = 0; j < enemies.length; j++) {
          const enemy = enemies[j];
          if (!enemy.isTargetable || proj.hitEnemyIds.has(enemy.id)) continue;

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
              bestT = pbSeg.t;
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
            const flightT = 1 + seg.t;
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
          if (!enemy.isTargetable) continue;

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
        // Enemy projectile (acid, ember fireball, or burrower pebble) vs player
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
            this.handleEnemyProjectileExpiry(proj.style, proj.x, proj.y, ctx, spitterDef);
            proj.alive = false;
          }
        }
      }

      if (!proj.alive) {
        projectiles.splice(i, 1);
      }
    }
  }

  private handleEnemyProjectileExpiry(
    style: string,
    rawX: number,
    rawY: number,
    ctx: CombatContext,
    spitterDef: typeof ENEMIES.spitter
  ): void {
    if (style === 'enemy_acid') {
      this.spawnAcidSplash(rawX, rawY, ctx, spitterDef);
    } else if (style === 'enemy_ember') {
      ctx.particles.spawnEmberPop(rawX, rawY);
    } else if (style === 'enemy_pebble') {
      ctx.particles.spawnDustPuff(rawX, rawY, 0, -1, false);
    }
  }

  private spawnAcidSplash(
    rawX: number,
    rawY: number,
    ctx: CombatContext,
    spitterDef: typeof ENEMIES.spitter
  ): void {
    const { bounds } = ctx;
    const margin = 22;
    const x = clamp(rawX, bounds.left + margin, bounds.right - margin);
    const y = clamp(rawY, bounds.top + margin, bounds.bottom - margin);
    ctx.acidPuddles.push(
      new AcidPuddle(
        x,
        y,
        spitterDef.acidPuddleRadius ?? 34,
        spitterDef.acidPuddleDuration ?? 2.5,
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
      if (!enemy.canDealContactDamage) continue;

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
          ctx.particles.spawnLevelUpCallout(
            player.x,
            player.y,
            STRINGS.hud.levelUpBoost(player.level)
          );
          callbacks.onPlayerLevelUp(player.level);
        }
      }
    }
  }
}
