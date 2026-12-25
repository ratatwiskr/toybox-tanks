import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import {
  CONTROL_PROFILES_KEY,
  bindingLabel,
  conflictsFor,
  cycleDevice,
  cycleMovementScheme,
  defaultControlProfiles,
  deviceLabel,
  keyboardHint,
  loadControlProfiles,
  normalizeControlProfiles,
  profileFor,
  removeActionBinding,
  resetAllControls,
  resetPlayerControls,
  saveControlProfiles,
  setActionBinding,
  setProfileDeadzone,
  setProfileTriggerThreshold,
} from '../../src/input/bindings';
import { GamepadAdapter } from '../../src/input/gamepad';
import { KeyboardAdapter } from '../../src/input/keyboard';
import { applyMovementScheme, gamepadSlot } from '../../src/input/routing';
import type { Command } from '../../src/sim/types';
import { advanceWorld } from '../../src/presentation/body-heading';
import { createEmptyWorld, createTank } from '../../src/sim/world';

const IDLE: Command = { x: 0, y: 0, turn: 0, fire: false };

function neutral(): Command {
  return { x: 0, y: 0, turn: 0, fire: false };
}

interface FakeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  readonly data: Map<string, string>;
}

function fakeStorage(initial?: string): FakeStorage {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(CONTROL_PROFILES_KEY, initial);
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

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
    id: `Pad ${String(index + 1)}`,
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
}

function openWorld(firstChassis: 'striker' | 'mortar' | 'bulwark' | 'decoy' = 'striker') {
  const world = createEmptyWorld('coop');
  world.players = [
    createTank('p1', 'player', 480, 270, null, firstChassis),
    createTank('p2', 'player', 240, 270),
  ];
  const sentry = createTank('s0', 'enemy', 900, 60);
  sentry.cooldown = 1000;
  world.enemies = [sentry];
  return world;
}

function player(world: ReturnType<typeof openWorld>, index: number) {
  const tank = world.players[index];
  if (tank === undefined) {
    throw new Error(`Player ${String(index)} missing`);
  }
  return tank;
}

function button(pad: MutablePad, index: number) {
  const target = pad.buttons[index];
  if (target === undefined) {
    throw new Error(`Pad button ${String(index)} missing`);
  }
  return target;
}

