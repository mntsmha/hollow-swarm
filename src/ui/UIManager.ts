import { GameState, HudSnapshot, RunStats, UpgradeDefinition, UpgradeId } from '../core/types';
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

const DASH_RING_CIRCUMFERENCE = 2 * Math.PI * 37;

export class UIManager {
  private readonly hudEl: HTMLElement;
  private readonly startScreenEl: HTMLElement;
  private readonly upgradeScreenEl: HTMLElement;
  private readonly pauseScreenEl: HTMLElement;
  private readonly gameOverScreenEl: HTMLElement;

  private readonly hpTextEl: HTMLElement;
  private readonly hpFillEl: HTMLElement;
  private readonly hpGhostEl: HTMLElement;
  private readonly levelBadgeEl: HTMLElement;
  private readonly upgradeStripEl: HTMLElement;
  private readonly waveLabelEl: HTMLElement;
  private readonly waveTimerEl: HTMLElement;
  private readonly killsEl: HTMLElement;
  private readonly xpFillEl: HTMLElement;
  private readonly dashBtnEl: HTMLButtonElement;
  private readonly dashRingEl: SVGCircleElement;
  private readonly soundOnIconEl: HTMLElement;
  private readonly soundOffIconEl: HTMLElement;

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

  // Cached values to prevent unnecessary DOM writes at 60 FPS
  private lastHpText = '';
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

    this.hpTextEl = this.mustGet('hud-hp-text');
    this.hpFillEl = this.mustGet('hud-hp-fill');
    this.hpGhostEl = this.mustGet('hud-hp-ghost');
    this.levelBadgeEl = this.mustGet('hud-level-badge');
    this.upgradeStripEl = this.mustGet('hud-upgrade-strip');
    this.waveLabelEl = this.mustGet('hud-wave-label');
    this.waveTimerEl = this.mustGet('hud-wave-timer');
    this.killsEl = this.mustGet('hud-kills');
    this.xpFillEl = this.mustGet('hud-xp-fill');
    this.dashBtnEl = this.mustGet('btn-dash') as HTMLButtonElement;
    this.dashRingEl = this.mustGet('dash-ring-progress') as unknown as SVGCircleElement;
    this.soundOnIconEl = this.mustGet('icon-sound-on');
    this.soundOffIconEl = this.mustGet('icon-sound-off');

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

