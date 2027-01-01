import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { advanceShell, explodeBlast } from '../../src/sim/combat';
import { cellOf, passable, pathTo } from '../../src/sim/nav';
import type { Cork, Shell } from '../../src/sim/types';
import { createEmptyWorld } from '../../src/sim/world';

function tileX(col: number): number {
  return col * CONFIG.tile;
}

function tileY(row: number): number {
  return CONFIG.gridY + row * CONFIG.tile;
}

function makeCork(col: number, row: number): Cork {
  return {
    id: `c${String(col)},${String(row)}`,
    x: tileX(col),
    y: tileY(row),
    w: CONFIG.tile,
    h: CONFIG.tile,
    hitsRemaining: 3,
    destroyed: false,
  };
}

function shellAt(id: number, x: number, y: number): Shell {
  return {
    id,
    owner: 'p1',
    faction: 'player',
    x,
    y,
    vx: CONFIG.shellSpeed,
    vy: 0,
    bounces: 0,
    maxBounces: 1,
    bumperBounces: 0,
    age: 0,
    dead: false,
  };
}

describe('navigation occupancy grid', () => {
  it('blocks wall, bumper, and solid cork cells and leaves floor open', () => {
    const world = createEmptyWorld('coop');
    world.walls = [{ x: tileX(1), y: tileY(1), w: CONFIG.tile, h: CONFIG.tile }];
    world.bumpers = [
      { id: 'o', x: tileX(2), y: tileY(1), w: CONFIG.tile, h: CONFIG.tile, flash: 0 },
    ];
    const cork = makeCork(3, 1);
    world.corks = [cork];

    expect(passable(world, { x: 1, y: 1 })).toBe(false);
    expect(passable(world, { x: 2, y: 1 })).toBe(false);
    expect(passable(world, { x: 3, y: 1 })).toBe(false);
    expect(passable(world, { x: 4, y: 1 })).toBe(true);
    expect(passable(world, { x: -1, y: 1 })).toBe(false);
    expect(passable(world, { x: CONFIG.columns, y: 1 })).toBe(false);

    cork.hitsRemaining = 0;
    cork.destroyed = true;
    expect(passable(world, { x: 3, y: 1 })).toBe(true);
  });

  it('updates the grid when a shell destroys cork', () => {
    const world = createEmptyWorld('coop');
    world.corks = [makeCork(2, 2)];
    const cell = cellOf(tileX(2), tileY(2));
    expect(passable(world, cell)).toBe(false);

    advanceShell(world, shellAt(1, tileX(1), tileY(2) + CONFIG.tile / 2), 100);
    expect(world.corks[0]?.hitsRemaining).toBe(2);
    expect(passable(world, cell)).toBe(false);

    advanceShell(world, shellAt(2, tileX(1), tileY(2) + CONFIG.tile / 2), 100);
    advanceShell(world, shellAt(3, tileX(1), tileY(2) + CONFIG.tile / 2), 100);
    expect(world.corks[0]?.destroyed).toBe(true);
    expect(passable(world, cell)).toBe(true);
  });

  it('updates the grid when a blast destroys cork', () => {
    const world = createEmptyWorld('coop');
    world.corks = [makeCork(2, 2)];
    const cell = cellOf(tileX(2), tileY(2));
    expect(passable(world, cell)).toBe(false);

    explodeBlast(world, {
      x: tileX(2) + CONFIG.tile / 2,
      y: tileY(2) + CONFIG.tile / 2,
      radius: 50,
      corkRadius: 30,
      faction: 'player',
      ownerId: 'p1',
      source: 'mine',
      chainRadius: 0,
    });

    expect(world.corks[0]?.destroyed).toBe(true);
    expect(passable(world, cell)).toBe(true);
  });

  it('returns waypoints without the start cell centre and routes around walls', () => {
    const world = createEmptyWorld('coop');
    const direct = pathTo(world, { x: 2, y: 2 }, { x: 4, y: 2 });
    expect(direct[0]).toEqual({ x: tileX(3) + CONFIG.tile / 2, y: tileY(2) + CONFIG.tile / 2 });

    world.walls = [1, 2, 3].map((row) => ({
      x: tileX(3),
      y: tileY(row),
      w: CONFIG.tile,
      h: CONFIG.tile,
    }));
    const detour = pathTo(world, { x: 2, y: 2 }, { x: 4, y: 2 });
    expect(detour.length).toBeGreaterThan(direct.length);
    expect(
      detour.some((point) => cellOf(point.x, point.y).x === 3 && cellOf(point.x, point.y).y === 2),
    ).toBe(false);
  });
});
