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
  | 'ui';

const THROTTLE_SECONDS: Record<SoundCategory, number> = {
  melee: 0.085,
  ranged: 0.085,
  hit: 0.065,
  death: 0.075,
  xp: 0.13,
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
  ui: 0.06,
};

const MAX_CONCURRENT_SFX = 5;
const MASTER_VOLUME = 0.74;
const BGM_COMBAT_GAIN = 0.22;
const BGM_SHOP_GAIN = 0.135;
const BGM_MENU_GAIN = 0.105;
const BPM = 128;
const STEP_SECONDS = 60 / BPM / 4; // 0.1171875s per 16th-note step
const TOTAL_STEPS = 512; // 32 full bars = 60.0-second deep cavern-action loop!

// ============================================================================
// 32-BAR (512-STEP, 60-SECOND) DEEP SUBTERRANEAN CAVERN-ACTION SCORE (v0.7)
// Key: D Minor / D Phrygian — 4 genuinely distinct 8-bar sections (zero 2-note repetition!):
//   Bars 1-8   (Section A): Driving cavern bass riff + tribal stone-drum groove + dark low brass pulse
//   Bars 9-16  (Section B): Evolving cavern lute/cello counter-theme & melodic hook
//   Bars 17-24 (Section C): Atmospheric deep cavern bridge (evolving chords, suspenseful pulse, buildup)
//   Bars 25-32 (Section D): Intense cave-swarm action climax -> seamless dark cadence to Bar 1
// ============================================================================

const BASS_BARS: readonly (readonly (number | null)[])[] = [
  // ---- SECTION A: Bars 1-8 (Dm -> Eb -> C -> Dm | F -> Gm -> Eb -> A) ----
  [38, null, null, 38, null, null, 41, null, 45, null, null, 41, 38, null, 36, null], // Bar 1: Dm
  [39, null, null, 39, null, null, 43, null, 46, null, null, 43, 39, null, 38, null], // Bar 2: Eb (Phrygian!)
  [36, null, null, 36, null, null, 40, null, 43, null, null, 40, 38, null, 36, null], // Bar 3: C
  [38, null, null, 45, null, null, 43, null, 41, null, 38, null, 36, null, 33, null], // Bar 4: Dm turn
  [41, null, null, 41, null, null, 45, null, 48, null, null, 45, 43, null, 41, null], // Bar 5: F
  [43, null, null, 43, null, null, 46, null, 50, null, null, 46, 45, null, 43, null], // Bar 6: Gm
  [39, null, null, 39, null, null, 43, null, 46, null, null, 43, 41, null, 39, null], // Bar 7: Eb
  [33, null, null, 33, null, null, 37, null, 40, null, 43, null, 40, null, 37, null], // Bar 8: A7 tension

  // ---- SECTION B: Bars 9-16 (Driving Melodic Action: Dm -> Bb -> Gm -> A | Bb -> C -> Dm -> A) ----
  [38, null, 38, null, 45, null, 38, null, 41, null, 38, null, 43, null, 41, null], // Bar 9: Dm
  [34, null, 34, null, 41, null, 34, null, 38, null, 34, null, 41, null, 38, null], // Bar 10: Bb
  [43, null, 43, null, 46, null, 43, null, 50, null, 46, null, 43, null, 41, null], // Bar 11: Gm
  [45, null, 45, null, 40, null, 45, null, 43, null, 40, null, 37, null, 40, null], // Bar 12: A
  [34, null, null, 34, 41, null, 38, null, 34, null, null, 38, 41, null, 38, null], // Bar 13: Bb
  [36, null, null, 36, 43, null, 40, null, 36, null, null, 40, 43, null, 40, null], // Bar 14: C
  [38, null, null, 38, 45, null, 41, null, 43, null, null, 41, 38, null, 36, null], // Bar 15: Dm
  [33, null, 36, null, 40, null, 37, null, 40, null, 43, null, 45, null, 40, null], // Bar 16: A cadence

  // ---- SECTION C: Bars 17-24 (Deep Subterranean Suspense Bridge: Bb -> C -> Dm -> F -> Gm -> Eb -> A -> A) ----
  [34, null, null, null, null, null, null, null, 41, null, null, null, 38, null, null, null], // Bar 17: Bb
  [36, null, null, null, null, null, null, null, 43, null, null, null, 40, null, null, null], // Bar 18: C
  [38, null, null, null, null, null, 41, null, 45, null, null, null, 41, null, null, null], // Bar 19: Dm
  [41, null, null, null, null, null, 45, null, 48, null, null, null, 45, null, 43, null], // Bar 20: F
  [43, null, null, null, 46, null, null, null, 50, null, null, null, 46, null, 43, null], // Bar 21: Gm
  [39, null, null, null, 43, null, null, null, 46, null, null, null, 43, null, 39, null], // Bar 22: Eb
  [33, null, null, 33, null, null, 37, null, 40, null, null, 40, 43, null, 40, null], // Bar 23: A build
  [45, null, 45, null, 43, null, 40, null, 37, null, 40, null, 43, null, 45, null], // Bar 24: A rise!

  // ---- SECTION D: Bars 25-32 (Full Cavern-Swarm Climax!) ----
  [38, null, 38, 41, 38, null, 45, null, 38, null, 38, 43, 41, null, 38, null], // Bar 25: Dm
  [34, null, 34, 38, 34, null, 41, null, 34, null, 34, 41, 38, null, 34, null], // Bar 26: Bb
  [36, null, 36, 40, 36, null, 43, null, 36, null, 36, 43, 40, null, 36, null], // Bar 27: C
  [38, null, 38, 41, 45, null, 43, null, 41, null, 38, null, 36, null, 33, null], // Bar 28: Dm
  [43, null, 43, 46, 43, null, 50, null, 46, null, 43, null, 41, null, 39, null], // Bar 29: Gm -> Eb
  [39, null, 39, 43, 46, null, 43, null, 39, null, 39, 41, 43, null, 39, null], // Bar 30: Eb
  [41, null, 41, 45, 48, null, 45, null, 43, null, 43, 46, 45, null, 43, null], // Bar 31: F -> Gm
  [45, null, 40, 45, 43, null, 40, null, 37, null, 40, 43, 40, null, 36, null], // Bar 32: A turnaround -> D2
];

