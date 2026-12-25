import type { Command, Mode } from '../sim/types';
import {
  defaultControlProfiles,
  profileFor,
  type ActionName,
  type ControlProfiles,
  type InputBinding,
  type PlayerControlProfile,
  type StickBinding,
} from './bindings';

// Structural gamepad types keep the adapter testable with synthetic pads and
// keep the read paths explicit. The browser's Gamepad shape is compatible.
export interface GamepadButtonLike {
  readonly pressed: boolean;
  readonly value?: number;
}

export interface GamepadLike {
  readonly index: number;
  readonly id: string;
  readonly connected: boolean;
  readonly axes: readonly number[];
  readonly buttons: readonly (GamepadButtonLike | undefined)[];
}

export interface GamepadSource {
  getGamepads(): readonly (GamepadLike | null)[];
}

export type MenuDirection = 'up' | 'down' | 'left' | 'right';

export interface GamepadCallbacks {
  onPause(): void;
  // Menu callbacks are optional so gameplay-only callers and older tests keep
  // the same surface. Navigation is inert unless isMenuActive() returns true.
  isMenuActive?(): boolean;
  onMenuDirection?(direction: MenuDirection): void;
  onMenuConfirm?(): void;
  onMenuBack?(): void;
  // Binding capture suspends gameplay/menu edges and reports the first new
  // button press through the existing single poll path.
  isCapturing?(): boolean;
  onCapture?(binding: InputBinding): void;
}

const MENU_DIRECTIONS: readonly MenuDirection[] = ['up', 'down', 'left', 'right'];
const MENU_DPAD: Record<MenuDirection, number> = { up: 12, down: 13, left: 14, right: 15 };
const MENU_AXIS_THRESHOLD = 0.5;
const MENU_REPEAT_MS = 250;
const CAPTURE_THRESHOLD = 0.6;

function directionPressed(pad: GamepadLike, direction: MenuDirection): boolean {
  if (pad.buttons[MENU_DPAD[direction]]?.pressed === true) {
    return true;
  }

  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  switch (direction) {
    case 'up':
      return y < -MENU_AXIS_THRESHOLD;
    case 'down':
      return y > MENU_AXIS_THRESHOLD;
    case 'left':
      return x < -MENU_AXIS_THRESHOLD;
    case 'right':
      return x > MENU_AXIS_THRESHOLD;
  }
}

function stick(x = 0, y = 0, binding: StickBinding): { readonly x: number; readonly y: number } {
  const deadzone = binding.deadzone;
  const rawX = binding.invertX ? -x : x;
  const rawY = binding.invertY ? -y : y;
  const length = Math.hypot(rawX, rawY);
  if (length <= deadzone) {
    return { x: 0, y: 0 };
  }

  const scale = Math.min(1, (length - deadzone) / (1 - deadzone)) / length;
  return { x: rawX * scale, y: rawY * scale };
}

function padActionPressed(
  pad: GamepadLike,
  action: ActionName,
  profile: PlayerControlProfile,
): boolean {
  return profile.actions[action].some((binding) => {
    if (binding.kind !== 'padButton') return false;
    const button = pad.buttons[binding.index];
    if (button === undefined) return false;
    return button.pressed || (button.value ?? 0) > profile.triggerThreshold;
  });
}

export class GamepadAdapter {
  private assignments: readonly GamepadLike[] = [];
  private neutral: boolean[] = [true, true];
  private profiles: ControlProfiles = defaultControlProfiles();
  private readonly startDown = new Map<number, boolean>();
  private readonly menuPressed = new Map<
    number,
    { readonly confirm: boolean; readonly back: boolean }
  >();
  private readonly menuRepeats = new Map<number, Map<MenuDirection, number>>();
  private readonly capturePrev = new Map<number, readonly boolean[]>();

  setProfiles(profiles: ControlProfiles): void {
    this.profiles = profiles;
  }

  clear(): void {
    // A focus/resume must not turn a held stick into movement. The next neutral
    // sample re-arms the assigned pad. Held menu directions are dropped so a
    // state change does not keep repeating into the next screen.
    this.neutral = [true, true];
    this.menuRepeats.clear();
    this.capturePrev.clear();
  }

  get assigned(): readonly GamepadLike[] {
    return this.assignments;
  }

  private detectCapture(pad: GamepadLike, onCapture: (binding: InputBinding) => void): boolean {
    const pressed = pad.buttons.map(
      (button) =>
        button !== undefined && (button.pressed || (button.value ?? 0) > CAPTURE_THRESHOLD),
    );
    const previous = this.capturePrev.get(pad.index);
    this.capturePrev.set(pad.index, pressed);
    if (previous === undefined) return false;
    for (const [index, down] of pressed.entries()) {
      if (down && previous[index] !== true) {
        onCapture({ kind: 'padButton', index });
        return true;
      }
    }
    return false;
  }

