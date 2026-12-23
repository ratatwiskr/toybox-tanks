import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import {
  addMapBorder,
  enemyCounts,
  MAP_INTERIOR_COLUMNS,
  MAP_INTERIOR_ROWS,
  MAPS,
  type MapData,
  validateCampaign,
  validateMap,
} from '../../src/sim/maps';
import { createWorld } from '../../src/sim/world';

// Test-owned interior grid. Format and loader tests use copied fixtures so that
// adding, editing, or reordering campaign rooms cannot change their expectations.
const FIXTURE_GRID = `......................
......................
..S................S..
......................
.........##...........
..S................S..
......................
......................
......................
...1..............2...
......................`;

function replaceCell(grid: string, x: number, y: number, cell: string): string {
  const rows = grid.split('\n');
  const row = rows[y];
  if (row === undefined) {
    throw new Error(`No row ${String(y)}`);
  }
  rows[y] = `${row.slice(0, x)}${cell}${row.slice(x + 1)}`;
  return rows.join('\n');
}

function emptyFixtureGrid(): string {
  let grid = FIXTURE_GRID;
  for (const [x, y] of [
    [2, 2],
    [19, 2],
    [2, 5],
    [19, 5],
  ] as const) {
    grid = replaceCell(grid, x, y, '.');
  }
  return grid;
}

