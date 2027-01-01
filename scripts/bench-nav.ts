import process from 'node:process';

import { createServer } from 'vite';

import type { Command, SimulationEvent, Tank, World } from '../src/sim/types.ts';

interface ConfigShape {
  columns: number;
  width: number;
  tile: number;
  gridY: number;
  rows: number;
  fixedStep: number;
}

interface ConfigModule {
  readonly CONFIG: ConfigShape;
}

interface WorldModule {
  readonly createEmptyWorld: (mode: 'coop' | 'solo') => World;
  readonly createTank: (
    id: string,
    faction: 'enemy' | 'player',
    x: number,
    y: number,
    kind?: 'roamer' | null,
  ) => Tank;
  readonly stepWorld: (
    world: World,
    dt: number,
    commands?: readonly Command[],
  ) => SimulationEvent[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isConfigModule(value: unknown): value is ConfigModule {
  if (!isRecord(value)) return false;
  const config = value['CONFIG'];
  if (!isRecord(config)) return false;
  return (
    typeof config['columns'] === 'number' &&
    typeof config['width'] === 'number' &&
    typeof config['tile'] === 'number' &&
    typeof config['gridY'] === 'number' &&
    typeof config['rows'] === 'number' &&
    typeof config['fixedStep'] === 'number'
  );
}

function isWorldModule(value: unknown): value is WorldModule {
  return (
    isRecord(value) &&
    typeof value['createEmptyWorld'] === 'function' &&
    typeof value['createTank'] === 'function' &&
    typeof value['stepWorld'] === 'function'
  );
}

const TILE = 40;
const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

function runBench(config: ConfigShape, worldModule: WorldModule): void {
  // 48x13 test map: twice today's width.
  Object.assign(config, { columns: 48, width: 1920 });

  const columns = config.columns;
  const rows = config.rows;
  const gridY = config.gridY;
  const tile = config.tile;
  const tileX = (col: number): number => col * tile;
  const tileY = (row: number): number => gridY + row * tile;

  const walls: World['walls'] = [];
  const corks: World['corks'] = [];
  const bumpers: World['bumpers'] = [];

  const addWall = (col: number, row: number): void => {
    walls.push({ x: tileX(col), y: tileY(row), w: tile, h: tile });
  };
  const addCork = (col: number, row: number): void => {
    corks.push({
      id: `c${String(col)},${String(row)}`,
      x: tileX(col),
      y: tileY(row),
      w: tile,
      h: tile,
      hitsRemaining: 3,
      destroyed: false,
    });
  };
  const addBumper = (col: number, row: number): void => {
    bumpers.push({
      id: `o${String(col)},${String(row)}`,
      x: tileX(col),
      y: tileY(row),
      w: tile,
      h: tile,
      flash: 0,
    });
  };

  for (let col = 0; col < columns; col += 1) {
    addWall(col, 0);
    addWall(col, rows - 1);
  }
  for (let row = 1; row < rows - 1; row += 1) {
    addWall(0, row);
    addWall(columns - 1, row);
  }
  for (let row = 2; row <= 10; row += 2) {
    for (const col of [3, 5, 42, 44]) addWall(col, row);
    addCork(7, row);
    addCork(40, row);
  }
  for (let col = 9; col <= 13; col += 2) {
    addBumper(col, 2);
    addBumper(col, 10);
    addBumper(columns - 1 - col, 4);
    addBumper(columns - 1 - col, 8);
  }

  const world = worldModule.createEmptyWorld('coop');
  world.walls = walls;
  world.corks = corks;
  world.bumpers = bumpers;
  world.players = [
    worldModule.createTank('p1', 'player', 900, 240),
    worldModule.createTank('p2', 'player', 1020, 300),
  ];

  const enemyCols = [16, 21, 27, 32];
  const enemyRows = [2, 6, 10];
  for (const row of enemyRows) {
    for (const col of enemyCols) {
      const enemy = worldModule.createTank(
        `e${String(col)}-${String(row)}`,
        'enemy',
        tileX(col) + tile / 2,
        tileY(row) + tile / 2,
        'roamer',
      );
      enemy.cooldown = 999;
      world.enemies.push(enemy);
    }
  }

  const startPositions = world.enemies.map((enemy) => ({ x: enemy.x, y: enemy.y }));
  const fallbackDir: readonly [number, number] = [0, 0];
  const commandsFor = (tick: number): readonly Command[] => {
    const phase = Math.floor(tick / 60) % 4;
    const dir = DIRS[phase] ?? fallbackDir;
    const other = DIRS[(phase + 2) % 4] ?? fallbackDir;
    return [
      { x: dir[0], y: dir[1], turn: 0, fire: false },
      { x: other[0] * 0.5, y: other[1] * 0.5, turn: 0, fire: false },
    ];
  };

  const run = (ticks: number): void => {
    for (let tick = 0; tick < ticks; tick += 1) {
      worldModule.stepWorld(world, config.fixedStep, commandsFor(tick));
    }
  };

  // Warm-up, then time a fixed number of ticks.
  run(120);
  const timedTicks = 600;
  const start = process.hrtime.bigint();
  run(timedTicks);
  const elapsedNs = process.hrtime.bigint() - start;

  let movingEnemies = 0;
  let totalEnemyTravel = 0;
  for (let index = 0; index < world.enemies.length; index += 1) {
    const enemy = world.enemies[index];
    const origin = startPositions[index];
    if (enemy === undefined || origin === undefined) continue;
    const distance = Math.hypot(enemy.x - origin.x, enemy.y - origin.y);
    totalEnemyTravel += distance;
    if (distance > 20) movingEnemies += 1;
  }
  const totalMs = Number(elapsedNs) / 1e6;
  const report = {
    map: `${String(columns)}x${String(rows)}`,
    enemies: world.enemies.length,
    walls: walls.length,
    corks: corks.length,
    bumpers: bumpers.length,
    timedTicks,
    totalMs: Number(totalMs.toFixed(3)),
    msPerTick: Number((totalMs / timedTicks).toFixed(4)),
    movingEnemies,
    totalEnemyTravel: Number(totalEnemyTravel.toFixed(1)),
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

async function main(): Promise<void> {
  const server = await createServer({
    appType: 'custom',
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true },
  });

  try {
    const configLoaded: unknown = await server.ssrLoadModule('/src/config.ts');
    const worldLoaded: unknown = await server.ssrLoadModule('/src/sim/world.ts');
    if (!isConfigModule(configLoaded) || !isWorldModule(worldLoaded)) {
      throw new Error('navigation benchmark could not load config and world modules');
    }
    runBench(configLoaded.CONFIG, worldLoaded);
  } finally {
    await server.close();
  }
}

await main();
