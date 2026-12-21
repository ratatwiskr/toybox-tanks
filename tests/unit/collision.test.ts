import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { advanceShell } from '../../src/sim/combat';
import { canHit, firstWall, moveTank, reflect, separateTanks } from '../../src/sim/collision';
import type { Faction, Shell } from '../../src/sim/types';
import { createEmptyWorld, createTank } from '../../src/sim/world';

function makeShell(x = 80, y = 100, vx = 100, vy = 0): Shell {
  return {
    id: 1,
    owner: 'p1',
    faction: 'player',
    x,
    y,
    vx,
    vy,
    bounces: 0,
    maxBounces: 1,
    bumperBounces: 0,
    age: 0,
    dead: false,
  };
}

describe('collision and reflection', () => {
  it('flat-wall reflection preserves tangential velocity', () => {
    expect(reflect(120, 35, -1, 0)).toEqual({ x: -120, y: 35 });
  });

  it('swept contact catches a wall crossed in one step', () => {
    const world = createEmptyWorld('coop');
    world.walls = [{ x: 100, y: 0, w: 10, h: 200 }];
    const shell = makeShell();

    advanceShell(world, shell, 60);

    expect(shell.dead).toBe(false);
    expect(shell.bounces).toBe(1);
    expect(shell.vx).toBeLessThan(0);
    expect(shell.x).toBeLessThan(97);
    expect(world.bounces).toBe(1);
  });

  it('remaining distance travels after a bounce', () => {
    const world = createEmptyWorld('coop');
    world.walls = [{ x: 100, y: 0, w: 10, h: 200 }];
    const shell = makeShell();

    advanceShell(world, shell, 40);

    expect(Math.abs(shell.x - 74)).toBeLessThan(0.1);
    expect(shell.bounces).toBe(1);
  });

  it('removes a shell on its second wall contact', () => {
    const world = createEmptyWorld('coop');
    world.walls = [
      { x: 100, y: 0, w: 10, h: 200 },
      { x: 40, y: 0, w: 10, h: 200 },
    ];
    const shell = makeShell();

    advanceShell(world, shell, 100);

    expect(shell.dead).toBe(true);
    expect(shell.bounces).toBe(1);
  });

  it('removes a shell on an ambiguous corner contact', () => {
    const world = createEmptyWorld('coop');
    world.walls = [{ x: 100, y: 100, w: 40, h: 40 }];
    const shell = makeShell(80, 80, 100, 100);

    advanceShell(world, shell, 60);

    expect(shell.dead).toBe(true);
    expect(shell.bounces).toBe(0);
  });

  it('finds the earliest wall and reports corner ties as ambiguous', () => {
    const world = createEmptyWorld('coop');
    world.walls = [
      { x: 200, y: 0, w: 10, h: 300 },
      { x: 100, y: 0, w: 10, h: 300 },
    ];

    expect(firstWall(world, 80, 100, 200, 0)?.wall.x).toBe(100);

    world.walls = [{ x: 100, y: 100, w: 40, h: 40 }];
    expect(firstWall(world, 80, 80, 100, 100)?.ambiguous).toBe(true);
  });

  it('walls block tanks and campaign tanks block each other without damage', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 70, 100);
    const ally = createTank('p2', 'player', 120, 100);
    world.players = [player, ally];
    world.walls = [{ x: 100, y: 0, w: 40, h: 200 }];

    moveTank(world, player, 80, 0);

    expect(player.x).toBeLessThanOrEqual(85.001);

    world.walls = [];
    const freePlayer = createTank('p1', 'player', 70, 100);
    const freeAlly = createTank('p2', 'player', 120, 100);
    world.players = [freePlayer, freeAlly];
    moveTank(world, freePlayer, 80, 0);

    expect(Math.hypot(freePlayer.x - freeAlly.x, freePlayer.y - freeAlly.y)).toBeGreaterThanOrEqual(
      freePlayer.r + freeAlly.r - 1e-6,
    );
    expect(freePlayer.x).toBeLessThan(150);
    expect(freeAlly.x).toBeGreaterThan(120);
    expect(freePlayer.alive && freeAlly.alive).toBe(true);
    expect(freePlayer.hp).toBe(freePlayer.maxHp);
    expect(freeAlly.hp).toBe(freeAlly.maxHp);
  });

  it('pushes overlapping campaign tanks apart without damage', () => {
    const world = createEmptyWorld('coop');
    const a = createTank('e1', 'enemy', 400, 270, 'sentry');
    const b = createTank('e2', 'enemy', 406, 270, 'sentry');
    world.enemies = [a, b];

    separateTanks(world);

    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r - 1e-6);
    expect(a.x).toBeLessThan(400);
    expect(b.x).toBeGreaterThan(406);
    expect(a.alive && b.alive).toBe(true);
    expect(a.hp).toBe(a.maxHp);
    expect(b.hp).toBe(b.maxHp);
  });

  it('keeps a moving shell inside the logical arena bounds', () => {
    const world = createEmptyWorld('coop');
    const shell = makeShell(CONFIG.width - 2, 100, 100, 0);

    advanceShell(world, shell, 10);

    expect(shell.dead).toBe(true);
  });
});

