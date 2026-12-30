import {
  ArenaBounds,
  WaveHazardConfig,
  clamp,
  distSq,
  normalize,
  randRange,
} from '../core/types';
import { PALETTE } from '../data/config';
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
  onPlayerDamaged: (amount: number, sourceX: number, sourceY: number) => void;
}

let nextMeteorId = 1;

/**
 * Wave Hazards System (v0.7):
 * - Falling Cave Rocks & Magma Fireballs from the ceiling (starts Wave 3, recurs in configured waves)
 *   with crisp 0.85s filling ground warning shadow/circle before impact.
 * - Tracking Ceiling Laser Beam (starts Wave 4, recurs in configured waves)
 *   with 0.9s target lock reticle -> ~3.5s active vertical beam chasing the player & leaving a glowing burn trail.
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
  private meteorSpawnTimer = 2.5;

  public configureForWave(hazards: WaveHazardConfig | undefined): void {
    this.clear();
    this.config = hazards;

    if (hazards?.meteors) {
      this.meteorSpawnTimer = randRange(1.8, 2.5);
    }
    if (hazards?.trackingBeam) {
      this.beam.phase = 'cooldown';
      this.beam.timer = hazards.trackingBeam.initialDelay;
      this.beam.phaseDuration = hazards.trackingBeam.initialDelay;
      this.beam.radius = hazards.trackingBeam.beamRadius;
      this.beam.trackSpeed = hazards.trackingBeam.trackSpeed;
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
    // 1. Decay glowing ground scorch trail behind the tracking laser
    for (let i = this.scorchTrail.length - 1; i >= 0; i--) {
      const s = this.scorchTrail[i];
      s.lifetime -= dt;
      if (s.lifetime <= 0) {
        this.scorchTrail.splice(i, 1);
      }
    }

    // 2. Update Falling Sky Rocks & Fireballs
    this.updateMeteors(dt, bounds, ctx, combat, callbacks);

    // 3. Update Tracking Ceiling Laser Beam
    this.updateTrackingBeam(dt, bounds, ctx, combat, callbacks);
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
        this.meteorSpawnTimer = randRange(cfg.intervalMin, cfg.intervalMax);
        const count =
          cfg.countMin + Math.floor(Math.random() * (cfg.countMax - cfg.countMin + 1));
        this.spawnMeteorVolley(count, cfg, bounds, ctx);
      }
    }

    const { player, enemies, particles, camera, audio } = ctx;

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.elapsed += dt;

      if (m.elapsed >= m.duration) {
        // IMPACT!
        this.meteors.splice(i, 1);
        audio.playMeteorImpact(m.isFire);
        camera.addTrauma(m.isFire ? 0.22 : 0.17);

        if (m.isFire) {
          particles.spawnExplosion(m.x, m.y, m.radius * 1.12, PALETTE.ember, PALETTE.emberBright);
          particles.spawnScorchDecal(m.x, m.y, m.radius * 0.72);
        } else {
          particles.spawnRockShatter(m.x, m.y, m.radius);
        }

        // Player impact check (respecting dash & post-hit i-frames)
        const pReach = m.radius + player.radius * 0.58;
        if (distSq(m.x, m.y, player.x, player.y) <= pReach * pReach && !player.isInvulnerable) {
          if (player.takeDamage(m.damage)) {
            callbacks.onPlayerDamaged(m.damage, m.x, m.y);
          }
        }

        // Collateral impact on enemies caught directly beneath the falling boulder/fireball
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
    const { player, audio } = ctx;
    const pad = cfg.radius + 18;
    const minX = bounds.left + pad;
    const maxX = Math.max(minX, bounds.right - pad);
    const minY = bounds.top + pad;
    const maxY = Math.max(minY, bounds.bottom - pad);

    const spawnedPoints: { x: number; y: number }[] = [];
    for (let i = 0; i < count; i++) {
      let tx: number;
      let ty: number;

      if (i === 0) {
        // First rock/fireball targets slightly ahead of player's path or near them
        const lead = randRange(0.28, 0.58);
        const jitterA = Math.random() * Math.PI * 2;
        const jitterR = randRange(12, 62);
        tx = player.x + player.vx * lead + Math.cos(jitterA) * jitterR;
        ty = player.y + player.vy * lead + Math.sin(jitterA) * jitterR;
      } else {
        // Additional rocks scatter around the player's local combat zone
        const ang = Math.random() * Math.PI * 2;
        const r = randRange(85, 225);
        tx = player.x + Math.cos(ang) * r;
        ty = player.y + Math.sin(ang) * r;
      }

      tx = clamp(tx, minX, maxX);
      ty = clamp(ty, minY, maxY);

      // Avoid stacking two meteors on the exact same circle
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

    const { player, enemies, particles, camera, audio } = ctx;
    const pad = this.beam.radius + 16;
    const minX = bounds.left + pad;
    const maxX = Math.max(minX, bounds.right - pad);
    const minY = bounds.top + pad;
    const maxY = Math.max(minY, bounds.bottom - pad);

    if (this.beam.phase === 'cooldown') {
      this.beam.timer -= dt;
      if (this.beam.timer <= 0) {
        this.beam.phase = 'telegraph';
        this.beam.timer = cfg.telegraphDuration;
        this.beam.phaseDuration = cfg.telegraphDuration;
        // Start telegraph near the player (slightly offset so it is always fair to react)
        const offsetA = Math.random() * Math.PI * 2;
        const offsetR = randRange(72, 118);
        this.beam.x = clamp(player.x + Math.cos(offsetA) * offsetR, minX, maxX);
        this.beam.y = clamp(player.y + Math.sin(offsetA) * offsetR, minY, maxY);
        audio.playLaserCharge();
      }
      return;
    }

    if (this.beam.phase === 'telegraph') {
      this.beam.timer -= dt;
      const progress = clamp(1 - this.beam.timer / Math.max(0.01, this.beam.phaseDuration), 0, 1);

      // Soft tracking during first 55% of lock-on, then holds steady right before ignition
      if (progress < 0.55) {
        const dir = normalize(player.x - this.beam.x, player.y - this.beam.y);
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
        camera.addTrauma(0.2);
        particles.spawnExplosion(
          this.beam.x,
          this.beam.y,
          this.beam.radius * 1.9,
          PALETTE.laserOuter,
          PALETTE.laserCore
        );
        audio.playLaserBeamTick();
      }
      return;
    }

    if (this.beam.phase === 'active') {
      this.beam.timer -= dt;

      // Chase the player steadily at moderate speed (player can outrun & dash!)
      const dx = player.x - this.beam.x;
      const dy = player.y - this.beam.y;
      const d = Math.hypot(dx, dy);
      if (d > 3) {
        const step = Math.min(d, this.beam.trackSpeed * dt);
        this.beam.x = clamp(this.beam.x + (dx / d) * step, minX, maxX);
        this.beam.y = clamp(this.beam.y + (dy / d) * step, minY, maxY);
      }

      // Drop glowing incandescent scorch trail along the ground
      this.beam.scorchSpawnTimer -= dt;
      if (this.beam.scorchSpawnTimer <= 0) {
        this.beam.scorchSpawnTimer = 0.045;
        this.scorchTrail.push({
          x: this.beam.x,
          y: this.beam.y,
          radius: this.beam.radius * 0.92,
          lifetime: 1.75,
          maxLifetime: 1.75,
        });
        if (this.scorchTrail.length > 72) {
          this.scorchTrail.shift();
        }
        particles.spawnLaserSparks(this.beam.x, this.beam.y);
      }

      // Throttled sizzling beam audio + gentle micro-shake
      this.beam.sfxTimer -= dt;
      if (this.beam.sfxTimer <= 0) {
        this.beam.sfxTimer = 0.17;
        audio.playLaserBeamTick();
        camera.addTrauma(0.035);
      }

      // Periodic burn damage check on player & enemies inside the beam footprint
      this.beam.damageTickTimer -= dt;
      if (this.beam.damageTickTimer <= 0) {
        this.beam.damageTickTimer = this.beam.tickInterval;

        const pReach = this.beam.radius + player.radius * 0.58;
        if (
          distSq(this.beam.x, this.beam.y, player.x, player.y) <= pReach * pReach &&
          !player.isInvulnerable
        ) {
          if (player.takeDamage(this.beam.tickDamage)) {
            callbacks.onPlayerDamaged(this.beam.tickDamage, this.beam.x, this.beam.y);
          }
        }

        // Beam also sears enemies foolish enough to cross its fiery column!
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
        this.beam.timer = cfg.cooldown;
        this.beam.phaseDuration = cfg.cooldown;
        particles.spawnDustPuff(this.beam.x, this.beam.y, 0, -1, false);
      }
    }
  }
}
