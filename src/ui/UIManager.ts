import {
  ActivePowerUpBadge,
  GameSettings,
  GameState,
  HeroId,
  HudSnapshot,
  MetaProgressionState,
  MetaUpgradeId,
  PlayerLoadout,
  RunStats,
  ShopOffer,
  StarterWeaponId,
  WeaponInstance,
} from '../core/types';
import { PALETTE, PLAYER_CONFIG, TIER_COLORS } from '../data/config';
import { HEROES, HERO_IDS, STARTER_WEAPONS } from '../data/heroes';
import { isRtl, t } from '../data/i18n';
import { META_UPGRADES, getMetaUpgradeNextCost } from '../data/metaUpgrades';
import { UPGRADE_BY_ID, getUpgradeLocalized } from '../data/upgrades';
import { WEAPONS, getWeaponDisplayName, getWeaponStatLines } from '../data/weapons';
import { NetworkStatus } from '../systems/NetworkSystem';
import {
  UI_SVG,
  getGoldenSporeImg,
  getHeroPortraitMarkup,
  getMetaUpgradeSvg,
} from './UiIcons';
import { getUpgradeIconSvg, getWeaponIconSvg } from './WeaponIcons';

export interface UICallbacks {
  onStartSoloRun: (loadout: PlayerLoadout) => void;
  onRestartGame: () => void;
  onReturnToMenu: () => void;
  onPauseToggle: () => void;
  onResumeGame: () => void;
  onDashPress: () => void;
  onBuyOffer: (offerId: string) => void;
  onRerollShop: () => void;
  onSellWeapon: (uid: number) => void;
  onStartNextWave: () => void;
  // 2-Player Co-op Lobby & Disconnect callbacks
  onCoopCreateRoom: () => void;
  onCoopJoinRoom: (code: string) => void;
  onCoopStartRun: () => void;
  onCoopCancelLobby: () => void;
  onCoopLoadoutChange: (loadout: PlayerLoadout) => void;
  onDisconnectContinueSolo: () => void;
  onDisconnectBackToMenu: () => void;
  // v0.9 Settings, Meta-Progression & Loadout callbacks
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onBuyMetaUpgrade: (id: MetaUpgradeId) => void;
  onUnlockHero: (id: HeroId) => void;
  onSelectLoadout: (loadout: PlayerLoadout) => void;
  onUiClick: () => void;
}

const DASH_RING_CIRCUMFERENCE = 2 * Math.PI * 39;
const XP_RING_CIRCUMFERENCE = 2 * Math.PI * 28;
const PU_RING_CIRCUMFERENCE = 2 * Math.PI * 14;

export class UIManager {
  private readonly hudEl: HTMLElement;
  private readonly controlsLayerEl: HTMLElement;
  private readonly startScreenEl: HTMLElement;
  private readonly loadoutScreenEl: HTMLElement;
  private readonly metaScreenEl: HTMLElement;
  private readonly settingsScreenEl: HTMLElement;
  private readonly coopLobbyEl: HTMLElement;
  private readonly coopPlaqueEl: HTMLElement;
  private readonly disconnectScreenEl: HTMLElement;
  private readonly upgradeScreenEl: HTMLElement;
  private readonly pauseScreenEl: HTMLElement;
  private readonly confirmLeaveScreenEl: HTMLElement;
  private readonly gameOverScreenEl: HTMLElement;

  // HUD elements
  private readonly hpFillEl: HTMLElement;
  private readonly hpTextEl: HTMLElement;
  private readonly xpRingEl: SVGCircleElement;
  private readonly levelOrbEl: HTMLElement;
  private readonly levelTextEl: HTMLElement;
  private readonly shardsEl: HTMLElement;
  private readonly killsEl: HTMLElement;
  private readonly reviveBadgeEl: HTMLElement;
  private readonly revivesEl: HTMLElement;
  private readonly powerUpsEl: HTMLElement;
  private readonly teammateWrapEl: HTMLElement;
  private readonly teammateDotEl: HTMLElement;
  private readonly teammateFillEl: HTMLElement;
  private readonly teammateTextEl: HTMLElement;
  private readonly waveCrestEl: HTMLElement;
  private readonly waveLabelEl: HTMLElement;
  private readonly waveTimerEl: HTMLElement;
  private readonly bossBarEl: HTMLElement;
  private readonly bossNameEl: HTMLElement;
  private readonly bossHpTextEl: HTMLElement;
  private readonly bossHpFillEl: HTMLElement;
  private readonly fpsEl: HTMLElement;

  private readonly dashBtnEl: HTMLButtonElement;
  private readonly dashRingEl: SVGCircleElement;
  private readonly fsEnterIconEl: HTMLElement;
  private readonly fsExitIconEl: HTMLElement;

  // Settings elements
  private readonly langArBtnEl: HTMLButtonElement;
  private readonly langEnBtnEl: HTMLButtonElement;
  private readonly musicSliderEl: HTMLInputElement;
  private readonly sfxSliderEl: HTMLInputElement;
  private readonly musicValEl: HTMLElement;
  private readonly sfxValEl: HTMLElement;
  private readonly joyFreeBtnEl: HTMLButtonElement;
  private readonly joyFixedBtnEl: HTMLButtonElement;
  private readonly touchNormalBtnEl: HTMLButtonElement;
  private readonly touchLargeBtnEl: HTMLButtonElement;
  private readonly togShakeBtnEl: HTMLButtonElement;
  private readonly togVibeBtnEl: HTMLButtonElement;
  private readonly togDmgBtnEl: HTMLButtonElement;
  private readonly togFpsBtnEl: HTMLButtonElement;

  // Meta & Loadout elements
  private readonly menuSporesChipEl: HTMLElement;
  private readonly metaSporesValEl: HTMLElement;
  private readonly metaGridEl: HTMLElement;
  private readonly loadoutSporesValEl: HTMLElement;
  private readonly loadoutHeroesGridEl: HTMLElement;
  private readonly loadoutWeaponsGridEl: HTMLElement;

  // Co-op lobby elements
  private readonly coopChoiceViewEl: HTMLElement;
  private readonly coopHostViewEl: HTMLElement;
  private readonly coopGuestViewEl: HTMLElement;
  private readonly coopRoomCodeEl: HTMLElement;
  private readonly coopCopyBtnEl: HTMLButtonElement;
  private readonly coopHostStatusEl: HTMLElement;
  private readonly coopStartBtnEl: HTMLButtonElement;
  private readonly coopCodeInputEl: HTMLInputElement;
  private readonly coopGuestStatusEl: HTMLElement;
  private readonly coopHostLoadoutEl: HTMLElement;
  private readonly coopGuestLoadoutEl: HTMLElement;
  private readonly coopHostFriendPickEl: HTMLElement;
  private readonly coopGuestFriendPickEl: HTMLElement;

  // Shop elements
  private readonly shopTitleEl: HTMLElement;
  private readonly shopCoopStatusEl: HTMLElement;
  private readonly shopShardsEl: HTMLElement;
  private readonly shopWeaponsLabelEl: HTMLElement;
  private readonly shopWeaponSlotsEl: HTMLElement;
  private readonly shopCardsEl: HTMLElement;
  private readonly rerollBtnEl: HTMLButtonElement;
  private readonly nextWaveBtnEl: HTMLButtonElement;

  // Pause & confirm elements
  private readonly pauseRestartBtnEl: HTMLButtonElement;
  private readonly confirmLeaveBodyEl: HTMLElement;

  // Game over elements
  private readonly goSporesEarnedEl: HTMLElement;
  private readonly goSporesTotalEl: HTMLElement;
  private readonly statWaveEl: HTMLElement;
  private readonly statTimeEl: HTMLElement;
  private readonly statKillsEl: HTMLElement;
  private readonly statLevelEl: HTMLElement;
  private readonly gameOverWeaponsEl: HTMLElement;
  private readonly retryBtnEl: HTMLButtonElement;

  private readonly callbacks: UICallbacks;
  private currentOffers: ShopOffer[] = [];
  private levelPopTimeoutId: number | null = null;
  private copyResetTimeoutId: number | null = null;

