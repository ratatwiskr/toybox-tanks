import { AIM_LINE_SHOTS, CONFIG } from '../config';
import {
  CHASSIS,
  DEFAULT_LOADOUT,
  MORTAR_WEAPON,
  STRIKER,
  type ChassisId,
  type PlayerLoadout,
} from './chassis';
import { INITIAL_HULL_ANGLE, updateHullHeading } from './bulwark';
import { moveTank, separateTanks } from './collision';
import {
  advanceShell,
  altWeapon,
  launchArc,
  resolveShellCollisions,
  shoot,
  updateMines,
} from './combat';
import { updateEnemy } from './enemies';
import { record } from './feedback';
import { ENEMY_REGISTRY, isCoopOnlySymbol } from './enemy-registry';
import {
  HORDE,
  advanceHordeDirector,
  createHordeState,
  isHordeWaveComplete,
  type HordeSpawnFactory,
} from './horde';
import { KINDS } from './kinds';
import {
  addMapBorder,
  gateWorldGeometry,
  HORDES,
  MAPS,
  terrainFromRows,
  validateHordeMap,
  validateMap,
  type MapData,
} from './maps';
import { updatePoms } from './poms';
import { nextRandom } from './rng';
import { DEFAULT_RULES, applyEasyMode, cloneRules } from './rules';
import type {
  Command,
  EnemyKind,
  Faction,
  Gate,
  Mode,
  RuleSettings,
  RunKind,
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
  chassis: ChassisId | null = faction === 'player' ? STRIKER.id : null,
): Tank {
  const spec = kind === null ? null : KINDS[kind];
  const playerSpec = faction === 'player' ? CHASSIS[chassis ?? STRIKER.id] : null;
  const hp = faction === 'player' ? CONFIG.playerHealth : (spec?.hp ?? 1);
  return {
    id,
    faction,
    kind,
    chassis: faction === 'player' ? (chassis ?? STRIKER.id) : null,
    maxHp: hp,
    x,
    y,
    spawnX: x,
    spawnY: y,
    r: spec?.r ?? CONFIG.tankRadius,
    angle: -Math.PI / 2,
    heading: -Math.PI / 2,
    hullAngle: INITIAL_HULL_ANGLE,
    hp,
    alive: true,
    invuln: 0,
    invulnerable: false,
    freeze: 0,
    cooldown: 0,
    bumperCooldown: 0,
    ammo: playerSpec?.magazineSize ?? CONFIG.magazineSize,
    ammoRecharge: 0,
    charge: 0,
    hurt: 0,
    groundLock: 0,
    phase: 0,
    vx: 0,
    vy: 0,
    mineCooldown: 0,
    mines: playerSpec?.mineStock ?? 0,
    altPrev: false,
    fireBlocked: false,
    fireHeld: null,
    firePrev: true,
    targetId: null,
    track: 0,
    reviveProgress: 0,
    aimLineShots: AIM_LINE_SHOTS,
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
      mineEscape: 0,
    },
  };
}

export function createEmptyWorld(mode: Mode, rules: RuleSettings = DEFAULT_RULES): World {
  return {
    room: 0,
    mode,
    rules: cloneRules(rules),
    state: 'playing',
    time: 0,
    walls: [],
    corks: [],
    bumpers: [],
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
    nextPom: 0,
    shots: 0,
    bounces: 0,
    rngState: 1234,
    reviveUsed: false,
    runKind: 'campaign',
    horde: null,
    gates: [],
  };
}

