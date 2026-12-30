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
  hit: 0.06,
  death: 0.075,
  xp: 0.145, // Strong throttling for crisp soft crystalline amber chimes
  dash: 0.15,
  spit: 0.18,
  telegraph: 0.4,
  explosion: 0.12,
  hurt: 0.22,
  ui: 0.06,
};

const MASTER_VOLUME = 0.72;
const BGM_COMBAT_GAIN = 0.23;
const BGM_MENU_GAIN = 0.11;
const BPM = 120;
const STEP_SECONDS = 60 / BPM / 4; // 0.125s per 16th-note step
const TOTAL_STEPS = 256; // 16 bars = EXACT 32.0-second seamless cavern-arcade loop!

// ============================================================================
// 16-BAR (256-STEP, 32-SECOND) SEAMLESS "FUNGAL DEPTHS" CAVERN-ARCADE SCORE
// Structure: A (Bars 1-4) -> A' (Bars 5-8) -> B Bridge (Bars 9-12) -> C Climax (Bars 13-16)
// Key: D Dorian / D Minor
// MIDI reference:
//   Low Bass: A1=33, Bb1=34, C2=36, D2=38, E2=40, F2=41, G2=43, A2=45, Bb2=46, C3=48, D3=50
//   Mid/Lead: A3=57, Bb3=58, C4=60, D4=62, E4=64, F4=65, G4=67, A4=69, Bb4=70, C5=72, D5=74, E5=76, F5=77
// ============================================================================

const BASS_PATTERN: readonly (number | null)[] = [
  // ---- SECTION A (Bars 1-4: Hypnotic Cavern Groove: Dm -> C -> Bb -> A7) ----
  // Bar 1 (Dm)
  38, null, null, 38, null, null, 41, null, 43, null, null, 41, 38, null, 45, null,
  // Bar 2 (C)
  36, null, null, 36, null, null, 40, null, 43, null, 40, null, 36, null, 38, null,
  // Bar 3 (Bb)
  34, null, null, 34, null, null, 38, null, 41, null, null, 38, 34, null, 36, null,
  // Bar 4 (A -> turnaround to Dm)
  33, null, null, 33, null, 36, null, 38, 40, null, null, 43, 45, null, 40, null,

  // ---- SECTION A' (Bars 5-8: Bouncy Variation: Dm -> F -> Gm -> C/A) ----
  // Bar 5 (Dm)
  38, null, 38, null, null, null, 45, null, 43, null, 41, null, 38, null, 41, null,
  // Bar 6 (F)
  41, null, null, 41, null, null, 45, null, 48, null, 45, null, 41, null, 43, null,
  // Bar 7 (Gm)
  43, null, null, 43, null, 46, null, 43, 41, null, null, 38, 36, null, 38, null,
  // Bar 8 (C -> A)
  36, null, 36, null, 40, null, 43, null, 45, null, null, 43, 40, null, 36, null,

  // ---- SECTION B (Bars 9-12: Deep Fungal Descent: Bb -> C -> Dm -> Gm -> A) ----
  // Bar 9 (Bb)
  34, null, null, 46, null, null, 34, null, 41, null, null, 38, 34, null, 36, null,
  // Bar 10 (C)
  36, null, null, 48, null, null, 36, null, 43, null, null, 40, 36, null, 38, null,
  // Bar 11 (Dm -> F)
  38, null, null, 50, null, null, 38, null, 41, null, null, 45, 48, null, 45, null,
  // Bar 12 (Gm -> A tension)
  43, null, 43, null, 46, null, 43, null, 45, null, null, 45, null, 40, 43, null,

  // ---- SECTION C (Bars 13-16: Swarm Surge Climax -> Seamless Resolution to Bar 1) ----
  // Bar 13 (Dm driving 8ths)
  38, null, 45, null, 38, null, 41, null, 43, null, 41, null, 38, null, 36, null,
  // Bar 14 (Bb -> C lift)
  34, null, 41, null, 34, null, 38, null, 36, null, 43, null, 36, null, 40, null,
  // Bar 15 (F -> Gm)
  41, null, 48, null, 45, null, 41, null, 43, null, 46, null, 43, null, 41, null,
  // Bar 16 (A7 turnaround fill -> resolves cleanly into D2 on Step 0!)
  45, null, null, 45, 43, null, 40, null, 38, null, 40, null, 43, null, 45, null,
];

