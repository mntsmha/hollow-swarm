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
 * Subterranean Ink, Bone & Ember Canvas 2D renderer.
 * - Zero shadowBlur neon blobs; relies on sharp ink silhouettes, drop shadows, and carapace specular arcs.
 * - Pre-bakes charcoal-basalt cavern floor + craggy protruding rock perimeter walls once on boot for locked 60 FPS.
 */
export class RenderSystem {
  private readonly floorCanvas: HTMLCanvasElement;
  private readonly spores: AmbientSpore[] = [];
  private readonly menuShadows: AmbientShadowBug[] = [];

  constructor() {
    this.floorCanvas = this.bakeArenaFloor();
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

    // Pre-baked subterranean charcoal basalt floor & craggy rocky cavern walls
    ctx.drawImage(this.floorCanvas, 0, 0);

    // Warm radial lantern light pool illuminating the basalt rock around the Hunter
    this.drawLanternGlow(ctx, world.player, world.time);

    // Battle scars: dark chitin ichor/ink splatters fading slowly on cavern rocks
    this.drawFloorDecals(ctx, camera, world.particles);

    // Evaporating Venom Tick bile puddles & Ember Wake cinder trails
    this.drawAcidPuddles(ctx, camera, world.acidPuddles, world.time);
    this.drawFirePatches(ctx, camera, world.firePatches, world.time);

    // Telegraphed ground burrows (0.85s jagged earth fissures before insects emerge)
    this.drawPendingBurrows(ctx, camera, world.pendingBurrows, world.time);

    // Horned Goliath carved crimson claw-scratch telegraph lanes
    this.drawChargerTelegraphs(ctx, camera, world.enemies, world.time);

    // Subtle bone-ivory weapon range ring & target reticle
    if (!world.isMenuPreview) {
      this.drawAimGuides(ctx, world.player, world.time);
    } else {
      this.drawMenuAmbientShadows(ctx, world.player, world.time);
    }

    // Carved Bone & Ember XP Shards
    this.drawXpGems(ctx, camera, world.xpGems, world.time);

    // Dash / Charge silhouettes
    this.drawAfterimages(ctx, world.particles);

    // Articulated Insects with procedural legs, drop shadows & carapace speculars
    this.drawEnemies(ctx, camera, world.enemies, world.time);

    // Bone-Cloaked Hunter with flowing cloth spine & Orbital Bone Sickles
    this.drawPlayer(ctx, world.player, world.time);
    if (world.player.orbitalCount > 0) {
      this.drawOrbitalWisps(ctx, world.player, world.time);
    }

    // Sharp needle darts, acid globs & crescent slash flashes
    this.drawSlashArcs(ctx, world.particles);
    this.drawProjectiles(ctx, camera, world.projectiles, world.time);

    // Shockwaves & crisp chitin/dust particles
    this.drawShockwaves(ctx, world.particles);
    this.drawParticles(ctx, camera, world.particles);

    // Slow drifting subterranean dust & pale bone/ember spores
    this.drawSpores(ctx, camera, world.time);

    // Crisp floating damage numbers
    this.drawFloatingTexts(ctx, world.particles);

    // 3. Screen-space cavern vignette & sculpted touch joystick
    camera.resetTransform(ctx);
    this.drawVignette(ctx, w, h, world.damageVignetteAlpha);

    if (world.joystick.active) {
      this.drawTouchJoystick(ctx, world.joystick);
    }
  }

