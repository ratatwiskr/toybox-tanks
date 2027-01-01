import { CONFIG } from '../config';
import { isSolidCork, type Terrain } from './collision';
import type { Cork, NavGrid, Point, Tank, World } from './types';

export function cellOf(x: number, y: number): Point {
  return {
    x: Math.max(0, Math.min(CONFIG.columns - 1, Math.floor(x / CONFIG.tile))),
    y: Math.max(0, Math.min(CONFIG.rows - 1, Math.floor((y - CONFIG.gridY) / CONFIG.tile))),
  };
}

export function centerOf(cell: Point): Point {
  return {
    x: cell.x * CONFIG.tile + CONFIG.tile / 2,
    y: CONFIG.gridY + cell.y * CONFIG.tile + CONFIG.tile / 2,
  };
}

function cellCount(): number {
  return CONFIG.columns * CONFIG.rows;
}

function obstacleIndex(x: number, y: number): number {
  const column = x / CONFIG.tile;
  const row = (y - CONFIG.gridY) / CONFIG.tile;
  if (!Number.isInteger(column) || !Number.isInteger(row)) return -1;
  if (column < 0 || row < 0 || column >= CONFIG.columns || row >= CONFIG.rows) return -1;
  return row * CONFIG.columns + column;
}

// 0 = open, 1 = permanent wall/bumper, 2 = solid cork (looked up in corkAt).
function blockedAt(nav: NavGrid, index: number): boolean {
  const kind = nav.blocked[index];
  if (kind === 1) return true;
  if (kind !== 2) return false;
  const cork = nav.corkAt[index];
  return cork !== null && cork !== undefined && isSolidCork(cork);
}

export function buildNavGrid(terrain: Terrain): NavGrid {
  const blocked = new Uint8Array(cellCount());
  const corkAt: Array<Cork | null> = new Array<Cork | null>(cellCount()).fill(null);
  for (const wall of terrain.walls) {
    const index = obstacleIndex(wall.x, wall.y);
    if (index >= 0) blocked[index] = 1;
  }
  for (const bumper of terrain.bumpers) {
    const index = obstacleIndex(bumper.x, bumper.y);
    if (index >= 0) blocked[index] = 1;
  }
  for (const cork of terrain.corks) {
    if (!isSolidCork(cork)) continue;
    const index = obstacleIndex(cork.x, cork.y);
    if (index >= 0 && blocked[index] !== 1) {
      blocked[index] = 2;
      corkAt[index] = cork;
    }
  }
  return {
    blocked,
    corkAt,
    walls: terrain.walls,
    bumpers: terrain.bumpers,
    corks: terrain.corks,
    wallCount: terrain.walls.length,
    bumperCount: terrain.bumpers.length,
    corkCount: terrain.corks.length,
  };
}

function gridCurrent(world: World, nav: NavGrid): boolean {
  return (
    nav.walls === world.walls &&
    nav.bumpers === world.bumpers &&
    nav.corks === world.corks &&
    nav.wallCount === world.walls.length &&
    nav.bumperCount === world.bumpers.length &&
    nav.corkCount === world.corks.length
  );
}

export function ensureNavGrid(world: World): NavGrid {
  const nav = world.nav;
  if (gridCurrent(world, nav)) return nav;
  const next = buildNavGrid(world);
  world.nav = next;
  return next;
}

// Recompute one cell after cork changes. Walls, bumpers, and other solid corks
// in the same cell keep it blocked.
export function updateNavCell(world: World, cell: Point): void {
  const nav = ensureNavGrid(world);
  if (cell.x < 0 || cell.y < 0 || cell.x >= CONFIG.columns || cell.y >= CONFIG.rows) return;
  const x = cell.x * CONFIG.tile;
  const y = CONFIG.gridY + cell.y * CONFIG.tile;
  let permanent = false;
  for (const wall of world.walls) {
    if (wall.x === x && wall.y === y) {
      permanent = true;
      break;
    }
  }
  if (!permanent) {
    for (const bumper of world.bumpers) {
      if (bumper.x === x && bumper.y === y) {
        permanent = true;
        break;
      }
    }
  }
  const index = cell.y * CONFIG.columns + cell.x;
  if (permanent) {
    nav.blocked[index] = 1;
    nav.corkAt[index] = null;
    return;
  }
  const cork = world.corks.find(
    (candidate) => isSolidCork(candidate) && candidate.x === x && candidate.y === y,
  );
  nav.blocked[index] = cork === undefined ? 0 : 2;
  nav.corkAt[index] = cork ?? null;
}

