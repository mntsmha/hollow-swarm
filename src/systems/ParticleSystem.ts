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
}

export interface BurrowFissureSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  midX: number;
  midY: number;
  lifetime: number;
  maxLifetime: number;
}

const MAX_PARTICLES = GAME_FEEL_CONFIG.maxParticles; // Strict 100-particle pool cap

function createEmptyParticle(): Particle {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 3,
    color: '#ffffff',
    outlined: false,
    alpha: 0,
    lifetime: 0,
    maxLifetime: 1,
    drag: 5,
    shape: 'droplet',
    layer: 'top',
  };
}

/**
 * High-performance Object-Pooled Particle & VFX System (v0.8):
 * - Strict 100-particle fixed Object Pool with swap-with-last removal (ZERO GC churn!).
 * - Thin earthy burrow fissure segments fading within 1.0s (no repeated brown circles).
 * - Fast-fading floor decals (1.1s) and crisp fast-disappearing damage numbers (0.38s).
 * - Zero center-screen level-up text callouts.
 */
export class ParticleSystem {
  public readonly particles: Particle[];
  public activeParticleCount = 0;
  private poolCursor = 0;

  public readonly shockwaves: Shockwave[] = [];
  public readonly slashArcs: SlashArc[] = [];
  public readonly thrustLines: ThrustLine[] = [];
  public readonly floatingTexts: FloatingText[] = [];
  public readonly decals: FloorDecal[] = [];
  public readonly burrowFissures: BurrowFissureSegment[] = [];
  public damageNumbersEnabled = true;

