import { CONFIG } from '../config';
import { CHASSIS } from './chassis';
import { firstTerrain, hasLOS, moveTank } from './collision';
import { layMine, shoot } from './combat';
import { HORDE } from './horde';
import { ENEMY_NAV, KINDS, MINE } from './kinds';
import { solveBank } from './ballistics';
import { cellOf, fleePath, passable, planPatrol, pathTo } from './nav';
import { spawnPom } from './poms';
import type { EnemyAi, Mine, Point, SimulationEvent, Tank, World } from './types';

export function angleDelta(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

export function turnToward(a: number, b: number, max: number): number {
  const delta = angleDelta(a, b);
  return a + Math.max(-max, Math.min(max, delta));
}

// Deterministic per-enemy offset so timed replans do not land on one tick.
export function staggeredReplanDelay(index: number): number {
  const slot = index >= 0 ? index % 4 : 0;
  return ENEMY_NAV.replanInterval * (1 - slot / 16);
}

function planStaleForEmpty(ai: EnemyAi, here: Point, target: Point): boolean {
  if (here.x === target.x && here.y === target.y) return true;
  const goal = ai.goalCell;
  const from = ai.planCell;
  return (
    goal !== null &&
    from !== null &&
    goal.x === target.x &&
    goal.y === target.y &&
    from.x === here.x &&
    from.y === here.y
  );
}

// Reuse a chase path until a trigger fires: target cell change, empty or
// blocked path, no progress, or the timed replan interval. Aiming stays outside.
function chasePath(world: World, enemy: Tank, goalX: number, goalY: number, dt: number): void {
  const ai = enemy.ai;
  const here = cellOf(enemy.x, enemy.y);
  const targetCell = cellOf(goalX, goalY);
  ai.repath -= dt;
  const goalChanged =
    ai.goalCell === null || ai.goalCell.x !== targetCell.x || ai.goalCell.y !== targetCell.y;
  let replan = goalChanged || ai.repath <= 0;
  if (ai.path.length > 0) {
    const next = ai.path[0];
    if (next !== undefined && !passable(world, cellOf(next.x, next.y))) replan = true;
  } else if (!planStaleForEmpty(ai, here, targetCell)) {
    replan = true;
  }
  ai.stuck += dt;
  if (ai.stuck >= ENEMY_NAV.stuckWindow) {
    const moved = Math.hypot(enemy.x - ai.stuckX, enemy.y - ai.stuckY);
    if (ai.path.length > 0 && moved < ENEMY_NAV.stuckMinMove) replan = true;
    ai.stuck = 0;
    ai.stuckX = enemy.x;
    ai.stuckY = enemy.y;
  }
  if (!replan) return;
  const path = pathTo(world, here, targetCell);
  ai.path = path;
  ai.goalCell = { x: targetCell.x, y: targetCell.y };
  ai.planCell = { x: here.x, y: here.y };
  ai.repath = staggeredReplanDelay(world.enemies.indexOf(enemy));
}

function clearChasePlan(enemy: Tank): void {
  enemy.ai.goalCell = null;
  enemy.ai.planCell = null;
}

function isLure(player: Tank): boolean {
  return player.chassis !== null && CHASSIS[player.chassis].lure;
}

// Lure chassis take priority over distance when an enemy picks a player target
// from its existing eligible set. Without a lure the order is unchanged.
function targetOrder(enemy: Tank, a: Tank, b: Tank): number {
  const lureA = isLure(a) ? 1 : 0;
  const lureB = isLure(b) ? 1 : 0;
  if (lureA !== lureB) return lureB - lureA;
  return Math.hypot(a.x - enemy.x, a.y - enemy.y) - Math.hypot(b.x - enemy.x, b.y - enemy.y);
}

function preferredTargets(players: readonly Tank[]): readonly Tank[] {
  const lures = players.filter(isLure);
  return lures.length > 0 ? lures : players;
}

function allyAvoidance(
  world: World,
  tank: Tank,
  dirX: number,
  dirY: number,
): { x: number; y: number } {
  let steerX = 0;
  let steerY = 0;
  for (const ally of world.enemies) {
    if (!ally.alive || ally.id === tank.id) continue;
    const relX = ally.x - tank.x;
    const relY = ally.y - tank.y;
    const dist = Math.hypot(relX, relY);
    const range = tank.r + ally.r + 26;
    if (dist < 1e-6 || dist >= range) continue;
    if (relX * dirX + relY * dirY <= 0) continue;
    const lateral = dirX * relY - dirY * relX;
    const side = Math.abs(lateral) > 0.5 ? lateral : Math.sin(tank.phase * 7) >= 0 ? 1 : -1;
    const nx = side > 0 ? dirY : -dirY;
    const ny = side > 0 ? -dirX : dirX;
    const weight = 1 - dist / range;
    steerX += nx * weight;
    steerY += ny * weight;
  }
  return { x: steerX, y: steerY };
}

function allyInShotLine(world: World, enemy: Tank, angle: number, maxDistance: number): boolean {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  for (const ally of world.enemies) {
    if (!ally.alive || ally.id === enemy.id) continue;
    const relX = ally.x - enemy.x;
    const relY = ally.y - enemy.y;
    const along = relX * ux + relY * uy;
    if (along <= 0 || along > maxDistance) continue;
    const lateral = Math.abs(relX * uy - relY * ux);
    if (lateral < ally.r + CONFIG.shellRadius + 1) return true;
  }
  return false;
}

function allyBlocksShot(world: World, enemy: Tank, target: Tank): boolean {
  const distance = Math.hypot(target.x - enemy.x, target.y - enemy.y);
  const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  return allyInShotLine(world, enemy, angle, distance);
}

// Sentries step off their spawn gate so later allies can enter behind them.
function clearGateEntry(world: World, enemy: Tank, dt: number): void {
  for (const gate of world.gates) {
    const dist = Math.hypot(enemy.x - gate.entryX, enemy.y - gate.entryY);
    if (dist >= enemy.r + HORDE.entryClearance + 8) continue;
    const speed = 55;
    const px = enemy.x;
    const py = enemy.y;
    moveTank(world, enemy, Math.cos(gate.angle) * speed * dt, Math.sin(gate.angle) * speed * dt);
    enemy.vx = (enemy.x - px) / Math.max(dt, 1e-6);
    enemy.vy = (enemy.y - py) / Math.max(dt, 1e-6);
    enemy.heading = gate.angle;
    return;
  }
}

export function followPath(
  world: World,
  tank: Tank,
  path: Point[],
  speed: number,
  dt: number,
): void {
  if (path.length === 0) return;
  const next = path[0];
  if (next === undefined) return;
  const dx = next.x - tank.x;
  const dy = next.y - tank.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 6) {
    path.shift();
    if (path.length === 0) return;
  }
  const n = path[0];
  if (n === undefined) return;
  const vx = n.x - tank.x;
  const vy = n.y - tank.y;
  const d = Math.hypot(vx, vy);
  if (d < 1e-6) return;
  let dirX = vx / d;
  let dirY = vy / d;
  const avoid = allyAvoidance(world, tank, dirX, dirY);
  if (avoid.x !== 0 || avoid.y !== 0) {
    const combinedX = dirX + avoid.x * 1.4;
    const combinedY = dirY + avoid.y * 1.4;
    const combinedLength = Math.hypot(combinedX, combinedY);
    if (combinedLength > 1e-6) {
      dirX = combinedX / combinedLength;
      dirY = combinedY / combinedLength;
    }
  }
  const mx = dirX * speed * dt;
  const my = dirY * speed * dt;
  const px = tank.x;
  const py = tank.y;
  moveTank(world, tank, mx, my);
  tank.vx = (tank.x - px) / Math.max(dt, 1e-6);
  tank.vy = (tank.y - py) / Math.max(dt, 1e-6);
  tank.heading = Math.atan2(vy, vx);
  tank.angle = turnToward(
    tank.angle,
    tank.heading,
    (tank.kind ? KINDS[tank.kind].hullTurn : 0) * dt,
  );
  tank.track += Math.hypot(mx, my) * 0.08;
}

