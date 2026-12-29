import { Camera } from '../core/Camera';
import { TouchJoystickState, clamp } from '../core/types';
import { ARENA_CONFIG, PALETTE } from '../data/config';
import { ORBITAL_WISP_CONFIG } from '../data/weapons';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { FirePatch, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import { ParticleSystem } from './ParticleSystem';

export interface RenderWorldState {
  time: number;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  firePatches: FirePatch[];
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

/**
 * High-contrast Dark Chitin & Bioluminescent Canvas 2D renderer.
 * Pre-bakes static cavern floor stone texture onto an offscreen canvas for locked 60 FPS on mobile.
 */
export class RenderSystem {
  private readonly floorCanvas: HTMLCanvasElement;
  private readonly spores: AmbientSpore[] = [];

  constructor() {
    this.floorCanvas = this.bakeArenaFloor();
    this.initSpores();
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

    // Draw pre-baked textured cavern floor
    ctx.drawImage(this.floorCanvas, 0, 0);

    // Floor ink & ichor splatters
    this.drawFloorDecals(ctx, camera, world.particles);

    // Lingering Ember Wake flames
    this.drawFirePatches(ctx, camera, world.firePatches, world.time);

    // Charger red warning telegraph lanes (above floor, below entities for high readability)
    this.drawChargerTelegraphs(ctx, camera, world.enemies, world.time);

    // Player attack range halo & target lock reticle
    if (!world.isMenuPreview) {
      this.drawAimGuides(ctx, world.player, world.time);
    }

    // XP Gems
    this.drawXpGems(ctx, camera, world.xpGems, world.time);

    // Dash / Charger afterimages
    this.drawAfterimages(ctx, world.particles);

    // Enemies
    this.drawEnemies(ctx, camera, world.enemies, world.time);

    // Player + Orbital Wisps
    this.drawPlayer(ctx, world.player, world.time);
    if (world.player.orbitalCount > 0) {
      this.drawOrbitalWisps(ctx, world.player, world.time);
    }

    // Projectiles
    this.drawProjectiles(ctx, camera, world.projectiles, world.time);

    // Particles & Shockwaves
    this.drawShockwaves(ctx, world.particles);
    this.drawParticles(ctx, camera, world.particles);

    // Ambient floating bioluminescent cavern spores
    this.drawSpores(ctx, camera, world.time);

    // Floating Damage Popups
    this.drawFloatingTexts(ctx, world.particles);

    // 3. Screen-space atmosphere & touch joystick overlay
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

    // Seeded deterministic PRNG for consistent organic stone texture
    let seed = 133742;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Outer abyss stone
    ctx.fillStyle = PALETTE.wallOuter;
    ctx.fillRect(0, 0, W, H);

    // Inner cavern base earth
    ctx.fillStyle = PALETTE.floorBase;
    ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);

    // Organic mottled stone depth patches (soft radial gradients for seamless stone transitions)
    for (let i = 0; i < 150; i++) {
      const px = pad + rand() * (W - pad * 2);
      const py = pad + rand() * (H - pad * 2);
      const r = 55 + rand() * 145;
      const isLight = rand() > 0.48;

      const grad = ctx.createRadialGradient(px, py, r * 0.1, px, py, r);
      if (isLight) {
        grad.addColorStop(0, 'rgba(30, 36, 48, 0.22)');
        grad.addColorStop(1, 'rgba(30, 36, 48, 0)');
      } else {
        grad.addColorStop(0, 'rgba(5, 7, 10, 0.34)');
        grad.addColorStop(1, 'rgba(5, 7, 10, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle carved cavern stone slabs & irregular cracks
    ctx.strokeStyle = 'rgba(6, 7, 11, 0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 65; i++) {
      let cx = pad + rand() * (W - pad * 2);
      let cy = pad + rand() * (H - pad * 2);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const segs = 3 + Math.floor(rand() * 4);
      let dir = rand() * Math.PI * 2;
      for (let s = 0; s < segs; s++) {
        dir += (rand() - 0.5) * 1.1;
        const len = 18 + rand() * 42;
        cx = clamp(cx + Math.cos(dir) * len, pad + 6, W - pad - 6);
        cy = clamp(cy + Math.sin(dir) * len, pad + 6, H - pad - 6);
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Scattered small basalt pebbles & faint mineral flecks
    for (let i = 0; i < 420; i++) {
      const px = pad + 8 + rand() * (W - pad * 2 - 16);
      const py = pad + 8 + rand() * (H - pad * 2 - 16);
      const r = 1 + rand() * 3.1;
      const roll = rand();
      if (roll > 0.965) {
        // Rare faint embedded amber/teal bioluminescent mineral grain
        ctx.fillStyle = rand() > 0.5 ? 'rgba(246, 196, 83, 0.16)' : 'rgba(68, 229, 215, 0.14)';
      } else if (roll > 0.5) {
        ctx.fillStyle = 'rgba(46, 53, 68, 0.38)';
      } else {
        ctx.fillStyle = 'rgba(5, 6, 9, 0.5)';
      }
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center cavern carved ancient ring landmark (helps spatial orientation while kiting!)
    const centerX = W * 0.5;
    const centerY = H * 0.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(246, 196, 83, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 130, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.setLineDash([12, 16]);
    ctx.beginPath();
    ctx.arc(centerX, centerY, 172, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cardinal directional notches on center stone seal
    ctx.strokeStyle = 'rgba(246, 196, 83, 0.11)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(centerX + Math.cos(a) * 114, centerY + Math.sin(a) * 114);
      ctx.lineTo(centerX + Math.cos(a) * 144, centerY + Math.sin(a) * 144);
      ctx.stroke();
    }
    ctx.restore();

    // Soft interior edge shadow along walls for deep cavern feel
    const borderShadow = 56;
    const topGrad = ctx.createLinearGradient(0, pad, 0, pad + borderShadow);
    topGrad.addColorStop(0, 'rgba(4, 5, 8, 0.72)');
    topGrad.addColorStop(1, 'rgba(4, 5, 8, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(pad, pad, W - pad * 2, borderShadow);

    const botGrad = ctx.createLinearGradient(0, H - pad, 0, H - pad - borderShadow);
    botGrad.addColorStop(0, 'rgba(4, 5, 8, 0.72)');
    botGrad.addColorStop(1, 'rgba(4, 5, 8, 0)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(pad, H - pad - borderShadow, W - pad * 2, borderShadow);

    const leftGrad = ctx.createLinearGradient(pad, 0, pad + borderShadow, 0);
    leftGrad.addColorStop(0, 'rgba(4, 5, 8, 0.72)');
    leftGrad.addColorStop(1, 'rgba(4, 5, 8, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(pad, pad, borderShadow, H - pad * 2);

    const rightGrad = ctx.createLinearGradient(W - pad, 0, W - pad - borderShadow, 0);
    rightGrad.addColorStop(0, 'rgba(4, 5, 8, 0.72)');
    rightGrad.addColorStop(1, 'rgba(4, 5, 8, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(W - pad - borderShadow, pad, borderShadow, H - pad * 2);

    // Chiseled Arena Boundary Rim
    ctx.strokeStyle = PALETTE.wallEdge;
    ctx.lineWidth = 4;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

    ctx.strokeStyle = 'rgba(246, 196, 83, 0.22)';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(pad - 4, pad - 4, W - (pad - 4) * 2, H - (pad - 4) * 2);

    // Subtle bioluminescent wall marker crystals around the cavern edge
    const markerSpacing = 180;
    ctx.fillStyle = 'rgba(246, 196, 83, 0.34)';
    for (let x = pad + 90; x < W - pad - 50; x += markerSpacing) {
      ctx.fillRect(x - 6, pad - 5, 12, 3);
      ctx.fillRect(x - 6, H - pad + 2, 12, 3);
    }
    for (let y = pad + 90; y < H - pad - 50; y += markerSpacing) {
      ctx.fillRect(pad - 5, y - 6, 3, 12);
      ctx.fillRect(W - pad + 2, y - 6, 3, 12);
    }

    return canvas;
  }

  private initSpores(): void {
    const colors = [
      'rgba(246, 196, 83, 0.32)',
      'rgba(68, 229, 215, 0.24)',
      'rgba(184, 77, 255, 0.22)',
      'rgba(77, 255, 124, 0.2)',
    ];
    for (let i = 0; i < 42; i++) {
      this.spores.push({
        x: Math.random() * ARENA_CONFIG.width,
        y: Math.random() * ARENA_CONFIG.height,
        vx: (Math.random() - 0.5) * 14,
        vy: -6 - Math.random() * 14,
        r: 1.4 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        color: colors[i % colors.length],
      });
    }
  }

  private drawFloorDecals(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    particles: ParticleSystem
  ): void {
    for (let i = 0; i < particles.decals.length; i++) {
      const d = particles.decals[i];
      if (!camera.isPointVisible(d.x, d.y, d.radius + 20)) continue;
      const alpha = clamp(d.lifetime / 4, 0, 1) * 0.56;

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.inkColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius * 0.85, d.radius * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      for (let b = 0; b < d.blobs.length; b++) {
        const blob = d.blobs[b];
        ctx.beginPath();
        ctx.arc(blob.ox, blob.oy, blob.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Faint bioluminescent ichor sheen
      ctx.globalAlpha = alpha * 0.36;
      ctx.fillStyle = d.glowColor;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 0.35, 0, Math.PI * 2);
      ctx.fill();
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
      const fade = Math.min(1, lifeRatio * 3.5);
      const flicker = 0.92 + Math.sin(time * 18 + fp.seed) * 0.1;
      const r = fp.radius * flicker;

      ctx.save();
      ctx.translate(fp.x, fp.y);

      const grad = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
      grad.addColorStop(0, `rgba(255, 220, 110, ${0.58 * fade})`);
      grad.addColorStop(0.55, `rgba(255, 96, 36, ${0.42 * fade})`);
      grad.addColorStop(1, 'rgba(255, 64, 18, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Flickering flame tongues
      ctx.fillStyle = `rgba(255, 232, 148, ${0.72 * fade})`;
      for (let k = 0; k < 3; k++) {
        const a = fp.seed + k * 2.1 + time * 4;
        const fx = Math.cos(a) * r * 0.32;
        const fy = Math.sin(a) * r * 0.25;
        ctx.beginPath();
        ctx.arc(fx, fy, 4 + Math.sin(time * 22 + k) * 1.6, 0, Math.PI * 2);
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
      const laneW = e.radius * 1.65;
      const len = e.telegraphLength;
      const prog = e.telegraphProgress;
      const pulse = 0.65 + Math.sin(time * 34) * 0.35;

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(angle);

      // Base translucent red warning lane
      ctx.fillStyle = `rgba(255, 42, 74, ${0.14 + prog * 0.14})`;
      ctx.fillRect(0, -laneW * 0.5, len, laneW);

      // Sweeping danger fill showing exact imminent charge timing
      ctx.fillStyle = `rgba(255, 48, 82, ${0.24 + prog * 0.26})`;
      ctx.fillRect(0, -laneW * 0.5, len * prog, laneW);

      // Crisp crimson guide rails
      ctx.strokeStyle = `rgba(255, 62, 92, ${0.55 + pulse * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -laneW * 0.5);
      ctx.lineTo(len, -laneW * 0.5);
      ctx.moveTo(0, laneW * 0.5);
      ctx.lineTo(len, laneW * 0.5);
      ctx.stroke();

      // End cap line
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(len, -laneW * 0.5);
      ctx.lineTo(len, laneW * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional chevron arrows along lane
      ctx.strokeStyle = `rgba(255, 195, 205, ${0.45 + prog * 0.5})`;
      ctx.lineWidth = 2.2;
      for (let d = 55; d < len - 24; d += 68) {
        const shift = (time * 120) % 68;
        const cx = ((d + shift) % (len - 24)) + 12;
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

    // Subtle translucent attack range perimeter
    ctx.strokeStyle = player.hasTarget
      ? 'rgba(246, 196, 83, 0.13)'
      : 'rgba(180, 194, 218, 0.065)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([6, 12]);
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.attackRange, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Forward firing arc accent
    ctx.strokeStyle = player.hasTarget
      ? 'rgba(246, 196, 83, 0.32)'
      : 'rgba(246, 196, 83, 0.14)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 34, player.aimAngle - 0.35, player.aimAngle + 0.35);
    ctx.stroke();

    // Subtle target sightline and reticle on closest threat
    if (player.hasTarget) {
      ctx.strokeStyle = 'rgba(246, 196, 83, 0.18)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.moveTo(
        player.x + Math.cos(player.aimAngle) * 26,
        player.y + Math.sin(player.aimAngle) * 26
      );
      ctx.lineTo(player.targetX, player.targetY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating lock-on diamond around target
      ctx.translate(player.targetX, player.targetY);
      ctx.rotate(time * 2.4);
      const r = 20 + Math.sin(time * 10) * 2;
      ctx.strokeStyle = 'rgba(246, 196, 83, 0.65)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, a - 0.25, a + 0.25);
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

      const bob = Math.sin(time * 5.2 + g.bobOffset) * 2.2;
      const gy = g.y + bob;
      const r = g.radius;

      ctx.save();
      ctx.translate(g.x, gy);

      // Soft bioluminescent glow
      ctx.fillStyle = g.color;
      ctx.globalAlpha = g.magnetized ? 0.34 : 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Faceted diamond crystal with ink border
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.28);
      ctx.lineTo(r * 0.9, 0);
      ctx.lineTo(0, r * 1.28);
      ctx.lineTo(-r * 0.9, 0);
      ctx.closePath();

      ctx.fillStyle = g.color;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();

      // Specular glint
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(-r * 0.2, -r * 0.3, r * 0.26, 0, Math.PI * 2);
      ctx.fill();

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
      ctx.globalAlpha = ratio * 0.42;
      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, a.radius * 1.15, a.radius * 0.82, 0, 0, Math.PI * 2);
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
      if (!e.alive || !camera.isPointVisible(e.x, e.y, e.radius + 36)) continue;

      const flash = e.hitFlashTimer > 0;
      const squash = e.squashTimer > 0 ? 1 + (e.squashTimer / 0.11) * 0.18 : 1;

      ctx.save();
      ctx.translate(e.x, e.y);

      // Ground contact shadow
      ctx.fillStyle = 'rgba(3, 4, 7, 0.56)';
      ctx.beginPath();
      ctx.ellipse(0, e.radius * 0.58, e.radius * 0.95, e.radius * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle bioluminescent ambient glow beneath insect for dense-swarm legibility
      ctx.fillStyle = e.def.glowColor;
      ctx.globalAlpha = e.state === 'windup' || e.state === 'charge' ? 0.26 : 0.11;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 1.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Windup tremor for Charger
      if (e.archetype === 'charger' && e.state === 'windup') {
        const shake = 1.6 + e.telegraphProgress * 2.4;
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

      // Compact HP bar for damaged armored/medium enemies (Charger & Spitter)
      if (e.hp < e.maxHp && e.archetype !== 'swarmer') {
        const bw = e.radius * 1.9;
        const bh = 4;
        const bx = -bw * 0.5;
        const by = -e.radius - 12;
        ctx.fillStyle = 'rgba(7, 8, 12, 0.85)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = e.def.glowColor;
        ctx.fillRect(bx, by, bw * (e.hp / e.maxHp), bh);
      }

      ctx.restore();
    }
  }

  private drawSwarmerBody(ctx: CanvasRenderingContext2D, e: Enemy, flash: boolean): void {
    const r = e.radius;
    const legSwing = Math.sin(e.animPhase * 1.3) * 4.5;

    // 6 skittering dark legs
    ctx.strokeStyle = flash ? '#ffffff' : '#090a0f';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let side = -1; side <= 1; side += 2) {
      for (let leg = -1; leg <= 1; leg++) {
        const offset = leg * 5.2 + (leg === 0 ? -legSwing : legSwing) * side * 0.45;
        ctx.beginPath();
        ctx.moveTo(leg * 4, side * r * 0.45);
        ctx.lineTo(offset + 2, side * (r * 1.25));
        ctx.stroke();
      }
    }

    // Mandibles
    ctx.strokeStyle = flash ? '#ffffff' : e.def.glowColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(r * 0.72, -3.5);
    ctx.lineTo(r * 1.22, -6);
    ctx.moveTo(r * 0.72, 3.5);
    ctx.lineTo(r * 1.22, 6);
    ctx.stroke();

    // Jagged ink carapace
    ctx.beginPath();
    ctx.moveTo(r * 1.05, 0);
    ctx.quadraticCurveTo(r * 0.45, -r * 0.85, -r * 0.4, -r * 0.72);
    ctx.lineTo(-r * 1.15, 0);
    ctx.lineTo(-r * 0.4, r * 0.72);
    ctx.quadraticCurveTo(r * 0.45, r * 0.85, r * 1.05, 0);
    ctx.closePath();

    ctx.fillStyle = flash ? '#ffffff' : PALETTE.ink;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = flash ? '#ffffff' : e.def.rimColor;
    ctx.stroke();

    if (!flash) {
      // Glowing amber core stripe on abdomen
      ctx.fillStyle = e.def.glowColor;
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, 0, r * 0.42, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();

      // Twin fierce glowing eyes
      ctx.fillStyle = '#fff0c2';
      ctx.beginPath();
      ctx.arc(r * 0.55, -3.5, 2, 0, Math.PI * 2);
      ctx.arc(r * 0.55, 3.5, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawChargerBody(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    flash: boolean,
    time: number
  ): void {
    const r = e.radius;
    const isAngry = e.state === 'windup' || e.state === 'charge';
    const legSwing = Math.sin(e.animPhase) * 5;
    const glow = isAngry ? PALETTE.crimson : e.def.glowColor;

    // Thick armored legs
    ctx.strokeStyle = flash ? '#ffffff' : '#08090d';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    for (let side = -1; side <= 1; side += 2) {
      for (let i = -1; i <= 1; i++) {
        const s = i === 0 ? -legSwing : legSwing;
        ctx.beginPath();
        ctx.moveTo(i * 8, side * r * 0.65);
        ctx.lineTo(i * 9 + s * 0.45, side * r * 1.24);
        ctx.stroke();
      }
    }

    // Twin massive curved stag horns
    ctx.strokeStyle = flash ? '#ffffff' : '#100c17';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(r * 0.65, -8);
    ctx.quadraticCurveTo(r * 1.35, -14, r * 1.5, -5);
    ctx.moveTo(r * 0.65, 8);
    ctx.quadraticCurveTo(r * 1.35, 14, r * 1.5, 5);
    ctx.stroke();

    if (!flash) {
      ctx.strokeStyle = glow;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r * 1.05, -11);
      ctx.quadraticCurveTo(r * 1.38, -12, r * 1.5, -5);
      ctx.moveTo(r * 1.05, 11);
      ctx.quadraticCurveTo(r * 1.38, 12, r * 1.5, 5);
      ctx.stroke();
    }

    // Heavy wide beetle carapace
    ctx.beginPath();
    ctx.ellipse(-2, 0, r * 1.04, r * 0.88, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? '#ffffff' : PALETTE.ink;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = flash ? '#ffffff' : isAngry ? '#ff647e' : e.def.rimColor;
    ctx.stroke();

    if (!flash) {
      // Segmented dorsal armor seams + glowing violet/crimson energy fissures
      ctx.strokeStyle = glow;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-r * 0.82, 0);
      ctx.lineTo(r * 0.45, 0);
      ctx.stroke();

      const pulse = 0.72 + Math.sin(time * (isAngry ? 28 : 6)) * 0.28;
      ctx.fillStyle = glow;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, -r * 0.32, r * 0.34, r * 0.14, -0.35, 0, Math.PI * 2);
      ctx.ellipse(-r * 0.3, r * 0.32, r * 0.34, r * 0.14, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Eyes
      ctx.fillStyle = isAngry ? '#ffffff' : '#f2c7ff';
      ctx.beginPath();
      ctx.arc(r * 0.56, -5.5, 2.8, 0, Math.PI * 2);
      ctx.arc(r * 0.56, 5.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawSpitterBody(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    flash: boolean,
    time: number
  ): void {
    const r = e.radius;
    const swell = 1 + e.spitChargeRatio * 0.38 + Math.sin(time * 7 + e.weaveSeed) * 0.05;
    const legSwing = Math.sin(e.animPhase) * 4;

    // Spindly legs
    ctx.strokeStyle = flash ? '#ffffff' : '#080b0a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let side = -1; side <= 1; side += 2) {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 4 + 2, side * r * 0.4);
        ctx.lineTo(i * 6 + legSwing * 0.35, side * r * 1.28);
        ctx.stroke();
      }
    }

    // Swelling bioluminescent toxic acid abdomen sac
    ctx.beginPath();
    ctx.ellipse(-r * 0.45, 0, r * 0.72 * swell, r * 0.64 * swell, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? '#ffffff' : e.spitChargeRatio > 0.1 ? '#7aff9a' : '#2be365';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = flash ? '#ffffff' : PALETTE.ink;
    ctx.stroke();

    if (!flash) {
      // Bright pulsing inner sac core
      ctx.fillStyle = '#d9ffba';
      ctx.globalAlpha = 0.55 + e.spitChargeRatio * 0.45;
      ctx.beginPath();
      ctx.arc(-r * 0.48, 0, r * 0.32 * swell, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Dark ink armored head + snout
    ctx.beginPath();
    ctx.ellipse(r * 0.42, 0, r * 0.58, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? '#ffffff' : PALETTE.ink;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = flash ? '#ffffff' : e.def.rimColor;
    ctx.stroke();

    if (!flash) {
      // Glowing venom eyes & mouth drip when aiming
      ctx.fillStyle = '#c8ff8c';
      ctx.beginPath();
      ctx.arc(r * 0.64, -3.5, 2.2, 0, Math.PI * 2);
      ctx.arc(r * 0.64, 3.5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      if (e.spitChargeRatio > 0.05) {
        ctx.fillStyle = PALETTE.toxic;
        ctx.beginPath();
        ctx.arc(r * 1.06, 0, 2.5 + e.spitChargeRatio * 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const r = player.radius;
    const flash = player.hitFlashTimer > 0;
    const invulnBlink =
      !player.isDashing && player.invulnTimer > 0 && Math.floor(time * 22) % 2 === 0;

    ctx.save();
    ctx.translate(player.x, player.y);

    // Warm lantern light pool under player
    const glowGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 74);
    glowGrad.addColorStop(0, 'rgba(246, 196, 83, 0.22)');
    glowGrad.addColorStop(1, 'rgba(246, 196, 83, 0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();

    // Subtle ground Dash cooldown arc right under player's feet
    if (player.dashCooldownRatio < 1) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 4, r + 9, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.playerCore;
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

    // Contact shadow
    ctx.fillStyle = 'rgba(2, 3, 6, 0.62)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.65, r * 0.95, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Invulnerable Dash halo
    if (player.isDashing || player.invulnTimer > 0.12) {
      ctx.strokeStyle = player.emberWakeStacks > 0 && player.isDashing
        ? 'rgba(255, 130, 56, 0.85)'
        : 'rgba(255, 238, 178, 0.8)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (invulnBlink) {
      ctx.globalAlpha = 0.55;
    }

    // Body rotated smoothly along movement facing
    ctx.save();
    ctx.rotate(player.facingAngle);
    const breathe = Math.sin(player.walkPhase) * 1.4;

    // Flowing tattered cloak tail behind hunter
    ctx.fillStyle = flash ? '#ffffff' : '#151923';
    ctx.strokeStyle = flash ? '#ffffff' : '#4a556c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, -r * 0.72);
    ctx.lineTo(-r * 1.38 - breathe, -r * 0.45);
    ctx.lineTo(-r * 1.08, 0);
    ctx.lineTo(-r * 1.38 + breathe, r * 0.45);
    ctx.lineTo(-4, r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Swept Hollow Hunter twin carapace horns
    ctx.strokeStyle = flash ? '#ffffff' : '#d8dde8';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -r * 0.5);
    ctx.quadraticCurveTo(-r * 0.45, -r * 1.25, -r * 0.98, -r * 0.95);
    ctx.moveTo(2, r * 0.5);
    ctx.quadraticCurveTo(-r * 0.45, r * 1.25, -r * 0.98, r * 0.95);
    ctx.stroke();

    // Main obsidian-ivory Vessel head/shell
    ctx.beginPath();
    ctx.ellipse(2, 0, r * 0.88, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fillStyle = flash ? '#ffffff' : PALETTE.ink;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = flash ? '#ffffff' : '#b7c2d6';
    ctx.stroke();

    if (!flash) {
      // Glowing amber lantern crest + twin radiant eyes
      ctx.fillStyle = PALETTE.playerCore;
      ctx.beginPath();
      ctx.arc(-4, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.playerGlow;
      ctx.beginPath();
      ctx.ellipse(r * 0.42, -4.6, 3.6, 2.3, 0.2, 0, Math.PI * 2);
      ctx.ellipse(r * 0.42, 4.6, 3.6, 2.3, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Floating Auto-Aim Chitin Needle Stinger (rotates independently toward target!)
    ctx.save();
    ctx.rotate(player.aimAngle);
    const recoilOffset = player.muzzleRecoil * 5.5;
    const tipX = r + 15 - recoilOffset;
    const baseX = r + 1 - recoilOffset;

    ctx.fillStyle = PALETTE.playerGlow;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(tipX, 0);
    ctx.lineTo(baseX, -4.6);
    ctx.lineTo(baseX + 3, 0);
    ctx.lineTo(baseX, 4.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private drawOrbitalWisps(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    const count = player.orbitalCount;
    const orbitR = ORBITAL_WISP_CONFIG.orbitRadius;
    const orbR = ORBITAL_WISP_CONFIG.orbRadius;

    ctx.save();
    // Faint orbital path thread
    ctx.strokeStyle = 'rgba(246, 196, 83, 0.12)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, orbitR, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < count; i++) {
      const a = player.orbitalAngle + (i * Math.PI * 2) / count;
      const ox = player.x + Math.cos(a) * orbitR;
      const oy = player.y + Math.sin(a) * orbitR;

      // Trailing crescent arc
      ctx.strokeStyle = 'rgba(246, 185, 59, 0.42)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, orbitR, a - 0.46, a);
      ctx.stroke();

      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(a + Math.PI * 0.5 + time * 4);

      // Glow aura
      ctx.fillStyle = 'rgba(246, 185, 59, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, orbR * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // Blade diamond
      ctx.fillStyle = ORBITAL_WISP_CONFIG.colorCore;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -orbR * 1.15);
      ctx.lineTo(orbR * 0.72, 0);
      ctx.lineTo(0, orbR * 1.15);
      ctx.lineTo(-orbR * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawProjectiles(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    projectiles: Projectile[],
    time: number
  ): void {
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p.alive || !camera.isPointVisible(p.x, p.y, 30)) continue;

      ctx.save();
      if (p.owner === 'player') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        // Luminous tail streak
        const tailLen = p.pierceRemaining > 0 ? 24 : 18;
        const grad = ctx.createLinearGradient(-tailLen, 0, p.radius, 0);
        grad.addColorStop(0, 'rgba(246, 196, 83, 0)');
        grad.addColorStop(1, p.colorGlow);
        ctx.strokeStyle = grad;
        ctx.lineWidth = p.radius * 1.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-tailLen, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();

        // Sharp chitin needle head
        ctx.fillStyle = p.colorCore;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.radius * 1.85, 0);
        ctx.lineTo(-p.radius * 0.9, -p.radius * 0.72);
        ctx.lineTo(-p.radius * 0.5, 0);
        ctx.lineTo(-p.radius * 0.9, p.radius * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Enemy Toxic Acid Glob — super high contrast neon green + dark ink outline
        const wobble = 1 + Math.sin(time * 24 + p.x * 0.1) * 0.1;
        ctx.translate(p.x, p.y);

        // Outer toxic aura
        ctx.fillStyle = 'rgba(77, 255, 124, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 2.0, 0, Math.PI * 2);
        ctx.fill();

        // Core glob
        ctx.fillStyle = PALETTE.toxic;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * wobble, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Bright acid highlight
        ctx.fillStyle = '#e7ffcf';
        ctx.beginPath();
        ctx.arc(-p.radius * 0.25, -p.radius * 0.25, p.radius * 0.35, 0, Math.PI * 2);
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
      ctx.globalAlpha = alpha * 0.8;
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
        ctx.fillRect(-p.size * 1.4, -p.size * 0.36, p.size * 2.8, p.size * 0.72);
      } else if (p.shape === 'shard') {
        ctx.beginPath();
        ctx.moveTo(p.size, 0);
        ctx.lineTo(-p.size * 0.7, -p.size * 0.65);
        ctx.lineTo(-p.size * 0.4, p.size * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1;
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
        ((sp.x + sp.vx * time) % ARENA_CONFIG.width + ARENA_CONFIG.width) % ARENA_CONFIG.width;
      const sy =
        ((sp.y + sp.vy * time) % ARENA_CONFIG.height + ARENA_CONFIG.height) % ARENA_CONFIG.height;
      if (!camera.isPointVisible(sx, sy, 20)) continue;

      const twinkle = 0.45 + Math.sin(time * 2.2 + sp.phase) * 0.4;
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
      const pop = ratio > 0.82 ? 1 + (1 - ratio) * 2.2 : 1;
      const fontSize = Math.round(15 * ft.scale * pop);

      ctx.globalAlpha = clamp(ratio * 1.8, 0, 1);
      ctx.font = `700 ${fontSize}px "Chakra Petch", system-ui, sans-serif`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(7, 8, 12, 0.92)';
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
    const grad = ctx.createRadialGradient(cx, cy, outerR * 0.52, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(4, 5, 8, 0.52)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (damageAlpha > 0.01) {
      const dmgGrad = ctx.createRadialGradient(cx, cy, outerR * 0.42, cx, cy, outerR);
      dmgGrad.addColorStop(0, 'rgba(255, 36, 68, 0)');
      dmgGrad.addColorStop(1, `rgba(255, 36, 68, ${damageAlpha * 0.52})`);
      ctx.fillStyle = dmgGrad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private drawTouchJoystick(ctx: CanvasRenderingContext2D, joy: TouchJoystickState): void {
    ctx.save();

    // Base ring
    ctx.strokeStyle = 'rgba(246, 196, 83, 0.36)';
    ctx.fillStyle = 'rgba(12, 15, 22, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.maxRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Direction guide line
    ctx.strokeStyle = 'rgba(246, 196, 83, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(joy.originX, joy.originY);
    ctx.lineTo(joy.currentX, joy.currentY);
    ctx.stroke();

    // Thumb nub
    ctx.fillStyle = 'rgba(246, 196, 83, 0.85)';
    ctx.strokeStyle = '#07080c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(joy.currentX, joy.currentY, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
