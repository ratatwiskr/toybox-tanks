import { CONFIG } from './config';
import { advanceWorld } from './presentation/body-heading';
import {
  BULWARK_BUMPER,
  DEFAULT_LOADOUT,
  isChassisId,
  parseLoadout,
  type PlayerLoadout,
} from './sim/chassis';
import { makeMine } from './sim/combat';
import { MINE } from './sim/kinds';
import { DEFAULT_RULES, cloneRules, isEasyModeSetting, isFriendlyFireMode } from './sim/rules';
import { HORDES, MAPS } from './sim/maps';
import type {
  Command,
  Cork,
  EasyModeSetting,
  Effect,
  FriendlyFireMode,
  Gate,
  HordeState,
  Mine,
  Mode,
  Pom,
  RuleSettings,
  RunKind,
  Shell,
  SimulationEvent,
  Tank,
  Wall,
  World,
} from './sim/types';
import {
  createEmptyWorld,
  createHordeWorld,
  createTank,
  createWorld,
  evaluateOutcome,
} from './sim/world';
import type { VisualOptions } from './render/visual-options';
import { createVisualWorld, type VisualSceneId } from './visual-scenes';

// The typed automation surface exists only in the dedicated test build. It
// exposes curated scenarios and stable snapshots, never the mutable world.
export type ScenarioName =
  | 'menu'
  | 'level-select'
  | 'options'
  | 'controls'
  | 'coop'
  | 'solo'
  | 'room'
  | 'active-shot'
  | 'disabled-player'
  | 'revive-progress'
  | 'revive-protected'
  | 'paused'
  | 'cleared'
  | 'defeat'
  | 'completed'
  | 'error'
  | 'tanks'
  | 'tanks-restart-confirm'
  | 'mine-chain'
  | 'mortar-charge'
  | 'bulwark-deflect'
  | 'bulwark-cooldown'
  | 'horde'
  | 'horde-gate-telegraph'
  | 'horde-fighting'
  | 'horde-revive'
  | 'horde-defeat';

export interface ScenarioRuleOptions {
  readonly friendlyFire?: FriendlyFireMode;
  readonly easyMode?: string | readonly [string, string];
}

export interface ScenarioOptions {
  readonly room?: number;
  readonly mode?: Mode;
  readonly runKind?: RunKind;
  readonly chassis?: PlayerLoadout | string;
  readonly defeatDetails?: boolean;
  readonly rules?: ScenarioRuleOptions;
}

export interface AdvanceOptions {
  readonly commands?: readonly Command[];
  readonly sampleInput?: boolean;
}

export interface TankSnapshot {
  readonly id: string;
  readonly faction: Tank['faction'];
  readonly chassis: Tank['chassis'];
  readonly x: number;
  readonly y: number;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly r: number;
  readonly angle: number;
  readonly hullAngle: number;
  readonly maxHp: number;
  readonly hp: number;
  readonly alive: boolean;
  readonly invuln: number;
  readonly invulnerable: boolean;
  readonly freeze: number;
  readonly cooldown: number;
  readonly bumperCooldown: number;
  readonly ammo: number;
  readonly ammoRecharge: number;
  readonly charge: number;
  readonly mines: number;
  readonly fireHeld: number | null;
  readonly targetId: string | null;
  readonly track: number;
  readonly reviveProgress: number;
}

export interface ShellSnapshot {
  readonly id: number;
  readonly owner: string;
  readonly faction: Shell['faction'];
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly bounces: number;
  readonly maxBounces: number;
  readonly dead: boolean;
}

export interface EffectSnapshot {
  readonly x: number;
  readonly y: number;
  readonly type: Effect['type'];
  readonly age: number;
  readonly life: number;
  readonly seed: number;
}

export interface MineSnapshot {
  readonly id: number;
  readonly owner: string;
  readonly faction: Mine['faction'];
  readonly x: number;
  readonly y: number;
  readonly state: Mine['state'];
  readonly age: number;
  readonly armLeft: number;
  readonly fuseLeft: number | null;
  readonly warnLeft: number;
  readonly dead: boolean;
}

export interface PomSnapshot {
  readonly id: number;
  readonly faction: Pom['faction'];
  readonly x: number;
  readonly y: number;
  readonly tx: number;
  readonly ty: number;
  readonly flight: number;
  readonly blast: number;
  readonly dead: boolean;
}