function updateSentry(world: World, enemy: Tank, dt: number, events?: SimulationEvent[]): void {
  clearGateEntry(world, enemy, dt);
  const visible = world.players
    .filter((player) => player.alive && hasLOS(world, enemy, player))
    .sort((a, b) => targetOrder(enemy, a, b));
  const target = visible[0];

  if (target === undefined) {
    enemy.charge = 0;
    enemy.targetId = null;
    return;
  }

  if (enemy.targetId !== target.id) {
    enemy.charge = 0;
    enemy.targetId = target.id;
  }

  const aim = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  enemy.angle = aim;

  const canFire = (): boolean =>
    hasLOS(world, enemy, target) && !allyBlocksShot(world, enemy, target);
  if (enemy.cooldown <= 0 && Math.abs(angleDelta(enemy.angle, aim)) < 0.09 && canFire()) {
    if (enemy.charge <= 1e-8) {
      events?.push({ type: 'enemy-telegraph', id: enemy.id });
    }
    enemy.charge += dt;

    if (enemy.charge >= CONFIG.enemyTelegraph) {
      // Require actual barrel alignment and unobstructed shell-radius clearance
      // at the firing instant. No prediction and no planned ricochets.
      if (canFire()) {
        shoot(world, enemy, events);
      }
      enemy.charge = 0;
    }
  } else {
    enemy.charge = 0;
  }
}