describe('shell hit eligibility', () => {
  interface HitCase {
    readonly name: string;
    readonly shellOwner: string;
    readonly shellFaction: Faction;
    readonly age: number;
    readonly tankId: string;
    readonly tankFaction: Faction;
    readonly alive: boolean;
    readonly friendlyFire: boolean;
    readonly expected: boolean;
  }

  const cases: readonly HitCase[] = [
    {
      name: 'never hits a dead tank',
      shellOwner: 'p1',
      shellFaction: 'player',
      age: 1,
      tankId: 's0',
      tankFaction: 'enemy',
      alive: false,
      friendlyFire: true,
      expected: false,
    },
    {
      name: 'skips the own shooter before the owner grace',
      shellOwner: 'p1',
      shellFaction: 'player',
      age: CONFIG.ownerGrace - 0.001,
      tankId: 'p1',
      tankFaction: 'player',
      alive: true,
      friendlyFire: true,
      expected: false,
    },
    {
      name: 'allows the own shooter at the owner grace boundary',
      shellOwner: 'p1',
      shellFaction: 'player',
      age: CONFIG.ownerGrace,
      tankId: 'p1',
      tankFaction: 'player',
      alive: true,
      friendlyFire: true,
      expected: true,
    },
    {
      name: 'player shells hit enemies',
      shellOwner: 'p1',
      shellFaction: 'player',
      age: 0,
      tankId: 's0',
      tankFaction: 'enemy',
      alive: true,
      friendlyFire: true,
      expected: true,
    },
    {
      name: 'enemy shells hit players',
      shellOwner: 's0',
      shellFaction: 'enemy',
      age: 0,
      tankId: 'p1',
      tankFaction: 'player',
      alive: true,
      friendlyFire: true,
      expected: true,
    },
    {
      name: 'player shells hit the other player',
      shellOwner: 'p1',
      shellFaction: 'player',
      age: 0,
      tankId: 'p2',
      tankFaction: 'player',
      alive: true,
      friendlyFire: true,
      expected: true,
    },
    {
      name: 'enemy shells hit another enemy',
      shellOwner: 's0',
      shellFaction: 'enemy',
      age: 0,
      tankId: 's1',
      tankFaction: 'enemy',
      alive: true,
      friendlyFire: true,
      expected: true,
    },
    {
      name: 'disabled friendly fire skips the own shooter even past grace',
      shellOwner: 'p1',
      shellFaction: 'player',
      age: 1,
      tankId: 'p1',
      tankFaction: 'player',
      alive: true,
      friendlyFire: false,
      expected: false,
    },
    {
      name: 'disabled friendly fire skips the other player',
      shellOwner: 'p1',
      shellFaction: 'player',
      age: 1,
      tankId: 'p2',
      tankFaction: 'player',
      alive: true,
      friendlyFire: false,
      expected: false,
    },
    {
      name: 'disabled friendly fire skips another enemy',
      shellOwner: 's0',
      shellFaction: 'enemy',
      age: 1,
      tankId: 's1',
      tankFaction: 'enemy',
      alive: true,
      friendlyFire: false,
      expected: false,
    },
    {
      name: 'disabled friendly fire still hits the opposing faction',
      shellOwner: 's0',
      shellFaction: 'enemy',
      age: 0,
      tankId: 'p1',
      tankFaction: 'player',
      alive: true,
      friendlyFire: false,
      expected: true,
    },
  ];

  it.each(cases)(
    '$name',
    ({ shellOwner, shellFaction, age, tankId, tankFaction, alive, friendlyFire, expected }) => {
      const shell: Shell = { ...makeShell(), owner: shellOwner, faction: shellFaction, age };
      const tank = createTank(tankId, tankFaction, 100, 100);
      tank.alive = alive;

      expect(canHit(shell, tank, { friendlyFire, ownerGrace: CONFIG.ownerGrace })).toBe(expected);
    },
  );
});