export interface TestSnapshot {
  readonly room: number;
  readonly mode: Mode;
  readonly rules: RuleSettings;
  readonly state: World['state'];
  readonly time: number;
  readonly ticks: number;
  readonly nextShell: number;
  readonly nextMine: number;
  readonly nextPom: number;
  readonly shots: number;
  readonly bounces: number;
  readonly walls: readonly Wall[];
  readonly corks: readonly Cork[];
  readonly players: readonly TankSnapshot[];
  readonly enemies: readonly TankSnapshot[];
  readonly shells: readonly ShellSnapshot[];
  readonly mines: readonly MineSnapshot[];
  readonly poms: readonly PomSnapshot[];
  readonly effects: readonly EffectSnapshot[];
  readonly events: readonly string[];
  readonly reviveUsed: boolean;
  readonly runKind: RunKind;
  readonly horde: HordeState | null;
  readonly gates: readonly Gate[];
}

export interface TestBridgeHost {
  afterStep?(events: readonly SimulationEvent[]): void;
  getWorld(): World;
  replaceWorld(world: World): void;
  readCommands(): readonly Command[];
  takeClock(): void;
  sync(): void;
  render(): void;
  clearInput(): void;
  showError(message: string): void;
  setTheme?(id: string): Promise<void>;
  setVisualOptions?(options: Partial<VisualOptions>): void;
  showLevelSelect?(mode: Mode, runKind?: RunKind, room?: number): void;
  showOptions?(): void;
  showControls?(): void;
  showTanks?(): void;
  showTanksRestartConfirm?(): void;
  showDefeatDetails?(): void;
  primeHordeSessionBest?(best: number): void;
}

export interface ToyboxTestBridge {
  loadScenario(name: ScenarioName, options?: ScenarioOptions): TestSnapshot;
  loadVisualScene(name: VisualSceneId): TestSnapshot;
  setTheme(id: string): Promise<TestSnapshot>;
  setVisualOptions(options: Partial<VisualOptions>): void;
  advanceTicks(count: number, options?: AdvanceOptions): TestSnapshot;
  snapshot(): TestSnapshot;
  events(): readonly string[];
  render(): void;
  clearInput(): void;
}

declare global {
  interface Window {
    __TOYBOX_TEST__?: ToyboxTestBridge;
  }
}

const ERROR_MESSAGE = 'Test scenario: invalid room configuration.';
const MODES: readonly Mode[] = ['coop', 'solo'];

function snapshotTank(tank: Tank): TankSnapshot {
  return {
    id: tank.id,
    faction: tank.faction,
    chassis: tank.chassis,
    x: tank.x,
    y: tank.y,
    spawnX: tank.spawnX,
    spawnY: tank.spawnY,
    r: tank.r,
    angle: tank.angle,
    hullAngle: tank.hullAngle,
    maxHp: tank.maxHp,
    hp: tank.hp,
    alive: tank.alive,
    invuln: tank.invuln,
    invulnerable: tank.invulnerable,
    freeze: tank.freeze,
    cooldown: tank.cooldown,
    bumperCooldown: tank.bumperCooldown,
    ammo: tank.ammo,
    ammoRecharge: tank.ammoRecharge,
    charge: tank.charge,
    mines: tank.mines,
    fireHeld: tank.fireHeld,
    targetId: tank.targetId,
    track: tank.track,
    reviveProgress: tank.reviveProgress,
  };
}

function snapshotShell(shell: Shell): ShellSnapshot {
  return {
    id: shell.id,
    owner: shell.owner,
    faction: shell.faction,
    x: shell.x,
    y: shell.y,
    vx: shell.vx,
    vy: shell.vy,
    bounces: shell.bounces,
    maxBounces: shell.maxBounces,
    dead: shell.dead,
  };
}

function snapshotEffect(effect: Effect): EffectSnapshot {
  return {
    x: effect.x,
    y: effect.y,
    type: effect.type,
    age: effect.age,
    life: effect.life,
    seed: effect.seed,
  };
}

function snapshotMine(mine: Mine): MineSnapshot {
  return {
    id: mine.id,
    owner: mine.ownerId,
    faction: mine.faction,
    x: mine.x,
    y: mine.y,
    state: mine.state,
    age: mine.age,
    armLeft: mine.armLeft,
    fuseLeft: mine.fuseLeft,
    warnLeft: mine.warnLeft,
    dead: mine.dead,
  };
}

