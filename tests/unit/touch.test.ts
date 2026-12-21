import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import {
  TouchAdapter,
  TOUCH_HOLD_FIRE_START_DEFAULT,
  TOUCH_STICK_RADIUS,
  TOUCH_TAP_DURATION,
} from '../../src/input/touch';
import type { Command } from '../../src/sim/types';
import { createWorld, stepWorld } from '../../src/sim/world';

function neutral(): Command {
  return { x: 0, y: 0, turn: 0, fire: false };
}

describe('experimental solo touch gesture adapter', () => {
  it('preserves other input when no touch channel is engaged', () => {
    const adapter = new TouchAdapter();
    const fallback = { x: 0.4, y: -0.2, turn: 0, fire: true, aim: 1.2 };
    expect(adapter.readCommand(fallback)).toEqual(fallback);
  });

  it('clamps diagonal movement and applies the existing stick deadzone', () => {
    const adapter = new TouchAdapter();
    adapter.begin('move', 1, 0, 0, 50, 0);
    adapter.move(1, 100, 100);
    const command = adapter.readCommand(neutral());
    expect(Math.hypot(command.x, command.y)).toBeCloseTo(1, 10);
    expect(command.x).toBeCloseTo(command.y, 10);

    adapter.move(1, 2, 2);
    expect(adapter.readCommand(neutral())).toEqual(neutral());
    adapter.end(1, 2, 2, 100);
    expect(adapter.readCommand(neutral())).toEqual(neutral());
  });

  it('owns one pointer per zone and never steals an occupied channel', () => {
    const adapter = new TouchAdapter();
    expect(adapter.begin('move', 1, 50, 0, 50, 0)).toBe(true);
    expect(adapter.begin('move', 2, -50, 0, 50, 0)).toBe(false);
    expect(adapter.begin('aim', 1, 0, 0, 50, 0)).toBe(false);
    expect(adapter.begin('aim', 2, 0, 0, 50, 0)).toBe(true);
    adapter.move(2, 0, -35);
    const command = adapter.readCommand(neutral());
    expect(command.x).toBeCloseTo(1, 10);
    expect(command.aim).toBeCloseTo(-Math.PI / 2, 10);
    expect(command.fire).toBe(false);

    adapter.end(1, 50, 0, 100);
    const released = adapter.readCommand(neutral());
    expect(released.x).toBe(0);
    expect(released.aim).toBeCloseTo(-Math.PI / 2, 10);
  });

  it('starts a floating aim stick at its pointer and hold-fires past the configured threshold', () => {
    const adapter = new TouchAdapter();
    const atThreshold = TOUCH_STICK_RADIUS * TOUCH_HOLD_FIRE_START_DEFAULT;
    expect(adapter.begin('aim', 1, 0, 0, TOUCH_STICK_RADIUS, 0)).toBe(true);
    adapter.move(1, atThreshold - 0.01, 0);
    const below = adapter.readCommand(neutral());
    expect(below.fire).toBe(false);
    expect(below.aim).toBe(0);

    adapter.move(1, atThreshold, 0);
    expect(adapter.readCommand(neutral()).fire).toBe(false);

    adapter.move(1, atThreshold + 0.1, 0);
    expect(adapter.readCommand(neutral()).fire).toBe(true);
  });

  it('uses hysteresis so hold-fire does not chatter at the boundary', () => {
    const adapter = new TouchAdapter();
    const start = TOUCH_STICK_RADIUS * TOUCH_HOLD_FIRE_START_DEFAULT;
    const stop = TOUCH_STICK_RADIUS * (TOUCH_HOLD_FIRE_START_DEFAULT - 0.15);
    adapter.begin('aim', 1, 0, 0, TOUCH_STICK_RADIUS, 0);
    adapter.move(1, start + 1, 0);
    expect(adapter.readCommand(neutral()).fire).toBe(true);

    adapter.move(1, start - 1, 0);
    expect(adapter.readCommand(neutral()).fire).toBe(true);

    adapter.move(1, stop - 1, 0);
    expect(adapter.readCommand(neutral()).fire).toBe(false);
  });

  it('can disable hold-fire while keeping tap fire and aim', () => {
    const adapter = new TouchAdapter();
    adapter.setHoldFireConfig({ holdFire: false });
    adapter.begin('aim', 1, 0, 0, TOUCH_STICK_RADIUS, 0);
    adapter.move(1, TOUCH_STICK_RADIUS, 0);
    expect(adapter.readCommand(neutral())).toEqual({ ...neutral(), aim: 0, fire: false });

    adapter.end(1, TOUCH_STICK_RADIUS, 0, 100);
    expect(adapter.readCommand(neutral())).toEqual({ ...neutral(), fire: false });

    adapter.begin('aim', 2, 0, 0, TOUCH_STICK_RADIUS, 200);
    adapter.end(2, 1, -1, 250);
    expect(adapter.readCommand(neutral())).toEqual({ ...neutral(), fire: true });
  });

  it('clamps invalid hold-fire config values', () => {
    const adapter = new TouchAdapter();
    adapter.setHoldFireConfig({ holdFireStart: 2 });
    expect(adapter.holdFireConfig()).toEqual({ holdFire: true, holdFireStart: 1 });

    adapter.setHoldFireConfig({ holdFireStart: 0.1 });
    expect(adapter.holdFireConfig()).toEqual({ holdFire: true, holdFireStart: 0.5 });

    adapter.setHoldFireConfig({ holdFireStart: Number.NaN });
    expect(adapter.holdFireConfig().holdFireStart).toBe(TOUCH_HOLD_FIRE_START_DEFAULT);
  });

  it('reports hold-firing immediately after move crosses threshold (before readCommand)', () => {
    const adapter = new TouchAdapter();
    adapter.begin('aim', 1, 0, 0, TOUCH_STICK_RADIUS, 0);
    adapter.move(1, 50, 0); // > 0.85 * 56
    expect(adapter.isHoldFiring()).toBe(true);

    adapter.move(1, 10, 0); // below stop threshold
    expect(adapter.isHoldFiring()).toBe(false);
  });

  it('hold-fires while deflected and stops firing on release', () => {
    const adapter = new TouchAdapter();
    adapter.begin('aim', 1, 0, 0, TOUCH_STICK_RADIUS, 0);
    adapter.move(1, TOUCH_STICK_RADIUS, 0);
    expect(adapter.readCommand(neutral())).toEqual({ ...neutral(), aim: 0, fire: true });
    expect(adapter.readCommand(neutral()).fire).toBe(true);
    adapter.end(1, TOUCH_STICK_RADIUS, 0, 100);
    const released = adapter.readCommand(neutral());
    expect(released).toEqual(neutral());
  });

  it('clears hold-fire state on cancel and clear', () => {
    const adapter = new TouchAdapter();
    adapter.begin('aim', 1, 0, 0, TOUCH_STICK_RADIUS, 0);
    adapter.move(1, TOUCH_STICK_RADIUS, 0);
    expect(adapter.readCommand(neutral()).fire).toBe(true);
    adapter.cancel(1);
    expect(adapter.readCommand(neutral()).fire).toBe(false);

    adapter.begin('aim', 2, 0, 0, TOUCH_STICK_RADIUS, 0);
    adapter.move(2, TOUCH_STICK_RADIUS, 0);
    expect(adapter.readCommand(neutral()).fire).toBe(true);
    adapter.clear();
    expect(adapter.readCommand(neutral()).fire).toBe(false);
  });

  it('never converts a drag back into a tap after returning to its origin', () => {
    const adapter = new TouchAdapter();
    adapter.begin('aim', 1, 0, 0, 50, 0);
    adapter.move(1, 40, 0);
    adapter.move(1, 0, 0);
    adapter.end(1, 0, 0, 100);
    expect(adapter.readCommand(neutral()).fire).toBe(false);
  });

  it('checks release displacement even if no move event arrived', () => {
    const adapter = new TouchAdapter();
    adapter.begin('aim', 1, 0, 0, 50, 0);
    adapter.end(1, 40, 0, 100);
    expect(adapter.readCommand(neutral()).fire).toBe(false);
  });

  it('preserves a generic cancel command from the fallback adapter', () => {
    const adapter = new TouchAdapter();
    adapter.begin('aim', 1, 0, 0, TOUCH_STICK_RADIUS, 0);
    adapter.move(1, TOUCH_STICK_RADIUS, 0);
    const command = adapter.readCommand({ ...neutral(), cancel: true });
    expect(command.cancel).toBe(true);
    expect(command.fire).toBe(true);
  });

  it('keeps a secondary tap for the next tick and clears it once', () => {
    const adapter = new TouchAdapter();
    adapter.pressAlt();
    adapter.releaseAlt();
    expect(adapter.readCommand(neutral()).alt).toBe(true);
    expect(adapter.readCommand(neutral()).alt).toBeUndefined();
  });

  it('holds the secondary input across ticks until release', () => {
    const adapter = new TouchAdapter();
    adapter.pressAlt();
    expect(adapter.readCommand(neutral()).alt).toBe(true);
    expect(adapter.readCommand(neutral()).alt).toBe(true);
    adapter.releaseAlt();
    expect(adapter.readCommand(neutral()).alt).toBeUndefined();
  });

  it('clears a pending secondary press without disturbing fallback intent', () => {
    const adapter = new TouchAdapter();
    adapter.pressAlt();
    adapter.clear();
    expect(adapter.readCommand(neutral()).alt).toBeUndefined();
    expect(adapter.readCommand({ ...neutral(), alt: true }).alt).toBe(true);
  });

  it('fires a short tap exactly once without changing aim', () => {
    const adapter = new TouchAdapter();
    adapter.begin('aim', 1, 0, 0, TOUCH_STICK_RADIUS, 0);
    expect(adapter.readCommand(neutral())).toEqual(neutral());
    adapter.end(1, 1, -1, 100);
    expect(adapter.readCommand(neutral())).toEqual({ ...neutral(), fire: true });
    expect(adapter.readCommand(neutral())).toEqual(neutral());
  });

  it('does not turn a long stationary hold into firing', () => {
    const adapter = new TouchAdapter();
    adapter.begin('aim', 1, 0, 0, 50, 0);
    adapter.end(1, 0, 0, TOUCH_TAP_DURATION + 1);
    expect(adapter.readCommand(neutral())).toEqual(neutral());
  });

  it('cancels without firing and leaves the other pointer active', () => {
    const adapter = new TouchAdapter();
    adapter.begin('move', 1, 50, 0, 50, 0);
    adapter.begin('aim', 2, 0, 0, 50, 0);
    adapter.cancel(2);
    adapter.end(2, 0, 0, 100);
    const command = adapter.readCommand(neutral());
    expect(command.x).toBeCloseTo(1, 10);
    expect(command.fire).toBe(false);
    expect(command.aim).toBeUndefined();
  });

  it('clears held gestures and pending shots and requires a fresh begin', () => {
    const adapter = new TouchAdapter();
    adapter.begin('move', 1, 0, 0, 50, 0);
    adapter.begin('aim', 2, 0, 0, 50, 0);
    adapter.end(2, 0, 0, 100);
    adapter.clear();
    adapter.move(1, 50, 0);
    adapter.end(1, 50, 0, 200);
    adapter.end(2, 0, 0, 200);
    expect(adapter.readCommand(neutral())).toEqual(neutral());
    expect(adapter.begin('aim', 2, 0, 0, 50, 300)).toBe(true);
    adapter.end(2, 0, 0, 400);
    expect(adapter.readCommand(neutral()).fire).toBe(true);
  });

  it('overrides only engaged channels and restores fallback on release', () => {
    const adapter = new TouchAdapter();
    const fallback = { x: -1, y: 0, turn: 1, fire: false };
    adapter.begin('move', 1, 0, 0, 50, 0);
    expect(adapter.readCommand(fallback)).toEqual({ ...fallback, x: 0 });
    adapter.begin('aim', 2, 0, 0, 200, 0);
    adapter.move(2, 0, 50);
    expect(adapter.readCommand(fallback)).toEqual({
      ...fallback,
      x: 0,
      turn: 0,
      aim: Math.PI / 2,
    });
    adapter.clear();
    expect(adapter.readCommand(fallback)).toEqual(fallback);
  });

  it('retains the actual world angle after release and fires a subsequent tap', () => {
    const adapter = new TouchAdapter();
    const world = createWorld(0, 'solo');
    const player = world.players[0];
    if (player === undefined) {
      throw new Error('Solo player missing');
    }
    adapter.begin('aim', 1, 0, 0, 200, 0);
    adapter.move(1, 50, 0);
    stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral())]);
    const actualAngle = player.angle;
    expect(actualAngle).toBeCloseTo(0, 10); // absolute touch aim snaps instantly
    expect(world.shots).toBe(0);
    adapter.end(1, 50, 0, 100);
    stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral())]);
    expect(player.angle).toBeCloseTo(actualAngle, 10);
    expect(world.shots).toBe(0);

    adapter.begin('aim', 1, -30, -30, 50, 200);
    adapter.end(1, -30, -30, 250);
    stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral())]);
    expect(player.angle).toBeCloseTo(actualAngle, 10);
    expect(world.shots).toBe(1);
    for (let tick = 0; tick < 40; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral())]);
      expect(player.angle).toBeCloseTo(actualAngle, 10);
    }
    expect(world.shots).toBe(1);
  });

  it('discards a cooldown-blocked tap instead of firing it later', () => {
    const adapter = new TouchAdapter();
    const world = createWorld(0, 'solo');
    const player = world.players[0];
    if (player === undefined) {
      throw new Error('Solo player missing');
    }
    player.cooldown = CONFIG.firingCooldown;
    adapter.begin('aim', 1, 0, 0, 50, 0);
    adapter.end(1, 0, 0, 100);
    for (let tick = 0; tick < 40; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral())]);
    }
    expect(world.shots).toBe(0);
  });

  it('lays one mine per secondary press and detonates it on the next press', () => {
    const adapter = new TouchAdapter();
    const world = createWorld(0, 'solo');
    const liveMines = (): number => world.mines.filter((mine) => !mine.dead).length;

    adapter.pressAlt();
    stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral())]);
    stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral())]);
    expect(liveMines()).toBe(1);

    adapter.releaseAlt();
    stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral())]);
    adapter.pressAlt();
    stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral())]);
    expect(liveMines()).toBe(0);
  });
});
