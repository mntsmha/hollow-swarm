import { Camera } from '../core/Camera';
import { ArenaBounds, PendingBurrow, TouchJoystickState, clamp } from '../core/types';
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
import { BeamScorchPoint, SkyMeteor, TrackingBeamState } from './HazardSystem';
import { ParticleLayer, ParticleSystem, SlashArc } from './ParticleSystem';

export interface RenderWorldState {
  time: number;
  bounds: ArenaBounds;
  player: Player;
  enemies: Enemy[];
  pendingBurrows: PendingBurrow[];
  projectiles: Projectile[];
  acidPuddles: AcidPuddle[];
  xpGems: XpGem[];
  particles: ParticleSystem;
  meteors: SkyMeteor[];
  beam: TrackingBeamState;
  scorchTrail: BeamScorchPoint[];
  joystick: TouchJoystickState;
  damageVignetteAlpha: number;
  isMenuPreview: boolean;
}

const WALL_SLAB_DEPTH = 460;
const WALL_OVERHANG = 32; // How far foreground rock boulders overlap past the arena border line
const HORIZ_SLAB_WIDTH = 2160;
const VERT_SLAB_HEIGHT = 1520;

/**
 * Fungal Depths High-Contrast 2D Cartoon Renderer (v0.7):
 * - Zero solid black void! Seamless layered cartoon cavern rock strata backdrop fills the entire screen.
 * - Dynamic closing rocky cave walls + corner crags slide smoothly inward with each shrinking wave.
 * - Strict 4-layer depth separation:
 *   Layer 0: Seamless dark layered cavern rock backdrop.
 *   Layer 1: Clipped matte stone floor + sliding rocky cave walls + decals, burrow dirt trails,
 *            acid puddles, laser scorch trails, spawn X markers, and all enemy/hazard ground telegraphs.
 *   Layer 2: Ground particles & amber shard pickups.
 *   Layer 3: Y-sorted Enemies (ground bugs w/ animated legs + flying bugs w/ elevation shadows & wings),
 *            Grumpy Cave Shroom player (LOCKED art), orbiting weapons, slash crescents & projectiles.
 *   Layer 4: Falling sky rocks/fireballs, vertical ceiling tracking laser beam, top particles & damage numbers.
 */
export class RenderSystem {
  private readonly backdropPattern: CanvasPattern | null;
  private readonly floorCanvas: HTMLCanvasElement;
  private readonly topWallSlab: HTMLCanvasElement;
  private readonly bottomWallSlab: HTMLCanvasElement;
  private readonly leftWallSlab: HTMLCanvasElement;
  private readonly rightWallSlab: HTMLCanvasElement;
  private readonly cornerCrags: HTMLCanvasElement[];

  private readonly tintCanvas: HTMLCanvasElement;
  private readonly tintCtx: CanvasRenderingContext2D;
  private readonly sortedEnemies: Enemy[] = [];

  constructor() {
    this.tintCanvas = document.createElement('canvas');
    this.tintCanvas.width = 240;
    this.tintCanvas.height = 240;
    const tCtx = this.tintCanvas.getContext('2d');
    if (!tCtx) {
      throw new Error('Could not initialize offscreen hit-flash buffer');
    }
    this.tintCtx = tCtx;

    const backdropTile = this.bakeCaveRockBackdropTile();
    this.backdropPattern = this.tintCtx.createPattern(backdropTile, 'repeat');
    this.floorCanvas = this.bakePlayableFloor();
    this.topWallSlab = this.bakeHorizontalWallSlab('top', 918273);
    this.bottomWallSlab = this.bakeHorizontalWallSlab('bottom', 441928);
    this.leftWallSlab = this.bakeVerticalWallSlab('left', 773129);
    this.rightWallSlab = this.bakeVerticalWallSlab('right', 512849);
    this.cornerCrags = [
      this.bakeCornerCrag(112233),
      this.bakeCornerCrag(223344),
      this.bakeCornerCrag(334455),
      this.bakeCornerCrag(445566),
    ];
  }

  public render(ctx: CanvasRenderingContext2D, camera: Camera, world: RenderWorldState): void {
    const w = camera.viewportWidth;
    const h = camera.viewportHeight;
    const { bounds } = world;

    // Screen-space base fill
    camera.resetTransform(ctx);
    ctx.fillStyle = PALETTE.voidBg;
    ctx.fillRect(0, 0, w, h);

    // Enter world space
    camera.applyTransform(ctx);

    // ==================== LAYER 0: LAYERED CARTOON CAVE ROCK BACKDROP (ZERO BLACK VOID!) ====================
    const visHalfW = camera.visibleWorldWidth * 0.5 + 80;
    const visHalfH = camera.visibleWorldHeight * 0.5 + 80;
    const viewLeft = camera.x - visHalfW;
    const viewTop = camera.y - visHalfH;
    const viewW = visHalfW * 2;
    const viewH = visHalfH * 2;

    if (this.backdropPattern) {
      ctx.fillStyle = this.backdropPattern;
      ctx.fillRect(viewLeft, viewTop, viewW, viewH);
    }

    // ==================== LAYER 1a: CLIPPED PLAYABLE FLOOR + CLOSING CAVE WALLS ====================
    ctx.save();
    ctx.beginPath();
    ctx.rect(bounds.left - 8, bounds.top - 8, bounds.width + 16, bounds.height + 16);
    ctx.clip();
    ctx.drawImage(this.floorCanvas, 0, 0);

    // Soft ambient cave-wall rim shadow cast inward onto the playable stone floor
    this.drawInnerWallShadow(ctx, bounds);
    ctx.restore();

    // Dynamic layered rocky cave walls closing inward around the shrunk arena!
    this.drawClosingCaveWalls(ctx, bounds);

    // ==================== LAYER 1b: GROUND DECALS, BURROW TRAILS, HAZARDS & TELEGRAPHS ====================
    this.drawFloorDecals(ctx, camera, world.particles);
    this.drawBurrowTrailMarks(ctx, camera, world.particles);
    this.drawAcidPuddles(ctx, camera, world.acidPuddles, world.time);
    this.drawBeamScorchTrail(ctx, camera, world.scorchTrail);

    for (let i = 0; i < world.pendingBurrows.length; i++) {
      const b = world.pendingBurrows[i];
      if (!camera.isPointVisible(b.x, b.y, 48)) continue;
      drawSpawnRedX(ctx, b, world.time);
    }

    this.drawChargerTelegraphs(ctx, camera, world.enemies, world.time);
    this.drawBurrowerGroundStates(ctx, camera, world.enemies, world.time);
    this.drawDronePrimeTelegraphs(ctx, camera, world.enemies, world.time);
    this.drawMeteorTelegraphs(ctx, camera, world.meteors, world.time);
    this.drawBeamGroundReticle(ctx, camera, world.beam, world.time);

    // ==================== LAYER 2: GROUND PARTICLES & AMBER SHARDS ====================
    this.drawShockwaves(ctx, world.particles, 'ground');
    this.drawParticles(ctx, camera, world.particles, 'ground');
    this.drawXpGems(ctx, camera, world.xpGems, world.time);

    // ==================== LAYER 3: PLAYER, ENEMIES, WEAPONS, SLASH CRESCENTS & PROJECTILES ====================
    this.sortedEnemies.length = 0;
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (
        e.alive &&
        e.state !== 'burrowed' &&
        e.state !== 'burrow_warn' &&
        camera.isPointVisible(e.x, e.y, e.radius + 72)
      ) {
        this.sortedEnemies.push(e);
      }
    }
    this.sortedEnemies.sort((a, b) => a.y - b.y);

