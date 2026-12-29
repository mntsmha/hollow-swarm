import { EnemyArchetypeId } from '../core/types';

type SoundCategory =
  | 'shot'
  | 'hit'
  | 'death'
  | 'xp'
  | 'dash'
  | 'spit'
  | 'burrow'
  | 'telegraph'
  | 'explosion'
  | 'hurt'
  | 'ui';

const THROTTLE_SECONDS: Record<SoundCategory, number> = {
  shot: 0.085,
  hit: 0.072,
  death: 0.075,
  xp: 0.068,
  dash: 0.12,
  spit: 0.11,
  burrow: 0.22,
  telegraph: 0.24,
  explosion: 0.095,
  hurt: 0.14,
  ui: 0.05,
};

const MAX_POLYPHONY = 12;

/**
 * Organic subterranean Web Audio API foley & resonance engine.
 * - Eliminates harsh 8-bit square/sawtooth beeps in favor of warm low-passed body thuds,
 *   chitin shell crackles, sculpted wind shear, and soft crystalline XP chimes.
 * - Enforces strict per-category throttling (68-240ms) and a global polyphony cap
 *   routed through a DynamicsCompressorNode + warmth filter.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterInput: AudioNode | null = null;
  private masterGain: GainNode | null = null;
  private whiteNoise: AudioBuffer | null = null;
  private brownNoise: AudioBuffer | null = null;
  private crackleNoise: AudioBuffer | null = null;
  private muted = false;

  private readonly lastPlayedAt = new Map<SoundCategory, number>();
  private readonly activeVoiceEnds: number[] = [];

  private xpComboStep = 0;
  private lastXpTime = 0;
  // Calm D-minor pentatonic scale for soft crystalline shard chimes
  private readonly xpScaleHz = [587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66];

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

      // Subtle warm subterranean master tone shaping (rolls off harsh digital fizz > 8.2kHz)
      const warmthFilter = this.ctx.createBiquadFilter();
      warmthFilter.type = 'lowpass';
      warmthFilter.frequency.value = 8200;
      warmthFilter.Q.value = 0.5;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 20;
      compressor.ratio.value = 6.5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.46;

      warmthFilter.connect(compressor);
      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.masterInput = warmthFilter;

      this.whiteNoise = this.buildWhiteNoise(this.ctx);
      this.brownNoise = this.buildBrownNoise(this.ctx);
      this.crackleNoise = this.buildChitinCrackleNoise(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.46, this.ctx.currentTime, 0.025);
    }
    return this.muted;
  }

  private acquireVoice(
    category: SoundCategory,
    durationSec: number,
    priority = false
  ): { ctx: AudioContext; out: AudioNode; now: number } | null {
    if (this.muted || !this.ctx || !this.masterInput || this.ctx.state !== 'running') {
      return null;
    }

    const now = this.ctx.currentTime;

    // 1. Strict per-category minimum interval throttling
    const last = this.lastPlayedAt.get(category) ?? -10;
    const minGap = THROTTLE_SECONDS[category];
    if (now - last < minGap) {
      return null;
    }

    // 2. Prune finished voices & enforce global polyphony cap
    for (let i = this.activeVoiceEnds.length - 1; i >= 0; i--) {
      if (this.activeVoiceEnds[i] <= now) {
        this.activeVoiceEnds.splice(i, 1);
      }
    }

    if (!priority && this.activeVoiceEnds.length >= MAX_POLYPHONY) {
      return null;
    }

    this.lastPlayedAt.set(category, now);
    this.activeVoiceEnds.push(now + durationSec);

    return { ctx: this.ctx, out: this.masterInput, now };
  }

  private buildWhiteNoise(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private buildBrownNoise(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.7);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = Math.max(-1, Math.min(1, last * 3.4));
    }
    return buf;
  }

  private buildChitinCrackleNoise(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.35);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      // Sparse organic granular impulses that sound like cracking insect shell when bandpassed
      const spike = Math.random() < 0.14 ? (Math.random() * 2 - 1) : (Math.random() * 2 - 1) * 0.2;
      data[i] = spike;
    }
    return buf;
  }

  /**
   * Taut bone-quill release: soft woody pluck + delicate air flick (zero 8-bit chirp).
   */
  public playShot(): void {
    const v = this.acquireVoice('shot', 0.09);
    if (!v) return;
    const { ctx, out, now } = v;
    const jitter = 0.93 + Math.random() * 0.14;

    // Warm low-passed bowstring/quill body
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(225 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(102 * jitter, now + 0.06);

    lp.type = 'lowpass';
    lp.frequency.value = 640;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.075);

    // Subtle crisp dart air-snap
    if (this.whiteNoise) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.whiteNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850 * jitter;
      bp.Q.value = 2.4;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.085, now + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.04);
    }
  }

  /**
   * Muffled low-pass armor/chitin knock on hit.
   */
  public playHit(heavy = false): void {
    const v = this.acquireVoice('hit', 0.085);
    if (!v) return;
    const { ctx, out, now } = v;
    const pitch = (heavy ? 122 : 172) * (0.9 + Math.random() * 0.2);

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 44 : 62, now + 0.068);

    lp.type = 'lowpass';
    lp.frequency.value = heavy ? 460 : 720;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(heavy ? 0.22 : 0.14, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.08);

    if (this.crackleNoise) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.crackleNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = heavy ? 780 : 1240;
      bp.Q.value = 1.9;

      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(heavy ? 0.14 : 0.08, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

      crack.connect(bp);
      bp.connect(cGain);
      cGain.connect(out);
      crack.start(now);
      crack.stop(now + 0.042);
    }
  }

  /**
   * Layered organic chitin shell crunch + deep subterranean hollow pop on enemy death.
   */
  public playEnemyDeath(archetype: EnemyArchetypeId): void {
    const isBig = archetype === 'charger';
    const v = this.acquireVoice('death', isBig ? 0.26 : 0.16, isBig);
    if (!v) return;
    const { ctx, out, now } = v;
    const jitter = 0.9 + Math.random() * 0.2;

    // Dampened low body thud
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startHz = isBig ? 118 : archetype === 'spitter' ? 190 : 155;
    const endHz = isBig ? 34 : 52;
    const dur = isBig ? 0.23 : 0.13;

    osc.frequency.setValueAtTime(startHz * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + dur);

    lp.type = 'lowpass';
    lp.frequency.value = isBig ? 360 : 560;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isBig ? 0.32 : 0.19, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.01);

    // Chitin carapace fracture crunch
    if (this.crackleNoise) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.crackleNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isBig ? 860 : 1420) * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(isBig ? 380 : 620, now + (isBig ? 0.19 : 0.1));
      bp.Q.value = 1.6;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(isBig ? 0.34 : 0.2, now + 0.008);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (isBig ? 0.2 : 0.11));

      crack.connect(bp);
      bp.connect(nGain);
      nGain.connect(out);
      crack.start(now);
      crack.stop(now + (isBig ? 0.22 : 0.12));
    }
  }

  /**
   * Sculpted sharp air-shear Dash whoosh (plus ember cinder hiss if Ember Wake is active).
   */
  public playDash(withFire = false): void {
    const v = this.acquireVoice('dash', 0.22, true);
    if (!v) return;
    const { ctx, out, now } = v;

    if (this.whiteNoise) {
      const air = ctx.createBufferSource();
      air.buffer = this.whiteNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340, now);
      bp.frequency.exponentialRampToValueAtTime(withFire ? 1750 : 2150, now + 0.065);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.19);
      bp.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      air.connect(bp);
      bp.connect(gain);
      gain.connect(out);
      air.start(now);
      air.stop(now + 0.21);
    }

    if (withFire && this.brownNoise) {
      const fire = ctx.createBufferSource();
      fire.buffer = this.brownNoise;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, now);
      lp.frequency.exponentialRampToValueAtTime(240, now + 0.22);

      const fGain = ctx.createGain();
      fGain.gain.setValueAtTime(0.24, now);
      fGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

      fire.connect(lp);
      lp.connect(fGain);
      fGain.connect(out);
      fire.start(now);
      fire.stop(now + 0.24);
    }
  }

  /**
   * Calm, soft crystalline chime for bone/ember XP shards.
   */
  public playXpPickup(): void {
    const v = this.acquireVoice('xp', 0.19);
    if (!v) return;
    const { ctx, out, now } = v;

    if (now - this.lastXpTime < 0.5) {
      this.xpComboStep = Math.min(this.xpScaleHz.length - 1, this.xpComboStep + 1);
    } else {
      this.xpComboStep = 0;
    }
    this.lastXpTime = now;

    const baseHz = this.xpScaleHz[this.xpComboStep];

    // Fundamental pure glass tone with gentle soft attack
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseHz, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.19);

    // Subtle crystalline harmonic shimmer (2x frequency, whisper quiet)
    const overtone = ctx.createOscillator();
    const oGain = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(baseHz * 2.0, now);

    oGain.gain.setValueAtTime(0.001, now);
    oGain.gain.linearRampToValueAtTime(0.025, now + 0.006);
    oGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);

    overtone.connect(oGain);
    oGain.connect(out);
    overtone.start(now);
    overtone.stop(now + 0.1);
  }

  /**
   * Quiet earthy subterranean stone fracture when a new wave formation burrows open.
   */
  public playBurrowOpen(): void {
    const v = this.acquireVoice('burrow', 0.22);
    if (!v || !this.brownNoise) return;
    const { ctx, out, now } = v;

    const rumble = ctx.createBufferSource();
    rumble.buffer = this.brownNoise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(290, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + 0.2);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    rumble.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    rumble.start(now);
    rumble.stop(now + 0.22);
  }

  /**
   * Heavy hollow subterranean rattle when Horned Goliath locks its crimson scratch lane.
   */
  public playChargerTelegraph(): void {
    const v = this.acquireVoice('telegraph', 0.34, true);
    if (!v) return;
    const { ctx, out, now } = v;

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(84, now);
    osc.frequency.exponentialRampToValueAtTime(132, now + 0.28);

    lp.type = 'lowpass';
    lp.frequency.value = 340;
    lp.Q.value = 2.6;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.34);

    if (this.brownNoise) {
      const scrape = ctx.createBufferSource();
      scrape.buffer = this.brownNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.exponentialRampToValueAtTime(920, now + 0.26);
      bp.Q.value = 2.0;

      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(0.16, now + 0.06);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      scrape.connect(bp);
      bp.connect(sGain);
      sGain.connect(out);
      scrape.start(now);
      scrape.stop(now + 0.3);
    }
  }

  /**
   * Damp organic bile glob lob for Venom Tick.
   */
  public playSpit(): void {
    const v = this.acquireVoice('spit', 0.14);
    if (!v) return;
    const { ctx, out, now } = v;

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.09);

    lp.type = 'lowpass';
    lp.frequency.value = 650;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Pressurized hollow cavern ichor rupture (Volatile Ichor).
   */
  public playExplosion(): void {
    const v = this.acquireVoice('explosion', 0.32, true);
    if (!v) return;
    const { ctx, out, now } = v;

    const sub = ctx.createOscillator();
    const gain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(108, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.28);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    sub.connect(gain);
    gain.connect(out);
    sub.start(now);
    sub.stop(now + 0.31);

    if (this.brownNoise) {
      const boom = ctx.createBufferSource();
      boom.buffer = this.brownNoise;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(680, now);
      lp.frequency.exponentialRampToValueAtTime(160, now + 0.27);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.28, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      boom.connect(lp);
      lp.connect(nGain);
      nGain.connect(out);
      boom.start(now);
      boom.stop(now + 0.29);
    }
  }

  /**
   * Visceral low muffled bone-shell impact on player damage.
   */
  public playPlayerHurt(): void {
    const v = this.acquireVoice('hurt', 0.28, true);
    if (!v) return;
    const { ctx, out, now } = v;

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.24);

    lp.type = 'lowpass';
    lp.frequency.value = 340;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.38, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.27);

    if (this.crackleNoise) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.crackleNoise;
      const lpN = ctx.createBiquadFilter();
      lpN.type = 'lowpass';
      lpN.frequency.value = 820;

      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.24, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      crack.connect(lpN);
      lpN.connect(cGain);
      cGain.connect(out);
      crack.start(now);
      crack.stop(now + 0.12);
    }
  }

  public playLevelUp(): void {
    const v = this.acquireVoice('ui', 0.45, true);
    if (!v) return;
    const { ctx, out, now } = v;
    const notes = [440, 587.33, 880];
    notes.forEach((hz, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playWaveClear(): void {
    const v = this.acquireVoice('ui', 0.72, true);
    if (!v) return;
    const { ctx, out, now } = v;
    // Warm hollow D-Dorian resonant bell chord
    const chord = [293.66, 440, 587.33, 659.25];
    chord.forEach((hz, idx) => {
      const t = now + idx * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.62);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.65);
    });
  }

  public playUpgradeSelect(): void {
    const v = this.acquireVoice('ui', 0.42, true);
    if (!v) return;
    const { ctx, out, now } = v;
    // Carved stone seal click + warm resonant chime
    const notes = [440, 659.25, 880];
    notes.forEach((hz, idx) => {
      const t = now + idx * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playGameOver(): void {
    const v = this.acquireVoice('ui', 0.85, true);
    if (!v) return;
    const { ctx, out, now } = v;
    const notes = [293.66, 261.63, 220, 146.83];
    notes.forEach((hz, idx) => {
      const t = now + idx * 0.13;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      lp.type = 'lowpass';
      lp.frequency.value = 460;

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.17, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.5);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }
}
