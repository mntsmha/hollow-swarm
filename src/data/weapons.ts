import { WeaponDefinition } from '../core/types';
import { PALETTE } from './config';
import { STRINGS } from './strings';

export const WEAPONS: Record<string, WeaponDefinition> = {
  chitin_needle: {
    id: 'chitin_needle',
    name: STRINGS.weapon.chitinNeedle,
    damage: 16,
    fireRate: 3.1,
    range: 355,
    projectileSpeed: 730,
    projectileRadius: 6.5,
    projectileLifetime: 0.62,
    spreadAngle: 0.145,
    colorCore: PALETTE.boneHighlight,
    colorGlow: PALETTE.ember,
  },
};

export const ORBITAL_WISP_CONFIG = {
  orbitRadius: 74,
  baseAngularSpeed: 3.25,
  speedPerStack: 0.44,
  orbRadius: 11,
  baseDamage: 18,
  damagePerStack: 5,
  hitCooldownPerEnemy: 0.34,
  colorCore: PALETTE.boneHighlight,
  colorGlow: PALETTE.ember,
} as const;

export const EMBER_WAKE_CONFIG = {
  spawnInterval: 0.032,
  baseRadius: 34,
  radiusPerStack: 7,
  baseDuration: 2.4,
  durationPerStack: 0.55,
  baseDps: 25,
  dpsPerStack: 11,
  tickInterval: 0.24,
} as const;

export const VOLATILE_ICHOR_CONFIG = {
  baseRadius: 84,
  radiusPerStack: 18,
  baseDamage: 24,
  damagePerStack: 14,
} as const;
