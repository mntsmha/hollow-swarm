import { EnemyArchetypeId, HeroId, UpgradeId, WeaponId } from '../core/types';

const SPRITE_VERSION = 'v09';

const ENEMY_SPRITE_URLS: Record<EnemyArchetypeId, string> = {
  swarmer: `./assets/sprites/enemy_swarmer.png?${SPRITE_VERSION}`,
  charger: `./assets/sprites/enemy_charger.png?${SPRITE_VERSION}`,
  spitter: `./assets/sprites/enemy_spitter.png?${SPRITE_VERSION}`,
  burrower: `./assets/sprites/enemy_burrower.png?${SPRITE_VERSION}`,
  flyer: `./assets/sprites/enemy_flyer.png?${SPRITE_VERSION}`,
  drone: `./assets/sprites/enemy_drone.png?${SPRITE_VERSION}`,
  boss_brood_queen: `./assets/sprites/boss_brood_queen.png?${SPRITE_VERSION}`,
};

const HERO_SPRITE_URLS: Partial<Record<HeroId, string>> = {
  armored: `./assets/sprites/hero_armored_shroom.png?${SPRITE_VERSION}`,
  swift: `./assets/sprites/hero_swift_spore.png?${SPRITE_VERSION}`,
};

const WEAPON_SPRITE_URLS: Record<WeaponId, string> = {
  mushroom_spear: `./assets/sprites/weapon_mushroom_spear.png?${SPRITE_VERSION}`,
  bone_scythe: `./assets/sprites/weapon_bone_scythe.png?${SPRITE_VERSION}`,
  fast_claw: `./assets/sprites/weapon_fast_claw.png?${SPRITE_VERSION}`,
  ember_launcher: `./assets/sprites/weapon_ember_launcher.png?${SPRITE_VERSION}`,
  spine_shooter: `./assets/sprites/weapon_spine_shooter.png?${SPRITE_VERSION}`,
  venom_wand: `./assets/sprites/weapon_venom_wand.png?${SPRITE_VERSION}`,
};

const UPGRADE_SPRITE_URLS: Record<UpgradeId, string> = {
  attack_speed: `./assets/sprites/upgrade_attack_speed.png?${SPRITE_VERSION}`,
  max_hp: `./assets/sprites/upgrade_max_hp.png?${SPRITE_VERSION}`,
  melee_power: `./assets/sprites/upgrade_melee_power.png?${SPRITE_VERSION}`,
  ranged_power: `./assets/sprites/upgrade_ranged_power.png?${SPRITE_VERSION}`,
  swift_legs: `./assets/sprites/upgrade_swift_legs.png?${SPRITE_VERSION}`,
  shard_magnet: `./assets/sprites/upgrade_shard_magnet.png?${SPRITE_VERSION}`,
  piercing_shots: `./assets/sprites/upgrade_piercing_shots.png?${SPRITE_VERSION}`,
  all_damage: `./assets/sprites/upgrade_all_damage.png?${SPRITE_VERSION}`,
  heal_potion: `./assets/sprites/upgrade_heal_potion.png?${SPRITE_VERSION}`,
  reach_boost: `./assets/sprites/upgrade_reach_boost.png?${SPRITE_VERSION}`,
};

const BOSS_CHEST_URL = `./assets/sprites/boss_chest.png?${SPRITE_VERSION}`;

export function getWeaponSpriteUrl(id: WeaponId): string {
  return WEAPON_SPRITE_URLS[id];
}

export function getUpgradeSpriteUrl(id: UpgradeId): string {
  return UPGRADE_SPRITE_URLS[id];
}

export type SpriteSource = HTMLImageElement | HTMLCanvasElement;

/**
 * Preloads and caches all real 2D PNG sprites (enemies, Wave 5 Brood Queen, new Heroes,
 * Boss Loot Chest, weapons, shop upgrade icons) and PRE-BAKES offscreen canvases once at load time:
 * 1. Solid #FFFFFF Hit-Flash silhouettes for every enemy, boss, and sprite hero (zero runtime allocation!).
 * 2. Spectral cyan clone tint for sprite heroes when Battle Clone power-up triggers!
 * 3. Crimson/dark-red pre-baked tint for Kamikaze Drone.
 */
export class SpriteAtlas {
  private readonly enemyImages = new Map<EnemyArchetypeId, HTMLImageElement>();
  private readonly enemyDisplay = new Map<EnemyArchetypeId, SpriteSource>();
  private readonly enemyWhiteFlash = new Map<EnemyArchetypeId, HTMLCanvasElement>();
  private readonly heroImages = new Map<HeroId, HTMLImageElement>();
  private readonly heroWhiteFlash = new Map<HeroId, HTMLCanvasElement>();
  private readonly heroCloneTint = new Map<HeroId, HTMLCanvasElement>();
  private readonly weaponImages = new Map<WeaponId, HTMLImageElement>();
  private readonly upgradeImages = new Map<UpgradeId, HTMLImageElement>();
  private readonly bossChestImg: HTMLImageElement;

  constructor() {
    (Object.keys(ENEMY_SPRITE_URLS) as EnemyArchetypeId[]).forEach((id) => {
      const img = this.loadImage(ENEMY_SPRITE_URLS[id], () => {
        this.prebakeEnemyVariants(id, img);
      });
      this.enemyImages.set(id, img);
    });
    (Object.keys(HERO_SPRITE_URLS) as HeroId[]).forEach((id) => {
      const url = HERO_SPRITE_URLS[id];
      if (!url) return;
      const img = this.loadImage(url, () => {
        this.prebakeHeroVariants(id, img);
      });
      this.heroImages.set(id, img);
    });
    (Object.keys(WEAPON_SPRITE_URLS) as WeaponId[]).forEach((id) => {
      this.weaponImages.set(id, this.loadImage(WEAPON_SPRITE_URLS[id]));
    });
    (Object.keys(UPGRADE_SPRITE_URLS) as UpgradeId[]).forEach((id) => {
      this.upgradeImages.set(id, this.loadImage(UPGRADE_SPRITE_URLS[id]));
    });
    this.bossChestImg = this.loadImage(BOSS_CHEST_URL);
  }

