import { expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { TouchAdapter, TOUCH_STICK_RADIUS } from '../../src/input/touch';
import type { Command } from '../../src/sim/types';
import { createEmptyWorld, createTank, shoot, stepWorld } from '../../src/sim/world';

it('consumes a shell-cap rejected tap instead of retrying when a slot becomes free', () => {
  const world = createEmptyWorld('solo');
  const player = createTank('p1', 'player', 200, 300);
  const enemy = createTank('s0', 'enemy', 800, 100);
  enemy.cooldown = 999;
  player.angle = 0;
  world.players = [player];
  world.enemies = [enemy];
  for (let index = 0; index < CONFIG.activeShellLimit; index += 1) {
    player.cooldown = 0;
    expect(shoot(world, player)).toBe(true);
  }
  player.cooldown = 0;
  const adapter = new TouchAdapter();
  const neutral: Command = { x: 0, y: 0, turn: 0, fire: false };
  adapter.begin('aim', 1, 0, 0, 50, 0);
  adapter.end(1, 0, 0, 100);
  stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  expect(world.shots).toBe(CONFIG.activeShellLimit);
  world.shells.length = 0;
  player.cooldown = 0;
  stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  expect(world.shots).toBe(CONFIG.activeShellLimit);
  adapter.begin('aim', 2, 0, 0, 50, 200);
  adapter.end(2, 0, 0, 250);
  stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  expect(world.shots).toBe(CONFIG.activeShellLimit + 1);
  expect(world.shells.map((shell) => shell.owner)).toEqual(['p1']);
});

it('hold-fire still respects the firing cooldown and active shell cap', () => {
  const world = createEmptyWorld('solo');
  const player = createTank('p1', 'player', 200, 300);
  const enemy = createTank('s0', 'enemy', 800, 100);
  enemy.cooldown = 999;
  player.angle = 0;
  world.players = [player];
  world.enemies = [enemy];

  const neutral: Command = { x: 0, y: 0, turn: 0, fire: false };
  const adapter = new TouchAdapter();
  adapter.begin('aim', 1, 0, 0, TOUCH_STICK_RADIUS, 0);
  // 48px > 0.85 * 56px (47.6px), so hold-fire is active at default config.
  adapter.move(1, 48, 0);
  player.cooldown = CONFIG.firingCooldown;
  stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  expect(world.shots).toBe(0);

  // Fill the cap with spaced, stationary shells so they do not cancel each
  // other while the auto-fire keeps requesting shots.
  for (let index = 0; index < CONFIG.activeShellLimit; index += 1) {
    player.cooldown = 0;
    expect(shoot(world, player)).toBe(true);
    const shell = world.shells[world.shells.length - 1];
    if (shell === undefined) throw new Error('Shot shell missing');
    shell.x = 300 + index * 40;
    shell.y = 250;
    shell.vx = 0;
    shell.vy = 0;
  }
  expect(world.shots).toBe(CONFIG.activeShellLimit);
  for (let tick = 0; tick < 10; tick += 1) {
    player.cooldown = 0;
    stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  }
  expect(world.shots).toBe(CONFIG.activeShellLimit);

  world.shells.length = 0;
  player.cooldown = 0;
  stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  expect(world.shots).toBe(CONFIG.activeShellLimit + 1);
});
