import {
  ArenaBounds,
  MapPowerUp,
  PowerUpKind,
  clamp,
  distSq,
  normalize,
  randRange,
} from '../core/types';
import { PALETTE, POWERUP_CONFIG } from '../data/config';
import { Player } from '../entities/Player';
import { ArenaSystem, SPAWN_SAFE_CLEARANCE } from './ArenaSystem';
import { CombatContext, CombatSystem } from './CombatSystem';

export interface ActiveShroomClone {
  id: number;
  ownerPlayerId: 1 | 2;
  actor: Player;
  lifetime: number;
  maxLifetime: number;
  orbitAngle: number;
}

const ALL_POWERUP_KINDS: readonly PowerUpKind[] = ['stealth', 'clone', 'shield', 'mega_bomb'];

let nextPowerUpId = 1;
let nextCloneId = 1;

/**
 * Random Map Power-ups System:
 * - Spawns 1 random power-up strictly inside clean open arena space (>= 60px from pools & rocks,
 *   up to 20 retries) every 14–20s (max 2 simultaneous on map, expires after 12s).
 */
export class PowerUpSystem {
  public readonly items: MapPowerUp[] = [];
  public readonly clones: ActiveShroomClone[] = [];

  private spawnTimer: number = randRange(9, 13);
  private lastKind: PowerUpKind | null = null;

  public clear(): void {
    this.items.length = 0;
    this.clones.length = 0;
    this.spawnTimer = randRange(9, 13);
    this.lastKind = null;
  }

  public resetForWave(): void {
    this.items.length = 0;
    this.clones.length = 0;
    this.spawnTimer = randRange(
      POWERUP_CONFIG.spawnIntervalMin * 0.68,
      POWERUP_CONFIG.spawnIntervalMax * 0.72
    );
  }

