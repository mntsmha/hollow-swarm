import { ShopOffer, UpgradeDefinition, UpgradeId, WeaponId, WeaponInstance } from '../core/types';
import { PLAYER_CONFIG } from './config';
import { WEAPONS, WEAPON_IDS, getWaveShopPriceScale, getWeaponTierCost } from './weapons';

/**
 * Direct Brotato-style stat upgrades with crisp positive (#5ce063) & trade-off (#ff5a5a) lines.
 */
export const UPGRADES: readonly UpgradeDefinition[] = [
  {
    id: 'attack_speed',
    name: 'سرعة هجوم',
    maxStacks: 6,
    cost: 28,
    accentColor: '#ffd447',
    stats: [{ text: '+15% سرعة هجوم', kind: 'pos' }],
  },
  {
    id: 'max_hp',
    name: 'صحة قصوى',
    maxStacks: 6,
    cost: 26,
    accentColor: '#e84848',
    stats: [
      { text: '+20 صحة قصوى', kind: 'pos' },
      { text: '+20 شفاء فوري', kind: 'pos' },
    ],
  },
  {
    id: 'melee_power',
    name: 'قوة القريب',
    maxStacks: 5,
    cost: 30,
    accentColor: '#f08646',
    stats: [
      { text: '+25% ضرر قريب', kind: 'pos' },
      { text: '-4% سرعة حركة', kind: 'neg' },
    ],
  },
  {
    id: 'ranged_power',
    name: 'قوة البعيد',
    maxStacks: 5,
    cost: 30,
    accentColor: '#5cb8ff',
    stats: [
      { text: '+25% ضرر بعيد', kind: 'pos' },
      { text: '-5 صحة قصوى', kind: 'neg' },
    ],
  },
  {
    id: 'swift_legs',
    name: 'أرجل سريعة',
    maxStacks: 5,
    cost: 26,
    accentColor: '#5ce063',
    stats: [
      { text: '+14% سرعة حركة', kind: 'pos' },
      { text: '-15% وقت الداش', kind: 'pos' },
    ],
  },
  {
    id: 'shard_magnet',
    name: 'جذب الشظايا',
    maxStacks: 4,
    cost: 24,
    accentColor: '#76e883',
    stats: [
      { text: '+50% مدى الجذب', kind: 'pos' },
      { text: '+20% خبرة وشظايا', kind: 'pos' },
    ],
  },
  {
    id: 'piercing_shots',
    name: 'اختراق الطلقات',
    maxStacks: 4,
    cost: 34,
    accentColor: '#d4922a',
    stats: [
      { text: '+1 اختراق للطلقات', kind: 'pos' },
      { text: '+12% سرعة طلقات', kind: 'pos' },
    ],
  },
  {
    id: 'all_damage',
    name: 'غضب الفطر',
    maxStacks: 6,
    cost: 34,
    accentColor: '#ff5e6c',
    stats: [
      { text: '+20% ضرر عام', kind: 'pos' },
      { text: '-5% سرعة هجوم', kind: 'neg' },
    ],
  },
  {
    id: 'heal_potion',
    name: 'جرعة شفاء',
    maxStacks: 8,
    cost: 22,
    accentColor: '#4cc952',
    stats: [
      { text: '+45 شفاء فوري', kind: 'pos' },
      { text: '+10 صحة قصوى', kind: 'pos' },
    ],
  },
  {
    id: 'reach_boost',
    name: 'مدى إضافي',
    maxStacks: 4,
    cost: 28,
    accentColor: '#75d6ff',
    stats: [
      { text: '+15% مدى الأسلحة', kind: 'pos' },
      { text: '+10% سرعة هجوم', kind: 'pos' },
    ],
  },
];

export const UPGRADE_BY_ID: Record<UpgradeId, UpgradeDefinition> = UPGRADES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<UpgradeId, UpgradeDefinition>
);

let nextOfferSeq = 1;

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Generates 4 balanced Brotato-style shop offers between waves with progressive wave price scaling:
 * Always guarantees 2 weapons (favoring merge upgrades when slots are full) + 2 stat upgrades.
 */
