import { UpgradeId, WeaponId } from '../core/types';

/**
 * Crisp inline SVG cartoon icons with thick black outlines matching the Brotato canvas art 1:1.
 */
export function getWeaponIconSvg(id: WeaponId): string {
  switch (id) {
    case 'mushroom_spear':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g transform="rotate(-38 32 32)" stroke="#0b0a0c" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <rect x="6" y="28.5" width="32" height="7" rx="3.5" fill="#996740"/>
          <ellipse cx="36" cy="32" rx="4.5" ry="9" fill="#9e2b52"/>
          <polygon points="39,25 59,32 39,39" fill="#f2ead8"/>
        </g>
      </svg>`;
    case 'bone_scythe':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g stroke="#0b0a0c" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <line x1="14" y1="52" x2="40" y2="16" stroke="#0b0a0c" stroke-width="10"/>
          <line x1="14" y1="52" x2="40" y2="16" stroke="#73513c" stroke-width="4.5"/>
          <path d="M36 16 C48 8, 57 18, 52 33 C47 22, 39 20, 32 23 Z" fill="#f2ead8"/>
        </g>
      </svg>`;
    case 'fast_claw':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g stroke="#0b0a0c" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">
          <path d="M22 22 Q40 14 54 18 Q40 24 24 27 Z" fill="#ffffff"/>
          <path d="M24 30 Q43 27 57 34 Q42 36 24 36 Z" fill="#ffffff"/>
          <path d="M22 39 Q39 40 51 49 Q37 47 21 44 Z" fill="#ffffff"/>
          <rect x="10" y="21" width="16" height="25" rx="6" fill="#c9384a"/>
        </g>
      </svg>`;
    case 'ember_launcher':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g transform="rotate(-18 32 32)" stroke="#0b0a0c" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <rect x="10" y="22" width="28" height="20" rx="6" fill="#4b515e"/>
          <rect x="35" y="19" width="12" height="26" rx="3" fill="#687080"/>
          <ellipse cx="48" cy="32" rx="6.5" ry="9" fill="#ff7b29"/>
          <circle cx="49" cy="32" r="4" fill="#ffd24d" stroke="none"/>
        </g>
      </svg>`;
    case 'spine_shooter':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g transform="rotate(-24 32 32)" stroke="#0b0a0c" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">
          <path d="M36 12 Q47 32 36 52" fill="none" stroke="#0b0a0c" stroke-width="9"/>
          <path d="M36 12 Q47 32 36 52" fill="none" stroke="#c49d72" stroke-width="4.2"/>
          <line x1="36" y1="14" x2="22" y2="32" stroke="#e8dfc8" stroke-width="2.2"/>
          <line x1="36" y1="50" x2="22" y2="32" stroke="#e8dfc8" stroke-width="2.2"/>
          <rect x="11" y="27.5" width="30" height="9" rx="4" fill="#755038"/>
          <polygon points="39,27 56,32 39,37" fill="#ffffff"/>
        </g>
      </svg>`;
    case 'venom_wand':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g stroke="#0b0a0c" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <line x1="14" y1="52" x2="40" y2="24" stroke="#0b0a0c" stroke-width="10"/>
          <line x1="14" y1="52" x2="40" y2="24" stroke="#5e3f59" stroke-width="4.8"/>
          <circle cx="44" cy="20" r="11" fill="#76db42"/>
          <circle cx="40.5" cy="16.5" r="3.4" fill="#c6ff8a" stroke="none"/>
        </g>
      </svg>`;
  }
}

