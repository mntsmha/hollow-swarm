import { UpgradeId, WeaponId } from '../core/types';
import { getUpgradeSpriteUrl, getWeaponSpriteUrl } from '../systems/SpriteLoader';

/**
 * Returns crisp real 2D PNG sprite markup for all 6 weapons & 10 upgrades
 * matching the in-game Canvas sprites 1:1.
 */
export function getWeaponIconSvg(id: WeaponId, variant: 'card' | 'slot' = 'card'): string {
  const src = getWeaponSpriteUrl(id);
  const cls = variant === 'slot' ? 'slot-sprite-img' : 'card-sprite-img weapon-sprite-img';
  return `<img class="${cls}" src="${src}" alt="" draggable="false" />`;
}

export function getUpgradeIconSvg(id: UpgradeId): string {
  const src = getUpgradeSpriteUrl(id);
  return `<img class="card-sprite-img upgrade-sprite-img" src="${src}" alt="" draggable="false" />`;
}
