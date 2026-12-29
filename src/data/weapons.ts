import { WeaponDefinition } from '../core/types';
import { PALETTE } from './config';

export const WEAPONS: Record<string, WeaponDefinition> = {
  chitin_needle: {
    id: 'chitin_needle',
    name: 'Chitin Needle',
    damage: 16,
    fireRate: 3.1,
    range: 350,
    projectileSpeed: 710,
    projectileRadius: 6.5,
    projectileLifetime: 0.62,
    spreadAngle: 0.145,
    colorCore: PALETTE.playerGlow,
    colorGlow: PALETTE.playerCore,
  },
};

export const ORBITAL_WISP_CONFIG = {
  orbitRadius: 72,
  baseAngularSpeed: 3.3, // rad/sec
  speedPerStack: 0.45,
  orbRadius: 10.5,
  baseDamage: 18,
  damagePerStack: 5,
  hitCooldownPerEnemy: 0.34,
  colorCore: '#fff3c4',
  colorGlow: '#f6b93b',
} as const;

export const EMBER_WAKE_CONFIG = {
  spawnInterval: 0.032, // seconds between patches during a dash
  baseRadius: 34,
  radiusPerStack: 7,
  baseDuration: 2.3,
  durationPerStack: 0.55,
  baseDps: 24,
  dpsPerStack: 11,
  tickInterval: 0.22,
} as const;

export const VOLATILE_ICHOR_CONFIG = {
  baseRadius: 82,
  radiusPerStack: 18,
  baseDamage: 24,
  damagePerStack: 14,
} as const;