// Expressive, non-repetitive cavern cello/lute lead phrases (D3..A4)
const LEAD_BARS: readonly (readonly (number | null)[])[] = [
  // Section A (Sparse moody subterranean motif answering the bass)
  [62, null, null, null, null, null, 65, null, 64, null, null, null, 62, null, null, null], // Bar 1
  [63, null, null, null, null, null, 62, null, 58, null, null, null, null, null, null, null], // Bar 2
  [60, null, null, null, null, null, 64, null, 62, null, null, null, 60, null, null, null], // Bar 3
  [57, null, null, null, null, null, null, null, null, null, 60, null, 62, null, null, null], // Bar 4
  [65, null, null, null, 64, null, 62, null, 60, null, null, null, 62, null, null, null], // Bar 5
  [67, null, null, null, 65, null, 62, null, 65, null, null, null, null, null, null, null], // Bar 6
  [63, null, null, null, 62, null, 58, null, 62, null, null, null, 63, null, null, null], // Bar 7
  [64, null, null, null, null, null, 61, null, 57, null, null, null, null, null, null, null], // Bar 8

  // Section B (Rhythmic adventurous dark cavern melody!)
  [62, null, 65, null, 69, null, null, 67, 65, null, 64, null, 62, null, null, null], // Bar 9
  [62, null, 65, null, 67, null, null, 65, 62, null, 58, null, null, null, null, null], // Bar 10
  [67, null, 70, null, 69, null, 67, null, 65, null, 62, null, 65, null, null, null], // Bar 11
  [64, null, null, 61, 64, null, 67, null, 64, null, null, null, null, null, null, null], // Bar 12
  [65, null, 62, null, 65, null, 69, null, 67, null, 65, null, 62, null, null, null], // Bar 13
  [64, null, 60, null, 64, null, 67, null, 65, null, 64, null, 60, null, null, null], // Bar 14
  [62, null, 65, null, 69, null, 70, null, 69, null, 67, null, 65, null, 62, null], // Bar 15
  [64, null, null, null, 61, null, null, null, 57, null, null, null, null, null, null, null], // Bar 16

  // Section C (Spacious haunting cavern echo — lets pads & sub-bass breathe!)
  [null, null, null, null, 62, null, null, null, null, null, null, null, 65, null, null, null], // Bar 17
  [null, null, null, null, 64, null, null, null, null, null, null, null, 60, null, null, null], // Bar 18
  [null, null, null, null, 57, null, null, null, 62, null, null, null, null, null, null, null], // Bar 19
  [null, null, null, null, 65, null, null, null, 64, null, null, null, 62, null, null, null], // Bar 20
  [67, null, null, null, null, null, 65, null, 62, null, null, null, null, null, null, null], // Bar 21
  [63, null, null, null, null, null, 62, null, 58, null, null, null, null, null, null, null], // Bar 22
  [61, null, null, null, 64, null, null, null, 67, null, null, null, 64, null, null, null], // Bar 23
  [69, null, null, null, 67, null, 64, null, 61, null, null, null, 64, null, null, null], // Bar 24

  // Section D (High-Energy Action Climax!)
  [69, null, 65, null, 62, null, 65, null, 69, null, 70, null, 69, null, 65, null], // Bar 25
  [67, null, 65, null, 62, null, 58, null, 62, null, 65, null, 67, null, 65, null], // Bar 26
  [67, null, 64, null, 60, null, 64, null, 67, null, 69, null, 67, null, 64, null], // Bar 27
  [65, null, 64, null, 62, null, 65, null, 69, null, null, 67, 65, null, 62, null], // Bar 28
  [70, null, 67, null, 62, null, 67, null, 70, null, 69, null, 67, null, 65, null], // Bar 29
  [67, null, 63, null, 58, null, 63, null, 67, null, 65, null, 63, null, 62, null], // Bar 30
  [65, null, 69, null, 72, null, 69, null, 70, null, 67, null, 69, null, 65, null], // Bar 31
  [64, null, null, 67, 64, null, 61, null, 57, null, null, null, 60, null, 61, null], // Bar 32
];

