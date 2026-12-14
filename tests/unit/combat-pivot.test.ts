import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { KeyboardAdapter } from '../../src/input/keyboard';
import { canHit } from '../../src/sim/collision';
import {
  canTriggerSharedRetry,
  COMBAT_PIVOT_MAP,
  COMBAT_PIVOT_PRESETS,
  parseCombatPivotPreset,
} from '../../src/sim/combat-pivot';
import { validateMap } from '../../src/sim/maps';
import type { Command, World } from '../../src/sim/types';
import {
  createCombatPivotWorld,
  createEmptyWorld,
  createTank,
  createWorld,
  shoot,
  stepWorld,
} from '../../src/sim/world';

const NEUTRAL: Command = { x: 0, y: 0, turn: 0, fire: false };

function stepTicks(world: World, ticks: number, commands: readonly Command[] = []): void {
  for (let tick = 0; tick < ticks; tick += 1) {
    stepWorld(world, CONFIG.fixedStep, commands);
  }
}

describe('combat pivot playtest room (PR 2)', () => {
  it('validates the authored elimination room with no errors or spawn-sight warnings', () => {
    const result = validateMap(COMBAT_PIVOT_MAP);

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.initiallyReachable).toBe(true);
  });

  it('parses the dev playtest URL entry without changing normal boot', () => {
    expect(parseCombatPivotPreset(null)).toBeNull();
    expect(parseCombatPivotPreset('')).toBe('pivot');
    expect(parseCombatPivotPreset('1')).toBe('pivot');
    expect(parseCombatPivotPreset('true')).toBe('pivot');
    expect(parseCombatPivotPreset(' PIVOT ')).toBe('pivot');
    expect(parseCombatPivotPreset('baseline')).toBe('baseline-speed');
    expect(parseCombatPivotPreset('baseline-speed')).toBe('baseline-speed');
    expect(parseCombatPivotPreset('fast')).toBe('baseline-speed');
    expect(parseCombatPivotPreset('campaign')).toBeNull();
    expect(parseCombatPivotPreset('0')).toBeNull();
  });

  it('spawns two identical 1-HP direct-fire player tanks and repeatable 1-HP sentries', () => {
    const world = createCombatPivotWorld('coop');

    expect(world.state).toBe('playing');
    expect(world.pivot).toEqual(COMBAT_PIVOT_PRESETS.pivot);
    expect(world.players).toHaveLength(2);
    expect(world.enemies).toHaveLength(2);

    for (const player of world.players) {
      expect(player.hp).toBe(1);
      expect(player.maxHp).toBe(1);
      expect(player.ammo).toBe(COMBAT_PIVOT_PRESETS.pivot.magazineSize);
      expect(player.ammoRecharge).toBe(0);
    }

    for (const enemy of world.enemies) {
      expect(enemy.kind).toBe('sentry');
      expect(enemy.hp).toBe(1);
      expect(enemy.maxHp).toBe(1);
    }

    // Direct-fire only: alt weapon does not lay mines in the pivot room.
    stepWorld(world, CONFIG.fixedStep, [{ ...NEUTRAL, alt: true }, NEUTRAL]);
    expect(world.mines).toHaveLength(0);
  });
});

