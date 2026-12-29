import { AudioEngine } from '../audio/AudioEngine';
import { ARENA_CONFIG, GAME_FEEL_CONFIG, PALETTE } from '../data/config';
import { rollUpgradeChoices } from '../data/upgrades';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { AcidPuddle, FirePatch, Projectile } from '../entities/Projectile';
import { XpGem } from '../entities/XpGem';
import { CollisionSystem } from '../systems/CollisionSystem';
import { CombatContext, CombatSystem } from '../systems/CombatSystem';
import { ParticleSystem } from '../systems/ParticleSystem';
import { RenderSystem } from '../systems/RenderSystem';
import { WaveSystem } from '../systems/WaveSystem';
import { UIManager } from '../ui/UIManager';
import { AssetLoader } from './AssetLoader';
import { Camera } from './Camera';
import { GameLoop } from './GameLoop';
import { InputManager } from './InputManager';
import { GameState, RunStats, UpgradeId } from './types';

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private readonly assets: AssetLoader;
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

  private player: Player;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private firePatches: FirePatch[] = [];
  private acidPuddles: AcidPuddle[] = [];
  private xpGems: XpGem[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;

    this.assets = new AssetLoader();
    this.camera = new Camera();
    this.audio = new AudioEngine();
    this.particles = new ParticleSystem();
    this.renderer = new RenderSystem(this.assets);
    this.combat = new CombatSystem();
    this.collision = new CollisionSystem();
    this.waves = new WaveSystem();

    this.player = new Player(ARENA_CONFIG.width * 0.5, ARENA_CONFIG.height * 0.5);

    this.input = new InputManager(this.canvas, {
      onPauseToggle: () => this.togglePause(),
      onUpgradeHotkey: (idx) => {
        if (this.state === 'UPGRADE') {
          this.ui.pickUpgradeByIndex(idx);
        }
      },
      onConfirmHotkey: () => {
        if (this.state === 'MENU' || this.state === 'GAMEOVER') {
          this.startNewRun();
        } else if (this.state === 'PAUSED') {
          this.resumeGame();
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
      onSelectUpgrade: (id) => this.applyUpgradeAndContinue(id),
    });

    this.loop = new GameLoop(
      (dt) => this.fixedUpdate(dt),
      (_alpha, realDt) => this.renderFrame(realDt)
    );

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.camera.snapTo(this.player.x + 310, this.player.y, ARENA_CONFIG);
    this.ui.setState('MENU');
    this.loop.start();
  }

  public startNewRun(): void {
    this.audio.unlock();
    this.loop.clearHitStop();

    this.player = new Player(ARENA_CONFIG.width * 0.5, ARENA_CONFIG.height * 0.5);
    this.enemies = [];
    this.projectiles = [];
    this.firePatches = [];
    this.acidPuddles = [];
    this.xpGems = [];
    this.particles.clear();
    this.waves.clearBurrows();
    this.ui.resetHudState();

    this.runTimeSurvived = 0;
    this.kills = 0;
    this.damageDealt = 0;
    this.dashesUsed = 0;
    this.waveClearTimer = 0;
    this.damageVignetteAlpha = 0;

    const wave1 = this.waves.startWave(1);
    this.camera.snapTo(this.player.x, this.player.y, ARENA_CONFIG);

    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.ui.showWaveBanner(wave1.wave, wave1.subtitle);
    this.pushHudUpdate();
  }

  private setState(next: GameState): void {
    this.state = next;
    this.input.setGameplayActive(next === 'PLAYING' || next === 'WAVE_CLEAR');
    this.audio.setAmbientDucked(next === 'PAUSED' || next === 'UPGRADE' || next === 'GAMEOVER');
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

  private applyUpgradeAndContinue(id: UpgradeId): void {
    if (this.state !== 'UPGRADE') return;
    this.audio.unlock();
    this.player.applyUpgrade(id);
    this.audio.playUpgradeSelect();
    this.particles.spawnShockwave(this.player.x, this.player.y, 130, PALETTE.ember, 4.2, 0.38);

    this.projectiles = [];
    this.acidPuddles = [];
    const nextWave = this.waves.startWave(this.waves.currentWave + 1);
    this.setState('PLAYING');
    this.audio.playWaveStart();
    this.ui.showWaveBanner(nextWave.wave, nextWave.subtitle);
    this.pushHudUpdate();
  }

  private triggerWaveClear(): void {
    this.setState('WAVE_CLEAR');
    this.waveClearTimer = GAME_FEEL_CONFIG.waveClearDelay;
    this.audio.playWaveClear();
    this.ui.showWaveClearBanner(this.waves.currentWave);
    this.camera.addTrauma(0.24);
    this.particles.spawnShockwave(this.player.x, this.player.y, 440, PALETTE.bone, 4.4, 0.55);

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
        e.def.accentColor,
        e.def.ichorColor,
        e.radius * 0.85,
        dx / len,
        dy / len,
        e.archetype,
        e.facingAngle
      );
      this.xpGems.push(new XpGem(e.x, e.y, Math.max(4, Math.round(e.def.xpValue * 0.5)), 'small'));
    }
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.acidPuddles.length = 0;

    for (let i = 0; i < this.xpGems.length; i++) {
      this.xpGems[i].magnetized = true;
    }
  }

  private openUpgradeDraft(): void {
    const choices = rollUpgradeChoices(this.player.upgrades, 3);
    if (choices.length === 0) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
      const nextWave = this.waves.startWave(this.waves.currentWave + 1);
      this.setState('PLAYING');
      this.ui.showWaveBanner(nextWave.wave, nextWave.subtitle);
      return;
    }
    this.ui.showUpgradeDraft(this.waves.currentWave, choices, this.player.upgrades);
    this.setState('UPGRADE');
  }

  private triggerGameOver(): void {
    this.audio.playGameOver();
    this.camera.addTrauma(0.66);
    this.particles.spawnExplosion(this.player.x, this.player.y, 120, PALETTE.crimsonBright);

    const stats: RunStats = {
      wave: this.waves.currentWave,
      kills: this.kills,
      timeSurvived: this.runTimeSurvived,
      level: this.player.level,
      damageDealt: this.damageDealt,
      dashesUsed: this.dashesUsed,
      upgrades: new Map(this.player.upgrades),
    };
    this.ui.showGameOver(stats);
    this.setState('GAMEOVER');
  }

  private fixedUpdate(dt: number): void {
    this.elapsedTime += dt;

    if (this.damageVignetteAlpha > 0) {
      this.damageVignetteAlpha = Math.max(0, this.damageVignetteAlpha - dt * 2.4);
    }

    if (this.state === 'MENU') {
      this.player.walkPhase += dt * 1.9;
      this.player.facingAngle = Math.sin(this.elapsedTime * 0.42) * 0.35;
      this.player.aimAngle = this.player.facingAngle;
      this.player.updateCloakIdle(dt);
      // Showcase the armored Hunter cleanly in open cavern space to the left of the title block
      this.camera.update(dt, this.player.x + 310, this.player.y, 0, 0, ARENA_CONFIG);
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
        const fiery = this.player.emberWakeStacks > 0;
        this.audio.playDash(fiery);
        this.particles.spawnDashBurst(
          this.player.x,
          this.player.y,
          this.player.dashDirX,
          this.player.dashDirY,
          fiery
        );
        this.camera.addTrauma(0.075, this.player.dashDirX, this.player.dashDirY);
      }
    }

    this.player.update(dt, move.x, move.y);

    const combatCtx: CombatContext = {
      player: this.player,
      enemies: this.enemies,
      projectiles: this.projectiles,
      firePatches: this.firePatches,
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

      // 1. Wave Director & Telegraphed Burrows
      const waveRes = this.waves.update(
        dt,
        this.player.x,
        this.player.y,
        this.enemies,
        this.particles
      );
      if (waveRes.burrowsOpened > 0) {
        this.audio.playBurrowOpen();
      }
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

        if (enemy.archetype === 'charger' && enemy.state === 'charge') {
          enemy.chargeTrailTimer -= dt;
          if (enemy.chargeTrailTimer <= 0) {
            enemy.chargeTrailTimer = 0.032;
            this.particles.spawnAfterimage(
              enemy.x,
              enemy.y,
              enemy.radius,
              enemy.facingAngle,
              PALETTE.crimson,
              'charger',
              0.2
            );
          }
        }

        if (event) {
          this.handleEnemyAction(event);
        }
      }

      // 3. Player Combat (Auto-Aim Bone Needles, Ember Wake, Orbital Sickles)
      this.combat.update(dt, combatCtx);

      // 4. Projectiles & XP Shards Kinematics
      for (let i = 0; i < this.projectiles.length; i++) {
        this.projectiles[i].update(dt);
      }
      const magRadius = this.player.magnetRadius;
      for (let i = 0; i < this.xpGems.length; i++) {
        this.xpGems[i].update(dt, this.player.x, this.player.y, magRadius);
      }

      // 5. Swarm Separation, Collisions, Acid Puddles & Pickups
      this.collision.update(dt, combatCtx, this.combat, {
        onPlayerDamaged: () => {
          this.damageVignetteAlpha = 1;
          if (this.player.hp <= 0) {
            this.triggerGameOver();
          }
        },
        onPlayerLevelUp: () => {
          this.camera.addTrauma(0.14);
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
          this.camera.addTrauma(0.14);
        },
      });

      this.waveClearTimer -= dt;
      if (this.waveClearTimer <= 0) {
        while (this.xpGems.length > 0) {
          const leftover = this.xpGems.pop();
          if (leftover) {
            this.player.addXp(leftover.value);
          }
        }
        this.openUpgradeDraft();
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
      this.camera.addTrauma(0.15);
      this.particles.spawnShockwave(event.x, event.y, 44, PALETTE.crimson, 2.8, 0.22);
      this.particles.spawnDustPuff(event.x, event.y, -event.dirX, -event.dirY, true);
    } else if (event.type === 'charge_dust') {
      this.particles.spawnDustPuff(event.x, event.y, event.dirX, event.dirY, event.heavy);
    } else if (event.type === 'spit_fire') {
      this.audio.playSpit();
      this.projectiles.push(
        new Projectile({
          owner: 'enemy',
          x: event.x,
          y: event.y,
          vx: event.dirX * event.speed,
          vy: event.dirY * event.speed,
          radius: 7.2,
          damage: event.damage,
          lifetime: 1.85,
          pierce: 0,
          colorCore: PALETTE.venom,
          colorGlow: PALETTE.venomBright,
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
      dashCooldownRatio: this.player.dashCooldownRatio,
      isDashing: this.player.isDashing,
      upgrades: this.player.upgrades,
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
      firePatches: this.firePatches,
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
    if (document.hidden && this.state === 'PLAYING') {
      this.setState('PAUSED');
    }
  };
}
