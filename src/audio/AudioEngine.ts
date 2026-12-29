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

type AudioAssetKey =
  | 'slash_1'
  | 'slash_2'
  | 'hit_soft'
  | 'hit_heavy'
  | 'enemy_death'
  | 'enemy_death_big'
  | 'dash'
  | 'dash_ember'
  | 'xp_chime_1'
  | 'xp_chime_2'
  | 'xp_chime_3'
  | 'player_hurt'
  | 'burrow'
  | 'telegraph'
  | 'spit'
  | 'explosion'
  | 'wave_start'
  | 'wave_clear'
  | 'relic_pick'
  | 'gameover'
  | 'ambient_cave';

const AUDIO_FILES: Record<AudioAssetKey, string> = {
  slash_1: './assets/audio/slash_1.ogg',
  slash_2: './assets/audio/slash_2.ogg',
  hit_soft: './assets/audio/hit_soft.ogg',
  hit_heavy: './assets/audio/hit_heavy.ogg',
  enemy_death: './assets/audio/enemy_death.ogg',
  enemy_death_big: './assets/audio/enemy_death_big.ogg',
  dash: './assets/audio/dash.ogg',
  dash_ember: './assets/audio/dash_ember.ogg',
  xp_chime_1: './assets/audio/xp_chime_1.ogg',
  xp_chime_2: './assets/audio/xp_chime_2.ogg',
  xp_chime_3: './assets/audio/xp_chime_3.ogg',
  player_hurt: './assets/audio/player_hurt.ogg',
  burrow: './assets/audio/burrow.ogg',
  telegraph: './assets/audio/telegraph.ogg',
  spit: './assets/audio/spit.ogg',
  explosion: './assets/audio/explosion.ogg',
  wave_start: './assets/audio/wave_start.ogg',
  wave_clear: './assets/audio/wave_clear.ogg',
  relic_pick: './assets/audio/relic_pick.ogg',
  gameover: './assets/audio/gameover.ogg',
  ambient_cave: './assets/audio/ambient_cave.ogg',
};

const THROTTLE_SECONDS: Record<SoundCategory, number> = {
  shot: 0.11,
  hit: 0.095,
  death: 0.11,
  xp: 0.15, // Strong throttling so sweeping shard clusters stays a soft delicate trickle
  dash: 0.16,
  spit: 0.18,
  burrow: 0.38,
  telegraph: 0.42,
  explosion: 0.15,
  hurt: 0.22,
  ui: 0.08,
};

const MAX_POLYPHONY = 8;
const MASTER_VOLUME = 0.68;
const AMBIENT_PLAYING_VOLUME = 0.34;
const AMBIENT_DUCKED_VOLUME = 0.18;

