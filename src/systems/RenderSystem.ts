import { Camera } from '../core/Camera';
import { PendingBurrow, TouchJoystickState, clamp } from '../core/types';
import { ARENA_CONFIG, PALETTE } from '../data/config';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { AcidPuddle, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import {
  drawCartoonEnemyLocal,
  drawCartoonProjectile,
  drawCartoonWeapon,
  drawGrumpyShroomLocal,
  drawSpawnRedX,
  drawWithSolidWhiteFlash,
} from './BrotatoArt';
import { ParticleSystem } from './ParticleSystem';

export interface RenderWorldState {
  time: number;
  player: Player;
  enemies: Enemy[];
  pendingBurrows: PendingBurrow[];
  projectiles: Projectile[];
  acidPuddles: AcidPuddle[];
  xpGems: XpGem[];
  particles: ParticleSystem;
  joystick: TouchJoystickState;
  damageVignetteAlpha: number;
  isMenuPreview: boolean;
}

/**
 * Brotato-Style High-Contrast 2D Cartoon Renderer (v0.5):
 * - Matte earthen gray-brown arena floor (#534a44 to #4a423d) with sparse pebbles & bold black boundary.
 * - Bold 3.5px-4px black outlines on Grumpy Cave Shroom, all 3 simplified enemies, and up to 6 orbiting weapons.
 * - Exact 75ms 100% solid #FFFFFF hit-flash silhouettes, pulsing red X spawn markers, LTR bold white damage numbers.
 * - Ultra-minimal flat semi-transparent virtual joystick.
 */
export class RenderSystem {
  private readonly floorCanvas: HTMLCanvasElement;
  private readonly tintCanvas: HTMLCanvasElement;
  private readonly tintCtx: CanvasRenderingContext2D;

  constructor() {
    this.tintCanvas = document.createElement('canvas');
    this.tintCanvas.width = 180;
    this.tintCanvas.height = 180;
    const tCtx = this.tintCanvas.getContext('2d');
    if (!tCtx) {
      throw new Error('Could not initialize offscreen hit-flash buffer');
    }
    this.tintCtx = tCtx;

    this.floorCanvas = this.bakeArenaFloor();
  }

  public render(ctx: CanvasRenderingContext2D, camera: Camera, world: RenderWorldState): void {
    const w = camera.viewportWidth;
    const h = camera.viewportHeight;

    // 1. Clear viewport in screen space
    camera.resetTransform(ctx);
    ctx.fillStyle = PALETTE.voidBg;
    ctx.fillRect(0, 0, w, h);

    // 2. Enter world space
    camera.applyTransform(ctx);

    // Pre-baked matte earthy arena floor + bold black arena border
    ctx.drawImage(this.floorCanvas, 0, 0);

    // Subtle fading enemy splat decals
    this.drawFloorDecals(ctx, camera, world.particles);

    // Cartoon acid puddles
    this.drawAcidPuddles(ctx, camera, world.acidPuddles, world.time);

    // Bold pulsing red X spawn telegraphs (0.8s)
    for (let i = 0; i < world.pendingBurrows.length; i++) {
      const b = world.pendingBurrows[i];
      if (!camera.isPointVisible(b.x, b.y, 48)) continue;
      drawSpawnRedX(ctx, b, world.time);
    }

    // Charger ground telegraph lane
    this.drawChargerTelegraphs(ctx, camera, world.enemies, world.time);

    // Green/gold cartoon shard/XP pickups
    this.drawXpGems(ctx, camera, world.xpGems, world.time);

    // Enemies sorted by Y for crisp 2.5D depth layering
    this.drawEnemies(ctx, camera, world.enemies, world.time);

    // Melee slash arcs & thrust streaks
    this.drawSlashArcs(ctx, world.particles);
    this.drawThrustLines(ctx, world.particles);

    // Grumpy Cave Shroom player + orbiting Multi-Weapon slots (up to 6!)
    this.drawPlayerAndWeapons(ctx, world.player, world.time);

    // Ranged projectiles (Ember fireballs, Bone spines, Venom orbs, Enemy acid)
    for (let i = 0; i < world.projectiles.length; i++) {
      const p = world.projectiles[i];
      if (!p.alive || !camera.isPointVisible(p.x, p.y, 48)) continue;
      drawCartoonProjectile(ctx, p, world.time);
    }

    // Shockwaves & cartoon particles (dust + droplets)
    this.drawShockwaves(ctx, world.particles);
    this.drawParticles(ctx, camera, world.particles);

    // Bold white LTR damage numbers with thick black outline
    this.drawFloatingTexts(ctx, world.particles);

    // 3. Screen-space damage flash + ultra-minimal flat touch joystick
    camera.resetTransform(ctx);
    if (world.damageVignetteAlpha > 0.01) {
      this.drawDamageFlash(ctx, w, h, world.damageVignetteAlpha);
    }

    if (world.joystick.active) {
      this.drawMinimalJoystick(ctx, world.joystick);
    }
  }

  /**
   * Bakes the calm matte gray-brown arena floor (#574e48 -> #4a423d) with sparse small pebbles
   * and an unmistakable thick black arena border.
   */
  private bakeArenaFloor(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = ARENA_CONFIG.width;
    canvas.height = ARENA_CONFIG.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const W = ARENA_CONFIG.width;
    const H = ARENA_CONFIG.height;
    const pad = ARENA_CONFIG.wallPadding;

    let seed = 420719;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Dark matte outer void frame around arena
    ctx.fillStyle = PALETTE.wallOuter;
    ctx.fillRect(0, 0, W, H);

    // Subtle chunky perimeter rim strip outside the walkable rectangle
    ctx.fillStyle = PALETTE.wallRim;
    ctx.beginPath();
    ctx.roundRect(pad - 14, pad - 14, W - (pad - 14) * 2, H - (pad - 14) * 2, 18);
    ctx.fill();

    // Main walkable arena floor: calm matte earthy gray-brown (#534a44)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, W - pad * 2, H - pad * 2, 14);
    ctx.fillStyle = PALETTE.floorBase;
    ctx.fill();
    ctx.clip();

    // Gentle flat matte tonal soil patches (#5a514a and #4a423d — zero noisy busy textures!)
    for (let i = 0; i < 48; i++) {
      const px = pad + rand() * (W - pad * 2);
      const py = pad + rand() * (H - pad * 2);
      const rx = 44 + rand() * 88;
      const ry = 28 + rand() * 54;
      ctx.fillStyle = i % 2 === 0 ? PALETTE.floorLight : PALETTE.floorDark;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Spaced-out simple cartoon pebbles and tiny floor cracks (calm, clean, low visual clutter)
    for (let i = 0; i < 72; i++) {
      const px = pad + 26 + rand() * (W - pad * 2 - 52);
      const py = pad + 26 + rand() * (H - pad * 2 - 52);
      const r = 2.6 + rand() * 4.4;

      if (i % 5 === 0) {
        // Tiny simple crack mark
        ctx.strokeStyle = PALETTE.pebbleDark;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px - 6, py);
        ctx.lineTo(px, py + 2);
        ctx.lineTo(px + 6, py - 1);
        ctx.stroke();
      } else {
        // Simple flat pebble with subtle darker edge
        ctx.fillStyle = i % 2 === 0 ? PALETTE.pebbleLight : PALETTE.pebbleDark;
        ctx.strokeStyle = 'rgba(11, 10, 12, 0.38)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(px, py, r * 1.2, r * 0.85, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();

    // Unmistakable thick black arena boundary border (classic Brotato readability)
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.roundRect(pad, pad, W - pad * 2, H - pad * 2, 14);
    ctx.stroke();

    // Subtle crisp inner shadow edge along top wall for gentle depth
    ctx.strokeStyle = 'rgba(11, 10, 12, 0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(pad + 4, pad + 4, W - (pad + 4) * 2, H - (pad + 4) * 2, 11);
    ctx.stroke();

    return canvas;
  }

  private drawFloorDecals(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    particles: ParticleSystem
  ): void {
    for (let i = 0; i < particles.decals.length; i++) {
      const d = particles.decals[i];
      if (!camera.isPointVisible(d.x, d.y, d.radius + 16)) continue;
      const lifeRatio = clamp(d.lifetime / Math.max(0.1, d.maxLifetime), 0, 1);
      const alpha = lifeRatio * 0.26;
      if (alpha < 0.02) continue;

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.ellipse(0, 4, d.radius * 0.9, d.radius * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let b = 0; b < d.blobs.length; b++) {
        const bl = d.blobs[b];
        ctx.beginPath();
        ctx.arc(bl.ox, bl.oy + 4, bl.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawAcidPuddles(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    puddles: AcidPuddle[],
    time: number
  ): void {
    for (let i = 0; i < puddles.length; i++) {
      const p = puddles[i];
      if (!camera.isPointVisible(p.x, p.y, p.radius + 18)) continue;

      const lifeRatio = clamp(p.lifetime / p.maxLifetime, 0, 1);
      const shrink = 0.5 + 0.5 * Math.sqrt(lifeRatio);
      const fade = Math.min(1, lifeRatio * 3.0);
      const r = p.radius * shrink;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = 0.85 * fade;

      ctx.fillStyle = PALETTE.venom;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cartoon lime bubbles inside puddle
      ctx.fillStyle = PALETTE.venomBright;
      for (let b = 0; b < 3; b++) {
        const cycle = (time * 1.5 + p.seed + b * 0.37) % 1;
        const bx = Math.cos(p.seed + b * 2.1) * r * 0.45;
        const by = Math.sin(p.seed + b * 2.1) * r * 0.28;
        ctx.beginPath();
        ctx.arc(bx, by, 2 + cycle * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawChargerTelegraphs(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    enemies: Enemy[],
    time: number
  ): void {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || e.archetype !== 'charger' || e.state !== 'windup') continue;
      if (!camera.isPointVisible(e.x, e.y, e.telegraphLength + 40)) continue;

      const angle = Math.atan2(e.telegraphDirY, e.telegraphDirX);
      const laneW = e.radius * 1.55;
      const len = e.telegraphLength;
      const prog = e.telegraphProgress;
      const blink = 0.72 + Math.sin(time * 28) * 0.28;

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(angle);

      ctx.fillStyle = `rgba(232, 53, 53, ${0.18 + prog * 0.16})`;
      ctx.strokeStyle = `rgba(11, 10, 12, ${0.55 * blink})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(0, -laneW * 0.5, len, laneW, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = `rgba(232, 53, 53, ${0.32 + prog * 0.34})`;
      ctx.beginPath();
      ctx.roundRect(0, -laneW * 0.5, len * prog, laneW, 8);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawXpGems(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    gems: XpGem[],
    time: number
  ): void {
    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      if (!g.alive || !camera.isPointVisible(g.x, g.y, 28)) continue;

      const bob = Math.sin(time * 5.2 + g.bobOffset) * 2.2;
      const r = g.radius;

      ctx.save();
      ctx.translate(g.x, g.y + bob);

      // Subtle flat shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, r + 3 - bob, r * 0.85, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      // Clean cartoon green/gold diamond shard with thick black outline
      ctx.fillStyle = g.color;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 2.8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.25);
      ctx.lineTo(r * 0.95, 0);
      ctx.lineTo(0, r * 1.25);
      ctx.lineTo(-r * 0.95, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp inner highlight
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(-r * 0.22, -r * 0.35, r * 0.24, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawEnemies(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    enemies: Enemy[],
    time: number
  ): void {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || !camera.isPointVisible(e.x, e.y, e.radius + 54)) continue;

      const flash = e.hitFlashTimer > 0;

      ctx.save();
      ctx.translate(e.x, e.y);

      // Ground contact shadow
      ctx.fillStyle = 'rgba(11, 10, 12, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, e.radius * 0.82, e.radius * 1.05, e.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      if (e.archetype === 'charger' && e.state === 'windup') {
        const jitter = 1.5 + e.telegraphProgress * 3.2;
        ctx.translate((Math.random() - 0.5) * jitter, (Math.random() - 0.5) * jitter);
      }

      // Draw bold cartoon insect (or 100% solid #FFFFFF flash for 75ms on hit!)
      drawWithSolidWhiteFlash(ctx, this.tintCanvas, this.tintCtx, flash, (targetCtx) => {
        drawCartoonEnemyLocal(targetCtx, e, time);
      });

      // Clean bold health bar on damaged Charger / Spitter
      if (e.hp < e.maxHp && e.archetype !== 'swarmer') {
        const bw = e.radius * 1.9;
        const bh = 6;
        const bx = -bw * 0.5;
        const by = -e.radius - 16;
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
        ctx.fillStyle = '#332828';
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = PALETTE.hpRed;
        ctx.fillRect(bx, by, bw * clamp(e.hp / e.maxHp, 0, 1), bh);
      }

      ctx.restore();
    }
  }

  private drawPlayerAndWeapons(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const flash = player.hitFlashTimer > 0;
    const invulnBlink =
      !player.isDashing && player.invulnTimer > 0 && Math.floor(time * 22) % 2 === 0;

    // 1. Draw weapons positioned behind the player (slotY < player.y)
    for (let i = 0; i < player.weapons.length; i++) {
      const w = player.weapons[i];
      if (w.slotY < player.y - 2) {
        drawCartoonWeapon(ctx, w, player, time);
      }
    }

    // 2. Draw Grumpy Cave Shroom player
    ctx.save();
    ctx.translate(player.x, player.y);

    // Flat cartoon shadow beneath feet
    ctx.fillStyle = 'rgba(11, 10, 12, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 17.5, 19, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle crisp white outline ring during dash i-frames
    if (player.isDashing) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, player.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (invulnBlink) {
      ctx.globalAlpha = 0.52;
    }

    drawWithSolidWhiteFlash(ctx, this.tintCanvas, this.tintCtx, flash, (targetCtx) => {
      drawGrumpyShroomLocal(targetCtx, player, time);
    });

    ctx.restore();

    // 3. Draw weapons positioned at/in front of the player (slotY >= player.y)
    for (let i = 0; i < player.weapons.length; i++) {
      const w = player.weapons[i];
      if (w.slotY >= player.y - 2) {
        drawCartoonWeapon(ctx, w, player, time);
      }
    }
  }

  private drawSlashArcs(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (let i = 0; i < particles.slashArcs.length; i++) {
      const sl = particles.slashArcs[i];
      const ratio = clamp(sl.lifetime / sl.maxLifetime, 0, 1);
      const halfSpan = sl.arcSpan * 0.5;
      const a0 = sl.angle - halfSpan;
      const a1 = sl.angle + halfSpan;

      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.globalAlpha = ratio * 0.82;

      ctx.beginPath();
      ctx.arc(0, 0, sl.outerRadius, a0, a1);
      ctx.arc(0, 0, sl.innerRadius + (1 - ratio) * 14, a1, a0, true);
      ctx.closePath();

      ctx.fillStyle = sl.color;
      ctx.fill();
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawThrustLines(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (let i = 0; i < particles.thrustLines.length; i++) {
      const tl = particles.thrustLines[i];
      const ratio = clamp(tl.lifetime / tl.maxLifetime, 0, 1);
      ctx.save();
      ctx.globalAlpha = ratio * 0.88;
      ctx.lineCap = 'round';
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 9 * ratio;
      ctx.beginPath();
      ctx.moveTo(tl.x1, tl.y1);
      ctx.lineTo(tl.x2, tl.y2);
      ctx.stroke();

      ctx.strokeStyle = tl.color;
      ctx.lineWidth = 4.5 * ratio;
      ctx.beginPath();
      ctx.moveTo(tl.x1, tl.y1);
      ctx.lineTo(tl.x2, tl.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (let i = 0; i < particles.shockwaves.length; i++) {
      const s = particles.shockwaves[i];
      const alpha = clamp(s.lifetime / s.maxLifetime, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha * 0.78;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = Math.max(2, s.lineWidth * alpha + 2.4);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(1.2, s.lineWidth * alpha);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    particles: ParticleSystem
  ): void {
    for (let i = 0; i < particles.particles.length; i++) {
      const p = particles.particles[i];
      if (!camera.isPointVisible(p.x, p.y, 18)) continue;

      ctx.save();
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      const r = p.shape === 'dust' ? p.size * (0.6 + 0.55 * (1 - p.alpha)) : p.size;

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2);
      ctx.fill();

      if (p.outlined) {
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * Bold white damage numbers with thick black outline, strictly formatted LTR so digits & minus signs never flip.
   */
  private drawFloatingTexts(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    ctx.save();
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    for (let i = 0; i < particles.floatingTexts.length; i++) {
      const ft = particles.floatingTexts[i];
      const ratio = clamp(ft.lifetime / ft.maxLifetime, 0, 1);
      const pop = ratio > 0.8 ? 1 + (1 - ratio) * 1.8 : 1;
      const fontSize = Math.round(17 * ft.scale * pop);

      ctx.globalAlpha = clamp(ratio * 2.1, 0, 1);
      ctx.font = `900 ${fontSize}px "Cairo", sans-serif`;
      ctx.lineWidth = 4.6;
      ctx.strokeStyle = PALETTE.outline;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }

    ctx.restore();
  }

  private drawDamageFlash(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    damageAlpha: number
  ): void {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const outerR = Math.hypot(cx, cy);
    const dmgGrad = ctx.createRadialGradient(cx, cy, outerR * 0.45, cx, cy, outerR);
    dmgGrad.addColorStop(0, 'rgba(217, 56, 56, 0)');
    dmgGrad.addColorStop(1, `rgba(217, 56, 56, ${damageAlpha * 0.48})`);
    ctx.fillStyle = dmgGrad;
    ctx.fillRect(0, 0, width, height);
  }

  /**
   * Ultra-simple flat Brotato touch joystick:
   * Just a semi-transparent outer circle and a clean inner dot following the thumb — zero carvings/ornaments.
   */
  private drawMinimalJoystick(ctx: CanvasRenderingContext2D, joy: TouchJoystickState): void {
    ctx.save();

    // Flat semi-transparent outer ring
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.maxRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Flat inner moving thumb dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.beginPath();
    ctx.arc(joy.currentX, joy.currentY, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
