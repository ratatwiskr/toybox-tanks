import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { DECOY, STRIKER } from '../../src/sim/chassis';
import { altWeapon, shoot } from '../../src/sim/combat';
import { updateEnemy } from '../../src/sim/enemies';
import type { Command } from '../../src/sim/types';
import { createEmptyWorld, createTank, stepWorld } from '../../src/sim/world';

const IDLE: Command = { x: 0, y: 0, turn: 0, fire: false };

function quietArena(): ReturnType<typeof createEmptyWorld> {
  const world = createEmptyWorld('coop');
  const sentry = createTank('s0', 'enemy', 840, 460, 'sentry');
  sentry.cooldown = 999;
  world.enemies = [sentry];
  return world;
}

function movementDistance(chassis: 'striker' | 'decoy'): number {
  const world = quietArena();
  const player = createTank('p1', 'player', 200, 200, null, chassis);
  world.players = [player];
  for (let tick = 0; tick < 60; tick += 1) {
    stepWorld(world, CONFIG.fixedStep, [{ x: 1, y: 0, turn: 0, fire: false }]);
  }
  return player.x - 200;
}

describe('Decoy chassis', () => {
  it('is faster than Striker and follows its hull heading', () => {
    expect(DECOY.speed).toBeGreaterThan(STRIKER.speed);

    const world = quietArena();
    const decoy = createTank('p1', 'player', 200, 200, null, 'decoy');
    world.players = [decoy];

    for (let tick = 0; tick < 60; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, [{ x: 1, y: 0, turn: 0, fire: false }]);
    }

    expect(decoy.x - 200).toBeCloseTo(DECOY.speed * 0.5, 5);
    expect(decoy.x - 200).toBeGreaterThan(movementDistance('striker'));
    expect(decoy.hullAngle).toBeCloseTo(0, 9);
  });

  it('has no turret, weapons, or mines and ignores fire, aim, and alt input', () => {
    const world = quietArena();
    const decoy = createTank('p1', 'player', 200, 200, null, 'decoy');
    world.players = [decoy];

    expect(decoy.ammo).toBe(0);
    expect(decoy.mines).toBe(0);
    expect(shoot(world, decoy)).toBe(false);
    expect(altWeapon(world, decoy)).toBe(false);

    const initialAngle = decoy.angle;
    for (let tick = 0; tick < 30; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, [
        { x: 0, y: 0, turn: 1, fire: true, aim: 1.1, alt: true },
      ]);
    }

    expect(decoy.angle).toBe(initialAngle);
    expect(decoy.fireHeld).toBeNull();
    expect(decoy.cooldown).toBe(0);
    expect(decoy.ammo).toBe(0);
    expect(decoy.mines).toBe(0);
    expect(world.shells).toEqual([]);
    expect(world.mines).toEqual([]);
    expect(world.shots).toBe(0);
  });
});

