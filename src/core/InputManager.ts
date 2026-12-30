import { JoystickMode, TouchButtonSize, TouchJoystickState, Vec2, clamp } from './types';

export interface InputCallbacks {
  onPauseToggle: () => void;
  onUpgradeHotkey: (index: number) => void;
  onConfirmHotkey: () => void;
  onUserGesture: () => void;
}

/**
 * Unified input controller:
 * - Mobile / Touch: Free floating OR Fixed virtual joystick on left half + dedicated Dash button on right.
 * - Touch Size setting: scales joystick maxRadius comfortably between Normal (54px) and Large (66px).
 * - Desktop / Testing: WASD / Arrow Keys + Space / Shift Dash + Esc / P Pause + 1/2/3/4 Shop buy + Enter confirm.
 */
export class InputManager {
  private readonly keysDown = new Set<string>();
  private dashBufferTimer = 0;
  private enabledForGameplay = false;

  public readonly joystick: TouchJoystickState = {
    active: false,
    pointerId: null,
    originX: 96,
    originY: 320,
    currentX: 96,
    currentY: 320,
    vectorX: 0,
    vectorY: 0,
    maxRadius: 54,
    mode: 'free',
    fixedAnchorX: 96,
    fixedAnchorY: 320,
  };

  private pendingMouseOrigin: { pointerId: number; x: number; y: number } | null = null;
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: InputCallbacks;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.updateFixedAnchor();
    this.bindEvents();
  }

  public configureControls(mode: JoystickMode, size: TouchButtonSize): void {
    this.joystick.mode = mode;
    this.joystick.maxRadius = size === 'large' ? 66 : 54;
    this.updateFixedAnchor();
    if (!this.joystick.active) {
      this.joystick.originX = this.joystick.fixedAnchorX;
      this.joystick.originY = this.joystick.fixedAnchorY;
      this.joystick.currentX = this.joystick.fixedAnchorX;
      this.joystick.currentY = this.joystick.fixedAnchorY;
    }
  }

  public updateFixedAnchor(): void {
    const w = Math.max(320, window.innerWidth || 915);
    const h = Math.max(240, window.innerHeight || 412);
    const padX = this.joystick.maxRadius + 36;
    const padY = this.joystick.maxRadius + 30;
    this.joystick.fixedAnchorX = clamp(padX, 68, w * 0.28);
    this.joystick.fixedAnchorY = clamp(h - padY, h * 0.55, h - 56);
    if (!this.joystick.active) {
      this.joystick.originX = this.joystick.fixedAnchorX;
      this.joystick.originY = this.joystick.fixedAnchorY;
      this.joystick.currentX = this.joystick.fixedAnchorX;
      this.joystick.currentY = this.joystick.fixedAnchorY;
    }
  }

  public setGameplayActive(active: boolean): void {
    this.enabledForGameplay = active;
    if (!active) {
      this.resetTouch();
      this.dashBufferTimer = 0;
    }
  }

  public triggerDash(): void {
    this.callbacks.onUserGesture();
    if (!this.enabledForGameplay) return;
    this.dashBufferTimer = 0.11;
  }

  public consumeDash(): boolean {
    if (this.dashBufferTimer > 0) {
      this.dashBufferTimer = 0;
      return true;
    }
    return false;
  }

  public update(dt: number): void {
    if (this.dashBufferTimer > 0) {
      this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);
    }
  }

  public getMoveVector(): Vec2 {
    if (!this.enabledForGameplay) {
      return { x: 0, y: 0 };
    }

    let kx = 0;
    let ky = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kx += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) ky -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) ky += 1;

    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      return { x: kx / len, y: ky / len };
    }

    if (this.joystick.active) {
      return {
        x: this.joystick.vectorX,
        y: this.joystick.vectorY,
      };
    }

    return { x: 0, y: 0 };
  }

  public resetAll(): void {
    this.keysDown.clear();
    this.resetTouch();
    this.dashBufferTimer = 0;
  }

  public resetTouch(): void {
    this.joystick.active = false;
    this.joystick.pointerId = null;
    this.joystick.vectorX = 0;
    this.joystick.vectorY = 0;
    this.joystick.originX = this.joystick.fixedAnchorX;
    this.joystick.originY = this.joystick.fixedAnchorY;
    this.joystick.currentX = this.joystick.fixedAnchorX;
    this.joystick.currentY = this.joystick.fixedAnchorY;
    this.pendingMouseOrigin = null;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.canvas.addEventListener('pointerdown', this.handlePointerDown, { passive: false });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: false });
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);

    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    this.callbacks.onUserGesture();

    // Never hijack typing inside inputs (like Co-op room code)
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }

    if (e.repeat) return;

    this.keysDown.add(e.code);

    if (e.code === 'Escape' || e.code === 'KeyP') {
      this.callbacks.onPauseToggle();
      return;
    }

    if (e.code === 'Digit1' || e.code === 'Numpad1') {
      this.callbacks.onUpgradeHotkey(0);
      return;
    }
    if (e.code === 'Digit2' || e.code === 'Numpad2') {
      this.callbacks.onUpgradeHotkey(1);
      return;
    }
    if (e.code === 'Digit3' || e.code === 'Numpad3') {
      this.callbacks.onUpgradeHotkey(2);
      return;
    }
    if (e.code === 'Digit4' || e.code === 'Numpad4') {
      this.callbacks.onUpgradeHotkey(3);
      return;
    }

    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (this.enabledForGameplay) {
        this.triggerDash();
      } else if (e.code === 'Space') {
        this.callbacks.onConfirmHotkey();
      }
      return;
    }

    if (e.code === 'Enter') {
      this.callbacks.onConfirmHotkey();
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private readonly handleBlur = (): void => {
    this.resetAll();
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    this.callbacks.onUserGesture();
    if (!this.enabledForGameplay) return;

    const rect = this.canvas.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    // Virtual joystick claims touches on the left half of screen
    if (localX > rect.width * 0.56) return;
    if (this.joystick.active) return;

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      e.preventDefault();
      if (this.joystick.mode === 'fixed') {
        this.activateJoystick(e.pointerId, this.joystick.fixedAnchorX, this.joystick.fixedAnchorY);
        this.updateJoystickVector(localX, localY, rect);
      } else {
        this.activateJoystick(e.pointerId, localX, localY);
      }
    } else if (e.button === 0) {
      if (this.joystick.mode === 'fixed') {
        this.activateJoystick(e.pointerId, this.joystick.fixedAnchorX, this.joystick.fixedAnchorY);
        this.updateJoystickVector(localX, localY, rect);
      } else {
        this.pendingMouseOrigin = { pointerId: e.pointerId, x: localX, y: localY };
      }
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (!this.enabledForGameplay) return;

    const rect = this.canvas.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    if (this.pendingMouseOrigin && this.pendingMouseOrigin.pointerId === e.pointerId) {
      const moved = Math.hypot(
        localX - this.pendingMouseOrigin.x,
        localY - this.pendingMouseOrigin.y
      );
      if (moved > 8) {
        this.activateJoystick(e.pointerId, this.pendingMouseOrigin.x, this.pendingMouseOrigin.y);
        this.pendingMouseOrigin = null;
      } else {
        return;
      }
    }

    if (!this.joystick.active || this.joystick.pointerId !== e.pointerId) return;

    if (e.pointerType === 'touch') {
      e.preventDefault();
    }

    this.updateJoystickVector(localX, localY, rect);
  };

  private updateJoystickVector(localX: number, localY: number, rect: DOMRect): void {
    const dx = localX - this.joystick.originX;
    const dy = localY - this.joystick.originY;
    const distance = Math.hypot(dx, dy);
    const maxR = this.joystick.maxRadius;

    // Only float-follow in Free mode; Fixed mode stays firmly anchored!
    if (this.joystick.mode === 'free' && distance > maxR * 1.18) {
      const pull = distance - maxR * 1.18;
      const nx = dx / distance;
      const ny = dy / distance;
      this.joystick.originX = clamp(this.joystick.originX + nx * pull, 44, rect.width * 0.52);
      this.joystick.originY = clamp(this.joystick.originY + ny * pull, 44, rect.height - 44);
    }

    const ndx = localX - this.joystick.originX;
    const ndy = localY - this.joystick.originY;
    const clampedDist = Math.min(Math.hypot(ndx, ndy), maxR);
    const angle = Math.atan2(ndy, ndx);

    this.joystick.currentX = this.joystick.originX + Math.cos(angle) * clampedDist;
    this.joystick.currentY = this.joystick.originY + Math.sin(angle) * clampedDist;

    const deadzone = 6;
    if (clampedDist < deadzone) {
      this.joystick.vectorX = 0;
      this.joystick.vectorY = 0;
    } else {
      const normalizedMag = (clampedDist - deadzone) / (maxR - deadzone);
      this.joystick.vectorX = Math.cos(angle) * normalizedMag;
      this.joystick.vectorY = Math.sin(angle) * normalizedMag;
    }
  }

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (this.pendingMouseOrigin && this.pendingMouseOrigin.pointerId === e.pointerId) {
      this.pendingMouseOrigin = null;
    }
    if (this.joystick.active && this.joystick.pointerId === e.pointerId) {
      this.resetTouch();
    }
  };

  private activateJoystick(pointerId: number, x: number, y: number): void {
    this.joystick.active = true;
    this.joystick.pointerId = pointerId;
    this.joystick.originX = x;
    this.joystick.originY = y;
    this.joystick.currentX = x;
    this.joystick.currentY = y;
    this.joystick.vectorX = 0;
    this.joystick.vectorY = 0;
  }
}
