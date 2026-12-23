import { CONFIG } from '../config';
import { hasLineOfSight, type Terrain } from './collision';
import {
  allEnemySymbols,
  ENEMY_REGISTRY,
  isCoopOnlySymbol,
  type EnemyRegistry,
} from './enemy-registry';
import { HORDES_DATA, MAPS_DATA } from './map-data';
import type { Bumper, Cork, Gate, GateSide, Wall } from './types';

export interface GridCell {
  readonly x: number;
  readonly y: number;
}

export interface MapData {
  readonly name: string;
  readonly hint: string;
  readonly expectedEnemies: number;
  readonly grid: string;
}

export interface MapValidation {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly rows: readonly string[];
  // Informational, not an error: destruction may be needed to open a route.
  readonly initiallyReachable: boolean;
  // Authoring aids for the ASCII checker; empty when the grid cannot be flooded.
  readonly unreachable: readonly GridCell[];
  readonly spawnSight: readonly GridCell[];
}

export interface HordeGateData {
  readonly id: string;
  readonly side: GateSide;
  readonly x: number;
  readonly y: number;
}

export interface HordeMapData extends MapData {
  readonly gates: readonly HordeGateData[];
}

export interface HordeMapValidation extends MapValidation {
  readonly index: number;
  readonly map: HordeMapData;
}

export interface ValidateMapOptions {
  readonly registry?: EnemyRegistry;
  readonly duplicateName?: boolean;
}

export interface CampaignMapValidation extends MapValidation {
  readonly index: number;
  readonly map: MapData;
}

// Horde arenas and campaign rooms live in src/sim/map-data.ts so tuning
// stays data-only and separate from validation logic.
export const HORDES: readonly HordeMapData[] = HORDES_DATA;

export function gateCountForMap(map: MapData | undefined): number {
  if (map === undefined || !('gates' in map)) return 0;
  return Array.isArray(map.gates) ? map.gates.length : 0;
}

export const MAP_INTERIOR_COLUMNS = CONFIG.columns - 2;
export const MAP_INTERIOR_ROWS = CONFIG.rows - 2;

// Authored grids contain only the interior. # = wood; C = three-hit cork;
// O = rubber bumper; . = floor; 1/2 = player spawns. Enemy symbols come from
// ENEMY_REGISTRY; uppercase spawns in both modes, lowercase is co-op-only.
// Every enemy must stay reachable without destroying cork. The border is
// automatic.
function validSymbols(registry: EnemyRegistry): string {
  return `#CO.12${allEnemySymbols(registry)}`;
}
export const MAPS: readonly MapData[] = MAPS_DATA;

export function addMapBorder(rows: readonly string[]): string[] {
  const border = '#'.repeat(CONFIG.columns);
  return [border, ...rows.map((row) => `#${row}#`), border];
}

export function terrainFromRows(rows: readonly string[]): Terrain {
  const walls: Wall[] = [];
  const corks: Cork[] = [];
  const bumpers: Bumper[] = [];

  addMapBorder(rows).forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const cell = row[x];
      const px = x * CONFIG.tile;
      const py = CONFIG.gridY + y * CONFIG.tile;
      if (cell === '#') {
        walls.push({ x: px, y: py, w: CONFIG.tile, h: CONFIG.tile });
      } else if (cell === 'C') {
        corks.push({
          id: `c${String(x)},${String(y)}`,
          x: px,
          y: py,
          w: CONFIG.tile,
          h: CONFIG.tile,
          hitsRemaining: 3,
          destroyed: false,
        });
      } else if (cell === 'O') {
        bumpers.push({
          id: `o${String(x)},${String(y)}`,
          x: px,
          y: py,
          w: CONFIG.tile,
          h: CONFIG.tile,
          flash: 0,
        });
      }
    }
  });

  return { walls, corks, bumpers };
}

function hasBlockingErrors(errors: readonly string[]): boolean {
  return errors.length > 0;
}

export function gateSideEntryCell(gate: HordeGateData): GridCell {
  return { x: gate.x, y: gate.y };
}

