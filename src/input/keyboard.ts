import type { Command } from '../sim/types';
import {
  ACTION_NAMES,
  SYSTEM_KEYS,
  defaultControlProfiles,
  profileFor,
  type ControlProfiles,
  type PlayerControlProfile,
} from './bindings';

export interface KeyboardCallbacks {
  isFocused(): boolean;
  isPlaying(): boolean;
  onPause(): void;
  onRetry(): void;
  onDebug(): void;
}

function isButtonTarget(event: KeyboardEvent): boolean {
  return event.target instanceof HTMLElement && event.target.tagName === 'BUTTON';
}

function actionHeld(
  profile: PlayerControlProfile,
  action: (typeof ACTION_NAMES)[number],
  held: ReadonlySet<string>,
): boolean {
  return profile.actions[action].some(
    (binding) => binding.kind === 'key' && held.has(binding.code),
  );
}

export class KeyboardAdapter {
  readonly held = new Set<string>();
  private profiles: ControlProfiles = defaultControlProfiles();

  setProfiles(profiles: ControlProfiles): void {
    this.profiles = profiles;
  }

  clear(): void {
    this.held.clear();
  }

  private activeControlKeys(): ReadonlySet<string> {
    const keys = new Set<string>(SYSTEM_KEYS);
    for (const profile of [this.profiles.p1, this.profiles.p2]) {
      for (const action of ACTION_NAMES) {
        for (const binding of profile.actions[action]) {
          if (binding.kind === 'key') keys.add(binding.code);
        }
      }
    }
    return keys;
  }

  readCommand(index: number): Command {
    if (index !== 0 && index !== 1) {
      return { x: 0, y: 0, turn: 0, fire: false };
    }
    const profile = profileFor(this.profiles, index === 0 ? 0 : 1);
    if (profile.device === 'gamepad') {
      return { x: 0, y: 0, turn: 0, fire: false };
    }

    const held = this.held;
    const active = (action: (typeof ACTION_NAMES)[number]): boolean =>
      actionHeld(profile, action, held);

    const x = Number(active('right')) - Number(active('left'));
    const y = Number(active('down')) - Number(active('up'));
    const turn = Number(active('turretCW')) - Number(active('turretCCW'));
    const fire = active('fire');
    const alt = active('alt');
    const cancel = active('cancel');

    const command: Command = { x, y, turn, fire, alt };
    return cancel ? { ...command, cancel: true } : command;
  }

  heldCount(): number {
    return this.held.size;
  }

  attach(callbacks: KeyboardCallbacks): () => void {
    const onKeyDown = (event: KeyboardEvent): void => {
      const controlKeys = this.activeControlKeys();
      if (!callbacks.isFocused() || !controlKeys.has(event.code)) {
        return;
      }

      if (isButtonTarget(event) && event.code === 'Enter' && !callbacks.isPlaying()) {
        return;
      }

      event.preventDefault();

      if (event.code === 'Backquote') {
        if (!event.repeat) {
          callbacks.onDebug();
        }
        return;
      }

      if (event.code === 'Escape') {
        if (!event.repeat) {
          callbacks.onPause();
        }
        return;
      }

      if (event.code === 'KeyR') {
        if (!event.repeat) {
          callbacks.onRetry();
        }
        return;
      }

      if (callbacks.isPlaying()) {
        this.held.add(event.code);
      }
    };

    const onKeyUp = (event: KeyboardEvent): void => {
      this.held.delete(event.code);

      if (
        callbacks.isFocused() &&
        this.activeControlKeys().has(event.code) &&
        !(isButtonTarget(event) && event.code === 'Enter')
      ) {
        event.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }
}
