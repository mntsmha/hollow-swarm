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

    // Procedural-legged insects & ~115ms directional death shatter animations
    this.drawEnemies(ctx, camera, world.enemies, world.time);
    this.drawEnemyDeathShatters(ctx, camera, world.particles);

    // Top-down armored Hunter (animated legs + Verlet cloak ribbon + anchored 3-phase scythe)
    this.drawPlayer(ctx, world.player, world.time);
    if (world.player.orbitalCount > 0) {
      this.drawOrbitalWisps(ctx, world.player, world.time);
    }

    // Tapered 180ms crescent blade slash smears & projectiles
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
   * Dash Ember Wake: continuous organic charred-earth scar with jagged branching ember fissures
   * and scattered glowing coals (zero repetitive orange circles in a straight line!).
   */
  private drawFirePatches(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    firePatches: FirePatch[],
    time: number
  ): void {
    if (firePatches.length === 0) return;

    // Group active patches by dash trailId so consecutive dash points weld into one continuous ground scar
    const trails = new Map<number, FirePatch[]>();
    for (let i = 0; i < firePatches.length; i++) {
      const fp = firePatches[i];
      if (!camera.isPointVisible(fp.x, fp.y, fp.radius + 54)) continue;
      let list = trails.get(fp.trailId);
      if (!list) {
        list = [];
        trails.set(fp.trailId, list);
      }
      list.push(fp);
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const nodes of trails.values()) {
      if (nodes.length === 0) continue;

      // 1. Continuous jagged blackened charcoal ground scar bed connecting the entire dash wake
      if (nodes.length >= 2) {
        let maxFade = 0;
        let avgR = 0;
        for (let i = 0; i < nodes.length; i++) {
          const lr = clamp(nodes[i].lifetime / nodes[i].maxLifetime, 0, 1);
          maxFade = Math.max(maxFade, Math.min(1, lr * 2.6));
          avgR += nodes[i].radius;
        }
        avgR /= nodes.length;

        ctx.save();
        ctx.globalAlpha = 0.66 * maxFade;
        ctx.strokeStyle = '#090605';
        ctx.lineWidth = avgR * 1.18;
        ctx.beginPath();
        ctx.moveTo(nodes[0].x, nodes[0].y);
        for (let i = 1; i < nodes.length; i++) {
          const prev = nodes[i - 1];
          const curr = nodes[i];
          const mx = (prev.x + curr.x) * 0.5 + Math.cos(curr.seed) * 6;
          const my = (prev.y + curr.y) * 0.5 + Math.sin(curr.seed) * 6;
          ctx.quadraticCurveTo(mx, my, curr.x, curr.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 2. Irregular jagged scorched basalt patches around each node (non-circular polygons)
      for (let i = 0; i < nodes.length; i++) {
        const fp = nodes[i];
        const lifeRatio = clamp(fp.lifetime / fp.maxLifetime, 0, 1);
        const fade = Math.min(1, lifeRatio * 2.5);

        ctx.save();
        ctx.translate(fp.x, fp.y);
        ctx.globalAlpha = 0.72 * fade;
        ctx.fillStyle = '#0c0807';
        ctx.beginPath();
        for (let p = 0; p < fp.charContour.length; p++) {
          const pt = fp.charContour[p];
          if (p === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.closePath();
        ctx.fill();

        // Subtle heat-scorched soot rim
        ctx.strokeStyle = 'rgba(46, 22, 12, 0.58)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Continuous jagged molten magma fracture spine connecting consecutive dash points
      if (nodes.length >= 2) {
        const drawSpinePath = () => {
          ctx.beginPath();
          ctx.moveTo(nodes[0].x, nodes[0].y);
          for (let i = 1; i < nodes.length; i++) {
            const a = nodes[i - 1];
            const b = nodes[i];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const perpX = -dy * 0.22;
            const perpY = dx * 0.22;
            const j1 = Math.sin(a.seed * 3.1) * 0.65;
            const j2 = Math.cos(b.seed * 2.7) * 0.65;
            ctx.lineTo(a.x + dx * 0.34 + perpX * j1, a.y + dy * 0.34 + perpY * j1);
            ctx.lineTo(a.x + dx * 0.68 + perpX * j2, a.y + dy * 0.68 + perpY * j2);
            ctx.lineTo(b.x, b.y);
          }
        };

        let avgLife = 0;
        for (let i = 0; i < nodes.length; i++) {
          avgLife += clamp(nodes[i].lifetime / nodes[i].maxLifetime, 0, 1);
        }
        avgLife /= nodes.length;
        const fade = Math.min(1, avgLife * 2.6);
        const flicker = 0.85 + Math.sin(time * 13 + nodes[0].seed) * 0.15;

        ctx.save();
        drawSpinePath();
        ctx.strokeStyle = `rgba(176, 52, 12, ${0.3 * fade * flicker})`;
        ctx.lineWidth = 7.4;
        ctx.stroke();

        ctx.strokeStyle = `rgba(236, 118, 28, ${0.84 * fade * flicker})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        if (avgLife > 0.24) {
          ctx.strokeStyle = `rgba(255, 224, 148, ${0.86 * clamp((avgLife - 0.18) * 1.4, 0, 1) * flicker})`;
          ctx.lineWidth = 1.0;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Organic branching lava cracks & glowing angular ember coals at each patch
      for (let i = 0; i < nodes.length; i++) {
        const fp = nodes[i];
        const lifeRatio = clamp(fp.lifetime / fp.maxLifetime, 0, 1);
        const fade = Math.min(1, lifeRatio * 2.6);
        const heat = clamp(lifeRatio * 1.25, 0, 1);

        ctx.save();
        ctx.translate(fp.x, fp.y);

        for (let c = 0; c < fp.cracks.length; c++) {
          const crack = fp.cracks[c];
          const pulse = 0.78 + Math.sin(time * 11 + crack.phase) * 0.22;
          const pts = crack.pts;
          if (pts.length < 2) continue;

          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let k = 1; k < pts.length; k++) {
            ctx.lineTo(pts[k].x, pts[k].y);
          }

          // Outer subtle scorched heat bleed
          ctx.strokeStyle = `rgba(176, 50, 12, ${0.24 * fade * pulse})`;
          ctx.lineWidth = crack.width * 3.1;
          ctx.stroke();

          // Crisp glowing molten crevice
          ctx.strokeStyle = `rgba(238, 122, 32, ${0.82 * fade * pulse})`;
          ctx.lineWidth = crack.width * 1.1;
          ctx.stroke();

          // Hairline hot gold core while fresh
          if (heat > 0.3) {
            ctx.strokeStyle = `rgba(255, 228, 156, ${0.82 * (heat - 0.24) * pulse})`;
            ctx.lineWidth = Math.max(0.65, crack.width * 0.45);
            ctx.stroke();
          }
        }

        // Irregular angular glowing charcoal coal flecks (cools from gold -> crimson -> soot)
        for (let k = 0; k < fp.coals.length; k++) {
          const coal = fp.coals[k];
          const glow = 0.55 + Math.sin(time * 9.5 + coal.phase) * 0.45;
          ctx.save();
          ctx.translate(coal.x, coal.y);
          ctx.rotate(coal.rot);
          ctx.globalAlpha = fade * (0.58 + 0.42 * glow);
          ctx.fillStyle =
            heat > 0.58 && glow > 0.65
              ? '#ffd67d'
              : heat > 0.3
                ? '#e67522'
                : '#963112';
          ctx.beginPath();
          ctx.moveTo(-coal.rx, 0);
          ctx.lineTo(-coal.rx * 0.2, -coal.ry);
          ctx.lineTo(coal.rx, -coal.ry * 0.25);
          ctx.lineTo(coal.rx * 0.35, coal.ry);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();
      }
    }

    ctx.restore();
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
   * Renders all 3 subterranean insects with procedural articulated scuttling legs underneath
   * clean hand-inked carapace bodies, velocity-synced gait sway, Charger backstep/charge/brake
   * kinematics, and Spitter venom-sac inflation + firing recoil.
   */
  private drawEnemies(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    enemies: Enemy[],
    time: number
  ): void {
    const swarmerBody = this.assets.get('enemySwarmerBody');
    const chargerBody = this.assets.get('enemyChargerBody');
    const spitterBody = this.assets.get('enemySpitterBody');
    const swarmerFallback = this.assets.get('enemySwarmerSheet');
    const chargerFallback = this.assets.get('enemyChargerSheet');
    const spitterFallback = this.assets.get('enemySpitterSheet');

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || !camera.isPointVisible(e.x, e.y, e.radius + 54)) continue;

      const flash = e.hitFlashTimer > 0;
      const hitSquash = e.squashTimer > 0 ? (e.squashTimer / 0.11) * 0.16 : 0;
      const breath = Math.sin(time * 4.4 + e.weaveSeed) * 0.028;

      ctx.save();
      ctx.translate(e.x, e.y);

      // Ground drop shadow + subtle dark contrast pad so chitin reads cleanly off dark basalt
      ctx.fillStyle = 'rgba(3, 2, 3, 0.66)';
      ctx.beginPath();
      ctx.ellipse(2, e.radius * 0.44, e.radius * 1.24, e.radius * 0.76, 0, 0, Math.PI * 2);
      ctx.fill();

      // Atmospheric threat glow for charging Goliath or aiming Venom Tick
      if (e.archetype === 'charger' && (e.state === 'windup' || e.state === 'charge')) {
        const shake = e.state === 'windup' ? 1.8 + e.telegraphProgress * 3.8 : 0;
        if (shake > 0) {
          ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        }
        const g = ctx.createRadialGradient(0, 0, 6, 0, 0, e.radius * 1.75);
        g.addColorStop(0, `rgba(232, 77, 94, ${0.24 + e.telegraphProgress * 0.24})`);
        g.addColorStop(1, 'rgba(232, 77, 94, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 1.75, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.archetype === 'spitter' && e.spitChargeRatio > 0.08) {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, e.radius * 1.6);
        g.addColorStop(0, `rgba(164, 199, 114, ${0.36 * e.spitChargeRatio})`);
        g.addColorStop(1, 'rgba(164, 199, 114, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Compute archetype-specific physical body kinematics
      let scaleX = 1 + hitSquash + breath;
      let scaleY = 1 - hitSquash * 0.85 - breath * 0.5;
      let yawWobble = 0;
      let localShiftX = 0;
      let localShiftY = 0;

      if (e.archetype === 'swarmer') {
        const speedAmp = clamp(e.moveSpeedRatio, 0.2, 1.3);
        yawWobble = Math.sin(e.animPhase * 1.15 + e.weaveSeed) * 0.16 * speedAmp;
        localShiftY = Math.cos(e.animPhase * 1.15 + e.weaveSeed) * 1.8 * speedAmp;
      } else if (e.archetype === 'charger') {
        if (e.state === 'windup') {
          const p = e.telegraphProgress;
          scaleX *= 1 - 0.24 * p;
          scaleY *= 1 + 0.26 * p;
          localShiftX = -e.chargeBackstep * 6.5;
          yawWobble = Math.sin(time * 42 + e.weaveSeed) * 0.06 * p;
        } else if (e.state === 'charge') {
          scaleX *= 1.22;
          scaleY *= 0.84;
          localShiftX = 4;
        } else if (e.chargeBrakeTimer > 0) {
          const brake = clamp(e.chargeBrakeTimer / 0.36, 0, 1);
          scaleX *= 1 - 0.16 * brake;
          scaleY *= 1 + 0.17 * brake;
          localShiftX = 3 * brake;
        } else {
          // Heavy deliberate lumbering steps
          const stepBob = Math.sin(e.animPhase) * 0.055 * clamp(e.moveSpeedRatio, 0, 1);
          yawWobble = stepBob;
          localShiftY = Math.sin(e.animPhase) * 1.5 * clamp(e.moveSpeedRatio, 0, 1);
        }
      } else if (e.archetype === 'spitter') {
        const speedAmp = clamp(e.moveSpeedRatio, 0.15, 1.1);
        yawWobble = Math.sin(e.animPhase * 0.9 + e.weaveSeed) * 0.075 * speedAmp;
        if (e.spitRecoilTimer > 0) {
          const rec = Math.sin((e.spitRecoilTimer / 0.22) * Math.PI);
          localShiftX = -rec * 5.8;
          scaleX *= 1 - rec * 0.13;
          scaleY *= 1 + rec * 0.14;
        }
      }

      ctx.save();
      ctx.rotate(e.facingAngle + yawWobble);

      // 1. Procedural Articulated Scuttling Legs drawn underneath the carapace body
      this.drawInsectLegs(ctx, e, flash);

      ctx.translate(localShiftX, localShiftY);
      ctx.scale(scaleX, scaleY);

      // 2. Clean Hand-Inked Carapace Body (with Spitter independent venom-sac inflation!)
      if (e.archetype === 'swarmer' && swarmerBody) {
        const drawSize = 54;
        this.drawSpriteFrameWithFlash(
          ctx,
          swarmerBody,
          0,
          0,
          128,
          128,
          -drawSize * 0.5,
          -drawSize * 0.5,
          drawSize,
          drawSize,
          flash
        );
      } else if (e.archetype === 'charger' && chargerBody) {
        const drawSize = 98;
        this.drawSpriteFrameWithFlash(
          ctx,
          chargerBody,
          0,
          0,
          192,
          192,
          -drawSize * 0.5,
          -drawSize * 0.5,
          drawSize,
          drawSize,
          flash
        );
      } else if (e.archetype === 'spitter' && spitterBody) {
        const baseDraw = 64;
        const sacScaleX = 1 + e.spitSacInflate * 0.28 + Math.sin(time * 6.5 + e.weaveSeed) * 0.03;
        const sacScaleY = 1 + e.spitSacInflate * 0.36 + Math.sin(time * 6.5 + e.weaveSeed) * 0.035;

        // Rear glowing venom sac drawn independently from waist seam (sx=0..61) so it visibly inflates & contracts
        ctx.save();
        ctx.translate(-3, 0);
        ctx.scale(sacScaleX, sacScaleY);
        const sacW = baseDraw * (61 / 128);
        this.drawSpriteFrameWithFlash(
          ctx,
          spitterBody,
          0,
          0,
          61,
          128,
          -sacW + 1.5,
          -baseDraw * 0.5,
          sacW,
          baseDraw,
          flash
        );

        // Pulsating pressurized bioluminescent glow inside the swollen venom sac before firing
        if (!flash && e.spitChargeRatio > 0.06) {
          const glowAlpha = 0.22 + e.spitChargeRatio * 0.45;
          const sacGlow = ctx.createRadialGradient(-12, 0, 2, -12, 0, 18);
          sacGlow.addColorStop(0, `rgba(218, 255, 130, ${glowAlpha})`);
          sacGlow.addColorStop(0.65, `rgba(148, 206, 72, ${glowAlpha * 0.5})`);
          sacGlow.addColorStop(1, 'rgba(148, 206, 72, 0)');
          ctx.fillStyle = sacGlow;
          ctx.beginPath();
          ctx.ellipse(-12, 0, 16, 13, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Front armored thorax, head, eyes, and mandibles (sx=56..128) cleanly overlapping waist seam
        const frontW = baseDraw * (72 / 128);
        this.drawSpriteFrameWithFlash(
          ctx,
          spitterBody,
          56,
          0,
          72,
          128,
          -4.5,
          -baseDraw * 0.5,
          frontW,
          baseDraw,
          flash
        );

        // Glowing venom glob gathering at jaws right before firing
        if (!flash && e.spitChargeRatio > 0.12) {
          ctx.fillStyle = PALETTE.venomBright;
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(e.radius * 1.18, 0, 2.2 + e.spitChargeRatio * 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (e.archetype === 'swarmer' && swarmerFallback) {
        this.drawSpriteFrameWithFlash(ctx, swarmerFallback, 0, 0, 128, 128, -26, -26, 52, 52, flash);
      } else if (e.archetype === 'charger' && chargerFallback) {
        this.drawSpriteFrameWithFlash(ctx, chargerFallback, 0, 0, 192, 192, -48, -48, 96, 96, flash);
      } else if (e.archetype === 'spitter' && spitterFallback) {
        this.drawSpriteFrameWithFlash(ctx, spitterFallback, 0, 0, 128, 128, -31, -31, 62, 62, flash);
      } else {
        ctx.fillStyle = flash ? PALETTE.boneHighlight : e.def.plateColor;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();

      // Engraved shell-integrity bar on damaged Horned Goliath / Venom Tick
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
   * Draws articulated 2-joint procedural scuttling insect legs synchronized to ground gait phase.
   */
  private drawInsectLegs(ctx: CanvasRenderingContext2D, e: Enemy, flash: boolean): void {
    const isCharger = e.archetype === 'charger';
    const isSpitter = e.archetype === 'spitter';

    // Leg mounts along local X (front -> rear) and natural reach/gait tuning per species
    const pairs = isCharger
      ? [
          { hipX: 11, hipY: 13, baseAngle: 0.78, femur: 13, tibia: 13, phase: 0 },
          { hipX: -2, hipY: 15, baseAngle: 1.52, femur: 14, tibia: 14, phase: Math.PI },
          { hipX: -16, hipY: 13, baseAngle: 2.28, femur: 13.5, tibia: 14, phase: 0.3 },
        ]
      : isSpitter
        ? [
            { hipX: 8, hipY: 7, baseAngle: 0.64, femur: 12.5, tibia: 13.5, phase: 0 },
            { hipX: 3, hipY: 8, baseAngle: 1.24, femur: 13.5, tibia: 14, phase: Math.PI },
            { hipX: -3, hipY: 8, baseAngle: 1.88, femur: 13.5, tibia: 14, phase: 0.45 },
            { hipX: -9, hipY: 7, baseAngle: 2.46, femur: 12.5, tibia: 13, phase: Math.PI + 0.45 },
          ]
        : [
            // Skitter Mite: 6 nimble rapid scuttling legs
            { hipX: 6, hipY: 7, baseAngle: 0.7, femur: 9.5, tibia: 10.5, phase: 0 },
            { hipX: -1, hipY: 8, baseAngle: 1.55, femur: 10.5, tibia: 11, phase: Math.PI },
            { hipX: -8, hipY: 7, baseAngle: 2.34, femur: 10, tibia: 11, phase: 0.25 },
          ];

    const speedAmp = clamp(0.28 + e.moveSpeedRatio * 0.85, 0.25, 1.35);
    const swingFreq = isCharger ? 1.0 : isSpitter ? 1.15 : 1.55;
    const baseSwingRad = isCharger
      ? e.state === 'windup'
        ? 0.28
        : e.state === 'charge'
          ? 0.56
          : 0.34
      : isSpitter
        ? 0.34
        : 0.46;

    const legStrokeOuter = PALETTE.ink;
    const legStrokeMid = flash
      ? PALETTE.boneHighlight
      : isCharger
        ? '#4c262d'
        : isSpitter
          ? '#343c2e'
          : '#693c28';
    const legStrokeHi = flash
      ? '#ffffff'
      : isCharger
        ? '#9d6c6a'
        : isSpitter
          ? '#70805e'
          : '#b47c5b';

    const outerW = isCharger ? 5.6 : isSpitter ? 3.2 : 3.5;
    const midW = isCharger ? 3.2 : isSpitter ? 1.7 : 1.9;
    const tipW = isCharger ? 2.1 : 1.25;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let side = -1; side <= 1; side += 2) {
      for (let p = 0; p < pairs.length; p++) {
        const leg = pairs[p];
        // Tripod gait: opposite side alternates phase by PI
        const gaitPhase = e.animPhase * swingFreq + leg.phase + (side === 1 ? Math.PI : 0);
        const swing = Math.sin(gaitPhase) * baseSwingRad * speedAmp;
        const lift = Math.max(0, Math.cos(gaitPhase)) * 0.16 * speedAmp;

        // Charger braces legs wide during windup, sweeps back during charge
        let postureShift = 0;
        if (isCharger && e.state === 'windup') {
          postureShift = -0.18 * e.telegraphProgress;
        } else if (isCharger && e.state === 'charge') {
          postureShift = 0.28;
        }

        const hipX = leg.hipX;
        const hipY = leg.hipY * side;

        const femurAngle = (leg.baseAngle + swing + postureShift) * side;
        const kneeX = hipX + Math.cos(femurAngle) * leg.femur * (1 + lift * 0.35);
        const kneeY = hipY + Math.sin(femurAngle) * leg.femur * (1 + lift * 0.35);

        // Tibia bends back slightly toward the rear for a natural arachnid/beetle stance
        const kneeBend = (0.42 - swing * 0.35 + (isSpitter ? 0.18 : 0)) * side;
        const tibiaAngle = femurAngle + kneeBend;
        const footX = kneeX + Math.cos(tibiaAngle) * leg.tibia;
        const footY = kneeY + Math.sin(tibiaAngle) * leg.tibia;

        // Crisp black ink outline
        ctx.strokeStyle = legStrokeOuter;
        ctx.lineWidth = outerW;
        ctx.beginPath();
        ctx.moveTo(hipX, hipY);
        ctx.lineTo(kneeX, kneeY);
        ctx.lineTo(footX, footY);
        ctx.stroke();

        // Armored chitin femur/tibia fill
        ctx.strokeStyle = legStrokeMid;
        ctx.lineWidth = midW;
        ctx.beginPath();
        ctx.moveTo(hipX, hipY);
        ctx.lineTo(kneeX, kneeY);
        ctx.lineTo(footX, footY);
        ctx.stroke();

        // Subtle chitin highlight on upper femur & knee joint
        ctx.strokeStyle = legStrokeHi;
        ctx.lineWidth = tipW;
        ctx.beginPath();
        ctx.moveTo(hipX + (kneeX - hipX) * 0.18, hipY + (kneeY - hipY) * 0.18);
        ctx.lineTo(kneeX, kneeY);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * Renders the ~115ms enemy death squash & carapace split shatter animation
   * so enemies break apart dramatically along the impact vector instead of vanishing in 1 frame.
   */
  private drawEnemyDeathShatters(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    particles: ParticleSystem
  ): void {
    const swarmerBody = this.assets.get('enemySwarmerBody');
    const chargerBody = this.assets.get('enemyChargerBody');
    const spitterBody = this.assets.get('enemySpitterBody');

    for (let i = 0; i < particles.deathShatters.length; i++) {
      const ds = particles.deathShatters[i];
      if (!camera.isPointVisible(ds.x, ds.y, ds.radius + 48)) continue;

      const prog = clamp(1 - ds.lifetime / ds.maxLifetime, 0, 1);
      const img =
        ds.archetype === 'charger'
          ? chargerBody
          : ds.archetype === 'spitter'
            ? spitterBody
            : swarmerBody;
      const srcSize = ds.archetype === 'charger' ? 192 : 128;
      const drawSize = ds.archetype === 'charger' ? 98 : ds.archetype === 'spitter' ? 64 : 54;

      ctx.save();
      ctx.translate(ds.x, ds.y);

      if (prog < 0.36) {
        // Phase A (0..40ms): Sudden bone-white impact crunch squashed along hit vector
        const t = prog / 0.36;
        const hitAngle = Math.atan2(ds.hitDirY, ds.hitDirX);
        ctx.rotate(hitAngle);
        ctx.scale(1 - 0.34 * t, 1 + 0.34 * t);
        ctx.rotate(ds.facingAngle - hitAngle);

        if (img) {
          this.drawSpriteFrameWithFlash(
            ctx,
            img,
            0,
            0,
            srcSize,
            srcSize,
            -drawSize * 0.5,
            -drawSize * 0.5,
            drawSize,
            drawSize,
            true
          );
        }
      } else {
        // Phase B (40..115ms): Carapace cracks cleanly into 2 flying shell halves separating in hit direction
        const t = (prog - 0.36) / 0.64;
        const fade = Math.pow(1 - t, 1.3);
        const sep = 10 + t * (ds.radius * 1.15);
        const shrink = 1 - t * 0.32;
        const perpX = -ds.hitDirY;
        const perpY = ds.hitDirX;

        for (let half = -1; half <= 1; half += 2) {
          ctx.save();
          ctx.globalAlpha = fade;
          ctx.translate(
            ds.hitDirX * t * 14 + perpX * half * sep * 0.55,
            ds.hitDirY * t * 14 + perpY * half * sep * 0.55
          );
          ctx.rotate(ds.facingAngle + half * (0.32 + t * 0.75));
          ctx.scale(shrink, shrink);

          if (img) {
            const halfSrc = srcSize * 0.5;
            const halfDraw = drawSize * 0.5;
            const sy = half < 0 ? 0 : halfSrc;
            const dy = half < 0 ? -halfDraw : 0;
            this.drawSpriteFrameWithFlash(
              ctx,
              img,
              0,
              sy,
              srcSize,
              halfSrc,
              -drawSize * 0.5,
              dy,
              drawSize,
              halfDraw,
              t < 0.22
            );
          }
          ctx.restore();
        }
      }

      ctx.restore();
    }
  }

  /**
   * Top-Down Armored Hunter Warrior (v0.4):
   * 1. Animated lower armored greaves/boots stepping along movement heading.
   * 2. Multi-joint Verlet cloth cloak ribbon bending fluidly behind shoulders & during dash.
   * 3. Broad-shouldered torso + horned bone skull mask with walk sway & Squash-and-Stretch.
   * 4. Curved scythe physically held in an anchored armored forearm/gauntlet with 3-phase melee:
   *    Anticipation (~45ms) -> 150-degree Active Swing (~110ms) -> Follow-through (~120ms).
   */
  private drawPlayer(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const r = player.radius;
    const flash = player.hitFlashTimer > 0;
    const invulnBlink =
      !player.isDashing && player.invulnTimer > 0 && Math.floor(time * 22) % 2 === 0;

    const bodySheet = this.assets.get('playerBodySheet');
    const weaponImg = this.assets.get('playerWeapon');

    // Compute 3-phase anchored melee pose (all in torso-local space so weapon NEVER floats!)
    const dir = player.weaponSwingDir;
    const restHandX = 12;
    const restHandY = 18.5;
    const restBladeAngle = 0.34 + Math.sin(time * 3.1) * 0.045;
    const halfArc = (75 * Math.PI) / 180; // +/- 75 deg = 150 degree wide cleave!
    const startSweep = -dir * halfArc;
    const endSweep = dir * halfArc;

    let handX = restHandX;
    let handY = restHandY;
    let bladeAngle = restBladeAngle;
    let bladeFlipY = 1;
    let torsoTwist = 0;
    let bodyScaleX = 1;
    let bodyScaleY = 1;

    if (player.meleePhase === 'anticipation') {
      const t = player.meleePhaseProgress;
      const ease = 1 - (1 - t) * (1 - t);
      const cockAngle = startSweep - dir * 0.18;
      const targetHX = 4 + Math.cos(cockAngle) * 16.5;
      const targetHY = Math.sin(cockAngle) * 16.5;
      handX = restHandX + (targetHX - restHandX) * ease;
      handY = restHandY + (targetHY - restHandY) * ease;
      bladeAngle = restBladeAngle + (cockAngle - dir * 0.22 - restBladeAngle) * ease;
      bladeFlipY = dir < 0 ? -1 : 1;
      torsoTwist = -dir * 0.24 * ease;
      bodyScaleX = 1 - 0.07 * ease;
      bodyScaleY = 1 + 0.08 * ease;
    } else if (player.meleePhase === 'swing') {
      const t = player.meleePhaseProgress;
      const ease = 1 - Math.pow(1 - t, 2.6);
      const sweepAngle = startSweep + (endSweep - startSweep) * ease;
      const reach = 18.5 + Math.sin(t * Math.PI) * 3.0;
      handX = 5 + Math.cos(sweepAngle) * reach;
      handY = Math.sin(sweepAngle) * reach;
      bladeAngle = sweepAngle + dir * (0.16 - 0.24 * ease);
      bladeFlipY = dir < 0 ? -1 : 1;
      torsoTwist = -dir * 0.24 + dir * 0.54 * ease;
      const stretch = Math.sin(t * Math.PI);
      bodyScaleX = 1 + stretch * 0.11;
      bodyScaleY = 1 - stretch * 0.085;
    } else if (player.meleePhase === 'followthrough') {
      const t = player.meleePhaseProgress;
      const overshoot = Math.sin(Math.min(1, t * 2.6) * Math.PI) * 0.11;
      const smoothReturn = t * t * (3 - 2 * t);
      const endAngle = endSweep + dir * overshoot;
      const endHX = 5 + Math.cos(endAngle) * 17.5;
      const endHY = Math.sin(endAngle) * 17.5;
      handX = endHX + (restHandX - endHX) * smoothReturn;
      handY = endHY + (restHandY - endHY) * smoothReturn;
      bladeAngle = endAngle + (restBladeAngle - endAngle) * smoothReturn;
      bladeFlipY = t < 0.45 && dir < 0 ? -1 : 1;
      torsoTwist = dir * 0.3 * (1 - smoothReturn);
      // Elastic Squash & Stretch recovery settle
      const settle = Math.sin(t * Math.PI) * (1 - t) * 0.09;
      bodyScaleX = 1 - settle;
      bodyScaleY = 1 + settle;
    } else {
      const breath = Math.sin(time * 3.1) * 0.025;
      bodyScaleX = 1 + breath;
      bodyScaleY = 1 - breath * 0.65;
    }

    if (player.isDashing) {
      bodyScaleX *= 1.18;
      bodyScaleY *= 0.86;
    }

    const stride = player.strideAmount;
    const walkRoll = Math.sin(player.walkPhase) * 0.085 * stride;
    const walkSwayY = Math.sin(player.walkPhase) * 1.6 * stride;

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

    // Ground drop shadow beneath warrior & boots
    ctx.fillStyle = 'rgba(3, 2, 3, 0.66)';
    ctx.beginPath();
    ctx.ellipse(2, r * 0.52, r * 1.38, r * 0.86, 0, 0, Math.PI * 2);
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

    // 1. Animated Lower Armored Boots/Legs stepping along actual locomotion direction
    this.drawPlayerBoots(ctx, player, flash);

    // 2. Multi-Joint Verlet Cloth Cloak Ribbon bending smoothly behind shoulders & dash
    this.drawVerletCloak(ctx, player, flash);

    // 3. Broad-shouldered Armored Torso + Anchored Right Arm & Scythe in unified torso space
    ctx.save();
    ctx.rotate(player.bodyAngle + walkRoll + torsoTwist);
    ctx.translate(0, walkSwayY);

    // 3a. Armored Torso & Horned Bone Skull Mask (Squash & Stretch applied cleanly)
    ctx.save();
    ctx.scale(bodyScaleX, bodyScaleY);
    if (bodySheet) {
      const bodySize = 64;
      this.drawSpriteFrameWithFlash(
        ctx,
        bodySheet,
        0,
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

    // 3b. Physically Anchored Armored Forearm + Gauntlet + Curved Scythe (ZERO floating!)
    const shoulderX = 2;
    const shoulderY = 14.5;
    // Elbow curves gracefully outward from right shoulder toward the hand
    const midX = (shoulderX + handX) * 0.5 + 3;
    const midY = (shoulderY + handY) * 0.5 + (handY < 0 ? 4 : 3);

    // Curved Scythe blade held strictly by its wrapped leather grip inside the gauntlet
    if (weaponImg) {
      ctx.save();
      ctx.translate(handX, handY);
      ctx.rotate(bladeAngle);
      if (bladeFlipY < 0) {
        ctx.scale(1, -1);
      }
      const wW = 54;
      const wH = 27;
      // Hilt grip sits at (x=10, y=13.5) inside the 54x27 weapon sprite -> anchored at (0,0) = palm!
      ctx.drawImage(weaponImg, -10, -wH * 0.5, wW, wH);
      ctx.restore();
    }

    // Armored chitin forearm connecting shoulder socket cleanly to the gauntlet gripping the hilt
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 9.5;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.quadraticCurveTo(midX, midY, handX, handY);
    ctx.stroke();

    ctx.strokeStyle = flash ? PALETTE.boneHighlight : '#3d3336';
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.quadraticCurveTo(midX, midY, handX, handY);
    ctx.stroke();

    // Gauntlet cuff + clenched armored fist visually wrapping around the scythe handle
    ctx.fillStyle = flash ? '#ffffff' : '#4a3f41';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(handX, handY, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle bone knuckle highlight on gauntlet
    ctx.fillStyle = flash ? '#ffffff' : PALETTE.boneMuted;
    ctx.beginPath();
    ctx.arc(handX + 1.2, handY - 0.8, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  /**
   * Draws two animated dark-armored hunter greaves/boots stepping in sync with velocity.
   */
  private drawPlayerBoots(
    ctx: CanvasRenderingContext2D,
    player: Player,
    flash: boolean
  ): void {
    const stride = player.strideAmount;
    if (stride < 0.04 && !player.isDashing) return;

    ctx.save();
    ctx.rotate(player.moveAngle);

    const stepDist = player.isDashing ? 11 : 10.5 * stride;
    const leftForward = player.isDashing ? 6 : Math.sin(player.walkPhase) * stepDist;
    const rightForward = player.isDashing ? -8 : -leftForward;
    const leftLift = player.isDashing ? 0.5 : Math.max(0, Math.cos(player.walkPhase)) * stride;
    const rightLift = player.isDashing ? 0.5 : Math.max(0, -Math.cos(player.walkPhase)) * stride;

    const drawBoot = (fx: number, fy: number, lift: number) => {
      const s = 1 + lift * 0.14;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(s, s);
      // Boot shadow
      ctx.fillStyle = 'rgba(4, 3, 4, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-1, 2.5, 7.2, 4.1, 0, 0, Math.PI * 2);
      ctx.fill();

      // Armored boot plate
      ctx.fillStyle = flash ? PALETTE.boneHighlight : lift > 0.35 ? '#352c30' : '#231d20';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.8, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle iron toe cap rim
      ctx.strokeStyle = flash ? '#ffffff' : 'rgba(182, 168, 148, 0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(2.5, 0, 2.4, -0.9, 0.9);
      ctx.stroke();
      ctx.restore();
    };

    drawBoot(leftForward, -9.2, leftLift);
    drawBoot(rightForward, 9.2, rightLift);
    ctx.restore();
  }

  /**
   * Renders the multi-joint Verlet cloth cloak ribbon anchored behind the Hunter's shoulders
   * with tattered swallowtail hem notches, hand-inked folds, and weathered bone trim.
   */
  private drawVerletCloak(
    ctx: CanvasRenderingContext2D,
    player: Player,
    flash: boolean
  ): void {
    const nodes = player.cloakNodes;
    if (nodes.length < 3) return;

    // Local coordinates relative to player (since ctx is already translated to player.x, player.y)
    const halfWidths = [15.5, 17.5, 19.2, 20.0, 18.6, 15.0, 9.5];
    const leftPts: { x: number; y: number }[] = [];
    const rightPts: { x: number; y: number }[] = [];
    const spinePts: { x: number; y: number }[] = [];

    for (let i = 0; i < nodes.length; i++) {
      const lx = nodes[i].x - player.x;
      const ly = nodes[i].y - player.y;
      spinePts.push({ x: lx, y: ly });

      const prev = i > 0 ? nodes[i - 1] : nodes[0];
      const next = i < nodes.length - 1 ? nodes[i + 1] : nodes[nodes.length - 1];
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const len = Math.hypot(tx, ty);
      if (len < 0.001) {
        tx = -Math.cos(player.bodyAngle);
        ty = -Math.sin(player.bodyAngle);
      } else {
        tx /= len;
        ty /= len;
      }
      const nx = -ty;
      const ny = tx;
      const hw = halfWidths[Math.min(i, halfWidths.length - 1)] * (player.isDashing ? 0.88 : 1);
      leftPts.push({ x: lx + nx * hw, y: ly + ny * hw });
      rightPts.push({ x: lx - nx * hw, y: ly - ny * hw });
    }

    const lastIdx = nodes.length - 1;
    const tipPrev = spinePts[lastIdx - 1];
    const tipEnd = spinePts[lastIdx];
    let dirX = tipEnd.x - tipPrev.x;
    let dirY = tipEnd.y - tipPrev.y;
    const dLen = Math.max(0.001, Math.hypot(dirX, dirY));
    dirX /= dLen;
    dirY /= dLen;
    const perpX = -dirY;
    const perpY = dirX;

    // Build tattered swallowtail polygon path
    const traceCloakPath = (offX: number, offY: number) => {
      ctx.beginPath();
      ctx.moveTo(leftPts[0].x + offX, leftPts[0].y + offY);
      for (let i = 1; i < leftPts.length; i++) {
        ctx.lineTo(leftPts[i].x + offX, leftPts[i].y + offY);
      }
      // Three ragged tattered swallowtail notches along trailing hem
      ctx.lineTo(tipEnd.x + perpX * 8.5 + dirX * 7 + offX, tipEnd.y + perpY * 8.5 + dirY * 7 + offY);
      ctx.lineTo(tipEnd.x + perpX * 3.5 - dirX * 2.5 + offX, tipEnd.y + perpY * 3.5 - dirY * 2.5 + offY);
      ctx.lineTo(tipEnd.x + dirX * 9.5 + offX, tipEnd.y + dirY * 9.5 + offY);
      ctx.lineTo(tipEnd.x - perpX * 3.5 - dirX * 2.5 + offX, tipEnd.y - perpY * 3.5 - dirY * 2.5 + offY);
      ctx.lineTo(tipEnd.x - perpX * 8.5 + dirX * 6.5 + offX, tipEnd.y - perpY * 8.5 + dirY * 6.5 + offY);

      for (let i = rightPts.length - 1; i >= 0; i--) {
        ctx.lineTo(rightPts[i].x + offX, rightPts[i].y + offY);
      }
      ctx.closePath();
    };

    ctx.save();
    // 1. Soft floor cast shadow directly beneath the flowing cloak
    traceCloakPath(3, 5.5);
    ctx.fillStyle = 'rgba(4, 2, 4, 0.45)';
    ctx.fill();

    // 2. Main woven charcoal-plum cloth fill with directional collar-to-hem gradient
    const cloakGrad = ctx.createLinearGradient(
      spinePts[0].x,
      spinePts[0].y,
      tipEnd.x + dirX * 8,
      tipEnd.y + dirY * 8
    );
    if (flash) {
      cloakGrad.addColorStop(0, '#fff4df');
      cloakGrad.addColorStop(1, '#d8cab4');
    } else {
      cloakGrad.addColorStop(0, '#362a31');
      cloakGrad.addColorStop(0.45, '#271e24');
      cloakGrad.addColorStop(1, '#161115');
    }

    traceCloakPath(0, 0);
    ctx.fillStyle = cloakGrad;
    ctx.fill();

    // 3. Hand-inked inner fabric pleats & weathered bone trim lines
    if (!flash) {
      ctx.strokeStyle = 'rgba(84, 66, 74, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (const side of [-0.42, 0.42]) {
        ctx.beginPath();
        for (let i = 0; i < spinePts.length; i++) {
          const px = spinePts[i].x + (leftPts[i].x - spinePts[i].x) * side;
          const py = spinePts[i].y + (leftPts[i].y - spinePts[i].y) * side;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Faint stitched antique-bone accent hem along outer cloak edges
      ctx.strokeStyle =
        player.isDashing && player.emberWakeStacks > 0
          ? 'rgba(245, 168, 72, 0.72)'
          : 'rgba(186, 168, 134, 0.36)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < leftPts.length; i++) {
        const px = spinePts[i].x + (leftPts[i].x - spinePts[i].x) * 0.84;
        const py = spinePts[i].y + (leftPts[i].y - spinePts[i].y) * 0.84;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.beginPath();
      for (let i = 0; i < rightPts.length; i++) {
        const px = spinePts[i].x + (rightPts[i].x - spinePts[i].x) * 0.84;
        const py = spinePts[i].y + (rightPts[i].y - spinePts[i].y) * 0.84;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // 4. Crisp hand-inked dark outline around entire tattered cloth silhouette
    traceCloakPath(0, 0);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    ctx.stroke();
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
   * Wide 150-degree Tapered Slash Smear Arc:
   * Sweeps rapidly behind the scythe blade tip, starts bold & sharp at the leading edge,
   * tapers smoothly to a vanishing point at the tail, and dissolves gracefully over 180ms.
   */
  private drawSlashArcs(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (let i = 0; i < particles.slashArcs.length; i++) {
      const sl = particles.slashArcs[i];
      const elapsed = sl.maxLifetime - sl.lifetime;
      const lifeRatio = clamp(sl.lifetime / sl.maxLifetime, 0, 1);

      const leadRaw = clamp(elapsed / sl.sweepDuration, 0, 1);
      const leadT = 1 - Math.pow(1 - leadRaw, 2.5);
      const tailRaw = clamp((elapsed - 0.016) / (sl.maxLifetime - 0.016), 0, 1);
      const tailT = Math.pow(tailRaw, 1.35);

      if (leadT <= tailT + 0.02) continue;

      const halfSpan = sl.arcSpan * 0.5;
      const startA = -sl.dir * halfSpan;
      const endA = sl.dir * halfSpan;
      const a0 = startA + (endA - startA) * tailT;
      const a1 = startA + (endA - startA) * leadT;

      const fade = Math.pow(lifeRatio, 1.35);
      const segments = 16;

      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);

      // Draw graduated tapered smear segments from tail (u=0, alpha=0) to razor leading tip (u=1)
      for (let s = 0; s < segments; s++) {
        const u0 = s / segments;
        const u1 = (s + 1) / segments;
        const ang0 = a0 + (a1 - a0) * u0;
        const ang1 = a0 + (a1 - a0) * u1;

        // Tapered crescent thickness: needle-thin at tail, broad near leading edge, razor point at tip
        const widthProfile = (u: number): number => {
          const rise = Math.pow(u, 0.85);
          const tipTaper = u > 0.84 ? (1 - u) / 0.16 : 1;
          return rise * Math.max(0.06, Math.sqrt(tipTaper));
        };

        const w0 = widthProfile(u0);
        const w1 = widthProfile(u1);
        const maxThick = (sl.outerRadius - sl.innerRadius) * (0.55 + 0.45 * lifeRatio);
        const outerR0 = sl.outerRadius - (1 - u0) * 4;
        const outerR1 = sl.outerRadius - (1 - u1) * 4;
        const innerR0 = outerR0 - maxThick * w0;
        const innerR1 = outerR1 - maxThick * w1;

        const segAlpha = Math.pow((u0 + u1) * 0.5, 1.15) * fade;
        if (segAlpha < 0.015) continue;

        // 1. Wide smoky warm ember/amber outer smear band
        ctx.fillStyle = sl.empowered
          ? `rgba(242, 134, 38, ${(segAlpha * 0.62).toFixed(3)})`
          : `rgba(222, 166, 94, ${(segAlpha * 0.48).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang0) * outerR0, Math.sin(ang0) * outerR0);
        ctx.lineTo(Math.cos(ang1) * outerR1, Math.sin(ang1) * outerR1);
        ctx.lineTo(Math.cos(ang1) * innerR1, Math.sin(ang1) * innerR1);
        ctx.lineTo(Math.cos(ang0) * innerR0, Math.sin(ang0) * innerR0);
        ctx.closePath();
        ctx.fill();

        // 2. Crisp razor-sharp ivory-bone outer cutting edge
        const edgeInnerR0 = outerR0 - Math.max(1.5, maxThick * 0.34 * w0);
        const edgeInnerR1 = outerR1 - Math.max(1.5, maxThick * 0.34 * w1);
        ctx.fillStyle = sl.empowered
          ? `rgba(255, 232, 176, ${(segAlpha * 0.92).toFixed(3)})`
          : `rgba(252, 245, 232, ${(segAlpha * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang0) * outerR0, Math.sin(ang0) * outerR0);
        ctx.lineTo(Math.cos(ang1) * outerR1, Math.sin(ang1) * outerR1);
        ctx.lineTo(Math.cos(ang1) * edgeInnerR1, Math.sin(ang1) * edgeInnerR1);
        ctx.lineTo(Math.cos(ang0) * edgeInnerR0, Math.sin(ang0) * edgeInnerR0);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Delicate crisp inner wind-line highlight along the blade's mid-curve
      ctx.strokeStyle = `rgba(255, 244, 222, ${(fade * 0.42).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const midR = sl.outerRadius - 8;
      ctx.arc(0, 0, midR, Math.min(a0, a1), Math.max(a0, a1));
      ctx.stroke();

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

  /**
   * Sculpted dark basalt & weathered-bone touch joystick matching the carved Dash medallion.
   */
  private drawTouchJoystick(ctx: CanvasRenderingContext2D, joy: TouchJoystickState): void {
    const ox = joy.originX;
    const oy = joy.originY;
    const r = joy.maxRadius;

    ctx.save();

    // 1. Deep shadow & chiseled dark basalt outer base ring
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;

    const baseGrad = ctx.createRadialGradient(ox, oy - r * 0.25, r * 0.15, ox, oy, r);
    baseGrad.addColorStop(0, 'rgba(18, 16, 18, 0.62)');
    baseGrad.addColorStop(0.76, 'rgba(28, 25, 27, 0.76)');
    baseGrad.addColorStop(1, 'rgba(14, 12, 14, 0.88)');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Outer dark ink bevel + weathered stone rim
    ctx.strokeStyle = 'rgba(8, 6, 7, 0.92)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(104, 96, 86, 0.52)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox, oy, r - 2.5, 0, Math.PI * 2);
    ctx.stroke();

    // Recessed antique-bone carved inner ring (matching dash_seal.png gold/bone fretwork)
    ctx.strokeStyle = 'rgba(176, 156, 122, 0.42)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(ox, oy, r - 9, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(8, 6, 7, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(ox, oy, r - 11.2, 0, Math.PI * 2);
    ctx.stroke();

    // 4 carved cardinal directional bone chevrons inset along the stone rim
    ctx.fillStyle = 'rgba(196, 178, 142, 0.52)';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.save();
      ctx.translate(ox + Math.cos(a) * (r - 9), oy + Math.sin(a) * (r - 9));
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(4.2, 0);
      ctx.lineTo(-2.5, -3.2);
      ctx.lineTo(-1.1, 0);
      ctx.lineTo(-2.5, 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Subtle glowing ember direction groove when thumb is displaced
    const dx = joy.currentX - ox;
    const dy = joy.currentY - oy;
    const disp = Math.hypot(dx, dy);
    if (disp > 6) {
      const tGrad = ctx.createLinearGradient(ox, oy, joy.currentX, joy.currentY);
      tGrad.addColorStop(0, 'rgba(230, 138, 46, 0.08)');
      tGrad.addColorStop(1, 'rgba(245, 181, 93, 0.48)');
      ctx.strokeStyle = tGrad;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(joy.currentX, joy.currentY);
      ctx.stroke();
    }

    // 2. Sculpted dark iron-stone & bone-rimmed thumb medallion
    const kx = joy.currentX;
    const ky = joy.currentY;
    const kr = 21;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;

    const knobGrad = ctx.createRadialGradient(kx - 4, ky - 5, 2, kx, ky, kr);
    knobGrad.addColorStop(0, '#3c3638');
    knobGrad.addColorStop(0.58, '#201c1e');
    knobGrad.addColorStop(1, '#100d0f');
    ctx.fillStyle = knobGrad;
    ctx.beginPath();
    ctx.arc(kx, ky, kr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Carved weathered bone collar + crisp ink border
    ctx.strokeStyle = '#090708';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(kx, ky, kr, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(206, 188, 152, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(kx, ky, kr - 2.4, 0, Math.PI * 2);
    ctx.stroke();

    // Warm carved ember diamond sigil in center of thumb medallion
    const glow = ctx.createRadialGradient(kx, ky, 1, kx, ky, 9);
    glow.addColorStop(0, 'rgba(245, 181, 93, 0.65)');
    glow.addColorStop(1, 'rgba(230, 138, 46, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(kx, ky, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.emberBright;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(kx, ky - 5.2);
    ctx.lineTo(kx + 4.4, ky);
    ctx.lineTo(kx, ky + 5.2);
    ctx.lineTo(kx - 4.4, ky);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