describe('control profile defaults and storage', () => {
  it('preserves the legacy keyboard and gamepad defaults', () => {
    const profiles = defaultControlProfiles();
    expect(keyboardHint(profiles.p1)).toBe('WASD · Q/E · F');
    expect(keyboardHint(profiles.p2)).toBe('Arrows · ,/. · Enter');
    expect(profiles.p1.movementScheme).toBe('directional');
    expect(profiles.p2.movementScheme).toBe('directional');
    expect(profiles.swapPads).toBe(false);
    expect(profiles.p1.moveStick.deadzone).toBe(CONFIG.stickDeadzone);
    expect(profiles.p1.triggerThreshold).toBe(0.3);
    expect(profiles.p1.actions.fire.map(bindingLabel)).toEqual(['F', 'A', 'RT']);
    expect(profiles.p2.actions.cancel.map(bindingLabel)).toEqual(['R Shift', 'B', 'LT']);
    expect(conflictsFor(profiles)).toEqual([]);
  });

  it('defaults keyboard cancel keys for both players', () => {
    const profiles = defaultControlProfiles();
    expect(profiles.p1.actions.cancel).toContainEqual({ kind: 'key', code: 'KeyC' });
    expect(profiles.p2.actions.cancel).toContainEqual({ kind: 'key', code: 'ShiftRight' });
  });

  it('falls back to defaults for corrupt, missing, and invalid storage', () => {
    expect(loadControlProfiles(fakeStorage())).toEqual(defaultControlProfiles());
    expect(loadControlProfiles(fakeStorage('{not json'))).toEqual(defaultControlProfiles());
    expect(loadControlProfiles(fakeStorage('null'))).toEqual(defaultControlProfiles());
    expect(
      loadControlProfiles({
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => undefined,
      }),
    ).toEqual(defaultControlProfiles());

    const broken = normalizeControlProfiles({
      version: 99,
      swapPads: 'yes',
      p1: {
        device: 'telepathy',
        movementScheme: 'hover',
        gamepadSlot: 4,
        triggerThreshold: 9,
        actions: {
          up: [
            { kind: 'key', code: '' },
            { kind: 'padButton', index: 99 },
          ],
          fire: [
            { kind: 'key', code: 'KeyF' },
            { kind: 'key', code: 'KeyF' },
          ],
        },
        moveStick: { xAxis: -1, yAxis: 12, invertX: 'no', deadzone: 5 },
      },
    });
    const defaults = defaultControlProfiles();
    expect(broken.version).toBe(1);
    expect(broken.swapPads).toBe(false);
    expect(broken.p1.device).toBe('both');
    expect(broken.p1.movementScheme).toBe('directional');
    expect(broken.p1.gamepadSlot).toBeNull();
    expect(broken.p1.triggerThreshold).toBe(0.9);
    expect(broken.p1.actions.up).toEqual(defaults.p1.actions.up);
    expect(broken.p1.actions.fire).toEqual([{ kind: 'key', code: 'KeyF' }]);
    expect(broken.p1.moveStick.xAxis).toBe(0);
    expect(broken.p1.moveStick.yAxis).toBe(1);
    expect(broken.p1.moveStick.deadzone).toBe(0.6);
    expect(broken.p2).toEqual(defaults.p2);
  });

  it('loads and saves through injected storage and tolerates write failures', () => {
    const storage = fakeStorage();
    const profiles = setActionBinding(
      defaultControlProfiles(),
      0,
      'fire',
      { kind: 'key', code: 'Space' },
      null,
    );
    saveControlProfiles(profiles, storage);
    expect(loadControlProfiles(storage)).toEqual(profiles);
    expect(() => {
      saveControlProfiles(profiles, {
        getItem: () => null,
        setItem: () => {
          throw new Error('quota');
        },
      });
    }).not.toThrow();
  });

  it('supports multiple bindings, replace, remove, reset, and clamping', () => {
    let profiles = defaultControlProfiles();
    profiles = setActionBinding(profiles, 0, 'fire', { kind: 'key', code: 'Space' }, null);
    expect(profileFor(profiles, 0).actions.fire.filter((b) => b.kind === 'key')).toEqual([
      { kind: 'key', code: 'KeyF' },
      { kind: 'key', code: 'Space' },
    ]);
    // Duplicate appends are ignored; replace overwrites the slot.
    profiles = setActionBinding(profiles, 0, 'fire', { kind: 'key', code: 'Space' }, null);
    expect(profileFor(profiles, 0).actions.fire).toHaveLength(4);
    profiles = setActionBinding(profiles, 0, 'fire', { kind: 'key', code: 'KeyJ' }, 0);
    expect(profileFor(profiles, 0).actions.fire[0]).toEqual({ kind: 'key', code: 'KeyJ' });
    profiles = removeActionBinding(profiles, 0, 'fire', 0);
    expect(profileFor(profiles, 0).actions.fire[0]).toEqual({ kind: 'padButton', index: 0 });
    expect(profileFor(profiles, 0).actions.fire).toContainEqual({ kind: 'key', code: 'Space' });

    profiles = setProfileDeadzone(profiles, 0, 0.999);
    expect(profileFor(profiles, 0).moveStick.deadzone).toBe(0.6);
    expect(profileFor(profiles, 0).aimStick.deadzone).toBe(0.6);
    profiles = setProfileDeadzone(profiles, 0, -1);
    expect(profileFor(profiles, 0).moveStick.deadzone).toBe(0.05);
    profiles = setProfileTriggerThreshold(profiles, 1, 0.01);
    expect(profileFor(profiles, 1).triggerThreshold).toBe(0.1);

    profiles = resetPlayerControls(profiles, 0);
    expect(profileFor(profiles, 0)).toEqual(defaultControlProfiles().p1);
    expect(profileFor(profiles, 1).triggerThreshold).toBe(0.1);
    expect(resetAllControls()).toEqual(defaultControlProfiles());
    expect(cycleDevice('both')).toBe('keyboard');
    expect(cycleDevice('keyboard')).toBe('gamepad');
    expect(cycleDevice('gamepad')).toBe('both');
    expect(cycleMovementScheme('directional')).toBe('tank');
    expect(cycleMovementScheme('tank')).toBe('directional');
    expect(deviceLabel('keyboard')).toBe('Keyboard only');
  });

  it('surfaces same-player, cross-player, and system-key conflicts', () => {
    let profiles = defaultControlProfiles();
    profiles = setActionBinding(profiles, 0, 'fire', { kind: 'key', code: 'KeyW' }, null);
    profiles = setActionBinding(profiles, 1, 'up', { kind: 'key', code: 'KeyA' }, null);
    profiles = setActionBinding(profiles, 0, 'alt', { kind: 'key', code: 'Escape' }, null);
    const messages = conflictsFor(profiles).map((conflict) => conflict.message);
    expect(
      messages.some(
        (message) => message.includes('P1 Fire') && message.includes('P1 Drive forward'),
      ),
    ).toBe(true);
    expect(
      messages.some((message) => message.includes('P2 Drive forward') && message.includes('P1')),
    ).toBe(true);
    expect(messages.some((message) => message.includes('reserved system key'))).toBe(true);
  });
});

