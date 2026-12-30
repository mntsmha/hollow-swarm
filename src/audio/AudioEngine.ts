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
  | 'burrow'
  | 'drone_buzz'
  | 'drone_beep'
  | 'meteor'
  | 'laser'
  | 'powerup'
  | 'shield'
  | 'revive'
  | 'boss'
  | 'ui';

const THROTTLE_SECONDS: Record<SoundCategory, number> = {
  melee: 0.09,
  ranged: 0.095,
  hit: 0.085,
  death: 0.085,
  xp: 0.14,
  dash: 0.16,
  spit: 0.14,
  telegraph: 0.35,
  explosion: 0.11,
  hurt: 0.22,
  burrow: 0.18,
  drone_buzz: 0.45,
  drone_beep: 0.075,
  meteor: 0.14,
  laser: 0.15,
  powerup: 0.12,
  shield: 0.12,
  revive: 0.2,
  boss: 0.18,
  ui: 0.06,
};

const MAX_CONCURRENT_SFX = 5;
const MASTER_VOLUME = 0.78;
const BGM_COMBAT_GAIN = 0.26;
const BGM_BOSS_GAIN = 0.30;
const BGM_SHOP_GAIN = 0.14;
const BGM_MENU_GAIN = 0.125;
const BPM = 114;
const STEP_SECONDS = 60 / BPM / 4; // 0.1315789s per 16th-note step
const TOTAL_STEPS = 768; // 48 full bars = ~101-second deep evolving cavern score!

// ============================================================================
// 48-BAR (~101-SECOND) DEEP ATMOSPHERIC CAVERN-ADVENTURE SCORE (v0.8.1)
// 6 truly distinct 8-bar movements with key modulation & breathing room (zero short-loop fatigue!):
//   Bars 0-7   (Mvt 1 — Descent):  Deep warm D-minor pulse, spacious bass & echoing cavern chimes
//   Bars 8-15  (Mvt 2 — Stride):   Expressive dark-cello theme + warm stone groove
//   Bars 16-23 (Mvt 3 — Amber):    Warm harmonic lift into F Major / Bb — fresh emotional color!
//   Bars 24-31 (Mvt 4 — Abyss):    Atmospheric deep cavern breather (lush pads, sparse echoes)
//   Bars 32-39 (Mvt 5 — Rising):   A-minor -> D-minor ascending adventure theme
//   Bars 40-47 (Mvt 6 — Depths):   Full warm climax with rich chords -> smooth cadence to Bar 0
// ============================================================================

const BASS_BARS: readonly (readonly (number | null)[])[] = [
  // ---- MVT 1: Bars 0-7 (Deep Cavern Descent: Dm -> Dm/C -> Bb -> Asus4 | Dm -> F -> C -> A) ----
  [38, null, null, null, null, null, 45, null, null, null, 41, null, 38, null, null, null],
  [36, null, null, null, null, null, 43, null, null, null, 40, null, 36, null, null, null],
  [34, null, null, null, null, null, 41, null, null, null, 38, null, 34, null, null, null],
  [33, null, null, null, null, null, 40, null, null, null, 38, null, 33, null, 36, null],
  [38, null, null, null, 45, null, null, null, 41, null, null, null, 38, null, 40, null],
  [41, null, null, null, 48, null, null, null, 45, null, null, null, 41, null, 40, null],
  [36, null, null, null, 43, null, null, null, 40, null, null, null, 36, null, 34, null],
  [33, null, null, null, 40, null, null, null, 37, null, 40, null, 45, null, null, null],

  // ---- MVT 2: Bars 8-15 (Fungal Stride: Dm -> C -> Bb -> Am | Gm -> F -> Eb -> A7) ----
  [38, null, null, 38, null, null, 45, null, 41, null, null, 38, 43, null, 41, null],
  [36, null, null, 36, null, null, 43, null, 40, null, null, 36, 40, null, 38, null],
  [34, null, null, 34, null, null, 41, null, 38, null, null, 34, 41, null, 38, null],
  [33, null, null, 33, null, null, 40, null, 36, null, null, 33, 36, null, 40, null],
  [43, null, null, 43, null, null, 50, null, 46, null, null, 43, 45, null, 43, null],
  [41, null, null, 41, null, null, 48, null, 45, null, null, 41, 43, null, 41, null],
  [39, null, null, 39, null, null, 46, null, 43, null, null, 39, 41, null, 39, null],
  [33, null, null, 37, null, null, 40, null, 45, null, null, 40, 37, null, 36, null],

  // ---- MVT 3: Bars 16-23 (Amber Glow — F Major Lift: F -> C/E -> Dm -> Bb | Gm -> C -> Bb -> C7) ----
  [41, null, null, null, 45, null, 48, null, null, null, 45, null, 41, null, null, null],
  [40, null, null, null, 43, null, 48, null, null, null, 43, null, 40, null, null, null],
  [38, null, null, null, 41, null, 45, null, null, null, 41, null, 38, null, null, null],
  [34, null, null, null, 38, null, 41, null, null, null, 38, null, 34, null, 36, null],
  [43, null, null, null, 46, null, 50, null, null, null, 46, null, 43, null, null, null],
  [36, null, null, null, 40, null, 43, null, null, null, 40, null, 36, null, 38, null],
  [34, null, null, null, 41, null, null, null, 38, null, null, null, 34, null, null, null],
  [36, null, null, null, 43, null, null, null, 40, null, 43, null, 46, null, 43, null],

  // ---- MVT 4: Bars 24-31 (Abyssal Breather — Spacious Deep Chords) ----
  [34, null, null, null, null, null, null, null, null, null, 41, null, null, null, null, null],
  [36, null, null, null, null, null, null, null, null, null, 43, null, null, null, null, null],
  [38, null, null, null, null, null, null, null, null, null, 45, null, null, null, null, null],
  [33, null, null, null, null, null, null, null, null, null, 40, null, null, null, null, null],
  [43, null, null, null, null, null, null, null, 46, null, null, null, null, null, null, null],
  [45, null, null, null, null, null, null, null, 40, null, null, null, null, null, null, null],
  [34, null, null, null, null, null, 38, null, 41, null, null, null, 38, null, null, null],
  [33, null, null, null, 37, null, null, null, 40, null, null, null, 43, null, 40, null],

  // ---- MVT 5: Bars 32-39 (Swarm Momentum — Am -> F -> C -> G | Dm -> Bb -> Gm -> A) ----
  [45, null, null, 45, null, null, 48, null, 52, null, null, 48, 45, null, 43, null],
  [41, null, null, 41, null, null, 45, null, 48, null, null, 45, 41, null, 40, null],
  [36, null, null, 36, null, null, 40, null, 43, null, null, 40, 36, null, 38, null],
  [43, null, null, 43, null, null, 47, null, 50, null, null, 47, 43, null, 41, null],
  [38, null, null, 38, null, null, 41, null, 45, null, null, 41, 38, null, 36, null],
  [34, null, null, 34, null, null, 38, null, 41, null, null, 38, 34, null, 36, null],
  [43, null, null, 43, null, null, 46, null, 50, null, null, 46, 43, null, 41, null],
  [33, null, null, 33, 37, null, 40, null, 43, null, 40, null, 45, null, 40, null],

  // ---- MVT 6: Bars 40-47 (Depths Climax & Graceful Return: Dm -> Bb -> F -> C | Gm -> Dm -> Eb -> A7) ----
  [38, null, 38, null, 45, null, null, 41, 38, null, null, 43, 41, null, 38, null],
  [34, null, 34, null, 41, null, null, 38, 34, null, null, 41, 38, null, 34, null],
  [41, null, 41, null, 48, null, null, 45, 41, null, null, 45, 43, null, 41, null],
  [36, null, 36, null, 43, null, null, 40, 36, null, null, 40, 38, null, 36, null],
  [43, null, 43, null, 50, null, null, 46, 43, null, null, 46, 45, null, 43, null],
  [38, null, 38, null, 45, null, null, 41, 38, null, null, 41, 40, null, 38, null],
  [39, null, null, 39, 43, null, null, 46, 43, null, null, 41, 39, null, 38, null],
  [33, null, null, null, 37, null, null, null, 40, null, null, null, 37, null, 36, null],
];

