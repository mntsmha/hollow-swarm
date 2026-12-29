export type UpdateCallback = (dt: number) => void;
export type RenderCallback = (alpha: number, realDt: number) => void;

/**
 * Fixed-timestep 60Hz game loop with frame delta clamping and crisp hit-stop support.
 */
export class GameLoop {
  public static readonly FIXED_DT = 1 / 60;
  private static readonly MAX_FRAME_DT = 0.05;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private hitStopTimer = 0;
  private running = false;

  private fpsCounter = 0;
  private fpsTimer = 0;
  public currentFps = 60;

  private readonly onUpdate: UpdateCallback;
  private readonly onRender: RenderCallback;

  constructor(onUpdate: UpdateCallback, onRender: RenderCallback) {
    this.onUpdate = onUpdate;
    this.onRender = onRender;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /**
   * Freezes simulation momentarily for visceral impact feel while keeping rendering active.
   */
  public triggerHitStop(durationSeconds: number): void {
    if (durationSeconds > this.hitStopTimer) {
      this.hitStopTimer = durationSeconds;
    }
  }

  public clearHitStop(): void {
    this.hitStopTimer = 0;
  }

  private readonly tick = (timestamp: number): void => {
    if (!this.running) return;

    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const frameDt = Math.min(Math.max(rawDt, 0), GameLoop.MAX_FRAME_DT);

    // Track FPS
    this.fpsCounter++;
    this.fpsTimer += frameDt;
    if (this.fpsTimer >= 0.5) {
      this.currentFps = Math.round(this.fpsCounter / this.fpsTimer);
      this.fpsCounter = 0;
      this.fpsTimer = 0;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - frameDt);
    } else {
      this.accumulator += frameDt;
      let steps = 0;
      const maxSteps = 4;
      while (this.accumulator >= GameLoop.FIXED_DT && steps < maxSteps) {
        this.onUpdate(GameLoop.FIXED_DT);
        this.accumulator -= GameLoop.FIXED_DT;
        steps++;
      }
      if (steps === maxSteps) {
        this.accumulator = 0;
      }
    }

    const alpha = this.accumulator / GameLoop.FIXED_DT;
    this.onRender(alpha, frameDt);

    this.rafId = requestAnimationFrame(this.tick);
  };
}
