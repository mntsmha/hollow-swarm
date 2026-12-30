import { HeroId, MetaUpgradeId } from '../core/types';

const V = 'v09';

export const ASSET_URLS = {
  menuEmblem: `./assets/sprites/menu_emblem.png?${V}`,
  goldenSpore: `./assets/sprites/golden_spore.png?${V}`,
  bossChest: `./assets/sprites/boss_chest.png?${V}`,
  heroArmored: `./assets/sprites/hero_armored_shroom.png?${V}`,
  heroSwift: `./assets/sprites/hero_swift_spore.png?${V}`,
  bossQueen: `./assets/sprites/boss_brood_queen.png?${V}`,
} as const;

export function getGoldenSporeImg(cls = 'spore-coin-img'): string {
  return `<img class="${cls}" src="${ASSET_URLS.goldenSpore}" alt="" draggable="false" />`;
}

/**
 * Clean flat cartoon SVG preview of the Classic Cave Shroom (matches canvas art 1:1)
 * alongside our approved PNG sprites for Armored Shroom & Swift Spore.
 */
export function getHeroPortraitMarkup(heroId: HeroId): string {
  if (heroId === 'armored') {
    return `<img class="hero-portrait-img" src="${ASSET_URLS.heroArmored}" alt="" draggable="false" />`;
  }
  if (heroId === 'swift') {
    return `<img class="hero-portrait-img" src="${ASSET_URLS.heroSwift}" alt="" draggable="false" />`;
  }
  // Classic Cave Shroom flat cartoon SVG (exact same silhouette & colors as drawGrumpyShroomLocal!)
  return `<svg class="hero-portrait-svg" viewBox="0 0 80 80" aria-hidden="true">
    <ellipse cx="30" cy="67" rx="8" ry="5.5" fill="#d6c5a9" stroke="#0b0a0c" stroke-width="4"/>
    <ellipse cx="50" cy="67" rx="8" ry="5.5" fill="#d6c5a9" stroke="#0b0a0c" stroke-width="4"/>
    <path d="M24 41 Q22 64 29 66 L51 66 Q58 64 56 41 Z" fill="#f2e8d4" stroke="#0b0a0c" stroke-width="4.2" stroke-linejoin="round"/>
    <ellipse cx="34" cy="52" rx="4.5" ry="4.8" fill="#ffffff" stroke="#0b0a0c" stroke-width="3"/>
    <ellipse cx="47" cy="52" rx="4.5" ry="4.8" fill="#ffffff" stroke="#0b0a0c" stroke-width="3"/>
    <circle cx="34.8" cy="52" r="2.4" fill="#0b0a0c"/>
    <circle cx="47.8" cy="52" r="2.4" fill="#0b0a0c"/>
    <line x1="28" y1="46" x2="39" y2="50" stroke="#0b0a0c" stroke-width="4" stroke-linecap="round"/>
    <line x1="53" y1="46" x2="42" y2="50" stroke="#0b0a0c" stroke-width="4" stroke-linecap="round"/>
    <path d="M36 60 Q40 58 44 60" fill="none" stroke="#0b0a0c" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="40" cy="40" rx="28" ry="7" fill="#691936" stroke="#0b0a0c" stroke-width="4"/>
    <path d="M10 38 C9 14, 26 6, 40 6 C54 6, 71 14, 70 38 C69 43, 55 45, 40 45 C25 45, 11 43, 10 38 Z" fill="#9e2b52" stroke="#0b0a0c" stroke-width="4.5" stroke-linejoin="round"/>
    <ellipse cx="33" cy="17" rx="16" ry="8" transform="rotate(-14 33 17)" fill="#c43e6b"/>
    <ellipse cx="24" cy="28" rx="5.2" ry="4" fill="#f3e9d2" stroke="#0b0a0c" stroke-width="2.6"/>
    <ellipse cx="42" cy="17" rx="5.5" ry="3.8" fill="#f3e9d2" stroke="#0b0a0c" stroke-width="2.6"/>
    <ellipse cx="56" cy="29" rx="4.6" ry="3.4" fill="#f3e9d2" stroke="#0b0a0c" stroke-width="2.6"/>
  </svg>`;
}

/**
 * Crisp Flat Matte Fungal Depths SVG Icons with Thick Solid Black Ink Strokes (2.5px–3px)
 * for Menu, Settings, Language, Audio, Controls, Boss Crown, and all 6 Meta-Upgrades!
 */
