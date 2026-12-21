import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import {
  gateWorldGeometry,
  HORDES,
  MAP_INTERIOR_COLUMNS,
  MAP_INTERIOR_ROWS,
  validateHordeMap,
  validateHordes,
  type HordeMapData,
} from '../../src/sim/maps';
import { cellOf, passable } from '../../src/sim/nav';
import { createHordeWorld } from '../../src/sim/world';

const BASE_ARENA: HordeMapData = {
  name: 'Fixture Arena',
  hint: 'Test arena.',
  expectedEnemies: 0,
  gates: [{ id: 'north', side: 'top', x: 10, y: 0 }],
  grid: `......................
......................
......................
......................
......................
......................
......................
......................
......................
...1..............2...
......................`,
};

function replaceCell(grid: string, x: number, y: number, cell: string): string {
  const rows = grid.split('\n');
  const row = rows[y];
  if (row === undefined) {
    throw new Error(`No row ${String(y)}`);
  }
  rows[y] = `${row.slice(0, x)}${cell}${row.slice(x + 1)}`;
  return rows.join('\n');
}

function fixture(overrides: Partial<HordeMapData>): HordeMapData {
  return { ...BASE_ARENA, ...overrides };
}

describe('horde maps', () => {
  it('validates every authored horde arena without enemy symbols', () => {
    const checks = validateHordes(HORDES);
    expect(checks).toHaveLength(4);
    expect(HORDES.length).toBeGreaterThanOrEqual(4);
    checks.forEach((check, index) => {
      expect(check.ok, check.errors.join('; ')).toBe(true);
      expect(check.rows).toHaveLength(MAP_INTERIOR_ROWS);
      expect(check.rows.every((row) => row.length === MAP_INTERIOR_COLUMNS)).toBe(true);
      // Cork Ring's center is intentionally sealed behind cork until a lane opens.
      expect(check.initiallyReachable).toBe(HORDES[index]?.name !== 'Cork Ring');
      expect(check.warnings).toEqual([]);
    });
  });

  it('includes a horde arena that makes heavy use of rubber bumpers', () => {
    const arena = HORDES.find((candidate) => candidate.name === 'Bumper Yard');
    expect(arena).toBeDefined();
    if (arena === undefined) throw new Error('Missing Bumper Yard arena');
    const bumpers = Array.from(arena.grid).filter((cell) => cell === 'O');
    expect(bumpers.length).toBeGreaterThanOrEqual(20);
    const checked = validateHordeMap(arena);
    expect(checked.ok, checked.errors.join('; ')).toBe(true);
    expect(checked.initiallyReachable).toBe(true);
  });

  it('accepts the clean fixture and exposes passable gate entry cells', () => {
    const checked = validateHordeMap(BASE_ARENA);
    expect(checked.ok, checked.errors.join('; ')).toBe(true);

    for (const arena of HORDES) {
      const world = createHordeWorld(
        HORDES.findIndex((candidate) => candidate.name === arena.name),
        'coop',
      );
      expect(world.gates).toHaveLength(arena.gates.length);
      for (const gate of world.gates) {
        expect(passable(world, cellOf(gate.entryX, gate.entryY))).toBe(true);
        expect(Number.isFinite(gate.x)).toBe(true);
        expect(Number.isFinite(gate.y)).toBe(true);
      }
    }
  });

  it('rejects enemy symbols in horde maps with their coordinates', () => {
    const checked = validateHordeMap(fixture({ grid: replaceCell(BASE_ARENA.grid, 4, 3, 'S') }));
    expect(checked.ok).toBe(false);
    expect(checked.errors).toContain(
      'Horde maps must not contain enemy symbols (found "S" at row 4, column 5).',
    );
  });

  it('requires exactly one spawn for each player', () => {
    const missing = validateHordeMap(fixture({ grid: replaceCell(BASE_ARENA.grid, 18, 9, '.') }));
    expect(missing.ok).toBe(false);
    expect(missing.errors.some((error) => error.includes('player 2 spawn'))).toBe(true);

    const duplicate = validateHordeMap(fixture({ grid: replaceCell(BASE_ARENA.grid, 18, 9, '1') }));
    expect(duplicate.ok).toBe(false);
    expect(duplicate.errors.some((error) => error.includes('spawn'))).toBe(true);
  });

  it('rejects gates on the wrong edge, on solid terrain, or near a spawn', () => {
    const wrongEdge = validateHordeMap(
      fixture({ gates: [{ id: 'north', side: 'top', x: 10, y: 4 }] }),
    );
    expect(wrongEdge.ok).toBe(false);
    expect(wrongEdge.errors.some((error) => error.includes('must use entry cell'))).toBe(true);

    const solid = validateHordeMap(
      fixture({
        gates: [{ id: 'north', side: 'top', x: 4, y: 0 }],
        grid: replaceCell(BASE_ARENA.grid, 4, 0, '#'),
      }),
    );
    expect(solid.ok).toBe(false);
    expect(solid.errors.some((error) => error.includes('passable floor'))).toBe(true);

    const nearSpawn = validateHordeMap(
      fixture({ gates: [{ id: 'south', side: 'bottom', x: 3, y: 10 }] }),
    );
    expect(nearSpawn.ok).toBe(false);
    expect(nearSpawn.errors.some((error) => error.includes('within 3 tiles of player spawn'))).toBe(
      true,
    );
  });

  it('rejects a gate sealed away from both spawns', () => {
    const checked = validateHordeMap(
      fixture({
        grid: replaceCell(BASE_ARENA.grid, 0, 1, '#')
          .split('\n')
          .map((row, y) => (y === 1 ? '#'.repeat(row.length) : row))
          .join('\n'),
      }),
    );
    expect(checked.ok).toBe(false);
    expect(
      checked.errors.some((error) => error.includes('Gate "north"')) &&
        checked.errors.some((error) => error.includes('cannot reach player spawn')),
    ).toBe(true);
  });

  it('computes inward gate centers and rotations for each side', () => {
    const north = gateWorldGeometry({ id: 'n', side: 'top', x: 10, y: 0 });
    const south = gateWorldGeometry({ id: 's', side: 'bottom', x: 10, y: 10 });
    const west = gateWorldGeometry({ id: 'w', side: 'left', x: 0, y: 4 });
    const east = gateWorldGeometry({ id: 'e', side: 'right', x: 21, y: 4 });

    expect(north.angle).toBeCloseTo(Math.PI / 2, 9);
    expect(south.angle).toBeCloseTo(-Math.PI / 2, 9);
    expect(west.angle).toBeCloseTo(0, 9);
    expect(east.angle).toBeCloseTo(Math.PI, 9);
    expect(north.y).toBeLessThan(north.entryY);
    expect(south.y).toBeGreaterThan(south.entryY);
    expect(west.x).toBeLessThan(west.entryX);
    expect(east.x).toBeGreaterThan(east.entryX);
    expect(Math.abs(north.x - CONFIG.width / 2)).toBeLessThanOrEqual(CONFIG.tile);
  });
});
