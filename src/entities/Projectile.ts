import { ProjectileStyle } from '../core/types';
import { ARENA_CONFIG } from '../data/config';

export type ProjectileOwner = 'player' | 'enemy';

export interface ProjectileInit {
  owner: ProjectileOwner;
  style: ProjectileStyle;
  /** Logical collision start X (for player shots, strictly player.x so point-blank enemies NEVER miss!) */
  x: number;
  /** Logical collision start Y */
  y: number;
  /** Optional visual muzzle origin so projectile visually emerges from the orbiting ranged weapon */
  visualOriginX?: number;
  visualOriginY?: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  lifetime: number;
  pierce: number;
  splashRadius?: number;
  colorCore: string;
  colorGlow: string;
}

export class Projectile {
  public readonly owner: ProjectileOwner;
  public readonly style: ProjectileStyle;
  public x: number;
  public y: number;
  public prevX: number;
  public prevY: number;
  public readonly visualOriginX: number;
  public readonly visualOriginY: number;
  public age = 0;
  public vx: number;
  public vy: number;
  public radius: number;
  public damage: number;
  public knockback: number;
  public lifetime: number;
  public readonly maxLifetime: number;
  public pierceRemaining: number;
  public readonly splashRadius: number;
  public readonly colorCore: string;
  public readonly colorGlow: string;
  public readonly angle: number;
  public readonly hitEnemyIds = new Set<number>();
  public alive = true;
  public expiredInArena = false;

  constructor(init: ProjectileInit) {
    this.owner = init.owner;
    this.style = init.style;
    this.x = init.x;
    this.y = init.y;
    this.prevX = init.x;
    this.prevY = init.y;
    this.visualOriginX = init.visualOriginX ?? init.x;
    this.visualOriginY = init.visualOriginY ?? init.y;
    this.vx = init.vx;
    this.vy = init.vy;
    this.radius = init.radius;
    this.damage = init.damage;
    this.knockback = init.knockback;
    this.lifetime = init.lifetime;
    this.maxLifetime = init.lifetime;
    this.pierceRemaining = init.pierce;
    this.splashRadius = init.splashRadius ?? 0;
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
    this.age += dt;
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

  /**
   * Returns smooth render position (blending from weapon barrel over first 40ms
   * while collision strictly sweeps from player center).
   */
  public getRenderPos(): { x: number; y: number } {
    if (this.age >= 0.045) {
      return { x: this.x, y: this.y };
    }
    const t = this.age / 0.045;
    return {
      x: this.visualOriginX + (this.x - this.visualOriginX) * t,
      y: this.visualOriginY + (this.y - this.visualOriginY) * t,
    };
  }
}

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
