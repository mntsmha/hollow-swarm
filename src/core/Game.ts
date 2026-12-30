import { AudioEngine } from '../audio/AudioEngine';
import {
  ARENA_CONFIG,
  COOP_CONFIG,
  GAME_FEEL_CONFIG,
  PALETTE,
  computeArenaBounds,
  getOptimalDpr,
} from '../data/config';
import { ENEMIES } from '../data/enemies';
import { HEROES } from '../data/heroes';
import { setLang } from '../data/i18n';
import {
  calculateRunGoldenSpores,
  getMetaBonuses,
  getMetaUpgradeNextCost,
} from '../data/metaUpgrades';
import {
  loadMetaState,
  loadSettings,
  saveMetaState,
  saveSettings,
} from '../data/storage';
import { rollShopOffers } from '../data/upgrades';
import { Enemy, EnemyActionEvent } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { AcidPuddle, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import { ArenaSystem } from '../systems/ArenaSystem';
import { CollisionCallbacks, CollisionSystem } from '../systems/CollisionSystem';
import { CombatContext, CombatSystem } from '../systems/CombatSystem';
import { HazardSystem, SkyMeteor } from '../systems/HazardSystem';
import {
  GuestInputState,
  NET_ANIM_PHASES,
  NET_ARCHETYPES,
  NET_BEAM_PHASES,
  NET_ENEMY_STATES,
  NET_EV_AUTO_REVIVE,
  NET_EV_BOMB,
  NET_EV_BOSS_CHARGE,
  NET_EV_BOSS_CHEST,
  NET_EV_BOSS_INTRO,
  NET_EV_BOSS_SLAM,
  NET_EV_BOSS_VOLLEY,
  NET_EV_DASH,
  NET_EV_DIE,
  NET_EV_EXPLODE,
  NET_EV_LEVEL,
  NET_EV_METEOR,
  NET_EV_POWERUP,
  NET_EV_REVIVE,
  NET_EV_SHIELD,
  NET_EV_SLASH,
  NET_EV_THRUST,
  NET_GAME_STATES,
  NET_GEM_TIERS,
  NET_HERO_IDS,
  NET_POWERUP_KINDS,
  NET_PROJ_STYLES,
  NET_WEAPON_IDS,
  NetAcidTuple,
  NetBossChestTuple,
  NetBurrowTuple,
  NetCloneTuple,
  NetEnemyTuple,
  NetGemTuple,
  NetMeteorTuple,
  NetPacket,
  NetPlayerTuple,
  NetPowerUpTuple,
  NetProjTuple,
  NetShopSync,
  NetShortEvent,
  NetSporeCloudTuple,
  NetWeaponTuple,
  NetWorldSnapshot,
  NetworkSystem,
} from '../systems/NetworkSystem';
import { ParticleSystem } from '../systems/ParticleSystem';
import { ActiveShroomClone, PowerUpSystem } from '../systems/PowerUpSystem';
import { RenderSystem } from '../systems/RenderSystem';
import { WaveSystem } from '../systems/WaveSystem';
import { UIManager } from '../ui/UIManager';
import { Camera } from './Camera';
import { GameLoop } from './GameLoop';
import { InputManager } from './InputManager';
import {
  ArenaBounds,
  BossLootChest,
  EnemyArchetypeId,
  GameSettings,
  GameState,
  HeroId,
  MapPowerUp,
  MetaProgressionState,
  MetaUpgradeId,
  PendingBurrow,
  PlayerLoadout,
  PowerUpKind,
  RunStats,
  ShopOffer,
  SporeTrailCloud,
  WeaponInstance,
  clamp,
  distSq,
  lerp,
  normalize,
  randRange,
} from './types';

let nextAttractBurrowId = 90000;
let nextBossChestId = 1;
let nextSporeCloudId = 1;

interface GuestInterpTarget {
  x: number;
  y: number;
}

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private readonly loop: GameLoop;
  private readonly camera: Camera;
  private readonly input: InputManager;
  private readonly audio: AudioEngine;
  private readonly ui: UIManager;

  private readonly renderer: RenderSystem;
  private readonly particles: ParticleSystem;
  private readonly combat: CombatSystem;
  private readonly collision: CollisionSystem;
  public readonly waves: WaveSystem;
  public readonly hazards: HazardSystem;
  public readonly arena: ArenaSystem;
  public readonly powerUps: PowerUpSystem;
  public readonly net: NetworkSystem;

  // Persistent v0.9 Settings & Meta-Progression state
  private settings: GameSettings;
  private meta: MetaProgressionState;
  private hostLoadout: PlayerLoadout;
  private guestLoadout: PlayerLoadout = { heroId: 'classic', starterWeapon: 'spine_shooter' };
  private coopPauseMenuOpen = false;

  private state: GameState = 'MENU';
  private elapsedTime = 0;
  private runTimeSurvived = 0;
  private kills = 0;
  private bossesDefeated = 0;
  private runChestSpores = 0;
  private damageDealt = 0;
  private dashesUsed = 0;
  private waveClearTimer = 0;
  private bossChestClearTimer = 0;
  private damageVignetteAlpha = 0;

  // Shrinking Arena dynamic state
  private arenaScale = 1.0;
  private arenaScaleFrom = 1.0;
  private arenaScaleTarget = 1.0;
  private arenaShrinkTimer = 0;
  private arenaShrinkDustTimer = 0;
  public arenaBounds: ArenaBounds = computeArenaBounds(1.0);

  // Live Start Screen Attract-Mode state
  private attractSpawnTimer = 0.8;
  private attractOrbitAngle = 0;
  private attractWaveIdx = 0;

  // Independent Shop state for Host (P1) & Guest (P2)
  private shopOffers: ShopOffer[] = [];
  private rerollCount = 0;
  private guestShopOffers: ShopOffer[] = [];
  private guestRerollCount = 0;
  private hostShopReady = false;
  private guestShopReady = false;
  private guestShopSnapshot: NetShopSync | null = null;

  // Co-op Networking, Sequencing & Client-Side Prediction state
  private remoteGuestInput: GuestInputState = { mx: 0, my: 0, dash: false };
  private lastHostInputSeq = -1;
  private guestDashPending = false;
  private netSnapTimer = 0;
  private netInputTimer = 0;
  private guestInputSeq = 0;
  private netSnapSeq = 0;
  private lastAppliedSnapSeq = -1;
  private readonly pendingNetEvents: NetShortEvent[] = [];
  private lastSentMx = 0;
  private lastSentMy = 0;
  private disconnectedPauseActive = false;

  // Zero-GC Reusable Guest Entity Maps & Pools (ZERO per-packet object allocations!)
  private readonly guestSeenIds = new Set<number>();
  private readonly guestEnemyMap = new Map<number, Enemy>();
  private readonly guestEnemyTargets = new Map<number, GuestInterpTarget>();
  private readonly guestEnemyBurrowPrev = new Map<number, GuestInterpTarget>();
  private readonly guestProjectileMap = new Map<number, Projectile>();
  private readonly guestProjectilePool: Projectile[] = [];
  private readonly guestAcidMap = new Map<number, AcidPuddle>();
  private readonly guestAcidPool: AcidPuddle[] = [];
  private readonly guestGemMap = new Map<number, XpGem>();
  private readonly guestGemPool: XpGem[] = [];
  private readonly guestGemTargets = new Map<number, GuestInterpTarget>();
  private readonly guestBurrowMap = new Map<number, PendingBurrow>();
  private readonly guestPowerUpMap = new Map<number, MapPowerUp>();
  private readonly guestMeteorMap = new Map<number, SkyMeteor>();
  private readonly guestCloneMap = new Map<number, ActiveShroomClone>();
  private readonly guestCloneTargets = new Map<number, GuestInterpTarget>();
  private readonly guestP1Target: GuestInterpTarget = { x: 0, y: 0 };
  private readonly guestP2Target: GuestInterpTarget = { x: 0, y: 0 };
  private guestHasTargets = false;
  private guestP1StepDustTimer = 0;
  private guestBeamScorchTimer = 0;
  private guestWaveNumber = 1;
  private guestWaveTimeRem = 28;
  private guestWaveDuration = 28;

  public player: Player;
  public player2: Player | null = null;
  public enemies: Enemy[] = [];
  public projectiles: Projectile[] = [];
  public acidPuddles: AcidPuddle[] = [];
  public xpGems: XpGem[] = [];
  public bossChests: BossLootChest[] = [];
  public sporeClouds: SporeTrailCloud[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;

    // Load persisted Settings & Meta-Progression before UI renders
    this.settings = loadSettings();
    this.meta = loadMetaState();
    setLang(this.settings.lang);
    this.hostLoadout = {
      heroId: this.meta.selectedHero,
      starterWeapon: this.meta.selectedWeapon,
    };

    this.camera = new Camera();
    this.audio = new AudioEngine();
    this.particles = new ParticleSystem();
    this.renderer = new RenderSystem();
    this.combat = new CombatSystem();
    this.collision = new CollisionSystem();
    this.waves = new WaveSystem();
    this.hazards = new HazardSystem();
    this.arena = new ArenaSystem();
    this.powerUps = new PowerUpSystem();

    this.player = new Player(ARENA_CONFIG.width * 0.5, ARENA_CONFIG.height * 0.5, 'host', 1);

    this.net = new NetworkSystem({
      onStatusChange: (status, code) => {
        this.ui.updateCoopNetworkStatus(this.net.role, status, code);
        if (status === 'connected') {
          const mine: PlayerLoadout = {
            heroId: this.meta.selectedHero,
            starterWeapon: this.meta.selectedWeapon,
          };
          if (this.net.role === 'host') {
            this.hostLoadout = { ...mine };
          } else if (this.net.role === 'guest') {
            this.guestLoadout = { ...mine };
          }
          this.net.sendReliable({
            t: 'lobby_loadout',
            heroId: mine.heroId,
            starterWeapon: mine.starterWeapon,
          });
        }
      },
      onPacket: (pkt) => this.handleNetPacket(pkt),
      onDisconnect: () => this.handlePeerDisconnected(),
    });

    this.input = new InputManager(this.canvas, {
      onPauseToggle: () => this.togglePause(),
      onUpgradeHotkey: (idx) => {
        if (this.state === 'UPGRADE') {
          this.ui.pickOfferByIndex(idx);
        }
      },
      onConfirmHotkey: () => {
        if (this.ui.isOverlayModalOpen || this.disconnectedPauseActive) return;
        if (this.state === 'GAMEOVER') {
          if (this.net.role !== 'guest') {
            this.startNewRun(this.net.role === 'host' && this.net.isConnected);
          }
        } else if (this.state === 'PAUSED') {
          this.resumeGame();
        } else if (this.state === 'UPGRADE') {
          this.handleShopReadyOrNextWave();
        }
      },
      onUserGesture: () => this.audio.unlock(),
    });

    this.ui = new UIManager({
      onStartSoloRun: (loadout) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.handleSelectLoadout(loadout);
        this.hostLoadout = { ...loadout };
        this.net.disconnect(true);
        this.startNewRun(false);
      },
      onRestartGame: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        if (this.net.role === 'guest') return;
        this.startNewRun(this.net.role === 'host' && this.net.isConnected);
      },
      onReturnToMenu: () => {
        this.audio.playUiClick();
        this.returnToMenu();
      },
      onPauseToggle: () => {
        this.audio.playUiClick();
        this.togglePause();
      },
      onResumeGame: () => {
        this.audio.playUiClick();
        this.resumeGame();
      },
      onDashPress: () => this.input.triggerDash(),
      onBuyOffer: (offerId) => this.handleBuyOffer(offerId),
      onRerollShop: () => this.handleRerollShop(),
      onSellWeapon: (uid) => this.handleSellWeapon(uid),
      onStartNextWave: () => this.handleShopReadyOrNextWave(),
      onCoopCreateRoom: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.hostLoadout = {
          heroId: this.meta.selectedHero,
          starterWeapon: this.meta.selectedWeapon,
        };
        this.guestLoadout = { heroId: 'classic', starterWeapon: 'spine_shooter' };
        this.ui.updateCoopFriendLoadout(null);
        this.net.createRoom();
      },
      onCoopJoinRoom: (code) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.guestLoadout = {
          heroId: this.meta.selectedHero,
          starterWeapon: this.meta.selectedWeapon,
        };
        this.ui.updateCoopFriendLoadout(null);
        this.net.joinRoom(code);
      },
      onCoopStartRun: () => {
        if (this.net.role === 'host' && this.net.isConnected) {
          this.audio.playUiClick();
          this.startNewRun(true);
        }
      },
      onCoopCancelLobby: () => {
        this.audio.playUiClick();
        this.net.disconnect(true);
        this.ui.updateCoopFriendLoadout(null);
      },
      onCoopLoadoutChange: (loadout) => {
        this.audio.playUiClick();
        this.handleSelectLoadout(loadout);
        if (this.net.role === 'host') {
          this.hostLoadout = { ...loadout };
        } else if (this.net.role === 'guest') {
          this.guestLoadout = { ...loadout };
        }
        if (this.net.isConnected) {
          this.net.sendReliable({
            t: 'lobby_loadout',
            heroId: loadout.heroId,
            starterWeapon: loadout.starterWeapon,
          });
        }
      },
      onDisconnectContinueSolo: () => this.continueSoloAfterDisconnect(),
      onDisconnectBackToMenu: () => this.returnToMenu(),
      onUpdateSettings: (partial) => this.handleUpdateSettings(partial),
      onBuyMetaUpgrade: (id) => this.handleBuyMetaUpgrade(id),
      onUnlockHero: (id) => this.handleUnlockHero(id),
      onSelectLoadout: (loadout) => {
        this.audio.playUiClick();
        this.handleSelectLoadout(loadout);
      },
      onUiClick: () => {
        this.audio.unlock();
        this.audio.playUiClick();
      },
    });

    this.applyAllSettings();
    this.ui.syncMetaState(this.meta);

    this.loop = new GameLoop(
      (dt) => this.fixedUpdate(dt),
      (_alpha, realDt) => this.renderFrame(realDt)
    );

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    // Expose clean verification & QA handle on window
    (window as unknown as Record<string, unknown>).__hollowSwarm = {
      getStats: () => ({
        fps: this.loop.currentFps,
        state: this.state,
        role: this.net.role,
        transport: this.net.transport,
        roomCode: this.net.roomCode,
        wave: this.net.role === 'guest' ? this.guestWaveNumber : this.waves.currentWave,
        enemies: this.enemies.length,
        bossChests: this.bossChests.length,
        sporeClouds: this.sporeClouds.length,
        particles: this.particles.activeParticleCount,
        powerUps: this.powerUps.items.length,
        clones: this.powerUps.clones.length,
        players: this.getActivePlayers().length,
        arenaBakes: this.renderer.arenaBakeCount,
        net: this.net.getNetStats(),
        settings: { ...this.settings },
        meta: { ...this.meta },
        boss: (() => {
          const b = this.enemies.find((e) => e.isBoss && e.alive);
          return b
            ? { hp: Math.round(b.hp), maxHp: b.maxHp, state: b.state, x: Math.round(b.x), y: Math.round(b.y) }
            : null;
        })(),
        p1: {
          heroId: this.player.heroId,
          x: Math.round(this.player.x),
          y: Math.round(this.player.y),
          hp: this.player.hp,
          maxHp: this.player.maxHp,
          stealth: this.player.stealthTimer,
          shield: this.player.shieldHits,
          revives: this.player.revivesRemaining,
        },
        p2: this.player2
          ? {
              heroId: this.player2.heroId,
              x: Math.round(this.player2.x),
              y: Math.round(this.player2.y),
              hp: this.player2.hp,
              downed: this.player2.downed,
            }
          : null,
      }),
      addGoldenSpores: (amount: number) => {
        this.meta.goldenSpores = Math.max(0, this.meta.goldenSpores + Math.round(amount));
        saveMetaState(this.meta);
        this.ui.syncMetaState(this.meta);
        return this.meta.goldenSpores;
      },
      spawnPowerUp: (kind?: PowerUpKind) =>
        this.powerUps.spawnPowerUp(this.arenaBounds, this.getActivePlayers(), kind),
      jumpToWave: (w: number) => {
        if (this.state === 'PLAYING' && this.net.role !== 'guest') {
          this.enemies.length = 0;
          this.projectiles.length = 0;
          this.bossChests.length = 0;
          this.bossChestClearTimer = 0;
          const def = this.waves.startWave(w, this.isCoopActive);
          this.hazards.configureForWave(def.hazards, this.isCoopActive);
          this.beginArenaShrink(def.arenaScale);
          this.pushHudUpdate();
        }
      },
      damageBoss: (amount: number) => {
        const b = this.enemies.find((e) => e.isBoss && e.alive);
        if (!b) return false;
        const combatCtx = this.createCombatContext();
        this.combat.damageEnemy(b, amount, 1, 0, 20, combatCtx, PALETTE.amberBright, 1.15);
        return true;
      },
      openShopNow: () => {
        if (this.state === 'PLAYING' && this.net.role !== 'guest') {
          this.openShop();
        }
      },
    };

    this.setupMenuAttractMode();
    this.setState('MENU');
    this.loop.start();
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.settings.vibration) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore browser vibration restrictions
      }
    }
  }

  private applyAllSettings(): void {
    setLang(this.settings.lang);
    this.audio.setMusicVolume(this.settings.musicVolume);
    this.audio.setSfxVolume(this.settings.sfxVolume);
    this.camera.setShakeEnabled(this.settings.screenShake);
    this.particles.damageNumbersEnabled = this.settings.damageNumbers;
    this.input.configureControls(this.settings.joystickMode, this.settings.touchSize);
    this.ui.applySettings(this.settings);
  }

  private handleUpdateSettings(partial: Partial<GameSettings>): void {
    const langChanged = partial.lang !== undefined && partial.lang !== this.settings.lang;
    this.settings = { ...this.settings, ...partial };
    saveSettings(this.settings);
    this.applyAllSettings();
    if (langChanged) {
      this.audio.unlock();
      this.audio.playLangSwitch();
      this.ui.syncMetaState(this.meta);
      if (this.state === 'UPGRADE') {
        this.refreshShopUI();
      }
      if (this.state === 'PLAYING' || this.state === 'PAUSED') {
        this.pushHudUpdate();
      }
    }
  }

  private handleBuyMetaUpgrade(id: MetaUpgradeId): void {
    const lvl = this.meta.upgrades[id] ?? 0;
    const cost = getMetaUpgradeNextCost(id, lvl);
    if (cost === null || this.meta.goldenSpores < cost) return;
    this.meta.goldenSpores -= cost;
    this.meta.upgrades[id] = lvl + 1;
    saveMetaState(this.meta);
    this.audio.unlock();
    this.audio.playMetaUpgrade();
    this.ui.syncMetaState(this.meta);
  }

  private handleUnlockHero(id: HeroId): void {
    if (this.meta.unlockedHeroes.includes(id)) {
      this.meta.selectedHero = id;
      saveMetaState(this.meta);
      this.ui.syncMetaState(this.meta);
      return;
    }
    const cost = HEROES[id].unlockCost;
    if (this.meta.goldenSpores < cost) return;
    this.meta.goldenSpores -= cost;
    this.meta.unlockedHeroes.push(id);
    this.meta.selectedHero = id;
    saveMetaState(this.meta);
    this.audio.unlock();
    this.audio.playMetaUpgrade();
    this.ui.syncMetaState(this.meta);
  }

  private handleSelectLoadout(loadout: PlayerLoadout): void {
    if (this.meta.unlockedHeroes.includes(loadout.heroId)) {
      this.meta.selectedHero = loadout.heroId;
    }
    this.meta.selectedWeapon = loadout.starterWeapon;
    saveMetaState(this.meta);
    this.ui.syncMetaState(this.meta);
  }

  private get isCoopActive(): boolean {
    return this.player2 !== null;
  }

  private getActivePlayers(): Player[] {
    return this.player2 ? [this.player, this.player2] : [this.player];
  }

  private getLocalPlayer(): Player {
    if (this.net.role === 'guest' && this.player2) {
      return this.player2;
    }
    return this.player;
  }

  private setArenaScaleImmediate(scale: number): void {
    this.arenaScale = scale;
    this.arenaScaleFrom = scale;
    this.arenaScaleTarget = scale;
    this.arenaShrinkTimer = 0;
    this.arenaBounds = computeArenaBounds(scale);
    this.renderer.invalidateArenaCache();
  }

  private beginArenaShrink(targetScale: number): void {
    this.arenaScaleFrom = this.arenaScale;
    this.arenaScaleTarget = targetScale;
    if (Math.abs(targetScale - this.arenaScale) > 0.002) {
      this.arenaShrinkTimer = ARENA_CONFIG.shrinkAnimDuration;
      this.arenaShrinkDustTimer = 0;
      this.audio.playArenaShrink();
      this.camera.addTrauma(0.22);
    } else {
      this.setArenaScaleImmediate(targetScale);
    }
  }

  private updateArenaShrink(dt: number): void {
    if (this.arenaShrinkTimer <= 0) return;

    this.arenaShrinkTimer = Math.max(0, this.arenaShrinkTimer - dt);
    const t = clamp(1 - this.arenaShrinkTimer / ARENA_CONFIG.shrinkAnimDuration, 0, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    this.arenaScale = this.arenaScaleFrom + (this.arenaScaleTarget - this.arenaScaleFrom) * eased;
    this.arenaBounds = computeArenaBounds(this.arenaScale);
    if (this.arenaShrinkTimer <= 0) {
      this.renderer.invalidateArenaCache();
    }

    this.arenaShrinkDustTimer -= dt;
    if (this.arenaShrinkDustTimer <= 0) {
      this.arenaShrinkDustTimer = 0.065;
      this.particles.spawnWallShrinkDust(this.arenaBounds);
      this.camera.addTrauma(0.03);
    }

    const players = this.getActivePlayers();
    for (let i = 0; i < players.length; i++) {
      players[i].clampToBounds(this.arenaBounds);
    }
    for (let i = 0; i < this.enemies.length; i++) {
      this.enemies[i].clampToBounds(this.arenaBounds);
    }
    this.waves.clampPendingBurrows(this.arenaBounds);
    this.hazards.clampToBounds(this.arenaBounds);
    this.powerUps.clampToBounds(this.arenaBounds);
  }

  private setupMenuAttractMode(): void {
    this.setArenaScaleImmediate(1.0);
    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;

    this.player = new Player(cx, cy, 'host', 1);
    this.player2 = null;
    this.player.weapons.length = 0;
    this.player.addWeapon('bone_scythe', 2);
    this.player.addWeapon('ember_launcher', 1);
    this.player.addWeapon('mushroom_spear', 1);
    this.player.addWeapon('venom_wand', 1);
    this.player.updateWeaponSlots();

    this.enemies = [];
    this.projectiles = [];
    this.acidPuddles = [];
    this.xpGems = [];
    this.particles.clear();
    this.waves.clearBurrows();
    this.hazards.clear();
    this.powerUps.clear();
    this.attractSpawnTimer = 0.7;
    this.attractOrbitAngle = 0.4;
    this.attractWaveIdx = 0;

    const initialSpawns: { arch: EnemyArchetypeId; angle: number; dist: number }[] = [
      { arch: 'swarmer', angle: 2.3, dist: 210 },
      { arch: 'swarmer', angle: 3.1, dist: 245 },
      { arch: 'burrower', angle: -2.2, dist: 230 },
      { arch: 'flyer', angle: -1.4, dist: 270 },
      { arch: 'drone', angle: 1.65, dist: 295 },
    ];
    for (const s of initialSpawns) {
      this.enemies.push(
        new Enemy(
          s.arch,
          cx + Math.cos(s.angle) * s.dist,
          cy + Math.sin(s.angle) * s.dist,
          0.95,
          0.9,
          cx,
          2
        )
      );
    }

    this.camera.snapTo(this.player.x + 120, this.player.y, this.arenaBounds);
  }

  public startNewRun(coop = false): void {
    this.audio.unlock();
    this.loop.clearHitStop();
    this.disconnectedPauseActive = false;
    this.coopPauseMenuOpen = false;
    this.ui.setCoopOverlayPause(false, false);
    this.ui.hideDisconnectModal();
    this.ui.closeCoopLobby();

    this.setArenaScaleImmediate(1.0);
    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;

    const metaBonuses = getMetaBonuses(this.meta);

    if (coop) {
      this.player = new Player(cx - 48, cy, 'host', 1, {
        heroId: this.hostLoadout.heroId,
        starterWeapon: this.hostLoadout.starterWeapon,
        metaBonuses,
      });
      this.player2 = new Player(cx + 48, cy, 'guest', 2, {
        heroId: this.guestLoadout.heroId,
        starterWeapon: this.guestLoadout.starterWeapon,
        metaBonuses,
      });
    } else {
      this.player = new Player(cx, cy, 'host', 1, {
        heroId: this.hostLoadout.heroId,
        starterWeapon: this.hostLoadout.starterWeapon,
        metaBonuses,
      });
      this.player2 = null;
    }

    this.enemies = [];
    this.projectiles = [];
    this.acidPuddles = [];
    this.xpGems = [];
    this.bossChests = [];
    this.sporeClouds = [];
    this.shopOffers = [];
    this.guestShopOffers = [];
    this.rerollCount = 0;
    this.guestRerollCount = 0;
    this.hostShopReady = false;
    this.guestShopReady = false;
    this.guestShopSnapshot = null;
    this.pendingNetEvents.length = 0;
    this.remoteGuestInput = { mx: 0, my: 0, dash: false };
    this.lastHostInputSeq = -1;
    this.guestDashPending = false;
    this.guestInputSeq = 0;
    this.netSnapSeq = 0;
    this.lastAppliedSnapSeq = -1;
    this.clearGuestCaches();

    this.particles.clear();
    this.waves.clearBurrows();
    this.hazards.clear();
    this.powerUps.clear();
    this.ui.resetHudState();

    this.runTimeSurvived = 0;
    this.kills = 0;
    this.bossesDefeated = 0;
    this.runChestSpores = 0;
    this.damageDealt = 0;
    this.dashesUsed = 0;
    this.waveClearTimer = 0;
    this.bossChestClearTimer = 0;
    this.damageVignetteAlpha = 0;

    const waveDef = this.waves.startWave(1, coop);
    this.setArenaScaleImmediate(waveDef.arenaScale);
    this.arena.resetRun();
    this.arena.configureForWave(1, this.arenaBounds);
    this.renderer.invalidateArenaCache();
    this.hazards.configureForWave(waveDef.hazards, coop);
    this.powerUps.resetForWave();

    const localPl = this.getLocalPlayer();
    this.camera.snapTo(localPl.x, localPl.y, this.arenaBounds);

    if (coop && this.net.role === 'host') {
      this.net.sendReliable({
        t: 'start',
        p1Hero: this.hostLoadout.heroId,
        p1Weapon: this.hostLoadout.starterWeapon,
        p2Hero: this.guestLoadout.heroId,
        p2Weapon: this.guestLoadout.starterWeapon,
      });
    }

    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.ui.pulseWaveCrest();
    this.pushHudUpdate();

    if (coop && this.net.role === 'host') {
      this.broadcastHostSnapshot(true);
    }
  }

  private clearGuestCaches(): void {
    this.guestSeenIds.clear();
    this.guestEnemyMap.clear();
    this.guestEnemyTargets.clear();
    this.guestEnemyBurrowPrev.clear();
    this.guestProjectileMap.clear();
    this.guestAcidMap.clear();
    this.guestGemMap.clear();
    this.guestGemTargets.clear();
    this.guestBurrowMap.clear();
    this.guestPowerUpMap.clear();
    this.guestMeteorMap.clear();
    this.guestCloneMap.clear();
    this.guestCloneTargets.clear();
    this.guestHasTargets = false;
    this.guestP1StepDustTimer = 0;
    this.guestBeamScorchTimer = 0;
  }

  private returnToMenu(): void {
    this.disconnectedPauseActive = false;
    this.coopPauseMenuOpen = false;
    this.ui.setCoopOverlayPause(false, false);
    this.ui.hideDisconnectModal();
    this.ui.closeCoopLobby();
    this.net.disconnect(true);
    this.bossChests.length = 0;
    this.sporeClouds.length = 0;
    this.setupMenuAttractMode();
    this.setState('MENU');
  }

  private setState(next: GameState): void {
    this.state = next;
    this.input.setGameplayActive((next === 'PLAYING' || next === 'WAVE_CLEAR') && !this.coopPauseMenuOpen);
    // Continuous BGM: never restarts between Menu, Shop, Combat, and Boss!
    if (next === 'PLAYING' || next === 'WAVE_CLEAR') {
      const hasBoss = this.enemies.some((e) => e.isBoss && e.alive);
      this.audio.setBgmMode(hasBoss ? 'boss' : 'combat');
    } else if (next === 'UPGRADE' || next === 'PAUSED') {
      this.audio.setBgmMode('shop');
    } else {
      this.audio.setBgmMode('menu');
    }
    this.audio.setSfxSilenced(next === 'MENU');
    this.ui.setState(next);
  }

  private togglePause(): void {
    if (this.net.isConnected) {
      // In Co-op, open a non-blocking local Pause/Settings/Leave overlay so players can tweak settings or disconnect cleanly!
      if (this.state === 'PLAYING') {
        this.coopPauseMenuOpen = !this.coopPauseMenuOpen;
        this.input.setGameplayActive(!this.coopPauseMenuOpen);
        this.ui.setCoopOverlayPause(this.coopPauseMenuOpen, true);
      }
      return;
    }
    if (this.state === 'PLAYING') {
      this.setState('PAUSED');
    } else if (this.state === 'PAUSED') {
      this.resumeGame();
    }
  }

  private resumeGame(): void {
    if (this.coopPauseMenuOpen) {
      this.coopPauseMenuOpen = false;
      this.input.setGameplayActive(this.state === 'PLAYING' || this.state === 'WAVE_CLEAR');
      this.ui.setCoopOverlayPause(false, this.net.isConnected);
      return;
    }
    if (this.state === 'PAUSED') {
      this.setState('PLAYING');
    }
  }

  // ==================== BETWEEN-WAVE SYNCHRONIZED SHOP ====================

  private getCurrentRerollCost(rerolls: number): number {
    const wave = this.waves.currentWave;
    return 8 + wave * 3 + rerolls * (5 + wave);
  }

  private openShop(): void {
    const bonus = 10 + this.waves.currentWave * 3;
    this.player.shards += bonus;
    this.rerollCount = 0;
    this.hostShopReady = false;
    this.guestShopReady = false;

    this.shopOffers = rollShopOffers(
      this.player.weapons,
      this.player.upgrades,
      this.waves.currentWave,
      this.player.hp / Math.max(1, this.player.maxHp)
    );

    if (this.player2) {
      // Revive downed teammate at shop break with modest HP so both shop cleanly
      if (this.player2.downed) {
        this.player2.downed = false;
        this.player2.hp = Math.round(this.player2.maxHp * 0.45);
      }
      if (this.player.downed) {
        this.player.downed = false;
        this.player.hp = Math.round(this.player.maxHp * 0.45);
      }
      this.player2.shards += bonus;
      this.guestRerollCount = 0;
      this.guestShopOffers = rollShopOffers(
        this.player2.weapons,
        this.player2.upgrades,
        this.waves.currentWave,
        this.player2.hp / Math.max(1, this.player2.maxHp)
      );
      this.sendGuestShopSync();
    }

    this.refreshShopUI();
    this.setState('UPGRADE');
    if (this.net.role === 'host' && this.net.isConnected) {
      this.broadcastHostSnapshot(true);
    }
  }

  private sendGuestShopSync(): void {
    if (!this.player2 || this.net.role !== 'host' || !this.net.isConnected) return;
    const sync: NetShopSync = {
      wave: this.waves.currentWave,
      shards: this.player2.shards,
      rerollCost: this.getCurrentRerollCost(this.guestRerollCount),
      weapons: this.player2.weapons.map((w) => ({
        uid: w.uid,
        weaponId: w.weaponId,
        tier: w.tier,
      })),
      offers: this.guestShopOffers,
      hostReady: this.hostShopReady,
      guestReady: this.guestShopReady,
    };
    this.net.send({ t: 'shop', data: sync });
  }

  private refreshShopUI(): void {
    if (this.net.role === 'guest') {
      const snap = this.guestShopSnapshot;
      if (!snap) return;
      this.ui.renderShop(
        snap.wave,
        snap.shards,
        snap.rerollCost,
        snap.weapons,
        snap.offers,
        {
          isCoop: true,
          selfReady: snap.guestReady,
          friendReady: snap.hostReady,
        }
      );
      this.pushHudUpdate();
      return;
    }

    this.ui.renderShop(
      this.waves.currentWave,
      this.player.shards,
      this.getCurrentRerollCost(this.rerollCount),
      this.player.weapons,
      this.shopOffers,
      this.isCoopActive
        ? {
            isCoop: true,
            selfReady: this.hostShopReady,
            friendReady: this.guestShopReady,
          }
        : undefined
    );
    this.pushHudUpdate();
  }

  private handleBuyOffer(offerId: string): void {
    if (this.state !== 'UPGRADE') return;
    this.audio.unlock();

    if (this.net.role === 'guest') {
      this.net.send({ t: 'shop_buy', offerId });
      this.audio.playShopBuy();
      return;
    }

    if (this.hostShopReady) return;
    if (this.executeBuyForPlayer(this.player, this.shopOffers, offerId)) {
      this.audio.playShopBuy();
      this.refreshShopUI();
    }
  }

  private executeBuyForPlayer(player: Player, offers: ShopOffer[], offerId: string): boolean {
    const offer = offers.find((o) => o.offerId === offerId);
    if (!offer || offer.purchased) return false;
    if (player.shards < offer.cost) return false;

    if (offer.kind === 'weapon') {
      const outcome = player.acquireWeapon(offer.weaponId, offer.tier);
      if (outcome === 'full') return false;
      player.shards -= offer.cost;
      offer.purchased = true;
    } else {
      player.shards -= offer.cost;
      player.applyUpgrade(offer.upgradeId);
      offer.purchased = true;
    }
    return true;
  }

  private handleRerollShop(): void {
    if (this.state !== 'UPGRADE') return;
    this.audio.unlock();

    if (this.net.role === 'guest') {
      this.net.send({ t: 'shop_reroll' });
      this.audio.playShopBuy();
      return;
    }

    if (this.hostShopReady) return;
    const cost = this.getCurrentRerollCost(this.rerollCount);
    if (this.player.shards < cost) return;
    this.player.shards -= cost;
    this.rerollCount += 1;
    this.shopOffers = rollShopOffers(
      this.player.weapons,
      this.player.upgrades,
      this.waves.currentWave,
      this.player.hp / Math.max(1, this.player.maxHp)
    );
    this.audio.playShopBuy();
    this.refreshShopUI();
  }

  private handleSellWeapon(uid: number): void {
    if (this.state !== 'UPGRADE') return;
    this.audio.unlock();

    if (this.net.role === 'guest') {
      this.net.send({ t: 'shop_sell', uid });
      this.audio.playXpPickup();
      return;
    }

    if (this.hostShopReady) return;
    const refund = this.player.sellWeapon(uid);
    if (refund <= 0) return;
    this.player.shards += refund;
    this.audio.playXpPickup();
    this.refreshShopUI();
  }

  private handleShopReadyOrNextWave(): void {
    if (this.state !== 'UPGRADE') return;
    this.audio.unlock();

    if (this.net.role === 'guest') {
      if (this.guestShopSnapshot && !this.guestShopSnapshot.guestReady) {
        this.guestShopSnapshot.guestReady = true;
        this.net.send({ t: 'shop_ready', ready: true });
        this.refreshShopUI();
      }
      return;
    }

    if (this.isCoopActive && this.net.isConnected) {
      this.hostShopReady = true;
      this.sendGuestShopSync();
      this.refreshShopUI();
      if (this.hostShopReady && this.guestShopReady) {
        this.startNextWaveFromShop();
      }
      return;
    }

    this.startNextWaveFromShop();
  }

  private startNextWaveFromShop(): void {
    if (this.state !== 'UPGRADE') return;
    this.audio.unlock();

    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;
    const players = this.getActivePlayers();

    for (let i = 0; i < players.length; i++) {
      const pl = players[i];
      pl.downed = false;
      pl.reviveProgress = 0;
      pl.clearPowerUps();
      pl.hp = Math.min(pl.maxHp, pl.hp + Math.round(pl.maxHp * 0.15));
      pl.x = players.length > 1 ? cx + (i === 0 ? -48 : 48) : cx;
      pl.y = cy;
      pl.vx = 0;
      pl.vy = 0;
      pl.updateWeaponSlots();
    }

    this.projectiles = [];
    this.acidPuddles = [];
    this.bossChests = [];
    this.sporeClouds = [];
    this.bossChestClearTimer = 0;
    this.powerUps.resetForWave();

    const nextDef = this.waves.startWave(this.waves.currentWave + 1, this.isCoopActive);
    this.hazards.configureForWave(nextDef.hazards, this.isCoopActive);
    this.beginArenaShrink(nextDef.arenaScale);
    this.arena.configureForWave(nextDef.wave, computeArenaBounds(nextDef.arenaScale));
    const safeP1 = this.arena.getSafeSpawnPoint(this.player.x, this.player.y, this.player.radius, this.arenaBounds);
    this.player.x = safeP1.x;
    this.player.y = safeP1.y;
    if (this.player2) {
      const safeP2 = this.arena.getSafeSpawnPoint(this.player2.x, this.player2.y, this.player2.radius, this.arenaBounds);
      this.player2.x = safeP2.x;
      this.player2.y = safeP2.y;
    }
    this.renderer.invalidateArenaCache();
    this.camera.snapTo(this.player.x, this.player.y, this.arenaBounds);

    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.ui.pulseWaveCrest();
    this.pushHudUpdate();

    if (this.net.role === 'host' && this.net.isConnected) {
      this.broadcastHostSnapshot(true);
    }
  }

  private triggerWaveClear(): void {
    this.setState('WAVE_CLEAR');
    this.waveClearTimer = GAME_FEEL_CONFIG.waveClearDelay;
    this.bossChestClearTimer = 0;
    this.audio.playWaveClear();
    this.ui.pulseWaveCrest();
    this.camera.addTrauma(0.14);

    this.waves.clearBurrows();
    this.hazards.clear();
    this.powerUps.clear();
    this.bossChests.length = 0;
    this.sporeClouds.length = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      e.alive = false;
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      const len = Math.max(0.001, Math.hypot(dx, dy));
      this.particles.spawnEnemyDeathBurst(
        e.x,
        e.y,
        e.def.bodyColor,
        e.def.ichorColor,
        e.radius * 0.85,
        dx / len,
        dy / len
      );
      this.xpGems.push(
        new XpGem(
          e.x,
          e.y,
          Math.max(2, Math.round(e.def.xpValue * 0.5)),
          Math.max(1, Math.round(e.def.shardValue * 0.5)),
          'small'
        )
      );
    }
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.acidPuddles.length = 0;

    for (let i = 0; i < this.xpGems.length; i++) {
      this.xpGems[i].magnetized = true;
    }
  }

  private triggerGameOver(): void {
    this.coopPauseMenuOpen = false;
    this.ui.setCoopOverlayPause(false, false);
    this.audio.playGameOver();
    this.camera.addTrauma(0.5);
    this.vibrate([80, 40, 120]);
    this.hazards.clear();
    this.powerUps.clear();
    this.bossChests.length = 0;
    this.sporeClouds.length = 0;
    this.particles.spawnExplosion(
      this.player.x,
      this.player.y,
      110,
      PALETTE.fungalCrimson,
      PALETTE.warmBone
    );

    // Award persistent Golden Spores for waves reached, kills, and bosses defeated!
    // (Chest spores were already banked immediately on pickup, so only bank end-of-run spores here!)
    const endRunSpores = calculateRunGoldenSpores(
      this.waves.currentWave,
      this.kills,
      this.bossesDefeated,
      0
    );
    this.meta.goldenSpores += endRunSpores;
    saveMetaState(this.meta);
    this.ui.syncMetaState(this.meta);

    const totalRunSpores = endRunSpores + this.runChestSpores;

    const hostStats: RunStats = {
      wave: this.waves.currentWave,
      kills: this.kills,
      shards: this.player.shards,
      timeSurvived: this.runTimeSurvived,
      level: this.player.level,
      damageDealt: this.damageDealt,
      dashesUsed: this.dashesUsed,
      weapons: this.player.weapons.map((w) => ({ weaponId: w.weaponId, tier: w.tier })),
      isCoop: this.isCoopActive,
      heroId: this.player.heroId,
      bossesDefeated: this.bossesDefeated,
      goldenSporesEarned: totalRunSpores,
      totalGoldenSpores: this.meta.goldenSpores,
    };

    if (this.player2 && this.net.role === 'host' && this.net.isConnected) {
      const guestStats: RunStats = {
        ...hostStats,
        shards: this.player2.shards,
        level: this.player2.level,
        heroId: this.player2.heroId,
        weapons: this.player2.weapons.map((w) => ({ weaponId: w.weaponId, tier: w.tier })),
      };
      this.net.send({ t: 'gameover', stats: guestStats });
    }

    this.ui.showGameOver(hostStats, false);
    this.setState('GAMEOVER');
  }

  private handleBossDefeated(boss: Enemy): void {
    this.bossesDefeated += 1;
    this.waves.bossDefeatedInWave = true;
    this.waves.clearBurrows();
    this.audio.setBgmMode('combat');
    this.vibrate([45, 25, 85]);

    // Clear leftover enemy projectiles cleanly on boss defeat
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      if (this.projectiles[i].owner === 'enemy') {
        this.projectiles.splice(i, 1);
      }
    }

    // Spawn the Brood Queen's Loot Chest right where she fell!
    const pad = 54;
    const cx = clamp(boss.x, this.arenaBounds.left + pad, this.arenaBounds.right - pad);
    const cy = clamp(boss.y, this.arenaBounds.top + pad, this.arenaBounds.bottom - pad);
    const tier = boss.bossTier;
    this.bossChests.push({
      id: nextBossChestId++,
      x: cx,
      y: cy,
      shards: 45 + tier * 20,
      goldenSpores: 28 + tier * 18,
      healFraction: 0.3,
      age: 0,
      opened: false,
    });
    this.bossChestClearTimer = 9.0;
  }

  private collectBossChest(chest: BossLootChest): void {
    if (chest.opened) return;
    chest.opened = true;
    this.audio.playBossChest();
    this.particles.spawnBossChestBurst(chest.x, chest.y);
    this.camera.addTrauma(0.18);
    this.vibrate([25, 20, 45]);

    const players = this.getActivePlayers();
    for (let i = 0; i < players.length; i++) {
      const pl = players[i];
      pl.shards += chest.shards;
      if (pl.isAlive) {
        const healAmt = Math.max(10, Math.round(pl.maxHp * chest.healFraction));
        pl.hp = Math.min(pl.maxHp, pl.hp + healAmt);
      }
    }

    this.runChestSpores += chest.goldenSpores;
    this.meta.goldenSpores += chest.goldenSpores;
    saveMetaState(this.meta);
    this.ui.syncMetaState(this.meta);

    this.particles.spawnFloatingText(
      chest.x,
      chest.y - 24,
      `+${chest.goldenSpores}`,
      PALETTE.amberBright,
      1.32,
      true
    );
    if (this.net.role === 'host' && this.net.isConnected && this.pendingNetEvents.length < 14) {
      this.pendingNetEvents.push([NET_EV_BOSS_CHEST, Math.round(chest.x), Math.round(chest.y)]);
    }

    // Short celebratory beat so player sees the burst before transitioning to Shop
    this.bossChestClearTimer = 1.15;
  }

  private createCombatContext(): CombatContext {
    const isHostNet = this.net.role === 'host' && this.net.isConnected;
    return {
      time: this.elapsedTime,
      bounds: this.arenaBounds,
      player: this.player,
      players: this.getActivePlayers(),
      enemies: this.enemies,
      projectiles: this.projectiles,
      acidPuddles: this.acidPuddles,
      xpGems: this.xpGems,
      particles: this.particles,
      camera: this.camera,
      loop: this.loop,
      audio: this.audio,
      onKill: () => {
        if (this.state === 'PLAYING') {
          this.kills += 1;
        }
      },
      onBossKilled: (boss) => {
        if (this.state === 'PLAYING') {
          this.handleBossDefeated(boss);
        }
      },
      onDamageDealt: (amt) => {
        if (this.state === 'PLAYING') {
          this.damageDealt += amt;
        }
      },
      onNetVfx: isHostNet
        ? (k, x, y, a, b, c) => {
            if (this.pendingNetEvents.length >= 14) return;
            const rx = Math.round(x);
            const ry = Math.round(y);
            if (k === 'die') {
              this.pendingNetEvents.push([NET_EV_DIE, rx, ry, Math.round(a ?? 0)]);
            } else if (k === 'sl') {
              this.pendingNetEvents.push([
                NET_EV_SLASH,
                rx,
                ry,
                Math.round((a ?? 0) * 100),
                Math.round(b ?? 80),
                Math.round(c ?? 1),
              ]);
            } else if (k === 'thr') {
              this.pendingNetEvents.push([
                NET_EV_THRUST,
                rx,
                ry,
                Math.round(a ?? x),
                Math.round(b ?? y),
              ]);
            } else if (k === 'exp') {
              this.pendingNetEvents.push([
                NET_EV_EXPLODE,
                rx,
                ry,
                Math.round(a ?? 80),
                Math.round(b ?? 0),
              ]);
            } else if (k === 'bomb') {
              this.pendingNetEvents.push([NET_EV_BOMB, rx, ry, Math.round(a ?? 330)]);
            } else if (k === 'pu') {
              this.pendingNetEvents.push([NET_EV_POWERUP, rx, ry, Math.round(a ?? 0)]);
            } else if (k === 'shd') {
              this.pendingNetEvents.push([NET_EV_SHIELD, rx, ry]);
            } else if (k === 'lvl') {
              this.pendingNetEvents.push([NET_EV_LEVEL, rx, ry]);
            } else if (k === 'rev') {
              this.pendingNetEvents.push([NET_EV_REVIVE, rx, ry]);
            } else if (k === 'met') {
              this.pendingNetEvents.push([
                NET_EV_METEOR,
                rx,
                ry,
                Math.round(a ?? 46),
                Math.round(b ?? 0),
              ]);
            }
          }
        : undefined,
    };
  }

  // ==================== NETWORK HANDLERS (HOST & GUEST) ====================

  private handleNetPacket(pkt: NetPacket): void {
    if (this.net.role === 'host') {
      if (pkt.t === 'lobby_loadout') {
        this.guestLoadout = {
          heroId: pkt.heroId,
          starterWeapon: pkt.starterWeapon,
        };
        this.ui.updateCoopFriendLoadout(this.guestLoadout);
        return;
      }
      if (pkt.t === 'in') {
        // Ignore stale out-of-order movement packets on unreliable channel (always honor reliable dashes)
        if (pkt.d === 1) {
          this.guestDashPending = true;
        }
        if (pkt.q >= this.lastHostInputSeq) {
          this.lastHostInputSeq = pkt.q;
          this.remoteGuestInput.mx = clamp(pkt.mx / 100, -1, 1);
          this.remoteGuestInput.my = clamp(pkt.my / 100, -1, 1);
        }
      } else if (pkt.t === 'shop_buy' && this.state === 'UPGRADE' && this.player2 && !this.guestShopReady) {
        if (this.executeBuyForPlayer(this.player2, this.guestShopOffers, pkt.offerId)) {
          this.sendGuestShopSync();
        }
      } else if (pkt.t === 'shop_reroll' && this.state === 'UPGRADE' && this.player2 && !this.guestShopReady) {
        const cost = this.getCurrentRerollCost(this.guestRerollCount);
        if (this.player2.shards >= cost) {
          this.player2.shards -= cost;
          this.guestRerollCount += 1;
          this.guestShopOffers = rollShopOffers(
            this.player2.weapons,
            this.player2.upgrades,
            this.waves.currentWave,
            this.player2.hp / Math.max(1, this.player2.maxHp)
          );
          this.sendGuestShopSync();
        }
      } else if (pkt.t === 'shop_sell' && this.state === 'UPGRADE' && this.player2 && !this.guestShopReady) {
        const refund = this.player2.sellWeapon(pkt.uid);
        if (refund > 0) {
          this.player2.shards += refund;
          this.sendGuestShopSync();
        }
      } else if (pkt.t === 'shop_ready' && this.state === 'UPGRADE') {
        this.guestShopReady = Boolean(pkt.ready);
        this.sendGuestShopSync();
        this.refreshShopUI();
        if (this.hostShopReady && this.guestShopReady) {
          this.startNextWaveFromShop();
        }
      }
      return;
    }

    // GUEST RECEIVING FROM HOST
    if (this.net.role === 'guest') {
      if (pkt.t === 'lobby_loadout') {
        this.hostLoadout = {
          heroId: pkt.heroId,
          starterWeapon: pkt.starterWeapon,
        };
        this.ui.updateCoopFriendLoadout(this.hostLoadout);
      } else if (pkt.t === 'start') {
        this.initGuestRunState(pkt.p1Hero, pkt.p1Weapon, pkt.p2Hero, pkt.p2Weapon);
      } else if (pkt.t === 'snap') {
        this.applyGuestSnapshot(pkt.data);
      } else if (pkt.t === 'shop') {
        this.guestShopSnapshot = pkt.data;
        if (this.state !== 'UPGRADE') {
          this.setState('UPGRADE');
        }
        this.refreshShopUI();
      } else if (pkt.t === 'gameover') {
        // Persist Golden Spores earned for Guest on their own device too!
        const earned = pkt.stats.goldenSporesEarned ?? 0;
        if (earned > 0) {
          this.meta.goldenSpores += earned;
          saveMetaState(this.meta);
          this.ui.syncMetaState(this.meta);
        }
        this.audio.playGameOver();
        this.ui.showGameOver(
          { ...pkt.stats, totalGoldenSpores: this.meta.goldenSpores },
          true
        );
        this.setState('GAMEOVER');
      }
    }
  }

  private initGuestRunState(
    p1Hero: HeroId = 'classic',
    p1Weapon: PlayerLoadout['starterWeapon'] = 'spine_shooter',
    p2Hero: HeroId = 'classic',
    p2Weapon: PlayerLoadout['starterWeapon'] = 'spine_shooter'
  ): void {
    this.audio.unlock();
    this.disconnectedPauseActive = false;
    this.coopPauseMenuOpen = false;
    this.ui.setCoopOverlayPause(false, false);
    this.ui.hideDisconnectModal();
    this.ui.closeCoopLobby();
    this.ui.resetHudState();
    this.particles.clear();
    this.waves.clearBurrows();
    this.hazards.clear();
    this.powerUps.clear();
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.acidPuddles.length = 0;
    this.xpGems.length = 0;
    this.bossChests.length = 0;
    this.sporeClouds.length = 0;
    this.clearGuestCaches();
    this.guestInputSeq = 0;
    this.lastAppliedSnapSeq = -1;
    this.guestWaveNumber = 1;

    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;
    this.player = new Player(cx - 48, cy, 'host', 1, { heroId: p1Hero, starterWeapon: p1Weapon });
    this.player2 = new Player(cx + 48, cy, 'guest', 2, { heroId: p2Hero, starterWeapon: p2Weapon });
    this.setArenaScaleImmediate(1.0);
    this.camera.snapTo(this.player2.x, this.player2.y, this.arenaBounds);

    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.ui.pulseWaveCrest();
  }

  private handlePeerDisconnected(): void {
    if (this.state === 'MENU') {
      this.ui.updateCoopNetworkStatus(this.net.role, 'error', this.net.roomCode);
      return;
    }
    this.disconnectedPauseActive = true;
    const canContinueSolo = this.net.role === 'host' && (this.state === 'PLAYING' || this.state === 'UPGRADE');
    this.ui.showDisconnectModal(canContinueSolo);
  }

  private continueSoloAfterDisconnect(): void {
    this.disconnectedPauseActive = false;
    this.net.disconnect(true);
    this.player2 = null;
    if (this.player.downed) {
      this.player.completeRevive();
    }
    if (this.state === 'UPGRADE') {
      this.hostShopReady = false;
      this.guestShopReady = false;
      this.refreshShopUI();
    }
    this.pushHudUpdate();
  }

  // ==================== COMPACT INTEGER HOST SNAPSHOT SERIALIZATION (20 Hz) ====================

  private serializeWeaponTuple(w: WeaponInstance): NetWeaponTuple {
    return [
      w.uid,
      NET_WEAPON_IDS.indexOf(w.weaponId),
      w.tier,
      Math.round(w.aimAngle * 100),
      NET_ANIM_PHASES.indexOf(w.animPhase),
      Math.round(w.animElapsed * 1000),
      Math.round(w.animDuration * 1000),
      Math.round(w.attackAngle * 100),
      Math.round(w.attackReach),
      w.sweepDir,
      Math.round(w.recoil * 100),
    ];
  }

  private serializePlayerTuple(p: Player): NetPlayerTuple {
    const flags =
      (p.isMoving ? 1 : 0) |
      (p.isDashing ? 2 : 0) |
      (p.downed ? 4 : 0) |
      (p.facingSign > 0 ? 8 : 0);
    const heroIdx = Math.max(0, NET_HERO_IDS.indexOf(p.heroId));
    return [
      Math.round(p.x),
      Math.round(p.y),
      Math.round(p.vx),
      Math.round(p.vy),
      Math.round(p.hp),
      Math.round(p.maxHp),
      Math.round(p.xp),
      Math.round(p.xpToNext),
      p.level,
      p.shards,
      Math.round(p.facingAngle * 100),
      Math.round(p.lookAngle * 100),
      flags,
      Math.round(p.dashCooldownRatio * 100),
      Math.round(p.invulnTimer * 100),
      Math.round(p.hitFlashTimer * 100),
      Math.round(p.reviveProgress * 100),
      Math.round(p.stealthTimer * 10),
      Math.round(p.shieldTimer * 10),
      p.shieldHits,
      Math.round(p.cloneTimer * 10),
      Math.round(p.moveSpeed),
      Math.round(p.dashCooldownDuration * 100),
      p.weapons.map((w) => this.serializeWeaponTuple(w)),
      heroIdx,
    ];
  }

  private broadcastHostSnapshot(reliable = false): void {
    if (this.net.role !== 'host' || !this.net.isConnected || !this.player2) return;

    const cl: NetCloneTuple[] = [];
    for (let i = 0; i < this.powerUps.clones.length; i++) {
      const c = this.powerUps.clones[i];
      const cFlags = (c.actor.isMoving ? 1 : 0) | (c.actor.facingSign > 0 ? 2 : 0);
      cl.push([
        c.id,
        c.ownerPlayerId,
        Math.round(c.actor.x),
        Math.round(c.actor.y),
        cFlags,
        Math.round(c.actor.lookAngle * 100),
        Math.round(c.lifetime * 10),
        c.actor.weapons.map((w) => this.serializeWeaponTuple(w)),
        Math.max(0, NET_HERO_IDS.indexOf(c.actor.heroId)),
      ]);
    }

    const en: NetEnemyTuple[] = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const stIdx = NET_ENEMY_STATES.indexOf(e.state);
      const flags =
        (e.facingSign > 0 ? 1 : 0) |
        (e.hitFlashTimer > 0 ? 2 : 0) |
        (e.squashTimer > 0 ? 4 : 0);
      let extraA = 0;
      let extraB = 0;
      if (e.state === 'windup' || e.state === 'boss_charge_windup') {
        extraA = Math.round(e.telegraphProgress * 100);
        extraB = Math.round(Math.atan2(e.telegraphDirY, e.telegraphDirX) * 100);
      } else if (e.state === 'boss_slam_windup') {
        extraA = Math.round(e.bossSlamProgress * 100);
        extraB = Math.round(e.bossSlamRadius);
      } else if (e.state === 'boss_volley_windup') {
        extraA = Math.round(e.bossVolleyProgress * 100);
      } else if (e.state === 'aim') {
        extraA = Math.round((e.archetype === 'flyer' ? e.emberChargeRatio : e.spitChargeRatio) * 100);
        extraB = Math.round(e.spitSacInflate * 100);
      } else if (e.state === 'burrow_dive' || e.state === 'burrow_warn') {
        extraA = Math.round(e.burrowDiveProgress * 100);
        extraB = Math.round(e.burrowWarnProgress * 100);
      } else if (e.state === 'prime') {
        extraA = Math.round(e.primeProgress * 100);
        extraB = Math.round(e.droneAccel * 100);
      }
      en.push([
        e.id,
        NET_ARCHETYPES.indexOf(e.archetype),
        Math.round(e.x),
        Math.round(e.y),
        Math.round(e.hp),
        Math.round(e.maxHp),
        stIdx < 0 ? 0 : stIdx,
        flags,
        extraA,
        extraB,
      ]);
    }

    const pb: NetBurrowTuple[] = [];
    for (let i = 0; i < this.waves.pendingBurrows.length; i++) {
      const b = this.waves.pendingBurrows[i];
      pb.push([
        b.id,
        NET_ARCHETYPES.indexOf(b.archetype),
        Math.round(b.x),
        Math.round(b.y),
        Math.round(b.elapsed * 100),
        Math.round(b.duration * 100),
      ]);
    }

    const pr: NetProjTuple[] = [];
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      pr.push([
        p.id,
        p.owner === 'enemy' ? 1 : 0,
        NET_PROJ_STYLES.indexOf(p.style),
        Math.round(p.x),
        Math.round(p.y),
        Math.round(p.vx),
        Math.round(p.vy),
        Math.round(p.radius),
      ]);
    }

    const ap: NetAcidTuple[] = [];
    for (let i = 0; i < this.acidPuddles.length; i++) {
      const a = this.acidPuddles[i];
      ap.push([
        a.id,
        Math.round(a.x),
        Math.round(a.y),
        Math.round(a.radius),
        Math.round(a.lifetime * 10),
        Math.round(a.maxLifetime * 10),
      ]);
    }

    const xg: NetGemTuple[] = [];
    for (let i = 0; i < this.xpGems.length; i++) {
      const g = this.xpGems[i];
      xg.push([g.id, Math.round(g.x), Math.round(g.y), NET_GEM_TIERS.indexOf(g.tier)]);
    }

    const pu: NetPowerUpTuple[] = [];
    for (let i = 0; i < this.powerUps.items.length; i++) {
      const it = this.powerUps.items[i];
      pu.push([
        it.id,
        NET_POWERUP_KINDS.indexOf(it.kind),
        Math.round(it.x),
        Math.round(it.y),
        Math.round(it.lifetime * 10),
      ]);
    }

    const mt: NetMeteorTuple[] = [];
    for (let i = 0; i < this.hazards.meteors.length; i++) {
      const m = this.hazards.meteors[i];
      mt.push([
        m.id,
        Math.round(m.x),
        Math.round(m.y),
        Math.round(m.radius),
        m.isFire ? 1 : 0,
        Math.round(m.elapsed * 100),
        Math.round(m.duration * 100),
      ]);
    }

    const bc: NetBossChestTuple[] = [];
    for (let i = 0; i < this.bossChests.length; i++) {
      const ch = this.bossChests[i];
      if (!ch.opened) bc.push([ch.id, Math.round(ch.x), Math.round(ch.y)]);
    }

    const sp: NetSporeCloudTuple[] = [];
    for (let i = 0; i < this.sporeClouds.length; i++) {
      const c = this.sporeClouds[i];
      sp.push([
        c.id,
        Math.round(c.x),
        Math.round(c.y),
        Math.round(c.radius),
        Math.round(c.lifetime * 10),
        Math.round(c.maxLifetime * 10),
      ]);
    }

    const b = this.hazards.beam;
    const snap: NetWorldSnapshot = {
      q: ++this.netSnapSeq,
      s: NET_GAME_STATES.indexOf(this.state),
      w: this.waves.currentWave,
      wt: Math.round(this.waves.timeRemaining * 10),
      wd: Math.round(this.waves.definition.duration),
      // Send quantized target wave scale so Guest ONLY re-bakes Arena Cache ONCE per wave shrink!
      as: Math.round(this.arenaScaleTarget * 1000),
      k: this.kills,
      p1: this.serializePlayerTuple(this.player),
      p2: this.serializePlayerTuple(this.player2),
      cl,
      en,
      pb,
      pr,
      ap,
      xg,
      pu,
      mt,
      bm: [
        NET_BEAM_PHASES.indexOf(b.phase),
        Math.round(b.x),
        Math.round(b.y),
        Math.round(b.radius),
        Math.round(b.timer * 100),
        Math.round(b.phaseDuration * 100),
      ],
      bc: bc.length > 0 ? bc : undefined,
      sp: sp.length > 0 ? sp : undefined,
      ev: this.pendingNetEvents.splice(0, this.pendingNetEvents.length),
    };

    if (reliable) {
      this.net.sendReliable({ t: 'snap', data: snap });
    } else {
      this.net.sendFast({ t: 'snap', data: snap });
    }
  }

  // ==================== ZERO-GC GUEST SNAPSHOT APPLICATION & LOCAL VFX ====================

  private syncWeaponsFromTuples(actor: Player, tuples: NetWeaponTuple[]): void {
    let needsRebuild = actor.weapons.length !== tuples.length;
    if (!needsRebuild) {
      for (let i = 0; i < tuples.length; i++) {
        const w = actor.weapons[i];
        const t = tuples[i];
        if (w.uid !== t[0] || w.weaponId !== NET_WEAPON_IDS[t[1]]) {
          needsRebuild = true;
          break;
        }
      }
    }
    if (needsRebuild) {
      actor.weapons.length = 0;
      for (let i = 0; i < tuples.length; i++) {
        const t = tuples[i];
        const inst = actor.addWeapon(NET_WEAPON_IDS[t[1]] ?? 'spine_shooter', t[2]);
        if (inst) inst.uid = t[0];
      }
    }
    for (let i = 0; i < tuples.length; i++) {
      const t = tuples[i];
      const w = actor.weapons[i];
      if (!w) continue;
      w.tier = t[2];
      w.aimAngle = t[3] / 100;
      w.animPhase = NET_ANIM_PHASES[t[4]] ?? 'idle';
      w.animElapsed = t[5] / 1000;
      w.animDuration = t[6] / 1000;
      w.attackAngle = t[7] / 100;
      w.attackReach = t[8];
      w.sweepDir = t[9];
      w.recoil = t[10] / 100;
    }
    actor.updateWeaponSlots();
  }

  private applyPlayerTuple(
    target: Player,
    t: NetPlayerTuple,
    interpTarget: GuestInterpTarget,
    isFirst: boolean,
    isLocalPredicted: boolean
  ): void {
    const prevHp = target.hp;
    const prevDowned = target.downed;

    const sx = t[0];
    const sy = t[1];
    interpTarget.x = sx;
    interpTarget.y = sy;

    if (isFirst || distSq(target.x, target.y, sx, sy) > 200 * 200) {
      target.x = sx;
      target.y = sy;
    }

    const flags = t[12];
    const isMoving = (flags & 1) !== 0;
    const isDashing = (flags & 2) !== 0;
    const downed = (flags & 4) !== 0;
    const facingSign: 1 | -1 = (flags & 8) !== 0 ? 1 : -1;

    // For non-predicted remote Host (P1), accept velocity/facing directly;
    // for local Guest (P2), preserve instant predicted velocity & facing while syncing speed & stats!
    if (!isLocalPredicted || downed) {
      target.vx = t[2];
      target.vy = t[3];
      target.facingAngle = t[10] / 100;
      target.facingSign = facingSign;
      target.isMoving = isMoving;
      target.isDashing = isDashing;
      target.dashCooldownTimer = (1 - t[13] / 100) * target.dashCooldownDuration;
    } else {
      target.predictedMoveSpeed = t[21];
      target.predictedDashCooldown = t[22] / 100;
      // Sync dash cooldown if Host confirms a dash started and local isn't on cooldown
      if (isDashing && !target.isDashing && target.dashCooldownTimer <= 0) {
        target.dashCooldownTimer = target.dashCooldownDuration * (1 - t[13] / 100);
      }
    }

    const newHp = t[4];
    // Locally synthesize hurt shockwave, damage text, vignette & SFX on HP drop (ZERO hurt events sent over wire!)
    if (!isFirst && !prevDowned && newHp < prevHp) {
      const lost = Math.max(1, Math.round(prevHp - newHp));
      this.particles.spawnShockwave(target.x, target.y, 48, PALETTE.hpRed, 3.4, 0.22);
      this.particles.spawnFloatingText(target.x, target.y - 26, `-${lost}`, PALETTE.crimsonBright, 1.12);
      if (target.playerId === 2) {
        this.damageVignetteAlpha = 1;
        this.camera.addTrauma(0.36);
        this.vibrate(35);
      }
      this.audio.playPlayerHurt();
    }

    target.hp = newHp;
    target.maxHp = t[5];
    target.xp = t[6];
    target.xpToNext = t[7];
    target.level = t[8];
    target.shards = t[9];
    target.lookAngle = t[11] / 100;
    target.invulnTimer = t[14] / 100;
    target.hitFlashTimer = t[15] / 100;
    target.downed = downed;
    target.reviveProgress = t[16] / 100;
    target.stealthTimer = t[17] / 10;
    target.shieldTimer = t[18] / 10;
    target.shieldHits = t[19];
    target.cloneTimer = t[20] / 10;
    target.heroId = NET_HERO_IDS[t[24] ?? 0] ?? target.heroId;
    this.syncWeaponsFromTuples(target, t[23]);
  }

  private applyGuestSnapshot(s: NetWorldSnapshot): void {
    // Discard stale out-of-order packets immediately (non-blocking fast channel!)
    if (s.q <= this.lastAppliedSnapSeq) return;
    const isFirst = this.lastAppliedSnapSeq < 0;
    this.lastAppliedSnapSeq = s.q;

    const nextState = NET_GAME_STATES[s.s] ?? 'PLAYING';

    if (s.w !== this.guestWaveNumber && nextState === 'PLAYING') {
      this.audio.playWaveStart();
      this.ui.pulseWaveCrest();
    }
    this.guestWaveNumber = s.w;
    this.guestWaveTimeRem = s.wt / 10;
    this.guestWaveDuration = s.wd;
    this.kills = s.k;

    // ONLY update arenaBounds when the quantized wave arena scale ACTUALLY changed (prevents re-baking!)
    const targetScale = s.as / 1000;
    if (Math.abs(targetScale - this.arenaScale) > 0.002) {
      this.arenaScale = targetScale;
      this.arenaBounds = computeArenaBounds(targetScale);
    }

    if (nextState !== this.state && nextState !== 'MENU') {
      this.setState(nextState);
    }

    if (!this.player2) {
      this.player2 = new Player(s.p2[0], s.p2[1], 'guest', 2);
    }
    this.applyPlayerTuple(this.player, s.p1, this.guestP1Target, isFirst, false);
    this.applyPlayerTuple(this.player2, s.p2, this.guestP2Target, isFirst, true);
    this.guestHasTargets = true;

    // 1. In-Place Sync: Shroom Clones (Zero-GC)
    this.guestSeenIds.clear();
    this.powerUps.clones.length = 0;
    for (let i = 0; i < s.cl.length; i++) {
      const ct = s.cl[i];
      const cid = ct[0];
      this.guestSeenIds.add(cid);
      let clone = this.guestCloneMap.get(cid);
      let targetPos = this.guestCloneTargets.get(cid);
      const cHero = NET_HERO_IDS[ct[8] ?? 0] ?? 'classic';
      if (!clone) {
        const actor = new Player(ct[2], ct[3], ct[1] === 2 ? 'guest' : 'host', ct[1], { heroId: cHero });
        clone = {
          id: cid,
          ownerPlayerId: ct[1],
          actor,
          lifetime: ct[6] / 10,
          maxLifetime: 8,
          orbitAngle: 0,
        };
        this.guestCloneMap.set(cid, clone);
        targetPos = { x: ct[2], y: ct[3] };
        this.guestCloneTargets.set(cid, targetPos);
      } else if (targetPos) {
        targetPos.x = ct[2];
        targetPos.y = ct[3];
      }
      clone.actor.heroId = cHero;
      clone.lifetime = ct[6] / 10;
      clone.actor.isMoving = (ct[4] & 1) !== 0;
      clone.actor.facingSign = (ct[4] & 2) !== 0 ? 1 : -1;
      clone.actor.lookAngle = ct[5] / 100;
      this.syncWeaponsFromTuples(clone.actor, ct[7]);
      this.powerUps.clones.push(clone);
    }
    this.guestCloneMap.forEach((_v, id) => {
      if (!this.guestSeenIds.has(id)) {
        this.guestCloneMap.delete(id);
        this.guestCloneTargets.delete(id);
      }
    });

    // 2. In-Place Sync: Enemies & Boss (Zero-GC + Local Damage Numbers & Hit Droplets!)
    this.guestSeenIds.clear();
    this.enemies.length = 0;
    for (let i = 0; i < s.en.length; i++) {
      const et = s.en[i];
      const eid = et[0];
      const arch = NET_ARCHETYPES[et[1]] ?? 'swarmer';
      const ex = et[2];
      const ey = et[3];
      const newHp = et[4];
      const maxHp = et[5];
      const st = NET_ENEMY_STATES[et[6]] ?? 'chase';
      const flags = et[7];
      this.guestSeenIds.add(eid);

      let e = this.guestEnemyMap.get(eid);
      let targetPos = this.guestEnemyTargets.get(eid);
      if (!e) {
        e = new Enemy(arch, ex, ey, 1, 1, undefined, s.w, true);
        (e as unknown as { id: number }).id = eid;
        e.hp = newHp;
        e.maxHp = maxHp;
        this.guestEnemyMap.set(eid, e);
        targetPos = { x: ex, y: ey };
        this.guestEnemyTargets.set(eid, targetPos);
        if (!isFirst && nextState === 'PLAYING') {
          this.particles.spawnSpawnPop(ex, ey, e.def.accentColor, e.radius);
        }
      } else {
        if (targetPos) {
          targetPos.x = ex;
          targetPos.y = ey;
        }
        // Derive hit damage numbers & hit droplets LOCALLY on Guest whenever HP decreases!
        if (newHp < e.hp) {
          const dmg = Math.max(1, Math.round(e.hp - newHp));
          this.particles.spawnFloatingText(e.x, e.y - e.radius * 0.85, `${dmg}`, PALETTE.white, 1);
          this.particles.spawnHitDroplets(
            e.x,
            e.y,
            e.facingSign,
            -0.2,
            e.def.bodyColor,
            e.def.ichorColor
          );
          e.hitFlashTimer = GAME_FEEL_CONFIG.hitFlashDuration;
          e.squashTimer = 0.11;
          this.audio.playHit(e.archetype === 'charger' || e.isBoss);
        }
      }

      e.hp = newHp;
      e.maxHp = maxHp;
      e.facingSign = (flags & 1) !== 0 ? 1 : -1;
      if ((flags & 2) !== 0 && e.hitFlashTimer <= 0) {
        e.hitFlashTimer = GAME_FEEL_CONFIG.hitFlashDuration;
      }
      if ((flags & 4) !== 0 && e.squashTimer <= 0) {
        e.squashTimer = 0.1;
      }
      e.state = st;
      if (st === 'windup' || st === 'boss_charge_windup') {
        e.telegraphProgress = et[8] / 100;
        const ang = et[9] / 100;
        e.telegraphDirX = Math.cos(ang);
        e.telegraphDirY = Math.sin(ang);
        e.telegraphLength = (e.def.chargeSpeed ?? 560) * (e.def.chargeDuration ?? 0.62);
      } else if (st === 'boss_slam_windup') {
        e.bossSlamProgress = et[8] / 100;
        e.bossSlamRadius = et[9] || 150;
      } else if (st === 'boss_volley_windup') {
        e.bossVolleyProgress = et[8] / 100;
      } else if (st === 'aim') {
        if (e.archetype === 'flyer') e.emberChargeRatio = et[8] / 100;
        else e.spitChargeRatio = et[8] / 100;
        e.spitSacInflate = et[9] / 100;
      } else if (st === 'burrow_dive' || st === 'burrow_warn') {
        e.burrowDiveProgress = et[8] / 100;
        e.burrowWarnProgress = et[9] / 100;
      } else if (st === 'prime') {
        e.primeProgress = et[8] / 100;
        e.droneAccel = et[9] / 100;
      }
      e.alive = true;
      this.enemies.push(e);
    }
    this.guestEnemyMap.forEach((_v, id) => {
      if (!this.guestSeenIds.has(id)) {
        this.guestEnemyMap.delete(id);
        this.guestEnemyTargets.delete(id);
        this.guestEnemyBurrowPrev.delete(id);
      }
    });

    // 3. In-Place Sync: Pending Burrows (Zero-GC)
    this.guestSeenIds.clear();
    this.waves.pendingBurrows.length = 0;
    for (let i = 0; i < s.pb.length; i++) {
      const bt = s.pb[i];
      const bid = bt[0];
      this.guestSeenIds.add(bid);
      let b = this.guestBurrowMap.get(bid);
      if (!b) {
        b = {
          id: bid,
          archetype: NET_ARCHETYPES[bt[1]] ?? 'swarmer',
          x: bt[2],
          y: bt[3],
          elapsed: bt[4] / 100,
          duration: bt[5] / 100,
          hpMultiplier: 1,
          speedMultiplier: 1,
          seed: (bid * 1.73) % (Math.PI * 2),
        };
        this.guestBurrowMap.set(bid, b);
      } else {
        b.x = bt[2];
        b.y = bt[3];
        b.elapsed = bt[4] / 100;
        b.duration = bt[5] / 100;
      }
      this.waves.pendingBurrows.push(b);
    }
    this.guestBurrowMap.forEach((_v, id) => {
      if (!this.guestSeenIds.has(id)) this.guestBurrowMap.delete(id);
    });

    // 4. In-Place Pooled Sync: Projectiles (ZERO new Projectile allocations in steady state!)
    this.guestSeenIds.clear();
    this.projectiles.length = 0;
    for (let i = 0; i < s.pr.length; i++) {
      const pt = s.pr[i];
      const pid = pt[0];
      this.guestSeenIds.add(pid);
      let proj = this.guestProjectileMap.get(pid);
      const isNew = !proj;
      if (!proj) {
        proj =
          this.guestProjectilePool.pop() ??
          new Projectile({
            owner: 'player',
            style: 'spine',
            x: 0,
            y: 0,
            vx: 1,
            vy: 0,
            radius: 6,
            damage: 0,
            knockback: 0,
            lifetime: 1,
            pierce: 0,
            colorCore: PALETTE.white,
            colorGlow: PALETTE.ember,
          });
        this.guestProjectileMap.set(pid, proj);
      }
      proj.syncForGuest(
        pid,
        pt[1] === 1 ? 'enemy' : 'player',
        NET_PROJ_STYLES[pt[2]] ?? 'spine',
        pt[3],
        pt[4],
        pt[5],
        pt[6],
        pt[7],
        isNew
      );
      this.projectiles.push(proj);
    }
    this.guestProjectileMap.forEach((proj, id) => {
      if (!this.guestSeenIds.has(id)) {
        this.guestProjectileMap.delete(id);
        if (this.guestProjectilePool.length < 120) {
          this.guestProjectilePool.push(proj);
        }
      }
    });

    // 5. In-Place Pooled Sync: Acid Puddles (Zero-GC)
    this.guestSeenIds.clear();
    this.acidPuddles.length = 0;
    for (let i = 0; i < s.ap.length; i++) {
      const at = s.ap[i];
      const aid = at[0];
      this.guestSeenIds.add(aid);
      let puddle = this.guestAcidMap.get(aid);
      if (!puddle) {
        puddle = this.guestAcidPool.pop() ?? new AcidPuddle(0, 0, 32, 1.5, 0);
        this.guestAcidMap.set(aid, puddle);
      }
      puddle.syncForGuest(aid, at[1], at[2], at[3], at[4] / 10, at[5] / 10);
      this.acidPuddles.push(puddle);
    }
    this.guestAcidMap.forEach((puddle, id) => {
      if (!this.guestSeenIds.has(id)) {
        this.guestAcidMap.delete(id);
        if (this.guestAcidPool.length < 32) this.guestAcidPool.push(puddle);
      }
    });

    // 6. In-Place Pooled Sync: XP Gems (Zero-GC + smooth interpolation!)
    this.guestSeenIds.clear();
    this.xpGems.length = 0;
    for (let i = 0; i < s.xg.length; i++) {
      const gt = s.xg[i];
      const gid = gt[0];
      this.guestSeenIds.add(gid);
      let gem = this.guestGemMap.get(gid);
      let gTarget = this.guestGemTargets.get(gid);
      const isNew = !gem;
      if (!gem) {
        gem = this.guestGemPool.pop() ?? new XpGem(0, 0, 1, 1, 'small');
        this.guestGemMap.set(gid, gem);
      }
      if (!gTarget) {
        gTarget = { x: gt[1], y: gt[2] };
        this.guestGemTargets.set(gid, gTarget);
      } else {
        gTarget.x = gt[1];
        gTarget.y = gt[2];
      }
      gem.syncForGuest(gid, gt[1], gt[2], NET_GEM_TIERS[gt[3]] ?? 'small', isNew);
      this.xpGems.push(gem);
    }
    this.guestGemMap.forEach((gem, id) => {
      if (!this.guestSeenIds.has(id)) {
        this.guestGemMap.delete(id);
        this.guestGemTargets.delete(id);
        if (this.guestGemPool.length < 160) this.guestGemPool.push(gem);
      }
    });

    // 7. In-Place Sync: Map Power-ups (Zero-GC)
    this.guestSeenIds.clear();
    this.powerUps.items.length = 0;
    for (let i = 0; i < s.pu.length; i++) {
      const pt = s.pu[i];
      const pid = pt[0];
      this.guestSeenIds.add(pid);
      let item = this.guestPowerUpMap.get(pid);
      if (!item) {
        item = {
          id: pid,
          kind: NET_POWERUP_KINDS[pt[1]] ?? 'shield',
          x: pt[2],
          y: pt[3],
          lifetime: pt[4] / 10,
          maxLifetime: 12,
          bobOffset: (pid * 1.91) % (Math.PI * 2),
        };
        this.guestPowerUpMap.set(pid, item);
      } else {
        item.x = pt[2];
        item.y = pt[3];
        item.lifetime = pt[4] / 10;
      }
      this.powerUps.items.push(item);
    }
    this.guestPowerUpMap.forEach((_v, id) => {
      if (!this.guestSeenIds.has(id)) this.guestPowerUpMap.delete(id);
    });

    // 8. In-Place Sync: Sky Meteors (Zero-GC)
    this.guestSeenIds.clear();
    this.hazards.meteors.length = 0;
    for (let i = 0; i < s.mt.length; i++) {
      const mt = s.mt[i];
      const mid = mt[0];
      this.guestSeenIds.add(mid);
      let m = this.guestMeteorMap.get(mid);
      if (!m) {
        m = {
          id: mid,
          x: mt[1],
          y: mt[2],
          radius: mt[3],
          isFire: mt[4] === 1,
          damage: 0,
          elapsed: mt[5] / 100,
          duration: mt[6] / 100,
          seed: (mid * 2.31) % (Math.PI * 2),
        };
        this.guestMeteorMap.set(mid, m);
        this.audio.playMeteorWarn();
      } else {
        m.x = mt[1];
        m.y = mt[2];
        m.elapsed = mt[5] / 100;
        m.duration = mt[6] / 100;
      }
      this.hazards.meteors.push(m);
    }
    this.guestMeteorMap.forEach((_v, id) => {
      if (!this.guestSeenIds.has(id)) this.guestMeteorMap.delete(id);
    });

    // 9. Tracking Beam (scorch trail generated locally on Guest!)
    const prevBeamPhase = this.hazards.beam.phase;
    const nextBeamPhase = NET_BEAM_PHASES[s.bm[0]] ?? 'inactive';
    this.hazards.beam.phase = nextBeamPhase;
    this.hazards.beam.x = s.bm[1];
    this.hazards.beam.y = s.bm[2];
    this.hazards.beam.radius = s.bm[3];
    this.hazards.beam.timer = s.bm[4] / 100;
    this.hazards.beam.phaseDuration = s.bm[5] / 100;
    if (nextBeamPhase === 'telegraph' && prevBeamPhase !== 'telegraph') {
      this.audio.playLaserCharge();
    } else if (nextBeamPhase === 'active' && prevBeamPhase !== 'active') {
      this.hazards.scorchTrail.length = 0;
      this.particles.spawnExplosion(
        this.hazards.beam.x,
        this.hazards.beam.y,
        this.hazards.beam.radius * 1.85,
        PALETTE.laserOuter,
        PALETTE.laserCore
      );
      this.audio.playLaserBeamTick();
    }

    // 9b. Boss Loot Chests & Swift Spore Toxic Trail Clouds on Guest
    this.bossChests.length = 0;
    if (s.bc) {
      for (let i = 0; i < s.bc.length; i++) {
        const ch = s.bc[i];
        this.bossChests.push({
          id: ch[0],
          x: ch[1],
          y: ch[2],
          shards: 0,
          goldenSpores: 0,
          healFraction: 0,
          age: 0,
          opened: false,
        });
      }
    }
    this.sporeClouds.length = 0;
    if (s.sp) {
      for (let i = 0; i < s.sp.length; i++) {
        const sc = s.sp[i];
        this.sporeClouds.push({
          id: sc[0],
          ownerPlayerId: 1,
          x: sc[1],
          y: sc[2],
          radius: sc[3],
          damage: 0,
          lifetime: sc[4] / 10,
          maxLifetime: sc[5] / 10,
          tickTimer: 0,
        });
      }
    }

    // 10. Replay compact short non-derivable events locally on Guest
    for (let i = 0; i < s.ev.length; i++) {
      this.replayGuestShortEvent(s.ev[i]);
    }
  }

  private replayGuestShortEvent(ev: NetShortEvent): void {
    const code = ev[0];
    const x = ev[1] ?? 0;
    const y = ev[2] ?? 0;
    if (code === NET_EV_DIE) {
      const arch = NET_ARCHETYPES[ev[3] ?? 0] ?? 'swarmer';
      const def = ENEMIES[arch];
      this.particles.spawnEnemyDeathBurst(x, y, def.bodyColor, def.ichorColor, def.radius);
      this.audio.playEnemyDeath(arch);
    } else if (code === NET_EV_SLASH) {
      const rawDir = ev[5] ?? 1;
      const isClaw = Math.abs(rawDir) === 2;
      this.particles.spawnSlashArc(
        x,
        y,
        (ev[3] ?? 0) / 100,
        ev[4] ?? 80,
        isClaw ? (140 * Math.PI) / 180 : ((165 * Math.PI) / 180) * 0.88,
        isClaw ? '#ffdbe3' : '#ffffff',
        rawDir >= 0 ? 1 : -1,
        isClaw ? 'slash' : 'sweep'
      );
      this.audio.playMeleeSwing(isClaw ? 'slash' : 'sweep');
    } else if (code === NET_EV_THRUST) {
      this.particles.spawnThrustStreak(x, y, ev[3] ?? x, ev[4] ?? y, PALETTE.white);
      this.audio.playMeleeSwing('thrust');
    } else if (code === NET_EV_EXPLODE) {
      const style = ev[4] ?? 0;
      this.particles.spawnExplosion(
        x,
        y,
        ev[3] ?? 80,
        style === 2 ? PALETTE.venom : PALETTE.ember,
        style === 2 ? PALETTE.venomBright : PALETTE.emberBright
      );
      this.audio.playExplosion();
    } else if (code === NET_EV_BOMB) {
      this.particles.spawnExplosion(x, y, ev[3] ?? 330, PALETTE.bombRed, PALETTE.bombGold);
      this.camera.addTrauma(0.28);
      this.audio.playMegaBomb();
    } else if (code === NET_EV_POWERUP) {
      const kindIdx = ev[3] ?? 0;
      const col =
        kindIdx === 0
          ? PALETTE.stealthPurple
          : kindIdx === 1
            ? PALETTE.cloneCyan
            : PALETTE.shieldBlue;
      this.particles.spawnPowerUpPickupBurst(x, y, col);
      this.audio.playPowerUp();
    } else if (code === NET_EV_SHIELD) {
      this.particles.spawnShieldDeflect(x, y);
      this.audio.playShieldBlock();
    } else if (code === NET_EV_LEVEL) {
      this.particles.spawnLevelUpFlash(x, y);
      this.audio.playLevelUp();
    } else if (code === NET_EV_REVIVE) {
      this.particles.spawnPowerUpPickupBurst(x, y, PALETTE.amberBright);
      this.audio.playRevive();
    } else if (code === NET_EV_METEOR) {
      const isFire = ev[4] === 1;
      if (isFire) {
        this.particles.spawnExplosion(x, y, (ev[3] ?? 46) * 1.1, PALETTE.ember, PALETTE.emberBright);
      } else {
        this.particles.spawnRockShatter(x, y, ev[3] ?? 46);
      }
      this.audio.playMeteorImpact(isFire);
    } else if (code === NET_EV_DASH) {
      this.particles.spawnDashBurst(x, y, (ev[3] ?? 100) / 100, (ev[4] ?? 0) / 100);
      this.audio.playDash();
    } else if (code === NET_EV_BOSS_INTRO) {
      this.audio.playBossIntro();
      this.audio.setBgmMode('boss');
      this.camera.addTrauma(0.36);
      this.particles.spawnBossSlamBurst(x, y, 118);
    } else if (code === NET_EV_BOSS_CHARGE) {
      this.audio.playBossCharge();
      this.camera.addTrauma(0.2);
    } else if (code === NET_EV_BOSS_VOLLEY) {
      this.audio.playBossVolley();
    } else if (code === NET_EV_BOSS_SLAM) {
      this.audio.playBossSlam();
      this.camera.addTrauma(0.32);
      this.particles.spawnBossSlamBurst(x, y, ev[3] ?? 150);
    } else if (code === NET_EV_BOSS_CHEST) {
      this.audio.playBossChest();
      this.audio.setBgmMode('combat');
      this.particles.spawnBossChestBurst(x, y);
    } else if (code === NET_EV_AUTO_REVIVE) {
      this.audio.playRevive();
      this.particles.spawnPowerUpPickupBurst(x, y, PALETTE.amberBright);
      this.particles.spawnShockwave(x, y, 110, PALETTE.amberBright, 5.0, 0.3, 'top');
    }
  }

  private updateGuestClient(dt: number): void {
    this.input.update(dt);
    const move = this.input.getMoveVector();
    const dash = this.input.consumeDash();

    // 1. Instant Client-Side Prediction for local Guest Player (P2) — ZERO input lag!
    if (this.player2) {
      if (dash && this.player2.tryDash(move.x, move.y)) {
        this.audio.playDash();
        this.particles.spawnDashBurst(
          this.player2.x,
          this.player2.y,
          this.player2.dashDirX,
          this.player2.dashDirY
        );
        this.camera.addTrauma(0.06, this.player2.dashDirX, this.player2.dashDirY);
      }

      const emitP2Dust = this.player2.update(dt, move.x, move.y, this.arenaBounds);
      if (emitP2Dust) {
        this.particles.spawnFootstepDust(
          this.player2.x,
          this.player2.y,
          this.player2.vx,
          this.player2.vy
        );
      }

      // Smoothly reconcile predicted P2 position against authoritative Host position
      if (this.guestHasTargets) {
        const errSq = distSq(this.player2.x, this.player2.y, this.guestP2Target.x, this.guestP2Target.y);
        if (errSq > 165 * 165) {
          this.player2.x = this.guestP2Target.x;
          this.player2.y = this.guestP2Target.y;
        } else if (errSq > 12 * 12) {
          const isMovingInput = Math.abs(move.x) > 0.05 || Math.abs(move.y) > 0.05;
          const corrRate = isMovingInput ? 7.5 : 14.0;
          const corr = 1 - Math.exp(-corrRate * dt);
          this.player2.x = lerp(this.player2.x, this.guestP2Target.x, corr);
          this.player2.y = lerp(this.player2.y, this.guestP2Target.y, corr);
        }
        this.player2.clampToBounds(this.arenaBounds);
        this.player2.updateWeaponSlots();
      }
    }

    // 2. Send compact integer Guest inputs (movement via fast unreliable channel @20Hz, dash via reliable!)
    this.netInputTimer -= dt;
    const mxInt = Math.round(move.x * 100);
    const myInt = Math.round(move.y * 100);
    const dirChanged = Math.abs(mxInt - this.lastSentMx) >= 6 || Math.abs(myInt - this.lastSentMy) >= 6;
    if (dash || dirChanged || this.netInputTimer <= 0) {
      this.netInputTimer = 0.048;
      this.lastSentMx = mxInt;
      this.lastSentMy = myInt;
      const pkt: NetPacket = { t: 'in', q: ++this.guestInputSeq, mx: mxInt, my: myInt, d: dash ? 1 : 0 };
      if (dash) {
        this.net.sendReliable(pkt);
      } else {
        this.net.sendFast(pkt);
      }
    }

    // 3. Smooth 60 FPS Interpolation & Local Visual Animation for remote Host (P1), Clones, Enemies & Gems
    const blend = 1 - Math.exp(-16 * dt);

    if (this.guestHasTargets) {
      const prevP1X = this.player.x;
      const prevP1Y = this.player.y;
      this.player.x = lerp(this.player.x, this.guestP1Target.x, blend);
      this.player.y = lerp(this.player.y, this.guestP1Target.y, blend);
      const p1StepSpeed = Math.hypot(this.player.x - prevP1X, this.player.y - prevP1Y) / Math.max(0.001, dt);
      const p1StrideTarget = this.player.isMoving ? clamp(p1StepSpeed / 240, 0.25, 1) : 0;
      this.player.strideAmount += (p1StrideTarget - this.player.strideAmount) * (1 - Math.exp(-14 * dt));
      if (this.player.isMoving && !this.player.isDashing) {
        this.player.walkPhase += (Math.max(120, p1StepSpeed) / 22) * dt * Math.PI * 0.72;
        this.guestP1StepDustTimer -= dt;
        if (this.guestP1StepDustTimer <= 0) {
          this.guestP1StepDustTimer = 0.16;
          this.particles.spawnFootstepDust(this.player.x, this.player.y, this.player.vx, this.player.vy);
        }
      }
      this.player.updateWeaponSlots();
    }

    for (let i = 0; i < this.powerUps.clones.length; i++) {
      const c = this.powerUps.clones[i];
      const ct = this.guestCloneTargets.get(c.id);
      if (ct) {
        c.actor.x = lerp(c.actor.x, ct.x, blend);
        c.actor.y = lerp(c.actor.y, ct.y, blend);
        const targetStr = c.actor.isMoving ? 0.85 : 0;
        c.actor.strideAmount += (targetStr - c.actor.strideAmount) * (1 - Math.exp(-14 * dt));
        if (c.actor.isMoving) {
          c.actor.walkPhase += dt * 11;
        }
        c.actor.updateWeaponSlots();
      }
    }

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const et = this.guestEnemyTargets.get(e.id);
      if (et) {
        const px = e.x;
        const py = e.y;
        e.x = lerp(e.x, et.x, blend);
        e.y = lerp(e.y, et.y, blend);
        const sp = Math.hypot(e.x - px, e.y - py) / Math.max(0.001, dt);
        e.moveSpeedRatio = clamp(sp / Math.max(1, e.speed), 0, 1.35);
      }
      if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      if (e.squashTimer > 0) e.squashTimer = Math.max(0, e.squashTimer - dt);
      if (e.spawnPopTimer > 0) e.spawnPopTimer = Math.max(0, e.spawnPopTimer - dt);
      e.animPhase += dt * (4 + e.moveSpeedRatio * 9);
      if (e.isFlying) {
        e.wingPhase += dt * (e.archetype === 'drone' ? (e.state === 'prime' ? 68 : 52) : 38);
      }
      // Locally generate Burrower fissures & hopping pebbles (ZERO 'bfis' events over network!)
      if (e.archetype === 'burrower' && e.state === 'burrowed') {
        let prev = this.guestEnemyBurrowPrev.get(e.id);
        if (!prev) {
          prev = { x: e.x, y: e.y };
          this.guestEnemyBurrowPrev.set(e.id, prev);
        } else if (distSq(prev.x, prev.y, e.x, e.y) >= 18 * 18) {
          this.particles.spawnBurrowFissure(prev.x, prev.y, e.x, e.y);
          prev.x = e.x;
          prev.y = e.y;
        }
      }
    }

    // Smoothly interpolate XP gems
    for (let i = 0; i < this.xpGems.length; i++) {
      const g = this.xpGems[i];
      const gt = this.guestGemTargets.get(g.id);
      if (gt) {
        g.x = lerp(g.x, gt.x, blend);
        g.y = lerp(g.y, gt.y, blend);
      }
    }

    // Extrapolate fast projectiles & advance local timers at 60 FPS between 20Hz snapshots!
    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].x += this.projectiles[i].vx * dt;
      this.projectiles[i].y += this.projectiles[i].vy * dt;
    }
    for (let i = 0; i < this.hazards.meteors.length; i++) {
      const m = this.hazards.meteors[i];
      m.elapsed = Math.min(m.duration, m.elapsed + dt);
    }
    for (let i = 0; i < this.waves.pendingBurrows.length; i++) {
      const b = this.waves.pendingBurrows[i];
      b.elapsed = Math.min(b.duration, b.elapsed + dt);
    }
    for (let i = 0; i < this.acidPuddles.length; i++) {
      this.acidPuddles[i].lifetime = Math.max(0.05, this.acidPuddles[i].lifetime - dt);
    }

    // Locally decay & spawn Tracking Beam scorch trail on Guest!
    for (let i = this.hazards.scorchTrail.length - 1; i >= 0; i--) {
      const sc = this.hazards.scorchTrail[i];
      sc.lifetime -= dt;
      if (sc.lifetime <= 0) this.hazards.scorchTrail.splice(i, 1);
    }
    if (this.hazards.beam.phase === 'active') {
      this.guestBeamScorchTimer -= dt;
      if (this.guestBeamScorchTimer <= 0) {
        this.guestBeamScorchTimer = 0.05;
        this.hazards.scorchTrail.push({
          x: this.hazards.beam.x,
          y: this.hazards.beam.y,
          radius: this.hazards.beam.radius * 0.9,
          lifetime: 1.2,
          maxLifetime: 1.2,
        });
        if (this.hazards.scorchTrail.length > 36) this.hazards.scorchTrail.shift();
        this.particles.spawnLaserSparks(this.hazards.beam.x, this.hazards.beam.y);
      }
    }

    this.particles.update(dt);
    const localPl = this.getLocalPlayer();
    this.camera.update(dt, localPl.x, localPl.y, move.x, move.y, this.arenaBounds);
    this.pushHudUpdate();
  }

  // ==================== MENU ATTRACT MODE ====================

  private updateMenuAttractMode(dt: number): void {
    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;
    this.attractOrbitAngle += dt * 0.65;

    const targetX = cx + Math.cos(this.attractOrbitAngle) * 195;
    const targetY = cy + Math.sin(this.attractOrbitAngle * 2) * 105;
    let steerX = (targetX - this.player.x) * 0.012;
    let steerY = (targetY - this.player.y) * 0.012;

    let closestThreatDistSq = Infinity;
    let threatX = 0;
    let threatY = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < closestThreatDistSq) {
        closestThreatDistSq = dSq;
        threatX = dx;
        threatY = dy;
      }
      if (dSq < 155 * 155 && dSq > 1) {
        const d = Math.sqrt(dSq);
        const push = (1 - d / 155) * 2.4;
        steerX += (dx / d) * push;
        steerY += (dy / d) * push;
      }
    }

    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.alive || p.owner !== 'enemy') continue;
      const dx = this.player.x - p.x;
      const dy = this.player.y - p.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < 105 * 105 && dSq > 1) {
        const d = Math.sqrt(dSq);
        steerX += (dx / d) * 2.6;
        steerY += (dy / d) * 2.6;
      }
    }

    const move = normalize(steerX, steerY);
    if (closestThreatDistSq < 76 * 76 && this.player.dashCooldownTimer <= 0) {
      const dashDir = normalize(threatX, threatY);
      if (this.player.tryDash(dashDir.x, dashDir.y)) {
        this.particles.spawnDashBurst(
          this.player.x,
          this.player.y,
          this.player.dashDirX,
          this.player.dashDirY
        );
      }
    }

    const emitStepDust = this.player.update(dt, move.x * 0.74, move.y * 0.74, this.arenaBounds);
    if (emitStepDust) {
      this.particles.spawnFootstepDust(this.player.x, this.player.y, this.player.vx, this.player.vy);
    }

    for (let i = this.waves.pendingBurrows.length - 1; i >= 0; i--) {
      const b = this.waves.pendingBurrows[i];
      b.elapsed += dt;
      if (b.elapsed >= b.duration) {
        const enemy = new Enemy(
          b.archetype,
          b.x,
          b.y,
          b.hpMultiplier,
          b.speedMultiplier,
          this.player.x,
          2
        );
        this.enemies.push(enemy);
        this.particles.spawnSpawnPop(b.x, b.y, enemy.def.accentColor, enemy.radius);
        this.waves.pendingBurrows.splice(i, 1);
      }
    }

    this.attractSpawnTimer -= dt;
    const totalActive = this.enemies.length + this.waves.pendingBurrows.length;
    if (this.attractSpawnTimer <= 0 && totalActive < 7) {
      this.attractSpawnTimer = 1.65;
      const toSpawn = Math.min(2, 7 - totalActive);
      const margin = 48;
      for (let s = 0; s < toSpawn; s++) {
        this.attractWaveIdx += 1;
        const arch: EnemyArchetypeId =
          this.attractWaveIdx % 7 === 0
            ? 'drone'
            : this.attractWaveIdx % 6 === 0
              ? 'charger'
              : this.attractWaveIdx % 5 === 0
                ? 'flyer'
                : this.attractWaveIdx % 4 === 0
                  ? 'burrower'
                  : this.attractWaveIdx % 3 === 0
                    ? 'spitter'
                    : 'swarmer';
        const ang = Math.random() * Math.PI * 2;
        const d = randRange(220, 320);
        const sx = clamp(
          this.player.x + Math.cos(ang) * d,
          this.arenaBounds.left + margin,
          this.arenaBounds.right - margin
        );
        const sy = clamp(
          this.player.y + Math.sin(ang) * d,
          this.arenaBounds.top + margin,
          this.arenaBounds.bottom - margin
        );
        this.waves.pendingBurrows.push({
          id: nextAttractBurrowId++,
          archetype: arch,
          x: sx,
          y: sy,
          elapsed: 0,
          duration: GAME_FEEL_CONFIG.burrowTelegraphDuration,
          hpMultiplier: 0.9,
          speedMultiplier: 0.88,
          seed: Math.random() * Math.PI * 2,
        });
      }
    }

    const combatCtx = this.createCombatContext();
    const attractCallbacks: CollisionCallbacks = {
      onPlayerDamaged: () => {
        this.player.hp = this.player.maxHp;
        this.damageVignetteAlpha = 0;
      },
      onPlayerLevelUp: () => undefined,
    };

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }
      const ev = e.update(
        dt,
        this.player.x,
        this.player.y,
        this.player.vx,
        this.player.vy,
        this.arenaBounds,
        true
      );
      if (ev) {
        this.handleEnemyAction(ev, combatCtx, attractCallbacks);
      }
      if (!e.alive) {
        this.enemies.splice(i, 1);
      }
    }

    this.combat.update(dt, combatCtx);

    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].update(dt, this.arenaBounds);
    }
    for (let i = 0; i < this.xpGems.length; i++) {
      this.xpGems[i].update(dt, this.player.x, this.player.y, 175, this.arenaBounds);
    }

    this.collision.update(dt, combatCtx, this.combat, attractCallbacks);
    this.player.hp = this.player.maxHp;

    if (this.xpGems.length > 18) {
      this.xpGems.splice(0, this.xpGems.length - 18);
    }

    this.particles.update(dt);
    this.camera.update(dt, this.player.x + 120, this.player.y, 0, 0, this.arenaBounds);
  }

  // ==================== MAIN 60Hz FIXED UPDATE ====================

  private fixedUpdate(dt: number): void {
    this.elapsedTime += dt;

    if (this.damageVignetteAlpha > 0) {
      this.damageVignetteAlpha = Math.max(0, this.damageVignetteAlpha - dt * 2.5);
    }

    if (this.state === 'MENU') {
      this.updateMenuAttractMode(dt);
      return;
    }

    if (
      this.disconnectedPauseActive ||
      this.state === 'PAUSED' ||
      this.state === 'UPGRADE' ||
      this.state === 'GAMEOVER'
    ) {
      this.particles.update(dt * 0.35);
      this.camera.updateShake(dt);
      return;
    }

    // Guest client runs pure input-send + 60 FPS smooth interpolation!
    if (this.net.role === 'guest') {
      this.updateGuestClient(dt);
      return;
    }

    // ==================== SOLO / CO-OP HOST AUTHORITATIVE SIMULATION ====================
    this.updateArenaShrink(dt);

    this.input.update(dt);
    const move = this.input.getMoveVector();

    if (this.input.consumeDash()) {
      const dashed = this.player.tryDash(move.x, move.y);
      if (dashed) {
        this.dashesUsed += 1;
        this.audio.playDash();
        this.vibrate(15);
        this.particles.spawnDashBurst(
          this.player.x,
          this.player.y,
          this.player.dashDirX,
          this.player.dashDirY
        );
        this.camera.addTrauma(0.06, this.player.dashDirX, this.player.dashDirY);
        if (this.net.role === 'host' && this.net.isConnected && this.pendingNetEvents.length < 14) {
          this.pendingNetEvents.push([
            NET_EV_DASH,
            Math.round(this.player.x),
            Math.round(this.player.y),
            Math.round(this.player.dashDirX * 100),
            Math.round(this.player.dashDirY * 100),
          ]);
        }
      }
    }

    const emitStepDust = this.player.update(dt, move.x, move.y, this.arenaBounds);
    if (emitStepDust) {
      this.particles.spawnFootstepDust(this.player.x, this.player.y, this.player.vx, this.player.vy);
    }

    // Update Player 2 (Guest) from remote inputs on Host!
    if (this.player2) {
      if (this.guestDashPending) {
        this.guestDashPending = false;
        if (this.player2.tryDash(this.remoteGuestInput.mx, this.remoteGuestInput.my)) {
          this.particles.spawnDashBurst(
            this.player2.x,
            this.player2.y,
            this.player2.dashDirX,
            this.player2.dashDirY
          );
        }
      }
      const p2Dust = this.player2.update(
        dt,
        this.remoteGuestInput.mx,
        this.remoteGuestInput.my,
        this.arenaBounds
      );
      if (p2Dust) {
        this.particles.spawnFootstepDust(
          this.player2.x,
          this.player2.y,
          this.player2.vx,
          this.player2.vy
        );
      }
    }

    const players = this.getActivePlayers();
    const combatCtx = this.createCombatContext();
    const collisionCallbacks: CollisionCallbacks = {
      onPlayerDamaged: (target) => {
        if (target.playerId === 1) {
          this.damageVignetteAlpha = 1;
          this.vibrate(35);
        }
        if (target.hp <= 0) {
          // 1x Permanent Meta-Progression Auto-Revive before Downed / Game Over!
          if (target.tryAutoRevive()) {
            this.audio.playRevive();
            this.vibrate([30, 20, 60]);
            this.particles.spawnPowerUpPickupBurst(target.x, target.y, PALETTE.amberBright);
            this.particles.spawnShockwave(target.x, target.y, 118, PALETTE.amberBright, 5.2, 0.3, 'top');
            this.camera.addTrauma(0.24);
            // Push nearby enemies back so the revived shroom gets fair breathing room
            for (let ei = 0; ei < this.enemies.length; ei++) {
              const en = this.enemies[ei];
              if (!en.alive || en.isBoss) continue;
              const d2 = distSq(target.x, target.y, en.x, en.y);
              if (d2 < 145 * 145 && d2 > 1) {
                const away = normalize(en.x - target.x, en.y - target.y);
                en.kbX += away.x * 360;
                en.kbY += away.y * 360;
              }
            }
            if (this.net.role === 'host' && this.net.isConnected && this.pendingNetEvents.length < 14) {
              this.pendingNetEvents.push([NET_EV_AUTO_REVIVE, Math.round(target.x), Math.round(target.y)]);
            }
            return;
          }
          if (this.isCoopActive) {
            target.enterDowned();
            const anyAlive = players.some((p) => p.isAlive);
            if (!anyAlive) {
              this.triggerGameOver();
            }
          } else {
            this.triggerGameOver();
          }
        }
      },
      onPlayerLevelUp: (target) => {
        if (target.playerId === 1) {
          this.camera.addTrauma(0.12);
        }
      },
    };

    if (this.state === 'PLAYING') {
      this.runTimeSurvived += dt;

      // Swift Spore special perk: drops damaging toxic spore clouds behind while dashing!
      for (let p = 0; p < players.length; p++) {
        const pl = players[p];
        if (!pl.isAlive || pl.heroId !== 'swift') continue;
        if (pl.isDashing) {
          pl.dashTrailSpawnTimer -= dt;
          if (pl.dashTrailSpawnTimer <= 0) {
            pl.dashTrailSpawnTimer = 0.048;
            const cx = pl.x;
            const cy = pl.y + 8;
            this.sporeClouds.push({
              id: nextSporeCloudId++,
              ownerPlayerId: pl.playerId,
              x: cx,
              y: cy,
              radius: 30,
              damage: Math.max(6, Math.round(9 * pl.meleeDamageMult)),
              lifetime: 2.35,
              maxLifetime: 2.35,
              tickTimer: 0.05,
            });
            if (this.sporeClouds.length > 16) {
              this.sporeClouds.shift();
            }
            this.particles.spawnSporeTrailPuff(cx, cy);
          }
        } else {
          pl.dashTrailSpawnTimer = 0;
        }
      }

      // Tick Swift Spore toxic clouds against enemies
      for (let i = this.sporeClouds.length - 1; i >= 0; i--) {
        const cloud = this.sporeClouds[i];
        cloud.lifetime -= dt;
        if (cloud.lifetime <= 0) {
          this.sporeClouds.splice(i, 1);
          continue;
        }
        cloud.tickTimer -= dt;
        if (cloud.tickTimer <= 0) {
          cloud.tickTimer = 0.34;
          for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
            const en = this.enemies[ei];
            if (!en.isTargetable) continue;
            const reach = cloud.radius + en.radius;
            if (distSq(cloud.x, cloud.y, en.x, en.y) <= reach * reach) {
              this.combat.damageEnemy(en, cloud.damage, 0, 0, 12, combatCtx, '#a5e862', 0.88);
            }
          }
        }
      }

      // Pick spawn reference center (average of living players)
      let spawnRefX = this.player.x;
      let spawnRefY = this.player.y;
      if (this.player2 && this.player2.isAlive && this.player.isAlive) {
        spawnRefX = (this.player.x + this.player2.x) * 0.5;
        spawnRefY = (this.player.y + this.player2.y) * 0.5;
      } else if (this.player2 && this.player2.isAlive && !this.player.isAlive) {
        spawnRefX = this.player2.x;
        spawnRefY = this.player2.y;
      }

      // 1. Wave Director & Spawns (including Wave 5+ Apex Brood Queen Boss!)
      const activePlayers = this.getActivePlayers();
      let totalWeaponScore = 0;
      let totalUpgradeStacks = 0;
      for (let i = 0; i < activePlayers.length; i++) {
        const pl = activePlayers[i];
        for (let w = 0; w < pl.weapons.length; w++) {
          totalWeaponScore += 0.14 + (pl.weapons[w].tier - 1) * 0.12;
        }
        pl.upgrades.forEach((cnt) => {
          totalUpgradeStacks += cnt;
        });
      }
      const avgWeaponScore = totalWeaponScore / Math.max(1, activePlayers.length);
      const avgUpgradeScore = (totalUpgradeStacks / Math.max(1, activePlayers.length)) * 0.04;
      const bossPowerScale = 0.85 + avgWeaponScore + avgUpgradeScore;

      const waveRes = this.waves.update(
        dt,
        spawnRefX,
        spawnRefY,
        this.enemies,
        this.particles,
        this.arenaBounds,
        bossPowerScale
      );
      if (waveRes.bossSpawnedNow) {
        const b = waveRes.bossSpawnedNow;
        this.audio.playBossIntro();
        this.audio.setBgmMode('boss');
        this.camera.addTrauma(0.38);
        this.vibrate([45, 30, 65]);
        if (this.net.role === 'host' && this.net.isConnected && this.pendingNetEvents.length < 14) {
          this.pendingNetEvents.push([NET_EV_BOSS_INTRO, Math.round(b.x), Math.round(b.y)]);
        }
      }
      if (waveRes.waveCompleted) {
        this.triggerWaveClear();
        this.pushHudUpdate();
        if (this.net.role === 'host' && this.net.isConnected) {
          this.broadcastHostSnapshot(true);
        }
        return;
      }

      // 2. Enemy & Boss AI Updates (pursues nearest living NON-STEALTHED player, or wanders if all stealthed!)
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies[i];
        if (!enemy.alive) {
          this.enemies.splice(i, 1);
          continue;
        }

        let target: Player | null = null;
        let bestDistSq = Infinity;
        for (let p = 0; p < players.length; p++) {
          const pl = players[p];
          if (!pl.isAlive || pl.isStealthed) continue;
          const dSq = distSq(enemy.x, enemy.y, pl.x, pl.y);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            target = pl;
          }
        }

        const event = enemy.update(
          dt,
          target ? target.x : this.player.x,
          target ? target.y : this.player.y,
          target ? target.vx : 0,
          target ? target.vy : 0,
          this.arenaBounds,
          target !== null
        );

        if (event) {
          this.handleEnemyAction(event, combatCtx, collisionCallbacks);
        }
        if (!enemy.alive) {
          this.enemies.splice(i, 1);
        }
      }

      // 3. Wave Hazards (Falling Rocks/Fireballs & Tracking Laser Beam)
      this.hazards.update(dt, this.arenaBounds, combatCtx, this.combat, {
        onPlayerHit: (target, dmg, sx, sy) => {
          this.collision.applyDamageToPlayer(target, dmg, sx, sy, combatCtx, collisionCallbacks);
        },
      });

      // 4. Random Map Power-ups & Shroom Clones (Stealth, Clone, Shield, Mega Bomb!)
      this.powerUps.update(
        dt,
        this.waves.currentWave,
        this.arenaBounds,
        players,
        combatCtx,
        this.combat
      );

      // 5. Multi-Weapon Auto-Combat for all living players
      this.combat.update(dt, combatCtx);

      // 6a. Living Moving Arena dynamics (Shifting Walls, Pop-up Pillars, Splitting Fissures)
      this.arena.updateDynamic(dt, this.arenaBounds, this.waves.currentWave);
      if (this.arena.fissures.length > 0) {
        this.arena.fissureTickTimer -= dt;
        const doFissureTick = this.arena.fissureTickTimer <= 0;
        if (doFissureTick) this.arena.fissureTickTimer = 0.42;
        if (doFissureTick) {
          for (let p = 0; p < players.length; p++) {
            const pl = players[p];
            if (!pl.isAlive || pl.isInvulnerable) continue;
            if (this.arena.isPointInOpenFissure(pl.x, pl.y, pl.radius * 0.25)) {
              this.collision.applyDamageToPlayer(pl, 12, pl.x, pl.y, combatCtx, collisionCallbacks);
            }
          }
        }
      }

      // 6b. Projectiles & Shards Kinematics (+ static & pop-up rock pillar blocking!)
      for (let i = 0; i < this.projectiles.length; i++) {
        const proj = this.projectiles[i];
        proj.update(dt, this.arenaBounds);
        if (proj.alive && this.arena.isPointBlocked(proj.x, proj.y, proj.radius * 0.45)) {
          proj.alive = false;
          this.particles.spawnDustPuff(proj.x, proj.y, -proj.vx, -proj.vy, false);
        }
      }
      // Resolve static + dynamic arena constraints for players & enemies (never stuck!)
      for (let p = 0; p < players.length; p++) {
        const pl = players[p];
        const res = this.arena.resolveArenaConstraints(pl.x, pl.y, pl.radius, this.arenaBounds);
        pl.x = res.x;
        pl.y = res.y;
      }
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.alive || e.isFlying || e.state === 'burrowed' || e.state === 'boss_tunnel') continue;
        const res = this.arena.resolveArenaConstraints(e.x, e.y, e.radius, this.arenaBounds);
        e.x = res.x;
        e.y = res.y;
      }
      // Hazard Pits damage players and slow/damage normal enemies!
      if (this.arena.hazardPits.length > 0) {
        this.arena.pitDamageTickTimer -= dt;
        const doTick = this.arena.pitDamageTickTimer <= 0;
        if (doTick) this.arena.pitDamageTickTimer = 0.45;
        for (let p = 0; p < players.length; p++) {
          const pl = players[p];
          if (!pl.isAlive || pl.isInvulnerable) continue;
          const pit = this.arena.isPointInHazardPit(pl.x, pl.y, pl.radius * 0.3);
          if (pit && doTick) {
            this.collision.applyDamageToPlayer(pl, 9, pit.x, pit.y, combatCtx, collisionCallbacks);
          }
        }
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (!e.alive || e.isFlying || e.isBoss) continue;
          const pit = this.arena.isPointInHazardPit(e.x, e.y, e.radius * 0.25);
          if (pit) {
            e.vx *= 0.82;
            e.vy *= 0.82;
            if (doTick) {
              this.combat.damageEnemy(e, 8, 0, 0, 0, combatCtx, pit.kind === 'lava' ? PALETTE.emberBright : PALETTE.venomBright, 0.85);
            }
          }
        }
      }
      for (let i = 0; i < this.xpGems.length; i++) {
        const gem = this.xpGems[i];
        // Magnetize toward nearest living player
        let pullPl = this.player;
        let bestDSq = this.player.isAlive ? distSq(gem.x, gem.y, this.player.x, this.player.y) : Infinity;
        if (this.player2 && this.player2.isAlive) {
          const d2 = distSq(gem.x, gem.y, this.player2.x, this.player2.y);
          if (d2 < bestDSq) {
            pullPl = this.player2;
          }
        }
        gem.update(dt, pullPl.x, pullPl.y, pullPl.magnetRadius, this.arenaBounds);
      }

      // 7. Separation, Projectiles, Contact, Pickups & Co-op Revive Circles
      this.collision.update(dt, combatCtx, this.combat, collisionCallbacks);

      // 8. Boss Loot Chest pickup & post-boss wave clear transition
      if (this.waves.definition.isBossWave && this.waves.bossDefeatedInWave) {
        for (let i = 0; i < this.bossChests.length; i++) {
          const ch = this.bossChests[i];
          if (ch.opened) continue;
          ch.age += dt;
          for (let p = 0; p < players.length; p++) {
            const pl = players[p];
            if (!pl.isAlive) continue;
            const grabR = 50 + pl.radius;
            if (distSq(ch.x, ch.y, pl.x, pl.y) <= grabR * grabR) {
              this.collectBossChest(ch);
              break;
            }
          }
        }

        if (this.bossChestClearTimer > 0) {
          this.bossChestClearTimer -= dt;
          if (this.bossChestClearTimer <= 0) {
            // Auto-open any uncollected chest before clearing so the player never loses boss loot
            for (let i = 0; i < this.bossChests.length; i++) {
              if (!this.bossChests[i].opened) {
                this.collectBossChest(this.bossChests[i]);
              }
            }
            this.triggerWaveClear();
            this.pushHudUpdate();
            if (this.net.role === 'host' && this.net.isConnected) {
              this.broadcastHostSnapshot(true);
            }
            return;
          }
        }
      }
    } else if (this.state === 'WAVE_CLEAR') {
      for (let i = 0; i < this.xpGems.length; i++) {
        this.xpGems[i].magnetized = true;
        this.xpGems[i].update(dt, this.player.x, this.player.y, 9999, this.arenaBounds);
      }

      this.collision.update(dt, combatCtx, this.combat, {
        onPlayerDamaged: () => undefined,
        onPlayerLevelUp: () => {
          this.camera.addTrauma(0.12);
        },
      });

      this.waveClearTimer -= dt;
      if (this.waveClearTimer <= 0) {
        while (this.xpGems.length > 0) {
          const leftover = this.xpGems.pop();
          if (leftover) {
            for (let p = 0; p < players.length; p++) {
              players[p].addXpAndShards(leftover.xpValue, leftover.shardValue);
            }
          }
        }
        this.openShop();
      }
    }

    this.particles.update(dt);
    this.camera.update(dt, this.player.x, this.player.y, move.x, move.y, this.arenaBounds);
    this.pushHudUpdate();

    // Stream compact 20Hz snapshot on unreliable non-blocking fast channel!
    if (this.net.role === 'host' && this.net.isConnected) {
      this.netSnapTimer -= dt;
      if (this.netSnapTimer <= 0) {
        this.netSnapTimer = 1 / COOP_CONFIG.snapshotRateHz;
        this.broadcastHostSnapshot(false);
      }
    }
  }

  private handleEnemyAction(
    event: EnemyActionEvent,
    combatCtx: CombatContext,
    callbacks: CollisionCallbacks
  ): void {
    if (event.type === 'charge_telegraph') {
      this.audio.playChargerTelegraph();
    } else if (event.type === 'charge_launch') {
      if (this.state === 'PLAYING') {
        this.camera.addTrauma(0.14);
      }
      this.particles.spawnShockwave(event.x, event.y, 44, PALETTE.crimson, 3, 0.22, 'ground');
      this.particles.spawnDustPuff(event.x, event.y, -event.dirX, -event.dirY, true);
    } else if (event.type === 'charge_dust') {
      this.particles.spawnDustPuff(event.x, event.y, event.dirX, event.dirY, event.heavy);
    } else if (event.type === 'spit_fire') {
      this.audio.playSpit();
      this.projectiles.push(
        new Projectile({
          owner: 'enemy',
          style: 'enemy_acid',
          x: event.x,
          y: event.y,
          vx: event.dirX * event.speed,
          vy: event.dirY * event.speed,
          radius: 7.5,
          damage: event.damage,
          knockback: 0,
          lifetime: 1.85,
          pierce: 0,
          colorCore: PALETTE.venomBright,
          colorGlow: PALETTE.venom,
        })
      );
    } else if (event.type === 'burrow_dive') {
      this.audio.playBurrowDig();
      this.particles.spawnDustPuff(event.x, event.y, 0, -1, true);
    } else if (event.type === 'burrow_trail') {
      // Guest generates burrow fissures & hopping pebbles locally while interpolating burrowed enemies!
      this.particles.spawnBurrowFissure(event.x1, event.y1, event.x2, event.y2);
    } else if (event.type === 'burrow_emerge') {
      this.audio.playBurrowEmerge();
      this.particles.spawnBurrowErupt(event.x, event.y);
      if (this.state === 'PLAYING') {
        this.camera.addTrauma(0.14);
      }

      const players = this.getActivePlayers();
      for (let p = 0; p < players.length; p++) {
        const pl = players[p];
        if (!pl.isAlive || pl.isInvulnerable) continue;
        const emergeReach = 36 + pl.radius * 0.65;
        if (distSq(event.x, event.y, pl.x, pl.y) <= emergeReach * emergeReach) {
          this.collision.applyDamageToPlayer(pl, event.damage, event.x, event.y, combatCtx, callbacks);
        }
      }

      const baseA = event.aimAngle + randRange(-0.22, 0.22);
      for (let k = 0; k < 3; k++) {
        const ang = baseA + (k * Math.PI * 2) / 3 + randRange(-0.18, 0.18);
        this.projectiles.push(
          new Projectile({
            owner: 'enemy',
            style: 'enemy_pebble',
            x: event.x + Math.cos(ang) * 14,
            y: event.y + Math.sin(ang) * 14,
            vx: Math.cos(ang) * event.pebbleSpeed,
            vy: Math.sin(ang) * event.pebbleSpeed,
            radius: 6.2,
            damage: event.pebbleDamage,
            knockback: 0,
            lifetime: 1.05,
            pierce: 0,
            colorCore: PALETTE.dirtLight,
            colorGlow: PALETTE.dirtMid,
          })
        );
      }
    } else if (event.type === 'ember_fire') {
      this.audio.playEmberSpit();
      const offsets = event.isSpread ? [-0.26, 0, 0.26] : [0];
      const baseAng = Math.atan2(event.dirY, event.dirX);
      for (let i = 0; i < offsets.length; i++) {
        const a = baseAng + offsets[i];
        this.projectiles.push(
          new Projectile({
            owner: 'enemy',
            style: 'enemy_ember',
            x: event.x,
            y: event.y,
            vx: Math.cos(a) * event.speed,
            vy: Math.sin(a) * event.speed,
            radius: 7.5,
            damage: event.damage,
            knockback: 0,
            lifetime: 1.45,
            pierce: 0,
            colorCore: '#ffe566',
            colorGlow: '#ff4b1f',
          })
        );
      }
    } else if (event.type === 'sniper_fire') {
      this.audio.playBossVolley();
      this.projectiles.push(
        new Projectile({
          owner: 'enemy',
          style: 'enemy_acid',
          x: event.x,
          y: event.y,
          vx: event.dirX * event.speed,
          vy: event.dirY * event.speed,
          radius: 7.2,
          damage: event.damage,
          knockback: 0,
          lifetime: 1.25,
          pierce: 0,
          colorCore: PALETTE.white,
          colorGlow: PALETTE.spawnRed,
        })
      );
    } else if (event.type === 'drone_buzz') {
      this.audio.playDroneBuzz();
    } else if (event.type === 'drone_beep') {
      this.audio.playDroneBeep(event.progress);
    } else if (event.type === 'drone_explode') {
      this.combat.triggerDroneExplosion(
        event.x,
        event.y,
        event.radius,
        event.playerDamage,
        event.enemyDamage,
        event.xpValue,
        event.shardValue,
        event.enemyId,
        combatCtx,
        (target, dmg, sx, sy) => {
          this.collision.applyDamageToPlayer(target, dmg, sx, sy, combatCtx, callbacks);
        }
      );
    } else if (event.type === 'boss_charge_telegraph') {
      this.audio.playChargerTelegraph();
    } else if (event.type === 'boss_entrance_roar') {
      this.audio.playBossIntro();
      this.camera.addTrauma(0.45);
      this.vibrate([50, 30, 80]);
      this.particles.spawnShockwave(event.x, event.y, 170, PALETTE.crimsonBright, 5.5, 0.42, 'ground');
    } else if (event.type === 'boss_phase_roar') {
      this.audio.playBossIntro();
      this.camera.addTrauma(0.55);
      this.vibrate([60, 40, 90]);
      this.particles.spawnShockwave(event.x, event.y, 240, PALETTE.spawnRed, 6.5, 0.48, 'ground');
      this.particles.spawnShockwave(event.x, event.y, 165, PALETTE.amberBright, 4.0, 0.36, 'ground');
      // Push players back cleanly during phase roar transition!
      const players = this.getActivePlayers();
      for (let p = 0; p < players.length; p++) {
        const pl = players[p];
        if (!pl.isAlive) continue;
        const away = normalize(pl.x - event.x, pl.y - event.y);
        pl.vx += away.x * 460;
        pl.vy += away.y * 460;
      }
      // Phase 3 Rage: activate tracking ceiling laser simultaneously!
      if (event.phase === 3) {
        this.hazards.enableBossLaser();
      }
    } else if (event.type === 'boss_step_shake') {
      if (this.state === 'PLAYING') {
        this.camera.addTrauma(0.055);
      }
      this.particles.spawnDustPuff(event.x, event.y, 0, -1, true);
    } else if (event.type === 'boss_wall_slam') {
      this.audio.playBossSlam();
      this.camera.addTrauma(0.38);
      this.vibrate(45);
      this.particles.spawnShockwave(event.x, event.y, 110, PALETTE.dirtLight, 4.5, 0.28, 'ground');
      const refPlayer = this.getActivePlayers()[0];
      this.hazards.spawnBossCeilingRocks(
        event.rockCount,
        refPlayer ? refPlayer.x : event.x,
        refPlayer ? refPlayer.y : event.y,
        this.arenaBounds
      );
    } else if (event.type === 'boss_tunnel_dive') {
      this.audio.playBurrowDig();
      this.camera.addTrauma(0.22);
      this.particles.spawnDustPuff(event.x, event.y, 0, -1, true);
      this.particles.spawnShockwave(event.x, event.y, 92, PALETTE.dirtMid, 4.0, 0.3, 'ground');
    } else if (event.type === 'boss_tunnel_trail') {
      this.particles.spawnBurrowFissure(event.x1, event.y1, event.x2, event.y2);
    } else if (event.type === 'boss_tunnel_emerge') {
      this.audio.playBossSlam();
      this.camera.addTrauma(0.42);
      this.vibrate([45, 25, 55]);
      this.particles.spawnBossSlamBurst(event.x, event.y, event.radius);
      const players = this.getActivePlayers();
      for (let p = 0; p < players.length; p++) {
        const pl = players[p];
        if (!pl.isAlive || pl.isInvulnerable) continue;
        const reach = event.radius + pl.radius * 0.5;
        if (distSq(event.x, event.y, pl.x, pl.y) <= reach * reach) {
          this.collision.applyDamageToPlayer(pl, event.damage, event.x, event.y, combatCtx, callbacks);
        }
      }
      // Scatter 6 rock shards around the emerging Boss!
      const pCount = event.pebbleCount;
      for (let k = 0; k < pCount; k++) {
        const ang = event.aimAngle + (k * Math.PI * 2) / pCount;
        this.projectiles.push(
          new Projectile({
            owner: 'enemy',
            style: 'enemy_pebble',
            x: event.x + Math.cos(ang) * 26,
            y: event.y + Math.sin(ang) * 26,
            vx: Math.cos(ang) * event.pebbleSpeed,
            vy: Math.sin(ang) * event.pebbleSpeed,
            radius: 7.5,
            damage: event.pebbleDamage,
            knockback: 0,
            lifetime: 1.4,
            pierce: 0,
            colorCore: PALETTE.dirtLight,
            colorGlow: PALETTE.dirtMid,
          })
        );
      }
    } else if (event.type === 'boss_drone_summon') {
      this.audio.playDroneBuzz();
      this.particles.spawnShockwave(event.x, event.y, 120, PALETTE.spawnRed, 4.0, 0.3, 'ground');
      this.waves.summonDronesAround(event.x, event.y, event.count, this.arenaBounds);
    } else if (event.type === 'boss_charge_launch') {
      this.audio.playBossCharge();
      this.camera.addTrauma(0.24);
      this.particles.spawnShockwave(event.x, event.y, 88, '#e35d6b', 4.5, 0.24, 'ground');
      this.particles.spawnDustPuff(event.x, event.y, -event.dirX, -event.dirY, true);
      if (this.net.role === 'host' && this.net.isConnected && this.pendingNetEvents.length < 14) {
        this.pendingNetEvents.push([NET_EV_BOSS_CHARGE, Math.round(event.x), Math.round(event.y)]);
      }
    } else if (event.type === 'boss_volley') {
      this.audio.playBossVolley();
      const count = Math.max(3, event.count);
      for (let k = 0; k < count; k++) {
        const frac = event.isSpiral
          ? k / count
          : count > 1
            ? k / (count - 1) - 0.5
            : 0;
        const ang = event.aimAngle + frac * event.spreadAngle;
        const isVenom = !event.isSpiral && k % 2 === 1;
        this.projectiles.push(
          new Projectile({
            owner: 'enemy',
            style: isVenom ? 'enemy_acid' : 'enemy_ember',
            x: event.x + Math.cos(ang) * 14,
            y: event.y + Math.sin(ang) * 14,
            vx: Math.cos(ang) * event.speed,
            vy: Math.sin(ang) * event.speed,
            radius: 8.5,
            damage: event.damage,
            knockback: 0,
            lifetime: 2.2,
            pierce: 0,
            colorCore: isVenom ? PALETTE.venomBright : '#ffe566',
            colorGlow: isVenom ? PALETTE.venom : '#ff4b1f',
          })
        );
      }
      if (this.net.role === 'host' && this.net.isConnected && this.pendingNetEvents.length < 14) {
        this.pendingNetEvents.push([NET_EV_BOSS_VOLLEY, Math.round(event.x), Math.round(event.y)]);
      }
    } else if (event.type === 'boss_slam') {
      this.audio.playBossSlam();
      this.camera.addTrauma(0.36);
      this.vibrate(55);
      this.particles.spawnBossSlamBurst(event.x, event.y, event.radius);

      const players = this.getActivePlayers();
      for (let p = 0; p < players.length; p++) {
        const pl = players[p];
        if (!pl.isAlive || pl.isInvulnerable) continue;
        const reach = event.radius + pl.radius * 0.55;
        if (distSq(event.x, event.y, pl.x, pl.y) <= reach * reach) {
          this.collision.applyDamageToPlayer(pl, event.damage, event.x, event.y, combatCtx, callbacks);
        }
      }

      // Summon 3-4 small Swarmer brood around the seismic slam ring!
      this.waves.summonSwarmersAround(event.x, event.y, event.summonCount, this.arenaBounds);

      if (this.net.role === 'host' && this.net.isConnected && this.pendingNetEvents.length < 14) {
        this.pendingNetEvents.push([
          NET_EV_BOSS_SLAM,
          Math.round(event.x),
          Math.round(event.y),
          Math.round(event.radius),
        ]);
      }
    }
  }

  private pushHudUpdate(): void {
    const localPl = this.getLocalPlayer();
    const teammatePl =
      this.isCoopActive
        ? localPl.playerId === 1
          ? this.player2
          : this.player
        : null;

    const waveNum = this.net.role === 'guest' ? this.guestWaveNumber : this.waves.currentWave;
    const waveRem = this.net.role === 'guest' ? this.guestWaveTimeRem : this.waves.timeRemaining;
    const waveDur = this.net.role === 'guest' ? this.guestWaveDuration : this.waves.definition.duration;
    const isBossWave = waveNum > 0 && waveNum % 5 === 0;
    const activeBoss = this.enemies.find((e) => e.isBoss && e.alive);

    this.ui.updateHud({
      hp: localPl.hp,
      maxHp: localPl.maxHp,
      xp: localPl.xp,
      xpToNext: localPl.xpToNext,
      level: localPl.level,
      wave: waveNum,
      waveTimeRemaining: waveRem,
      waveDuration: waveDur,
      isBossWave,
      boss: activeBoss
        ? {
            hp: activeBoss.hp,
            maxHp: activeBoss.maxHp,
            tier: activeBoss.bossTier,
            phase: activeBoss.bossPhase,
            armorBroken: activeBoss.bossArmorBrokenTimer > 0,
            enraged: activeBoss.bossPhase === 3 || activeBoss.state === 'boss_phase_transition',
          }
        : null,
      kills: this.kills,
      shards: localPl.shards,
      dashCooldownRatio: localPl.dashCooldownRatio,
      isDashing: localPl.isDashing,
      downed: localPl.downed,
      revivesLeft: localPl.revivesRemaining,
      activePowerUps: localPl.getActivePowerUpBadges(),
      teammate: teammatePl
        ? {
            hp: teammatePl.hp,
            maxHp: teammatePl.maxHp,
            downed: teammatePl.downed,
            reviveProgress: teammatePl.reviveProgress,
            variant: teammatePl.variant,
            heroId: teammatePl.heroId,
          }
        : null,
      fps: this.loop.currentFps,
    });
  }

  private renderFrame(realDt: number): void {
    if (this.state === 'PLAYING') {
      this.camera.updateShake(realDt * 0.2);
    }

    const localPl = this.getLocalPlayer();
    const isGuest = this.net.role === 'guest';
    const currentWave = isGuest ? this.guestWaveNumber : this.waves.currentWave;
    this.renderer.render(this.ctx, this.camera, {
      time: this.elapsedTime,
      bounds: this.arenaBounds,
      player: localPl,
      players: this.getActivePlayers(),
      clones: this.powerUps.clones,
      powerUps: this.powerUps.items,
      bossChests: this.bossChests,
      sporeClouds: this.sporeClouds,
      enemies: this.enemies,
      pendingBurrows: this.waves.pendingBurrows,
      projectiles: this.projectiles,
      acidPuddles: this.acidPuddles,
      xpGems: this.xpGems,
      particles: this.particles,
      meteors: this.hazards.meteors,
      beam: this.hazards.beam,
      scorchTrail: this.hazards.scorchTrail,
      joystick: this.input.joystick,
      damageVignetteAlpha: this.damageVignetteAlpha,
      isMenuPreview: this.state === 'MENU',
      localPlayerId: localPl.playerId,
      wave: currentWave,
      isGuest,
      arena: this.arena,
    });
  }

  private readonly handleResize = (): void => {
    const cssWidth = window.innerWidth;
    const cssHeight = window.innerHeight;
    const dpr = getOptimalDpr();

    this.canvas.width = Math.floor(cssWidth * dpr);
    this.canvas.height = Math.floor(cssHeight * dpr);
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;

    this.camera.resize(cssWidth, cssHeight, dpr);
    this.input.updateFixedAnchor();
  };

  private readonly handleVisibilityChange = (): void => {
    this.audio.setPageHidden(document.hidden);
    if (document.hidden && this.state === 'PLAYING' && !this.net.isConnected) {
      this.setState('PAUSED');
    }
  };
}
