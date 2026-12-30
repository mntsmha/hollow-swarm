import { PendingBurrow, WeaponInstance, clamp } from '../core/types';
import { PALETTE, TIER_COLORS } from '../data/config';
import { WEAPONS } from '../data/weapons';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { Projectile } from '../entities/Projectile';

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

/**
 * Draws the 3 simplified high-contrast Brotato cartoon insect enemies with clear eyes & thick 3.5-4px black outlines.
 */
export function drawCartoonEnemyLocal(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number
): void {
  const hitSquash = e.squashTimer > 0 ? (e.squashTimer / 0.11) * 0.18 : 0;
  const popScale = e.spawnPopTimer > 0 ? 1 - (e.spawnPopTimer / 0.16) * 0.45 : 1;
  const wobble = Math.sin(e.animPhase * 1.1 + e.weaveSeed) * 0.12 * clamp(e.moveSpeedRatio + 0.25, 0.25, 1.2);
  const bobY = -Math.abs(Math.sin(e.animPhase * 1.1 + e.weaveSeed)) * 2.5 * clamp(e.moveSpeedRatio, 0, 1);

  let sx = (1 + hitSquash) * popScale;
  let sy = (1 - hitSquash * 0.8) * popScale;
  let shiftX = 0;

  if (e.archetype === 'charger') {
    if (e.state === 'windup') {
      const p = e.telegraphProgress;
      sx *= 1 - 0.2 * p;
      sy *= 1 + 0.22 * p;
      shiftX = -e.chargeBackstep * 5;
    } else if (e.state === 'charge') {
      sx *= 1.2;
      sy *= 0.84;
    }
  } else if (e.archetype === 'spitter' && e.spitRecoilTimer > 0) {
    const rec = Math.sin((e.spitRecoilTimer / 0.2) * Math.PI);
    sx *= 1 - rec * 0.14;
    sy *= 1 + rec * 0.15;
    shiftX = -rec * 4;
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.translate(shiftX * e.facingSign, bobY);
  ctx.rotate(wobble);
  ctx.scale(sx * e.facingSign, sy);

  if (e.archetype === 'swarmer') {
    drawSwarmerBug(ctx, e);
  } else if (e.archetype === 'charger') {
    drawChargerBug(ctx, e, time);
  } else {
    drawSpitterBug(ctx, e, time);
  }

  ctx.restore();
}

function drawSwarmerBug(ctx: CanvasRenderingContext2D, e: Enemy): void {
  const legKick = Math.sin(e.animPhase * 1.8) * 3.5;

  // 4 stubby animated legs
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.8;
  const legXs = [-8, -2, 4, 9];
  for (let i = 0; i < legXs.length; i++) {
    const dir = i % 2 === 0 ? legKick : -legKick;
    ctx.beginPath();
    ctx.moveTo(legXs[i], 7);
    ctx.lineTo(legXs[i] + dir * 0.7, 13.5);
    ctx.stroke();
  }

  // Two cute bouncy antennae
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(6, -10);
  ctx.quadraticCurveTo(10, -18, 15, -16);
  ctx.moveTo(1, -11);
  ctx.quadraticCurveTo(3, -19, 8, -18);
  ctx.stroke();

  // Plump bright burnt-orange domed beetle body
  const traceBody = () => {
    ctx.beginPath();
    ctx.ellipse(0, 0, 15.5, 12.2, 0, 0, Math.PI * 2);
  };
  traceBody();
  ctx.fillStyle = e.def.bodyColor;
  ctx.fill();

  // Flat cel top shine & bottom shade
  ctx.save();
  traceBody();
  ctx.clip();
  ctx.fillStyle = e.def.highlightColor;
  ctx.beginPath();
  ctx.ellipse(-3, -7, 11, 5.5, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = e.def.shadeColor;
  ctx.fillRect(-18, 6.5, 36, 8);
  ctx.restore();

  traceBody();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.6;
  ctx.stroke();

  // Tiny nippy front mandibles
  ctx.fillStyle = PALETTE.bone;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(13, 3);
  ctx.lineTo(19, 5.5);
  ctx.lineTo(13, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Big readable cream-white angry cartoon eyes
  const drawEye = (ex: number, ey: number, r: number) => {
    ctx.fillStyle = '#fff9df';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.arc(ex, ey, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(ex + 1.2, ey + 0.3, r * 0.48, 0, Math.PI * 2);
    ctx.fill();
  };
  drawEye(4.2, -1.5, 3.8);
  drawEye(11.4, -1.2, 3.4);

  // Angry tiny slanted brow
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(1.2, -6.2);
  ctx.lineTo(8.0, -3.8);
  ctx.lineTo(14.5, -5.6);
  ctx.stroke();
}

function drawChargerBug(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  const stomp = Math.sin(e.animPhase * 1.4) * 4.2;

  // 4 thick sturdy dark legs
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5.4;
  const legs = [-15, -5, 5, 14];
  for (let i = 0; i < legs.length; i++) {
    const k = i % 2 === 0 ? stomp : -stomp;
    ctx.beginPath();
    ctx.moveTo(legs[i], 13);
    ctx.lineTo(legs[i] + k * 0.65, 22);
    ctx.stroke();
  }

  // Heavy chunky armored crimson carapace
  const traceShell = () => {
    ctx.beginPath();
    ctx.moveTo(-24, 12);
    ctx.bezierCurveTo(-26, -16, -8, -23, 8, -21);
    ctx.bezierCurveTo(22, -19, 26, -4, 24, 12);
    ctx.quadraticCurveTo(0, 18, -24, 12);
    ctx.closePath();
  };
  traceShell();
  ctx.fillStyle = e.def.bodyColor;
  ctx.fill();

  // Flat cel shell highlight & bottom armor plate
  ctx.save();
  traceShell();
  ctx.clip();
  ctx.fillStyle = e.def.highlightColor;
  ctx.beginPath();
  ctx.ellipse(-4, -13, 18, 8, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = e.def.shadeColor;
  ctx.fillRect(-28, 7, 56, 14);
  // Simple dorsal shell ridge line
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(-6, -22);
  ctx.quadraticCurveTo(-10, -2, -6, 15);
  ctx.stroke();
  ctx.restore();

  traceShell();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 4.2;
  ctx.stroke();

  // Iconic big ivory curved rhino horn
  ctx.fillStyle = PALETTE.bone;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(19, -2);
  ctx.quadraticCurveTo(32, -5, 36, -16);
  ctx.quadraticCurveTo(31, 3, 20, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Fierce glowing yellow slanted eyes (flash brighter during windup!)
  const rageGlow = e.state === 'windup' ? Math.sin(time * 36) > 0 : false;
  ctx.fillStyle = rageGlow ? '#ffffff' : '#ffe24d';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(9, -3.5, 4.6, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(18.5, -2.5, 4.0, 4.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pupils
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(10.5, -3.2, 2.0, 0, Math.PI * 2);
  ctx.arc(19.8, -2.2, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Heavy furious eyebrows
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(4, -10);
  ctx.lineTo(13.5, -6.5);
  ctx.lineTo(22.5, -8.5);
  ctx.stroke();
}

function drawSpitterBug(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  const step = Math.sin(e.animPhase * 1.5) * 3.5;

  // 4 slender stubby dark legs
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.6;
  const xs = [-11, -3, 5, 11];
  for (let i = 0; i < xs.length; i++) {
    const k = i % 2 === 0 ? step : -step;
    ctx.beginPath();
    ctx.moveTo(xs[i], 8);
    ctx.lineTo(xs[i] + k * 0.7, 16.5);
    ctx.stroke();
  }

  // Big bulbous bright toxic lime-green rear acid sac (visibly inflates when aiming!)
  const inflate = 1 + e.spitSacInflate * 0.28 + Math.sin(time * 5.5 + e.weaveSeed) * 0.035;
  ctx.save();
  ctx.translate(-7, -2);
  ctx.scale(inflate, inflate);
  ctx.fillStyle = e.def.bodyColor;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
  ctx.fill();

  // Glossy cartoon bubble highlight on acid sac
  ctx.fillStyle = e.def.highlightColor;
  ctx.beginPath();
  ctx.ellipse(-4, -5.5, 5.2, 3.2, -0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Dark slate-teal cartoon bug head in front
  ctx.fillStyle = '#3c505c';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.ellipse(9, 1, 10.5, 9.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Wide bright yellow eyes
  ctx.fillStyle = '#fff57d';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(7.5, -2.5, 4.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(15.2, -2.0, 3.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pinpoint quirky pupils
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(8.6, -2.3, 1.8, 0, Math.PI * 2);
  ctx.arc(16.2, -1.8, 1.7, 0, Math.PI * 2);
  ctx.fill();

  // Puckered spitter mouth (glows bright lime when charging spit!)
  const mouthR = 2.5 + e.spitChargeRatio * 3.4;
  ctx.fillStyle = e.spitChargeRatio > 0.1 ? PALETTE.venomBright : '#223020';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(17.5, 4.5, mouthR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/**
 * Draws an individual weapon in its orbiting slot around the Grumpy Cave Shroom,
 * handling thrust lunges, wide arc sweeps, fast close slashes, and ranged recoil cleanly!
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
      // Brotato-style straight forward spear thrust from slot/player to max melee range, then retract
      let ext = 0;
      if (w.animPhase === 'windup') {
        ext = -10 * p;
      } else if (w.animPhase === 'active') {
        const easeOut = 1 - Math.pow(1 - p, 2.5);
        ext = (w.attackReach - 34) * easeOut;
      } else {
        // smooth retract back to orbit slot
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
    const kick = w.recoil * 11;
    drawX -= Math.cos(drawAngle) * kick;
    drawY -= Math.sin(drawAngle) * kick;
  }

  ctx.save();
  ctx.translate(drawX, drawY);
  ctx.rotate(drawAngle);
  ctx.scale(1, flipY);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Subtle tier halo dot behind upgraded weapons (Tier 2+)
  if (w.tier >= 2) {
    ctx.fillStyle = tierColor;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(4, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (w.weaponId === 'mushroom_spear') {
    // Wooden/fungal spear shaft + tiny crimson cap collar + sharp ivory spearhead
    ctx.fillStyle = '#996740';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.roundRect(-22, -3.2, 34, 6.4, 3);
    ctx.fill();
    ctx.stroke();

    // Small crimson mushroom ring guard
    ctx.fillStyle = PALETTE.shroomCap;
    ctx.beginPath();
    ctx.ellipse(9, 0, 4.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pointed bone-ivory spear tip
    ctx.fillStyle = PALETTE.bone;
    ctx.beginPath();
    ctx.moveTo(11, -6.2);
    ctx.lineTo(31, 0);
    ctx.lineTo(11, 6.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (w.weaponId === 'bone_scythe') {
    // Curved dark haft
    ctx.fillStyle = '#73513c';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.roundRect(-18, -3, 30, 6, 3);
    ctx.fill();
    ctx.stroke();

    // Sweeping crescent bone scythe blade
    ctx.fillStyle = PALETTE.bone;
    ctx.beginPath();
    ctx.moveTo(8, -4);
    ctx.quadraticCurveTo(22, -16, 26, 2);
    ctx.quadraticCurveTo(22, 19, 4, 24);
    ctx.quadraticCurveTo(14, 11, 12, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (w.weaponId === 'fast_claw') {
    // Three sharp curved ivory claws mounted on a crimson knuckle
    ctx.fillStyle = PALETTE.white;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.0;
    const clawYs = [-7.5, 0, 7.5];
    for (let i = 0; i < clawYs.length; i++) {
      const cy = clawYs[i];
      const len = i === 1 ? 23 : 19;
      ctx.beginPath();
      ctx.moveTo(2, cy - 2.6);
      ctx.quadraticCurveTo(14, cy - 1.5, len, cy + (i === 0 ? -1.5 : i === 2 ? 2.5 : 0.5));
      ctx.lineTo(2, cy + 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#c9384a';
    ctx.beginPath();
    ctx.roundRect(-8, -9.5, 13, 19, 5);
    ctx.fill();
    ctx.stroke();
  } else if (w.weaponId === 'ember_launcher') {
    // Chunky iron hand-cannon with glowing orange magma nozzle
    ctx.fillStyle = '#484d59';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.roundRect(-13, -7.5, 25, 15, 5);
    ctx.fill();
    ctx.stroke();

    // Flared cannon muzzle lip
    ctx.fillStyle = '#636a78';
    ctx.beginPath();
    ctx.roundRect(9, -9.5, 9, 19, 3);
    ctx.fill();
    ctx.stroke();

    // Glowing orange ember core inside nozzle
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.ellipse(17, 0, 3.8, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.emberBright;
    ctx.beginPath();
    ctx.arc(17, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Muzzle burst flash right on fire
    if (w.recoil > 0.6) {
      ctx.fillStyle = PALETTE.emberBright;
      ctx.beginPath();
      ctx.arc(23, 0, 7 * w.recoil, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (w.weaponId === 'spine_shooter') {
    // Compact cartoon crossbow with loaded bone spine
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(6, -13);
    ctx.quadraticCurveTo(13, 0, 6, 13);
    ctx.stroke();

    ctx.strokeStyle = '#c49d72';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(6, -13);
    ctx.quadraticCurveTo(13, 0, 6, 13);
    ctx.stroke();

    // Bowstring
    ctx.strokeStyle = '#e8dfc8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(6, -12);
    ctx.lineTo(-4, 0);
    ctx.lineTo(6, 12);
    ctx.stroke();

    // Stock
    ctx.fillStyle = '#755038';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.roundRect(-13, -3.5, 24, 7, 3);
    ctx.fill();
    ctx.stroke();

    // Loaded spine dart tip
    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.moveTo(8, -3.5);
    ctx.lineTo(20, 0);
    ctx.lineTo(8, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // venom_wand: dark twisted staff + glowing lime poison orb
    ctx.fillStyle = '#5e3f59';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.roundRect(-16, -3.2, 24, 6.4, 3);
    ctx.fill();
    ctx.stroke();

    // Glowing toxic lime orb tip
    const pulse = 1 + Math.sin(time * 8 + w.uid) * 0.08 + w.recoil * 0.2;
    ctx.fillStyle = PALETTE.venom;
    ctx.beginPath();
    ctx.arc(13, 0, 7.2 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.venomBright;
    ctx.beginPath();
    ctx.arc(11.5, -2.2, 2.5, 0, Math.PI * 2);
    ctx.fill();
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