describe('map validation', () => {
  it('accepts a well-formed interior and reports it as initially reachable', () => {
    const checked = validateMap({ grid: FIXTURE_GRID, expectedEnemies: 4 });

    expect(checked.ok, checked.errors.join('; ')).toBe(true);
    expect(checked.rows).toHaveLength(MAP_INTERIOR_ROWS);
    expect(checked.rows.every((row) => row.length === MAP_INTERIOR_COLUMNS)).toBe(true);
    expect(checked.initiallyReachable).toBe(true);
  });

  it('adds the closed border outside the authored interior', () => {
    const checked = validateMap({ grid: FIXTURE_GRID });
    const bordered = addMapBorder(checked.rows);

    expect(bordered).toHaveLength(CONFIG.rows);
    expect(bordered.every((row) => row.length === CONFIG.columns)).toBe(true);

    for (let x = 0; x < CONFIG.columns; x += 1) {
      expect(bordered[0]?.[x]).toBe('#');
      expect(bordered[CONFIG.rows - 1]?.[x]).toBe('#');
    }
    for (let y = 0; y < CONFIG.rows; y += 1) {
      expect(bordered[y]?.[0]).toBe('#');
      expect(bordered[y]?.[CONFIG.columns - 1]).toBe('#');
    }

    // The outermost authored tile stays interior; the wall is placed outside it.
    expect(bordered[1]?.[1]).toBe(checked.rows[0]?.[0]);
    expect(bordered[1]?.[CONFIG.columns - 2]).toBe(checked.rows[0]?.[MAP_INTERIOR_COLUMNS - 1]);
    expect(bordered[CONFIG.rows - 2]?.[1]).toBe(checked.rows[MAP_INTERIOR_ROWS - 1]?.[0]);
    expect(bordered[CONFIG.rows - 2]?.[CONFIG.columns - 2]).toBe(
      checked.rows[MAP_INTERIOR_ROWS - 1]?.[MAP_INTERIOR_COLUMNS - 1],
    );
  });

  it('treats a spawn on the outermost authored row as interior', () => {
    let grid = replaceCell(FIXTURE_GRID, 3, 9, '.');
    grid = replaceCell(grid, 2, 2, '.');
    grid = replaceCell(grid, 0, 0, '1');

    const checked = validateMap({ grid });
    expect(checked.ok, checked.errors.join('; ')).toBe(true);

    const bordered = addMapBorder(checked.rows);
    expect(bordered[1]?.[1]).toBe('1');
    expect(bordered[0]?.[1]).toBe('#');
    expect(bordered[1]?.[0]).toBe('#');
    expect(bordered.every((row, y) => row[0] === '#' || y === 0)).toBe(true);
  });

  it('rejects malformed dimensions, symbols, spawns, borders, and enemy counts', () => {
    const shortGrid = FIXTURE_GRID.split('\n')
      .map((row, index) => (index === 0 ? row.slice(1) : row))
      .join('\n');

    const tooShort = validateMap({ grid: '#' });
    expect(tooShort.ok).toBe(false);
    expect(tooShort.errors).toContain('Expected 11 interior rows, got 1.');

    const wrongWidth = validateMap({ grid: shortGrid });
    expect(wrongWidth.ok).toBe(false);
    expect(wrongWidth.errors).toContain('Row 1: expected 22 interior cells, got 21.');

    const unknown = validateMap({ grid: replaceCell(FIXTURE_GRID, 5, 5, '?') });
    expect(unknown.ok).toBe(false);
    expect(unknown.errors).toContain('Unknown symbol "?" at row 6, column 6.');

    const missingSpawn = validateMap({ grid: replaceCell(FIXTURE_GRID, 3, 9, '.') });
    expect(missingSpawn.ok).toBe(false);
    expect(missingSpawn.errors).toContain('Need exactly one player 1 spawn; found 0.');

    const duplicateSpawn = validateMap({ grid: replaceCell(FIXTURE_GRID, 0, 0, '1') });
    expect(duplicateSpawn.ok).toBe(false);
    expect(duplicateSpawn.errors).toContain('Need exactly one player 1 spawn; found 2.');

    const wrongEnemyCount = validateMap({ grid: FIXTURE_GRID, expectedEnemies: 1 });
    expect(wrongEnemyCount.ok).toBe(false);
    expect(wrongEnemyCount.errors).toContain('Expected 1 enemies; found 4.');

    let noEnemies = replaceCell(FIXTURE_GRID, 2, 2, '.');
    noEnemies = replaceCell(noEnemies, 19, 2, '.');
    noEnemies = replaceCell(noEnemies, 2, 5, '.');
    noEnemies = replaceCell(noEnemies, 19, 5, '.');
    const missingEnemies = validateMap({ grid: noEnemies });
    expect(missingEnemies.ok).toBe(false);
    expect(missingEnemies.errors).toContain('At least one enemy is required.');
  });

  it('accepts every enemy symbol and counts co-op-only lowercase entries', () => {
    let grid = replaceCell(FIXTURE_GRID, 2, 2, 'R');
    grid = replaceCell(grid, 19, 2, 'B');
    grid = replaceCell(grid, 2, 5, 'L');
    grid = replaceCell(grid, 19, 5, 'M');
    grid = replaceCell(grid, 4, 5, 's');
    grid = replaceCell(grid, 5, 5, 'r');
    grid = replaceCell(grid, 6, 5, 'b');
    grid = replaceCell(grid, 7, 5, 'l');
    grid = replaceCell(grid, 8, 5, 'm');

    const checked = validateMap({ grid, expectedEnemies: 9 });

    expect(checked.ok, checked.errors.join('; ')).toBe(true);
  });

  it('rejects unreachable interior floor', () => {
    let grid = FIXTURE_GRID;
    grid = replaceCell(grid, 4, 5, '#');
    grid = replaceCell(grid, 6, 5, '#');
    grid = replaceCell(grid, 5, 4, '#');
    grid = replaceCell(grid, 5, 6, '#');

    const checked = validateMap({ grid });
    expect(checked.ok).toBe(false);
    expect(checked.errors.some((error) => error.includes('Unreachable floor'))).toBe(true);
  });

  it('treats rubber bumpers as blocking for reachability', () => {
    let grid = FIXTURE_GRID;
    for (const [x, y] of [
      [4, 5],
      [6, 5],
      [5, 4],
      [5, 6],
    ] as const) {
      grid = replaceCell(grid, x, y, 'O');
    }

    const checked = validateMap({ grid });
    expect(checked.ok).toBe(false);
    expect(checked.errors).toContain('Unreachable floor at row 6, column 6.');
    expect(checked.unreachable).toContainEqual({ x: 5, y: 5 });
  });

  it('keeps reachability markers when metadata or symbol errors also exist', () => {
    let grid = FIXTURE_GRID;
    grid = replaceCell(grid, 4, 5, '#');
    grid = replaceCell(grid, 6, 5, '#');
    grid = replaceCell(grid, 5, 4, '#');
    grid = replaceCell(grid, 5, 6, '#');
    grid = replaceCell(grid, 10, 5, '?');

    const checked = validateMap({ name: ' ', grid });

    expect(checked.ok).toBe(false);
    expect(checked.errors).toContain('Room name must not be empty.');
    expect(checked.errors).toContain('Unknown symbol "?" at row 6, column 11.');
    expect(checked.errors).toContain('Unreachable floor at row 6, column 6.');
    expect(checked.unreachable).toContainEqual({ x: 5, y: 5 });
  });

  it('rejects an unreachable second spawn with an explicit message', () => {
    let grid = FIXTURE_GRID;
    for (const [x, y] of [
      [17, 9],
      [19, 9],
      [18, 8],
      [18, 10],
    ] as const) {
      grid = replaceCell(grid, x, y, '#');
    }

    const checked = validateMap({ grid });

    expect(checked.ok).toBe(false);
    expect(checked.errors).toContain('Player spawn 2 is not reachable from player spawn 1.');
    expect(checked.unreachable).toContainEqual({ x: 18, y: 9 });
  });

  it('accepts rubber bumper props as solid terrain', () => {
    const grid = replaceCell(FIXTURE_GRID, 13, 4, 'O');
    const checked = validateMap({ grid, expectedEnemies: 4 });

    expect(checked.ok, checked.errors.join('; ')).toBe(true);
    expect(checked.initiallyReachable).toBe(true);
  });

  it('rejects an enemy within three Chebyshev tiles of a player spawn', () => {
    const orthogonal = validateMap({ grid: replaceCell(FIXTURE_GRID, 4, 8, 'R') });

    expect(orthogonal.ok).toBe(false);
    expect(orthogonal.errors).toContain(
      'Enemy "R" at row 9, column 5 is within 3 tiles of player spawn 1.',
    );

    const diagonal = validateMap({ grid: replaceCell(FIXTURE_GRID, 6, 6, 'R') });

    expect(diagonal.ok).toBe(false);
    expect(diagonal.errors).toContain(
      'Enemy "R" at row 7, column 7 is within 3 tiles of player spawn 1.',
    );
  });

  it('rejects empty metadata and duplicate room names', () => {
    const grid = FIXTURE_GRID;
    const expectedEnemies = 4;

    const emptyName = validateMap({ name: '  ', hint: 'Fine.', grid, expectedEnemies });
    expect(emptyName.errors).toContain('Room name must not be empty.');

    const emptyHint = validateMap({ name: 'Fine', hint: ' ', grid, expectedEnemies });
    expect(emptyHint.errors).toContain('Room hint must not be empty.');

    const longHint = validateMap({
      name: 'Fine',
      hint: 'x'.repeat(121),
      grid,
      expectedEnemies,
    });
    expect(longHint.errors).toContain('Room hint is 121 characters; maximum is 120.');

    const checks = validateCampaign([
      { name: 'Same Room', hint: 'First.', grid, expectedEnemies },
      { name: 'Same Room', hint: 'Second.', grid, expectedEnemies },
    ]);
    expect(checks.map((check) => check.ok)).toEqual([false, false]);
    expect(checks[0]?.errors).toContain(
      'Room name "Same Room" is duplicated; room names must be unique.',
    );
  });

  it('warns about line of sight to a spawn without blocking the map', () => {
    const grid = replaceCell(emptyFixtureGrid(), 3, 5, 'S');
    const checked = validateMap({ grid });

    expect(checked.ok, checked.errors.join('; ')).toBe(true);
    expect(checked.warnings).toContain(
      'Enemy "S" at row 6, column 4 has line of sight to player spawn 1.',
    );
    expect(checked.spawnSight).toContainEqual({ x: 3, y: 5 });

    const blocked = validateMap({ grid: replaceCell(grid, 3, 7, '#') });
    expect(blocked.ok, blocked.errors.join('; ')).toBe(true);
    expect(
      blocked.warnings.some((warning) => warning.includes('line of sight to player spawn 1')),
    ).toBe(false);
  });

  it('rejects enemies sealed behind cork even when cork could be destroyed', () => {
    let grid = replaceCell(emptyFixtureGrid(), 5, 5, 'S');
    for (const [x, y] of [
      [4, 5],
      [6, 5],
      [5, 4],
      [5, 6],
    ] as const) {
      grid = replaceCell(grid, x, y, 'C');
    }

    const checked = validateMap({ grid });

    expect(checked.ok).toBe(false);
    expect(checked.initiallyReachable).toBe(false);
    expect(checked.errors).toContain(
      'Enemy "S" at row 6, column 6 is unreachable without destroying cork.',
    );
  });
});

