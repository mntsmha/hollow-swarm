import { GameState, HudSnapshot, RunStats, UpgradeDefinition, UpgradeId } from '../core/types';
import { STRINGS } from '../data/strings';
import { UPGRADE_BY_ID } from '../data/upgrades';

export interface UICallbacks {
  onStartGame: () => void;
  onRestartGame: () => void;
  onPauseToggle: () => void;
  onResumeGame: () => void;
  onMuteToggle: () => boolean;
  onDashPress: () => void;
  onSelectUpgrade: (id: UpgradeId) => void;
}

type MaskState = 'full' | 'cracked' | 'broken';

const MASK_SRC: Record<MaskState, string> = {
  full: './assets/ui/mask_full.png',
  cracked: './assets/ui/mask_cracked.png',
  broken: './assets/ui/mask_broken.png',
};

const DASH_RING_CIRCUMFERENCE = 2 * Math.PI * 41;

export class UIManager {
  private readonly hudEl: HTMLElement;
  private readonly startScreenEl: HTMLElement;
  private readonly upgradeScreenEl: HTMLElement;
  private readonly pauseScreenEl: HTMLElement;
  private readonly gameOverScreenEl: HTMLElement;

  private readonly masksContainerEl: HTMLElement;
  private readonly levelBadgeEl: HTMLElement;
  private readonly upgradeStripEl: HTMLElement;
  private readonly waveLabelEl: HTMLElement;
  private readonly waveTimerEl: HTMLElement;
  private readonly waveProgressEl: HTMLElement;
  private readonly killsEl: HTMLElement;
  private readonly xpFillEl: HTMLElement;
  private readonly dashBtnEl: HTMLButtonElement;
  private readonly dashRingEl: SVGCircleElement;
  private readonly soundOnIconEl: HTMLElement;
  private readonly soundOffIconEl: HTMLElement;
  private readonly fsEnterIconEl: HTMLElement;
  private readonly fsExitIconEl: HTMLElement;

  private readonly waveBannerEl: HTMLElement;
  private readonly waveBannerTextEl: HTMLElement;

  private readonly upgradeSubtitleEl: HTMLElement;
  private readonly upgradeCardsEl: HTMLElement;

  private readonly statWaveEl: HTMLElement;
  private readonly statTimeEl: HTMLElement;
  private readonly statKillsEl: HTMLElement;
  private readonly statLevelEl: HTMLElement;
  private readonly gameOverUpgradesEl: HTMLElement;

  private readonly callbacks: UICallbacks;
  private currentUpgradeChoices: UpgradeDefinition[] = [];
  private bannerTimeoutId: number | null = null;
  private pickLock = false;

  // Cached DOM state for zero-thrash 60 FPS updates
  private maskNodes: HTMLImageElement[] = [];
  private prevMaskStates: MaskState[] = [];
  private lastKills = -1;
  private lastLevel = -1;
  private lastWave = -1;
  private lastTimerText = '';
  private lastUpgradeSignature = '';

