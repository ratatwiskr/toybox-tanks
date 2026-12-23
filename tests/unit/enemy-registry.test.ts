import { describe, expect, it } from 'vitest';

import {
  allEnemySymbols,
  ENEMY_REGISTRY,
  enemyEntryForKind,
  enemyEntryForSymbol,
  isCoopOnlySymbol,
} from '../../src/sim/enemy-registry';
import { KINDS } from '../../src/sim/kinds';
import { validateMap } from '../../src/sim/maps';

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

describe('enemy registry', () => {
  it('covers every simulation enemy kind exactly once', () => {
    const kinds = ENEMY_REGISTRY.map((entry) => entry.kind).sort();
    const expected = Object.keys(KINDS).sort();

    expect(kinds).toEqual(expected);
    expect(new Set(ENEMY_REGISTRY.map((entry) => entry.symbol)).size).toBe(ENEMY_REGISTRY.length);
    expect(new Set(ENEMY_REGISTRY.map((entry) => entry.name)).size).toBe(ENEMY_REGISTRY.length);
    expect(ENEMY_REGISTRY.map((entry) => entry.name)).toEqual([
      'Sentry',
      'Roamer',
      'Bruiser',
      'Lobber',
      'Prankster',
    ]);
  });

  it('resolves symbols and kinds with the co-op-only case rule', () => {
    for (const entry of ENEMY_REGISTRY) {
      expect(enemyEntryForSymbol(ENEMY_REGISTRY, entry.symbol)).toBe(entry);
      expect(enemyEntryForSymbol(ENEMY_REGISTRY, entry.symbol.toLowerCase())).toBe(entry);
      expect(enemyEntryForKind(ENEMY_REGISTRY, entry.kind)).toBe(entry);
      expect(isCoopOnlySymbol(entry.symbol)).toBe(false);
      expect(isCoopOnlySymbol(entry.symbol.toLowerCase())).toBe(true);
    }

    expect(enemyEntryForSymbol(ENEMY_REGISTRY, '?')).toBeUndefined();
    expect(allEnemySymbols(ENEMY_REGISTRY)).toContain('Ss');
  });

  it('accepts a fake registry entry through the validator', () => {
    const fake = {
      symbol: 'X',
      kind: 'sentry',
      name: 'Test enemy',
      previewColor: '#123456',
      lightColor: '#abcdef',
    } as const;
    const registry = [...ENEMY_REGISTRY, fake];
    const grid = replaceCell(FIXTURE_GRID, 10, 5, 'X');

    const checked = validateMap(
      { grid, expectedEnemies: 5 },
      {
        registry,
      },
    );

    expect(checked.ok, checked.errors.join('; ')).toBe(true);
  });
});
