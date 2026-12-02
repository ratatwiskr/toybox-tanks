import { CONFIG } from '../config';
import {
  allEnemySymbols,
  ENEMY_REGISTRY,
  isCoopOnlySymbol,
  type EnemyRegistry,
} from './enemy-registry';

export interface MapData {
  readonly name: string;
  readonly hint: string;
  readonly expectedEnemies: number;
  readonly grid: string;
}

export interface MapValidation {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly rows: readonly string[];
  // Informational, not an error: destruction may be needed to open a route.
  readonly initiallyReachable: boolean;
}

export interface ValidateMapOptions {
  readonly registry?: EnemyRegistry;
}

export interface CampaignMapValidation extends MapValidation {
  readonly index: number;
  readonly map: MapData;
}

export const MAP_INTERIOR_COLUMNS = CONFIG.columns - 2;
export const MAP_INTERIOR_ROWS = CONFIG.rows - 2;

// Authored grids contain only the interior. # = wood; C = three-hit cork;
// . = floor; 1/2 = player spawns. Enemy symbols come from ENEMY_REGISTRY;
// uppercase spawns in both modes, lowercase is co-op-only. The border is
// automatic.
function validSymbols(registry: EnemyRegistry): string {
  return `#C.12${allEnemySymbols(registry)}`;
}
export const MAPS: readonly MapData[] = [
  {
    name: 'First Bounce',
    hint: 'Try the outer rails: every shell gets one bounce.',
    expectedEnemies: 2,
    grid: `......................
......................
...S..##.....##...S...
......##.....##.......
......................
......................
.........####.........
......................
......................
...1..............2...
......................`,
  },
  {
    name: 'The Courtyard',
    hint: 'A roamer patrols the courtyard. Use the cork cover, but watch your flanks.',
    expectedEnemies: 2,
    grid: `......................
....S............R....
...CCC......CCC.......
...C........C.........
......................
.....########.........
......................
.....C......C.........
...CCC......CCC.......
...1..............2...
......................`,
  },
  {
    name: 'Block Party',
    hint: 'Sentries hold the lanes while roamers change position. Watch both routes.',
    expectedEnemies: 3,
    grid: `......................
..R......#..S.........
....#....#........#...
....#....#....#...#...
....#....#....#...#...
....#.........#...#...
....#.........#.......
........###...#.....R.
......................
..1..............2....
......................`,
  },
  {
    name: 'Together Through',
    hint: 'Cover each other: roamers can approach while sentries hold the long lanes.',
    expectedEnemies: 4,
    grid: `......................
..S..........R........
.........#.....###..R.
...###...#............
.........#............
.........#............
..................#...
.....###.....###..#...
...........S......#...
..1.................2.
......................`,
  },
  {
    name: 'Cork Keep',
    hint: 'The bruiser guards the cork keep. Watch for bank shots as roamers close in.',
    expectedEnemies: 5,
    grid: `......................
..R................S..
......................
...##..........##.....
...##...CCC....##.....
........CBC...........
...##...CCC....##.....
...##..........##.....
..S................R..
......................
...1..............2...`,
  },
  {
    name: 'Crossfire Alley',
    hint: 'Roamers move between the lanes. Cross together without crowding the same corridor.',
    expectedEnemies: 4,
    grid: `..S................R..
...##...##...##...##..
...##...##...##...##..
......................
..CCCC........CCCC....
......R......S........
..CCCC........CCCC....
......................
...##...##...##...##..
...1..............2...
......................`,
  },
  {
    name: 'Pillars of Salt',
    hint: 'Bruisers bank shots off the pillars. Move when their aiming lines turn toward you.',
    expectedEnemies: 6,
    grid: `......................
....B...#....#...S....
........#....#........
..#........#........#.
......C........C......
......C...R.R..C......
......C........C......
..#........#........#.
........#....#........
....S...#....#...B....
...1..............2...`,
  },
  {
    name: 'Choke Point',
    hint: 'The bruiser watches the choke point. Keep room to dodge its bank shots.',
    expectedEnemies: 4,
    grid: `..R................S..
......................
...####.........####..
...#...............#..
...#......B.R......#..
...#......CCC......#..
...#......CCC......#..
...#...............#..
...####.........####..
......................
...1..............2...`,
  },
  {
    name: 'Cork Sieve',
    hint: 'The lobber shoots over the cork wall. Watch the landing ring while opening a route.',
    expectedEnemies: 4,
    grid: `..S...R........L...R..
......................
......................
.CCCCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCCCC.
......................
......................
......##........##....
......##........##....
......................
...1..............2...`,
  },
  {
    name: 'The Fortress',
    hint: 'A lobber reaches over the fortress walls while a bruiser guards the core. Keep moving.',
    expectedEnemies: 6,
    grid: `..S...R....R...L......
..CCCCCCCCCCCCCCCC....
..C..............C....
..C..CCCCCCCCCC..C....
.....#........#.......
.....#...B.S..#.......
.....#........#.......
..C..##########..C....
..C..............C....
...1..............2...
......................`,
  },
  {
    name: 'Spiral',
    hint: 'The lobber threatens from the cork core. Work inward while watching for bank shots.',
    expectedEnemies: 4,
    grid: `......................
..R...############....
......#..........#....
..#...#...CCC....#...S
..#...#...CLC....#....
..#...#...CCC....#....
..#...#..........#....
..#...#####..#####....
..#...................
........B.............
...1..............2...`,
  },
  {
    name: 'Double Bunker',
    hint: 'The bunkers hold a lobber and a bruiser. Clear the roaming guards before committing to a breach.',
    expectedEnemies: 6,
    grid: `..R...S........R...S..
..CCCCC........CCCCC..
..C...C........C...C..
..C.L.C...##...C.B.C..
..CCCCC...##...CCCCC..
......................
........######........
......................
...##............##...
......................
...1..............2...`,
  },
  {
    name: 'The Labyrinth',
    hint: 'Walls stop direct fire, not lobbed shots. Watch landing rings and bank-shot warnings.',
    expectedEnemies: 4,
    grid: `..R................S..
...#.CCCC....CCCC.#...
...#.C..........C.#...
.....C.##.##.##.C.....
.####..#......#..####.
.......#.L..B.#.......
.####..#......#..####.
.....C.##.##.##.C.....
...#.C..........C.#...
...1..............2...
......................`,
  },
  {
    name: 'The Gauntlet',
    hint: 'Split the pressure: track the roamers, dodge bank shots, and watch for lobbed shells.',
    expectedEnemies: 5,
    grid: `..R................B..
..#.....S.L.R......#..
..#...CCCCCCCCC....#..
..#...C.......C....#..
......C.......C.......
......C.......C.......
......C.......C.......
..#...CCCCCCCCC....#..
..#................#..
......................
...1..............2...`,
  },
  {
    name: 'Ring of Fire',
    hint: 'Mixed enemies surround you. Keep moving, watch landing rings, and leave room to dodge bank shots.',
    expectedEnemies: 9,
    grid: `..S...R....B...L...R..
..C...#...C..C...#...C
......................
...##..............##.
...##...R......B...##.
........C......C......
...##...S......R...##.
...##..............##.
......................
..C...#...C..C...#...C
...1..............2...`,
  },
  {
    name: 'Roaming Patrol',
    hint: 'Roamers drive around and shoot on sight. Sentries hold their spot.',
    expectedEnemies: 3,
    grid: `......................
..R...####....####....
..........C...........
......##........##....
......................
...C......S.......C...
......................
......##........##..R.
..........C...........
...1..............2...
......................`,
  },
  {
    name: 'Corner Shark',
    hint: 'The Bruiser banks shells around corners. Watch the red line, then move! 5 hits to kill.',
    expectedEnemies: 3,
    grid: `......................
..........##..........
..B.......##.......R..
..........##..........
....####......####....
....#..........#......
....#....C..C...#..b..
....####......####....
......................
...1..............2...
......................`,
  },
  {
    name: 'Confetti Cannons',
    hint: 'Lobbers ignore walls: a red ring shows where the pom lands. Keep moving, then rush them!',
    expectedEnemies: 5,
    grid: `......................
..L.......##.......L..
..........##..........
...C......##......C...
...........l..........
.....####....####.....
.....#..........#.....
.....####....####.....
..R..............R....
...1..............2...
......................`,
  },
  {
    name: 'Prank Alley',
    hint: 'Pranksters lay jack-in-the-box mines. Shoot them from afar. Your own mine: G / Slash, press again to detonate.',
    expectedEnemies: 4,
    grid: `......................
..M....##......##..M..
.......##......##.....
......................
...C....C....C....C...
......................
.....##..........##...
.....##....R.....##...
......................
...1..............2...
..........m...........`,
  },
];