  constructor(callbacks: UICallbacks) {
    this.callbacks = callbacks;

    this.hudEl = this.mustGet('hud-overlay');
    this.startScreenEl = this.mustGet('screen-start');
    this.upgradeScreenEl = this.mustGet('screen-upgrade');
    this.pauseScreenEl = this.mustGet('screen-pause');
    this.gameOverScreenEl = this.mustGet('screen-gameover');

    this.masksContainerEl = this.mustGet('hud-masks');
    this.levelBadgeEl = this.mustGet('hud-level-badge');
    this.upgradeStripEl = this.mustGet('hud-upgrade-strip');
    this.waveLabelEl = this.mustGet('hud-wave-label');
    this.waveTimerEl = this.mustGet('hud-wave-timer');
    this.waveProgressEl = this.mustGet('hud-wave-progress');
    this.killsEl = this.mustGet('hud-kills');
    this.xpFillEl = this.mustGet('hud-xp-fill');
    this.dashBtnEl = this.mustGet('btn-dash') as HTMLButtonElement;
    this.dashRingEl = this.mustGet('dash-ring-progress') as unknown as SVGCircleElement;
    this.soundOnIconEl = this.mustGet('icon-sound-on');
    this.soundOffIconEl = this.mustGet('icon-sound-off');
    this.fsEnterIconEl = this.mustGet('icon-fs-enter');
    this.fsExitIconEl = this.mustGet('icon-fs-exit');

    this.waveBannerEl = this.mustGet('wave-banner');
    this.waveBannerTextEl = this.mustGet('wave-banner-text');

    this.upgradeSubtitleEl = this.mustGet('upgrade-subtitle');
    this.upgradeCardsEl = this.mustGet('upgrade-cards');

    this.statWaveEl = this.mustGet('stat-wave');
    this.statTimeEl = this.mustGet('stat-time');
    this.statKillsEl = this.mustGet('stat-kills');
    this.statLevelEl = this.mustGet('stat-level');
    this.gameOverUpgradesEl = this.mustGet('gameover-upgrades');

    this.dashRingEl.style.strokeDasharray = `${DASH_RING_CIRCUMFERENCE}`;
    this.dashRingEl.style.strokeDashoffset = '0';

    this.applyResolvedUiAssetUrls();
    this.applyStaticLocalization();
    this.bindButtons();
  }

  private applyResolvedUiAssetUrls(): void {
    const rootStyle = document.documentElement.style;
    const resolve = (relPath: string) => `url("${new URL(relPath, document.baseURI).href}")`;
    rootStyle.setProperty('--bg-wave-crest', resolve('./assets/ui/wave_crest.png'));
    rootStyle.setProperty('--bg-dash-seal', resolve('./assets/ui/dash_seal.png'));
    rootStyle.setProperty('--bg-btn-carved', resolve('./assets/ui/btn_carved.png'));
    rootStyle.setProperty('--bg-tablet-frame', resolve('./assets/ui/tablet_frame.png'));
    rootStyle.setProperty('--bg-slab-panel', resolve('./assets/ui/slab_panel.png'));
  }