describe('input routing', () => {
  it('swaps gamepad slots only for two-pad co-op', () => {
    expect(gamepadSlot(0, 'coop', false, true)).toBe(1);
    expect(gamepadSlot(1, 'coop', false, true)).toBe(0);
    expect(gamepadSlot(0, 'coop', true, true)).toBeNull();
    expect(gamepadSlot(1, 'coop', true, true)).toBe(0);
    expect(gamepadSlot(0, 'solo', false, true)).toBe(0);
  });

  it('adds explicit tank drive intent only for the tank scheme', () => {
    const move: Command = { x: 0, y: -1, turn: 0, fire: false };
    expect(applyMovementScheme(move, 'directional')).toEqual(move);
    expect(applyMovementScheme(move, 'tank')).toEqual({
      ...move,
      drive: { throttle: 1, steer: 0 },
    });
  });
});

describe('profile-driven keyboard adapter', () => {
  it('maps keyboard cancel and applies remapped bindings immediately', () => {
    const adapter = new KeyboardAdapter();
    expect(adapter.readCommand(0).cancel).toBeUndefined();
    adapter.held.add('KeyC');
    expect(adapter.readCommand(0).cancel).toBe(true);
    adapter.held.clear();
    adapter.held.add('ShiftRight');
    expect(adapter.readCommand(1).cancel).toBe(true);

    let profiles = defaultControlProfiles();
    profiles = setActionBinding(profiles, 0, 'fire', { kind: 'key', code: 'KeyJ' }, 0);
    profiles = setActionBinding(profiles, 0, 'up', { kind: 'key', code: 'KeyI' }, 0);
    adapter.setProfiles(profiles);
    adapter.held.clear();
    adapter.held.add('KeyJ');
    adapter.held.add('KeyI');
    const command = adapter.readCommand(0);
    expect(command.fire).toBe(true);
    expect(command.y).toBe(-1);
  });

  it('honors gamepad-only device mode and keeps neutral for missing players', () => {
    const adapter = new KeyboardAdapter();
    const profiles = {
      ...defaultControlProfiles(),
      p1: { ...defaultControlProfiles().p1, device: 'gamepad' as const },
    };
    adapter.setProfiles(profiles);
    adapter.held.add('KeyW');
    adapter.held.add('KeyF');
    expect(adapter.readCommand(0)).toEqual(neutral());
    expect(adapter.readCommand(5)).toEqual(neutral());
  });
});

