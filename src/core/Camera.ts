import { ArenaBounds, clamp, lerp } from './types';

/**
 * Smooth-following 2D camera with dynamic landscape zoom scaling, shrinking-arena framing,
 * and trauma-based screen shake.
 */
export class Camera {
  public x = 0;
  public y = 0;
  public viewportWidth = 1280;
  public viewportHeight = 720;
  public dpr = 1;
  public zoom = 1;

  private trauma = 0;
  private shakeOffsetX = 0;
  private shakeOffsetY = 0;
  private kickX = 0;
  private kickY = 0;
  private shakeEnabled = true;

  private readonly targetWorldHeight = 550;
  private readonly followSpeed = 8.5;
  private readonly traumaDecay = 2.6;
  private readonly maxShakePx = 15;

  public setShakeEnabled(enabled: boolean): void {
    this.shakeEnabled = enabled;
    if (!enabled) {
      this.trauma = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
      this.kickX = 0;
      this.kickY = 0;
    }
  }

  public resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void {
    this.viewportWidth = Math.max(1, cssWidth);
    this.viewportHeight = Math.max(1, cssHeight);
    this.dpr = Math.min(Math.max(devicePixelRatio || 1, 1), 2);

    // Keep characters chunky and crisp on both 915x412 mobile landscape and desktop screens
    const heightZoom = this.viewportHeight / this.targetWorldHeight;
    const widthZoom = this.viewportWidth / 1020;
    this.zoom = clamp(Math.min(heightZoom, widthZoom * 1.12), 0.68, 1.38);
  }

  public snapTo(targetX: number, targetY: number, bounds: ArenaBounds): void {
    this.x = targetX;
    this.y = targetY;
    this.clampToBounds(bounds);
  }

  public addTrauma(amount: number, kickDirX = 0, kickDirY = 0): void {
    if (!this.shakeEnabled) return;
    this.trauma = clamp(this.trauma + amount, 0, 1);
    if (kickDirX !== 0 || kickDirY !== 0) {
      const magnitude = amount * 14;
      this.kickX = clamp(this.kickX + kickDirX * magnitude, -18, 18);
      this.kickY = clamp(this.kickY + kickDirY * magnitude, -18, 18);
    }
  }

  public update(
    dt: number,
    targetX: number,
    targetY: number,
    lookAheadX: number,
    lookAheadY: number,
    bounds: ArenaBounds
  ): void {
    const desiredX = targetX + lookAheadX * 42;
    const desiredY = targetY + lookAheadY * 32;
    const t = 1 - Math.exp(-this.followSpeed * dt);
    this.x = lerp(this.x, desiredX, t);
    this.y = lerp(this.y, desiredY, t);
    this.clampToBounds(bounds);

    this.updateShake(dt);
  }

  public updateShake(dt: number): void {
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - this.traumaDecay * dt);
      const shakePower = this.trauma * this.trauma;
      this.shakeOffsetX = (Math.random() * 2 - 1) * this.maxShakePx * shakePower;
      this.shakeOffsetY = (Math.random() * 2 - 1) * this.maxShakePx * shakePower;
    } else {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }

    const kickDecay = Math.exp(-16 * dt);
    this.kickX *= kickDecay;
    this.kickY *= kickDecay;
    if (Math.abs(this.kickX) < 0.05) this.kickX = 0;
    if (Math.abs(this.kickY) < 0.05) this.kickY = 0;
  }

  public get visibleWorldWidth(): number {
    return this.viewportWidth / this.zoom;
  }

  public get visibleWorldHeight(): number {
    return this.viewportHeight / this.zoom;
  }

  public applyTransform(ctx: CanvasRenderingContext2D): void {
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(
      this.viewportWidth * 0.5 + this.shakeOffsetX + this.kickX,
      this.viewportHeight * 0.5 + this.shakeOffsetY + this.kickY
    );
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  public resetTransform(ctx: CanvasRenderingContext2D): void {
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public isPointVisible(wx: number, wy: number, margin = 80): boolean {
    const halfW = this.visibleWorldWidth * 0.5 + margin;
    const halfH = this.visibleWorldHeight * 0.5 + margin;
    return (
      wx >= this.x - halfW &&
      wx <= this.x + halfW &&
      wy >= this.y - halfH &&
      wy <= this.y + halfH
    );
  }

  private clampToBounds(bounds: ArenaBounds): void {
    // Allow seeing a generous 130px band of layered rocky cave walls beyond the current shrunk boundary
    const wallPeek = 135;
    const halfW = this.visibleWorldWidth * 0.5;
    const halfH = this.visibleWorldHeight * 0.5;
    const spanW = bounds.width + wallPeek * 2;
    const spanH = bounds.height + wallPeek * 2;
    const cx = (bounds.left + bounds.right) * 0.5;
    const cy = (bounds.top + bounds.bottom) * 0.5;

    if (halfW * 2 >= spanW) {
      this.x = cx;
    } else {
      this.x = clamp(this.x, bounds.left - wallPeek + halfW, bounds.right + wallPeek - halfW);
    }

    if (halfH * 2 >= spanH) {
      this.y = cy;
    } else {
      this.y = clamp(this.y, bounds.top - wallPeek + halfH, bounds.bottom + wallPeek - halfH);
    }
  }
}
