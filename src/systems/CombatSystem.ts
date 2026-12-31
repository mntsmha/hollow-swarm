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
import { ArenaSystem } from './ArenaSystem';
import { getRangedWeaponMuzzle } from './BrotatoArt';
import { ParticleSystem } from './ParticleSystem';

export interface CombatContext {
  time: number;
  bounds: ArenaBounds;
  arena?: ArenaSystem;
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
  onEliteKilled?: (elite: Enemy) => void;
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
 * Brotato-Smooth Multi-Weapon Combat System (v1.1.1):
 * - Smooth shortest-angle aim interpolation toward nearest enemy (gentle return to rest angle).
 * - Thrusting weapons (Spear & Claw): quick anticipation pullback -> Ease-Out Cubic lunge
 *   directly into enemy body -> smooth elastic return to spring-following orbit.
 * - Sweeping weapons (Bone Scythe): windup -> smooth fast arc slash with blade-locked white
 *   crescent trail -> smooth return to orbit (ZERO angle snapping or gray arcs!).
 * - Ranged weapons: exact barrel muzzle spawn + spring-damped recoil kickback + cartoon flash.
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

    // Expressive eyes track closest targetable enemy smoothly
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
      if (w.muzzleFlashTimer > 0) {
        w.muzzleFlashTimer = Math.max(0, w.muzzleFlashTimer - dt);
      }

      // Spring-damped ranged recoil recovery (smooth kickback & elastic return)
      if (w.recoil !== 0 || w.recoilVel !== 0) {
        const k = 210;
        const d = 24;
        w.recoilVel += (-w.recoil * k - w.recoilVel * d) * dt;
        w.recoil += w.recoilVel * dt;
        if (Math.abs(w.recoil) < 0.008 && Math.abs(w.recoilVel) < 0.08) {
          w.recoil = 0;
          w.recoilVel = 0;
        } else {
          w.recoil = clamp(w.recoil, -0.06, 1.15);
        }
      }

      const effectiveRange = actor.getWeaponRange(w);
      const nearest = this.findNearestEnemyInRange(actor.x, actor.y, effectiveRange, enemies);

