import { clamp, dist, normalize } from '../core/types';
import { ARENA_CONFIG, PALETTE } from '../data/config';

export type XpGemTier = 'small' | 'medium' | 'large';

export class XpGem {
  public x: number;
  public y: number;
  public vx: number;
  public vy: number;
  public readonly value: number;
  public readonly tier: XpGemTier;
  public readonly radius: number;
  public readonly color: string;
  public readonly bobOffset: number;
  public age = 0;
  public magnetized = false;
  public alive = true;

  constructor(x: number, y: number, value: number, tier: XpGemTier) {
    this.x = x;
    this.y = y;
    const angle = Math.random() * Math.PI * 2;
    const popSpeed = 70 + Math.random() * 78;
    this.vx = Math.cos(angle) * popSpeed;
    this.vy = Math.sin(angle) * popSpeed;
    this.value = value;
    this.tier = tier;
    this.radius = tier === 'large' ? 8.2 : tier === 'medium' ? 6.8 : 5.4;
    this.color =
      tier === 'large'
        ? PALETTE.xpDuskShard
        : tier === 'medium'
          ? PALETTE.xpEmberShard
          : PALETTE.xpBoneShard;
    this.bobOffset = Math.random() * Math.PI * 2;
  }

  public update(dt: number, playerX: number, playerY: number, magnetRadius: number): void {
    if (!this.alive) return;
    this.age += dt;

    const d = dist(this.x, this.y, playerX, playerY);
    if (!this.magnetized && d <= magnetRadius && this.age > 0.14) {
      this.magnetized = true;
    }

    if (this.magnetized) {
      const dir = normalize(playerX - this.x, playerY - this.y);
      const pullSpeed = Math.min(820, 400 + this.age * 160);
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