describe('profile-driven gamepad adapter', () => {
  function poll(adapter: GamepadAdapter, pad: MutablePad): void {
    adapter.poll('coop', { getGamepads: () => [pad] }, { onPause: () => undefined });
  }

  it('reads remapped gamepad buttons, D-pad movement, and trigger threshold', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    let profiles = defaultControlProfiles();
    profiles = setActionBinding(profiles, 0, 'fire', { kind: 'padButton', index: 2 }, null);
    profiles = setActionBinding(profiles, 0, 'up', { kind: 'padButton', index: 12 }, null);
    profiles = setProfileTriggerThreshold(profiles, 0, 0.6);
    adapter.setProfiles(profiles);
    poll(adapter, pad);
    adapter.readCommand(0, neutral());

    button(pad, 2).pressed = true;
    expect(adapter.readCommand(0, neutral()).fire).toBe(true);
    button(pad, 2).pressed = false;

    button(pad, 12).pressed = true;
    expect(adapter.readCommand(0, neutral()).y).toBe(-1);
    button(pad, 12).pressed = false;

    button(pad, 7).value = 0.5;
    expect(adapter.readCommand(0, neutral()).fire).toBe(false);
    button(pad, 7).value = 0.7;
    expect(adapter.readCommand(0, neutral()).fire).toBe(true);
  });

  it('uses per-player deadzone and honors keyboard-only device mode', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    let profiles = setProfileDeadzone(defaultControlProfiles(), 0, 0.5);
    adapter.setProfiles(profiles);
    poll(adapter, pad);
    adapter.readCommand(0, neutral());
    pad.axes[0] = 0.4;
    expect(adapter.readCommand(0, neutral()).x).toBe(0);
    pad.axes[0] = 0.75;
    expect(adapter.readCommand(0, neutral()).x).toBeGreaterThan(0);

    profiles = {
      ...profiles,
      p1: { ...profiles.p1, device: 'keyboard' },
    };
    adapter.setProfiles(profiles);
    const keyboard: Command = { x: 1, y: 0, turn: 0, fire: true };
    expect(adapter.readCommand(0, keyboard)).toEqual(keyboard);
  });

  it('captures the first new pad button edge while suppressing menu and pause', () => {
    const adapter = new GamepadAdapter();
    const pad = makePad();
    const captured: string[] = [];
    const events: string[] = [];
    let capturing = true;
    const callbacks = {
      onPause: () => events.push('pause'),
      isMenuActive: () => true,
      onMenuConfirm: () => events.push('confirm'),
      onMenuBack: () => events.push('back'),
      isCapturing: () => capturing,
      onCapture: (binding: { kind: string; index?: number }) => {
        captured.push(`${binding.kind}:${String(binding.index)}`);
        capturing = false;
      },
    };
    // A button already held when capture opens is the baseline and is ignored.
    button(pad, 0).pressed = true;
    adapter.poll('coop', { getGamepads: () => [pad] }, callbacks, 0);
    expect(captured).toEqual([]);
    button(pad, 0).pressed = false;
    adapter.poll('coop', { getGamepads: () => [pad] }, callbacks, 10);
    button(pad, 2).pressed = true;
    adapter.poll('coop', { getGamepads: () => [pad] }, callbacks, 20);
    expect(captured).toEqual(['padButton:2']);
    expect(events).toEqual([]);
  });
});

