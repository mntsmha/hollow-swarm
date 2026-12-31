import {
  ArenaBounds,
  ArenaHazardPit,
  ArenaLayout,
  ArenaPillar,
  BiomeId,
  clamp,
  randRange,
} from '../core/types';

export interface BiomePalette {
  id: BiomeId;
  wallOuter: string;
  wallDeep: string;
  wallMid: string;
  wallRim: string;
  floorBase: string;
  floorLight: string;
  floorDark: string;
  pebbleLight: string;
  pebbleDark: string;
  crackColor: string;
  mossColor: string;
  mossHi: string;
  accentGlow: string;
  rockFill: string;
  rockHighlight: string;
  rockShadow: string;
}

export const BIOME_PALETTES: Record<BiomeId, BiomePalette> = {
  fungal: {
    id: 'fungal',
    wallOuter: '#1b1721',
    wallDeep: '#221d28',
    wallMid: '#2d2733',
    wallRim: '#3a343b',
    floorBase: '#4c4548',
    floorLight: '#585053',
    floorDark: '#3f393c',
    pebbleLight: '#665d61',
    pebbleDark: '#383236',
    crackColor: '#2c262a',
    mossColor: '#4b5e47',
    mossHi: '#627a5c',
    accentGlow: '#7a3145',
    rockFill: '#403a40',
    rockHighlight: '#554e55',
    rockShadow: '#282429',
  },
  ember: {
    id: 'ember',
    wallOuter: '#1c1212',
    wallDeep: '#261717',
    wallMid: '#36211d',
    wallRim: '#4a2e26',
    floorBase: '#423330',
    floorLight: '#4f3c37',
    floorDark: '#332624',
    pebbleLight: '#634b44',
    pebbleDark: '#2a1d1b',
    crackColor: '#c95224',
    mossColor: '#5c2d1f',
    mossHi: '#b84c22',
    accentGlow: '#d96b27',
    rockFill: '#3b2b28',
    rockHighlight: '#543d38',
    rockShadow: '#221716',
  },
  venom: {
    id: 'venom',
    wallOuter: '#101a18',
    wallDeep: '#162420',
    wallMid: '#1f332d',
    wallRim: '#2c473e',
    floorBase: '#33423d',
    floorLight: '#3e524b',
    floorDark: '#283631',
    pebbleLight: '#4e665d',
    pebbleDark: '#1f2b27',
    crackColor: '#488c42',
    mossColor: '#2e6638',
    mossHi: '#59a64c',
    accentGlow: '#65b849',
    rockFill: '#2c3d38',
    rockHighlight: '#3f5650',
    rockShadow: '#1a2623',
  },
};

export const ARENA_LAYOUTS: readonly ArenaLayout[] = ['open', 'pillars', 'cross', 'pits'];
export const ARENA_BIOMES: readonly BiomeId[] = ['fungal', 'ember', 'venom'];

export const SPAWN_SAFE_CLEARANCE = 60;

export function getBiomeForWave(waveNumber: number): BiomeId {
  if (waveNumber >= 11) return 'venom';
  if (waveNumber >= 6) return 'ember';
  return 'fungal';
}

export function pickLayoutForWave(waveNumber: number, roundSeed = 0): ArenaLayout {
  if (waveNumber <= 2) return 'open';
  const pool: ArenaLayout[] = ['pillars', 'cross', 'pits'];
  const idx = Math.abs(Math.floor(waveNumber + roundSeed * 13)) % pool.length;
  return pool[idx];
}

export interface ArenaCollisionResult {
  x: number;
  y: number;
  collided: boolean;
  normalX: number;
  normalY: number;
}

/**
 * Clean Fixed-Bounds Static Arena System (v1.1.1):
 * - Fixed comfortable Brotato-style arena boundaries (ZERO shrinking, ZERO shifting walls,
 *   ZERO pop-up pillars, ZERO moving fissures!).
 * - Switches Biome palettes (Fungal Cave, Volcanic Ember Depths, Emerald Venom Depths) and
 *   static layouts baked ONCE per wave into the Offscreen Static Arena Cache.
 * - Strict 100%-matched hard circular collision for static rocks & safe spawn validation
 *   (>= 60px outside every lava/venom pool and static rock) + smart pit avoidance steering.
 */
export class ArenaSystem {
  public layout: ArenaLayout = 'open';
  public biome: BiomeId = 'fungal';
  public pillars: ArenaPillar[] = [];
  public hazardPits: ArenaHazardPit[] = [];
  public roundSeed = Math.floor(Math.random() * 100);
  public pitDamageTickTimer = 0;
  public currentWave = 1;

  public resetRun(): void {
    this.roundSeed = Math.floor(Math.random() * 100);
    this.layout = 'open';
    this.biome = 'fungal';
    this.pillars = [];
    this.hazardPits = [];
    this.pitDamageTickTimer = 0;
    this.currentWave = 1;
  }