const MELODY_PATTERN: readonly (number | null)[] = [
  // ---- SECTION A (Bars 1-4: Playful Deep Cavern Motif) ----
  // Bar 1
  62, null, 65, null, 69, null, null, 67, 65, null, 62, null, null, null, 60, null,
  // Bar 2
  64, null, null, 67, null, null, 64, null, 62, null, 60, null, null, null, null, null,
  // Bar 3
  62, null, 65, null, 70, null, null, 69, 65, null, 62, null, null, null, 65, null,
  // Bar 4
  64, null, null, 62, 60, null, 57, null, null, null, 60, null, 62, null, null, null,

  // ---- SECTION A' (Bars 5-8: Answering Higher Phrase) ----
  // Bar 5
  69, null, 67, null, 65, null, 62, null, 65, null, null, 67, 69, null, 72, null,
  // Bar 6
  74, null, null, 72, null, null, 69, null, 65, null, 67, null, 69, null, null, null,
  // Bar 7
  70, null, 69, null, 67, null, 65, null, 67, null, null, 65, 62, null, 60, null,
  // Bar 8
  64, null, null, 67, 69, null, 64, null, 62, null, null, null, null, null, null, null,

  // ---- SECTION B (Bars 9-12: Atmospheric Deep Cavern Bridge) ----
  // Bar 9 (Long breathing phrase)
  65, null, null, null, 62, null, 65, null, 70, null, null, 69, null, null, 65, null,
  // Bar 10
  67, null, null, null, 64, null, 67, null, 72, null, null, 70, 67, null, 64, null,
  // Bar 11
  69, null, null, 65, 62, null, 65, null, 69, null, 72, null, 74, null, null, null,
  // Bar 12
  70, null, null, 69, 67, null, 65, null, 64, null, null, 67, 69, null, null, null,

  // ---- SECTION C (Bars 13-16: Energetic Arcade Climax -> Turnaround) ----
  // Bar 13
  74, null, 72, null, 69, null, 65, null, 67, null, 69, null, 72, null, 69, null,
  // Bar 14
  70, null, 69, null, 65, null, 62, null, 64, null, 67, null, 72, null, 67, null,
  // Bar 15
  77, null, 74, null, 72, null, 69, null, 70, null, 67, null, 65, null, 62, null,
  // Bar 16
  64, null, 67, null, 69, null, 67, null, 65, null, 64, null, 60, null, null, null,
];

// Subtle crystalline spore counter-arpeggio active in Sections A' & C (bars 5-8 & 13-16)
const ARP_PATTERN: readonly (number | null)[] = [
  // Bars 1-4: silent so Theme A breathes cleanly
  ...new Array<null>(64).fill(null),
  // Bars 5-8: sparkling 8th-note background shimmer
  74, null, 69, null, 77, null, 69, null, 74, null, 72, null, 69, null, 65, null,
  72, null, 69, null, 77, null, 72, null, 74, null, 72, null, 69, null, 67, null,
  70, null, 67, null, 74, null, 70, null, 72, null, 69, null, 65, null, 67, null,
  72, null, 67, null, 64, null, 67, null, 69, null, 72, null, 76, null, null, null,
  // Bars 9-12: silent during warm pad bridge
  ...new Array<null>(64).fill(null),
  // Bars 13-16: energetic fungal crystal sparkle
  74, null, 69, null, 77, null, 74, null, 72, null, 69, null, 74, null, 69, null,
  70, null, 65, null, 74, null, 70, null, 72, null, 67, null, 76, null, 72, null,
  77, null, 72, null, 74, null, 69, null, 70, null, 67, null, 74, null, 70, null,
  76, null, 72, null, 69, null, 72, null, 69, null, 67, null, 64, null, null, null,
];