export function getUpgradeIconSvg(id: UpgradeId): string {
  switch (id) {
    case 'attack_speed':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <polygon points="36,8 14,36 30,36 25,56 50,27 34,27" fill="#ffd447" stroke="#0b0a0c" stroke-width="3.8" stroke-linejoin="round"/>
      </svg>`;
    case 'max_hp':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <path d="M32 54 C14 42, 10 29, 10 22 C10 14, 16 10, 22 10 C27 10, 30 13, 32 17 C34 13, 37 10, 42 10 C48 10, 54 14, 54 22 C54 29, 50 42, 32 54 Z" fill="#e03c4c" stroke="#0b0a0c" stroke-width="3.8" stroke-linejoin="round"/>
      </svg>`;
    case 'melee_power':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g stroke="#0b0a0c" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
          <path d="M18 46 L46 18 L52 12 L48 22 L22 50 Z" fill="#f08646"/>
          <line x1="18" y1="36" x2="28" y2="46" stroke-width="5"/>
          <line x1="14" y1="50" x2="22" y2="42" stroke="#ffd24d" stroke-width="4.5"/>
        </g>
      </svg>`;
    case 'ranged_power':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g stroke="#0b0a0c" stroke-width="3.6" fill="none" stroke-linecap="round">
          <circle cx="32" cy="32" r="19" fill="#2c3e52"/>
          <circle cx="32" cy="32" r="11" fill="#5cb8ff"/>
          <circle cx="32" cy="32" r="4" fill="#ffffff"/>
          <line x1="32" y1="7" x2="32" y2="17"/>
          <line x1="32" y1="47" x2="32" y2="57"/>
          <line x1="7" y1="32" x2="17" y2="32"/>
          <line x1="47" y1="32" x2="57" y2="32"/>
        </g>
      </svg>`;
    case 'swift_legs':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g stroke="#0b0a0c" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
          <path d="M18 18 L34 18 L34 34 L50 38 C53 39, 54 46, 48 48 L18 48 Z" fill="#5ce063"/>
          <line x1="8" y1="28" x2="16" y2="28" stroke="#ffffff" stroke-width="3.2"/>
          <line x1="6" y1="37" x2="15" y2="37" stroke="#ffffff" stroke-width="3.2"/>
        </g>
      </svg>`;
    case 'shard_magnet':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g stroke="#0b0a0c" stroke-width="3.6" stroke-linejoin="round">
          <path d="M16 14 L26 14 L26 32 C26 38, 38 38, 38 32 L38 14 L48 14 L48 32 C48 49, 16 49, 16 32 Z" fill="#e03c4c"/>
          <rect x="16" y="14" width="10" height="9" fill="#f2ead8"/>
          <rect x="38" y="14" width="10" height="9" fill="#f2ead8"/>
        </g>
      </svg>`;
    case 'piercing_shots':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g stroke="#0b0a0c" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
          <line x1="10" y1="32" x2="48" y2="32" stroke="#b478ff" stroke-width="7"/>
          <polygon points="40,18 57,32 40,46 44,32" fill="#e3c9ff"/>
        </g>
      </svg>`;
    case 'all_damage':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <path d="M32 8 L39 23 L56 20 L45 34 L54 48 L37 44 L32 58 L27 44 L10 48 L19 34 L8 20 L25 23 Z" fill="#ff5e6c" stroke="#0b0a0c" stroke-width="3.6" stroke-linejoin="round"/>
      </svg>`;
    case 'heal_potion':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g stroke="#0b0a0c" stroke-width="3.5" stroke-linejoin="round">
          <rect x="25" y="10" width="14" height="8" rx="2" fill="#c9a578"/>
          <path d="M26 18 L38 18 L38 25 L50 38 C53 43, 49 54, 41 54 L23 54 C15 54, 11 43, 14 38 L26 25 Z" fill="#4cc952"/>
          <rect x="28.5" y="34" width="7" height="14" rx="1.5" fill="#ffffff" stroke="none"/>
          <rect x="25" y="37.5" width="14" height="7" rx="1.5" fill="#ffffff" stroke="none"/>
        </g>
      </svg>`;
    case 'reach_boost':
      return `<svg viewBox="0 0 64 64" class="card-svg" aria-hidden="true">
        <g stroke="#0b0a0c" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
          <polygon points="10,32 24,20 24,27 40,27 40,20 54,32 40,44 40,37 24,37 24,44" fill="#75d6ff"/>
        </g>
      </svg>`;
  }
}
