import { StatLine, WeaponDefinition, WeaponId } from '../core/types';
import { PALETTE } from './config';
import { STRINGS } from './strings';

export const TIER_DAMAGE_MULT = [1, 1.45, 2.0, 2.7] as const;
export const TIER_COOLDOWN_MULT = [1, 0.92, 0.84, 0.76] as const;
export const TIER_COST_MULT = [1, 1.85, 3.1, 4.7] as const;

export function getWaveShopPriceScale(waveCleared: number): number {
  return 1 + Math.max(0, waveCleared - 1) * 0.18;
}

/**
 * 6 distinct weapons with strict physical separation between Melee and Ranged:
 * - Melee (mushroom_spear, bone_scythe, fast_claw): NEVER fire projectiles! Only strike physically in close range.
 * - Ranged (ember_launcher, spine_shooter, venom_wand): Aim, recoil, and launch distinct projectiles.
 */
export const WEAPONS: Record<WeaponId, WeaponDefinition> = {
  mushroom_spear: {
    id: 'mushroom_spear',
    name: STRINGS.weapons.mushroom_spear,
    kind: 'melee',
    meleeStyle: 'thrust',
    baseDamage: 13,
    baseCooldown: 0.76,
    range: 145,
    knockback: 215,
    baseCost: 28,
    accentColor: '#d97a4a',
    meleeHitWidth: 24,
  },
  bone_scythe: {
    id: 'bone_scythe',
    name: STRINGS.weapons.bone_scythe,
    kind: 'melee',
    meleeStyle: 'sweep',
    baseDamage: 15,
    baseCooldown: 0.96,
    range: 124,
    knockback: 265,
    baseCost: 34,
    accentColor: PALETTE.bone,
    meleeHitWidth: 26,
    meleeArcSpan: (165 * Math.PI) / 180,
  },
  fast_claw: {
    id: 'fast_claw',
    name: STRINGS.weapons.fast_claw,
    kind: 'melee',
    meleeStyle: 'slash',
    baseDamage: 9,
    baseCooldown: 0.45,
    range: 96,
    knockback: 145,
    baseCost: 28,
    accentColor: '#d44b5e',
    meleeHitWidth: 24,
    meleeArcSpan: (140 * Math.PI) / 180,
  },
  ember_launcher: {
    id: 'ember_launcher',
    name: STRINGS.weapons.ember_launcher,
    kind: 'ranged',
    projectileStyle: 'ember',
    baseDamage: 16,
    baseCooldown: 1.08,
    range: 340,
    knockback: 215,
    baseCost: 38,
    accentColor: PALETTE.ember,
    projectileSpeed: 540,
    projectileRadius: 9.5,
    projectileLifetime: 0.72,
    splashRadius: 56,
    colorCore: PALETTE.emberBright,
    colorGlow: PALETTE.ember,
  },
  spine_shooter: {
    id: 'spine_shooter',
    name: STRINGS.weapons.spine_shooter,
    kind: 'ranged',
    projectileStyle: 'spine',
    baseDamage: 11,
    baseCooldown: 0.51,
    range: 365,
    knockback: 175,
    baseCost: 26,
    accentColor: '#e6d8b5',
    projectileSpeed: 775,
    projectileRadius: 6,
    projectileLifetime: 0.56,
    colorCore: PALETTE.white,
    colorGlow: PALETTE.bone,
  },
  venom_wand: {
    id: 'venom_wand',
    name: STRINGS.weapons.venom_wand,
    kind: 'ranged',
    projectileStyle: 'venom',
    baseDamage: 11,
    baseCooldown: 0.88,
    range: 345,
    knockback: 155,
    baseCost: 34,
    accentColor: PALETTE.venom,
    projectileSpeed: 560,
    projectileRadius: 8.5,
    projectileLifetime: 0.72,
    splashRadius: 72,
    colorCore: PALETTE.venomBright,
    colorGlow: PALETTE.venom,
  },
};

export const WEAPON_IDS: readonly WeaponId[] = [
  'mushroom_spear',
  'bone_scythe',
  'fast_claw',
  'ember_launcher',
  'spine_shooter',
  'venom_wand',
];

export function getWeaponTierDamage(def: WeaponDefinition, tier: number): number {
  const idx = Math.max(0, Math.min(3, tier - 1));
  return Math.round(def.baseDamage * TIER_DAMAGE_MULT[idx]);
}

export function getWeaponTierCooldown(def: WeaponDefinition, tier: number): number {
  const idx = Math.max(0, Math.min(3, tier - 1));
  return Number((def.baseCooldown * TIER_COOLDOWN_MULT[idx]).toFixed(2));
}

export function getWeaponTierCost(def: WeaponDefinition, tier: number, waveCleared = 1): number {
  const idx = Math.max(0, Math.min(3, tier - 1));
  return Math.round(def.baseCost * TIER_COST_MULT[idx] * getWaveShopPriceScale(waveCleared));
}

export function getWeaponStatLines(weaponId: WeaponId, tier: number): StatLine[] {
  const def = WEAPONS[weaponId];
  const dmg = getWeaponTierDamage(def, tier);
  const cd = getWeaponTierCooldown(def, tier);
  const lines: StatLine[] = [
    { text: `الضرر: ${dmg}`, kind: 'pos' },
    { text: `التهدئة: ${cd} ث`, kind: 'neutral' },
    { text: `المدى: ${def.range}`, kind: 'neutral' },
  ];

  if (def.kind === 'melee') {
    if (def.meleeStyle === 'thrust') {
      lines.push({ text: 'طعنة مستقيمة', kind: 'pos' });
    } else if (def.meleeStyle === 'sweep') {
      lines.push({ text: 'قوس عريض + دفع قوي', kind: 'pos' });
    } else {
      lines.push({ text: 'هجوم قريب سريع جداً', kind: 'pos' });
    }
  } else {
    if (def.projectileStyle === 'ember') {
      lines.push({ text: 'كرات جمر متفجرة', kind: 'pos' });
    } else if (def.projectileStyle === 'venom') {
      lines.push({ text: 'انفجار سم مساحي', kind: 'pos' });
    } else {
      lines.push({ text: 'شوكات سريعة ودقيقة', kind: 'pos' });
    }
  }

  return lines;
}
