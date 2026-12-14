import { expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { TouchAdapter, TOUCH_STICK_RADIUS } from '../../src/input/touch';
import type { Command } from '../../src/sim/types';
import { createEmptyWorld, createTank, stepWorld } from '../../src/sim/world';

it('consumes a magazine-rejected tap instead of retrying when ammo returns', () => {
  const world = createEmptyWorld('solo');
  const player = createTank('p1', 'player', 200, 300);
  const enemy = createTank('s0', 'enemy', 800, 100);
  enemy.cooldown = 999;
  player.angle = 0;
  player.ammo = 0;
  player.ammoRecharge = 0;
  world.players = [player];
  world.enemies = [enemy];

  const adapter = new TouchAdapter();
  const neutral: Command = { x: 0, y: 0, turn: 0, fire: false };
  adapter.begin('aim', 1, 0, 0, 50, 0);
  adapter.end(1, 0, 0, 100);
  stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]); // tap consumed, no ammo
  expect(world.shots).toBe(0);

  // Give ammo back; the old tap must NOT auto-fire.
  player.ammo = CONFIG.magazineSize;
  stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  expect(world.shots).toBe(0);

  // New tap fires.
  adapter.begin('aim', 2, 0, 0, 50, 200);
  adapter.end(2, 0, 0, 250);
  stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  expect(world.shots).toBe(1);
});

it('hold-fire respects cooldown and magazine (no 4-shell cap)', () => {
  const world = createEmptyWorld('solo');
  const player = createTank('p1', 'player', 200, 300);
  const enemy = createTank('s0', 'enemy', 800, 100);
  enemy.cooldown = 999;
  player.angle = 0;
  player.ammo = CONFIG.magazineSize;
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

  // Drain magazine via hold.
  for (let tick = 0; tick < 20; tick += 1) {
    player.cooldown = 0;
    stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  }
  expect(world.shots).toBe(CONFIG.magazineSize);
  expect(player.ammo).toBe(0);

  // No more shots while empty even if held.
  for (let tick = 0; tick < 10; tick += 1) {
    player.cooldown = 0;
    stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  }
  expect(world.shots).toBe(CONFIG.magazineSize);

  // Recharge one shell and it can fire again.
  player.ammo = 1;
  player.cooldown = 0;
  stepWorld(world, CONFIG.fixedStep, [adapter.readCommand(neutral)]);
  expect(world.shots).toBe(CONFIG.magazineSize + 1);
});
