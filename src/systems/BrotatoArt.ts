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

/**
 * Draws the 3 cartoon insect enemies using real high-craft 2D PNG sprites
 * (from public/assets/sprites/) combined with lively procedural squash/stretch,
 * hop-wobble, charge telegraphing, and acid-spit inflation.
 */
export function drawCartoonEnemyLocal(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number
): void {
  const hitSquash = e.squashTimer > 0 ? (e.squashTimer / 0.11) * 0.18 : 0;
  const popScale = e.spawnPopTimer > 0 ? 1 - (e.spawnPopTimer / 0.16) * 0.45 : 1;
  const wobble = Math.sin(e.animPhase * 1.1 + e.weaveSeed) * 0.11 * clamp(e.moveSpeedRatio + 0.25, 0.25, 1.2);
  const bobY = -Math.abs(Math.sin(e.animPhase * 1.1 + e.weaveSeed)) * 2.6 * clamp(e.moveSpeedRatio, 0, 1);

  let sx = (1 + hitSquash) * popScale;
  let sy = (1 - hitSquash * 0.8) * popScale;
  let shiftX = 0;

  if (e.archetype === 'charger') {
    if (e.state === 'windup') {
      const p = e.telegraphProgress;
      sx *= 1 - 0.18 * p;
      sy *= 1 + 0.2 * p;
      shiftX = -e.chargeBackstep * 5;
    } else if (e.state === 'charge') {
      sx *= 1.18;
      sy *= 0.85;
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

  ctx.save();
  ctx.translate(shiftX * e.facingSign, bobY);
  ctx.rotate(wobble);
  ctx.scale(sx * e.facingSign, sy);

  const sprite = spriteAtlas.getEnemy(e.archetype);
  if (sprite) {
    let drawSize = 52;
    let ox = 0;
    let oy = -2;
    if (e.archetype === 'charger') {
      drawSize = 84;
      ox = 3;
      oy = -5;
    } else if (e.archetype === 'spitter') {
      drawSize = 64;
      ox = 0;
      oy = -3;
    }

    ctx.drawImage(sprite, -drawSize * 0.5 + ox, -drawSize * 0.5 + oy, drawSize, drawSize);

    // Animated gameplay telegraph overlays synced to sprite anatomy
    if (e.archetype === 'charger' && e.state === 'windup') {
      const ragePulse = 0.5 + 0.5 * Math.sin(time * 36);
      ctx.fillStyle = ragePulse > 0.5 ? '#fff2a6' : '#ff4d6d';
      ctx.globalAlpha = 0.55 + e.telegraphProgress * 0.4;
      ctx.beginPath();
      ctx.arc(13, -6, 3.6 + e.telegraphProgress * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (e.archetype === 'spitter' && e.spitChargeRatio > 0.08) {
      const glowR = 2.6 + e.spitChargeRatio * 5.2;
      ctx.fillStyle = PALETTE.venomBright;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(22, 3.5, glowR, 0, Math.PI * 2);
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

/**
 * Draws an individual weapon in its orbiting slot around the Grumpy Cave Shroom
 * using real high-craft 2D PNG sprites, handling thrust lunges, wide arc sweeps,
 * fast close slashes, and ranged recoil cleanly!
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
    const kick = w.recoil * 11;
    drawX -= Math.cos(drawAngle) * kick;
    drawY -= Math.sin(drawAngle) * kick;
  }

  ctx.save();
  ctx.translate(drawX, drawY);
  ctx.rotate(drawAngle);
  ctx.scale(1, flipY);

  // Subtle rarity halo glow behind upgraded weapons (Tier 2+)
  if (w.tier >= 2) {
    ctx.fillStyle = tierColor;
    ctx.globalAlpha = 0.26;
    ctx.beginPath();
    ctx.arc(4, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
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

    // Live muzzle burst flash for Ember Launcher
    if (w.weaponId === 'ember_launcher' && w.recoil > 0.55) {
      ctx.fillStyle = PALETTE.emberBright;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(28, 1, 7.5 * w.recoil, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (w.weaponId === 'venom_wand') {
      // Gentle living shimmer on the emerald venom crystal
      const shimmer = 0.22 + Math.sin(time * 7 + w.uid) * 0.14 + w.recoil * 0.35;
      ctx.fillStyle = PALETTE.venomBright;
      ctx.globalAlpha = clamp(shimmer, 0, 0.7);
      ctx.beginPath();
      ctx.arc(19, 0, 9.5 + w.recoil * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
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