export function passable(world: World, cell: Point): boolean {
  const x = cell.x * CONFIG.tile;
  const y = CONFIG.gridY + cell.y * CONFIG.tile;
  if (x < 0 || y < 0 || x + CONFIG.tile > CONFIG.width || y + CONFIG.tile > CONFIG.height) {
    return false;
  }
  if (cell.x < 0 || cell.y < 0 || cell.x >= CONFIG.columns || cell.y >= CONFIG.rows) {
    return false;
  }
  const nav = ensureNavGrid(world);
  return !blockedAt(nav, cell.y * CONFIG.columns + cell.x);
}

export function bfs(
  world: World,
  start: Point,
  goal: (cell: Point) => boolean,
  blocked?: (cell: Point) => boolean,
): Point[] | null {
  const columns = CONFIG.columns;
  const rows = CONFIG.rows;
  if (start.x < 0 || start.y < 0 || start.x >= columns || start.y >= rows) return null;
  const nav = ensureNavGrid(world);
  const total = columns * rows;
  const came = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  const startIndex = start.y * columns + start.x;
  came[startIndex] = startIndex;
  let head = 0;
  let tail = 0;
  queue[tail] = startIndex;
  tail += 1;

  const visit = (from: number, nx: number, ny: number): void => {
    const index = ny * columns + nx;
    if (came[index] !== -1 || blockedAt(nav, index)) return;
    if (blocked?.({ x: nx, y: ny }) ?? false) return;
    came[index] = from;
    queue[tail] = index;
    tail += 1;
  };

  while (head < tail) {
    const current = queue[head];
    head += 1;
    if (current === undefined) break;
    const cx = current % columns;
    const cy = (current - cx) / columns;
    const cell = { x: cx, y: cy };
    if (goal(cell) && !(blocked?.(cell) ?? false)) {
      const path: Point[] = [];
      let cursor = current;
      while (true) {
        const px = cursor % columns;
        const py = (cursor - px) / columns;
        path.push(centerOf({ x: px, y: py }));
        if (cursor === startIndex) break;
        const parent = came[cursor];
        if (parent === undefined || parent < 0) break;
        cursor = parent;
      }
      path.reverse();
      return path;
    }
    if (cx + 1 < columns) visit(current, cx + 1, cy);
    if (cx > 0) visit(current, cx - 1, cy);
    if (cy + 1 < rows) visit(current, cx, cy + 1);
    if (cy > 0) visit(current, cx, cy - 1);
  }
  return null;
}

export function pathTo(
  world: World,
  from: Point,
  to: Point,
  blocked?: (cell: Point) => boolean,
): Point[] {
  if (!passable(world, to) || (blocked?.(to) ?? false)) return [];
  const path = bfs(world, from, (cell) => cell.x === to.x && cell.y === to.y, blocked);
  if (path === null) return [];
  // The start cell centre is behind the tank while it drives through its cell;
  // skip it so a reused path never pulls the tank back to that centre.
  return path.length > 1 ? path.slice(1) : [];
}

export function planPatrol(world: World, tank: Tank, blocked?: (cell: Point) => boolean): Point[] {
  const start = cellOf(tank.x, tank.y);
  const nav = ensureNavGrid(world);
  const columns = CONFIG.columns;
  const rows = CONFIG.rows;
  const candidates: Point[] = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      if (blockedAt(nav, y * columns + x)) continue;
      const cell = { x, y };
      if (blocked?.(cell) ?? false) continue;
      if (Math.abs(x - start.x) + Math.abs(y - start.y) < 3) continue;
      candidates.push(cell);
    }
  }
  if (candidates.length === 0) return [];
  const pick =
    candidates[Math.floor(((tank.phase * 1000) % 1) * candidates.length)] ?? candidates[0];
  if (pick === undefined) return [];
  return pathTo(world, start, pick, blocked);
}

export function fleePath(
  world: World,
  tank: Tank,
  from: Point,
  blocked?: (cell: Point) => boolean,
): Point[] {
  const start = cellOf(tank.x, tank.y);
  const threat = cellOf(from.x, from.y);
  const path = bfs(
    world,
    start,
    (cell) => {
      const d = Math.abs(cell.x - threat.x) + Math.abs(cell.y - threat.y);
      return d >= 6 && (cell.x !== start.x || cell.y !== start.y);
    },
    blocked,
  );
  return path ?? [];
}