function updateRoamer(world: World, enemy: Tank, dt: number, events?: SimulationEvent[]): void {
  const spec = KINDS.roamer;
  enemy.ai.lost += dt;
  const visible = world.players
    .filter(
      (player) => player.alive && Math.hypot(player.x - enemy.x, player.y - enemy.y) <= spec.vision,
    )
    .filter((player) => hasLOS(world, enemy, player))
    .sort((a, b) => targetOrder(enemy, a, b));
  const target = visible[0];
  if (target !== undefined) {
    enemy.ai.mode = 'chase';
    enemy.ai.lost = 0;
    enemy.ai.last = { x: target.x, y: target.y };
    enemy.targetId = target.id;
    const lead = spec.hunt;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const aim = Math.atan2(ty - enemy.y, tx - enemy.x);
    chasePath(world, enemy, target.x, target.y, dt);
    followPath(world, enemy, enemy.ai.path, spec.speed, dt);
    enemy.angle = aim;
    const canFire = (): boolean =>
      hasLOS(world, enemy, target) && !allyBlocksShot(world, enemy, target);
    if (enemy.cooldown <= 0 && Math.abs(angleDelta(enemy.angle, aim)) < 0.12 && canFire()) {
      if (enemy.charge <= 1e-8) {
        events?.push({ type: 'enemy-telegraph', id: enemy.id });
      }
      enemy.charge += dt;
      if (enemy.charge >= spec.tele) {
        if (canFire()) {
          shoot(world, enemy, events);
        }
        enemy.charge = 0;
      }
    } else {
      enemy.charge = 0;
    }
    return;
  }

  enemy.charge = 0;
  enemy.targetId = null;
  if (enemy.ai.mode === 'chase' && enemy.ai.lost < 2 && enemy.ai.last !== null) {
    chasePath(world, enemy, enemy.ai.last.x, enemy.ai.last.y, dt);
    if (enemy.ai.path.length > 0) {
      followPath(world, enemy, enemy.ai.path, spec.speed, dt);
      return;
    }
  }
  enemy.ai.mode = 'patrol';
  clearChasePlan(enemy);
  if (enemy.ai.path.length === 0) {
    enemy.ai.wait -= dt;
    if (enemy.ai.wait <= 0) {
      enemy.ai.path = planPatrol(world, enemy);
      enemy.ai.wait = 0.4;
    }
  } else {
    followPath(world, enemy, enemy.ai.path, spec.speed, dt);
  }
}

function bruiserCooldown(world: World, _enemy: Tank): number {
  const spec = KINDS.bruiser;
  // PR 3: 1 HP means no HP-based rage branch.
  return world.mode === 'coop' ? spec.cd * 0.85 : spec.cd;
}

