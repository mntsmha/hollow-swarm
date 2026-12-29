import { EnemyArchetypeId } from '../core/types';

/**
 * Zero-asset procedural Web Audio API sound synthesizer.
 * Uses a master DynamicsCompressorNode so dense swarm combat stays punchy without clipping.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Pentatonic chime combo tracker for satisfying XP gem collection
  private xpComboStep = 0;
  private lastXpTime = 0;
  private lastHitTime = 0;
  private lastShotTime = 0;

  private readonly xpScaleHz = [587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66, 1396.91, 1567.98];

  public get isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;

      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  private getReadyDestination(): { ctx: AudioContext; out: AudioNode; now: number } | null {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return null;
    }
    return { ctx: this.ctx, out: this.masterGain, now: this.ctx.currentTime };
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playShot(): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    if (audio.now - this.lastShotTime < 0.04) return;
    this.lastShotTime = audio.now;

    const { ctx, out, now } = audio;
    const jitter = 0.92 + Math.random() * 0.17;

    // Crisp needle snap oscillator
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(175 * jitter, now + 0.065);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.075);

    // Subtle high transient click
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2600 * jitter;
      filter.Q.value = 2.2;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.1, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.035);
    }
  }

  public playHit(heavy = false): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    if (audio.now - this.lastHitTime < 0.032) return;
    this.lastHitTime = audio.now;

    const { ctx, out, now } = audio;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'square';

    const baseFreq = heavy ? 170 : 280;
    const pitch = baseFreq * (0.9 + Math.random() * 0.22);
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.055);

    gain.gain.setValueAtTime(heavy ? 0.16 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = heavy ? 900 : 1400;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playEnemyDeath(archetype: EnemyArchetypeId): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    const isBig = archetype === 'charger';
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isBig ? 'sawtooth' : 'triangle';

    const startHz = isBig ? 155 : archetype === 'spitter' ? 320 : 250;
    const endHz = isBig ? 38 : 65;
    const dur = isBig ? 0.22 : 0.12;

    osc.frequency.setValueAtTime(startHz * (0.9 + Math.random() * 0.2), now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + dur);

    gain.gain.setValueAtTime(isBig ? 0.3 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.01);

    // Chitin crack noise burst
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = isBig ? 720 : 1500;
      filter.Q.value = 1.4;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(isBig ? 0.28 : 0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (isBig ? 0.16 : 0.08));

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.17);
    }
  }

  public playExplosion(): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);

    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.3);

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.26);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.28, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.28);
    }
  }

  public playDash(withFire = false): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(withFire ? 420 : 580, now);
      filter.frequency.exponentialRampToValueAtTime(withFire ? 1850 : 2400, now + 0.12);
      filter.Q.value = 1.6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      noise.start(now);
      noise.stop(now + 0.17);
    }

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.11);
    oGain.gain.setValueAtTime(0.14, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(oGain);
    oGain.connect(out);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playChargerTelegraph(): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.28);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 650;
    filter.Q.value = 3;

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playSpit(): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.09);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playXpPickup(): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    if (now - this.lastXpTime < 0.42) {
      this.xpComboStep = Math.min(this.xpScaleHz.length - 1, this.xpComboStep + 1);
    } else {
      this.xpComboStep = 0;
    }
    this.lastXpTime = now;

    const freq = this.xpScaleHz[this.xpComboStep];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.09);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playLevelUp(): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    const notes = [440, 587.33, 880];
    notes.forEach((hz, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, start);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.25);
    });
  }

  public playWaveClear(): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    const chord = [293.66, 440, 587.33, 739.99];
    chord.forEach((hz, idx) => {
      const start = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, start);
      gain.gain.setValueAtTime(0.15, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  public playUpgradeSelect(): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    const notes = [523.25, 659.25, 1046.5];
    notes.forEach((hz, idx) => {
      const start = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  public playPlayerHurt(): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;

    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playGameOver(): void {
    const audio = this.getReadyDestination();
    if (!audio) return;
    const { ctx, out, now } = audio;

    const notes = [293.66, 261.63, 220, 146.83];
    notes.forEach((hz, idx) => {
      const start = now + idx * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, start);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;

      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }
}
