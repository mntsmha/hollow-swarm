import { randRange } from '../core/types';
import { GAME_FEEL_CONFIG, PALETTE } from '../data/config';

export type ParticleShape = 'circle' | 'shard' | 'spark';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  lifetime: number;
  maxLifetime: number;
  drag: number;
  rotation: number;
  spin: number;
  shape: ParticleShape;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  lifetime: number;
  maxLifetime: number;
}

export interface Afterimage {
  x: number;
  y: number;
  radius: number;
  angle: number;
  color: string;
  lifetime: number;
  maxLifetime: number;
  kind: 'player' | 'charger';
}

export interface FloatingText {
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  lifetime: number;
  maxLifetime: number;
}

export interface FloorDecal {
  x: number;
  y: number;
  radius: number;
  rotation: number;
  inkColor: string;
  glowColor: string;
  lifetime: number;
  maxLifetime: number;
  blobs: { ox: number; oy: number; r: number }[];
}

export class ParticleSystem {
  public readonly particles: Particle[] = [];
  public readonly shockwaves: Shockwave[] = [];
  public readonly afterimages: Afterimage[] = [];
  public readonly floatingTexts: FloatingText[] = [];
  public readonly decals: FloorDecal[] = [];

  public clear(): void {
    this.particles.length = 0;
    this.shockwaves.length = 0;
    this.afterimages.length = 0;
    this.floatingTexts.length = 0;
    this.decals.length = 0;
  }

  public update(dt: number): void {
    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.lifetime -= dt;
      if (p.lifetime <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.rotation += p.spin * dt;
      p.alpha = p.lifetime / p.maxLifetime;
    }

    // Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.lifetime -= dt;
      if (s.lifetime <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - s.lifetime / s.maxLifetime;
      const eased = 1 - Math.pow(1 - progress, 3);
      s.radius = s.maxRadius * eased;
    }

    // Afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.lifetime -= dt;
      if (a.lifetime <= 0) {
        this.afterimages.splice(i, 1);
      }
    }