// Expressive, spacious, non-fatiguing cavern cello/kalimba melody across 48 bars
const LEAD_BARS: readonly (readonly (number | null)[])[] = [
  // Mvt 1 (Sparse mysterious echoing drops)
  [null, null, null, null, 62, null, null, null, null, null, 65, null, null, null, null, null],
  [null, null, null, null, 64, null, null, null, null, null, 60, null, null, null, null, null],
  [null, null, null, null, 62, null, null, null, 58, null, null, null, null, null, null, null],
  [null, null, null, null, 57, null, null, null, null, null, null, null, 60, null, null, null],
  [62, null, null, null, null, null, 65, null, 69, null, null, null, 65, null, null, null],
  [65, null, null, null, null, null, 64, null, 60, null, null, null, null, null, null, null],
  [64, null, null, null, 62, null, 60, null, 55, null, null, null, null, null, null, null],
  [57, null, null, null, null, null, 61, null, 64, null, null, null, null, null, null, null],

  // Mvt 2 (Warm lyrical cavern cello theme)
  [62, null, null, 65, 69, null, null, null, 67, null, 65, null, 62, null, null, null],
  [60, null, null, 64, 67, null, null, null, 64, null, null, null, null, null, null, null],
  [62, null, null, 65, 67, null, 65, null, 62, null, 58, null, null, null, null, null],
  [57, null, null, 60, 64, null, null, null, 60, null, null, null, null, null, null, null],
  [67, null, null, 70, 69, null, 67, null, 65, null, 62, null, null, null, null, null],
  [65, null, null, 69, 67, null, 65, null, 64, null, 60, null, null, null, null, null],
  [63, null, null, 67, 65, null, 63, null, 62, null, 58, null, null, null, null, null],
  [64, null, null, null, 61, null, null, null, 57, null, null, null, 60, null, 62, null],

  // Mvt 3 (Amber Glow — Warm F Major explorer lift!)
  [65, null, null, null, 69, null, 72, null, 70, null, 69, null, 65, null, null, null],
  [67, null, null, null, 64, null, 60, null, 64, null, null, null, null, null, null, null],
  [62, null, null, null, 65, null, 69, null, 67, null, 65, null, 62, null, null, null],
  [62, null, null, 65, 67, null, null, null, 65, null, null, null, null, null, null, null],
  [67, null, null, 70, 69, null, 67, null, 65, null, 67, null, 69, null, null, null],
  [67, null, null, null, 64, null, null, null, 60, null, 64, null, 67, null, null, null],
  [65, null, null, null, 62, null, null, null, 58, null, null, null, 62, null, null, null],
  [64, null, null, null, 67, null, null, null, 64, null, null, null, null, null, null, null],

  // Mvt 4 (Abyssal Breather — Minimal crystalline echoes over lush chords)
  [null, null, null, null, null, null, 65, null, null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, 64, null, null, null, null, null, 60, null, null, null],
  [null, null, null, null, null, null, 62, null, null, null, null, null, null, null, null, null],
  [null, null, null, null, 64, null, null, null, 60, null, null, null, null, null, null, null],
  [null, null, null, null, 67, null, null, null, null, null, 65, null, null, null, null, null],
  [null, null, null, null, 64, null, null, null, null, null, 60, null, null, null, null, null],
  [62, null, null, null, null, null, 65, null, 67, null, null, null, 65, null, null, null],
  [64, null, null, null, 61, null, null, null, 57, null, null, null, null, null, null, null],

  // Mvt 5 (Swarm Momentum — Rising A-minor heroic contour)
  [69, null, null, 67, 64, null, 60, null, 64, null, 67, null, 69, null, null, null],
  [65, null, null, 64, 60, null, null, null, 65, null, 69, null, 67, null, null, null],
  [64, null, null, 67, 72, null, null, null, 71, null, 67, null, 64, null, null, null],
  [67, null, null, 69, 67, null, 62, null, 67, null, null, null, null, null, null, null],
  [69, null, null, 65, 62, null, 65, null, 69, null, 70, null, 69, null, null, null],
  [67, null, null, 65, 62, null, 58, null, 62, null, 65, null, 67, null, null, null],
  [67, null, null, 70, 69, null, 67, null, 65, null, 62, null, 65, null, null, null],
  [64, null, null, 67, 64, null, 61, null, 64, null, null, null, 67, null, null, null],

  // Mvt 6 (Depths Climax & Graceful Cadence back to Bar 0)
  [69, null, null, 65, 62, null, 65, null, 69, null, 72, null, 70, null, 69, null],
  [67, null, null, 65, 62, null, 58, null, 62, null, 65, null, 67, null, null, null],
  [69, null, null, 72, 74, null, 72, null, 69, null, 65, null, 69, null, null, null],
  [67, null, null, 64, 60, null, 64, null, 67, null, 64, null, null, null, null, null],
  [70, null, null, 67, 62, null, 67, null, 70, null, 69, null, 67, null, 65, null],
  [65, null, null, 62, 57, null, 62, null, 65, null, 64, null, 62, null, null, null],
  [63, null, null, 62, 58, null, 62, null, 63, null, 62, null, 58, null, null, null],
  [61, null, null, null, 64, null, null, null, 57, null, null, null, null, null, null, null],
];

