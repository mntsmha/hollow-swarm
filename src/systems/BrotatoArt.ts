import { PendingBurrow, WeaponInstance, clamp, wrapAngleDiff } from '../core/types';
import { PALETTE, TIER_COLORS } from '../data/config';
import { WEAPONS } from '../data/weapons';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import { spriteAtlas } from './SpriteLoader';

const OUTLINE = PALETTE.outline;

export interface ShroomRenderOptions {
  isFlash?: boolean;
  isClone?: boolean;
  isStealthed?: boolean;
}

/**
 * Draws our original player character: "Grumpy Cave Shroom" (فُطر الأعماق الغاضب).
 * - Player 1 (host): LOCKED original crimson cap & bone spots — completely untouched!
 * - Player 2 (guest): Turquoise/azure cap with golden spots + amber adventurer headband/bandana
 *   with fluttering tails & scarf collar for instant Co-op readability!
 * - Clone mode: Spectral translucent cyan-teal glowing silhouette.
 * - Zero offscreen canvas compositing on Hit Flash (`isFlash` draws solid #FFFFFF directly!).
 */
export function drawGrumpyShroomLocal(
  ctx: CanvasRenderingContext2D,
  player: Player,
  time: number,
  options: ShroomRenderOptions = {}
): void {
  const isFlash = Boolean(options.isFlash);
  const isClone = Boolean(options.isClone);
  const isGuest = !isClone && player.variant === 'guest';
  const isStealthed = Boolean(options.isStealthed);

  const stride = player.strideAmount;
  const walkSin = Math.sin(player.walkPhase);
  const walkCos = Math.cos(player.walkPhase);
  const wobbleTilt = player.downed ? -0.35 * player.facingSign : walkSin * 0.14 * stride;
  const hopY = player.downed ? 7 : -Math.abs(walkSin) * 4.2 * stride;
  const breath = Math.sin(time * 3.4) * 0.032;

  let sx = 1 + breath - stride * 0.03;
  let sy = 1 - breath + Math.abs(walkSin) * 0.06 * stride;
  if (player.isDashing) {
    sx = 1.2;
    sy = 0.84;
  } else if (player.downed) {
    sx = 1.08;
    sy = 0.82;
  }

  // Palette selection (P1 LOCKED original, P2 Turquoise + Gold + Bandana, Clone spectral cyan)
  const strokeCol = isFlash ? '#ffffff' : isClone ? '#0b3838' : OUTLINE;
  const footCol = isFlash
    ? '#ffffff'
    : isClone
      ? '#7aece0'
      : player.heroId === 'armored'
        ? '#685f66'
        : player.heroId === 'swift'
          ? '#4e3f6e'
          : PALETTE.shroomFoot;
  const stalkCol = isFlash
    ? '#ffffff'
    : isClone
      ? '#c8fff7'
      : isStealthed
        ? '#e2d4f5'
        : PALETTE.shroomStalk;
  const stalkShade = isFlash ? '#ffffff' : isClone ? '#8ee8dc' : PALETTE.shroomStalkShade;
  const capCol = isFlash
    ? '#ffffff'
    : isClone
      ? PALETTE.cloneCyan
      : isGuest
        ? PALETTE.p2Cap
        : PALETTE.shroomCap;
  const capHi = isFlash
    ? '#ffffff'
    : isClone
      ? '#b3fff3'
      : isGuest
        ? PALETTE.p2CapHi
        : PALETTE.shroomCapHi;
  const capShade = isFlash
    ? '#ffffff'
    : isClone
      ? PALETTE.cloneDeep
      : isGuest
        ? PALETTE.p2CapShade
        : PALETTE.shroomCapShade;
  const spotCol = isFlash
    ? '#ffffff'
    : isClone
      ? '#e8fffb'
      : isGuest
        ? PALETTE.p2Spot
        : PALETTE.shroomSpot;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Two stubby cute cartoon feet alternating under the stalk (ALL 3 heroes share this lively stride!)
  const leftFootX = -8.5 + (player.isMoving ? walkSin * 4.5 * stride : 0);
  const leftFootY = 17 - (player.isMoving ? Math.max(0, walkCos) * 3.8 * stride : 0);
  const rightFootX = 8.5 - (player.isMoving ? walkSin * 4.5 * stride : 0);
  const rightFootY = 17 - (player.isMoving ? Math.max(0, -walkCos) * 3.8 * stride : 0);

  const drawFoot = (fx: number, fy: number) => {
    ctx.fillStyle = footCol;
    ctx.strokeStyle = strokeCol;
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

  // New v0.9 Sprite Heroes (Armored Shroom & Swift Spore) rendered cleanly atop the animated feet!
  // Classic Grumpy Shroom ('classic') falls through completely untouched below.
  if (player.heroId === 'armored' || player.heroId === 'swift') {
    const heroSprite = isFlash
      ? spriteAtlas.getHeroFlash(player.heroId) ?? spriteAtlas.getHero(player.heroId)
      : isClone
        ? spriteAtlas.getHeroClone(player.heroId) ?? spriteAtlas.getHero(player.heroId)
        : spriteAtlas.getHero(player.heroId);

    if (heroSprite) {
      // Both 256x256 sprites have stalk bottom at y=226 (88.28%).
      // At drawSize=68 placed at (-34, -44), bottom lands cleanly at y=+16.0 atop the animated feet!
      const drawSize = 68;
      ctx.drawImage(heroSprite, -drawSize * 0.5, -44, drawSize, drawSize);
      ctx.restore();
      return;
    }
  }

  // Player 2 fluttering bandana tails behind the stalk!
  if (isGuest && !isFlash) {
    const flutter = Math.sin(time * 13 + player.walkPhase) * 3.2;
    ctx.fillStyle = PALETTE.p2Bandana;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-12, -1.5);
    ctx.quadraticCurveTo(-22, -3.5 + flutter * 0.5, -28, 1.5 + flutter);
    ctx.lineTo(-24, 6.0 + flutter);
    ctx.quadraticCurveTo(-18, 2.5, -12, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.p2BandanaShade;
    ctx.beginPath();
    ctx.moveTo(-12, 2.0);
    ctx.quadraticCurveTo(-20, 4.5 - flutter * 0.4, -24, 9.5 - flutter * 0.6);
    ctx.lineTo(-19.5, 11.5 - flutter * 0.5);
    ctx.quadraticCurveTo(-15, 7.0, -11, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 2. Short chubby pale stalk body (ample room for fierce grumpy eyes!)
  ctx.fillStyle = stalkCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.quadraticCurveTo(-16, 16, -9.5, 17);
  ctx.lineTo(9.5, 17);
  ctx.quadraticCurveTo(16, 16, 14, -4);
  ctx.closePath();
  ctx.fill();

  if (!isFlash) {
    // Subtle flat cel shade at bottom of stalk
    ctx.save();
    ctx.clip();
    ctx.fillStyle = stalkShade;
    ctx.fillRect(-18, 11.5, 36, 8);
    ctx.restore();
  }

  // Crisp stalk black outline
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.quadraticCurveTo(-16, 16, -9.5, 17);
  ctx.lineTo(9.5, 17);
  ctx.quadraticCurveTo(16, 16, 14, -4);
  ctx.closePath();
  ctx.stroke();

  // Player 2 scarf collar around base of stalk
  if (isGuest && !isFlash) {
    ctx.fillStyle = PALETTE.p2Bandana;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-14.5, 11.5, 29, 5.8, 3);
    ctx.fill();
    ctx.stroke();
  }

  // 3. Fierce Grumpy Eyes (skipped when pure white hit-flash)
  if (!isFlash) {
    const localLookX = Math.cos(player.lookAngle) * player.facingSign;
    const localLookY = Math.sin(player.lookAngle);
    const eyeShiftX = clamp(localLookX * 2.2, -1.6, 2.4);
    const eyeShiftY = clamp(localLookY * 1.1, -1.0, 1.2);
    const hurtWince = player.invulnTimer > 0.45 && !player.isDashing;

    if (player.downed) {
      // Dizzy "X X" eyes when downed in Co-op
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 2.8;
      const drawX = (ex: number, ey: number) => {
        ctx.beginPath();
        ctx.moveTo(ex - 3.5, ey - 3.2);
        ctx.lineTo(ex + 3.5, ey + 3.2);
        ctx.moveTo(ex + 3.5, ey - 3.2);
        ctx.lineTo(ex - 3.5, ey + 3.2);
        ctx.stroke();
      };
      drawX(-5.2, 6.2);
      drawX(6.4, 6.2);
    } else if (hurtWince) {
      // Tight grumpy "> <" wince on damage
      ctx.strokeStyle = strokeCol;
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
      const leftEyeX = -5.0 + eyeShiftX * 0.55;
      const rightEyeX = 6.8 + eyeShiftX * 0.55;
      const eyeY = 6.2 + eyeShiftY * 0.5;

      ctx.fillStyle = PALETTE.white;
      ctx.strokeStyle = strokeCol;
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
      ctx.fillStyle = strokeCol;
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
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(leftEyeX - 5.0, eyeY - 5.0);
      ctx.lineTo(leftEyeX + 3.8, eyeY - 1.6);
      ctx.moveTo(rightEyeX + 5.0, eyeY - 5.0);
      ctx.lineTo(rightEyeX - 3.8, eyeY - 1.6);
      ctx.stroke();
    }

    // Tiny grumpy frown mouth
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-2.4 + eyeShiftX * 0.35, 13.0);
    ctx.quadraticCurveTo(1.0 + eyeShiftX * 0.35, 11.4, 4.2 + eyeShiftX * 0.35, 13.2);
    ctx.stroke();
  }

  // Player 2 bold amber headband right across the brow under the mushroom cap!
  if (isGuest && !isFlash) {
    ctx.fillStyle = PALETTE.p2Bandana;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-15, -3.5, 30, 5.4, 2.5);
    ctx.fill();
    ctx.stroke();
  }

  // 4. Wide Plump Mushroom Cap with Spots
  const capBounceY = player.downed ? 1 : Math.sin(player.walkPhase - 0.7) * 1.1 * stride;
  ctx.translate(0, -3.5 + capBounceY);

  // Dark underside gill lip peeking under cap rim
  ctx.fillStyle = capShade;
  ctx.strokeStyle = strokeCol;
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
  ctx.fillStyle = capCol;
  ctx.fill();

  if (!isFlash) {
    // Flat cartoon cel highlight & underside shadow clipped cleanly inside cap
    ctx.save();
    traceCap();
    ctx.clip();
    ctx.fillStyle = capHi;
    ctx.beginPath();
    ctx.ellipse(-6.5, -22, 16, 9.5, -0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = capShade;
    ctx.beginPath();
    ctx.ellipse(0, 4.0, 28, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Cap spots (original bone-ivory for P1, warm gold for P2)
    const spots = [
      { x: -13.5, y: -11.5, rx: 4.5, ry: 3.5, rot: -0.25 },
      { x: 1.5, y: -21.0, rx: 4.8, ry: 3.4, rot: 0.08 },
      { x: 14.5, y: -11.0, rx: 4.2, ry: 3.2, rot: 0.3 },
      { x: -2.0, y: -9.0, rx: 3.0, ry: 2.4, rot: -0.1 },
    ];
    ctx.fillStyle = spotCol;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.rx, s.ry, s.rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Thick 4px crisp black outline around the entire cap
  traceCap();
  ctx.strokeStyle = strokeCol;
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

// Clean, well-staggered 4-leg cartoon silhouettes (zero overlapping/crowded double legs!)
const SWARMER_LEGS: readonly BugLegSpec[] = [
  { hipX: -12, hipY: 7.5, footX: -17.5, footY: 16.5, kneeBiasX: -2.6, kneeLift: 2.2, phaseOffset: Math.PI, strideX: 6.8, liftY: 4.8, far: true },
  { hipX: 5, hipY: 7.5, footX: 10.0, footY: 16.5, kneeBiasX: 2.4, kneeLift: 2.2, phaseOffset: 0, strideX: 6.8, liftY: 4.8, far: true },
  { hipX: -6, hipY: 8.5, footX: -10.0, footY: 18.2, kneeBiasX: -1.8, kneeLift: 2.4, phaseOffset: 0, strideX: 7.4, liftY: 5.4, far: false },
  { hipX: 10, hipY: 8.0, footX: 15.5, footY: 18.0, kneeBiasX: 3.0, kneeLift: 2.4, phaseOffset: Math.PI, strideX: 7.4, liftY: 5.4, far: false },
];

const CHARGER_LEGS: readonly BugLegSpec[] = [
  { hipX: -20, hipY: 12, footX: -26.0, footY: 25.0, kneeBiasX: -3.2, kneeLift: 2.8, phaseOffset: Math.PI, strideX: 9.0, liftY: 6.2, far: true },
  { hipX: 9, hipY: 12, footX: 14.5, footY: 25.0, kneeBiasX: 3.2, kneeLift: 2.8, phaseOffset: 0, strideX: 9.0, liftY: 6.2, far: true },
  { hipX: -12, hipY: 13.5, footX: -16.5, footY: 27.2, kneeBiasX: -2.8, kneeLift: 3.0, phaseOffset: 0, strideX: 10.0, liftY: 6.8, far: false },
  { hipX: 15, hipY: 13.0, footX: 22.5, footY: 27.2, kneeBiasX: 3.6, kneeLift: 3.0, phaseOffset: Math.PI, strideX: 10.0, liftY: 6.8, far: false },
];

const SPITTER_LEGS: readonly BugLegSpec[] = [
  { hipX: -17, hipY: 8.5, footX: -22.5, footY: 19.0, kneeBiasX: -2.8, kneeLift: 2.6, phaseOffset: Math.PI, strideX: 6.6, liftY: 4.8, far: true },
  { hipX: 6, hipY: 9.0, footX: 11.5, footY: 19.0, kneeBiasX: 2.6, kneeLift: 2.6, phaseOffset: 0, strideX: 6.6, liftY: 4.8, far: true },
  { hipX: -8, hipY: 9.8, footX: -12.0, footY: 21.2, kneeBiasX: -2.0, kneeLift: 2.8, phaseOffset: 0, strideX: 7.2, liftY: 5.4, far: false },
  { hipX: 13, hipY: 9.5, footX: 19.5, footY: 21.0, kneeBiasX: 3.2, kneeLift: 2.8, phaseOffset: Math.PI, strideX: 7.2, liftY: 5.4, far: false },
];

const BURROWER_LEGS: readonly BugLegSpec[] = [
  { hipX: -14, hipY: 8.5, footX: -20.0, footY: 18.0, kneeBiasX: -3.0, kneeLift: 2.5, phaseOffset: Math.PI, strideX: 7.0, liftY: 5.0, far: true },
  { hipX: 6, hipY: 8.5, footX: 11.5, footY: 18.0, kneeBiasX: 2.8, kneeLift: 2.5, phaseOffset: 0, strideX: 7.0, liftY: 5.0, far: true },
  { hipX: -6, hipY: 9.5, footX: -10.5, footY: 20.0, kneeBiasX: -2.2, kneeLift: 2.8, phaseOffset: 0, strideX: 7.6, liftY: 5.6, far: false },
  { hipX: 12, hipY: 9.0, footX: 18.0, footY: 20.0, kneeBiasX: 3.4, kneeLift: 2.8, phaseOffset: Math.PI, strideX: 7.6, liftY: 5.6, far: false },
];

/**
 * Draws articulated cartoon insect legs with crisp solid black ink outline (#0b0a0c)
 * synced smoothly at 60 FPS to ground enemy locomotion speed.
 */
function drawAnimatedInsectLegs(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number,
  bodyHopY: number,
  shiftX: number,
  isFlash: boolean
): void {
  const legs =
    e.archetype === 'charger'
      ? CHARGER_LEGS
      : e.archetype === 'spitter'
        ? SPITTER_LEGS
        : e.archetype === 'burrower'
          ? BURROWER_LEGS
          : SWARMER_LEGS;

  const farColor =
    e.archetype === 'charger'
      ? '#5c1120'
      : e.archetype === 'spitter'
        ? '#26343e'
        : e.archetype === 'burrower'
          ? '#4a3015'
          : '#59230b';
  const nearColor =
    e.archetype === 'charger'
      ? '#a8223a'
      : e.archetype === 'spitter'
        ? '#4a6273'
        : e.archetype === 'burrower'
          ? '#96652f'
          : '#bf4d19';

  const innerWidth =
    e.archetype === 'charger'
      ? 4.6
      : e.archetype === 'spitter' || e.archetype === 'burrower'
        ? 3.4
        : 3.0;
  const outlineWidth = innerWidth + 5.6;
  const isCharging = e.state === 'charge';
  const strideAmp = clamp(e.moveSpeedRatio, 0, isCharging ? 1.55 : 1.25);
  const phaseRate =
    e.archetype === 'charger'
      ? 1.25
      : e.archetype === 'spitter'
        ? 1.35
        : e.archetype === 'burrower'
          ? 1.42
          : 1.45;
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
      const paw = Math.sin(time * 24 + i * 1.4);
      swingX = paw * 6.5;
      liftY = Math.max(0, -Math.cos(time * 24 + i * 1.4)) * 4.5;
    } else if (e.archetype === 'burrower' && e.state === 'burrow_dive') {
      const dig = Math.sin(time * 34 + i * 1.6);
      swingX = dig * 6.0;
      liftY = Math.max(0, -Math.cos(time * 34 + i * 1.6)) * 4.0;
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

    if (isFlash) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = outlineWidth;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.quadraticCurveTo(kneeX, kneeY, footX, footY);
      ctx.stroke();
    } else {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = outlineWidth;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.quadraticCurveTo(kneeX, kneeY, footX, footY);
      ctx.stroke();

      ctx.strokeStyle = leg.far ? farColor : nearColor;
      ctx.lineWidth = innerWidth;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.quadraticCurveTo(kneeX, kneeY, footX, footY);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Draws fast flapping cartoon insect wings for flying enemies (Ember Flyer & Crimson Kamikaze Drone).
 */
function drawFlappingInsectWing(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  layer: 'back' | 'front',
  isFlash: boolean
): void {
  const isDrone = e.archetype === 'drone';
  const flap = Math.sin(e.wingPhase + (layer === 'back' ? 0.55 : 0));
  const rootX = isDrone ? (layer === 'back' ? -2 : 2) : layer === 'back' ? -2 : 3;
  const rootY = isDrone ? (layer === 'back' ? -14 : -10) : layer === 'back' ? -13 : -9;
  const baseAngle = layer === 'back' ? -2.25 : -1.92;
  const flapAngle = baseAngle + flap * (isDrone ? 0.58 : 0.72);
  const wingLen = isDrone ? (layer === 'back' ? 20 : 23) : layer === 'back' ? 22 : 26;
  const wingThick = isDrone ? 7.2 : 8.5;

  ctx.save();
  ctx.translate(rootX, rootY);
  ctx.rotate(flapAngle);
  ctx.lineJoin = 'round';

  if (isFlash) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(wingLen * 0.52, 0, wingLen * 0.55, wingThick * (0.78 + Math.abs(flap) * 0.22), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.fillStyle = isDrone
    ? layer === 'back'
      ? 'rgba(220, 74, 96, 0.76)'
      : 'rgba(255, 118, 134, 0.88)'
    : layer === 'back'
      ? 'rgba(255, 212, 145, 0.76)'
      : 'rgba(255, 238, 186, 0.9)';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.2;

  ctx.beginPath();
  ctx.ellipse(wingLen * 0.52, 0, wingLen * 0.55, wingThick * (0.78 + Math.abs(flap) * 0.22), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = isDrone ? 'rgba(130, 14, 30, 0.7)' : 'rgba(204, 102, 24, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(3, 0);
  ctx.lineTo(wingLen * 0.78, -1.5);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws all cartoon insect enemies + Tactical Elites with ZERO runtime offscreen allocation.
 */
export function drawCartoonEnemyLocal(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number,
  isFlash = false
): void {
  if (e.archetype === 'burrower' && (e.state === 'burrowed' || e.state === 'burrow_warn')) {
    return;
  }

  const hitSquash = e.squashTimer > 0 ? (e.squashTimer / 0.11) * 0.18 : 0;
  const popScale = e.spawnPopTimer > 0 ? 1 - (e.spawnPopTimer / 0.16) * 0.45 : 1;
  const eliteScale = e.eliteKind === 'shielded' ? 1.22 : e.eliteKind ? 1.12 : 1.0;
  const strideAmp = clamp(e.moveSpeedRatio, 0, e.state === 'charge' ? 1.45 : 1.2);
  const phaseRate =
    e.archetype === 'charger'
      ? 1.25
      : e.archetype === 'spitter'
        ? 1.35
        : 1.45;
  const wobble = e.isFlying
    ? Math.sin(time * 8 + e.weaveSeed) * 0.08
    : Math.sin(e.animPhase * phaseRate) * 0.065 * strideAmp;
  const hopAmp = e.archetype === 'charger' ? 2.4 : 2.9;

  const hoverLift = e.isFlying ? -21 - Math.sin(time * 9.5 + e.weaveSeed) * 4.2 : 0;
  const bobY = e.isFlying
    ? hoverLift
    : -Math.abs(Math.sin(e.animPhase * phaseRate)) * hopAmp * strideAmp;

  let sx = (1 + hitSquash) * popScale * eliteScale;
  let sy = (1 - hitSquash * 0.8) * popScale * eliteScale;
  let shiftX = 0;
  let diveSinkY = 0;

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
  } else if (e.archetype === 'burrower' && e.state === 'burrow_dive') {
    const p = e.burrowDiveProgress;
    diveSinkY = p * 22;
    sx *= 1 - p * 0.28;
    sy *= 1 - p * 0.35;
  } else if (e.archetype === 'flyer' && e.emberChargeRatio > 0.05) {
    const pulse = 1 + e.emberChargeRatio * 0.12;
    sx *= pulse;
    sy *= pulse;
  } else if (e.archetype === 'drone') {
    if (e.state === 'prime') {
      const throb = 1 + e.primeProgress * 0.32 + Math.sin(time * 48) * 0.08;
      sx *= throb;
      sy *= throb;
    } else {
      const rushTilt = clamp((e.droneAccel - 0.85) * 0.18, 0, 0.14);
      sx *= 1 + rushTilt;
      sy *= 1 - rushTilt * 0.5;
    }
  }

  // 1. Ground bugs: articulated cartoon legs rendered cleanly underneath the legless PNG body
  if (!e.isFlying) {
    ctx.save();
    ctx.translate(0, diveSinkY * 0.55);
    const legScale = popScale * eliteScale;
    ctx.scale(legScale, legScale);
    drawAnimatedInsectLegs(ctx, e, time, bobY / eliteScale, shiftX / eliteScale, isFlash);
    ctx.restore();
  }

  // 2. Clean 2D insect sprite (or pre-baked solid white flash silhouette!) + animated wings
  ctx.save();
  ctx.translate(shiftX * e.facingSign, bobY + diveSinkY);
  ctx.rotate(wobble * e.facingSign);
  ctx.scale(sx * e.facingSign, sy);

  if (e.isFlying) {
    drawFlappingInsectWing(ctx, e, 'back', isFlash);
  }

  const sprite = isFlash
    ? spriteAtlas.getEnemyFlash(e.archetype) ?? spriteAtlas.getEnemy(e.archetype)
    : spriteAtlas.getEnemy(e.archetype);

  if (sprite) {
    let drawSize = 52;
    let ox = 0;
    let oy = -2;
    if (e.archetype === 'charger') {
      drawSize = 84;
      ox = 3;
      oy = -4;
    } else if (e.archetype === 'spitter') {
      drawSize = 64;
      ox = 0;
      oy = -3;
    } else if (e.archetype === 'burrower') {
      drawSize = 58;
      ox = 1;
      oy = -3;
    } else if (e.archetype === 'flyer') {
      drawSize = 60;
      ox = 1;
      oy = 0;
    } else if (e.archetype === 'drone') {
      drawSize = 58;
      ox = 0;
      oy = -1;
    }

    ctx.drawImage(sprite, -drawSize * 0.5 + ox, -drawSize * 0.5 + oy, drawSize, drawSize);

    if (!isFlash) {
      if (e.eliteKind) {
        if (e.eliteKind === 'shielded') {
          // Clear frontal bone shield blocking 80% frontal damage (thick 3px black outline!)
          ctx.save();
          ctx.scale(1 / (sx * e.facingSign), 1 / sy);
          ctx.rotate(e.facingAngle);
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 8.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, e.radius * 1.15, -0.82, 0.82);
          ctx.stroke();
          ctx.strokeStyle = PALETTE.bone;
          ctx.lineWidth = 3.8;
          ctx.beginPath();
          ctx.arc(0, 0, e.radius * 1.15, -0.78, 0.78);
          ctx.stroke();
          ctx.restore();
        } else if (e.eliteKind === 'splitter') {
          ctx.fillStyle = 'rgba(110, 48, 168, 0.34)';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, -2, e.radius * 0.96, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (e.eliteKind === 'sniper' && e.state === 'aim') {
          ctx.save();
          ctx.scale(1 / (sx * e.facingSign), 1 / sy);
          ctx.rotate(e.sniperAngle);
          ctx.strokeStyle = e.sniperAimProgress > 0.75 ? PALETTE.amberBright : PALETTE.spawnRed;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([10, 6]);
          ctx.beginPath();
          ctx.moveTo(e.radius, 0);
          ctx.lineTo(540, 0);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      if (e.archetype === 'charger' && e.state === 'windup') {
        const ragePulse = 0.5 + 0.5 * Math.sin(time * 36);
        ctx.fillStyle = ragePulse > 0.5 ? '#fff2a6' : '#e84338';
        ctx.globalAlpha = 0.6 + e.telegraphProgress * 0.35;
        ctx.beginPath();
        ctx.arc(13, -5, 3.4 + e.telegraphProgress * 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (e.archetype === 'spitter' && e.spitChargeRatio > 0.08) {
        const glowR = 2.6 + e.spitChargeRatio * 5.2;
        ctx.fillStyle = PALETTE.venomBright;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(22, 3.0, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (e.archetype === 'flyer' && e.emberChargeRatio > 0.06) {
        const glowR = 3.0 + e.emberChargeRatio * 6.2;
        ctx.fillStyle = PALETTE.ember;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(22, 5.5, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = PALETTE.emberBright;
        ctx.beginPath();
        ctx.arc(22.5, 5.5, glowR * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.archetype === 'drone') {
        const isPriming = e.state === 'prime';
        const pulse = isPriming
          ? 0.5 + 0.5 * Math.sin(time * (32 + e.primeProgress * 30))
          : 0.5 + 0.5 * Math.sin(time * 11 + e.weaveSeed);
        const coreR = isPriming ? 7.8 + e.primeProgress * 3.8 : 5.6 + pulse * 1.8;

        ctx.fillStyle = isPriming ? 'rgba(255, 92, 56, 0.52)' : 'rgba(255, 48, 64, 0.38)';
        ctx.beginPath();
        ctx.arc(-6.5, -2.5, coreR * 1.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isPriming ? '#ff5526' : '#ff2e44';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(-6.5, -2.5, coreR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = pulse > 0.45 || isPriming ? '#fff5b8' : '#ff9a3c';
        ctx.beginPath();
        ctx.arc(-6.5, -2.5, coreR * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    ctx.fillStyle = isFlash ? '#ffffff' : e.def.bodyColor;
    ctx.strokeStyle = isFlash ? '#ffffff' : OUTLINE;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (e.isFlying) {
    drawFlappingInsectWing(ctx, e, 'front', isFlash);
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
  const bob = Math.sin(time * 4.2 + w.uid * 1.7) * 2.4;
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
    x: w.orbitX + cos * spec.lx - sin * ly,
    y: w.orbitY + bob + sin * spec.lx + cos * ly,
  };
}

/**
 * Draws a tapered, pure-white cel-shaded crescent locked directly behind the Bone Scythe's blade.
 * Zero gray lines, zero shadowBlur — crisp Brotato-style motion arc.
 */
function drawBladeLockedCrescent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  headAngle: number,
  tailAngle: number,
  outerRadius: number,
  maxThickness: number,
  alpha: number
): void {
  const span = headAngle - tailAngle;
  if (Math.abs(span) < 0.06 || alpha <= 0.02) return;

  const steps = 14;
  const traceCrescent = (outScale: number, thickScale: number) => {
    const outR = outerRadius * outScale;
    const thick = maxThickness * thickScale;
    ctx.beginPath();
    // Outer edge from tail (0) to blade head (1)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = tailAngle + span * t;
      // Gently swell outward toward the blade tip
      const r = outR - (1 - t) * 4;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    // Inner edge returning from blade head (1) back to razor-sharp tail point (0)
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const a = tailAngle + span * t;
      // Tapered thickness: 0 at tail, fullest just behind the leading edge, crisp tip at head
      const profile = Math.pow(t, 1.35) * (0.28 + 0.72 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.65));
      const r = outR - (1 - t) * 4 - thick * profile;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
  };

  ctx.save();
  // Soft outer pure-white wake
  ctx.globalAlpha = clamp(alpha * 0.32, 0, 1);
  ctx.fillStyle = '#ffffff';
  traceCrescent(1.03, 1.24);
  ctx.fill();

  // Main bright pure-white tapered crescent locked to the blade
  ctx.globalAlpha = clamp(alpha * 0.9, 0, 1);
  ctx.fillStyle = '#ffffff';
  traceCrescent(1.0, 0.92);
  ctx.fill();

  // Crisp bright highlight ribbon along the outer cutting rim
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = '#fffef7';
  traceCrescent(1.0, 0.36);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws an individual weapon in its spring-following orbiting slot around the Grumpy Cave Shroom (v1.1.1):
 * - Smooth spring-follow orbit inertia (orbitX, orbitY).
 * - Thrusting weapons (Spear & Claw): quick anticipation pullback -> Ease-Out Cubic lunge
 *   directly into the enemy body -> smooth elastic return to orbit.
 * - Sweeping weapons (Bone Scythe): windup -> Ease-Out Cubic circular slash with blade-locked
 *   tapered white crescent -> shortest-angle smooth return.
 * - Ranged weapons: spring kickback along aim line + clean cartoon muzzle flash at barrel tip.
 */
export function drawCartoonWeapon(
  ctx: CanvasRenderingContext2D,
  w: WeaponInstance,
  player: Player,
  time: number
): void {
  const def = WEAPONS[w.weaponId];
  const tierColor = TIER_COLORS[clamp(w.tier - 1, 0, 3)];
  const bob = Math.sin(time * 4.2 + w.uid * 1.7) * 2.4;

  const baseX = w.orbitX;
  const baseY = w.orbitY + bob;
  let drawX = baseX;
  let drawY = baseY;
  let drawAngle = w.aimAngle;
  let flipY = Math.cos(drawAngle) < 0 ? -1 : 1;

  if (def.kind === 'melee' && w.animPhase !== 'idle') {
    const p = w.animDuration > 0.0001 ? clamp(w.animElapsed / w.animDuration, 0, 1) : 1;

    if (def.meleeStyle === 'sweep') {
      // Bone Scythe: smooth windup -> fast Ease-Out Cubic circular slash + blade-locked white crescent -> smooth return
      const halfArc = (def.meleeArcSpan ?? Math.PI * 0.85) * 0.5;
      const startA = w.attackAngle - w.sweepDir * halfArc;
      const windupA = startA - w.sweepDir * 0.22;
      const endA = w.attackAngle + w.sweepDir * halfArc;
      const swingR = Math.max(44, w.attackReach * 0.58);
      const windupX = player.x + Math.cos(windupA) * (swingR * 0.88);
      const windupY = player.y + Math.sin(windupA) * (swingR * 0.88);
      const endDrawA = endA + w.sweepDir * 0.26;

      if (w.animPhase === 'windup') {
        const easeW = p * p * (3 - 2 * p);
        const origX = player.x + w.attackStartX;
        const origY = player.y + w.attackStartY + bob;
        drawX = origX + (windupX - origX) * easeW;
        drawY = origY + (windupY - origY) * easeW;
        drawAngle = w.attackStartAngle + wrapAngleDiff(windupA, w.attackStartAngle) * easeW;
      } else if (w.animPhase === 'active') {
        const easeOutCubic = 1 - Math.pow(1 - p, 3);
        const curA = windupA + (endA - windupA) * easeOutCubic;
        const curR = swingR * (0.88 + 0.12 * Math.min(1, p * 4.2));
        drawX = player.x + Math.cos(curA) * curR;
        drawY = player.y + Math.sin(curA) * curR;
        drawAngle = curA + w.sweepDir * (0.26 * easeOutCubic);

        // Blade-locked tapered pure-white crescent right behind the sweeping scythe edge!
        const swept = Math.abs(curA - windupA);
        const trailSpan = Math.min(swept, halfArc * 1.42) * (1 - p * 0.28);
        const tailA = curA - w.sweepDir * trailSpan;
        const bladeOuterR = curR + 24;
        const alpha = p < 0.1 ? p / 0.1 : 1 - Math.max(0, p - 0.72) / 0.28 * 0.35;
        drawBladeLockedCrescent(ctx, player.x, player.y, curA, tailA, bladeOuterR, 28, alpha);
      } else {
        const smooth = p * p * (3 - 2 * p);
        const endPosX = player.x + Math.cos(endA) * swingR;
        const endPosY = player.y + Math.sin(endA) * swingR;
        drawX = endPosX + (baseX - endPosX) * smooth;
        drawY = endPosY + (baseY - endPosY) * smooth;
        // Shortest-angle lerp back to aimAngle (NEVER spins 340 degrees!)
        drawAngle = endDrawA + wrapAngleDiff(w.aimAngle, endDrawA) * smooth;

        // Gentle dissolve of the trailing crescent during first 35% of recover
        if (p < 0.35) {
          const fade = 1 - p / 0.35;
          const tailA = endA - w.sweepDir * (halfArc * 0.85 * fade);
          drawBladeLockedCrescent(ctx, player.x, player.y, endA, tailA, swingR + 24, 24 * fade, fade * 0.6);
        }
      }
      flipY = w.sweepDir < 0 ? -1 : 1;
    } else {
      // Thrusting weapons (Mushroom Spear & Fast Claw):
      // Quick anticipation pullback -> fast Ease-Out Cubic lunge straight to enemy body -> smooth elastic return
      const isSpear = def.meleeStyle === 'thrust';
      const pullDist = isSpear ? 13 : 9;
      const lungeDist = clamp(
        w.attackTargetDist > 0 ? w.attackTargetDist : Math.max(36, w.attackReach - 28),
        26,
        Math.max(44, w.attackReach - 8)
      );
      let ext = 0;

      if (w.animPhase === 'windup') {
        const easeW = 1 - (1 - p) * (1 - p);
        ext = -pullDist * easeW;
        drawAngle = w.attackStartAngle + wrapAngleDiff(w.attackAngle, w.attackStartAngle) * easeW;
      } else if (w.animPhase === 'active') {
        const easeOutCubic = 1 - Math.pow(1 - p, 3);
        ext = -pullDist + (lungeDist + pullDist) * easeOutCubic;
        const clawTilt = isSpear ? 0 : w.sweepDir * 0.16 * Math.sin(p * Math.PI);
        drawAngle = w.attackAngle + clawTilt;
      } else {
        const smooth = p * p * (3 - 2 * p);
        ext = lungeDist * (1 - smooth);
        drawAngle = w.attackAngle + wrapAngleDiff(w.aimAngle, w.attackAngle) * smooth;
      }

      const cosA = Math.cos(w.attackAngle);
      const sinA = Math.sin(w.attackAngle);
      drawX = baseX + cosA * ext;
      drawY = baseY + sinA * ext;
      flipY = Math.cos(drawAngle) < 0 ? -1 : 1;

      // Clean pure-white speed glint right behind the thrusting spear/claw during peak lunge
      if (w.animPhase === 'active' && p > 0.06 && p < 0.78) {
        const glintAlpha = Math.sin(((p - 0.06) / 0.72) * Math.PI) * 0.72;
        const trailLen = (isSpear ? 28 : 20) * (1 - p * 0.35);
        const tipDist = isSpear ? 24 : 16;
        const tipX = drawX + cosA * tipDist;
        const tipY = drawY + sinA * tipDist;
        const backX = tipX - cosA * trailLen;
        const backY = tipY - sinA * trailLen;
        const perpX = -sinA * (isSpear ? 4.2 : 5.2);
        const perpY = cosA * (isSpear ? 4.2 : 5.2);

        ctx.save();
        ctx.globalAlpha = glintAlpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(backX + perpX, backY + perpY);
        ctx.lineTo(backX - cosA * 6, backY - sinA * 6);
        ctx.lineTo(backX - perpX, backY - perpY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (def.kind === 'ranged' && Math.abs(w.recoil) > 0.005) {
    // Smooth spring-damped backward recoil kick along the exact aiming line
    const kick = w.recoil * 13;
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

    // Small crisp cartoon muzzle flash right at the barrel tip on fire
    if (def.kind === 'ranged' && w.muzzleFlashTimer > 0.001) {
      const flashT = clamp(w.muzzleFlashTimer / 0.068, 0, 1);
      const scale = 0.65 + 0.55 * flashT;
      if (w.weaponId === 'ember_launcher') {
        const m = RANGED_MUZZLE_LOCAL.ember_launcher;
        const r = 7.8 * scale;
        ctx.fillStyle = PALETTE.emberBright;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const rad = k % 2 === 0 ? r * 1.25 : r * 0.58;
          const px = m.lx + 3 + Math.cos(a) * rad;
          const py = m.ly + Math.sin(a) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(m.lx + 3, m.ly, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else if (w.weaponId === 'venom_wand') {
        const m = RANGED_MUZZLE_LOCAL.venom_wand;
        const r = 6.6 * scale;
        ctx.fillStyle = PALETTE.venomBright;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(m.lx + 1, m.ly, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(m.lx + 1, m.ly, r * 0.46, 0, Math.PI * 2);
        ctx.fill();
      } else if (w.weaponId === 'spine_shooter') {
        const m = RANGED_MUZZLE_LOCAL.spine_shooter;
        const r = 6.2 * scale;
        ctx.fillStyle = PALETTE.warmBone;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(m.lx + r * 1.55, m.ly);
        ctx.lineTo(m.lx + r * 0.15, m.ly - r * 0.85);
        ctx.lineTo(m.lx + r * 0.45, m.ly);
        ctx.lineTo(m.lx + r * 0.15, m.ly + r * 0.85);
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
  } else if (p.style === 'enemy_ember') {
    // Ember Flyer's molten flame-bolt (bright hot crimson-orange fireball with blazing gold core)
    const flicker = 1 + Math.sin(time * 36 + p.x * 0.12) * 0.12;
    ctx.fillStyle = '#ff4b1f';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(p.radius * 1.25, 0);
    ctx.quadraticCurveTo(p.radius * 0.4, -p.radius * 1.15, -p.radius * 1.75 * flicker, -p.radius * 0.45);
    ctx.lineTo(-p.radius * 1.05, 0);
    ctx.lineTo(-p.radius * 1.75 * flicker, p.radius * 0.45);
    ctx.quadraticCurveTo(p.radius * 0.4, p.radius * 1.15, p.radius * 1.25, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe566';
    ctx.beginPath();
    ctx.arc(1.8, 0, p.radius * 0.56, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.style === 'enemy_pebble') {
    // Tunnel Burrower's tumbling jagged cavern gravel/stone shard
    ctx.rotate(time * 14);
    ctx.fillStyle = PALETTE.dirtLight;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.0;
    const r = p.radius;
    ctx.beginPath();
    ctx.moveTo(r * 1.1, -r * 0.25);
    ctx.lineTo(r * 0.35, -r * 1.05);
    ctx.lineTo(-r * 0.95, -r * 0.55);
    ctx.lineTo(-r * 0.85, r * 0.72);
    ctx.lineTo(r * 0.45, r * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle stone highlight facet
    ctx.fillStyle = '#c4a482';
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 0.25, r * 0.32, 0, Math.PI * 2);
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
