import { ArenaBounds, randRange } from '../core/types';
import { GAME_FEEL_CONFIG, PALETTE } from '../data/config';

export type ParticleShape = 'droplet' | 'dust' | 'spark' | 'ring_pop';
export type ParticleLayer = 'ground' | 'top';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  outlined: boolean;
  alpha: number;
  lifetime: number;
  maxLifetime: number;
  drag: number;
  shape: ParticleShape;
  layer: ParticleLayer;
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
  layer: ParticleLayer;
}

export interface SlashArc {
  x: number;
  y: number;
  angle: number;
  arcSpan: number;
  outerRadius: number;
  innerRadius: number;
  color: string;
  lifetime: number;
  maxLifetime: number;
  dir: 1 | -1;
  style: 'sweep' | 'slash';
}

export interface ThrustLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  lifetime: number;
  maxLifetime: number;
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
  color: string;
  lifetime: number;
  maxLifetime: number;
  blobs: { ox: number; oy: number; r: number }[];
}

export interface BurrowTrailMark {
  x: number;
  y: number;
  angle: number;
  size: number;
  lifetime: number;
  maxLifetime: number;
  seed: number;
}

export class ParticleSystem {
  public readonly particles: Particle[] = [];
  public readonly shockwaves: Shockwave[] = [];
  public readonly slashArcs: SlashArc[] = [];
  public readonly thrustLines: ThrustLine[] = [];
  public readonly floatingTexts: FloatingText[] = [];
  public readonly decals: FloorDecal[] = [];
  public readonly burrowMarks: BurrowTrailMark[] = [];

  public clear(): void {
    this.particles.length = 0;
    this.shockwaves.length = 0;
    this.slashArcs.length = 0;
    this.thrustLines.length = 0;
    this.floatingTexts.length = 0;
    this.decals.length = 0;
    this.burrowMarks.length = 0;
  }

