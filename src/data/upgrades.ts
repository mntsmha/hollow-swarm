import { UpgradeDefinition, UpgradeId } from '../core/types';
import { PALETTE } from './config';

export const UPGRADES: readonly UpgradeDefinition[] = [
  {
    id: 'split_volley',
    name: 'Split Volley',
    category: 'OFFENSE',
    maxStacks: 5,
    accentColor: PALETTE.playerCore,
    shortTag: '+1 SHOT',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none"><path d="M5 19L19 5M12 19L19 12M5 12L12 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="19" cy="5" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="5" r="2" fill="currentColor"/></svg>`,
    description: (nextStack) =>
      `Fire +1 extra chitin needle in a spread volley (${nextStack + 1} needles per burst).`,
  },
  {
    id: 'ember_wake',
    name: 'Ember Wake',
    category: 'MOBILITY',
    maxStacks: 4,
    accentColor: PALETTE.fireOuter,
    shortTag: 'FIRE DASH',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none"><path d="M12.5 3C12.5 7 9 8.5 9 13a4.5 4.5 0 0 0 9 0c0-3.2-2.2-5.4-3.3-7.3-.4 1.6-1.5 2.4-2.2 2.4 1.1-1.9 1.2-3.7 0-5.1Z" fill="currentColor"/><path d="M4 17h5M3 13h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
    description: (nextStack) =>
      nextStack === 1
        ? 'Dashing ignites the ground behind you with burning amber patches that scorch enemies.'
        : `Empowers dash flames with wider radius, longer burn duration, and +45% burn DPS (Tier ${nextStack}).`,
  },
  {
    id: 'rapid_stinger',
    name: 'Rapid Stinger',
    category: 'OFFENSE',
    maxStacks: 5,
    accentColor: PALETTE.amber,
    shortTag: '+24% RATE',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none"><path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" fill="currentColor"/></svg>`,
    description: (nextStack) =>
      `Increase attack speed by +24% and projectile speed by +12% (Total +${nextStack * 24}% rate).`,
  },
  {
    id: 'volatile_ichor',
    name: 'Volatile Ichor',
    category: 'OFFENSE',
    maxStacks: 4,
    accentColor: PALETTE.violet,
    shortTag: 'DEATH BLAST',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M19.1 4.9l-2.8 2.8M7.7 16.3l-2.8 2.8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>`,
    description: (nextStack) =>
      nextStack === 1
        ? 'Slain insects erupt in a volatile bioluminescent blast that damages nearby enemies.'
        : `Enlarges death explosions and boosts blast damage for chain-kills (Tier ${nextStack}).`,
  },
  {
    id: 'abyssal_pull',
    name: 'Abyssal Pull',
    category: 'UTILITY',
    maxStacks: 4,
    accentColor: PALETTE.cyanXp,
    shortTag: 'MAGNET +XP',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none"><path d="M6 4v7a6 6 0 0 0 12 0V4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M4 4h4M16 4h4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="11" r="2" fill="currentColor"/></svg>`,
    description: (nextStack) =>
      `Expand XP gem magnet radius by +55% and gain +15% bonus XP per gem (Tier ${nextStack}).`,
  },
  {
    id: 'carapace_surge',
    name: 'Carapace Surge',
    category: 'SURVIVAL',
    maxStacks: 5,
    accentColor: PALETTE.toxic,
    shortTag: '+HP & SPD',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v5c0 4.8-3 8.6-7 10-4-1.4-7-5.2-7-10V6l7-3Z" stroke="currentColor" stroke-width="2.1" fill="none"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>`,
    description: () =>
      'Fortify shell: +25 Max HP (restores 25 HP), +14% movement speed, and 10% faster Dash recharge.',
  },
  {
    id: 'piercing_fang',
    name: 'Piercing Fang',
    category: 'OFFENSE',
    maxStacks: 4,
    accentColor: '#ff708d',
    shortTag: '+1 PIERCE',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none"><path d="M3 12h18M15 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="12" r="2.2" fill="currentColor"/></svg>`,
    description: (nextStack) =>
      `Needles skewer through +1 additional insect (+${nextStack} pierce total) and deal +12% base damage.`,
  },
  {
    id: 'orbital_wisps',
    name: 'Orbital Wisps',
    category: 'SURVIVAL',
    maxStacks: 5,
    accentColor: '#ffe082',
    shortTag: '+1 ORB',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3"/><circle cx="12" cy="4.5" r="2.5" fill="currentColor"/><circle cx="18.5" cy="15.8" r="2.5" fill="currentColor"/><circle cx="5.5" cy="15.8" r="2.5" fill="currentColor"/></svg>`,
    description: (nextStack) =>
      nextStack === 1
        ? 'Summon a luminous blade orb that orbits your shell, slicing nearby bugs on contact.'
        : `Add another orbiting blade (${nextStack} orbs total) with faster spin and higher slice damage.`,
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
