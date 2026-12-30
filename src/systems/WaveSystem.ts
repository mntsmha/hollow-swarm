import {
  ArenaBounds,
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
import { COOP_CONFIG, GAME_FEEL_CONFIG } from '../data/config';
import { ENEMIES } from '../data/enemies';
import { getWaveDefinition } from '../data/waves';
import { Enemy } from '../entities/Enemy';
import { ParticleSystem } from './ParticleSystem';

export interface WaveUpdateResult {
  waveCompleted: boolean;
  spawnsMarked: number;
  enemiesEmerged: number;
  bossSpawnedNow: Enemy | null;
}

let nextBurrowId = 1;

/**
 * Wave Director with crisp 0.8s pulsing red X spawn telegraphs,
 * strictly clamped inside the shrinking ArenaBounds so NO enemy ever spawns in walls!
 * Supports Wave 5, 10, 15... Brood Queen Boss waves + 2-Player Co-op scaling.
 */
export class WaveSystem {
  public currentWave = 1;
  public definition: WaveDefinition = getWaveDefinition(1);
  public timeRemaining = this.definition.duration;
  public readonly pendingBurrows: PendingBurrow[] = [];

  public bossSpawned = false;
  public bossDefeatedInWave = false;
  private bossIntroTimer = 0.75;

  private isCoop = false;
  private beatIndex = 0;
  private breatherTimer = 0.55;

  public startWave(waveNumber: number, isCoop = false): WaveDefinition {
    this.currentWave = waveNumber;
    this.isCoop = isCoop;
    this.definition = getWaveDefinition(waveNumber);
    this.timeRemaining = this.definition.duration;
    this.pendingBurrows.length = 0;
    this.beatIndex = 0;
    this.bossSpawned = false;
    this.bossDefeatedInWave = false;
    this.bossIntroTimer = this.definition.isBossWave ? 0.75 : 0;
    this.breatherTimer = this.definition.isBossWave ? 2.4 : isCoop ? 0.35 : 0.5;
    return this.definition;
  }

  public clearBurrows(): void {
    this.pendingBurrows.length = 0;
  }

  public clampPendingBurrows(bounds: ArenaBounds): void {
    for (let i = 0; i < this.pendingBurrows.length; i++) {
      const b = this.pendingBurrows[i];
      const r = ENEMIES[b.archetype].radius + 20;
      b.x = clamp(b.x, bounds.left + r, bounds.right - r);
      b.y = clamp(b.y, bounds.top + r, bounds.bottom - r);
    }
  }

  /**
   * Telegraphs 3-4 small Swarmer brood around the Brood Queen's Seismic Slam impact!
   */
  public summonSwarmersAround(x: number, y: number, count: number, bounds: ArenaBounds): void {
    const pad = 34;
    const minX = bounds.left + pad;
    const maxX = Math.max(minX, bounds.right - pad);
    const minY = bounds.top + pad;
    const maxY = Math.max(minY, bounds.bottom - pad);
    const hpMult = this.definition.hpMultiplier * 0.85 * (this.isCoop ? COOP_CONFIG.enemyHpMultiplier : 1.0);
    const baseAngle = Math.random() * Math.PI * 2;

    for (let i = 0; i < count; i++) {
      const a = baseAngle + (i / Math.max(1, count)) * Math.PI * 2 + randRange(-0.22, 0.22);
      const d = randRange(82, 128);
      this.pendingBurrows.push({
        id: nextBurrowId++,
        archetype: 'swarmer',
        x: clamp(x + Math.cos(a) * d, minX, maxX),
        y: clamp(y + Math.sin(a) * d, minY, maxY),
        elapsed: 0,
        duration: 0.58,
        hpMultiplier: hpMult,
        speedMultiplier: this.definition.speedMultiplier,
        seed: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * Telegraphs 2-3 red Kamikaze Drones around the Boss!
   * Smart counterplay: dashing them into the Boss breaks its armor (+25% dmg for 3s)!
   */
  public summonDronesAround(x: number, y: number, count: number, bounds: ArenaBounds): void {
    const pad = 42;
    const minX = bounds.left + pad;
    const maxX = Math.max(minX, bounds.right - pad);
    const minY = bounds.top + pad;
    const maxY = Math.max(minY, bounds.bottom - pad);
    const hpMult = this.definition.hpMultiplier * 0.8 * (this.isCoop ? COOP_CONFIG.enemyHpMultiplier : 1.0);
    const baseAngle = Math.random() * Math.PI * 2;

    for (let i = 0; i < count; i++) {
      const a = baseAngle + (i / Math.max(1, count)) * Math.PI * 2 + randRange(-0.2, 0.2);
      const d = randRange(115, 165);
      this.pendingBurrows.push({
        id: nextBurrowId++,
        archetype: 'drone',
        x: clamp(x + Math.cos(a) * d, minX, maxX),
        y: clamp(y + Math.sin(a) * d, minY, maxY),
        elapsed: 0,
        duration: 0.62,
        hpMultiplier: hpMult,
        speedMultiplier: this.definition.speedMultiplier,
        seed: Math.random() * Math.PI * 2,
      });
    }
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    enemies: Enemy[],
    particles: ParticleSystem,
    bounds: ArenaBounds,
    bossPowerScale = 1
  ): WaveUpdateResult {
    const isBossWave = Boolean(this.definition.isBossWave);
    if (!isBossWave) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.pendingBurrows.length = 0;
        return { waveCompleted: true, spawnsMarked: 0, enemiesEmerged: 0, bossSpawnedNow: null };
      }
    } else {
      // Keep gentle elapsed display without force-ending before Brood Queen falls
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    }

    this.clampPendingBurrows(bounds);

    let bossSpawnedNow: Enemy | null = null;
    if (isBossWave && !this.bossSpawned) {
      this.bossIntroTimer -= dt;
      if (this.bossIntroTimer <= 0) {
        this.bossSpawned = true;
        const pad = ENEMIES.boss_brood_queen.radius + 44;
        const cx = (bounds.left + bounds.right) * 0.5;
        const cy = (bounds.top + bounds.bottom) * 0.5;
        // Spawn safely away from player near upper/opposite arena interior
        const awayA = Math.atan2(cy - playerY, cx - playerX);
        const rawX =
          Math.hypot(cx - playerX, cy - playerY) > 160
            ? cx
            : playerX + Math.cos(awayA) * 260;
        const rawY =
          Math.hypot(cx - playerX, cy - playerY) > 160
            ? Math.max(bounds.top + pad + 20, cy - 110)
            : playerY + Math.sin(awayA) * 220;
        const sx = clamp(rawX, bounds.left + pad, bounds.right - pad);
        const sy = clamp(rawY, bounds.top + pad, bounds.bottom - pad);

        const boss = new Enemy(
          'boss_brood_queen',
          sx,
          sy,
          1,
          1,
          playerX,
          this.currentWave,
          this.isCoop,
          bossPowerScale
        );
        enemies.push(boss);
        particles.spawnBossSlamBurst(sx, sy, 132);
        bossSpawnedNow = boss;
      }
    }

    let enemiesEmerged = 0;
    for (let i = this.pendingBurrows.length - 1; i >= 0; i--) {
      const burrow = this.pendingBurrows[i];
      burrow.elapsed += dt;

      if (burrow.elapsed >= burrow.duration) {
        const r = ENEMIES[burrow.archetype].radius + 4;
        const sx = clamp(burrow.x, bounds.left + r, bounds.right - r);
        const sy = clamp(burrow.y, bounds.top + r, bounds.bottom - r);
        const enemy = new Enemy(
          burrow.archetype,
          sx,
          sy,
          burrow.hpMultiplier,
          burrow.speedMultiplier,
          playerX,
          this.currentWave
        );
        // v1.1 Tactical Elites (1-2 active starting Wave 3+ on non-boss waves)
        if (this.currentWave >= 3 && !isBossWave && burrow.archetype !== 'drone' && burrow.archetype !== 'burrower') {
          let activeElites = 0;
          for (let k = 0; k < enemies.length; k++) {
            if (enemies[k].alive && enemies[k].eliteKind) activeElites += 1;
          }
          const maxElites = this.currentWave >= 6 ? 2 : 1;
          if (activeElites < maxElites && Math.random() < 0.35) {
            const roll = Math.random();
            if (burrow.archetype === 'charger' || roll < 0.38) {
              enemy.promoteToElite('shielded');
            } else if (roll < 0.7) {
              enemy.promoteToElite('splitter');
            } else {
              enemy.promoteToElite('sniper');
            }
          }
        }
        enemies.push(enemy);
        particles.spawnSpawnPop(sx, sy, enemy.def.accentColor, enemy.radius);
        this.pendingBurrows.splice(i, 1);
        enemiesEmerged += 1;
      }
    }

    // Stop spawning new escorts once Boss is defeated or non-boss wave is almost over
    if (isBossWave && this.bossDefeatedInWave) {
      return { waveCompleted: false, spawnsMarked: 0, enemiesEmerged, bossSpawnedNow };
    }
    if (!isBossWave && this.timeRemaining <= 1.4) {
      return { waveCompleted: false, spawnsMarked: 0, enemiesEmerged, bossSpawnedNow };
    }

    if (!isBossWave && enemies.length === 0 && this.pendingBurrows.length === 0 && this.breatherTimer > 0.75) {
      this.breatherTimer = 0.75;
    }

    this.breatherTimer -= dt;
    let spawnsMarked = 0;

    if (this.breatherTimer <= 0) {
      const beat = this.definition.beats[this.beatIndex % this.definition.beats.length];
      spawnsMarked = this.dispatchFormationBeat(beat, playerX, playerY, enemies, bounds);
      this.beatIndex += 1;

      const rawBreather = clamp(beat.breatherAfter, 1.7, 3.8);
      const breather = this.isCoop ? Math.max(1.05, rawBreather / 1.38) : rawBreather;
      this.breatherTimer =
        spawnsMarked > 0
          ? GAME_FEEL_CONFIG.burrowTelegraphDuration + breather
          : this.isCoop
            ? 0.9
            : 1.25;
    }

    return { waveCompleted: false, spawnsMarked, enemiesEmerged, bossSpawnedNow };
  }

  private dispatchFormationBeat(
    beat: WaveBeat,
    playerX: number,
    playerY: number,
    enemies: Enemy[],
    bounds: ArenaBounds
  ): number {
    const counts = this.countActiveAndPending(enemies);
    const baseCaps = this.definition.caps;
    const dMult = this.isCoop ? COOP_CONFIG.densityMultiplier : 1.0;
    const caps = {
      maxTotal: Math.round(baseCaps.maxTotal * dMult),
      maxChargers: Math.round(baseCaps.maxChargers * dMult),
      maxSpitters: Math.round(baseCaps.maxSpitters * dMult),
      maxBurrowers: Math.round(baseCaps.maxBurrowers * dMult),
      maxFlyers: Math.round(baseCaps.maxFlyers * dMult),
      maxDrones: Math.round(baseCaps.maxDrones * dMult),
    };
    const requested: EnemyArchetypeId[] = [];

    for (const unit of beat.units) {
      const unitCount = this.isCoop ? Math.max(1, Math.round(unit.count * dMult)) : unit.count;
      for (let i = 0; i < unitCount; i++) {
        if (counts.total >= caps.maxTotal) break;
        if (unit.archetype === 'charger' && counts.chargers >= caps.maxChargers) continue;
        if (unit.archetype === 'spitter' && counts.spitters >= caps.maxSpitters) continue;
        if (unit.archetype === 'burrower' && counts.burrowers >= caps.maxBurrowers) continue;
        if (unit.archetype === 'flyer' && counts.flyers >= caps.maxFlyers) continue;
        if (unit.archetype === 'drone' && counts.drones >= caps.maxDrones) continue;

        requested.push(unit.archetype);
        counts.total += 1;
        if (unit.archetype === 'charger') counts.chargers += 1;
        if (unit.archetype === 'spitter') counts.spitters += 1;
        if (unit.archetype === 'burrower') counts.burrowers += 1;
        if (unit.archetype === 'flyer') counts.flyers += 1;
        if (unit.archetype === 'drone') counts.drones += 1;
      }
    }

    if (requested.length === 0) return 0;

    const hpMult = this.definition.hpMultiplier * (this.isCoop ? COOP_CONFIG.enemyHpMultiplier : 1.0);
    const spots = this.computeFormationPositions(beat.pattern, requested, playerX, playerY, bounds);
    for (let i = 0; i < spots.length; i++) {
      const { archetype, pos } = spots[i];
      this.pendingBurrows.push({
        id: nextBurrowId++,
        archetype,
        x: pos.x,
        y: pos.y,
        elapsed: 0,
        duration: GAME_FEEL_CONFIG.burrowTelegraphDuration,
        hpMultiplier: hpMult,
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
    burrowers: number;
    flyers: number;
    drones: number;
  } {
    let total = 0;
    let chargers = 0;
    let spitters = 0;
    let burrowers = 0;
    let flyers = 0;
    let drones = 0;

    const bump = (arch: EnemyArchetypeId) => {
      total += 1;
      if (arch === 'charger') chargers += 1;
      else if (arch === 'spitter') spitters += 1;
      else if (arch === 'burrower') burrowers += 1;
      else if (arch === 'flyer') flyers += 1;
      else if (arch === 'drone') drones += 1;
    };

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      bump(e.archetype);
    }

    for (let i = 0; i < this.pendingBurrows.length; i++) {
      bump(this.pendingBurrows[i].archetype);
    }

    return { total, chargers, spitters, burrowers, flyers, drones };
  }

  private computeFormationPositions(
    pattern: FormationPattern,
    units: EnemyArchetypeId[],
    playerX: number,
    playerY: number,
    bounds: ArenaBounds
  ): { archetype: EnemyArchetypeId; pos: Vec2 }[] {
    const result: { archetype: EnemyArchetypeId; pos: Vec2 }[] = [];
    const baseAngle = this.pickOpenDirection(playerX, playerY, bounds);
    // Slightly scale desired spawn radius down as arena shrinks so spawns feel well-distributed
    const distScale = clamp(bounds.scale + 0.14, 0.72, 1.0);

    const isRangedLike = (arch: EnemyArchetypeId) => arch === 'spitter' || arch === 'flyer';

    if (pattern === 'flank_pincer') {
      const half = Math.ceil(units.length / 2);
      units.forEach((arch, idx) => {
        const side = idx < half ? 0 : Math.PI;
        const localIdx = idx < half ? idx : idx - half;
        const localCount = idx < half ? half : units.length - half;
        const fan = localCount > 1 ? (localIdx / (localCount - 1) - 0.5) * 0.78 : 0;
        const d = (isRangedLike(arch) ? randRange(310, 390) : randRange(230, 305)) * distScale;
        const pos = this.placeSafeSpot(
          playerX + Math.cos(baseAngle + side + fan) * d,
          playerY + Math.sin(baseAngle + side + fan) * d,
          playerX,
          playerY,
          arch,
          result,
          bounds
        );
        result.push({ archetype: arch, pos });
      });
      return result;
    }

    if (pattern === 'encircle_ring') {
      units.forEach((arch, idx) => {
        const angle = baseAngle + (idx / units.length) * Math.PI * 2 + randRange(-0.14, 0.14);
        const d = (isRangedLike(arch) ? randRange(320, 395) : randRange(250, 325)) * distScale;
        const pos = this.placeSafeSpot(
          playerX + Math.cos(angle) * d,
          playerY + Math.sin(angle) * d,
          playerX,
          playerY,
          arch,
          result,
          bounds
        );
        result.push({ archetype: arch, pos });
      });
      return result;
    }

    if (pattern === 'spitter_perimeter' || pattern === 'escort_screen') {
      const ranged = units.filter((u) => isRangedLike(u));
      const others = units.filter((u) => !isRangedLike(u));

      ranged.forEach((arch, idx) => {
        const spread = ranged.length > 1 ? (idx / (ranged.length - 1) - 0.5) * 1.35 : 0;
        const angle = baseAngle + spread;
        const d = randRange(315, 395) * distScale;
        const pos = this.placeSafeSpot(
          playerX + Math.cos(angle) * d,
          playerY + Math.sin(angle) * d,
          playerX,
          playerY,
          arch,
          result,
          bounds
        );
        result.push({ archetype: arch, pos });
      });

      others.forEach((arch, idx) => {
        const spread = others.length > 1 ? (idx / (others.length - 1) - 0.5) * 1.15 : 0;
        const angle = baseAngle + spread;
        const d = randRange(230, 300) * distScale;
        const pos = this.placeSafeSpot(
          playerX + Math.cos(angle) * d,
          playerY + Math.sin(angle) * d,
          playerX,
          playerY,
          arch,
          result,
          bounds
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
        const d = randRange(280, 345) * distScale;
        const pos = this.placeSafeSpot(
          playerX + Math.cos(angle) * d,
          playerY + Math.sin(angle) * d,
          playerX,
          playerY,
          arch,
          result,
          bounds
        );
        result.push({ archetype: arch, pos });
      });

      escorts.forEach((arch, idx) => {
        const fan = escorts.length > 1 ? (idx / (escorts.length - 1) - 0.5) * 1.25 : 0;
        const angle = baseAngle + fan + (isRangedLike(arch) ? Math.PI * 0.42 : 0);
        const d = (isRangedLike(arch) ? randRange(315, 385) : randRange(235, 300)) * distScale;
        const pos = this.placeSafeSpot(
          playerX + Math.cos(angle) * d,
          playerY + Math.sin(angle) * d,
          playerX,
          playerY,
          arch,
          result,
          bounds
        );
        result.push({ archetype: arch, pos });
      });
      return result;
    }

    units.forEach((arch, idx) => {
      const fan = units.length > 1 ? (idx / (units.length - 1) - 0.5) * 1.1 : 0;
      const angle = baseAngle + fan;
      const d = randRange(235, 310) * distScale;
      const pos = this.placeSafeSpot(
        playerX + Math.cos(angle) * d,
        playerY + Math.sin(angle) * d,
        playerX,
        playerY,
        arch,
        result,
        bounds
      );
      result.push({ archetype: arch, pos });
    });

    return result;
  }

  private pickOpenDirection(playerX: number, playerY: number, bounds: ArenaBounds): number {
    let bestAngle = Math.random() * Math.PI * 2;
    let bestSpace = -9999;
    const probeDist = Math.min(280, Math.min(bounds.width, bounds.height) * 0.45);
    const margin = 42;

    for (let i = 0; i < 8; i++) {
      const candidate = Math.random() * Math.PI * 2;
      const tx = playerX + Math.cos(candidate) * probeDist;
      const ty = playerY + Math.sin(candidate) * probeDist;
      const marginX = Math.min(tx - (bounds.left + margin), bounds.right - margin - tx);
      const marginY = Math.min(ty - (bounds.top + margin), bounds.bottom - margin - ty);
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
    existing: { archetype: EnemyArchetypeId; pos: Vec2 }[],
    bounds: ArenaBounds
  ): Vec2 {
    const r = ENEMIES[archetype].radius;
    const margin = r + 22;
    const minX = bounds.left + margin;
    const maxX = Math.max(minX, bounds.right - margin);
    const minY = bounds.top + margin;
    const maxY = Math.max(minY, bounds.bottom - margin);

    const baseMinPlayerDist =
      archetype === 'spitter' || archetype === 'flyer'
        ? 220
        : archetype === 'drone'
          ? 235
          : 175;
    const minPlayerDist = Math.min(baseMinPlayerDist, Math.min(bounds.width, bounds.height) * 0.34);

    let x = clamp(rawX, minX, maxX);
    let y = clamp(rawY, minY, maxY);

    const dPlayer = Math.hypot(x - playerX, y - playerY);
    if (dPlayer < minPlayerDist) {
      const cx = (bounds.left + bounds.right) * 0.5;
      const cy = (bounds.top + bounds.bottom) * 0.5;
      const fallbackA =
        Math.hypot(x - playerX, y - playerY) > 1
          ? Math.atan2(y - playerY, x - playerX)
          : Math.atan2(cy - playerY, cx - playerX);
      x = clamp(playerX + Math.cos(fallbackA) * minPlayerDist, minX, maxX);
      y = clamp(playerY + Math.sin(fallbackA) * minPlayerDist, minY, maxY);
    }

    // Spread spawn markers further apart (58px) so freshly spawned packs never clump!
    for (let attempt = 0; attempt < 8; attempt++) {
      let overlaps = false;
      for (let i = 0; i < existing.length; i++) {
        if (distSq(x, y, existing[i].pos.x, existing[i].pos.y) < 58 * 58) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) break;
      const jitterA = Math.random() * Math.PI * 2;
      x = clamp(x + Math.cos(jitterA) * 60, minX, maxX);
      y = clamp(y + Math.sin(jitterA) * 60, minY, maxY);
    }

    return { x, y };
  }
}