  private settingsState: GameSettings | null = null;
  private metaState: MetaProgressionState | null = null;
  private friendLoadout: PlayerLoadout | null = null;
  private lastNetRole: 'solo' | 'host' | 'guest' = 'solo';
  private lastNetStatus: NetworkStatus = 'idle';
  private lastNetCode = '';
  private isCoopPauseContext = false;

  // Modal visibility flags
  private coopLobbyOpen = false;
  private loadoutOpen = false;
  private metaOpen = false;
  private settingsOpen = false;
  private confirmLeaveOpen = false;
  private coopModeView: 'choice' | 'host' | 'guest' = 'choice';

  // Cached HUD state
  private lastHpText = '';
  private lastLevel = -1;
  private lastWave = -1;
  private lastTimerText = '';
  private lastKills = -1;
  private lastShards = -1;
  private lastRevives = -1;
  private lastFps = -1;
  private lastBossKey = '';
  private lastPowerUpKey = '';
  private lastTeammateKey = '';

  constructor(callbacks: UICallbacks) {
    this.callbacks = callbacks;

    this.hudEl = this.mustGet('hud-overlay');
    this.controlsLayerEl = this.mustGet('controls-layer');
    this.startScreenEl = this.mustGet('screen-start');
    this.loadoutScreenEl = this.mustGet('screen-loadout');
    this.metaScreenEl = this.mustGet('screen-meta');
    this.settingsScreenEl = this.mustGet('screen-settings');
    this.coopLobbyEl = this.mustGet('screen-coop-lobby');
    this.coopPlaqueEl = this.mustGet('coop-plaque');
    this.disconnectScreenEl = this.mustGet('screen-disconnect');
    this.upgradeScreenEl = this.mustGet('screen-upgrade');
    this.pauseScreenEl = this.mustGet('screen-pause');
    this.confirmLeaveScreenEl = this.mustGet('screen-confirm-leave');
    this.gameOverScreenEl = this.mustGet('screen-gameover');

    this.hpFillEl = this.mustGet('hud-hp-fill');
    this.hpTextEl = this.mustGet('hud-hp-text');
    this.xpRingEl = this.mustGet('hud-xp-ring') as unknown as SVGCircleElement;
    this.levelOrbEl = this.mustGet('hud-level-orb');
    this.levelTextEl = this.mustGet('hud-level-text');
    this.shardsEl = this.mustGet('hud-shards');
    this.killsEl = this.mustGet('hud-kills');
    this.reviveBadgeEl = this.mustGet('hud-revive-badge');
    this.revivesEl = this.mustGet('hud-revives');
    this.powerUpsEl = this.mustGet('hud-powerups');
    this.teammateWrapEl = this.mustGet('hud-teammate');
    this.teammateDotEl = this.mustGet('hud-teammate-dot');
    this.teammateFillEl = this.mustGet('hud-teammate-fill');
    this.teammateTextEl = this.mustGet('hud-teammate-text');
    this.waveCrestEl = this.mustGet('hud-wave-crest');
    this.waveLabelEl = this.mustGet('hud-wave-label');
    this.waveTimerEl = this.mustGet('hud-wave-timer');
    this.bossBarEl = this.mustGet('hud-boss-bar');
    this.bossNameEl = this.mustGet('hud-boss-name');
    this.bossHpTextEl = this.mustGet('hud-boss-hp-text');
    this.bossHpFillEl = this.mustGet('hud-boss-hp-fill');
    this.fpsEl = this.mustGet('hud-fps');

    this.dashBtnEl = this.mustGet('btn-dash') as HTMLButtonElement;
    this.dashRingEl = this.mustGet('dash-ring-progress') as unknown as SVGCircleElement;
    this.fsEnterIconEl = this.mustGet('icon-fs-enter');
    this.fsExitIconEl = this.mustGet('icon-fs-exit');

    this.langArBtnEl = this.mustGet('btn-lang-ar') as HTMLButtonElement;
    this.langEnBtnEl = this.mustGet('btn-lang-en') as HTMLButtonElement;
    this.musicSliderEl = this.mustGet('slider-music') as HTMLInputElement;
    this.sfxSliderEl = this.mustGet('slider-sfx') as HTMLInputElement;
    this.musicValEl = this.mustGet('val-music');
    this.sfxValEl = this.mustGet('val-sfx');
    this.joyFreeBtnEl = this.mustGet('btn-joy-free') as HTMLButtonElement;
    this.joyFixedBtnEl = this.mustGet('btn-joy-fixed') as HTMLButtonElement;
    this.touchNormalBtnEl = this.mustGet('btn-touch-normal') as HTMLButtonElement;
    this.touchLargeBtnEl = this.mustGet('btn-touch-large') as HTMLButtonElement;
    this.togShakeBtnEl = this.mustGet('btn-tog-shake') as HTMLButtonElement;
    this.togVibeBtnEl = this.mustGet('btn-tog-vibe') as HTMLButtonElement;
    this.togDmgBtnEl = this.mustGet('btn-tog-dmg') as HTMLButtonElement;
    this.togFpsBtnEl = this.mustGet('btn-tog-fps') as HTMLButtonElement;

    this.menuSporesChipEl = this.mustGet('menu-spores-chip');
    this.metaSporesValEl = this.mustGet('meta-spores-val');
    this.metaGridEl = this.mustGet('meta-grid');
    this.loadoutSporesValEl = this.mustGet('loadout-spores-val');
    this.loadoutHeroesGridEl = this.mustGet('loadout-heroes-grid');
    this.loadoutWeaponsGridEl = this.mustGet('loadout-weapons-grid');

    this.coopChoiceViewEl = this.mustGet('coop-choice-view');
    this.coopHostViewEl = this.mustGet('coop-host-view');
    this.coopGuestViewEl = this.mustGet('coop-guest-view');
    this.coopRoomCodeEl = this.mustGet('coop-room-code');
    this.coopCopyBtnEl = this.mustGet('btn-coop-copy') as HTMLButtonElement;
    this.coopHostStatusEl = this.mustGet('coop-host-status');
    this.coopStartBtnEl = this.mustGet('btn-coop-start') as HTMLButtonElement;
    this.coopCodeInputEl = this.mustGet('input-coop-code') as HTMLInputElement;
    this.coopGuestStatusEl = this.mustGet('coop-guest-status');
    this.coopHostLoadoutEl = this.mustGet('coop-host-loadout');
    this.coopGuestLoadoutEl = this.mustGet('coop-guest-loadout');
    this.coopHostFriendPickEl = this.mustGet('coop-host-friend-pick');
    this.coopGuestFriendPickEl = this.mustGet('coop-guest-friend-pick');

    this.shopTitleEl = this.mustGet('shop-title');
    this.shopCoopStatusEl = this.mustGet('shop-coop-status');
    this.shopShardsEl = this.mustGet('shop-shards');
    this.shopWeaponsLabelEl = this.mustGet('shop-weapons-label');
    this.shopWeaponSlotsEl = this.mustGet('shop-weapon-slots');
    this.shopCardsEl = this.mustGet('shop-cards');
    this.rerollBtnEl = this.mustGet('btn-reroll') as HTMLButtonElement;
    this.nextWaveBtnEl = this.mustGet('btn-next-wave') as HTMLButtonElement;

    this.pauseRestartBtnEl = this.mustGet('btn-pause-restart') as HTMLButtonElement;
    this.confirmLeaveBodyEl = this.mustGet('confirm-leave-body');

    this.goSporesEarnedEl = this.mustGet('go-spores-earned-val');
    this.goSporesTotalEl = this.mustGet('go-spores-total-val');
    this.statWaveEl = this.mustGet('stat-wave');
    this.statTimeEl = this.mustGet('stat-time');
    this.statKillsEl = this.mustGet('stat-kills');
    this.statLevelEl = this.mustGet('stat-level');
    this.gameOverWeaponsEl = this.mustGet('gameover-weapons');
    this.retryBtnEl = this.mustGet('btn-retry') as HTMLButtonElement;

    this.dashRingEl.style.strokeDasharray = `${DASH_RING_CIRCUMFERENCE}`;
    this.dashRingEl.style.strokeDashoffset = '0';

    this.xpRingEl.style.strokeDasharray = `${XP_RING_CIRCUMFERENCE}`;
    this.xpRingEl.style.strokeDashoffset = `${XP_RING_CIRCUMFERENCE}`;

    this.injectStaticIcons();
    this.applyLocalizedStrings();
    this.bindButtons();
  }

