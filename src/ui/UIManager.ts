import {
  GameState,
  HudSnapshot,
  RunStats,
  ShopOffer,
  WeaponInstance,
} from '../core/types';
import { PLAYER_CONFIG, TIER_COLORS } from '../data/config';
import { STRINGS } from '../data/strings';
import { UPGRADE_BY_ID } from '../data/upgrades';
import { WEAPONS, getWeaponStatLines } from '../data/weapons';
import { getUpgradeIconSvg, getWeaponIconSvg } from './WeaponIcons';

export interface UICallbacks {
  onStartGame: () => void;
  onRestartGame: () => void;
  onPauseToggle: () => void;
  onResumeGame: () => void;
  onMuteToggle: () => boolean;
  onDashPress: () => void;
  onBuyOffer: (offerId: string) => void;
  onRerollShop: () => void;
  onSellWeapon: (uid: number) => void;
  onStartNextWave: () => void;
}

const DASH_RING_CIRCUMFERENCE = 2 * Math.PI * 39;
const XP_RING_CIRCUMFERENCE = 2 * Math.PI * 27;

export class UIManager {
  private readonly hudEl: HTMLElement;
  private readonly startScreenEl: HTMLElement;
  private readonly upgradeScreenEl: HTMLElement;
  private readonly pauseScreenEl: HTMLElement;
  private readonly gameOverScreenEl: HTMLElement;

  private readonly hpFillEl: HTMLElement;
  private readonly hpTextEl: HTMLElement;
  private readonly xpRingEl: SVGCircleElement;
  private readonly levelOrbEl: HTMLElement;
  private readonly levelTextEl: HTMLElement;
  private readonly shardsEl: HTMLElement;
  private readonly killsEl: HTMLElement;
  private readonly waveCrestEl: HTMLElement;
  private readonly waveLabelEl: HTMLElement;
  private readonly waveTimerEl: HTMLElement;

  private readonly dashBtnEl: HTMLButtonElement;
  private readonly dashRingEl: SVGCircleElement;
  private readonly soundOnIconEl: HTMLElement;
  private readonly soundOffIconEl: HTMLElement;
  private readonly startMuteBtnEl: HTMLButtonElement;
  private readonly fsEnterIconEl: HTMLElement;
  private readonly fsExitIconEl: HTMLElement;

  private readonly waveBannerEl: HTMLElement;
  private readonly waveBannerTextEl: HTMLElement;

  // Shop elements
  private readonly shopTitleEl: HTMLElement;
  private readonly shopSubtitleEl: HTMLElement;
  private readonly shopShardsEl: HTMLElement;
  private readonly shopWeaponsLabelEl: HTMLElement;
  private readonly shopWeaponSlotsEl: HTMLElement;
  private readonly shopCardsEl: HTMLElement;
  private readonly rerollBtnEl: HTMLButtonElement;
  private readonly nextWaveBtnEl: HTMLButtonElement;

  // Game over elements
  private readonly statWaveEl: HTMLElement;
  private readonly statTimeEl: HTMLElement;
  private readonly statKillsEl: HTMLElement;
  private readonly statLevelEl: HTMLElement;
  private readonly gameOverWeaponsEl: HTMLElement;

  private readonly callbacks: UICallbacks;
  private currentOffers: ShopOffer[] = [];
  private bannerTimeoutId: number | null = null;
  private levelPopTimeoutId: number | null = null;

  // Cached HUD state
  private lastHpText = '';
  private lastLevel = -1;
  private lastWave = -1;
  private lastTimerSecs = -1;
  private lastKills = -1;
  private lastShards = -1;

