import { AudioEngine } from '../audio/AudioEngine';
import { ARENA_CONFIG, GAME_FEEL_CONFIG, PALETTE, computeArenaBounds } from '../data/config';
import { rollShopOffers } from '../data/upgrades';
import { Enemy, EnemyActionEvent } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { AcidPuddle, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import { CollisionCallbacks, CollisionSystem } from '../systems/CollisionSystem';
import { CombatContext, CombatSystem } from '../systems/CombatSystem';
import { HazardSystem } from '../systems/HazardSystem';
import { ParticleSystem } from '../systems/ParticleSystem';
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
  RunStats,
  ShopOffer,
  clamp,
  distSq,
  normalize,
  randRange,
} from './types';

let nextAttractBurrowId = 90000;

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

  private shopOffers: ShopOffer[] = [];
  private rerollCount = 0;

  public player: Player;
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

    this.player = new Player(ARENA_CONFIG.width * 0.5, ARENA_CONFIG.height * 0.5);

    this.input = new InputManager(this.canvas, {
      onPauseToggle: () => this.togglePause(),
      onUpgradeHotkey: (idx) => {
        if (this.state === 'UPGRADE') {
          this.ui.pickOfferByIndex(idx);
        }
      },
      onConfirmHotkey: () => {
        if (this.state === 'MENU' || this.state === 'GAMEOVER') {
          this.startNewRun();
        } else if (this.state === 'PAUSED') {
          this.resumeGame();
        } else if (this.state === 'UPGRADE') {
          this.startNextWaveFromShop();
        }
      },
      onUserGesture: () => this.audio.unlock(),
    });

    this.ui = new UIManager({
      onStartGame: () => this.startNewRun(),
      onRestartGame: () => this.startNewRun(),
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
      onStartNextWave: () => this.startNextWaveFromShop(),
    });

    this.loop = new GameLoop(
      (dt) => this.fixedUpdate(dt),
      (_alpha, realDt) => this.renderFrame(realDt)
    );

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    // Launch live auto-battle attract mode in the arena background behind the Start Screen!
    this.setupMenuAttractMode();
    this.setState('MENU');
    this.loop.start();
  }

  private setArenaScaleImmediate(scale: number): void {
    this.arenaScale = scale;
    this.arenaScaleFrom = scale;
    this.arenaScaleTarget = scale;
    this.arenaShrinkTimer = 0;
    this.arenaBounds = computeArenaBounds(scale);
  }

  private beginArenaShrink(targetScale: number): void {
    this.arenaScaleFrom = this.arenaScale;
    this.arenaScaleTarget = targetScale;
    if (Math.abs(targetScale - this.arenaScale) > 0.002) {
      this.arenaShrinkTimer = ARENA_CONFIG.shrinkAnimDuration;
      this.arenaShrinkDustTimer = 0;
      this.audio.playArenaShrink();
      this.camera.addTrauma(0.24);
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

    // Emit crumbling dust & falling rock pebbles along all 4 closing walls + subtle seismic rumble
    this.arenaShrinkDustTimer -= dt;
    if (this.arenaShrinkDustTimer <= 0) {
      this.arenaShrinkDustTimer = 0.06;
      this.particles.spawnWallShrinkDust(this.arenaBounds);
      this.camera.addTrauma(0.032);
    }

    // Keep all entities strictly inside the closing cave walls!
    this.player.clampToBounds(this.arenaBounds);
    for (let i = 0; i < this.enemies.length; i++) {
      this.enemies[i].clampToBounds(this.arenaBounds);
    }
    this.waves.clampPendingBurrows(this.arenaBounds);
    this.hazards.clampToBounds(this.arenaBounds);
  }

  /**
   * Initializes a lively, self-playing arena battle in the Start Screen background
   * showcasing the Grumpy Cave Shroom, real 2D weapon sprites, and cartoon cave insects!
   */
  private setupMenuAttractMode(): void {
    this.setArenaScaleImmediate(1.0);
    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;

    this.player = new Player(cx, cy);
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
    this.attractSpawnTimer = 0.7;
    this.attractOrbitAngle = 0.4;
    this.attractWaveIdx = 0;

    const initialSpawns: { arch: EnemyArchetypeId; angle: number; dist: number }[] = [
      { arch: 'swarmer', angle: 2.3, dist: 210 },
      { arch: 'swarmer', angle: 3.1, dist: 245 },
      { arch: 'burrower', angle: -2.2, dist: 230 },
      { arch: 'flyer', angle: -1.4, dist: 270 },
      { arch: 'charger', angle: 1.65, dist: 295 },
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

  public startNewRun(): void {
    this.audio.unlock();
    this.loop.clearHitStop();

    this.setArenaScaleImmediate(1.0);
    this.player = new Player(ARENA_CONFIG.width * 0.5, ARENA_CONFIG.height * 0.5);
    this.enemies = [];
    this.projectiles = [];
    this.acidPuddles = [];
    this.xpGems = [];
    this.shopOffers = [];
    this.rerollCount = 0;
    this.particles.clear();
    this.waves.clearBurrows();
    this.hazards.clear();
    this.ui.resetHudState();

    this.runTimeSurvived = 0;
    this.kills = 0;
    this.damageDealt = 0;
    this.dashesUsed = 0;
    this.waveClearTimer = 0;
    this.damageVignetteAlpha = 0;

    const waveDef = this.waves.startWave(1);
    this.setArenaScaleImmediate(waveDef.arenaScale);
    this.hazards.configureForWave(waveDef.hazards);
    this.camera.snapTo(this.player.x, this.player.y, this.arenaBounds);

    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.ui.pulseWaveCrest();
    this.pushHudUpdate();
  }

  private setState(next: GameState): void {
    this.state = next;
    this.input.setGameplayActive(next === 'PLAYING' || next === 'WAVE_CLEAR');
    this.audio.setBgmDucked(next !== 'PLAYING');
    this.audio.setSfxSilenced(next === 'MENU');
    this.ui.setState(next);
  }

  private togglePause(): void {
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

  private getCurrentRerollCost(): number {
    const wave = this.waves.currentWave;
    return 8 + wave * 3 + this.rerollCount * (5 + wave);
  }

  private openShop(): void {
    // Tighter, rewarding wave-clear bonus so every shop purchase is a genuine strategic decision!
    this.player.shards += 10 + this.waves.currentWave * 3;
    this.rerollCount = 0;
    this.shopOffers = rollShopOffers(
      this.player.weapons,
      this.player.upgrades,
      this.waves.currentWave,
      this.player.hp / Math.max(1, this.player.maxHp)
    );
    this.refreshShopUI();
    this.setState('UPGRADE');
  }

  private refreshShopUI(): void {
    this.ui.renderShop(
      this.waves.currentWave,
      this.player.shards,
      this.getCurrentRerollCost(),
      this.player.weapons,
      this.shopOffers
    );
    this.pushHudUpdate();
  }

  private handleBuyOffer(offerId: string): void {
    if (this.state !== 'UPGRADE') return;
    const offer = this.shopOffers.find((o) => o.offerId === offerId);
    if (!offer || offer.purchased) return;
    if (this.player.shards < offer.cost) return;

    this.audio.unlock();

    if (offer.kind === 'weapon') {
      const outcome = this.player.acquireWeapon(offer.weaponId, offer.tier);
      if (outcome === 'full') return;
      this.player.shards -= offer.cost;
      offer.purchased = true;
    } else {
      this.player.shards -= offer.cost;
      this.player.applyUpgrade(offer.upgradeId);
      offer.purchased = true;
    }

    this.audio.playShopBuy();
    this.refreshShopUI();
  }

  private handleRerollShop(): void {
    if (this.state !== 'UPGRADE') return;
    const cost = this.getCurrentRerollCost();
    if (this.player.shards < cost) return;
    this.audio.unlock();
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
    const refund = this.player.sellWeapon(uid);
    if (refund <= 0) return;
    this.audio.unlock();
    this.player.shards += refund;
    this.audio.playXpPickup();
    this.refreshShopUI();
  }

  private startNextWaveFromShop(): void {
    if (this.state !== 'UPGRADE') return;
    this.audio.unlock();

    // Modest between-wave breath heal (15%) + reset center position
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.15));
    this.projectiles = [];
    this.acidPuddles = [];
    this.player.x = ARENA_CONFIG.width * 0.5;
    this.player.y = ARENA_CONFIG.height * 0.5;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.updateWeaponSlots();

    const nextDef = this.waves.startWave(this.waves.currentWave + 1);
    this.hazards.configureForWave(nextDef.hazards);
    // Physically slide the rocky cave walls inward to the new shrunk wave size!
    this.beginArenaShrink(nextDef.arenaScale);
    this.camera.snapTo(this.player.x, this.player.y, this.arenaBounds);

    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.ui.pulseWaveCrest();
    this.pushHudUpdate();
  }

  private triggerWaveClear(): void {
    this.setState('WAVE_CLEAR');
    this.waveClearTimer = GAME_FEEL_CONFIG.waveClearDelay;
    this.audio.playWaveClear();
    this.ui.pulseWaveCrest();
    this.camera.addTrauma(0.14);

    this.waves.clearBurrows();
    this.hazards.clear();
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
    this.camera.addTrauma(0.55);
    this.hazards.clear();
    this.particles.spawnExplosion(
      this.player.x,
      this.player.y,
      110,
      PALETTE.fungalCrimson,
      PALETTE.warmBone
    );

    const stats: RunStats = {
      wave: this.waves.currentWave,
      kills: this.kills,
      shards: this.player.shards,
      timeSurvived: this.runTimeSurvived,
      level: this.player.level,
      damageDealt: this.damageDealt,
      dashesUsed: this.dashesUsed,
      weapons: this.player.weapons.map((w) => ({ weaponId: w.weaponId, tier: w.tier })),
    };
    this.ui.showGameOver(stats);
    this.setState('GAMEOVER');
  }

  private createCombatContext(): CombatContext {
    return {
      time: this.elapsedTime,
      bounds: this.arenaBounds,
      player: this.player,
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
    };
  }

  private updateMenuAttractMode(dt: number): void {
    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;
    this.attractOrbitAngle += dt * 0.65;

    const targetX = cx + Math.cos(this.attractOrbitAngle) * 195;
    const targetY = cy + Math.sin(this.attractOrbitAngle * 2) * 105;
    let steerX = (targetX - this.player.x) * 0.012;
    let steerY = (targetY - this.player.y) * 0.012;

    let closestThreatDist = Infinity;
    let threatX = 0;
    let threatY = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d < closestThreatDist) {
        closestThreatDist = d;
        threatX = dx;
        threatY = dy;
      }
      if (d < 155 && d > 1) {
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
      const d = Math.hypot(dx, dy);
      if (d < 105 && d > 1) {
        steerX += (dx / d) * 2.6;
        steerY += (dy / d) * 2.6;
      }
    }

    const move = normalize(steerX, steerY);
    if (closestThreatDist < 76 && this.player.dashCooldownTimer <= 0) {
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
          this.attractWaveIdx % 8 === 0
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
        this.arenaBounds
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

  private fixedUpdate(dt: number): void {
    this.elapsedTime += dt;

    if (this.damageVignetteAlpha > 0) {
      this.damageVignetteAlpha = Math.max(0, this.damageVignetteAlpha - dt * 2.5);
    }

    if (this.state === 'MENU') {
      this.updateMenuAttractMode(dt);
      return;
    }

    if (this.state === 'PAUSED' || this.state === 'UPGRADE' || this.state === 'GAMEOVER') {
      this.particles.update(dt * 0.35);
      this.camera.updateShake(dt);
      return;
    }

    // Animate closing cave walls smoothly at the start of each shrunk wave!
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

    const combatCtx = this.createCombatContext();
    const collisionCallbacks: CollisionCallbacks = {
      onPlayerDamaged: () => {
        this.damageVignetteAlpha = 1;
        if (this.player.hp <= 0) {
          this.triggerGameOver();
        }
      },
      onPlayerLevelUp: () => {
        this.camera.addTrauma(0.14);
      },
    };

    if (this.state === 'PLAYING') {
      this.runTimeSurvived += dt;

      // 1. Wave Director & 0.8s Pulsing Red X Telegraphs (strictly inside shrunk arenaBounds)
      const waveRes = this.waves.update(
        dt,
        this.player.x,
        this.player.y,
        this.enemies,
        this.particles,
        this.arenaBounds
      );
      if (waveRes.waveCompleted) {
        this.triggerWaveClear();
        this.pushHudUpdate();
        return;
      }

      // 2. Enemy AI Updates (All 6 archetypes!)
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies[i];
        if (!enemy.alive) {
          this.enemies.splice(i, 1);
          continue;
        }

        const event = enemy.update(
          dt,
          this.player.x,
          this.player.y,
          this.player.vx,
          this.player.vy,
          this.arenaBounds
        );

        if (event) {
          this.handleEnemyAction(event, combatCtx, collisionCallbacks);
        }
        if (!enemy.alive) {
          this.enemies.splice(i, 1);
        }
      }

      // 3. Wave Hazards (Falling Rocks/Fireballs & Tracking Ceiling Laser Beam)
      this.hazards.update(dt, this.arenaBounds, combatCtx, this.combat, {
        onPlayerDamaged: (dmg, sx, sy) => {
          this.collision.triggerPlayerHurtFeedback(dmg, sx, sy, combatCtx, collisionCallbacks);
        },
      });

      // 4. Multi-Weapon Auto-Combat
      this.combat.update(dt, combatCtx);

      // 5. Projectiles & Shards Kinematics (strictly inside shrunk arenaBounds)
      for (let i = 0; i < this.projectiles.length; i++) {
        this.projectiles[i].update(dt, this.arenaBounds);
      }
      const magRadius = this.player.magnetRadius;
      for (let i = 0; i < this.xpGems.length; i++) {
        this.xpGems[i].update(dt, this.player.x, this.player.y, magRadius, this.arenaBounds);
      }

      // 6. Strong Enemy Separation, Swept Projectiles, Contact & Pickups
      this.collision.update(dt, combatCtx, this.combat, collisionCallbacks);
    } else if (this.state === 'WAVE_CLEAR') {
      for (let i = 0; i < this.xpGems.length; i++) {
        this.xpGems[i].magnetized = true;
        this.xpGems[i].update(dt, this.player.x, this.player.y, 9999, this.arenaBounds);
      }

      this.collision.update(dt, combatCtx, this.combat, {
        onPlayerDamaged: () => undefined,
        onPlayerLevelUp: () => {
          this.camera.addTrauma(0.14);
        },
      });

      this.waveClearTimer -= dt;
      if (this.waveClearTimer <= 0) {
        while (this.xpGems.length > 0) {
          const leftover = this.xpGems.pop();
          if (leftover) {
            this.player.addXpAndShards(leftover.xpValue, leftover.shardValue);
          }
        }
        this.openShop();
      }
    }

    this.particles.update(dt);
    this.camera.update(dt, this.player.x, this.player.y, move.x, move.y, this.arenaBounds);
    this.pushHudUpdate();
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
      this.particles.spawnBurrowTrail(event.x, event.y, event.dirX, event.dirY);
    } else if (event.type === 'burrow_emerge') {
      this.audio.playBurrowEmerge();
      this.particles.spawnBurrowErupt(event.x, event.y);
      if (this.state === 'PLAYING') {
        this.camera.addTrauma(0.15);
      }

      // Surprise ambush AoE hit if the player didn't step out of the 0.5s shaking dirt warning!
      const emergeReach = 36 + this.player.radius * 0.65;
      if (
        distSq(event.x, event.y, this.player.x, this.player.y) <= emergeReach * emergeReach &&
        !this.player.isInvulnerable
      ) {
        if (this.player.takeDamage(event.damage)) {
          this.collision.triggerPlayerHurtFeedback(
            event.damage,
            event.x,
            event.y,
            combatCtx,
            callbacks
          );
        }
      }

      // Scatter 3 gravel/pebble shards in 3 distinct radial directions around the eruption!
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
        (dmg, sx, sy) => {
          this.collision.triggerPlayerHurtFeedback(dmg, sx, sy, combatCtx, callbacks);
        }
      );
    }
  }

  private pushHudUpdate(): void {
    this.ui.updateHud({
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      xp: this.player.xp,
      xpToNext: this.player.xpToNext,
      level: this.player.level,
      wave: this.waves.currentWave,
      waveTimeRemaining: this.waves.timeRemaining,
      waveDuration: this.waves.definition.duration,
      kills: this.kills,
      shards: this.player.shards,
      dashCooldownRatio: this.player.dashCooldownRatio,
      isDashing: this.player.isDashing,
    });
  }

  private renderFrame(realDt: number): void {
    if (this.state === 'PLAYING') {
      this.camera.updateShake(realDt * 0.2);
    }

    this.renderer.render(this.ctx, this.camera, {
      time: this.elapsedTime,
      bounds: this.arenaBounds,
      player: this.player,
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
    });
  }

  private readonly handleResize = (): void => {
    const cssWidth = window.innerWidth;
    const cssHeight = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(cssWidth * dpr);
    this.canvas.height = Math.floor(cssHeight * dpr);
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;

    this.camera.resize(cssWidth, cssHeight, dpr);
  };

  private readonly handleVisibilityChange = (): void => {
    this.audio.setPageHidden(document.hidden);
    if (document.hidden && this.state === 'PLAYING') {
      this.setState('PAUSED');
    }
  };
}