function populateFromRows(
  world: World,
  rows: readonly string[],
  name: string,
  mode: Mode,
  loadout: PlayerLoadout,
  withEnemies: boolean,
): void {
  const terrain = terrainFromRows(rows);
  world.walls = terrain.walls;
  world.corks = terrain.corks;
  world.bumpers = terrain.bumpers;

  addMapBorder(rows).forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const cell = row[x];
      if (cell === undefined) {
        continue;
      }

      const px = x * CONFIG.tile;
      const py = CONFIG.gridY + y * CONFIG.tile;

      if (cell === '1' || (cell === '2' && mode === 'coop')) {
        const slot = cell === '1' ? 0 : 1;
        const chassis = loadout[slot];
        const player = createTank(
          `p${cell}`,
          'player',
          px + CONFIG.tile / 2,
          py + CONFIG.tile / 2,
          null,
          chassis,
        );
        applyEasyMode(player, world.rules.easyMode[slot]);
        world.players.push(player);
      } else if (withEnemies && ENEMY_SYMBOL_KIND.has(cell)) {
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
          null,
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
  record(world, `${world.runKind === 'horde' ? 'Arena' : 'Room'} loaded: ${name}`);
}

function populateWorldFromMap(
  world: World,
  data: MapData,
  mode: Mode,
  loadout: PlayerLoadout,
): void {
  const checked = validateMap(data);
  if (!checked.ok) {
    throw new Error(`${data.name}:\n${checked.errors.join('\n')}`);
  }
  populateFromRows(world, checked.rows, data.name, mode, loadout, true);
}

export function createWorld(
  index: number,
  mode: Mode,
  loadout: PlayerLoadout = DEFAULT_LOADOUT,
  rules: RuleSettings = DEFAULT_RULES,
): World {
  const data = MAPS[index];
  if (data === undefined) {
    throw new Error(`Unknown room ${String(index)}`);
  }

  const world = createEmptyWorld(mode, rules);
  world.room = index;
  world.rngState = 1234 + index;
  populateWorldFromMap(world, data, mode, loadout);
  return world;
}

export function mapsForRun(runKind: RunKind): readonly MapData[] {
  return runKind === 'horde' ? HORDES : MAPS;
}

export function createHordeWorld(
  index: number,
  mode: Mode,
  loadout: PlayerLoadout = DEFAULT_LOADOUT,
  rules: RuleSettings = DEFAULT_RULES,
): World {
  const data = HORDES[index];
  if (data === undefined) {
    throw new Error(`Unknown horde arena ${String(index)}`);
  }
  const checked = validateHordeMap(data);
  if (!checked.ok) {
    throw new Error(`${data.name}:\n${checked.errors.join('\n')}`);
  }

  const world = createEmptyWorld(mode, rules);
  world.room = index;
  world.rngState = 1234 + index;
  world.runKind = 'horde';
  world.horde = createHordeState();
  world.gates = data.gates.map(gateWorldGeometry);
  populateFromRows(world, checked.rows, data.name, mode, loadout, false);
  return world;
}

export function createWorldForRun(
  runKind: RunKind,
  index: number,
  mode: Mode,
  loadout: PlayerLoadout = DEFAULT_LOADOUT,
  rules: RuleSettings = DEFAULT_RULES,
): World {
  return runKind === 'horde'
    ? createHordeWorld(index, mode, loadout, rules)
    : createWorld(index, mode, loadout, rules);
}

export function canTriggerSharedRetry(world: Pick<World, 'state'>): boolean {
  return world.state === 'playing' || world.state === 'defeat' || world.state === 'cleared';
}

export function reviveCandidate(
  world: World,
): { readonly dead: Tank; readonly alive: Tank } | null {
  if (
    world.runKind !== 'campaign' ||
    world.mode !== 'coop' ||
    world.state !== 'playing' ||
    world.reviveUsed ||
    world.players.length !== 2
  ) {
    return null;
  }
  const [a, b] = world.players;
  if (a === undefined || b === undefined) return null;
  if (!a.alive && b.alive) return { dead: a, alive: b };
  if (!b.alive && a.alive) return { dead: b, alive: a };
  return null;
}

function clampDrive(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

export function discardGestures(world: World): void {
  for (const player of world.players) {
    player.fireHeld = null;
    player.firePrev = true;
    player.altPrev = false;
  }
}

function resetReviveProgress(world: World): void {
  for (const player of world.players) {
    player.reviveProgress = 0;
  }
}

// Shared restoration for campaign proximity revive and horde wave-end revive.
// Only the campaign path spends the one-per-room revive charge.
function restoreTank(world: World, dead: Tank): void {
  dead.alive = true;
  dead.hp = dead.maxHp;
  dead.vx = 0;
  dead.vy = 0;
  dead.charge = 0;
  dead.groundLock = 0;
  dead.cooldown = 0;
  dead.bumperCooldown = 0;
  dead.ammo = CHASSIS[dead.chassis ?? STRIKER.id].magazineSize;
  dead.ammoRecharge = 0;
  dead.fireHeld = null;
  dead.firePrev = true;
  dead.fireBlocked = false;
  dead.altPrev = false;
  dead.hurt = 0;
  dead.freeze = 0;
  dead.invuln = CONFIG.reviveProtection;
  resetReviveProgress(world);
}

function completeRevive(world: World, dead: Tank, events?: SimulationEvent[]): void {
  restoreTank(world, dead);
  world.reviveUsed = true;
  record(world, `Revived · ${dead.id}`);
  events?.push({ type: 'revive', id: dead.id, action: 'complete' });
}

function waveEndRevive(world: World, events?: SimulationEvent[]): void {
  if (world.mode !== 'coop' || world.players.length !== 2) return;
  const [a, b] = world.players;
  if (a === undefined || b === undefined) return;
  const dead = !a.alive && b.alive ? a : !b.alive && a.alive ? b : null;
  if (dead === null) return;
  restoreTank(world, dead);
  if (world.horde !== null) {
    world.horde.stats.waveRevives += 1;
  }
  record(world, `Wave revive · ${dead.id}`);
  events?.push({ type: 'wave-revive', id: dead.id });
}

function updateRevive(world: World, dt: number, events?: SimulationEvent[]): void {
  const candidate = reviveCandidate(world);
  if (candidate === null) {
    resetReviveProgress(world);
    return;
  }
  const { dead, alive } = candidate;
  const dist = Math.hypot(alive.x - dead.x, alive.y - dead.y);
  if (dist <= CONFIG.reviveRange) {
    const before = dead.reviveProgress;
    const after = Math.min(CONFIG.reviveHold, before + dt);
    dead.reviveProgress = after;
    if (after >= CONFIG.reviveHold) {
      completeRevive(world, dead, events);
    } else if (
      Math.floor(after / CONFIG.reviveTickInterval) > Math.floor(before / CONFIG.reviveTickInterval)
    ) {
      events?.push({ type: 'revive', id: dead.id, action: 'tick' });
    }
  }
  // leaving range pauses progress (no reset)
}

function updateMortarGesture(
  world: World,
  player: Tank,
  fire: boolean,
  cancel: boolean,
  dt: number,
  events?: SimulationEvent[],
): void {
  if (!player.alive) {
    if (player.fireHeld !== null) {
      events?.push({ type: 'arc', action: 'canceled', faction: player.faction });
    }
    player.fireHeld = null;
    player.firePrev = fire;
    return;
  }

  if (cancel) {
    if (player.fireHeld !== null) {
      events?.push({ type: 'arc', action: 'canceled', faction: player.faction });
    }
    player.fireHeld = null;
    player.firePrev = fire;
    return;
  }

  if (player.fireHeld === null) {
    // Press edge starts gesture only when cooldown is ready.
    if (fire && !player.firePrev && player.cooldown <= 1e-8) {
      player.fireHeld = 0;
      events?.push({ type: 'arc', action: 'charging', faction: player.faction });
    }
    // else ignore: held-through-start, held-through-cooldown, or no press.
  } else {
    // Gesture active.
    if (fire) {
      player.fireHeld = Math.min(MORTAR_WEAPON.groundLock, player.fireHeld + dt);
    } else {
      // Every press/release lobs. A tap is just a 0s hold: launchArc clamps it
      // to minRange, so there is no separate direct-shell gesture.
      const held = player.fireHeld;
      player.fireHeld = null;
      launchArc(world, player, Math.max(held, MORTAR_WEAPON.tapMax), events);
    }
  }

  player.firePrev = fire;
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
  resetReviveProgress(world);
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
  } else if (world.runKind === 'campaign' && world.enemies.every((enemy) => !enemy.alive)) {
    commitOutcome(world, world.room === MAPS.length - 1 ? 'completed' : 'cleared', events);
  }
}

const spawnHordeEnemy: HordeSpawnFactory = (world, kind, gate: Gate, id): Tank => {
  const enemy = createTank(id, 'enemy', gate.entryX, gate.entryY, kind, null);
  enemy.angle = gate.angle;
  enemy.heading = gate.angle;
  const baseCooldown: Partial<Record<EnemyKind, number>> = { bruiser: 2, lobber: 2.5 };
  const spawned = world.horde?.spawned ?? 1;
  enemy.cooldown = (baseCooldown[kind] ?? 1.2) + Math.min(1.5, (spawned - 1) * 0.15);
  enemy.mineCooldown = 1.5;
  enemy.phase = nextRandom(world) * 6;
  enemy.ai.wait = nextRandom(world) * 0.8;
  world.enemies.push(enemy);
  return enemy;
};

function processHordeWaveClear(world: World, events: SimulationEvent[]): void {
  if (world.runKind !== 'horde' || world.horde === null || world.state !== 'playing') return;
  if (!isHordeWaveComplete(world)) return;
  const horde = world.horde;
  const clearedWave = horde.wave;
  horde.stats.wavesCleared += 1;
  events.push({ type: 'wave-clear', wave: clearedWave });
  record(world, `Wave ${String(clearedWave)} cleared`);
  world.shells.length = 0;
  world.mines.length = 0;
  world.poms.length = 0;
  resetReviveProgress(world);
  waveEndRevive(world, events);
  world.enemies = [];
  horde.wave = clearedWave + 1;
  horde.stats.wavesReached = Math.max(horde.stats.wavesReached, horde.wave);
  horde.phase = 'intermission';
  horde.intermissionLeft = HORDE.intermission;
  horde.telegraphLeft = 0;
  horde.activeGates = [];
  horde.queue = [];
  horde.waveEnemyIds = [];
  horde.spawned = 0;
  horde.alive = 0;
  horde.destroyed = 0;
  horde.spawnWait = 0;
  for (const player of world.players) {
    if (player.fireHeld !== null) {
      events.push({ type: 'arc', action: 'canceled', faction: player.faction });
    }
    player.fireHeld = null;
    player.firePrev = true;
    player.altPrev = false;
    player.fireBlocked = true;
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
  world.time += dt;

  for (const bumper of world.bumpers) {
    bumper.flash = Math.max(0, bumper.flash - dt);
  }

  for (const tank of [...world.players, ...world.enemies]) {
    tank.cooldown = Math.max(0, tank.cooldown - dt);
    tank.bumperCooldown = Math.max(0, tank.bumperCooldown - dt);
    tank.invuln = Math.max(0, tank.invuln - dt);
    tank.freeze = Math.max(0, tank.freeze - dt);
    tank.groundLock = Math.max(0, tank.groundLock - dt);
    if (tank.groundLock < 1e-8) {
      tank.groundLock = 0;
    }
    if (tank.faction === 'player') {
      tank.hurt = Math.max(0, tank.hurt - dt);
      tank.mineCooldown = Math.max(0, tank.mineCooldown - dt);
      const spec = CHASSIS[tank.chassis ?? STRIKER.id];
      const hasLiveMine = world.mines.some((mine) => mine.ownerId === tank.id && !mine.dead);
      if (tank.alive && tank.mineCooldown <= 1e-8 && !hasLiveMine && tank.mines < spec.mineStock) {
        tank.mines = spec.mineStock;
      }
    }
  }

  for (const player of world.players) {
    if (!player.alive) {
      continue;
    }
    const chassis = CHASSIS[player.chassis ?? STRIKER.id];
    if (player.ammo >= chassis.magazineSize) {
      player.ammo = chassis.magazineSize;
      player.ammoRecharge = 0;
      continue;
    }
    let recharge = player.ammoRecharge + dt;
    let nextAmmo = player.ammo;
    while (nextAmmo < chassis.magazineSize && recharge >= chassis.shellRechargeTime - 1e-9) {
      nextAmmo += 1;
      recharge =
        nextAmmo >= chassis.magazineSize ? 0 : Math.max(0, recharge - chassis.shellRechargeTime);
    }
    player.ammo = nextAmmo;
    player.ammoRecharge = recharge;
  }

  advanceHordeDirector(world, dt, events, spawnHordeEnemy);
  separateTanks(world);
  const hordeIntermission = world.runKind === 'horde' && world.horde?.phase === 'intermission';

  world.players.forEach((player, index) => {
    if (!player.alive) {
      return;
    }

    const command = commands[index] ?? NEUTRAL_COMMAND;
    if (player.freeze > 0) {
      // Friendly-fire freeze: brief control lock with no movement or firing.
      player.vx = 0;
      player.vy = 0;
      if (player.fireHeld !== null) {
        events.push({ type: 'arc', action: 'canceled', faction: player.faction });
        player.fireHeld = null;
      }
      if (hordeIntermission) {
        player.fireBlocked = true;
      } else if (player.fireBlocked && !command.fire) {
        player.fireBlocked = false;
      }
      player.altPrev = command.alt === true;
      player.firePrev = command.fire;
      return;
    }
    if (player.groundLock > 0) {
      // Artillery is locked to the floor while it recovers. A button held
      // through the lock must not become a fresh press when it ends.
      player.vx = 0;
      player.vy = 0;
      if (player.fireHeld !== null) {
        events.push({ type: 'arc', action: 'canceled', faction: player.faction });
        player.fireHeld = null;
      }
      if (hordeIntermission) {
        player.fireBlocked = true;
      } else if (player.fireBlocked && !command.fire) {
        player.fireBlocked = false;
      }
      player.altPrev = command.alt === true;
      player.firePrev = command.fire;
      return;
    }

    let mx = command.x;
    let my = command.y;
    const chassis = CHASSIS[player.chassis ?? STRIKER.id];
    const px = player.x;
    const py = player.y;

    if (command.drive !== undefined) {
      // Tank scheme: throttle follows the hull, steering turns the hull, and
      // the turret keeps its hull-relative offset by taking the hull delta.
      const throttle = clampDrive(command.drive.throttle);
      const steer = clampDrive(command.drive.steer);
      const hullDelta = steer * CONFIG.hullTurnSpeed * dt;
      player.hullAngle += hullDelta;
      player.angle += hullDelta;
      mx = Math.cos(player.hullAngle) * throttle;
      my = Math.sin(player.hullAngle) * throttle;
      moveTank(world, player, mx * chassis.speed * dt, my * chassis.speed * dt);
    } else {
      const length = Math.hypot(mx, my);
      if (length > 1) {
        mx /= length;
        my /= length;
      }
      moveTank(world, player, mx * chassis.speed * dt, my * chassis.speed * dt);
      updateHullHeading(player, player.x - px, player.y - py);
    }
    player.vx = (player.x - px) / Math.max(dt, 1e-6);
    player.vy = (player.y - py) / Math.max(dt, 1e-6);
    player.track += Math.hypot(mx, my) * dt * 12;

    // An unarmed chassis has no turret or weapons: aim, turn, fire, and alt
    // commands are inert, and no gesture or cooldown state starts.
    if (!chassis.armed) {
      player.altPrev = command.alt === true;
      player.firePrev = command.fire;
      player.fireHeld = null;
      if (hordeIntermission) {
        player.fireBlocked = true;
      } else if (player.fireBlocked && !command.fire) {
        player.fireBlocked = false;
      }
      return;
    }

    // A Mortar must be stationary to aim or charge. "Driving" is command
    // input, not measured velocity, so the rule stays deterministic.
    const drivingMortar = chassis.id === 'mortar' && Math.hypot(mx, my) > 0;
    if (drivingMortar) {
      if (player.fireHeld !== null) {
        events.push({ type: 'arc', action: 'canceled', faction: player.faction });
        player.fireHeld = null;
      }
      if (command.fire) player.firePrev = true;
    } else if (command.aim !== undefined) {
      player.angle = command.aim;
    } else {
      player.angle += command.turn * CONFIG.turretRotationSpeed * dt;
    }

    const blocked = hordeIntermission || player.fireBlocked;
    if (hordeIntermission) {
      player.fireBlocked = true;
    } else if (player.fireBlocked && !command.fire) {
      player.fireBlocked = false;
    }
    const fireAllowed = !blocked;

    const alt = command.alt === true;
    if (fireAllowed && alt && !player.altPrev && chassis.id !== 'mortar' && chassis.mineStock > 0) {
      altWeapon(world, player, events);
    }
    player.altPrev = alt;

    // Weapon firing / gesture (PR4): Striker uses press-to-shoot; Mortar uses hold-to-lob release.
    if (chassis.id === 'mortar') {
      if (!drivingMortar && fireAllowed) {
        updateMortarGesture(world, player, command.fire, command.cancel === true, dt, events);
      } else {
        if (player.fireHeld !== null) {
          events.push({ type: 'arc', action: 'canceled', faction: player.faction });
          player.fireHeld = null;
        }
        player.firePrev = command.fire;
      }
    } else {
      if (fireAllowed && command.fire) {
        shoot(world, player, events);
      }
      player.firePrev = command.fire;
      player.fireHeld = null;
    }
  });

  updateRevive(world, dt, events);

  for (const enemy of world.enemies) {
    if (enemy.freeze > 0) {
      enemy.vx = 0;
      enemy.vy = 0;
      continue;
    }
    updateEnemy(world, enemy, dt, events);
  }
  separateTanks(world);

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
  if (world.runKind === 'horde') {
    processHordeWaveClear(world, events);
    world.enemies = world.enemies.filter((enemy) => enemy.alive);
  }
  return events;
}