// Warm atmospheric cavern fifth-chords (root + fifth MIDI) triggered on bar downbeats during Section B (Bars 9-12) & subtle accents in Bar 1, 5, 13
const PAD_CHORDS: Record<number, readonly [number, number]> = {
  0: [50, 57],   // Bar 1: D3 + A3
  64: [50, 57],  // Bar 5: D3 + A3
  128: [46, 53], // Bar 9: Bb2 + F3
  144: [48, 55], // Bar 10: C3 + G3
  160: [50, 57], // Bar 11: D3 + A3
  176: [43, 50], // Bar 12a: G2 + D3
  184: [45, 52], // Bar 12b: A2 + E3
  192: [50, 57], // Bar 13: D3 + A3
  208: [46, 53], // Bar 14a: Bb2 + F3
  216: [48, 55], // Bar 14b: C3 + G3
  224: [53, 60], // Bar 15a: F3 + C4
  232: [55, 62], // Bar 15b: G3 + D4
  240: [57, 64], // Bar 16: A3 + E4
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Crisp Dry Combat SFX + 32-Second Seamless Cavern-Arcade Web Audio Engine (v0.6):
 * - 256-step (16-bar, 32s) evolving D-Dorian cavern groove with 4 distinct sections
 *   (Theme A -> Shimmer A' -> Atmospheric Bridge B -> Climax C) that loops seamlessly.
 * - Eliminates all watery "bloop" sounds: dry blade slices, crisp carapace shell thwacks,
 *   snappy chitin cracks, and soft strongly-throttled crystalline amber chimes.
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

      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = this.bgmDucked ? 960 : 3600;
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
    let prev = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      prev = prev * 0.2 + white * 0.8;
      data[i] = prev;
    }
    return buffer;
  }

  public setBgmDucked(ducked: boolean): void {
    this.bgmDucked = ducked;
    if (!this.ctx || !this.bgmBus || !this.bgmFilter) return;
    const now = this.ctx.currentTime;
    this.bgmBus.gain.setTargetAtTime(ducked ? BGM_MENU_GAIN : BGM_COMBAT_GAIN, now, 0.18);
    this.bgmFilter.frequency.setTargetAtTime(ducked ? 960 : 3600, now, 0.22);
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
    if (this.sfxSilenced && category !== 'ui') {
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

  // ==================== CRISP, DRY, TACTILE COMBAT SFX (ZERO WATER BLOOPS!) ====================

  /**
   * Light crisp dry blade slice (< 52ms): tight air edge + subtle bone-blade whisper.
   */
  public playMeleeSwing(style: MeleeStyle): void {
    if (!this.canPlay('melee') || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dur = style === 'slash' ? 0.036 : style === 'thrust' ? 0.044 : 0.056;
    const jitter = 0.94 + Math.random() * 0.12;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((style === 'sweep' ? 1900 : 2600) * jitter, now);
    bp.frequency.exponentialRampToValueAtTime((style === 'sweep' ? 950 : 1450) * jitter, now + dur);
    bp.Q.value = 0.85;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(style === 'sweep' ? 0.2 : 0.15, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now, Math.random() * 0.2, dur + 0.01);

    // Subtle crisp dry edge zip for Scythe & Claw
    if (style !== 'thrust') {
      const edge = this.ctx.createOscillator();
      edge.type = 'triangle';
      edge.frequency.setValueAtTime((style === 'slash' ? 1320 : 980) * jitter, now);
      edge.frequency.exponentialRampToValueAtTime(480 * jitter, now + dur * 0.7);
      const eg = this.ctx.createGain();
      eg.gain.setValueAtTime(0.0001, now);
      eg.gain.linearRampToValueAtTime(0.045, now + 0.003);
      eg.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.75);
      edge.connect(eg);
      eg.connect(this.sfxBus);
      edge.start(now);
      edge.stop(now + dur * 0.8);
    }
  }

  /**
   * Crisp dry insect carapace/shell thwack (< 44ms): punchy woody knock + dry chitin tap.
   */
  public playHit(heavy = false): void {
    if (!this.canPlay('hit') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;

    // 1. Tight dry percussive shell knock
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const startF = (heavy ? 168 : 225) * jitter;
    const endF = (heavy ? 58 : 82) * jitter;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(endF, now + 0.032);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(heavy ? 0.28 : 0.2, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.042);

    // 2. Crisp 15ms dry carapace click transient
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (heavy ? 1450 : 2100) * jitter;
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

  /**
   * Dry snappy ranged cues (< 58ms) — ZERO watery bloops!
   */
  public playRangedShot(style: ProjectileStyle): void {
    if (!this.canPlay('ranged') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;

    if (style === 'ember') {
      // Dry stone-mortar ignition thump + brief ember crackle
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(155 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(54 * jitter, now + 0.05);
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
      // Crisp dry emerald-crystal fizz launch (NO upward water bloop!)
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(580 * jitter, now + 0.032);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.1, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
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
        hp.Q.value = 0.5;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.08, now + 0.003);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
        n.connect(hp);
        hp.connect(ng);
        ng.connect(this.sfxBus);
        n.start(now, Math.random() * 0.25, 0.048);
      }
      return;
    }

    // spine_shooter: super crisp dry bowstring flick + bone bolt snap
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
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now, Math.random() * 0.25, 0.018);
    }
  }

  /**
   * Dry satisfying insect chitin shell crack on enemy death (< 60ms — ZERO bubble pop!).
   */
  public playEnemyDeath(archetype: EnemyArchetypeId): void {
    if (!this.canPlay('death') || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const isBig = archetype === 'charger';
    const jitter = 0.93 + Math.random() * 0.14;

    // 1. Dry double-snap chitin shell crack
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

    // 2. Short dry percussive body thud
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
   * Soft, delicate, strongly-throttled crystalline amber shard chime (< 60ms — ZERO bloop!).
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

    // Gentle D-minor pentatonic crystal chime (steady pitch, no water pitch bend!)
    const notes = [587.33, 698.46, 783.99, 880.0, 1046.5];
    const baseFreq = notes[this.xpStep];

    // Fundamental pure chime
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(baseFreq, now);
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.105, now + 0.002);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);
    osc1.connect(g1);
    g1.connect(this.sfxBus);
    osc1.start(now);
    osc1.stop(now + 0.062);

    // Subtle glassy crystal overtone (2x octave + sparkle)
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(baseFreq * 2.0, now);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(0.036, now + 0.0015);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.034);
    osc2.connect(g2);
    g2.connect(this.sfxBus);
    osc2.start(now);
    osc2.stop(now + 0.038);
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

  /**
   * Short dry spitter hiss-snap (ZERO water bloop!).
   */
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
    this.playTone(587.33, 0.085, 0.14, 'sine', now);
    this.playTone(739.99, 0.085, 0.14, 'sine', now + 0.06);
    this.playTone(880.0, 0.14, 0.16, 'sine', now + 0.12);
  }

  public playShopBuy(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(523.25, 0.055, 0.14, 'sine', now);
    this.playTone(783.99, 0.085, 0.16, 'sine', now + 0.048);
  }

  public playWaveStart(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(293.66, 0.085, 0.15, 'triangle', now);
    this.playTone(440.0, 0.135, 0.17, 'triangle', now + 0.07);
  }

  public playWaveClear(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(440.0, 0.085, 0.15, 'sine', now);
    this.playTone(523.25, 0.085, 0.15, 'sine', now + 0.065);
    this.playTone(659.25, 0.15, 0.17, 'sine', now + 0.13);
  }

  public playGameOver(): void {
    if (!this.canPlay('ui') || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(329.63, 0.12, 0.17, 'triangle', now);
    this.playTone(293.66, 0.12, 0.17, 'triangle', now + 0.11);
    this.playTone(220.0, 0.24, 0.19, 'triangle', now + 0.22);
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

  // ==================== 32-SECOND SEAMLESS CAVERN-ARCADE BGM SEQUENCER ====================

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
    const bar = Math.floor(step / 16); // 0..15
    const stepInBar = step % 16;
    const inBridge = bar >= 8 && bar <= 11;
    const inClimax = bar >= 12;

    // 1. Deep Cavern Kick (lighter & sparser in Bridge B, driving in Climax C)
    const kickHit = inBridge
      ? stepInBar === 0 || stepInBar === 10
      : stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || (inClimax && stepInBar === 14);

    if (kickHit) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(108, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);

      const g = this.ctx.createGain();
      const peak = stepInBar === 0 ? 0.34 : stepInBar === 8 ? 0.28 : 0.21;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peak, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.098);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + 0.105);
    }

    // 2. Dry Wooden Rim / Cavern Snare on beats 2 & 4 (plus rhythmic turnaround fill on Bar 16)
    const snareHit =
      stepInBar === 4 ||
      stepInBar === 12 ||
      (bar === 15 && (stepInBar === 14 || stepInBar === 15));

    if (snareHit && this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = bar === 15 && stepInBar >= 14 ? 1900 : 1450;
      bp.Q.value = 0.7;

      const g = this.ctx.createGain();
      const vol = inBridge ? 0.09 : stepInBar >= 14 ? 0.12 : 0.14;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);

      n.connect(bp);
      bp.connect(g);
      g.connect(this.bgmBus);
      n.start(time, (step * 0.07) % 0.3, 0.05);
    }

    // 3. Soft Cavern Shaker / Hat Groove (16th-note pulse in A'/C, 8th-note in A/B)
    const hatHit = inClimax || (bar >= 4 && bar <= 7) ? stepInBar % 2 === 0 || stepInBar === 11 : stepInBar % 2 === 0;
    if (hatHit && this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5200;
      hp.Q.value = 0.5;

      const g = this.ctx.createGain();
      const accent = stepInBar % 4 === 2 ? 0.062 : 0.032;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(accent, time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.02);

      n.connect(hp);
      hp.connect(g);
      g.connect(this.bgmBus);
      n.start(time, (step * 0.11) % 0.35, 0.025);
    }

    // 4. Warm Atmospheric Deep-Cavern Pad Chords (Bars 9-12 Bridge & Bar Downbeats)
    const padNotes = PAD_CHORDS[step];
    if (padNotes) {
      const padDur = inBridge ? STEP_SECONDS * 15.5 : STEP_SECONDS * 12;
      for (let p = 0; p < padNotes.length; p++) {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(padNotes[p]), time);

        const g = this.ctx.createGain();
        const peak = inBridge ? 0.068 : 0.042;
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(peak, time + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, time + padDur);

        osc.connect(g);
        g.connect(this.bgmBus);
        osc.start(time);
        osc.stop(time + padDur + 0.05);
      }
    }

    // 5. Deep Warm Cavern Bassline
    const bassNote = BASS_PATTERN[step];
    if (bassNote !== null) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(bassNote), time);

      const dur = inClimax ? STEP_SECONDS * 1.45 : STEP_SECONDS * 1.85;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.24, time + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    // 6. Evolving Cavern-Arcade Lead Melody (Plucked Kalimba in A/A', Warm Flute in Bridge B, Bright Arcade Lead in C)
    const melNote = MELODY_PATTERN[step];
    if (melNote !== null) {
      const freq = midiToFreq(melNote);
      const osc = this.ctx.createOscillator();
      osc.type = inBridge ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, time);

      const dur = inBridge ? 0.34 : inClimax ? 0.16 : 0.19;
      const peak = inBridge ? 0.13 : inClimax ? 0.135 : 0.12;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peak, time + (inBridge ? 0.022 : 0.006));
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    // 7. Delicate Crystalline Spore Counter-Arpeggio (Bars 5-8 & 13-16)
    const arpNote = ARP_PATTERN[step];
    if (arpNote !== null) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(arpNote), time);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.055, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);

      osc.connect(g);
      g.connect(this.bgmBus);
      osc.start(time);
      osc.stop(time + 0.12);
    }
  }
}
