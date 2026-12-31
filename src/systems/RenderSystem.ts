import { Camera } from '../core/Camera';
import {
  ArenaBounds,
  LootChest,
  MapPowerUp,
  PendingBurrow,
  SporeTrailCloud,
  TouchJoystickState,
  clamp,
} from '../core/types';
import { ARENA_CONFIG, COOP_CONFIG, PALETTE, POWERUP_CONFIG } from '../data/config';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { AcidPuddle, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import { ArenaSystem, BiomePalette } from './ArenaSystem';
import {
  drawCartoonEnemyLocal,
  drawCartoonProjectile,
  drawCartoonWeapon,
  drawGrumpyShroomLocal,
  drawSpawnRedX,
} from './BrotatoArt';
import { BeamScorchPoint, SkyMeteor, TrackingBeamState } from './HazardSystem';
import { ParticleLayer, ParticleSystem, SlashArc } from './ParticleSystem';
import { ActiveShroomClone } from './PowerUpSystem';
import { spriteAtlas } from './SpriteLoader';

export interface RenderWorldState {
  time: number;
  bounds: ArenaBounds;
  player: Player;
  players: Player[];
  clones: ActiveShroomClone[];
  powerUps: MapPowerUp[];
  lootChests: LootChest[];
  sporeClouds: SporeTrailCloud[];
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
  localPlayerId: 1 | 2;
  wave: number;
  isGuest: boolean;
  arena?: ArenaSystem;
}

const WALL_SLAB_DEPTH = 460;
const WALL_OVERHANG = 32;
const HORIZ_SLAB_WIDTH = 2160;
const VERT_SLAB_HEIGHT = 1520;

// Padding around ARENA_CONFIG for the single-drawImage Offscreen Static Arena Cache
const CACHE_PAD_X = 360;
const CACHE_PAD_Y = 300;

interface YSortableActor {
  kind: 'enemy' | 'player' | 'clone';
  y: number;
  enemy?: Enemy;
  player?: Player;
  clone?: ActiveShroomClone;
}

/**
 * Locked 60 FPS High-Contrast 2D Cartoon Renderer (v1.1.1):
 * - Single `drawImage` Offscreen Static Arena Cache (fixed comfortable arena bounds + biome palette
 *   + organic cracked volcanic/venom pools + polygonal cave rocks baked ONCE per wave!).
 * - Zero `ctx.shadowBlur`, zero `ctx.filter`, zero per-frame offscreen hit-flash allocation.
 * - Live pulsing lava/venom bubbles inside pools & organic billowing fading spore clouds.
 */
export class RenderSystem {
  private readonly backdropPattern: CanvasPattern | null;
  private readonly floorCanvas: HTMLCanvasElement;
  private readonly topWallSlab: HTMLCanvasElement;
  private readonly bottomWallSlab: HTMLCanvasElement;
  private readonly leftWallSlab: HTMLCanvasElement;
  private readonly rightWallSlab: HTMLCanvasElement;
  private readonly cornerCrags: HTMLCanvasElement[];

  // Single composite Offscreen Arena Cache drawn in ONE drawImage call per frame!
  private readonly arenaCacheCanvas: HTMLCanvasElement;
  private readonly arenaCacheCtx: CanvasRenderingContext2D;
  private cachedBoundsKey = '';
  public arenaBakeCount = 0;

  private readonly sortedActors: YSortableActor[] = [];
  private readonly actorPool: YSortableActor[] = [];

  constructor() {
    this.arenaCacheCanvas = document.createElement('canvas');
    this.arenaCacheCanvas.width = ARENA_CONFIG.width + CACHE_PAD_X * 2;
    this.arenaCacheCanvas.height = ARENA_CONFIG.height + CACHE_PAD_Y * 2;
    const cacheCtx = this.arenaCacheCanvas.getContext('2d', { alpha: false });
    if (!cacheCtx) {
      throw new Error('Could not initialize offscreen static arena cache');
    }
    this.arenaCacheCtx = cacheCtx;

    const backdropTile = this.bakeCaveRockBackdropTile();
    this.backdropPattern = this.arenaCacheCtx.createPattern(backdropTile, 'repeat');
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

    // Pre-allocate Y-sort slots to avoid per-frame object garbage
    for (let i = 0; i < 128; i++) {
      this.actorPool.push({ kind: 'enemy', y: 0 });
    }
  }

  /**
   * Forces an immediate re-bake of the static arena + cave walls Offscreen Cache (called once per wave).
   */
  public invalidateArenaCache(): void {
    this.cachedBoundsKey = '';
  }

  private ensureArenaCache(
    bounds: ArenaBounds,
    wave: number,
    arena?: ArenaSystem
  ): void {
    // Exact integer bounds + wave + layout + biome key: baked strictly ONCE per wave!
    const layoutKey = arena ? `${arena.layout}:${arena.biome}` : 'open:fungal';
    const boundsKey = `${wave}:${layoutKey}:${Math.round(bounds.left)},${Math.round(bounds.top)},${Math.round(bounds.right)},${Math.round(bounds.bottom)}`;
    if (boundsKey === this.cachedBoundsKey) return;

    this.cachedBoundsKey = boundsKey;
    this.arenaBakeCount += 1;

    const c = this.arenaCacheCtx;
    const cw = this.arenaCacheCanvas.width;
    const ch = this.arenaCacheCanvas.height;

    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = arena ? arena.getPalette().wallOuter : PALETTE.wallOuter;
    c.fillRect(0, 0, cw, ch);

    c.save();
    c.translate(CACHE_PAD_X, CACHE_PAD_Y);

    // 1. Seamless dark cave rock backdrop
    if (this.backdropPattern) {
      c.fillStyle = this.backdropPattern;
      c.fillRect(-CACHE_PAD_X, -CACHE_PAD_Y, cw, ch);
    }

    // 2. Clipped clean matte playable floor + Biome palette tint + inner wall shadow
    c.save();
    c.beginPath();
    c.rect(bounds.left - 8, bounds.top - 8, bounds.width + 16, bounds.height + 16);
    c.clip();
    c.drawImage(this.floorCanvas, 0, 0);
    if (arena && arena.biome !== 'fungal') {
      this.drawBiomeOverlayIntoCache(c, bounds, arena.getPalette());
    }
    this.drawInnerWallShadow(c, bounds);
    c.restore();

    // 3. Layered fixed rocky cave walls & corner crags
    this.drawClosingCaveWalls(c, bounds);

    // 4. Static Arena Layout: Organic Volcanic/Venom Pools & Polygonal Rock Clusters (baked ONCE per wave!)
    if (arena) {
      this.drawStaticLayoutIntoCache(c, arena);
    }

    c.restore();
  }

  private drawBiomeOverlayIntoCache(
    c: CanvasRenderingContext2D,
    bounds: ArenaBounds,
    pal: BiomePalette
  ): void {
    // Subtle flat matte tint over stone floor (no gradients/neon)
    c.fillStyle = pal.id === 'ember' ? 'rgba(92, 28, 16, 0.28)' : 'rgba(18, 56, 44, 0.30)';
    c.fillRect(bounds.left, bounds.top, bounds.width, bounds.height);

    // Muted glowing magma or venom cracks drawn flat with dark ink casing
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const cx = (bounds.left + bounds.right) * 0.5;
    const cy = (bounds.top + bounds.bottom) * 0.5;
    const branches = 6;
    for (let i = 0; i < branches; i++) {
      const a = (i / branches) * Math.PI * 2 + 0.35;
      const sx = cx + Math.cos(a) * (bounds.width * 0.22);
      const sy = cy + Math.sin(a) * (bounds.height * 0.22);
      const mx = sx + Math.cos(a + 0.3) * 90;
      const my = sy + Math.sin(a + 0.3) * 70;
      const ex = mx + Math.cos(a - 0.25) * 110;
      const ey = my + Math.sin(a - 0.25) * 85;

      c.strokeStyle = PALETTE.outline;
      c.lineWidth = 8.5;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(mx, my);
      c.lineTo(ex, ey);
      c.stroke();

      c.strokeStyle = pal.crackColor;
      c.lineWidth = 3.8;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(mx, my);
      c.lineTo(ex, ey);
      c.stroke();
    }
    c.restore();
  }

  /**
   * Traces an organic, smoothly undulating irregular contour for volcanic/venom pools.
   */
  private traceOrganicPoolContour(
    c: CanvasRenderingContext2D,
    rx: number,
    ry: number,
    seed: number,
    scale = 1
  ): void {
    const segs = 18;
    const pts: { x: number; y: number }[] = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const wobble =
        1 +
        Math.sin(a * 3 + seed * 1.7) * 0.085 +
        Math.cos(a * 5 - seed * 2.3) * 0.055 +
        Math.sin(a * 2 + seed * 0.9) * 0.04;
      pts.push({
        x: Math.cos(a) * rx * scale * wobble,
        y: Math.sin(a) * ry * scale * wobble,
      });
    }
    c.beginPath();
    const last = pts[segs - 1];
    const first = pts[0];
    c.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
    for (let s = 0; s < segs; s++) {
      const curr = pts[s];
      const next = pts[(s + 1) % segs];
      c.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
    }
    c.closePath();
  }

  private drawStaticLayoutIntoCache(c: CanvasRenderingContext2D, arena: ArenaSystem): void {
    const pal = arena.getPalette();

    // 1. Organic Volcanic Lava Pools & Venom Pits (cracked rocky rim + cel-shaded flowing pool, ZERO shadowBlur)
    for (let i = 0; i < arena.hazardPits.length; i++) {
      const pit = arena.hazardPits[i];
      const isLava = pit.kind === 'lava';
      const pitSeedKey = i + 1;
      const seed = pitSeedKey * 3.17 + (pit.x * 0.013 + pit.y * 0.017);
      const rand = this.createSeededRand(71000 + pitSeedKey * 1337 + Math.round(pit.x + pit.y));

      c.save();
      c.translate(pit.x, pit.y);
      c.lineJoin = 'round';
      c.lineCap = 'round';

      // Subtle dark scorched apron around the crater rim
      this.traceOrganicPoolContour(c, pit.rx + 15, pit.ry + 14, seed, 1.0);
      c.fillStyle = 'rgba(11, 10, 12, 0.28)';
      c.fill();

      // Dark cracked rocky outer rim with thick 3.6px black outline
      this.traceOrganicPoolContour(c, pit.rx + 8, pit.ry + 7, seed, 1.0);
      c.fillStyle = pal.rockShadow;
      c.strokeStyle = PALETTE.outline;
      c.lineWidth = 3.8;
      c.fill();
      c.stroke();

      // Chipped mid-tone rock rim facets on top-left edge
      c.save();
      this.traceOrganicPoolContour(c, pit.rx + 7, pit.ry + 6, seed, 1.0);
      c.clip();
      c.fillStyle = pal.rockFill;
      c.beginPath();
      c.ellipse(-pit.rx * 0.14, -pit.ry * 0.16, pit.rx * 0.96, pit.ry * 0.88, -0.15, 0, Math.PI * 2);
      c.fill();
      c.restore();

      // Radial surface cracks etched into the dark rocky rim
      c.strokeStyle = PALETTE.outline;
      c.lineWidth = 2.4;
      for (let cr = 0; cr < 7; cr++) {
        const ca = (cr / 7) * Math.PI * 2 + (rand() - 0.5) * 0.35;
        const rIn = 0.88;
        const rOut = 1.08 + rand() * 0.08;
        const sx = Math.cos(ca) * pit.rx * rIn;
        const sy = Math.sin(ca) * pit.ry * rIn;
        const mx = Math.cos(ca + 0.08) * pit.rx * ((rIn + rOut) * 0.5);
        const my = Math.sin(ca + 0.08) * pit.ry * ((rIn + rOut) * 0.5);
        const ex = Math.cos(ca - 0.06) * pit.rx * rOut;
        const ey = Math.sin(ca - 0.06) * pit.ry * rOut;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(mx, my);
        c.lineTo(ex, ey);
        c.stroke();
      }

      // Inner deep molten/venom basin with crisp 3.4px black ink ledge
      this.traceOrganicPoolContour(c, pit.rx - 4, pit.ry - 4, seed + 0.45, 1.0);
      c.fillStyle = isLava ? '#8a2312' : '#1b4f26';
      c.strokeStyle = PALETTE.outline;
      c.lineWidth = 3.4;
      c.fill();
      c.stroke();

      // Clipped flowing flat cel-shaded magma / venom currents inside the basin
      c.save();
      this.traceOrganicPoolContour(c, pit.rx - 5.5, pit.ry - 5.5, seed + 0.45, 1.0);
      c.clip();

      // Mid glowing magma / venom body
      this.traceOrganicPoolContour(c, pit.rx * 0.78, pit.ry * 0.72, seed + 1.35, 1.0);
      c.fillStyle = isLava ? '#d64c19' : '#368a3e';
      c.fill();

      // Flowing inner bright heat/toxin currents (flat organic ribbons)
      c.save();
      c.translate(-pit.rx * 0.12, -pit.ry * 0.1);
      this.traceOrganicPoolContour(c, pit.rx * 0.5, pit.ry * 0.42, seed + 2.4, 1.0);
      c.fillStyle = isLava ? '#f48625' : '#65c44b';
      c.fill();
      c.restore();

      c.save();
      c.translate(pit.rx * 0.24, pit.ry * 0.16);
      this.traceOrganicPoolContour(c, pit.rx * 0.28, pit.ry * 0.24, seed + 4.1, 1.0);
      c.fillStyle = isLava ? '#ffbd45' : '#9ee85c';
      c.fill();
      c.restore();

      // Floating dark cooled basalt crust chunks inside the pool rim
      for (let ch = 0; ch < 3; ch++) {
        const ca = seed + ch * 2.15 + 0.5;
        const dist = 0.56 + rand() * 0.16;
        const cx = Math.cos(ca) * pit.rx * dist;
        const cy = Math.sin(ca) * pit.ry * dist;
        const crx = 9 + rand() * 6;
        const cry = 6 + rand() * 4;
        c.fillStyle = isLava ? '#4a1c17' : '#183622';
        c.strokeStyle = PALETTE.outline;
        c.lineWidth = 2.4;
        c.beginPath();
        c.ellipse(cx, cy, crx, cry, ca * 0.6, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      c.restore();

      // 3-4 small angular rim pebbles hugging the rocky lip
      for (let k = 0; k < 4; k++) {
        const pa = seed * 0.7 + k * 1.62 + (rand() - 0.5) * 0.35;
        const px = Math.cos(pa) * (pit.rx + 9);
        const py = Math.sin(pa) * (pit.ry + 8);
        const pr = 7 + rand() * 5;
        c.fillStyle = k % 2 === 0 ? pal.rockFill : pal.rockShadow;
        c.strokeStyle = PALETTE.outline;
        c.lineWidth = 2.8;
        c.beginPath();
        c.moveTo(px - pr, py + pr * 0.2);
        c.lineTo(px - pr * 0.35, py - pr * 0.78);
        c.lineTo(px + pr * 0.68, py - pr * 0.55);
        c.lineTo(px + pr * 0.92, py + pr * 0.35);
        c.lineTo(px + pr * 0.1, py + pr * 0.8);
        c.closePath();
        c.fill();
        c.stroke();
      }

      c.restore();
    }

    // 2. Multi-faceted Polygonal Static Cave Rocks (silhouette matched 100% to physical p.radius!)
    for (let i = 0; i < arena.pillars.length; i++) {
      const p = arena.pillars[i];
      const rand = this.createSeededRand(91000 + (i + 1) * 2657 + Math.round(p.x * 3 + p.y * 5));
      const r = p.radius;
      const verts = 9;
      const phase = rand() * Math.PI * 2;
      const pts: { x: number; y: number }[] = [];

      // Keep every vertex tightly at 0.97..1.03 * r so drawn silhouette == hard physical collision circle!
      for (let v = 0; v < verts; v++) {
        const a = phase + (v / verts) * Math.PI * 2 + (rand() - 0.5) * 0.12;
        const rad = r * (0.97 + rand() * 0.06);
        pts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
      }

      const traceRockPoly = (scale = 1, oy = 0) => {
        c.beginPath();
        c.moveTo(pts[0].x * scale, pts[0].y * scale + oy);
        for (let v = 1; v < pts.length; v++) {
          c.lineTo(pts[v].x * scale, pts[v].y * scale + oy);
        }
        c.closePath();
      };

      c.save();
      c.translate(p.x, p.y);
      c.lineJoin = 'round';
      c.lineCap = 'round';

      // Ground drop shadow directly beneath the rock base
      c.fillStyle = 'rgba(11, 10, 12, 0.38)';
      traceRockPoly(1.04, 8);
      c.fill();

      // Main angular rock body (matches cave wall rock color palette!)
      traceRockPoly(1.0, 0);
      c.fillStyle = pal.rockFill;
      c.fill();

      // Clipped angular cel-shaded cliff facets & internal ridge cracks
      c.save();
      traceRockPoly(1.0, 0);
      c.clip();

      // Lower-right deep shadow cliff face
      c.fillStyle = pal.rockShadow;
      c.beginPath();
      c.moveTo(-r * 0.72, r * 0.56);
      c.lineTo(-r * 0.06, r * 0.18);
      c.lineTo(r * 0.48, -r * 0.18);
      c.lineTo(r * 1.15, -r * 0.45);
      c.lineTo(r * 1.2, r * 1.2);
      c.lineTo(-r * 1.1, r * 1.2);
      c.closePath();
      c.fill();

      // Upper-left chiseled crown highlight facet
      c.fillStyle = pal.rockHighlight;
      c.beginPath();
      c.moveTo(-r * 0.78, -r * 0.12);
      c.lineTo(-r * 0.48, -r * 0.74);
      c.lineTo(r * 0.24, -r * 0.78);
      c.lineTo(r * 0.36, -r * 0.28);
      c.lineTo(-r * 0.18, -r * 0.02);
      c.closePath();
      c.fill();

      // Secondary top ridge edge line & stone fissure cracks
      c.strokeStyle = 'rgba(11, 10, 12, 0.62)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-r * 0.54, r * 0.32);
      c.lineTo(-r * 0.08, r * 0.12);
      c.lineTo(r * 0.38, -r * 0.22);
      c.lineTo(r * 0.68, -r * 0.38);
      c.stroke();

      c.lineWidth = 2.0;
      c.beginPath();
      c.moveTo(-r * 0.08, r * 0.12);
      c.lineTo(-r * 0.26, -r * 0.34);
      c.moveTo(r * 0.22, r * 0.18);
      c.lineTo(r * 0.52, r * 0.42);
      c.stroke();

      // Small biome moss / ember accent clump hugging the top-left ridge
      c.fillStyle = pal.mossHi;
      c.strokeStyle = PALETTE.outline;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(-r * 0.48, -r * 0.54);
      c.lineTo(-r * 0.12, -r * 0.72);
      c.lineTo(r * 0.18, -r * 0.52);
      c.lineTo(-r * 0.08, -r * 0.36);
      c.lineTo(-r * 0.42, -r * 0.38);
      c.closePath();
      c.fill();
      c.stroke();

      c.restore();

      // Thick 3.6px black cartoon ink outline matching the cave wall style
      traceRockPoly(1.0, 0);
      c.strokeStyle = PALETTE.outline;
      c.lineWidth = 3.6;
      c.stroke();

      c.restore();
    }
  }

  /**
   * Lightweight live animated lava/venom bubbles pulsing gently inside static hazard pools.
   * Zero shadowBlur, flat cel-shaded cartoon style, 60 FPS locked.
   */
  private drawHazardPitBubbles(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    arena: ArenaSystem,
    time: number
  ): void {
    for (let i = 0; i < arena.hazardPits.length; i++) {
      const pit = arena.hazardPits[i];
      if (!camera.isPointVisible(pit.x, pit.y, Math.max(pit.rx, pit.ry) + 24)) continue;
      const isLava = pit.kind === 'lava';
      const fill = isLava ? '#ffb838' : '#96eb54';
      const hi = isLava ? '#fff0a6' : '#dcff9c';
      const pitKey = i + 1;

      ctx.save();
      ctx.translate(pit.x, pit.y);

      for (let b = 0; b < 4; b++) {
        const cycleDur = 1.65 + (b % 3) * 0.45;
        const raw = (time / cycleDur + pitKey * 0.37 + b * 0.29) % 1;
        const ang = pitKey * 2.1 + b * 1.57 + Math.floor(time / cycleDur + b * 0.29) * 1.3;
        const distFrac = 0.24 + ((b * 0.19) % 0.42);
        const bx = Math.cos(ang) * pit.rx * distFrac;
        const by = Math.sin(ang) * pit.ry * distFrac;

        if (raw < 0.78) {
          // Swelling glowing lava/venom bubble dome
          const t = raw / 0.78;
          const r = (2.5 + t * 5.8) * (1 + Math.sin(t * Math.PI) * 0.14);
          ctx.fillStyle = fill;
          ctx.strokeStyle = PALETTE.outline;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (r > 3.6) {
            ctx.fillStyle = hi;
            ctx.beginPath();
            ctx.arc(bx - r * 0.28, by - r * 0.28, r * 0.32, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Quick crisp bubble pop ring
          const popT = (raw - 0.78) / 0.22;
          const popR = 7.5 + popT * 6.5;
          ctx.globalAlpha = 1 - popT;
          ctx.strokeStyle = hi;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(bx, by, popR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      ctx.restore();
    }
  }

  public render(ctx: CanvasRenderingContext2D, camera: Camera, world: RenderWorldState): void {
    const w = camera.viewportWidth;
    const h = camera.viewportHeight;
    const { bounds } = world;

    // Bake Offscreen Static Arena Cache strictly ONCE per wave (fixed arena bounds + biome palette)!
    this.ensureArenaCache(bounds, world.wave, world.arena);

    // Screen-space base fill
    camera.resetTransform(ctx);
    ctx.fillStyle = world.arena ? world.arena.getPalette().wallOuter : PALETTE.voidBg;
    ctx.fillRect(0, 0, w, h);

    // Enter world space
    camera.applyTransform(ctx);

    // ==================== LAYER 0+1a: SINGLE drawImage STATIC ARENA + WALLS CACHE ====================
    ctx.drawImage(this.arenaCacheCanvas, -CACHE_PAD_X, -CACHE_PAD_Y);

    // ==================== LAYER 1a2: SUBTLE PULSING LAVA/VENOM BUBBLES ====================
    if (world.arena && world.arena.hazardPits.length > 0) {
      this.drawHazardPitBubbles(ctx, camera, world.arena, world.time);
    }

    // ==================== LAYER 1b: GROUND DECALS, BURROW FISSURES, HAZARDS & TELEGRAPHS ====================
    this.drawFloorDecals(ctx, camera, world.particles);
    this.drawBurrowFissures(ctx, camera, world.particles);
    this.drawAcidPuddles(ctx, camera, world.acidPuddles, world.time);
    this.drawSporeTrailClouds(ctx, camera, world.sporeClouds, world.time);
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
    this.drawReviveCircles(ctx, camera, world.players, world.time);

    // ==================== LAYER 2: GROUND PARTICLES, SHARDS, ELITE LOOT CRATES & MAP POWER-UPS ====================
    this.drawShockwaves(ctx, world.particles, 'ground');
    this.drawParticles(ctx, camera, world.particles, 'ground');
    this.drawXpGems(ctx, camera, world.xpGems, world.time);
    this.drawPowerUps(ctx, camera, world.powerUps, world.time);
    this.drawLootChests(ctx, camera, world.lootChests, world.time);

    // ==================== LAYER 3: Y-SORTED ENEMIES, PLAYERS, CLONES & WEAPONS ====================
    this.drawSlashArcs(ctx, world.particles);
    this.drawThrustLines(ctx, world.particles);

    this.sortedActors.length = 0;
    let poolIdx = 0;
    const pushActor = (
      kind: 'enemy' | 'player' | 'clone',
      y: number,
      enemy?: Enemy,
      player?: Player,
      clone?: ActiveShroomClone
    ) => {
      if (poolIdx >= this.actorPool.length) {
        this.actorPool.push({ kind, y });
      }
      const slot = this.actorPool[poolIdx++];
      slot.kind = kind;
      slot.y = y;
      slot.enemy = enemy;
      slot.player = player;
      slot.clone = clone;
      this.sortedActors.push(slot);
    };

    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (
        e.alive &&
        e.state !== 'burrowed' &&
        e.state !== 'burrow_warn' &&
        camera.isPointVisible(e.x, e.y, e.radius + 92)
      ) {
        pushActor('enemy', e.y, e);
      }
    }
    for (let i = 0; i < world.players.length; i++) {
      const pl = world.players[i];
      pushActor('player', pl.y, undefined, pl);
    }
    for (let i = 0; i < world.clones.length; i++) {
      const cl = world.clones[i];
      pushActor('clone', cl.actor.y, undefined, undefined, cl);
    }

    this.sortedActors.sort((a, b) => a.y - b.y);

    const isCoop = world.players.length > 1;
    for (let i = 0; i < this.sortedActors.length; i++) {
      const a = this.sortedActors[i];
      if (a.kind === 'enemy' && a.enemy) {
        this.drawSingleEnemy(ctx, a.enemy, world.time);
      } else if (a.kind === 'player' && a.player) {
        this.drawPlayerAndWeapons(ctx, a.player, world.time, isCoop, false);
      } else if (a.kind === 'clone' && a.clone) {
        this.drawPlayerAndWeapons(ctx, a.clone.actor, world.time, false, true);
      }
    }

    // Ranged projectiles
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

    // ==================== SCREEN-SPACE OVERLAYS ====================
    camera.resetTransform(ctx);
    if (isCoop && !world.isMenuPreview) {
      const teammate = world.players.find((p) => p.playerId !== world.localPlayerId);
      if (teammate) {
        this.drawTeammateCompass(ctx, camera, teammate, world.time);
      }
    }

    if (world.damageVignetteAlpha > 0.01) {
      this.drawDamageFlash(ctx, w, h, world.damageVignetteAlpha);
    }

    if (world.joystick.active || (world.joystick.mode === 'fixed' && !world.isMenuPreview)) {
      this.drawMinimalJoystick(ctx, world.joystick);
    }
  }

  // ==================== PROCEDURAL CARTOON ROCK & CLEAN FLOOR BAKERS ====================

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

  private bakeCaveRockBackdropTile(): HTMLCanvasElement {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const rand = this.createSeededRand(881723);
    ctx.fillStyle = PALETTE.wallOuter;
    ctx.fillRect(0, 0, size, size);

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

    return canvas;
  }

  /**
   * Clean Matte Playable Stone Floor (v0.8):
   * ZERO translucent dark ovals / water-stain patches!
   * Strictly flat matte stone with crisp, subtle cartoon cracks and small pebbles only.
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

    // Light crisp cartoon stone cracks ONLY (zero blotchy ovals!)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 34; i++) {
      const cx = pad + 40 + rand() * (W - pad * 2 - 80);
      const cy = pad + 40 + rand() * (H - pad * 2 - 80);
      const ang = rand() * Math.PI * 2;
      const len1 = 10 + rand() * 13;
      const len2 = 8 + rand() * 11;
      const bend = (rand() - 0.5) * 0.85;

      const mx = cx + Math.cos(ang) * len1;
      const my = cy + Math.sin(ang) * len1;
      const ex = mx + Math.cos(ang + bend) * len2;
      const ey = my + Math.sin(ang + bend) * len2;

      ctx.strokeStyle = 'rgba(240, 230, 210, 0.07)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 1.3);
      ctx.lineTo(mx, my + 1.3);
      ctx.lineTo(ex, ey + 1.3);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(18, 14, 22, 0.36)';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
      if (i % 3 === 0) {
        const branchA = ang + (rand() > 0.5 ? 0.95 : -0.95);
        ctx.moveTo(mx, my);
        ctx.lineTo(
          mx + Math.cos(branchA) * (6 + rand() * 6),
          my + Math.sin(branchA) * (6 + rand() * 6)
        );
      }
      ctx.stroke();
    }

    // Light crisp cartoon pebbles
    for (let i = 0; i < 64; i++) {
      const px = pad + 26 + rand() * (W - pad * 2 - 52);
      const py = pad + 26 + rand() * (H - pad * 2 - 52);
      const stones = i % 4 === 0 ? 2 : 1;

      for (let s = 0; s < stones; s++) {
        const ox = s === 0 ? 0 : (rand() - 0.5) * 14;
        const oy = s === 0 ? 0 : (rand() - 0.5) * 10;
        const rx = (s === 0 ? 3.6 : 2.4) + rand() * 2.4;
        const ry = rx * (0.62 + rand() * 0.16);
        const rot = (rand() - 0.5) * 0.8;

        ctx.save();
        ctx.translate(px + ox, py + oy);
        ctx.rotate(rot);

        ctx.fillStyle = (i + s) % 2 === 0 ? PALETTE.pebbleLight : PALETTE.pebbleDark;
        ctx.strokeStyle = 'rgba(11, 10, 12, 0.48)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (rx > 4.4) {
          ctx.fillStyle = 'rgba(240, 230, 210, 0.14)';
          ctx.beginPath();
          ctx.ellipse(-rx * 0.25, -ry * 0.28, rx * 0.34, ry * 0.22, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    return canvas;
  }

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
    const outDir = side === 'top' ? -1 : 1;

    ctx.fillStyle = PALETTE.wallOuter;
    if (side === 'top') {
      ctx.fillRect(0, 0, W, edgeY - 6);
    } else {
      ctx.fillRect(0, edgeY + 6, W, H - edgeY - 6);
    }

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
    const shadowW = 22;
    ctx.fillStyle = 'rgba(11, 10, 12, 0.2)';
    ctx.fillRect(bounds.left, bounds.top, bounds.width, shadowW * 0.72);
    ctx.fillRect(bounds.left, bounds.bottom - shadowW * 0.5, bounds.width, shadowW * 0.5);
    ctx.fillRect(bounds.left, bounds.top, shadowW * 0.65, bounds.height);
    ctx.fillRect(bounds.right - shadowW * 0.65, bounds.top, shadowW * 0.65, bounds.height);
  }

  private drawClosingCaveWalls(ctx: CanvasRenderingContext2D, bounds: ArenaBounds): void {
    const cx = (bounds.left + bounds.right) * 0.5;
    const cy = (bounds.top + bounds.bottom) * 0.5;

    const vertY = cy - VERT_SLAB_HEIGHT * 0.5;
    ctx.drawImage(this.leftWallSlab, bounds.left - WALL_SLAB_DEPTH + WALL_OVERHANG, vertY);
    ctx.drawImage(this.rightWallSlab, bounds.right - WALL_OVERHANG, vertY);

    const horizX = cx - HORIZ_SLAB_WIDTH * 0.5;
    ctx.drawImage(this.topWallSlab, horizX, bounds.top - WALL_SLAB_DEPTH + WALL_OVERHANG);
    ctx.drawImage(this.bottomWallSlab, horizX, bounds.bottom - WALL_OVERHANG);

    const cHalf = 74;
    ctx.drawImage(this.cornerCrags[0], bounds.left - cHalf - 10, bounds.top - cHalf - 10);
    ctx.drawImage(this.cornerCrags[1], bounds.right - cHalf + 10, bounds.top - cHalf - 10);
    ctx.drawImage(this.cornerCrags[2], bounds.left - cHalf - 10, bounds.bottom - cHalf + 10);
    ctx.drawImage(this.cornerCrags[3], bounds.right - cHalf + 10, bounds.bottom - cHalf + 10);
  }

  // ==================== CLEAN GROUND VFX, FISSURES & TELEGRAPHS ====================

  private drawFloorDecals(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    particles: ParticleSystem
  ): void {
    for (let i = 0; i < particles.decals.length; i++) {
      const d = particles.decals[i];
      if (!camera.isPointVisible(d.x, d.y, d.radius + 12)) continue;
      const lifeRatio = clamp(d.lifetime / Math.max(0.1, d.maxLifetime), 0, 1);
      const alpha = lifeRatio * lifeRatio * 0.18;
      if (alpha < 0.015) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y + 3, d.radius * 0.78, d.radius * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Upgraded Tunnel Burrower Trail (v0.8):
   * Thin earthy cracked-soil fissure fading cleanly over 1.0s — ZERO repeated brown circles!
   */
  private drawBurrowFissures(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    particles: ParticleSystem
  ): void {
    const segs = particles.burrowFissures;
    if (segs.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < segs.length; i++) {
      const f = segs[i];
      if (!camera.isPointVisible(f.midX, f.midY, 48)) continue;
      const ratio = clamp(f.lifetime / f.maxLifetime, 0, 1);
      if (ratio < 0.03) continue;

      // Raised light-dirt fissure lip
      ctx.globalAlpha = ratio * 0.75;
      ctx.strokeStyle = PALETTE.dirtLight;
      ctx.lineWidth = 5.2 * (0.55 + 0.45 * ratio);
      ctx.beginPath();
      ctx.moveTo(f.x1, f.y1);
      ctx.lineTo(f.midX, f.midY);
      ctx.lineTo(f.x2, f.y2);
      ctx.stroke();

      // Thin sharp dark soil crack inside
      ctx.globalAlpha = ratio * 0.92;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 2.4 * (0.5 + 0.5 * ratio);
      ctx.beginPath();
      ctx.moveTo(f.x1, f.y1);
      ctx.lineTo(f.midX, f.midY);
      ctx.lineTo(f.x2, f.y2);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Upgraded Tunnel Burrower Underground Mound:
   * Vibrating jagged dirt lump plowing beneath the stone floor + crisp eruption warning!
   */
  private drawBurrowerGroundStates(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    enemies: Enemy[],
    time: number
  ): void {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      if (e.archetype !== 'burrower' || (e.state !== 'burrowed' && e.state !== 'burrow_warn')) {
        continue;
      }
      if (!camera.isPointVisible(e.x, e.y, 64)) continue;

      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.state === 'burrow_warn') {
        const prog = e.burrowWarnProgress;
        const shake = 2.5 + prog * 4.2;
        const sx = Math.sin(time * 74 + e.id) * shake * 0.6;
        const sy = Math.cos(time * 68 + e.id) * shake * 0.5;
        const warnR = 36;

        ctx.fillStyle = 'rgba(219, 56, 66, 0.16)';
        ctx.beginPath();
        ctx.arc(0, 0, warnR, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -time * 52;
        ctx.strokeStyle = Math.floor(time * 22) % 2 === 0 ? PALETTE.amberBright : PALETTE.spawnRed;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(0, 0, warnR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Swelling vibrating jagged dirt clod about to burst!
        ctx.translate(sx, sy);
        this.drawJaggedDirtMound(ctx, 18 + prog * 6, 12 + prog * 4);
      } else {
        // Rapidly vibrating subterranean dirt mound plowing forward!
        const vibX = Math.sin(time * 54 + e.id * 3) * 2.2;
        const vibY = Math.cos(time * 48 + e.id * 2) * 1.6;
        ctx.translate(vibX, vibY);
        this.drawJaggedDirtMound(ctx, 15.5, 10);
      }

      ctx.restore();
    }
  }

  private drawJaggedDirtMound(ctx: CanvasRenderingContext2D, rx: number, ry: number): void {
    ctx.lineJoin = 'round';
    ctx.fillStyle = PALETTE.dirtMid;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-rx, 3);
    ctx.lineTo(-rx * 0.62, -ry * 0.85);
    ctx.lineTo(-rx * 0.12, -ry * 0.45);
    ctx.lineTo(rx * 0.22, -ry);
    ctx.lineTo(rx * 0.72, -ry * 0.65);
    ctx.lineTo(rx, 3);
    ctx.quadraticCurveTo(0, ry * 0.65, -rx, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.dirtLight;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.48, -ry * 0.2);
    ctx.lineTo(rx * 0.12, -ry * 0.72);
    ctx.lineTo(rx * 0.45, -ry * 0.15);
    ctx.closePath();
    ctx.fill();
  }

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

      ctx.fillStyle = 'rgba(219, 44, 44, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, blastR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = flash ? 'rgba(255, 92, 56, 0.4)' : 'rgba(220, 38, 38, 0.3)';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(8, blastR * prog), 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.arc(0, 0, blastR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = flash ? PALETTE.amberBright : '#ff4747';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, blastR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  /**
   * Upgraded Falling Rock / Fireball Telegraph (v0.8):
   * Smoothly growing dark impact shadow + rotating dashed cartoon warning ring (NO crude orange circles!).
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
      const flash = prog > 0.72 && Math.floor(time * 24) % 2 === 0;
      const shadowScale = 0.28 + prog * 0.72;

      ctx.save();
      ctx.translate(m.x, m.y);

      // 1. Growing dark impact shadow at exact landing center
      ctx.fillStyle = `rgba(11, 10, 12, ${0.22 + prog * 0.44})`;
      ctx.beginPath();
      ctx.ellipse(0, 3, m.radius * 0.85 * shadowScale, m.radius * 0.54 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Crisp rotating dashed cartoon warning ring
      ctx.save();
      ctx.rotate(time * (m.isFire ? 2.4 : 1.7) + m.seed);
      ctx.setLineDash([11, 8]);
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = m.isFire
        ? flash
          ? PALETTE.amberBright
          : PALETTE.ember
        : flash
          ? PALETTE.warmBone
          : PALETTE.spawnRed;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Tiny center impact crosshair dot
      ctx.fillStyle = flash ? PALETTE.white : PALETTE.amberBright;
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  /**
   * Upgraded Falling Rocks & Fireballs (v0.8):
   * Drawn visibly plummeting fast all the way from the top of the screen straight into the shadow center!
   */
  private drawFallingMeteors(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    meteors: SkyMeteor[],
    time: number
  ): void {
    const startHeight = Math.max(580, camera.visibleWorldHeight * 0.78 + 120);
    for (let i = 0; i < meteors.length; i++) {
      const m = meteors[i];
      const prog = clamp(m.elapsed / Math.max(0.01, m.duration), 0, 1);
      // First ~22% shows clear ground shadow & warning ring; remaining ~78% (~1.1s) visibly plummets from top of screen!
      if (prog < 0.2) continue;
      if (!camera.isPointVisible(m.x, m.y, m.radius + 220)) continue;

      const fallT = clamp((prog - 0.2) / 0.8, 0, 1);
      const heightOffset = (1 - fallT * fallT) * startHeight;
      const drawX = m.x;
      const drawY = m.y - heightOffset;

      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (m.isFire) {
        const r = m.radius * 0.56;
        const flick = 1 + Math.sin(time * 42 + m.seed) * 0.14;

        // Streaking outer flame plume trailing upward
        ctx.fillStyle = 'rgba(232, 112, 40, 0.42)';
        ctx.beginPath();
        ctx.moveTo(0, r * 0.9);
        ctx.quadraticCurveTo(r * 1.45, -r * 0.2, 0, -r * 3.1 * flick);
        ctx.quadraticCurveTo(-r * 1.45, -r * 0.2, 0, r * 0.9);
        ctx.fill();

        // Bold cartoon blazing fireball with ink outline
        ctx.fillStyle = PALETTE.ember;
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.moveTo(0, r * 1.15);
        ctx.quadraticCurveTo(r * 1.22, r * 0.25, r * 0.65, -r * 1.75 * flick);
        ctx.lineTo(0, -r * 1.05);
        ctx.lineTo(-r * 0.65, -r * 1.75 * flick);
        ctx.quadraticCurveTo(-r * 1.22, r * 0.25, 0, r * 1.15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = PALETTE.emberBright;
        ctx.beginPath();
        ctx.arc(0, 2, r * 0.58, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 3, r * 0.26, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const r = m.radius * 0.58;

        // Crisp vertical comic falling speed lines
        ctx.strokeStyle = 'rgba(240, 230, 210, 0.62)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, -r * 0.9);
        ctx.lineTo(-r * 0.68, -r * 2.7);
        ctx.moveTo(0, -r * 1.1);
        ctx.lineTo(0, -r * 3.1);
        ctx.moveTo(r * 0.64, -r * 0.95);
        ctx.lineTo(r * 0.64, -r * 2.6);
        ctx.stroke();

        // Spinning chunky jagged cave rock boulder
        ctx.rotate(m.seed + fallT * 2.4);
        ctx.fillStyle = '#5c535c';
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(r * 1.02, -r * 0.2);
        ctx.lineTo(r * 0.45, -r * 0.96);
        ctx.lineTo(-r * 0.62, -r * 0.78);
        ctx.lineTo(-r * 1.02, r * 0.14);
        ctx.lineTo(-r * 0.42, r * 0.94);
        ctx.lineTo(r * 0.66, r * 0.76);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cel shade & highlight facets
        ctx.fillStyle = '#7e737e';
        ctx.beginPath();
        ctx.ellipse(-r * 0.22, -r * 0.3, r * 0.44, r * 0.26, -0.35, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-r * 0.25, r * 0.15);
        ctx.lineTo(r * 0.15, r * 0.32);
        ctx.lineTo(r * 0.35, r * 0.05);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  /**
   * Upgraded Tracking Laser Scorch Trail (v0.8):
   * Smooth continuous `lineTo` molten burn scar fading cleanly over 1.2s — ZERO disconnected circles!
   */
  private drawBeamScorchTrail(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    trail: BeamScorchPoint[]
  ): void {
    if (trail.length < 2) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      if (!camera.isPointVisible(b.x, b.y, b.radius + 32)) continue;
      const ratio = clamp(b.lifetime / Math.max(0.01, b.maxLifetime), 0, 1);
      if (ratio < 0.03) continue;

      // 1. Soft charred dark outer burn scar
      ctx.globalAlpha = ratio * 0.48;
      ctx.strokeStyle = '#1b1215';
      ctx.lineWidth = b.radius * 1.35 * (0.45 + 0.55 * ratio);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // 2. Incandescent molten ember center line cooling down cleanly
      if (ratio > 0.15) {
        ctx.globalAlpha = ratio * ratio * 0.85;
        ctx.strokeStyle = ratio > 0.55 ? PALETTE.laserScorch : PALETTE.laserOuter;
        ctx.lineWidth = b.radius * 0.55 * ratio;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    ctx.restore();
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
      const r = beam.radius * (1.3 - prog * 0.3);

      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -time * 48;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = flash ? PALETTE.laserCore : PALETTE.laserOuter;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner converging aim dot
      ctx.fillStyle = PALETTE.laserOuter;
      ctx.beginPath();
      ctx.arc(0, 0, 4 + prog * 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const pulse = 1 + Math.sin(time * 44) * 0.1;
      ctx.fillStyle = 'rgba(255, 66, 56, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 0, beam.radius * 1.4 * pulse, beam.radius * 0.92 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.laserCore;
      ctx.beginPath();
      ctx.ellipse(0, 0, beam.radius * 0.65 * pulse, beam.radius * 0.42 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Upgraded Tracking Laser Beam (v0.8):
   * - Telegraph: clean scrolling dashed targeting sight line descending from ceiling.
   * - Active: vibrant 3-layer live plasma column (translucent red-orange sheath + pulsing inner
   *   energy band + undulating white-yellow plasma core + crisp impact flare sparks!).
   */
  private drawTrackingBeamColumn(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    beam: TrackingBeamState,
    time: number
  ): void {
    if (beam.phase !== 'telegraph' && beam.phase !== 'active') return;
    if (!camera.isPointVisible(beam.x, beam.y, 120)) return;

    const topY = camera.y - camera.visibleWorldHeight * 0.65 - 100;
    const botY = beam.y;

    ctx.save();
    ctx.lineCap = 'round';

    if (beam.phase === 'telegraph') {
      const prog = clamp(1 - beam.timer / Math.max(0.01, beam.phaseDuration), 0, 1);
      const blink = Math.floor(time * (18 + prog * 22)) % 2 === 0;

      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -time * 180;
      ctx.globalAlpha = 0.55 + prog * 0.4;

      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.5 + prog * 2.5;
      ctx.beginPath();
      ctx.moveTo(beam.x, topY);
      ctx.lineTo(beam.x, botY);
      ctx.stroke();

      ctx.strokeStyle = blink ? PALETTE.laserCore : PALETTE.laserOuter;
      ctx.lineWidth = 2.4 + prog * 1.6;
      ctx.beginPath();
      ctx.moveTo(beam.x, topY);
      ctx.lineTo(beam.x, botY);
      ctx.stroke();
    } else {
      const wave = Math.sin(time * 54);
      const outerW = beam.radius * (1.85 + wave * 0.14);
      const midW = beam.radius * (1.02 - wave * 0.1);
      const coreW = beam.radius * (0.42 + wave * 0.08);

      // Layer 1: Translucent fiery crimson-orange energy sheath
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = PALETTE.laserOuter;
      ctx.lineWidth = outerW;
      ctx.beginPath();
      ctx.moveTo(beam.x, topY);
      ctx.lineTo(beam.x, botY);
      ctx.stroke();

      // Layer 2: Vibrant molten orange-red mid sheath
      ctx.globalAlpha = 0.88;
      ctx.strokeStyle = PALETTE.laserScorch;
      ctx.lineWidth = midW;
      ctx.beginPath();
      ctx.moveTo(beam.x, topY);
      ctx.lineTo(beam.x, botY);
      ctx.stroke();

      // Layer 3: Oscillating white-yellow searing core wave (drawn as clean segmented energy ribbon)
      ctx.globalAlpha = 1;
      ctx.strokeStyle = PALETTE.laserCore;
      ctx.lineWidth = coreW;
      ctx.beginPath();
      const segs = 10;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const y = topY + (botY - topY) * t;
        const wobbleX = s === segs ? 0 : Math.sin(time * 48 + s * 1.4) * 3.4;
        if (s === 0) ctx.moveTo(beam.x + wobbleX, y);
        else ctx.lineTo(beam.x + wobbleX, y);
      }
      ctx.stroke();

      // Impact star-sparks flaring right where the laser scorches the cavern floor
      const flareR = beam.radius * (0.95 + Math.sin(time * 46) * 0.18);
      ctx.fillStyle = PALETTE.laserCore;
      ctx.strokeStyle = PALETTE.laserOuter;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(beam.x, botY, flareR, flareR * 0.56, 0, 0, Math.PI * 2);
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
      const fade = clamp(lifeRatio * 2.2, 0, 1);
      const r = p.radius * shrink;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = 0.78 * fade;

      ctx.fillStyle = PALETTE.venom;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.venomBright;
      for (let b = 0; b < 2; b++) {
        const cycle = (time * 1.8 + p.seed + b * 0.45) % 1;
        const bx = Math.cos(p.seed + b * 2.4) * r * 0.42;
        const by = Math.sin(p.seed + b * 2.4) * r * 0.25;
        ctx.beginPath();
        ctx.arc(bx, by, 1.8 + cycle * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawSporeTrailClouds(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    clouds: SporeTrailCloud[],
    time: number
  ): void {
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      if (!camera.isPointVisible(c.x, c.y, c.radius + 26)) continue;
      const ratio = clamp(c.lifetime / Math.max(0.05, c.maxLifetime), 0, 1);
      const age = 1 - ratio;
      // Gently expands and drifts apart as it dissipates organically
      const expand = 0.78 + age * 0.34;
      const fade = Math.pow(ratio, 0.72) * Math.min(1, age * 8 + 0.35);
      const r = c.radius * expand;
      const seed = c.id * 2.37;

      ctx.save();
      ctx.translate(c.x, c.y);

      // 1. Soft organic multi-lobed outer mist cloud (5 overlapping billowy puffs, zero primitive oval!)
      ctx.globalAlpha = 0.44 * fade;
      ctx.fillStyle = '#4f3480';
      for (let p = 0; p < 5; p++) {
        const a = seed + (p / 5) * Math.PI * 2 + time * 0.25;
        const drift = (0.28 + age * 0.22 + (p % 2) * 0.1) * r;
        const px = Math.cos(a) * drift;
        const py = Math.sin(a) * drift * 0.76 - age * 5;
        const pr = r * (0.44 + (p % 3) * 0.08);
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Lighter inner toxic-lavender billowing puffs
      ctx.globalAlpha = 0.52 * fade;
      ctx.fillStyle = '#7e57bd';
      for (let p = 0; p < 4; p++) {
        const a = seed * 1.4 + (p / 4) * Math.PI * 2 - time * 0.35;
        const drift = (0.18 + age * 0.18) * r;
        const px = Math.cos(a) * drift;
        const py = Math.sin(a) * drift * 0.72 - age * 7;
        const pr = r * (0.3 + (p % 2) * 0.09);
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Soft scalloped cartoon ink wisps hugging outer puffs (no solid dark ring!)
      ctx.globalAlpha = 0.38 * fade;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (let p = 0; p < 3; p++) {
        const a = seed + p * 2.09;
        const drift = (0.28 + age * 0.22) * r;
        const px = Math.cos(a) * drift;
        const py = Math.sin(a) * drift * 0.76 - age * 5;
        const pr = r * 0.45;
        ctx.beginPath();
        ctx.arc(px, py, pr, a - 0.7, a + 0.7);
        ctx.stroke();
      }

      // 4. Tiny drifting & rising spore specks scattering outward as the cloud fades
      for (let s = 0; s < 5; s++) {
        const sa = seed * 1.9 + s * 1.28 + time * (0.7 + (s % 2) * 0.4);
        const sDist = r * (0.25 + (s % 3) * 0.24 + age * 0.38);
        const sx = Math.cos(sa) * sDist;
        const sy = Math.sin(sa) * sDist * 0.75 - age * (10 + s * 3);
        const sr = (1.6 + (s % 3) * 0.85) * (0.45 + 0.55 * ratio);

        ctx.globalAlpha = 0.86 * fade;
        ctx.fillStyle = s % 2 === 0 ? '#b7f56e' : '#e0c6ff';
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawLootChests(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    chests: LootChest[],
    time: number
  ): void {
    const sprite = spriteAtlas.getLootChest();
    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      if (ch.opened || !camera.isPointVisible(ch.x, ch.y, 72)) continue;

      const bob = Math.sin(time * 4.2 + ch.id) * 3.5;
      const pulse = 1 + Math.sin(time * 5.6 + ch.id) * 0.08;

      ctx.save();
      ctx.translate(ch.x, ch.y);

      // Matte golden pickup ring on floor (no neon/gradient)
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.ellipse(0, 14, 34 * pulse, 18 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.amberBright;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 14, 34 * pulse, 18 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Drop shadow
      ctx.fillStyle = 'rgba(11, 10, 12, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 15, 24, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Elite loot crate sprite
      ctx.translate(0, bob - 10);
      if (sprite) {
        const size = 62;
        ctx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
      } else {
        ctx.fillStyle = '#9c5c2e';
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.roundRect(-22, -16, 44, 32, 6);
        ctx.fill();
        ctx.stroke();
      }

      // 2 tiny orbiting golden spore sparkles (flat circles with black ink)
      for (let s = 0; s < 2; s++) {
        const a = time * 2.8 + s * Math.PI;
        const sx = Math.cos(a) * 28;
        const sy = Math.sin(a) * 13 - 4;
        ctx.fillStyle = PALETTE.amberBright;
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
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
      if (!camera.isPointVisible(e.x, e.y, e.telegraphLength + 60)) continue;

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
      ctx.fillStyle = 'rgba(26, 16, 18, 0.36)';
      ctx.fill();

      ctx.save();
      traceArrowCorridor(endX);
      ctx.clip();

      ctx.fillStyle = pulseFast ? 'rgba(218, 90, 44, 0.58)' : 'rgba(186, 46, 42, 0.42)';
      ctx.fillRect(startX, -halfW - 2, Math.max(0, fillEndX - startX), halfW * 2 + 4);

      ctx.fillStyle = PALETTE.amberBright;
      ctx.fillRect(fillEndX - 3.5, -halfW - 2, 4.5, halfW * 2 + 4);

      const spacing = 42;
      const scroll = (time * 130) % spacing;
      ctx.strokeStyle = pulseFast ? PALETTE.warmBone : PALETTE.amberBright;
      ctx.lineWidth = 2.6;
      for (let cx = startX + 14 + scroll; cx < endX - 18; cx += spacing) {
        ctx.beginPath();
        ctx.moveTo(cx - 8, -halfW * 0.5);
        ctx.lineTo(cx + 4, 0);
        ctx.lineTo(cx - 8, halfW * 0.5);
        ctx.stroke();
      }
      ctx.restore();

      traceArrowCorridor(endX);
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 4.8;
      ctx.stroke();

      traceArrowCorridor(endX);
      ctx.strokeStyle = pulseFast ? PALETTE.amberBright : '#d9483b';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.restore();
    }
  }

  // ==================== MAP POWER-UPS & CO-OP REVIVE CIRCLES ====================

  private drawPowerUps(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    items: MapPowerUp[],
    time: number
  ): void {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!camera.isPointVisible(it.x, it.y, 44)) continue;

      // Blink warning in the final 3 seconds before disappearing!
      if (
        it.lifetime <= POWERUP_CONFIG.warnBlinkThreshold &&
        Math.floor(time * 12) % 2 === 0
      ) {
        continue;
      }

      const accent =
        it.kind === 'stealth'
          ? PALETTE.stealthPurple
          : it.kind === 'clone'
            ? PALETTE.cloneCyan
            : it.kind === 'shield'
              ? PALETTE.shieldBlue
              : PALETTE.bombRed;
      const deep =
        it.kind === 'stealth'
          ? PALETTE.stealthDeep
          : it.kind === 'clone'
            ? PALETTE.cloneDeep
            : it.kind === 'shield'
              ? PALETTE.shieldDeep
              : '#7d1b18';

      const bob = Math.sin(time * 4.5 + it.bobOffset) * 3.5;
      const pulse = 1 + Math.sin(time * 6 + it.bobOffset) * 0.12;

      ctx.save();
      ctx.translate(it.x, it.y);

      // Subtle pulsing ground aura ring
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 12, 22 * pulse, 12 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Ground drop shadow
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = PALETTE.outline;
      ctx.beginPath();
      ctx.ellipse(0, 13, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.translate(0, bob - 4);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Bold cartoon medallion badge with thick black outline
      const r = 18;
      ctx.fillStyle = deep;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner bright rim
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
      ctx.stroke();

      // Bespoke cartoon icon inside medallion
      if (it.kind === 'stealth') {
        // Ghostly hooded eye / cloak emblem
        ctx.fillStyle = '#ede2ff';
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.quadraticCurveTo(0, -9, 10, 0);
        ctx.quadraticCurveTo(0, 9, -10, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = PALETTE.stealthDeep;
        ctx.beginPath();
        ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (it.kind === 'clone') {
        // Twin mini mushroom silhouettes
        const drawMiniCap = (mx: number, my: number, sc: number, col: string) => {
          ctx.fillStyle = col;
          ctx.strokeStyle = PALETTE.outline;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(mx, my, 6.5 * sc, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillRect(mx - 2.6 * sc, my, 5.2 * sc, 5 * sc);
          ctx.strokeRect(mx - 2.6 * sc, my, 5.2 * sc, 5 * sc);
        };
        drawMiniCap(-4.2, -1, 0.85, '#99fff0');
        drawMiniCap(4.2, 1.5, 0.92, PALETTE.cloneCyan);
      } else if (it.kind === 'shield') {
        // Bold cartoon heraldic shield
        ctx.fillStyle = '#d6f4ff';
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(9, -6);
        ctx.lineTo(8, 2);
        ctx.quadraticCurveTo(0, 11, 0, 11);
        ctx.quadraticCurveTo(0, 11, -8, 2);
        ctx.lineTo(-9, -6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = PALETTE.shieldBlue;
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(5.5, -4);
        ctx.lineTo(5, 1.5);
        ctx.lineTo(0, 7);
        ctx.closePath();
        ctx.fill();
      } else {
        // Cartoon round Mega Bomb with lit spark fuse!
        ctx.fillStyle = '#262129';
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(-1, 2.5, 8.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#5e5663';
        ctx.beginPath();
        ctx.arc(-3.5, 0, 2.4, 0, Math.PI * 2);
        ctx.fill();
        // Fuse & bright yellow spark
        ctx.strokeStyle = PALETTE.warmBone;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(3, -5);
        ctx.quadraticCurveTo(7, -10, 10, -8);
        ctx.stroke();
        ctx.fillStyle = PALETTE.bombGold;
        ctx.beginPath();
        ctx.arc(10, -8, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawReviveCircles(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    players: Player[],
    time: number
  ): void {
    for (let i = 0; i < players.length; i++) {
      const pl = players[i];
      if (!pl.downed) continue;
      if (!camera.isPointVisible(pl.x, pl.y, COOP_CONFIG.reviveRadius + 30)) continue;

      const r = COOP_CONFIG.reviveRadius;
      const pulse = 0.5 + 0.5 * Math.sin(time * 9);

      ctx.save();
      ctx.translate(pl.x, pl.y);

      // Soft pulsing danger/rescue pad
      ctx.fillStyle = pl.reviveProgress > 0 ? 'rgba(110, 214, 128, 0.22)' : 'rgba(219, 56, 66, 0.18)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Dashed base border
      ctx.save();
      ctx.setLineDash([10, 7]);
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = pl.reviveProgress > 0 ? '#78d97c' : pulse > 0.5 ? '#ff7070' : PALETTE.amberBright;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Filling radial revive progress arc (2.5s)
      if (pl.reviveProgress > 0.01) {
        ctx.strokeStyle = '#78d97c';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(
          0,
          0,
          r - 5,
          -Math.PI * 0.5,
          -Math.PI * 0.5 + Math.PI * 2 * clamp(pl.reviveProgress, 0, 1)
        );
        ctx.stroke();
      }

      // Floating cartoon revive cross above downed teammate
      const bob = Math.sin(time * 7) * 3;
      ctx.translate(0, -46 + bob);
      ctx.fillStyle = '#78d97c';
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.roundRect(-4.5, -11, 9, 22, 2.5);
      ctx.roundRect(-11, -4.5, 22, 9, 2.5);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawTeammateCompass(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    teammate: Player,
    time: number
  ): void {
    // Project teammate world position to screen coordinates
    const sx = (teammate.x - camera.x) * camera.zoom + camera.viewportWidth * 0.5;
    const sy = (teammate.y - camera.y) * camera.zoom + camera.viewportHeight * 0.5;
    const margin = 34;
    if (
      sx >= margin &&
      sx <= camera.viewportWidth - margin &&
      sy >= margin &&
      sy <= camera.viewportHeight - margin
    ) {
      return; // Already visible on screen!
    }

    const cx = camera.viewportWidth * 0.5;
    const cy = camera.viewportHeight * 0.5;
    const angle = Math.atan2(sy - cy, sx - cx);
    const padX = Math.min(camera.viewportWidth * 0.5 - 32, 9999);
    const padY = Math.min(camera.viewportHeight * 0.5 - 36, 9999);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tx = Math.abs(cos) > 0.001 ? padX / Math.abs(cos) : 9999;
    const ty = Math.abs(sin) > 0.001 ? padY / Math.abs(sin) : 9999;
    const t = Math.min(tx, ty);
    const ax = cx + cos * t;
    const ay = cy + sin * t;

    const col = teammate.downed
      ? Math.floor(time * 10) % 2 === 0
        ? '#ff4d5a'
        : PALETTE.amberBright
      : teammate.variant === 'guest'
        ? PALETTE.p2CapHi
        : PALETTE.shroomCapHi;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.lineJoin = 'round';
    ctx.fillStyle = col;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-9, -9);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-9, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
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
      ctx.lineWidth = 2.6;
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
      ctx.arc(-r * 0.22, -r * 0.35, r * 0.24, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawSingleEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
    const flash = e.hitFlashTimer > 0;

    ctx.save();
    ctx.translate(e.x, e.y);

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
      ctx.translate(Math.sin(time * 80 + e.id) * jitter * 0.5, Math.cos(time * 74 + e.id) * jitter * 0.5);
    }

    // Zero runtime offscreen buffer! Uses pre-baked white-flash sprite directly when flash === true
    drawCartoonEnemyLocal(ctx, e, time, flash);

    if (e.hp < e.maxHp && (e.eliteKind !== null || e.archetype !== 'swarmer') && e.state !== 'prime') {
      const bw = e.radius * (e.eliteKind ? 2.1 : 1.9);
      const bh = e.eliteKind ? 7 : 6;
      const bx = -bw * 0.5;
      const by = e.isFlying ? -e.radius - 42 : -e.radius - 20;
      ctx.fillStyle = PALETTE.outline;
      ctx.beginPath();
      ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 3);
      ctx.fill();
      ctx.fillStyle = PALETTE.charcoalPurple;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = e.eliteKind ? PALETTE.amberBright : PALETTE.fungalCrimson;
      ctx.fillRect(bx, by, bw * clamp(e.hp / e.maxHp, 0, 1), bh);
    }

    ctx.restore();
  }

  private drawPlayerAndWeapons(
    ctx: CanvasRenderingContext2D,
    player: Player,
    time: number,
    showCoopRing: boolean,
    isClone: boolean
  ): void {
    const flash = !isClone && player.hitFlashTimer > 0;
    const invulnBlink =
      !isClone &&
      !player.downed &&
      !player.isDashing &&
      player.invulnTimer > 0 &&
      Math.floor(time * 22) % 2 === 0;
    const isStealthed = !isClone && player.isStealthed;

    // 1. Weapons behind the player (sorted by smooth spring-follow orbitY, hidden when downed)
    if (!player.downed) {
      ctx.save();
      if (isClone) ctx.globalAlpha = 0.72;
      for (let i = 0; i < player.weapons.length; i++) {
        const w = player.weapons[i];
        if (w.orbitY < player.y - 2) {
          drawCartoonWeapon(ctx, w, player, time);
        }
      }
      ctx.restore();
    }

    // 2. Player / Clone Shroom body
    ctx.save();
    ctx.translate(player.x, player.y);

    // Subtle colored ground identity ring in 2-Player Co-op
    if (showCoopRing && !isClone) {
      ctx.strokeStyle = player.variant === 'guest' ? PALETTE.p2Ring : PALETTE.p1Ring;
      ctx.globalAlpha = 0.62;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.ellipse(0, 17.5, 24, 11.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Soft purple stealth aura beneath feet
    if (isStealthed) {
      ctx.fillStyle = 'rgba(155, 107, 255, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 16, 26, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp ground shadow
    ctx.fillStyle = isClone ? 'rgba(94, 234, 212, 0.28)' : 'rgba(11, 10, 12, 0.38)';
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

    if (isClone) {
      ctx.globalAlpha = 0.72 + Math.sin(time * 12) * 0.08;
    } else if (isStealthed) {
      ctx.globalAlpha = 0.48;
    } else if (invulnBlink) {
      ctx.globalAlpha = 0.52;
    }

    drawGrumpyShroomLocal(ctx, player, time, { isFlash: flash, isClone, isStealthed });

    // Protective Shield Power-up Cartoon Dome (6s or 3 hits!)
    if (!isClone && player.hasShield) {
      const shPulse = 1 + Math.sin(time * 10) * 0.035;
      const sr = 35 * shPulse;
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(77, 196, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(0, -4, sr, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.arc(0, -4, sr, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.shieldBlue;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -4, sr, 0, Math.PI * 2);
      ctx.stroke();

      // Glossy top-left dome highlight crescent
      ctx.strokeStyle = 'rgba(235, 250, 255, 0.72)';
      ctx.lineWidth = 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -4, sr - 5, -Math.PI * 0.78, -Math.PI * 0.46);
      ctx.stroke();

      // Remaining shield hit pips (1..3) along top rim
      for (let h = 0; h < player.shieldHits; h++) {
        const a = -Math.PI * 0.5 + (h - (player.shieldHits - 1) * 0.5) * 0.28;
        ctx.fillStyle = '#e6faff';
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * sr, -4 + Math.sin(a) * sr, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();

    // 3. Weapons in front of the player
    if (!player.downed) {
      ctx.save();
      if (isClone) ctx.globalAlpha = 0.72;
      for (let i = 0; i < player.weapons.length; i++) {
        const w = player.weapons[i];
        if (w.orbitY >= player.y - 2) {
          drawCartoonWeapon(ctx, w, player, time);
        }
      }
      ctx.restore();
    }
  }

  private drawSlashArcs(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (let i = 0; i < particles.slashArcs.length; i++) {
      const sl = particles.slashArcs[i];
      const ratio = clamp(sl.lifetime / sl.maxLifetime, 0, 1);
      const cutoff = sl.style === 'slash' ? 0.24 : 0.32;
      if (ratio <= cutoff) continue;
      const cleanRatio = (ratio - cutoff) / (1 - cutoff);
      const fade = Math.pow(cleanRatio, 0.58);
      const progress = 1 - ratio;

      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (sl.style === 'slash') {
        const offsets = [-11, 0, 11];
        for (let c = 0; c < offsets.length; c++) {
          const rOuter = sl.outerRadius + offsets[c] * 0.75 + progress * 7;
          const maxThick = (c === 1 ? 11.5 : 8.0) * (0.32 + 0.68 * cleanRatio);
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
        // Single crisp pure-white cutting crescent locked tightly to actual Bone Scythe blade reach (ZERO lingering thin gray line!)
        const rOuter = sl.outerRadius;
        const maxThick = Math.min(20, sl.outerRadius * 0.2) * (0.45 + 0.55 * cleanRatio);
        this.drawTaperedCrescent(
          ctx,
          sl,
          rOuter,
          maxThick,
          sl.arcSpan,
          '#ffffff',
          fade * 0.96,
          0
        );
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
    const steps = 14;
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
    const count = particles.activeParticleCount;
    for (let i = 0; i < count; i++) {
      const p = particles.particles[i];
      if (p.layer !== layer) continue;
      if (!camera.isPointVisible(p.x, p.y, 18)) continue;

      const alpha = clamp(p.alpha, 0, 1);
      if (alpha < 0.03) continue;

      ctx.globalAlpha = alpha;
      const r = p.shape === 'dust' ? p.size * (0.62 + 0.52 * (1 - alpha)) : p.size;

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2);
      ctx.fill();

      if (p.outlined) {
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    const list = particles.floatingTexts;
    if (list.length === 0) return;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.direction = 'ltr';

    for (let i = 0; i < list.length; i++) {
      const ft = list[i];
      const ratio = clamp(ft.lifetime / ft.maxLifetime, 0, 1);
      if (ratio < 0.05) continue;

      const pop = ratio > 0.78 ? 1 + (1 - ratio) * 1.4 : 1;
      const fontSize = Math.round(16 * ft.scale * pop);
      // Stay vivid white/colored then disappear crisply (zero lingering gray numbers!)
      ctx.globalAlpha = ratio > 0.35 ? 1 : ratio / 0.35;
      ctx.font = `900 ${fontSize}px "Cairo", sans-serif`;
      ctx.lineWidth = 4.4;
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
    dmgGrad.addColorStop(1, `rgba(201, 42, 83, ${damageAlpha * 0.48})`);
    ctx.fillStyle = dmgGrad;
    ctx.fillRect(0, 0, width, height);
  }

  private drawMinimalJoystick(ctx: CanvasRenderingContext2D, joy: TouchJoystickState): void {
    const ox = joy.active ? joy.originX : joy.fixedAnchorX;
    const oy = joy.active ? joy.originY : joy.fixedAnchorY;
    const cx = joy.active ? joy.currentX : joy.fixedAnchorX;
    const cy = joy.active ? joy.currentY : joy.fixedAnchorY;
    const thumbR = Math.round(joy.maxRadius * 0.36);

    ctx.save();
    ctx.globalAlpha = joy.active ? 1 : 0.48;
    ctx.fillStyle = 'rgba(26, 22, 33, 0.48)';
    ctx.strokeStyle = 'rgba(240, 230, 210, 0.56)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(ox, oy, joy.maxRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(240, 230, 210, 0.88)';
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(cx, cy, thumbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
