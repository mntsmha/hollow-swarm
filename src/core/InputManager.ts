import { TouchJoystickState, Vec2, clamp } from './types';

export interface InputCallbacks {
  onPauseToggle: () => void;
  onUpgradeHotkey: (index: number) => void;
  onConfirmHotkey: () => void;
  onUserGesture: () => void;
}

/**
 * Unified input controller:
 * - Mobile / Touch: floating dynamic virtual joystick on left half of screen + dedicated Dash button on right.
 * - Desktop / Testing: WASD / Arrow Keys + Space / Shift Dash + Esc / P Pause + 1/2/3 Upgrade selection.
 */
export class InputManager {
  private readonly keysDown = new Set<string>();
  private dashBufferTimer = 0;
  private enabledForGameplay = false;

  public readonly joystick: TouchJoystickState = {
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    vectorX: 0,
    vectorY: 0,
    maxRadius: 56,
  };

  private pendingMouseOrigin: { pointerId: number; x: number; y: number } | null = null;
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: InputCallbacks;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.bindEvents();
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
    // 110ms input buffer so pressing dash right before cooldown feels crisp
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

    // Keyboard input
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

    // Touch / virtual joystick analog vector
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
    if (!window.matchMedia('(pointer: coarse)').matches) {
      document.body.classList.add('input-keyboard');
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
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      document.body.classList.remove('input-keyboard');
    }
    if (!this.enabledForGameplay) return;

    const rect = this.canvas.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    // Floating virtual joystick claims touches on the left 58% of the screen
    if (localX > rect.width * 0.58) return;
    if (this.joystick.active) return;

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      e.preventDefault();
      this.activateJoystick(e.pointerId, localX, localY);
    } else if (e.button === 0) {
      // Allow mouse drag on left side for desktop touch testing without flashing on simple click
      this.pendingMouseOrigin = { pointerId: e.pointerId, x: localX, y: localY };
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
      if (moved > 10) {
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

    const dx = localX - this.joystick.originX;
    const dy = localY - this.joystick.originY;
    const distance = Math.hypot(dx, dy);
    const maxR = this.joystick.maxRadius;

    // Dynamic floating follow: gently pull origin if thumb drags far beyond rim for crisp reversals
    if (distance > maxR * 1.18) {
      const pull = distance - maxR * 1.18;
      const nx = dx / distance;
      const ny = dy / distance;
      this.joystick.originX = clamp(this.joystick.originX + nx * pull, 44, rect.width * 0.54);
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
  };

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
