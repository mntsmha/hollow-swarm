import { EnemyArchetypeId, randRange } from '../core/types';
import { GAME_FEEL_CONFIG, PALETTE } from '../data/config';

export type ParticleShape = 'circle' | 'shard' | 'spark' | 'pebble' | 'ember_spark';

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

export interface SlashArc {
  x: number;
  y: number;
  angle: number;
  arcSpan: number;
  outerRadius: number;
  innerRadius: number;
  color: string;
  empowered: boolean;
  lifetime: number;
  maxLifetime: number;
  sweepDuration: number;
  dir: 1 | -1;
}

export interface EnemyDeathShatter {
  archetype: EnemyArchetypeId;
  x: number;
  y: number;
  facingAngle: number;
  hitDirX: number;
  hitDirY: number;
  radius: number;
  accentColor: string;
  lifetime: number;
  maxLifetime: number;
  seed: number;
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
  ichorColor: string;
  lifetime: number;
  maxLifetime: number;
  blobs: { ox: number; oy: number; r: number }[];
}

export class ParticleSystem {
  public readonly particles: Particle[] = [];
  public readonly shockwaves: Shockwave[] = [];
  public readonly slashArcs: SlashArc[] = [];
  public readonly deathShatters: EnemyDeathShatter[] = [];
  public readonly afterimages: Afterimage[] = [];
  public readonly floatingTexts: FloatingText[] = [];
  public readonly decals: FloorDecal[] = [];
  private slashFlip: 1 | -1 = 1;