    const playerY = world.player.y;
    let splitIdx = 0;
    while (splitIdx < this.sortedEnemies.length && this.sortedEnemies[splitIdx].y < playerY) {
      this.drawSingleEnemy(ctx, this.sortedEnemies[splitIdx], world.time);
      splitIdx++;
    }

    // Tapered melee slash crescents & spear thrust streaks
    this.drawSlashArcs(ctx, world.particles);
    this.drawThrustLines(ctx, world.particles);

    // Grumpy Cave Shroom player (LOCKED art) + orbiting 2D Sprite Multi-Weapons
    this.drawPlayerAndWeapons(ctx, world.player, world.time);

    // Enemies standing below (in front of) player Y
    for (let i = splitIdx; i < this.sortedEnemies.length; i++) {
      this.drawSingleEnemy(ctx, this.sortedEnemies[i], world.time);
    }

    // Ranged projectiles (player + enemy acid / ember / pebbles)
    for (let i = 0; i < world.projectiles.length; i++) {
      const p = world.projectiles[i];
      if (!p.alive || !camera.isPointVisible(p.x, p.y, 48)) continue;
      drawCartoonProjectile(ctx, p, world.time);
    }

    // ==================== LAYER 4: SKY METEORS, CEILING LASER BEAM, TOP VFX & DAMAGE NUMBERS ====================
    this.drawFallingMeteors(ctx, camera, world.meteors, world.time);
    this.drawTrackingBeamColumn(ctx, camera, world.beam, world.time);
    this.drawShockwaves(ctx, world.particles, 'top');
    this.drawParticles(ctx, camera, world.particles, 'top');
    this.drawFloatingTexts(ctx, world.particles);

    // Screen-space damage flash + minimal touch joystick
    camera.resetTransform(ctx);
    if (world.damageVignetteAlpha > 0.01) {
      this.drawDamageFlash(ctx, w, h, world.damageVignetteAlpha);
    }

