import { ArenaBounds, clamp, distSq, normalize } from '../core/types';
import { PALETTE } from '../data/config';

export type XpGemTier = 'small' | 'medium' | 'large';

let nextXpGemId = 1;

export class XpGem {
  public id: number;
  public x: number;
  public y: number;
  public vx: number;
  public vy: number;
  public readonly xpValue: number;
  public readonly shardValue: number;
  public tier: XpGemTier;
  public radius: number;
  public color: string;
  public bobOffset: number;
  public age = 0;
  public magnetized = false;
  public alive = true;

  constructor(x: number, y: number, xpValue: number, shardValue: number, tier: XpGemTier) {
    this.id = nextXpGemId++;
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

  public syncForGuest(id: number, x: number, y: number, tier: XpGemTier, snapPosition: boolean): void {
    this.id = id;
    if (snapPosition) {
      this.x = x;
      this.y = y;
    }
    this.vx = 0;
    this.vy = 0;
    this.tier = tier;
    this.radius = tier === 'large' ? 8.5 : tier === 'medium' ? 7 : 5.8;
    this.color = tier === 'large' ? PALETTE.amberBright : PALETTE.amberGold;
    this.bobOffset = (id * 2.13) % (Math.PI * 2);
    this.alive = true;
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    magnetRadius: number,
    bounds: ArenaBounds
  ): void {
    if (!this.alive) return;
    this.age += dt;

    const dSq = distSq(this.x, this.y, playerX, playerY);
    if (!this.magnetized && dSq <= magnetRadius * magnetRadius && this.age > 0.12) {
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

      const margin = 14;
      this.x = clamp(this.x, bounds.left + margin, bounds.right - margin);
      this.y = clamp(this.y, bounds.top + margin, bounds.bottom - margin);
    }
  }
}