  poll(
    mode: Mode,
    source: GamepadSource,
    callbacks: GamepadCallbacks,
    nowMs: number = performance.now(),
  ): void {
    const pads: GamepadLike[] = [];
    try {
      for (const pad of source.getGamepads()) {
        if (pad !== null && pad.connected) {
          pads.push(pad);
        }
      }
    } catch {
      // Browsers may throw while permission policy blocks gamepad access.
    }

    this.assignments = pads.slice(0, mode === 'solo' ? 1 : 2);
    const capturing = callbacks.isCapturing?.() === true;

    if (capturing) {
      for (const pad of this.assignments) {
        const startDown = pad.buttons[9]?.pressed === true;
        this.startDown.set(pad.index, startDown);
        this.menuPressed.set(pad.index, {
          confirm: pad.buttons[0]?.pressed === true,
          back: pad.buttons[1]?.pressed === true,
        });
        if (
          callbacks.onCapture !== undefined &&
          this.detectCapture(pad, (binding) => {
            callbacks.onCapture?.(binding);
          })
        ) {
          break;
        }
      }
    } else {
      this.capturePrev.clear();
      for (const pad of pads) {
        const down = pad.buttons[9]?.pressed === true;
        const previous = this.startDown.get(pad.index) === true;
        if (
          down &&
          !previous &&
          this.assignments.some((assigned) => assigned.index === pad.index)
        ) {
          callbacks.onPause();
        }
        this.startDown.set(pad.index, down);
      }

      const menuActive = callbacks.isMenuActive?.() === true;
      for (const pad of this.assignments) {
        const confirm = pad.buttons[0]?.pressed === true;
        const back = pad.buttons[1]?.pressed === true;
        const previous = this.menuPressed.get(pad.index);
        if (menuActive) {
          if (confirm && previous?.confirm !== true) {
            callbacks.onMenuConfirm?.();
          }
          if (back && previous?.back !== true) {
            callbacks.onMenuBack?.();
          }
        }
        this.menuPressed.set(pad.index, { confirm, back });

        if (!menuActive) {
          this.menuRepeats.delete(pad.index);
          continue;
        }

        let repeats = this.menuRepeats.get(pad.index);
        for (const direction of MENU_DIRECTIONS) {
          if (!directionPressed(pad, direction)) {
            repeats?.delete(direction);
            continue;
          }
          if (repeats === undefined) {
            repeats = new Map();
            this.menuRepeats.set(pad.index, repeats);
          }
          const nextRepeatAt = repeats.get(direction);
          if (nextRepeatAt === undefined || nowMs >= nextRepeatAt) {
            repeats.set(direction, nowMs + MENU_REPEAT_MS);
            callbacks.onMenuDirection?.(direction);
          }
        }
      }
    }

    for (const index of [...this.startDown.keys()]) {
      if (!pads.some((pad) => pad.index === index)) {
        this.startDown.delete(index);
      }
    }
    for (const index of [...this.menuPressed.keys()]) {
      if (!pads.some((pad) => pad.index === index)) {
        this.menuPressed.delete(index);
      }
    }
    for (const index of [...this.menuRepeats.keys()]) {
      if (!pads.some((pad) => pad.index === index)) {
        this.menuRepeats.delete(index);
      }
    }
    for (const index of [...this.capturePrev.keys()]) {
      if (!pads.some((pad) => pad.index === index)) {
        this.capturePrev.delete(index);
      }
    }
  }

  readCommand(index: number, keyboard: Command, profile?: PlayerControlProfile): Command {
    const pad = this.assignments[index];
    if (pad === undefined) {
      return keyboard;
    }
    const activeProfile = profile ?? profileFor(this.profiles, index === 0 ? 0 : 1);
    if (activeProfile.device === 'keyboard') {
      return keyboard;
    }

    const left = stick(
      pad.axes[activeProfile.moveStick.xAxis],
      pad.axes[activeProfile.moveStick.yAxis],
      activeProfile.moveStick,
    );
    const right = stick(
      pad.axes[activeProfile.aimStick.xAxis],
      pad.axes[activeProfile.aimStick.yAxis],
      activeProfile.aimStick,
    );
    const digitalX =
      Number(padActionPressed(pad, 'right', activeProfile)) -
      Number(padActionPressed(pad, 'left', activeProfile));
    const digitalY =
      Number(padActionPressed(pad, 'down', activeProfile)) -
      Number(padActionPressed(pad, 'up', activeProfile));
    const digitalTurn =
      Number(padActionPressed(pad, 'turretCW', activeProfile)) -
      Number(padActionPressed(pad, 'turretCCW', activeProfile));
    const fire = padActionPressed(pad, 'fire', activeProfile);
    const alt = padActionPressed(pad, 'alt', activeProfile);
    const cancel = padActionPressed(pad, 'cancel', activeProfile);

    if (this.neutral[index] !== false) {
      if (
        left.x === 0 &&
        left.y === 0 &&
        right.x === 0 &&
        right.y === 0 &&
        digitalX === 0 &&
        digitalY === 0 &&
        digitalTurn === 0 &&
        !fire &&
        !alt &&
        !cancel
      ) {
        this.neutral[index] = false;
      }
      return keyboard;
    }

    let x = keyboard.x;
    let y = keyboard.y;
    const keyboardTurn = keyboard.turn;
    const padX = left.x !== 0 ? left.x : digitalX;
    const padY = left.y !== 0 ? left.y : digitalY;
    const turn = keyboardTurn !== 0 ? keyboardTurn : digitalTurn;
    let aim = keyboard.aim;
    const mergedFire = keyboard.fire || fire;
    const mergedAlt = keyboard.alt === true || alt;
    const mergedCancel = keyboard.cancel === true || cancel;

    if (x === 0 && y === 0) {
      x = padX;
      y = padY;
    }

    if (turn === 0 && (right.x !== 0 || right.y !== 0)) {
      aim = Math.atan2(right.y, right.x);
    }

    const base =
      aim === undefined
        ? { x, y, turn, fire: mergedFire, alt: mergedAlt }
        : { x, y, turn, fire: mergedFire, aim, alt: mergedAlt };
    return mergedCancel ? { ...base, cancel: true } : base;
  }
}