function roomNamed(name: string): MapData {
  const map = MAPS.find((candidate) => candidate.name === name);
  if (map === undefined) {
    throw new Error(`Missing map: ${name}`);
  }
  return map;
}

describe('campaign maps', () => {
  it('provides unique, well-formed metadata for every room', () => {
    const names = new Set<string>();

    for (const map of MAPS) {
      expect(map.name.trim(), 'room name').not.toBe('');
      expect(map.hint.trim(), `${map.name} hint`).not.toBe('');
      expect(Number.isInteger(map.expectedEnemies), map.name).toBe(true);
      expect(map.expectedEnemies, map.name).toBeGreaterThan(0);
      expect(names.has(map.name), `duplicate room name: ${map.name}`).toBe(false);
      names.add(map.name);
    }

    expect(MAPS.length).toBeGreaterThan(0);
    expect(names.size).toBe(MAPS.length);
  });

  it('uses the one-hit Bruiser hint for Corner Shark', () => {
    const hint = roomNamed('Corner Shark').hint;
    expect(hint).toContain('Bruiser');
    expect(hint).not.toContain('5 hits');
  });

  it('derives solo and co-op enemy counts from symbol case', () => {
    const first = MAPS[0];
    if (first === undefined) {
      throw new Error('Missing first map');
    }

    expect(enemyCounts(first.grid)).toEqual({ solo: 2, coop: 2 });
    expect(enemyCounts(roomNamed('Corner Shark').grid)).toEqual({ solo: 2, coop: 3 });
    expect(enemyCounts(roomNamed('Confetti Cannons').grid)).toEqual({ solo: 4, coop: 5 });
    expect(enemyCounts(roomNamed('Prank Alley').grid)).toEqual({ solo: 3, coop: 4 });
  });

  it('keeps the shared-revive teaching room with a co-op reinforcement', () => {
    const room = roomNamed('Second Chance');
    const counts = enemyCounts(room.grid);
    expect(counts.coop).toBe(counts.solo + 1);
    expect(room.expectedEnemies).toBe(counts.coop);
    expect(room.hint).toContain('revive');

    const checked = validateMap(room);
    expect(checked.ok, checked.errors.join('; ')).toBe(true);
    expect(checked.initiallyReachable).toBe(true);
    expect(checked.rows.join('')).toContain('1');
    expect(checked.rows.join('')).toContain('2');
  });

  it('ships a full 50-room campaign ordered by pressure with solo-friendly threats', () => {
    expect(MAPS.length).toBe(50);
    const weight: Record<string, number> = { S: 1, R: 1.2, B: 1.5, L: 1.4, M: 1.3 };
    const pressure = (grid: string): number => {
      let score = 0;
      for (const cell of grid) {
        const upper = cell.toUpperCase();
        const value = weight[upper];
        if (value !== undefined) {
          score += value * (cell === upper ? 1 : 0.35);
        } else if (cell === '#' || cell === 'C' || cell === 'O') {
          score += 0.03;
        }
      }
      return score;
    };
    const scores = MAPS.map((map) => pressure(map.grid));
    expect(scores.every((score, index) => index === 0 || score >= (scores[index - 1] ?? 0))).toBe(
      true,
    );
    for (const map of MAPS) {
      expect(map.grid.includes('S'), `${map.name} needs a sentry for a solo Decoy`).toBe(true);
    }
    for (const map of MAPS.slice(1)) {
      expect(/[srblm]/.test(map.grid), `${map.name} needs a co-op-only enemy`).toBe(true);
    }
  });

  it('validates every authored interior', () => {
    for (const map of MAPS) {
      const checked = validateMap(map);
      expect(checked.ok, `${map.name}: ${checked.errors.join('; ')}`).toBe(true);
      expect(checked.rows).toHaveLength(MAP_INTERIOR_ROWS);
      expect(checked.rows.every((row) => row.length === MAP_INTERIOR_COLUMNS)).toBe(true);
      expect(checked.initiallyReachable, map.name).toBe(true);
      expect(
        checked.errors.some((error) => error.includes('unreachable without destroying cork')),
        map.name,
      ).toBe(false);
    }
  });

  it('validates the whole campaign once for boot', () => {
    const checks = validateCampaign(MAPS);

    expect(checks).toHaveLength(MAPS.length);
    expect(checks.map((check) => check.index)).toEqual(MAPS.map((_, index) => index));
    expect(
      checks.every((check) => check.ok),
      checks.flatMap((c) => c.errors).join('; '),
    ).toBe(true);
  });

  it('flags only an injected bad room', () => {
    const source = MAPS[0];
    if (source === undefined) {
      throw new Error('Missing first map');
    }
    const broken: MapData = {
      ...source,
      name: 'Broken Test Room',
      grid: replaceCell(source.grid, 5, 5, '?'),
    };
    const maps = [...MAPS.slice(0, 3), broken, ...MAPS.slice(3)];
    const checks = validateCampaign(maps);

    expect(checks.filter((check) => !check.ok).map((check) => check.map.name)).toEqual([
      'Broken Test Room',
    ]);
  });

  it('keeps every campaign enemy reachable with intact cork', () => {
    for (const name of ['Cork Keep', 'Spiral', 'The Fortress', 'Double Bunker', 'The Gauntlet']) {
      const checked = validateMap(roomNamed(name));
      expect(checked.ok, `${name}: ${checked.errors.join('; ')}`).toBe(true);
      expect(checked.initiallyReachable, name).toBe(true);
    }
  });

  it('loads every campaign room in both modes with its declared contents', () => {
    const borderWalls = CONFIG.columns * 2 + (CONFIG.rows - 2) * 2;

    for (const [index, map] of MAPS.entries()) {
      const coop = createWorld(index, 'coop');
      const checked = validateMap(map);
      const cells = checked.rows.join('');

      const counts = enemyCounts(map.grid);
      expect(coop.room, map.name).toBe(index);
      expect(coop.players, map.name).toHaveLength(2);
      expect(coop.enemies, map.name).toHaveLength(counts.coop);
      expect(coop.walls, map.name).toHaveLength(
        borderWalls + Array.from(cells).filter((cell) => cell === '#').length,
      );
      expect(coop.corks, map.name).toHaveLength(
        Array.from(cells).filter((cell) => cell === 'C').length,
      );
      expect(coop.bumpers, map.name).toHaveLength(
        Array.from(cells).filter((cell) => cell === 'O').length,
      );

      const solo = createWorld(index, 'solo');
      expect(solo.room, map.name).toBe(index);
      expect(solo.players, map.name).toHaveLength(1);
      expect(solo.enemies, map.name).toHaveLength(counts.solo);
      expect(solo.walls, map.name).toEqual(coop.walls);
      expect(solo.corks, map.name).toEqual(coop.corks);
      expect(solo.bumpers, map.name).toEqual(coop.bumpers);
    }
  });
});