  constructor(callbacks: UICallbacks) {
    this.callbacks = callbacks;

    this.hudEl = this.mustGet('hud-overlay');
    this.startScreenEl = this.mustGet('screen-start');
    this.upgradeScreenEl = this.mustGet('screen-upgrade');
    this.pauseScreenEl = this.mustGet('screen-pause');
    this.gameOverScreenEl = this.mustGet('screen-gameover');

    this.hpFillEl = this.mustGet('hud-hp-fill');
    this.hpTextEl = this.mustGet('hud-hp-text');
    this.xpRingEl = this.mustGet('hud-xp-ring') as unknown as SVGCircleElement;
    this.levelOrbEl = this.mustGet('hud-level-orb');
    this.levelTextEl = this.mustGet('hud-level-text');
    this.shardsEl = this.mustGet('hud-shards');
    this.killsEl = this.mustGet('hud-kills');
    this.waveCrestEl = this.mustGet('hud-wave-crest');
    this.waveLabelEl = this.mustGet('hud-wave-label');
    this.waveTimerEl = this.mustGet('hud-wave-timer');

    this.dashBtnEl = this.mustGet('btn-dash') as HTMLButtonElement;
    this.dashRingEl = this.mustGet('dash-ring-progress') as unknown as SVGCircleElement;
    this.soundOnIconEl = this.mustGet('icon-sound-on');
    this.soundOffIconEl = this.mustGet('icon-sound-off');
    this.startMuteBtnEl = this.mustGet('btn-start-mute') as HTMLButtonElement;
    this.fsEnterIconEl = this.mustGet('icon-fs-enter');
    this.fsExitIconEl = this.mustGet('icon-fs-exit');

    this.waveBannerEl = this.mustGet('wave-banner');
    this.waveBannerTextEl = this.mustGet('wave-banner-text');

    this.shopTitleEl = this.mustGet('shop-title');
    this.shopSubtitleEl = this.mustGet('shop-subtitle');
    this.shopShardsEl = this.mustGet('shop-shards');
    this.shopWeaponsLabelEl = this.mustGet('shop-weapons-label');
    this.shopWeaponSlotsEl = this.mustGet('shop-weapon-slots');
    this.shopCardsEl = this.mustGet('shop-cards');
    this.rerollBtnEl = this.mustGet('btn-reroll') as HTMLButtonElement;
    this.nextWaveBtnEl = this.mustGet('btn-next-wave') as HTMLButtonElement;

    this.statWaveEl = this.mustGet('stat-wave');
    this.statTimeEl = this.mustGet('stat-time');
    this.statKillsEl = this.mustGet('stat-kills');
    this.statLevelEl = this.mustGet('stat-level');
    this.gameOverWeaponsEl = this.mustGet('gameover-weapons');

    this.dashRingEl.style.strokeDasharray = `${DASH_RING_CIRCUMFERENCE}`;
    this.dashRingEl.style.strokeDashoffset = '0';

    this.xpRingEl.style.strokeDasharray = `${XP_RING_CIRCUMFERENCE}`;
    this.xpRingEl.style.strokeDashoffset = `${XP_RING_CIRCUMFERENCE}`;

    this.applyStaticStrings();
    this.bindButtons();
  }

