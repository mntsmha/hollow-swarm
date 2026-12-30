import { AudioEngine } from '../audio/AudioEngine';
import {
  ARENA_CONFIG,
  COOP_CONFIG,
  GAME_FEEL_CONFIG,
  PALETTE,
  computeArenaBounds,
  getOptimalDpr,
} from '../data/config';
import { rollShopOffers } from '../data/upgrades';
import { Enemy, EnemyActionEvent } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { AcidPuddle, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import { CollisionCallbacks, CollisionSystem } from '../systems/CollisionSystem';
import { CombatContext, CombatSystem } from '../systems/CombatSystem';
import { HazardSystem } from '../systems/HazardSystem';
import {
  GuestInputState,
  NetCloneSnap,
  NetEnemySnap,
  NetPacket,
  NetPlayerSnap,
  NetShopSync,
  NetVfxEvent,
  NetWeaponSnap,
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
  EnemyArchetypeId,
  GameState,
  PowerUpKind,
  RunStats,
  ShopOffer,
  WeaponInstance,
  clamp,
  distSq,
  lerp,
  normalize,
  randRange,
} from './types';

let nextAttractBurrowId = 90000;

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
  public readonly powerUps: PowerUpSystem;
  public readonly net: NetworkSystem;

  private state: GameState = 'MENU';
  private elapsedTime = 0;
  private runTimeSurvived = 0;
  private kills = 0;
  private damageDealt = 0;
  private dashesUsed = 0;
  private waveClearTimer = 0;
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

  // Co-op Networking & Interpolation state
  private remoteGuestInput: GuestInputState = { mx: 0, my: 0, dash: false };
  private guestDashPending = false;
  private netSnapTimer = 0;
  private netInputTimer = 0;
  private netSnapSeq = 0;
  private lastAppliedSnapSeq = -1;
  private readonly pendingNetVfx: NetVfxEvent[] = [];
  private lastSentMx = 0;
  private lastSentMy = 0;
  private disconnectedPauseActive = false;

  // Guest smooth interpolation targets (60 FPS butter-smooth motion from 28Hz snapshots!)
  private readonly guestEnemyMap = new Map<number, Enemy>();
  private readonly guestEnemyTargets = new Map<number, GuestInterpTarget>();
  private readonly guestPlayerTargets = new Map<1 | 2, GuestInterpTarget>();
  private readonly guestCloneTargets = new Map<number, GuestInterpTarget>();
  private guestWaveNumber = 1;
  private guestWaveTimeRem = 28;
  private guestWaveDuration = 28;

  public player: Player;
  public player2: Player | null = null;
  public enemies: Enemy[] = [];
  public projectiles: Projectile[] = [];
  public acidPuddles: AcidPuddle[] = [];
  public xpGems: XpGem[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;

    this.camera = new Camera();
    this.audio = new AudioEngine();
    this.particles = new ParticleSystem();
    this.renderer = new RenderSystem();
    this.combat = new CombatSystem();
    this.collision = new CollisionSystem();
    this.waves = new WaveSystem();
    this.hazards = new HazardSystem();
    this.powerUps = new PowerUpSystem();

    this.player = new Player(ARENA_CONFIG.width * 0.5, ARENA_CONFIG.height * 0.5, 'host', 1);

    this.net = new NetworkSystem({
      onStatusChange: (status, code) => {
        this.ui.updateCoopNetworkStatus(this.net.role, status, code);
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
        if (this.ui.isCoopLobbyOpen || this.disconnectedPauseActive) return;
        if (this.state === 'MENU') {
          this.startNewRun(false);
        } else if (this.state === 'GAMEOVER') {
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
      onStartGame: () => {
        this.net.disconnect(true);
        this.startNewRun(false);
      },
      onRestartGame: () => {
        if (this.net.role === 'guest') return;
        this.startNewRun(this.net.role === 'host' && this.net.isConnected);
      },
      onReturnToMenu: () => this.returnToMenu(),
      onPauseToggle: () => this.togglePause(),
      onResumeGame: () => this.resumeGame(),
      onMuteToggle: () => {
        this.audio.unlock();
        return this.audio.toggleMute();
      },
      onDashPress: () => this.input.triggerDash(),
      onBuyOffer: (offerId) => this.handleBuyOffer(offerId),
      onRerollShop: () => this.handleRerollShop(),
      onSellWeapon: (uid) => this.handleSellWeapon(uid),
      onStartNextWave: () => this.handleShopReadyOrNextWave(),
      onCoopCreateRoom: () => {
        this.audio.unlock();
        this.net.createRoom();
      },
      onCoopJoinRoom: (code) => {
        this.audio.unlock();
        this.net.joinRoom(code);
      },
      onCoopStartRun: () => {
        if (this.net.role === 'host' && this.net.isConnected) {
          this.startNewRun(true);
        }
      },
      onCoopCancelLobby: () => {
        this.net.disconnect(true);
      },
      onDisconnectContinueSolo: () => this.continueSoloAfterDisconnect(),
      onDisconnectBackToMenu: () => this.returnToMenu(),
    });

    this.loop = new GameLoop(
      (dt) => this.fixedUpdate(dt),
      (_alpha, realDt) => this.renderFrame(realDt)
    );

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    // Expose clean read-only/verification handle on window for testing & perf checks
    (window as unknown as Record<string, unknown>).__hollowSwarm = {
      getStats: () => ({
        fps: this.loop.currentFps,
        state: this.state,
        role: this.net.role,
        transport: this.net.transport,
        roomCode: this.net.roomCode,
        wave: this.net.role === 'guest' ? this.guestWaveNumber : this.waves.currentWave,
        enemies: this.enemies.length,
        particles: this.particles.activeParticleCount,
        powerUps: this.powerUps.items.length,
        clones: this.powerUps.clones.length,
        players: this.getActivePlayers().length,
        p1: { x: Math.round(this.player.x), y: Math.round(this.player.y), hp: this.player.hp, stealth: this.player.stealthTimer, shield: this.player.shieldHits },
        p2: this.player2
          ? { x: Math.round(this.player2.x), y: Math.round(this.player2.y), hp: this.player2.hp, downed: this.player2.downed }
          : null,
      }),
      spawnPowerUp: (kind?: PowerUpKind) =>
        this.powerUps.spawnPowerUp(this.arenaBounds, this.getActivePlayers(), kind),
      jumpToWave: (w: number) => {
        if (this.state === 'PLAYING' && this.net.role !== 'guest') {
          const def = this.waves.startWave(w, this.isCoopActive);
          this.hazards.configureForWave(def.hazards, this.isCoopActive);
          this.beginArenaShrink(def.arenaScale);
        }
      },
    };

    this.setupMenuAttractMode();
    this.setState('MENU');
    this.loop.start();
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
    this.ui.hideDisconnectModal();
    this.ui.closeCoopLobby();

    this.setArenaScaleImmediate(1.0);
    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;

    if (coop) {
      this.player = new Player(cx - 48, cy, 'host', 1);
      this.player2 = new Player(cx + 48, cy, 'guest', 2);
    } else {
      this.player = new Player(cx, cy, 'host', 1);
      this.player2 = null;
    }

    this.enemies = [];
    this.projectiles = [];
    this.acidPuddles = [];
    this.xpGems = [];
    this.shopOffers = [];
    this.guestShopOffers = [];
    this.rerollCount = 0;
    this.guestRerollCount = 0;
    this.hostShopReady = false;
    this.guestShopReady = false;
    this.guestShopSnapshot = null;
    this.pendingNetVfx.length = 0;
    this.remoteGuestInput = { mx: 0, my: 0, dash: false };
    this.guestDashPending = false;
    this.netSnapSeq = 0;
    this.lastAppliedSnapSeq = -1;
    this.guestEnemyMap.clear();
    this.guestEnemyTargets.clear();
    this.guestPlayerTargets.clear();
    this.guestCloneTargets.clear();

    this.particles.clear();
    this.waves.clearBurrows();
    this.hazards.clear();
    this.powerUps.clear();
    this.ui.resetHudState();

    this.runTimeSurvived = 0;
    this.kills = 0;
    this.damageDealt = 0;
    this.dashesUsed = 0;
    this.waveClearTimer = 0;
    this.damageVignetteAlpha = 0;

    const waveDef = this.waves.startWave(1, coop);
    this.setArenaScaleImmediate(waveDef.arenaScale);
    this.hazards.configureForWave(waveDef.hazards, coop);
    this.powerUps.resetForWave();

    const localPl = this.getLocalPlayer();
    this.camera.snapTo(localPl.x, localPl.y, this.arenaBounds);

    if (coop && this.net.role === 'host') {
      this.net.send({ t: 'start' });
    }

    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.ui.pulseWaveCrest();
    this.pushHudUpdate();

    if (coop && this.net.role === 'host') {
      this.broadcastHostSnapshot();
    }
  }

  private returnToMenu(): void {
    this.disconnectedPauseActive = false;
    this.ui.hideDisconnectModal();
    this.ui.closeCoopLobby();
    this.net.disconnect(true);
    this.setupMenuAttractMode();
    this.setState('MENU');
  }

  private setState(next: GameState): void {
    this.state = next;
    this.input.setGameplayActive(next === 'PLAYING' || next === 'WAVE_CLEAR');
    // Continuous BGM: full energy in combat, gently softened in Shop/Pause, mellow in Menu — NEVER restarts!
    if (next === 'PLAYING' || next === 'WAVE_CLEAR') {
      this.audio.setBgmMode('combat');
    } else if (next === 'UPGRADE' || next === 'PAUSED') {
      this.audio.setBgmMode('shop');
    } else {
      this.audio.setBgmMode('menu');
    }
    this.audio.setSfxSilenced(next === 'MENU');
    this.ui.setState(next);
  }

  private togglePause(): void {
    // Co-op stays live to prevent desync when pausing locally; Solo pauses cleanly
    if (this.net.isConnected) return;
    if (this.state === 'PLAYING') {
      this.setState('PAUSED');
    } else if (this.state === 'PAUSED') {
      this.resumeGame();
    }
  }

  private resumeGame(): void {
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
      this.broadcastHostSnapshot();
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
    this.powerUps.resetForWave();

    const nextDef = this.waves.startWave(this.waves.currentWave + 1, this.isCoopActive);
    this.hazards.configureForWave(nextDef.hazards, this.isCoopActive);
    this.beginArenaShrink(nextDef.arenaScale);
    this.camera.snapTo(this.player.x, this.player.y, this.arenaBounds);

    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.ui.pulseWaveCrest();
    this.pushHudUpdate();

    if (this.net.role === 'host' && this.net.isConnected) {
      this.broadcastHostSnapshot();
    }
  }

  private triggerWaveClear(): void {
    this.setState('WAVE_CLEAR');
    this.waveClearTimer = GAME_FEEL_CONFIG.waveClearDelay;
    this.audio.playWaveClear();
    this.ui.pulseWaveCrest();
    this.camera.addTrauma(0.14);

    this.waves.clearBurrows();
    this.hazards.clear();
    this.powerUps.clear();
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
    this.audio.playGameOver();
    this.camera.addTrauma(0.5);
    this.hazards.clear();
    this.powerUps.clear();
    this.particles.spawnExplosion(
      this.player.x,
      this.player.y,
      110,
      PALETTE.fungalCrimson,
      PALETTE.warmBone
    );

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
    };

    if (this.player2 && this.net.role === 'host' && this.net.isConnected) {
      const guestStats: RunStats = {
        ...hostStats,
        shards: this.player2.shards,
        level: this.player2.level,
        weapons: this.player2.weapons.map((w) => ({ weaponId: w.weaponId, tier: w.tier })),
      };
      this.net.send({ t: 'gameover', stats: guestStats });
    }

    this.ui.showGameOver(hostStats, false);
    this.setState('GAMEOVER');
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
      onDamageDealt: (amt) => {
        if (this.state === 'PLAYING') {
          this.damageDealt += amt;
        }
      },
      onNetVfx: isHostNet
        ? (k, x, y, a, b, c, s) => {
            if (this.pendingNetVfx.length < 32) {
              this.pendingNetVfx.push({ k, x: Math.round(x), y: Math.round(y), a, b, c, s });
            }
          }
        : undefined,
    };
  }

  // ==================== NETWORK HANDLERS (HOST & GUEST) ====================

  private handleNetPacket(pkt: NetPacket): void {
    if (this.net.role === 'host') {
      if (pkt.t === 'in') {
        this.remoteGuestInput.mx = clamp(pkt.mx, -1, 1);
        this.remoteGuestInput.my = clamp(pkt.my, -1, 1);
        if (pkt.dash) {
          this.guestDashPending = true;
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
      if (pkt.t === 'start') {
        this.initGuestRunState();
      } else if (pkt.t === 'snap') {
        this.applyGuestSnapshot(pkt.data);
      } else if (pkt.t === 'shop') {
        this.guestShopSnapshot = pkt.data;
        if (this.state !== 'UPGRADE') {
          this.setState('UPGRADE');
        }
        this.refreshShopUI();
      } else if (pkt.t === 'gameover') {
        this.audio.playGameOver();
        this.ui.showGameOver(pkt.stats, true);
        this.setState('GAMEOVER');
      }
    }
  }

  private initGuestRunState(): void {
    this.audio.unlock();
    this.disconnectedPauseActive = false;
    this.ui.hideDisconnectModal();
    this.ui.closeCoopLobby();
    this.ui.resetHudState();
    this.particles.clear();
    this.waves.clearBurrows();
    this.hazards.clear();
    this.powerUps.clear();
    this.enemies = [];
    this.projectiles = [];
    this.acidPuddles = [];
    this.xpGems = [];
    this.guestEnemyMap.clear();
    this.guestEnemyTargets.clear();
    this.guestPlayerTargets.clear();
    this.guestCloneTargets.clear();
    this.lastAppliedSnapSeq = -1;

    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;
    this.player = new Player(cx - 48, cy, 'host', 1);
    this.player2 = new Player(cx + 48, cy, 'guest', 2);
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

  // ==================== HOST SNAPSHOT SERIALIZATION (28 Hz) ====================

  private serializeWeapon(w: WeaponInstance): NetWeaponSnap {
    return {
      uid: w.uid,
      id: w.weaponId,
      t: w.tier,
      aim: Math.round(w.aimAngle * 100) / 100,
      ph: w.animPhase,
      el: Math.round(w.animElapsed * 1000) / 1000,
      dur: Math.round(w.animDuration * 1000) / 1000,
      ang: Math.round(w.attackAngle * 100) / 100,
      rch: Math.round(w.attackReach),
      dir: w.sweepDir,
      rec: Math.round(w.recoil * 100) / 100,
    };
  }

  private serializePlayer(p: Player): NetPlayerSnap {
    return {
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      vx: Math.round(p.vx),
      vy: Math.round(p.vy),
      hp: Math.round(p.hp),
      mhp: Math.round(p.maxHp),
      xp: Math.round(p.xp),
      xpn: Math.round(p.xpToNext),
      lvl: p.level,
      sh: p.shards,
      fa: Math.round(p.facingAngle * 100) / 100,
      fs: p.facingSign,
      la: Math.round(p.lookAngle * 100) / 100,
      wp: Math.round(p.walkPhase * 100) / 100,
      str: Math.round(p.strideAmount * 100) / 100,
      mv: p.isMoving,
      dsh: p.isDashing,
      dcd: Math.round(p.dashCooldownRatio * 100) / 100,
      inv: Math.round(p.invulnTimer * 100) / 100,
      hfl: Math.round(p.hitFlashTimer * 100) / 100,
      dn: p.downed,
      rp: Math.round(p.reviveProgress * 100) / 100,
      stl: Math.round(p.stealthTimer * 100) / 100,
      shd: Math.round(p.shieldTimer * 100) / 100,
      shh: p.shieldHits,
      cln: Math.round(p.cloneTimer * 100) / 100,
      w: p.weapons.map((w) => this.serializeWeapon(w)),
    };
  }

  private broadcastHostSnapshot(): void {
    if (this.net.role !== 'host' || !this.net.isConnected || !this.player2) return;

    const snap: NetWorldSnapshot = {
      seq: ++this.netSnapSeq,
      st: this.state,
      w: this.waves.currentWave,
      wt: Math.round(this.waves.timeRemaining * 10) / 10,
      wd: this.waves.definition.duration,
      as: Math.round(this.arenaScale * 1000) / 1000,
      k: this.kills,
      p1: this.serializePlayer(this.player),
      p2: this.serializePlayer(this.player2),
      cl: this.powerUps.clones.map((c) => ({
        id: c.id,
        o: c.ownerPlayerId,
        x: Math.round(c.actor.x),
        y: Math.round(c.actor.y),
        fs: c.actor.facingSign,
        la: Math.round(c.actor.lookAngle * 100) / 100,
        wp: Math.round(c.actor.walkPhase * 100) / 100,
        str: Math.round(c.actor.strideAmount * 100) / 100,
        mv: c.actor.isMoving,
        lt: Math.round(c.lifetime * 10) / 10,
        w: c.actor.weapons.map((w) => this.serializeWeapon(w)),
      })),
      en: this.enemies.map((e) => ({
        id: e.id,
        a: e.archetype,
        x: Math.round(e.x),
        y: Math.round(e.y),
        hp: Math.round(e.hp),
        mhp: Math.round(e.maxHp),
        fs: e.facingSign,
        st: e.state,
        hfl: Math.round(e.hitFlashTimer * 100) / 100,
        sq: Math.round(e.squashTimer * 100) / 100,
        sp: Math.round(e.spawnPopTimer * 100) / 100,
        ap: Math.round(e.animPhase * 100) / 100,
        wp: Math.round(e.wingPhase * 100) / 100,
        msr: Math.round(e.moveSpeedRatio * 100) / 100,
        tp: Math.round(e.telegraphProgress * 100) / 100,
        tdx: Math.round(e.telegraphDirX * 100) / 100,
        tdy: Math.round(e.telegraphDirY * 100) / 100,
        tl: Math.round(e.telegraphLength),
        sc: Math.round(e.spitChargeRatio * 100) / 100,
        si: Math.round(e.spitSacInflate * 100) / 100,
        sr: Math.round(e.spitRecoilTimer * 100) / 100,
        bd: Math.round(e.burrowDiveProgress * 100) / 100,
        bw: Math.round(e.burrowWarnProgress * 100) / 100,
        ec: Math.round(e.emberChargeRatio * 100) / 100,
        pp: Math.round(e.primeProgress * 100) / 100,
        da: Math.round(e.droneAccel * 100) / 100,
      })),
      pb: this.waves.pendingBurrows.map((b) => ({
        id: b.id,
        a: b.archetype,
        x: Math.round(b.x),
        y: Math.round(b.y),
        el: Math.round(b.elapsed * 100) / 100,
        dur: b.duration,
        sd: Math.round(b.seed * 100) / 100,
      })),
      pr: this.projectiles.map((p) => ({
        o: p.owner,
        st: p.style,
        x: Math.round(p.x),
        y: Math.round(p.y),
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        r: p.radius,
      })),
      ap: this.acidPuddles.map((a) => ({
        x: Math.round(a.x),
        y: Math.round(a.y),
        r: a.radius,
        lt: Math.round(a.lifetime * 100) / 100,
        mlt: a.maxLifetime,
        sd: Math.round(a.seed * 100) / 100,
      })),
      xg: this.xpGems.map((g) => ({
        x: Math.round(g.x),
        y: Math.round(g.y),
        t: g.tier,
        bo: Math.round(g.bobOffset * 100) / 100,
      })),
      pu: this.powerUps.items.map((it) => ({
        id: it.id,
        k: it.kind,
        x: Math.round(it.x),
        y: Math.round(it.y),
        lt: Math.round(it.lifetime * 10) / 10,
        mlt: it.maxLifetime,
        bo: Math.round(it.bobOffset * 100) / 100,
      })),
      mt: this.hazards.meteors.map((m) => ({
        id: m.id,
        x: Math.round(m.x),
        y: Math.round(m.y),
        r: m.radius,
        f: m.isFire,
        el: Math.round(m.elapsed * 100) / 100,
        dur: m.duration,
        sd: Math.round(m.seed * 100) / 100,
      })),
      bm: {
        ph: this.hazards.beam.phase,
        x: Math.round(this.hazards.beam.x),
        y: Math.round(this.hazards.beam.y),
        r: this.hazards.beam.radius,
        tm: Math.round(this.hazards.beam.timer * 100) / 100,
        dur: this.hazards.beam.phaseDuration,
        tr: this.hazards.scorchTrail.map((s) => [
          Math.round(s.x),
          Math.round(s.y),
          Math.round(s.lifetime * 100) / 100,
        ]),
      },
      ev: this.pendingNetVfx.splice(0, this.pendingNetVfx.length),
    };

    this.net.send({ t: 'snap', data: snap });
  }

  // ==================== GUEST SNAPSHOT APPLICATION & INTERPOLATION ====================

  private applyPlayerSnap(target: Player, snap: NetPlayerSnap, isFirst: boolean): void {
    if (isFirst || distSq(target.x, target.y, snap.x, snap.y) > 220 * 220) {
      target.x = snap.x;
      target.y = snap.y;
    }
    this.guestPlayerTargets.set(target.playerId, { x: snap.x, y: snap.y });
    target.vx = snap.vx;
    target.vy = snap.vy;
    target.hp = snap.hp;
    target.maxHp = snap.mhp;
    target.xp = snap.xp;
    target.xpToNext = snap.xpn;
    target.level = snap.lvl;
    target.shards = snap.sh;
    target.facingAngle = snap.fa;
    target.facingSign = snap.fs;
    target.lookAngle = snap.la;
    target.walkPhase = snap.wp;
    target.strideAmount = snap.str;
    target.isMoving = snap.mv;
    target.isDashing = snap.dsh;
    target.dashCooldownTimer = (1 - snap.dcd) * target.dashCooldownDuration;
    target.invulnTimer = snap.inv;
    target.hitFlashTimer = snap.hfl;
    target.downed = snap.dn;
    target.reviveProgress = snap.rp;
    target.stealthTimer = snap.stl;
    target.shieldTimer = snap.shd;
    target.shieldHits = snap.shh;
    target.cloneTimer = snap.cln;
    this.syncWeaponsFromSnap(target, snap.w);
  }

  private syncWeaponsFromSnap(actor: Player, snaps: NetWeaponSnap[]): void {
    if (
      actor.weapons.length !== snaps.length ||
      actor.weapons.some((w, idx) => w.uid !== snaps[idx].uid || w.weaponId !== snaps[idx].id)
    ) {
      actor.weapons.length = 0;
      for (let i = 0; i < snaps.length; i++) {
        const s = snaps[i];
        const inst = actor.addWeapon(s.id, s.t);
        if (inst) {
          inst.uid = s.uid;
        }
      }
    }
    for (let i = 0; i < snaps.length; i++) {
      const s = snaps[i];
      const w = actor.weapons[i];
      if (!w) continue;
      w.tier = s.t;
      w.aimAngle = s.aim;
      w.animPhase = s.ph;
      w.animElapsed = s.el;
      w.animDuration = s.dur;
      w.attackAngle = s.ang;
      w.attackReach = s.rch;
      w.sweepDir = s.dir;
      w.recoil = s.rec;
    }
    actor.updateWeaponSlots();
  }

  private applyGuestSnapshot(s: NetWorldSnapshot): void {
    if (s.seq <= this.lastAppliedSnapSeq) return;
    const isFirst = this.lastAppliedSnapSeq < 0;
    this.lastAppliedSnapSeq = s.seq;

    if (s.w !== this.guestWaveNumber && s.st === 'PLAYING') {
      this.audio.playWaveStart();
      this.ui.pulseWaveCrest();
    }
    this.guestWaveNumber = s.w;
    this.guestWaveTimeRem = s.wt;
    this.guestWaveDuration = s.wd;
    this.kills = s.k;

    if (Math.abs(s.as - this.arenaScale) > 0.002) {
      this.arenaScale = s.as;
      this.arenaBounds = computeArenaBounds(s.as);
    }

    if (s.st !== this.state && s.st !== 'MENU') {
      this.setState(s.st);
    }

    if (!this.player2) {
      this.player2 = new Player(s.p2.x, s.p2.y, 'guest', 2);
    }
    this.applyPlayerSnap(this.player, s.p1, isFirst);
    this.applyPlayerSnap(this.player2, s.p2, isFirst);

    // Sync Shroom Clones
    const nextClones: ActiveShroomClone[] = [];
    for (let i = 0; i < s.cl.length; i++) {
      const cs: NetCloneSnap = s.cl[i];
      const existing = this.powerUps.clones.find((c) => c.id === cs.id);
      const actor = existing
        ? existing.actor
        : new Player(cs.x, cs.y, cs.o === 2 ? 'guest' : 'host', cs.o);
      this.guestCloneTargets.set(cs.id, { x: cs.x, y: cs.y });
      actor.facingSign = cs.fs;
      actor.lookAngle = cs.la;
      actor.walkPhase = cs.wp;
      actor.strideAmount = cs.str;
      actor.isMoving = cs.mv;
      this.syncWeaponsFromSnap(actor, cs.w);
      nextClones.push({
        id: cs.id,
        ownerPlayerId: cs.o,
        actor,
        lifetime: cs.lt,
        maxLifetime: 8,
        orbitAngle: 0,
      });
    }
    this.powerUps.clones.length = 0;
    this.powerUps.clones.push(...nextClones);

    // Sync Enemies with smooth interpolation targets
    const seenIds = new Set<number>();
    const nextEnemies: Enemy[] = [];
    for (let i = 0; i < s.en.length; i++) {
      const es: NetEnemySnap = s.en[i];
      seenIds.add(es.id);
      let e = this.guestEnemyMap.get(es.id);
      if (!e) {
        e = new Enemy(es.a, es.x, es.y, 1, 1, undefined, s.w);
        (e as unknown as { id: number }).id = es.id;
        this.guestEnemyMap.set(es.id, e);
      }
      this.guestEnemyTargets.set(es.id, { x: es.x, y: es.y });
      e.hp = es.hp;
      e.maxHp = es.mhp;
      e.facingSign = es.fs;
      e.state = es.st;
      e.hitFlashTimer = es.hfl;
      e.squashTimer = es.sq;
      e.spawnPopTimer = es.sp;
      e.animPhase = es.ap;
      e.wingPhase = es.wp;
      e.moveSpeedRatio = es.msr;
      e.telegraphProgress = es.tp;
      e.telegraphDirX = es.tdx;
      e.telegraphDirY = es.tdy;
      e.telegraphLength = es.tl;
      e.spitChargeRatio = es.sc;
      e.spitSacInflate = es.si;
      e.spitRecoilTimer = es.sr;
      e.burrowDiveProgress = es.bd;
      e.burrowWarnProgress = es.bw;
      e.emberChargeRatio = es.ec;
      e.primeProgress = es.pp;
      e.droneAccel = es.da;
      e.alive = true;
      nextEnemies.push(e);
    }
    this.enemies = nextEnemies;
    this.guestEnemyMap.forEach((_v, id) => {
      if (!seenIds.has(id)) {
        this.guestEnemyMap.delete(id);
        this.guestEnemyTargets.delete(id);
      }
    });

    // Pending burrows
    this.waves.pendingBurrows.length = 0;
    for (let i = 0; i < s.pb.length; i++) {
      const b = s.pb[i];
      this.waves.pendingBurrows.push({
        id: b.id,
        archetype: b.a,
        x: b.x,
        y: b.y,
        elapsed: b.el,
        duration: b.dur,
        hpMultiplier: 1,
        speedMultiplier: 1,
        seed: b.sd,
      });
    }

    // Projectiles
    this.projectiles.length = 0;
    for (let i = 0; i < s.pr.length; i++) {
      const p = s.pr[i];
      this.projectiles.push(
        new Projectile({
          owner: p.o,
          style: p.st,
          x: p.x,
          y: p.y,
          vx: p.vx,
          vy: p.vy,
          radius: p.r,
          damage: 0,
          knockback: 0,
          lifetime: 1,
          pierce: 0,
          colorCore: PALETTE.white,
          colorGlow: PALETTE.ember,
        })
      );
    }

    // Acid puddles
    this.acidPuddles.length = 0;
    for (let i = 0; i < s.ap.length; i++) {
      const a = s.ap[i];
      const ap = new AcidPuddle(a.x, a.y, a.r, a.mlt, 0);
      ap.lifetime = a.lt;
      (ap as unknown as { seed: number }).seed = a.sd;
      this.acidPuddles.push(ap);
    }

    // XP Gems
    this.xpGems.length = 0;
    for (let i = 0; i < s.xg.length; i++) {
      const g = s.xg[i];
      const gem = new XpGem(g.x, g.y, 1, 1, g.t);
      gem.vx = 0;
      gem.vy = 0;
      (gem as unknown as { bobOffset: number }).bobOffset = g.bo;
      this.xpGems.push(gem);
    }

    // Map Power-ups
    this.powerUps.items.length = 0;
    for (let i = 0; i < s.pu.length; i++) {
      const p = s.pu[i];
      this.powerUps.items.push({
        id: p.id,
        kind: p.k,
        x: p.x,
        y: p.y,
        lifetime: p.lt,
        maxLifetime: p.mlt,
        bobOffset: p.bo,
      });
    }

    // Meteors & Tracking Beam
    this.hazards.meteors.length = 0;
    for (let i = 0; i < s.mt.length; i++) {
      const m = s.mt[i];
      this.hazards.meteors.push({
        id: m.id,
        x: m.x,
        y: m.y,
        radius: m.r,
        isFire: m.f,
        damage: 0,
        elapsed: m.el,
        duration: m.dur,
        seed: m.sd,
      });
    }
    this.hazards.beam.phase = s.bm.ph;
    this.hazards.beam.x = s.bm.x;
    this.hazards.beam.y = s.bm.y;
    this.hazards.beam.radius = s.bm.r;
    this.hazards.beam.timer = s.bm.tm;
    this.hazards.beam.phaseDuration = s.bm.dur;
    this.hazards.scorchTrail.length = 0;
    for (let i = 0; i < s.bm.tr.length; i++) {
      const [sx, sy, slt] = s.bm.tr[i];
      this.hazards.scorchTrail.push({
        x: sx,
        y: sy,
        radius: s.bm.r * 0.9,
        lifetime: slt,
        maxLifetime: 1.2,
      });
    }

    // Replay one-shot VFX & SFX events on Guest!
    for (let i = 0; i < s.ev.length; i++) {
      this.replayGuestVfxEvent(s.ev[i]);
    }
  }

  private replayGuestVfxEvent(ev: NetVfxEvent): void {
    if (ev.k === 'dmg') {
      this.particles.spawnFloatingText(ev.x, ev.y, `${ev.a ?? 1}`, ev.s ?? PALETTE.white, ev.b ?? 1);
      this.audio.playHit(false);
    } else if (ev.k === 'die') {
      this.particles.spawnEnemyDeathBurst(
        ev.x,
        ev.y,
        ev.s ?? PALETTE.ember,
        PALETTE.outline,
        ev.a ?? 16
      );
      this.audio.playEnemyDeath('swarmer');
    } else if (ev.k === 'sl') {
      const rawDir = ev.c ?? 1;
      const isClaw = Math.abs(rawDir) === 2;
      this.particles.spawnSlashArc(
        ev.x,
        ev.y,
        ev.a ?? 0,
        ev.b ?? 80,
        Math.PI * 0.85,
        isClaw ? '#ffdbe3' : PALETTE.warmBone,
        rawDir >= 0 ? 1 : -1,
        isClaw ? 'slash' : 'sweep'
      );
      this.audio.playMeleeSwing(isClaw ? 'slash' : 'sweep');
    } else if (ev.k === 'thr') {
      this.particles.spawnThrustStreak(ev.x, ev.y, ev.a ?? ev.x, ev.b ?? ev.y, PALETTE.white);
      this.audio.playMeleeSwing('thrust');
    } else if (ev.k === 'exp') {
      this.particles.spawnExplosion(
        ev.x,
        ev.y,
        ev.a ?? 80,
        ev.b === 2 ? PALETTE.venom : PALETTE.ember,
        ev.b === 2 ? PALETTE.venomBright : PALETTE.emberBright
      );
      this.audio.playExplosion();
    } else if (ev.k === 'bomb') {
      this.particles.spawnExplosion(ev.x, ev.y, ev.a ?? 330, PALETTE.bombRed, PALETTE.bombGold);
      this.camera.addTrauma(0.28);
      this.audio.playMegaBomb();
    } else if (ev.k === 'pu') {
      const col = ev.a === 0 ? PALETTE.stealthPurple : ev.a === 1 ? PALETTE.cloneCyan : PALETTE.shieldBlue;
      this.particles.spawnPowerUpPickupBurst(ev.x, ev.y, col);
      this.audio.playPowerUp();
    } else if (ev.k === 'shd') {
      this.particles.spawnShieldDeflect(ev.x, ev.y);
      this.audio.playShieldBlock();
    } else if (ev.k === 'hurt') {
      this.particles.spawnShockwave(ev.x, ev.y, 50, PALETTE.hpRed, 3.4, 0.22);
      this.particles.spawnFloatingText(ev.x, ev.y - 26, `-${ev.a ?? 10}`, PALETTE.crimsonBright, 1.15);
      if (ev.b === 2) {
        this.damageVignetteAlpha = 1;
        this.camera.addTrauma(0.36);
      }
      this.audio.playPlayerHurt();
    } else if (ev.k === 'lvl') {
      this.particles.spawnLevelUpFlash(ev.x, ev.y);
      this.audio.playLevelUp();
    } else if (ev.k === 'rev') {
      this.particles.spawnPowerUpPickupBurst(ev.x, ev.y, PALETTE.amberBright);
      this.audio.playRevive();
    } else if (ev.k === 'met') {
      const isFire = ev.b === 1;
      if (isFire) {
        this.particles.spawnExplosion(ev.x, ev.y, (ev.a ?? 46) * 1.1, PALETTE.ember, PALETTE.emberBright);
      } else {
        this.particles.spawnRockShatter(ev.x, ev.y, ev.a ?? 46);
      }
      this.audio.playMeteorImpact(isFire);
    } else if (ev.k === 'bfis') {
      this.particles.spawnBurrowFissure(ev.x, ev.y, ev.a ?? ev.x, ev.b ?? ev.y);
    }
  }

  private updateGuestClient(dt: number): void {
    this.input.update(dt);
    const move = this.input.getMoveVector();
    const dash = this.input.consumeDash();

    // Send Guest inputs at ~30Hz (and immediately on dash or significant direction change!)
    this.netInputTimer -= dt;
    const dirChanged = Math.abs(move.x - this.lastSentMx) > 0.08 || Math.abs(move.y - this.lastSentMy) > 0.08;
    if (dash || dirChanged || this.netInputTimer <= 0) {
      this.netInputTimer = 0.033;
      this.lastSentMx = move.x;
      this.lastSentMy = move.y;
      this.net.send({
        t: 'in',
        mx: Math.round(move.x * 100) / 100,
        my: Math.round(move.y * 100) / 100,
        dash,
      });
    }

    // Smooth 60 FPS entity interpolation from 28Hz Host snapshots
    const blend = 1 - Math.exp(-22 * dt);
    const p1T = this.guestPlayerTargets.get(1);
    if (p1T) {
      this.player.x = lerp(this.player.x, p1T.x, blend);
      this.player.y = lerp(this.player.y, p1T.y, blend);
      this.player.updateWeaponSlots();
    }
    if (this.player2) {
      const p2T = this.guestPlayerTargets.get(2);
      if (p2T) {
        this.player2.x = lerp(this.player2.x, p2T.x, blend);
        this.player2.y = lerp(this.player2.y, p2T.y, blend);
        this.player2.updateWeaponSlots();
      }
    }

    for (let i = 0; i < this.powerUps.clones.length; i++) {
      const c = this.powerUps.clones[i];
      const ct = this.guestCloneTargets.get(c.id);
      if (ct) {
        c.actor.x = lerp(c.actor.x, ct.x, blend);
        c.actor.y = lerp(c.actor.y, ct.y, blend);
        c.actor.updateWeaponSlots();
      }
    }

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const et = this.guestEnemyTargets.get(e.id);
      if (et) {
        e.x = lerp(e.x, et.x, blend);
        e.y = lerp(e.y, et.y, blend);
      }
    }

    // Extrapolate fast projectiles cleanly between snapshots
    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].x += this.projectiles[i].vx * dt;
      this.projectiles[i].y += this.projectiles[i].vy * dt;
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
        this.particles.spawnDashBurst(
          this.player.x,
          this.player.y,
          this.player.dashDirX,
          this.player.dashDirY
        );
        this.camera.addTrauma(0.06, this.player.dashDirX, this.player.dashDirY);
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
        }
        if (target.hp <= 0) {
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

      // 1. Wave Director & Spawns
      const waveRes = this.waves.update(
        dt,
        spawnRefX,
        spawnRefY,
        this.enemies,
        this.particles,
        this.arenaBounds
      );
      if (waveRes.waveCompleted) {
        this.triggerWaveClear();
        this.pushHudUpdate();
        if (this.net.role === 'host' && this.net.isConnected) {
          this.broadcastHostSnapshot();
        }
        return;
      }

      // 2. Enemy AI Updates (pursues nearest living NON-STEALTHED player, or wanders if all stealthed!)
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

      // 6. Projectiles & Shards Kinematics
      for (let i = 0; i < this.projectiles.length; i++) {
        this.projectiles[i].update(dt, this.arenaBounds);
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

    // Stream 28Hz snapshot to Guest when hosting Co-op
    if (this.net.role === 'host' && this.net.isConnected) {
      this.netSnapTimer -= dt;
      if (this.netSnapTimer <= 0) {
        this.netSnapTimer = 1 / COOP_CONFIG.snapshotRateHz;
        this.broadcastHostSnapshot();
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
      this.particles.spawnBurrowFissure(event.x1, event.y1, event.x2, event.y2);
      combatCtx.onNetVfx?.('bfis', event.x1, event.y1, event.x2, event.y2);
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
      this.projectiles.push(
        new Projectile({
          owner: 'enemy',
          style: 'enemy_ember',
          x: event.x,
          y: event.y,
          vx: event.dirX * event.speed,
          vy: event.dirY * event.speed,
          radius: 7.5,
          damage: event.damage,
          knockback: 0,
          lifetime: 1.45,
          pierce: 0,
          colorCore: '#ffe566',
          colorGlow: '#ff4b1f',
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

    this.ui.updateHud({
      hp: localPl.hp,
      maxHp: localPl.maxHp,
      xp: localPl.xp,
      xpToNext: localPl.xpToNext,
      level: localPl.level,
      wave: waveNum,
      waveTimeRemaining: waveRem,
      waveDuration: waveDur,
      kills: this.kills,
      shards: localPl.shards,
      dashCooldownRatio: localPl.dashCooldownRatio,
      isDashing: localPl.isDashing,
      downed: localPl.downed,
      activePowerUps: localPl.getActivePowerUpBadges(),
      teammate: teammatePl
        ? {
            hp: teammatePl.hp,
            maxHp: teammatePl.maxHp,
            downed: teammatePl.downed,
            reviveProgress: teammatePl.reviveProgress,
            variant: teammatePl.variant,
          }
        : null,
    });
  }

  private renderFrame(realDt: number): void {
    if (this.state === 'PLAYING') {
      this.camera.updateShake(realDt * 0.2);
    }

    const localPl = this.getLocalPlayer();
    this.renderer.render(this.ctx, this.camera, {
      time: this.elapsedTime,
      bounds: this.arenaBounds,
      player: localPl,
      players: this.getActivePlayers(),
      clones: this.powerUps.clones,
      powerUps: this.powerUps.items,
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
  };

  private readonly handleVisibilityChange = (): void => {
    this.audio.setPageHidden(document.hidden);
    if (document.hidden && this.state === 'PLAYING' && !this.net.isConnected) {
      this.setState('PAUSED');
    }
  };
}