describe('combat pivot contact and ownership matrix', () => {
  it('kills teammates in one hit with no post-hit invulnerability trading', () => {
    const world = createCombatPivotWorld('coop');
    const [p1, p2] = world.players;
    if (p1 === undefined || p2 === undefined) {
      throw new Error('Expected two players');
    }
    for (const enemy of world.enemies) {
      enemy.cooldown = 999;
    }

    p1.x = 220;
    p1.y = 430;
    p1.angle = 0;
    p2.x = 340;
    p2.y = 430;

    expect(shoot(world, p1)).toBe(true);
    stepTicks(world, 90);

    expect(p2.hp).toBe(0);
    expect(p2.alive).toBe(false);
    expect(p2.invuln).toBe(0);
    expect(p1.alive).toBe(true);
    expect(world.state).toBe('playing');
  });

  it('enforces shooter owner grace before self-bank lethality', () => {
    const world = createCombatPivotWorld('solo');
    const shooter = world.players[0];
    if (shooter === undefined) {
      throw new Error('Expected player 1');
    }
    for (const enemy of world.enemies) {
      enemy.cooldown = 999;
    }

    // Place shooter facing a permanent left border wall so the bank returns
    // after ownerGrace (0.15 s) has elapsed.
    shooter.x = 120;
    shooter.y = 430;
    shooter.angle = Math.PI;

    expect(shoot(world, shooter)).toBe(true);
    const shell = world.shells[0];
    if (shell === undefined) {
      throw new Error('Expected spawned shell');
    }

    expect(canHit(shell, shooter, world.pivot)).toBe(false);

    stepTicks(world, 120);

    expect(shooter.alive).toBe(false);
    expect(shooter.hp).toBe(0);
    expect(world.state).toBe('defeat');
  });

  it('lets enemy fire kill another enemy in one hit', () => {
    const world = createEmptyWorld('coop');
    world.pivot = COMBAT_PIVOT_PRESETS.pivot;
    const p1 = createTank('p1', 'player', 900, 400, null, 1);
    const s0 = createTank('s0', 'enemy', 300, 200, 'sentry');
    const s1 = createTank('s1', 'enemy', 180, 200, 'sentry');
    s0.angle = Math.PI;
    s0.cooldown = 0;
    s1.cooldown = 999;
    world.players = [p1];
    world.enemies = [s0, s1];

    expect(shoot(world, s0)).toBe(true);
    stepTicks(world, 90);

    expect(s1.alive).toBe(false);
    expect(s1.hp).toBe(0);
    expect(s0.alive).toBe(true);
  });

  it('cancels standard direct shells mid-air regardless of faction', () => {
    const world = createEmptyWorld('coop');
    world.pivot = COMBAT_PIVOT_PRESETS.pivot;
    const p1 = createTank('p1', 'player', 200, 300, null, 1);
    const p2 = createTank('p2', 'player', 500, 300, null, 1);
    const s0 = createTank('s0', 'enemy', 800, 100, 'sentry');
    p1.ammo = 2;
    p2.ammo = 2;
    p1.angle = 0;
    p2.angle = Math.PI;
    s0.cooldown = 999;
    world.players = [p1, p2];
    world.enemies = [s0];

    expect(shoot(world, p1)).toBe(true);
    expect(shoot(world, p2)).toBe(true);
    stepTicks(world, 120);

    expect(world.shells).toHaveLength(0);
    expect(p1.alive).toBe(true);
    expect(p2.alive).toBe(true);
    expect(world.events.some((event) => event.endsWith('Shells collided'))).toBe(true);
  });
});