function updateBruiser(world: World, enemy: Tank, dt: number, events?: SimulationEvent[]): void {
  const spec = KINDS.bruiser;
  const speed = spec.speed;
  enemy.ai.lost += dt;

  const inVision = world.players
    .filter(
      (player) => player.alive && Math.hypot(player.x - enemy.x, player.y - enemy.y) <= spec.vision,
    )
    .sort((a, b) => targetOrder(enemy, a, b));
  const visible = inVision.filter((player) => hasLOS(world, enemy, player));
  const nearest = visible[0] ?? inVision[0];

  if (nearest !== undefined) {
    enemy.ai.mode = 'chase';
    enemy.ai.lost = 0;
    enemy.ai.last = { x: nearest.x, y: nearest.y };
    enemy.targetId = nearest.id;

    // movement/chase toward nearest in vision
    chasePath(world, enemy, nearest.x, nearest.y, dt);
    followPath(world, enemy, enemy.ai.path, speed, dt);

    // if currently telegraphing a bank plan, continue it
    if (enemy.ai.plan !== null) {
      enemy.angle = enemy.ai.plan.solution.angle;
      enemy.ai.plan = { ...enemy.ai.plan, time: enemy.ai.plan.time - dt };
      if (enemy.ai.plan.time <= 0 && enemy.cooldown <= 0) {
        enemy.angle = enemy.ai.plan.solution.angle;
        if (!allyInShotLine(world, enemy, enemy.angle, 240) && shoot(world, enemy, events)) {
          enemy.cooldown = bruiserCooldown(world, enemy);
        }
        enemy.ai.plan = null;
        enemy.charge = 0;
      }
      return;
    }

    // try to acquire a bank solution when ready
    if (enemy.cooldown <= 0) {
      let bank: ReturnType<typeof solveBank> = null;
      for (const player of preferredTargets(inVision)) {
        if (allyBlocksShot(world, enemy, player)) continue;
        const sol = solveBank(world, enemy, player);
        if (sol !== null && (bank === null || sol.score < bank.score)) bank = sol;
      }
      if (bank !== null) {
        enemy.ai.plan = { solution: bank, time: spec.teleBank };
        enemy.charge = 0;
        enemy.angle = bank.angle;
        events?.push({ type: 'enemy-telegraph', id: enemy.id });
        return;
      }
    }

    // fallback: direct LOS fire
    enemy.ai.plan = null;
    if (visible[0] !== undefined) {
      const directTarget = visible[0];
      const aim = Math.atan2(directTarget.y - enemy.y, directTarget.x - enemy.x);
      enemy.angle = aim;
      const canFireDirect = (): boolean =>
        hasLOS(world, enemy, directTarget) && !allyBlocksShot(world, enemy, directTarget);
      if (enemy.cooldown <= 0 && Math.abs(angleDelta(enemy.angle, aim)) < 0.12 && canFireDirect()) {
        if (enemy.charge <= 1e-8) {
          events?.push({ type: 'enemy-telegraph', id: enemy.id });
        }
        enemy.charge += dt;
        if (enemy.charge >= spec.tele) {
          if (canFireDirect() && shoot(world, enemy, events)) {
            enemy.cooldown = bruiserCooldown(world, enemy);
          }
          enemy.charge = 0;
        }
      } else {
        enemy.charge = 0;
      }
      return;
    }

    enemy.charge = 0;
    return;
  }

  enemy.charge = 0;
  enemy.ai.plan = null;
  enemy.targetId = null;
  if (enemy.ai.mode === 'chase' && enemy.ai.lost < 2 && enemy.ai.last !== null) {
    chasePath(world, enemy, enemy.ai.last.x, enemy.ai.last.y, dt);
    if (enemy.ai.path.length > 0) {
      followPath(world, enemy, enemy.ai.path, speed, dt);
      return;
    }
  }
  enemy.ai.mode = 'patrol';
  clearChasePlan(enemy);
  if (enemy.ai.path.length === 0) {
    enemy.ai.wait -= dt;
    if (enemy.ai.wait <= 0) {
      enemy.ai.path = planPatrol(world, enemy);
      enemy.ai.wait = 0.4;
    }
  } else {
    followPath(world, enemy, enemy.ai.path, speed, dt);
  }
}