/**
 * Soft, warm subterranean audio engine (v0.4):
 * - Zero distorted brass/horns, zero fatiguing repetitive sub-bass pounding.
 * - Acoustic comfort bus: 85Hz sub-rumble high-pass + 4.6kHz warmth low-pass + soft limiter.
 * - Strong per-category throttling and delicate polyphony capping for long play sessions.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;

  private readonly rawBytes = new Map<AudioAssetKey, ArrayBuffer>();
  private readonly buffers = new Map<AudioAssetKey, AudioBuffer>();
  private preloadStarted = false;
  private decodingStarted = false;
  private muted = false;
  private ambientDucked = false;

  private readonly lastPlayedAt = new Map<SoundCategory, number>();
  private readonly activeVoiceEnds: number[] = [];

  private slashToggle = false;
  private xpStep = 0;
  private lastXpTime = 0;

  constructor() {
    this.startRawPreload();
  }

  public get isMuted(): boolean {
    return this.muted;
  }

  public get loadedBufferCount(): number {
    return this.buffers.size;
  }

  private startRawPreload(): void {
    if (this.preloadStarted) return;
    this.preloadStarted = true;

    (Object.keys(AUDIO_FILES) as AudioAssetKey[]).forEach((key) => {
      fetch(AUDIO_FILES[key])
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => {
          if (!buf) return;
          this.rawBytes.set(key, buf);
          if (this.ctx) {
            void this.decodeKey(key, buf);
          }
        })
        .catch(() => {
          // Graceful silence if offline/unavailable
        });
    });
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      // Acoustic comfort chain: remove fatiguing sub-bass buildup and harsh digital highs
      const rumbleGuard = this.ctx.createBiquadFilter();
      rumbleGuard.type = 'highpass';
      rumbleGuard.frequency.value = 85;
      rumbleGuard.Q.value = 0.6;

      const warmthFilter = this.ctx.createBiquadFilter();
      warmthFilter.type = 'lowpass';
      warmthFilter.frequency.value = 4600;
      warmthFilter.Q.value = 0.55;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 24;
      compressor.ratio.value = 3.0;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.22;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : MASTER_VOLUME;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.0001;

      this.sfxBus.connect(rumbleGuard);
      rumbleGuard.connect(warmthFilter);
      warmthFilter.connect(compressor);
      compressor.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.decodeAllLoaded();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        this.ensureAmbientLoopPlaying();
      });
    } else {
      this.ensureAmbientLoopPlaying();
    }
  }

  private decodeAllLoaded(): void {
    if (this.decodingStarted || !this.ctx) return;
    this.decodingStarted = true;
    for (const [key, bytes] of this.rawBytes) {
      void this.decodeKey(key, bytes);
    }
  }

  private async decodeKey(key: AudioAssetKey, bytes: ArrayBuffer): Promise<void> {
    if (!this.ctx || this.buffers.has(key)) return;
    try {
      const decoded = await this.ctx.decodeAudioData(bytes.slice(0));
      this.buffers.set(key, decoded);
      if (key === 'ambient_cave') {
        this.ensureAmbientLoopPlaying();
      }
    } catch {
      // Browser unable to decode codec — fail silently without interrupting gameplay
    }
  }

  private ensureAmbientLoopPlaying(): void {
    if (!this.ctx || !this.ambientGain || this.ambientSource) return;
    if (this.ctx.state !== 'running') return;
    const ambBuf = this.buffers.get('ambient_cave');
    if (!ambBuf) return;

    const src = this.ctx.createBufferSource();
    src.buffer = ambBuf;
    src.loop = true;
    src.connect(this.ambientGain);
    src.start(0);
    this.ambientSource = src;

    const target = this.ambientDucked ? AMBIENT_DUCKED_VOLUME : AMBIENT_PLAYING_VOLUME;
    this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.85);
  }

  public setAmbientDucked(ducked: boolean): void {
    this.ambientDucked = ducked;
    if (!this.ctx || !this.ambientGain || !this.ambientSource) return;
    const target = ducked ? AMBIENT_DUCKED_VOLUME : AMBIENT_PLAYING_VOLUME;
    this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : MASTER_VOLUME,
        this.ctx.currentTime,
        0.03
      );
    }
    return this.muted;
  }

  private playBuffer(
    category: SoundCategory,
    key: AudioAssetKey,
    volume: number,
    pitchMin = 0.94,
    pitchMax = 1.06,
    priority = false
  ): void {
    if (this.muted || !this.ctx || !this.sfxBus || this.ctx.state !== 'running') {
      return;
    }

    const buffer = this.buffers.get(key);
    if (!buffer) return;

    const now = this.ctx.currentTime;
    const last = this.lastPlayedAt.get(category) ?? -10;
    if (now - last < THROTTLE_SECONDS[category]) {
      return;
    }

    for (let i = this.activeVoiceEnds.length - 1; i >= 0; i--) {
      if (this.activeVoiceEnds[i] <= now) {
        this.activeVoiceEnds.splice(i, 1);
      }
    }

    if (!priority && this.activeVoiceEnds.length >= MAX_POLYPHONY) {
      return;
    }

    const rate = pitchMin + Math.random() * (pitchMax - pitchMin);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;

    const gain = this.ctx.createGain();
    gain.gain.value = volume;

    src.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);

    this.lastPlayedAt.set(category, now);
    this.activeVoiceEnds.push(now + buffer.duration / Math.max(0.5, rate));
  }

  public playShot(): void {
    this.slashToggle = !this.slashToggle;
    const key: AudioAssetKey = this.slashToggle ? 'slash_1' : 'slash_2';
    this.playBuffer('shot', key, 0.44, 0.95, 1.06);
  }

  public playHit(heavy = false): void {
    this.playBuffer(
      'hit',
      heavy ? 'hit_heavy' : 'hit_soft',
      heavy ? 0.56 : 0.42,
      0.93,
      1.07
    );
  }

  public playEnemyDeath(archetype: EnemyArchetypeId): void {
    const isBig = archetype === 'charger';
    this.playBuffer(
      'death',
      isBig ? 'enemy_death_big' : 'enemy_death',
      isBig ? 0.64 : 0.46,
      0.93,
      1.07,
      isBig
    );
  }

  public playDash(withFire = false): void {
    this.playBuffer('dash', withFire ? 'dash_ember' : 'dash', 0.58, 0.96, 1.05, true);
  }

  public playXpPickup(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastXpTime < 0.7) {
      this.xpStep = (this.xpStep + 1) % 3;
    } else {
      this.xpStep = 0;
    }
    this.lastXpTime = now;

    const keys: readonly AudioAssetKey[] = ['xp_chime_1', 'xp_chime_2', 'xp_chime_3'];
    const subtleLift = 1.0 + this.xpStep * 0.025;
    // Whisper-soft faint chime with strict 150ms throttling
    this.playBuffer('xp', keys[this.xpStep], 0.34, subtleLift * 0.98, subtleLift * 1.02);
  }

  public playBurrowOpen(): void {
    this.playBuffer('burrow', 'burrow', 0.42, 0.92, 1.08);
  }

  public playChargerTelegraph(): void {
    this.playBuffer('telegraph', 'telegraph', 0.54, 0.96, 1.04, true);
  }

  public playSpit(): void {
    this.playBuffer('spit', 'spit', 0.42, 0.94, 1.06);
  }

  public playExplosion(): void {
    this.playBuffer('explosion', 'explosion', 0.62, 0.95, 1.05, true);
  }

  public playPlayerHurt(): void {
    this.playBuffer('hurt', 'player_hurt', 0.72, 0.97, 1.03, true);
  }

  public playLevelUp(): void {
    this.playBuffer('ui', 'xp_chime_3', 0.5, 1.0, 1.0, true);
  }

  public playWaveStart(): void {
    this.playBuffer('ui', 'wave_start', 0.64, 1.0, 1.0, true);
  }

  public playWaveClear(): void {
    this.playBuffer('ui', 'wave_clear', 0.68, 1.0, 1.0, true);
  }

  public playUpgradeSelect(): void {
    this.playBuffer('ui', 'relic_pick', 0.64, 1.0, 1.0, true);
  }

  public playGameOver(): void {
    this.playBuffer('ui', 'gameover', 0.68, 1.0, 1.0, true);
  }
}