export function addMapBorder(rows: readonly string[]): string[] {
  const border = '#'.repeat(CONFIG.columns);
  return [border, ...rows.map((row) => `#${row}#`), border];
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
    if (visited.has(key) || cell === undefined || cell === '#' || (corkBlocks && cell === 'C')) {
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
  data: Pick<MapData, 'grid'> & Partial<Pick<MapData, 'expectedEnemies'>>,
  options: ValidateMapOptions = {},
): MapValidation {
  const registry = options.registry ?? ENEMY_REGISTRY;
  const symbols = validSymbols(registry);
  const errors: string[] = [];
  const rows = data.grid.trim().split(/\r?\n/);
  const spawnCounts = { '1': 0, '2': 0 };
  const counts = enemyCounts(data.grid, registry);
  let initiallyReachable = false;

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
      }
    }
  });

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

  if (errors.length === 0) {
    const initial = reachableCells(rows, true);
    initiallyReachable = rows.every((row, y) =>
      Array.from(row).every(
        (cell, x) => cell === '#' || cell === 'C' || initial.has(`${String(x)},${String(y)}`),
      ),
    );

    // Acceptance requires all non-wall cells, including cork cells, to be
    // reachable after destruction. An initial cork-blocked route is allowed.
    const cleared = reachableCells(rows, false);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x += 1) {
        const cell = row[x];
        if (cell !== undefined && cell !== '#' && !cleared.has(`${String(x)},${String(y)}`)) {
          errors.push(`Unreachable floor at row ${String(y + 1)}, column ${String(x + 1)}.`);
        }
      }
    });
  }

  return { ok: errors.length === 0, errors, rows, initiallyReachable };
}

// Validate the authored campaign once, keeping each room's result so boot UI and
// authoring tools can report every problem without loading a world.
export function validateCampaign(maps: readonly MapData[]): readonly CampaignMapValidation[] {
  return maps.map((map, index) => ({
    ...validateMap(map),
    index,
    map,
  }));
}