function updateLobber(world: World, enemy: Tank, dt: number, events?: SimulationEvent[]): void {
  const spec = KINDS.lobber;
  const target = world.players
    .filter(
      (player) => player.alive && Math.hypot(player.x - enemy.x, player.y - enemy.y) <= spec.vision,
    )
    .sort((a, b) => targetOrder(enemy, a, b))[0];

  if (target === undefined) {
    enemy.charge = 0;
    enemy.targetId = null;
    if (enemy.ai.mode !== 'patrol') {
      enemy.ai.mode = 'patrol';
      enemy.ai.path = [];
    }
    if (enemy.ai.path.length > 0) {
      followPath(world, enemy, enemy.ai.path, spec.speed, dt);
    } else if (enemy.ai.wait > 0) {
      enemy.ai.wait -= dt;
    } else {
      enemy.ai.path = planPatrol(world, enemy);
      enemy.ai.wait = 0.5;
    }
    enemy.angle = turnToward(
      enemy.angle,
      enemy.heading + Math.sin(world.time * 1.1 + enemy.phase) * 0.7,
      spec.turn * 0.5 * dt,
    );
    return;
  }

  const distance = Math.hypot(target.x - enemy.x, target.y - enemy.y);
  const aim = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  enemy.angle = aim;
  enemy.targetId = target.id;
  enemy.ai.last = { x: target.x, y: target.y };

  // Artillery keeps its distance: retreat, and never fire while too close.
  if (distance < spec.minRange) {
    enemy.charge = 0;
    if (enemy.ai.mode !== 'flee') {
      enemy.ai.mode = 'flee';
      enemy.ai.path = fleePath(world, enemy, target);
      enemy.ai.wait = 0.5;
    } else if (enemy.ai.path.length === 0) {
      // Re-plan a retreat at a bounded rate if the first path was exhausted.
      enemy.ai.wait -= dt;
      if (enemy.ai.wait <= 0) {
        enemy.ai.path = fleePath(world, enemy, target);
        enemy.ai.wait = 0.5;
      }
    }
    if (enemy.ai.path.length > 0) {
      followPath(world, enemy, enemy.ai.path, spec.speed * 1.6, dt);
    }
    enemy.angle = aim;
    return;
  }

  if (enemy.ai.mode === 'flee') {
    enemy.ai.path = [];
  }
  enemy.ai.mode = 'chase';

  if (enemy.cooldown <= 0 && Math.abs(angleDelta(enemy.angle, aim)) < 0.3) {
    if (enemy.charge <= 1e-8) {
      events?.push({ type: 'enemy-telegraph', id: enemy.id });
    }
    enemy.charge += dt;
    if (enemy.charge >= spec.tele) {
      enemy.charge = 0;
      spawnPom(world, enemy, target, events);
    }
  } else {
    enemy.charge = 0;
  }
}

function nearestOwnMine(world: World, enemy: Tank): Mine | null {
  let nearest: Mine | null = null;
  let best = Infinity;
  for (const mine of world.mines) {
    if (mine.dead || mine.ownerId !== enemy.id) continue;
    const distance = Math.hypot(mine.x - enemy.x, mine.y - enemy.y);
    if (distance < best) {
      best = distance;
      nearest = mine;
    }
  }
  return nearest;
}

function mineEscapeDirection(
  world: World,
  enemy: Tank,
  mine: Mine,
  reach: number,
): { x: number; y: number } {
  let awayX = enemy.x - mine.x;
  let awayY = enemy.y - mine.y;
  const distance = Math.hypot(awayX, awayY);
  if (distance > 1e-6) {
    awayX /= distance;
    awayY /= distance;
  } else {
    awayX = Math.cos(enemy.heading);
    awayY = Math.sin(enemy.heading);
  }
  const base = Math.atan2(awayY, awayX);
  for (const offset of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
    const angle = base + offset;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    if (firstTerrain(world, enemy.x, enemy.y, ux * reach, uy * reach, enemy.r) === null) {
      return { x: ux, y: uy };
    }
  }
  return { x: awayX, y: awayY };
}

function escapeOwnMine(world: World, enemy: Tank, dt: number): void {
  const mine = nearestOwnMine(world, enemy);
  if (mine === null) return;
  const speed = KINDS.prankster.speed * 1.4;
  const direction = mineEscapeDirection(world, enemy, mine, speed * MINE.armEnemy);
  const px = enemy.x;
  const py = enemy.y;
  moveTank(world, enemy, direction.x * speed * dt, direction.y * speed * dt);
  enemy.vx = (enemy.x - px) / Math.max(dt, 1e-6);
  enemy.vy = (enemy.y - py) / Math.max(dt, 1e-6);
  enemy.heading = Math.atan2(direction.y, direction.x);
  enemy.track += Math.hypot(enemy.x - px, enemy.y - py) * 0.08;
}

function ownMineBlocksCell(world: World, enemy: Tank, cell: Point): boolean {
  const clearance = enemy.r + MINE.r;
  const minX = cell.x * CONFIG.tile;
  const minY = CONFIG.gridY + cell.y * CONFIG.tile;
  const maxX = minX + CONFIG.tile;
  const maxY = minY + CONFIG.tile;
  for (const mine of world.mines) {
    if (mine.dead || mine.ownerId !== enemy.id) continue;
    const qx = Math.max(minX, Math.min(mine.x, maxX));
    const qy = Math.max(minY, Math.min(mine.y, maxY));
    if (Math.hypot(mine.x - qx, mine.y - qy) < clearance) return true;
  }
  return false;
}

