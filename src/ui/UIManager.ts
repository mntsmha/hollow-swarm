import {
  ActivePowerUpBadge,
  GameState,
  HudSnapshot,
  RunStats,
  ShopOffer,
  WeaponInstance,
} from '../core/types';
import { PALETTE, PLAYER_CONFIG, TIER_COLORS } from '../data/config';
import { STRINGS } from '../data/strings';
import { UPGRADE_BY_ID } from '../data/upgrades';
import { WEAPONS, getWeaponStatLines } from '../data/weapons';
import { NetworkStatus } from '../systems/NetworkSystem';
import { getUpgradeIconSvg, getWeaponIconSvg } from './WeaponIcons';

export interface UICallbacks {
  onStartGame: () => void;
  onRestartGame: () => void;
  onReturnToMenu: () => void;
  onPauseToggle: () => void;
  onResumeGame: () => void;
  onMuteToggle: () => boolean;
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
  onDisconnectContinueSolo: () => void;
  onDisconnectBackToMenu: () => void;
}

const DASH_RING_CIRCUMFERENCE = 2 * Math.PI * 39;
const XP_RING_CIRCUMFERENCE = 2 * Math.PI * 28;
const PU_RING_CIRCUMFERENCE = 2 * Math.PI * 14;

export class UIManager {
  private readonly hudEl: HTMLElement;
  private readonly startScreenEl: HTMLElement;
  private readonly coopLobbyEl: HTMLElement;
  private readonly disconnectScreenEl: HTMLElement;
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
  private readonly powerUpsEl: HTMLElement;
  private readonly teammateWrapEl: HTMLElement;
  private readonly teammateDotEl: HTMLElement;
  private readonly teammateFillEl: HTMLElement;
  private readonly teammateTextEl: HTMLElement;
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

  // Shop elements
  private readonly shopTitleEl: HTMLElement;
  private readonly shopCoopStatusEl: HTMLElement;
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
  private readonly retryBtnEl: HTMLButtonElement;

  private readonly callbacks: UICallbacks;
  private currentOffers: ShopOffer[] = [];
  private levelPopTimeoutId: number | null = null;
  private copyResetTimeoutId: number | null = null;
  private coopLobbyOpen = false;
  private coopModeView: 'choice' | 'host' | 'guest' = 'choice';

  // Cached HUD state
  private lastHpText = '';
  private lastLevel = -1;
  private lastWave = -1;
  private lastTimerSecs = -1;
  private lastKills = -1;
  private lastShards = -1;
  private lastPowerUpKey = '';
  private lastTeammateKey = '';

  constructor(callbacks: UICallbacks) {
    this.callbacks = callbacks;

    this.hudEl = this.mustGet('hud-overlay');
    this.startScreenEl = this.mustGet('screen-start');
    this.coopLobbyEl = this.mustGet('screen-coop-lobby');
    this.disconnectScreenEl = this.mustGet('screen-disconnect');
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
    this.powerUpsEl = this.mustGet('hud-powerups');
    this.teammateWrapEl = this.mustGet('hud-teammate');
    this.teammateDotEl = this.mustGet('hud-teammate-dot');
    this.teammateFillEl = this.mustGet('hud-teammate-fill');
    this.teammateTextEl = this.mustGet('hud-teammate-text');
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

    this.coopChoiceViewEl = this.mustGet('coop-choice-view');
    this.coopHostViewEl = this.mustGet('coop-host-view');
    this.coopGuestViewEl = this.mustGet('coop-guest-view');
    this.coopRoomCodeEl = this.mustGet('coop-room-code');
    this.coopCopyBtnEl = this.mustGet('btn-coop-copy') as HTMLButtonElement;
    this.coopHostStatusEl = this.mustGet('coop-host-status');
    this.coopStartBtnEl = this.mustGet('btn-coop-start') as HTMLButtonElement;
    this.coopCodeInputEl = this.mustGet('input-coop-code') as HTMLInputElement;
    this.coopGuestStatusEl = this.mustGet('coop-guest-status');

    this.shopTitleEl = this.mustGet('shop-title');
    this.shopCoopStatusEl = this.mustGet('shop-coop-status');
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
    this.retryBtnEl = this.mustGet('btn-retry') as HTMLButtonElement;

    this.dashRingEl.style.strokeDasharray = `${DASH_RING_CIRCUMFERENCE}`;
    this.dashRingEl.style.strokeDashoffset = '0';

    this.xpRingEl.style.strokeDasharray = `${XP_RING_CIRCUMFERENCE}`;
    this.xpRingEl.style.strokeDashoffset = `${XP_RING_CIRCUMFERENCE}`;

    this.applyStaticStrings();
    this.bindButtons();
  }

