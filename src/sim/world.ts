import { CONFIG } from '../config';
import { moveTank } from './collision';
import { advanceShell, altWeapon, resolveShellCollisions, shoot, updateMines } from './combat';
import { COMBAT_PIVOT_MAP, resolveCombatPivotRules } from './combat-pivot';
import { turnToward, updateEnemy } from './enemies';
import { record } from './feedback';
import { ENEMY_REGISTRY, isCoopOnlySymbol } from './enemy-registry';
import { KINDS } from './kinds';
import { addMapBorder, MAPS, validateMap, type MapData } from './maps';
import { updatePoms } from './poms';
import { nextRandom } from './rng';
import type {
  CombatPivotPreset,
  CombatPivotRules,
  Command,
  EnemyKind,
  Faction,
  Mode,
  SimulationEvent,
  Tank,
  World,
} from './types';

export { activeShells, damage, shoot } from './combat';

const NEUTRAL_COMMAND: Command = { x: 0, y: 0, turn: 0, fire: false };

const ENEMY_SYMBOL_KIND = new Map<string, EnemyKind>(
  ENEMY_REGISTRY.flatMap((entry) => [
    [entry.symbol, entry.kind] as const,
    [entry.symbol.toLowerCase(), entry.kind] as const,
  ]),
);

export function createTank(
  id: string,
  faction: Faction,
  x: number,
  y: number,
  kind: EnemyKind | null = faction === 'enemy' ? 'sentry' : null,
  hpOverride?: number,
): Tank {
  const spec = kind === null ? null : KINDS[kind];
  const hp = hpOverride ?? (faction === 'player' ? CONFIG.playerHealth : (spec?.hp ?? 1));
  return {
    id,
    faction,
    kind,
    maxHp: hp,
    x,
    y,
    spawnX: x,
    spawnY: y,
    r: spec?.r ?? CONFIG.tankRadius,
    angle: -Math.PI / 2,
    heading: -Math.PI / 2,
    hp,
    alive: true,
    invuln: 0,
    cooldown: 0,
    charge: 0,
    hurt: 0,
    stun: 0,
    phase: 0,
    vx: 0,
    vy: 0,
    mineCooldown: 0,
    altPrev: false,
    targetId: null,
    track: 0,
    ai: {
      mode: 'patrol',
      path: [],
      wait: 0,
      last: null,
      lost: 99,
      scan: 0.1,
      plan: null,
      srch: null,
      stuck: 0,
    },
  };
}

export function createEmptyWorld(mode: Mode): World {
  return {
    room: 0,
    mode,
    state: 'playing',
    time: 0,
    walls: [],
    corks: [],
    players: [],
    enemies: [],
    shells: [],
    mines: [],
    poms: [],
    effects: [],
    decals: [],
    events: [],
    nextShell: 0,
    nextMine: 0,
    shots: 0,
    bounces: 0,
    rngState: 1234,
  };
}

function populateWorldFromMap(
  world: World,
  data: MapData,
  mode: Mode,
  playerHealth?: number,
): void {
  const checked = validateMap(data);
  if (!checked.ok) {
    throw new Error(`${data.name}:\n${checked.errors.join('\n')}`);
  }

  addMapBorder(checked.rows).forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const cell = row[x];
      if (cell === undefined) {
        continue;
      }

      const px = x * CONFIG.tile;
      const py = CONFIG.gridY + y * CONFIG.tile;

      if (cell === '#') {
        world.walls.push({ x: px, y: py, w: CONFIG.tile, h: CONFIG.tile });
      } else if (cell === 'C') {
        world.corks.push({
          id: `c${String(x)},${String(y)}`,
          x: px,
          y: py,
          w: CONFIG.tile,
          h: CONFIG.tile,
          hitsRemaining: 3,
          destroyed: false,
        });
      } else if (cell === '1' || (cell === '2' && mode === 'coop')) {
        world.players.push(
          createTank(
            `p${cell}`,
            'player',
            px + CONFIG.tile / 2,
            py + CONFIG.tile / 2,
            null,
            playerHealth,
          ),
        );
      } else if (ENEMY_SYMBOL_KIND.has(cell)) {
        const kind = ENEMY_SYMBOL_KIND.get(cell);
        if (kind === undefined) continue;
        if (isCoopOnlySymbol(cell) && mode !== 'coop') {
          continue;
        }
        const indexInWorld = world.enemies.length;
        const enemy = createTank(
          `${cell.toLowerCase()}${String(indexInWorld)}`,
          'enemy',
          px + CONFIG.tile / 2,
          py + CONFIG.tile / 2,
          kind,
        );
        enemy.angle = Math.PI / 2;
        enemy.heading = Math.PI / 2;
        const baseCooldown: Partial<Record<EnemyKind, number>> = { bruiser: 2, lobber: 2.5 };
        enemy.cooldown = (baseCooldown[kind] ?? 1.2) + indexInWorld * 0.38;
        enemy.mineCooldown = 1.5;
        enemy.phase = nextRandom(world) * 6;
        enemy.ai.wait = nextRandom(world) * 0.8;
        world.enemies.push(enemy);
      }
    }
  });

  world.players.sort((a, b) => a.id.localeCompare(b.id));
  record(world, `Room loaded: ${data.name}`);
}

export function createWorld(index: number, mode: Mode): World {
  const data = MAPS[index];
  if (data === undefined) {
    throw new Error(`Unknown room ${String(index)}`);
  }

  const world = createEmptyWorld(mode);
  world.room = index;
  world.rngState = 1234 + index;
  populateWorldFromMap(world, data, mode);
  return world;
}

