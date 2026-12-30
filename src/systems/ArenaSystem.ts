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

export type ShiftingWallSide = 'left' | 'right' | 'top' | 'bottom';

export interface ShiftingWallState {
  phase: 'idle' | 'warn' | 'shift';
  side: ShiftingWallSide;
  timer: number;
  duration: number;
  offset: number; // current signed shift amount in px
  targetOffset: number;
  cooldown: number;
}

export interface PopupPillar {
  id: number;
  x: number;
  y: number;
  radius: number;
  phase: 'warn' | 'rising' | 'up' | 'sinking';
  timer: number;
  duration: number;
  heightFrac: number; // 0..1
}

export interface SplittingFissure {
  id: number;
  orientation: 'h' | 'v';
  pos: number; // y if 'h', x if 'v'
  halfWidth: number;
  phase: 'warn' | 'open';
  timer: number;
  duration: number;
}

let nextDynId = 1;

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
 * Manages BOTH:
 * - Pillar 2: Static Arena Layouts (open, pillars, cross, pits) & Biomes (fungal, ember, venom)
 * - Pillar 3: Living Moving Arena (Shifting Walls, Pop-up Pillars, Splitting Fissures)
 */
export class ArenaSystem {
  public layout: ArenaLayout = 'open';
  public biome: BiomeId = 'fungal';
  public pillars: ArenaPillar[] = [];
  public hazardPits: ArenaHazardPit[] = [];
  public roundSeed = Math.floor(Math.random() * 100);
  public pitDamageTickTimer = 0;

  // Dynamic Living Moving Arena state (drawn cleanly over static cache — zero re-bake!)
  public shiftingWall: ShiftingWallState = {
    phase: 'idle',
    side: 'left',
    timer: 0,
    duration: 1.2,
    offset: 0,
    targetOffset: 0,
    cooldown: 11,
  };
  public popupPillars: PopupPillar[] = [];
  public popupCooldown = 9;
  public fissures: SplittingFissure[] = [];
  public fissureCooldown = 12;
  public fissureTickTimer = 0;
  public currentWave = 1;

  // Effective live shift offsets applied to walls (left/right/top/bottom)
  public wallShiftX = 0; // positive shifts playable box right
  public wallShiftY = 0; // positive shifts playable box down

  public resetRun(): void {
    this.roundSeed = Math.floor(Math.random() * 100);
    this.layout = 'open';
    this.biome = 'fungal';
    this.pillars = [];
    this.hazardPits = [];
    this.clearDynamic();
  }

  public clearDynamic(): void {
    this.shiftingWall = {
      phase: 'idle',
      side: 'left',
      timer: 0,
      duration: 1.2,
      offset: 0,
      targetOffset: 0,
      cooldown: randRange(10, 14),
    };
    this.popupPillars = [];
    this.popupCooldown = randRange(7, 10);
    this.fissures = [];
    this.fissureCooldown = randRange(9, 12);
    this.wallShiftX = 0;
    this.wallShiftY = 0;
    this.fissureTickTimer = 0;
  }

