import { describe, expect, it } from 'vitest';

import { GamepadAdapter } from '../../src/input/gamepad';
import type { GamepadLike, GamepadSource, MenuDirection } from '../../src/input/gamepad';
import type { Command } from '../../src/sim/types';

interface MutablePad {
  index: number;
  id: string;
  connected: boolean;
  axes: number[];
  buttons: { pressed: boolean; value: number }[];
}

function makePad(index = 0): MutablePad {
  return {
    index,
    id: `Synthetic Pad ${String(index + 1)}`,
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
}

function source(pads: MutablePad[]): GamepadSource {
  return { getGamepads: () => pads };
}

function neutral(): Command {
  return { x: 0, y: 0, turn: 0, fire: false };
}

function poll(adapter: GamepadAdapter, pads: MutablePad[], pauses: string[] = []): void {
  adapter.poll('coop', source(pads), { onPause: () => pauses.push('pause') });
}

function press(pad: MutablePad, index: number, pressed: boolean): void {
  const button = pad.buttons[index];
  if (button === undefined) {
    throw new Error(`Missing synthetic pad button ${String(index)}`);
  }
  button.pressed = pressed;
}

interface MenuLog {
  active: boolean;
  readonly directions: MenuDirection[];
  confirms: number;
  backs: number;
}

function menuLog(): MenuLog {
  return { active: true, directions: [], confirms: 0, backs: 0 };
}

function pollMenu(
  adapter: GamepadAdapter,
  pads: MutablePad[],
  log: MenuLog,
  now: number,
  mode: 'solo' | 'coop' = 'coop',
): void {
  adapter.poll(
    mode,
    source(pads),
    {
      onPause: () => undefined,
      isMenuActive: () => log.active,
      onMenuDirection: (direction) => log.directions.push(direction),
      onMenuConfirm: () => {
        log.confirms += 1;
      },
      onMenuBack: () => {
        log.backs += 1;
      },
    },
    now,
  );
}

describe('gamepad adapter', () => {
  it('ignores pads until an assignment exists', () => {
    const adapter = new GamepadAdapter();
    expect(adapter.readCommand(0, neutral())).toEqual(neutral());
    expect(adapter.assigned).toEqual([]);
  });

  it('gates pad input until every control has been neutral once', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    poll(adapter, [pad]);

    pad.axes[0] = 0.8;
    expect(adapter.readCommand(0, neutral())).toEqual(neutral());

    pad.axes[0] = 0;
    expect(adapter.readCommand(0, neutral())).toEqual(neutral());

    pad.axes[0] = 0.8;
    const command = adapter.readCommand(0, neutral());
    expect(command.x).toBeGreaterThan(0);
    expect(command.y).toBe(0);
  });

  it('applies the deadzone and scales stick magnitude', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    poll(adapter, [pad]);
    adapter.readCommand(0, neutral());

    pad.axes[0] = 0.1;
    pad.axes[1] = 0.1;
    expect(adapter.readCommand(0, neutral()).x).toBe(0);

    pad.axes[0] = 0.61;
    pad.axes[1] = 0;
    const command = adapter.readCommand(0, neutral());
    expect(command.x).toBeGreaterThan(0);
    expect(command.x).toBeLessThan(1);
  });

  it('maps the right stick to an absolute aim and keeps keyboard movement', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    poll(adapter, [pad]);
    adapter.readCommand(0, neutral());

    pad.axes[2] = 0;
    pad.axes[3] = 1;
    const command = adapter.readCommand(0, { x: -1, y: 0, turn: 0, fire: false });
    expect(command.aim).toBeCloseTo(Math.PI / 2, 6);
    expect(command.x).toBe(-1);

    const turning = adapter.readCommand(0, { x: -1, y: 0, turn: 0.4, fire: false });
    expect(turning.aim).toBeUndefined();
    expect(turning.turn).toBe(0.4);
  });

  it('fires from A and the right trigger value while preserving keyboard fire', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    poll(adapter, [pad]);
    adapter.readCommand(0, neutral());

    const fireButton = pad.buttons[0];
    expect(fireButton).toBeDefined();
    if (fireButton === undefined) {
      return;
    }
    fireButton.pressed = true;
    expect(adapter.readCommand(0, neutral()).fire).toBe(true);

    fireButton.pressed = false;
    const trigger = pad.buttons[7];
    expect(trigger).toBeDefined();
    if (trigger === undefined) {
      return;
    }
    trigger.value = 0.4;
    expect(adapter.readCommand(0, neutral()).fire).toBe(true);

    trigger.value = 0;
    expect(adapter.readCommand(0, { x: 0, y: 0, turn: 0, fire: true }).fire).toBe(true);
  });

  it('maps the X button to the alt command and preserves keyboard alt', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    poll(adapter, [pad]);
    adapter.readCommand(0, neutral());

    const altButton = pad.buttons[2];
    expect(altButton).toBeDefined();
    if (altButton === undefined) {
      return;
    }

    altButton.pressed = true;
    expect(adapter.readCommand(0, neutral()).alt).toBe(true);

    altButton.pressed = false;
    expect(adapter.readCommand(0, { ...neutral(), alt: true }).alt).toBe(true);
  });

  it('maps B and LT to cancel while preserving alt', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    poll(adapter, [pad]);
    adapter.readCommand(0, neutral());

    press(pad, 1, true);
    expect(adapter.readCommand(0, neutral()).cancel).toBe(true);
    press(pad, 1, false);
    expect(adapter.readCommand(0, neutral()).cancel).toBeUndefined();

    press(pad, 6, true);
    expect(adapter.readCommand(0, neutral()).cancel).toBe(true);
    press(pad, 6, false);

    const trigger = pad.buttons[6];
    expect(trigger).toBeDefined();
    if (trigger === undefined) return;
    trigger.value = 0.4;
    expect(adapter.readCommand(0, neutral()).cancel).toBe(true);
    trigger.value = 0;

    press(pad, 2, true);
    const alt = adapter.readCommand(0, neutral());
    expect(alt.alt).toBe(true);
    expect(alt.cancel).toBeUndefined();
  });

  it('treats Start as an edge and ignores a held button', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    const pauses: string[] = [];
    poll(adapter, [pad], pauses);

    const start = pad.buttons[9];
    expect(start).toBeDefined();
    if (start === undefined) {
      return;
    }

    start.pressed = true;
    poll(adapter, [pad], pauses);
    poll(adapter, [pad], pauses);
    expect(pauses).toHaveLength(1);

    start.pressed = false;
    poll(adapter, [pad], pauses);
    start.pressed = true;
    poll(adapter, [pad], pauses);
    expect(pauses).toHaveLength(2);
  });

  it('drops assignments and Start state on disconnect', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    const pauses: string[] = [];
    poll(adapter, [pad], pauses);

    const start = pad.buttons[9];
    expect(start).toBeDefined();
    if (start === undefined) {
      return;
    }
    start.pressed = true;
    poll(adapter, [pad], pauses);
    expect(pauses).toHaveLength(1);

    pad.connected = false;
    poll(adapter, [pad], pauses);
    expect(adapter.assigned).toEqual([]);

    pad.connected = true;
    start.pressed = true;
    poll(adapter, [pad], pauses);
    expect(pauses).toHaveLength(2);
    expect(adapter.assigned).toHaveLength(1);
  });

  it('assigns only the first pad in solo and re-arms after clear', () => {
    const adapter = new GamepadAdapter();
    const first = makePad(0);
    const second = makePad(1);
    adapter.poll('solo', source([first, second]), { onPause: () => undefined });
    expect(adapter.assigned).toHaveLength(1);

    adapter.clear();
    first.axes[0] = 0.9;
    expect(adapter.readCommand(0, neutral())).toEqual(neutral());
    first.axes[0] = 0;
    adapter.readCommand(0, neutral());
    first.axes[0] = 0.9;
    expect(adapter.readCommand(0, neutral()).x).toBeGreaterThan(0);
  });

  it('survives a throwing gamepad source', () => {
    const adapter = new GamepadAdapter();
    const failing: GamepadSource = {
      getGamepads: () => {
        throw new Error('blocked');
      },
    };
    expect(() => {
      adapter.poll('coop', failing, { onPause: () => undefined });
    }).not.toThrow();
    expect(adapter.assigned).toEqual([]);
  });

  it('keeps the browser Gamepad shape structurally compatible', () => {
    const pad: GamepadLike = makePad();
    expect(pad.connected).toBe(true);
    expect(pad.buttons).toHaveLength(17);
  });

  it('navigates menus on d-pad edges and repeats after 250 ms', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    const log = menuLog();
    pollMenu(adapter, [pad], log, 0);

    press(pad, 13, true);
    pollMenu(adapter, [pad], log, 100);
    expect(log.directions).toEqual(['down']);

    pollMenu(adapter, [pad], log, 349);
    expect(log.directions).toEqual(['down']);

    pollMenu(adapter, [pad], log, 350);
    expect(log.directions).toEqual(['down', 'down']);

    pollMenu(adapter, [pad], log, 500);
    expect(log.directions).toEqual(['down', 'down']);

    press(pad, 13, false);
    pollMenu(adapter, [pad], log, 600);
    press(pad, 13, true);
    pollMenu(adapter, [pad], log, 700);
    expect(log.directions).toEqual(['down', 'down', 'down']);
  });

  it('re-arms a held menu direction after input is cleared', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    const log = menuLog();
    pollMenu(adapter, [pad], log, 0);

    press(pad, 13, true);
    pollMenu(adapter, [pad], log, 10);
    expect(log.directions).toEqual(['down']);

    adapter.clear();
    pollMenu(adapter, [pad], log, 20);
    expect(log.directions).toEqual(['down', 'down']);

    pollMenu(adapter, [pad], log, 100);
    expect(log.directions).toEqual(['down', 'down']);
  });

  it('reads the left stick only past the 0.5 menu threshold', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    const log = menuLog();
    pollMenu(adapter, [pad], log, 0);

    pad.axes[1] = 0.5;
    pollMenu(adapter, [pad], log, 10);
    expect(log.directions).toEqual([]);

    pad.axes[1] = 0.6;
    pollMenu(adapter, [pad], log, 20);
    expect(log.directions).toEqual(['down']);

    pad.axes[1] = 0;
    pollMenu(adapter, [pad], log, 30);
    pad.axes[0] = -0.6;
    pollMenu(adapter, [pad], log, 40);
    expect(log.directions).toEqual(['down', 'left']);
  });

  it('confirms with A and backs with B only on edges while menus are active', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    const log = menuLog();
    log.active = false;

    press(pad, 0, true);
    pollMenu(adapter, [pad], log, 0);
    expect(log.confirms).toBe(0);

    log.active = true;
    pollMenu(adapter, [pad], log, 10);
    expect(log.confirms).toBe(0);

    press(pad, 0, false);
    pollMenu(adapter, [pad], log, 20);
    press(pad, 0, true);
    pollMenu(adapter, [pad], log, 30);
    pollMenu(adapter, [pad], log, 40);
    expect(log.confirms).toBe(1);

    press(pad, 1, true);
    pollMenu(adapter, [pad], log, 50);
    pollMenu(adapter, [pad], log, 60);
    expect(log.backs).toBe(1);
  });

  it('ignores menu navigation on unassigned pads and while playing', () => {
    const adapter = new GamepadAdapter();
    const first = makePad(0);
    const second = makePad(1);
    const log = menuLog();
    pollMenu(adapter, [first, second], log, 0, 'solo');

    press(second, 13, true);
    pollMenu(adapter, [first, second], log, 10, 'solo');
    expect(log.directions).toEqual([]);

    press(first, 13, true);
    pollMenu(adapter, [first, second], log, 20, 'solo');
    expect(log.directions).toEqual(['down']);

    log.active = false;
    pollMenu(adapter, [first, second], log, 300, 'solo');
    pollMenu(adapter, [first, second], log, 400, 'solo');
    expect(log.directions).toEqual(['down']);
  });
});
