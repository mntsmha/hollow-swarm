import { AudioEngine } from '../audio/AudioEngine';
import { ARENA_CONFIG, GAME_FEEL_CONFIG, PALETTE } from '../data/config';
import { rollShopOffers } from '../data/upgrades';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { AcidPuddle, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import { CollisionSystem } from '../systems/CollisionSystem';
import { CombatContext, CombatSystem } from '../systems/CombatSystem';
import { ParticleSystem } from '../systems/ParticleSystem';
import { RenderSystem } from '../systems/RenderSystem';
import { WaveSystem } from '../systems/WaveSystem';
import { UIManager } from '../ui/UIManager';
import { Camera } from './Camera';
import { GameLoop } from './GameLoop';
import { InputManager } from './InputManager';
import { GameState, RunStats, ShopOffer } from './types';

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
  private readonly waves: WaveSystem;

  private state: GameState = 'MENU';
  private elapsedTime = 0;
  private runTimeSurvived = 0;
  private kills = 0;
  private damageDealt = 0;
  private dashesUsed = 0;
  private waveClearTimer = 0;
  private damageVignetteAlpha = 0;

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

    // Showcase the Grumpy Cave Shroom cleanly on the open left half while menu sits on the right (RTL)
    this.camera.snapTo(this.player.x + 125, this.player.y, ARENA_CONFIG);
    this.setState('MENU');
    this.loop.start();
  }

  public startNewRun(): void {
    this.audio.unlock();
    this.loop.clearHitStop();

    this.player = new Player(ARENA_CONFIG.width * 0.5, ARENA_CONFIG.height * 0.5);
    this.enemies = [];
    this.projectiles = [];
    this.acidPuddles = [];
    this.xpGems = [];
    this.shopOffers = [];
    this.rerollCount = 0;
    this.particles.clear();
    this.waves.clearBurrows();
    this.ui.resetHudState();

    this.runTimeSurvived = 0;
    this.kills = 0;
    this.damageDealt = 0;
    this.dashesUsed = 0;
    this.waveClearTimer = 0;
    this.damageVignetteAlpha = 0;

    this.waves.startWave(1);
    this.camera.snapTo(this.player.x, this.player.y, ARENA_CONFIG);

    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.pushHudUpdate();
  }

  private setState(next: GameState): void {
    this.state = next;
    this.input.setGameplayActive(next === 'PLAYING' || next === 'WAVE_CLEAR');
    this.audio.setBgmDucked(next !== 'PLAYING');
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
    return 5 + this.rerollCount * 3;
  }

  private openShop(): void {
    // Wave clear shard bonus so the player can always grab new weapons or upgrades right away!
    this.player.shards += 24 + this.waves.currentWave * 4;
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

    // Small between-wave breath heal + clear battlefield
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.25));
    this.projectiles = [];
    this.acidPuddles = [];
    this.player.x = ARENA_CONFIG.width * 0.5;
    this.player.y = ARENA_CONFIG.height * 0.5;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.updateWeaponSlots();

    const nextWave = this.waves.startWave(this.waves.currentWave + 1);
    this.camera.snapTo(this.player.x, this.player.y, ARENA_CONFIG);

    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.particles.spawnShockwave(this.player.x, this.player.y, 110, PALETTE.xpGreen, 4, 0.3);
    this.ui.showWaveBanner(nextWave.wave);
    this.pushHudUpdate();
  }

  private triggerWaveClear(): void {
    this.setState('WAVE_CLEAR');
    this.waveClearTimer = GAME_FEEL_CONFIG.waveClearDelay;
    this.audio.playWaveClear();
    this.ui.showWaveClearBanner(this.waves.currentWave);
    this.camera.addTrauma(0.18);
    this.particles.spawnShockwave(this.player.x, this.player.y, 380, PALETTE.white, 4, 0.45);

    this.waves.clearBurrows();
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
          Math.max(4, Math.round(e.def.xpValue * 0.5)),
          Math.max(1, Math.round(e.def.shardValue * 0.6)),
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
    this.particles.spawnExplosion(this.player.x, this.player.y, 110, PALETTE.hpRed, PALETTE.white);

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

  private fixedUpdate(dt: number): void {
    this.elapsedTime += dt;

    if (this.damageVignetteAlpha > 0) {
      this.damageVignetteAlpha = Math.max(0, this.damageVignetteAlpha - dt * 2.5);
    }

    if (this.state === 'MENU') {
      // Gentle living showcase of the Grumpy Cave Shroom idling & breathing with orbiting weapons
      this.player.walkPhase += dt * 2.2;
      this.player.strideAmount = 0.25;
      this.player.isMoving = true;
      this.player.lookAngle = Math.sin(this.elapsedTime * 1.1) * 0.45;
      this.player.updateWeaponSlots();
      this.camera.update(dt, this.player.x + 125, this.player.y, 0, 0, ARENA_CONFIG);
      return;
    }

    if (this.state === 'PAUSED' || this.state === 'UPGRADE' || this.state === 'GAMEOVER') {
      this.particles.update(dt * 0.35);
      this.camera.updateShake(dt);
      return;
    }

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

    const emitStepDust = this.player.update(dt, move.x, move.y);
    if (emitStepDust) {
      this.particles.spawnFootstepDust(this.player.x, this.player.y, this.player.vx, this.player.vy);
    }

    const combatCtx: CombatContext = {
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
        this.kills += 1;
      },
      onDamageDealt: (amt) => {
        this.damageDealt += amt;
      },
    };

    if (this.state === 'PLAYING') {
      this.runTimeSurvived += dt;

      // 1. Wave Director & 0.8s Pulsing Red X Telegraphs
      const waveRes = this.waves.update(
        dt,
        this.player.x,
        this.player.y,
        this.enemies,
        this.particles
      );
      if (waveRes.waveCompleted) {
        this.triggerWaveClear();
        this.pushHudUpdate();
        return;
      }

      // 2. Enemy AI Updates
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
          this.player.vy
        );

        if (event) {
          this.handleEnemyAction(event);
        }
      }

      // 3. Multi-Weapon Auto-Combat (Strict Melee vs Ranged Separation!)
      this.combat.update(dt, combatCtx);

      // 4. Projectiles & Shards Kinematics
      for (let i = 0; i < this.projectiles.length; i++) {
        this.projectiles[i].update(dt);
      }
      const magRadius = this.player.magnetRadius;
      for (let i = 0; i < this.xpGems.length; i++) {
        this.xpGems[i].update(dt, this.player.x, this.player.y, magRadius);
      }

      // 5. Swarm Separation, Soft Player Separation, Swept Projectiles, Contact & Pickups
      this.collision.update(dt, combatCtx, this.combat, {
        onPlayerDamaged: () => {
          this.damageVignetteAlpha = 1;
          if (this.player.hp <= 0) {
            this.triggerGameOver();
          }
        },
        onPlayerLevelUp: () => {
          this.camera.addTrauma(0.12);
        },
      });
    } else if (this.state === 'WAVE_CLEAR') {
      for (let i = 0; i < this.xpGems.length; i++) {
        this.xpGems[i].magnetized = true;
        this.xpGems[i].update(dt, this.player.x, this.player.y, 9999);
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
            this.player.addXpAndShards(leftover.xpValue, leftover.shardValue);
          }
        }
        this.openShop();
      }
    }

    this.particles.update(dt);
    this.camera.update(dt, this.player.x, this.player.y, move.x, move.y, ARENA_CONFIG);
    this.pushHudUpdate();
  }

  private handleEnemyAction(event: NonNullable<ReturnType<Enemy['update']>>): void {
    if (event.type === 'charge_telegraph') {
      this.audio.playChargerTelegraph();
    } else if (event.type === 'charge_launch') {
      this.camera.addTrauma(0.14);
      this.particles.spawnShockwave(event.x, event.y, 44, PALETTE.crimson, 3, 0.22);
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
      player: this.player,
      enemies: this.enemies,
      pendingBurrows: this.waves.pendingBurrows,
      projectiles: this.projectiles,
      acidPuddles: this.acidPuddles,
      xpGems: this.xpGems,
      particles: this.particles,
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