  private mustGet(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required UI element #${id}`);
    }
    return el;
  }

  /**
   * Ensures all static labels pull from centralized STRINGS so copy has a single source of truth.
   */
  private applyStaticLocalization(): void {
    document.title = STRINGS.meta.title;
    this.mustGet('start-kicker').textContent = STRINGS.start.kicker;
    this.mustGet('start-title').textContent = STRINGS.start.title;
    this.mustGet('start-tagline').textContent = STRINGS.start.tagline;
    this.mustGet('start-cta-label').textContent = STRINGS.start.cta;

    this.mustGet('upgrade-title').textContent = STRINGS.upgrade.title;
    this.mustGet('pause-kicker').textContent = STRINGS.pause.kicker;
    this.mustGet('pause-title').textContent = STRINGS.pause.title;
    this.mustGet('pause-resume-label').textContent = STRINGS.pause.resume;
    this.mustGet('pause-restart-label').textContent = STRINGS.pause.restart;

    this.mustGet('gameover-kicker').textContent = STRINGS.gameOver.kicker;
    this.mustGet('gameover-title').textContent = STRINGS.gameOver.title;
    this.mustGet('stat-wave-label').textContent = STRINGS.gameOver.statWave;
    this.mustGet('stat-time-label').textContent = STRINGS.gameOver.statSurvived;
    this.mustGet('stat-kills-label').textContent = STRINGS.gameOver.statKills;
    this.mustGet('stat-level-label').textContent = STRINGS.gameOver.statRank;
    this.mustGet('gameover-retry-label').textContent = STRINGS.gameOver.retry;
    this.mustGet('portrait-hint-text').textContent = STRINGS.portraitHint;
  }

  public resetHudState(): void {
    this.prevMaskStates = [];
    this.lastKills = -1;
    this.lastLevel = -1;
    this.lastWave = -1;
    this.lastTimerText = '';
    this.lastUpgradeSignature = '';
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

    this.mustGet('btn-mute').addEventListener('click', (e) => {
      e.stopPropagation();
      const muted = this.callbacks.onMuteToggle();
      this.soundOnIconEl.classList.toggle('hidden', muted);
      this.soundOffIconEl.classList.toggle('hidden', !muted);
    });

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
    const startFsBtn = document.getElementById('btn-start-fullscreen');
    if (startFsBtn) {
      startFsBtn.addEventListener('click', toggleFullscreen);
    }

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

    // Zero-latency mobile touch Dash trigger (stays locked bottom-right in LTR controls layer)
    this.dashBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onDashPress();
    });
  }

  public setState(state: GameState): void {
    this.startScreenEl.classList.toggle('hidden', state !== 'MENU');
    this.hudEl.classList.toggle('hidden', state === 'MENU');
    this.upgradeScreenEl.classList.toggle('hidden', state !== 'UPGRADE');
    this.pauseScreenEl.classList.toggle('hidden', state !== 'PAUSED');
    this.gameOverScreenEl.classList.toggle('hidden', state !== 'GAMEOVER');

    if (state !== 'UPGRADE') {
      this.pickLock = false;
    }

    if (state === 'MENU') {
      this.hideWaveBanner();
    }
  }

  public showWaveBanner(waveNumber: number, subtitle: string): void {
    this.waveBannerTextEl.textContent = STRINGS.hud.waveBanner(waveNumber, subtitle);
    this.waveBannerEl.classList.remove('hidden', 'fade-out');
    void this.waveBannerEl.offsetWidth;
    this.waveBannerEl.classList.add('show');

    if (this.bannerTimeoutId !== null) {
      window.clearTimeout(this.bannerTimeoutId);
    }
    this.bannerTimeoutId = window.setTimeout(() => {
      this.waveBannerEl.classList.remove('show');
      this.waveBannerEl.classList.add('fade-out');
    }, 2300);
  }

  public showWaveClearBanner(waveNumber: number): void {
    this.waveBannerTextEl.textContent = STRINGS.hud.waveCleared(waveNumber);
    this.waveBannerEl.classList.remove('hidden', 'fade-out');
    void this.waveBannerEl.offsetWidth;
    this.waveBannerEl.classList.add('show');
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
    // 1. Sculpted Carapace Health Masks (5 base masks at 100 HP, +1 mask per Carapace Surge)
    this.syncCarapaceMasks(snapshot.hp, snapshot.maxHp);

    if (snapshot.level !== this.lastLevel) {
      const leveledUp = this.lastLevel > 0 && snapshot.level > this.lastLevel;
      this.levelBadgeEl.textContent = STRINGS.hud.rankLabel(snapshot.level);
      if (leveledUp) {
        this.levelBadgeEl.classList.remove('rank-gleam');
        void this.levelBadgeEl.offsetWidth;
        this.levelBadgeEl.classList.add('rank-gleam');
      }
      this.lastLevel = snapshot.level;
    }

    if (snapshot.wave !== this.lastWave) {
      this.waveLabelEl.textContent = STRINGS.hud.waveShort(snapshot.wave);
      this.lastWave = snapshot.wave;
    }

    const secs = Math.ceil(snapshot.waveTimeRemaining);
    const timerText = this.formatClock(secs);
    if (timerText !== this.lastTimerText) {
      this.waveTimerEl.textContent = timerText;
      this.waveTimerEl.classList.toggle('urgent', secs > 0 && secs <= 5);
      this.lastTimerText = timerText;
    }

    const waveProg =
      snapshot.waveDuration > 0
        ? Math.max(0, Math.min(1, 1 - snapshot.waveTimeRemaining / snapshot.waveDuration))
        : 0;
    this.waveProgressEl.style.width = `${(waveProg * 100).toFixed(1)}%`;

    if (snapshot.kills !== this.lastKills) {
      this.killsEl.textContent = `${snapshot.kills}`;
      this.lastKills = snapshot.kills;
    }

    const xpRatio = Math.max(0, Math.min(1, snapshot.xp / Math.max(1, snapshot.xpToNext)));
    this.xpFillEl.style.width = `${(xpRatio * 100).toFixed(2)}%`;

    const dashOffset = DASH_RING_CIRCUMFERENCE * (1 - snapshot.dashCooldownRatio);
    this.dashRingEl.style.strokeDashoffset = `${dashOffset.toFixed(1)}`;
    this.dashBtnEl.classList.toggle('ready', snapshot.dashCooldownRatio >= 0.999);
    this.dashBtnEl.classList.toggle('active', snapshot.isDashing);

    this.syncUpgradeStrip(snapshot.upgrades);
  }

  /**
   * Renders Sculpted Carapace Health Masks (mask_full / mask_cracked / mask_broken)
   * with organic shatter animations on damage and warm ivory gleam on heal.
   */
  private syncCarapaceMasks(hp: number, maxHp: number): void {
    const maskCount = Math.max(4, Math.min(10, Math.round(maxHp / 25) + 1));

    // Rebuild mask slots only when max mask count changes (e.g. Carapace Surge upgrade)
    if (this.maskNodes.length !== maskCount) {
      const prevCount = this.maskNodes.length;
      this.masksContainerEl.innerHTML = '';
      this.maskNodes = [];
      for (let i = 0; i < maskCount; i++) {
        const img = document.createElement('img');
        img.className = 'carapace-mask';
        img.alt = '';
        img.draggable = false;
        img.src = MASK_SRC.full;
        if (prevCount > 0 && i >= prevCount) {
          img.classList.add('mask-gleam');
        }
        this.masksContainerEl.appendChild(img);
        this.maskNodes.push(img);
      }
      if (this.prevMaskStates.length < maskCount) {
        while (this.prevMaskStates.length < maskCount) {
          this.prevMaskStates.push('broken');
        }
      } else {
        this.prevMaskStates.length = maskCount;
      }
    }

    const slice = maxHp / maskCount;
    const isCritical = hp > 0 && hp / Math.max(1, maxHp) <= 0.28;
    this.masksContainerEl.classList.toggle('critical', isCritical);

    const rankOf = (s: MaskState): number => (s === 'full' ? 2 : s === 'cracked' ? 1 : 0);

    for (let i = 0; i < maskCount; i++) {
      const maskHp = Math.max(0, Math.min(slice, hp - i * slice));
      const ratio = maskHp / slice;
      const nextState: MaskState =
        ratio <= 0.01 ? 'broken' : ratio <= 0.56 ? 'cracked' : 'full';

      const prevState = this.prevMaskStates[i];
      const img = this.maskNodes[i];

      if (prevState !== nextState) {
        img.src = MASK_SRC[nextState];
        img.dataset.state = nextState;

        if (prevState !== undefined) {
          const prevRank = rankOf(prevState);
          const nextRank = rankOf(nextState);
          if (nextRank < prevRank) {
            img.classList.remove('mask-shatter', 'mask-gleam');
            void img.offsetWidth;
            img.classList.add('mask-shatter');
          } else if (nextRank > prevRank) {
            img.classList.remove('mask-shatter', 'mask-gleam');
            void img.offsetWidth;
            img.classList.add('mask-gleam');
          }
        }
        this.prevMaskStates[i] = nextState;
      }
    }
  }

  /**
   * Renders 3 Carved Basalt Monolith Relic Tablets using real hand-inked PNG frames & icons.
   */
  public showUpgradeDraft(
    clearedWave: number,
    choices: UpgradeDefinition[],
    owned: Map<UpgradeId, number>
  ): void {
    this.currentUpgradeChoices = choices;
    this.pickLock = false;
    this.upgradeSubtitleEl.textContent = STRINGS.upgrade.subtitle(clearedWave);
    this.upgradeCardsEl.innerHTML = '';

    choices.forEach((upgrade, index) => {
      const currentStack = owned.get(upgrade.id) ?? 0;
      const nextStack = currentStack + 1;

      const tablet = document.createElement('button');
      tablet.type = 'button';
      tablet.className = 'relic-tablet';
      tablet.setAttribute('role', 'listitem');
      tablet.style.setProperty('--relic-accent', upgrade.accentColor);

      const rankMarkup =
        currentStack === 0
          ? STRINGS.upgrade.newRelic
          : STRINGS.upgrade.nextRank(nextStack);

      tablet.innerHTML = `
        <div class="tablet-inner">
          <div class="tablet-head">
            <span class="tablet-epithet">${upgrade.epithet}</span>
            <span class="tablet-rank">${rankMarkup}</span>
          </div>
          <div class="tablet-emblem" aria-hidden="true">
            <img class="tablet-icon-img" src="${upgrade.iconPath}" alt="" draggable="false" />
          </div>
          <h3 class="tablet-name">${upgrade.name}</h3>
          <span class="tablet-rule" aria-hidden="true"></span>
          <p class="tablet-desc">${upgrade.description(nextStack)}</p>
          <div class="tablet-foot">
            <span class="tablet-effect">${upgrade.shortEffect}</span>
            <span class="tablet-key" dir="ltr" aria-hidden="true">${index + 1}</span>
          </div>
        </div>
      `;

      tablet.addEventListener('click', () => {
        this.commitTabletSelection(tablet, upgrade.id);
      });

      this.upgradeCardsEl.appendChild(tablet);
    });
  }

  public pickUpgradeByIndex(index: number): void {
    const choice = this.currentUpgradeChoices[index];
    if (!choice) return;
    const tablet = this.upgradeCardsEl.children[index] as HTMLElement | undefined;
    if (tablet) {
      this.commitTabletSelection(tablet, choice.id);
    } else if (!this.pickLock) {
      this.pickLock = true;
      this.callbacks.onSelectUpgrade(choice.id);
    }
  }

  private commitTabletSelection(tablet: HTMLElement, id: UpgradeId): void {
    if (this.pickLock) return;
    this.pickLock = true;
    tablet.classList.add('chosen');
    window.setTimeout(() => {
      this.callbacks.onSelectUpgrade(id);
    }, 120);
  }

  public showGameOver(stats: RunStats): void {
    this.statWaveEl.textContent = `${stats.wave}`;
    this.statTimeEl.textContent = this.formatClock(Math.floor(stats.timeSurvived));
    this.statKillsEl.textContent = `${stats.kills}`;
    this.statLevelEl.textContent = `${stats.level}`;

    this.gameOverUpgradesEl.innerHTML = '';
    if (stats.upgrades.size > 0) {
      for (const [id, count] of stats.upgrades) {
        const def = UPGRADE_BY_ID[id];
        if (!def) continue;
        const badge = document.createElement('div');
        badge.className = 'epitaph-relic-chip';
        badge.style.setProperty('--chip-accent', def.accentColor);
        badge.innerHTML = `<img class="chip-icon-img" src="${def.iconPath}" alt="" /><span>${def.name}</span><span class="chip-count" dir="ltr">×${count}</span>`;
        this.gameOverUpgradesEl.appendChild(badge);
      }
    }
  }

  private syncUpgradeStrip(upgrades: Map<UpgradeId, number>): void {
    let sig = '';
    for (const [id, count] of upgrades) {
      sig += `${id}:${count};`;
    }
    if (sig === this.lastUpgradeSignature) return;
    this.lastUpgradeSignature = sig;

    this.upgradeStripEl.innerHTML = '';
    for (const [id, count] of upgrades) {
      const def = UPGRADE_BY_ID[id];
      if (!def) continue;
      const pip = document.createElement('div');
      pip.className = 'hud-relic-pip';
      pip.title = STRINGS.upgrade.pipTitle(def.name, count);
      pip.style.setProperty('--pip-accent', def.accentColor);
      pip.innerHTML = `<img class="pip-icon-img" src="${def.iconPath}" alt="" />${count > 1 ? `<span class="pip-count" dir="ltr">${count}</span>` : ''}`;
      this.upgradeStripEl.appendChild(pip);
    }
  }

  private formatClock(totalSeconds: number): string {
    const clamped = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }
}