  private loadImage(url: string, onLoad?: () => void): HTMLImageElement {
    const img = new Image();
    img.decoding = 'async';
    if (onLoad) {
      img.onload = onLoad;
    }
    img.src = url;
    if (onLoad && img.complete && img.naturalWidth > 0) {
      onLoad();
    }
    return img;
  }

  private bakeSolidSilhouette(
    img: HTMLImageElement,
    w: number,
    h: number,
    color: string
  ): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, w, h);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }
    return canvas;
  }

  private prebakeHeroVariants(id: HeroId, img: HTMLImageElement): void {
    const w = Math.min(160, Math.max(64, img.naturalWidth));
    const h = Math.min(160, Math.max(64, img.naturalHeight));
    this.heroWhiteFlash.set(id, this.bakeSolidSilhouette(img, w, h, '#ffffff'));

    // Pre-bake cyan-tinted clone version (zero per-frame filter!)
    const cloneCanvas = document.createElement('canvas');
    cloneCanvas.width = w;
    cloneCanvas.height = h;
    const cCtx = cloneCanvas.getContext('2d');
    if (cCtx) {
      cCtx.drawImage(img, 0, 0, w, h);
      cCtx.globalCompositeOperation = 'source-atop';
      cCtx.fillStyle = 'rgba(94, 234, 212, 0.56)';
      cCtx.fillRect(0, 0, w, h);
      cCtx.globalCompositeOperation = 'source-over';
      this.heroCloneTint.set(id, cloneCanvas);
    }
  }

  private prebakeEnemyVariants(id: EnemyArchetypeId, img: HTMLImageElement): void {
    const maxDim = id === 'boss_brood_queen' ? 256 : 160;
    const w = Math.min(maxDim, Math.max(64, img.naturalWidth));
    const h = Math.min(maxDim, Math.max(64, img.naturalHeight));

    this.enemyWhiteFlash.set(id, this.bakeSolidSilhouette(img, w, h, '#ffffff'));

    if (id === 'drone') {
      const tinted = this.bakeCrimsonDroneCanvas(img, w, h);
      this.enemyDisplay.set(id, tinted);
    } else {
      this.enemyDisplay.set(id, img);
    }
  }

  private bakeCrimsonDroneCanvas(
    img: HTMLImageElement,
    w: number,
    h: number
  ): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    ctx.drawImage(img, 0, 0, w, h);
    try {
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 20) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        if (maxC < 44) {
          data[i] = Math.min(255, Math.round(r * 1.05));
          data[i + 1] = Math.round(g * 0.85);
          data[i + 2] = Math.round(b * 0.88);
          continue;
        }
        if (minC > 215) continue;

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const isWarm = r > b + 20 || g > b + 20;
        if (isWarm) {
          data[i] = Math.min(235, Math.round(lum * 1.08 + 26));
          data[i + 1] = Math.max(14, Math.round(lum * 0.16));
          data[i + 2] = Math.max(22, Math.round(lum * 0.22));
        } else {
          data[i] = Math.min(200, Math.round(r * 1.06 + 10));
          data[i + 1] = Math.round(g * 0.42);
          data[i + 2] = Math.round(b * 0.48);
        }
      }
      ctx.putImageData(imgData, 0, 0);
    } catch {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(175, 18, 36, 0.72)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }
    return canvas;
  }

  public getEnemy(id: EnemyArchetypeId): SpriteSource | null {
    const prebaked = this.enemyDisplay.get(id);
    if (prebaked) return prebaked;
    const img = this.enemyImages.get(id);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    this.prebakeEnemyVariants(id, img);
    return this.enemyDisplay.get(id) ?? img;
  }

  public getEnemyFlash(id: EnemyArchetypeId): HTMLCanvasElement | null {
    const cached = this.enemyWhiteFlash.get(id);
    if (cached) return cached;
    const img = this.enemyImages.get(id);
    if (img && img.complete && img.naturalWidth > 0) {
      this.prebakeEnemyVariants(id, img);
      return this.enemyWhiteFlash.get(id) ?? null;
    }
    return null;
  }

  public getHero(id: HeroId): HTMLImageElement | null {
    const img = this.heroImages.get(id);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }

  public getHeroFlash(id: HeroId): HTMLCanvasElement | null {
    const cached = this.heroWhiteFlash.get(id);
    if (cached) return cached;
    const img = this.heroImages.get(id);
    if (img && img.complete && img.naturalWidth > 0) {
      this.prebakeHeroVariants(id, img);
      return this.heroWhiteFlash.get(id) ?? null;
    }
    return null;
  }

  public getHeroClone(id: HeroId): HTMLCanvasElement | null {
    const cached = this.heroCloneTint.get(id);
    if (cached) return cached;
    const img = this.heroImages.get(id);
    if (img && img.complete && img.naturalWidth > 0) {
      this.prebakeHeroVariants(id, img);
      return this.heroCloneTint.get(id) ?? null;
    }
    return null;
  }

  public getBossChest(): HTMLImageElement | null {
    if (!this.bossChestImg.complete || this.bossChestImg.naturalWidth === 0) return null;
    return this.bossChestImg;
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