function snapshotPom(pom: Pom): PomSnapshot {
  return {
    id: pom.id,
    faction: pom.faction,
    x: pom.x,
    y: pom.y,
    tx: pom.tx,
    ty: pom.ty,
    flight: pom.flight,
    blast: pom.blast,
    dead: pom.dead,
  };
}

export function snapshotWorld(world: World): TestSnapshot {
  return {
    room: world.room,
    mode: world.mode,
    rules: cloneRules(world.rules),
    state: world.state,
    time: world.time,
    ticks: Math.round(world.time / CONFIG.fixedStep),
    nextShell: world.nextShell,
    nextMine: world.nextMine,
    nextPom: world.nextPom,
    shots: world.shots,
    bounces: world.bounces,
    walls: world.walls.map((wall) => ({ ...wall })),
    corks: world.corks.map((cork) => ({ ...cork })),
    players: world.players.map(snapshotTank),
    enemies: world.enemies.map(snapshotTank),
    shells: world.shells.map(snapshotShell),
    mines: world.mines.map(snapshotMine),
    poms: world.poms.map(snapshotPom),
    effects: world.effects.map(snapshotEffect),
    events: [...world.events],
    reviveUsed: world.reviveUsed,
    runKind: world.runKind,
    horde:
      world.horde === null
        ? null
        : {
            ...world.horde,
            activeGates: [...world.horde.activeGates],
            queue: world.horde.queue.map((spawn) => ({ ...spawn })),
            waveEnemyIds: [...world.horde.waveEnemyIds],
            stats: { ...world.horde.stats },
          },
    gates: world.gates.map((gate) => ({ ...gate })),
  };
}

function resolveRunKind(options: ScenarioOptions): RunKind {
  const runKind: string = options.runKind ?? 'campaign';
  if (runKind !== 'campaign' && runKind !== 'horde') {
    throw new Error('runKind must be "campaign" or "horde".');
  }
  return runKind;
}

function resolveRoom(options: ScenarioOptions, runKind: RunKind = 'campaign'): number {
  const room = options.room ?? 0;
  const limit = runKind === 'horde' ? HORDES.length : MAPS.length;
  if (!Number.isInteger(room) || room < 0 || room >= limit) {
    throw new Error(`Room must be an integer from 0 to ${String(limit - 1)}.`);
  }
  return room;
}

function resolveMode(options: ScenarioOptions): Mode {
  const mode = options.mode ?? 'coop';
  if (!MODES.includes(mode)) {
    throw new Error('Mode must be "coop" or "solo".');
  }
  return mode;
}

function resolveLoadout(options: ScenarioOptions): PlayerLoadout {
  if (options.chassis === undefined) return DEFAULT_LOADOUT;
  if (typeof options.chassis === 'string') return parseLoadout(options.chassis);
  const a = isChassisId(options.chassis[0]) ? options.chassis[0] : 'striker';
  const b = isChassisId(options.chassis[1]) ? options.chassis[1] : 'striker';
  return [a, b];
}

function easyModeValue(value: string | undefined, fallback: EasyModeSetting): EasyModeSetting {
  if (value === undefined) return fallback;
  const normalized = value.trim().toLowerCase();
  return isEasyModeSetting(normalized) ? normalized : fallback;
}

function resolveRules(options: ScenarioOptions): RuleSettings {
  const raw = options.rules;
  if (raw === undefined) return cloneRules(DEFAULT_RULES);
  const friendlyFire =
    raw.friendlyFire !== undefined && isFriendlyFireMode(raw.friendlyFire)
      ? raw.friendlyFire
      : DEFAULT_RULES.friendlyFire;
  let p1 = DEFAULT_RULES.easyMode[0];
  let p2 = DEFAULT_RULES.easyMode[1];
  if (typeof raw.easyMode === 'string') {
    const parts = raw.easyMode.split(',');
    p1 = easyModeValue(parts[0], p1);
    p2 = easyModeValue(parts[1], p2);
  } else if (raw.easyMode !== undefined) {
    p1 = easyModeValue(raw.easyMode[0], p1);
    p2 = easyModeValue(raw.easyMode[1], p2);
  }
  return { friendlyFire, easyMode: [p1, p2] };
}

