import type { Command, Mode } from '../sim/types';
import type { MovementScheme } from './bindings';

// Gamepad slot routing shared by co-op touch and pad-swap preferences.
export function gamepadMode(mode: Mode, touchP1: boolean): Mode {
  return mode === 'coop' && touchP1 ? 'solo' : mode;
}

export function gamepadSlot(
  index: number,
  mode: Mode,
  touchP1: boolean,
  swapPads = false,
): number | null {
  const base = mode === 'coop' && touchP1 ? (index === 0 ? null : index - 1) : index;
  if (base === null) return null;
  // Swapping needs two assigned pads in co-op; touch-P1 mixed play has one pad.
  if (swapPads && mode === 'coop' && !touchP1) return 1 - base;
  return base;
}

// Tank movement keeps the sim deterministic: adapters emit throttle/steer
// intent in the explicit drive command field and the sim owns hull motion.
export function applyMovementScheme(command: Command, scheme: MovementScheme): Command {
  if (scheme !== 'tank') return command;
  return {
    ...command,
    drive: {
      throttle: command.y === 0 ? 0 : -command.y,
      steer: command.x,
    },
  };
}