export function gateWorldGeometry(gate: HordeGateData): Gate {
  // Authored coordinates are interior cells; the permanent border sits one tile
  // outside them. The marker is drawn on the border tile next to the entry cell.
  const entryColumn = gate.x + 1;
  const entryRow = gate.y + 1;
  const entryX = entryColumn * CONFIG.tile + CONFIG.tile / 2;
  const entryY = CONFIG.gridY + entryRow * CONFIG.tile + CONFIG.tile / 2;
  let markerColumn = entryColumn;
  let markerRow = entryRow;
  let angle: number;
  if (gate.side === 'top') {
    markerRow = 0;
    angle = Math.PI / 2;
  } else if (gate.side === 'bottom') {
    markerRow = CONFIG.rows - 1;
    angle = -Math.PI / 2;
  } else if (gate.side === 'left') {
    markerColumn = 0;
    angle = 0;
  } else {
    markerColumn = CONFIG.columns - 1;
    angle = Math.PI;
  }
  return {
    id: gate.id,
    side: gate.side,
    x: markerColumn * CONFIG.tile + CONFIG.tile / 2,
    y: CONFIG.gridY + markerRow * CONFIG.tile + CONFIG.tile / 2,
    angle,
    entryX,
    entryY,
  };
}

function cellCenter(cell: GridCell): { x: number; y: number } {
  // Authored grids exclude the generated wall border, so shift by one tile.
  return {
    x: (cell.x + 1) * CONFIG.tile + CONFIG.tile / 2,
    y: CONFIG.gridY + (cell.y + 1) * CONFIG.tile + CONFIG.tile / 2,
  };
}

function reachableCells(rows: readonly string[], corkBlocks: boolean): Set<string> {
  const visited = new Set<string>();
  const stack: Array<readonly [number, number]> = [];

  rows.forEach((row, y) => {
    const x = row.indexOf('1');
    if (x >= 0) {
      stack.push([x, y]);
    }
  });

  while (stack.length > 0) {
    const next = stack.pop();
    if (next === undefined) {
      break;
    }

    const [x, y] = next;
    const key = `${String(x)},${String(y)}`;
    const cell = rows[y]?.[x];
    if (
      visited.has(key) ||
      cell === undefined ||
      cell === '#' ||
      cell === 'O' ||
      (corkBlocks && cell === 'C')
    ) {
      continue;
    }

    visited.add(key);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }

  return visited;
}

export interface EnemyCounts {
  readonly solo: number;
  readonly coop: number;
}

export function enemyCounts(grid: string, registry: EnemyRegistry = ENEMY_REGISTRY): EnemyCounts {
  const symbols = allEnemySymbols(registry);
  const rows = grid.trim().split(/\r?\n/);
  let solo = 0;
  let coop = 0;

  for (const row of rows) {
    for (const cell of row) {
      if (!symbols.includes(cell)) {
        continue;
      }
      coop += 1;
      if (!isCoopOnlySymbol(cell)) {
        solo += 1;
      }
    }
  }

  return { solo, coop };
}