export function getMetaUpgradeSvg(id: MetaUpgradeId): string {
  switch (id) {
    case 'meta_max_hp':
      return `<svg class="flat-svg-icon" viewBox="0 0 36 36" aria-hidden="true">
        <path d="M18 31 C18 31 5 22.8 5 13.5 C5 8.5 8.8 5 13.5 5 C16 5 17.4 6.5 18 8.2 C18.6 6.5 20 5 22.5 5 C27.2 5 31 8.5 31 13.5 C31 22.8 18 31 18 31 Z" fill="#b53447" stroke="#0b0a0c" stroke-width="3" stroke-linejoin="round"/>
        <path d="M11 10.5 C9.5 11.5 9 13.5 9.5 15.2" fill="none" stroke="#f0e6d2" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M18 13 L18 22 M13.5 17.5 L22.5 17.5" stroke="#f0e6d2" stroke-width="3" stroke-linecap="round"/>
      </svg>`;
    case 'meta_damage':
      return `<svg class="flat-svg-icon" viewBox="0 0 36 36" aria-hidden="true">
        <path d="M29 6 L15 20 L11 16 L8 19 L12 23 L7 28 L10 31 L15 26 L19 30 L22 27 L18 23 L32 9 Z" fill="#f0e6d2" stroke="#0b0a0c" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M29 6 L20 15 L23 18 L32 9 Z" fill="#e87028" stroke="#0b0a0c" stroke-width="2.4" stroke-linejoin="round"/>
      </svg>`;
    case 'meta_move_speed':
      return `<svg class="flat-svg-icon" viewBox="0 0 36 36" aria-hidden="true">
        <path d="M14 7 L23 7 L22 18 L30 22 C31.5 23 31.5 26 29.5 28 L11 28 L11 20 L14 7 Z" fill="#5b8c47" stroke="#0b0a0c" stroke-width="3" stroke-linejoin="round"/>
        <path d="M11 24 L30 24" stroke="#f0e6d2" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M4 13 L10 13 M3 18 L9 18" stroke="#f2cf7e" stroke-width="2.8" stroke-linecap="round"/>
      </svg>`;
    case 'meta_start_shards':
      return `<svg class="flat-svg-icon" viewBox="0 0 36 36" aria-hidden="true">
        <polygon points="18,4 29,16 18,32 7,16" fill="#d4922a" stroke="#0b0a0c" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="18,7 24,16 18,16" fill="#f2cf7e"/>
        <line x1="7" y1="16" x2="29" y2="16" stroke="#0b0a0c" stroke-width="2.2"/>
      </svg>`;
    case 'meta_dash_cd':
      return `<svg class="flat-svg-icon" viewBox="0 0 36 36" aria-hidden="true">
        <line x1="5" y1="12" x2="13" y2="12" stroke="#0b0a0c" stroke-width="5.2" stroke-linecap="round"/>
        <line x1="5" y1="12" x2="13" y2="12" stroke="#3bc2db" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="4" y1="18" x2="12" y2="18" stroke="#0b0a0c" stroke-width="5.2" stroke-linecap="round"/>
        <line x1="4" y1="18" x2="12" y2="18" stroke="#3bc2db" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="5" y1="24" x2="13" y2="24" stroke="#0b0a0c" stroke-width="5.2" stroke-linecap="round"/>
        <line x1="5" y1="24" x2="13" y2="24" stroke="#3bc2db" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M15 7 L32 18 L15 29 L19.5 18 Z" fill="#1c8ea6" stroke="#0b0a0c" stroke-width="2.8" stroke-linejoin="round"/>
      </svg>`;
    case 'meta_revive':
      return `<svg class="flat-svg-icon" viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="13" fill="#d4922a" stroke="#0b0a0c" stroke-width="3"/>
        <circle cx="18" cy="18" r="8.5" fill="#f2cf7e" stroke="#0b0a0c" stroke-width="2.4"/>
        <path d="M18 12.5 L18 23.5 M12.5 18 L23.5 18" stroke="#b53447" stroke-width="3.6" stroke-linecap="round"/>
      </svg>`;
  }
}