describe('tank movement scheme simulation', () => {
  it('keeps directional movement unchanged when drive is absent', () => {
    const world = openWorld();
    const tank = player(world, 0);
    advanceWorld(world, CONFIG.fixedStep, [{ x: -1, y: 0, turn: 0, fire: false }, IDLE]);
    expect(tank.x).toBeLessThan(480);
    expect(tank.hullAngle).toBeCloseTo(Math.PI, 9);
  });

  it('moves along the hull and keeps the turret hull-relative while steering', () => {
    const world = openWorld();
    const tank = player(world, 0);
    const startAngle = tank.angle;
    const startHull = tank.hullAngle;
    // Reverse onto the up-facing hull: move up, then steer right.
    advanceWorld(world, CONFIG.fixedStep, [{ ...IDLE, drive: { throttle: 1, steer: 0 } }, IDLE]);
    expect(tank.y).toBeLessThan(270);
    expect(tank.x).toBeCloseTo(480, 9);
    expect(tank.hullAngle).toBeCloseTo(startHull, 9);
    expect(tank.angle).toBeCloseTo(startAngle, 9);

    const steps = 30;
    for (let tick = 0; tick < steps; tick += 1) {
      advanceWorld(world, CONFIG.fixedStep, [{ ...IDLE, drive: { throttle: 0, steer: 1 } }, IDLE]);
    }
    const expectedDelta = CONFIG.hullTurnSpeed * CONFIG.fixedStep * steps;
    expect(tank.hullAngle).toBeCloseTo(startHull + expectedDelta, 9);
    expect(tank.angle).toBeCloseTo(startAngle + expectedDelta, 9);
    // Reverse does not flip the hull.
    advanceWorld(world, CONFIG.fixedStep, [{ ...IDLE, drive: { throttle: -1, steer: 0 } }, IDLE]);
    expect(tank.hullAngle).toBeCloseTo(startHull + expectedDelta, 9);
  });

  it('adds independent turret turn and absolute aim on top of hull rotation', () => {
    const world = openWorld();
    const tank = player(world, 0);
    advanceWorld(world, CONFIG.fixedStep, [
      { ...IDLE, turn: 1, drive: { throttle: 0, steer: 1 } },
      IDLE,
    ]);
    const hullDelta = tank.hullAngle - -Math.PI / 2;
    expect(hullDelta).toBeGreaterThan(0);
    const expected = -Math.PI / 2 + hullDelta + CONFIG.turretRotationSpeed * CONFIG.fixedStep;
    expect(tank.angle).toBeCloseTo(expected, 9);

    advanceWorld(world, CONFIG.fixedStep, [
      { ...IDLE, aim: 0, drive: { throttle: 0, steer: 1 } },
      IDLE,
    ]);
    expect(tank.angle).toBeCloseTo(0, 9);
  });

  it('keeps tank steering deterministic across identical sequences', () => {
    const run = (): { x: number; y: number; hullAngle: number; angle: number } => {
      const world = openWorld();
      const tank = player(world, 0);
      const commands: Command[] = [
        { ...IDLE, drive: { throttle: 1, steer: 0.4 } },
        { ...IDLE, drive: { throttle: 0.5, steer: -0.2 } },
      ];
      for (let tick = 0; tick < 40; tick += 1) {
        advanceWorld(world, CONFIG.fixedStep, [commands[tick % 2] ?? IDLE, IDLE]);
      }
      return { x: tank.x, y: tank.y, hullAngle: tank.hullAngle, angle: tank.angle };
    };
    expect(run()).toEqual(run());
  });

  it('blocks Mortar aim and cancels charge while tank-driving, but lets Decoy steer', () => {
    const world = openWorld('mortar');
    const mortar = player(world, 0);
    mortar.angle = -Math.PI / 2;
    advanceWorld(world, CONFIG.fixedStep, [
      { ...IDLE, aim: 0, drive: { throttle: 1, steer: 0 } },
      IDLE,
    ]);
    expect(mortar.angle).toBeCloseTo(-Math.PI / 2, 9);
    expect(mortar.y).toBeLessThan(270);

    const decoyWorld = openWorld('decoy');
    const decoy = player(decoyWorld, 0);
    advanceWorld(decoyWorld, CONFIG.fixedStep, [
      { ...IDLE, drive: { throttle: 1, steer: 1 } },
      IDLE,
    ]);
    expect(decoy.hullAngle).toBeGreaterThan(-Math.PI / 2);
    expect(decoy.x).not.toBe(480);
  });

  it('turns a Bulwark hull and bumper facing with tank steering', () => {
    const world = openWorld('bulwark');
    const bulwark = player(world, 0);
    bulwark.hullAngle = 0;
    advanceWorld(world, CONFIG.fixedStep, [{ ...IDLE, drive: { throttle: 0, steer: 1 } }, IDLE]);
    expect(bulwark.hullAngle).toBeCloseTo(CONFIG.hullTurnSpeed * CONFIG.fixedStep, 9);
  });
});