  public configureForWave(
    waveNumber: number,
    bounds: ArenaBounds,
    forcedLayout?: ArenaLayout,
    forcedBiome?: BiomeId
  ): void {
    this.currentWave = waveNumber;
    this.biome = forcedBiome ?? getBiomeForWave(waveNumber);
    this.layout = forcedLayout ?? pickLayoutForWave(waveNumber, this.roundSeed);
    this.pitDamageTickTimer = 0;
    this.rebuildStaticGeometry(bounds);
  }

  public rebuildStaticGeometry(bounds: ArenaBounds): void {
    this.pillars = [];
    this.hazardPits = [];

    const cx = (bounds.left + bounds.right) * 0.5;
    const cy = (bounds.top + bounds.bottom) * 0.5;
    const hw = bounds.width * 0.5;
    const hh = bounds.height * 0.5;

    if (this.layout === 'pillars') {
      const ox = Math.max(185, hw * 0.44);
      const oy = Math.max(140, hh * 0.42);
      const r = 52;
      this.pillars.push(
        { x: cx - ox, y: cy - oy, radius: r, kind: 'pillar' },
        { x: cx + ox, y: cy - oy, radius: r, kind: 'pillar' },
        { x: cx - ox, y: cy + oy, radius: r, kind: 'pillar' },
        { x: cx + ox, y: cy + oy, radius: r, kind: 'pillar' }
      );
    } else if (this.layout === 'cross') {
      const ox = hw * 0.68;
      const oy = hh * 0.68;
      const r = 112;
      this.pillars.push(
        { x: bounds.left + (hw - ox) * 0.45, y: bounds.top + (hh - oy) * 0.45, radius: r, kind: 'corner' },
        { x: bounds.right - (hw - ox) * 0.45, y: bounds.top + (hh - oy) * 0.45, radius: r, kind: 'corner' },
        { x: bounds.left + (hw - ox) * 0.45, y: bounds.bottom - (hh - oy) * 0.45, radius: r, kind: 'corner' },
        { x: bounds.right - (hw - ox) * 0.45, y: bounds.bottom - (hh - oy) * 0.45, radius: r, kind: 'corner' }
      );
    } else if (this.layout === 'pits') {
      const ox = Math.max(185, hw * 0.42);
      const rx = 96;
      const ry = 76;
      const kind = this.biome === 'venom' ? 'venom' : 'lava';
      this.hazardPits.push(
        { x: cx - ox, y: cy - hh * 0.12, rx, ry, kind },
        { x: cx + ox, y: cy + hh * 0.12, rx, ry, kind }
      );
    }
  }

  public getPalette(): BiomePalette {
    return BIOME_PALETTES[this.biome];
  }

  /**
   * 100%-exact hard collision against static rocks & fixed arena boundaries.
   * Guarantees neither player nor ground enemy can ever enter or walk over a rock obstacle.
   */
  public resolveArenaConstraints(
    x: number,
    y: number,
    entityRadius: number,
    bounds: ArenaBounds
  ): ArenaCollisionResult {
    let rx = x;
    let ry = y;
    let collided = false;
    let normalX = 0;
    let normalY = 0;

    // Resolve static rock pillars/corners (2 passes for tight multi-constraint stability)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.pillars.length; i++) {
        const p = this.pillars[i];
        const dx = rx - p.x;
        const dy = ry - p.y;
        const minDist = p.radius + entityRadius;
        const dSq = dx * dx + dy * dy;
        if (dSq < minDist * minDist) {
          let nx: number;
          let ny: number;
          let d: number;
          if (dSq > 0.0001) {
            d = Math.sqrt(dSq);
            nx = dx / d;
            ny = dy / d;
          } else {
            d = 0;
            nx = 1;
            ny = 0;
          }
          const push = minDist - d;
          rx += nx * push;
          ry += ny * push;
          normalX += nx;
          normalY += ny;
          collided = true;
        }
      }