function stripUnsafeMineWaypoints(world: World, enemy: Tank, path: Point[]): Point[] {
  const clearance = enemy.r + MINE.r;
  let index = 0;
  while (index < path.length) {
    const point = path[index];
    if (point === undefined) break;
    const nearMine = world.mines.some(
      (mine) =>
        !mine.dead &&
        mine.ownerId === enemy.id &&
        Math.hypot(point.x - mine.x, point.y - mine.y) < clearance,
    );
    if (!nearMine) break;
    index += 1;
  }
  return path.slice(index);
}

function updatePrankster(world: World, enemy: Tank, dt: number, events?: SimulationEvent[]): void {
  const spec = KINDS.prankster;
  enemy.mineCooldown = Math.max(0, enemy.mineCooldown - dt);

  if (enemy.ai.mineEscape > 0) {
    enemy.ai.mineEscape = Math.max(0, enemy.ai.mineEscape - dt);
    escapeOwnMine(world, enemy, dt);
    enemy.angle = enemy.heading;
    return;
  }

  const ownMineBlocked = (cell: Point): boolean => ownMineBlocksCell(world, enemy, cell);
  const target = world.players
    .filter(
      (player) =>
        player.alive &&
        Math.hypot(player.x - enemy.x, player.y - enemy.y) <= spec.vision &&
        hasLOS(world, enemy, player),
    )
    .sort((a, b) => targetOrder(enemy, a, b))[0];
  const seen = target !== undefined;

  if (target !== undefined) {
    enemy.ai.mode = 'flee';
    enemy.ai.last = { x: target.x, y: target.y };
    enemy.targetId = target.id;
    if (enemy.ai.path.length === 0) {
      enemy.ai.path = stripUnsafeMineWaypoints(
        world,
        enemy,
        fleePath(world, enemy, target, ownMineBlocked),
      );
    }
  } else {
    enemy.charge = 0;
    enemy.targetId = null;
    if (enemy.ai.mode === 'flee') {
      enemy.ai.mode = 'patrol';
      enemy.ai.path = [];
    }
  }

  if (enemy.ai.path.length > 0) {
    followPath(world, enemy, enemy.ai.path, spec.speed * (seen ? 1.4 : 1), dt);
  } else if (enemy.ai.wait > 0) {
    enemy.ai.wait -= dt;
  } else {
    enemy.ai.path = stripUnsafeMineWaypoints(
      world,
      enemy,
      planPatrol(world, enemy, ownMineBlocked),
    );
    enemy.ai.wait = 0.5;
  }

  enemy.angle = enemy.heading;

  const ownMines = world.mines.filter((mine) => mine.ownerId === enemy.id && !mine.dead).length;
  if (
    enemy.mineCooldown <= 0 &&
    ownMines < spec.maxMines &&
    world.players.every(
      (player) => !player.alive || Math.hypot(player.x - enemy.x, player.y - enemy.y) > 80,
    ) &&
    world.mines.every((mine) => mine.dead || Math.hypot(mine.x - enemy.x, mine.y - enemy.y) > 55)
  ) {
    const mine = layMine(
      world,
      enemy,
      enemy.x,
      enemy.y,
      { fuseLeft: null, armLeft: MINE.armEnemy },
      events,
    );
    if (mine !== null) {
      enemy.mineCooldown = seen ? spec.mineCdSeen : spec.mineCd;
      enemy.ai.mineEscape = MINE.armEnemy;
      enemy.ai.path = [];
      enemy.ai.wait = 0;
    }
  }
}

export function updateEnemy(
  world: World,
  enemy: Tank,
  dt: number,
  events?: SimulationEvent[],
): void {
  if (!enemy.alive) {
    return;
  }
  enemy.hurt = Math.max(0, enemy.hurt - dt);
  // groundLock decays in the shared stepWorld tick, not here, so it cannot
  // decay twice for enemies and players get the same timing.
  if (enemy.groundLock > 0) {
    enemy.vx = 0;
    enemy.vy = 0;
    return;
  }

  const kind = enemy.kind ?? 'sentry';
  if (kind === 'sentry') {
    updateSentry(world, enemy, dt, events);
    return;
  }
  if (kind === 'roamer') {
    updateRoamer(world, enemy, dt, events);
    return;
  }
  if (kind === 'bruiser') {
    updateBruiser(world, enemy, dt, events);
    return;
  }
  if (kind === 'lobber') {
    updateLobber(world, enemy, dt, events);
    return;
  }
  updatePrankster(world, enemy, dt, events);
}