  public update(dt: number): void {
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
      p.alpha = p.lifetime / p.maxLifetime;
    }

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

    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      const sl = this.slashArcs[i];
      sl.lifetime -= dt;
      if (sl.lifetime <= 0) {
        this.slashArcs.splice(i, 1);
      }
    }

    for (let i = this.thrustLines.length - 1; i >= 0; i--) {
      const tl = this.thrustLines[i];
      tl.lifetime -= dt;
      if (tl.lifetime <= 0) {
        this.thrustLines.splice(i, 1);
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.lifetime -= dt;
      if (ft.lifetime <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-4.2 * dt);
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.lifetime -= dt;
      if (d.lifetime <= 0) {
        this.decals.splice(i, 1);
      }
    }

    for (let i = this.burrowMarks.length - 1; i >= 0; i--) {
      const m = this.burrowMarks[i];
      m.lifetime -= dt;
      if (m.lifetime <= 0) {
        this.burrowMarks.splice(i, 1);
      }
    }
  }

  /**
   * Cute small cartoon dust puffs kicked up by the Grumpy Cave Shroom's wobbling feet.
   * Strictly rendered on the 'ground' layer UNDERNEATH player and enemies!
   */
  public spawnFootstepDust(
    x: number,
    y: number,
    moveVx: number,
    moveVy: number,
    footOffsetY = 14
  ): void {
    const count = 2;
    for (let i = 0; i < count; i++) {
      const life = randRange(0.24, 0.36);
      this.pushParticle({
        x: x + randRange(-7, 7),
        y: y + footOffsetY + randRange(-2, 3),
        vx: -moveVx * 0.14 + randRange(-20, 20),
        vy: -moveVy * 0.14 + randRange(-14, 6),
        size: randRange(3.2, 5.2),
        color: '#d9cfc5',
        outlined: false,
        alpha: 0.72,
        lifetime: life,
        maxLifetime: life,
        drag: 5.8,
        shape: 'dust',
        layer: 'ground',
      });
    }
  }

  /**
   * Crisp melee-only tapered crescent slash inside short melee range (zero projectiles!).
   */
  public spawnSlashArc(
    x: number,
    y: number,
    angle: number,
    outerRadius: number,
    arcSpan: number,
    color: string,
    dir: 1 | -1,
    style: 'sweep' | 'slash' = 'sweep'
  ): void {
    const duration = style === 'slash' ? 0.11 : 0.145;
    this.slashArcs.push({
      x,
      y,
      angle,
      arcSpan,
      outerRadius,
      innerRadius: Math.max(22, outerRadius * 0.56),
      color,
      lifetime: duration,
      maxLifetime: duration,
      dir,
      style,
    });
  }

  /**
   * Brief cartoon thrust streak along a spear jab.
   */
  public spawnThrustStreak(x1: number, y1: number, x2: number, y2: number, color = '#ffffff'): void {
    this.thrustLines.push({
      x1,
      y1,
      x2,
      y2,
      color,
      lifetime: 0.1,
      maxLifetime: 0.1,
    });
  }

  /**
   * Small crisp liquid / ink splash droplets on enemy impact (top layer).
   */
  public spawnHitDroplets(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    bodyColor: string,
    ichorColor: string
  ): void {
    const baseAngle = Math.atan2(dirY, dirX);
    for (let i = 0; i < 6; i++) {
      const a = baseAngle + randRange(-0.95, 0.95);
      const sp = randRange(90, 230);
      const life = randRange(0.16, 0.3);
      this.pushParticle({
        x: x + randRange(-3, 3),
        y: y + randRange(-3, 3),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(2.8, 5.0),
        color: i % 3 === 0 ? PALETTE.outline : i % 2 === 0 ? bodyColor : ichorColor,
        outlined: i % 3 !== 0,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 7.2,
        shape: 'droplet',
        layer: 'top',
      });
    }
  }

  /**
   * Crisp cartoon burst on enemy death (small droplets + ring pop + faint short-lived splat).
   */
  public spawnEnemyDeathBurst(
    x: number,
    y: number,
    bodyColor: string,
    ichorColor: string,
    radius: number,
    hitDirX = 0,
    hitDirY = 0
  ): void {
    const hasDir = Math.hypot(hitDirX, hitDirY) > 0.05;
    const baseAngle = hasDir ? Math.atan2(hitDirY, hitDirX) : 0;
    const count = radius > 20 ? 15 : 10;

    for (let i = 0; i < count; i++) {
      const a =
        hasDir && i < count * 0.6
          ? baseAngle + randRange(-0.9, 0.9)
          : Math.random() * Math.PI * 2;
      const sp = randRange(80, radius > 20 ? 270 : 210);
      const life = randRange(0.22, 0.42);
      this.pushParticle({
        x: x + randRange(-4, 4),
        y: y + randRange(-4, 4),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(3.2, radius > 20 ? 6.8 : 5.4),
        color: i % 4 === 0 ? PALETTE.outline : i % 2 === 0 ? bodyColor : ichorColor,
        outlined: i % 4 !== 0,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 6.2,
        shape: 'droplet',
        layer: 'top',
      });
    }

    this.spawnShockwave(x, y, radius * 1.9, PALETTE.warmBone, 3.2, 0.18, 'top');
    this.spawnFloorDecal(x, y, radius * 0.85, ichorColor);
  }

  public spawnSpawnPop(x: number, y: number, color: string, radius: number): void {
    this.spawnShockwave(x, y, radius * 1.7, color, 3, 0.22, 'ground');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + randRange(-0.2, 0.2);
      const sp = randRange(50, 120);
      const life = randRange(0.18, 0.32);
      this.pushParticle({
        x,
        y: y + 6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(3, 4.8),
        color: '#c9bfb3',
        outlined: false,
        alpha: 0.82,
        lifetime: life,
        maxLifetime: life,
        drag: 6,
        shape: 'dust',
        layer: 'ground',
      });
    }
  }

  public spawnExplosion(x: number, y: number, radius: number, color: string, coreColor = '#fff0a8'): void {
    this.spawnShockwave(x, y, radius, color, 4.5, 0.24, 'top');
    this.spawnShockwave(x, y, radius * 0.62, coreColor, 3, 0.16, 'top');
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(70, radius * 2.6);
      const life = randRange(0.18, 0.34);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(3.5, 6.2),
        color: i % 2 === 0 ? color : coreColor,
        outlined: true,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 5.8,
        shape: 'droplet',
        layer: 'top',
      });
    }
  }

  public spawnDashBurst(x: number, y: number, dirX: number, dirY: number): void {
    const backAngle = Math.atan2(-dirY, -dirX);
    this.spawnShockwave(x, y + 8, 32, PALETTE.warmBone, 3, 0.18, 'ground');
    for (let i = 0; i < 8; i++) {
      const a = backAngle + randRange(-0.85, 0.85);
      const sp = randRange(65, 175);
      const life = randRange(0.2, 0.34);
      this.pushParticle({
        x,
        y: y + 12,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(4.2, 7.0),
        color: '#dfd6cc',
        outlined: false,
        alpha: 0.82,
        lifetime: life,
        maxLifetime: life,
        drag: 5.5,
        shape: 'dust',
        layer: 'ground',
      });
    }
  }

  public spawnDustPuff(x: number, y: number, dirX: number, dirY: number, heavy = false): void {
    const baseAngle = Math.atan2(dirY, dirX);
    const count = heavy ? 8 : 3;
    for (let i = 0; i < count; i++) {
      const a = baseAngle + randRange(-1.1, 1.1);
      const sp = heavy ? randRange(45, 140) : randRange(25, 80);
      const life = heavy ? randRange(0.25, 0.42) : randRange(0.18, 0.3);
      this.pushParticle({
        x: x + randRange(-5, 5),
        y: y + 12 + randRange(-3, 3),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: heavy ? randRange(4.5, 7.2) : randRange(3, 5),
        color: '#d4cabf',
        outlined: false,
        alpha: 0.75,
        lifetime: life,
        maxLifetime: life,
        drag: 5.2,
        shape: 'dust',
        layer: 'ground',
      });
    }
  }

  public spawnAcidSplash(x: number, y: number): void {
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(45, 125);
      const life = randRange(0.18, 0.32);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(3.2, 5.2),
        color: i % 2 === 0 ? PALETTE.venom : PALETTE.venomBright,
        outlined: true,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 6.5,
        shape: 'droplet',
        layer: 'top',
      });
    }
  }

  public spawnMuzzleFlash(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    style: 'ember' | 'spine' | 'venom'
  ): void {
    const baseAngle = Math.atan2(dirY, dirX);
    const coreColor =
      style === 'ember'
        ? PALETTE.emberBright
        : style === 'venom'
          ? PALETTE.venomBright
          : PALETTE.warmBone;
    const accentColor =
      style === 'ember' ? PALETTE.ember : style === 'venom' ? PALETTE.venom : '#ffffff';
    const count = style === 'ember' ? 5 : 3;

    // Brief central muzzle pop right at barrel tip
    this.pushParticle({
      x,
      y,
      vx: dirX * 24,
      vy: dirY * 24,
      size: style === 'ember' ? 6.2 : style === 'venom' ? 5.2 : 4.4,
      color: coreColor,
      outlined: true,
      alpha: 1,
      lifetime: 0.085,
      maxLifetime: 0.085,
      drag: 9,
      shape: 'droplet',
      layer: 'top',
    });

    for (let i = 0; i < count; i++) {
      const a = baseAngle + randRange(-0.55, 0.55);
      const sp = randRange(75, style === 'ember' ? 165 : 130);
      const life = randRange(0.09, 0.16);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(2.4, style === 'ember' ? 4.4 : 3.5),
        color: i % 2 === 0 ? coreColor : accentColor,
        outlined: true,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 8.5,
        shape: 'droplet',
        layer: 'top',
      });
    }
  }

  public spawnLevelUpSparks(x: number, y: number): void {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + randRange(-0.15, 0.15);
      const sp = randRange(80, 175);
      const life = randRange(0.26, 0.44);
      this.pushParticle({
        x: x + Math.cos(a) * 10,
        y: y + Math.sin(a) * 10,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 28,
        size: randRange(3.4, 5.6),
        color: i % 2 === 0 ? PALETTE.amberBright : PALETTE.amberGold,
        outlined: true,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 5.5,
        shape: 'droplet',
        layer: 'top',
      });
    }
  }

  public spawnLevelUpCallout(x: number, y: number, label: string): void {
    this.spawnLevelUpSparks(x, y);
    this.spawnShockwave(x, y, 76, PALETTE.amberBright, 4.2, 0.34, 'ground');
    if (this.floatingTexts.length >= GAME_FEEL_CONFIG.maxDamageNumbers) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      x,
      y: y - 34,
      vx: 0,
      vy: -38,
      text: label,
      color: PALETTE.amberBright,
      scale: 1.15,
      lifetime: 1.25,
      maxLifetime: 1.25,
    });
  }

  public spawnBurrowTrail(x: number, y: number, dirX: number, dirY: number): void {
    if (this.burrowMarks.length >= 64) {
      this.burrowMarks.shift();
    }
    this.burrowMarks.push({
      x: x + randRange(-4, 4),
      y: y + randRange(-4, 4),
      angle: Math.atan2(dirY, dirX),
      size: randRange(13, 18),
      lifetime: 1.9,
      maxLifetime: 1.9,
      seed: Math.random() * Math.PI * 2,
    });

    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(35, 95);
      const life = randRange(0.2, 0.36);
      this.pushParticle({
        x: x + randRange(-6, 6),
        y: y + randRange(-4, 4),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 18,
        size: randRange(3.2, 5.4),
        color: i % 2 === 0 ? PALETTE.dirtMid : PALETTE.dirtLight,
        outlined: true,
        alpha: 0.95,
        lifetime: life,
        maxLifetime: life,
        drag: 6.2,
        shape: 'droplet',
        layer: 'ground',
      });
    }
  }

  public spawnBurrowErupt(x: number, y: number): void {
    this.spawnShockwave(x, y, 52, PALETTE.dirtLight, 3.6, 0.24, 'ground');
    this.spawnFloorDecal(x, y, 22, PALETTE.dirtDark);
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(75, 220);
      const life = randRange(0.24, 0.42);
      this.pushParticle({
        x: x + randRange(-5, 5),
        y: y + randRange(-5, 5),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 35,
        size: randRange(3.6, 6.4),
        color: i % 3 === 0 ? PALETTE.rockHighlight : i % 2 === 0 ? PALETTE.dirtMid : PALETTE.dirtLight,
        outlined: true,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 5.4,
        shape: 'droplet',
        layer: 'top',
      });
    }
  }

  public spawnRockShatter(x: number, y: number, radius: number): void {
    this.spawnShockwave(x, y, radius * 1.15, PALETTE.warmBone, 4.2, 0.24, 'ground');
    this.spawnFloorDecal(x, y, radius * 0.72, PALETTE.crackDark);
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(65, radius * 3.8);
      const life = randRange(0.22, 0.42);
      this.pushParticle({
        x: x + randRange(-8, 8),
        y: y + randRange(-8, 8),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 24,
        size: randRange(3.6, 6.8),
        color: i % 3 === 0 ? PALETTE.rockHighlight : i % 2 === 0 ? PALETTE.rockBase : '#d4cabf',
        outlined: i % 3 !== 2,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 5.2,
        shape: i % 3 === 2 ? 'dust' : 'droplet',
        layer: 'top',
      });
    }
  }

  public spawnScorchDecal(x: number, y: number, radius: number): void {
    this.spawnFloorDecal(x, y, radius, '#1d161b');
  }

  public spawnEmberPop(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(50, 140);
      const life = randRange(0.14, 0.26);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(2.8, 4.8),
        color: i % 2 === 0 ? PALETTE.emberBright : PALETTE.ember,
        outlined: true,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 7.2,
        shape: 'droplet',
        layer: 'top',
      });
    }
  }

  public spawnLaserSparks(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(80, 195);
      const life = randRange(0.14, 0.26);
      this.pushParticle({
        x: x + randRange(-7, 7),
        y: y + randRange(-5, 5),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 42,
        size: randRange(2.5, 4.4),
        color: i === 0 ? PALETTE.laserCore : PALETTE.laserScorch,
        outlined: true,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 6.5,
        shape: 'droplet',
        layer: 'top',
      });
    }
  }

  public spawnWallShrinkDust(bounds: ArenaBounds): void {
    // Emit falling cave-in dust puffs & pebbles along all 4 closing arena walls
    for (let i = 0; i < 4; i++) {
      const side = i % 4;
      let px = bounds.left;
      let py = bounds.top;
      let vx = 0;
      let vy = 0;
      if (side === 0) {
        px = randRange(bounds.left + 20, bounds.right - 20);
        py = bounds.top + randRange(0, 12);
        vy = randRange(40, 110);
      } else if (side === 1) {
        px = randRange(bounds.left + 20, bounds.right - 20);
        py = bounds.bottom - randRange(0, 12);
        vy = -randRange(40, 110);
      } else if (side === 2) {
        px = bounds.left + randRange(0, 12);
        py = randRange(bounds.top + 20, bounds.bottom - 20);
        vx = randRange(40, 110);
      } else {
        px = bounds.right - randRange(0, 12);
        py = randRange(bounds.top + 20, bounds.bottom - 20);
        vx = -randRange(40, 110);
      }

      const isPebble = Math.random() < 0.45;
      const life = randRange(0.28, 0.5);
      this.pushParticle({
        x: px,
        y: py,
        vx: vx + randRange(-25, 25),
        vy: vy + randRange(-25, 25),
        size: isPebble ? randRange(3.2, 5.4) : randRange(5.0, 8.5),
        color: isPebble ? PALETTE.rockHighlight : '#b8aea5',
        outlined: isPebble,
        alpha: isPebble ? 1 : 0.78,
        lifetime: life,
        maxLifetime: life,
        drag: 5.0,
        shape: isPebble ? 'droplet' : 'dust',
        layer: isPebble ? 'top' : 'ground',
      });
    }
  }

  public spawnShockwave(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    lineWidth = 3,
    duration = 0.22,
    layer: ParticleLayer = 'top'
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
      layer,
    });
  }

  public spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string = PALETTE.white,
    scale = 1
  ): void {
    if (this.floatingTexts.length >= GAME_FEEL_CONFIG.maxDamageNumbers) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      x: x + randRange(-10, 10),
      y: y + randRange(-10, -2),
      vx: randRange(-14, 14),
      vy: randRange(-68, -48),
      text,
      color,
      scale,
      lifetime: 0.54,
      maxLifetime: 0.54,
    });
  }

  private spawnFloorDecal(x: number, y: number, radius: number, color: string): void {
    if (this.decals.length >= GAME_FEEL_CONFIG.maxDecals) {
      this.decals.shift();
    }
    const blobs: { ox: number; oy: number; r: number }[] = [];
    const blobCount = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < blobCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = randRange(0.35, 0.9) * radius;
      blobs.push({
        ox: Math.cos(a) * d,
        oy: Math.sin(a) * d * 0.7,
        r: randRange(0.2, 0.36) * radius,
      });
    }
    this.decals.push({
      x,
      y,
      radius,
      color,
      lifetime: 3.2,
      maxLifetime: 3.2,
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