  public clear(): void {
    this.particles.length = 0;
    this.shockwaves.length = 0;
    this.slashArcs.length = 0;
    this.deathShatters.length = 0;
    this.afterimages.length = 0;
    this.floatingTexts.length = 0;
    this.decals.length = 0;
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
      p.rotation += p.spin * dt;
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

    for (let i = this.deathShatters.length - 1; i >= 0; i--) {
      const ds = this.deathShatters[i];
      ds.lifetime -= dt;
      if (ds.lifetime <= 0) {
        this.deathShatters.splice(i, 1);
        continue;
      }
      // Subtle impact knock-slide during the ~115ms shatter crunch
      const slide = 68 * (ds.lifetime / ds.maxLifetime) * dt;
      ds.x += ds.hitDirX * slide;
      ds.y += ds.hitDirY * slide;
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.lifetime -= dt;
      if (a.lifetime <= 0) {
        this.afterimages.splice(i, 1);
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
      ft.vy *= Math.exp(-3.8 * dt);
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.lifetime -= dt;
      if (d.lifetime <= 0) {
        this.decals.splice(i, 1);
      }
    }
  }

  /**
   * Spawns a wide 150-degree tapered slash smear arc that tracks the active blade sweep
   * and fades smoothly over 180ms with graduated transparency.
   */
  public spawnSlashArc(
    x: number,
    y: number,
    angle: number,
    color: string,
    dir?: 1 | -1,
    empowered = false
  ): void {
    this.slashFlip = dir ?? (this.slashFlip === 1 ? -1 : 1);
    this.slashArcs.push({
      x,
      y,
      angle,
      arcSpan: (150 * Math.PI) / 180,
      outerRadius: 58,
      innerRadius: 28,
      color,
      empowered,
      lifetime: 0.18,
      maxLifetime: 0.18,
      sweepDuration: 0.095,
      dir: this.slashFlip,
    });
  }

  public spawnHitSparks(x: number, y: number, dirX: number, dirY: number, accentColor: string): void {
    const baseAngle = Math.atan2(dirY, dirX);
    for (let i = 0; i < 5; i++) {
      const spread = randRange(-0.85, 0.85);
      const speed = randRange(115, 280);
      const angle = baseAngle + spread;
      const life = randRange(0.12, 0.24);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: randRange(2.0, 4.2),
        color: i % 2 === 0 ? accentColor : PALETTE.boneHighlight,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 7.5,
        rotation: angle,
        spin: 0,
        shape: 'spark',
      });
    }
  }

  /**
   * Spawns ~115ms enemy squash/shatter death animation + directional flying chitin shards
   * traveling primarily in the direction of the killing strike.
   */
  public spawnEnemyDeathBurst(
    x: number,
    y: number,
    accentColor: string,
    ichorColor: string,
    radius: number,
    hitDirX = 0,
    hitDirY = 0,
    archetype?: EnemyArchetypeId,
    facingAngle = 0
  ): void {
    const hasHitDir = Math.hypot(hitDirX, hitDirY) > 0.05;
    const hitAngle = hasHitDir ? Math.atan2(hitDirY, hitDirX) : Math.random() * Math.PI * 2;
    const nx = Math.cos(hitAngle);
    const ny = Math.sin(hitAngle);

    if (archetype) {
      this.deathShatters.push({
        archetype,
        x,
        y,
        facingAngle,
        hitDirX: nx,
        hitDirY: ny,
        radius,
        accentColor,
        lifetime: 0.115,
        maxLifetime: 0.115,
        seed: Math.random() * Math.PI * 2,
      });
    }

    const count = radius > 19 ? 22 : 14;

    for (let i = 0; i < count; i++) {
      // 70% of shell shards spray decisively forward in the impact cone; 30% scatter radially
      const directional = hasHitDir && i < count * 0.72;
      const angle = directional
        ? hitAngle + randRange(-0.78, 0.78)
        : Math.random() * Math.PI * 2;
      const speed = directional
        ? randRange(125, radius > 19 ? 360 : 275)
        : randRange(55, radius > 19 ? 240 : 175);
      const mod = i % 3;
      const life = randRange(0.24, 0.54);

      this.pushParticle({
        x: x + randRange(-4, 4),
        y: y + randRange(-4, 4),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: mod === 1 ? randRange(3.6, 6.6) : randRange(2.2, 4.6),
        color: mod === 0 ? PALETTE.ink : mod === 1 ? PALETTE.chitinPlate : accentColor,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: mod === 1 ? 4.2 : 6.0,
        rotation: Math.random() * Math.PI * 2,
        spin: randRange(-12, 12),
        shape: mod === 1 ? 'shard' : mod === 0 ? 'circle' : 'spark',
      });
    }

    this.spawnShockwave(x, y, radius * 2.2, accentColor, radius > 19 ? 3.4 : 2.1, 0.22);
    this.spawnFloorDecal(x, y, radius * 1.2, ichorColor);
  }

  /**
   * Kicks up dry cave stone dust & grit (Charger windup pawing, braking skids, footfalls).
   */
  public spawnDustPuff(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    heavy = false
  ): void {
    const baseAngle = Math.atan2(dirY, dirX);
    const count = heavy ? 11 : 4;
    for (let i = 0; i < count; i++) {
      const spread = heavy ? randRange(-1.2, 1.2) : randRange(-0.9, 0.9);
      const a = baseAngle + spread;
      const sp = heavy ? randRange(45, 165) : randRange(24, 85);
      const life = heavy ? randRange(0.28, 0.52) : randRange(0.2, 0.36);
      this.pushParticle({
        x: x + randRange(-6, 6),
        y: y + randRange(-6, 6),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 12,
        size: heavy ? randRange(2.6, 5.2) : randRange(1.8, 3.4),
        color: i % 3 === 0 ? '#5b4f4a' : '#3a3233',
        alpha: heavy ? 0.78 : 0.62,
        lifetime: life,
        maxLifetime: life,
        drag: 5.2,
        rotation: Math.random() * Math.PI * 2,
        spin: randRange(-6, 6),
        shape: i % 2 === 0 ? 'pebble' : 'circle',
      });
    }
  }

  public spawnExplosion(x: number, y: number, radius: number, color: string): void {
    this.spawnShockwave(x, y, radius, color, 4.5, 0.34);
    this.spawnShockwave(x, y, radius * 0.62, PALETTE.boneHighlight, 2.5, 0.22);
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = randRange(85, radius * 3.1);
      const life = randRange(0.22, 0.46);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: randRange(2.8, 6.0),
        color: i % 3 === 0 ? PALETTE.bone : i % 3 === 1 ? PALETTE.ink : color,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 5.2,
        rotation: angle,
        spin: randRange(-8, 8),
        shape: i % 2 === 0 ? 'spark' : 'shard',
      });
    }
  }

  public spawnDashBurst(x: number, y: number, dirX: number, dirY: number, fiery: boolean): void {
    const backAngle = Math.atan2(-dirY, -dirX);
    this.spawnShockwave(x, y, 34, fiery ? PALETTE.ember : PALETTE.bone, 2.4, 0.22);
    for (let i = 0; i < 9; i++) {
      const a = backAngle + randRange(-0.85, 0.85);
      const sp = randRange(75, 210);
      const life = randRange(0.18, 0.32);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(2.2, 4.6),
        color: fiery ? (i % 2 === 0 ? PALETTE.emberBright : PALETTE.emberDeep) : PALETTE.bone,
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
    const count = Math.random() > 0.45 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const life = randRange(0.24, 0.46);
      const vx = randRange(-26, 26);
      const vy = randRange(-115, -58);
      this.pushParticle({
        x: x + randRange(-16, 16),
        y: y + randRange(-12, 12),
        vx,
        vy,
        size: randRange(1.8, 3.2),
        color:
          Math.random() > 0.65
            ? PALETTE.boneHighlight
            : Math.random() > 0.35
              ? PALETTE.emberBright
              : PALETTE.ember,
        alpha: 1,
        lifetime: life,
        maxLifetime: life,
        drag: 1.8,
        rotation: Math.atan2(vy, vx),
        spin: 0,
        shape: 'ember_spark',
      });
    }
  }

  public spawnAcidSplash(x: number, y: number): void {
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(45, 130);
      const life = randRange(0.2, 0.38);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(2.2, 4.2),
        color: i % 2 === 0 ? PALETTE.venom : PALETTE.venomBright,
        alpha: 0.9,
        lifetime: life,
        maxLifetime: life,
        drag: 6.5,
        rotation: 0,
        spin: 0,
        shape: 'circle',
      });
    }
  }

  public spawnAcidVapor(x: number, y: number, spread: number): void {
    const life = randRange(0.45, 0.78);
    this.pushParticle({
      x: x + randRange(-spread, spread),
      y: y + randRange(-spread * 0.7, spread * 0.7),
      vx: randRange(-8, 8),
      vy: randRange(-26, -12),
      size: randRange(2.2, 4.5),
      color: PALETTE.venomBright,
      alpha: 0.42,
      lifetime: life,
      maxLifetime: life,
      drag: 1.5,
      rotation: 0,
      spin: 0,
      shape: 'circle',
    });
  }

  /**
   * Dust & stone pebbles kicked up during the 0.85s ground burrow telegraph.
   */
  public spawnBurrowTelegraphDust(
    x: number,
    y: number,
    accentColor: string,
    progress: number
  ): void {
    const count = progress > 0.6 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(22, 65 + progress * 45);
      const life = randRange(0.22, 0.4);
      this.pushParticle({
        x: x + randRange(-8, 8),
        y: y + randRange(-6, 6),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 18,
        size: randRange(2.0, 3.8),
        color: i === 0 && progress > 0.45 ? accentColor : '#3a3134',
        alpha: 0.85,
        lifetime: life,
        maxLifetime: life,
        drag: 4.5,
        rotation: Math.random() * Math.PI,
        spin: randRange(-7, 7),
        shape: 'pebble',
      });
    }
  }

  /**
   * Dramatic rock-chip eruption when an insect finally bursts from its burrow.
   */
  public spawnBurrowErupt(x: number, y: number, accentColor: string, radius: number): void {
    this.spawnShockwave(x, y, radius * 1.9, accentColor, 2.2, 0.28);
    const count = radius > 19 ? 11 : 7;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(50, 145);
      const life = randRange(0.26, 0.48);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        size: randRange(2.4, 4.8),
        color: i < 2 ? accentColor : '#2c2527',
        alpha: 0.95,
        lifetime: life,
        maxLifetime: life,
        drag: 4.8,
        rotation: Math.random() * Math.PI * 2,
        spin: randRange(-10, 10),
        shape: 'pebble',
      });
    }
  }

  public spawnShockwave(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    lineWidth = 2.8,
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
    color: string = PALETTE.boneHighlight,
    scale = 1
  ): void {
    if (this.floatingTexts.length >= GAME_FEEL_CONFIG.maxDamageNumbers) {
      this.floatingTexts.shift();
    }
    // Slight spacing jitter so rapid multi-hits remain tidy & crisp
    this.floatingTexts.push({
      x: x + randRange(-10, 10),
      y: y + randRange(-10, -3),
      vx: randRange(-14, 14),
      vy: randRange(-66, -46),
      text,
      color,
      scale,
      lifetime: 0.56,
      maxLifetime: 0.56,
    });
  }

  private spawnFloorDecal(x: number, y: number, radius: number, ichorColor: string): void {
    if (this.decals.length >= GAME_FEEL_CONFIG.maxDecals) {
      this.decals.shift();
    }
    const shrunk = radius * 0.72;
    const blobs: { ox: number; oy: number; r: number }[] = [];
    const blobCount = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < blobCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = randRange(0.25, 0.9) * shrunk;
      blobs.push({
        ox: Math.cos(a) * d,
        oy: Math.sin(a) * d,
        r: randRange(0.16, 0.34) * shrunk,
      });
    }
    this.decals.push({
      x,
      y,
      radius: shrunk,
      rotation: Math.random() * Math.PI * 2,
      inkColor: PALETTE.ink,
      ichorColor,
      lifetime: 4.2,
      maxLifetime: 4.2,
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
