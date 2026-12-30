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
import { ParticleLayer, ParticleSystem, SlashArc } from './ParticleSystem';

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
 * Fungal Depths High-Contrast 2D Cartoon Renderer (v0.6):
 * Strict 4-layer depth separation:
 *   Layer 1: Clean matte cavern floor (pebbles, cracks, subtle perimeter fungi), fluid splats, acid puddles & X telegraphs.
 *   Layer 2: Ground particles (player & enemy walking dust, dash dust, spawn dust) — ALWAYS UNDERNEATH entities!
 *   Layer 3: Y-sorted Enemies, Grumpy Cave Shroom player, real 2D Sprite orbiting weapons, tapered slash crescents & projectiles.
 *   Layer 4: Top combat hit particles, shockwaves & bold LTR damage numbers.
 */
export class RenderSystem {
  private readonly floorCanvas: HTMLCanvasElement;
  private readonly tintCanvas: HTMLCanvasElement;
  private readonly tintCtx: CanvasRenderingContext2D;
  private readonly sortedEnemies: Enemy[] = [];

  constructor() {
    this.tintCanvas = document.createElement('canvas');
    this.tintCanvas.width = 220;
    this.tintCanvas.height = 220;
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

    // Screen-space clear
    camera.resetTransform(ctx);
    ctx.fillStyle = PALETTE.voidBg;
    ctx.fillRect(0, 0, w, h);

    // Enter world space
    camera.applyTransform(ctx);

    // ==================== LAYER 1: FLOOR, DETAILS, X MARKERS & FLUID SPLATTERS ====================
    ctx.drawImage(this.floorCanvas, 0, 0);
    this.drawFloorDecals(ctx, camera, world.particles);
    this.drawAcidPuddles(ctx, camera, world.acidPuddles, world.time);

    for (let i = 0; i < world.pendingBurrows.length; i++) {
      const b = world.pendingBurrows[i];
      if (!camera.isPointVisible(b.x, b.y, 48)) continue;
      drawSpawnRedX(ctx, b, world.time);
    }

    this.drawChargerTelegraphs(ctx, camera, world.enemies, world.time);

    // ==================== LAYER 2: GROUND PARTICLES (FOOTSTEP DUST — STRICTLY UNDER ENTITIES!) ====================
    this.drawShockwaves(ctx, world.particles, 'ground');
    this.drawParticles(ctx, camera, world.particles, 'ground');

    // Amber shard pickups resting on the cavern floor
    this.drawXpGems(ctx, camera, world.xpGems, world.time);

    // ==================== LAYER 3: PLAYER, ENEMIES, WEAPONS, SLASH CRESCENTS & PROJECTILES ====================
    this.sortedEnemies.length = 0;
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.alive && camera.isPointVisible(e.x, e.y, e.radius + 64)) {
        this.sortedEnemies.push(e);
      }
    }
    this.sortedEnemies.sort((a, b) => a.y - b.y);

    // 3a. Enemies standing above (behind) player Y
    const playerY = world.player.y;
    let splitIdx = 0;
    while (splitIdx < this.sortedEnemies.length && this.sortedEnemies[splitIdx].y < playerY) {
      this.drawSingleEnemy(ctx, this.sortedEnemies[splitIdx], world.time);
      splitIdx++;
    }

    // 3b. Tapered melee slash crescents & spear thrust streaks
    this.drawSlashArcs(ctx, world.particles);
    this.drawThrustLines(ctx, world.particles);

    // 3c. Grumpy Cave Shroom player (LOCKED art) + orbiting 2D Sprite Multi-Weapons
    this.drawPlayerAndWeapons(ctx, world.player, world.time);

    // 3d. Enemies standing below (in front of) player Y
    for (let i = splitIdx; i < this.sortedEnemies.length; i++) {
      this.drawSingleEnemy(ctx, this.sortedEnemies[i], world.time);
    }

    // 3e. Ranged projectiles
    for (let i = 0; i < world.projectiles.length; i++) {
      const p = world.projectiles[i];
      if (!p.alive || !camera.isPointVisible(p.x, p.y, 48)) continue;
      drawCartoonProjectile(ctx, p, world.time);
    }

    // ==================== LAYER 4: TOP HIT EFFECTS & FLOATING DAMAGE NUMBERS ====================
    this.drawShockwaves(ctx, world.particles, 'top');
    this.drawParticles(ctx, camera, world.particles, 'top');
    this.drawFloatingTexts(ctx, world.particles);

    // Screen-space damage flash + Fungal Depths minimal touch joystick
    camera.resetTransform(ctx);
    if (world.damageVignetteAlpha > 0.01) {
      this.drawDamageFlash(ctx, w, h, world.damageVignetteAlpha);
    }

    if (world.joystick.active) {
      this.drawMinimalJoystick(ctx, world.joystick);
    }
  }

  /**
   * Bakes a crisp, clean, matte cavern floor framed around the ENTIRE perimeter by
   * hand-inked cartoon rocky cave walls & boulders with bold black outlines (ZERO purple straight lines!).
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

    // 1. Deep earthy dark cavern rock void outside the arena
    ctx.fillStyle = PALETTE.wallOuter;
    ctx.fillRect(0, 0, W, H);

    // 2. Main walkable matte cavern earth-stone floor
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad - 6, pad - 6, W - (pad - 6) * 2, H - (pad - 6) * 2);
    ctx.fillStyle = PALETTE.floorBase;
    ctx.fill();
    ctx.clip();

    // Clean crisp cartoon cracks (sparse angular ink lines)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 34; i++) {
      const cx = pad + 56 + rand() * (W - pad * 2 - 112);
      const cy = pad + 56 + rand() * (H - pad * 2 - 112);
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
        ctx.lineTo(mx + Math.cos(branchA) * (6 + rand() * 7), my + Math.sin(branchA) * (6 + rand() * 7));
      }
      ctx.stroke();
    }

    // Well-defined cartoon pebbles
    for (let i = 0; i < 64; i++) {
      const px = pad + 34 + rand() * (W - pad * 2 - 68);
      const py = pad + 34 + rand() * (H - pad * 2 - 68);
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

    // Subtle muted moss tufts & micro-fungi tucked along the rocky inner base
    for (let i = 0; i < 38; i++) {
      const side = i % 4;
      let fx = pad + 40;
      let fy = pad + 40;
      if (side === 0) {
        fx = pad + 42 + rand() * (W - pad * 2 - 84);
        fy = pad + 14 + rand() * 34;
      } else if (side === 1) {
        fx = pad + 42 + rand() * (W - pad * 2 - 84);
        fy = H - pad - 14 - rand() * 34;
      } else if (side === 2) {
        fx = pad + 14 + rand() * 36;
        fy = pad + 42 + rand() * (H - pad * 2 - 84);
      } else {
        fx = W - pad - 14 - rand() * 36;
        fy = pad + 42 + rand() * (H - pad * 2 - 84);
      }

      ctx.save();
      ctx.translate(fx, fy);
      ctx.globalAlpha = 0.62;

      if (i % 3 === 0) {
        const drawMicroShroom = (mx: number, my: number, r: number) => {
          ctx.fillStyle = '#a89b8d';
          ctx.strokeStyle = 'rgba(11, 10, 12, 0.72)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(mx - r * 0.35, my - r * 0.2, r * 0.7, r * 0.85, 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = PALETTE.edgeFungus;
          ctx.beginPath();
          ctx.ellipse(mx, my - r * 0.25, r, r * 0.62, 0, Math.PI, Math.PI * 2);
          ctx.quadraticCurveTo(mx + r, my + r * 0.05, mx, my + r * 0.05);
          ctx.quadraticCurveTo(mx - r, my + r * 0.05, mx - r, my - r * 0.25);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        };
        drawMicroShroom(0, 0, 5.2 + rand() * 2.2);
        drawMicroShroom(6.5, 2.5, 3.6 + rand() * 1.4);
      } else {
        ctx.fillStyle = i % 2 === 0 ? PALETTE.edgeMoss : PALETTE.edgeMossHi;
        ctx.strokeStyle = 'rgba(11, 10, 12, 0.68)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(-4.5, 1.5, 4.2, 0, Math.PI * 2);
        ctx.arc(4.5, 1.8, 3.8, 0, Math.PI * 2);
        ctx.arc(0, -1.5, 5.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    // 3. HAND-INKED CARTOON ROCKY CAVE WALLS AROUND ALL 4 SIDES + CORNERS!
    const drawCartoonBoulder = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      baseFill: string,
      hiFill: string,
      shadeFill: string,
      addMoss: boolean
    ) => {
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

      // Ground contact drop shadow underneath boulder
      ctx.save();
      ctx.translate(0, 5);
      tracePoly();
      ctx.fillStyle = 'rgba(11, 10, 12, 0.32)';
      ctx.fill();
      ctx.restore();

      // Main flat rock body
      tracePoly();
      ctx.fillStyle = baseFill;
      ctx.fill();

      // Flat cartoon rock bevel highlight & bottom rock shadow clipped cleanly inside boulder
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

      // Crisp hand-drawn stone facet crack line on larger boulders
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

      // Bold, crisp 4px solid black cartoon outline around every boulder!
      tracePoly();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 4.2;
      ctx.stroke();
    };

    // Layer A: Deep outer cliff wall slabs backing the entire border (ensures zero empty gaps)
    const backStep = 66;
    for (let x = 20; x <= W - 20; x += backStep) {
      drawCartoonBoulder(x + (rand() - 0.5) * 18, pad * 0.26, 48 + rand() * 14, 34 + rand() * 10, '#2c272d', '#3a343b', '#1d191e', false);
      drawCartoonBoulder(x + (rand() - 0.5) * 18, H - pad * 0.26, 48 + rand() * 14, 34 + rand() * 10, '#2c272d', '#3a343b', '#1d191e', false);
    }
    for (let y = 20; y <= H - 20; y += backStep) {
      drawCartoonBoulder(pad * 0.26, y + (rand() - 0.5) * 18, 34 + rand() * 10, 48 + rand() * 14, '#2c272d', '#3a343b', '#1d191e', false);
      drawCartoonBoulder(W - pad * 0.26, y + (rand() - 0.5) * 18, 34 + rand() * 10, 48 + rand() * 14, '#2c272d', '#3a343b', '#1d191e', false);
    }

    // Layer B: Chunky foreground sculpted cave boulders lining all 4 edges right along the arena boundary!
    const rockShades = [
      { base: '#403a40', hi: '#554e55', sh: '#282429' },
      { base: '#383238', hi: '#4c454d', sh: '#242025' },
      { base: '#463f44', hi: '#5c545a', sh: '#2d282c' },
    ];

    const frontStep = 58;
    // Top cave cliff wall
    for (let x = pad * 0.5; x <= W - pad * 0.5; x += frontStep) {
      const st = rockShades[Math.floor(rand() * rockShades.length)];
      drawCartoonBoulder(
        x + (rand() - 0.5) * 14,
        pad - 22 + (rand() - 0.5) * 8,
        36 + rand() * 12,
        24 + rand() * 8,
        st.base,
        st.hi,
        st.sh,
        rand() < 0.28
      );
    }
    // Bottom cave cliff wall
    for (let x = pad * 0.5; x <= W - pad * 0.5; x += frontStep) {
      const st = rockShades[Math.floor(rand() * rockShades.length)];
      drawCartoonBoulder(
        x + (rand() - 0.5) * 14,
        H - pad + 22 + (rand() - 0.5) * 8,
        36 + rand() * 12,
        24 + rand() * 8,
        st.base,
        st.hi,
        st.sh,
        rand() < 0.22
      );
    }
    // Left cave cliff wall
    for (let y = pad + 18; y <= H - pad - 18; y += frontStep) {
      const st = rockShades[Math.floor(rand() * rockShades.length)];
      drawCartoonBoulder(
        pad - 22 + (rand() - 0.5) * 8,
        y + (rand() - 0.5) * 14,
        24 + rand() * 8,
        36 + rand() * 12,
        st.base,
        st.hi,
        st.sh,
        rand() < 0.25
      );
    }
    // Right cave cliff wall
    for (let y = pad + 18; y <= H - pad - 18; y += frontStep) {
      const st = rockShades[Math.floor(rand() * rockShades.length)];
      drawCartoonBoulder(
        W - pad + 22 + (rand() - 0.5) * 8,
        y + (rand() - 0.5) * 14,
        24 + rand() * 8,
        36 + rand() * 12,
        st.base,
        st.hi,
        st.sh,
        rand() < 0.25
      );
    }

    // Layer C: Anchoring oversized corner rock crags for unmistakable cavern framing
    const corners = [
      { x: pad - 14, y: pad - 14 },
      { x: W - pad + 14, y: pad - 14 },
      { x: pad - 14, y: H - pad + 14 },
      { x: W - pad + 14, y: H - pad + 14 },
    ];
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      drawCartoonBoulder(c.x, c.y, 44, 38, '#463f45', '#5d555c', '#2a252a', true);
    }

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
      const alpha = lifeRatio * 0.24;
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

  /**
   * Sharp, clean hand-inked ground attack-lane telegraph starting accurately
   * right in front of the Charger's horn (replaces blurry translucent pink box!).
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
      // Start accurately right in front of the Horned Goliath's ivory horn!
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

      // 1. Clean muted dark-danger corridor base on cavern ground
      traceArrowCorridor(endX);
      ctx.fillStyle = 'rgba(26, 16, 18, 0.34)';
      ctx.fill();

      // 2. Crisp progressive danger fill advancing from horn tip to target point
      ctx.save();
      traceArrowCorridor(endX);
      ctx.clip();

      ctx.fillStyle = pulseFast ? 'rgba(218, 90, 44, 0.56)' : 'rgba(186, 46, 42, 0.42)';
      ctx.fillRect(startX, -halfW - 2, Math.max(0, fillEndX - startX), halfW * 2 + 4);

      // Sharp vertical leading charge bar
      ctx.fillStyle = PALETTE.amberBright;
      ctx.fillRect(fillEndX - 3.5, -halfW - 2, 4.5, halfW * 2 + 4);

      // Animated crisp forward chevron arrows (>>>) marching along the attack lane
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

      // 3. Sharp ink-outlined outer perimeter border + inner crimson-amber rail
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

      // Subtle flat shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, r + 3 - bob, r * 0.85, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      // Clean cartoon amber crystal shard with thick black outline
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

      // Crisp inner amber facet highlight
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

    // Ground contact shadow positioned cleanly under the animated cartoon insect feet
    const shadowY = e.archetype === 'charger' ? 26.5 : e.archetype === 'spitter' ? 20.5 : 17.2;
    ctx.fillStyle = 'rgba(11, 10, 12, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, shadowY, e.radius * 1.15, e.radius * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    if (e.archetype === 'charger' && e.state === 'windup') {
      const jitter = 1.5 + e.telegraphProgress * 3.2;
      ctx.translate((Math.random() - 0.5) * jitter, (Math.random() - 0.5) * jitter);
    }

    // Draw articulated animated legs + legless 2D insect sprite (or 100% solid #FFFFFF flash for 75ms on hit!)
    drawWithSolidWhiteFlash(ctx, this.tintCanvas, this.tintCtx, flash, (targetCtx) => {
      drawCartoonEnemyLocal(targetCtx, e, time);
    });

    // Clean bold Fungal Crimson health bar on damaged Charger / Spitter
    if (e.hp < e.maxHp && e.archetype !== 'swarmer') {
      const bw = e.radius * 1.9;
      const bh = 6;
      const bx = -bw * 0.5;
      const by = -e.radius - 20;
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

    // Flat cartoon contact shadow beneath feet
    ctx.fillStyle = 'rgba(11, 10, 12, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 17.5, 19, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle crisp warm-bone dash ring during dash i-frames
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

  /**
   * Crisp Tapered Ink/Bone Slash Crescent (replaces old chunky gray donut semicircle!):
   * - Sweeping Scythe: single sharp razor-pointed tapered bone crescent with bold black ink outline,
   *   gleaming white cutting rim, and thin ink speed-lines tucked inside the curve.
   * - Fast Claw: three sleek parallel razor-tapered claw-rake crescents snapping cleanly across the arc!
   */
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
        // 3 sleek parallel tapered claw-rake slashes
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
        // Bone Scythe: bold, razor-pointed tapered Bone/Ink Crescent!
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

        // Bright gleaming white leading-edge inner razor highlight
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

        // Crisp subtle ink motion streak tucked cleanly behind the bone crescent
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
      const t = s / steps; // 0 = trailing needle tip, 1 = leading razor tip
      const a = startA + (endA - startA) * t;
      // Asymmetric blade taper: needle-sharp at both ends (sin=0), fullest near leading cutting edge (t ~ 0.68)
      const envelope = Math.sin(t * Math.PI);
      const leadBias = 0.25 + 0.75 * Math.pow(t, 0.58);
      const thickness = maxThickness * Math.pow(envelope, 0.78) * leadBias;

      // Outer edge curves slightly outward in the meat of the swing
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

  /**
   * Bold warm-bone/white damage numbers with thick black outline, strictly formatted LTR.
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
    dmgGrad.addColorStop(0, 'rgba(201, 42, 83, 0)');
    dmgGrad.addColorStop(1, `rgba(201, 42, 83, ${damageAlpha * 0.5})`);
    ctx.fillStyle = dmgGrad;
    ctx.fillRect(0, 0, width, height);
  }

  /**
   * Minimal Fungal Depths virtual touch joystick:
   * Clean charcoal-purple translucent pad + warm-bone ring & thumb dot.
   */
  private drawMinimalJoystick(ctx: CanvasRenderingContext2D, joy: TouchJoystickState): void {
    ctx.save();

    ctx.fillStyle = 'rgba(33, 29, 36, 0.42)';
    ctx.strokeStyle = 'rgba(240, 230, 210, 0.48)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.maxRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner moving thumb knob with crisp ink outline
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
