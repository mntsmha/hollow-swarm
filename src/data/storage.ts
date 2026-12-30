import {
  GameSettings,
  HeroId,
  MetaProgressionState,
  MetaUpgradeId,
  StarterWeaponId,
  clamp,
} from '../core/types';
import { HERO_IDS, STARTER_WEAPONS } from './heroes';
import { META_UPGRADE_BY_ID } from './metaUpgrades';

const SETTINGS_KEY = 'hollow_swarm_settings_v09';
const META_KEY = 'hollow_swarm_meta_v09';

export const DEFAULT_SETTINGS: GameSettings = {
  lang: 'ar',
  musicVolume: 0.75,
  sfxVolume: 0.85,
  joystickMode: 'free',
  touchSize: 'normal',
  screenShake: true,
  vibration: true,
  damageNumbers: true,
  showFps: false, // OFF by default per spec
};

export function createDefaultMeta(): MetaProgressionState {
  return {
    goldenSpores: 0,
    upgrades: {
      meta_max_hp: 0,
      meta_damage: 0,
      meta_move_speed: 0,
      meta_start_shards: 0,
      meta_dash_cd: 0,
      meta_revive: 0,
    },
    unlockedHeroes: ['classic'],
    selectedHero: 'classic',
    selectedWeapon: 'spine_shooter',
  };
}

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      lang: parsed.lang === 'en' ? 'en' : 'ar',
      musicVolume:
        typeof parsed.musicVolume === 'number' && Number.isFinite(parsed.musicVolume)
          ? clamp(parsed.musicVolume, 0, 1)
          : DEFAULT_SETTINGS.musicVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)
          ? clamp(parsed.sfxVolume, 0, 1)
          : DEFAULT_SETTINGS.sfxVolume,
      joystickMode: parsed.joystickMode === 'fixed' ? 'fixed' : 'free',
      touchSize: parsed.touchSize === 'large' ? 'large' : 'normal',
      screenShake:
        typeof parsed.screenShake === 'boolean' ? parsed.screenShake : DEFAULT_SETTINGS.screenShake,
      vibration:
        typeof parsed.vibration === 'boolean' ? parsed.vibration : DEFAULT_SETTINGS.vibration,
      damageNumbers:
        typeof parsed.damageNumbers === 'boolean'
          ? parsed.damageNumbers
          : DEFAULT_SETTINGS.damageNumbers,
      showFps: typeof parsed.showFps === 'boolean' ? parsed.showFps : DEFAULT_SETTINGS.showFps,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export function loadMetaProgression(): MetaProgressionState {
  const def = createDefaultMeta();
  try {
    const raw = window.localStorage.getItem(META_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<MetaProgressionState>;

    const spores =
      typeof parsed.goldenSpores === 'number' && Number.isFinite(parsed.goldenSpores)
        ? Math.max(0, Math.floor(parsed.goldenSpores))
        : 0;

    const upgrades = { ...def.upgrades };
    if (parsed.upgrades && typeof parsed.upgrades === 'object') {
      (Object.keys(upgrades) as MetaUpgradeId[]).forEach((k) => {
        const val = (parsed.upgrades as Record<string, unknown>)[k];
        if (typeof val === 'number' && Number.isFinite(val)) {
          upgrades[k] = clamp(Math.floor(val), 0, META_UPGRADE_BY_ID[k].maxLevel);
        }
      });
    }

    const unlockedSet = new Set<HeroId>(['classic']);
    if (Array.isArray(parsed.unlockedHeroes)) {
      for (const h of parsed.unlockedHeroes) {
        if ((HERO_IDS as readonly string[]).includes(h)) {
          unlockedSet.add(h as HeroId);
        }
      }
    }
    const unlockedHeroes = Array.from(unlockedSet);

    const selectedHero: HeroId =
      typeof parsed.selectedHero === 'string' && unlockedSet.has(parsed.selectedHero as HeroId)
        ? (parsed.selectedHero as HeroId)
        : 'classic';

    const selectedWeapon: StarterWeaponId =
      typeof parsed.selectedWeapon === 'string' &&
      (STARTER_WEAPONS as readonly string[]).includes(parsed.selectedWeapon)
        ? (parsed.selectedWeapon as StarterWeaponId)
        : 'spine_shooter';

    return {
      goldenSpores: spores,
      upgrades,
      unlockedHeroes,
      selectedHero,
      selectedWeapon,
    };
  } catch {
    return def;
  }
}

export function saveMetaProgression(meta: MetaProgressionState): void {
  try {
    window.localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export const loadMetaState = loadMetaProgression;
export const saveMetaState = saveMetaProgression;
