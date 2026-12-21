import { CONFIG } from '../config';
import type { Command, Mode } from '../sim/types';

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
}

const MENU_DIRECTIONS: readonly MenuDirection[] = ['up', 'down', 'left', 'right'];
const MENU_DPAD: Record<MenuDirection, number> = { up: 12, down: 13, left: 14, right: 15 };
const MENU_AXIS_THRESHOLD = 0.5;
const MENU_REPEAT_MS = 250;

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

function stick(x = 0, y = 0): { readonly x: number; readonly y: number } {
  const length = Math.hypot(x, y);
  if (length <= CONFIG.stickDeadzone) {
    return { x: 0, y: 0 };
  }

  const scale = Math.min(1, (length - CONFIG.stickDeadzone) / (1 - CONFIG.stickDeadzone)) / length;
  return { x: x * scale, y: y * scale };
}

export class GamepadAdapter {
  private assignments: readonly GamepadLike[] = [];
  private neutral: boolean[] = [true, true];
  private readonly startDown = new Map<number, boolean>();
  private readonly menuPressed = new Map<
    number,
    { readonly confirm: boolean; readonly back: boolean }
  >();
  private readonly menuRepeats = new Map<number, Map<MenuDirection, number>>();

  clear(): void {
    // A focus/resume must not turn a held stick into movement. The next neutral
    // sample re-arms the assigned pad. Held menu directions are dropped so a
    // state change does not keep repeating into the next screen.
    this.neutral = [true, true];
    this.menuRepeats.clear();
  }

  get assigned(): readonly GamepadLike[] {
    return this.assignments;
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

    for (const pad of pads) {
      const down = pad.buttons[9]?.pressed === true;
      const previous = this.startDown.get(pad.index) === true;
      if (down && !previous && this.assignments.some((assigned) => assigned.index === pad.index)) {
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
  }

  readCommand(index: number, keyboard: Command): Command {
    const pad = this.assignments[index];
    if (pad === undefined) {
      return keyboard;
    }

    const left = stick(pad.axes[0], pad.axes[1]);
    const right = stick(pad.axes[2], pad.axes[3]);
    const fire =
      pad.buttons[0]?.pressed === true ||
      pad.buttons[7]?.pressed === true ||
      (pad.buttons[7]?.value ?? 0) > 0.3;
    const alt = pad.buttons[2]?.pressed === true;
    const cancel =
      pad.buttons[1]?.pressed === true ||
      pad.buttons[6]?.pressed === true ||
      (pad.buttons[6]?.value ?? 0) > 0.3;

    if (this.neutral[index] !== false) {
      if (
        left.x === 0 &&
        left.y === 0 &&
        right.x === 0 &&
        right.y === 0 &&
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
    const turn = keyboard.turn;
    let aim = keyboard.aim;
    const mergedFire = keyboard.fire || fire;
    const mergedAlt = keyboard.alt === true || alt;
    const mergedCancel = keyboard.cancel === true || cancel;

    if (x === 0 && y === 0) {
      x = left.x;
      y = left.y;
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
