import {
  EnemyArchetypeId,
  FormationPattern,
  PendingBurrow,
  Vec2,
  WaveBeat,
  WaveDefinition,
  clamp,
  distSq,
  randRange,
} from '../core/types';
import { ARENA_CONFIG, GAME_FEEL_CONFIG } from '../data/config';
import { ENEMIES } from '../data/enemies';
import { getWaveDefinition } from '../data/waves';
import { Enemy } from '../entities/Enemy';
import { ParticleSystem } from './ParticleSystem';

export interface WaveUpdateResult {
  waveCompleted: boolean;
  spawnsMarked: number;
  enemiesEmerged: number;
}

let nextBurrowId = 1;

/**
 * Wave Director with crisp 0.8s pulsing red X spawn telegraphs.
 */
export class WaveSystem {
  public currentWave = 1;
  public definition: WaveDefinition = getWaveDefinition(1);
  public timeRemaining = this.definition.duration;
  public readonly pendingBurrows: PendingBurrow[] = [];

  private beatIndex = 0;
  private breatherTimer = 0.55;

  public startWave(waveNumber: number): WaveDefinition {
    this.currentWave = waveNumber;
    this.definition = getWaveDefinition(waveNumber);
    this.timeRemaining = this.definition.duration;
    this.pendingBurrows.length = 0;
    this.beatIndex = 0;
    this.breatherTimer = 0.45;
    return this.definition;
  }

  public clearBurrows(): void {
    this.pendingBurrows.length = 0;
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
      this.pendingBurrows.length = 0;
      return { waveCompleted: true, spawnsMarked: 0, enemiesEmerged: 0 };
    }

    // 1. Update active 0.8s red-X spawn telegraphs
    let enemiesEmerged = 0;
    for (let i = this.pendingBurrows.length - 1; i >= 0; i--) {
      const burrow = this.pendingBurrows[i];
      burrow.elapsed += dt;

      if (burrow.elapsed >= burrow.duration) {
        const enemy = new Enemy(
          burrow.archetype,
          burrow.x,
          burrow.y,
          burrow.hpMultiplier,
          burrow.speedMultiplier,
          playerX
        );
        enemies.push(enemy);
        particles.spawnSpawnPop(burrow.x, burrow.y, enemy.def.accentColor, enemy.radius);
        this.pendingBurrows.splice(i, 1);
        enemiesEmerged += 1;
      }
    }

    // Don't mark new spawns in the final 1.4s of the wave
    if (this.timeRemaining <= 1.4) {
      return { waveCompleted: false, spawnsMarked: 0, enemiesEmerged };
    }

    if (enemies.length === 0 && this.pendingBurrows.length === 0 && this.breatherTimer > 0.85) {
      this.breatherTimer = 0.85;
    }

    this.breatherTimer -= dt;
    let spawnsMarked = 0;

    if (this.breatherTimer <= 0) {
      const beat = this.definition.beats[this.beatIndex % this.definition.beats.length];
      spawnsMarked = this.dispatchFormationBeat(beat, playerX, playerY, enemies);
      this.beatIndex += 1;

      const breather = clamp(beat.breatherAfter, 1.8, 3.0);
      this.breatherTimer =
        spawnsMarked > 0
          ? GAME_FEEL_CONFIG.burrowTelegraphDuration + breather
          : 1.3;
    }