// Rich 3-note warm pad & gentle harp chords across all 48 bars
const ARP_CHORDS_BY_BAR: readonly (readonly [number, number, number])[] = [
  // Mvt 1
  [50, 53, 57], [48, 53, 57], [46, 50, 57], [45, 50, 55],
  [50, 53, 57], [53, 57, 60], [48, 52, 55], [45, 49, 52],
  // Mvt 2
  [50, 53, 57], [48, 52, 55], [46, 50, 53], [45, 48, 52],
  [55, 58, 62], [53, 57, 60], [51, 55, 58], [45, 49, 55],
  // Mvt 3 (F Major warmth)
  [53, 57, 60], [52, 55, 60], [50, 53, 57], [46, 50, 53],
  [55, 58, 62], [48, 52, 55], [46, 50, 53], [48, 52, 58],
  // Mvt 4 (Abyssal breather)
  [46, 50, 57], [48, 52, 55], [50, 53, 57], [45, 48, 52],
  [55, 58, 62], [45, 52, 57], [46, 50, 53], [45, 49, 52],
  // Mvt 5 (Swarm momentum)
  [45, 48, 52], [53, 57, 60], [48, 52, 55], [55, 59, 62],
  [50, 53, 57], [46, 50, 53], [55, 58, 62], [45, 49, 52],
  // Mvt 6 (Depths climax)
  [50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55],
  [55, 58, 62], [50, 53, 57], [51, 55, 58], [45, 49, 52],
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Clean, Warm Tactile Combat SFX + 48-Bar (~101s) Evolving Atmospheric Cavern Score (v0.8.1):
 * - 6 genuinely distinct 8-bar movements w/ harmonic modulation (Dm -> F Major -> Abyss -> Am -> Dm).
 * - Adaptive seamless shop transition: softens gain/filter and rests combat drums while keeping
 *   the exact musical progression flowing uninterrupted!
 * - Soft, round, pleasant hit SFX (zero dry woody knocking) with strict >= 60ms throttling and max 5 concurrent voices.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private sfxSilenced = false;
  private musicVolume = 0.75;
  private sfxVolume = 0.85;
  private bgmMode: 'combat' | 'boss' | 'shop' | 'menu' = 'menu';
  private bgmTimerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;

  private readonly lastPlayedAt = new Map<SoundCategory, number>();
  private readonly activeSfxEndTimes: number[] = [];
  private xpStep = 0;
  private lastXpTime = 0;

  public get isMuted(): boolean {
    return this.muted;
  }

  public setSfxSilenced(silenced: boolean): void {
    this.sfxSilenced = silenced;
  }

  public setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    this.applyBgmTargetGain(0.08);
  }

  public setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.04);
    }
  }

  private getEffectiveBgmGain(): number {
    const base =
      this.bgmMode === 'boss'
        ? BGM_BOSS_GAIN
        : this.bgmMode === 'combat'
          ? BGM_COMBAT_GAIN
          : this.bgmMode === 'shop'
            ? BGM_SHOP_GAIN
            : BGM_MENU_GAIN;
    return base * this.musicVolume;
  }

  private getEffectiveBgmFilterFreq(): number {
    return this.bgmMode === 'boss'
      ? 1950
      : this.bgmMode === 'combat'
        ? 1650
        : this.bgmMode === 'shop'
          ? 940
          : 720;
  }

  private applyBgmTargetGain(timeConstant = 0.22): void {
    if (!this.ctx || !this.bgmBus || !this.bgmFilter) return;
    const now = this.ctx.currentTime;
    this.bgmBus.gain.setTargetAtTime(this.getEffectiveBgmGain(), now, timeConstant);
    this.bgmFilter.frequency.setTargetAtTime(this.getEffectiveBgmFilterFreq(), now, timeConstant + 0.04);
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
      this.sfxBus.gain.value = this.sfxVolume;

      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = this.getEffectiveBgmFilterFreq();
      this.bgmFilter.Q.value = 0.55;

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = this.getEffectiveBgmGain();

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
    const length = Math.floor(ctx.sampleRate * 0.7);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      prev = prev * 0.18 + white * 0.82;
      data[i] = prev;
    }
    return buffer;
  }

  /**
   * Smoothly transitions BGM intensity between menu, shop, combat, and boss without ever
   * cutting or restarting the evolving cavern track!
   */
  public setBgmMode(mode: 'combat' | 'boss' | 'shop' | 'menu'): void {
    this.bgmMode = mode;
    this.applyBgmTargetGain(0.22);
  }

  public setBgmDucked(ducked: boolean): void {
    this.setBgmMode(ducked ? 'shop' : 'combat');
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

  private canPlay(category: SoundCategory, estDuration = 0.09): boolean {
    if (this.muted || this.sfxVolume <= 0.005 || !this.ctx || !this.sfxBus || this.ctx.state !== 'running') {
      return false;
    }
    if (this.sfxSilenced && category !== 'ui') {
      return false;
    }
    const now = this.ctx.currentTime;
    const last = this.lastPlayedAt.get(category) ?? -10;
    if (now - last < Math.max(0.06, THROTTLE_SECONDS[category])) {
      return false;
    }

    // Prune finished SFX voices and enforce strict max 5 concurrent SFX cap!
    for (let i = this.activeSfxEndTimes.length - 1; i >= 0; i--) {
      if (this.activeSfxEndTimes[i] <= now) {
        this.activeSfxEndTimes.splice(i, 1);
      }
    }
    const isPriority =
      category === 'ui' ||
      category === 'hurt' ||
      category === 'powerup' ||
      category === 'shield' ||
      category === 'revive' ||
      category === 'boss';
    if (!isPriority && this.activeSfxEndTimes.length >= MAX_CONCURRENT_SFX) {
      return false;
    }

    this.lastPlayedAt.set(category, now);
    this.activeSfxEndTimes.push(now + estDuration);
    if (this.activeSfxEndTimes.length > MAX_CONCURRENT_SFX + 2) {
      this.activeSfxEndTimes.shift();
    }
    return true;
  }

  // ==================== CRISP VELVET COMBAT SFX ====================

  public playMeleeSwing(style: MeleeStyle): void {
    if (!this.canPlay('melee') || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dur = style === 'slash' ? 0.038 : style === 'thrust' ? 0.046 : 0.06;
    const jitter = 0.94 + Math.random() * 0.12;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((style === 'sweep' ? 1850 : 2550) * jitter, now);
    bp.frequency.exponentialRampToValueAtTime((style === 'sweep' ? 900 : 1400) * jitter, now + dur);
    bp.Q.value = 0.85;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(style === 'sweep' ? 0.21 : 0.16, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now, Math.random() * 0.2, dur + 0.01);

    if (style !== 'thrust') {
      const edge = this.ctx.createOscillator();
      edge.type = 'triangle';
      edge.frequency.setValueAtTime((style === 'slash' ? 1320 : 960) * jitter, now);
      edge.frequency.exponentialRampToValueAtTime(480 * jitter, now + dur * 0.72);
      const eg = this.ctx.createGain();
      eg.gain.setValueAtTime(0.0001, now);
      eg.gain.linearRampToValueAtTime(0.045, now + 0.003);
      eg.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.78);
      edge.connect(eg);
      eg.connect(this.sfxBus);
      edge.start(now);
      edge.stop(now + dur * 0.82);
    }
  }

  public playHit(heavy = false): void {
    if (!this.canPlay('hit') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    // Velvet-smooth cushioned impact (zero dry wooden click!)
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = heavy ? 520 : 680;
    lp.Q.value = 0.6;
    lp.connect(this.sfxBus);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((heavy ? 114 : 148) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime((heavy ? 48 : 68) * jitter, now + 0.05);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(heavy ? 0.19 : 0.13, now + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    osc.connect(g);
    g.connect(lp);
    osc.start(now);
    osc.stop(now + 0.066);

    // Subtle cushioned air-brush transient
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (heavy ? 880 : 1120) * jitter;
      bp.Q.value = 0.55;

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(heavy ? 0.07 : 0.045, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.25, 0.032);
    }
  }

  public playRangedShot(style: ProjectileStyle): void {
    if (!this.canPlay('ranged') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;

    if (style === 'ember') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(155 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(52 * jitter, now + 0.05);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.21, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.056);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.06);

      if (this.noiseBuffer) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1150 * jitter;
        bp.Q.value = 0.7;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.14, now + 0.004);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxBus);
        n.start(now, Math.random() * 0.2, 0.055);
      }
      return;
    }

    if (style === 'venom') {
      if (this.noiseBuffer) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2600 * jitter, now);
        bp.frequency.exponentialRampToValueAtTime(1500 * jitter, now + 0.042);
        bp.Q.value = 1.1;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.14, now + 0.003);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxBus);
        n.start(now, Math.random() * 0.25, 0.05);
      }
      return;
    }

    // spine_shooter: light, airy bow-dart pluck (soft on ears during continuous firing)
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(230 * jitter, now + 0.03);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.1, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.042);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2600;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.048, now + 0.002);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.25, 0.022);
    }
  }

  public playEnemyDeath(archetype: EnemyArchetypeId): void {
    if (!this.canPlay('death') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const isBig = archetype === 'charger';
    const jitter = 0.93 + Math.random() * 0.14;

    if (this.noiseBuffer) {
      const taps = isBig ? [0, 0.02] : [0, 0.015];
      for (let i = 0; i < taps.length; i++) {
        const t = now + taps[i];
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = (i === 0 ? (isBig ? 1350 : 1850) : 2550) * jitter;
        bp.Q.value = 1.05;

        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, t);
        ng.gain.linearRampToValueAtTime(i === 0 ? (isBig ? 0.24 : 0.18) : 0.12, t + 0.0015);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.019);

        n.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxBus);
        n.start(t, Math.random() * 0.25, 0.024);
      }
    }

    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime((isBig ? 115 : 145) * jitter, now);
    body.frequency.exponentialRampToValueAtTime(isBig ? 42 : 58, now + 0.052);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.linearRampToValueAtTime(isBig ? 0.26 : 0.16, now + 0.003);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);
    body.connect(bg);
    bg.connect(this.sfxBus);
    body.start(now);
    body.stop(now + 0.062);
  }

  /**
   * Crisp dry crystal/amber shard clink — ZERO water bloop!
   */
  public playXpPickup(): void {
    if (!this.canPlay('xp') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    if (now - this.lastXpTime < 0.72) {
      this.xpStep = (this.xpStep + 1) % 5;
    } else {
      this.xpStep = 0;
    }
    this.lastXpTime = now;

    // Bright dry crystalline coin/amber metallic clink (upper register, ultra-short attack & dry metallic partial)
    const freqs = [1174.66, 1318.51, 1396.91, 1567.98, 1760.0];
    const f = freqs[this.xpStep];

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(f, now);
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.065, now + 0.0015);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    osc1.connect(g1);
    g1.connect(this.sfxBus);
    osc1.start(now);
    osc1.stop(now + 0.042);

    // Metallic inharmonic crystal partial (2.76x) for authentic gem clink, never a water droplet!
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(f * 2.76, now);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(0.035, now + 0.001);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
    osc2.connect(g2);
    g2.connect(this.sfxBus);
    osc2.start(now);
    osc2.stop(now + 0.026);
  }

  public playDash(): void {
    if (!this.canPlay('dash') || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 460;
    hp.Q.value = 0.5;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    lp.Q.value = 0.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);

    n.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(this.sfxBus);
    n.start(now, Math.random() * 0.2, 0.075);
  }

  public playExplosion(): void {
    if (!this.canPlay('explosion') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.088);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.004);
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
      lp.frequency.value = 760;
      lp.Q.value = 0.5;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.18, now + 0.005);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.2, 0.095);
    }
  }

  public playSpit(): void {
    if (!this.canPlay('spit') || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(950, now + 0.042);
    bp.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.046);
    n.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    n.start(now, Math.random() * 0.25, 0.052);
  }

  public playChargerTelegraph(): void {
    if (!this.canPlay('telegraph') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    this.playTone(220, 0.055, 0.12, 'triangle', now);
    this.playTone(293.66, 0.065, 0.14, 'triangle', now + 0.065);
  }

  // ==================== NEW v0.7 ENEMY & HAZARD SFX ====================

  /** Earthy gritty scrape & muffled rumble when Tunnel Burrower dives underground */
  public playBurrowDig(): void {
    if (!this.canPlay('burrow') || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(190, now + 0.14);
    bp.Q.value = 0.85;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    n.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    n.start(now, Math.random() * 0.2, 0.17);
  }

  /** Sudden dirt eruption & stone scatter when Tunnel Burrower pops out! */
  public playBurrowEmerge(): void {
    if (!this.canPlay('burrow') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    const thud = this.ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.linearRampToValueAtTime(0.28, now + 0.005);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    thud.connect(tg);
    tg.connect(this.sfxBus);
    thud.start(now);
    thud.stop(now + 0.13);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980, now);
      bp.frequency.exponentialRampToValueAtTime(380, now + 0.12);
      bp.Q.value = 0.7;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.24, now + 0.006);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.2, 0.14);
    }
  }

  /** Snappy fiery whoosh-pop for Ember Flyer flame bolts */
  public playEmberSpit(): void {
    if (!this.canPlay('spit') || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(620, now + 0.075);
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.082);
    n.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    n.start(now, Math.random() * 0.25, 0.09);
  }

  /** Short organic high-speed insect-drone rotor buzz */
  public playDroneBuzz(): void {
    if (!this.canPlay('drone_buzz') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(220, now + 0.11);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 540;
    bp.Q.value = 2.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Fast escalating urgent beep during Kamikaze Drone's 0.55s blast prime! */
  public playDroneBeep(progress: number): void {
    if (!this.canPlay('drone_beep') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const freq = 660 + progress * 640;

    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.058);
  }

  /** Punchy heavy Kamikaze Drone detonation boom + fiery crackle! */
  public playDroneExplode(): void {
    if (!this.canPlay('explosion') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.22);

    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.38, now + 0.005);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    sub.connect(sg);
    sg.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.26);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1250, now);
      lp.frequency.exponentialRampToValueAtTime(280, now + 0.2);

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.3, now + 0.006);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.15, 0.24);
    }
  }

  /** Brief descending air whistle warning for falling sky rocks/fireballs */
  public playMeteorWarn(): void {
    if (!this.canPlay('meteor') || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.18);
    bp.Q.value = 2.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    n.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    n.start(now, Math.random() * 0.2, 0.21);
  }

  /** Heavy cave-rock smash / fiery magma crash on meteor landing */
  public playMeteorImpact(isFire: boolean): void {
    if (!this.canPlay('meteor') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isFire ? 132 : 98, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.18);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = isFire ? 'lowpass' : 'bandpass';
      bp.frequency.value = isFire ? 980 : 620;
      bp.Q.value = 0.7;

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.24, now + 0.005);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.2, 0.18);
    }
  }

  /** Rising taut harmonic charge hum for the 0.9s Tracking Laser Beam lock-on */
  public playLaserCharge(): void {
    if (!this.canPlay('laser') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.42);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, now);
    bp.frequency.exponentialRampToValueAtTime(1850, now + 0.42);
    bp.Q.value = 2.0;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.47);
  }

  /** Sizzling electric/plasma crackle buzz while Tracking Laser chases the player! */
  public playLaserBeamTick(): void {
    if (!this.canPlay('laser') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140 + Math.random() * 30, now);
    osc.frequency.linearRampToValueAtTime(190, now + 0.13);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1150;
    bp.Q.value = 1.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.15);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2200;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.075, now + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.25, 0.13);
    }
  }

  /** Deep cavernous stone-grinding seismic rumble when the arena shrinks! */
  public playArenaShrink(): void {
    if (!this.canPlay('burrow') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    const rumble = this.ctx.createOscillator();
    rumble.type = 'triangle';
    rumble.frequency.setValueAtTime(64, now);
    rumble.frequency.exponentialRampToValueAtTime(34, now + 0.55);

    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.0001, now);
    rg.gain.linearRampToValueAtTime(0.24, now + 0.08);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
    rumble.connect(rg);
    rg.connect(this.sfxBus);
    rumble.start(now);
    rumble.stop(now + 0.6);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.18, now + 0.08);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, 0, 0.58);
    }
  }

  public playPlayerHurt(): void {
    if (!this.canPlay('hurt') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.082);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.088);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.092);
  }

  public playLevelUp(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(587.33, 0.09, 0.14, 'triangle', now);
    this.playTone(739.99, 0.09, 0.14, 'triangle', now + 0.06);
    this.playTone(880.0, 0.11, 0.16, 'triangle', now + 0.12);
    this.playTone(1174.66, 0.18, 0.15, 'triangle', now + 0.18);
  }

  public playShopBuy(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(523.25, 0.055, 0.14, 'triangle', now);
    this.playTone(783.99, 0.085, 0.16, 'triangle', now + 0.048);
  }

  public playWaveStart(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(293.66, 0.09, 0.16, 'triangle', now);
    this.playTone(440.0, 0.14, 0.18, 'triangle', now + 0.075);
  }

  public playWaveClear(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(440.0, 0.085, 0.15, 'triangle', now);
    this.playTone(523.25, 0.085, 0.15, 'triangle', now + 0.065);
    this.playTone(659.25, 0.16, 0.17, 'triangle', now + 0.13);
  }

  public playGameOver(): void {
    if (!this.canPlay('ui', 0.35) || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(329.63, 0.12, 0.17, 'triangle', now);
    this.playTone(293.66, 0.12, 0.17, 'triangle', now + 0.11);
    this.playTone(220.0, 0.24, 0.19, 'triangle', now + 0.22);
  }

  public playPowerUp(): void {
    if (!this.canPlay('powerup', 0.24) || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(523.25, 0.08, 0.15, 'triangle', now);
    this.playTone(659.25, 0.08, 0.16, 'triangle', now + 0.055);
    this.playTone(987.77, 0.14, 0.17, 'triangle', now + 0.11);
  }

  public playShieldBlock(): void {
    if (!this.canPlay('shield', 0.14) || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playMegaBomb(): void {
    if (!this.canPlay('powerup', 0.32) || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.3);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    sub.connect(g);
    g.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.34);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1500, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + 0.28);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.32, now + 0.006);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, 0, 0.32);
    }
  }

  public playRevive(): void {
    if (!this.canPlay('revive', 0.28) || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(440.0, 0.09, 0.16, 'triangle', now);
    this.playTone(587.33, 0.09, 0.17, 'triangle', now + 0.065);
    this.playTone(880.0, 0.16, 0.19, 'triangle', now + 0.13);
  }

  // ==================== v0.9 MENU, SETTINGS, META & BOSS SFX ====================

  public playUiClick(): void {
    if (!this.canPlay('ui', 0.05) || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(420, 0.036, 0.095, 'sine', now);
    this.playTone(620, 0.03, 0.055, 'triangle', now + 0.012);
  }

  public playLangSwitch(): void {
    if (!this.canPlay('ui', 0.12) || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(523.25, 0.055, 0.1, 'sine', now);
    this.playTone(659.25, 0.075, 0.11, 'triangle', now + 0.045);
  }

  public playMetaUpgrade(): void {
    if (!this.canPlay('ui', 0.24) || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(440.0, 0.08, 0.14, 'triangle', now);
    this.playTone(554.37, 0.08, 0.15, 'triangle', now + 0.055);
    this.playTone(659.25, 0.1, 0.16, 'triangle', now + 0.11);
    this.playTone(880.0, 0.17, 0.15, 'sine', now + 0.165);
  }

  /** Deep subterranean stomp + regal resonant beetle roar for Brood Queen entrance! */
  public playBossIntro(): void {
    if (!this.canPlay('boss', 0.72) || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    // Two heavy approaching foot-stomps
    for (let s = 0; s < 2; s++) {
      const t = now + s * 0.22;
      const stomp = this.ctx.createOscillator();
      stomp.type = 'sine';
      stomp.frequency.setValueAtTime(92, t);
      stomp.frequency.exponentialRampToValueAtTime(32, t + 0.17);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.0001, t);
      sg.gain.linearRampToValueAtTime(0.32, t + 0.01);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      stomp.connect(sg);
      sg.connect(this.sfxBus);
      stomp.start(t);
      stomp.stop(t + 0.2);
    }

    // Deep resonant low roar chord (warm filtered sawtooth — bold & regal, never piercing!)
    const roarT = now + 0.16;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640, roarT);
    lp.frequency.exponentialRampToValueAtTime(220, roarT + 0.52);
    lp.Q.value = 1.6;
    lp.connect(this.sfxBus);

    for (const f of [110, 146.83]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, roarT);
      osc.frequency.exponentialRampToValueAtTime(f * 0.76, roarT + 0.52);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, roarT);
      g.gain.linearRampToValueAtTime(0.14, roarT + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, roarT + 0.55);
      osc.connect(g);
      g.connect(lp);
      osc.start(roarT);
      osc.stop(roarT + 0.58);
    }
  }

  public playBossCharge(): void {
    if (!this.canPlay('boss', 0.26) || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playBossVolley(): void {
    if (!this.canPlay('boss', 0.2) || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(260, 0.075, 0.14, 'triangle', now);
    this.playTone(340, 0.085, 0.15, 'triangle', now + 0.045);
    this.playTone(420, 0.09, 0.14, 'sine', now + 0.09);
  }

  public playBossSlam(): void {
    if (!this.canPlay('boss', 0.36) || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.3);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.4, now + 0.008);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.33);
    sub.connect(sg);
    sg.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.35);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(920, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + 0.24);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.28, now + 0.008);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, 0, 0.28);
    }
  }

  public playBossChest(): void {
    if (!this.canPlay('ui', 0.36) || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(587.33, 0.09, 0.16, 'triangle', now);
    this.playTone(739.99, 0.09, 0.17, 'triangle', now + 0.07);
    this.playTone(880.0, 0.11, 0.18, 'triangle', now + 0.14);
    this.playTone(1174.66, 0.22, 0.18, 'sine', now + 0.21);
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
    g.gain.linearRampToValueAtTime(volume, startTime + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  // ==================== 48-BAR (~101s) DEEP CAVERN-ACTION BGM SEQUENCER ====================

  private startBgmLoop(): void {
    if (this.bgmTimerId !== null || !this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.06;
    this.bgmTimerId = window.setInterval(() => {
      this.scheduleBgmSteps();
    }, 40);
  }

  private scheduleBgmSteps(): void {
    if (!this.ctx || !this.bgmBus || this.ctx.state !== 'running') return;
    const lookahead = 0.16;

    if (this.nextStepTime < this.ctx.currentTime - 0.3) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      this.triggerBgmStep(this.currentStep, this.nextStepTime);
      this.currentStep = (this.currentStep + 1) % TOTAL_STEPS;
      this.nextStepTime += STEP_SECONDS;
    }
  }

  private triggerBgmStep(step: number, time: number): void {
    if (!this.ctx || !this.bgmBus) return;
    const bar = Math.floor(step / 16); // 0..47
    const stepInBar = step % 16;
    const mvt = Math.floor(bar / 8); // 0=Descent, 1=Stride, 2=Amber(F Maj), 3=Abyss(Breather), 4=Rising, 5=Climax
    const isCalmMvt = mvt === 0 || mvt === 3;
    const isLiftMvt = mvt === 2;
    const isClimax = mvt === 5 || this.bgmMode === 'boss';
    const isDriving = mvt === 1 || mvt === 4 || mvt === 5 || this.bgmMode === 'boss';
    const isCalmMode = this.bgmMode === 'shop' || this.bgmMode === 'menu'; // Soften percussion seamlessly in Shop & Menu!

    // 1. Deep Warm Cavern Heartbeat Kick
    const kickHit = isCalmMvt
      ? stepInBar === 0 || (mvt === 0 && stepInBar === 10)
      : isLiftMvt
        ? stepInBar === 0 || stepInBar === 8
        : isClimax
          ? stepInBar === 0 || stepInBar === 6 || stepInBar === 10
          : stepInBar === 0 || stepInBar === 10;

    if (kickHit) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(84, time);
      osc.frequency.exponentialRampToValueAtTime(34, time + 0.14);

      const g = this.ctx.createGain();
      const basePeak = stepInBar === 0 ? 0.3 : 0.2;
      const peak = isCalmMode ? basePeak * 0.45 : basePeak;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peak, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + 0.17);
    }

    // 2. Soft Wooden-Stone Rim / Floor-Tom Groove (rests gently during Shop/Menu & Abyssal Breather)
    const backbeatHit =
      !isCalmMode &&
      ((isDriving && (stepInBar === 4 || stepInBar === 12)) ||
        (isLiftMvt && stepInBar === 12) ||
        (bar === 31 && (stepInBar === 8 || stepInBar === 12 || stepInBar === 14)) ||
        ((bar === 15 || bar === 39 || bar === 47) && (stepInBar === 14 || stepInBar === 15)));

    if (backbeatHit) {
      const isTom = stepInBar >= 13 || isLiftMvt || bar === 31;
      const pitch = isTom ? (stepInBar === 15 ? 108 : 128) : 154;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, time);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.58, time + 0.08);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(isClimax ? 0.125 : 0.1, time + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + 0.1);

      if (this.noiseBuffer) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = isTom ? 560 : 1180;
        bp.Q.value = 0.7;

        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, time);
        ng.gain.linearRampToValueAtTime(isTom ? 0.045 : 0.065, time + 0.005);
        ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);

        n.connect(bp);
        bp.connect(ng);
        ng.connect(this.bgmBus);
        n.start(time, (step * 0.07) % 0.3, 0.068);
      }
    }

    // 3. Gentle Airy Brushed Shaker (combat driving movements only)
    const shakerHit =
      !isCalmMode &&
      !isCalmMvt &&
      (isClimax ? stepInBar % 4 === 2 || stepInBar === 14 : stepInBar === 6 || stepInBar === 14);

    if (shakerHit && this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2400;
      bp.Q.value = 0.75;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.024, time + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.036);

      n.connect(bp);
      bp.connect(g);
      g.connect(this.bgmBus);
      n.start(time, (step * 0.11) % 0.35, 0.042);
    }

    // 4. Lush Warm 3-Voice Cavern Pad Chords (continuous harmonic bed across all 48 bars!)
    if (stepInBar === 0) {
      const chord = ARP_CHORDS_BY_BAR[bar];
      const padDur = STEP_SECONDS * 16.5;
      const padLp = this.ctx.createBiquadFilter();
      padLp.type = 'lowpass';
      padLp.frequency.value = mvt === 3 ? 640 : isLiftMvt ? 620 : 500;
      padLp.Q.value = 0.5;
      padLp.connect(this.bgmBus);

      for (let p = 0; p < 3; p++) {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(chord[p]), time);

        const g = this.ctx.createGain();
        const peak = mvt === 3 ? 0.058 : 0.044;
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(peak, time + 0.38);
        g.gain.exponentialRampToValueAtTime(0.0001, time + padDur);

        osc.connect(g);
        g.connect(padLp);
        osc.start(time);
        osc.stop(time + padDur + 0.06);
      }
    }

    // 5. Gentle Cavern Harp Shimmer (sparse quarter/offbeat plucks in Mvt 2, 4, 5 — never buzzy!)
    if ((mvt === 2 || mvt === 4 || mvt === 5) && (stepInBar === 2 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14)) {
      const chord = ARP_CHORDS_BY_BAR[bar];
      const idx = Math.floor(stepInBar / 4) % 3;
      const harpNote = chord[idx] + (mvt === 2 ? 12 : 0);
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(harpNote), time);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.038, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, time + STEP_SECONDS * 3.4);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + STEP_SECONDS * 3.6);
    }

    // 6. Deep Round Subterranean Bassline (Warm Sine + Mellow Filtered Triangle — ZERO harsh buzz!)
    const bassNote = BASS_BARS[bar][stepInBar];
    if (bassNote !== null) {
      const freq = midiToFreq(bassNote);
      const dur = isCalmMvt ? STEP_SECONDS * 6.5 : STEP_SECONDS * 3.4;

      const bassLp = this.ctx.createBiquadFilter();
      bassLp.type = 'lowpass';
      bassLp.frequency.setValueAtTime(isClimax ? 360 : 280, time);
      bassLp.frequency.exponentialRampToValueAtTime(140, time + dur);
      bassLp.Q.value = 0.7;
      bassLp.connect(this.bgmBus);

      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq, time);

      const warm = this.ctx.createOscillator();
      warm.type = 'triangle';
      warm.frequency.setValueAtTime(freq, time);

      const warmGain = this.ctx.createGain();
      warmGain.gain.value = 0.42;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.24, time + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      sub.connect(g);
      warm.connect(warmGain);
      warmGain.connect(g);
      g.connect(bassLp);

      sub.start(time);
      warm.start(time);
      sub.stop(time + dur + 0.04);
      warm.stop(time + dur + 0.04);
    }

    // 7. Expressive Warm Cavern Cello / Bell-Kalimba Lead Melody with Soft Cave Echo
    const leadNote = LEAD_BARS[bar][stepInBar];
    if (leadNote !== null) {
      const freq = midiToFreq(leadNote);
      const dur = isCalmMvt ? 0.92 : isLiftMvt ? 0.62 : 0.52;
      const peak = isCalmMvt ? 0.088 : isClimax ? 0.105 : 0.095;

      const triggerLead = (startAt: number, vol: number, voiceDur: number) => {
        if (!this.ctx || !this.bgmBus) return;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(isCalmMvt ? 920 : 1180, startAt);
        lp.frequency.exponentialRampToValueAtTime(480, startAt + voiceDur);
        lp.Q.value = 0.6;
        lp.connect(this.bgmBus);

        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startAt);

        const body = this.ctx.createOscillator();
        body.type = 'sine';
        body.frequency.setValueAtTime(freq * 0.5, startAt);

        const bg = this.ctx.createGain();
        bg.gain.value = 0.45;

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, startAt);
        g.gain.linearRampToValueAtTime(vol, startAt + 0.032);
        g.gain.exponentialRampToValueAtTime(0.0001, startAt + voiceDur);

        osc.connect(g);
        body.connect(bg);
        bg.connect(g);
        g.connect(lp);

        osc.start(startAt);
        body.start(startAt);
        osc.stop(startAt + voiceDur + 0.05);
        body.stop(startAt + voiceDur + 0.05);
      };

      triggerLead(time, peak, dur);
      // Soft atmospheric cave echo 3 steps later
      triggerLead(time + STEP_SECONDS * 3, peak * 0.25, dur * 0.82);
    }
  }
}
