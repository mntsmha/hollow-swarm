import { EnemyArchetypeId, UpgradeId, WeaponId } from '../core/types';

const ENEMY_SPRITE_URLS: Record<EnemyArchetypeId, string> = {
  swarmer: './assets/sprites/enemy_swarmer.png',
  charger: './assets/sprites/enemy_charger.png',
  spitter: './assets/sprites/enemy_spitter.png',
};

const WEAPON_SPRITE_URLS: Record<WeaponId, string> = {
  mushroom_spear: './assets/sprites/weapon_mushroom_spear.png',
  bone_scythe: './assets/sprites/weapon_bone_scythe.png',
  fast_claw: './assets/sprites/weapon_fast_claw.png',
  ember_launcher: './assets/sprites/weapon_ember_launcher.png',
  spine_shooter: './assets/sprites/weapon_spine_shooter.png',
  venom_wand: './assets/sprites/weapon_venom_wand.png',
};

const UPGRADE_SPRITE_URLS: Record<UpgradeId, string> = {
  attack_speed: './assets/sprites/upgrade_attack_speed.png',
  max_hp: './assets/sprites/upgrade_max_hp.png',
  melee_power: './assets/sprites/upgrade_melee_power.png',
  ranged_power: './assets/sprites/upgrade_ranged_power.png',
  swift_legs: './assets/sprites/upgrade_swift_legs.png',
  shard_magnet: './assets/sprites/upgrade_shard_magnet.png',
  piercing_shots: './assets/sprites/upgrade_piercing_shots.png',
  all_damage: './assets/sprites/upgrade_all_damage.png',
  heal_potion: './assets/sprites/upgrade_heal_potion.png',
  reach_boost: './assets/sprites/upgrade_reach_boost.png',
};

export function getWeaponSpriteUrl(id: WeaponId): string {
  return WEAPON_SPRITE_URLS[id];
}

export function getUpgradeSpriteUrl(id: UpgradeId): string {
  return UPGRADE_SPRITE_URLS[id];
}

/**
 * Preloads and caches all real 2D PNG sprites (enemies, weapons, shop upgrade icons)
 * from public/assets/sprites/ for zero-pop rendering in Canvas & DOM UI.
 */
export class SpriteAtlas {
  private readonly enemyImages = new Map<EnemyArchetypeId, HTMLImageElement>();
  private readonly weaponImages = new Map<WeaponId, HTMLImageElement>();
  private readonly upgradeImages = new Map<UpgradeId, HTMLImageElement>();

  constructor() {
    (Object.keys(ENEMY_SPRITE_URLS) as EnemyArchetypeId[]).forEach((id) => {
      this.enemyImages.set(id, this.loadImage(ENEMY_SPRITE_URLS[id]));
    });
    (Object.keys(WEAPON_SPRITE_URLS) as WeaponId[]).forEach((id) => {
      this.weaponImages.set(id, this.loadImage(WEAPON_SPRITE_URLS[id]));
    });
    (Object.keys(UPGRADE_SPRITE_URLS) as UpgradeId[]).forEach((id) => {
      this.upgradeImages.set(id, this.loadImage(UPGRADE_SPRITE_URLS[id]));
    });
  }

  private loadImage(url: string): HTMLImageElement {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    return img;
  }

  public getEnemy(id: EnemyArchetypeId): HTMLImageElement | null {
    const img = this.enemyImages.get(id);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }

  public getWeapon(id: WeaponId): HTMLImageElement | null {
    const img = this.weaponImages.get(id);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }

  public isReady(): boolean {
    for (const img of this.enemyImages.values()) {
      if (!img.complete || img.naturalWidth === 0) return false;
    }
    for (const img of this.weaponImages.values()) {
      if (!img.complete || img.naturalWidth === 0) return false;
    }
    return true;
  }
}

export const spriteAtlas = new SpriteAtlas();
