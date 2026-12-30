import { HeroId, StarterWeaponId } from '../core/types';

export interface HeroDefinition {
  id: HeroId;
  unlockCost: number; // 0 = unlocked from start
  maxHpBonus: number;
  damageResist: number; // 0..0.35 flat damage reduction ratio
  moveSpeedMult: number;
  dashCooldownMult: number;
  leavesToxicDashTrail: boolean;
  accentColor: string;
}

export const HEROES: Record<HeroId, HeroDefinition> = {
  classic: {
    id: 'classic',
    unlockCost: 0,
    maxHpBonus: 0,
    damageResist: 0,
    moveSpeedMult: 1.0,
    dashCooldownMult: 1.0,
    leavesToxicDashTrail: false,
    accentColor: '#b53447',
  },
  armored: {
    id: 'armored',
    unlockCost: 120,
    maxHpBonus: 35,
    damageResist: 0.2,
    moveSpeedMult: 0.92,
    dashCooldownMult: 1.0,
    leavesToxicDashTrail: false,
    accentColor: '#9b96a0',
  },
  swift: {
    id: 'swift',
    unlockCost: 180,
    maxHpBonus: -10,
    damageResist: 0,
    moveSpeedMult: 1.16,
    dashCooldownMult: 0.78,
    leavesToxicDashTrail: true,
    accentColor: '#6d54a3',
  },
};

export const HERO_IDS: readonly HeroId[] = ['classic', 'armored', 'swift'];

export const STARTER_WEAPONS: readonly StarterWeaponId[] = [
  'spine_shooter',
  'bone_scythe',
  'ember_launcher',
];