export function rollShopOffers(
  ownedWeapons: readonly WeaponInstance[],
  ownedUpgrades: Map<UpgradeId, number>,
  waveCleared: number,
  playerHpRatio: number
): ShopOffer[] {
  const offers: ShopOffer[] = [];
  const slotsFull = ownedWeapons.length >= PLAYER_CONFIG.maxWeapons;
  const priceScale = getWaveShopPriceScale(waveCleared);

  // Determine weapon pool: if slots are full, favor owned weapons < tier 4 so player can merge!
  const mergeableWeapons = ownedWeapons.filter((w) => w.tier < 4);
  const pickedWeaponIds = new Set<WeaponId>();

  const pickWeaponOffer = (preferMerge: boolean): ShopOffer => {
    let chosenId: WeaponId;
    let tier = 1;

    const unusedMergeables = mergeableWeapons.filter((w) => !pickedWeaponIds.has(w.weaponId));
    if (preferMerge && unusedMergeables.length > 0) {
      const candidate = unusedMergeables[Math.floor(Math.random() * unusedMergeables.length)];
      chosenId = candidate.weaponId;
      tier = candidate.tier;
    } else {
      const candidates = shuffle(WEAPON_IDS).filter((id) => !pickedWeaponIds.has(id));
      chosenId = candidates[0] ?? WEAPON_IDS[0];
      if (waveCleared >= 3 && Math.random() < 0.35) {
        tier = 2;
      }
      if (waveCleared >= 6 && Math.random() < 0.25) {
        tier = 3;
      }
    }

    pickedWeaponIds.add(chosenId);
    const def = WEAPONS[chosenId];
    return {
      offerId: `offer_${nextOfferSeq++}`,
      kind: 'weapon',
      weaponId: chosenId,
      tier,
      cost: getWeaponTierCost(def, tier, waveCleared),
      purchased: false,
    };
  };

  // 2 weapon cards (at least 1 melee and 1 ranged when slots are open for great variety)
  if (!slotsFull) {
    const meleePool = shuffle(WEAPON_IDS.filter((id) => WEAPONS[id].kind === 'melee'));
    const rangedPool = shuffle(WEAPON_IDS.filter((id) => WEAPONS[id].kind === 'ranged'));
    const firstId = meleePool[0];
    const secondId = rangedPool[0];
    const tier1 = waveCleared >= 4 && Math.random() < 0.3 ? 2 : 1;
    const tier2 = waveCleared >= 3 && Math.random() < 0.35 ? 2 : 1;

    offers.push({
      offerId: `offer_${nextOfferSeq++}`,
      kind: 'weapon',
      weaponId: firstId,
      tier: tier1,
      cost: getWeaponTierCost(WEAPONS[firstId], tier1, waveCleared),
      purchased: false,
    });
    offers.push({
      offerId: `offer_${nextOfferSeq++}`,
      kind: 'weapon',
      weaponId: secondId,
      tier: tier2,
      cost: getWeaponTierCost(WEAPONS[secondId], tier2, waveCleared),
      purchased: false,
    });
  } else {
    offers.push(pickWeaponOffer(true));
    offers.push(pickWeaponOffer(mergeableWeapons.length > 0));
  }

  // 2 stat upgrade cards (favor heal potion if low HP)
  const availableUpgrades = UPGRADES.filter(
    (u) => (ownedUpgrades.get(u.id) ?? 0) < u.maxStacks
  );
  const shuffledUpgrades = shuffle(availableUpgrades);
  const chosenUpgrades: UpgradeDefinition[] = [];

  if (playerHpRatio < 0.65) {
    const heal = availableUpgrades.find((u) => u.id === 'heal_potion');
    if (heal) chosenUpgrades.push(heal);
  }

  for (const up of shuffledUpgrades) {
    if (chosenUpgrades.length >= 2) break;
    if (!chosenUpgrades.some((c) => c.id === up.id)) {
      chosenUpgrades.push(up);
    }
  }

  for (const up of chosenUpgrades) {
    offers.push({
      offerId: `offer_${nextOfferSeq++}`,
      kind: 'upgrade',
      upgradeId: up.id,
      cost: Math.round(up.cost * priceScale),
      purchased: false,
    });
  }

  return offers;
}