function scenarioWorld(name: ScenarioName, options: ScenarioOptions): World {
  const loadout = resolveLoadout(options);
  const rules = resolveRules(options);
  switch (name) {
    case 'menu': {
      const world = createWorld(0, 'coop', loadout, rules);
      world.state = 'menu';
      return world;
    }
    case 'level-select': {
      const world = createWorld(0, resolveMode(options), loadout, rules);
      world.state = 'menu';
      return world;
    }
    case 'options':
    case 'controls': {
      const world = createWorld(0, 'coop', loadout, rules);
      world.state = 'menu';
      return world;
    }
    case 'coop':
      return createWorld(resolveRoom(options), 'coop', loadout, rules);
    case 'solo':
      return createWorld(resolveRoom(options), 'solo', loadout, rules);
    case 'room':
      return createWorld(resolveRoom(options), resolveMode(options), loadout, rules);
    case 'active-shot': {
      const world = createWorld(resolveRoom(options), resolveMode(options), loadout, rules);
      const player = world.players[0];
      if (player !== undefined) {
        player.angle = 0;
        advanceWorld(world, CONFIG.fixedStep, [
          { x: 0, y: 0, turn: 0, fire: true },
          { x: 0, y: 0, turn: 0, fire: false },
        ]);
      }
      return world;
    }
    case 'disabled-player': {
      const world = createWorld(resolveRoom(options), 'coop', loadout, rules);
      const player = world.players[1];
      if (player !== undefined) {
        player.alive = false;
        player.hp = 0;
      }
      return world;
    }
    case 'revive-progress': {
      const world = createWorld(resolveRoom(options), 'coop', loadout, rules);
      const [alive, dead] = world.players;
      if (alive === undefined || dead === undefined) {
        throw new Error('Revive scenario players missing');
      }
      dead.alive = false;
      dead.hp = 0;
      dead.reviveProgress = CONFIG.reviveHold / 2;
      alive.x = dead.x + CONFIG.reviveRange / 2;
      alive.y = dead.y;
      return world;
    }
    case 'revive-protected': {
      const world = createWorld(resolveRoom(options), 'coop', loadout, rules);
      const player = world.players[1];
      if (player === undefined) {
        throw new Error('Revive protection scenario player missing');
      }
      player.invuln = CONFIG.reviveProtection;
      world.reviveUsed = true;
      return world;
    }
    case 'paused': {
      const world = createWorld(resolveRoom(options), resolveMode(options), loadout, rules);
      world.state = 'paused';
      return world;
    }
    case 'cleared': {
      const world = createWorld(0, resolveMode(options), loadout, rules);
      for (const enemy of world.enemies) {
        enemy.alive = false;
      }
      evaluateOutcome(world);
      return world;
    }
    case 'defeat': {
      const world = createWorld(0, resolveMode(options), loadout, rules);
      for (const player of world.players) {
        player.alive = false;
        player.hp = 0;
      }
      evaluateOutcome(world);
      return world;
    }
    case 'completed': {
      const world = createWorld(MAPS.length - 1, 'coop', loadout, rules);
      for (const enemy of world.enemies) {
        enemy.alive = false;
      }
      evaluateOutcome(world);
      return world;
    }
    case 'error': {
      const world = createEmptyWorld(resolveMode(options), rules);
      world.state = 'error';
      world.events = [ERROR_MESSAGE];
      return world;
    }
    case 'tanks': {
      const defaultMixed: PlayerLoadout = ['striker', 'mortar'];
      const world = createWorld(
        0,
        resolveMode(options),
        options.chassis === undefined ? defaultMixed : loadout,
        rules,
      );
      world.state = 'menu';
      return world;
    }
    case 'tanks-restart-confirm': {
      const current: PlayerLoadout = ['striker', 'striker'];
      const world = createWorld(resolveRoom(options), resolveMode(options), current, rules);
      world.state = 'paused';
      return world;
    }
    case 'mine-chain': {
      const world = createWorld(resolveRoom(options), 'coop', loadout, rules);
      const player = world.players[0];
      if (player !== undefined) {
        const mine = makeMine(world, player, player.x + 90, player.y, {
          fuseLeft: 1,
          armLeft: 0,
        });
        mine.state = 'warning';
        mine.warnLeft = MINE.warn;
      }
      return world;
    }
    case 'mortar-charge': {
      const defaultMortar: PlayerLoadout = ['mortar', 'striker'];
      const world = createWorld(
        resolveRoom(options),
        resolveMode(options),
        options.chassis === undefined ? defaultMortar : loadout,
        rules,
      );
      const fire: Command = { x: 0, y: 0, turn: 0, fire: true };
      const idle: Command = { x: 0, y: 0, turn: 0, fire: false };
      // Release first so the next tick is a real press edge, then hold past
      // tapMax so the gesture stays armed for the visual scene.
      advanceWorld(world, CONFIG.fixedStep, [idle, idle]);
      for (let tick = 0; tick < 40; tick += 1) {
        advanceWorld(world, CONFIG.fixedStep, [fire, idle]);
      }
      return world;
    }
    case 'bulwark-deflect': {
      const world = createEmptyWorld('coop', rules);
      const bulwark = createTank('p1', 'player', 300, 270, null, 'bulwark');
      bulwark.hullAngle = 0;
      bulwark.angle = 0;
      const partner = createTank('p2', 'player', 760, 450, null, 'striker');
      const sentry = createTank('s0', 'enemy', 900, 60, 'sentry');
      sentry.cooldown = 999;
      world.players = [bulwark, partner];
      world.enemies = [sentry];
      world.nextShell = 1;
      world.shots = 1;
      world.shells.push({
        id: 1,
        owner: 's0',
        faction: 'enemy',
        x: 360,
        y: 270,
        vx: -CONFIG.shellSpeed,
        vy: 0,
        bounces: 0,
        maxBounces: 1,
        bumperBounces: 0,
        age: 1,
        dead: false,
      });
      for (let tick = 0; tick < 20; tick += 1) {
        advanceWorld(world, CONFIG.fixedStep, []);
      }
      return world;
    }
    case 'horde':
    case 'horde-gate-telegraph':
    case 'horde-fighting':
    case 'horde-revive':
    case 'horde-defeat': {
      const world = createHordeWorld(
        resolveRoom(options, 'horde'),
        resolveMode(options),
        loadout,
        rules,
      );
      const horde = world.horde;
      if (horde === null) {
        throw new Error('Horde scenario missing horde state');
      }
      if (name === 'horde-gate-telegraph') {
        for (let tick = 0; tick < 400 && horde.phase === 'intermission'; tick += 1) {
          advanceWorld(world, CONFIG.fixedStep, []);
        }
      } else if (name === 'horde-fighting') {
        for (let tick = 0; tick < 1200 && horde.alive < 2; tick += 1) {
          advanceWorld(world, CONFIG.fixedStep, []);
        }
      } else if (name === 'horde-revive') {
        const dead = world.players[1];
        if (dead !== undefined) {
          dead.alive = false;
          dead.hp = 0;
        }
        horde.phase = 'fighting';
        horde.queue = [];
        horde.waveEnemyIds = [];
        horde.stats.enemiesDestroyed = 3;
        horde.stats.playerDowns = 1;
        advanceWorld(world, CONFIG.fixedStep, []);
      } else if (name === 'horde-defeat') {
        horde.wave = 4;
        horde.phase = 'fighting';
        horde.queue = [];
        horde.waveEnemyIds = [];
        horde.stats.wavesReached = 4;
        horde.stats.wavesCleared = 3;
        horde.stats.enemiesDestroyed = 8;
        horde.stats.playerDowns = 2;
        horde.stats.waveRevives = 1;
        horde.stats.time = 65.4;
        horde.stats.killsByKind = { sentry: 1, roamer: 4, bruiser: 1, lobber: 2, prankster: 0 };
        horde.stats.playerKills = [5, 3];
        horde.stats.downsByPlayer = [1, 1];
        for (const player of world.players) {
          player.alive = false;
          player.hp = 0;
        }
        evaluateOutcome(world);
      }
      return world;
    }
    case 'bulwark-cooldown': {
      const world = createEmptyWorld('coop', rules);
      const bulwark = createTank('p1', 'player', 300, 270, null, 'bulwark');
      bulwark.hullAngle = 0;
      bulwark.angle = 0;
      bulwark.bumperCooldown = BULWARK_BUMPER.cooldown / 2;
      const partner = createTank('p2', 'player', 760, 450, null, 'striker');
      const sentry = createTank('s0', 'enemy', 900, 60, 'sentry');
      sentry.cooldown = 999;
      world.players = [bulwark, partner];
      world.enemies = [sentry];
      return world;
    }
  }
}