    // Floating Damage / Callout Texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.lifetime -= dt;
      if (ft.lifetime <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-3.4 * dt);
    }

    // Floor Ink Decals
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.lifetime -= dt;
      if (d.lifetime <= 0) {
        this.decals.splice(i, 1);
      }
    }
  }

  public spawnHitSparks(x: number, y: number, dirX: number, dirY: number, glowColor: string): void {
    const baseAngle = Math.atan2(dirY, dirX);
    for (let i = 0; i < 6; i++) {
      const spread = randRange(-0.9, 0.9);
      const speed = randRange(120, 310);
      const angle = baseAngle + spread;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: randRange(2.2, 4.8),
        color: i % 2 === 0 ? glowColor : '#fff6d6',
        alpha: 1,
        lifetime: randRange(0.14, 0.28),
        maxLifetime: 0.28,
        drag: 7,
        rotation: angle,
        spin: 0,
        shape: 'spark',
      });
    }
  }

  public spawnEnemyDeathBurst(x: number, y: number, glowColor: string, radius: number): void {
    const count = radius > 19 ? 20 : 12;

    // Ink droplets + chitin shards + bioluminescent sparks
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = randRange(70, radius > 19 ? 360 : 250);
      const isInk = i % 3 === 0;
      const isShard = i % 3 === 1;
      const life = randRange(0.24, 0.54);

      this.pushParticle({
        x: x + randRange(-4, 4),
        y: y + randRange(-4, 4),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: isShard ? randRange(3.5, 6.8) : randRange(2.4, 5.2),
        color: isInk ? PALETTE.ink : isShard ? '#232836' : glowColor,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: isShard ? 4.5 : 6.2,
        rotation: Math.random() * Math.PI * 2,
        spin: randRange(-12, 12),
        shape: isShard ? 'shard' : isInk ? 'circle' : 'spark',
      });
    }

    this.spawnShockwave(x, y, radius * 2.5, glowColor, radius > 19 ? 4 : 2.5, 0.24);
    this.spawnFloorDecal(x, y, radius * 1.15, glowColor);
  }

  public spawnExplosion(x: number, y: number, radius: number, color: string): void {
    this.spawnShockwave(x, y, radius, color, 5.5, 0.34);
    this.spawnShockwave(x, y, radius * 0.65, '#fff4cc', 3, 0.22);
    for (let i = 0; i < 22; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = randRange(90, radius * 3.4);
      const life = randRange(0.22, 0.48);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: randRange(3, 6.5),
        color: i % 3 === 0 ? '#fff3c4' : color,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 5,
        rotation: angle,
        spin: randRange(-8, 8),
        shape: i % 2 === 0 ? 'spark' : 'shard',
      });
    }
  }

  public spawnDashBurst(x: number, y: number, dirX: number, dirY: number, fiery: boolean): void {
    const backAngle = Math.atan2(-dirY, -dirX);
    this.spawnShockwave(x, y, 36, fiery ? PALETTE.fireOuter : PALETTE.playerCore, 2.8, 0.22);
    for (let i = 0; i < 10; i++) {
      const a = backAngle + randRange(-0.85, 0.85);
      const sp = randRange(80, 220);
      const life = randRange(0.18, 0.34);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(2.5, 5),
        color: fiery ? (i % 2 === 0 ? PALETTE.fireCore : PALETTE.fireOuter) : PALETTE.playerGlow,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 6,
        rotation: a,
        spin: 0,
        shape: 'spark',
      });
    }
  }

  public spawnEmberPuff(x: number, y: number): void {
    const life = randRange(0.28, 0.55);
    this.pushParticle({
      x: x + randRange(-14, 14),
      y: y + randRange(-14, 14),
      vx: randRange(-18, 18),
      vy: randRange(-55, -20),
      size: randRange(2, 4.2),
      color: Math.random() > 0.45 ? PALETTE.fireCore : PALETTE.fireOuter,
      alpha: 1,
      lifetime: life,
      maxLifetime: life,
      drag: 2.5,
      rotation: 0,
      spin: 0,
      shape: 'circle',
    });
  }

  public spawnBurrowDust(x: number, y: number, glowColor: string): void {
    this.spawnShockwave(x, y, 28, glowColor, 2, 0.32);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(25, 80);
      const life = randRange(0.24, 0.42);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(2.2, 4.5),
        color: i < 2 ? glowColor : '#2c3240',
        alpha: 0.9,
        lifetime: life,
        maxLifetime: life,
        drag: 4,
        rotation: 0,
        spin: 0,
        shape: 'circle',
      });
    }
  }

  public spawnShockwave(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    lineWidth = 3,
    duration = 0.28
  ): void {
    this.shockwaves.push({
      x,
      y,
      radius: 4,
      maxRadius,
      color,
      lineWidth,
      lifetime: duration,
      maxLifetime: duration,
    });
  }

  public spawnAfterimage(
    x: number,
    y: number,
    radius: number,
    angle: number,
    color: string,
    kind: 'player' | 'charger',
    duration = 0.22
  ): void {
    this.afterimages.push({
      x,
      y,
      radius,
      angle,
      color,
      lifetime: duration,
      maxLifetime: duration,
      kind,
    });
  }

  public spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color = '#fff4d4',
    scale = 1
  ): void {
    if (this.floatingTexts.length >= GAME_FEEL_CONFIG.maxDamageNumbers) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      x: x + randRange(-8, 8),
      y: y + randRange(-10, -4),
      vx: randRange(-18, 18),
      vy: randRange(-74, -52),
      text,
      color,
      scale,
      lifetime: 0.62,
      maxLifetime: 0.62,
    });
  }

  private spawnFloorDecal(x: number, y: number, radius: number, glowColor: string): void {
    if (this.decals.length >= GAME_FEEL_CONFIG.maxDecals) {
      this.decals.shift();
    }
    const blobs: { ox: number; oy: number; r: number }[] = [];
    const blobCount = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < blobCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = randRange(0.25, 0.9) * radius;
      blobs.push({
        ox: Math.cos(a) * d,
        oy: Math.sin(a) * d,
        r: randRange(0.22, 0.5) * radius,
      });
    }
    this.decals.push({
      x,
      y,
      radius,
      rotation: Math.random() * Math.PI * 2,
      inkColor: '#07080c',
      glowColor,
      lifetime: 18,
      maxLifetime: 18,
      blobs,
    });
  }

  private pushParticle(p: Particle): void {
    if (this.particles.length >= GAME_FEEL_CONFIG.maxParticles) {
      this.particles.shift();
    }
    this.particles.push(p);
  }
}
