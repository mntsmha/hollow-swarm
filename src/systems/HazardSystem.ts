import {
  ArenaBounds,
  WaveHazardConfig,
  clamp,
  distSq,
  normalize,
  randRange,
} from '../core/types';
import { COOP_CONFIG, PALETTE } from '../data/config';
import { Player } from '../entities/Player';
import { CombatContext, CombatSystem } from './CombatSystem';

export interface SkyMeteor {
  id: number;
  x: number;
  y: number;
  radius: number;
  isFire: boolean;
  damage: number;
  elapsed: number;
  duration: number;
  seed: number;
}

export type TrackingBeamPhase = 'inactive' | 'cooldown' | 'telegraph' | 'active';

export interface BeamScorchPoint {
  x: number;
  y: number;
  radius: number;
  lifetime: number;
  maxLifetime: number;
}

export interface TrackingBeamState {
  phase: TrackingBeamPhase;
  x: number;
  y: number;
  radius: number;
  timer: number;
  phaseDuration: number;
  trackSpeed: number;
  tickDamage: number;
  tickInterval: number;
  damageTickTimer: number;
  scorchSpawnTimer: number;
  sfxTimer: number;
}

export interface HazardCallbacks {
  onPlayerHit: (target: Player, amount: number, sourceX: number, sourceY: number) => void;
}

let nextMeteorId = 1;

/**
 * Wave Hazards System (v0.8):
 * - Falling Cave Rocks & Magma Fireballs from the top of the screen with growing ground shadow
 *   and dashed warning ring.
 * - Tracking Ceiling Laser Beam with dashed aiming line -> 3-layer plasma beam + smooth continuous
 *   lineTo burn trail that fades cleanly over 1.2s!
 * - Co-op mode increases hazard cadence and targets any living non-stealthed player.
 */
export class HazardSystem {
  public readonly meteors: SkyMeteor[] = [];
  public readonly scorchTrail: BeamScorchPoint[] = [];
  public readonly beam: TrackingBeamState = {
    phase: 'inactive',
    x: 0,
    y: 0,
    radius: 24,
    timer: 0,
    phaseDuration: 1,
    trackSpeed: 165,
    tickDamage: 12,
    tickInterval: 0.34,
    damageTickTimer: 0,
    scorchSpawnTimer: 0,
    sfxTimer: 0,
  };

  private config: WaveHazardConfig | undefined;
  private isCoop = false;
  private meteorSpawnTimer = 2.5;

  public configureForWave(hazards: WaveHazardConfig | undefined, isCoop = false): void {
    this.clear();
    this.config = hazards;
    this.isCoop = isCoop;
    const tempo = isCoop ? COOP_CONFIG.hazardTempoMultiplier : 1.0;

    if (hazards?.meteors) {
      this.meteorSpawnTimer = randRange(1.6, 2.3) * tempo;
    }
    if (hazards?.trackingBeam) {
      this.beam.phase = 'cooldown';
      this.beam.timer = hazards.trackingBeam.initialDelay * tempo;
      this.beam.phaseDuration = this.beam.timer;
      this.beam.radius = hazards.trackingBeam.beamRadius;
      this.beam.trackSpeed = hazards.trackingBeam.trackSpeed * (isCoop ? 1.08 : 1.0);
      this.beam.tickDamage = hazards.trackingBeam.tickDamage;
      this.beam.tickInterval = hazards.trackingBeam.tickInterval;
    } else {
      this.beam.phase = 'inactive';
    }
  }

  public clear(): void {
    this.meteors.length = 0;
    this.scorchTrail.length = 0;
    this.beam.phase = 'inactive';
    this.beam.timer = 0;
  }

