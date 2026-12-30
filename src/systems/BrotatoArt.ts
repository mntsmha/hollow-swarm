import { PendingBurrow, WeaponInstance, clamp } from '../core/types';
import { PALETTE, TIER_COLORS } from '../data/config';
import { WEAPONS } from '../data/weapons';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import { spriteAtlas } from './SpriteLoader';

const OUTLINE = PALETTE.outline;

/**
 * Helper that draws a vector character into an offscreen buffer and fills its entire alpha
 * silhouette with 100% solid #FFFFFF when `flash === true` (zero internal seams or gray wash).
 */
export function drawWithSolidWhiteFlash(
  ctx: CanvasRenderingContext2D,
  tintCanvas: HTMLCanvasElement,
  tintCtx: CanvasRenderingContext2D,
  flash: boolean,
  drawLocal: (targetCtx: CanvasRenderingContext2D) => void
): void {
  if (!flash) {
    drawLocal(ctx);
    return;
  }

  const size = tintCanvas.width;
  const half = size * 0.5;
  tintCtx.setTransform(1, 0, 0, 1, 0, 0);
  tintCtx.globalCompositeOperation = 'source-over';
  tintCtx.clearRect(0, 0, size, size);
  tintCtx.save();
  tintCtx.translate(half, half);
  drawLocal(tintCtx);
  tintCtx.restore();

  // Turn entire drawn shape into 100% solid pure #FFFFFF silhouette
  tintCtx.globalCompositeOperation = 'source-in';
  tintCtx.fillStyle = '#ffffff';
  tintCtx.fillRect(0, 0, size, size);
  tintCtx.globalCompositeOperation = 'source-over';

  ctx.drawImage(tintCanvas, -half, -half);
}

/**
 * Draws our original player character: "Grumpy Cave Shroom" (فُطر الأعماق الغاضب).
 * - Wide crimson-purple mushroom cap with simple bone-ivory spots.
 * - Short chubby pale stalk with two fierce, angry sharp eyes & thick furrowed brows.
 * - Two stubby little feet that wobble lightly while walking.
 * - Bold 3.6px–4px crisp black outline everywhere.
 */