  private bakeArenaFloor(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = ARENA_CONFIG.width;
    canvas.height = ARENA_CONFIG.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const W = ARENA_CONFIG.width;
    const H = ARENA_CONFIG.height;
    const pad = ARENA_CONFIG.wallPadding;

    // Deterministic PRNG for hand-crafted organic cavern geology
    let seed = 904127;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Deep charcoal abyss outside walls
    ctx.fillStyle = PALETTE.wallOuter;
    ctx.fillRect(0, 0, W, H);

    // Warm dark charcoal-basalt cavern floor base (#0e0c0d -> #181416)
    const baseGrad = ctx.createRadialGradient(
      W * 0.5,
      H * 0.5,
      120,
      W * 0.5,
      H * 0.5,
      Math.max(W, H) * 0.65
    );
    baseGrad.addColorStop(0, PALETTE.floorStoneLight);
    baseGrad.addColorStop(0.55, PALETTE.floorBase);
    baseGrad.addColorStop(1, PALETTE.floorStoneDark);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(pad - 12, pad - 12, W - (pad - 12) * 2, H - (pad - 12) * 2);

    // Soft organic stone strata patches (charcoal, warm umber-slate, deep ash)
    for (let i = 0; i < 165; i++) {
      const px = pad + rand() * (W - pad * 2);
      const py = pad + rand() * (H - pad * 2);
      const r = 48 + rand() * 140;
      const isWarm = rand() > 0.5;
      const grad = ctx.createRadialGradient(px, py, r * 0.08, px, py, r);
      if (isWarm) {
        grad.addColorStop(0, 'rgba(38, 31, 32, 0.28)');
        grad.addColorStop(1, 'rgba(38, 31, 32, 0)');
      } else {
        grad.addColorStop(0, 'rgba(7, 5, 6, 0.36)');
        grad.addColorStop(1, 'rgba(7, 5, 6, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Irregular weathered basalt flagstone fractures & natural rock cracks
    for (let i = 0; i < 90; i++) {
      let cx = pad + rand() * (W - pad * 2);
      let cy = pad + rand() * (H - pad * 2);
      const segs = 3 + Math.floor(rand() * 4);
      let dir = rand() * Math.PI * 2;
      const pts: { x: number; y: number }[] = [{ x: cx, y: cy }];
      for (let s = 0; s < segs; s++) {
        dir += (rand() - 0.5) * 1.05;
        const len = 18 + rand() * 44;
        cx = clamp(cx + Math.cos(dir) * len, pad + 6, W - pad - 6);
        cy = clamp(cy + Math.sin(dir) * len, pad + 6, H - pad - 6);
        pts.push({ x: cx, y: cy });
      }

      // Subtle beveled top highlight beside crack
      ctx.strokeStyle = 'rgba(74, 62, 60, 0.16)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pts[0].x + 1, pts[0].y + 1);
      for (let p = 1; p < pts.length; p++) ctx.lineTo(pts[p].x + 1, pts[p].y + 1);
      ctx.stroke();

      // Deep ink rock fissure
      ctx.strokeStyle = 'rgba(6, 4, 5, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let p = 1; p < pts.length; p++) ctx.lineTo(pts[p].x, pts[p].y);
      ctx.stroke();
    }

    // Fine stone grain, tiny angular basalt pebbles & subtle bone-dust grit
    for (let i = 0; i < 540; i++) {
      const px = pad + 8 + rand() * (W - pad * 2 - 16);
      const py = pad + 8 + rand() * (H - pad * 2 - 16);
      const r = 0.9 + rand() * 2.8;
      const roll = rand();
      if (roll > 0.96) {
        ctx.fillStyle = 'rgba(232, 222, 200, 0.14)'; // pale bone dust fleck
      } else if (roll > 0.92) {
        ctx.fillStyle = 'rgba(230, 138, 46, 0.14)'; // subtle ember mineral speck
      } else if (roll > 0.48) {
        ctx.fillStyle = 'rgba(54, 46, 48, 0.42)';
      } else {
        ctx.fillStyle = 'rgba(5, 4, 5, 0.56)';
      }

      if (r > 2.1) {
        // Tiny angular rock chip
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rand() * Math.PI);
        ctx.beginPath();
        ctx.moveTo(-r, -r * 0.4);
        ctx.lineTo(r * 0.7, -r * 0.8);
        ctx.lineTo(r, r * 0.5);
        ctx.lineTo(-r * 0.6, r * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Weathered carved ancient floor compass seal at center of the cavern
    const cx = W * 0.5;
    const cy = H * 0.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 222, 200, 0.065)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 136, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(7, 5, 6, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 139, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(232, 222, 200, 0.045)';
    ctx.setLineDash([10, 18]);
    ctx.beginPath();
    ctx.arc(cx, cy, 184, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(230, 138, 46, 0.09)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 118, cy + Math.sin(a) * 118);
      ctx.lineTo(cx + Math.cos(a) * 152, cy + Math.sin(a) * 152);
      ctx.stroke();
    }
    ctx.restore();

    // Soft interior cliff drop-shadow around arena perimeter
    const shadowW = 68;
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
      g.addColorStop(0, 'rgba(4, 3, 4, 0.78)');
      g.addColorStop(1, 'rgba(4, 3, 4, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(rx, ry, rw, rh);
    };
    drawEdgeShadow(0, pad, 0, pad + shadowW, pad, pad, W - pad * 2, shadowW);
    drawEdgeShadow(0, H - pad, 0, H - pad - shadowW, pad, H - pad - shadowW, W - pad * 2, shadowW);
    drawEdgeShadow(pad, 0, pad + shadowW, 0, pad, pad, shadowW, H - pad * 2);
    drawEdgeShadow(W - pad, 0, W - pad - shadowW, 0, W - pad - shadowW, pad, shadowW, H - pad * 2);

    // Jagged Sculpted Rocky Cavern Walls (hand-carved craggy stone boundary, NOT a flat box)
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

    // Fill rock wall silhouette outside the jagged inner cavern contour (even-odd)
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

    // Deep obsidian outer rock mantle
    ctx.strokeStyle = PALETTE.wallOuter;
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, W - 22, H - 22);

    // Chiseled rocky highlight lip along inner cliff face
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

    // Sharp dark ink cliff underside edge
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Individual faceted crag ribs & occasional faint warm amber-ember veins inside cliff wall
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
        // Faint embedded ember mineral sliver inside rock face
        ctx.strokeStyle = 'rgba(230, 138, 46, 0.25)';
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
      'rgba(232, 222, 200, 0.26)',
      'rgba(230, 138, 46, 0.24)',
      'rgba(164, 150, 136, 0.2)',
      'rgba(127, 166, 80, 0.16)',
    ];
    for (let i = 0; i < 48; i++) {
      this.spores.push({
        x: Math.random() * ARENA_CONFIG.width,
        y: Math.random() * ARENA_CONFIG.height,
        vx: (Math.random() - 0.5) * 12,
        vy: -5 - Math.random() * 12,
        r: 1.2 + Math.random() * 2.1,
        phase: Math.random() * Math.PI * 2,
        color: colors[i % colors.length],
      });
    }

    // Subtle prowling silhouettes circling far outside the lantern on the live Start Screen
    for (let i = 0; i < 7; i++) {
      this.menuShadows.push({
        angle: (i / 7) * Math.PI * 2,
        dist: 175 + (i % 3) * 46,
        speed: (i % 2 === 0 ? 1 : -1) * (0.16 + (i % 4) * 0.045),
        phase: i * 1.4,
        scale: 0.85 + (i % 3) * 0.18,
      });
    }
  }

  private drawLanternGlow(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const flicker = 1 + Math.sin(time * 5.2) * 0.025 + Math.sin(time * 13.7) * 0.012;
    const outerR = 235 * flicker;
    const grad = ctx.createRadialGradient(player.x, player.y, 12, player.x, player.y, outerR);
    grad.addColorStop(0, 'rgba(230, 152, 74, 0.17)');
    grad.addColorStop(0.42, 'rgba(218, 128, 56, 0.075)');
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
    ctx.save();
    for (let i = 0; i < this.menuShadows.length; i++) {
      const b = this.menuShadows[i];
      const a = b.angle + time * b.speed;
      const sx = player.x + Math.cos(a) * b.dist;
      const sy = player.y + Math.sin(a) * (b.dist * 0.72);
      const heading = a + (b.speed >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(heading);
      ctx.scale(b.scale, b.scale);
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = PALETTE.ink;
      ctx.strokeStyle = 'rgba(98, 88, 85, 0.32)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny ember glint eyes in the dark
      ctx.fillStyle = 'rgba(230, 138, 46, 0.55)';
      ctx.beginPath();
      ctx.arc(7, -3, 1.3, 0, Math.PI * 2);
      ctx.arc(7, 3, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawFloorDecals(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    particles: ParticleSystem
  ): void {
    for (let i = 0; i < particles.decals.length; i++) {
      const d = particles.decals[i];
      if (!camera.isPointVisible(d.x, d.y, d.radius + 24)) continue;
      const alpha = clamp(d.lifetime / 5, 0, 1) * 0.68;

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.inkColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius * 0.88, d.radius * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();

      for (let b = 0; b < d.blobs.length; b++) {
        const blob = d.blobs[b];
        ctx.beginPath();
        ctx.arc(blob.ox, blob.oy, blob.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glossy dark organic ichor sheen inside splatter
      ctx.globalAlpha = alpha * 0.55;
      ctx.fillStyle = d.ichorColor;
      ctx.beginPath();
      ctx.ellipse(-d.radius * 0.12, -d.radius * 0.08, d.radius * 0.45, d.radius * 0.28, 0.2, 0, Math.PI * 2);
      ctx.fill();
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
      if (!camera.isPointVisible(p.x, p.y, p.radius + 16)) continue;

      const lifeRatio = clamp(p.lifetime / p.maxLifetime, 0, 1);
      const shrink = 0.42 + 0.58 * Math.sqrt(lifeRatio);
      const fade = Math.min(1, lifeRatio * 3.0);
      const r = p.radius * shrink;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = 0.72 * fade;

      // Irregular organic bile silhouette with dark ink rim
      ctx.beginPath();
      const lobes = 9;
      for (let k = 0; k <= lobes; k++) {
        const a = (k / lobes) * Math.PI * 2;
        const wobble = 0.84 + Math.sin(a * 3 + p.seed) * 0.16 + Math.cos(a * 2 - time * 2.5) * 0.05;
        const px = Math.cos(a) * r * wobble;
        const py = Math.sin(a) * r * 0.78 * wobble;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = PALETTE.venomDark;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();

      // Inner muted olive-green sheen
      ctx.fillStyle = PALETTE.venom;
      ctx.globalAlpha = 0.48 * fade;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.62, r * 0.46, p.seed * 0.2, 0, Math.PI * 2);
      ctx.fill();

      // Gentle popping bile bubbles
      ctx.strokeStyle = PALETTE.venomBright;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.65 * fade;
      for (let b = 0; b < 3; b++) {
        const cycle = (time * 1.4 + p.seed + b * 0.37) % 1;
        const bx = Math.cos(p.seed + b * 2.2) * r * 0.42;
        const by = Math.sin(p.seed + b * 2.2) * r * 0.32;
        ctx.beginPath();
        ctx.arc(bx, by, 1.5 + cycle * 3.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawFirePatches(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    firePatches: FirePatch[],
    time: number
  ): void {
    for (let i = 0; i < firePatches.length; i++) {
      const fp = firePatches[i];
      if (!camera.isPointVisible(fp.x, fp.y, fp.radius + 20)) continue;

      const lifeRatio = clamp(fp.lifetime / fp.maxLifetime, 0, 1);
      const fade = Math.min(1, lifeRatio * 3.2);
      const flicker = 0.92 + Math.sin(time * 17 + fp.seed) * 0.08;
      const r = fp.radius * flicker;

      ctx.save();
      ctx.translate(fp.x, fp.y);

      const grad = ctx.createRadialGradient(0, 0, r * 0.14, 0, 0, r);
      grad.addColorStop(0, `rgba(245, 181, 93, ${0.52 * fade})`);
      grad.addColorStop(0.55, `rgba(179, 77, 26, ${0.42 * fade})`);
      grad.addColorStop(1, 'rgba(179, 77, 26, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Crisp scorched ember coals
      ctx.fillStyle = `rgba(245, 181, 93, ${0.72 * fade})`;
      for (let k = 0; k < 3; k++) {
        const a = fp.seed + k * 2.1 + time * 3.2;
        const fx = Math.cos(a) * r * 0.32;
        const fy = Math.sin(a) * r * 0.24;
        ctx.beginPath();
        ctx.arc(fx, fy, 3.2 + Math.sin(time * 20 + k) * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  /**
   * Draws 0.85s telegraphed subterranean earth fissures & glowing cracks before enemies emerge.
   */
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

      // Tremor right before eruption
      if (prog > 0.62) {
        const j = (prog - 0.62) * 5;
        ctx.translate((Math.random() - 0.5) * j, (Math.random() - 0.5) * j);
      }

      // Outer fractured stone halo ring (countdown visual)
      ctx.strokeStyle = def.accentColor;
      ctx.globalAlpha = 0.25 + prog * 0.55;
      ctx.lineWidth = b.archetype === 'charger' ? 2.4 : 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * (1.45 - 0.35 * prog), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Branching jagged earth cracks radiating outward from burrow
      ctx.globalAlpha = 0.85;
      const crackCount = b.archetype === 'charger' ? 7 : 5;
      for (let c = 0; c < crackCount; c++) {
        const a = b.seed + (c / crackCount) * Math.PI * 2;
        const len = baseR * (0.7 + 0.85 * ease);
        const midX = Math.cos(a + 0.18) * (len * 0.52);
        const midY = Math.sin(a + 0.18) * (len * 0.52);
        const endX = Math.cos(a) * len;
        const endY = Math.sin(a) * len;

        // Deep crack shadow
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(midX, midY);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // Subterranean accent glow peeking through crack
        ctx.strokeStyle = def.accentColor;
        ctx.globalAlpha = (0.35 + prog * 0.65) * pulse;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.globalAlpha = 0.85;
      }

      // Dark jagged central pit opening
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

      // Inner emerging eyes/ember slit right before burst
      ctx.fillStyle = def.accentColor;
      ctx.globalAlpha = 0.4 + prog * 0.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, holeR * 0.45 * prog, holeR * 0.25 * prog, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  /**
   * Horned Goliath carved crimson claw-scratch telegraph lane on the cavern floor.
   */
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
      const laneW = e.radius * 1.6;
      const len = e.telegraphLength;
      const prog = e.telegraphProgress;
      const pulse = 0.72 + Math.sin(time * 30) * 0.28;

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(angle);

      // Subtle crimson dust corridor
      ctx.fillStyle = `rgba(196, 40, 60, ${0.11 + prog * 0.13})`;
      ctx.fillRect(0, -laneW * 0.5, len, laneW);

      // Advancing crimson charge progress wash
      ctx.fillStyle = `rgba(196, 40, 60, ${0.22 + prog * 0.26})`;
      ctx.fillRect(0, -laneW * 0.5, len * prog, laneW);

      // Sharp twin etched crimson scratch lines along edges + center gash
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

      // Carved crimson arrow chevrons pacing along the scratch lane
      ctx.strokeStyle = `rgba(232, 222, 200, ${0.38 + prog * 0.48})`;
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

  private drawAimGuides(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    ctx.save();

    // Subtle etched bone-ivory weapon range ring
    ctx.strokeStyle = player.hasTarget
      ? 'rgba(232, 222, 200, 0.11)'
      : 'rgba(232, 222, 200, 0.055)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 13]);
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.attackRange, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Forward directional sight arc
    ctx.strokeStyle = player.hasTarget
      ? 'rgba(230, 138, 46, 0.42)'
      : 'rgba(232, 222, 200, 0.15)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 33, player.aimAngle - 0.32, player.aimAngle + 0.32);
    ctx.stroke();

    if (player.hasTarget) {
      ctx.strokeStyle = 'rgba(230, 138, 46, 0.18)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 8]);
      ctx.beginPath();
      ctx.moveTo(
        player.x + Math.cos(player.aimAngle) * 26,
        player.y + Math.sin(player.aimAngle) * 26
      );
      ctx.lineTo(player.targetX, player.targetY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Sharp carved diamond reticle around locked target
      ctx.translate(player.targetX, player.targetY);
      ctx.rotate(time * 2.1);
      const r = 20 + Math.sin(time * 9) * 1.6;
      ctx.strokeStyle = 'rgba(232, 222, 200, 0.62)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, a - 0.22, a + 0.22);
        ctx.stroke();
      }
    }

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
      if (!g.alive || !camera.isPointVisible(g.x, g.y, 24)) continue;

      const bob = Math.sin(time * 4.8 + g.bobOffset) * 2.0;
      const gy = g.y + bob;
      const r = g.radius;

      ctx.save();
      ctx.translate(g.x, gy);

      // Ground drop shadow
      ctx.fillStyle = 'rgba(6, 4, 5, 0.52)';
      ctx.beginPath();
      ctx.ellipse(0, r + 3.5 - bob, r * 0.85, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Faceted bone/ember crystal shard with crisp dark ink outline
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.32);
      ctx.lineTo(r * 0.86, -r * 0.15);
      ctx.lineTo(r * 0.56, r * 1.08);
      ctx.lineTo(0, r * 1.32);
      ctx.lineTo(-r * 0.56, r * 1.08);
      ctx.lineTo(-r * 0.86, -r * 0.15);
      ctx.closePath();

      ctx.fillStyle = g.color;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();

      // Facet specular ridge
      ctx.strokeStyle = PALETTE.boneHighlight;
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.95);
      ctx.lineTo(-r * 0.38, -r * 0.05);
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (let i = 0; i < particles.afterimages.length; i++) {
      const a = particles.afterimages[i];
      const ratio = clamp(a.lifetime / a.maxLifetime, 0, 1);

      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.angle);
      ctx.globalAlpha = ratio * 0.34;
      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, a.radius * 1.12, a.radius * 0.78, 0, 0, Math.PI * 2);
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
      if (!e.alive || !camera.isPointVisible(e.x, e.y, e.radius + 40)) continue;

      const flash = e.hitFlashTimer > 0;
      const squash = e.squashTimer > 0 ? 1 + (e.squashTimer / 0.11) * 0.17 : 1;

      ctx.save();
      ctx.translate(e.x, e.y);

      // Ground drop shadow (soft dark ellipse beneath creature)
      ctx.fillStyle = 'rgba(4, 3, 4, 0.62)';
      ctx.beginPath();
      ctx.ellipse(2, e.radius * 0.56, e.radius * 1.05, e.radius * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();

      // Windup tremor for Horned Goliath
      if (e.archetype === 'charger' && e.state === 'windup') {
        const shake = 1.6 + e.telegraphProgress * 2.8;
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      }

      ctx.save();
      ctx.rotate(e.facingAngle);
      ctx.scale(squash, 1 / squash);

      if (e.archetype === 'swarmer') {
        this.drawSwarmerBody(ctx, e, flash);
      } else if (e.archetype === 'charger') {
        this.drawChargerBody(ctx, e, flash, time);
      } else {
        this.drawSpitterBody(ctx, e, flash, time);
      }

      ctx.restore();

      // Subtle engraved shell-integrity bar on damaged Goliath / Venom Tick
      if (e.hp < e.maxHp && e.archetype !== 'swarmer') {
        const bw = e.radius * 1.9;
        const bh = 4;
        const bx = -bw * 0.5;
        const by = -e.radius - 13;
        ctx.fillStyle = PALETTE.ink;
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = e.def.accentColor;
        ctx.fillRect(bx, by, bw * (e.hp / e.maxHp), bh);
      }

      ctx.restore();
    }
  }

  /**
   * Articulated 2-jointed insect leg helper (alternating tripod gait driven by real stride phase).
   */
  private drawArticulatedLegs(
    ctx: CanvasRenderingContext2D,
    phase: number,
    anchorsX: readonly number[],
    bodyHalfW: number,
    femurLen: number,
    tibiaLen: number,
    lineWidth: number,
    flash: boolean
  ): void {
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let side = -1; side <= 1; side += 2) {
      for (let idx = 0; idx < anchorsX.length; idx++) {
        // Real insect alternating tripod gait: (side + idx) parity alternates swing
        const tripodOffset = ((idx + (side > 0 ? 1 : 0)) % 2) * Math.PI;
        const swing = Math.sin(phase + tripodOffset);
        const ax = anchorsX[idx];
        const ay = side * bodyHalfW;

        const sweepBase = (idx - 1) * 0.42;
        const kneeX = ax + Math.sin(sweepBase + swing * 0.34) * femurLen;
        const kneeY = ay + side * (femurLen * 0.88);
        const footX = kneeX + (sweepBase * 6 + swing * 5.2);
        const footY = kneeY + side * (tibiaLen * 0.72);

        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(kneeX, kneeY);
        ctx.lineTo(footX, footY);
        ctx.stroke();

        // Subtle pale chitin joint highlight on knee
        if (!flash && lineWidth >= 2.2) {
          ctx.fillStyle = PALETTE.chitinRim;
          ctx.beginPath();
          ctx.arc(kneeX, kneeY, lineWidth * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  /**
   * Skitter Mite: segmented head + abdomen, 6 articulated 2-jointed legs, ember core, carapace specular arc.
   */
  private drawSwarmerBody(ctx: CanvasRenderingContext2D, e: Enemy, flash: boolean): void {
    const r = e.radius;

    // 6 articulated tripod-gait legs
    this.drawArticulatedLegs(ctx, e.animPhase, [-4.5, 0.5, 5.5], r * 0.38, 6.2, 6.5, 2.0, flash);

    // Sharp curved bone-ember pincer mandibles
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.bone;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.78, -3.2);
    ctx.quadraticCurveTo(r * 1.25, -5.8, r * 1.32, -2.0);
    ctx.moveTo(r * 0.78, 3.2);
    ctx.quadraticCurveTo(r * 1.25, 5.8, r * 1.32, 2.0);
    ctx.stroke();

    // Rear segmented abdomen
    ctx.beginPath();
    ctx.ellipse(-r * 0.45, 0, r * 0.72, r * 0.58, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? PALETTE.boneHighlight : e.def.bodyColor;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.stroke();

    if (!flash) {
      // Ember-amber dorsal fissure stripe on abdomen
      ctx.fillStyle = e.def.accentColor;
      ctx.beginPath();
      ctx.ellipse(-r * 0.48, 0, r * 0.38, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Carapace specular highlight arc on abdomen
      ctx.strokeStyle = e.def.specularColor;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(-r * 0.42, -r * 0.08, r * 0.44, -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Distinct armored head/thorax segment
    ctx.beginPath();
    ctx.ellipse(r * 0.42, 0, r * 0.54, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? PALETTE.boneHighlight : e.def.plateColor;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.stroke();

    if (!flash) {
      // Carapace rim glint on head
      ctx.strokeStyle = e.def.rimColor;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(r * 0.42, 0, r * 0.36, -Math.PI * 0.65, -Math.PI * 0.15);
      ctx.stroke();

      // Sharp glowing ember eyes
      ctx.fillStyle = PALETTE.emberBright;
      ctx.beginPath();
      ctx.arc(r * 0.64, -3.2, 1.9, 0, Math.PI * 2);
      ctx.arc(r * 0.64, 3.2, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Horned Goliath: massive overlapping 3-plate armored beetle with sharp curved stag horns & carapace specular arcs.
   */
  private drawChargerBody(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    flash: boolean,
    time: number
  ): void {
    const r = e.radius;
    const isCharging = e.state === 'windup' || e.state === 'charge';
    const hornGlow = isCharging ? PALETTE.crimsonBright : PALETTE.bone;

    // 6 heavy articulated beetle legs
    this.drawArticulatedLegs(ctx, e.animPhase, [-10, 0, 10], r * 0.58, 9.5, 9.5, 3.2, flash);

    // Twin massive jagged stag horns projecting forward
    ctx.save();
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.68, -9);
    ctx.quadraticCurveTo(r * 1.38, -16, r * 1.6, -5.5);
    ctx.moveTo(r * 0.68, 9);
    ctx.quadraticCurveTo(r * 1.38, 16, r * 1.6, 5.5);
    ctx.stroke();

    // Bone / glowing crimson inner horn core
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : hornGlow;
    ctx.lineWidth = isCharging ? 3.2 : 2.5;
    ctx.beginPath();
    ctx.moveTo(r * 0.78, -9.2);
    ctx.quadraticCurveTo(r * 1.35, -14.8, r * 1.56, -5.8);
    ctx.moveTo(r * 0.78, 9.2);
    ctx.quadraticCurveTo(r * 1.35, 14.8, r * 1.56, 5.8);
    ctx.stroke();
    ctx.restore();

    // Plate 1 (Rear broad carapace)
    ctx.beginPath();
    ctx.ellipse(-r * 0.25, 0, r * 0.88, r * 0.86, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? PALETTE.boneHighlight : e.def.bodyColor;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.stroke();

    // Plate 2 (Overlapping mid-thorax armor shield)
    ctx.beginPath();
    ctx.ellipse(r * 0.1, 0, r * 0.68, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? PALETTE.boneHighlight : e.def.plateColor;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.stroke();

    // Plate 3 (Front armored brow crest)
    ctx.beginPath();
    ctx.ellipse(r * 0.56, 0, r * 0.44, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? PALETTE.boneHighlight : '#30252a';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.stroke();

    if (!flash) {
      // Dorsal seam & crimson battle fissures glowing sharply during windup/charge
      const fissurePulse = isCharging ? 0.82 + Math.sin(time * 28) * 0.18 : 0.62;
      ctx.strokeStyle = isCharging ? PALETTE.crimsonBright : PALETTE.crimson;
      ctx.globalAlpha = fissurePulse;
      ctx.lineWidth = isCharging ? 2.8 : 2.0;
      ctx.beginPath();
      ctx.moveTo(-r * 0.92, 0);
      ctx.lineTo(r * 0.35, 0);
      ctx.moveTo(-r * 0.28, -r * 0.58);
      ctx.lineTo(-r * 0.12, -r * 0.12);
      ctx.moveTo(-r * 0.28, r * 0.58);
      ctx.lineTo(-r * 0.12, r * 0.12);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Crisp carapace specular highlight arcs across overlapping plates
      ctx.strokeStyle = e.def.specularColor;
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.08, r * 0.66, -Math.PI * 0.75, -Math.PI * 0.32);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.14, -r * 0.05, r * 0.52, -Math.PI * 0.7, -Math.PI * 0.25);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Fierce eyes under brow crest
      ctx.fillStyle = isCharging ? PALETTE.boneHighlight : PALETTE.crimsonBright;
      ctx.beginPath();
      ctx.arc(r * 0.72, -5.5, 2.5, 0, Math.PI * 2);
      ctx.arc(r * 0.72, 5.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Venom Tick: spindly arachnid legs, ink thorax, translucent pulsing muted-olive venom sac with fluid bubbles.
   */
  private drawSpitterBody(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    flash: boolean,
    time: number
  ): void {
    const r = e.radius;
    const pulse = Math.sin(time * (e.spitChargeRatio > 0.05 ? 18 : 5.5) + e.weaveSeed);
    const swell = 1 + e.spitChargeRatio * 0.38 + pulse * 0.045;

    // 6 spindly 2-jointed legs
    this.drawArticulatedLegs(ctx, e.animPhase, [-3, 3, 8], r * 0.34, 8.2, 8.5, 2.0, flash);

    // Semi-transparent swollen muted-olive venom sac
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(-r * 0.44, 0, r * 0.76 * swell, r * 0.66 * swell, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash
      ? PALETTE.boneHighlight
      : e.spitChargeRatio > 0.1
        ? 'rgba(164, 199, 114, 0.84)'
        : 'rgba(127, 166, 80, 0.72)';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.stroke();

    if (!flash) {
      // Darker organic bile core + internal bubbles inside translucent sac
      ctx.fillStyle = 'rgba(71, 94, 44, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.52, 1.5, r * 0.46 * swell, r * 0.36 * swell, 0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(222, 236, 188, 0.55)';
      ctx.beginPath();
      ctx.arc(-r * 0.38, -r * 0.18 * swell, 2.4 * swell, 0, Math.PI * 2);
      ctx.arc(-r * 0.66, r * 0.14 * swell, 1.6 * swell, 0, Math.PI * 2);
      ctx.fill();

      // Glossy specular highlight arc across translucent sac
      ctx.strokeStyle = PALETTE.boneHighlight;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-r * 0.42, -r * 0.06, r * 0.48 * swell, -Math.PI * 0.78, -Math.PI * 0.28);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // Armored dark ink head/thorax
    ctx.beginPath();
    ctx.ellipse(r * 0.46, 0, r * 0.54, r * 0.44, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? PALETTE.boneHighlight : e.def.bodyColor;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.stroke();

    if (!flash) {
      ctx.strokeStyle = e.def.specularColor;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(r * 0.44, -1, r * 0.32, -Math.PI * 0.72, -Math.PI * 0.2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Eyes + charging bile droplet at mouth
      ctx.fillStyle = PALETTE.venomBright;
      ctx.beginPath();
      ctx.arc(r * 0.66, -3.5, 2.0, 0, Math.PI * 2);
      ctx.arc(r * 0.66, 3.5, 2.0, 0, Math.PI * 2);
      ctx.fill();

      if (e.spitChargeRatio > 0.08) {
        ctx.fillStyle = PALETTE.venomBright;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(r * 1.05, 0, 2.2 + e.spitChargeRatio * 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  /**
   * The Hunter: procedural multi-segment flowing cloak, bone-ivory horned mask,
   * armored chitin shoulders with specular arcs, and razor-sharp bone needle lance.
   */
  private drawPlayer(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const r = player.radius;
    const flash = player.hitFlashTimer > 0;
    const invulnBlink =
      !player.isDashing && player.invulnTimer > 0 && Math.floor(time * 22) % 2 === 0;

    // 1. Procedural flowing cloak ribbon in world coordinates (trails behind Hunter!)
    this.drawPlayerCloak(ctx, player, flash, invulnBlink);

    ctx.save();
    ctx.translate(player.x, player.y);

    // Subtle ground Dash cooldown arc under Hunter's feet
    if (player.dashCooldownRatio < 1) {
      ctx.strokeStyle = 'rgba(232, 222, 200, 0.14)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 4, r + 9, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.ember;
      ctx.beginPath();
      ctx.arc(
        0,
        4,
        r + 9,
        Math.PI * 0.2,
        Math.PI * 0.2 + Math.PI * 0.6 * player.dashCooldownRatio
      );
      ctx.stroke();
    }

    // Ground drop shadow
    ctx.fillStyle = 'rgba(4, 3, 4, 0.66)';
    ctx.beginPath();
    ctx.ellipse(2, r * 0.62, r * 1.0, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp i-frame bone/ember ring while dashing
    if (player.isDashing || player.invulnTimer > 0.14) {
      ctx.strokeStyle =
        player.emberWakeStacks > 0 && player.isDashing
          ? 'rgba(230, 138, 46, 0.88)'
          : 'rgba(232, 222, 200, 0.78)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (invulnBlink) {
      ctx.globalAlpha = 0.52;
    }

    // Armored shoulders + Bone-Ivory Horned Mask
    ctx.save();
    ctx.rotate(player.facingAngle);

    // Armored dark chitin pauldrons
    ctx.beginPath();
    ctx.ellipse(-2, 0, r * 0.78, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? PALETTE.boneHighlight : PALETTE.chitinDark;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.stroke();

    // Twin swept carved bone horns
    ctx.strokeStyle = flash ? PALETTE.boneHighlight : PALETTE.ink;
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -r * 0.42);
    ctx.quadraticCurveTo(-r * 0.48, -r * 1.24, -r * 1.08, -r * 0.86);
    ctx.moveTo(2, r * 0.42);
    ctx.quadraticCurveTo(-r * 0.48, r * 1.24, -r * 1.08, r * 0.86);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.bone;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(2, -r * 0.42);
    ctx.quadraticCurveTo(-r * 0.48, -r * 1.24, -r * 1.04, -r * 0.86);
    ctx.moveTo(2, r * 0.42);
    ctx.quadraticCurveTo(-r * 0.48, r * 1.24, -r * 1.04, r * 0.86);
    ctx.stroke();

    // Carved Bone-Ivory Vessel Mask/Helm
    ctx.beginPath();
    ctx.ellipse(3, 0, r * 0.78, r * 0.68, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? '#ffffff' : PALETTE.bone;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    if (!flash) {
      // Mask bone specular highlight arc
      ctx.strokeStyle = PALETTE.boneHighlight;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(2.5, -1, r * 0.54, -Math.PI * 0.72, -Math.PI * 0.22);
      ctx.stroke();

      // Deep hollow ink eye sockets with tiny warm ember pinpoints
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.ellipse(r * 0.44, -4.4, 3.6, 2.4, 0.22, 0, Math.PI * 2);
      ctx.ellipse(r * 0.44, 4.4, 3.6, 2.4, -0.22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.emberBright;
      ctx.beginPath();
      ctx.arc(r * 0.48, -4.4, 1.3, 0, Math.PI * 2);
      ctx.arc(r * 0.48, 4.4, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Sharp Floating Bone Needle Lance (rotates toward locked target)
    ctx.save();
    ctx.rotate(player.aimAngle);
    const recoil = player.muzzleRecoil * 6;
    const tipX = r + 18 - recoil;
    const baseX = r + 2 - recoil;

    ctx.fillStyle = PALETTE.boneHighlight;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(tipX, 0);
    ctx.lineTo(baseX + 2, -4.5);
    ctx.lineTo(baseX - 2, 0);
    ctx.lineTo(baseX + 2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ember fuller groove inside lance
    ctx.strokeStyle = PALETTE.ember;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(baseX + 2, 0);
    ctx.lineTo(tipX - 5, 0);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private drawPlayerCloak(
    ctx: CanvasRenderingContext2D,
    player: Player,
    flash: boolean,
    invulnBlink: boolean
  ): void {
    const nodes = player.cloakNodes;
    if (nodes.length < 3) return;

    const leftPts: { x: number; y: number }[] = [];
    const rightPts: { x: number; y: number }[] = [];
    const widths = [11.5, 11, 9.5, 7.8, 5.2, 1.6];

    for (let i = 0; i < nodes.length; i++) {
      const curr = nodes[i];
      const next = nodes[Math.min(nodes.length - 1, i + 1)];
      const prev = nodes[Math.max(0, i - 1)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      const w = widths[i] ?? 2;

      leftPts.push({ x: curr.x + nx * w, y: curr.y + ny * w });
      rightPts.push({ x: curr.x - nx * w, y: curr.y - ny * w });
    }

    ctx.save();
    if (invulnBlink) ctx.globalAlpha = 0.5;

    // Cloak drop shadow
    ctx.beginPath();
    ctx.moveTo(leftPts[0].x + 2, leftPts[0].y + 4);
    for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i].x + 2, leftPts[i].y + 4);
    for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i].x + 2, rightPts[i].y + 4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(4, 3, 4, 0.42)';
    ctx.fill();

    // Tattered obsidian cloak body with warm charcoal inner fold & crisp ink border
    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
    for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
    ctx.closePath();

    ctx.fillStyle = flash ? PALETTE.boneHighlight : '#231d20';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    // Subtle bone-ivory stitched trim along cloak center spine
    if (!flash) {
      ctx.strokeStyle =
        player.emberWakeStacks > 0 && player.isDashing
          ? PALETTE.emberBright
          : 'rgba(232, 222, 200, 0.34)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(nodes[0].x, nodes[0].y);
      for (let i = 1; i < nodes.length - 1; i++) {
        ctx.lineTo(nodes[i].x, nodes[i].y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawOrbitalWisps(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const count = player.orbitalCount;
    const orbitR = ORBITAL_WISP_CONFIG.orbitRadius;
    const orbR = ORBITAL_WISP_CONFIG.orbRadius;

    ctx.save();
    ctx.strokeStyle = 'rgba(232, 222, 200, 0.1)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(player.x, player.y, orbitR, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < count; i++) {
      const a = player.orbitalAngle + (i * Math.PI * 2) / count;
      const ox = player.x + Math.cos(a) * orbitR;
      const oy = player.y + Math.sin(a) * orbitR;

      // Sharp crescent wind trail
      ctx.strokeStyle = 'rgba(230, 138, 46, 0.36)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(player.x, player.y, orbitR, a - 0.45, a);
      ctx.stroke();

      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(a + Math.PI * 0.5 + time * 3.5);

      // Carved bone crescent sickle blade with ink outline
      ctx.fillStyle = PALETTE.boneHighlight;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, -orbR * 1.18);
      ctx.quadraticCurveTo(orbR * 0.95, -orbR * 0.2, 0, orbR * 1.15);
      ctx.quadraticCurveTo(orbR * 0.25, 0, 0, -orbR * 1.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore();
  }

  private drawSlashArcs(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (let i = 0; i < particles.slashArcs.length; i++) {
      const sl = particles.slashArcs[i];
      const ratio = clamp(sl.lifetime / sl.maxLifetime, 0, 1);

      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.scale(1, sl.flip);
      ctx.globalAlpha = ratio * 0.88;

      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 2.8 * ratio;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-10, 0, sl.radius, -0.78, 0.78);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.2 * ratio;
      ctx.beginPath();
      ctx.arc(-10, 0, sl.radius + 2.5, -0.65, 0.65);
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
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p.alive || !camera.isPointVisible(p.x, p.y, 34)) continue;

      ctx.save();
      if (p.owner === 'player') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        // Razor-sharp tapered bone-ember needle dart & slash wake (NO blurry neon dot)
        const tailLen = p.pierceRemaining > 0 ? 28 : 21;
        const grad = ctx.createLinearGradient(-tailLen, 0, p.radius, 0);
        grad.addColorStop(0, 'rgba(230, 138, 46, 0)');
        grad.addColorStop(0.6, 'rgba(230, 138, 46, 0.65)');
        grad.addColorStop(1, PALETTE.boneHighlight);
        ctx.strokeStyle = grad;
        ctx.lineWidth = p.pierceRemaining > 0 ? 3.2 : 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-tailLen, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();

        // Sharp needle blade head with dark ink edge
        ctx.fillStyle = p.colorCore;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(p.radius * 2.15, 0);
        ctx.lineTo(-p.radius * 0.85, -p.radius * 0.65);
        ctx.lineTo(-p.radius * 0.4, 0);
        ctx.lineTo(-p.radius * 0.85, p.radius * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Venom Tick bile glob: crisp ink-outlined muted olive droplet with inner highlight
        const wobble = 1 + Math.sin(time * 22 + p.x * 0.1) * 0.08;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        // Trailing drip
        ctx.fillStyle = PALETTE.venomDark;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(p.radius * 1.15 * wobble, 0);
        ctx.quadraticCurveTo(0, -p.radius * 1.05, -p.radius * 1.45, 0);
        ctx.quadraticCurveTo(0, p.radius * 1.05, p.radius * 1.15 * wobble, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Bright muted-olive core & specular arc
        ctx.fillStyle = PALETTE.venom;
        ctx.beginPath();
        ctx.arc(1.2, 0, p.radius * 0.66, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = PALETTE.boneHighlight;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(2.4, -2.2, p.radius * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (let i = 0; i < particles.shockwaves.length; i++) {
      const s = particles.shockwaves[i];
      const alpha = clamp(s.lifetime / s.maxLifetime, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha * 0.72;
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

      if (p.shape === 'spark') {
        ctx.fillRect(-p.size * 1.45, -p.size * 0.34, p.size * 2.9, p.size * 0.68);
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

      const twinkle = 0.36 + Math.sin(time * 2.0 + sp.phase) * 0.34;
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
      const pop = ratio > 0.82 ? 1 + (1 - ratio) * 1.8 : 1;
      const fontSize = Math.round(14.5 * ft.scale * pop);

      ctx.globalAlpha = clamp(ratio * 1.9, 0, 1);
      ctx.font = `700 ${fontSize}px "DM Sans", system-ui, sans-serif`;
      ctx.lineWidth = 3.4;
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
    const grad = ctx.createRadialGradient(cx, cy, outerR * 0.44, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(7, 5, 6, 0.66)');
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
   * Sculpted translucent bone-and-ink compass joystick for mobile touch control.
   */
  private drawTouchJoystick(ctx: CanvasRenderingContext2D, joy: TouchJoystickState): void {
    ctx.save();

    // Recessed obsidian stone compass base
    ctx.fillStyle = 'rgba(14, 12, 13, 0.44)';
    ctx.strokeStyle = 'rgba(232, 222, 200, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.maxRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner engraved ring + 4 cardinal ticks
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

    // Direction guide thread
    ctx.strokeStyle = 'rgba(230, 138, 46, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(joy.originX, joy.originY);
    ctx.lineTo(joy.currentX, joy.currentY);
    ctx.stroke();

    // Carved bone-trimmed obsidian thumb medallion
    ctx.fillStyle = 'rgba(28, 23, 25, 0.88)';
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
