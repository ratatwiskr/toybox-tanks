import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { damage } from '../../src/sim/combat';
import type { Command } from '../../src/sim/types';
import { createEmptyWorld, createTank, createWorld, stepWorld } from '../../src/sim/world';

const STAY: Command = { x: 0, y: 0, turn: 0, fire: false };

function setupCoop() {
  const world = createEmptyWorld('coop');
  const p1 = createTank('p1', 'player', 100, 100, null, 'striker');
  const p2 = createTank('p2', 'player', 130, 100, null, 'striker');
  const enemy = createTank('s0', 'enemy', 800, 800, 'sentry', null);
  enemy.cooldown = 999;
  p2.alive = false;
  p2.hp = 0;
  world.players = [p1, p2];
  world.enemies = [enemy];
  return { world, p1, p2, enemy };
}

describe('shared revive (PR 5)', () => {
  it('accumulates revive progress in range and revives after hold', () => {
    const { world, p1, p2 } = setupCoop();

    for (let i = 0; i < Math.ceil(CONFIG.reviveHold / CONFIG.fixedStep) + 2; i += 1) {
      stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);
    }

    expect(p2.alive).toBe(true);
    expect(p2.hp).toBe(p2.maxHp);
    expect(p2.invuln).toBeGreaterThan(CONFIG.reviveProtection - 0.05);
    expect(p2.invuln).toBeLessThanOrEqual(CONFIG.reviveProtection);
    expect(world.reviveUsed).toBe(true);
    expect(p2.reviveProgress).toBe(0);
    expect(p1.reviveProgress).toBe(0);
    expect(p2.x).toBe(130);
    expect(p2.y).toBe(100);
  });

  it('pauses progress when reviver leaves range and resumes on re-entry', () => {
    const { world, p1, p2 } = setupCoop();

    for (let i = 0; i < 45; i += 1) stepWorld(world, CONFIG.fixedStep, [STAY, STAY]); // 0.375s
    const progress = p2.reviveProgress;
    expect(progress).toBeGreaterThan(0);
    expect(progress).toBeLessThan(CONFIG.reviveHold);

    p1.x = 500;
    for (let i = 0; i < 60; i += 1) stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);
    expect(p2.reviveProgress).toBeCloseTo(progress, 5);
    expect(p2.alive).toBe(false);

    p1.x = 130;
    for (let i = 0; i < Math.ceil((CONFIG.reviveHold - progress) / CONFIG.fixedStep) + 2; i += 1) {
      stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);
    }
    expect(p2.alive).toBe(true);
    expect(world.reviveUsed).toBe(true);
  });

  it('does not revive in solo mode', () => {
    const world = createEmptyWorld('solo');
    const p1 = createTank('p1', 'player', 100, 100, null, 'striker');
    const enemy = createTank('s0', 'enemy', 800, 800, 'sentry', null);
    enemy.cooldown = 999;
    p1.alive = false;
    p1.hp = 0;
    world.players = [p1];
    world.enemies = [enemy];

    for (let i = 0; i < 300; i += 1) stepWorld(world, CONFIG.fixedStep, [STAY]);
    expect(p1.alive).toBe(false);
    expect(world.reviveUsed).toBe(false);
  });

  it('uses only one revive charge per room', () => {
    const { world, p1, p2 } = setupCoop();
    for (let i = 0; i < 200; i += 1) stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);
    expect(p2.alive).toBe(true);
    expect(world.reviveUsed).toBe(true);

    p2.alive = false;
    p2.hp = 0;
    p2.invuln = 0;
    p1.x = p2.x;
    p1.y = p2.y;
    for (let i = 0; i < 300; i += 1) stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);
    expect(p2.alive).toBe(false);
  });

  it('reviver death causes defeat and no revive', () => {
    const { world, p1, p2 } = setupCoop();
    p1.alive = false;
    p1.hp = 0;
    stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);
    expect(world.state).toBe('defeat');
    expect(p2.alive).toBe(false);
  });

  it('revive completion resets combat/gesture state but keeps pose', () => {
    const { world, p1, p2 } = setupCoop();
    p2.x = 333;
    p2.y = 222;
    p1.x = 363;
    p1.y = 222;
    p2.angle = 1.2;
    p2.heading = 0.5;
    p2.vx = 9;
    p2.vy = -3;
    p2.charge = 1;
    p2.groundLock = 0.4;
    p2.cooldown = 0.2;
    p2.bumperCooldown = 2.5;
    p2.hullAngle = 0.75;
    p2.ammo = 0;
    p2.ammoRecharge = 0.8;
    p2.mineCooldown = 0.7;
    p2.mines = 1;
    p2.fireHeld = 0.2;
    p2.firePrev = false;
    p2.altPrev = true;
    p2.hurt = 0.1;

    for (let i = 0; i < 200; i += 1) stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);

    expect(p2.alive).toBe(true);
    expect(p2.x).toBe(333);
    expect(p2.y).toBe(222);
    expect(p2.angle).toBe(1.2);
    expect(p2.heading).toBe(0.5);
    expect(p2.vx).toBe(0);
    expect(p2.vy).toBe(0);
    expect(p2.charge).toBe(0);
    expect(p2.groundLock).toBe(0);
    expect(p2.cooldown).toBe(0);
    expect(p2.bumperCooldown).toBe(0);
    expect(p2.hullAngle).toBe(0.75);
    expect(p2.ammo).toBe(CONFIG.magazineSize);
    expect(p2.ammoRecharge).toBe(0);
    expect(p2.mines).toBe(1);
    // mine cooldown is preserved by revive (not refreshed) but normal alive-timer decay applies after revive.
    expect(p2.mineCooldown).toBeGreaterThanOrEqual(0);
    expect(p2.mineCooldown).toBeLessThanOrEqual(0.7);
    expect(p2.fireHeld).toBe(null);
    expect(p2.altPrev).toBe(false);
    expect(p2.hurt).toBe(0);
    expect(p2.invuln).toBeGreaterThan(0);
    expect(p2.invuln).toBeLessThanOrEqual(CONFIG.reviveProtection);
  });

  it('protected revived player blocks damage until protection expires', () => {
    const { world, p2 } = setupCoop();
    for (let i = 0; i < 200; i += 1) stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);
    expect(p2.alive).toBe(true);
    expect(p2.invuln).toBeGreaterThan(0);

    expect(damage(world, p2)).toBe(false);
    expect(p2.alive).toBe(true);

    // expire protection
    for (let i = 0; i < Math.ceil(CONFIG.reviveProtection / CONFIG.fixedStep) + 2; i += 1) {
      stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);
    }
    expect(p2.invuln).toBe(0);
    expect(damage(world, p2)).toBe(true);
    expect(p2.alive).toBe(false);
  });

  it('room clear with one dead restores both on next room load', () => {
    const room = 0;
    const world = createWorld(room, 'coop');
    for (const enemy of world.enemies) enemy.alive = false;
    const disabled = world.players[1];
    if (disabled === undefined) throw new Error('missing co-op partner');
    disabled.alive = false;
    disabled.hp = 0;

    stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);
    expect(world.state).toBe('cleared');
    expect(world.players.some((player) => player.alive)).toBe(true);

    const next = createWorld(room + 1, 'coop');
    expect(next.reviveUsed).toBe(false);
    expect(next.players).toHaveLength(2);
    expect(next.players.every((player) => player.alive && player.hp === player.maxHp)).toBe(true);
    expect(next.players.every((player) => player.reviveProgress === 0)).toBe(true);
  });
});
