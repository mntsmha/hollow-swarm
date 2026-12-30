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
import { EnemyArchetypeId, GameState, RunStats, ShopOffer, clamp, normalize, randRange } from './types';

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
  private readonly waves: WaveSystem;

  private state: GameState = 'MENU';
  private elapsedTime = 0;
  private runTimeSurvived = 0;
  private kills = 0;
  private damageDealt = 0;
  private dashesUsed = 0;
  private waveClearTimer = 0;
  private damageVignetteAlpha = 0;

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

  /**
   * Initializes a lively, self-playing arena battle in the Start Screen background
   * showcasing the Grumpy Cave Shroom, real 2D weapon sprites, tapered scythe slashes,
   * and all 3 cartoon insect enemies!
   */
  private setupMenuAttractMode(): void {
    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;

    this.player = new Player(cx, cy);
    // Showcase a rich 4-weapon loadout (Bone Scythe, Ember Launcher, Mushroom Spear, Venom Wand)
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
    this.attractSpawnTimer = 0.7;
    this.attractOrbitAngle = 0.4;
    this.attractWaveIdx = 0;

    // Seed an immediate lively ring of cartoon insects so the very first frame is in motion
    const initialSpawns: { arch: EnemyArchetypeId; angle: number; dist: number }[] = [
      { arch: 'swarmer', angle: 2.3, dist: 210 },
      { arch: 'swarmer', angle: 3.1, dist: 245 },
      { arch: 'swarmer', angle: -2.2, dist: 225 },
      { arch: 'spitter', angle: -1.4, dist: 290 },
      { arch: 'charger', angle: 1.65, dist: 295 },
    ];
    for (const s of initialSpawns) {
      this.enemies.push(
        new Enemy(
          s.arch,
          cx + Math.cos(s.angle) * s.dist,
          cy + Math.sin(s.angle) * s.dist,
          0.95,
          0.9
        )
      );
    }

    this.camera.snapTo(this.player.x + 120, this.player.y, ARENA_CONFIG);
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
    this.ui.showWaveBanner(1);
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
    this.particles.spawnShockwave(this.player.x, this.player.y, 110, PALETTE.sporeViolet, 4, 0.3, 'ground');
    this.ui.showWaveBanner(nextWave.wave);
    this.pushHudUpdate();
  }

  private triggerWaveClear(): void {
    this.setState('WAVE_CLEAR');
    this.waveClearTimer = GAME_FEEL_CONFIG.waveClearDelay;
    this.audio.playWaveClear();
    this.ui.showWaveClearBanner(this.waves.currentWave);
    this.camera.addTrauma(0.18);
    this.particles.spawnShockwave(this.player.x, this.player.y, 380, PALETTE.warmBone, 4, 0.45, 'top');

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
          Math.max(2, Math.round(e.def.xpValue * 0.5)),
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
    this.particles.spawnExplosion(this.player.x, this.player.y, 110, PALETTE.fungalCrimson, PALETTE.warmBone);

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

  private updateMenuAttractMode(dt: number): void {
    const cx = ARENA_CONFIG.width * 0.5;
    const cy = ARENA_CONFIG.height * 0.5;
    this.attractOrbitAngle += dt * 0.65;

    // Gentle figure-8 patrol target around arena center
    const targetX = cx + Math.cos(this.attractOrbitAngle) * 195;
    const targetY = cy + Math.sin(this.attractOrbitAngle * 2) * 105;
    let steerX = (targetX - this.player.x) * 0.012;
    let steerY = (targetY - this.player.y) * 0.012;

    // Smart kiting repulsion from nearby enemies & enemy acid projectiles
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

    // Move at calm ~74% speed so the background combat feels graceful and pleasant to watch
    const emitStepDust = this.player.update(dt, move.x * 0.74, move.y * 0.74);
    if (emitStepDust) {
      this.particles.spawnFootstepDust(this.player.x, this.player.y, this.player.vx, this.player.vy);
    }

    // Update pulsing red-X spawn markers in background battle
    for (let i = this.waves.pendingBurrows.length - 1; i >= 0; i--) {
      const b = this.waves.pendingBurrows[i];
      b.elapsed += dt;
      if (b.elapsed >= b.duration) {
        const enemy = new Enemy(b.archetype, b.x, b.y, b.hpMultiplier, b.speedMultiplier);
        this.enemies.push(enemy);
        this.particles.spawnSpawnPop(b.x, b.y, enemy.def.accentColor, enemy.radius);
        this.waves.pendingBurrows.splice(i, 1);
      }
    }

    // Maintain a lively stream of 5–7 cartoon bugs in the showcase arena
    this.attractSpawnTimer -= dt;
    const totalActive = this.enemies.length + this.waves.pendingBurrows.length;
    if (this.attractSpawnTimer <= 0 && totalActive < 7) {
      this.attractSpawnTimer = 1.65;
      const toSpawn = Math.min(2, 7 - totalActive);
      const pad = ARENA_CONFIG.wallPadding + 48;
      for (let s = 0; s < toSpawn; s++) {
        this.attractWaveIdx += 1;
        const arch: EnemyArchetypeId =
          this.attractWaveIdx % 7 === 0
            ? 'charger'
            : this.attractWaveIdx % 4 === 0
              ? 'spitter'
              : 'swarmer';
        const ang = Math.random() * Math.PI * 2;
        const d = randRange(220, 320);
        const sx = clamp(this.player.x + Math.cos(ang) * d, pad, ARENA_CONFIG.width - pad);
        const sy = clamp(this.player.y + Math.sin(ang) * d, pad, ARENA_CONFIG.height - pad);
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

    // Enemy AI
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }
      const ev = e.update(dt, this.player.x, this.player.y, this.player.vx, this.player.vy);
      if (ev) {
        this.handleEnemyAction(ev);
      }
    }

    // Real combat, projectiles & pickups in attract mode (no game over, no trauma spam)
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
      onKill: () => undefined,
      onDamageDealt: () => undefined,
    };

    this.combat.update(dt, combatCtx);

    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].update(dt);
    }
    for (let i = 0; i < this.xpGems.length; i++) {
      this.xpGems[i].update(dt, this.player.x, this.player.y, 175);
    }

    this.collision.update(dt, combatCtx, this.combat, {
      onPlayerDamaged: () => {
        // Keep attract-mode mushroom healthy & zero red vignette on title screen
        this.player.hp = this.player.maxHp;
        this.damageVignetteAlpha = 0;
      },
      onPlayerLevelUp: () => undefined,
    });
    this.player.hp = this.player.maxHp;

    // Keep gem count tidy in long menu idle sessions
    if (this.xpGems.length > 18) {
      this.xpGems.splice(0, this.xpGems.length - 18);
    }

    this.particles.update(dt);
    this.camera.update(dt, this.player.x + 120, this.player.y, 0, 0, ARENA_CONFIG);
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
