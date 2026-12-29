/**
 * Real Sprite & Texture Asset Loader for Hollow Swarm v0.3.
 * Preloads hand-inked PNG sprites, multi-frame walk-cycle sheets, and seamless cavern tiles
 * using relative paths (./assets/...) compatible with Vite dev, GitHub Pages, and Capacitor.
 */

export type SpriteAssetKey =
  | 'floorTile'
  | 'playerBodySheet'
  | 'playerCloakSheet'
  | 'playerWeapon'
  | 'enemySwarmerSheet'
  | 'enemyChargerSheet'
  | 'enemySpitterSheet'
  | 'enemySwarmerBody'
  | 'enemyChargerBody'
  | 'enemySpitterBody'
  | 'slashArc'
  | 'xpShard'
  | 'emberFissure'
  | 'orbitalSickle'
  | 'projectileNeedle'
  | 'projectileVenom'
  | 'acidPuddle';

const SPRITE_MANIFEST: Record<SpriteAssetKey, string> = {
  floorTile: './assets/sprites/floor_tile.png',
  playerBodySheet: './assets/sprites/player_body_sheet.png',
  playerCloakSheet: './assets/sprites/player_cloak_sheet.png',
  playerWeapon: './assets/sprites/player_weapon.png',
  enemySwarmerSheet: './assets/sprites/enemy_swarmer_sheet.png',
  enemyChargerSheet: './assets/sprites/enemy_charger_sheet.png',
  enemySpitterSheet: './assets/sprites/enemy_spitter_sheet.png',
  enemySwarmerBody: './assets/sprites/enemy_swarmer_body.png',
  enemyChargerBody: './assets/sprites/enemy_charger_body.png',
  enemySpitterBody: './assets/sprites/enemy_spitter_body.png',
  slashArc: './assets/sprites/slash_arc.png',
  xpShard: './assets/sprites/xp_shard.png',
  emberFissure: './assets/sprites/ember_fissure.png',
  orbitalSickle: './assets/sprites/orbital_sickle.png',
  projectileNeedle: './assets/sprites/projectile_needle.png',
  projectileVenom: './assets/sprites/projectile_venom.png',
  acidPuddle: './assets/sprites/acid_puddle.png',
};

export interface LoadedSprite {
  image: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
}

export class AssetLoader {
  private readonly sprites = new Map<SpriteAssetKey, LoadedSprite>();
  private readonly listeners: Array<(key: SpriteAssetKey) => void> = [];

  constructor() {
    this.preloadAll();
  }

  private preloadAll(): void {
    (Object.keys(SPRITE_MANIFEST) as SpriteAssetKey[]).forEach((key) => {
      const img = new Image();
      img.decoding = 'async';
      const entry: LoadedSprite = { image: img, loaded: false, failed: false };
      this.sprites.set(key, entry);

      img.onload = () => {
        entry.loaded = true;
        for (let i = 0; i < this.listeners.length; i++) {
          this.listeners[i](key);
        }
      };
      img.onerror = () => {
        entry.failed = true;
      };
      img.src = SPRITE_MANIFEST[key];
    });
  }

  public onAssetLoaded(cb: (key: SpriteAssetKey) => void): void {
    this.listeners.push(cb);
    // Notify immediately for any assets already cached/decoded
    for (const [key, entry] of this.sprites) {
      if (entry.loaded) cb(key);
    }
  }

  public get(key: SpriteAssetKey): HTMLImageElement | null {
    const entry = this.sprites.get(key);
    if (!entry || !entry.loaded || entry.image.naturalWidth === 0) {
      return null;
    }
    return entry.image;
  }

  public isReady(key: SpriteAssetKey): boolean {
    const entry = this.sprites.get(key);
    return Boolean(entry && entry.loaded && entry.image.naturalWidth > 0);
  }
}
