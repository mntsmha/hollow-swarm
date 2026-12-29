import { UpgradeDefinition, UpgradeId } from '../core/types';
import { PALETTE } from './config';
import { STRINGS } from './strings';

/**
 * 8 carved subterranean relic evolutions backed by hand-inked PNG icon assets
 * and localized Arabic names/descriptions from strings.ts.
 */
export const UPGRADES: readonly UpgradeDefinition[] = [
  {
    id: 'split_volley',
    name: STRINGS.upgrades.split_volley.name,
    epithet: STRINGS.upgrades.split_volley.epithet,
    maxStacks: 5,
    accentColor: PALETTE.bone,
    shortEffect: STRINGS.upgrades.split_volley.shortEffect,
    iconPath: './assets/ui/icons/icon_split_volley.png',
    description: STRINGS.upgrades.split_volley.description,
  },
  {
    id: 'ember_wake',
    name: STRINGS.upgrades.ember_wake.name,
    epithet: STRINGS.upgrades.ember_wake.epithet,
    maxStacks: 4,
    accentColor: PALETTE.ember,
    shortEffect: STRINGS.upgrades.ember_wake.shortEffect,
    iconPath: './assets/ui/icons/icon_ember_wake.png',
    description: STRINGS.upgrades.ember_wake.description,
  },
  {
    id: 'rapid_stinger',
    name: STRINGS.upgrades.rapid_stinger.name,
    epithet: STRINGS.upgrades.rapid_stinger.epithet,
    maxStacks: 5,
    accentColor: PALETTE.emberBright,
    shortEffect: STRINGS.upgrades.rapid_stinger.shortEffect,
    iconPath: './assets/ui/icons/icon_rapid_stinger.png',
    description: STRINGS.upgrades.rapid_stinger.description,
  },
  {
    id: 'volatile_ichor',
    name: STRINGS.upgrades.volatile_ichor.name,
    epithet: STRINGS.upgrades.volatile_ichor.epithet,
    maxStacks: 4,
    accentColor: PALETTE.crimsonBright,
    shortEffect: STRINGS.upgrades.volatile_ichor.shortEffect,
    iconPath: './assets/ui/icons/icon_volatile_ichor.png',
    description: STRINGS.upgrades.volatile_ichor.description,
  },
  {
    id: 'abyssal_pull',
    name: STRINGS.upgrades.abyssal_pull.name,
    epithet: STRINGS.upgrades.abyssal_pull.epithet,
    maxStacks: 4,
    accentColor: PALETTE.emberBright,
    shortEffect: STRINGS.upgrades.abyssal_pull.shortEffect,
    iconPath: './assets/ui/icons/icon_abyssal_pull.png',
    description: STRINGS.upgrades.abyssal_pull.description,
  },
  {
    id: 'carapace_surge',
    name: STRINGS.upgrades.carapace_surge.name,
    epithet: STRINGS.upgrades.carapace_surge.epithet,
    maxStacks: 5,
    accentColor: PALETTE.venomBright,
    shortEffect: STRINGS.upgrades.carapace_surge.shortEffect,
    iconPath: './assets/ui/icons/icon_carapace_surge.png',
    description: STRINGS.upgrades.carapace_surge.description,
  },
  {
    id: 'piercing_fang',
    name: STRINGS.upgrades.piercing_fang.name,
    epithet: STRINGS.upgrades.piercing_fang.epithet,
    maxStacks: 4,
    accentColor: '#e08b70',
    shortEffect: STRINGS.upgrades.piercing_fang.shortEffect,
    iconPath: './assets/ui/icons/icon_piercing_fang.png',
    description: STRINGS.upgrades.piercing_fang.description,
  },
  {
    id: 'orbital_wisps',
    name: STRINGS.upgrades.orbital_wisps.name,
    epithet: STRINGS.upgrades.orbital_wisps.epithet,
    maxStacks: 5,
    accentColor: PALETTE.emberBright,
    shortEffect: STRINGS.upgrades.orbital_wisps.shortEffect,
    iconPath: './assets/ui/icons/icon_orbital_wisps.png',
    description: STRINGS.upgrades.orbital_wisps.description,
  },
];

export const UPGRADE_BY_ID: Record<UpgradeId, UpgradeDefinition> = UPGRADES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<UpgradeId, UpgradeDefinition>
);

export function rollUpgradeChoices(
  owned: Map<UpgradeId, number>,
  count = 3
): UpgradeDefinition[] {
  const pool = UPGRADES.filter((u) => (owned.get(u.id) ?? 0) < u.maxStacks);
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }
  return shuffled.slice(0, count);
}