    return { waveCompleted: false, spawnsMarked, enemiesEmerged };
  }

  private dispatchFormationBeat(
    beat: WaveBeat,
    playerX: number,
    playerY: number,
    enemies: Enemy[]
  ): number {
    const counts = this.countActiveAndPending(enemies);
    const caps = this.definition.caps;
    const requested: EnemyArchetypeId[] = [];

    for (const unit of beat.units) {
      for (let i = 0; i < unit.count; i++) {
        if (counts.total >= caps.maxTotal) break;
        if (unit.archetype === 'charger' && counts.chargers >= caps.maxChargers) continue;
        if (unit.archetype === 'spitter' && counts.spitters >= caps.maxSpitters) continue;

        requested.push(unit.archetype);
        counts.total += 1;
        if (unit.archetype === 'charger') counts.chargers += 1;
        if (unit.archetype === 'spitter') counts.spitters += 1;
      }
    }

    if (requested.length === 0) return 0;

    const spots = this.computeFormationPositions(beat.pattern, requested, playerX, playerY);
    for (let i = 0; i < spots.length; i++) {
      const { archetype, pos } = spots[i];
      this.pendingBurrows.push({
        id: nextBurrowId++,
        archetype,
        x: pos.x,
        y: pos.y,
        elapsed: 0,
        duration: GAME_FEEL_CONFIG.burrowTelegraphDuration,
        hpMultiplier: this.definition.hpMultiplier,
        speedMultiplier: this.definition.speedMultiplier,
        seed: Math.random() * Math.PI * 2,
      });
    }

    return spots.length;
  }

  private countActiveAndPending(enemies: Enemy[]): {
    total: number;
    chargers: number;
    spitters: number;
  } {
    let total = 0;
    let chargers = 0;
    let spitters = 0;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      total += 1;
      if (e.archetype === 'charger') chargers += 1;
      if (e.archetype === 'spitter') spitters += 1;
    }

    for (let i = 0; i < this.pendingBurrows.length; i++) {
      const b = this.pendingBurrows[i];
      total += 1;
      if (b.archetype === 'charger') chargers += 1;
      if (b.archetype === 'spitter') spitters += 1;
    }

    return { total, chargers, spitters };
  }

  private computeFormationPositions(
    pattern: FormationPattern,
    units: EnemyArchetypeId[],
    playerX: number,
    playerY: number
  ): { archetype: EnemyArchetypeId; pos: Vec2 }[] {
    const result: { archetype: EnemyArchetypeId; pos: Vec2 }[] = [];
    const baseAngle = this.pickOpenDirection(playerX, playerY);

    if (pattern === 'flank_pincer') {
      const half = Math.ceil(units.length / 2);
      units.forEach((arch, idx) => {
        const side = idx < half ? 0 : Math.PI;
        const localIdx = idx < half ? idx : idx - half;
        const localCount = idx < half ? half : units.length - half;
        const fan = localCount > 1 ? (localIdx / (localCount - 1) - 0.5) * 0.72 : 0;
        const d = arch === 'spitter' ? randRange(340, 420) : randRange(245, 320);
        const pos = this.placeSafeSpot(
          playerX + Math.cos(baseAngle + side + fan) * d,
          playerY + Math.sin(baseAngle + side + fan) * d,
          playerX,
          playerY,
          arch,
          result
        );
        result.push({ archetype: arch, pos });
      });
      return result;
    }

    if (pattern === 'encircle_ring') {
      units.forEach((arch, idx) => {
        const angle = baseAngle + (idx / units.length) * Math.PI * 2 + randRange(-0.14, 0.14);
        const d = arch === 'spitter' ? randRange(350, 425) : randRange(270, 340);
        const pos = this.placeSafeSpot(
          playerX + Math.cos(angle) * d,
          playerY + Math.sin(angle) * d,
          playerX,
          playerY,
          arch,
          result
        );
        result.push({ archetype: arch, pos });
      });
      return result;
    }

    if (pattern === 'spitter_perimeter' || pattern === 'escort_screen') {
      const spitters = units.filter((u) => u === 'spitter');
      const others = units.filter((u) => u !== 'spitter');

      spitters.forEach((arch, idx) => {
        const spread = spitters.length > 1 ? (idx / (spitters.length - 1) - 0.5) * 1.3 : 0;
        const angle = baseAngle + spread;
        const d = randRange(345, 430);
        const pos = this.placeSafeSpot(
          playerX + Math.cos(angle) * d,
          playerY + Math.sin(angle) * d,
          playerX,
          playerY,
          arch,
          result
        );
        result.push({ archetype: arch, pos });
      });

      others.forEach((arch, idx) => {
        const spread = others.length > 1 ? (idx / (others.length - 1) - 0.5) * 1.1 : 0;
        const angle = baseAngle + spread;
        const d = randRange(245, 315);
        const pos = this.placeSafeSpot(
          playerX + Math.cos(angle) * d,
          playerY + Math.sin(angle) * d,
          playerX,
          playerY,
          arch,
          result
        );
        result.push({ archetype: arch, pos });
      });
      return result;
    }

    if (pattern === 'goliath_vanguard') {
      const chargers = units.filter((u) => u === 'charger');
      const escorts = units.filter((u) => u !== 'charger');

      chargers.forEach((arch, idx) => {
        const offset = chargers.length > 1 ? (idx === 0 ? -0.45 : 0.45) : 0;
        const angle = baseAngle + offset;
        const d = randRange(300, 360);
        const pos = this.placeSafeSpot(
          playerX + Math.cos(angle) * d,
          playerY + Math.sin(angle) * d,
          playerX,
          playerY,
          arch,
          result
        );
        result.push({ archetype: arch, pos });
      });

      escorts.forEach((arch, idx) => {
        const fan = escorts.length > 1 ? (idx / (escorts.length - 1) - 0.5) * 1.2 : 0;
        const angle = baseAngle + fan + (arch === 'spitter' ? Math.PI * 0.45 : 0);
        const d = arch === 'spitter' ? randRange(340, 415) : randRange(245, 310);
        const pos = this.placeSafeSpot(
          playerX + Math.cos(angle) * d,
          playerY + Math.sin(angle) * d,
          playerX,
          playerY,
          arch,
          result
        );
        result.push({ archetype: arch, pos });
      });
      return result;
    }

    units.forEach((arch, idx) => {
      const fan = units.length > 1 ? (idx / (units.length - 1) - 0.5) * 1.05 : 0;
      const angle = baseAngle + fan;
      const d = randRange(250, 320);
      const pos = this.placeSafeSpot(
        playerX + Math.cos(angle) * d,
        playerY + Math.sin(angle) * d,
        playerX,
        playerY,
        arch,
        result
      );
      result.push({ archetype: arch, pos });
    });

    return result;
  }

  private pickOpenDirection(playerX: number, playerY: number): number {
    let bestAngle = Math.random() * Math.PI * 2;
    let bestSpace = -1;
    const pad = ARENA_CONFIG.wallPadding + 45;

    for (let i = 0; i < 6; i++) {
      const candidate = Math.random() * Math.PI * 2;
      const tx = playerX + Math.cos(candidate) * 320;
      const ty = playerY + Math.sin(candidate) * 320;
      const marginX = Math.min(tx - pad, ARENA_CONFIG.width - pad - tx);
      const marginY = Math.min(ty - pad, ARENA_CONFIG.height - pad - ty);
      const space = Math.min(marginX, marginY);
      if (space > bestSpace) {
        bestSpace = space;
        bestAngle = candidate;
      }
    }
    return bestAngle;
  }

  private placeSafeSpot(
    rawX: number,
    rawY: number,
    playerX: number,
    playerY: number,
    archetype: EnemyArchetypeId,
    existing: { archetype: EnemyArchetypeId; pos: Vec2 }[]
  ): Vec2 {
    const r = ENEMIES[archetype].radius;
    const pad = ARENA_CONFIG.wallPadding + r + 18;
    const minPlayerDist = archetype === 'spitter' ? 235 : 185;

    let x = clamp(rawX, pad, ARENA_CONFIG.width - pad);
    let y = clamp(rawY, pad, ARENA_CONFIG.height - pad);

    const dPlayer = Math.hypot(x - playerX, y - playerY);
    if (dPlayer < minPlayerDist) {
      const a = Math.atan2(y - playerY, x - playerX) || Math.random() * Math.PI * 2;
      x = clamp(playerX + Math.cos(a) * minPlayerDist, pad, ARENA_CONFIG.width - pad);
      y = clamp(playerY + Math.sin(a) * minPlayerDist, pad, ARENA_CONFIG.height - pad);
    }

    for (let attempt = 0; attempt < 6; attempt++) {
      let overlaps = false;
      for (let i = 0; i < existing.length; i++) {
        if (distSq(x, y, existing[i].pos.x, existing[i].pos.y) < 46 * 46) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) break;
      const jitterA = Math.random() * Math.PI * 2;
      x = clamp(x + Math.cos(jitterA) * 52, pad, ARENA_CONFIG.width - pad);
      y = clamp(y + Math.sin(jitterA) * 52, pad, ARENA_CONFIG.height - pad);
    }

    return { x, y };
  }
}