export function validateMap(
  data: Pick<MapData, 'grid'> & Partial<Pick<MapData, 'name' | 'hint' | 'expectedEnemies'>>,
  options: ValidateMapOptions = {},
): MapValidation {
  const registry = options.registry ?? ENEMY_REGISTRY;
  const symbols = validSymbols(registry);
  const enemySymbols = allEnemySymbols(registry);
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows = data.grid.trim().split(/\r?\n/);
  const spawnCounts = { '1': 0, '2': 0 };
  const spawnPositions: Partial<Record<'1' | '2', GridCell>> = {};
  const enemies: Array<{ symbol: string; x: number; y: number }> = [];
  const counts = enemyCounts(data.grid, registry);
  const unreachable: GridCell[] = [];
  const spawnSight: GridCell[] = [];
  const spawnSightKeys = new Set<string>();
  let initiallyReachable = false;
  const minimumSpawnDistance = 3;

  if (data.name !== undefined) {
    if (data.name.trim() === '') {
      errors.push('Room name must not be empty.');
    } else if (options.duplicateName === true) {
      errors.push(`Room name "${data.name}" is duplicated; room names must be unique.`);
    }
  }
  if (data.hint !== undefined) {
    if (data.hint.trim() === '') {
      errors.push('Room hint must not be empty.');
    } else if (data.hint.length > 120) {
      errors.push(`Room hint is ${String(data.hint.length)} characters; maximum is 120.`);
    }
  }

  if (rows.length !== MAP_INTERIOR_ROWS) {
    errors.push(`Expected ${String(MAP_INTERIOR_ROWS)} interior rows, got ${String(rows.length)}.`);
  }

  rows.forEach((row, y) => {
    if (row.length !== MAP_INTERIOR_COLUMNS) {
      errors.push(
        `Row ${String(y + 1)}: expected ${String(MAP_INTERIOR_COLUMNS)} interior cells, got ${String(row.length)}.`,
      );
    }

    for (let x = 0; x < row.length; x += 1) {
      const cell = row[x];
      if (cell === undefined) {
        continue;
      }

      if (!symbols.includes(cell)) {
        errors.push(`Unknown symbol "${cell}" at row ${String(y + 1)}, column ${String(x + 1)}.`);
      }
      if (cell === '1' || cell === '2') {
        spawnCounts[cell] += 1;
        spawnPositions[cell] = { x, y };
      }
      if (enemySymbols.includes(cell)) {
        enemies.push({ symbol: cell, x, y });
      }
    }
  });

  const shapeValid =
    rows.length === MAP_INTERIOR_ROWS && rows.every((row) => row.length === MAP_INTERIOR_COLUMNS);

  for (const spawn of ['1', '2'] as const) {
    if (spawnCounts[spawn] !== 1) {
      errors.push(`Need exactly one player ${spawn} spawn; found ${String(spawnCounts[spawn])}.`);
    }
  }

  if (counts.coop < 1) {
    errors.push('At least one enemy is required.');
  }
  if (data.expectedEnemies !== undefined && counts.coop !== data.expectedEnemies) {
    errors.push(`Expected ${String(data.expectedEnemies)} enemies; found ${String(counts.coop)}.`);
  }

  for (const enemy of enemies) {
    for (const spawn of ['1', '2'] as const) {
      const position = spawnPositions[spawn];
      if (position === undefined) {
        continue;
      }
      // Chebyshev tile distance keeps a square buffer around each spawn, so a
      // diagonal start cannot sit just outside straight-line range.
      const distance = Math.max(Math.abs(enemy.x - position.x), Math.abs(enemy.y - position.y));
      if (distance <= minimumSpawnDistance) {
        errors.push(
          `Enemy "${enemy.symbol}" at row ${String(enemy.y + 1)}, column ${String(enemy.x + 1)} is within ${String(minimumSpawnDistance)} tiles of player spawn ${spawn}.`,
        );
      }
    }
  }

  // Reachability is still useful when metadata or symbol errors exist, but only
  // when the grid shape and player 1 spawn make the flood fill meaningful.
  if (shapeValid && spawnCounts['1'] === 1) {
    const initial = reachableCells(rows, true);
    initiallyReachable = rows.every((row, y) =>
      Array.from(row).every(
        (cell, x) =>
          cell === '#' || cell === 'C' || cell === 'O' || initial.has(`${String(x)},${String(y)}`),
      ),
    );

    // Acceptance requires all non-wall cells, including cork cells, to be
    // reachable after destruction. An initial cork-blocked route is allowed.
    const cleared = reachableCells(rows, false);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x += 1) {
        const cell = row[x];
        if (
          cell !== undefined &&
          cell !== '#' &&
          cell !== 'O' &&
          !cleared.has(`${String(x)},${String(y)}`)
        ) {
          errors.push(`Unreachable floor at row ${String(y + 1)}, column ${String(x + 1)}.`);
          unreachable.push({ x, y });
        }
      }
    });

    const spawn2 = spawnPositions['2'];
    if (
      spawnCounts['2'] === 1 &&
      spawn2 !== undefined &&
      !cleared.has(`${String(spawn2.x)},${String(spawn2.y)}`)
    ) {
      errors.push('Player spawn 2 is not reachable from player spawn 1.');
    }

    for (const enemy of enemies) {
      if (!initial.has(`${String(enemy.x)},${String(enemy.y)}`)) {
        errors.push(
          `Enemy "${enemy.symbol}" at row ${String(enemy.y + 1)}, column ${String(enemy.x + 1)} is unreachable without destroying cork.`,
        );
      }
    }

    if (!hasBlockingErrors(errors)) {
      const terrain = terrainFromRows(rows);
      for (const enemy of enemies) {
        const key = `${String(enemy.x)},${String(enemy.y)}`;
        for (const spawn of ['1', '2'] as const) {
          const position = spawnPositions[spawn];
          if (position === undefined) {
            continue;
          }
          const enemyCenter = cellCenter(enemy);
          const spawnCenter = cellCenter(position);
          if (hasLineOfSight(terrain, enemyCenter.x, enemyCenter.y, spawnCenter.x, spawnCenter.y)) {
            warnings.push(
              `Enemy "${enemy.symbol}" at row ${String(enemy.y + 1)}, column ${String(enemy.x + 1)} has line of sight to player spawn ${spawn}.`,
            );
            if (!spawnSightKeys.has(key)) {
              spawnSightKeys.add(key);
              spawnSight.push({ x: enemy.x, y: enemy.y });
            }
          }
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    rows,
    initiallyReachable,
    unreachable,
    spawnSight,
  };
}

// Validate the authored campaign once, keeping each room's result so boot UI and
// authoring tools can report every problem without loading a world.
export function validateCampaign(maps: readonly MapData[]): readonly CampaignMapValidation[] {
  const nameCounts = new Map<string, number>();
  for (const map of maps) {
    nameCounts.set(map.name, (nameCounts.get(map.name) ?? 0) + 1);
  }

  return maps.map((map, index) => ({
    ...validateMap(map, { duplicateName: (nameCounts.get(map.name) ?? 1) > 1 }),
    index,
    map,
  }));
}

// Horde validation replaces authored enemies with declared border gates. Every
// gate entry must reach both player spawns with intact cork treated as solid, so
// no gate can be sealed at wave start.
export function validateHordeMap(
  data: HordeMapData,
  options: ValidateMapOptions = {},
): MapValidation {
  const registry = options.registry ?? ENEMY_REGISTRY;
  const enemySymbols = allEnemySymbols(registry);
  const hordeSymbols = `#CO.12`;
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows = data.grid.trim().split(/\r?\n/);
  const spawnCounts = { '1': 0, '2': 0 };
  const spawnPositions: Partial<Record<'1' | '2', GridCell>> = {};
  const unreachable: GridCell[] = [];
  const spawnSight: GridCell[] = [];
  const gateIds = new Set<string>();
  let initiallyReachable = false;
  const minimumSpawnDistance = 3;

  if (data.name.trim() === '') {
    errors.push('Arena name must not be empty.');
  } else if (options.duplicateName === true) {
    errors.push(`Arena name "${data.name}" is duplicated; arena names must be unique.`);
  }
  if (data.hint.trim() === '') {
    errors.push('Arena hint must not be empty.');
  } else if (data.hint.length > 120) {
    errors.push(`Arena hint is ${String(data.hint.length)} characters; maximum is 120.`);
  }

  if (rows.length !== MAP_INTERIOR_ROWS) {
    errors.push(`Expected ${String(MAP_INTERIOR_ROWS)} interior rows, got ${String(rows.length)}.`);
  }

  rows.forEach((row, y) => {
    if (row.length !== MAP_INTERIOR_COLUMNS) {
      errors.push(
        `Row ${String(y + 1)}: expected ${String(MAP_INTERIOR_COLUMNS)} interior cells, got ${String(row.length)}.`,
      );
    }
    for (let x = 0; x < row.length; x += 1) {
      const cell = row[x];
      if (cell === undefined) {
        continue;
      }
      if (enemySymbols.includes(cell)) {
        errors.push(
          `Horde maps must not contain enemy symbols (found "${cell}" at row ${String(y + 1)}, column ${String(x + 1)}).`,
        );
      } else if (!hordeSymbols.includes(cell)) {
        errors.push(`Unknown symbol "${cell}" at row ${String(y + 1)}, column ${String(x + 1)}.`);
      }
      if (cell === '1' || cell === '2') {
        spawnCounts[cell] += 1;
        spawnPositions[cell] = { x, y };
      }
    }
  });

  const shapeValid =
    rows.length === MAP_INTERIOR_ROWS && rows.every((row) => row.length === MAP_INTERIOR_COLUMNS);

  for (const spawn of ['1', '2'] as const) {
    if (spawnCounts[spawn] !== 1) {
      errors.push(`Need exactly one player ${spawn} spawn; found ${String(spawnCounts[spawn])}.`);
    }
  }

  if (data.gates.length === 0) {
    errors.push('At least one gate is required.');
  }

  const expectedEntry = (gate: HordeGateData): GridCell | null => {
    if (gate.side === 'top') return { x: gate.x, y: 0 };
    if (gate.side === 'bottom') return { x: gate.x, y: MAP_INTERIOR_ROWS - 1 };
    if (gate.side === 'left') return { x: 0, y: gate.y };
    return { x: MAP_INTERIOR_COLUMNS - 1, y: gate.y };
  };

  for (const gate of data.gates) {
    if (gate.id.trim() === '') {
      errors.push('Gate id must not be empty.');
    } else if (gateIds.has(gate.id)) {
      errors.push(`Gate id "${gate.id}" is duplicated; gate ids must be unique.`);
    }
    gateIds.add(gate.id);

    const inBounds =
      Number.isInteger(gate.x) &&
      Number.isInteger(gate.y) &&
      gate.x >= 0 &&
      gate.x < MAP_INTERIOR_COLUMNS &&
      gate.y >= 0 &&
      gate.y < MAP_INTERIOR_ROWS;
    const expected = expectedEntry(gate);
    if (!inBounds || expected === null) {
      errors.push(`Gate "${gate.id}" has an out-of-bounds entry cell.`);
      continue;
    }
    if (gate.x !== expected.x || gate.y !== expected.y) {
      errors.push(
        `Gate "${gate.id}" on the ${gate.side} border must use entry cell row ${String(expected.y + 1)}, column ${String(expected.x + 1)}.`,
      );
    }
    const entryCell = rows[expected.y]?.[expected.x];
    if (entryCell !== '.') {
      errors.push(
        `Gate "${gate.id}" entry cell at row ${String(expected.y + 1)}, column ${String(expected.x + 1)} must be passable floor.`,
      );
    }
    for (const spawn of ['1', '2'] as const) {
      const position = spawnPositions[spawn];
      if (position === undefined) {
        continue;
      }
      const distance = Math.max(
        Math.abs(expected.x - position.x),
        Math.abs(expected.y - position.y),
      );
      if (distance <= minimumSpawnDistance) {
        errors.push(
          `Gate "${gate.id}" entry at row ${String(expected.y + 1)}, column ${String(expected.x + 1)} is within ${String(minimumSpawnDistance)} tiles of player spawn ${spawn}.`,
        );
      }
    }
  }

  if (shapeValid && spawnCounts['1'] === 1) {
    const initial = reachableCells(rows, true);
    initiallyReachable = rows.every((row, y) =>
      Array.from(row).every(
        (cell, x) =>
          cell === '#' || cell === 'C' || cell === 'O' || initial.has(`${String(x)},${String(y)}`),
      ),
    );

    const cleared = reachableCells(rows, false);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x += 1) {
        const cell = row[x];
        if (
          cell !== undefined &&
          cell !== '#' &&
          cell !== 'O' &&
          !cleared.has(`${String(x)},${String(y)}`)
        ) {
          errors.push(`Unreachable floor at row ${String(y + 1)}, column ${String(x + 1)}.`);
          unreachable.push({ x, y });
        }
      }
    });

    for (const gate of data.gates) {
      const entry = expectedEntry(gate);
      if (entry === null) continue;
      if (!initial.has(`${String(entry.x)},${String(entry.y)}`)) {
        errors.push(
          `Gate "${gate.id}" entry at row ${String(entry.y + 1)}, column ${String(entry.x + 1)} cannot reach player spawn 1 without destroying cork.`,
        );
      }
    }
    const spawn2 = spawnPositions['2'];
    if (
      spawnCounts['2'] === 1 &&
      spawn2 !== undefined &&
      !initial.has(`${String(spawn2.x)},${String(spawn2.y)}`)
    ) {
      errors.push('Player spawn 2 cannot be reached from player spawn 1 without destroying cork.');
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    rows,
    initiallyReachable,
    unreachable,
    spawnSight,
  };
}

export function validateHordes(maps: readonly HordeMapData[]): readonly HordeMapValidation[] {
  const nameCounts = new Map<string, number>();
  for (const map of maps) {
    nameCounts.set(map.name, (nameCounts.get(map.name) ?? 0) + 1);
  }

  return maps.map((map, index) => ({
    ...validateHordeMap(map, { duplicateName: (nameCounts.get(map.name) ?? 1) > 1 }),
    index,
    map,
  }));
}
