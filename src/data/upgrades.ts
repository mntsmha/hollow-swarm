import { ShopOffer, UpgradeDefinition, UpgradeId, WeaponId, WeaponInstance } from '../core/types';
import { PLAYER_CONFIG } from './config';
import { t } from './i18n';
import { WEAPONS, WEAPON_IDS, getWaveShopPriceScale, getWeaponTierCost } from './weapons';

/**
 * Direct Brotato-style stat upgrades with crisp positive (#78d97c) & trade-off (#e86b6b) lines.
 * Names & stat lines are fetched dynamically from i18n so AR/EN switching is instant!
 */
export const UPGRADES: readonly UpgradeDefinition[] = [
  { id: 'attack_speed', name: 'attack_speed', maxStacks: 6, cost: 28, accentColor: '#ffd447', stats: [] },
  { id: 'max_hp', name: 'max_hp', maxStacks: 6, cost: 26, accentColor: '#e84848', stats: [] },
  { id: 'melee_power', name: 'melee_power', maxStacks: 5, cost: 30, accentColor: '#f08646', stats: [] },
  { id: 'ranged_power', name: 'ranged_power', maxStacks: 5, cost: 30, accentColor: '#5cb8ff', stats: [] },
  { id: 'swift_legs', name: 'swift_legs', maxStacks: 5, cost: 26, accentColor: '#5ce063', stats: [] },
  { id: 'shard_magnet', name: 'shard_magnet', maxStacks: 4, cost: 24, accentColor: '#76e883', stats: [] },
  { id: 'piercing_shots', name: 'piercing_shots', maxStacks: 4, cost: 34, accentColor: '#d4922a', stats: [] },
  { id: 'all_damage', name: 'all_damage', maxStacks: 6, cost: 34, accentColor: '#ff5e6c', stats: [] },
  { id: 'heal_potion', name: 'heal_potion', maxStacks: 8, cost: 22, accentColor: '#4cc952', stats: [] },
  { id: 'reach_boost', name: 'reach_boost', maxStacks: 4, cost: 28, accentColor: '#75d6ff', stats: [] },
];

export const UPGRADE_BY_ID: Record<UpgradeId, UpgradeDefinition> = UPGRADES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<UpgradeId, UpgradeDefinition>
);

export function getUpgradeLocalized(id: UpgradeId) {
  return t().upgrades[id];
}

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

export function rollShopOffers(
  ownedWeapons: readonly WeaponInstance[],
  ownedUpgrades: Map<UpgradeId, number>,
  waveCleared: number,
  playerHpRatio: number
): ShopOffer[] {
  const offers: ShopOffer[] = [];
  const slotsFull = ownedWeapons.length >= PLAYER_CONFIG.maxWeapons;
  const priceScale = getWaveShopPriceScale(waveCleared);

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