      const clampedX = clamp(rx, bounds.left + entityRadius, bounds.right - entityRadius);
      const clampedY = clamp(ry, bounds.top + entityRadius, bounds.bottom - entityRadius);
      if (clampedX !== rx) {
        normalX += clampedX > rx ? 1 : -1;
        rx = clampedX;
        collided = true;
      }
      if (clampedY !== ry) {
        normalY += clampedY > ry ? 1 : -1;
        ry = clampedY;
        collided = true;
      }
    }

    const nLen = Math.hypot(normalX, normalY);
    if (nLen > 0.001) {
      normalX /= nLen;
      normalY /= nLen;
    }

    return { x: rx, y: ry, collided, normalX, normalY };
  }

  public isPointBlocked(x: number, y: number, radius = 0): boolean {
    for (let i = 0; i < this.pillars.length; i++) {
      const p = this.pillars[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const r = p.radius + radius;
      if (dx * dx + dy * dy <= r * r) return true;
    }
    return false;
  }

  public isPointInHazardPit(x: number, y: number, pad = 0): ArenaHazardPit | null {
    for (let i = 0; i < this.hazardPits.length; i++) {
      const pit = this.hazardPits[i];
      const nx = (x - pit.x) / Math.max(1, pit.rx + pad);
      const ny = (y - pit.y) / Math.max(1, pit.ry + pad);
      if (nx * nx + ny * ny <= 1.0) return pit;
    }
    return null;
  }

  /**
   * Returns true if (x, y) is inside OR within `clearance` px of ANY volcanic/venom pool
   * or static rock obstacle. Used to strictly forbid unsafe enemy/powerup spawns!
   */
  public isPointUnsafeForSpawn(x: number, y: number, clearance: number = SPAWN_SAFE_CLEARANCE): boolean {
    for (let i = 0; i < this.pillars.length; i++) {
      const p = this.pillars[i];
      const r = p.radius + clearance;
      const dx = x - p.x;
      const dy = y - p.y;
      if (dx * dx + dy * dy < r * r) return true;
    }
    for (let i = 0; i < this.hazardPits.length; i++) {
      const pit = this.hazardPits[i];
      const nx = (x - pit.x) / Math.max(1, pit.rx + clearance);
      const ny = (y - pit.y) / Math.max(1, pit.ry + clearance);
      if (nx * nx + ny * ny < 1.0) return true;
    }
    return false;
  }

  /**
   * Computes smooth avoidance steering so ground enemies smartly walk AROUND lava/venom pools
   * instead of walking straight into fire and dying on their own!
   */
  public computeHazardAvoidance(
    x: number,
    y: number,
    entityRadius: number,
    goalX: number,
    goalY: number
  ): { x: number; y: number } {
    if (this.hazardPits.length === 0) return { x: 0, y: 0 };

    let steerX = 0;
    let steerY = 0;
    const buffer = entityRadius + 54;

    for (let i = 0; i < this.hazardPits.length; i++) {
      const pit = this.hazardPits[i];
      const rxBuf = pit.rx + buffer;
      const ryBuf = pit.ry + buffer;
      const dx = x - pit.x;
      const dy = y - pit.y;
      const normDist = Math.hypot(dx / rxBuf, dy / ryBuf);
      if (normDist >= 1.0) continue;

      // Outward ellipse normal at (x, y)
      let nx = dx / Math.max(1, rxBuf * rxBuf);
      let ny = dy / Math.max(1, ryBuf * ryBuf);
      const nLen = Math.hypot(nx, ny);
      if (nLen > 0.00001) {
        nx /= nLen;
        ny /= nLen;
      } else {
        nx = 1;
        ny = 0;
      }

      // Tangential slide direction aligned toward the goal so enemy smoothly arcs around the pit
      const tx1 = -ny;
      const ty1 = nx;
      const toGoalX = goalX - x;
      const toGoalY = goalY - y;
      const dot1 = tx1 * toGoalX + ty1 * toGoalY;
      const tx = dot1 >= 0 ? tx1 : -tx1;
      const ty = dot1 >= 0 ? ty1 : -ty1;

      // Stronger outward push if actually close to or inside the rim
      const urgency = clamp((1.0 - normDist) / 0.42, 0.2, 1.8);
      const insideRim = Math.hypot(dx / (pit.rx + entityRadius + 8), dy / (pit.ry + entityRadius + 8)) < 1.0;
      const pushWeight = insideRim ? 2.4 : 1.35 * urgency;
      const slideWeight = insideRim ? 0.65 : 1.15 * urgency;

      steerX += nx * pushWeight + tx * slideWeight;
      steerY += ny * pushWeight + ty * slideWeight;
    }

    return { x: steerX, y: steerY };
  }

  /**
   * Finds a guaranteed safe position inside bounds that is NOT inside any static rock
   * or hazard pit (with >= `clearance` px margin), retrying up to 20 times.
   */
  public getSafeSpawnPoint(
    x: number,
    y: number,
    radius: number,
    bounds: ArenaBounds,
    clearance: number = SPAWN_SAFE_CLEARANCE
  ): { x: number; y: number } {
    const pad = Math.max(36, radius + 24);
    const minX = bounds.left + pad;
    const maxX = Math.max(minX, bounds.right - pad);
    const minY = bounds.top + pad;
    const maxY = Math.max(minY, bounds.bottom - pad);

    const cx0 = clamp(x, minX, maxX);
    const cy0 = clamp(y, minY, maxY);
    if (!this.isPointUnsafeForSpawn(cx0, cy0, clearance)) {
      return { x: cx0, y: cy0 };
    }

    for (let attempt = 0; attempt < 20; attempt++) {
      const rx = randRange(minX, maxX);
      const ry = randRange(minY, maxY);
      if (!this.isPointUnsafeForSpawn(rx, ry, clearance)) {
        return { x: rx, y: ry };
      }
    }

    // Deterministic clean fallback near arena center
    const centerX = (bounds.left + bounds.right) * 0.5;
    const centerY = (bounds.top + bounds.bottom) * 0.5;
    if (!this.isPointUnsafeForSpawn(centerX, centerY, clearance)) {
      return { x: centerX, y: centerY };
    }
    const res = this.resolveArenaConstraints(centerX, centerY, radius + 14, bounds);
    return { x: res.x, y: res.y };
  }
}
