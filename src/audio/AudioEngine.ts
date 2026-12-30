import { EnemyArchetypeId, MeleeStyle, ProjectileStyle } from '../core/types';

type SoundCategory =
  | 'melee'
  | 'ranged'
  | 'hit'
  | 'death'
  | 'xp'
  | 'dash'
  | 'spit'
  | 'telegraph'
  | 'explosion'
  | 'hurt'
  | 'ui';

const THROTTLE_SECONDS: Record<SoundCategory, number> = {
  melee: 0.085,
  ranged: 0.085,
  hit: 0.065,
  death: 0.08,
  xp: 0.135, // Strong throttling for clean soft bubble pop trickle
  dash: 0.15,
  spit: 0.18,
  telegraph: 0.4,
  explosion: 0.12,
  hurt: 0.22,
  ui: 0.06,
};

const MASTER_VOLUME = 0.72;
const BGM_COMBAT_GAIN = 0.24;
const BGM_MENU_GAIN = 0.11;
const BPM = 118;
const STEP_SECONDS = 60 / BPM / 4; // 16th note step (~0.127s)

// Catchy 64-step (4-bar) D-minor pentatonic cave-arcade groove
// MIDI notes: D2=38, F2=41, G2=43, A2=45, C3=48, D3=50, F3=53, G3=55, A3=57, C4=60, D4=62, F4=65, G4=67, A4=69
const BASS_PATTERN: readonly (number | null)[] = [
  // Bar 1 (Dm)
  38, null, null, 38, null, null, 41, null, 43, null, null, 41, 38, null, 45, null,
  // Bar 2 (C -> Bb feel)
  48, null, null, 48, null, null, 45, null, 43, null, 41, null, 38, null, 36, null,
  // Bar 3 (Dm groove)
  38, null, null, 38, null, 41, null, 43, 45, null, null, 43, 41, null, 38, null,
  // Bar 4 (Turnaround)
  43, null, null, 43, null, null, 45, null, 48, null, 45, null, 43, null, 41, null,
];