  public configureForWave(waveNumber: number, bounds: ArenaBounds, forcedLayout?: ArenaLayout): void {
    this.currentWave = waveNumber;
    this.biome = getBiomeForWave(waveNumber);
    this.layout = forcedLayout ?? pickLayoutForWave(waveNumber, this.roundSeed);
    this.clearDynamic();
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
   * Advances Shifting Walls, Pop-up Pillars, and Splitting Fissures (starting Wave 2/3/4+).
   */
  public updateDynamic(dt: number, bounds: ArenaBounds, waveNumber: number): void {
    this.currentWave = waveNumber;
    if (waveNumber < 2) return;

    // 1. Shifting Walls (every 10-14s, 1.2s telegraph warning, then smooth creep!)
    const sw = this.shiftingWall;
    if (sw.phase === 'idle') {
      sw.cooldown -= dt;
      if (sw.cooldown <= 0) {
        const sides: ShiftingWallSide[] = ['left', 'right', 'top', 'bottom'];
        sw.side = sides[Math.floor(Math.random() * sides.length)];
        sw.phase = 'warn';
        sw.duration = 1.2;
        sw.timer = 1.2;
        sw.targetOffset = sw.side === 'left' || sw.side === 'top' ? 68 : -68;
      }
    } else if (sw.phase === 'warn') {
      sw.timer -= dt;
      if (sw.timer <= 0) {
        sw.phase = 'shift';
        sw.duration = 2.8;
        sw.timer = 2.8;
      }
    } else if (sw.phase === 'shift') {
      sw.timer -= dt;
      const p = clamp(1 - sw.timer / sw.duration, 0, 1);
      const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const waveVal = Math.sin(ease * Math.PI) * sw.targetOffset;
      if (sw.side === 'left' || sw.side === 'right') {
        this.wallShiftX = waveVal;
        this.wallShiftY *= Math.exp(-4 * dt);
      } else {
        this.wallShiftY = waveVal;
        this.wallShiftX *= Math.exp(-4 * dt);
      }
      if (sw.timer <= 0) {
        sw.phase = 'idle';
        sw.cooldown = randRange(10, 14);
        this.wallShiftX = 0;
        this.wallShiftY = 0;
      }
    }

    // 2. Pop-up Pillars (starting Wave 2+: 2-3 shaking cracks 1.2s -> rise 7s -> sink!)
    this.popupCooldown -= dt;
    if (this.popupCooldown <= 0 && this.popupPillars.length === 0) {
      this.popupCooldown = randRange(11, 15);
      const count = waveNumber >= 4 ? 3 : 2;
      const pad = 110;
      for (let i = 0; i < count; i++) {
        let px = randRange(bounds.left + pad, bounds.right - pad);
        let py = randRange(bounds.top + pad, bounds.bottom - pad);
        const safe = this.resolveStaticObstacles(px, py, 56, bounds);
        px = safe.x;
        py = safe.y;
        this.popupPillars.push({
          id: nextDynId++,
          x: px,
          y: py,
          radius: 42,
          phase: 'warn',
          timer: 1.2,
          duration: 1.2,
          heightFrac: 0,
        });
      }
    }

    for (let i = this.popupPillars.length - 1; i >= 0; i--) {
      const pp = this.popupPillars[i];
      pp.timer -= dt;
      if (pp.phase === 'warn') {
        if (pp.timer <= 0) {
          pp.phase = 'rising';
          pp.duration = 0.25;
          pp.timer = 0.25;
        }
      } else if (pp.phase === 'rising') {
        pp.heightFrac = clamp(1 - pp.timer / pp.duration, 0, 1);
        if (pp.timer <= 0) {
          pp.phase = 'up';
          pp.duration = 7.0;
          pp.timer = 7.0;
          pp.heightFrac = 1;
        }
      } else if (pp.phase === 'up') {
        if (pp.timer <= 0) {
          pp.phase = 'sinking';
          pp.duration = 0.35;
          pp.timer = 0.35;
        }
      } else if (pp.phase === 'sinking') {
        pp.heightFrac = clamp(pp.timer / pp.duration, 0, 1);
        if (pp.timer <= 0) {
          this.popupPillars.splice(i, 1);
        }
      }
    }

    // 3. Splitting Fissures (starting Wave 4+: 1.3s warning line -> 4s open lava/venom split!)
    if (waveNumber >= 4) {
      this.fissureCooldown -= dt;
      if (this.fissureCooldown <= 0 && this.fissures.length === 0) {
        this.fissureCooldown = randRange(12, 16);
        const horiz = Math.random() < 0.5;
        const pos = horiz
          ? (bounds.top + bounds.bottom) * 0.5 + randRange(-90, 90)
          : (bounds.left + bounds.right) * 0.5 + randRange(-120, 120);
        this.fissures.push({
          id: nextDynId++,
          orientation: horiz ? 'h' : 'v',
          pos,
          halfWidth: 26,
          phase: 'warn',
          timer: 1.3,
          duration: 1.3,
        });
      }
    }

    for (let i = this.fissures.length - 1; i >= 0; i--) {
      const f = this.fissures[i];
      f.timer -= dt;
      if (f.phase === 'warn' && f.timer <= 0) {
        f.phase = 'open';
        f.duration = 4.0;
        f.timer = 4.0;
      } else if (f.phase === 'open' && f.timer <= 0) {
        this.fissures.splice(i, 1);
      }
    }
  }

  /**
   * Softly resolves collisions against BOTH static pillars/corners AND rising/up pop-up pillars
   * plus the live shifting wall bounds so nobody EVER gets stuck inside moving geometry!
   */
  public resolveArenaConstraints(
    x: number,
    y: number,
    entityRadius: number,
    bounds: ArenaBounds
  ): { x: number; y: number; collided: boolean } {
    let rx = x;
    let ry = y;
    let collided = false;

    // 1. Static rock pillars & corners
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

    // 2. Dynamic Pop-up Pillars (push smoothly outward the instant they rise!)
    for (let i = 0; i < this.popupPillars.length; i++) {
      const pp = this.popupPillars[i];
      if (pp.phase === 'warn') continue;
      const effR = pp.radius * Math.max(0.25, pp.heightFrac);
      const dx = rx - pp.x;
      const dy = ry - pp.y;
      const minDist = effR + entityRadius;
      const dSq = dx * dx + dy * dy;
      if (dSq < minDist * minDist) {
        const d = Math.sqrt(dSq) || 0.001;
        const push = minDist - d;
        rx += (dx / d) * push;
        ry += (dy / d) * push;
        collided = true;
      }
    }

    // 3. Shifting Wall live bounds
    const left = bounds.left + Math.max(0, this.wallShiftX);
    const right = bounds.right + Math.min(0, this.wallShiftX);
    const top = bounds.top + Math.max(0, this.wallShiftY);
    const bottom = bounds.bottom + Math.min(0, this.wallShiftY);
    const clampedX = clamp(rx, left + entityRadius, right - entityRadius);
    const clampedY = clamp(ry, top + entityRadius, bottom - entityRadius);
    if (clampedX !== rx || clampedY !== ry) collided = true;

    return { x: clampedX, y: clampedY, collided };
  }

  public resolveStaticObstacles(
    x: number,
    y: number,
    entityRadius: number,
    bounds: ArenaBounds
  ): { x: number; y: number; collided: boolean } {
    return this.resolveArenaConstraints(x, y, entityRadius, bounds);
  }

  public isPointBlocked(x: number, y: number, radius = 0): boolean {
    for (let i = 0; i < this.pillars.length; i++) {
      const p = this.pillars[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const r = p.radius + radius;
      if (dx * dx + dy * dy <= r * r) return true;
    }
    for (let i = 0; i < this.popupPillars.length; i++) {
      const pp = this.popupPillars[i];
      if (pp.phase === 'warn') continue;
      const dx = x - pp.x;
      const dy = y - pp.y;
      const r = pp.radius * pp.heightFrac + radius;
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

  public isPointInOpenFissure(x: number, y: number, pad = 0): boolean {
    for (let i = 0; i < this.fissures.length; i++) {
      const f = this.fissures[i];
      if (f.phase !== 'open') continue;
      if (f.orientation === 'h') {
        if (Math.abs(y - f.pos) <= f.halfWidth + pad) return true;
      } else {
        if (Math.abs(x - f.pos) <= f.halfWidth + pad) return true;
      }
    }
    return false;
  }

  public getSafeSpawnPoint(
    x: number,
    y: number,
    radius: number,
    bounds: ArenaBounds
  ): { x: number; y: number } {
    const res = this.resolveArenaConstraints(x, y, radius + 12, bounds);
    return { x: res.x, y: res.y };
  }
}
