import { UpgradeDefinition, UpgradeId } from '../core/types';
import { PALETTE } from './config';

/**
 * 8 carved subterranean relic evolutions with bespoke hand-crafted SVG emblems.
 */
export const UPGRADES: readonly UpgradeDefinition[] = [
  {
    id: 'split_volley',
    name: 'Split Volley',
    epithet: 'Needle Brood',
    maxStacks: 5,
    accentColor: PALETTE.bone,
    shortEffect: '+1 Bone Needle',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none">
      <path d="M9 31L30 10M30 10L22 11M30 10L29 18" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M7 22L22 7M22 7L16 8M22 7L21 13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.78"/>
      <path d="M18 33L33 18M33 18L27 19M33 18L32 24" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.78"/>
      <circle cx="9" cy="31" r="2.2" fill="currentColor"/>
    </svg>`,
    description: (nextStack) =>
      `Loose +1 extra bone needle in a sharp fan spread (${nextStack + 1} needles per volley).`,
  },
  {
    id: 'ember_wake',
    name: 'Ember Wake',
    epithet: 'Cinder Step',
    maxStacks: 4,
    accentColor: PALETTE.ember,
    shortEffect: 'Scorching Dash Trail',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none">
      <path d="M22 6C22 12 16 14.5 16 21.5C16 26.5 19.6 30.5 24 30.5C28.8 30.5 32 26.8 32 21.8C32 16.5 27.6 13.2 26.2 9.5C25.5 12.2 24.1 13.8 22.8 14.2C24.2 11.4 24.1 8.4 22 6Z" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.18" stroke-linejoin="round"/>
      <path d="M22.5 26.8C20.9 26.8 19.8 25.4 19.8 23.6C19.8 21.4 22 20.1 23 18C24.5 20 26.2 21.3 26.2 23.6C26.2 25.4 24.6 26.8 22.5 26.8Z" fill="currentColor"/>
      <path d="M6 25H13M8 30H15M9 19H13" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" opacity="0.82"/>
    </svg>`,
    description: (nextStack) =>
      nextStack === 1
        ? 'Dashing ignites a wake of smoldering embers that sear every insect crossing your trail.'
        : `Deepens dash cinders with wider pools, longer burn, and +45% sear damage (Rank ${nextStack}).`,
  },
  {
    id: 'rapid_stinger',
    name: 'Rapid Stinger',
    epithet: 'Taut Sinew',
    maxStacks: 5,
    accentColor: PALETTE.emberBright,
    shortEffect: '+24% Draw Speed',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none">
      <path d="M22 5L11 22H20L17 35L29 17H20.5L22 5Z" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.18" stroke-linejoin="round"/>
      <path d="M7 13H12M28 27H33" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>
    </svg>`,
    description: (nextStack) =>
      `Accelerate needle cadence by +24% and dart velocity by +12% (+${nextStack * 24}% total rate).`,
  },
  {
    id: 'volatile_ichor',
    name: 'Volatile Ichor',
    epithet: 'Ruptured Husk',
    maxStacks: 4,
    accentColor: PALETTE.crimsonBright,
    shortEffect: 'Rupture on Kill',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none">
      <circle cx="20" cy="20" r="6.5" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.22"/>
      <circle cx="20" cy="20" r="2.6" fill="currentColor"/>
      <path d="M20 5V10.5M20 29.5V35M5 20H10.5M29.5 20H35" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M9.5 9.5L13.5 13.5M26.5 26.5L30.5 30.5M30.5 9.5L26.5 13.5M13.5 26.5L9.5 30.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" opacity="0.82"/>
    </svg>`,
    description: (nextStack) =>
      nextStack === 1
        ? 'Slain insects rupture in a pressurized ichor burst, tearing through nearby swarmers.'
        : `Expands rupture blast radius and amplifies chain-burst damage (Rank ${nextStack}).`,
  },
  {
    id: 'abyssal_pull',
    name: 'Abyssal Pull',
    epithet: 'Hollow Lodestone',
    maxStacks: 4,
    accentColor: PALETTE.bone,
    shortEffect: '+55% Shard Pull',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none">
      <path d="M11 9V20C11 25.5 15 30 20 30C25 30 29 25.5 29 20V9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M8.5 9H13.5M26.5 9H31.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M20 12L23.5 17.5L20 23L16.5 17.5L20 12Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
      <circle cx="20" cy="17.5" r="1.4" fill="currentColor"/>
    </svg>`,
    description: (nextStack) =>
      `Extend bone-shard pull radius by +55% and harvest +15% bonus essence per shard (Rank ${nextStack}).`,
  },
  {
    id: 'carapace_surge',
    name: 'Carapace Surge',
    epithet: 'Tempered Shell',
    maxStacks: 5,
    accentColor: PALETTE.venomBright,
    shortEffect: '+25 Shell & Stride',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none">
      <path d="M20 6L31 10.5V19.5C31 27 26.2 32.6 20 35C13.8 32.6 9 27 9 19.5V10.5L20 6Z" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.16" stroke-linejoin="round"/>
      <path d="M13 15.5L20 18.5L27 15.5M14 22.5L20 25L26 22.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="0.8"/>
      <path d="M20 12V28" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,
    description: () =>
      'Harden your shell: +25 Max HP (mends 25 HP now), +14% stride speed, and 10% faster Dash recovery.',
  },
  {
    id: 'piercing_fang',
    name: 'Piercing Fang',
    epithet: 'Serrated Quill',
    maxStacks: 4,
    accentColor: '#e08b70',
    shortEffect: '+1 Skewer & +12% DMG',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none">
      <path d="M6 20H34M25 11L34 20L25 29" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M14 14L19 20L14 26" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>
      <circle cx="11" cy="20" r="2.2" fill="currentColor"/>
    </svg>`,
    description: (nextStack) =>
      `Needles impale +1 additional insect (+${nextStack} pierce total) and deal +12% base damage.`,
  },
  {
    id: 'orbital_wisps',
    name: 'Orbital Wisps',
    epithet: 'Bone Sickles',
    maxStacks: 5,
    accentColor: PALETTE.emberBright,
    shortEffect: '+1 Orbiting Blade',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none">
      <circle cx="20" cy="20" r="12" stroke="currentColor" stroke-width="1.4" stroke-dasharray="3.5 3.5" opacity="0.65"/>
      <circle cx="20" cy="20" r="3.2" stroke="currentColor" stroke-width="1.7"/>
      <path d="M20 4L23 9.5L20 12L17 9.5L20 4Z" fill="currentColor"/>
      <path d="M33.5 27.5L27.5 27.5L26.2 24.2L29.8 22.8L33.5 27.5Z" fill="currentColor"/>
      <path d="M6.5 27.5L10.2 22.8L13.8 24.2L12.5 27.5L6.5 27.5Z" fill="currentColor"/>
    </svg>`,
    description: (nextStack) =>
      nextStack === 1
        ? 'Bind a carved bone sickle into orbit around your shell, cleaving close insects on contact.'
        : `Bind another orbiting sickle (${nextStack} blades total) with quicker orbit and sharper cleave.`,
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
