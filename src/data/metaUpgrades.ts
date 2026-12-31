import { MetaProgressionState, MetaUpgradeId } from '../core/types';

export interface MetaUpgradeDefinition {
  id: MetaUpgradeId;
  maxLevel: number;
  costs: readonly number[];
  accentColor: string;
  perLevelBonus: number;
}

export interface ComputedMetaBonuses {
  maxHpBonus: number;
  damageMult: number;
  moveSpeedMult: number;
  startingShards: number;
  dashCooldownMult: number;
  extraRevives: number;
}

export const META_UPGRADES: readonly MetaUpgradeDefinition[] = [
  {
    id: 'meta_max_hp',
    maxLevel: 5,
    costs: [30, 55, 90, 140, 210],
    accentColor: '#b53447',
    perLevelBonus: 12, // +12 Max HP per level
  },
  {
    id: 'meta_damage',
    maxLevel: 5,
    costs: [35, 65, 105, 160, 235],
    accentColor: '#e87028',
    perLevelBonus: 0.06, // +6% All Damage per level
  },
  {
    id: 'meta_move_speed',
    maxLevel: 5,
    costs: [30, 55, 90, 140, 200],
    accentColor: '#5b8c47',
    perLevelBonus: 0.04, // +4% Move Speed per level
  },
  {
    id: 'meta_start_shards',
    maxLevel: 5,
    costs: [25, 50, 85, 130, 190],
    accentColor: '#d4922a',
    perLevelBonus: 15, // +15 Starting Shards per level
  },
  {
    id: 'meta_dash_cd',
    maxLevel: 5,
    costs: [35, 65, 100, 150, 215],
    accentColor: '#1c8ea6',
    perLevelBonus: 0.06, // -6% Dash Cooldown per level
  },
  {
    id: 'meta_revive',
    maxLevel: 1,
    costs: [260],
    accentColor: '#f2cf7e',
    perLevelBonus: 1, // 1x automatic run revive at 50% HP
  },
];

export const META_UPGRADE_BY_ID: Record<MetaUpgradeId, MetaUpgradeDefinition> = META_UPGRADES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<MetaUpgradeId, MetaUpgradeDefinition>
);

export function getMetaUpgradeNextCost(id: MetaUpgradeId, currentLevel: number): number | null {
  const def = META_UPGRADE_BY_ID[id];
  if (currentLevel >= def.maxLevel) return null;
  return def.costs[currentLevel] ?? null;
}

export function getMetaBonuses(meta: MetaProgressionState): ComputedMetaBonuses {
  const u = meta.upgrades;
  return {
    maxHpBonus: (u.meta_max_hp ?? 0) * META_UPGRADE_BY_ID.meta_max_hp.perLevelBonus,
    damageMult: 1 + (u.meta_damage ?? 0) * META_UPGRADE_BY_ID.meta_damage.perLevelBonus,
    moveSpeedMult: 1 + (u.meta_move_speed ?? 0) * META_UPGRADE_BY_ID.meta_move_speed.perLevelBonus,
    startingShards: (u.meta_start_shards ?? 0) * META_UPGRADE_BY_ID.meta_start_shards.perLevelBonus,
    dashCooldownMult: Math.max(
      0.62,
      1 - (u.meta_dash_cd ?? 0) * META_UPGRADE_BY_ID.meta_dash_cd.perLevelBonus
    ),
    extraRevives: u.meta_revive ?? 0,
  };
}

/**
 * Computes permanent Golden Spores earned at the end of any run (even on defeat),
 * based on waves reached, enemies defeated, elites felled, and loot crate spores collected.
 */
export function calculateRunGoldenSpores(
  waveReached: number,
  kills: number,
  elitesDefeated: number,
  bonusChestSpores: number
): number {
  const waveReward = Math.max(1, waveReached) * 9 + Math.max(0, waveReached - 1) * 4;
  const killReward = Math.floor(kills / 5);
  const eliteReward = elitesDefeated * 6;
  return Math.max(8, waveReward + killReward + eliteReward + bonusChestSpores);
}