  public clampToBounds(bounds: ArenaBounds): void {
    const pad = 42;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      it.x = clamp(it.x, bounds.left + pad, bounds.right - pad);
      it.y = clamp(it.y, bounds.top + pad, bounds.bottom - pad);
    }
    for (let i = 0; i < this.clones.length; i++) {
      this.clones[i].actor.clampToBounds(bounds);
    }
  }

  /**
   * Spawns a power-up strictly in safe open arena space (>= 60px away from any pool/rock),
   * retrying up to 20 times before giving up cleanly.
   */
  public spawnPowerUp(
    bounds: ArenaBounds,
    players: readonly Player[],
    arena?: ArenaSystem,
    forcedKind?: PowerUpKind
  ): MapPowerUp | null {
    if (this.items.length >= POWERUP_CONFIG.maxOnMap) return null;

    let kind = forcedKind;
    if (!kind) {
      const pool = this.lastKind
        ? ALL_POWERUP_KINDS.filter((k) => k !== this.lastKind)
        : ALL_POWERUP_KINDS;
      kind = pool[Math.floor(Math.random() * pool.length)];
    }
    this.lastKind = kind;

    const pad = 64;
    const minX = bounds.left + pad;
    const maxX = Math.max(minX, bounds.right - pad);
    const minY = bounds.top + pad;
    const maxY = Math.max(minY, bounds.bottom - pad);

    let x = 0;
    let y = 0;
    let found = false;

    for (let attempt = 0; attempt < 20; attempt++) {
      const cx = randRange(minX, maxX);
      const cy = randRange(minY, maxY);

      if (arena && arena.isPointUnsafeForSpawn(cx, cy, SPAWN_SAFE_CLEARANCE)) {
        continue;
      }

      let tooClose = false;
      for (let i = 0; i < players.length; i++) {
        if (distSq(cx, cy, players[i].x, players[i].y) < 110 * 110) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        for (let i = 0; i < this.items.length; i++) {
          if (distSq(cx, cy, this.items[i].x, this.items[i].y) < 120 * 120) {
            tooClose = true;
            break;
          }
        }
      }
      if (!tooClose || attempt >= 15) {
        x = cx;
        y = cy;
        found = true;
        break;
      }
    }

    if (!found) {
      if (arena) {
        const safe = arena.getSafeSpawnPoint(
          (bounds.left + bounds.right) * 0.5,
          (bounds.top + bounds.bottom) * 0.5,
          24,
          bounds,
          SPAWN_SAFE_CLEARANCE
        );
        if (arena.isPointUnsafeForSpawn(safe.x, safe.y, SPAWN_SAFE_CLEARANCE)) {
          return null;
        }
        x = safe.x;
        y = safe.y;
      } else {
        x = randRange(minX, maxX);
        y = randRange(minY, maxY);
      }
    }

    const item: MapPowerUp = {
      id: nextPowerUpId++,
      kind,
      x,
      y,
      lifetime: POWERUP_CONFIG.itemLifetime,
      maxLifetime: POWERUP_CONFIG.itemLifetime,
      bobOffset: Math.random() * Math.PI * 2,
    };
    this.items.push(item);
    return item;
  }

  public update(
    dt: number,
    waveNumber: number,
    bounds: ArenaBounds,
    players: readonly Player[],
    combatCtx: CombatContext,
    combat: CombatSystem,
    arena?: ArenaSystem
  ): void {
    // 1. Spawn cadence (14–20s, max 2 active items)
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = randRange(POWERUP_CONFIG.spawnIntervalMin, POWERUP_CONFIG.spawnIntervalMax);
      if (this.items.length < POWERUP_CONFIG.maxOnMap) {
        const spawned = this.spawnPowerUp(bounds, players, arena);
        if (spawned) {
          combatCtx.particles.spawnShockwave(
            spawned.x,
            spawned.y,
            40,
            this.getKindColor(spawned.kind),
            3.0,
            0.26,
            'ground'
          );
        }
      }
    }

    // 2. Decay & Pickup check for all living players
    const pickupReach = POWERUP_CONFIG.pickupRadius + 16;
    const pickupReachSq = pickupReach * pickupReach;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.lifetime -= dt;
      if (item.lifetime <= 0) {
        this.items.splice(i, 1);
        continue;
      }

      let pickedBy: Player | null = null;
      for (let p = 0; p < players.length; p++) {
        const pl = players[p];
        if (!pl.isAlive) continue;
        if (distSq(item.x, item.y, pl.x, pl.y) <= pickupReachSq) {
          pickedBy = pl;
          break;
        }
      }

      if (pickedBy) {
        this.items.splice(i, 1);
        this.applyPowerUp(item, pickedBy, waveNumber, bounds, combatCtx, combat);
      }
    }

    // 3. Update active Shroom Clones (smart escort/combat AI + weapon attacks)
    this.updateClones(dt, bounds, players, combatCtx, combat);
  }

  private applyPowerUp(
    item: MapPowerUp,
    player: Player,
    waveNumber: number,
    bounds: ArenaBounds,
    ctx: CombatContext,
    combat: CombatSystem
  ): void {
    const color = this.getKindColor(item.kind);

    if (item.kind === 'stealth') {
      player.activateStealth();
      ctx.audio.playPowerUp();
      ctx.particles.spawnPowerUpPickupBurst(player.x, player.y, color);
      ctx.onNetVfx?.('pu', player.x, player.y, 0);
    } else if (item.kind === 'shield') {
      player.activateShield();
      ctx.audio.playPowerUp();
      ctx.particles.spawnPowerUpPickupBurst(player.x, player.y, color);
      ctx.onNetVfx?.('pu', player.x, player.y, 2);
    } else if (item.kind === 'clone') {
      this.spawnCloneForPlayer(player, bounds);
      player.cloneTimer = POWERUP_CONFIG.cloneDuration;
      ctx.audio.playPowerUp();
      ctx.particles.spawnPowerUpPickupBurst(player.x, player.y, color);
      ctx.onNetVfx?.('pu', player.x, player.y, 1);
    } else if (item.kind === 'mega_bomb') {
      this.triggerMegaBomb(item.x, item.y, waveNumber, ctx, combat);
    }
  }

  private spawnCloneForPlayer(owner: Player, bounds: ArenaBounds): void {
    // Replace existing clone for the same owner to keep action super crisp and capped
    for (let i = this.clones.length - 1; i >= 0; i--) {
      if (this.clones[i].ownerPlayerId === owner.playerId) {
        this.clones.splice(i, 1);
      }
    }

    const angle = Math.random() * Math.PI * 2;
    const startX = clamp(owner.x + Math.cos(angle) * 58, bounds.left + 28, bounds.right - 28);
    const startY = clamp(owner.y + Math.sin(angle) * 58, bounds.top + 28, bounds.bottom - 28);

    const cloneActor = new Player(startX, startY, owner.variant, owner.playerId, {
      heroId: owner.heroId,
    });
    cloneActor.level = owner.level;
    cloneActor.upgrades.clear();
    owner.upgrades.forEach((stacks, id) => {
      cloneActor.upgrades.set(id, stacks);
    });
    cloneActor.weapons.length = 0;
    for (let i = 0; i < owner.weapons.length; i++) {
      const w = owner.weapons[i];
      cloneActor.addWeapon(w.weaponId, w.tier);
    }
    cloneActor.updateWeaponSlots();

    this.clones.push({
      id: nextCloneId++,
      ownerPlayerId: owner.playerId,
      actor: cloneActor,
      lifetime: POWERUP_CONFIG.cloneDuration,
      maxLifetime: POWERUP_CONFIG.cloneDuration,
      orbitAngle: angle,
    });
  }

  private triggerMegaBomb(
    x: number,
    y: number,
    waveNumber: number,
    ctx: CombatContext,
    combat: CombatSystem
  ): void {
    const radius = POWERUP_CONFIG.megaBombRadius;
    const radiusSq = radius * radius;
    const bombDamage = 145 + waveNumber * 28;

    ctx.audio.playMegaBomb();
    ctx.camera.addTrauma(0.32);
    ctx.particles.spawnExplosion(x, y, radius, PALETTE.bombRed, PALETTE.bombGold);
    ctx.particles.spawnShockwave(x, y, radius * 1.08, PALETTE.warmBone, 5.2, 0.32, 'top');
    ctx.onNetVfx?.('bomb', x, y, radius);

    // Clear enemy projectiles in blast zone
    for (let i = ctx.projectiles.length - 1; i >= 0; i--) {
      const p = ctx.projectiles[i];
      if (p.owner === 'enemy' && distSq(x, y, p.x, p.y) <= radiusSq) {
        p.alive = false;
        ctx.projectiles.splice(i, 1);
      }
    }

    // Heavily damage / obliterate enemies in wide blast radius (drops their coins/XP immediately!)
    for (let i = ctx.enemies.length - 1; i >= 0; i--) {
      const e = ctx.enemies[i];
      if (!e.isTargetable) continue;
      const reach = radius + e.radius;
      if (distSq(x, y, e.x, e.y) <= reach * reach) {
        const away = normalize(e.x - x, e.y - y);
        const dx = away.x === 0 && away.y === 0 ? 1 : away.x;
        combat.damageEnemy(
          e,
          bombDamage,
          dx,
          away.y,
          360,
          ctx,
          PALETTE.bombGold,
          1.22
        );
      }
    }
  }

  private updateClones(
    dt: number,
    bounds: ArenaBounds,
    players: readonly Player[],
    combatCtx: CombatContext,
    combat: CombatSystem
  ): void {
    for (let i = this.clones.length - 1; i >= 0; i--) {
      const c = this.clones[i];
      c.lifetime -= dt;

      const owner = players.find((p) => p.playerId === c.ownerPlayerId) ?? players[0];
      if (owner) {
        owner.cloneTimer = Math.max(0, c.lifetime);
      }

      if (c.lifetime <= 0) {
        // Light smoke puff on expiration
        combatCtx.particles.spawnDustPuff(c.actor.x, c.actor.y, 0, -1, true);
        combatCtx.particles.spawnShockwave(c.actor.x, c.actor.y, 34, PALETTE.cloneCyan, 2.6, 0.2, 'top');
        this.clones.splice(i, 1);
        continue;
      }

      // Smart clone movement: flank around owner while engaging nearest enemy!
      c.orbitAngle += dt * 1.45;
      const anchorX = owner ? owner.x : (bounds.left + bounds.right) * 0.5;
      const anchorY = owner ? owner.y : (bounds.top + bounds.bottom) * 0.5;

      let targetX = anchorX + Math.cos(c.orbitAngle) * 86;
      let targetY = anchorY + Math.sin(c.orbitAngle) * 74;

      // Find nearest targetable enemy within 320px to weave toward combat range
      let bestEnemyDistSq = 320 * 320;
      let bestEnemyX = 0;
      let bestEnemyY = 0;
      let hasEnemy = false;
      for (let j = 0; j < combatCtx.enemies.length; j++) {
        const e = combatCtx.enemies[j];
        if (!e.isTargetable) continue;
        const dSq = distSq(c.actor.x, c.actor.y, e.x, e.y);
        if (dSq < bestEnemyDistSq) {
          bestEnemyDistSq = dSq;
          bestEnemyX = e.x;
          bestEnemyY = e.y;
          hasEnemy = true;
        }
      }

      if (hasEnemy) {
        const dirToEnemy = normalize(bestEnemyX - c.actor.x, bestEnemyY - c.actor.y);
        if (bestEnemyDistSq > 135 * 135) {
          // Move closer to engage
          targetX = bestEnemyX - dirToEnemy.x * 105;
          targetY = bestEnemyY - dirToEnemy.y * 105;
        } else if (bestEnemyDistSq < 72 * 72) {
          // Strafe back slightly to avoid hugging
          targetX = c.actor.x - dirToEnemy.x * 65 - dirToEnemy.y * 45;
          targetY = c.actor.y - dirToEnemy.y * 65 + dirToEnemy.x * 45;
        } else {
          // Orbit strafe around target
          targetX = c.actor.x - dirToEnemy.y * 70;
          targetY = c.actor.y + dirToEnemy.x * 70;
        }
        // Keep softly tethered to owner so it stays helpful
        if (distSq(targetX, targetY, anchorX, anchorY) > 260 * 260) {
          targetX = anchorX + (targetX - anchorX) * 0.55;
          targetY = anchorY + (targetY - anchorY) * 0.55;
        }
      }

      const steer = normalize(targetX - c.actor.x, targetY - c.actor.y);
      const distToTargetSq = distSq(c.actor.x, c.actor.y, targetX, targetY);
      const moveScale = distToTargetSq > 16 * 16 ? 0.92 : 0.25;
      c.actor.update(dt, steer.x * moveScale, steer.y * moveScale, bounds);

      // Clone fires & swings all its weapons independently!
      combat.updateActorWeapons(dt, c.actor, combatCtx);
    }
  }

  public getKindColor(kind: PowerUpKind): string {
    if (kind === 'stealth') return PALETTE.stealthPurple;
    if (kind === 'clone') return PALETTE.cloneCyan;
    if (kind === 'shield') return PALETTE.shieldBlue;
    return PALETTE.bombRed;
  }
}