describe('combat pivot ammo timing, held fire, and speed knobs', () => {
  it('enforces 2-shell magazine, minimum shot gap, sequential per-shell recharge, and held fire', () => {
    // Open arena: shells leave the field instead of banking back into the
    // shooter, so this test isolates ammo timing from the room geometry.
    const world = createEmptyWorld('solo');
    world.pivot = COMBAT_PIVOT_PRESETS.pivot;
    const player = createTank('p1', 'player', 100, 270, null, 1);
    const dummy = createTank('s0', 'enemy', 850, 100, 'sentry');
    player.ammo = COMBAT_PIVOT_PRESETS.pivot.magazineSize;
    player.ammoRecharge = 0;
    player.angle = 0;
    dummy.cooldown = 999;
    world.players = [player];
    world.enemies = [dummy];

    const rules = COMBAT_PIVOT_PRESETS.pivot;
    const holdFire: Command = { x: 0, y: 0, turn: 0, fire: true };

    // Tick 1: fires shell #1 immediately (ammo 2 -> 1).
    stepWorld(world, CONFIG.fixedStep, [holdFire]);
    expect(world.shots).toBe(1);
    expect(player.ammo).toBe(1);

    // Just before 0.35 s minimum shot gap: still 1 shot despite holding fire.
    const gapTicks = Math.round(rules.firingCooldown / CONFIG.fixedStep);
    stepTicks(world, gapTicks - 1, [holdFire]);
    expect(world.shots).toBe(1);

    // At 0.35 s: fires shell #2 (ammo 1 -> 0).
    stepWorld(world, CONFIG.fixedStep, [holdFire]);
    expect(world.shots).toBe(2);
    expect(player.ammo).toBe(0);

    // While magazine is empty, holding fire does not fire until the first shell recharges.
    const rechargeTicks = Math.round(rules.shellRechargeTime / CONFIG.fixedStep);
    const remainingToFirstRecharge = rechargeTicks - gapTicks - 2;
    stepTicks(world, remainingToFirstRecharge, [holdFire]);
    expect(world.shots).toBe(2);

    // Once the first shell recharges, held fire fires shell #3.
    stepTicks(world, 3, [holdFire]);
    expect(world.shots).toBe(3);

    // Releasing fire does not queue any extra shots while recharging back to full.
    stepTicks(world, rechargeTicks * 3, [NEUTRAL]);
    expect(world.shots).toBe(3);
    expect(player.ammo).toBe(rules.magazineSize);
    expect(player.ammoRecharge).toBe(0);
  });

  it('compares slower pivot movement against baseline speed without changing the room', () => {
    const slow = createCombatPivotWorld('coop', 'pivot');
    const fast = createCombatPivotWorld('coop', 'baseline-speed');

    expect(slow.walls).toEqual(fast.walls);
    expect(slow.enemies.map((e) => [e.x, e.y, e.kind])).toEqual(
      fast.enemies.map((e) => [e.x, e.y, e.kind]),
    );

    for (const enemy of [...slow.enemies, ...fast.enemies]) {
      enemy.cooldown = 999;
    }

    const moveRight: Command = { x: 1, y: 0, turn: 0, fire: false };
    stepTicks(slow, 60, [moveRight, NEUTRAL]);
    stepTicks(fast, 60, [moveRight, NEUTRAL]);

    const slowDx = (slow.players[0]?.x ?? 0) - (slow.players[0]?.spawnX ?? 0);
    const fastDx = (fast.players[0]?.x ?? 0) - (fast.players[0]?.spawnX ?? 0);

    expect(slowDx).toBeCloseTo(COMBAT_PIVOT_PRESETS.pivot.playerSpeed * 0.5, 1);
    expect(fastDx).toBeCloseTo(COMBAT_PIVOT_PRESETS['baseline-speed'].playerSpeed * 0.5, 1);
    expect(slowDx).toBeLessThan(fastDx);
  });

  it('compares held vs timed fire against a repeatable opponent under identical movement', () => {
    function runEncounter(mode: 'held' | 'timed'): {
      readonly shots: number;
      readonly state: World['state'];
      readonly endAmmo: number;
    } {
      const world = createEmptyWorld('solo');
      world.pivot = COMBAT_PIVOT_PRESETS.pivot;
      const player = createTank('p1', 'player', 100, 270, null, 1);
      const dummy = createTank('s0', 'enemy', 850, 100, 'sentry');
      player.ammo = COMBAT_PIVOT_PRESETS.pivot.magazineSize;
      player.ammoRecharge = 0;
      player.angle = 0;
      dummy.cooldown = 999;
      world.players = [player];
      world.enemies = [dummy];

      for (let tick = 0; tick < 240 && world.state === 'playing'; tick += 1) {
        const moveX = tick < 60 ? 1 : tick < 120 ? -1 : 0;
        const fire = mode === 'held' ? true : tick === 90 || tick === 150;
        stepWorld(world, CONFIG.fixedStep, [{ x: moveX, y: 0, turn: 0, fire }]);
      }

      return {
        shots: world.shots,
        state: world.state,
        endAmmo: player.ammo ?? 0,
      };
    }

    const heldA = runEncounter('held');
    const heldB = runEncounter('held');
    const timed = runEncounter('timed');

    // Repeatable opponent & deterministic encounter.
    expect(heldA).toEqual(heldB);
    // Held fire spends more shots than timed bursts under identical movement.
    expect(heldA.shots).toBeGreaterThan(timed.shots);
  });
});