export function createCombatPivotWorld(
  mode: Mode,
  presetOrOverrides: CombatPivotPreset | Partial<CombatPivotRules> = 'pivot',
): World {
  const rules = resolveCombatPivotRules(presetOrOverrides);
  const world = createEmptyWorld(mode);
  world.room = 0;
  world.rngState = 1234;
  world.pivot = rules;
  populateWorldFromMap(world, COMBAT_PIVOT_MAP, mode, rules.playerHealth);
  for (const player of world.players) {
    player.ammo = rules.magazineSize;
    player.ammoRecharge = 0;
  }
  return world;
}

function commitOutcome(
  world: World,
  state: 'defeat' | 'cleared' | 'completed',
  events?: SimulationEvent[],
): void {
  if (world.state !== 'playing') {
    return;
  }

  world.state = state;
  events?.push({ type: 'outcome', state });
  world.shells.length = 0;
  world.mines.length = 0;
  world.poms.length = 0;
  for (const enemy of world.enemies) {
    enemy.charge = 0;
  }
  record(
    world,
    state === 'defeat'
      ? 'DEFEAT'
      : state === 'completed'
        ? 'VICTORY · all rooms'
        : 'VICTORY · room clear',
  );
}

export function evaluateOutcome(world: World, events?: SimulationEvent[]): void {
  if (world.state !== 'playing') {
    return;
  }

  if (world.players.every((player) => !player.alive)) {
    commitOutcome(world, 'defeat', events);
  } else if (world.enemies.every((enemy) => !enemy.alive)) {
    const victoryState =
      world.pivot !== undefined
        ? 'cleared'
        : world.room === MAPS.length - 1
          ? 'completed'
          : 'cleared';
    commitOutcome(world, victoryState, events);
  }
}

export function stepWorld(
  world: World,
  dt: number,
  commands: readonly Command[] = [],
): SimulationEvent[] {
  if (world.state !== 'playing') {
    return [];
  }

  const events: SimulationEvent[] = [];
  const pivot = world.pivot;
  world.time += dt;

  for (const tank of [...world.players, ...world.enemies]) {
    tank.cooldown = Math.max(0, tank.cooldown - dt);
    tank.invuln = Math.max(0, tank.invuln - dt);
    if (tank.faction === 'player') {
      tank.mineCooldown = Math.max(0, tank.mineCooldown - dt);
    }
  }

  if (pivot !== undefined) {
    for (const player of world.players) {
      if (!player.alive) {
        continue;
      }
      const ammo = player.ammo ?? pivot.magazineSize;
      if (ammo >= pivot.magazineSize) {
        player.ammo = pivot.magazineSize;
        player.ammoRecharge = 0;
        continue;
      }
      let recharge = (player.ammoRecharge ?? 0) + dt;
      let nextAmmo = ammo;
      while (nextAmmo < pivot.magazineSize && recharge >= pivot.shellRechargeTime - 1e-9) {
        nextAmmo += 1;
        recharge =
          nextAmmo >= pivot.magazineSize ? 0 : Math.max(0, recharge - pivot.shellRechargeTime);
      }
      player.ammo = nextAmmo;
      player.ammoRecharge = recharge;
    }
  }

  const playerSpeed = pivot?.playerSpeed ?? CONFIG.playerSpeed;

  world.players.forEach((player, index) => {
    if (!player.alive) {
      return;
    }

    const command = commands[index] ?? NEUTRAL_COMMAND;
    let mx = command.x;
    let my = command.y;
    const length = Math.hypot(mx, my);

    if (length > 1) {
      mx /= length;
      my /= length;
    }

    const px = player.x;
    const py = player.y;
    moveTank(world, player, mx * playerSpeed * dt, my * playerSpeed * dt);
    player.vx = (player.x - px) / Math.max(dt, 1e-6);
    player.vy = (player.y - py) / Math.max(dt, 1e-6);
    player.track += Math.hypot(mx, my) * dt * 12;

    if (command.aim !== undefined) {
      player.angle = turnToward(player.angle, command.aim, CONFIG.turretRotationSpeed * dt);
    } else {
      player.angle += command.turn * CONFIG.turretRotationSpeed * dt;
    }

    if (command.fire) {
      shoot(world, player, events);
    }
    const alt = command.alt === true;
    if (alt && !player.altPrev && pivot?.allowAltWeapon !== false) {
      altWeapon(world, player);
    }
    player.altPrev = alt;
  });

  for (const enemy of world.enemies) {
    updateEnemy(world, enemy, dt, events);
  }

  updateMines(world, dt, events);

  // Shell-vs-shell resolution runs before shell advance; lobbed poms land after
  // the shells have moved and mines have had a chance to detonate.
  resolveShellCollisions(world, dt, events);

  for (const shell of world.shells) {
    if (!shell.dead) {
      // Age advances once per fixed step so the shooter grace is independent
      // of how far the muzzle sweep or a catch-up step travels.
      shell.age += dt;
      advanceShell(world, shell, Math.hypot(shell.vx, shell.vy) * dt, events);
    }
  }

  updatePoms(world, dt, events);

  world.shells = world.shells.filter((shell) => !shell.dead);
  world.mines = world.mines.filter((mine) => !mine.dead);
  world.poms = world.poms.filter((pom) => !pom.dead);

  for (const effect of world.effects) {
    effect.age += dt;
  }
  world.effects = world.effects.filter((effect) => effect.age < effect.life);

  // Do not short-circuit during projectile processing: defeat has priority
  // when the last enemy and last player fall in the same simulation step.
  evaluateOutcome(world, events);
  return events;
}
