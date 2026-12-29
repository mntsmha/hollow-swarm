import { AssetLoader } from '../core/AssetLoader';
import { Camera } from '../core/Camera';
import { PendingBurrow, TouchJoystickState, clamp } from '../core/types';
import { ARENA_CONFIG, PALETTE } from '../data/config';
import { ENEMIES } from '../data/enemies';
import { ORBITAL_WISP_CONFIG } from '../data/weapons';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { AcidPuddle, FirePatch, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import { ParticleSystem } from './ParticleSystem';

export interface RenderWorldState {
  time: number;
  player: Player;
  enemies: Enemy[];
  pendingBurrows: PendingBurrow[];
  projectiles: Projectile[];
  firePatches: FirePatch[];
  acidPuddles: AcidPuddle[];
  xpGems: XpGem[];
  particles: ParticleSystem;
  joystick: TouchJoystickState;
  damageVignetteAlpha: number;
  isMenuPreview: boolean;
}

interface AmbientSpore {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  color: string;
}

interface AmbientShadowBug {
  angle: number;
  dist: number;
  speed: number;
  phase: number;
  scale: number;
}

/**
 * Real-Asset Hand-Inked Subterranean Canvas 2D Renderer (v0.3).
 * - Renders seamless basalt floor tile baked with jagged craggy cliff perimeter walls.
 * - Renders multi-frame PNG walk-cycle sprite sheets for the Hunter (body + billowing cloak + held curved blade)
 *   and all 3 subterranean insects with high floor contrast and reusable silhouette hit-flash buffer.
 * - Zero geometric player range circles, fast-fading low-alpha death stains, cracked molten ember fissures
 *   with sharp rising fire sparks, and warm luminous XP crystal shards.
 */
export class RenderSystem {
  private readonly assets: AssetLoader;
  private floorCanvas: HTMLCanvasElement;
  private readonly tintCanvas: HTMLCanvasElement;
  private readonly tintCtx: CanvasRenderingContext2D;

  private readonly spores: AmbientSpore[] = [];
  private readonly menuShadows: AmbientShadowBug[] = [];

  constructor(assets: AssetLoader) {
    this.assets = assets;
    this.tintCanvas = document.createElement('canvas');
    this.tintCanvas.width = 192;
    this.tintCanvas.height = 192;
    const tCtx = this.tintCanvas.getContext('2d');
    if (!tCtx) {
      throw new Error('Could not initialize offscreen sprite tint buffer');
    }
    this.tintCtx = tCtx;

    this.floorCanvas = this.bakeArenaFloor(this.assets.get('floorTile'));
    this.assets.onAssetLoaded((key) => {
      if (key === 'floorTile') {
        this.floorCanvas = this.bakeArenaFloor(this.assets.get('floorTile'));
      }
    });

    this.initAtmosphere();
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

    // Pre-baked seamless hand-inked basalt cave floor & craggy rocky cavern perimeter walls
    ctx.drawImage(this.floorCanvas, 0, 0);

    // Warm radial lantern light illuminating stone flagstones around the Hunter
    this.drawLanternGlow(ctx, world.player, world.time);

    // Subtle, fast-fading insect death stains (kept faint so never mistaken for living bugs)
    this.drawFloorDecals(ctx, camera, world.particles);

    // Bubbling acid puddles & glowing cracked ember fissures on the stone floor
    this.drawAcidPuddles(ctx, camera, world.acidPuddles, world.time);
    this.drawFirePatches(ctx, camera, world.firePatches, world.time);

    // Telegraphed ground burrows (0.85s jagged earth cracks before insects emerge)
    this.drawPendingBurrows(ctx, camera, world.pendingBurrows, world.time);

    // Horned Goliath carved crimson claw-scratch telegraph lanes
    this.drawChargerTelegraphs(ctx, camera, world.enemies, world.time);

    // Menu preview prowling silhouettes in outer gloom (no geometric range circle during combat!)
    if (world.isMenuPreview) {
      this.drawMenuAmbientShadows(ctx, world.player, world.time);
    }

    // Warm radiant XP light shards
    this.drawXpGems(ctx, camera, world.xpGems, world.time);

    // Dash / Charge subtle afterimages
    this.drawAfterimages(ctx, world.particles);

    // Multi-frame animated insect sprites
    this.drawEnemies(ctx, camera, world.enemies, world.time);

    // Top-down armored Hunter (billowing tattered cloak + horned mask + held curved scythe-needle)
    this.drawPlayer(ctx, world.player, world.time);
    if (world.player.orbitalCount > 0) {
      this.drawOrbitalWisps(ctx, world.player, world.time);
    }

    // Hand-inked crescent weapon slash smears & projectiles
    this.drawSlashArcs(ctx, world.particles);
    this.drawProjectiles(ctx, camera, world.projectiles, world.time);

    // Shockwaves & crisp chitin/ember sparks
    this.drawShockwaves(ctx, world.particles);
    this.drawParticles(ctx, camera, world.particles);

    // Gentle drifting subterranean spores
    this.drawSpores(ctx, camera, world.time);

    // Crisp floating combat damage numbers
    this.drawFloatingTexts(ctx, world.particles);

    // 3. Screen-space subterranean vignette & floating touch thumbstick (left side)
    camera.resetTransform(ctx);
    this.drawVignette(ctx, w, h, world.damageVignetteAlpha);

    if (world.joystick.active) {
      this.drawTouchJoystick(ctx, world.joystick);
    }
  }

  private bakeArenaFloor(floorTile: HTMLImageElement | null): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = ARENA_CONFIG.width;
    canvas.height = ARENA_CONFIG.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const W = ARENA_CONFIG.width;
    const H = ARENA_CONFIG.height;
    const pad = ARENA_CONFIG.wallPadding;

    let seed = 904127;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    ctx.fillStyle = PALETTE.wallOuter;
    ctx.fillRect(0, 0, W, H);

    // Tile our real seamless hand-inked basalt flagstone texture across the arena floor
    if (floorTile && floorTile.naturalWidth > 0) {
      const tileSize = 384; // Crisp tactile stone scale for landscape view
      for (let ty = pad - 16; ty < H - pad + 16; ty += tileSize) {
        for (let tx = pad - 16; tx < W - pad + 16; tx += tileSize) {
          ctx.drawImage(floorTile, tx, ty, tileSize, tileSize);
        }
      }

      // Subtle organic subterranean atmospheric shading variation across the chamber
      for (let i = 0; i < 42; i++) {
        const px = pad + rand() * (W - pad * 2);
        const py = pad + rand() * (H - pad * 2);
        const r = 110 + rand() * 190;
        const grad = ctx.createRadialGradient(px, py, r * 0.1, px, py, r);
        if (rand() > 0.45) {
          grad.addColorStop(0, 'rgba(6, 4, 6, 0.28)');
          grad.addColorStop(1, 'rgba(6, 4, 6, 0)');
        } else {
          grad.addColorStop(0, 'rgba(38, 30, 26, 0.14)');
          grad.addColorStop(1, 'rgba(38, 30, 26, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Dark stone fallback only during the tiny millisecond before floor_tile.png decodes
      ctx.fillStyle = PALETTE.floorBase;
      ctx.fillRect(pad - 12, pad - 12, W - (pad - 12) * 2, H - (pad - 12) * 2);
    }

    // Subtle weathered engraved ancient seal etched faintly in the center of the cavern
    const cx = W * 0.5;
    const cy = H * 0.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 222, 200, 0.05)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, 134, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(230, 138, 46, 0.065)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 116, cy + Math.sin(a) * 116);
      ctx.lineTo(cx + Math.cos(a) * 146, cy + Math.sin(a) * 146);
      ctx.stroke();
    }
    ctx.restore();

    // Deep interior cliff drop-shadow around arena perimeter
    const shadowW = 76;
    const drawEdgeShadow = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      rx: number,
      ry: number,
      rw: number,
      rh: number
    ) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, 'rgba(4, 3, 4, 0.84)');
      g.addColorStop(1, 'rgba(4, 3, 4, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(rx, ry, rw, rh);
    };
    drawEdgeShadow(0, pad, 0, pad + shadowW, pad, pad, W - pad * 2, shadowW);
    drawEdgeShadow(0, H - pad, 0, H - pad - shadowW, pad, H - pad - shadowW, W - pad * 2, shadowW);
    drawEdgeShadow(pad, 0, pad + shadowW, 0, pad, pad, shadowW, H - pad * 2);
    drawEdgeShadow(W - pad, 0, W - pad - shadowW, 0, W - pad - shadowW, pad, shadowW, H - pad * 2);

    this.paintJaggedCavernWall(ctx, W, H, pad, rand);
    return canvas;
  }

  private paintJaggedCavernWall(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    pad: number,
    rand: () => number
  ): void {
    const buildEdge = (
      startX: number,
      startY: number,
      endX: number,
      endY: number,
      inwardX: number,
      inwardY: number,
      steps: number
    ): { x: number; y: number }[] => {
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const bx = startX + (endX - startX) * t;
        const by = startY + (endY - startY) * t;
        const jag = i === 0 || i === steps ? 0 : (rand() - 0.38) * 20;
        pts.push({
          x: bx + inwardX * jag,
          y: by + inwardY * jag,
        });
      }
      return pts;
    };

    const topPts = buildEdge(pad, pad, W - pad, pad, 0, 1, 34);
    const rightPts = buildEdge(W - pad, pad, W - pad, H - pad, -1, 0, 22);
    const botPts = buildEdge(W - pad, H - pad, pad, H - pad, 0, -1, 34);
    const leftPts = buildEdge(pad, H - pad, pad, pad, 1, 0, 22);
    const innerRing = [...topPts, ...rightPts.slice(1), ...botPts.slice(1), ...leftPts.slice(1)];

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.moveTo(innerRing[0].x, innerRing[0].y);
    for (let i = 1; i < innerRing.length; i++) {
      ctx.lineTo(innerRing[i].x, innerRing[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = PALETTE.wallRockBody;
    ctx.fill('evenodd');

    ctx.strokeStyle = PALETTE.wallOuter;
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, W - 22, H - 22);

    ctx.beginPath();
    ctx.moveTo(innerRing[0].x, innerRing[0].y);
    for (let i = 1; i < innerRing.length; i++) {
      ctx.lineTo(innerRing[i].x, innerRing[i].y);
    }
    ctx.closePath();
    ctx.strokeStyle = PALETTE.wallRockHighlight;
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'bevel';
    ctx.stroke();

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    for (let i = 1; i < innerRing.length - 1; i += 2) {
      const p = innerRing[i];
      const outX = p.x < pad + 30 ? -1 : p.x > W - pad - 30 ? 1 : 0;
      const outY = p.y < pad + 30 ? -1 : p.y > H - pad - 30 ? 1 : 0;
      const len = 16 + rand() * 24;

      ctx.strokeStyle = 'rgba(7, 5, 6, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + outX * len + (rand() - 0.5) * 14, p.y + outY * len + (rand() - 0.5) * 14);
      ctx.stroke();

      if (rand() > 0.87) {
        ctx.strokeStyle = 'rgba(230, 138, 46, 0.24)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x + outX * 8, p.y + outY * 8);
        ctx.lineTo(p.x + outX * 18, p.y + outY * 18);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private initAtmosphere(): void {
    const colors = [
      'rgba(232, 222, 200, 0.22)',
      'rgba(230, 138, 46, 0.2)',
      'rgba(164, 150, 136, 0.16)',
      'rgba(127, 166, 80, 0.14)',
    ];
    for (let i = 0; i < 42; i++) {
      this.spores.push({
        x: Math.random() * ARENA_CONFIG.width,
        y: Math.random() * ARENA_CONFIG.height,
        vx: (Math.random() - 0.5) * 11,
        vy: -4 - Math.random() * 11,
        r: 1.1 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
        color: colors[i % colors.length],
      });
    }

    for (let i = 0; i < 6; i++) {
      this.menuShadows.push({
        angle: (i / 6) * Math.PI * 2,
        dist: 195 + (i % 3) * 44,
        speed: (i % 2 === 0 ? 1 : -1) * (0.14 + (i % 3) * 0.04),
        phase: i * 1.4,
        scale: 0.9 + (i % 3) * 0.15,
      });
    }
  }

  /**
   * Draws a crisp bone-white hit-flash silhouette of a sprite frame without GC allocations.
   */
  private drawSpriteFrameWithFlash(
    ctx: CanvasRenderingContext2D,
    sheet: HTMLImageElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    flash: boolean
  ): void {
    if (!flash) {
      ctx.drawImage(sheet, sx, sy, sw, sh, dx, dy, dw, dh);
      return;
    }

    const tw = Math.min(this.tintCanvas.width, sw);
    const th = Math.min(this.tintCanvas.height, sh);
    this.tintCtx.globalCompositeOperation = 'source-over';
    this.tintCtx.clearRect(0, 0, tw, th);
    this.tintCtx.drawImage(sheet, sx, sy, sw, sh, 0, 0, tw, th);
    this.tintCtx.globalCompositeOperation = 'source-atop';
    this.tintCtx.fillStyle = 'rgba(255, 246, 230, 0.82)';
    this.tintCtx.fillRect(0, 0, tw, th);
    this.tintCtx.globalCompositeOperation = 'source-over';

    ctx.drawImage(this.tintCanvas, 0, 0, tw, th, dx, dy, dw, dh);
  }

  private drawLanternGlow(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const flicker = 1 + Math.sin(time * 4.8) * 0.022 + Math.sin(time * 11.7) * 0.01;
    const outerR = 250 * flicker;
    const grad = ctx.createRadialGradient(player.x, player.y, 16, player.x, player.y, outerR);
    grad.addColorStop(0, 'rgba(235, 166, 92, 0.19)');
    grad.addColorStop(0.45, 'rgba(218, 128, 56, 0.08)');
    grad.addColorStop(1, 'rgba(218, 128, 56, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(player.x, player.y, outerR, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawMenuAmbientShadows(
    ctx: CanvasRenderingContext2D,
    player: Player,
    time: number
  ): void {
    const swarmerSheet = this.assets.get('enemySwarmerSheet');
    ctx.save();
    for (let i = 0; i < this.menuShadows.length; i++) {
      const b = this.menuShadows[i];
      const a = b.angle + time * b.speed;
      const sx = player.x + Math.cos(a) * b.dist;
      const sy = player.y + Math.sin(a) * (b.dist * 0.68);
      const heading = a + (b.speed >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(heading);
      ctx.scale(b.scale, b.scale);
      ctx.globalAlpha = 0.28;
      if (swarmerSheet) {
        const frame = Math.floor(time * 7 + b.phase) % 4;
        ctx.drawImage(swarmerSheet, frame * 128, 0, 128, 128, -22, -22, 44, 44);
      } else {
        ctx.fillStyle = PALETTE.ink;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Subtle, short-lived insect death stains (low opacity so they never resemble living enemies).
   */
  private drawFloorDecals(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    particles: ParticleSystem
  ): void {
    for (let i = 0; i < particles.decals.length; i++) {
      const d = particles.decals[i];
      if (!camera.isPointVisible(d.x, d.y, d.radius + 16)) continue;
      const lifeRatio = clamp(d.lifetime / Math.max(0.1, d.maxLifetime), 0, 1);
      // Fast smooth fade out and very subtle peak opacity (<= 0.24)
      const alpha = lifeRatio * lifeRatio * 0.24;
      if (alpha < 0.015) continue;

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.ichorColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius * 0.85, d.radius * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();

      for (let b = 0; b < d.blobs.length; b++) {
        const blob = d.blobs[b];
        ctx.beginPath();
        ctx.arc(blob.ox, blob.oy, blob.r, 0, Math.PI * 2);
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
    const puddleImg = this.assets.get('acidPuddle');
    for (let i = 0; i < puddles.length; i++) {
      const p = puddles[i];
      if (!camera.isPointVisible(p.x, p.y, p.radius + 18)) continue;

      const lifeRatio = clamp(p.lifetime / p.maxLifetime, 0, 1);
      const shrink = 0.45 + 0.55 * Math.sqrt(lifeRatio);
      const fade = Math.min(1, lifeRatio * 3.0);
      const r = p.radius * shrink;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.seed);
      ctx.globalAlpha = 0.84 * fade;

      if (puddleImg) {
        const size = r * 2.28;
        ctx.drawImage(puddleImg, -size * 0.5, -size * 0.5, size, size);
      } else {
        ctx.fillStyle = PALETTE.venomDark;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Tiny lively bubbling acid pops
      ctx.strokeStyle = PALETTE.venomBright;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.62 * fade;
      for (let b = 0; b < 3; b++) {
        const cycle = (time * 1.6 + p.seed + b * 0.37) % 1;
        const bx = Math.cos(p.seed + b * 2.2) * r * 0.42;
        const by = Math.sin(p.seed + b * 2.2) * r * 0.36;
        ctx.beginPath();
        ctx.arc(bx, by, 1.3 + cycle * 3.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * Dash Ember Wake: cracked glowing molten basalt fissures on the floor (ZERO blurry orange rectangles).
   */
  private drawFirePatches(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    firePatches: FirePatch[],
    time: number
  ): void {
    const fissureImg = this.assets.get('emberFissure');
    for (let i = 0; i < firePatches.length; i++) {
      const fp = firePatches[i];
      if (!camera.isPointVisible(fp.x, fp.y, fp.radius + 24)) continue;

      const lifeRatio = clamp(fp.lifetime / fp.maxLifetime, 0, 1);
      const fade = Math.min(1, lifeRatio * 2.8);
      const pulse = 0.94 + Math.sin(time * 14 + fp.seed) * 0.06;
      const size = fp.radius * 2.35 * pulse;

      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(fp.seed);

      if (fissureImg) {
        // Cracked dark basalt floor fissure with glowing molten lava crevices
        ctx.globalAlpha = 0.92 * fade;
        ctx.drawImage(fissureImg, -size * 0.5, -size * 0.5, size, size);

        // Subtle warm heat-shimmer core glow inside the cracks only
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (0.24 + Math.sin(time * 18 + fp.seed) * 0.08) * fade;
        const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, fp.radius * 0.72);
        coreGrad.addColorStop(0, 'rgba(255, 198, 96, 0.9)');
        coreGrad.addColorStop(0.6, 'rgba(230, 108, 28, 0.35)');
        coreGrad.addColorStop(1, 'rgba(230, 108, 28, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, fp.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Fallback jagged glowing crack lines (never a blurry rectangle)
        ctx.strokeStyle = `rgba(245, 181, 93, ${0.85 * fade})`;
        ctx.lineWidth = 2.2;
        for (let k = 0; k < 5; k++) {
          const a = fp.seed + (k / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * fp.radius * 0.8, Math.sin(a) * fp.radius * 0.8);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  private drawPendingBurrows(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    burrows: PendingBurrow[],
    time: number
  ): void {
    for (let i = 0; i < burrows.length; i++) {
      const b = burrows[i];
      if (!camera.isPointVisible(b.x, b.y, 64)) continue;

      const def = ENEMIES[b.archetype];
      const prog = clamp(b.elapsed / b.duration, 0, 1);
      const ease = 1 - Math.pow(1 - prog, 2);
      const baseR = def.radius * (b.archetype === 'charger' ? 1.2 : 1.12);
      const holeR = Math.max(4, baseR * (0.35 + 0.65 * ease));
      const pulse = 0.65 + Math.sin(time * 24 + b.seed) * 0.35;

      ctx.save();
      ctx.translate(b.x, b.y);

      if (prog > 0.62) {
        const j = (prog - 0.62) * 5;
        ctx.translate((Math.random() - 0.5) * j, (Math.random() - 0.5) * j);
      }

      ctx.strokeStyle = def.accentColor;
      ctx.globalAlpha = 0.28 + prog * 0.52;
      ctx.lineWidth = b.archetype === 'charger' ? 2.4 : 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * (1.42 - 0.32 * prog), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.globalAlpha = 0.88;
      const crackCount = b.archetype === 'charger' ? 7 : 5;
      for (let c = 0; c < crackCount; c++) {
        const a = b.seed + (c / crackCount) * Math.PI * 2;
        const len = baseR * (0.7 + 0.85 * ease);
        const midX = Math.cos(a + 0.18) * (len * 0.52);
        const midY = Math.sin(a + 0.18) * (len * 0.52);
        const endX = Math.cos(a) * len;
        const endY = Math.sin(a) * len;

        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(midX, midY);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        ctx.strokeStyle = def.accentColor;
        ctx.globalAlpha = (0.38 + prog * 0.62) * pulse;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.globalAlpha = 0.88;
      }

      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = b.seed + (k / 8) * Math.PI * 2;
        const rad = holeR * (k % 2 === 0 ? 1.05 : 0.78);
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad * 0.8;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = PALETTE.wallRockHighlight;
      ctx.stroke();

      ctx.fillStyle = def.accentColor;
      ctx.globalAlpha = 0.42 + prog * 0.58;
      ctx.beginPath();
      ctx.ellipse(0, 0, holeR * 0.45 * prog, holeR * 0.25 * prog, 0, 0, Math.PI * 2);
      ctx.fill();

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
      const laneW = e.radius * 1.65;
      const len = e.telegraphLength;
      const prog = e.telegraphProgress;
      const pulse = 0.72 + Math.sin(time * 30) * 0.28;

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(angle);

      ctx.fillStyle = `rgba(196, 40, 60, ${0.12 + prog * 0.14})`;
      ctx.fillRect(0, -laneW * 0.5, len, laneW);

      ctx.fillStyle = `rgba(196, 40, 60, ${0.22 + prog * 0.28})`;
      ctx.fillRect(0, -laneW * 0.5, len * prog, laneW);

      const scratchOffsets = [-laneW * 0.48, 0, laneW * 0.48];
      for (let s = 0; s < scratchOffsets.length; s++) {
        const sy = scratchOffsets[s];
        const isCenter = s === 1;
        ctx.strokeStyle = isCenter
          ? `rgba(232, 77, 94, ${(0.35 + prog * 0.55) * pulse})`
          : `rgba(196, 40, 60, ${(0.62 + prog * 0.35) * pulse})`;
        ctx.lineWidth = isCenter ? 1.4 : 2.3;
        ctx.beginPath();
        ctx.moveTo(8, sy);
        const segs = 10;
        for (let k = 1; k <= segs; k++) {
          const x = (k / segs) * len;
          const jag = Math.sin(k * 4.7 + s * 2.1) * (isCenter ? 2.4 : 1.7);
          ctx.lineTo(x, sy + jag);
        }
        ctx.stroke();
      }

      ctx.strokeStyle = `rgba(232, 222, 200, ${0.42 + prog * 0.45})`;
      ctx.lineWidth = 2;
      for (let d = 52; d < len - 24; d += 72) {
        const shift = (time * 115) % 72;
        const cx = ((d + shift) % (len - 24)) + 14;
        ctx.beginPath();
        ctx.moveTo(cx - 8, -9);
        ctx.lineTo(cx + 4, 0);
        ctx.lineTo(cx - 8, 9);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  /**
   * Warm radiant glowing XP light shards with satisfying magnetic golden pull trails.
   */
  private drawXpGems(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    gems: XpGem[],
    time: number
  ): void {
    const shardImg = this.assets.get('xpShard');

    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      if (!g.alive || !camera.isPointVisible(g.x, g.y, 32)) continue;

      const bob = Math.sin(time * 5.2 + g.bobOffset) * 2.4;
      const gy = g.y + bob;
      const tierScale = g.tier === 'large' ? 1.38 : g.tier === 'medium' ? 1.12 : 0.9;
      const glowPulse = 0.85 + Math.sin(time * 7 + g.bobOffset) * 0.15;

      ctx.save();

      // Magnetic warm light ribbon trail when shard zips into the Hunter
      if (g.magnetized) {
        const speed = Math.hypot(g.vx, g.vy);
        if (speed > 40) {
          const tailLen = Math.min(28, speed * 0.045);
          const nx = g.vx / speed;
          const ny = g.vy / speed;
          const grad = ctx.createLinearGradient(g.x, gy, g.x - nx * tailLen, gy - ny * tailLen);
          grad.addColorStop(0, 'rgba(255, 220, 130, 0.72)');
          grad.addColorStop(1, 'rgba(230, 148, 48, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 3.2 * tierScale;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(g.x, gy);
          ctx.lineTo(g.x - nx * tailLen, gy - ny * tailLen);
          ctx.stroke();
        }
      }

      ctx.translate(g.x, gy);

      // Warm golden-amber luminous aura (soft and inviting against dark basalt stone)
      const haloR = 15 * tierScale * glowPulse;
      const aura = ctx.createRadialGradient(0, 0, 1.5, 0, 0, haloR);
      aura.addColorStop(0, g.tier === 'large' ? 'rgba(255, 224, 140, 0.58)' : 'rgba(255, 206, 108, 0.44)');
      aura.addColorStop(0.55, 'rgba(235, 146, 46, 0.18)');
      aura.addColorStop(1, 'rgba(235, 146, 46, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fill();

      if (shardImg) {
        const drawSize = 21 * tierScale;
        ctx.rotate(Math.sin(time * 2.6 + g.bobOffset) * 0.18);
        ctx.drawImage(shardImg, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
      } else {
        ctx.fillStyle = PALETTE.emberBright;
        ctx.beginPath();
        ctx.arc(0, 0, g.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    const bodySheet = this.assets.get('playerBodySheet');
    const chargerSheet = this.assets.get('enemyChargerSheet');

    for (let i = 0; i < particles.afterimages.length; i++) {
      const a = particles.afterimages[i];
      const ratio = clamp(a.lifetime / a.maxLifetime, 0, 1);

      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.angle);
      ctx.globalAlpha = ratio * 0.28;

      if (a.kind === 'player' && bodySheet) {
        ctx.drawImage(bodySheet, 0, 0, 128, 128, -26, -26, 52, 52);
      } else if (a.kind === 'charger' && chargerSheet) {
        ctx.drawImage(chargerSheet, 0, 0, 192, 192, -46, -46, 92, 92);
      } else {
        ctx.fillStyle = a.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, a.radius * 1.1, a.radius * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * Renders all 3 subterranean insects from their hand-inked 4-frame walk-cycle sprite sheets
   * with clear floor separation shadows and crisp hit-flash silhouettes.
   */
  private drawEnemies(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    enemies: Enemy[],
    time: number
  ): void {
    const swarmerSheet = this.assets.get('enemySwarmerSheet');
    const chargerSheet = this.assets.get('enemyChargerSheet');
    const spitterSheet = this.assets.get('enemySpitterSheet');

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || !camera.isPointVisible(e.x, e.y, e.radius + 48)) continue;

      const flash = e.hitFlashTimer > 0;
      const squash = e.squashTimer > 0 ? 1 + (e.squashTimer / 0.11) * 0.16 : 1;

      ctx.save();
      ctx.translate(e.x, e.y);

      // Ground drop shadow + subtle dark rim contrast pad so chitin reads cleanly off dark stone
      ctx.fillStyle = 'rgba(3, 2, 3, 0.68)';
      ctx.beginPath();
      ctx.ellipse(2, e.radius * 0.42, e.radius * 1.18, e.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle atmospheric threat glow for charging Goliath or aiming Venom Tick
      if (e.archetype === 'charger' && (e.state === 'windup' || e.state === 'charge')) {
        const shake = e.state === 'windup' ? 1.5 + e.telegraphProgress * 2.5 : 0;
        if (shake > 0) {
          ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        }
        const g = ctx.createRadialGradient(0, 0, 6, 0, 0, e.radius * 1.65);
        g.addColorStop(0, 'rgba(232, 77, 94, 0.32)');
        g.addColorStop(1, 'rgba(232, 77, 94, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 1.65, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.archetype === 'spitter' && e.spitChargeRatio > 0.08) {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, e.radius * 1.5);
        g.addColorStop(0, `rgba(164, 199, 114, ${0.32 * e.spitChargeRatio})`);
        g.addColorStop(1, 'rgba(164, 199, 114, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.rotate(e.facingAngle);
      ctx.scale(squash, 1 / squash);

      // Select crisp 4-frame walk-cycle sprite frame driven by real movement stride phase
      const frame = Math.abs(Math.floor((e.animPhase / (Math.PI * 2)) * 4)) % 4;

      if (e.archetype === 'swarmer' && swarmerSheet) {
        const drawSize = 52;
        this.drawSpriteFrameWithFlash(
          ctx,
          swarmerSheet,
          frame * 128,
          0,
          128,
          128,
          -drawSize * 0.5,
          -drawSize * 0.5,
          drawSize,
          drawSize,
          flash
        );
      } else if (e.archetype === 'charger' && chargerSheet) {
        const drawSize = 96;
        this.drawSpriteFrameWithFlash(
          ctx,
          chargerSheet,
          frame * 192,
          0,
          192,
          192,
          -drawSize * 0.5,
          -drawSize * 0.5,
          drawSize,
          drawSize,
          flash
        );
      } else if (e.archetype === 'spitter' && spitterSheet) {
        const pulseScale = 1 + e.spitChargeRatio * 0.14 + Math.sin(time * 6 + e.weaveSeed) * 0.025;
        const drawSize = 62 * pulseScale;
        this.drawSpriteFrameWithFlash(
          ctx,
          spitterSheet,
          frame * 128,
          0,
          128,
          128,
          -drawSize * 0.5,
          -drawSize * 0.5,
          drawSize,
          drawSize,
          flash
        );

        // Glowing venom droplet charging at mouth right before firing
        if (!flash && e.spitChargeRatio > 0.12) {
          ctx.fillStyle = PALETTE.venomBright;
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(e.radius * 1.15, 0, 2.2 + e.spitChargeRatio * 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // Minimal safe fallback while PNGs decode
        ctx.fillStyle = flash ? PALETTE.boneHighlight : e.def.plateColor;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();

      // Subtle engraved shell-integrity bar on damaged Horned Goliath / Venom Tick
      if (e.hp < e.maxHp && e.archetype !== 'swarmer') {
        const bw = e.radius * 1.9;
        const bh = 4;
        const bx = -bw * 0.5;
        const by = -e.radius - 16;
        ctx.fillStyle = 'rgba(7, 5, 6, 0.92)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = e.def.accentColor;
        ctx.fillRect(bx, by, bw * (e.hp / e.maxHp), bh);
      }

      ctx.restore();
    }
  }

  /**
   * Top-Down Armored Hunter Warrior (v0.3 — zero worm silhouette!):
   * 1. Heavy tattered triangular woven cloak anchored to broad shoulders & billowing naturally behind.
   * 2. Broad-shouldered armored chitin pauldrons + horned bone skull mask (4-frame stride sheet).
   * 3. Curved bone-and-iron scythe-needle blade held visibly in hand, swinging through sharp fast arcs.
   */
  private drawPlayer(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const r = player.radius;
    const flash = player.hitFlashTimer > 0;
    const invulnBlink =
      !player.isDashing && player.invulnTimer > 0 && Math.floor(time * 22) % 2 === 0;

    const cloakSheet = this.assets.get('playerCloakSheet');
    const bodySheet = this.assets.get('playerBodySheet');
    const weaponImg = this.assets.get('playerWeapon');

    ctx.save();
    ctx.translate(player.x, player.y);

    // Subtle ground Dash cooldown arc under feet (only while recharging)
    if (player.dashCooldownRatio < 1) {
      ctx.strokeStyle = 'rgba(232, 222, 200, 0.14)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 5, r + 14, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.ember;
      ctx.beginPath();
      ctx.arc(
        0,
        5,
        r + 14,
        Math.PI * 0.2,
        Math.PI * 0.2 + Math.PI * 0.6 * player.dashCooldownRatio
      );
      ctx.stroke();
    }

    // Ground drop shadow beneath warrior & cape
    ctx.fillStyle = 'rgba(3, 2, 3, 0.66)';
    ctx.beginPath();
    ctx.ellipse(2, r * 0.52, r * 1.4, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle crisp bone/ember ring during dash i-frames
    if (player.isDashing || player.invulnTimer > 0.14) {
      ctx.strokeStyle =
        player.emberWakeStacks > 0 && player.isDashing
          ? 'rgba(230, 138, 46, 0.84)'
          : 'rgba(232, 222, 200, 0.7)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (invulnBlink) {
      ctx.globalAlpha = 0.54;
    }

    // 1. Heavy tattered triangular cloth cloak draped behind broad shoulders (4-frame animated billow)
    if (cloakSheet) {
      ctx.save();
      ctx.rotate(player.cloakAngle);
      const cloakFrame = Math.abs(Math.floor(player.cloakPhase)) % 4;
      const dashStretchX = player.isDashing ? 1.24 : 1.0;
      const dashSquashY = player.isDashing ? 0.9 : 1.0;
      ctx.scale(dashStretchX, dashSquashY);
      const cloakSize = 68;
      // Right anchor of cloak sits directly tucked beneath the broad armored shoulders
      this.drawSpriteFrameWithFlash(
        ctx,
        cloakSheet,
        cloakFrame * 128,
        0,
        128,
        128,
        -cloakSize + 12,
        -cloakSize * 0.5,
        cloakSize,
        cloakSize,
        flash
      );
      ctx.restore();
    }

    // 2. Curved Scythe-Needle Weapon held in the Hunter's right gauntlet & swinging on attack!
    if (weaponImg) {
      ctx.save();
      let swingOffset = 0;
      if (player.weaponSwingTimer > 0) {
        const prog = 1 - player.weaponSwingTimer / player.weaponSwingDuration;
        // Snappy ease-out cleave sweep across 136 degrees
        const eased = 1 - Math.pow(1 - prog, 2.4);
        swingOffset = player.weaponSwingDir * (-1.18 + eased * 2.36);
      } else {
        // Poised ready-stance slight angle with calm breathing sway
        swingOffset = 0.32 + Math.sin(time * 3.2) * 0.04;
      }

      const handAngle = player.hasTarget ? player.aimAngle : player.facingAngle;
      ctx.rotate(handAngle);
      // Anchor hilt right in the Hunter's right armored gauntlet
      const gripX = 11 - player.muzzleRecoil * 3;
      const gripY = 19;
      ctx.translate(gripX, gripY);
      ctx.rotate(swingOffset);

      // Flip vertically on backhand swings so curved razor edge leads the slash!
      if (player.weaponSwingTimer > 0 && player.weaponSwingDir < 0) {
        ctx.scale(1, -1);
      }

      const wW = 50;
      const wH = 25;
      ctx.drawImage(weaponImg, -8, -wH * 0.5, wW, wH);
      ctx.restore();
    }

    // 3. Broad-shouldered armored Hunter body + horned bone mask (4-frame walk-cycle sheet)
    ctx.save();
    ctx.rotate(player.facingAngle);
    if (bodySheet) {
      const bodyFrame = player.isMoving
        ? Math.abs(Math.floor((player.walkPhase / (Math.PI * 2)) * 4)) % 4
        : 0;
      const bodySize = 64;
      this.drawSpriteFrameWithFlash(
        ctx,
        bodySheet,
        bodyFrame * 128,
        0,
        128,
        128,
        -bodySize * 0.5,
        -bodySize * 0.5,
        bodySize,
        bodySize,
        flash
      );
    } else {
      ctx.fillStyle = flash ? '#ffffff' : PALETTE.bone;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  }

  private drawOrbitalWisps(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const count = player.orbitalCount;
    const orbitR = ORBITAL_WISP_CONFIG.orbitRadius;
    const sickleImg = this.assets.get('orbitalSickle');

    ctx.save();
    for (let i = 0; i < count; i++) {
      const a = player.orbitalAngle + (i * Math.PI * 2) / count;
      const ox = player.x + Math.cos(a) * orbitR;
      const oy = player.y + Math.sin(a) * orbitR;

      // Subtle warm crescent motion trail
      ctx.strokeStyle = 'rgba(230, 138, 46, 0.34)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(player.x, player.y, orbitR, a - 0.42, a);
      ctx.stroke();

      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(a + Math.PI * 0.5 + time * 4.2);

      if (sickleImg) {
        const s = 32;
        ctx.drawImage(sickleImg, -s * 0.5, -s * 0.5, s, s);
      } else {
        ctx.fillStyle = PALETTE.boneHighlight;
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Hand-inked curved blade slash crescent smear synchronized with each strike.
   */
  private drawSlashArcs(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    const slashImg = this.assets.get('slashArc');

    for (let i = 0; i < particles.slashArcs.length; i++) {
      const sl = particles.slashArcs[i];
      const ratio = clamp(sl.lifetime / sl.maxLifetime, 0, 1);

      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.scale(1.0 + (1 - ratio) * 0.16, sl.flip);
      ctx.globalAlpha = clamp(ratio * 1.15, 0, 0.94);

      if (slashImg) {
        const size = sl.radius * 2.55;
        ctx.drawImage(slashImg, -size * 0.38, -size * 0.5, size, size);
      } else {
        ctx.strokeStyle = sl.color;
        ctx.lineWidth = 3.2 * ratio;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-10, 0, sl.radius, -0.85, 0.85);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawProjectiles(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    projectiles: Projectile[],
    time: number
  ): void {
    const needleImg = this.assets.get('projectileNeedle');
    const venomImg = this.assets.get('projectileVenom');

    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p.alive || !camera.isPointVisible(p.x, p.y, 40)) continue;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      if (p.owner === 'player') {
        const tailLen = p.pierceRemaining > 0 ? 30 : 22;
        const grad = ctx.createLinearGradient(-tailLen, 0, 4, 0);
        grad.addColorStop(0, 'rgba(230, 138, 46, 0)');
        grad.addColorStop(0.65, 'rgba(245, 181, 93, 0.62)');
        grad.addColorStop(1, 'rgba(247, 240, 226, 0.9)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = p.pierceRemaining > 0 ? 3.0 : 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-tailLen, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();

        if (needleImg) {
          const w = p.pierceRemaining > 0 ? 36 : 30;
          const h = p.pierceRemaining > 0 ? 12 : 10;
          ctx.drawImage(needleImg, -w * 0.45, -h * 0.5, w, h);
        } else {
          ctx.fillStyle = p.colorCore;
          ctx.beginPath();
          ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const wobble = 1 + Math.sin(time * 22 + p.x * 0.1) * 0.08;
        ctx.scale(wobble, 1 / wobble);
        if (venomImg) {
          ctx.drawImage(venomImg, -16, -12, 32, 24);
        } else {
          ctx.fillStyle = PALETTE.venom;
          ctx.beginPath();
          ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (let i = 0; i < particles.shockwaves.length; i++) {
      const s = particles.shockwaves[i];
      const alpha = clamp(s.lifetime / s.maxLifetime, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha * 0.68;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(1, s.lineWidth * alpha);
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
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === 'ember_spark') {
        // Sharp small rising fire ember streak with hot white-gold head (zero blurry smudge)
        const len = p.size * 3.1 * (0.45 + 0.55 * p.alpha);
        const thick = p.size * 0.48;
        ctx.beginPath();
        ctx.moveTo(len * 0.6, 0);
        ctx.lineTo(-len * 0.5, -thick);
        ctx.lineTo(-len * 0.85, 0);
        ctx.lineTo(-len * 0.5, thick);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'spark') {
        ctx.fillRect(-p.size * 1.45, -p.size * 0.32, p.size * 2.9, p.size * 0.64);
      } else if (p.shape === 'shard' || p.shape === 'pebble') {
        ctx.beginPath();
        ctx.moveTo(p.size, 0);
        ctx.lineTo(-p.size * 0.65, -p.size * 0.68);
        ctx.lineTo(-p.size * 0.45, p.size * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawSpores(ctx: CanvasRenderingContext2D, camera: Camera, time: number): void {
    for (let i = 0; i < this.spores.length; i++) {
      const sp = this.spores[i];
      const sx =
        (((sp.x + sp.vx * time) % ARENA_CONFIG.width) + ARENA_CONFIG.width) % ARENA_CONFIG.width;
      const sy =
        (((sp.y + sp.vy * time) % ARENA_CONFIG.height) + ARENA_CONFIG.height) % ARENA_CONFIG.height;
      if (!camera.isPointVisible(sx, sy, 20)) continue;

      const twinkle = 0.34 + Math.sin(time * 2.0 + sp.phase) * 0.32;
      ctx.save();
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sx, sy, sp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < particles.floatingTexts.length; i++) {
      const ft = particles.floatingTexts[i];
      const ratio = clamp(ft.lifetime / ft.maxLifetime, 0, 1);
      const pop = ratio > 0.82 ? 1 + (1 - ratio) * 1.6 : 1;
      const fontSize = Math.round(14 * ft.scale * pop);

      ctx.globalAlpha = clamp(ratio * 1.9, 0, 1);
      ctx.font = `700 ${fontSize}px "Cairo", sans-serif`;
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(9, 7, 8, 0.94)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }

    ctx.restore();
  }

  private drawVignette(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    damageAlpha: number
  ): void {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const outerR = Math.hypot(cx, cy);
    const grad = ctx.createRadialGradient(cx, cy, outerR * 0.45, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(7, 5, 6, 0.68)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (damageAlpha > 0.01) {
      const dmgGrad = ctx.createRadialGradient(cx, cy, outerR * 0.38, cx, cy, outerR);
      dmgGrad.addColorStop(0, 'rgba(196, 40, 60, 0)');
      dmgGrad.addColorStop(1, `rgba(196, 40, 60, ${damageAlpha * 0.56})`);
      ctx.fillStyle = dmgGrad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private drawTouchJoystick(ctx: CanvasRenderingContext2D, joy: TouchJoystickState): void {
    ctx.save();

    ctx.fillStyle = 'rgba(14, 12, 13, 0.48)';
    ctx.strokeStyle = 'rgba(232, 222, 200, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.maxRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(232, 222, 200, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.maxRadius - 8, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(
        joy.originX + Math.cos(a) * (joy.maxRadius - 6),
        joy.originY + Math.sin(a) * (joy.maxRadius - 6)
      );
      ctx.lineTo(
        joy.originX + Math.cos(a) * (joy.maxRadius + 2),
        joy.originY + Math.sin(a) * (joy.maxRadius + 2)
      );
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(230, 138, 46, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(joy.originX, joy.originY);
    ctx.lineTo(joy.currentX, joy.currentY);
    ctx.stroke();

    ctx.fillStyle = 'rgba(28, 23, 25, 0.9)';
    ctx.strokeStyle = PALETTE.bone;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(joy.currentX, joy.currentY, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.arc(joy.currentX, joy.currentY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