function neutralCommand(): Command {
  return { x: 0, y: 0, turn: 0, fire: false };
}

function normalizeCommand(command: Command | undefined): Command {
  if (command === undefined) {
    return neutralCommand();
  }

  const { x, y, turn, fire, aim, alt, cancel, drive } = command;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(turn)) {
    throw new Error('Command values must be finite numbers.');
  }
  if (aim !== undefined && !Number.isFinite(aim)) {
    throw new Error('Command aim must be a finite number.');
  }
  if (
    typeof fire !== 'boolean' ||
    (alt !== undefined && typeof alt !== 'boolean') ||
    (cancel !== undefined && typeof cancel !== 'boolean')
  ) {
    throw new Error('Command fire/alt/cancel must be booleans.');
  }
  if (drive !== undefined && (!Number.isFinite(drive.throttle) || !Number.isFinite(drive.steer))) {
    throw new Error('Command drive values must be finite numbers.');
  }

  return {
    x,
    y,
    turn,
    fire,
    ...(aim === undefined ? {} : { aim }),
    ...(alt === undefined ? {} : { alt }),
    ...(cancel === undefined ? {} : { cancel }),
    ...(drive === undefined ? {} : { drive: { throttle: drive.throttle, steer: drive.steer } }),
  };
}

export function createTestBridge(host: TestBridgeHost): ToyboxTestBridge {
  const bridge: ToyboxTestBridge = {
    loadScenario(name, options = {}): TestSnapshot {
      if (name === 'error') {
        host.showError(ERROR_MESSAGE);
        host.takeClock();
        return snapshotWorld(host.getWorld());
      }

      const world = scenarioWorld(name, options);
      if (name === 'horde-defeat') {
        // Seed an earlier session best so the capture shows the new-best badge.
        host.primeHordeSessionBest?.(3);
      }
      host.replaceWorld(world);
      if (name === 'level-select') {
        host.showLevelSelect?.(resolveMode(options), resolveRunKind(options), options.room);
      } else if (name === 'options') {
        host.showOptions?.();
      } else if (name === 'controls') {
        host.showControls?.();
      } else if (name === 'tanks') {
        host.showTanks?.();
      } else if (name === 'tanks-restart-confirm') {
        host.showTanksRestartConfirm?.();
      }
      if (options.defeatDetails === true) {
        host.showDefeatDetails?.();
      }
      host.takeClock();
      return snapshotWorld(host.getWorld());
    },

    loadVisualScene(name): TestSnapshot {
      const world = createVisualWorld(name);
      host.takeClock();
      host.replaceWorld(world);
      host.sync();
      return snapshotWorld(host.getWorld());
    },

    async setTheme(id): Promise<TestSnapshot> {
      if (host.setTheme === undefined) {
        throw new Error('Style switching is not available in this host.');
      }
      await host.setTheme(id);
      return snapshotWorld(host.getWorld());
    },

    setVisualOptions(options): void {
      if (host.setVisualOptions === undefined) {
        throw new Error('Visual options are not available in this host.');
      }
      host.setVisualOptions(options);
    },

    advanceTicks(count, options = {}): TestSnapshot {
      if (!Number.isInteger(count) || count < 0 || count > 100_000) {
        throw new Error('advanceTicks count must be an integer from 0 to 100000.');
      }
      if (options.commands !== undefined && options.sampleInput === true) {
        throw new Error('advanceTicks accepts either commands or sampleInput, not both.');
      }

      host.takeClock();
      const world = host.getWorld();

      for (let tick = 0; tick < count; tick += 1) {
        const source =
          options.sampleInput === true ? host.readCommands() : (options.commands ?? []);
        const commands = Array.from({ length: world.players.length }, (_, index) =>
          normalizeCommand(source[index]),
        );
        const events = advanceWorld(world, CONFIG.fixedStep, commands);
        host.afterStep?.(events);
      }

      host.sync();
      return snapshotWorld(world);
    },

    snapshot(): TestSnapshot {
      return snapshotWorld(host.getWorld());
    },

    events(): readonly string[] {
      return [...host.getWorld().events];
    },

    render(): void {
      host.render();
    },

    clearInput(): void {
      host.clearInput();
    },
  };

  return bridge;
}

export function installTestBridge(host: TestBridgeHost): ToyboxTestBridge {
  const bridge = createTestBridge(host);
  if (typeof window !== 'undefined') {
    (window as unknown as { __TOYBOX_TEST__?: ToyboxTestBridge }).__TOYBOX_TEST__ = bridge;
  }
  return bridge;
}
