import { clamp, dist, normalize } from '../core/types';
import { ARENA_CONFIG, PALETTE } from '../data/config';

export type XpGemTier = 'small' | 'medium' | 'large';

export class XpGem {
  public x: number;
  public y: number;
  public vx: number;
  public vy: number;
  public readonly xpValue: number;
  public readonly shardValue: number;
  public readonly tier: XpGemTier;
  public readonly radius: number;
  public readonly color: string;
  public readonly bobOffset: number;
  public age = 0;
  public magnetized = false;
  public alive = true;

  constructor(x: number, y: number, xpValue: number, shardValue: number, tier: XpGemTier) {
    this.x = x;
    this.y = y;
    const angle = Math.random() * Math.PI * 2;
    const popSpeed = 65 + Math.random() * 75;
    this.vx = Math.cos(angle) * popSpeed;
    this.vy = Math.sin(angle) * popSpeed;
    this.xpValue = xpValue;
    this.shardValue = shardValue;
    this.tier = tier;
    this.radius = tier === 'large' ? 8.5 : tier === 'medium' ? 7 : 5.8;
    this.color = tier === 'large' ? PALETTE.amberBright : PALETTE.amberGold;
    this.bobOffset = Math.random() * Math.PI * 2;
  }

  public update(dt: number, playerX: number, playerY: number, magnetRadius: number): void {
    if (!this.alive) return;
    this.age += dt;

    const d = dist(this.x, this.y, playerX, playerY);
    if (!this.magnetized && d <= magnetRadius && this.age > 0.12) {
      this.magnetized = true;
    }

    if (this.magnetized) {
      const dir = normalize(playerX - this.x, playerY - this.y);
      const pullSpeed = Math.min(850, 420 + this.age * 180);
      const blend = 1 - Math.exp(-15 * dt);
      this.vx += (dir.x * pullSpeed - this.vx) * blend;
      this.vy += (dir.y * pullSpeed - this.vy) * blend;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    } else {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const drag = Math.exp(-7.5 * dt);
      this.vx *= drag;
      this.vy *= drag;

      const pad = ARENA_CONFIG.wallPadding + 14;
      this.x = clamp(this.x, pad, ARENA_CONFIG.width - pad);
      this.y = clamp(this.y, pad, ARENA_CONFIG.height - pad);
    }
  }
}