  private mustGet(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required UI element #${id}`);
    }
    return el;
  }

  private applyStaticStrings(): void {
    document.title = STRINGS.meta.title;
    this.mustGet('start-title').textContent = STRINGS.start.title;
    this.mustGet('btn-start').textContent = STRINGS.start.play;
    this.startMuteBtnEl.textContent = STRINGS.start.soundOn;
    this.mustGet('btn-start-fullscreen').textContent = STRINGS.start.fullscreen;

    this.shopTitleEl.textContent = STRINGS.shop.title;
    this.mustGet('pause-title').textContent = STRINGS.pause.title;
    this.mustGet('btn-resume').textContent = STRINGS.pause.resume;
    this.mustGet('btn-pause-restart').textContent = STRINGS.pause.restart;

    this.mustGet('gameover-title').textContent = STRINGS.gameOver.title;
    this.mustGet('stat-wave-label').textContent = STRINGS.gameOver.statWave;
    this.mustGet('stat-time-label').textContent = STRINGS.gameOver.statTime;
    this.mustGet('stat-kills-label').textContent = STRINGS.gameOver.statKills;
    this.mustGet('stat-level-label').textContent = STRINGS.gameOver.statLevel;
    this.mustGet('btn-retry').textContent = STRINGS.gameOver.retry;
    this.mustGet('portrait-hint-text').textContent = STRINGS.portraitHint;
  }

  public resetHudState(): void {
    this.lastHpText = '';
    this.lastLevel = -1;
    this.lastWave = -1;
    this.lastTimerSecs = -1;
    this.lastKills = -1;
    this.lastShards = -1;
    this.xpRingEl.style.strokeDashoffset = `${XP_RING_CIRCUMFERENCE}`;
  }

  private bindButtons(): void {
    this.mustGet('btn-start').addEventListener('click', () => {
      this.callbacks.onStartGame();
    });

    this.mustGet('btn-retry').addEventListener('click', () => {
      this.callbacks.onRestartGame();
    });

    this.mustGet('btn-pause').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onPauseToggle();
    });

    this.mustGet('btn-resume').addEventListener('click', () => {
      this.callbacks.onResumeGame();
    });

    this.mustGet('btn-pause-restart').addEventListener('click', () => {
      this.callbacks.onRestartGame();
    });

    const handleMute = (e: Event) => {
      e.stopPropagation();
      const muted = this.callbacks.onMuteToggle();
      this.syncMuteUI(muted);
    };
    this.mustGet('btn-mute').addEventListener('click', handleMute);
    this.startMuteBtnEl.addEventListener('click', handleMute);

    const toggleFullscreen = (e: Event) => {
      e.stopPropagation();
      const doc = document as Document & {
        webkitFullscreenElement?: Element;
        webkitExitFullscreen?: () => Promise<void>;
      };
      const root = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      const isFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      if (!isFs) {
        if (root.requestFullscreen) {
          void root.requestFullscreen().catch(() => undefined);
        } else if (root.webkitRequestFullscreen) {
          void root.webkitRequestFullscreen();
        }
      } else {
        if (doc.exitFullscreen) {
          void doc.exitFullscreen().catch(() => undefined);
        } else if (doc.webkitExitFullscreen) {
          void doc.webkitExitFullscreen();
        }
      }
    };

    this.mustGet('btn-fullscreen').addEventListener('click', toggleFullscreen);
    this.mustGet('btn-start-fullscreen').addEventListener('click', toggleFullscreen);

    const syncFsIcons = () => {
      const isFs = Boolean(
        document.fullscreenElement ||
          (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement
      );
      this.fsEnterIconEl.classList.toggle('hidden', isFs);
      this.fsExitIconEl.classList.toggle('hidden', !isFs);
    };
    document.addEventListener('fullscreenchange', syncFsIcons);
    document.addEventListener('webkitfullscreenchange', syncFsIcons);

    this.dashBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onDashPress();
    });

    this.rerollBtnEl.addEventListener('click', () => {
      this.callbacks.onRerollShop();
    });

    this.nextWaveBtnEl.addEventListener('click', () => {
      this.callbacks.onStartNextWave();
    });
  }

  private syncMuteUI(muted: boolean): void {
    this.soundOnIconEl.classList.toggle('hidden', muted);
    this.soundOffIconEl.classList.toggle('hidden', !muted);
    this.startMuteBtnEl.textContent = muted ? STRINGS.start.soundOff : STRINGS.start.soundOn;
  }

  public setState(state: GameState): void {
    this.startScreenEl.classList.toggle('hidden', state !== 'MENU');
    this.hudEl.classList.toggle('hidden', state !== 'PLAYING' && state !== 'WAVE_CLEAR');
    this.upgradeScreenEl.classList.toggle('hidden', state !== 'UPGRADE');
    this.pauseScreenEl.classList.toggle('hidden', state !== 'PAUSED');
    this.gameOverScreenEl.classList.toggle('hidden', state !== 'GAMEOVER');

    if (state !== 'PLAYING' && state !== 'WAVE_CLEAR') {
      this.hideWaveBanner();
    }
  }

  /**
   * Subtle pulse directly on the top Wave Shield badge on wave start — ZERO duplicate text below it!
   */
  public showWaveBanner(_waveNumber: number): void {
    this.hideWaveBanner();
    this.waveCrestEl.classList.remove('wave-pulse');
    void this.waveCrestEl.offsetWidth;
    this.waveCrestEl.classList.add('wave-pulse');
  }

  /**
   * Brief victory pill far from the top counter while shards magnetize in during wave clear.
   */
  public showWaveClearBanner(waveNumber: number): void {
    this.waveBannerTextEl.textContent = STRINGS.hud.waveCleared(waveNumber);
    this.waveBannerEl.classList.remove('hidden', 'fade-out');
    void this.waveBannerEl.offsetWidth;
    this.waveBannerEl.classList.add('show');

    if (this.bannerTimeoutId !== null) {
      window.clearTimeout(this.bannerTimeoutId);
    }
    this.bannerTimeoutId = window.setTimeout(() => {
      this.waveBannerEl.classList.remove('show');
      this.waveBannerEl.classList.add('fade-out');
    }, 1100);
  }

  private hideWaveBanner(): void {
    if (this.bannerTimeoutId !== null) {
      window.clearTimeout(this.bannerTimeoutId);
      this.bannerTimeoutId = null;
    }
    this.waveBannerEl.classList.add('hidden');
    this.waveBannerEl.classList.remove('show', 'fade-out');
  }

  public updateHud(snapshot: HudSnapshot): void {
    const curHp = Math.ceil(snapshot.hp);
    const maxHp = Math.max(1, Math.round(snapshot.maxHp));
    const hpRatio = Math.max(0, Math.min(1, snapshot.hp / maxHp));
    this.hpFillEl.style.width = `${(hpRatio * 100).toFixed(1)}%`;

    const hpText = `${curHp} / ${maxHp}`;
    if (hpText !== this.lastHpText) {
      this.hpTextEl.textContent = hpText;
      this.lastHpText = hpText;
    }

    // Update Circular Glowing XP Ring around the Level Orb
    const xpRatio = Math.max(0, Math.min(1, snapshot.xp / Math.max(1, snapshot.xpToNext)));
    const xpOffset = XP_RING_CIRCUMFERENCE * (1 - xpRatio);
    this.xpRingEl.style.strokeDashoffset = `${xpOffset.toFixed(1)}`;

    if (snapshot.level !== this.lastLevel) {
      const gained = this.lastLevel > 0 && snapshot.level > this.lastLevel;
      this.levelTextEl.textContent = `${snapshot.level}`;
      this.lastLevel = snapshot.level;
      if (gained) {
        this.levelOrbEl.classList.add('level-pop');
        if (this.levelPopTimeoutId !== null) {
          window.clearTimeout(this.levelPopTimeoutId);
        }
        this.levelPopTimeoutId = window.setTimeout(() => {
          this.levelOrbEl.classList.remove('level-pop');
        }, 380);
      }
    }

    if (snapshot.wave !== this.lastWave) {
      this.waveLabelEl.textContent = STRINGS.hud.wave(snapshot.wave);
      this.lastWave = snapshot.wave;
    }

    const secs = Math.max(0, Math.ceil(snapshot.waveTimeRemaining));
    if (secs !== this.lastTimerSecs) {
      this.waveTimerEl.textContent = `${secs}`;
      this.waveTimerEl.classList.toggle('urgent', secs > 0 && secs <= 5);
      this.lastTimerSecs = secs;
    }

    if (snapshot.kills !== this.lastKills) {
      this.killsEl.textContent = `${snapshot.kills}`;
      this.lastKills = snapshot.kills;
    }

    if (snapshot.shards !== this.lastShards) {
      this.shardsEl.textContent = `${snapshot.shards}`;
      this.lastShards = snapshot.shards;
    }

    const dashOffset = DASH_RING_CIRCUMFERENCE * (1 - snapshot.dashCooldownRatio);
    this.dashRingEl.style.strokeDashoffset = `${dashOffset.toFixed(1)}`;
    this.dashBtnEl.classList.toggle('ready', snapshot.dashCooldownRatio >= 0.999);
    this.dashBtnEl.classList.toggle('active', snapshot.isDashing);
  }

  /**
   * Renders the Fungal Depths Between-Wave Shop:
   * Charcoal-purple cards (#1a1621), rarity top sheen, prominent dedicated 2D PNG icon box
   * on EVERY weapon & upgrade card, equipped 6-slot real-sprite strip, and Reroll/Next Wave controls.
   */
  public renderShop(
    clearedWave: number,
    shards: number,
    rerollCost: number,
    weapons: readonly WeaponInstance[],
    offers: ShopOffer[]
  ): void {
    this.currentOffers = offers;
    this.shopSubtitleEl.textContent = STRINGS.shop.waveCleared(clearedWave);
    this.shopShardsEl.textContent = `${shards}`;
    this.shopWeaponsLabelEl.textContent = STRINGS.shop.weaponsCount(
      weapons.length,
      PLAYER_CONFIG.maxWeapons
    );

    this.rerollBtnEl.textContent = STRINGS.shop.reroll(rerollCost);
    this.rerollBtnEl.disabled = shards < rerollCost;
    this.nextWaveBtnEl.textContent = STRINGS.shop.nextWave(clearedWave + 1);

    // 1. Render 6-slot equipped weapon bar using real 2D weapon sprites
    this.shopWeaponSlotsEl.innerHTML = '';
    for (let i = 0; i < PLAYER_CONFIG.maxWeapons; i++) {
      const w = weapons[i];
      if (w) {
        const def = WEAPONS[w.weaponId];
        const tierColor = TIER_COLORS[Math.max(0, Math.min(3, w.tier - 1))];
        const refund = Math.max(8, Math.round(def.baseCost * w.tier * 0.55));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'weapon-slot-box filled';
        btn.style.setProperty('--tier-color', tierColor);
        btn.title =
          weapons.length > 1
            ? `${def.name} (${STRINGS.shop.tierLabel(w.tier)}) — ${STRINGS.shop.sellHint(refund)}`
            : `${def.name} (${STRINGS.shop.tierLabel(w.tier)})`;
        btn.innerHTML = `${getWeaponIconSvg(w.weaponId, 'slot')}<span class="slot-tier-dot" dir="ltr">${w.tier}</span>`;
        if (weapons.length > 1) {
          btn.addEventListener('click', () => {
            this.callbacks.onSellWeapon(w.uid);
          });
        }
        this.shopWeaponSlotsEl.appendChild(btn);
      } else {
        const empty = document.createElement('div');
        empty.className = 'weapon-slot-box empty';
        this.shopWeaponSlotsEl.appendChild(empty);
      }
    }

    // 2. Render 4 Fungal Depths shop cards with prominent real 2D sprite icon boxes
    const slotsFull = weapons.length >= PLAYER_CONFIG.maxWeapons;
    this.shopCardsEl.innerHTML = '';

    offers.forEach((offer) => {
      const card = document.createElement('div');
      card.className = `shop-card${offer.purchased ? ' purchased' : ''}`;
      card.setAttribute('role', 'listitem');

      const canAfford = shards >= offer.cost;

      if (offer.kind === 'weapon') {
        const def = WEAPONS[offer.weaponId];
        const tierColor = TIER_COLORS[Math.max(0, Math.min(3, offer.tier - 1))];
        const stats = getWeaponStatLines(offer.weaponId, offer.tier);
        const mergeTarget =
          offer.tier < 4
            ? weapons.find((w) => w.weaponId === offer.weaponId && w.tier === offer.tier)
            : undefined;
        const canAcquire = !slotsFull || Boolean(mergeTarget);
        const kindText = def.kind === 'melee' ? STRINGS.shop.meleeTag : STRINGS.shop.rangedTag;

        let btnLabel: string;
        let isMergeAction = false;
        if (offer.purchased) {
          btnLabel = STRINGS.shop.bought;
        } else if (!canAcquire) {
          btnLabel = STRINGS.shop.slotsFull;
        } else if (slotsFull && mergeTarget) {
          btnLabel = STRINGS.shop.mergeBuy(offer.tier + 1, offer.cost);
          isMergeAction = true;
        } else {
          btnLabel = STRINGS.shop.buy(offer.cost);
        }

        const statsHtml = stats
          .map((s) => `<div class="card-stat-line ${s.kind}">${this.wrapLtrNumbers(s.text)}</div>`)
          .join('');

        card.style.setProperty('--card-accent', tierColor);
        card.innerHTML = `
          <div>
            <div class="card-head">
              <div class="card-icon-box">${getWeaponIconSvg(offer.weaponId, 'card')}</div>
              <div class="card-title-col">
                <div class="card-name">${def.name}</div>
                <div class="card-tag">${kindText} · ${STRINGS.shop.tierLabel(offer.tier)}</div>
              </div>
            </div>
            <div class="card-stats" style="margin-top: 8px;">${statsHtml}</div>
          </div>
          <button
            type="button"
            class="card-buy-btn${isMergeAction ? ' merge-btn' : ''}"
            ${offer.purchased || !canAfford || !canAcquire ? 'disabled' : ''}
          >${btnLabel}</button>
        `;

        const btn = card.querySelector('.card-buy-btn') as HTMLButtonElement;
        btn.addEventListener('click', () => {
          this.callbacks.onBuyOffer(offer.offerId);
        });
      } else {
        const up = UPGRADE_BY_ID[offer.upgradeId];
        const statsHtml = up.stats
          .map((s) => `<div class="card-stat-line ${s.kind}">${this.wrapLtrNumbers(s.text)}</div>`)
          .join('');

        const btnLabel = offer.purchased ? STRINGS.shop.bought : STRINGS.shop.buy(offer.cost);

        card.style.setProperty('--card-accent', up.accentColor);
        card.innerHTML = `
          <div>
            <div class="card-head">
              <div class="card-icon-box">${getUpgradeIconSvg(offer.upgradeId)}</div>
              <div class="card-title-col">
                <div class="card-name">${up.name}</div>
                <div class="card-tag">${STRINGS.shop.upgradeTag}</div>
              </div>
            </div>
            <div class="card-stats" style="margin-top: 8px;">${statsHtml}</div>
          </div>
          <button
            type="button"
            class="card-buy-btn"
            ${offer.purchased || !canAfford ? 'disabled' : ''}
          >${btnLabel}</button>
        `;

        const btn = card.querySelector('.card-buy-btn') as HTMLButtonElement;
        btn.addEventListener('click', () => {
          this.callbacks.onBuyOffer(offer.offerId);
        });
      }

      this.shopCardsEl.appendChild(card);
    });
  }

  public pickOfferByIndex(index: number): void {
    const offer = this.currentOffers[index];
    if (!offer || offer.purchased) return;
    this.callbacks.onBuyOffer(offer.offerId);
  }

  public showGameOver(stats: RunStats): void {
    this.statWaveEl.textContent = `${stats.wave}`;
    this.statTimeEl.textContent = this.formatClock(Math.floor(stats.timeSurvived));
    this.statKillsEl.textContent = `${stats.kills}`;
    this.statLevelEl.textContent = `${stats.level}`;

    this.gameOverWeaponsEl.innerHTML = '';
    for (let i = 0; i < stats.weapons.length; i++) {
      const w = stats.weapons[i];
      const tierColor = TIER_COLORS[Math.max(0, Math.min(3, w.tier - 1))];
      const box = document.createElement('div');
      box.className = 'weapon-slot-box filled';
      box.style.setProperty('--tier-color', tierColor);
      box.title = `${WEAPONS[w.weaponId].name} (${STRINGS.shop.tierLabel(w.tier)})`;
      box.innerHTML = `${getWeaponIconSvg(w.weaponId, 'slot')}<span class="slot-tier-dot" dir="ltr">${w.tier}</span>`;
      this.gameOverWeaponsEl.appendChild(box);
    }
  }

  /**
   * Ensures signed numbers like +15% or -5% stay cleanly formatted LTR inside Arabic RTL text.
   */
  private wrapLtrNumbers(text: string): string {
    return text.replace(/([+-]?\d+(?:\.\d+)?%?)/g, '<span dir="ltr">$1</span>');
  }

  private formatClock(totalSeconds: number): string {
    const clamped = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }
}