  /**
   * Drops falling cave rocks from the ceiling when the Brood Queen slams a wall!
   */
  public spawnBossCeilingRocks(
    count: number,
    targetX: number,
    targetY: number,
    bounds: ArenaBounds
  ): void {
    const pad = 64;
    const minX = bounds.left + pad;
    const maxX = Math.max(minX, bounds.right - pad);
    const minY = bounds.top + pad;
    const maxY = Math.max(minY, bounds.bottom - pad);
    for (let i = 0; i < count; i++) {
      const ang = randRange(0, Math.PI * 2);
      const d = randRange(50, 210);
      this.meteors.push({
        id: nextMeteorId++,
        x: clamp(targetX + Math.cos(ang) * d, minX, maxX),
        y: clamp(targetY + Math.sin(ang) * d, minY, maxY),
        radius: 44,
        isFire: false,
        damage: 20,
        elapsed: 0,
        duration: 1.25 + i * 0.12,
        seed: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * Activates a tracking ceiling laser beam during Boss Phase 3 (Enraged)!
   */
  public enableBossLaser(): void {
    if (this.config?.trackingBeam && this.beam.phase !== 'inactive') return;
    this.config = {
      ...this.config,
      trackingBeam: {
        initialDelay: 1.2,
        cooldown: 5.5,
        telegraphDuration: 0.9,
        activeDuration: 3.2,
        beamRadius: 24,
        trackSpeed: 170,
        tickDamage: 12,
        tickInterval: 0.34,
      },
    };
    this.beam.phase = 'cooldown';
    this.beam.timer = 1.0;
    this.beam.phaseDuration = 1.0;
    this.beam.radius = 24;
    this.beam.trackSpeed = 170;
    this.beam.tickDamage = 12;
    this.beam.tickInterval = 0.34;
  }

  public clampToBounds(bounds: ArenaBounds): void {
    for (let i = 0; i < this.meteors.length; i++) {
      const m = this.meteors[i];
      const pad = m.radius + 10;
      m.x = clamp(m.x, bounds.left + pad, bounds.right - pad);
      m.y = clamp(m.y, bounds.top + pad, bounds.bottom - pad);
    }
    if (this.beam.phase === 'telegraph' || this.beam.phase === 'active') {
      const pad = this.beam.radius + 12;
      this.beam.x = clamp(this.beam.x, bounds.left + pad, bounds.right - pad);
      this.beam.y = clamp(this.beam.y, bounds.top + pad, bounds.bottom - pad);
    }
  }

  public update(
    dt: number,
    bounds: ArenaBounds,
    ctx: CombatContext,
    combat: CombatSystem,
    callbacks: HazardCallbacks
  ): void {
    for (let i = this.scorchTrail.length - 1; i >= 0; i--) {
      const s = this.scorchTrail[i];
      s.lifetime -= dt;
      if (s.lifetime <= 0) {
        this.scorchTrail.splice(i, 1);
      }
    }

    this.updateMeteors(dt, bounds, ctx, combat, callbacks);
    this.updateTrackingBeam(dt, bounds, ctx, combat, callbacks);
  }

  private pickTargetPlayer(players: readonly Player[], refX?: number, refY?: number): Player {
    const candidates = players.filter((p) => p.isAlive && !p.isStealthed);
    const pool = candidates.length > 0 ? candidates : players.filter((p) => p.isAlive);
    if (pool.length === 0) return players[0];
    if (pool.length === 1 || refX === undefined || refY === undefined) {
      return pool[Math.floor(Math.random() * pool.length)];
    }
    let best = pool[0];
    let bestDSq = distSq(refX, refY, best.x, best.y);
    for (let i = 1; i < pool.length; i++) {
      const dSq = distSq(refX, refY, pool[i].x, pool[i].y);
      if (dSq < bestDSq) {
        bestDSq = dSq;
        best = pool[i];
      }
    }
    return best;
  }

  private updateMeteors(
    dt: number,
    bounds: ArenaBounds,
    ctx: CombatContext,
    combat: CombatSystem,
    callbacks: HazardCallbacks
  ): void {
    const cfg = this.config?.meteors;
    if (cfg) {
      this.meteorSpawnTimer -= dt;
      if (this.meteorSpawnTimer <= 0) {
        const tempo = this.isCoop ? COOP_CONFIG.hazardTempoMultiplier : 1.0;
        this.meteorSpawnTimer = randRange(cfg.intervalMin, cfg.intervalMax) * tempo;
        const baseCount =
          cfg.countMin + Math.floor(Math.random() * (cfg.countMax - cfg.countMin + 1));
        const count = this.isCoop ? baseCount + 1 : baseCount;
        this.spawnMeteorVolley(count, cfg, bounds, ctx);
      }
    }

    const { players, enemies, particles, camera, audio } = ctx;

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.elapsed += dt;

      if (m.elapsed >= m.duration) {
        this.meteors.splice(i, 1);
        audio.playMeteorImpact(m.isFire);
        camera.addTrauma(m.isFire ? 0.2 : 0.16);
        ctx.onNetVfx?.('met', m.x, m.y, m.radius, m.isFire ? 1 : 0);

        if (m.isFire) {
          particles.spawnExplosion(m.x, m.y, m.radius * 1.12, PALETTE.ember, PALETTE.emberBright);
          particles.spawnScorchDecal(m.x, m.y, m.radius * 0.56);
        } else {
          particles.spawnRockShatter(m.x, m.y, m.radius);
        }

        // Check ALL living players (Shield & Dash i-frames handled in onPlayerHit!)
        for (let p = 0; p < players.length; p++) {
          const pl = players[p];
          if (!pl.isAlive || pl.isInvulnerable) continue;
          const pReach = m.radius + pl.radius * 0.58;
          if (distSq(m.x, m.y, pl.x, pl.y) <= pReach * pReach) {
            callbacks.onPlayerHit(pl, m.damage, m.x, m.y);
          }
        }

        const enemySplashDmg = Math.round(m.damage * 0.75);
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (!e.isTargetable) continue;
          const eReach = m.radius + e.radius * 0.7;
          if (distSq(m.x, m.y, e.x, e.y) <= eReach * eReach) {
            const away = normalize(e.x - m.x, e.y - m.y);
            const dx = away.x === 0 && away.y === 0 ? 1 : away.x;
            combat.damageEnemy(
              e,
              enemySplashDmg,
              dx,
              away.y,
              210,
              ctx,
              m.isFire ? PALETTE.emberBright : PALETTE.warmBone,
              0.95
            );
          }
        }
      }
    }
  }

  private spawnMeteorVolley(
    count: number,
    cfg: NonNullable<WaveHazardConfig['meteors']>,
    bounds: ArenaBounds,
    ctx: CombatContext
  ): void {
    const { players, audio } = ctx;
    const pad = cfg.radius + 18;
    const minX = bounds.left + pad;
    const maxX = Math.max(minX, bounds.right - pad);
    const minY = bounds.top + pad;
    const maxY = Math.max(minY, bounds.bottom - pad);

    const spawnedPoints: { x: number; y: number }[] = [];
    for (let i = 0; i < count; i++) {
      const target = this.pickTargetPlayer(players);
      let tx: number;
      let ty: number;

      if (i === 0 || (this.isCoop && i === 1 && players.length > 1)) {
        const chosen = this.isCoop && i === 1 ? players[1] : target;
        const lead = randRange(0.28, 0.58);
        const jitterA = Math.random() * Math.PI * 2;
        const jitterR = randRange(12, 62);
        tx = chosen.x + chosen.vx * lead + Math.cos(jitterA) * jitterR;
        ty = chosen.y + chosen.vy * lead + Math.sin(jitterA) * jitterR;
      } else {
        const ang = Math.random() * Math.PI * 2;
        const r = randRange(85, 225);
        tx = target.x + Math.cos(ang) * r;
        ty = target.y + Math.sin(ang) * r;
      }

      tx = clamp(tx, minX, maxX);
      ty = clamp(ty, minY, maxY);

      for (let tries = 0; tries < 5; tries++) {
        let tooClose = false;
        for (let k = 0; k < spawnedPoints.length; k++) {
          if (distSq(tx, ty, spawnedPoints[k].x, spawnedPoints[k].y) < (cfg.radius * 1.9) ** 2) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) break;
        const ang = Math.random() * Math.PI * 2;
        tx = clamp(tx + Math.cos(ang) * cfg.radius * 2.1, minX, maxX);
        ty = clamp(ty + Math.sin(ang) * cfg.radius * 2.1, minY, maxY);
      }

      spawnedPoints.push({ x: tx, y: ty });
      const isFire = Math.random() < cfg.fireChance;

      this.meteors.push({
        id: nextMeteorId++,
        x: tx,
        y: ty,
        radius: cfg.radius,
        isFire,
        damage: isFire ? cfg.fireDamage : cfg.rockDamage,
        elapsed: 0,
        duration: cfg.telegraphDuration,
        seed: Math.random() * Math.PI * 2,
      });
    }

    if (count > 0) {
      audio.playMeteorWarn();
    }
  }

  private updateTrackingBeam(
    dt: number,
    bounds: ArenaBounds,
    ctx: CombatContext,
    combat: CombatSystem,
    callbacks: HazardCallbacks
  ): void {
    const cfg = this.config?.trackingBeam;
    if (!cfg || this.beam.phase === 'inactive') return;

    const { players, enemies, particles, camera, audio } = ctx;
    const pad = this.beam.radius + 16;
    const minX = bounds.left + pad;
    const maxX = Math.max(minX, bounds.right - pad);
    const minY = bounds.top + pad;
    const maxY = Math.max(minY, bounds.bottom - pad);
    const tempo = this.isCoop ? COOP_CONFIG.hazardTempoMultiplier : 1.0;

    if (this.beam.phase === 'cooldown') {
      this.beam.timer -= dt;
      if (this.beam.timer <= 0) {
        const target = this.pickTargetPlayer(players);
        this.beam.phase = 'telegraph';
        this.beam.timer = cfg.telegraphDuration;
        this.beam.phaseDuration = cfg.telegraphDuration;
        const offsetA = Math.random() * Math.PI * 2;
        const offsetR = randRange(72, 118);
        this.beam.x = clamp(target.x + Math.cos(offsetA) * offsetR, minX, maxX);
        this.beam.y = clamp(target.y + Math.sin(offsetA) * offsetR, minY, maxY);
        audio.playLaserCharge();
      }
      return;
    }

    if (this.beam.phase === 'telegraph') {
      this.beam.timer -= dt;
      const progress = clamp(1 - this.beam.timer / Math.max(0.01, this.beam.phaseDuration), 0, 1);

      if (progress < 0.55) {
        const target = this.pickTargetPlayer(players, this.beam.x, this.beam.y);
        const dir = normalize(target.x - this.beam.x, target.y - this.beam.y);
        const driftSpeed = cfg.trackSpeed * 0.42;
        this.beam.x = clamp(this.beam.x + dir.x * driftSpeed * dt, minX, maxX);
        this.beam.y = clamp(this.beam.y + dir.y * driftSpeed * dt, minY, maxY);
      }

      if (this.beam.timer <= 0) {
        this.beam.phase = 'active';
        this.beam.timer = cfg.activeDuration;
        this.beam.phaseDuration = cfg.activeDuration;
        this.beam.damageTickTimer = 0.04;
        this.beam.scorchSpawnTimer = 0;
        this.beam.sfxTimer = 0;
        this.scorchTrail.length = 0; // Fresh continuous scorch path!
        camera.addTrauma(0.18);
        particles.spawnExplosion(
          this.beam.x,
          this.beam.y,
          this.beam.radius * 1.85,
          PALETTE.laserOuter,
          PALETTE.laserCore
        );
        audio.playLaserBeamTick();
      }
      return;
    }

    if (this.beam.phase === 'active') {
      this.beam.timer -= dt;

      const target = this.pickTargetPlayer(players, this.beam.x, this.beam.y);
      const dx = target.x - this.beam.x;
      const dy = target.y - this.beam.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 9) {
        const d = Math.sqrt(dSq);
        const step = Math.min(d, this.beam.trackSpeed * dt);
        this.beam.x = clamp(this.beam.x + (dx / d) * step, minX, maxX);
        this.beam.y = clamp(this.beam.y + (dy / d) * step, minY, maxY);
      }

      // Smooth continuous scorch polyline points fading within 1.2s!
      this.beam.scorchSpawnTimer -= dt;
      if (this.beam.scorchSpawnTimer <= 0) {
        this.beam.scorchSpawnTimer = 0.045;
        this.scorchTrail.push({
          x: this.beam.x,
          y: this.beam.y,
          radius: this.beam.radius * 0.9,
          lifetime: 1.2,
          maxLifetime: 1.2,
        });
        if (this.scorchTrail.length > 36) {
          this.scorchTrail.shift();
        }
        particles.spawnLaserSparks(this.beam.x, this.beam.y);
      }

      this.beam.sfxTimer -= dt;
      if (this.beam.sfxTimer <= 0) {
        this.beam.sfxTimer = 0.18;
        audio.playLaserBeamTick();
        camera.addTrauma(0.03);
      }

      this.beam.damageTickTimer -= dt;
      if (this.beam.damageTickTimer <= 0) {
        this.beam.damageTickTimer = this.beam.tickInterval;

        for (let p = 0; p < players.length; p++) {
          const pl = players[p];
          if (!pl.isAlive || pl.isInvulnerable) continue;
          const pReach = this.beam.radius + pl.radius * 0.58;
          if (distSq(this.beam.x, this.beam.y, pl.x, pl.y) <= pReach * pReach) {
            callbacks.onPlayerHit(pl, this.beam.tickDamage, this.beam.x, this.beam.y);
          }
        }

        const enemyBurnDmg = Math.max(6, Math.round(this.beam.tickDamage * 0.7));
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (!e.isTargetable) continue;
          const eReach = this.beam.radius + e.radius * 0.65;
          if (distSq(this.beam.x, this.beam.y, e.x, e.y) <= eReach * eReach) {
            const away = normalize(e.x - this.beam.x, e.y - this.beam.y);
            combat.damageEnemy(
              e,
              enemyBurnDmg,
              away.x,
              away.y,
              75,
              ctx,
              PALETTE.laserScorch,
              0.88
            );
          }
        }
      }

      if (this.beam.timer <= 0) {
        this.beam.phase = 'cooldown';
        this.beam.timer = cfg.cooldown * tempo;
        this.beam.phaseDuration = this.beam.timer;
        particles.spawnDustPuff(this.beam.x, this.beam.y, 0, -1, false);
      }
    }
  }
}