const MELODY_PATTERN: readonly (number | null)[] = [
  // Bar 1
  62, null, 65, null, 69, null, null, 67, 65, null, 62, null, null, null, 60, null,
  // Bar 2
  62, null, null, 65, null, null, 67, null, 65, null, 62, null, 60, null, null, null,
  // Bar 3
  69, null, 67, null, 65, null, 62, null, 65, null, null, 67, 69, null, 72, null,
  // Bar 4
  69, null, 67, null, 65, null, 62, null, 60, null, 62, null, null, null, null, null,
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Clean, Zero-Quack Web Audio Engine + Rhythmic Arcade BGM (v0.5):
 * - Completely replaces broken resonant .ogg SFX with ultra-short (<75ms), smooth,
 *   non-resonant percussive & soft bubble/whoosh sounds (Q <= 0.7 everywhere!).
 * - Sample-accurate lookahead rhythmic BGM groove that plays lively in combat and
 *   softly ducks + warms up in menus/shop.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private bgmDucked = true;
  private bgmTimerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;

  private readonly lastPlayedAt = new Map<SoundCategory, number>();
  private xpStep = 0;
  private lastXpTime = 0;

  public get isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 18;
      compressor.ratio.value = 2.8;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : MASTER_VOLUME;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;

      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = this.bgmDucked ? 980 : 3400;
      this.bgmFilter.Q.value = 0.5;

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = this.bgmDucked ? BGM_MENU_GAIN : BGM_COMBAT_GAIN;

      this.sfxBus.connect(compressor);
      this.bgmBus.connect(this.bgmFilter);
      this.bgmFilter.connect(compressor);
      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        this.startBgmLoop();
      });
    } else {
      this.startBgmLoop();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Gentle slightly smoothed noise (avoids harsh metallic aliasing)
    let prev = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      prev = prev * 0.25 + white * 0.75;
      data[i] = prev;
    }
    return buffer;
  }

  public setBgmDucked(ducked: boolean): void {
    this.bgmDucked = ducked;
    if (!this.ctx || !this.bgmBus || !this.bgmFilter) return;
    const now = this.ctx.currentTime;
    this.bgmBus.gain.setTargetAtTime(ducked ? BGM_MENU_GAIN : BGM_COMBAT_GAIN, now, 0.18);
    this.bgmFilter.frequency.setTargetAtTime(ducked ? 980 : 3400, now, 0.22);
  }

  public setPageHidden(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (!hidden && !this.muted && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : MASTER_VOLUME,
        this.ctx.currentTime,
        0.025
      );
    }
    return this.muted;
  }

  private canPlay(category: SoundCategory): boolean {
    if (this.muted || !this.ctx || !this.sfxBus || this.ctx.state !== 'running') {
      return false;
    }
    const now = this.ctx.currentTime;
    const last = this.lastPlayedAt.get(category) ?? -10;
    if (now - last < THROTTLE_SECONDS[category]) {
      return false;
    }
    this.lastPlayedAt.set(category, now);
    return true;
  }

  // ==================== CLEAN <75ms NON-RESONANT SFX ====================

  /**
   * Soft short air swish for Melee Thrust / Sweep / Fast Slash (< 65ms, zero resonant peak).
   */
  public playMeleeSwing(style: MeleeStyle): void {
    if (!this.canPlay('melee') || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dur = style === 'slash' ? 0.045 : style === 'thrust' ? 0.055 : 0.068;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = style === 'sweep' ? 500 : 750;
    hp.Q.value = 0.5;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = style === 'slash' ? 2800 : 2100;
    lp.Q.value = 0.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(style === 'sweep' ? 0.2 : 0.16, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now, Math.random() * 0.2, dur + 0.01);
  }

  /**
   * Crisp < 50ms soft tactile hit thump (pure sine + tiny wood click — ZERO frog/duck quack!).
   */
  public playHit(heavy = false): void {
    if (!this.canPlay('hit') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    // 1. Clean short pure sine punch (no Q-filter sweep!)
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const startF = (heavy ? 132 : 175) * jitter;
    const endF = (heavy ? 58 : 76) * jitter;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(endF, now + 0.044);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(heavy ? 0.28 : 0.2, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.052);

    // 2. Ultra-brief 14ms muted tap transient
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1300;
      lp.Q.value = 0.5;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.11, now + 0.002);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.2, 0.02);
    }
  }

  /**
   * Short clean ranged firing cues (< 65ms) tailored to Ember Launcher / Spine Shooter / Venom Wand.
   */
  public playRangedShot(style: ProjectileStyle): void {
    if (!this.canPlay('ranged') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;

    if (style === 'ember') {
      // Warm soft fire-puff
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(195 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(84 * jitter, now + 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.07);

      if (this.noiseBuffer) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 950;
        lp.Q.value = 0.5;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.14, now + 0.006);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);
        n.connect(lp);
        lp.connect(ng);
        ng.connect(this.sfxBus);
        n.start(now, Math.random() * 0.2, 0.07);
      }
      return;
    }

    if (style === 'venom') {
      // Soft upward bubble bloop
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(490 * jitter, now + 0.052);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.062);
      return;
    }

    // spine_shooter: super crisp short dart-pop
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(510 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(290 * jitter, now + 0.036);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.046);
  }

  /**
   * Soft satisfying cartoon pop on enemy death (< 65ms).
   */
  public playEnemyDeath(archetype: EnemyArchetypeId): void {
    if (!this.canPlay('death') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const isBig = archetype === 'charger';
    const jitter = 0.94 + Math.random() * 0.12;

    // Tiny playful bubble pop
    const pop = this.ctx.createOscillator();
    pop.type = 'sine';
    pop.frequency.setValueAtTime((isBig ? 175 : 240) * jitter, now);
    pop.frequency.exponentialRampToValueAtTime((isBig ? 330 : 440) * jitter, now + 0.032);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.0001, now);
    pg.gain.linearRampToValueAtTime(isBig ? 0.22 : 0.16, now + 0.003);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    pop.connect(pg);
    pg.connect(this.sfxBus);
    pop.start(now);
    pop.stop(now + 0.05);

    // Warm low cushion underneath
    const body = this.ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(isBig ? 95 : 120, now);
    body.frequency.exponentialRampToValueAtTime(isBig ? 42 : 56, now + 0.058);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.linearRampToValueAtTime(isBig ? 0.28 : 0.16, now + 0.004);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);
    body.connect(bg);
    bg.connect(this.sfxBus);
    body.start(now);
    body.stop(now + 0.066);
  }

  /**
   * Gentle, strictly throttled tiny bubble Pop for XP/Shard pickup (< 48ms).
   */
  public playXpPickup(): void {
    if (!this.canPlay('xp') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    if (now - this.lastXpTime < 0.75) {
      this.xpStep = (this.xpStep + 1) % 5;
    } else {
      this.xpStep = 0;
    }
    this.lastXpTime = now;

    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0];
    const baseFreq = pentatonic[this.xpStep];

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.92, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.08, now + 0.036);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.046);

    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playDash(): void {
    if (!this.canPlay('dash') || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 380;
    hp.Q.value = 0.5;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2300;
    lp.Q.value = 0.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    n.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(this.sfxBus);
    n.start(now, Math.random() * 0.2, 0.085);
  }

  public playExplosion(): void {
    if (!this.canPlay('explosion') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.1);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 680;
      lp.Q.value = 0.5;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.18, now + 0.006);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.2, 0.095);
    }
  }

  public playSpit(): void {
    if (!this.canPlay('spit') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playChargerTelegraph(): void {
    if (!this.canPlay('telegraph') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    this.playTone(220, 0.06, 0.12, 'triangle', now);
    this.playTone(294, 0.07, 0.14, 'triangle', now + 0.07);
  }

  public playPlayerHurt(): void {
    if (!this.canPlay('hurt') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.085);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playLevelUp(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(523.25, 0.09, 0.16, 'sine', now);
    this.playTone(659.25, 0.09, 0.16, 'sine', now + 0.065);
    this.playTone(783.99, 0.14, 0.18, 'sine', now + 0.13);
  }

  public playShopBuy(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(440, 0.06, 0.16, 'sine', now);
    this.playTone(659.25, 0.09, 0.18, 'sine', now + 0.05);
  }

  public playWaveStart(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(293.66, 0.09, 0.16, 'triangle', now);
    this.playTone(440, 0.14, 0.18, 'triangle', now + 0.075);
  }

  public playWaveClear(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(392, 0.09, 0.16, 'sine', now);
    this.playTone(493.88, 0.09, 0.16, 'sine', now + 0.07);
    this.playTone(587.33, 0.16, 0.18, 'sine', now + 0.14);
  }

  public playGameOver(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(329.63, 0.12, 0.18, 'triangle', now);
    this.playTone(293.66, 0.12, 0.18, 'triangle', now + 0.11);
    this.playTone(220, 0.24, 0.2, 'triangle', now + 0.22);
  }

  private playTone(
    freq: number,
    duration: number,
    volume: number,
    type: OscillatorType,
    startTime: number
  ): void {
    if (!this.ctx || !this.sfxBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  // ==================== LIGHT RHYTHMIC BACKGROUND MUSIC SEQUENCER ====================

  private startBgmLoop(): void {
    if (this.bgmTimerId !== null || !this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.06;
    this.bgmTimerId = window.setInterval(() => {
      this.scheduleBgmSteps();
    }, 45);
  }

  private scheduleBgmSteps(): void {
    if (!this.ctx || !this.bgmBus || this.ctx.state !== 'running') return;
    const lookahead = 0.16;

    // Resync gracefully if tab was backgrounded
    if (this.nextStepTime < this.ctx.currentTime - 0.3) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      this.triggerBgmStep(this.currentStep, this.nextStepTime);
      this.currentStep = (this.currentStep + 1) % 64;
      this.nextStepTime += STEP_SECONDS;
    }
  }

  private triggerBgmStep(step: number, time: number): void {
    if (!this.ctx || !this.bgmBus) return;
    const stepInBar = step % 16;

    // 1. Soft punchy kick on bouncy groove beats
    if (stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 14) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, time);
      osc.frequency.exponentialRampToValueAtTime(46, time + 0.085);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(stepInBar === 0 || stepInBar === 8 ? 0.34 : 0.22, time + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.095);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + 0.1);
    }

    // 2. Light crisp snare/rim click on beats 2 & 4
    if ((stepInBar === 4 || stepInBar === 12) && this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1100;
      hp.Q.value = 0.5;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.14, time + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

      n.connect(hp);
      hp.connect(g);
      g.connect(this.bgmBus);
      n.start(time, (step * 0.07) % 0.3, 0.055);
    }

    // 3. Soft hi-hat tick on 8th notes for light rhythmic momentum
    if (stepInBar % 2 === 0 && this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4800;
      hp.Q.value = 0.5;

      const g = this.ctx.createGain();
      const accent = stepInBar % 4 === 2 ? 0.07 : 0.04;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(accent, time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.022);

      n.connect(hp);
      hp.connect(g);
      g.connect(this.bgmBus);
      n.start(time, (step * 0.11) % 0.35, 0.028);
    }

    // 4. Bouncy warm triangle bassline
    const bassNote = BASS_PATTERN[step];
    if (bassNote !== null) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(bassNote), time);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.24, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, time + STEP_SECONDS * 1.75);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + STEP_SECONDS * 1.85);
    }

    // 5. Playful plucky marimba melody (relaxed, catchy, non-fatiguing)
    const melNote = MELODY_PATTERN[step];
    if (melNote !== null) {
      const freq = midiToFreq(melNote);
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.14, time + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + 0.18);
    }
  }
}