    this.bindButtons();
  }

  private mustGet(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required UI element #${id}`);
    }
    return el;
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

    // Zero-latency touch/pointer trigger for Dash button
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

    if (state === 'MENU') {
      this.hideWaveBanner();
    }
  }

  public showWaveBanner(waveNumber: number, subtitle: string): void {
    this.waveBannerTextEl.textContent = `WAVE ${waveNumber} — ${subtitle.toUpperCase()}`;
    this.waveBannerEl.classList.remove('hidden', 'fade-out');
    // Force reflow to replay animation cleanly
    void this.waveBannerEl.offsetWidth;
    this.waveBannerEl.classList.add('show');

    if (this.bannerTimeoutId !== null) {
      window.clearTimeout(this.bannerTimeoutId);
    }
    this.bannerTimeoutId = window.setTimeout(() => {
      this.waveBannerEl.classList.remove('show');
      this.waveBannerEl.classList.add('fade-out');
    }, 2100);
  }

  public showWaveClearBanner(waveNumber: number): void {
    this.waveBannerTextEl.textContent = `WAVE ${waveNumber} CLEARED`;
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
    const hpRatio = Math.max(0, Math.min(1, snapshot.hp / Math.max(1, snapshot.maxHp)));
    const hpPct = `${(hpRatio * 100).toFixed(1)}%`;
    this.hpFillEl.style.width = hpPct;
    this.hpGhostEl.style.width = hpPct;
    this.hpFillEl.classList.toggle('critical', hpRatio <= 0.3);

    const hpText = `${Math.ceil(snapshot.hp)} / ${snapshot.maxHp}`;
    if (hpText !== this.lastHpText) {
      this.hpTextEl.textContent = hpText;
      this.lastHpText = hpText;
    }

    if (snapshot.level !== this.lastLevel) {
      this.levelBadgeEl.textContent = `LV ${snapshot.level}`;
      this.lastLevel = snapshot.level;
    }

    if (snapshot.wave !== this.lastWave) {
      this.waveLabelEl.textContent = `WAVE ${snapshot.wave}`;
      this.lastWave = snapshot.wave;
    }

    const secs = Math.ceil(snapshot.waveTimeRemaining);
    const timerText = this.formatClock(secs);
    if (timerText !== this.lastTimerText) {
      this.waveTimerEl.textContent = timerText;
      this.waveTimerEl.classList.toggle('urgent', secs > 0 && secs <= 5);
      this.lastTimerText = timerText;
    }

    if (snapshot.kills !== this.lastKills) {
      this.killsEl.textContent = `${snapshot.kills}`;
      this.lastKills = snapshot.kills;
    }

    const xpRatio = Math.max(0, Math.min(1, snapshot.xp / Math.max(1, snapshot.xpToNext)));
    this.xpFillEl.style.width = `${(xpRatio * 100).toFixed(2)}%`;

    // Dash radial cooldown indicator
    const dashOffset = DASH_RING_CIRCUMFERENCE * (1 - snapshot.dashCooldownRatio);
    this.dashRingEl.style.strokeDashoffset = `${dashOffset.toFixed(1)}`;
    this.dashBtnEl.classList.toggle('ready', snapshot.dashCooldownRatio >= 0.999);
    this.dashBtnEl.classList.toggle('active', snapshot.isDashing);

    // Compact upgrade strip
    this.syncUpgradeStrip(snapshot.upgrades);
  }

  public showUpgradeDraft(
    clearedWave: number,
    choices: UpgradeDefinition[],
    owned: Map<UpgradeId, number>
  ): void {
    this.currentUpgradeChoices = choices;
    this.upgradeSubtitleEl.textContent = `WAVE ${clearedWave} CLEARED — PREPARE FOR WAVE ${clearedWave + 1}`;
    this.upgradeCardsEl.innerHTML = '';

    choices.forEach((upgrade, index) => {
      const currentStack = owned.get(upgrade.id) ?? 0;
      const nextStack = currentStack + 1;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'upgrade-card';
      card.setAttribute('role', 'listitem');
      card.style.setProperty('--card-accent', upgrade.accentColor);

      const levelLabel = currentStack === 0 ? 'NEW' : `LV ${currentStack} → ${nextStack}`;

      card.innerHTML = `
        <div class="upgrade-card-top">
          <span class="upgrade-cat">${upgrade.category}</span>
          <span class="upgrade-lvl">${levelLabel}</span>
        </div>
        <div class="upgrade-icon-box" aria-hidden="true">${upgrade.iconSvg}</div>
        <h3 class="upgrade-name">${upgrade.name}</h3>
        <p class="upgrade-desc">${upgrade.description(nextStack)}</p>
        <div class="upgrade-card-foot">
          <span class="upgrade-tag">${upgrade.shortTag}</span>
          <span class="upgrade-hotkey">${index + 1}</span>
        </div>
      `;

      card.addEventListener('click', () => {
        this.callbacks.onSelectUpgrade(upgrade.id);
      });

      this.upgradeCardsEl.appendChild(card);
    });
  }

  public pickUpgradeByIndex(index: number): void {
    const choice = this.currentUpgradeChoices[index];
    if (choice) {
      this.callbacks.onSelectUpgrade(choice.id);
    }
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
        badge.className = 'summary-upgrade-chip';
        badge.style.setProperty('--chip-accent', def.accentColor);
        badge.innerHTML = `<span class="chip-icon">${def.iconSvg}</span><span>${def.name}</span><span class="chip-count">×${count}</span>`;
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
      const pill = document.createElement('div');
      pill.className = 'hud-upgrade-pip';
      pill.title = `${def.name} (Lv ${count})`;
      pill.style.setProperty('--pip-accent', def.accentColor);
      pill.innerHTML = `<span class="pip-icon">${def.iconSvg}</span>${count > 1 ? `<span class="pip-count">${count}</span>` : ''}`;
      this.upgradeStripEl.appendChild(pill);
    }
  }

  private formatClock(totalSeconds: number): string {
    const clamped = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }
}
