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
import { ArenaSystem, SPAWN_SAFE_CLEARANCE } from './ArenaSystem';
import { ParticleSystem } from './ParticleSystem';

export interface WaveUpdateResult {
  waveCompleted: boolean;
  spawnsMarked: number;
  enemiesEmerged: number;
}

let nextBurrowId = 1;

/**
 * Clean Fixed-Arena Wave Director (v1.1.1):
 * - NO Boss waves! Waves 5, 10, 15... are high-intensity Tactical Elite Challenge waves.
 * - Strict Safe Spawn Validation: EVERY red X spawn marker excludes volcanic/venom pools
 *   and static rocks by at least 60px (retrying up to 20 times strictly in clean space!).
 * - Supports 2-Player Co-op density & HP scaling cleanly.
 */
export class WaveSystem {
  public currentWave = 1;
  public definition: WaveDefinition = getWaveDefinition(1);
  public timeRemaining = this.definition.duration;
  public readonly pendingBurrows: PendingBurrow[] = [];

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
    this.breatherTimer = isCoop ? 0.35 : 0.5;
    return this.definition;
  }

  public clearBurrows(): void {
    this.pendingBurrows.length = 0;
  }

  public clampPendingBurrows(bounds: ArenaBounds, arena?: ArenaSystem): void {
    for (let i = 0; i < this.pendingBurrows.length; i++) {
      const b = this.pendingBurrows[i];
      const r = ENEMIES[b.archetype].radius + 20;
      b.x = clamp(b.x, bounds.left + r, bounds.right - r);
      b.y = clamp(b.y, bounds.top + r, bounds.bottom - r);
      if (arena && arena.isPointUnsafeForSpawn(b.x, b.y, SPAWN_SAFE_CLEARANCE)) {
        const safe = arena.getSafeSpawnPoint(b.x, b.y, ENEMIES[b.archetype].radius, bounds, SPAWN_SAFE_CLEARANCE);
        b.x = safe.x;
        b.y = safe.y;
      }
    }
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    enemies: Enemy[],
    particles: ParticleSystem,
    bounds: ArenaBounds,
    arena: ArenaSystem
  ): WaveUpdateResult {
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.timeRemaining <= 0) {
      this.pendingBurrows.length = 0;
      return { waveCompleted: true, spawnsMarked: 0, enemiesEmerged: 0 };
    }

    this.clampPendingBurrows(bounds, arena);

    const isChallengeWave = Boolean(this.definition.isChallengeWave);

    let enemiesEmerged = 0;
    for (let i = this.pendingBurrows.length - 1; i >= 0; i--) {
      const burrow = this.pendingBurrows[i];
      burrow.elapsed += dt;

      if (burrow.elapsed >= burrow.duration) {
        const r = ENEMIES[burrow.archetype].radius + 4;
        let sx = clamp(burrow.x, bounds.left + r, bounds.right - r);
        let sy = clamp(burrow.y, bounds.top + r, bounds.bottom - r);
        if (arena.isPointUnsafeForSpawn(sx, sy, SPAWN_SAFE_CLEARANCE)) {
          const safe = arena.getSafeSpawnPoint(sx, sy, r, bounds, SPAWN_SAFE_CLEARANCE);
          sx = safe.x;
          sy = safe.y;
        }

        const enemy = new Enemy(
          burrow.archetype,
          sx,
          sy,
          burrow.hpMultiplier,
          burrow.speedMultiplier,
          playerX,
          this.currentWave
        );

        // Tactical Elites starting Wave 3+ (heightened on Challenge Waves 5, 10, 15...)
        if (
          this.currentWave >= 3 &&
          burrow.archetype !== 'drone' &&
          burrow.archetype !== 'burrower'
        ) {
          let activeElites = 0;
          for (let k = 0; k < enemies.length; k++) {
            if (enemies[k].alive && enemies[k].eliteKind) activeElites += 1;
          }
          const baseMaxElites = isChallengeWave
            ? this.currentWave >= 10
              ? 4
              : 3
            : this.currentWave >= 6
              ? 2
              : 1;
          const maxElites = this.isCoop ? baseMaxElites + 1 : baseMaxElites;
          const eliteChance = isChallengeWave ? 0.62 : 0.35;

          if (activeElites < maxElites && Math.random() < eliteChance) {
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

    if (this.timeRemaining <= 1.4) {
      return { waveCompleted: false, spawnsMarked: 0, enemiesEmerged };
    }

    if (enemies.length === 0 && this.pendingBurrows.length === 0 && this.breatherTimer > 0.75) {
      this.breatherTimer = 0.75;
    }

    this.breatherTimer -= dt;
    let spawnsMarked = 0;

    if (this.breatherTimer <= 0) {
      const beat = this.definition.beats[this.beatIndex % this.definition.beats.length];
      spawnsMarked = this.dispatchFormationBeat(beat, playerX, playerY, enemies, bounds, arena);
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

    return { waveCompleted: false, spawnsMarked, enemiesEmerged };
  }

  private dispatchFormationBeat(
    beat: WaveBeat,
    playerX: number,
    playerY: number,
    enemies: Enemy[],
    bounds: ArenaBounds,
    arena: ArenaSystem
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
    const spots = this.computeFormationPositions(beat.pattern, requested, playerX, playerY, bounds, arena);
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
    bounds: ArenaBounds,
    arena: ArenaSystem
  ): { archetype: EnemyArchetypeId; pos: Vec2 }[] {
    const result: { archetype: EnemyArchetypeId; pos: Vec2 }[] = [];
    const baseAngle = this.pickOpenDirection(playerX, playerY, bounds);
    const isRangedLike = (arch: EnemyArchetypeId) => arch === 'spitter' || arch === 'flyer';

    const pushSafe = (rawX: number, rawY: number, arch: EnemyArchetypeId) => {
      const pos = this.placeSafeSpot(rawX, rawY, playerX, playerY, arch, result, bounds, arena);
      if (pos) {
        result.push({ archetype: arch, pos });
      }
    };

    if (pattern === 'flank_pincer') {
      const half = Math.ceil(units.length / 2);
      units.forEach((arch, idx) => {
        const side = idx < half ? 0 : Math.PI;
        const localIdx = idx < half ? idx : idx - half;
        const localCount = idx < half ? half : units.length - half;
        const fan = localCount > 1 ? (localIdx / (localCount - 1) - 0.5) * 0.78 : 0;
        const d = isRangedLike(arch) ? randRange(310, 390) : randRange(230, 305);
        pushSafe(
          playerX + Math.cos(baseAngle + side + fan) * d,
          playerY + Math.sin(baseAngle + side + fan) * d,
          arch
        );
      });
      return result;
    }

    if (pattern === 'encircle_ring') {
      units.forEach((arch, idx) => {
        const angle = baseAngle + (idx / units.length) * Math.PI * 2 + randRange(-0.14, 0.14);
        const d = isRangedLike(arch) ? randRange(320, 395) : randRange(250, 325);
        pushSafe(playerX + Math.cos(angle) * d, playerY + Math.sin(angle) * d, arch);
      });
      return result;
    }

    if (pattern === 'spitter_perimeter' || pattern === 'escort_screen') {
      const ranged = units.filter((u) => isRangedLike(u));
      const others = units.filter((u) => !isRangedLike(u));

      ranged.forEach((arch, idx) => {
        const spread = ranged.length > 1 ? (idx / (ranged.length - 1) - 0.5) * 1.35 : 0;
        const angle = baseAngle + spread;
        const d = randRange(315, 395);
        pushSafe(playerX + Math.cos(angle) * d, playerY + Math.sin(angle) * d, arch);
      });

      others.forEach((arch, idx) => {
        const spread = others.length > 1 ? (idx / (others.length - 1) - 0.5) * 1.15 : 0;
        const angle = baseAngle + spread;
        const d = randRange(230, 300);
        pushSafe(playerX + Math.cos(angle) * d, playerY + Math.sin(angle) * d, arch);
      });
      return result;
    }

    if (pattern === 'goliath_vanguard') {
      const chargers = units.filter((u) => u === 'charger');
      const escorts = units.filter((u) => u !== 'charger');

      chargers.forEach((arch, idx) => {
        const offset = chargers.length > 1 ? (idx === 0 ? -0.45 : 0.45) : 0;
        const angle = baseAngle + offset;
        const d = randRange(280, 345);
        pushSafe(playerX + Math.cos(angle) * d, playerY + Math.sin(angle) * d, arch);
      });

      escorts.forEach((arch, idx) => {
        const fan = escorts.length > 1 ? (idx / (escorts.length - 1) - 0.5) * 1.25 : 0;
        const angle = baseAngle + fan + (isRangedLike(arch) ? Math.PI * 0.42 : 0);
        const d = isRangedLike(arch) ? randRange(315, 385) : randRange(235, 300);
        pushSafe(playerX + Math.cos(angle) * d, playerY + Math.sin(angle) * d, arch);
      });
      return result;
    }

    units.forEach((arch, idx) => {
      const fan = units.length > 1 ? (idx / (units.length - 1) - 0.5) * 1.1 : 0;
      const angle = baseAngle + fan;
      const d = randRange(235, 310);
      pushSafe(playerX + Math.cos(angle) * d, playerY + Math.sin(angle) * d, arch);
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

  /**
   * Strict Safe Spawn Validation:
   * Rejects any point inside OR within 60px of any volcanic/venom pool or static rock,
   * retrying up to 20 times strictly in clean open arena space.
   */
  private placeSafeSpot(
    rawX: number,
    rawY: number,
    playerX: number,
    playerY: number,
    archetype: EnemyArchetypeId,
    existing: { archetype: EnemyArchetypeId; pos: Vec2 }[],
    bounds: ArenaBounds,
    arena: ArenaSystem
  ): Vec2 | null {
    const r = ENEMIES[archetype].radius;
    const margin = r + 26;
    const minX = bounds.left + margin;
    const maxX = Math.max(minX, bounds.right - margin);
    const minY = bounds.top + margin;
    const maxY = Math.max(minY, bounds.bottom - margin);
    const safeClearance = Math.max(SPAWN_SAFE_CLEARANCE, 60 + Math.round(r * 0.35));

    const baseMinPlayerDist =
      archetype === 'spitter' || archetype === 'flyer'
        ? 220
        : archetype === 'drone'
          ? 235
          : 175;
    const minPlayerDist = Math.min(baseMinPlayerDist, Math.min(bounds.width, bounds.height) * 0.34);
    const minPlayerDistSq = minPlayerDist * minPlayerDist;

    const isOverlapWithOthers = (cx: number, cy: number): boolean => {
      for (let i = 0; i < existing.length; i++) {
        if (distSq(cx, cy, existing[i].pos.x, existing[i].pos.y) < 58 * 58) {
          return true;
        }
      }
      for (let i = 0; i < this.pendingBurrows.length; i++) {
        if (distSq(cx, cy, this.pendingBurrows[i].x, this.pendingBurrows[i].y) < 52 * 52) {
          return true;
        }
      }
      return false;
    };

    const isValidCandidate = (cx: number, cy: number, checkSpacing: boolean): boolean => {
      if (cx < minX || cx > maxX || cy < minY || cy > maxY) return false;
      if (distSq(cx, cy, playerX, playerY) < minPlayerDistSq) return false;
      if (arena.isPointUnsafeForSpawn(cx, cy, safeClearance)) return false;
      if (checkSpacing && isOverlapWithOthers(cx, cy)) return false;
      return true;
    };

    // Candidate 0: desired formation spot (pushed outside minPlayerDist if needed)
    let x = clamp(rawX, minX, maxX);
    let y = clamp(rawY, minY, maxY);
    if (distSq(x, y, playerX, playerY) < minPlayerDistSq) {
      const cx = (bounds.left + bounds.right) * 0.5;
      const cy = (bounds.top + bounds.bottom) * 0.5;
      const fallbackA =
        Math.hypot(x - playerX, y - playerY) > 1
          ? Math.atan2(y - playerY, x - playerX)
          : Math.atan2(cy - playerY, cx - playerX);
      x = clamp(playerX + Math.cos(fallbackA) * minPlayerDist, minX, maxX);
      y = clamp(playerY + Math.sin(fallbackA) * minPlayerDist, minY, maxY);
    }

    if (isValidCandidate(x, y, true)) {
      return { x, y };
    }

    // Up to 20 strict retries: first near desired spot, then cleanly across safe arena space
    for (let attempt = 0; attempt < 20; attempt++) {
      let cx: number;
      let cy: number;
      if (attempt < 7) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 75 + attempt * 26;
        cx = clamp(x + Math.cos(ang) * rad, minX, maxX);
        cy = clamp(y + Math.sin(ang) * rad, minY, maxY);
      } else {
        cx = randRange(minX, maxX);
        cy = randRange(minY, maxY);
      }
      if (isValidCandidate(cx, cy, attempt < 15)) {
        return { x: cx, y: cy };
      }
    }

    // Final deterministic clean fallback: scan safe positions without ever touching a pool/rock
    const fallback = arena.getSafeSpawnPoint(
      (bounds.left + bounds.right) * 0.5,
      (bounds.top + bounds.bottom) * 0.5,
      r,
      bounds,
      SPAWN_SAFE_CLEARANCE
    );
    if (!arena.isPointUnsafeForSpawn(fallback.x, fallback.y, SPAWN_SAFE_CLEARANCE)) {
      return fallback;
    }
    return null;
  }
}