  public get isCoopLobbyOpen(): boolean {
    return this.coopLobbyOpen;
  }

  public get isOverlayModalOpen(): boolean {
    return (
      this.coopLobbyOpen ||
      this.loadoutOpen ||
      this.metaOpen ||
      this.settingsOpen ||
      this.confirmLeaveOpen
    );
  }

  private mustGet(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required UI element #${id}`);
    }
    return el;
  }

  private injectStaticIcons(): void {
    this.mustGet('icon-menu-play').innerHTML = UI_SVG.play;
    this.mustGet('icon-menu-coop').innerHTML = UI_SVG.coop;
    this.mustGet('icon-menu-meta').innerHTML = UI_SVG.upgrades;
    this.mustGet('icon-menu-settings').innerHTML = UI_SVG.settings;
    this.mustGet('icon-set-lang').innerHTML = UI_SVG.language;
    this.mustGet('icon-set-music').innerHTML = UI_SVG.music;
    this.mustGet('icon-set-sfx').innerHTML = UI_SVG.sfx;
    this.mustGet('icon-set-joy').innerHTML = UI_SVG.joystick;
    this.mustGet('icon-set-touch').innerHTML = UI_SVG.touchSize;
    this.mustGet('hud-boss-crown').innerHTML = UI_SVG.bossCrown;
  }

  public applySettings(settings: GameSettings): void {
    this.settingsState = { ...settings };

    // Instant RTL / LTR direction & language switch without reload!
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';

    // Touch controls size scaling & FPS pill visibility
    this.controlsLayerEl.classList.toggle('touch-large', settings.touchSize === 'large');
    this.fpsEl.classList.toggle('hidden', !settings.showFps);

    // Sync Settings modal controls
    this.langArBtnEl.classList.toggle('active', settings.lang === 'ar');
    this.langEnBtnEl.classList.toggle('active', settings.lang === 'en');

    const musicPct = Math.round(settings.musicVolume * 100);
    const sfxPct = Math.round(settings.sfxVolume * 100);
    this.musicSliderEl.value = `${musicPct}`;
    this.sfxSliderEl.value = `${sfxPct}`;
    this.musicValEl.textContent = `${musicPct}%`;
    this.sfxValEl.textContent = `${sfxPct}%`;

    this.joyFreeBtnEl.classList.toggle('active', settings.joystickMode === 'free');
    this.joyFixedBtnEl.classList.toggle('active', settings.joystickMode === 'fixed');
    this.touchNormalBtnEl.classList.toggle('active', settings.touchSize === 'normal');
    this.touchLargeBtnEl.classList.toggle('active', settings.touchSize === 'large');

    this.applyLocalizedStrings();
    this.syncToggleButtons(settings);

    // Refresh dynamic panels so every word updates instantly
    this.lastWave = -1;
    this.lastBossKey = '';
    this.lastHpText = '';
    this.lastTeammateKey = '';
    this.lastPowerUpKey = '';
    if (this.metaState) {
      this.renderMetaGrid();
      this.renderLoadoutScreen();
      this.renderCoopLoadoutPickers();
    }
    this.renderCoopFriendPick();
    if (this.lastNetRole !== 'solo') {
      this.updateCoopNetworkStatus(this.lastNetRole, this.lastNetStatus, this.lastNetCode);
    }
  }

  private syncToggleButtons(s: GameSettings): void {
    const tr = t();
    const applyTog = (btn: HTMLButtonElement, valId: string, active: boolean) => {
      btn.classList.toggle('on', active);
      this.mustGet(valId).textContent = active ? tr.settings.on : tr.settings.off;
    };
    applyTog(this.togShakeBtnEl, 'val-tog-shake', s.screenShake);
    applyTog(this.togVibeBtnEl, 'val-tog-vibe', s.vibration);
    applyTog(this.togDmgBtnEl, 'val-tog-dmg', s.damageNumbers);
    applyTog(this.togFpsBtnEl, 'val-tog-fps', s.showFps);
  }

  public applyLocalizedStrings(): void {
    const tr = t();
    document.title = tr.meta.title;

    // Main Menu (ZERO Best Wave!)
    this.mustGet('start-kicker').textContent = tr.meta.kicker;
    this.mustGet('start-title').textContent = tr.start.title;
    this.mustGet('txt-menu-play').textContent = tr.start.play;
    this.mustGet('txt-menu-coop').textContent = tr.start.coop;
    this.mustGet('txt-menu-meta').textContent = tr.start.upgrades;
    this.mustGet('txt-menu-settings').textContent = tr.start.settings;
    this.mustGet('btn-start-fullscreen').title = tr.start.fullscreen;
    this.mustGet('btn-start-fullscreen').setAttribute('aria-label', tr.start.fullscreen);

    // Loadout Screen
    this.mustGet('loadout-title').textContent = tr.loadout.title;
    this.mustGet('loadout-hero-heading').textContent = tr.loadout.chooseHero;
    this.mustGet('loadout-weapon-heading').textContent = tr.loadout.chooseWeapon;
    this.mustGet('btn-loadout-back').textContent = tr.loadout.back;
    this.mustGet('btn-loadout-start').textContent = tr.loadout.startRun;

    // Meta-Progression Screen
    this.mustGet('meta-title').textContent = tr.metaShop.title;
    this.mustGet('meta-spores-label').textContent = tr.metaShop.balanceLabel;
    this.mustGet('btn-meta-back').textContent = tr.metaShop.back;

    // Settings Screen
    this.mustGet('settings-title').textContent = tr.settings.title;
    this.mustGet('lbl-set-lang').textContent = tr.settings.language;
    this.langArBtnEl.textContent = tr.settings.langAr;
    this.langEnBtnEl.textContent = tr.settings.langEn;
    this.mustGet('lbl-set-music').textContent = tr.settings.musicVolume;
    this.mustGet('lbl-set-sfx').textContent = tr.settings.sfxVolume;
    this.mustGet('lbl-set-joy').textContent = tr.settings.joystickMode;
    this.joyFreeBtnEl.textContent = tr.settings.joystickFree;
    this.joyFixedBtnEl.textContent = tr.settings.joystickFixed;
    this.mustGet('lbl-set-touch').textContent = tr.settings.touchSize;
    this.touchNormalBtnEl.textContent = tr.settings.touchNormal;
    this.touchLargeBtnEl.textContent = tr.settings.touchLarge;
    this.mustGet('lbl-tog-shake').textContent = tr.settings.screenShake;
    this.mustGet('lbl-tog-vibe').textContent = tr.settings.vibration;
    this.mustGet('lbl-tog-dmg').textContent = tr.settings.damageNumbers;
    this.mustGet('lbl-tog-fps').textContent = tr.settings.showFps;
    this.mustGet('btn-settings-close').textContent = tr.settings.close;

    // Co-op Lobby & Disconnect
    this.mustGet('coop-title').textContent = tr.coop.title;
    this.mustGet('btn-coop-host').textContent = tr.coop.createRoom;
    this.mustGet('btn-coop-join-view').textContent = tr.coop.joinRoom;
    this.mustGet('lbl-coop-room-code').textContent = tr.coop.roomCodeLabel;
    this.mustGet('lbl-coop-enter-code').textContent = tr.coop.enterCodeLabel;
    this.coopCopyBtnEl.textContent = tr.coop.copy;
    this.coopStartBtnEl.textContent = tr.coop.startRun;
    this.coopCodeInputEl.placeholder = tr.coop.codePlaceholder;
    this.mustGet('btn-coop-join-go').textContent = tr.coop.joinBtn;
    this.mustGet('btn-coop-back').textContent = tr.coop.back;

    this.mustGet('disconnect-title').textContent = tr.coop.disconnectTitle;
    this.mustGet('btn-disconnect-solo').textContent = tr.coop.continueSolo;
    this.mustGet('btn-disconnect-menu').textContent = tr.coop.backToMenu;

    // HUD labels & titles
    this.mustGet('hud-shards-badge').title = tr.hud.shardsTitle;
    this.mustGet('hud-kills-badge').title = tr.hud.killsTitle;
    this.mustGet('btn-pause').title = tr.hud.pauseAria;
    this.mustGet('btn-pause').setAttribute('aria-label', tr.hud.pauseAria);
    this.mustGet('btn-fullscreen').title = tr.hud.fullscreenAria;
    this.mustGet('btn-fullscreen').setAttribute('aria-label', tr.hud.fullscreenAria);
    this.dashBtnEl.setAttribute('aria-label', tr.hud.dashAria);

    // Shop, Pause, Confirm Leave, Game Over
    this.shopTitleEl.textContent = tr.shop.title;
    this.mustGet('pause-title').textContent = tr.pause.title;
    this.mustGet('btn-resume').textContent = tr.pause.resume;
    this.mustGet('btn-pause-settings').textContent = tr.pause.settings;
    this.mustGet('btn-pause-restart').textContent = tr.pause.restart;
    this.mustGet('btn-pause-menu').textContent = tr.pause.mainMenu;

    this.mustGet('confirm-leave-title').textContent = tr.pause.confirmTitle;
    this.confirmLeaveBodyEl.textContent = this.isCoopPauseContext
      ? tr.pause.confirmCoopBody
      : tr.pause.confirmSoloBody;
    this.mustGet('btn-confirm-leave').textContent = tr.pause.confirmLeave;
    this.mustGet('btn-confirm-cancel').textContent = tr.pause.confirmCancel;

    this.mustGet('gameover-title').textContent = tr.gameOver.title;
    this.mustGet('go-spores-earned-label').textContent = tr.gameOver.sporesEarned;
    this.mustGet('go-spores-total-label').textContent = tr.gameOver.sporesTotal;
    this.mustGet('stat-wave-label').textContent = tr.gameOver.statWave;
    this.mustGet('stat-time-label').textContent = tr.gameOver.statTime;
    this.mustGet('stat-kills-label').textContent = tr.gameOver.statKills;
    this.mustGet('stat-level-label').textContent = tr.gameOver.statLevel;
    this.retryBtnEl.textContent = tr.gameOver.retry;
    this.mustGet('btn-gameover-menu').textContent = tr.gameOver.backToMenu;
    this.mustGet('portrait-hint-text').textContent = tr.portraitHint;
  }

  public syncMetaState(meta: MetaProgressionState): void {
    this.metaState = {
      ...meta,
      upgrades: { ...meta.upgrades },
      unlockedHeroes: [...meta.unlockedHeroes],
    };
    this.menuSporesChipEl.textContent = `${meta.goldenSpores}`;
    this.metaSporesValEl.textContent = `${meta.goldenSpores}`;
    this.loadoutSporesValEl.textContent = `${meta.goldenSpores}`;
    this.renderMetaGrid();
    this.renderLoadoutScreen();
    this.renderCoopLoadoutPickers();
  }

  public updateCoopFriendLoadout(loadout: PlayerLoadout | null): void {
    this.friendLoadout = loadout ? { ...loadout } : null;
    this.renderCoopFriendPick();
  }

  private renderCoopFriendPick(): void {
    const tr = t();
    const updateEl = (el: HTMLElement) => {
      if (!this.friendLoadout) {
        el.classList.add('hidden');
        el.innerHTML = '';
        return;
      }
      const hName = tr.heroes[this.friendLoadout.heroId].name;
      const wName = getWeaponDisplayName(this.friendLoadout.starterWeapon);
      el.classList.remove('hidden');
      el.innerHTML = `
        <span class="friend-pick-lbl">${tr.loadout.friendPick}:</span>
        <span class="friend-pick-val">${hName} · ${wName}</span>
      `;
    };
    updateEl(this.coopHostFriendPickEl);
    updateEl(this.coopGuestFriendPickEl);
  }

  private renderMetaGrid(): void {
    if (!this.metaState) return;
    const meta = this.metaState;
    const tr = t();
    this.metaGridEl.innerHTML = '';

    for (let i = 0; i < META_UPGRADES.length; i++) {
      const def = META_UPGRADES[i];
      const curLvl = meta.upgrades[def.id] ?? 0;
      const nextCost = getMetaUpgradeNextCost(def.id, curLvl);
      const isMax = nextCost === null;
      const canBuy = !isMax && meta.goldenSpores >= nextCost;
      const uStr = tr.metaUpgrades[def.id];

      const pipsHtml = Array.from({ length: def.maxLevel }, (_, idx) => {
        return `<span class="meta-pip${idx < curLvl ? ' filled' : ''}"></span>`;
      }).join('');

      const card = document.createElement('div');
      card.className = `meta-card${isMax ? ' maxed' : ''}`;
      card.style.setProperty('--meta-accent', def.accentColor);
      card.innerHTML = `
        <div class="meta-card-top">
          <div class="meta-icon-box">${getMetaUpgradeSvg(def.id)}</div>
          <div class="meta-card-info">
            <div class="meta-card-head-row">
              <span class="meta-card-name">${uStr.name}</span>
              <span class="meta-lvl-tag">${tr.metaShop.levelTag(curLvl, def.maxLevel)}</span>
            </div>
            <div class="meta-pips">${pipsHtml}</div>
            <div class="meta-effect-txt">${curLvl > 0 ? this.wrapLtrNumbers(uStr.effect(curLvl, def.maxLevel)) : this.wrapLtrNumbers(uStr.nextDelta)}</div>
          </div>
        </div>
        <button type="button" class="meta-buy-btn${isMax ? ' is-max' : ''}" ${!canBuy ? 'disabled' : ''}>
          ${
            isMax
              ? tr.metaShop.maxed
              : `${getGoldenSporeImg('spore-coin-img sm')}<span>${tr.metaShop.upgradeBtn(nextCost)}</span>`
          }
        </button>
      `;

      const btn = card.querySelector('.meta-buy-btn') as HTMLButtonElement;
      if (!isMax) {
        btn.addEventListener('click', () => {
          this.callbacks.onBuyMetaUpgrade(def.id);
        });
      }
      this.metaGridEl.appendChild(card);
    }
  }

  private renderLoadoutScreen(): void {
    if (!this.metaState) return;
    const meta = this.metaState;
    const tr = t();

    // 1. Render 3 Fungal Heroes
    this.loadoutHeroesGridEl.innerHTML = '';
    for (let i = 0; i < HERO_IDS.length; i++) {
      const id = HERO_IDS[i];
      const def = HEROES[id];
      const hStr = tr.heroes[id];
      const unlocked = meta.unlockedHeroes.includes(id);
      const selected = unlocked && meta.selectedHero === id;
      const canUnlock = !unlocked && meta.goldenSpores >= def.unlockCost;

      const perksHtml = hStr.perks
        .map((p) => `<div class="hero-perk ${p.kind}">${this.wrapLtrNumbers(p.text)}</div>`)
        .join('');

      const card = document.createElement('div');
      card.className = `hero-card${selected ? ' selected' : ''}${!unlocked ? ' locked' : ''}`;
      card.style.setProperty('--hero-accent', def.accentColor);
      card.innerHTML = `
        <div class="hero-card-main">
          <div class="hero-portrait-box">${getHeroPortraitMarkup(id)}</div>
          <div class="hero-card-body">
            <div class="hero-card-name">${hStr.name}</div>
            <div class="hero-perks">${perksHtml}</div>
          </div>
        </div>
        ${
          unlocked
            ? `<div class="hero-state-bar">${selected ? tr.loadout.selected : tr.loadout.select}</div>`
            : `<button type="button" class="hero-unlock-btn" ${!canUnlock ? 'disabled' : ''}>
                ${UI_SVG.lock}
                ${getGoldenSporeImg('spore-coin-img sm')}
                <span>${tr.loadout.unlockBtn(def.unlockCost)}</span>
              </button>`
        }
      `;

      if (unlocked) {
        card.addEventListener('click', () => {
          this.callbacks.onSelectLoadout({
            heroId: id,
            starterWeapon: meta.selectedWeapon,
          });
        });
      } else {
        const uBtn = card.querySelector('.hero-unlock-btn') as HTMLButtonElement;
        uBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.callbacks.onUnlockHero(id);
        });
      }
      this.loadoutHeroesGridEl.appendChild(card);
    }

    // 2. Render 3 Free Starter Weapons
    this.loadoutWeaponsGridEl.innerHTML = '';
    for (let i = 0; i < STARTER_WEAPONS.length; i++) {
      const wId = STARTER_WEAPONS[i];
      const def = WEAPONS[wId];
      const selected = meta.selectedWeapon === wId;
      const stats = getWeaponStatLines(wId, 1);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `starter-weapon-card${selected ? ' selected' : ''}`;
      btn.style.setProperty('--weapon-accent', def.accentColor);
      btn.innerHTML = `
        <div class="starter-weapon-icon">${getWeaponIconSvg(wId, 'card')}</div>
        <div class="starter-weapon-info">
          <div class="starter-weapon-name">${getWeaponDisplayName(wId)}</div>
          <div class="starter-weapon-note">${stats[stats.length - 1]?.text ?? ''}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        this.callbacks.onSelectLoadout({
          heroId: meta.selectedHero,
          starterWeapon: wId,
        });
      });
      this.loadoutWeaponsGridEl.appendChild(btn);
    }
  }

  private renderCoopLoadoutPickers(): void {
    if (!this.metaState) return;
    const renderInto = (container: HTMLElement) => {
      const meta = this.metaState!;
      const tr = t();
      container.innerHTML = `
        <div class="coop-picker-group">
          <span class="coop-picker-lbl">${tr.loadout.chooseHero}</span>
          <div class="coop-hero-strip"></div>
        </div>
        <div class="coop-picker-group">
          <span class="coop-picker-lbl">${tr.loadout.chooseWeapon}</span>
          <div class="coop-weapon-strip"></div>
        </div>
      `;

      const heroStrip = container.querySelector('.coop-hero-strip') as HTMLElement;
      for (const hId of HERO_IDS) {
        const unlocked = meta.unlockedHeroes.includes(hId);
        const selected = unlocked && meta.selectedHero === hId;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `coop-pick-chip${selected ? ' selected' : ''}${!unlocked ? ' locked' : ''}`;
        btn.disabled = !unlocked;
        btn.title = unlocked ? tr.heroes[hId].name : `${tr.heroes[hId].name} (${tr.loadout.locked})`;
        btn.innerHTML = `
          <div class="coop-chip-art">${getHeroPortraitMarkup(hId)}</div>
          <span class="coop-chip-name">${tr.heroes[hId].shortName}</span>
          ${!unlocked ? `<span class="coop-lock-badge">${UI_SVG.lock}</span>` : ''}
        `;
        btn.addEventListener('click', () => {
          this.callbacks.onCoopLoadoutChange({
            heroId: hId,
            starterWeapon: meta.selectedWeapon,
          });
        });
        heroStrip.appendChild(btn);
      }

      const weaponStrip = container.querySelector('.coop-weapon-strip') as HTMLElement;
      for (const wId of STARTER_WEAPONS) {
        const selected = meta.selectedWeapon === wId;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `coop-pick-chip weapon-chip${selected ? ' selected' : ''}`;
        btn.innerHTML = `
          <div class="coop-chip-art">${getWeaponIconSvg(wId, 'slot')}</div>
          <span class="coop-chip-name">${getWeaponDisplayName(wId)}</span>
        `;
        btn.addEventListener('click', () => {
          this.callbacks.onCoopLoadoutChange({
            heroId: meta.selectedHero,
            starterWeapon: wId as StarterWeaponId,
          });
        });
        weaponStrip.appendChild(btn);
      }
    };

    renderInto(this.coopHostLoadoutEl);
    renderInto(this.coopGuestLoadoutEl);
  }

  public resetHudState(): void {
    this.lastHpText = '';
    this.lastLevel = -1;
    this.lastWave = -1;
    this.lastTimerText = '';
    this.lastKills = -1;
    this.lastShards = -1;
    this.lastRevives = -1;
    this.lastFps = -1;
    this.lastBossKey = '';
    this.lastPowerUpKey = '';
    this.lastTeammateKey = '';
    this.powerUpsEl.innerHTML = '';
    this.teammateWrapEl.classList.add('hidden');
    this.bossBarEl.classList.add('hidden');
    this.reviveBadgeEl.classList.add('hidden');
    this.xpRingEl.style.strokeDashoffset = `${XP_RING_CIRCUMFERENCE}`;
  }

  private bindButtons(): void {
    // Main Menu buttons
    this.mustGet('btn-start').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.closeCoopLobby();
      this.openLoadout();
    });

    this.mustGet('btn-coop-open').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.openCoopLobby();
    });

    this.mustGet('btn-meta-open').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.openMetaShop();
    });

    this.mustGet('btn-settings-open').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.openSettings();
    });

    // Loadout buttons
    this.mustGet('btn-loadout-back').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.closeLoadout();
    });

    this.mustGet('btn-loadout-start').addEventListener('click', () => {
      const heroId = this.metaState?.selectedHero ?? 'classic';
      const starterWeapon = this.metaState?.selectedWeapon ?? 'spine_shooter';
      this.closeLoadout();
      this.callbacks.onStartSoloRun({ heroId, starterWeapon });
    });

    // Meta-Progression buttons
    this.mustGet('btn-meta-back').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.closeMetaShop();
    });

    // Settings controls (persist instantaneously in localStorage!)
    this.langArBtnEl.addEventListener('click', () => {
      if (this.settingsState?.lang !== 'ar') {
        this.callbacks.onUpdateSettings({ lang: 'ar' });
      }
    });
    this.langEnBtnEl.addEventListener('click', () => {
      if (this.settingsState?.lang !== 'en') {
        this.callbacks.onUpdateSettings({ lang: 'en' });
      }
    });

    this.musicSliderEl.addEventListener('input', () => {
      const pct = Number(this.musicSliderEl.value);
      this.musicValEl.textContent = `${pct}%`;
      this.callbacks.onUpdateSettings({ musicVolume: pct / 100 });
    });
    this.sfxSliderEl.addEventListener('input', () => {
      const pct = Number(this.sfxSliderEl.value);
      this.sfxValEl.textContent = `${pct}%`;
      this.callbacks.onUpdateSettings({ sfxVolume: pct / 100 });
    });
    this.sfxSliderEl.addEventListener('change', () => {
      this.callbacks.onUiClick();
    });

    this.joyFreeBtnEl.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.callbacks.onUpdateSettings({ joystickMode: 'free' });
    });
    this.joyFixedBtnEl.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.callbacks.onUpdateSettings({ joystickMode: 'fixed' });
    });
    this.touchNormalBtnEl.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.callbacks.onUpdateSettings({ touchSize: 'normal' });
    });
    this.touchLargeBtnEl.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.callbacks.onUpdateSettings({ touchSize: 'large' });
    });

    this.togShakeBtnEl.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.callbacks.onUpdateSettings({ screenShake: !(this.settingsState?.screenShake ?? true) });
    });
    this.togVibeBtnEl.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.callbacks.onUpdateSettings({ vibration: !(this.settingsState?.vibration ?? true) });
    });
    this.togDmgBtnEl.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.callbacks.onUpdateSettings({ damageNumbers: !(this.settingsState?.damageNumbers ?? true) });
    });
    this.togFpsBtnEl.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.callbacks.onUpdateSettings({ showFps: !(this.settingsState?.showFps ?? false) });
    });

    this.mustGet('btn-settings-close').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.closeSettings();
    });

    // Co-op Lobby buttons
    this.mustGet('btn-coop-host').addEventListener('click', () => {
      this.showCoopView('host');
      this.callbacks.onCoopCreateRoom();
    });

    this.mustGet('btn-coop-join-view').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.showCoopView('guest');
      this.coopCodeInputEl.value = '';
      this.coopGuestStatusEl.classList.add('hidden');
      this.coopCodeInputEl.focus();
    });

    this.coopCopyBtnEl.addEventListener('click', () => {
      this.callbacks.onUiClick();
      const code = this.coopRoomCodeEl.textContent?.trim() ?? '';
      if (!code || code === '----') return;
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(code).catch(() => undefined);
      }
      this.coopCopyBtnEl.textContent = t().coop.copied;
      if (this.copyResetTimeoutId !== null) window.clearTimeout(this.copyResetTimeoutId);
      this.copyResetTimeoutId = window.setTimeout(() => {
        this.coopCopyBtnEl.textContent = t().coop.copy;
      }, 1500);
    });

    this.coopStartBtnEl.addEventListener('click', () => {
      this.callbacks.onCoopStartRun();
    });

    const triggerJoin = () => {
      const raw = this.coopCodeInputEl.value.trim().toUpperCase();
      if (raw.length !== 4) {
        this.coopGuestStatusEl.textContent = t().coop.invalidCode;
        this.coopGuestStatusEl.className = 'coop-status-pill error';
        return;
      }
      this.callbacks.onCoopJoinRoom(raw);
    };

    this.mustGet('btn-coop-join-go').addEventListener('click', triggerJoin);
    this.coopCodeInputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        triggerJoin();
      }
    });
    this.coopCodeInputEl.addEventListener('input', () => {
      this.coopCodeInputEl.value = this.coopCodeInputEl.value
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4);
    });
    this.coopCodeInputEl.addEventListener('focus', () => {
      this.coopLobbyEl.classList.add('keyboard-active');
      window.setTimeout(() => {
        this.coopCodeInputEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 120);
    });
    this.coopCodeInputEl.addEventListener('blur', () => {
      this.coopLobbyEl.classList.remove('keyboard-active');
    });

    this.mustGet('btn-coop-back').addEventListener('click', () => {
      if (this.coopModeView !== 'choice') {
        this.callbacks.onCoopCancelLobby();
        this.showCoopView('choice');
      } else {
        this.callbacks.onCoopCancelLobby();
        this.closeCoopLobby();
      }
    });

    this.mustGet('btn-disconnect-solo').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.hideDisconnectModal();
      this.callbacks.onDisconnectContinueSolo();
    });

    this.mustGet('btn-disconnect-menu').addEventListener('click', () => {
      this.hideDisconnectModal();
      this.callbacks.onDisconnectBackToMenu();
    });

    // Game Over & Pause buttons
    this.retryBtnEl.addEventListener('click', () => {
      this.callbacks.onRestartGame();
    });

    this.mustGet('btn-gameover-menu').addEventListener('click', () => {
      this.callbacks.onReturnToMenu();
    });

    this.mustGet('btn-pause').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onPauseToggle();
    });

    this.mustGet('btn-resume').addEventListener('click', () => {
      this.callbacks.onResumeGame();
    });

    this.mustGet('btn-pause-settings').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.openSettings();
    });

    this.pauseRestartBtnEl.addEventListener('click', () => {
      this.callbacks.onRestartGame();
    });

    this.mustGet('btn-pause-menu').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.openConfirmLeave();
    });

    this.mustGet('btn-confirm-leave').addEventListener('click', () => {
      this.closeConfirmLeave();
      this.callbacks.onReturnToMenu();
    });

    this.mustGet('btn-confirm-cancel').addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.closeConfirmLeave();
    });

    // Fullscreen toggle
    const toggleFullscreen = (e: Event) => {
      e.stopPropagation();
      this.callbacks.onUiClick();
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

  private openLoadout(): void {
    this.loadoutOpen = true;
    this.renderLoadoutScreen();
    this.loadoutScreenEl.classList.remove('hidden');
  }

  private closeLoadout(): void {
    this.loadoutOpen = false;
    this.loadoutScreenEl.classList.add('hidden');
  }

  private openMetaShop(): void {
    this.metaOpen = true;
    this.renderMetaGrid();
    this.metaScreenEl.classList.remove('hidden');
  }

  private closeMetaShop(): void {
    this.metaOpen = false;
    this.metaScreenEl.classList.add('hidden');
  }

  private openSettings(): void {
    this.settingsOpen = true;
    this.settingsScreenEl.classList.remove('hidden');
  }

  private closeSettings(): void {
    this.settingsOpen = false;
    this.settingsScreenEl.classList.add('hidden');
  }

  private openConfirmLeave(): void {
    this.confirmLeaveOpen = true;
    const tr = t();
    this.confirmLeaveBodyEl.textContent = this.isCoopPauseContext
      ? tr.pause.confirmCoopBody
      : tr.pause.confirmSoloBody;
    this.confirmLeaveScreenEl.classList.remove('hidden');
  }

  private closeConfirmLeave(): void {
    this.confirmLeaveOpen = false;
    this.confirmLeaveScreenEl.classList.add('hidden');
  }

  public openCoopLobby(): void {
    this.coopLobbyOpen = true;
    this.showCoopView('choice');
    this.renderCoopLoadoutPickers();
    this.coopLobbyEl.classList.remove('hidden');
  }

  public closeCoopLobby(): void {
    this.coopLobbyOpen = false;
    this.coopLobbyEl.classList.add('hidden');
  }

  private showCoopView(view: 'choice' | 'host' | 'guest'): void {
    this.coopModeView = view;
    this.coopChoiceViewEl.classList.toggle('hidden', view !== 'choice');
    this.coopHostViewEl.classList.toggle('hidden', view !== 'host');
    this.coopGuestViewEl.classList.toggle('hidden', view !== 'guest');
    this.coopPlaqueEl.classList.toggle('expanded', view !== 'choice');
  }

  public updateCoopNetworkStatus(role: 'solo' | 'host' | 'guest', status: NetworkStatus, code: string): void {
    this.lastNetRole = role;
    this.lastNetStatus = status;
    this.lastNetCode = code;
    const tr = t();

    if (role === 'host') {
      this.coopRoomCodeEl.textContent = code || '----';
      if (status === 'creating') {
        this.coopHostStatusEl.textContent = tr.coop.creating;
        this.coopHostStatusEl.className = 'coop-status-pill';
        this.coopStartBtnEl.disabled = true;
      } else if (status === 'waiting') {
        this.coopHostStatusEl.textContent = tr.coop.waitingFriend;
        this.coopHostStatusEl.className = 'coop-status-pill';
        this.coopStartBtnEl.disabled = true;
      } else if (status === 'connected') {
        this.coopHostStatusEl.textContent = tr.coop.connectedHost;
        this.coopHostStatusEl.className = 'coop-status-pill connected';
        this.coopStartBtnEl.disabled = false;
      } else if (status === 'error') {
        this.coopHostStatusEl.textContent = tr.coop.connectError;
        this.coopHostStatusEl.className = 'coop-status-pill error';
        this.coopStartBtnEl.disabled = true;
      }
    } else if (role === 'guest') {
      this.coopGuestStatusEl.classList.remove('hidden');
      if (status === 'connecting') {
        this.coopGuestStatusEl.textContent = tr.coop.connecting;
        this.coopGuestStatusEl.className = 'coop-status-pill';
      } else if (status === 'connected') {
        this.coopGuestStatusEl.textContent = tr.coop.connectedGuest;
        this.coopGuestStatusEl.className = 'coop-status-pill connected';
      } else if (status === 'error') {
        this.coopGuestStatusEl.textContent = tr.coop.connectError;
        this.coopGuestStatusEl.className = 'coop-status-pill error';
      }
    }
  }

  public showDisconnectModal(canContinueSolo: boolean): void {
    const soloBtn = this.mustGet('btn-disconnect-solo');
    soloBtn.classList.toggle('hidden', !canContinueSolo);
    this.disconnectScreenEl.classList.remove('hidden');
  }

  public hideDisconnectModal(): void {
    this.disconnectScreenEl.classList.add('hidden');
  }

  public setCoopOverlayPause(open: boolean, isCoop: boolean): void {
    this.isCoopPauseContext = isCoop;
    this.pauseRestartBtnEl.classList.toggle('hidden', isCoop);
    if (!open) {
      this.closeSettings();
      this.closeConfirmLeave();
    }
    this.pauseScreenEl.classList.toggle('hidden', !open);
  }

  public setState(state: GameState): void {
    if (state !== 'MENU') {
      this.closeCoopLobby();
      this.closeLoadout();
      this.closeMetaShop();
    }
    if (state !== 'PAUSED') {
      this.closeConfirmLeave();
      if (state !== 'MENU') {
        this.closeSettings();
      }
    }
    if (state === 'PAUSED') {
      this.isCoopPauseContext = false;
      this.pauseRestartBtnEl.classList.remove('hidden');
    }
    this.startScreenEl.classList.toggle('hidden', state !== 'MENU');
    this.hudEl.classList.toggle('hidden', state !== 'PLAYING' && state !== 'WAVE_CLEAR');
    this.upgradeScreenEl.classList.toggle('hidden', state !== 'UPGRADE');
    this.pauseScreenEl.classList.toggle('hidden', state !== 'PAUSED');
    this.gameOverScreenEl.classList.toggle('hidden', state !== 'GAMEOVER');
  }

  public pulseWaveCrest(): void {
    this.waveCrestEl.classList.remove('wave-pulse');
    void this.waveCrestEl.offsetWidth;
    this.waveCrestEl.classList.add('wave-pulse');
  }

  public updateHud(snapshot: HudSnapshot): void {
    const tr = t();
    const curHp = Math.ceil(snapshot.hp);
    const maxHp = Math.max(1, Math.round(snapshot.maxHp));
    const hpRatio = Math.max(0, Math.min(1, snapshot.hp / maxHp));
    this.hpFillEl.style.width = `${(hpRatio * 100).toFixed(1)}%`;

    const hpText = snapshot.downed ? tr.coop.downedTag : `${curHp} / ${maxHp}`;
    if (hpText !== this.lastHpText) {
      this.hpTextEl.textContent = hpText;
      this.lastHpText = hpText;
    }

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
      this.waveLabelEl.textContent = tr.hud.wave(snapshot.wave);
      this.lastWave = snapshot.wave;
    }

    const timerText = snapshot.isBossWave
      ? tr.hud.bossWaveTag
      : `${Math.max(0, Math.ceil(snapshot.waveTimeRemaining))}`;
    if (timerText !== this.lastTimerText) {
      this.waveTimerEl.textContent = timerText;
      this.waveTimerEl.classList.toggle('boss-tag', snapshot.isBossWave);
      const secs = Math.ceil(snapshot.waveTimeRemaining);
      this.waveTimerEl.classList.toggle('urgent', !snapshot.isBossWave && secs > 0 && secs <= 5);
      this.lastTimerText = timerText;
    }

    // Wide Flat Matte Boss Health Bar right under Wave Crest
    if (snapshot.boss) {
      const bHp = Math.max(0, Math.ceil(snapshot.boss.hp));
      const bMax = Math.max(1, Math.round(snapshot.boss.maxHp));
      const bKey = `${snapshot.boss.tier}:${bHp}/${bMax}:${snapshot.boss.enraged ? 1 : 0}:${snapshot.boss.armorBroken ? 1 : 0}`;
      if (bKey !== this.lastBossKey) {
        this.lastBossKey = bKey;
        this.bossBarEl.classList.remove('hidden');
        this.bossNameEl.textContent = tr.hud.bossTierLabel(snapshot.boss.tier);
        this.bossHpTextEl.textContent = `${bHp} / ${bMax}`;
        this.bossHpFillEl.style.width = `${((bHp / bMax) * 100).toFixed(1)}%`;
        this.bossHpFillEl.classList.toggle('enraged', Boolean(snapshot.boss.enraged));
        this.bossHpFillEl.classList.toggle('armor-broken', Boolean(snapshot.boss.armorBroken));
      }
    } else if (this.lastBossKey !== '') {
      this.lastBossKey = '';
      this.bossBarEl.classList.add('hidden');
    }

    if (snapshot.kills !== this.lastKills) {
      this.killsEl.textContent = `${snapshot.kills}`;
      this.lastKills = snapshot.kills;
    }

    if (snapshot.shards !== this.lastShards) {
      this.shardsEl.textContent = `${snapshot.shards}`;
      this.lastShards = snapshot.shards;
    }

    if (snapshot.revivesLeft !== this.lastRevives) {
      this.lastRevives = snapshot.revivesLeft;
      this.reviveBadgeEl.classList.toggle('hidden', snapshot.revivesLeft <= 0);
      this.revivesEl.textContent = `${snapshot.revivesLeft}`;
    }

    if (this.settingsState?.showFps) {
      const roundedFps = Math.max(1, Math.round(snapshot.fps));
      if (roundedFps !== this.lastFps) {
        this.lastFps = roundedFps;
        this.fpsEl.textContent = `${roundedFps} FPS`;
      }
    }

    this.renderPowerUpBadges(snapshot.activePowerUps);
    this.renderTeammateHud(snapshot.teammate);

    const dashOffset = DASH_RING_CIRCUMFERENCE * (1 - snapshot.dashCooldownRatio);
    this.dashRingEl.style.strokeDashoffset = `${dashOffset.toFixed(1)}`;
    this.dashBtnEl.classList.toggle('ready', snapshot.dashCooldownRatio >= 0.999);
    this.dashBtnEl.classList.toggle('active', snapshot.isDashing);
  }

  private renderPowerUpBadges(badges: ActivePowerUpBadge[]): void {
    const key = badges
      .map((b) => `${b.kind}:${Math.round(b.ratio * 24)}:${b.charges ?? 0}`)
      .join('|');
    if (key === this.lastPowerUpKey) return;
    this.lastPowerUpKey = key;

    if (badges.length === 0) {
      this.powerUpsEl.innerHTML = '';
      return;
    }

    const tr = t();
    this.powerUpsEl.innerHTML = badges
      .map((b) => {
        const stroke =
          b.kind === 'stealth'
            ? PALETTE.stealthPurple
            : b.kind === 'clone'
              ? PALETTE.cloneCyan
              : PALETTE.shieldBlue;
        const offset = (PU_RING_CIRCUMFERENCE * (1 - b.ratio)).toFixed(1);
        const iconPath =
          b.kind === 'stealth'
            ? `<path d="M2 12c3.2-5 6.8-7 10-7s6.8 2 10 7c-3.2 5-6.8 7-10 7s-6.8-2-10-7z" fill="#ede2ff" stroke="#0b0a0c" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="#5b34a8"/>`
            : b.kind === 'clone'
              ? `<path d="M5 13a7 7 0 0 1 14 0H5z" fill="#5eead4" stroke="#0b0a0c" stroke-width="2"/><rect x="9" y="13" width="6" height="6" rx="1.5" fill="#c8fff7" stroke="#0b0a0c" stroke-width="2"/>`
              : `<path d="M12 3l8 3.5V12c0 4.5-3.4 7.7-8 9-4.6-1.3-8-4.5-8-9V6.5L12 3z" fill="#4dc4ff" stroke="#0b0a0c" stroke-width="2"/>`;
        const pip =
          b.kind === 'shield' && b.charges !== undefined
            ? `<span class="pu-charge-pip" dir="ltr">${b.charges}</span>`
            : '';
        return `
          <div class="pu-badge" title="${tr.powerups[b.kind]}">
            <svg class="pu-ring-svg" viewBox="0 0 36 36" aria-hidden="true">
              <circle class="pu-ring-track" cx="18" cy="18" r="14" />
              <circle class="pu-ring-fill" cx="18" cy="18" r="14" stroke="${stroke}"
                stroke-dasharray="${PU_RING_CIRCUMFERENCE.toFixed(1)}" stroke-dashoffset="${offset}" />
            </svg>
            <svg class="pu-icon-svg" viewBox="0 0 24 24" aria-hidden="true">${iconPath}</svg>
            ${pip}
          </div>
        `;
      })
      .join('');
  }

  private renderTeammateHud(tm: HudSnapshot['teammate']): void {
    if (!tm) {
      if (this.lastTeammateKey !== '') {
        this.lastTeammateKey = '';
        this.teammateWrapEl.classList.add('hidden');
      }
      return;
    }

    const tr = t();
    const hpInt = Math.ceil(tm.hp);
    const maxInt = Math.max(1, Math.round(tm.maxHp));
    const key = `${tm.variant}:${hpInt}/${maxInt}:${tm.downed}:${Math.round(tm.reviveProgress * 20)}`;
    if (key === this.lastTeammateKey) return;
    this.lastTeammateKey = key;

    this.teammateWrapEl.classList.remove('hidden');
    this.teammateDotEl.classList.toggle('host-cap', tm.variant === 'host');
    this.teammateDotEl.classList.toggle('downed', tm.downed);
    this.teammateFillEl.classList.toggle('host-fill', tm.variant === 'host');
    this.teammateFillEl.classList.toggle('downed', tm.downed);

    if (tm.downed) {
      this.teammateFillEl.style.width = `${(tm.reviveProgress * 100).toFixed(0)}%`;
      this.teammateTextEl.textContent =
        tm.reviveProgress > 0.02 ? tr.coop.revivingHint : tr.coop.downedTag;
    } else {
      const ratio = Math.max(0, Math.min(1, tm.hp / maxInt));
      this.teammateFillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
      this.teammateTextEl.textContent = `${hpInt} / ${maxInt}`;
    }
  }

  public renderShop(
    clearedWave: number,
    shards: number,
    rerollCost: number,
    weapons: readonly Pick<WeaponInstance, 'uid' | 'weaponId' | 'tier'>[],
    offers: ShopOffer[],
    coopReadyState?: { isCoop: boolean; selfReady: boolean; friendReady: boolean }
  ): void {
    const tr = t();
    this.currentOffers = offers;
    this.shopTitleEl.textContent = tr.shop.title;
    this.shopShardsEl.textContent = `${shards}`;
    this.shopWeaponsLabelEl.textContent = tr.shop.weaponsCount(
      weapons.length,
      PLAYER_CONFIG.maxWeapons
    );

    this.rerollBtnEl.textContent = tr.shop.reroll(rerollCost);
    this.rerollBtnEl.disabled = shards < rerollCost || Boolean(coopReadyState?.selfReady);

    const nextWaveNum = clearedWave + 1;
    const isNextBoss = nextWaveNum > 0 && nextWaveNum % 5 === 0;

    if (coopReadyState?.isCoop) {
      this.nextWaveBtnEl.textContent = coopReadyState.selfReady
        ? tr.shop.readyWaiting
        : tr.shop.ready;
      this.nextWaveBtnEl.disabled = coopReadyState.selfReady;
      if (coopReadyState.friendReady) {
        this.shopCoopStatusEl.textContent = tr.shop.friendReady;
        this.shopCoopStatusEl.classList.remove('hidden');
      } else {
        this.shopCoopStatusEl.classList.add('hidden');
      }
    } else {
      this.nextWaveBtnEl.textContent = isNextBoss
        ? tr.shop.bossNextWave(nextWaveNum)
        : tr.shop.nextWave(nextWaveNum);
      this.nextWaveBtnEl.disabled = false;
      this.shopCoopStatusEl.classList.add('hidden');
    }

    const lockedByReady = Boolean(coopReadyState?.selfReady);

    this.shopWeaponSlotsEl.innerHTML = '';
    for (let i = 0; i < PLAYER_CONFIG.maxWeapons; i++) {
      const w = weapons[i];
      if (w) {
        const def = WEAPONS[w.weaponId];
        const wName = getWeaponDisplayName(w.weaponId);
        const tierColor = TIER_COLORS[Math.max(0, Math.min(3, w.tier - 1))];
        const refund = Math.max(8, Math.round(def.baseCost * w.tier * 0.45));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'weapon-slot-box filled';
        btn.style.setProperty('--tier-color', tierColor);
        btn.title =
          weapons.length > 1
            ? `${wName} (${tr.shop.tierLabel(w.tier)}) — ${tr.shop.sellHint(refund)}`
            : `${wName} (${tr.shop.tierLabel(w.tier)})`;
        btn.innerHTML = `${getWeaponIconSvg(w.weaponId, 'slot')}<span class="slot-tier-dot" dir="ltr">${w.tier}</span>`;
        if (weapons.length > 1 && !lockedByReady) {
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

    const slotsFull = weapons.length >= PLAYER_CONFIG.maxWeapons;
    this.shopCardsEl.innerHTML = '';

    offers.forEach((offer) => {
      const card = document.createElement('div');
      card.className = `shop-card${offer.purchased ? ' purchased' : ''}`;
      card.setAttribute('role', 'listitem');

      const canAfford = shards >= offer.cost;

      if (offer.kind === 'weapon') {
        const def = WEAPONS[offer.weaponId];
        const wName = getWeaponDisplayName(offer.weaponId);
        const tierColor = TIER_COLORS[Math.max(0, Math.min(3, offer.tier - 1))];
        const stats = getWeaponStatLines(offer.weaponId, offer.tier);
        const mergeTarget =
          offer.tier < 4
            ? weapons.find((w) => w.weaponId === offer.weaponId && w.tier === offer.tier)
            : undefined;
        const canAcquire = !slotsFull || Boolean(mergeTarget);
        const kindText = def.kind === 'melee' ? tr.shop.meleeTag : tr.shop.rangedTag;

        let btnLabel: string;
        let isMergeAction = false;
        if (offer.purchased) {
          btnLabel = tr.shop.bought;
        } else if (!canAcquire) {
          btnLabel = tr.shop.slotsFull;
        } else if (slotsFull && mergeTarget) {
          btnLabel = tr.shop.mergeBuy(offer.tier + 1, offer.cost);
          isMergeAction = true;
        } else {
          btnLabel = tr.shop.buy(offer.cost);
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
                <div class="card-name">${wName}</div>
                <div class="card-tag">${kindText} · ${tr.shop.tierLabel(offer.tier)}</div>
              </div>
            </div>
            <div class="card-stats" style="margin-top: 8px;">${statsHtml}</div>
          </div>
          <button
            type="button"
            class="card-buy-btn${isMergeAction ? ' merge-btn' : ''}"
            ${lockedByReady || offer.purchased || !canAfford || !canAcquire ? 'disabled' : ''}
          >${btnLabel}</button>
        `;

        const btn = card.querySelector('.card-buy-btn') as HTMLButtonElement;
        btn.addEventListener('click', () => {
          this.callbacks.onBuyOffer(offer.offerId);
        });
      } else {
        const up = getUpgradeLocalized(offer.upgradeId);
        const statsHtml = up.stats
          .map((s) => `<div class="card-stat-line ${s.kind}">${this.wrapLtrNumbers(s.text)}</div>`)
          .join('');

        const btnLabel = offer.purchased ? tr.shop.bought : tr.shop.buy(offer.cost);

        card.style.setProperty('--card-accent', UPGRADE_BY_ID[offer.upgradeId].accentColor);
        card.innerHTML = `
          <div>
            <div class="card-head">
              <div class="card-icon-box">${getUpgradeIconSvg(offer.upgradeId)}</div>
              <div class="card-title-col">
                <div class="card-name">${up.name}</div>
                <div class="card-tag">${tr.shop.upgradeTag}</div>
              </div>
            </div>
            <div class="card-stats" style="margin-top: 8px;">${statsHtml}</div>
          </div>
          <button
            type="button"
            class="card-buy-btn"
            ${lockedByReady || offer.purchased || !canAfford ? 'disabled' : ''}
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

  public pickOfferByIndex(idx: number): void {
    const offer = this.currentOffers[idx];
    if (offer && !offer.purchased) {
      this.callbacks.onBuyOffer(offer.offerId);
    }
  }

  public showGameOver(stats: RunStats, isGuest = false): void {
    const tr = t();
    this.goSporesEarnedEl.textContent = `+${stats.goldenSporesEarned ?? 0}`;
    this.goSporesTotalEl.textContent = `${stats.totalGoldenSpores ?? this.metaState?.goldenSpores ?? 0}`;

    this.statWaveEl.textContent = `${stats.wave}`;
    this.statTimeEl.textContent = this.formatTime(stats.timeSurvived);
    this.statKillsEl.textContent = `${stats.kills}`;
    this.statLevelEl.textContent = `${stats.level}`;

    this.retryBtnEl.disabled = isGuest;
    this.retryBtnEl.textContent = isGuest ? tr.gameOver.waitingHostRestart : tr.gameOver.retry;

    this.gameOverWeaponsEl.innerHTML = stats.weapons
      .map((w) => {
        const tierColor = TIER_COLORS[Math.max(0, Math.min(3, w.tier - 1))];
        return `
          <div class="weapon-slot-box filled" style="--tier-color:${tierColor}">
            ${getWeaponIconSvg(w.weaponId, 'slot')}
            <span class="slot-tier-dot" dir="ltr">${w.tier}</span>
          </div>
        `;
      })
      .join('');
  }

  private wrapLtrNumbers(text: string): string {
    if (!isRtl()) return text;
    return text.replace(/([+-]?\d+(?:\.\d+)?%?)/g, '<span dir="ltr">$1</span>');
  }

  private formatTime(seconds: number): string {
    const total = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }
}