export const UI_SVG = {
  play: `<svg class="btn-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5 L20 12 L7 19.5 Z" fill="#f0e6d2" stroke="#0b0a0c" stroke-width="2.6" stroke-linejoin="round"/></svg>`,
  coop: `<svg class="btn-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13 C3 7.5 7 5 10 5 C13 5 16.5 7.5 16.5 13 Z" fill="#f0e6d2" stroke="#0b0a0c" stroke-width="2.4" stroke-linejoin="round"/><rect x="7" y="13" width="6" height="6" rx="1.5" fill="#f0e6d2" stroke="#0b0a0c" stroke-width="2.4"/><path d="M12 14 C12 9.5 15 7.5 17.5 7.5 C20 7.5 22.5 9.5 22.5 14 Z" fill="#f2cf7e" stroke="#0b0a0c" stroke-width="2.2" stroke-linejoin="round"/><rect x="15" y="14" width="5" height="5" rx="1.2" fill="#f2cf7e" stroke="#0b0a0c" stroke-width="2.2"/></svg>`,
  upgrades: `<svg class="btn-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 L20 11 H15.5 V20 H8.5 V11 H4 Z" fill="#f2cf7e" stroke="#0b0a0c" stroke-width="2.5" stroke-linejoin="round"/></svg>`,
  settings: `<svg class="btn-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.2 2.8 H13.8 L14.5 5.6 C15.3 5.9 16 6.3 16.7 6.8 L19.4 5.9 L21.2 9 L19.1 10.9 C19.2 11.6 19.2 12.4 19.1 13.1 L21.2 15 L19.4 18.1 L16.7 17.2 C16 17.7 15.3 18.1 14.5 18.4 L13.8 21.2 H10.2 L9.5 18.4 C8.7 18.1 8 17.7 7.3 17.2 L4.6 18.1 L2.8 15 L4.9 13.1 C4.8 12.4 4.8 11.6 4.9 10.9 L2.8 9 L4.6 5.9 L7.3 6.8 C8 6.3 8.7 5.9 9.5 5.6 Z" fill="#f0e6d2" stroke="#0b0a0c" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.4" fill="#1a1621" stroke="#0b0a0c" stroke-width="2.2"/></svg>`,
  language: `<svg class="set-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#1c8ea6" stroke="#0b0a0c" stroke-width="2.5"/><ellipse cx="12" cy="12" rx="4.2" ry="9" fill="none" stroke="#f0e6d2" stroke-width="2"/><line x1="3.5" y1="12" x2="20.5" y2="12" stroke="#f0e6d2" stroke-width="2"/></svg>`,
  music: `<svg class="set-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5 V6.5 L20 4.5 V15.5" fill="none" stroke="#f2cf7e" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.5" cy="17.5" r="3" fill="#d4922a" stroke="#0b0a0c" stroke-width="2.4"/><circle cx="17.5" cy="15.5" r="3" fill="#d4922a" stroke="#0b0a0c" stroke-width="2.4"/></svg>`,
  sfx: `<svg class="set-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9 H8.5 L14 4.5 V19.5 L8.5 15 H4 Z" fill="#f0e6d2" stroke="#0b0a0c" stroke-width="2.4" stroke-linejoin="round"/><path d="M17.2 8.5 C19.2 10.3 19.2 13.7 17.2 15.5" fill="none" stroke="#f2cf7e" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  joystick: `<svg class="set-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="#2b262f" stroke="#0b0a0c" stroke-width="2.6"/><circle cx="12" cy="12" r="4" fill="#d4922a" stroke="#0b0a0c" stroke-width="2.4"/></svg>`,
  touchSize: `<svg class="set-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="#2b262f" stroke="#0b0a0c" stroke-width="2.5"/><path d="M8 16 L16 8 M12 8 H16 V12 M12 16 H8 V12" fill="none" stroke="#f0e6d2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  bossCrown: `<svg class="boss-crown-svg" viewBox="0 0 32 22" aria-hidden="true"><path d="M3 18 L5 6 L11.5 12 L16 3 L20.5 12 L27 6 L29 18 Z" fill="#f5a623" stroke="#0b0a0c" stroke-width="2.8" stroke-linejoin="round"/></svg>`,
  lock: `<svg class="lock-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11 V8 C8 5.5 9.8 4 12 4 C14.2 4 16 5.5 16 8 V11" fill="none" stroke="#f0e6d2" stroke-width="2.8" stroke-linecap="round"/><rect x="5.5" y="10.5" width="13" height="10" rx="2.5" fill="#d4922a" stroke="#0b0a0c" stroke-width="2.5"/></svg>`,
} as const;