      // Smooth shortest-angle aim interpolation (never jumps abruptly!)
      if (nearest) {
        w.hasTarget = true;
        let desiredAngle: number;
        if (distSq(w.orbitX, w.orbitY, nearest.x, nearest.y) > 34 * 34) {
          desiredAngle = angleBetween(w.orbitX, w.orbitY, nearest.x, nearest.y);
        } else {
          desiredAngle =
            distSq(actor.x, actor.y, nearest.x, nearest.y) < 1
              ? actor.facingAngle
              : angleBetween(actor.x, actor.y, nearest.x, nearest.y);
        }
        const trackRate = def.kind === 'ranged' ? 18 : 16;
        w.aimAngle += wrapAngleDiff(desiredAngle, w.aimAngle) * (1 - Math.exp(-trackRate * dt));
      } else {
        w.hasTarget = false;
        const baseRest = actor.facingSign >= 0 ? 0 : Math.PI;
        const tilt = Math.sin(w.slotAngle) * 0.16 * actor.facingSign;
        const restAngle = baseRest + tilt;
        w.aimAngle += wrapAngleDiff(restAngle, w.aimAngle) * (1 - Math.exp(-6.5 * dt));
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
      ctx.audio.playHit(enemy.archetype === 'charger' || enemy.eliteKind !== null);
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

    for (let p = 0; p < ctx.players.length; p++) {
      const pl = ctx.players[p];
      if (!pl.isAlive || pl.isInvulnerable) continue;
      const pReach = radius + pl.radius * 0.52;
      if (distSq(x, y, pl.x, pl.y) <= pReach * pReach) {
        onPlayerHit(pl, playerDamage, x, y);
      }
    }

    const { enemies } = ctx;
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
                : 5;
    ctx.onNetVfx?.('die', enemy.x, enemy.y, archIdx);

    // Splitter Elite bursts into 3 fast mini-swarmers (clamped safely outside rocks!)
    if (enemy.eliteKind === 'splitter' && !enemy.isMiniSplitter) {
      for (let s = 0; s < 3; s++) {
        const a = (s * Math.PI * 2) / 3 + Math.random() * 0.4;
        let mx = enemy.x + Math.cos(a) * 22;
        let my = enemy.y + Math.sin(a) * 22;
        if (ctx.arena) {
          const safe = ctx.arena.resolveArenaConstraints(mx, my, 12, ctx.bounds);
          mx = safe.x;
          my = safe.y;
        }
        const mini = new Enemy('swarmer', mx, my, 0.72, 1.48, ctx.player.x, enemy.waveNumber);
        mini.isMiniSplitter = true;
        mini.radius = Math.max(10, Math.round(mini.radius * 0.76));
        mini.kbX = Math.cos(a) * 180;
        mini.kbY = Math.sin(a) * 180;
        ctx.enemies.push(mini);
      }
      ctx.particles.spawnShockwave(enemy.x, enemy.y, 58, '#8a4bc4', 3.5, 0.28, 'ground');
    }

    const isElite = enemy.eliteKind !== null;
    ctx.xpGems.push(
      new XpGem(
        enemy.x,
        enemy.y,
        isElite ? Math.round(enemy.def.xpValue * 2.1) : enemy.def.xpValue,
        isElite ? Math.max(4, Math.round(enemy.def.shardValue * 2.4)) : enemy.def.shardValue,
        isElite ? 'large' : enemy.def.xpTier
      )
    );

    if (isElite) {
      ctx.camera.addTrauma(0.24);
      ctx.loop.triggerHitStop(GAME_FEEL_CONFIG.hitStopHeavy);
      ctx.onEliteKilled?.(enemy);
    } else if (enemy.archetype === 'charger') {
      ctx.camera.addTrauma(0.22);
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
    const isSweep = def.meleeStyle === 'sweep';

    if (w.animPhase === 'idle' && w.cooldown <= 0 && nearest) {
      w.cooldown = actor.getWeaponCooldown(w);
      w.hitEnemyIds.clear();
      w.attackReach = effectiveRange;
      w.sweepDir = w.sweepDir === 1 ? -1 : 1;

      // Capture exact starting state so windup blends with ZERO snapping or teleporting!
      w.attackStartX = w.orbitX - actor.x;
      w.attackStartY = w.orbitY - actor.y;
      w.attackStartAngle = w.aimAngle;

      if (isSweep) {
        const dSq = distSq(actor.x, actor.y, nearest.x, nearest.y);
        w.attackAngle =
          dSq < 1 ? actor.facingAngle : angleBetween(actor.x, actor.y, nearest.x, nearest.y);
        w.attackTargetDist = effectiveRange;
      } else {
        // Thrusting weapons (Spear & Claw): lunge straight from orbit right into enemy body!
        const distFromOrbit = Math.hypot(nearest.x - w.orbitX, nearest.y - w.orbitY);
        w.attackAngle =
          distFromOrbit > 8
            ? angleBetween(w.orbitX, w.orbitY, nearest.x, nearest.y)
            : distSq(actor.x, actor.y, nearest.x, nearest.y) > 1
              ? angleBetween(actor.x, actor.y, nearest.x, nearest.y)
              : actor.facingAngle;
        const tipOffset = w.weaponId === 'mushroom_spear' ? 22 : 14;
        w.attackTargetDist = clamp(
          distFromOrbit - tipOffset + nearest.radius * 0.25,
          28,
          Math.max(42, effectiveRange - 10)
        );
      }

      const speedScale = clamp(actor.attackSpeedMult, 1, 2.0);
      w.animPhase = 'windup';
      w.animElapsed = 0;
      w.animDuration =
        (def.meleeStyle === 'slash' ? 0.038 : def.meleeStyle === 'thrust' ? 0.055 : 0.068) /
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
          (def.meleeStyle === 'slash' ? 0.088 : def.meleeStyle === 'thrust' ? 0.11 : 0.135) /
          speedScale;

        ctx.audio.playMeleeSwing(def.meleeStyle ?? 'thrust');
        this.applyMeleeHitbox(actor, w, 0.35, ctx);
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
          (def.meleeStyle === 'slash' ? 0.11 : def.meleeStyle === 'thrust' ? 0.145 : 0.145) /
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

    // Both Thrust (Spear) & Fast Lunge-Claw hit cleanly along the lunge vector right into enemy body
    if (def.meleeStyle === 'thrust' || def.meleeStyle === 'slash') {
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const maxHitReach = Math.max(w.attackReach, w.attackTargetDist + 24);
      const currentReach = Math.max(actor.radius + 26, maxHitReach * clamp(easeOut * 1.08, 0.35, 1));
      const tipX = w.orbitX + cos * currentReach;
      const tipY = w.orbitY + sin * currentReach;
      const extraWidth = def.meleeStyle === 'slash' ? 8 : 0;

      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.isTargetable || w.hitEnemyIds.has(e.id)) continue;

        const pbR = pointBlankBase + extraWidth + e.radius;
        const dPlayerSq = distSq(actor.x, actor.y, e.x, e.y);
        let hit = dPlayerSq <= pbR * pbR;

        if (!hit) {
          const seg = pointToSegmentDistSq(e.x, e.y, w.orbitX, w.orbitY, tipX, tipY);
          const segR = hitWidth + extraWidth + e.radius;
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

    // Sweeping Scythe arc hitbox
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
    w.recoil = 1.0;
    w.recoilVel = 1.5;
    w.muzzleFlashTimer = 0.075;

    let fireAngle: number;
    if (distSq(w.orbitX, w.orbitY, nearest.x, nearest.y) > 34 * 34) {
      fireAngle = angleBetween(w.orbitX, w.orbitY, nearest.x, nearest.y);
    } else {
      const dSq = distSq(actor.x, actor.y, nearest.x, nearest.y);
      fireAngle =
        dSq < 1 ? actor.facingAngle : angleBetween(actor.x, actor.y, nearest.x, nearest.y);
    }
    // Smooth alignment nudge instead of jarring hard snap
    w.aimAngle += wrapAngleDiff(fireAngle, w.aimAngle) * 0.72;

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
