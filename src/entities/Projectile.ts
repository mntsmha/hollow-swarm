import { ARENA_CONFIG } from '../data/config';

export type ProjectileOwner = 'player' | 'enemy';

export interface ProjectileInit {
  owner: ProjectileOwner;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  lifetime: number;
  pierce: number;
  colorCore: string;
  colorGlow: string;
}

export class Projectile {
  public readonly owner: ProjectileOwner;
  public x: number;
  public y: number;
  public prevX: number;
  public prevY: number;
  public vx: number;
  public vy: number;
  public radius: number;
  public damage: number;
  public lifetime: number;
  public readonly maxLifetime: number;
  public pierceRemaining: number;
  public readonly colorCore: string;
  public readonly colorGlow: string;
  public readonly angle: number;
  public readonly hitEnemyIds = new Set<number>();
  public alive = true;
  public expiredInArena = false;

  constructor(init: ProjectileInit) {
    this.owner = init.owner;
    this.x = init.x;
    this.y = init.y;
    this.prevX = init.x;
    this.prevY = init.y;
    this.vx = init.vx;
    this.vy = init.vy;
    this.radius = init.radius;
    this.damage = init.damage;
    this.lifetime = init.lifetime;
    this.maxLifetime = init.lifetime;
    this.pierceRemaining = init.pierce;
    this.colorCore = init.colorCore;
    this.colorGlow = init.colorGlow;
    this.angle = Math.atan2(init.vy, init.vx);
  }

  public update(dt: number): void {
    if (!this.alive) return;
    this.prevX = this.x;
    this.prevY = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.lifetime -= dt;

    const hitWall =
      this.x < ARENA_CONFIG.wallPadding - 6 ||
      this.x > ARENA_CONFIG.width - ARENA_CONFIG.wallPadding + 6 ||
      this.y < ARENA_CONFIG.wallPadding - 6 ||
      this.y > ARENA_CONFIG.height - ARENA_CONFIG.wallPadding + 6;

    if (this.lifetime <= 0 || hitWall) {
      this.alive = false;
      this.expiredInArena = true;
    }
  }
}

export interface EmberCrackBranch {
  pts: { x: number; y: number }[];
  width: number;
  phase: number;
}

export interface EmberCoalChunk {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  phase: number;
}

/**
 * Lingering organic charred-earth & molten-crevice node created by the Ember Wake (Fire Dash) upgrade.
 * Grouped by trailId in RenderSystem to render a continuous jagged fissure scar instead of repeating circles.
 */
export class FirePatch {
  public readonly x: number;
  public readonly y: number;
  public readonly radius: number;
  public lifetime: number;
  public readonly maxLifetime: number;
  public readonly dps: number;
  public tickTimer: number;
  public readonly seed: number;
  public readonly trailId: number;
  public readonly angle: number;
  public readonly charContour: { x: number; y: number }[];
  public readonly cracks: EmberCrackBranch[];
  public readonly coals: EmberCoalChunk[];
  public alive = true;

  constructor(
    x: number,
    y: number,
    radius: number,
    duration: number,
    dps: number,
    trailId = 0,
    angle = 0
  ) {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.lifetime = duration;
    this.maxLifetime = duration;
    this.dps = dps;
    this.tickTimer = 0.04;
    this.seed = Math.random() * Math.PI * 2;
    this.trailId = trailId;
    this.angle = angle;

    // Pre-generate irregular jagged charred stone outline (non-circular organic patch)
    this.charContour = [];
    const sides = 11;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
      // Elongate slightly along dash axis with irregular rock edges
      const stretch = 0.66 + Math.random() * 0.48;
      const lx = Math.cos(a) * radius * 1.12 * stretch;
      const ly = Math.sin(a) * radius * 0.78 * stretch;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      this.charContour.push({
        x: lx * cos - ly * sin,
        y: lx * sin + ly * cos,
      });
    }

    // Pre-generate 2-3 organic lateral basalt cracks branching naturally off the dash fissure spine
    this.cracks = [];
    const crackCount = 2 + (Math.random() > 0.55 ? 1 : 0);
    for (let c = 0; c < crackCount; c++) {
      const side = c % 2 === 0 ? 1 : -1;
      const baseA = angle + side * (0.68 + Math.random() * 0.92);
      const segs = 3;
      const totalLen = radius * (0.48 + Math.random() * 0.44);
      const pts: { x: number; y: number }[] = [
        { x: (Math.random() - 0.5) * 5, y: (Math.random() - 0.5) * 5 },
      ];
      let cx = pts[0].x;
      let cy = pts[0].y;
      let curA = baseA;
      for (let s = 1; s <= segs; s++) {
        curA += (Math.random() - 0.5) * 0.78;
        const step = totalLen / segs;
        cx += Math.cos(curA) * step;
        cy += Math.sin(curA) * step;
        pts.push({ x: cx, y: cy });
      }
      this.cracks.push({
        pts,
        width: 1.0 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Pre-generate 5-7 scattered irregular glowing ember coal fragments & tiny hot flecks
    this.coals = [];
    const coalCount = 5 + Math.floor(Math.random() * 3);
    for (let k = 0; k < coalCount; k++) {
      const a = Math.random() * Math.PI * 2;
      const d = (0.18 + Math.random() * 0.68) * radius;
      const tiny = k >= 3;
      this.coals.push({
        x: Math.cos(a) * d,
        y: Math.sin(a) * d * 0.78,
        rx: tiny ? 1.2 + Math.random() * 1.4 : 2.2 + Math.random() * 2.8,
        ry: tiny ? 0.9 + Math.random() * 1.0 : 1.4 + Math.random() * 1.8,
        rot: Math.random() * Math.PI,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public update(dt: number): boolean {
    if (!this.alive) return false;
    this.lifetime -= dt;
    if (this.lifetime <= 0) {
      this.alive = false;
      return false;
    }
    this.tickTimer -= dt;
    return this.tickTimer <= 0;
  }
}

/**
 * Evaporating muted olive-green bile puddle left behind by Venom Tick acid globs.
 */
export class AcidPuddle {
  public readonly x: number;
  public readonly y: number;
  public readonly radius: number;
  public lifetime: number;
  public readonly maxLifetime: number;
  public readonly dps: number;
  public tickTimer = 0.25;
  public readonly seed: number;
  public alive = true;

  constructor(x: number, y: number, radius: number, duration: number, dps: number) {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.lifetime = duration;
    this.maxLifetime = duration;
    this.dps = dps;
    this.seed = Math.random() * Math.PI * 2;
  }

  public update(dt: number): boolean {
    if (!this.alive) return false;
    this.lifetime -= dt;
    if (this.lifetime <= 0) {
      this.alive = false;
      return false;
    }
    this.tickTimer -= dt;
    return this.tickTimer <= 0;
  }
}
