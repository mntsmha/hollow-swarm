import { clamp, distSq, normalize, pointToSegmentDistSq } from '../core/types';
import { COOP_CONFIG, GAME_FEEL_CONFIG, PALETTE, PLAYER_CONFIG } from '../data/config';
import { ENEMIES } from '../data/enemies';
import { Player } from '../entities/Player';
import { AcidPuddle } from '../entities/Projectile';
import { CombatContext, CombatSystem } from './CombatSystem';

export interface CollisionCallbacks {
  onPlayerDamaged: (player: Player, amount: number) => void;
  onPlayerLevelUp: (player: Player, newLevel: number) => void;
  onPlayerRevived?: (player: Player) => void;
}

/**
 * Rock-Solid Collision System (v0.8):
 * - Multi-player Co-op aware (contact, projectiles, acid puddles, XP/shard pickup, Revive circles).
 * - Stealth contact immunity & Shield damage blocking with knockback deflect!
 * - Squared distance checks throughout; zero center-screen level-up floating text!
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
    this.resolveEnemyContactWithPlayers(ctx, callbacks);
    this.resolveXpGems(ctx, callbacks);
    this.resolveCoopRevive(dt, ctx, callbacks);
  }

  /**
   * Unified player damage gateway respecting Shield (6s or 3 hits + knockback) and Dash/post-hit i-frames!
   */
  public applyDamageToPlayer(
    target: Player,
    damage: number,
    sourceX: number,
    sourceY: number,
    ctx: CombatContext,
    callbacks: CollisionCallbacks
  ): boolean {
    if (!target.isAlive || target.isInvulnerable) return false;

    // 1. Shield Power-up absorbs ANY hit (enemies, projectiles, laser, meteors, acid) & knocks attackers back!
    if (target.tryBlockWithShield()) {
      ctx.audio.playShieldBlock();
      ctx.particles.spawnShieldDeflect(target.x, target.y);
      ctx.onNetVfx?.('shd', target.x, target.y);
      if (target.playerId === ctx.player.playerId) {
        ctx.camera.addTrauma(0.16);
      }

      // Knock back nearby enemies around the shielded player
      const pushR = 128;
      const pushRSq = pushR * pushR;
      for (let i = 0; i < ctx.enemies.length; i++) {
        const e = ctx.enemies[i];
        if (!e.alive) continue;
        if (distSq(target.x, target.y, e.x, e.y) <= pushRSq) {
          const away = normalize(e.x - target.x, e.y - target.y);
          const kx = away.x === 0 && away.y === 0 ? 1 : away.x;
          e.kbX += kx * 290;
          e.kbY += away.y * 290;
        }
      }
      return false;
    }

    // 2. Normal HP damage (respects Armored Shroom's damage resistance!)
    const taken = target.takeDamage(damage);
    if (taken <= 0) return false;

    this.triggerPlayerHurtFeedback(target, taken, sourceX, sourceY, ctx, callbacks);
    return true;
  }

  public triggerPlayerHurtFeedback(
    target: Player,
    damage: number,
    sourceX: number,
    sourceY: number,
    ctx: CombatContext,
    callbacks: CollisionCallbacks
  ): void {
    const away = normalize(target.x - sourceX, target.y - sourceY);
    if (target.playerId === ctx.player.playerId) {
      ctx.camera.addTrauma(0.42, away.x, away.y);
      ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopPlayerHurt);
    }
    ctx.audio.playPlayerHurt();
    ctx.particles.spawnShockwave(target.x, target.y, 50, PALETTE.hpRed, 3.4, 0.22);
    ctx.particles.spawnFloatingText(
      target.x,
      target.y - 26,
      `-${damage}`,
      PALETTE.crimsonBright,
      1.15
    );
    callbacks.onPlayerDamaged(target, damage);
  }

  private resolveSwarmSeparation(dt: number, ctx: CombatContext): void {
    const { enemies, bounds } = ctx;
    const len = enemies.length;
    const maxSepSpeed = 248;

    for (let i = 0; i < len; i++) {
      const a = enemies[i];
      if (!a.isTargetable) continue;

      for (let j = i + 1; j < len; j++) {
        const b = enemies[j];
        if (!b.isTargetable) continue;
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
          const fallbackA = (a.id * 1.7 + b.id * 2.9) % (Math.PI * 2);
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
          const aWeight = a.state === 'charge' ? 0.08 : aMobility;
          const bWeight = b.state === 'charge' ? 0.08 : bMobility;
          const sum = Math.max(0.01, aWeight + bWeight);

          a.x -= nx * overlap * (aWeight / sum) * 2;
          a.y -= ny * overlap * (aWeight / sum) * 2;
          b.x += nx * overlap * (bWeight / sum) * 2;
          b.y += ny * overlap * (bWeight / sum) * 2;

          if (ctx.arena && !a.isFlying) {
            const ra = ctx.arena.resolveArenaConstraints(a.x, a.y, a.radius, bounds);
            a.x = ra.x;
            a.y = ra.y;
          } else {
            a.clampToBounds(bounds);
          }
          if (ctx.arena && !b.isFlying) {
            const rb = ctx.arena.resolveArenaConstraints(b.x, b.y, b.radius, bounds);
            b.x = rb.x;
            b.y = rb.y;
          } else {
            b.clampToBounds(bounds);
          }
        }
      }
    }

    // Pass 2: Hard-overlap relaxation on ground packs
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
        if (ctx.arena) {
          const ra = ctx.arena.resolveArenaConstraints(a.x, a.y, a.radius, bounds);
          a.x = ra.x;
          a.y = ra.y;
          const rb = ctx.arena.resolveArenaConstraints(b.x, b.y, b.radius, bounds);
          b.x = rb.x;
          b.y = rb.y;
        } else {
          a.clampToBounds(bounds);
          b.clampToBounds(bounds);
        }
      }
    }
  }

  private resolvePlayerEnemySoftSeparation(ctx: CombatContext): void {
    const { enemies, players, bounds } = ctx;

    for (let p = 0; p < players.length; p++) {
      const player = players[p];
      if (!player.isAlive || player.isDashing || player.isStealthed) continue;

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
          if (ctx.arena && !e.isFlying) {
            const re = ctx.arena.resolveArenaConstraints(e.x, e.y, e.radius, bounds);
            e.x = re.x;
            e.y = re.y;
          }
        }
      }
    }
  }

  private resolveProjectiles(
    ctx: CombatContext,
    combat: CombatSystem,
    callbacks: CollisionCallbacks
  ): void {
    const { projectiles, enemies, players } = ctx;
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
        // Enemy projectile vs all living players
        for (let p = 0; p < players.length; p++) {
          const pl = players[p];
          if (!pl.isAlive || pl.isInvulnerable) continue;
          const reach = proj.radius + pl.radius * 0.8;
          const seg = pointToSegmentDistSq(
            pl.x,
            pl.y,
            proj.prevX,
            proj.prevY,
            proj.x,
            proj.y
          );
          if (seg.distSq <= reach * reach) {
            this.applyDamageToPlayer(pl, proj.damage, proj.x, proj.y, ctx, callbacks);
            this.handleEnemyProjectileExpiry(proj.style, proj.x, proj.y, ctx, spitterDef);
            proj.alive = false;
            break;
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
        spitterDef.acidPuddleDuration ?? 1.55,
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
    const { acidPuddles, players } = ctx;
    for (let i = acidPuddles.length - 1; i >= 0; i--) {
      const puddle = acidPuddles[i];
      const shouldTick = puddle.update(dt);
      if (!puddle.alive) {
        acidPuddles.splice(i, 1);
        continue;
      }

      if (shouldTick) {
        puddle.tickTimer = 0.48;
        const lifeRatio = clamp(puddle.lifetime / puddle.maxLifetime, 0, 1);
        const effectiveRadius = puddle.radius * (0.5 + 0.5 * lifeRatio);

        for (let p = 0; p < players.length; p++) {
          const pl = players[p];
          if (!pl.isAlive || pl.isInvulnerable) continue;
          const reach = effectiveRadius + pl.radius * 0.45;
          if (distSq(puddle.x, puddle.y, pl.x, pl.y) <= reach * reach) {
            const dmg = Math.max(4, Math.round(puddle.dps * 0.65));
            this.applyDamageToPlayer(pl, dmg, puddle.x, puddle.y, ctx, callbacks);
          }
        }
      }
    }
  }

  private resolveEnemyContactWithPlayers(
    ctx: CombatContext,
    callbacks: CollisionCallbacks
  ): void {
    const { enemies, players } = ctx;

    for (let p = 0; p < players.length; p++) {
      const pl = players[p];
      // Stealth grants ZERO contact damage while weapons keep firing freely!
      if (!pl.isAlive || pl.isInvulnerable || pl.isStealthed) continue;

      for (let i = 0; i < enemies.length; i++) {
        const enemy = enemies[i];
        if (!enemy.canDealContactDamage) continue;

        const reach = enemy.radius * 0.86 + pl.radius * 0.84;
        if (distSq(enemy.x, enemy.y, pl.x, pl.y) <= reach * reach) {
          this.applyDamageToPlayer(pl, enemy.def.contactDamage, enemy.x, enemy.y, ctx, callbacks);
          const away = normalize(enemy.x - pl.x, enemy.y - pl.y);
          const kx = away.x === 0 && away.y === 0 ? 1 : away.x;
          enemy.kbX += kx * 180;
          enemy.kbY += away.y * 180;
          break;
        }
      }
    }
  }

  private resolveXpGems(ctx: CombatContext, callbacks: CollisionCallbacks): void {
    const { xpGems, players } = ctx;
    const pickupSq = (PLAYER_CONFIG.pickupRadius + 6) * (PLAYER_CONFIG.pickupRadius + 6);

    for (let i = xpGems.length - 1; i >= 0; i--) {
      const gem = xpGems[i];
      if (!gem.alive) {
        xpGems.splice(i, 1);
        continue;
      }

      let collector: Player | null = null;
      for (let p = 0; p < players.length; p++) {
        const pl = players[p];
        if (!pl.isAlive) continue;
        if (distSq(gem.x, gem.y, pl.x, pl.y) <= pickupSq) {
          collector = pl;
          break;
        }
      }

      if (collector) {
        gem.alive = false;
        xpGems.splice(i, 1);

        // In Co-op, each player receives their own shard income + shared XP progress so both scale cleanly!
        const targets = players.length > 1 ? players : [collector];
        for (let t = 0; t < targets.length; t++) {
          const pl = targets[t];
          const shardAmt = pl === collector ? gem.shardValue : Math.ceil(gem.shardValue * 0.7);
          const levelResult = pl.addXpAndShards(gem.xpValue, shardAmt);
          if (levelResult.leveledUp) {
            ctx.audio.playLevelUp();
            // NO floating center-screen text! Only clean golden ring & spark pulse around the Shroom!
            ctx.particles.spawnLevelUpFlash(pl.x, pl.y);
            ctx.onNetVfx?.('lvl', pl.x, pl.y, pl.playerId);
            callbacks.onPlayerLevelUp(pl, pl.level);
          }
        }
        ctx.audio.playXpPickup();
      }
    }
  }

  /**
   * 2-Player Co-op Revive Circle: standing inside a downed teammate's circle for 2.5s revives them at 40% HP!
   */
  private resolveCoopRevive(
    dt: number,
    ctx: CombatContext,
    callbacks: CollisionCallbacks
  ): void {
    const { players } = ctx;
    if (players.length < 2) return;

    const reviveRSq = COOP_CONFIG.reviveRadius * COOP_CONFIG.reviveRadius;

    for (let i = 0; i < players.length; i++) {
      const downedPl = players[i];
      if (!downedPl.downed) {
        downedPl.reviveProgress = 0;
        continue;
      }

      let rescuerInside = false;
      for (let j = 0; j < players.length; j++) {
        if (i === j) continue;
        const rescuer = players[j];
        if (!rescuer.isAlive) continue;
        if (distSq(downedPl.x, downedPl.y, rescuer.x, rescuer.y) <= reviveRSq) {
          rescuerInside = true;
          break;
        }
      }

      if (rescuerInside) {
        downedPl.reviveProgress = Math.min(1, downedPl.reviveProgress + dt / COOP_CONFIG.reviveDuration);
        if (downedPl.reviveProgress >= 1) {
          downedPl.completeRevive();
          ctx.audio.playRevive();
          ctx.particles.spawnPowerUpPickupBurst(downedPl.x, downedPl.y, PALETTE.amberBright);
          ctx.onNetVfx?.('rev', downedPl.x, downedPl.y);
          callbacks.onPlayerRevived?.(downedPl);
        }
      } else if (downedPl.reviveProgress > 0) {
        downedPl.reviveProgress = Math.max(0, downedPl.reviveProgress - dt * 0.45);
      }
    }
  }
}
