import { WaveDefinition, clamp, lerp, pickWeighted, randInt, randRange } from '../core/types';
import { ARENA_CONFIG } from '../data/config';
import { ENEMIES } from '../data/enemies';
import { getWaveDefinition } from '../data/waves';
import { Enemy } from '../entities/Enemy';
import { ParticleSystem } from './ParticleSystem';

export interface WaveUpdateResult {
  waveCompleted: boolean;
}

/**
 * Directs 30-second escalating enemy waves with smart arena-safe pack spawning.
 */
export class WaveSystem {
  public currentWave = 1;
  public definition: WaveDefinition = getWaveDefinition(1);
  public timeRemaining = this.definition.duration;

  private spawnTimer = 0.45;

  public startWave(waveNumber: number): WaveDefinition {
    this.currentWave = waveNumber;
    this.definition = getWaveDefinition(waveNumber);
    this.timeRemaining = this.definition.duration;
    // Fast initial spawn so action begins immediately
    this.spawnTimer = 0.35;
    return this.definition;
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    enemies: Enemy[],
    particles: ParticleSystem
  ): WaveUpdateResult {
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    if (this.timeRemaining <= 0) {
      return { waveCompleted: true };
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && enemies.length < this.definition.maxAlive) {
      const progress = 1 - this.timeRemaining / this.definition.duration;
      const nextInterval = lerp(
        this.definition.spawnIntervalStart,
        this.definition.spawnIntervalEnd,
        progress
      );
      this.spawnTimer = nextInterval * randRange(0.86, 1.14);

      const packSize = randInt(this.definition.packSizeMin, this.definition.packSizeMax);
      const anchor = this.pickSpawnAnchor(playerX, playerY);

      for (let i = 0; i < packSize; i++) {
        if (enemies.length >= this.definition.maxAlive) break;

        const chosen = pickWeighted(this.definition.weights).archetype;
        const spreadAngle = Math.random() * Math.PI * 2;
        const spreadDist = randRange(12, 68);
        const pad = ARENA_CONFIG.wallPadding + ENEMIES[chosen].radius + 6;
        const sx = clamp(anchor.x + Math.cos(spreadAngle) * spreadDist, pad, ARENA_CONFIG.width - pad);
        const sy = clamp(anchor.y + Math.sin(spreadAngle) * spreadDist, pad, ARENA_CONFIG.height - pad);

        const enemy = new Enemy(
          chosen,
          sx,
          sy,
          this.definition.hpMultiplier,
          this.definition.speedMultiplier
        );
        enemies.push(enemy);
        particles.spawnBurrowDust(sx, sy, enemy.def.glowColor);
      }
    }

    return { waveCompleted: false };
  }

  private pickSpawnAnchor(playerX: number, playerY: number): { x: number; y: number } {
    const pad = ARENA_CONFIG.wallPadding + 42;
    const minDist = 330;
    const maxDist = 520;

    // Try up to 8 candidates around the player at a fair off-center ring inside the arena
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = randRange(minDist, maxDist);
      const x = playerX + Math.cos(angle) * distance;
      const y = playerY + Math.sin(angle) * distance;
      if (
        x >= pad &&
        x <= ARENA_CONFIG.width - pad &&
        y >= pad &&
        y <= ARENA_CONFIG.height - pad
      ) {
        return { x, y };
      }
    }

    // Fallback: pick an edge farthest from player
    const fx = playerX < ARENA_CONFIG.width * 0.5 ? ARENA_CONFIG.width - pad : pad;
    const fy = randRange(pad, ARENA_CONFIG.height - pad);
    return { x: fx, y: fy };
  }
}