  constructor() {
    this.particles = new Array<Particle>(MAX_PARTICLES);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles[i] = createEmptyParticle();
    }
  }

  public clear(): void {
    this.activeParticleCount = 0;
    this.poolCursor = 0;
    this.shockwaves.length = 0;
    this.slashArcs.length = 0;
    this.thrustLines.length = 0;
    this.floatingTexts.length = 0;
    this.decals.length = 0;
    this.burrowFissures.length = 0;
  }

  public update(dt: number): void {
    // O(1) swap-with-last update on pre-allocated particle pool (0 allocations!)
    let i = this.activeParticleCount - 1;
    while (i >= 0) {
      const p = this.particles[i];
      p.lifetime -= dt;
      if (p.lifetime <= 0) {
        const lastIdx = this.activeParticleCount - 1;
        if (i !== lastIdx) {
          const tmp = this.particles[i];
          this.particles[i] = this.particles[lastIdx];
          this.particles[lastIdx] = tmp;
        }
        this.activeParticleCount = lastIdx;
        i--;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.alpha = p.lifetime / p.maxLifetime;
      i--;
    }

    for (let j = this.shockwaves.length - 1; j >= 0; j--) {
      const s = this.shockwaves[j];
      s.lifetime -= dt;
      if (s.lifetime <= 0) {
        this.shockwaves.splice(j, 1);
        continue;
      }
      const progress = 1 - s.lifetime / s.maxLifetime;
      const eased = 1 - Math.pow(1 - progress, 3);
      s.radius = s.maxRadius * eased;
    }

    for (let j = this.slashArcs.length - 1; j >= 0; j--) {
      const sl = this.slashArcs[j];
      sl.lifetime -= dt;
      if (sl.lifetime <= 0) {
        this.slashArcs.splice(j, 1);
      }
    }

    for (let j = this.thrustLines.length - 1; j >= 0; j--) {
      const tl = this.thrustLines[j];
      tl.lifetime -= dt;
      if (tl.lifetime <= 0) {
        this.thrustLines.splice(j, 1);
      }
    }

    for (let j = this.floatingTexts.length - 1; j >= 0; j--) {
      const ft = this.floatingTexts[j];
      ft.lifetime -= dt;
      if (ft.lifetime <= 0) {
        this.floatingTexts.splice(j, 1);
        continue;
      }
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-5.0 * dt);
    }

    for (let j = this.decals.length - 1; j >= 0; j--) {
      const d = this.decals[j];
      d.lifetime -= dt;
      if (d.lifetime <= 0) {
        this.decals.splice(j, 1);
      }
    }

    for (let j = this.burrowFissures.length - 1; j >= 0; j--) {
      const f = this.burrowFissures[j];
      f.lifetime -= dt;
      if (f.lifetime <= 0) {
        this.burrowFissures.splice(j, 1);
      }
    }
  }

  public spawnFootstepDust(
    x: number,
    y: number,
    moveVx: number,
    moveVy: number,
    footOffsetY = 14
  ): void {
    const life = randRange(0.2, 0.3);
    this.emitParticle(
      x + randRange(-6, 6),
      y + footOffsetY + randRange(-2, 2),
      -moveVx * 0.14 + randRange(-18, 18),
      -moveVy * 0.14 + randRange(-12, 5),
      randRange(3.0, 4.6),
      '#d9cfc5',
      false,
      0.66,
      life,
      6.0,
      'dust',
      'ground'
    );
  }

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
    if (this.slashArcs.length >= 16) {
      this.slashArcs.shift();
    }
    const duration = style === 'slash' ? 0.105 : 0.14;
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

  public spawnThrustStreak(x1: number, y1: number, x2: number, y2: number, color = '#ffffff'): void {
    if (this.thrustLines.length >= 16) {
      this.thrustLines.shift();
    }
    this.thrustLines.push({
      x1,
      y1,
      x2,
      y2,
      color,
      lifetime: 0.095,
      maxLifetime: 0.095,
    });
  }

  public spawnHitDroplets(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    bodyColor: string,
    ichorColor: string
  ): void {
    const baseAngle = Math.atan2(dirY, dirX);
    for (let i = 0; i < 4; i++) {
      const a = baseAngle + randRange(-0.9, 0.9);
      const sp = randRange(95, 220);
      const life = randRange(0.14, 0.25);
      this.emitParticle(
        x + randRange(-3, 3),
        y + randRange(-3, 3),
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        randRange(2.8, 4.6),
        i === 0 ? PALETTE.outline : i % 2 === 0 ? bodyColor : ichorColor,
        i !== 0,
        1,
        life,
        7.4,
        'droplet',
        'top'
      );
    }
  }

  public spawnEnemyDeathBurst(
    x: number,
    y: number,
    bodyColor: string,
    ichorColor: string,
    radius: number,
    hitDirX = 0,
    hitDirY = 0
  ): void {
    const hasDir = hitDirX * hitDirX + hitDirY * hitDirY > 0.0025;
    const baseAngle = hasDir ? Math.atan2(hitDirY, hitDirX) : 0;
    const count = radius > 20 ? 9 : 6;

    for (let i = 0; i < count; i++) {
      const a =
        hasDir && i < count * 0.6
          ? baseAngle + randRange(-0.9, 0.9)
          : Math.random() * Math.PI * 2;
      const sp = randRange(80, radius > 20 ? 250 : 195);
      const life = randRange(0.2, 0.35);
      this.emitParticle(
        x + randRange(-4, 4),
        y + randRange(-4, 4),
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        randRange(3.2, radius > 20 ? 6.2 : 5.0),
        i % 3 === 0 ? PALETTE.outline : i % 2 === 0 ? bodyColor : ichorColor,
        i % 3 !== 0,
        1,
        life,
        6.4,
        'droplet',
        'top'
      );
    }

    this.spawnShockwave(x, y, radius * 1.85, PALETTE.warmBone, 3.0, 0.17, 'top');
    this.spawnFloorDecal(x, y, radius * 0.65, ichorColor);
  }

  public spawnSpawnPop(x: number, y: number, color: string, radius: number): void {
    this.spawnShockwave(x, y, radius * 1.65, color, 2.8, 0.2, 'ground');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + randRange(-0.25, 0.25);
      const sp = randRange(50, 115);
      const life = randRange(0.16, 0.28);
      this.emitParticle(
        x,
        y + 5,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        randRange(3.0, 4.4),
        '#c9bfb3',
        false,
        0.78,
        life,
        6,
        'dust',
        'ground'
      );
    }
  }

  public spawnExplosion(
    x: number,
    y: number,
    radius: number,
    color: string,
    coreColor = '#fff0a8'
  ): void {
    this.spawnShockwave(x, y, radius, color, 4.4, 0.24, 'top');
    this.spawnShockwave(x, y, radius * 0.6, coreColor, 2.8, 0.16, 'top');
    const count = radius > 180 ? 14 : 8;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(80, Math.min(420, radius * 2.4));
      const life = randRange(0.18, 0.34);
      this.emitParticle(
        x,
        y,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        randRange(3.4, 6.0),
        i % 2 === 0 ? color : coreColor,
        true,
        1,
        life,
        5.8,
        'droplet',
        'top'
      );
    }
  }

  public spawnDashBurst(x: number, y: number, dirX: number, dirY: number): void {
    const backAngle = Math.atan2(-dirY, -dirX);
    this.spawnShockwave(x, y + 8, 30, PALETTE.warmBone, 2.8, 0.16, 'ground');
    for (let i = 0; i < 5; i++) {
      const a = backAngle + randRange(-0.85, 0.85);
      const sp = randRange(65, 165);
      const life = randRange(0.18, 0.3);
      this.emitParticle(
        x,
        y + 12,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        randRange(4.0, 6.2),
        '#dfd6cc',
        false,
        0.78,
        life,
        5.8,
        'dust',
        'ground'
      );
    }
  }

  public spawnDustPuff(x: number, y: number, dirX: number, dirY: number, heavy = false): void {
    const baseAngle = Math.atan2(dirY, dirX);
    const count = heavy ? 5 : 2;
    for (let i = 0; i < count; i++) {
      const a = baseAngle + randRange(-1.1, 1.1);
      const sp = heavy ? randRange(45, 130) : randRange(25, 75);
      const life = heavy ? randRange(0.22, 0.36) : randRange(0.16, 0.26);
      this.emitParticle(
        x + randRange(-4, 4),
        y + 10 + randRange(-3, 3),
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        heavy ? randRange(4.2, 6.5) : randRange(2.8, 4.6),
        '#d4cabf',
        false,
        0.72,
        life,
        5.4,
        'dust',
        'ground'
      );
    }
  }

  public spawnAcidSplash(x: number, y: number): void {
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(45, 115);
      const life = randRange(0.16, 0.28);
      this.emitParticle(
        x,
        y,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        randRange(3.0, 4.8),
        i % 2 === 0 ? PALETTE.venom : PALETTE.venomBright,
        true,
        1,
        life,
        6.8,
        'droplet',
        'top'
      );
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
    const count = style === 'ember' ? 3 : 2;

    this.emitParticle(
      x,
      y,
      dirX * 22,
      dirY * 22,
      style === 'ember' ? 5.6 : style === 'venom' ? 4.8 : 4.0,
      coreColor,
      true,
      1,
      0.08,
      9,
      'droplet',
      'top'
    );

    for (let i = 0; i < count; i++) {
      const a = baseAngle + randRange(-0.5, 0.5);
      const sp = randRange(75, style === 'ember' ? 155 : 125);
      const life = randRange(0.08, 0.14);
      this.emitParticle(
        x,
        y,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        randRange(2.2, style === 'ember' ? 4.0 : 3.2),
        i % 2 === 0 ? coreColor : accentColor,
        true,
        1,
        life,
        8.5,
        'droplet',
        'top'
      );
    }
  }

  /**
   * Subtle golden halo pulse + light sparks around the Shroom on Level-Up (ZERO floating text!).
   */
  public spawnLevelUpFlash(x: number, y: number): void {
    this.spawnShockwave(x, y, 56, PALETTE.amberBright, 3.6, 0.28, 'ground');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + randRange(-0.15, 0.15);
      const sp = randRange(70, 145);
      const life = randRange(0.22, 0.36);
      this.emitParticle(
        x + Math.cos(a) * 10,
        y + Math.sin(a) * 10,
        Math.cos(a) * sp,
        Math.sin(a) * sp - 22,
        randRange(3.0, 4.8),
        i % 2 === 0 ? PALETTE.amberBright : PALETTE.amberGold,
        true,
        1,
        life,
        5.8,
        'droplet',
        'top'
      );
    }
  }

  public spawnPowerUpPickupBurst(x: number, y: number, color: string): void {
    this.spawnShockwave(x, y, 64, color, 4.0, 0.28, 'top');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + randRange(-0.12, 0.12);
      const sp = randRange(75, 165);
      const life = randRange(0.22, 0.36);
      this.emitParticle(
        x,
        y,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        randRange(3.2, 5.2),
        i % 2 === 0 ? color : PALETTE.white,
        true,
        1,
        life,
        5.8,
        'droplet',
        'top'
      );
    }
  }

  public spawnShieldDeflect(x: number, y: number): void {
    this.spawnShockwave(x, y, 78, PALETTE.shieldBlue, 4.2, 0.22, 'top');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + randRange(-0.2, 0.2);
      const sp = randRange(110, 210);
      const life = randRange(0.16, 0.26);
      this.emitParticle(
        x + Math.cos(a) * 18,
        y + Math.sin(a) * 18,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        randRange(3.0, 4.6),
        i % 2 === 0 ? PALETTE.shieldBlue : PALETTE.white,
        true,
        1,
        life,
        6.5,
        'spark',
        'top'
      );
    }
  }

  /**
   * Upgraded Tunnel Burrower VFX (v0.8):
   * Thin earthy ground fissure segment that fades over 1.0s + 2–3 hopping pebbles!
   */
  public spawnBurrowFissure(x1: number, y1: number, x2: number, y2: number): void {
    if (this.burrowFissures.length >= 42) {
      this.burrowFissures.shift();
    }
    const mx = (x1 + x2) * 0.5 + randRange(-4.5, 4.5);
    const my = (y1 + y2) * 0.5 + randRange(-4.5, 4.5);
    this.burrowFissures.push({
      x1,
      y1,
      x2,
      y2,
      midX: mx,
      midY: my,
      lifetime: 1.0,
      maxLifetime: 1.0,
    });

    // 2-3 tiny pebbles popping out of the shaking underground dirt mound!
    const count = Math.random() < 0.5 ? 2 : 3;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(36, 90);
      const life = randRange(0.18, 0.3);
      this.emitParticle(
        x2 + randRange(-6, 6),
        y2 + randRange(-4, 4),
        Math.cos(a) * sp,
        Math.sin(a) * sp - 28,
        randRange(2.4, 3.8),
        i === 0 ? PALETTE.rockHighlight : PALETTE.dirtLight,
        true,
        1,
        life,
        6.2,
        'droplet',
        'ground'
      );
    }
  }

  public spawnBurrowErupt(x: number, y: number): void {
    this.spawnShockwave(x, y, 48, PALETTE.dirtLight, 3.4, 0.22, 'ground');
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(75, 200);
      const life = randRange(0.22, 0.36);
      this.emitParticle(
        x + randRange(-4, 4),
        y + randRange(-4, 4),
        Math.cos(a) * sp,
        Math.sin(a) * sp - 32,
        randRange(3.2, 5.4),
        i % 2 === 0 ? PALETTE.dirtMid : PALETTE.dirtLight,
        true,
        1,
        life,
        5.6,
        'droplet',
        'top'
      );
    }
  }

  public spawnRockShatter(x: number, y: number, radius: number): void {
    this.spawnShockwave(x, y, radius * 1.12, PALETTE.warmBone, 4.0, 0.22, 'ground');
    this.spawnFloorDecal(x, y, radius * 0.56, PALETTE.crackDark);
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(65, radius * 3.4);
      const life = randRange(0.2, 0.36);
      this.emitParticle(
        x + randRange(-6, 6),
        y + randRange(-6, 6),
        Math.cos(a) * sp,
        Math.sin(a) * sp - 22,
        randRange(3.2, 5.8),
        i % 3 === 0 ? PALETTE.rockHighlight : i % 2 === 0 ? PALETTE.rockBase : '#d4cabf',
        i % 3 !== 2,
        1,
        life,
        5.4,
        i % 3 === 2 ? 'dust' : 'droplet',
        'top'
      );
    }
  }

  public spawnScorchDecal(x: number, y: number, radius: number): void {
    this.spawnFloorDecal(x, y, radius * 0.8, '#1d161b');
  }

  public spawnEmberPop(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(50, 130);
      const life = randRange(0.14, 0.24);
      this.emitParticle(
        x,
        y,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        randRange(2.6, 4.4),
        i % 2 === 0 ? PALETTE.emberBright : PALETTE.ember,
        true,
        1,
        life,
        7.2,
        'droplet',
        'top'
      );
    }
  }

  public spawnLaserSparks(x: number, y: number): void {
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(85, 195);
      const life = randRange(0.12, 0.22);
      this.emitParticle(
        x + randRange(-6, 6),
        y + randRange(-4, 4),
        Math.cos(a) * sp,
        Math.sin(a) * sp - 42,
        randRange(2.4, 4.0),
        i === 0 ? PALETTE.laserCore : PALETTE.laserScorch,
        true,
        1,
        life,
        6.8,
        'spark',
        'top'
      );
    }
  }

  public spawnWallShrinkDust(bounds: ArenaBounds): void {
    for (let i = 0; i < 3; i++) {
      const side = Math.floor(Math.random() * 4);
      let px = bounds.left;
      let py = bounds.top;
      let vx = 0;
      let vy = 0;
      if (side === 0) {
        px = randRange(bounds.left + 20, bounds.right - 20);
        py = bounds.top + randRange(0, 10);
        vy = randRange(40, 100);
      } else if (side === 1) {
        px = randRange(bounds.left + 20, bounds.right - 20);
        py = bounds.bottom - randRange(0, 10);
        vy = -randRange(40, 100);
      } else if (side === 2) {
        px = bounds.left + randRange(0, 10);
        py = randRange(bounds.top + 20, bounds.bottom - 20);
        vx = randRange(40, 100);
      } else {
        px = bounds.right - randRange(0, 10);
        py = randRange(bounds.top + 20, bounds.bottom - 20);
        vx = -randRange(40, 100);
      }

      const isPebble = Math.random() < 0.45;
      const life = randRange(0.24, 0.4);
      this.emitParticle(
        px,
        py,
        vx + randRange(-20, 20),
        vy + randRange(-20, 20),
        isPebble ? randRange(3.0, 4.8) : randRange(4.5, 7.2),
        isPebble ? PALETTE.rockHighlight : '#b8aea5',
        isPebble,
        isPebble ? 1 : 0.72,
        life,
        5.2,
        isPebble ? 'droplet' : 'dust',
        isPebble ? 'top' : 'ground'
      );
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
    if (this.shockwaves.length >= 16) {
      this.shockwaves.shift();
    }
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

  /**
   * Crisp fast-vanishing damage numbers (0.38s lifetime so zero stale/gray numbers linger!).
   */
  public spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string = PALETTE.white,
    scale = 1,
    alwaysShow = false
  ): void {
    if (!alwaysShow && !this.damageNumbersEnabled) return;
    if (this.floatingTexts.length >= GAME_FEEL_CONFIG.maxDamageNumbers) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      x: x + randRange(-8, 8),
      y: y + randRange(-8, -2),
      vx: randRange(-12, 12),
      vy: randRange(-74, -54),
      text,
      color,
      scale,
      lifetime: alwaysShow ? 0.85 : 0.38,
      maxLifetime: alwaysShow ? 0.85 : 0.38,
    });
  }

  public spawnBossSlamBurst(x: number, y: number, radius: number): void {
    this.spawnShockwave(x, y, radius, '#e35d6b', 6.2, 0.32, 'ground');
    this.spawnShockwave(x, y, radius * 0.72, PALETTE.amberBright, 4.0, 0.24, 'top');
    this.spawnFloorDecal(x, y, radius * 0.45, PALETTE.crackDark);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + randRange(-0.15, 0.15);
      const sp = randRange(120, 290);
      const life = randRange(0.24, 0.42);
      this.emitParticle(
        x + Math.cos(a) * 18,
        y + Math.sin(a) * 18,
        Math.cos(a) * sp,
        Math.sin(a) * sp - 24,
        randRange(4.0, 6.8),
        i % 3 === 0 ? PALETTE.amberBright : i % 2 === 0 ? PALETTE.rockHighlight : '#8f2956',
        true,
        1,
        life,
        5.2,
        'droplet',
        'top'
      );
    }
  }

  public spawnBossChestBurst(x: number, y: number): void {
    this.spawnShockwave(x, y, 88, PALETTE.amberBright, 5.0, 0.32, 'top');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + randRange(-0.15, 0.15);
      const sp = randRange(80, 195);
      const life = randRange(0.28, 0.48);
      this.emitParticle(
        x,
        y,
        Math.cos(a) * sp,
        Math.sin(a) * sp - 36,
        randRange(3.6, 5.8),
        i % 2 === 0 ? PALETTE.amberBright : PALETTE.amberGold,
        true,
        1,
        life,
        4.6,
        'spark',
        'top'
      );
    }
  }

  public spawnSporeTrailPuff(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(24, 70);
      this.emitParticle(
        x + randRange(-8, 8),
        y + randRange(-6, 6),
        Math.cos(a) * sp,
        Math.sin(a) * sp - 12,
        randRange(3.0, 4.8),
        i === 0 ? '#a5e862' : '#8063bf',
        true,
        0.92,
        randRange(0.22, 0.36),
        5.5,
        'droplet',
        'ground'
      );
    }
  }

  private spawnFloorDecal(x: number, y: number, radius: number, color: string): void {
    if (this.decals.length >= GAME_FEEL_CONFIG.maxDecals) {
      this.decals.shift();
    }
    this.decals.push({
      x,
      y,
      radius,
      color,
      lifetime: 1.1,
      maxLifetime: 1.1,
    });
  }

  private emitParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    outlined: boolean,
    alpha: number,
    lifetime: number,
    drag: number,
    shape: ParticleShape,
    layer: ParticleLayer
  ): void {
    let slot: Particle;
    if (this.activeParticleCount < MAX_PARTICLES) {
      slot = this.particles[this.activeParticleCount];
      this.activeParticleCount++;
    } else {
      // Pool saturated at strict 100 cap: overwrite oldest slot round-robin (zero GC!)
      slot = this.particles[this.poolCursor];
      this.poolCursor = (this.poolCursor + 1) % MAX_PARTICLES;
    }

    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.size = size;
    slot.color = color;
    slot.outlined = outlined;
    slot.alpha = alpha;
    slot.lifetime = lifetime;
    slot.maxLifetime = lifetime;
    slot.drag = drag;
    slot.shape = shape;
    slot.layer = layer;
  }
}