// Subtle dark arpeggio harmony (Section B & D texture)
const ARP_CHORDS_BY_BAR: readonly (readonly [number, number, number])[] = [
  [50, 53, 57], [51, 55, 58], [48, 52, 55], [50, 53, 57],
  [53, 57, 60], [55, 58, 62], [51, 55, 58], [45, 49, 52],
  [50, 53, 57], [46, 50, 53], [55, 58, 62], [45, 49, 52],
  [46, 50, 53], [48, 52, 55], [50, 53, 57], [45, 49, 52],
  [46, 50, 53], [48, 52, 55], [50, 53, 57], [53, 57, 60],
  [55, 58, 62], [51, 55, 58], [45, 49, 52], [45, 49, 55],
  [50, 53, 57], [46, 50, 53], [48, 52, 55], [50, 53, 57],
  [55, 58, 62], [51, 55, 58], [53, 57, 60], [45, 49, 52],
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Crisp Tactile Combat/Hazard SFX + Deep 60-Second Subterranean Action Web Audio Engine (v0.7):
 * - 32-bar (60s) evolving 4-section cavern action score (zero 2-note loop fatigue!).
 * - Zero watery bloops: crisp dry crystal shard clinks, woody carapace hits, chitin cracks.
 * - Full bespoke SFX for Burrower digging/eruption, Ember Flyer fireballs, Kamikaze Drone
 *   rotor buzz / escalating warning beeps / blast, Sky Meteors, Tracking Laser Beam & Arena Shrink!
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
  private bgmMode: 'combat' | 'shop' | 'menu' = 'menu';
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

      const initGain =
        this.bgmMode === 'combat'
          ? BGM_COMBAT_GAIN
          : this.bgmMode === 'shop'
            ? BGM_SHOP_GAIN
            : BGM_MENU_GAIN;
      const initFreq =
        this.bgmMode === 'combat' ? 1650 : this.bgmMode === 'shop' ? 920 : 680;

      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = initFreq;
      this.bgmFilter.Q.value = 0.55;

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = initGain;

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
   * Smoothly transitions BGM intensity between combat, shop, and menu without ever
   * cutting or restarting the 60-second cavern track!
   */
  public setBgmMode(mode: 'combat' | 'shop' | 'menu'): void {
    this.bgmMode = mode;
    if (!this.ctx || !this.bgmBus || !this.bgmFilter) return;
    const now = this.ctx.currentTime;
    const targetGain =
      mode === 'combat' ? BGM_COMBAT_GAIN : mode === 'shop' ? BGM_SHOP_GAIN : BGM_MENU_GAIN;
    const targetFreq = mode === 'combat' ? 1650 : mode === 'shop' ? 920 : 680;
    this.bgmBus.gain.setTargetAtTime(targetGain, now, 0.22);
    this.bgmFilter.frequency.setTargetAtTime(targetFreq, now, 0.26);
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
    if (this.muted || !this.ctx || !this.sfxBus || this.ctx.state !== 'running') {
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
      category === 'revive';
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

  // ==================== CRISP DRY COMBAT SFX ====================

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
    const jitter = 0.93 + Math.random() * 0.14;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((heavy ? 164 : 220) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime((heavy ? 56 : 78) * jitter, now + 0.032);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(heavy ? 0.28 : 0.2, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.042);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (heavy ? 1450 : 2150) * jitter;
      bp.Q.value = 0.95;

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(heavy ? 0.22 : 0.16, now + 0.0015);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.017);

      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.25, 0.022);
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
      g.gain.linearRampToValueAtTime(0.24, now + 0.003);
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
        ng.gain.linearRampToValueAtTime(0.16, now + 0.003);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxBus);
        n.start(now, Math.random() * 0.2, 0.055);
      }
      return;
    }

    if (style === 'venom') {
      // Pure dry hissing dart snap — ZERO bloop!
      if (this.noiseBuffer) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2800 * jitter, now);
        bp.frequency.exponentialRampToValueAtTime(1600 * jitter, now + 0.042);
        bp.Q.value = 1.2;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.16, now + 0.002);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxBus);
        n.start(now, Math.random() * 0.25, 0.05);
      }
      return;
    }

    // spine_shooter: crisp dry bone-crossbow snap
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(220 * jitter, now + 0.026);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.036);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2400;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.09, now + 0.0015);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.25, 0.018);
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

  // ==================== 60-SECOND (32-BAR) DEEP CAVERN-ACTION BGM SEQUENCER ====================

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
    const bar = Math.floor(step / 16); // 0..31
    const stepInBar = step % 16;
    const section = Math.floor(bar / 8); // 0=A, 1=B, 2=C(Bridge), 3=D(Climax)
    const isBridge = section === 2;
    const isClimax = section === 3;
    const isBuildBar = bar === 23;

    // 1. Deep Cavern War-Drum Kick
    const kickHit = isBridge
      ? isBuildBar
        ? stepInBar % 4 === 0
        : stepInBar === 0 || stepInBar === 10
      : isClimax
        ? stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 14
        : stepInBar === 0 || stepInBar === 6 || stepInBar === 10;

    if (kickHit) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92, time);
      osc.frequency.exponentialRampToValueAtTime(34, time + 0.125);

      const g = this.ctx.createGain();
      const peak = stepInBar === 0 ? 0.36 : 0.24;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peak, time + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + 0.15);
    }

    // 2. Gritty Stone-Snare / Cavern Floor-Tom Backbeat + Bar-End Fills
    const backbeatHit =
      (!isBridge && (stepInBar === 4 || stepInBar === 12)) ||
      (isBridge && stepInBar === 8) ||
      (isBuildBar && stepInBar >= 8 && stepInBar % 2 === 0) ||
      ((bar === 7 || bar === 15 || bar === 31) && (stepInBar === 13 || stepInBar === 15));

    if (backbeatHit) {
      const isTom = stepInBar >= 13 || isBridge;
      const pitch = isTom ? (stepInBar === 15 ? 112 : 134) : 168;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitch, time);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.56, time + 0.075);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(isClimax ? 0.17 : 0.14, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.082);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + 0.09);

      if (this.noiseBuffer) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = isTom ? 640 : 1450;
        bp.Q.value = 0.85;

        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, time);
        ng.gain.linearRampToValueAtTime(isTom ? 0.07 : 0.1, time + 0.003);
        ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

        n.connect(bp);
        bp.connect(ng);
        ng.connect(this.bgmBus);
        n.start(time, (step * 0.07) % 0.3, 0.062);
      }
    }

    // 3. Soft Brushed Cave-Sand Hi-Shaker
    const shakerHit = isBridge
      ? stepInBar % 4 === 2
      : isClimax
        ? stepInBar % 2 === 0
        : stepInBar % 4 === 2 || stepInBar === 15;

    if (shakerHit && this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2800;
      bp.Q.value = 0.85;

      const g = this.ctx.createGain();
      const vol = stepInBar % 4 === 2 ? 0.036 : 0.02;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);

      n.connect(bp);
      bp.connect(g);
      g.connect(this.bgmBus);
      n.start(time, (step * 0.11) % 0.35, 0.036);
    }

    // 4. Deep Atmospheric Cavern Brass-Pad Chords (on Bar Downbeats)
    if (stepInBar === 0 && (isBridge || bar % 2 === 0)) {
      const chord = ARP_CHORDS_BY_BAR[bar];
      const padDur = isBridge ? STEP_SECONDS * 16.5 : STEP_SECONDS * 28;
      const padLp = this.ctx.createBiquadFilter();
      padLp.type = 'lowpass';
      padLp.frequency.value = isBridge ? 620 : 480;
      padLp.Q.value = 0.65;
      padLp.connect(this.bgmBus);

      for (let p = 0; p < 2; p++) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(chord[p * 2]), time);

        const g = this.ctx.createGain();
        const peak = isBridge ? 0.062 : 0.04;
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(peak, time + 0.32);
        g.gain.exponentialRampToValueAtTime(0.0001, time + padDur);

        osc.connect(g);
        g.connect(padLp);
        osc.start(time);
        osc.stop(time + padDur + 0.05);
      }
    }

    // 5. Rhythmic Dark Cavern Arpeggio Texture (active in Section B & D for rich momentum!)
    if ((section === 1 || section === 3) && stepInBar % 2 === 0) {
      const chord = ARP_CHORDS_BY_BAR[bar];
      const arpNote = chord[(stepInBar / 2) % 3] + (isClimax && stepInBar % 4 === 2 ? 12 : 0);
      const arpFreq = midiToFreq(arpNote);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = isClimax ? 960 : 740;
      lp.connect(this.bgmBus);

      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(arpFreq, time);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(isClimax ? 0.052 : 0.04, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, time + STEP_SECONDS * 1.85);

      osc.connect(g);
      g.connect(lp);
      osc.start(time);
      osc.stop(time + STEP_SECONDS * 2.0);
    }

    // 6. Gritty Warm Subterranean Action Bassline (Sawtooth + Sub Sine through Warm Low-Pass!)
    const bassNote = BASS_BARS[bar][stepInBar];
    if (bassNote !== null) {
      const freq = midiToFreq(bassNote);
      const dur = isBridge ? STEP_SECONDS * 5.8 : isClimax ? STEP_SECONDS * 2.1 : STEP_SECONDS * 2.8;

      const bassLp = this.ctx.createBiquadFilter();
      bassLp.type = 'lowpass';
      bassLp.frequency.setValueAtTime(isClimax ? 440 : 340, time);
      bassLp.frequency.exponentialRampToValueAtTime(160, time + dur);
      bassLp.Q.value = 1.1;
      bassLp.connect(this.bgmBus);

      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq, time);

      const grit = this.ctx.createOscillator();
      grit.type = 'sawtooth';
      grit.frequency.setValueAtTime(freq, time);

      const gritGain = this.ctx.createGain();
      gritGain.gain.value = 0.45;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.24, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      sub.connect(g);
      grit.connect(gritGain);
      gritGain.connect(g);
      g.connect(bassLp);

      sub.start(time);
      grit.start(time);
      sub.stop(time + dur + 0.03);
      grit.stop(time + dur + 0.03);
    }

    // 7. Expressive Dark Cavern Cello / Plucked-Lute Lead Melody with Subtle Cave Delay
    const leadNote = LEAD_BARS[bar][stepInBar];
    if (leadNote !== null) {
      const freq = midiToFreq(leadNote);
      const dur = isBridge ? 0.78 : isClimax ? 0.34 : 0.46;
      const peak = isBridge ? 0.095 : isClimax ? 0.115 : 0.105;

      const triggerLead = (startAt: number, vol: number, voiceDur: number) => {
        if (!this.ctx || !this.bgmBus) return;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(isClimax ? 1450 : 1080, startAt);
        lp.frequency.exponentialRampToValueAtTime(520, startAt + voiceDur);
        lp.Q.value = 0.8;
        lp.connect(this.bgmBus);

        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, startAt);

        const body = this.ctx.createOscillator();
        body.type = 'triangle';
        body.frequency.setValueAtTime(freq * 0.5, startAt);

        const bg = this.ctx.createGain();
        bg.gain.value = 0.42;

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, startAt);
        g.gain.linearRampToValueAtTime(vol, startAt + 0.022);
        g.gain.exponentialRampToValueAtTime(0.0001, startAt + voiceDur);

        osc.connect(g);
        body.connect(bg);
        bg.connect(g);
        g.connect(lp);

        osc.start(startAt);
        body.start(startAt);
        osc.stop(startAt + voiceDur + 0.04);
        body.stop(startAt + voiceDur + 0.04);
      };

      triggerLead(time, peak, dur);
      // Subtle subterranean cave echo 3 steps later
      triggerLead(time + STEP_SECONDS * 3, peak * 0.26, dur * 0.8);
    }
  }
}