describe('Decoy lure targeting', () => {
  it('makes a sentry prefer a visible Decoy over a closer Striker', () => {
    const world = createEmptyWorld('coop');
    const sentry = createTank('s0', 'enemy', 100, 270, 'sentry');
    sentry.cooldown = 999;
    const decoy = createTank('p1', 'player', 400, 270, null, 'decoy');
    const striker = createTank('p2', 'player', 200, 200, null, 'striker');
    world.players = [striker, decoy];
    world.enemies = [sentry];

    updateEnemy(world, sentry, 1 / 60);

    expect(sentry.targetId).toBe('p1');
    expect(sentry.angle).toBeCloseTo(0, 8);
  });

  it('ignores a hidden or dead Decoy and falls back to the other player', () => {
    const world = createEmptyWorld('coop');
    const sentry = createTank('s0', 'enemy', 100, 270, 'sentry');
    sentry.cooldown = 999;
    const decoy = createTank('p1', 'player', 400, 270, null, 'decoy');
    const striker = createTank('p2', 'player', 200, 200, null, 'striker');
    world.players = [striker, decoy];
    world.enemies = [sentry];

    world.walls = [{ x: 300, y: 240, w: 20, h: 80 }];
    updateEnemy(world, sentry, 1 / 60);
    expect(sentry.targetId).toBe('p2');

    world.walls = [];
    decoy.alive = false;
    decoy.hp = 0;
    updateEnemy(world, sentry, 1 / 60);
    expect(sentry.targetId).toBe('p2');
  });

  it('picks the nearest when both players are Decoys', () => {
    const world = createEmptyWorld('coop');
    const sentry = createTank('s0', 'enemy', 100, 270, 'sentry');
    sentry.cooldown = 999;
    const near = createTank('p2', 'player', 400, 270, null, 'decoy');
    const far = createTank('p1', 'player', 200, 270, null, 'decoy');
    world.players = [near, far];
    world.enemies = [sentry];

    updateEnemy(world, sentry, 1 / 60);

    expect(sentry.targetId).toBe('p1');
  });

  it('applies the lure to every enemy kind that picks a player target', () => {
    const kinds = ['roamer', 'bruiser', 'lobber', 'prankster'] as const;
    for (const kind of kinds) {
      const world = createEmptyWorld('coop');
      const enemy = createTank('e0', 'enemy', 100, 270, kind);
      enemy.cooldown = 999;
      const decoy = createTank('p1', 'player', 400, 270, null, 'decoy');
      const striker = createTank('p2', 'player', 180, 270, null, 'striker');
      world.players = [striker, decoy];
      world.enemies = [enemy];

      updateEnemy(world, enemy, 1 / 60);

      expect(enemy.targetId, kind).toBe('p1');
    }
  });

  it('lets a lobber aim at a Decoy past minimum range instead of fleeing a closer Striker', () => {
    const world = createEmptyWorld('coop');
    const lobber = createTank('l0', 'enemy', 100, 270, 'lobber');
    lobber.cooldown = 999;
    const decoy = createTank('p1', 'player', 400, 270, null, 'decoy');
    const striker = createTank('p2', 'player', 180, 270, null, 'striker');
    world.players = [striker, decoy];
    world.enemies = [lobber];

    updateEnemy(world, lobber, 1 / 60);

    expect(lobber.targetId).toBe('p1');
    expect(lobber.ai.mode).toBe('chase');
    expect(lobber.angle).toBeCloseTo(0, 8);
  });

  it('lets a Decoy dodge after a shot is fired so the enemy shell hits an ally behind it', () => {
    const world = createEmptyWorld('coop');
    const shooter = createTank('s0', 'enemy', 100, 270, 'sentry');
    shooter.cooldown = 0;
    const ally = createTank('s1', 'enemy', 520, 270, 'sentry');
    ally.cooldown = 999;
    const decoy = createTank('p1', 'player', 300, 270, null, 'decoy');
    const partner = createTank('p2', 'player', 860, 470, null, 'striker');
    world.players = [decoy, partner];
    world.enemies = [shooter, ally];

    let fired = false;
    for (let tick = 0; tick < 600; tick += 1) {
      const command: Command = fired ? { x: 0, y: -1, turn: 0, fire: false } : IDLE;
      stepWorld(world, CONFIG.fixedStep, [command, IDLE]);
      if (!fired && world.shots > 0) fired = true;
      if (!ally.alive) break;
    }

    expect(fired).toBe(true);
    expect(world.shots).toBeGreaterThan(0);
    expect(ally.alive).toBe(false);
    expect(decoy.alive).toBe(true);
    expect(shooter.alive).toBe(true);
    expect(partner.alive).toBe(true);
  });

  it('keeps ordinary nearest targeting for a world without a Decoy', () => {
    const world = createEmptyWorld('coop');
    const sentry = createTank('s0', 'enemy', 100, 270, 'sentry');
    sentry.cooldown = 999;
    const near = createTank('p1', 'player', 200, 270, null, 'striker');
    const far = createTank('p2', 'player', 400, 270, null, 'striker');
    world.players = [far, near];
    world.enemies = [sentry];

    updateEnemy(world, sentry, 1 / 60);

    expect(sentry.targetId).toBe('p1');
  });
});
