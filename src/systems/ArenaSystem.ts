import {
  ArenaBounds,
  ArenaHazardPit,
  ArenaLayout,
  ArenaPillar,
  BiomeId,
  clamp,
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
    rockFill: '#3c363c',
    rockHighlight: '#504950',
    rockShadow: '#262227',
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
    rockFill: '#382927',
    rockHighlight: '#4f3a36',
    rockShadow: '#211716',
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
    rockFill: '#293834',
    rockHighlight: '#3b4f4a',
    rockShadow: '#192421',
  },
};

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

/**
 * Manages static Arena Layouts (open, 4 pillars, cross corners, hazard pits)
 * and Biome palettes (fungal W1-5, ember W6-10, venom W11+).
 */
export class ArenaSystem {
  public layout: ArenaLayout = 'open';
  public biome: BiomeId = 'fungal';
  public pillars: ArenaPillar[] = [];
  public hazardPits: ArenaHazardPit[] = [];
  public roundSeed = Math.floor(Math.random() * 100);
  public pitDamageTickTimer = 0;

  public resetRun(): void {
    this.roundSeed = Math.floor(Math.random() * 100);
    this.layout = 'open';
    this.biome = 'fungal';
    this.pillars = [];
    this.hazardPits = [];
  }

  public configureForWave(waveNumber: number, bounds: ArenaBounds, forcedLayout?: ArenaLayout): void {
    this.biome = getBiomeForWave(waveNumber);
    this.layout = forcedLayout ?? pickLayoutForWave(waveNumber, this.roundSeed);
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
      const ox = Math.max(145, hw * 0.44);
      const oy = Math.max(115, hh * 0.42);
      const r = Math.max(38, Math.min(54, Math.min(bounds.width, bounds.height) * 0.068));
      this.pillars.push(
        { x: cx - ox, y: cy - oy, radius: r, kind: 'pillar' },
        { x: cx + ox, y: cy - oy, radius: r, kind: 'pillar' },
        { x: cx - ox, y: cy + oy, radius: r, kind: 'pillar' },
        { x: cx + ox, y: cy + oy, radius: r, kind: 'pillar' }
      );
    } else if (this.layout === 'cross') {
      // Chunky rock masses in the 4 corners shaping combat into a winding cross corridor!
      const ox = hw * 0.68;
      const oy = hh * 0.68;
      const r = Math.max(76, Math.min(128, Math.min(bounds.width, bounds.height) * 0.165));
      this.pillars.push(
        { x: bounds.left + (hw - ox) * 0.45, y: bounds.top + (hh - oy) * 0.45, radius: r, kind: 'corner' },
        { x: bounds.right - (hw - ox) * 0.45, y: bounds.top + (hh - oy) * 0.45, radius: r, kind: 'corner' },
        { x: bounds.left + (hw - ox) * 0.45, y: bounds.bottom - (hh - oy) * 0.45, radius: r, kind: 'corner' },
        { x: bounds.right - (hw - ox) * 0.45, y: bounds.bottom - (hh - oy) * 0.45, radius: r, kind: 'corner' }
      );
    } else if (this.layout === 'pits') {
      const ox = Math.max(145, hw * 0.42);
      const rx = Math.max(66, Math.min(102, bounds.width * 0.088));
      const ry = Math.max(52, Math.min(82, bounds.height * 0.105));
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
   * Softly pushes a circular entity out of all static rock pillars and corner blocks.
   */
  public resolveStaticObstacles(
    x: number,
    y: number,
    entityRadius: number,
    bounds: ArenaBounds
  ): { x: number; y: number; collided: boolean } {
    let rx = x;
    let ry = y;
    let collided = false;

    for (let i = 0; i < this.pillars.length; i++) {
      const p = this.pillars[i];
      const dx = rx - p.x;
      const dy = ry - p.y;
      const minDist = p.radius + entityRadius;
      const dSq = dx * dx + dy * dy;
      if (dSq < minDist * minDist) {
        const d = Math.sqrt(dSq) || 0.001;
        const push = minDist - d;
        rx += (dx / d) * push;
        ry += (dy / d) * push;
        collided = true;
      }
    }

    const clampedX = clamp(rx, bounds.left + entityRadius, bounds.right - entityRadius);
    const clampedY = clamp(ry, bounds.top + entityRadius, bounds.bottom - entityRadius);
    if (clampedX !== rx || clampedY !== ry) {
      collided = true;
    }
    return { x: clampedX, y: clampedY, collided };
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

  public getSafeSpawnPoint(
    x: number,
    y: number,
    radius: number,
    bounds: ArenaBounds
  ): { x: number; y: number } {
    const res = this.resolveStaticObstacles(x, y, radius + 12, bounds);
    return { x: res.x, y: res.y };
  }
}