  public get isCoopLobbyOpen(): boolean {
    return this.coopLobbyOpen;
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
    this.mustGet('btn-coop-open').textContent = STRINGS.start.coop;
    this.startMuteBtnEl.textContent = STRINGS.start.soundOn;
    this.mustGet('btn-start-fullscreen').textContent = STRINGS.start.fullscreen;

    this.mustGet('coop-title').textContent = STRINGS.coop.title;
    this.mustGet('btn-coop-host').textContent = STRINGS.coop.createRoom;
    this.mustGet('btn-coop-join-view').textContent = STRINGS.coop.joinRoom;
    this.coopCopyBtnEl.textContent = STRINGS.coop.copy;
    this.coopStartBtnEl.textContent = STRINGS.coop.startRun;
    this.mustGet('btn-coop-join-go').textContent = STRINGS.coop.joinBtn;
    this.mustGet('btn-coop-back').textContent = STRINGS.coop.back;

    this.mustGet('disconnect-title').textContent = STRINGS.coop.disconnectTitle;
    this.mustGet('btn-disconnect-solo').textContent = STRINGS.coop.continueSolo;
    this.mustGet('btn-disconnect-menu').textContent = STRINGS.coop.backToMenu;

    this.shopTitleEl.textContent = STRINGS.shop.title;
    this.mustGet('pause-title').textContent = STRINGS.pause.title;
    this.mustGet('btn-resume').textContent = STRINGS.pause.resume;
    this.mustGet('btn-pause-restart').textContent = STRINGS.pause.restart;

    this.mustGet('gameover-title').textContent = STRINGS.gameOver.title;
    this.mustGet('stat-wave-label').textContent = STRINGS.gameOver.statWave;
    this.mustGet('stat-time-label').textContent = STRINGS.gameOver.statTime;
    this.mustGet('stat-kills-label').textContent = STRINGS.gameOver.statKills;
    this.mustGet('stat-level-label').textContent = STRINGS.gameOver.statLevel;
    this.retryBtnEl.textContent = STRINGS.gameOver.retry;
    this.mustGet('btn-gameover-menu').textContent = STRINGS.gameOver.backToMenu;
    this.mustGet('portrait-hint-text').textContent = STRINGS.portraitHint;
  }

  public resetHudState(): void {
    this.lastHpText = '';
    this.lastLevel = -1;
    this.lastWave = -1;
    this.lastTimerSecs = -1;
    this.lastKills = -1;
    this.lastShards = -1;
    this.lastPowerUpKey = '';
    this.lastTeammateKey = '';
    this.powerUpsEl.innerHTML = '';
    this.teammateWrapEl.classList.add('hidden');
    this.xpRingEl.style.strokeDashoffset = `${XP_RING_CIRCUMFERENCE}`;
  }

  private bindButtons(): void {
    this.mustGet('btn-start').addEventListener('click', () => {
      this.closeCoopLobby();
      this.callbacks.onStartGame();
    });

    this.mustGet('btn-coop-open').addEventListener('click', () => {
      this.openCoopLobby();
    });

    this.mustGet('btn-coop-host').addEventListener('click', () => {
      this.showCoopView('host');
      this.callbacks.onCoopCreateRoom();
    });

    this.mustGet('btn-coop-join-view').addEventListener('click', () => {
      this.showCoopView('guest');
      this.coopCodeInputEl.value = '';
      this.coopGuestStatusEl.classList.add('hidden');
      this.coopCodeInputEl.focus();
    });

    this.coopCopyBtnEl.addEventListener('click', () => {
      const code = this.coopRoomCodeEl.textContent?.trim() ?? '';
      if (!code || code === '----') return;
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(code).catch(() => undefined);
      }
      this.coopCopyBtnEl.textContent = STRINGS.coop.copied;
      if (this.copyResetTimeoutId !== null) window.clearTimeout(this.copyResetTimeoutId);
      this.copyResetTimeoutId = window.setTimeout(() => {
        this.coopCopyBtnEl.textContent = STRINGS.coop.copy;
      }, 1500);
    });

    this.coopStartBtnEl.addEventListener('click', () => {
      this.callbacks.onCoopStartRun();
    });

    const triggerJoin = () => {
      const raw = this.coopCodeInputEl.value.trim().toUpperCase();
      if (raw.length !== 4) {
        this.coopGuestStatusEl.textContent = STRINGS.coop.invalidCode;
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
      this.hideDisconnectModal();
      this.callbacks.onDisconnectContinueSolo();
    });

    this.mustGet('btn-disconnect-menu').addEventListener('click', () => {
      this.hideDisconnectModal();
      this.callbacks.onDisconnectBackToMenu();
    });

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

  public openCoopLobby(): void {
    this.coopLobbyOpen = true;
    this.showCoopView('choice');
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
  }