describe('combat pivot final trade, shared retry, and full reset', () => {
  it('gives defeat priority on a same-step final trade and clears remaining shells', () => {
    const world = createEmptyWorld('solo');
    world.pivot = COMBAT_PIVOT_PRESETS.pivot;
    const player = createTank('p1', 'player', 200, 300, null, 1);
    const enemy = createTank('s0', 'enemy', 500, 300, 'sentry');
    player.ammo = 2;
    enemy.cooldown = 999;
    world.players = [player];
    world.enemies = [enemy];

    // Two shells offset vertically so they do not cancel each other, both hitting
    // their respective final targets on the same fixed simulation step.
    world.shells.push(
      {
        id: 1,
        owner: 'p1',
        faction: 'player',
        x: enemy.x - enemy.r - CONFIG.shellRadius - 0.5,
        y: enemy.y,
        vx: 260,
        vy: 0,
        bounces: 0,
        age: 0.2,
        dead: false,
      },
      {
        id: 2,
        owner: 's0',
        faction: 'enemy',
        x: player.x + player.r + CONFIG.shellRadius + 0.5,
        y: player.y,
        vx: -230,
        vy: 0,
        bounces: 0,
        age: 0.2,
        dead: false,
      },
    );

    stepWorld(world, CONFIG.fixedStep);

    expect(player.alive).toBe(false);
    expect(enemy.alive).toBe(false);
    expect(world.state).toBe('defeat');
    expect(world.shells).toHaveLength(0);
  });

  it('allows shared retry even with one survivor and resets world and input state cleanly', () => {
    const pivotWorld = createCombatPivotWorld('coop');
    const campaignWorld = createWorld(0, 'coop');
    const keyboard = new KeyboardAdapter();

    keyboard.held.add('KeyW');
    keyboard.held.add('KeyF');

    const [p1, p2] = pivotWorld.players;
    if (p1 === undefined || p2 === undefined) {
      throw new Error('Expected two players');
    }
    p1.alive = false;
    p1.hp = 0;
    p2.ammo = 0;
    p2.ammoRecharge = 0.6;
    p2.cooldown = 0.2;
    pivotWorld.time = 12.5;
    pivotWorld.shots = 5;
    pivotWorld.nextShell = 5;

    // Shared retry is allowed mid-room with one survivor in the pivot room,
    // while standard campaign rooms preserve defeat-only retry.
    expect(canTriggerSharedRetry(pivotWorld)).toBe(true);
    expect(canTriggerSharedRetry(campaignWorld)).toBe(false);

    // Full reset clears both simulation state and held keyboard state.
    keyboard.clear();
    const fresh = createCombatPivotWorld('coop');

    expect(keyboard.heldCount()).toBe(0);
    expect(fresh.state).toBe('playing');
    expect(fresh.time).toBe(0);
    expect(fresh.shots).toBe(0);
    expect(fresh.bounces).toBe(0);
    expect(fresh.nextShell).toBe(0);
    expect(fresh.shells).toHaveLength(0);
    expect(fresh.effects).toHaveLength(0);
    expect(
      fresh.players.every(
        (tank) =>
          tank.alive &&
          tank.hp === 1 &&
          tank.ammo === COMBAT_PIVOT_PRESETS.pivot.magazineSize &&
          tank.ammoRecharge === 0 &&
          tank.cooldown === 0,
      ),
    ).toBe(true);
  });
});