export function drawGrumpyShroomLocal(
  ctx: CanvasRenderingContext2D,
  player: Player,
  time: number
): void {
  const stride = player.strideAmount;
  const walkSin = Math.sin(player.walkPhase);
  const walkCos = Math.cos(player.walkPhase);
  const wobbleTilt = walkSin * 0.14 * stride;
  const hopY = -Math.abs(walkSin) * 4.2 * stride;
  const breath = Math.sin(time * 3.4) * 0.032;

  let sx = 1 + breath - stride * 0.03;
  let sy = 1 - breath + Math.abs(walkSin) * 0.06 * stride;
  if (player.isDashing) {
    sx = 1.2;
    sy = 0.84;
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Two stubby cute cartoon feet alternating under the stalk
  const leftFootX = -8.5 + (player.isMoving ? walkSin * 4.5 * stride : 0);
  const leftFootY = 17 - (player.isMoving ? Math.max(0, walkCos) * 3.8 * stride : 0);
  const rightFootX = 8.5 - (player.isMoving ? walkSin * 4.5 * stride : 0);
  const rightFootY = 17 - (player.isMoving ? Math.max(0, -walkCos) * 3.8 * stride : 0);

  const drawFoot = (fx: number, fy: number) => {
    ctx.fillStyle = PALETTE.shroomFoot;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 6.8, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  drawFoot(leftFootX, leftFootY);
  drawFoot(rightFootX, rightFootY);

  // Apply lively Brotato wobble & squash-stretch to stalk + cap
  ctx.translate(0, hopY);
  ctx.rotate(wobbleTilt);
  ctx.scale(sx * player.facingSign, sy);

  // 2. Short chubby pale stalk body (ample room for fierce grumpy eyes!)
  ctx.fillStyle = PALETTE.shroomStalk;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.quadraticCurveTo(-16, 16, -9.5, 17);
  ctx.lineTo(9.5, 17);
  ctx.quadraticCurveTo(16, 16, 14, -4);
  ctx.closePath();
  ctx.fill();

  // Subtle flat cel shade at bottom of stalk
  ctx.save();
  ctx.clip();
  ctx.fillStyle = PALETTE.shroomStalkShade;
  ctx.fillRect(-18, 11.5, 36, 8);
  ctx.restore();

  // Crisp stalk black outline
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.quadraticCurveTo(-16, 16, -9.5, 17);
  ctx.lineTo(9.5, 17);
  ctx.quadraticCurveTo(16, 16, 14, -4);
  ctx.closePath();
  ctx.stroke();

  // 3. Fierce Grumpy Eyes (track look direction slightly, completely unobstructed below cap!)
  const localLookX = Math.cos(player.lookAngle) * player.facingSign;
  const localLookY = Math.sin(player.lookAngle);
  const eyeShiftX = clamp(localLookX * 2.2, -1.6, 2.4);
  const eyeShiftY = clamp(localLookY * 1.1, -1.0, 1.2);
  const hurtWince = player.invulnTimer > 0.45 && !player.isDashing;

  if (hurtWince) {
    // Tight grumpy "> <" wince on damage
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-8.5, 2.5);
    ctx.lineTo(-4.0, 6.0);
    ctx.lineTo(-8.5, 9.5);
    ctx.moveTo(9.5, 2.5);
    ctx.lineTo(5.0, 6.0);
    ctx.lineTo(9.5, 9.5);
    ctx.stroke();
  } else {
    // Crisp white eyes with dark pupils
    const leftEyeX = -5.0 + eyeShiftX * 0.55;
    const rightEyeX = 6.8 + eyeShiftX * 0.55;
    const eyeY = 6.2 + eyeShiftY * 0.5;

    ctx.fillStyle = PALETTE.white;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(leftEyeX, eyeY, 4.0, 4.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(rightEyeX, eyeY, 4.0, 4.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sharp dark pupils
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(leftEyeX + eyeShiftX * 0.55, eyeY + eyeShiftY * 0.45, 2.2, 0, Math.PI * 2);
    ctx.arc(rightEyeX + eyeShiftX * 0.55, eyeY + eyeShiftY * 0.45, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Tiny white glint dots
    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.arc(leftEyeX - 0.8, eyeY - 1.2, 0.9, 0, Math.PI * 2);
    ctx.arc(rightEyeX - 0.8, eyeY - 1.2, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Thick sharp angry V-eyebrows slanted fiercely inward!
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 5.0, eyeY - 5.0);
    ctx.lineTo(leftEyeX + 3.8, eyeY - 1.6);
    ctx.moveTo(rightEyeX + 5.0, eyeY - 5.0);
    ctx.lineTo(rightEyeX - 3.8, eyeY - 1.6);
    ctx.stroke();
  }

  // Tiny grumpy frown mouth
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-2.4 + eyeShiftX * 0.35, 13.0);
  ctx.quadraticCurveTo(1.0 + eyeShiftX * 0.35, 11.4, 4.2 + eyeShiftX * 0.35, 13.2);
  ctx.stroke();

  // 4. Wide Plump Crimson-Purple Mushroom Cap with Bone Spots
  const capBounceY = Math.sin(player.walkPhase - 0.7) * 1.1 * stride;
  ctx.translate(0, -3.5 + capBounceY);

  // Dark underside gill lip peeking under cap rim
  ctx.fillStyle = PALETTE.shroomCapShade;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(0, -1.0, 24.5, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Main wide plump mushroom dome
  const traceCap = () => {
    ctx.beginPath();
    ctx.moveTo(-26, -2.0);
    ctx.bezierCurveTo(-27, -23.5, -12, -30.5, 0, -30.5);
    ctx.bezierCurveTo(12, -30.5, 27, -23.5, 26, -2.0);
    ctx.quadraticCurveTo(25.5, 2.5, 0, 2.5);
    ctx.quadraticCurveTo(-25.5, 2.5, -26, -2.0);
    ctx.closePath();
  };

  traceCap();
  ctx.fillStyle = PALETTE.shroomCap;
  ctx.fill();

  // Flat cartoon cel highlight & underside shadow clipped cleanly inside cap
  ctx.save();
  traceCap();
  ctx.clip();
  ctx.fillStyle = PALETTE.shroomCapHi;
  ctx.beginPath();
  ctx.ellipse(-6.5, -22, 16, 9.5, -0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.shroomCapShade;
  ctx.beginPath();
  ctx.ellipse(0, 4.0, 28, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Simple bone-ivory spots on cap
  const spots = [
    { x: -13.5, y: -11.5, rx: 4.5, ry: 3.5, rot: -0.25 },
    { x: 1.5, y: -21.0, rx: 4.8, ry: 3.4, rot: 0.08 },
    { x: 14.5, y: -11.0, rx: 4.2, ry: 3.2, rot: 0.3 },
    { x: -2.0, y: -9.0, rx: 3.0, ry: 2.4, rot: -0.1 },
  ];
  ctx.fillStyle = PALETTE.shroomSpot;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.2;
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, s.rx, s.ry, s.rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Thick 4px crisp black outline around the entire cap
  traceCap();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 4.2;
  ctx.stroke();

  ctx.restore();
}

interface BugLegSpec {
  hipX: number;
  hipY: number;
  footX: number;
  footY: number;
  kneeBiasX: number;
  kneeLift: number;
  phaseOffset: number;
  strideX: number;
  liftY: number;
  far: boolean;
}

const SWARMER_LEGS: readonly BugLegSpec[] = [
  // Far-side tripod legs (darker shade, drawn behind near legs)
  { hipX: -11, hipY: 7.5, footX: -15.5, footY: 16.5, kneeBiasX: -2.2, kneeLift: 2.2, phaseOffset: Math.PI, strideX: 6.5, liftY: 4.8, far: true },
  { hipX: -2, hipY: 8.5, footX: -2.5, footY: 17.0, kneeBiasX: 0.4, kneeLift: 2.4, phaseOffset: 0, strideX: 6.5, liftY: 4.8, far: true },
  { hipX: 7, hipY: 7.5, footX: 11.5, footY: 16.5, kneeBiasX: 2.4, kneeLift: 2.2, phaseOffset: Math.PI, strideX: 6.5, liftY: 4.8, far: true },
  // Near-side tripod legs (warm rust-orange, cleanly alternating)
  { hipX: -12, hipY: 8.5, footX: -17.5, footY: 18.0, kneeBiasX: -2.6, kneeLift: 2.4, phaseOffset: 0, strideX: 7.2, liftY: 5.4, far: false },
  { hipX: -2, hipY: 9.0, footX: -1.5, footY: 18.5, kneeBiasX: 0.6, kneeLift: 2.5, phaseOffset: Math.PI, strideX: 7.2, liftY: 5.4, far: false },
  { hipX: 8, hipY: 8.0, footX: 13.5, footY: 18.0, kneeBiasX: 2.8, kneeLift: 2.4, phaseOffset: 0, strideX: 7.2, liftY: 5.4, far: false },
];

const CHARGER_LEGS: readonly BugLegSpec[] = [
  // Far-side heavy rhino-beetle legs
  { hipX: -20, hipY: 12, footX: -25.5, footY: 25.0, kneeBiasX: -3.2, kneeLift: 2.8, phaseOffset: Math.PI, strideX: 9.0, liftY: 6.2, far: true },
  { hipX: 10, hipY: 12, footX: 15.5, footY: 25.0, kneeBiasX: 3.2, kneeLift: 2.8, phaseOffset: 0, strideX: 9.0, liftY: 6.2, far: true },
  // Near-side heavy rhino-beetle legs
  { hipX: -13, hipY: 13.5, footX: -17.0, footY: 27.0, kneeBiasX: -2.8, kneeLift: 3.0, phaseOffset: 0, strideX: 10.0, liftY: 6.8, far: false },
  { hipX: 15, hipY: 13.0, footX: 22.0, footY: 27.0, kneeBiasX: 3.6, kneeLift: 3.0, phaseOffset: Math.PI, strideX: 10.0, liftY: 6.8, far: false },
];

const SPITTER_LEGS: readonly BugLegSpec[] = [
  // Far-side agile slate-chitin legs
  { hipX: -17, hipY: 8.5, footX: -21.5, footY: 19.0, kneeBiasX: -2.8, kneeLift: 2.6, phaseOffset: Math.PI, strideX: 6.5, liftY: 4.8, far: true },
  { hipX: -5, hipY: 9.5, footX: -6.0, footY: 19.5, kneeBiasX: -0.5, kneeLift: 2.6, phaseOffset: 0, strideX: 6.5, liftY: 4.8, far: true },
  { hipX: 9, hipY: 9.0, footX: 14.5, footY: 19.0, kneeBiasX: 2.8, kneeLift: 2.6, phaseOffset: Math.PI, strideX: 6.5, liftY: 4.8, far: true },
  // Near-side agile slate-chitin legs
  { hipX: -13, hipY: 9.5, footX: -17.5, footY: 21.0, kneeBiasX: -2.8, kneeLift: 2.8, phaseOffset: 0, strideX: 7.2, liftY: 5.4, far: false },
  { hipX: -1, hipY: 10.0, footX: -1.5, footY: 21.5, kneeBiasX: 0.4, kneeLift: 2.8, phaseOffset: Math.PI, strideX: 7.2, liftY: 5.4, far: false },
  { hipX: 12, hipY: 9.5, footX: 18.5, footY: 21.0, kneeBiasX: 3.2, kneeLift: 2.8, phaseOffset: 0, strideX: 7.2, liftY: 5.4, far: false },
];

/**
 * Draws articulated cartoon insect legs with an exact 3px solid black ink outline (#0b0a0c)
 * synced smoothly at 60 FPS to enemy locomotion speed.
 */
function drawAnimatedInsectLegs(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number,
  bodyHopY: number,
  shiftX: number
): void {
  const legs =
    e.archetype === 'charger'
      ? CHARGER_LEGS
      : e.archetype === 'spitter'
        ? SPITTER_LEGS
        : SWARMER_LEGS;

  const farColor =
    e.archetype === 'charger'
      ? '#5c1120'
      : e.archetype === 'spitter'
        ? '#26343e'
        : '#59230b';
  const nearColor =
    e.archetype === 'charger'
      ? '#a8223a'
      : e.archetype === 'spitter'
        ? '#4a6273'
        : '#bf4d19';

  const innerWidth = e.archetype === 'charger' ? 4.8 : e.archetype === 'spitter' ? 3.5 : 3.2;
  // Exact 3px solid black border around each side of the leg: innerWidth + 2 * 3px
  const outlineWidth = innerWidth + 6;
  const strideAmp = clamp(e.moveSpeedRatio, 0, e.state === 'charge' ? 1.45 : 1.25);
  const phaseRate = e.archetype === 'charger' ? 1.25 : e.archetype === 'spitter' ? 1.35 : 1.45;
  const braceSpread = e.archetype === 'spitter' ? e.spitChargeRatio * 3.2 : 0;

  ctx.save();
  ctx.scale(e.facingSign, 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    let swingX = 0;
    let liftY = 0;

    if (e.archetype === 'charger' && e.state === 'windup' && i === legs.length - 1) {
      // Front-near leg angrily scrapes/paws the cavern floor before charging!
      const paw = Math.sin(time * 22);
      swingX = paw * 6.5;
      liftY = Math.max(0, -Math.cos(time * 22)) * 4.5;
    } else {
      const cycle = e.animPhase * phaseRate + leg.phaseOffset;
      swingX = Math.sin(cycle) * leg.strideX * strideAmp;
      liftY = Math.max(0, Math.cos(cycle)) * leg.liftY * strideAmp;
    }

    const hipX = leg.hipX + shiftX;
    const hipY = leg.hipY + bodyHopY * 0.72;
    const braceDir = leg.footX >= 0 ? 1 : -1;
    const footX = leg.footX + shiftX * 0.35 + swingX + braceDir * braceSpread;
    const footY = leg.footY - liftY;
    const kneeX = (hipX + footX) * 0.5 + leg.kneeBiasX;
    const kneeY = (hipY + footY) * 0.5 - leg.kneeLift - liftY * 0.3;

    // 1. Thick 3px solid black ink outline pass
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = outlineWidth;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.quadraticCurveTo(kneeX, kneeY, footX, footY);
    ctx.stroke();

    // 2. Crisp flat matte insect chitin fill pass
    ctx.strokeStyle = leg.far ? farColor : nearColor;
    ctx.lineWidth = innerWidth;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.quadraticCurveTo(kneeX, kneeY, footX, footY);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws the 3 cartoon insect enemies:
 * - Animated procedural legs with thick 3px black outline striding underneath at 60 FPS
 * - Clean legless 2D PNG carapace/eyes sprite bouncing naturally on top
 * - Guaranteed horizontal facing toward target (zero moonwalk!)
 */
export function drawCartoonEnemyLocal(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number
): void {
  const hitSquash = e.squashTimer > 0 ? (e.squashTimer / 0.11) * 0.18 : 0;
  const popScale = e.spawnPopTimer > 0 ? 1 - (e.spawnPopTimer / 0.16) * 0.45 : 1;
  const strideAmp = clamp(e.moveSpeedRatio, 0, e.state === 'charge' ? 1.4 : 1.2);
  const phaseRate = e.archetype === 'charger' ? 1.25 : e.archetype === 'spitter' ? 1.35 : 1.45;
  const wobble = Math.sin(e.animPhase * phaseRate) * 0.065 * strideAmp;
  const hopAmp = e.archetype === 'charger' ? 2.4 : 2.9;
  const bobY = -Math.abs(Math.sin(e.animPhase * phaseRate)) * hopAmp * strideAmp;

  let sx = (1 + hitSquash) * popScale;
  let sy = (1 - hitSquash * 0.8) * popScale;
  let shiftX = 0;

  if (e.archetype === 'charger') {
    if (e.state === 'windup') {
      const p = e.telegraphProgress;
      sx *= 1 - 0.16 * p;
      sy *= 1 + 0.18 * p;
      shiftX = -e.chargeBackstep * 5;
    } else if (e.state === 'charge') {
      sx *= 1.15;
      sy *= 0.88;
    }
  } else if (e.archetype === 'spitter') {
    if (e.spitChargeRatio > 0.05) {
      const pulse = 1 + e.spitSacInflate * 0.14;
      sx *= pulse;
      sy *= pulse;
    }
    if (e.spitRecoilTimer > 0) {
      const rec = Math.sin((e.spitRecoilTimer / 0.2) * Math.PI);
      sx *= 1 - rec * 0.14;
      sy *= 1 + rec * 0.15;
      shiftX = -rec * 4;
    }
  }

  // 1. Articulated cartoon insect legs rendered underneath the carapace (scaled with popScale)
  ctx.save();
  ctx.scale(popScale, popScale);
  drawAnimatedInsectLegs(ctx, e, time, bobY, shiftX);
  ctx.restore();

  // 2. Legless insect carapace, shell & eyes sprite hopping cleanly atop the legs
  ctx.save();
  ctx.translate(shiftX * e.facingSign, bobY);
  ctx.rotate(wobble * e.facingSign);
  ctx.scale(sx * e.facingSign, sy);

  const sprite = spriteAtlas.getEnemy(e.archetype);
  if (sprite) {
    let drawSize = 52;
    let ox = 0;
    let oy = -4;
    if (e.archetype === 'charger') {
      drawSize = 84;
      ox = 3;
      oy = -7;
    } else if (e.archetype === 'spitter') {
      drawSize = 64;
      ox = 0;
      oy = -5;
    }

    ctx.drawImage(sprite, -drawSize * 0.5 + ox, -drawSize * 0.5 + oy, drawSize, drawSize);

    // Animated gameplay telegraph overlays synced to sprite anatomy
    if (e.archetype === 'charger' && e.state === 'windup') {
      const ragePulse = 0.5 + 0.5 * Math.sin(time * 36);
      ctx.fillStyle = ragePulse > 0.5 ? '#fff2a6' : '#e84338';
      ctx.globalAlpha = 0.6 + e.telegraphProgress * 0.35;
      ctx.beginPath();
      ctx.arc(13, -8, 3.4 + e.telegraphProgress * 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (e.archetype === 'spitter' && e.spitChargeRatio > 0.08) {
      const glowR = 2.6 + e.spitChargeRatio * 5.2;
      ctx.fillStyle = PALETTE.venomBright;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(22, 1.5, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    // Ultra-brief fallback while PNG sprite decodes on first frame
    ctx.fillStyle = e.def.bodyColor;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

const RANGED_MUZZLE_LOCAL: Record<'spine_shooter' | 'venom_wand' | 'ember_launcher', { lx: number; ly: number }> = {
  spine_shooter: { lx: 28.5, ly: 0.9 },
  venom_wand: { lx: 30.5, ly: 0.2 },
  ember_launcher: { lx: 28.0, ly: 1.5 },
};

/**
 * Computes the exact world-space muzzle/barrel tip of a ranged weapon,
 * matching drawCartoonWeapon's orbit bob, aim rotation, and horizontal flip identically.
 */
export function getRangedWeaponMuzzle(
  w: WeaponInstance,
  time: number,
  angle: number = w.aimAngle
): { x: number; y: number } {
  const bob = Math.sin(time * 4.2 + w.uid * 1.7) * 2.2;
  const spec =
    w.weaponId === 'ember_launcher'
      ? RANGED_MUZZLE_LOCAL.ember_launcher
      : w.weaponId === 'venom_wand'
        ? RANGED_MUZZLE_LOCAL.venom_wand
        : RANGED_MUZZLE_LOCAL.spine_shooter;
  const flipY = Math.cos(angle) < 0 ? -1 : 1;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const ly = spec.ly * flipY;
  return {
    x: w.slotX + cos * spec.lx - sin * ly,
    y: w.slotY + bob + sin * spec.lx + cos * ly,
  };
}

/**
 * Draws an individual weapon in its orbiting slot around the Grumpy Cave Shroom
 * using real high-craft 2D PNG sprites, handling thrust lunges, wide arc sweeps,
 * fast close slashes, and ranged recoil + barrel muzzle flashes cleanly!
 */
export function drawCartoonWeapon(
  ctx: CanvasRenderingContext2D,
  w: WeaponInstance,
  player: Player,
  time: number
): void {
  const def = WEAPONS[w.weaponId];
  const tierColor = TIER_COLORS[clamp(w.tier - 1, 0, 3)];
  const bob = Math.sin(time * 4.2 + w.uid * 1.7) * 2.2;

  let drawX = w.slotX;
  let drawY = w.slotY + bob;
  let drawAngle = w.aimAngle;
  let flipY = Math.cos(drawAngle) < 0 ? -1 : 1;

  if (def.kind === 'melee' && w.animPhase !== 'idle') {
    const p = w.animDuration > 0.0001 ? clamp(w.animElapsed / w.animDuration, 0, 1) : 1;

    if (def.meleeStyle === 'thrust') {
      // Straight forward spear thrust from slot/player to max melee range, then retract
      let ext = 0;
      if (w.animPhase === 'windup') {
        ext = -10 * p;
      } else if (w.animPhase === 'active') {
        const easeOut = 1 - Math.pow(1 - p, 2.5);
        ext = (w.attackReach - 34) * easeOut;
      } else {
        const easeInOut = 1 - p * p * (3 - 2 * p);
        ext = (w.attackReach - 34) * easeInOut;
      }
      drawAngle = w.attackAngle;
      flipY = Math.cos(drawAngle) < 0 ? -1 : 1;
      const startX = player.x + (w.slotX - player.x) * 0.45;
      const startY = player.y + (w.slotY - player.y) * 0.45;
      drawX = startX + Math.cos(drawAngle) * ext;
      drawY = startY + Math.sin(drawAngle) * ext;
    } else {
      // Sweep (Bone Scythe) or Fast Slash (Fast Claw): pivots cleanly through melee arc around player
      const halfArc = (def.meleeArcSpan ?? Math.PI * 0.85) * 0.5;
      const startA = w.attackAngle - w.sweepDir * halfArc;
      const endA = w.attackAngle + w.sweepDir * halfArc;
      const swingR = Math.max(42, w.attackReach * 0.56);

      if (w.animPhase === 'windup') {
        const a = startA - w.sweepDir * 0.2 * p;
        drawAngle = a;
        drawX = player.x + Math.cos(a) * (swingR * 0.85);
        drawY = player.y + Math.sin(a) * (swingR * 0.85);
      } else if (w.animPhase === 'active') {
        const ease = 1 - Math.pow(1 - p, 2.4);
        const a = startA + (endA - startA) * ease;
        drawAngle = a + w.sweepDir * 0.28;
        drawX = player.x + Math.cos(a) * swingR;
        drawY = player.y + Math.sin(a) * swingR;
      } else {
        const ret = p * p * (3 - 2 * p);
        const endX = player.x + Math.cos(endA) * (swingR * 0.9);
        const endY = player.y + Math.sin(endA) * (swingR * 0.9);
        drawX = endX + (w.slotX - endX) * ret;
        drawY = endY + (w.slotY - endY) * ret;
        drawAngle = endA + (w.aimAngle - endA) * ret;
      }
      flipY = w.sweepDir < 0 ? -1 : 1;
    }
  } else if (def.kind === 'ranged' && w.recoil > 0.01) {
    // Crisp backward recoil kick when firing ranged weapons
    const kick = w.recoil * 12;
    drawX -= Math.cos(drawAngle) * kick;
    drawY -= Math.sin(drawAngle) * kick;
  }

  ctx.save();
  ctx.translate(drawX, drawY);
  ctx.rotate(drawAngle);
  ctx.scale(1, flipY);

  // Subtle flat rarity indicator dot for upgraded weapons (Tier 2+)
  if (w.tier >= 2) {
    ctx.fillStyle = tierColor;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-8, 12, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  const sprite = spriteAtlas.getWeapon(w.weaponId);
  if (sprite) {
    let size = 56;
    let ox = 4;
    let oy = 0;

    if (w.weaponId === 'mushroom_spear') {
      size = 64;
      ox = 6;
      oy = 0;
    } else if (w.weaponId === 'bone_scythe') {
      size = 64;
      ox = 4;
      oy = 5;
    } else if (w.weaponId === 'fast_claw') {
      size = 48;
      ox = 5;
      oy = 0;
    } else if (w.weaponId === 'ember_launcher') {
      size = 54;
      ox = 3;
      oy = 2;
    } else if (w.weaponId === 'spine_shooter') {
      size = 54;
      ox = 3;
      oy = 1;
    } else if (w.weaponId === 'venom_wand') {
      size = 60;
      ox = 4;
      oy = 0;
    }

    ctx.drawImage(sprite, -size * 0.5 + ox, -size * 0.5 + oy, size, size);

    // Crisp cartoon muzzle flash right at the barrel tip on shot recoil
    if (def.kind === 'ranged' && w.recoil > 0.52) {
      const flashScale = (w.recoil - 0.52) / 0.48;
      if (w.weaponId === 'ember_launcher') {
        const m = RANGED_MUZZLE_LOCAL.ember_launcher;
        ctx.fillStyle = PALETTE.emberBright;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(m.lx + 2, m.ly, 4.5 + 4.5 * flashScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (w.weaponId === 'venom_wand') {
        const m = RANGED_MUZZLE_LOCAL.venom_wand;
        ctx.fillStyle = PALETTE.venomBright;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(m.lx, m.ly, 3.8 + 3.6 * flashScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (w.weaponId === 'spine_shooter') {
        const m = RANGED_MUZZLE_LOCAL.spine_shooter;
        const r = 3.2 + 3.4 * flashScale;
        ctx.fillStyle = PALETTE.warmBone;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(m.lx + r * 1.45, m.ly);
        ctx.lineTo(m.lx - r * 0.2, m.ly - r * 0.85);
        ctx.lineTo(m.lx + r * 0.2, m.ly);
        ctx.lineTo(m.lx - r * 0.2, m.ly + r * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

/**
 * Draws crisp Brotato cartoon projectiles (Ember fireball, Bone spine, Venom orb, Enemy acid blob).
 */
export function drawCartoonProjectile(
  ctx: CanvasRenderingContext2D,
  p: Projectile,
  time: number
): void {
  const pos = p.getRenderPos();
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.rotate(p.angle);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (p.style === 'ember') {
    // Bold flaming cartoon fireball with thick black outline!
    const flicker = 1 + Math.sin(time * 32 + p.x * 0.1) * 0.1;
    ctx.fillStyle = PALETTE.ember;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(p.radius * 1.15, 0);
    ctx.quadraticCurveTo(p.radius * 0.4, -p.radius * 1.1, -p.radius * 1.55 * flicker, -p.radius * 0.45);
    ctx.lineTo(-p.radius * 1.0, 0);
    ctx.lineTo(-p.radius * 1.55 * flicker, p.radius * 0.45);
    ctx.quadraticCurveTo(p.radius * 0.4, p.radius * 1.1, p.radius * 1.15, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright yellow core
    ctx.fillStyle = PALETTE.emberBright;
    ctx.beginPath();
    ctx.arc(1.5, 0, p.radius * 0.56, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.style === 'spine') {
    // Sharp crisp bone spine dart with black outline
    ctx.fillStyle = PALETTE.white;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-7, -4.5);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-7, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.style === 'venom') {
    // Glowing green poison orb with thick black outline
    const wob = 1 + Math.sin(time * 24 + p.y * 0.1) * 0.08;
    ctx.scale(wob, 1 / wob);
    ctx.fillStyle = PALETTE.venom;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.venomBright;
    ctx.beginPath();
    ctx.arc(-2.2, -2.2, p.radius * 0.38, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Enemy acid spit blob (distinct bright toxic lime-yellow droplet with thick black outline)
    const wob = 1 + Math.sin(time * 20 + p.x * 0.1) * 0.1;
    ctx.scale(wob, 1 / wob);
    ctx.fillStyle = '#9eff47';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.radius * 1.25, p.radius * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e5ffba';
    ctx.beginPath();
    ctx.arc(-2, -2, p.radius * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Unmistakable Brotato-style pulsing bright Red X with thick black outline (0.8s spawn telegraph).
 */
export function drawSpawnRedX(
  ctx: CanvasRenderingContext2D,
  b: PendingBurrow,
  time: number
): void {
  const prog = clamp(b.elapsed / b.duration, 0, 1);
  const pulse = 0.88 + Math.sin(time * 18 + b.seed) * 0.14;
  const grow = (0.72 + prog * 0.42) * pulse;
  const arm = (b.archetype === 'charger' ? 19 : b.archetype === 'spitter' ? 15 : 13.5) * grow;

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawXPath = () => {
    ctx.beginPath();
    ctx.moveTo(-arm, -arm);
    ctx.lineTo(arm, arm);
    ctx.moveTo(arm, -arm);
    ctx.lineTo(-arm, arm);
  };

  // Thick solid black outline behind the red X
  drawXPath();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = b.archetype === 'charger' ? 14 : 11.5;
  ctx.stroke();

  // Crisp bright red X fill
  drawXPath();
  ctx.strokeStyle = prog > 0.78 && Math.floor(time * 24) % 2 === 0 ? '#ff7070' : PALETTE.spawnRed;
  ctx.lineWidth = b.archetype === 'charger' ? 7.2 : 5.6;
  ctx.stroke();

  ctx.restore();
}