  public updateCoopNetworkStatus(role: 'solo' | 'host' | 'guest', status: NetworkStatus, code: string): void {
    if (role === 'host') {
      this.coopRoomCodeEl.textContent = code || '----';
      if (status === 'creating') {
        this.coopHostStatusEl.textContent = STRINGS.coop.creating;
        this.coopHostStatusEl.className = 'coop-status-pill';
        this.coopStartBtnEl.disabled = true;
      } else if (status === 'waiting') {
        this.coopHostStatusEl.textContent = STRINGS.coop.waitingFriend;
        this.coopHostStatusEl.className = 'coop-status-pill';
        this.coopStartBtnEl.disabled = true;
      } else if (status === 'connected') {
        this.coopHostStatusEl.textContent = STRINGS.coop.connectedHost;
        this.coopHostStatusEl.className = 'coop-status-pill connected';
        this.coopStartBtnEl.disabled = false;
      } else if (status === 'error') {
        this.coopHostStatusEl.textContent = STRINGS.coop.connectError;
        this.coopHostStatusEl.className = 'coop-status-pill error';
        this.coopStartBtnEl.disabled = true;
      }
    } else if (role === 'guest') {
      this.coopGuestStatusEl.classList.remove('hidden');
      if (status === 'connecting') {
        this.coopGuestStatusEl.textContent = STRINGS.coop.connecting;
        this.coopGuestStatusEl.className = 'coop-status-pill';
      } else if (status === 'connected') {
        this.coopGuestStatusEl.textContent = STRINGS.coop.connectedGuest;
        this.coopGuestStatusEl.className = 'coop-status-pill connected';
      } else if (status === 'error') {
        this.coopGuestStatusEl.textContent = STRINGS.coop.connectError;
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

  private syncMuteUI(muted: boolean): void {
    this.soundOnIconEl.classList.toggle('hidden', muted);
    this.soundOffIconEl.classList.toggle('hidden', !muted);
    this.startMuteBtnEl.textContent = muted ? STRINGS.start.soundOff : STRINGS.start.soundOn;
  }

  public setState(state: GameState): void {
    if (state !== 'MENU') {
      this.closeCoopLobby();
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
    const curHp = Math.ceil(snapshot.hp);
    const maxHp = Math.max(1, Math.round(snapshot.maxHp));
    const hpRatio = Math.max(0, Math.min(1, snapshot.hp / maxHp));
    this.hpFillEl.style.width = `${(hpRatio * 100).toFixed(1)}%`;

    const hpText = snapshot.downed ? STRINGS.coop.downedTag : `${curHp} / ${maxHp}`;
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
          <div class="pu-badge" title="${STRINGS.powerups[b.kind]}">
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
        tm.reviveProgress > 0.02 ? STRINGS.coop.revivingHint : STRINGS.coop.downedTag;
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
    this.currentOffers = offers;
    this.shopShardsEl.textContent = `${shards}`;
    this.shopWeaponsLabelEl.textContent = STRINGS.shop.weaponsCount(
      weapons.length,
      PLAYER_CONFIG.maxWeapons
    );

    this.rerollBtnEl.textContent = STRINGS.shop.reroll(rerollCost);
    this.rerollBtnEl.disabled = shards < rerollCost || Boolean(coopReadyState?.selfReady);

    if (coopReadyState?.isCoop) {
      this.nextWaveBtnEl.textContent = coopReadyState.selfReady
        ? STRINGS.shop.readyWaiting
        : STRINGS.shop.ready;
      this.nextWaveBtnEl.disabled = coopReadyState.selfReady;
      if (coopReadyState.friendReady) {
        this.shopCoopStatusEl.textContent = STRINGS.shop.friendReady;
        this.shopCoopStatusEl.classList.remove('hidden');
      } else {
        this.shopCoopStatusEl.classList.add('hidden');
      }
    } else {
      this.nextWaveBtnEl.textContent = STRINGS.shop.nextWave(clearedWave + 1);
      this.nextWaveBtnEl.disabled = false;
      this.shopCoopStatusEl.classList.add('hidden');
    }

    const lockedByReady = Boolean(coopReadyState?.selfReady);

    this.shopWeaponSlotsEl.innerHTML = '';
    for (let i = 0; i < PLAYER_CONFIG.maxWeapons; i++) {
      const w = weapons[i];
      if (w) {
        const def = WEAPONS[w.weaponId];
        const tierColor = TIER_COLORS[Math.max(0, Math.min(3, w.tier - 1))];
        const refund = Math.max(8, Math.round(def.baseCost * w.tier * 0.45));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'weapon-slot-box filled';
        btn.style.setProperty('--tier-color', tierColor);
        btn.title =
          weapons.length > 1
            ? `${def.name} (${STRINGS.shop.tierLabel(w.tier)}) — ${STRINGS.shop.sellHint(refund)}`
            : `${def.name} (${STRINGS.shop.tierLabel(w.tier)})`;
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
            ${lockedByReady || offer.purchased || !canAfford || !canAcquire ? 'disabled' : ''}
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

  public pickOfferByIndex(index: number): void {
    const offer = this.currentOffers[index];
    if (!offer || offer.purchased) return;
    this.callbacks.onBuyOffer(offer.offerId);
  }

  public showGameOver(stats: RunStats, isGuest = false): void {
    this.statWaveEl.textContent = `${stats.wave}`;
    this.statTimeEl.textContent = this.formatClock(Math.floor(stats.timeSurvived));
    this.statKillsEl.textContent = `${stats.kills}`;
    this.statLevelEl.textContent = `${stats.level}`;

    this.retryBtnEl.disabled = isGuest;
    this.retryBtnEl.textContent = isGuest ? STRINGS.gameOver.waitingHostRestart : STRINGS.gameOver.retry;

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
