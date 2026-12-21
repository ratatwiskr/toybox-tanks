import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { advanceShell } from '../../src/sim/combat';
import { firstTerrain, hasLineOfSight, moveTank } from '../../src/sim/collision';
import type { Bumper, Shell, SimulationEvent, World } from '../../src/sim/types';
import { createEmptyWorld, createTank, stepWorld } from '../../src/sim/world';

function bumper(x: number, y: number): Bumper {
  return {
    id: `o${String(x)},${String(y)}`,
    x,
    y,
    w: CONFIG.tile,
    h: CONFIG.tile,
    flash: 0,
  };
}

function shell(overrides: Partial<Shell> = {}): Shell {
  return {
    id: 1,
    owner: 'p1',
    faction: 'player',
    x: 180,
    y: 200,
    vx: CONFIG.shellSpeed,
    vy: 0,
    bounces: 0,
    maxBounces: 1,
    bumperBounces: 0,
    age: 1,
    dead: false,
    ...overrides,
  };
}

function bumperWorld(): World {
  const world = createEmptyWorld('solo');
  const player = createTank('p1', 'player', 60, 400);
  const enemy = createTank('s0', 'enemy', 900, 60, 'sentry');
  enemy.cooldown = 999;
  world.players = [player];
  world.enemies = [enemy];
  return world;
}

describe('bouncy rubber bumper prop', () => {
  it('reflects shells without spending wall bounces and flashes the prop', () => {
    const world = bumperWorld();
    const prop = bumper(240, 180);
    world.bumpers = [prop];
    const shot = shell();
    const events: SimulationEvent[] = [];

    advanceShell(world, shot, 200, events);

    expect(shot.dead).toBe(false);
    expect(shot.vx).toBeCloseTo(-CONFIG.shellSpeed, 8);
    expect(shot.vy).toBe(0);
    expect(shot.bounces).toBe(0);
    expect(shot.maxBounces).toBe(1);
    expect(shot.bumperBounces).toBe(1);
    expect(world.bounces).toBe(0);
    expect(prop.flash).toBe(CONFIG.bumperFlashTime);
    expect(events).toContainEqual({ type: 'terrain', kind: 'bounce' });
  });

  it('still reflects zero-bounce Bulwark shells without granting a wall bounce', () => {
    const world = bumperWorld();
    world.bumpers = [bumper(240, 180)];
    const shot = shell({ maxBounces: 0 });

    advanceShell(world, shot, 120);

    expect(shot.dead).toBe(false);
    expect(shot.vx).toBeCloseTo(-CONFIG.shellSpeed, 8);
    expect(shot.bounces).toBe(0);
    expect(shot.maxBounces).toBe(0);
  });

  it('caps consecutive bumper bounces and removes the shell safely', () => {
    const world = bumperWorld();
    world.bumpers = [bumper(200, 180), bumper(300, 180)];
    const shot = shell({ x: 270, y: 200 });

    for (let iteration = 0; iteration < 40 && !shot.dead; iteration += 1) {
      advanceShell(world, shot, 60);
    }

    expect(shot.dead).toBe(true);
    expect(shot.bumperBounces).toBe(CONFIG.bumperBounceLimit);
  });

  it('resets the consecutive bumper count after a wall reflection', () => {
    const world = bumperWorld();
    world.bumpers = [bumper(240, 180)];
    world.walls = [{ x: 120, y: 160, w: 10, h: 80 }];
    const shot = shell({
      x: 180,
      y: 200,
      vx: -CONFIG.shellSpeed,
      vy: 0,
      bumperBounces: CONFIG.bumperBounceLimit,
    });

    advanceShell(world, shot, 80);

    expect(shot.dead).toBe(false);
    expect(shot.vx).toBeCloseTo(CONFIG.shellSpeed, 8);
    expect(shot.bumperBounces).toBe(0);
    expect(shot.bounces).toBe(1);
  });

  it('blocks tank movement and line of sight like other solid terrain', () => {
    const world = bumperWorld();
    world.bumpers = [bumper(180, 180)];
    const tank = createTank('p2', 'player', 120, 200);

    moveTank(world, tank, 100, 0);

    expect(tank.x).toBeCloseTo(180 - CONFIG.tankRadius, 8);
    expect(hasLineOfSight(world, 120, 200, 280, 200)).toBe(false);
    const hit = firstTerrain(world, 120, 200, 200, 0);
    expect(hit?.kind).toBe('bumper');
    expect(hit?.nx).toBe(-1);
  });

  it('decays the bumper flash in fixed steps and freezes while paused', () => {
    const world = bumperWorld();
    const prop = bumper(240, 180);
    prop.flash = CONFIG.bumperFlashTime;
    world.bumpers = [prop];

    stepWorld(world, 0.05, []);
    expect(prop.flash).toBeCloseTo(CONFIG.bumperFlashTime - 0.05, 8);

    world.state = 'paused';
    const before = prop.flash;
    stepWorld(world, 0.05, []);
    expect(prop.flash).toBe(before);
  });
});
