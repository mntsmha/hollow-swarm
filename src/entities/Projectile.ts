import { ArenaBounds, ProjectileStyle } from '../core/types';

export type ProjectileOwner = 'player' | 'enemy';

export interface ProjectileInit {
  owner: ProjectileOwner;
  style: ProjectileStyle;
  /** True spawn position (exact weapon barrel muzzle for player shots) */
  x: number;
  y: number;
  /** Optional player center for frame-1 point-blank collision sweep (Player -> Muzzle) */
  pointBlankStartX?: number;
  pointBlankStartY?: number;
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

let nextProjectileId = 1;
let nextAcidPuddleId = 1;

export class Projectile {
  public id: number;
  public owner: ProjectileOwner;
  public style: ProjectileStyle;
  public x: number;
  public y: number;
  public prevX: number;
  public prevY: number;
  public readonly pointBlankStartX: number | null;
  public readonly pointBlankStartY: number | null;
  public checkedPointBlank = false;
  public age = 0;
  public vx: number;
  public vy: number;
  public radius: number;
  public damage: number;
  public knockback: number;
  public lifetime: number;
  public maxLifetime: number;
  public pierceRemaining: number;
  public readonly splashRadius: number;
  public colorCore: string;
  public colorGlow: string;
  public angle: number;
  public readonly hitEnemyIds = new Set<number>();
  public alive = true;
  public expiredInArena = false;

  constructor(init: ProjectileInit) {
    this.id = nextProjectileId++;
    this.owner = init.owner;
    this.style = init.style;
    this.x = init.x;
    this.y = init.y;
    this.prevX = init.x;
    this.prevY = init.y;
    this.pointBlankStartX = init.pointBlankStartX ?? null;
    this.pointBlankStartY = init.pointBlankStartY ?? null;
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

  /**
   * Zero-GC in-place update used on Co-op Guest clients so pooled projectiles never churn memory.
   */
  public syncForGuest(
    id: number,
    owner: ProjectileOwner,
    style: ProjectileStyle,
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    snapPosition: boolean
  ): void {
    this.id = id;
    this.owner = owner;
    this.style = style;
    if (snapPosition) {
      this.x = x;
      this.y = y;
      this.prevX = x;
      this.prevY = y;
    } else {
      // Gently blend extrapolated position toward authoritative coordinates
      this.x += (x - this.x) * 0.45;
      this.y += (y - this.y) * 0.45;
    }
    this.vx = vx;
    this.vy = vy;
    this.radius = radius;
    this.angle = Math.atan2(vy, vx);
    this.alive = true;
    this.lifetime = 1;
  }

  public update(dt: number, bounds: ArenaBounds): void {
    if (!this.alive) return;
    this.prevX = this.x;
    this.prevY = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.age += dt;
    this.lifetime -= dt;

    const hitWall =
      this.x < bounds.left - 6 ||
      this.x > bounds.right + 6 ||
      this.y < bounds.top - 6 ||
      this.y > bounds.bottom + 6;

    if (this.lifetime <= 0 || hitWall) {
      this.alive = false;
      this.expiredInArena = true;
    }
  }

  /**
   * Returns true world render position directly along the barrel-to-target trajectory.
   */
  public getRenderPos(): { x: number; y: number } {
    return { x: this.x, y: this.y };
  }
}

export class AcidPuddle {
  public id: number;
  public x: number;
  public y: number;
  public radius: number;
  public lifetime: number;
  public maxLifetime: number;
  public readonly dps: number;
  public tickTimer = 0.25;
  public seed: number;
  public alive = true;

  constructor(x: number, y: number, radius: number, duration: number, dps: number) {
    this.id = nextAcidPuddleId++;
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.lifetime = duration;
    this.maxLifetime = duration;
    this.dps = dps;
    this.seed = Math.random() * Math.PI * 2;
  }

  public syncForGuest(
    id: number,
    x: number,
    y: number,
    radius: number,
    lifetime: number,
    maxLifetime: number
  ): void {
    this.id = id;
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.lifetime = lifetime;
    this.maxLifetime = Math.max(0.1, maxLifetime);
    this.seed = (id * 1.6180339) % (Math.PI * 2);
    this.alive = true;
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