    if (world.joystick.active) {
      this.drawMinimalJoystick(ctx, world.joystick);
    }
  }

  // ==================== PROCEDURAL CARTOON ROCK & FLOOR BAKERS ====================

  private createSeededRand(initialSeed: number): () => number {
    let seed = initialSeed >>> 0;
    return () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  private drawCartoonBoulder(
    ctx: CanvasRenderingContext2D,
    rand: () => number,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    baseFill: string,
    hiFill: string,
    shadeFill: string,
    addMoss: boolean,
    outlineWidth = 4.2,
    dropShadow = true
  ): void {
    const verts = 7 + Math.floor(rand() * 3);
    const pts: { x: number; y: number }[] = [];
    const phase = rand() * Math.PI * 2;
    for (let v = 0; v < verts; v++) {
      const a = phase + (v / verts) * Math.PI * 2 + (rand() - 0.5) * 0.22;
      const j = 0.8 + rand() * 0.3;
      pts.push({
        x: cx + Math.cos(a) * rx * j,
        y: cy + Math.sin(a) * ry * j,
      });
    }

    const tracePoly = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let v = 1; v < pts.length; v++) {
        ctx.lineTo(pts[v].x, pts[v].y);
      }
      ctx.closePath();
    };

    if (dropShadow) {
      ctx.save();
      ctx.translate(0, 5);
      tracePoly();
      ctx.fillStyle = 'rgba(11, 10, 12, 0.34)';
      ctx.fill();
      ctx.restore();
    }

    tracePoly();
    ctx.fillStyle = baseFill;
    ctx.fill();

    ctx.save();
    tracePoly();
    ctx.clip();

    ctx.fillStyle = hiFill;
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.22, cy - ry * 0.34, rx * 0.72, ry * 0.45, -0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = shadeFill;
    ctx.beginPath();
    ctx.ellipse(cx + rx * 0.14, cy + ry * 0.46, rx * 0.92, ry * 0.48, 0.12, 0, Math.PI * 2);
    ctx.fill();

    if (rx > 28) {
      ctx.strokeStyle = 'rgba(11, 10, 12, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.28, cy - ry * 0.12);
      ctx.lineTo(cx + rx * 0.04, cy + ry * 0.06);
      ctx.lineTo(cx + rx * 0.26, cy - ry * 0.04);
      ctx.stroke();
    }

    if (addMoss) {
      ctx.fillStyle = PALETTE.edgeMoss;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.15, cy - ry * 0.52, rx * 0.42, ry * 0.22, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    tracePoly();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = outlineWidth;
    ctx.stroke();
  }

  /**
   * Seamless 512x512 layered dark cave-rock strata tile (completely eliminates black void!).
   */
  private bakeCaveRockBackdropTile(): HTMLCanvasElement {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const rand = this.createSeededRand(881723);

    // Base deep cavern bedrock
    ctx.fillStyle = PALETTE.wallOuter;
    ctx.fillRect(0, 0, size, size);

    // Tile-wrapping rock strata slabs so seams are 100% invisible
    const shades = [
      { base: '#211c27', hi: '#2c2535', sh: '#15111a' },
      { base: '#26202d', hi: '#332b3d', sh: '#18141e' },
      { base: '#1e1924', hi: '#282230', sh: '#131018' },
    ];

    const cols = 4;
    const rows = 4;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const cx = (gx + 0.5) * cellW + (rand() - 0.5) * 34;
        const cy = (gy + 0.5) * cellH + (rand() - 0.5) * 34;
        const rx = 56 + rand() * 24;
        const ry = 48 + rand() * 22;
        const st = shades[Math.floor(rand() * shades.length)];
        const rockSeed = Math.floor(rand() * 999999);

        // Draw wrapped across tile boundaries for perfect seamless tiling
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const tx = cx + ox * size;
            const ty = cy + oy * size;
            if (tx + rx < -16 || tx - rx > size + 16 || ty + ry < -16 || ty - ry > size + 16) {
              continue;
            }
            this.drawCartoonBoulder(
              ctx,
              this.createSeededRand(rockSeed),
              tx,
              ty,
              rx,
              ry,
              st.base,
              st.hi,
              st.sh,
              false,
              3.4,
              false
            );
          }
        }
      }
    }

    // Secondary smaller deep cavern ridge stones & cracks for layered rocky texture
    for (let i = 0; i < 14; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rx = 26 + rand() * 18;
      const ry = 20 + rand() * 14;
      const st = shades[i % shades.length];
      const rockSeed = Math.floor(rand() * 999999);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const tx = cx + ox * size;
          const ty = cy + oy * size;
          if (tx + rx < -12 || tx - rx > size + 12 || ty + ry < -12 || ty - ry > size + 12) {
            continue;
          }
          this.drawCartoonBoulder(
            ctx,
            this.createSeededRand(rockSeed),
            tx,
            ty,
            rx,
            ry,
            st.base,
            st.hi,
            st.sh,
            false,
            2.8,
            false
          );
        }
      }
    }

    return canvas;
  }

  /**
   * Bakes the clean walkable matte stone floor across the full arena coordinates.
   * Dynamic closing cave walls are rendered separately so shrinking works seamlessly!
   */
  private bakePlayableFloor(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = ARENA_CONFIG.width;
    canvas.height = ARENA_CONFIG.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const W = ARENA_CONFIG.width;
    const H = ARENA_CONFIG.height;
    const pad = ARENA_CONFIG.wallPadding;
    const rand = this.createSeededRand(420719);

    ctx.fillStyle = PALETTE.floorBase;
    ctx.fillRect(0, 0, W, H);

    // Subtle matte stone floor flagstones / tonal variation patches
    for (let i = 0; i < 28; i++) {
      const sx = pad + rand() * (W - pad * 2);
      const sy = pad + rand() * (H - pad * 2);
      const rw = 48 + rand() * 72;
      const rh = 34 + rand() * 48;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(240, 230, 210, 0.035)' : 'rgba(18, 14, 22, 0.055)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, rw, rh, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp cartoon floor cracks
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 38; i++) {
      const cx = pad + 40 + rand() * (W - pad * 2 - 80);
      const cy = pad + 40 + rand() * (H - pad * 2 - 80);
      const ang = rand() * Math.PI * 2;
      const len1 = 10 + rand() * 14;
      const len2 = 8 + rand() * 12;
      const bend = (rand() - 0.5) * 0.9;

      const mx = cx + Math.cos(ang) * len1;
      const my = cy + Math.sin(ang) * len1;
      const ex = mx + Math.cos(ang + bend) * len2;
      const ey = my + Math.sin(ang + bend) * len2;

      ctx.strokeStyle = 'rgba(240, 230, 210, 0.08)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 1.4);
      ctx.lineTo(mx, my + 1.4);
      ctx.lineTo(ex, ey + 1.4);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(18, 14, 22, 0.44)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
      if (i % 3 === 0) {
        const branchA = ang + (rand() > 0.5 ? 0.95 : -0.95);
        ctx.moveTo(mx, my);
        ctx.lineTo(
          mx + Math.cos(branchA) * (6 + rand() * 7),
          my + Math.sin(branchA) * (6 + rand() * 7)
        );
      }
      ctx.stroke();
    }

    // Crisp cartoon pebbles
    for (let i = 0; i < 72; i++) {
      const px = pad + 26 + rand() * (W - pad * 2 - 52);
      const py = pad + 26 + rand() * (H - pad * 2 - 52);
      const stones = i % 4 === 0 ? 2 : 1;

      for (let s = 0; s < stones; s++) {
        const ox = s === 0 ? 0 : (rand() - 0.5) * 14;
        const oy = s === 0 ? 0 : (rand() - 0.5) * 10;
        const rx = (s === 0 ? 3.8 : 2.5) + rand() * 2.8;
        const ry = rx * (0.62 + rand() * 0.16);
        const rot = (rand() - 0.5) * 0.8;

        ctx.save();
        ctx.translate(px + ox, py + oy);
        ctx.rotate(rot);

        ctx.fillStyle = (i + s) % 2 === 0 ? PALETTE.pebbleLight : PALETTE.pebbleDark;
        ctx.strokeStyle = 'rgba(11, 10, 12, 0.56)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (rx > 4.6) {
          ctx.fillStyle = 'rgba(240, 230, 210, 0.15)';
          ctx.beginPath();
          ctx.ellipse(-rx * 0.25, -ry * 0.28, rx * 0.36, ry * 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Subtle tiny moss tufts & cave micro-fungi sprinkled near outer floor rings
    for (let i = 0; i < 30; i++) {
      const fx = pad + 40 + rand() * (W - pad * 2 - 80);
      const fy = pad + 40 + rand() * (H - pad * 2 - 80);
      // Skip dead center so spawn point is ultra-clean
      if (Math.hypot(fx - W * 0.5, fy - H * 0.5) < 150) continue;

      ctx.save();
      ctx.translate(fx, fy);
      ctx.globalAlpha = 0.48;
      if (i % 3 === 0) {
        const r = 4.6 + rand() * 1.8;
        ctx.fillStyle = '#a89b8d';
        ctx.strokeStyle = 'rgba(11, 10, 12, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-r * 0.35, -r * 0.2, r * 0.7, r * 0.8, 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = PALETTE.edgeFungus;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.25, r, r * 0.6, 0, Math.PI, Math.PI * 2);
        ctx.quadraticCurveTo(r, r * 0.05, 0, r * 0.05);
        ctx.quadraticCurveTo(-r, r * 0.05, -r, -r * 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = i % 2 === 0 ? PALETTE.edgeMoss : PALETTE.edgeMossHi;
        ctx.strokeStyle = 'rgba(11, 10, 12, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(-4, 1.5, 3.8, 0, Math.PI * 2);
        ctx.arc(4, 1.6, 3.4, 0, Math.PI * 2);
        ctx.arc(0, -1.2, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    return canvas;
  }

  /**
   * Bakes a deep, 3-tiered hand-inked horizontal cave cliff slab (top or bottom wall)
   * that slides inward dynamically as the arena shrinks!
   */
  private bakeHorizontalWallSlab(side: 'top' | 'bottom', seed: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = HORIZ_SLAB_WIDTH;
    canvas.height = WALL_SLAB_DEPTH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const rand = this.createSeededRand(seed);
    const W = canvas.width;
    const H = canvas.height;
    const edgeY = side === 'top' ? H - WALL_OVERHANG : WALL_OVERHANG;
    const outDir = side === 'top' ? -1 : 1; // direction moving AWAY from playable floor into deep rock

    // Solid deep cliff base backing behind the inner rim so zero floor leaks through gaps
    ctx.fillStyle = PALETTE.wallOuter;
    if (side === 'top') {
      ctx.fillRect(0, 0, W, edgeY - 6);
    } else {
      ctx.fillRect(0, edgeY + 6, W, H - edgeY - 6);
    }

    // Tier 3 (deepest receding cavern cliff strata: 145px..410px away from edge)
    const deepShades = [
      { base: '#211c27', hi: '#2d2636', sh: '#15111a' },
      { base: '#272130', hi: '#342c40', sh: '#18141e' },
    ];
    for (let row = 0; row < 3; row++) {
      const distOut = 155 + row * 98;
      const yBase = edgeY + outDir * distOut;
      for (let x = -40; x <= W + 40; x += 96) {
        const st = deepShades[Math.floor(rand() * deepShades.length)];
        this.drawCartoonBoulder(
          ctx,
          rand,
          x + (rand() - 0.5) * 32,
          yBase + (rand() - 0.5) * 24,
          64 + rand() * 20,
          50 + rand() * 16,
          st.base,
          st.hi,
          st.sh,
          false,
          3.6,
          false
        );
      }
    }

    // Tier 2 (mid-shelf dark cavern rock ridge: 66px..130px away from edge)
    const midShades = [
      { base: '#2f2936', hi: '#3e3647', sh: '#1e1923' },
      { base: '#342d3b', hi: '#453c4e', sh: '#221d28' },
    ];
    for (let x = -20; x <= W + 20; x += 72) {
      const st = midShades[Math.floor(rand() * midShades.length)];
      this.drawCartoonBoulder(
        ctx,
        rand,
        x + (rand() - 0.5) * 20,
        edgeY + outDir * (74 + rand() * 18),
        52 + rand() * 15,
        38 + rand() * 12,
        st.base,
        st.hi,
        st.sh,
        rand() < 0.14,
        4.0,
        true
      );
    }

    // Tier 1 (bold foreground sculpted cave rim boulders directly framing the playable boundary!)
    const frontShades = [
      { base: '#403a40', hi: '#554e55', sh: '#282429' },
      { base: '#383238', hi: '#4c454d', sh: '#242025' },
      { base: '#463f44', hi: '#5c545a', sh: '#2d282c' },
    ];
    for (let x = 0; x <= W; x += 56) {
      const st = frontShades[Math.floor(rand() * frontShades.length)];
      this.drawCartoonBoulder(
        ctx,
        rand,
        x + (rand() - 0.5) * 14,
        edgeY + outDir * (14 + (rand() - 0.5) * 8),
        36 + rand() * 11,
        25 + rand() * 7,
        st.base,
        st.hi,
        st.sh,
        rand() < 0.28,
        4.2,
        true
      );
    }

    return canvas;
  }

  /**
   * Bakes a deep, 3-tiered hand-inked vertical cave cliff slab (left or right wall).
   */
  private bakeVerticalWallSlab(side: 'left' | 'right', seed: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = WALL_SLAB_DEPTH;
    canvas.height = VERT_SLAB_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const rand = this.createSeededRand(seed);
    const W = canvas.width;
    const H = canvas.height;
    const edgeX = side === 'left' ? W - WALL_OVERHANG : WALL_OVERHANG;
    const outDir = side === 'left' ? -1 : 1;

    ctx.fillStyle = PALETTE.wallOuter;
    if (side === 'left') {
      ctx.fillRect(0, 0, edgeX - 6, H);
    } else {
      ctx.fillRect(edgeX + 6, 0, W - edgeX - 6, H);
    }

    // Tier 3 (deep cliff strata)
    const deepShades = [
      { base: '#211c27', hi: '#2d2636', sh: '#15111a' },
      { base: '#272130', hi: '#342c40', sh: '#18141e' },
    ];
    for (let col = 0; col < 3; col++) {
      const distOut = 155 + col * 98;
      const xBase = edgeX + outDir * distOut;
      for (let y = -40; y <= H + 40; y += 96) {
        const st = deepShades[Math.floor(rand() * deepShades.length)];
        this.drawCartoonBoulder(
          ctx,
          rand,
          xBase + (rand() - 0.5) * 24,
          y + (rand() - 0.5) * 32,
          50 + rand() * 16,
          64 + rand() * 20,
          st.base,
          st.hi,
          st.sh,
          false,
          3.6,
          false
        );
      }
    }

    // Tier 2 (mid-shelf dark cavern rock ridge)
    const midShades = [
      { base: '#2f2936', hi: '#3e3647', sh: '#1e1923' },
      { base: '#342d3b', hi: '#453c4e', sh: '#221d28' },
    ];
    for (let y = -20; y <= H + 20; y += 72) {
      const st = midShades[Math.floor(rand() * midShades.length)];
      this.drawCartoonBoulder(
        ctx,
        rand,
        edgeX + outDir * (74 + rand() * 18),
        y + (rand() - 0.5) * 20,
        38 + rand() * 12,
        52 + rand() * 15,
        st.base,
        st.hi,
        st.sh,
        rand() < 0.14,
        4.0,
        true
      );
    }

    // Tier 1 (bold foreground sculpted boulders framing left/right boundary)
    const frontShades = [
      { base: '#403a40', hi: '#554e55', sh: '#282429' },
      { base: '#383238', hi: '#4c454d', sh: '#242025' },
      { base: '#463f44', hi: '#5c545a', sh: '#2d282c' },
    ];
    for (let y = 0; y <= H; y += 56) {
      const st = frontShades[Math.floor(rand() * frontShades.length)];
      this.drawCartoonBoulder(
        ctx,
        rand,
        edgeX + outDir * (14 + (rand() - 0.5) * 8),
        y + (rand() - 0.5) * 14,
        25 + rand() * 7,
        36 + rand() * 11,
        st.base,
        st.hi,
        st.sh,
        rand() < 0.25,
        4.2,
        true
      );
    }

    return canvas;
  }

  private bakeCornerCrag(seed: number): HTMLCanvasElement {
    const size = 148;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const rand = this.createSeededRand(seed);
    this.drawCartoonBoulder(ctx, rand, size * 0.5, size * 0.5, 48, 42, '#463f45', '#5d555c', '#2a252a', true, 4.4, true);
    return canvas;
  }

  private drawInnerWallShadow(ctx: CanvasRenderingContext2D, bounds: ArenaBounds): void {
    const shadowW = 24;
    ctx.save();
    ctx.fillStyle = 'rgba(11, 10, 12, 0.22)';
    ctx.fillRect(bounds.left, bounds.top, bounds.width, shadowW * 0.72);
    ctx.fillRect(bounds.left, bounds.bottom - shadowW * 0.5, bounds.width, shadowW * 0.5);
    ctx.fillRect(bounds.left, bounds.top, shadowW * 0.65, bounds.height);
    ctx.fillRect(bounds.right - shadowW * 0.65, bounds.top, shadowW * 0.65, bounds.height);
    ctx.restore();
  }

  /**
   * Draws all 4 multi-layered rocky cave walls & corner crags dynamically aligned
   * to the current shrunk `ArenaBounds`.
   */
  private drawClosingCaveWalls(ctx: CanvasRenderingContext2D, bounds: ArenaBounds): void {
    const cx = (bounds.left + bounds.right) * 0.5;
    const cy = (bounds.top + bounds.bottom) * 0.5;

    // 1. Left & Right vertical cave cliff walls
    const vertY = cy - VERT_SLAB_HEIGHT * 0.5;
    ctx.drawImage(this.leftWallSlab, bounds.left - WALL_SLAB_DEPTH + WALL_OVERHANG, vertY);
    ctx.drawImage(this.rightWallSlab, bounds.right - WALL_OVERHANG, vertY);

    // 2. Top & Bottom horizontal cave cliff walls
    const horizX = cx - HORIZ_SLAB_WIDTH * 0.5;
    ctx.drawImage(this.topWallSlab, horizX, bounds.top - WALL_SLAB_DEPTH + WALL_OVERHANG);
    ctx.drawImage(this.bottomWallSlab, horizX, bounds.bottom - WALL_OVERHANG);

    // 3. Oversized sculpted corner crags pinning all 4 corners cleanly
    const cHalf = 74;
    ctx.drawImage(this.cornerCrags[0], bounds.left - cHalf - 10, bounds.top - cHalf - 10);
    ctx.drawImage(this.cornerCrags[1], bounds.right - cHalf + 10, bounds.top - cHalf - 10);
    ctx.drawImage(this.cornerCrags[2], bounds.left - cHalf - 10, bounds.bottom - cHalf + 10);
    ctx.drawImage(this.cornerCrags[3], bounds.right - cHalf + 10, bounds.bottom - cHalf + 10);
  }

  // ==================== GROUND DECALS, BURROW TRAILS & TELEGRAPHS ====================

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
      ctx.ellipse(0, 4, d.radius * 0.85, d.radius * 0.52, 0, 0, Math.PI * 2);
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

  /**
   * Renders the Tunnel Burrower's upturned dirt mounds and jagged crack path across the floor!
   */
  private drawBurrowTrailMarks(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    particles: ParticleSystem
  ): void {
    const marks = particles.burrowMarks;
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (!camera.isPointVisible(m.x, m.y, m.size + 14)) continue;
      const ratio = clamp(m.lifetime / m.maxLifetime, 0, 1);
      const alpha = Math.min(1, ratio * 1.8) * 0.9;

      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.globalAlpha = alpha;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Dark cracked earth fissure underneath
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-m.size * 0.85, 0);
      ctx.lineTo(-m.size * 0.2, -3.5);
      ctx.lineTo(m.size * 0.35, 3.0);
      ctx.lineTo(m.size * 0.85, -1.0);
      ctx.stroke();

      // Upturned cartoon brown dirt clods on both sides of the tunnel furrow
      ctx.fillStyle = PALETTE.dirtMid;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(-m.size * 0.2, -m.size * 0.34, m.size * 0.42, m.size * 0.26, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.dirtLight;
      ctx.beginPath();
      ctx.ellipse(m.size * 0.22, m.size * 0.32, m.size * 0.38, m.size * 0.24, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  /**
   * Renders active underground Burrowers (live moving earth mound) and their unmistakable
   * 0.5s shaking dirt-eruption warning circle right before they jump out!
   */
  private drawBurrowerGroundStates(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    enemies: Enemy[],
    time: number
  ): void {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || e.archetype !== 'burrower') continue;
      if (e.state !== 'burrowed' && e.state !== 'burrow_warn') continue;
      if (!camera.isPointVisible(e.x, e.y, 64)) continue;

      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.state === 'burrow_warn') {
        const prog = e.burrowWarnProgress;
        const shake = 2.2 + prog * 4.2;
        const sx = (Math.random() - 0.5) * shake;
        const sy = (Math.random() - 0.5) * shake;
        const warnR = 38;

        // Crisp filling red-amber danger circle showing exact ambush pop-up radius
        ctx.fillStyle = 'rgba(219, 56, 66, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, warnR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(232, 112, 40, 0.38)';
        ctx.beginPath();
        ctx.arc(0, 0, warnR * prog, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(0, 0, warnR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = Math.floor(time * 24) % 2 === 0 ? PALETTE.amberBright : PALETTE.spawnRed;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, warnR, 0, Math.PI * 2);
        ctx.stroke();

        // Trembling swollen dirt mound about to burst open!
        ctx.translate(sx, sy);
        ctx.fillStyle = PALETTE.dirtMid;
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.ellipse(0, 4, 20 + prog * 5, 13 + prog * 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = PALETTE.dirtLight;
        ctx.beginPath();
        ctx.ellipse(-4, 0, 11, 7, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Actively tunneling fast beneath the floor: churning upturned dirt crest!
        const bob = Math.sin(time * 28 + e.id) * 2.2;
        ctx.fillStyle = PALETTE.dirtMid;
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(0, 3 + bob * 0.4, 17, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = PALETTE.dirtLight;
        ctx.beginPath();
        ctx.ellipse(-3, -1 + bob * 0.3, 9, 6, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  /**
   * Renders the Kamikaze Drone's 0.55s filling crimson blast-radius warning ring!
   */
  private drawDronePrimeTelegraphs(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    enemies: Enemy[],
    time: number
  ): void {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || e.archetype !== 'drone' || e.state !== 'prime') continue;
      const blastR = e.def.droneBlastRadius ?? 110;
      if (!camera.isPointVisible(e.x, e.y, blastR + 24)) continue;

      const prog = clamp(e.primeProgress, 0, 1);
      const flash = Math.floor(time * (18 + prog * 18)) % 2 === 0;

      ctx.save();
      ctx.translate(e.x, e.y);

      // Outer faint blast danger zone
      ctx.fillStyle = 'rgba(219, 44, 44, 0.18)';
      ctx.beginPath();
      ctx.arc(0, 0, blastR, 0, Math.PI * 2);
      ctx.fill();

      // Rapidly expanding inner crimson danger disc filling toward perimeter!
      ctx.fillStyle = flash ? 'rgba(255, 92, 56, 0.44)' : 'rgba(220, 38, 38, 0.34)';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(8, blastR * prog), 0, Math.PI * 2);
      ctx.fill();

      // Crisp inner expanding ring rim
      ctx.strokeStyle = PALETTE.amberBright;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(8, blastR * prog), 0, Math.PI * 2);
      ctx.stroke();

      // Bold solid black ink + crimson outer blast border
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.arc(0, 0, blastR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = flash ? PALETTE.amberBright : '#ff4747';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, blastR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  /**
   * Renders the 0.85s ground warning circle + growing drop shadow for falling cave rocks & fireballs.
   */
  private drawMeteorTelegraphs(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    meteors: SkyMeteor[],
    time: number
  ): void {
    for (let i = 0; i < meteors.length; i++) {
      const m = meteors[i];
      if (!camera.isPointVisible(m.x, m.y, m.radius + 36)) continue;

      const prog = clamp(m.elapsed / Math.max(0.01, m.duration), 0, 1);
      const flash = prog > 0.72 && Math.floor(time * 26) % 2 === 0;

      ctx.save();
      ctx.translate(m.x, m.y);

      // Growing dark impact drop shadow beneath the falling rock/fireball
      ctx.fillStyle = `rgba(11, 10, 12, ${0.18 + prog * 0.34})`;
      ctx.beginPath();
      ctx.ellipse(0, 2, m.radius * (0.35 + prog * 0.65), m.radius * 0.62 * (0.35 + prog * 0.65), 0, 0, Math.PI * 2);
      ctx.fill();

      // Crimson / magma filling danger circle
      ctx.fillStyle = m.isFire ? 'rgba(232, 84, 28, 0.18)' : 'rgba(210, 52, 58, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = m.isFire
        ? flash
          ? 'rgba(255, 168, 56, 0.48)'
          : 'rgba(232, 92, 32, 0.36)'
        : flash
          ? 'rgba(235, 92, 74, 0.46)'
          : 'rgba(204, 46, 54, 0.34)';
      ctx.beginPath();
      ctx.arc(0, 0, m.radius * prog, 0, Math.PI * 2);
      ctx.fill();

      // Bold ink-outlined outer warning ring
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = m.isFire
        ? flash
          ? PALETTE.amberBright
          : PALETTE.ember
        : flash
          ? PALETTE.amberBright
          : PALETTE.spawnRed;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp inner shrinking ring converging toward center
      const shrinkR = Math.max(4, m.radius * (1 - prog * 0.85));
      ctx.strokeStyle = flash ? PALETTE.white : PALETTE.amberBright;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, shrinkR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  /**
   * Draws the falling Cave Rock or Blazing Magma Fireball dropping from high above onto its ground marker!
   */
  private drawFallingMeteors(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    meteors: SkyMeteor[],
    time: number
  ): void {
    for (let i = 0; i < meteors.length; i++) {
      const m = meteors[i];
      const prog = clamp(m.elapsed / Math.max(0.01, m.duration), 0, 1);
      if (prog < 0.48) continue; // Only drop visibly into frame during final 0.44s!
      if (!camera.isPointVisible(m.x, m.y, m.radius + 140)) continue;

      const fallT = clamp((prog - 0.48) / 0.52, 0, 1);
      // Accelerating gravity curve from high ceiling to exact impact point
      const heightOffset = (1 - fallT * fallT) * 440;
      const drawX = m.x;
      const drawY = m.y - heightOffset;

      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (m.isFire) {
        // Blazing Falling Magma Fireball with streaking vertical flame tail!
        const r = m.radius * 0.54;
        const flick = 1 + Math.sin(time * 40 + m.seed) * 0.12;
        ctx.fillStyle = PALETTE.ember;
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.moveTo(0, r * 1.15);
        ctx.quadraticCurveTo(r * 1.25, r * 0.25, r * 0.65, -r * 1.65 * flick);
        ctx.lineTo(0, -r * 1.05);
        ctx.lineTo(-r * 0.65, -r * 1.65 * flick);
        ctx.quadraticCurveTo(-r * 1.25, r * 0.25, 0, r * 1.15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = PALETTE.emberBright;
        ctx.beginPath();
        ctx.arc(0, 2, r * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Chunky Falling Cave Boulder with vertical cartoon speed-lines!
        const r = m.radius * 0.56;
        ctx.strokeStyle = 'rgba(240, 230, 210, 0.55)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-r * 0.65, -r * 0.8);
        ctx.lineTo(-r * 0.65, -r * 2.1);
        ctx.moveTo(r * 0.6, -r * 0.9);
        ctx.lineTo(r * 0.6, -r * 2.3);
        ctx.stroke();

        ctx.rotate(m.seed + fallT * 1.4);
        ctx.fillStyle = '#574f57';
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(r * 1.0, -r * 0.2);
        ctx.lineTo(r * 0.45, -r * 0.95);
        ctx.lineTo(-r * 0.62, -r * 0.78);
        ctx.lineTo(-r * 1.02, r * 0.12);
        ctx.lineTo(-r * 0.42, r * 0.92);
        ctx.lineTo(r * 0.65, r * 0.74);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cel highlight facet
        ctx.fillStyle = '#756b75';
        ctx.beginPath();
        ctx.ellipse(-r * 0.22, -r * 0.28, r * 0.42, r * 0.26, -0.35, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  /**
   * Renders the glowing incandescent ground scorch trail left behind the Tracking Laser Beam!
   */
  private drawBeamScorchTrail(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    trail: BeamScorchPoint[]
  ): void {
    for (let i = 0; i < trail.length; i++) {
      const s = trail[i];
      if (!camera.isPointVisible(s.x, s.y, s.radius + 16)) continue;
      const ratio = clamp(s.lifetime / s.maxLifetime, 0, 1);

      ctx.save();
      ctx.translate(s.x, s.y);

      // Charred black-brown outer burn scar
      ctx.globalAlpha = ratio * 0.56;
      ctx.fillStyle = '#1d1417';
      ctx.beginPath();
      ctx.ellipse(0, 0, s.radius * 1.08, s.radius * 0.74, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glowing molten ember center that cools as it ages
      if (ratio > 0.18) {
        ctx.globalAlpha = Math.pow(ratio, 1.3) * 0.82;
        ctx.fillStyle = ratio > 0.6 ? PALETTE.laserScorch : PALETTE.laserOuter;
        ctx.beginPath();
        ctx.ellipse(0, 0, s.radius * 0.66 * ratio, s.radius * 0.44 * ratio, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawBeamGroundReticle(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    beam: TrackingBeamState,
    time: number
  ): void {
    if (beam.phase !== 'telegraph' && beam.phase !== 'active') return;
    if (!camera.isPointVisible(beam.x, beam.y, beam.radius + 64)) return;

    ctx.save();
    ctx.translate(beam.x, beam.y);

    if (beam.phase === 'telegraph') {
      const prog = clamp(1 - beam.timer / Math.max(0.01, beam.phaseDuration), 0, 1);
      const flash = Math.floor(time * 24) % 2 === 0;
      const r = beam.radius * (1.35 - prog * 0.35);

      ctx.fillStyle = 'rgba(255, 66, 56, 0.2)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 138, 43, 0.38)';
      ctx.beginPath();
      ctx.arc(0, 0, r * prog, 0, Math.PI * 2);
      ctx.fill();

      // Crisp rotating crosshair reticle
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = flash ? PALETTE.laserCore : PALETTE.laserOuter;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(time * 3.5);
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(r * 0.45, 0);
        ctx.lineTo(r * 1.25, 0);
        ctx.stroke();

        ctx.strokeStyle = PALETTE.amberBright;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(r * 0.45, 0);
        ctx.lineTo(r * 1.25, 0);
        ctx.stroke();
      }
    } else {
      // Active burning footprint ring on floor
      const pulse = 1 + Math.sin(time * 42) * 0.1;
      ctx.fillStyle = PALETTE.laserOuter;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, beam.radius * 1.22 * pulse, beam.radius * 0.85 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.laserCore;
      ctx.beginPath();
      ctx.ellipse(0, 0, beam.radius * 0.65 * pulse, beam.radius * 0.45 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Draws the dramatic vertical Ceiling Laser Beam descending from the top of the cavern!
   */
  private drawTrackingBeamColumn(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    beam: TrackingBeamState,
    time: number
  ): void {
    if (beam.phase !== 'telegraph' && beam.phase !== 'active') return;
    if (!camera.isPointVisible(beam.x, beam.y, 120)) return;

    const topY = camera.y - camera.visibleWorldHeight * 0.65 - 120;
    const botY = beam.y;

    ctx.save();
    ctx.lineCap = 'round';

    if (beam.phase === 'telegraph') {
      const prog = clamp(1 - beam.timer / Math.max(0.01, beam.phaseDuration), 0, 1);
      const blink = 0.55 + 0.45 * Math.sin(time * (22 + prog * 28));

      // Hairline pulsing crimson-gold targeting sight descending from the ceiling
      ctx.globalAlpha = 0.45 + prog * 0.45;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 6 + prog * 4;
      ctx.beginPath();
      ctx.moveTo(beam.x, topY);
      ctx.lineTo(beam.x, botY);
      ctx.stroke();

      ctx.strokeStyle = blink > 0.72 ? PALETTE.laserCore : PALETTE.laserOuter;
      ctx.lineWidth = 2.2 + prog * 2.6;
      ctx.beginPath();
      ctx.moveTo(beam.x, topY);
      ctx.lineTo(beam.x, botY);
      ctx.stroke();
    } else {
      // Roaring active vertical plasma laser column!
      const jitter = 1 + Math.sin(time * 58) * 0.12;
      const outerW = beam.radius * 1.65 * jitter;
      const midW = beam.radius * 1.05 * jitter;
      const coreW = beam.radius * 0.48 * jitter;

      // 1. Thick bold black cartoon ink silhouette
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = outerW + 8;
      ctx.beginPath();
      ctx.moveTo(beam.x, topY);
      ctx.lineTo(beam.x, botY);
      ctx.stroke();

      // 2. Blazing crimson outer beam
      ctx.strokeStyle = PALETTE.laserOuter;
      ctx.lineWidth = outerW;
      ctx.beginPath();
      ctx.moveTo(beam.x, topY);
      ctx.lineTo(beam.x, botY);
      ctx.stroke();

      // 3. Hot molten orange inner sheath
      ctx.strokeStyle = PALETTE.laserScorch;
      ctx.lineWidth = midW;
      ctx.beginPath();
      ctx.moveTo(beam.x, topY);
      ctx.lineTo(beam.x, botY);
      ctx.stroke();

      // 4. White-gold searing plasma core
      ctx.strokeStyle = PALETTE.laserCore;
      ctx.lineWidth = coreW;
      ctx.beginPath();
      ctx.moveTo(beam.x, topY);
      ctx.lineTo(beam.x, botY);
      ctx.stroke();

      // 5. Crisp cartoon impact flare burst at the ground contact point
      const flareR = beam.radius * (1.1 + Math.sin(time * 48) * 0.16);
      ctx.fillStyle = PALETTE.laserCore;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(beam.x, botY, flareR * 0.85, flareR * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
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
      const startX = e.radius + 14;
      const laneLen = Math.max(96, e.telegraphLength - startX * 0.45);
      const endX = startX + laneLen;
      const halfW = e.radius * 0.6;
      const tipLen = 28;
      const prog = e.telegraphProgress;
      const fillEndX = startX + laneLen * prog;
      const pulseFast = prog > 0.72 && Math.floor(time * 22) % 2 === 0;

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(angle);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      const traceArrowCorridor = (toX: number) => {
        const clampedTo = Math.max(startX + 10, toX);
        const bodyEnd = Math.max(startX + 6, clampedTo - tipLen);
        ctx.beginPath();
        ctx.moveTo(startX, -halfW);
        ctx.lineTo(bodyEnd, -halfW);
        ctx.lineTo(clampedTo, 0);
        ctx.lineTo(bodyEnd, halfW);
        ctx.lineTo(startX, halfW);
        ctx.lineTo(startX + 10, 0);
        ctx.closePath();
      };

      traceArrowCorridor(endX);
      ctx.fillStyle = 'rgba(26, 16, 18, 0.34)';
      ctx.fill();

      ctx.save();
      traceArrowCorridor(endX);
      ctx.clip();

      ctx.fillStyle = pulseFast ? 'rgba(218, 90, 44, 0.56)' : 'rgba(186, 46, 42, 0.42)';
      ctx.fillRect(startX, -halfW - 2, Math.max(0, fillEndX - startX), halfW * 2 + 4);

      ctx.fillStyle = PALETTE.amberBright;
      ctx.fillRect(fillEndX - 3.5, -halfW - 2, 4.5, halfW * 2 + 4);

      const spacing = 42;
      const scroll = (time * 130) % spacing;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.4;
      for (let cx = startX + 14 + scroll; cx < endX - 18; cx += spacing) {
        ctx.beginPath();
        ctx.moveTo(cx - 8, -halfW * 0.52);
        ctx.lineTo(cx + 4, 0);
        ctx.lineTo(cx - 8, halfW * 0.52);
        ctx.stroke();
      }
      ctx.strokeStyle = pulseFast ? PALETTE.warmBone : PALETTE.amberBright;
      ctx.lineWidth = 2.4;
      for (let cx = startX + 14 + scroll; cx < endX - 18; cx += spacing) {
        ctx.beginPath();
        ctx.moveTo(cx - 8, -halfW * 0.52);
        ctx.lineTo(cx + 4, 0);
        ctx.lineTo(cx - 8, halfW * 0.52);
        ctx.stroke();
      }
      ctx.restore();

      traceArrowCorridor(endX);
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.0;
      ctx.stroke();

      traceArrowCorridor(endX);
      ctx.strokeStyle = pulseFast ? PALETTE.amberBright : '#d9483b';
      ctx.lineWidth = 2.2;
      ctx.stroke();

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

      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, r + 3 - bob, r * 0.85, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = g.color;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 2.8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.28);
      ctx.lineTo(r * 0.92, 0);
      ctx.lineTo(0, r * 1.28);
      ctx.lineTo(-r * 0.92, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff6cc';
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(-r * 0.22, -r * 0.35, r * 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawSingleEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
    const flash = e.hitFlashTimer > 0;

    ctx.save();
    ctx.translate(e.x, e.y);

    // Distinct ground shadow: flying insects cast a crisp circular shadow directly on the floor below them!
    if (e.isFlying) {
      const hoverPulse = 1 - Math.sin(time * 9.5 + e.weaveSeed) * 0.08;
      ctx.fillStyle = 'rgba(11, 10, 12, 0.38)';
      ctx.beginPath();
      ctx.ellipse(0, 13.5, e.radius * 0.92 * hoverPulse, e.radius * 0.46 * hoverPulse, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const shadowY =
        e.archetype === 'charger'
          ? 26.5
          : e.archetype === 'spitter'
            ? 20.5
            : e.archetype === 'burrower'
              ? 19.5
              : 17.5;
      ctx.fillStyle = 'rgba(11, 10, 12, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, shadowY, e.radius * 1.15, e.radius * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (
      (e.archetype === 'charger' && e.state === 'windup') ||
      (e.archetype === 'drone' && e.state === 'prime')
    ) {
      const jitter =
        e.archetype === 'drone'
          ? 2.2 + e.primeProgress * 4.0
          : 1.5 + e.telegraphProgress * 3.2;
      ctx.translate((Math.random() - 0.5) * jitter, (Math.random() - 0.5) * jitter);
    }

    // Draw articulated legs / flapping wings + legless 2D PNG sprite (or 75ms pure white hit flash)
    drawWithSolidWhiteFlash(ctx, this.tintCanvas, this.tintCtx, flash, (targetCtx) => {
      drawCartoonEnemyLocal(targetCtx, e, time);
    });

    // Clean bold Fungal Crimson health bar on damaged non-swarmer enemies
    if (e.hp < e.maxHp && e.archetype !== 'swarmer' && e.state !== 'prime') {
      const bw = e.radius * 1.9;
      const bh = 6;
      const bx = -bw * 0.5;
      const by = e.isFlying ? -e.radius - 42 : -e.radius - 20;
      ctx.fillStyle = PALETTE.outline;
      ctx.beginPath();
      ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 3);
      ctx.fill();
      ctx.fillStyle = PALETTE.charcoalPurple;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = PALETTE.fungalCrimson;
      ctx.fillRect(bx, by, bw * clamp(e.hp / e.maxHp, 0, 1), bh);
    }

    ctx.restore();
  }

  private drawPlayerAndWeapons(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const flash = player.hitFlashTimer > 0;
    const invulnBlink =
      !player.isDashing && player.invulnTimer > 0 && Math.floor(time * 22) % 2 === 0;

    // 1. Weapons behind the player (slotY < player.y)
    for (let i = 0; i < player.weapons.length; i++) {
      const w = player.weapons[i];
      if (w.slotY < player.y - 2) {
        drawCartoonWeapon(ctx, w, player, time);
      }
    }

    // 2. Grumpy Cave Shroom player (LOCKED art style reference)
    ctx.save();
    ctx.translate(player.x, player.y);

    ctx.fillStyle = 'rgba(11, 10, 12, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 17.5, 19, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (player.isDashing) {
      ctx.strokeStyle = 'rgba(240, 230, 210, 0.8)';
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

    // 3. Weapons at/in front of the player (slotY >= player.y)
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
      const fade = Math.pow(ratio, 0.72);
      const progress = 1 - ratio;

      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (sl.style === 'slash') {
        const offsets = [-11, 0, 11];
        for (let c = 0; c < offsets.length; c++) {
          const rOuter = sl.outerRadius + offsets[c] * 0.75 + progress * 7;
          const maxThick = (c === 1 ? 11.5 : 8.0) * (0.28 + 0.72 * ratio);
          const spanScale = c === 1 ? 1.0 : 0.86;
          this.drawTaperedCrescent(
            ctx,
            sl,
            rOuter,
            maxThick,
            sl.arcSpan * spanScale,
            c === 1 ? '#ffffff' : '#ff99b0',
            fade * (c === 1 ? 0.94 : 0.82),
            2.2
          );
        }
      } else {
        const rOuter = sl.outerRadius + progress * 10;
        const maxThick = Math.min(26, sl.outerRadius * 0.22) * (0.2 + 0.8 * ratio);
        this.drawTaperedCrescent(
          ctx,
          sl,
          rOuter,
          maxThick,
          sl.arcSpan,
          PALETTE.warmBone,
          fade * 0.94,
          2.8
        );

        this.drawTaperedCrescent(
          ctx,
          sl,
          rOuter - 2.2,
          maxThick * 0.36,
          sl.arcSpan * 0.78,
          '#ffffff',
          fade * 0.9,
          0
        );

        const trailSpan = sl.arcSpan * 0.72;
        const half = trailSpan * 0.5;
        const trailR = rOuter - maxThick * 1.15;
        ctx.globalAlpha = fade * 0.42;
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2.4 * ratio;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(18, trailR), sl.angle - half, sl.angle + half * 0.75);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawTaperedCrescent(
    ctx: CanvasRenderingContext2D,
    sl: SlashArc,
    outerRadius: number,
    maxThickness: number,
    arcSpan: number,
    fillColor: string,
    alpha: number,
    outlineWidth: number
  ): void {
    const steps = 18;
    const halfSpan = arcSpan * 0.5;
    const startA = sl.angle - sl.dir * halfSpan;
    const endA = sl.angle + sl.dir * halfSpan;

    const outerPts: { x: number; y: number }[] = [];
    const innerPts: { x: number; y: number }[] = [];

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const a = startA + (endA - startA) * t;
      const envelope = Math.sin(t * Math.PI);
      const leadBias = 0.25 + 0.75 * Math.pow(t, 0.58);
      const thickness = maxThickness * Math.pow(envelope, 0.78) * leadBias;

      const rOut = outerRadius - (1 - envelope) * 4.5;
      const rIn = Math.max(14, rOut - thickness);

      const cos = Math.cos(a);
      const sin = Math.sin(a);
      outerPts.push({ x: cos * rOut, y: sin * rOut });
      innerPts.push({ x: cos * rIn, y: sin * rIn });
    }

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.beginPath();
    ctx.moveTo(outerPts[0].x, outerPts[0].y);
    for (let s = 1; s <= steps; s++) {
      ctx.lineTo(outerPts[s].x, outerPts[s].y);
    }
    for (let s = steps - 1; s >= 1; s--) {
      ctx.lineTo(innerPts[s].x, innerPts[s].y);
    }
    ctx.closePath();

    ctx.fillStyle = fillColor;
    ctx.fill();

    if (outlineWidth > 0) {
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = outlineWidth;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawThrustLines(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (let i = 0; i < particles.thrustLines.length; i++) {
      const tl = particles.thrustLines[i];
      const ratio = clamp(tl.lifetime / tl.maxLifetime, 0, 1);
      ctx.save();
      ctx.globalAlpha = ratio * 0.88;
      ctx.lineCap = 'round';
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 8.5 * ratio;
      ctx.beginPath();
      ctx.moveTo(tl.x1, tl.y1);
      ctx.lineTo(tl.x2, tl.y2);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.warmBone;
      ctx.lineWidth = 4.2 * ratio;
      ctx.beginPath();
      ctx.moveTo(tl.x1, tl.y1);
      ctx.lineTo(tl.x2, tl.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShockwaves(
    ctx: CanvasRenderingContext2D,
    particles: ParticleSystem,
    layer: ParticleLayer
  ): void {
    for (let i = 0; i < particles.shockwaves.length; i++) {
      const s = particles.shockwaves[i];
      if (s.layer !== layer) continue;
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
    particles: ParticleSystem,
    layer: ParticleLayer
  ): void {
    for (let i = 0; i < particles.particles.length; i++) {
      const p = particles.particles[i];
      if (p.layer !== layer) continue;
      if (!camera.isPointVisible(p.x, p.y, 18)) continue;

      ctx.save();
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      const r = p.shape === 'dust' ? p.size * (0.62 + 0.55 * (1 - p.alpha)) : p.size;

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

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    for (let i = 0; i < particles.floatingTexts.length; i++) {
      const ft = particles.floatingTexts[i];
      const ratio = clamp(ft.lifetime / ft.maxLifetime, 0, 1);
      const pop = ratio > 0.8 ? 1 + (1 - ratio) * 1.8 : 1;
      const fontSize = Math.round(17 * ft.scale * pop);

      // Keep pure numeric hits LTR, allow Arabic level-up callouts RTL naturally
      const hasArabic = /[\u0600-\u06FF]/.test(ft.text);
      ctx.direction = hasArabic ? 'rtl' : 'ltr';

      ctx.globalAlpha = clamp(ratio * 2.1, 0, 1);
      ctx.font = `900 ${fontSize}px "Cairo", sans-serif`;
      ctx.lineWidth = 4.8;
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
    dmgGrad.addColorStop(0, 'rgba(201, 42, 83, 0)');
    dmgGrad.addColorStop(1, `rgba(201, 42, 83, ${damageAlpha * 0.5})`);
    ctx.fillStyle = dmgGrad;
    ctx.fillRect(0, 0, width, height);
  }

  private drawMinimalJoystick(ctx: CanvasRenderingContext2D, joy: TouchJoystickState): void {
    ctx.save();

    ctx.fillStyle = 'rgba(26, 22, 33, 0.44)';
    ctx.strokeStyle = 'rgba(240, 230, 210, 0.5)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.maxRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(240, 230, 210, 0.84)';
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(joy.currentX, joy.currentY, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
