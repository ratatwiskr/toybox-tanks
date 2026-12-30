import type { ChassisId } from './chassis';

export type Faction = 'player' | 'enemy';

export type EnemyKind = 'sentry' | 'roamer' | 'bruiser' | 'lobber' | 'prankster';

export type SimulationEvent =
  | { readonly type: 'shot'; readonly faction: Faction }
  | {
      readonly type: 'terrain';
      readonly kind: 'bounce' | 'wall' | 'bumper' | 'cork' | 'corkBreak' | 'shellCollision';
    }
  | { readonly type: 'damage'; readonly faction: Faction; readonly destroyed: boolean }
  | {
      readonly type: 'mine';
      readonly action: 'laid' | 'warning' | 'detonated';
      readonly faction: Faction;
    }
  | {
      readonly type: 'arc';
      readonly action: 'charging' | 'canceled' | 'launched' | 'whistle' | 'landed';
      readonly faction: Faction;
    }
  | { readonly type: 'bumper'; readonly id: string }
  | { readonly type: 'revive'; readonly id: string; readonly action: 'tick' | 'complete' }
  | { readonly type: 'enemy-telegraph'; readonly id: string }
  | { readonly type: 'outcome'; readonly state: 'cleared' | 'defeat' | 'completed' }
  | { readonly type: 'gate-warning'; readonly wave: number }
  | { readonly type: 'wave-start'; readonly wave: number }
  | { readonly type: 'wave-clear'; readonly wave: number }
  | { readonly type: 'wave-revive'; readonly id: string };

export type Mode = 'coop' | 'solo';

export type RunKind = 'campaign' | 'horde';

// Per-player assistance chosen in Options. 'off' is the default one-hit rule.
export type EasyModeSetting = 'off' | '2' | '3' | 'invulnerable';

// Session friendly-fire policy. 'off', 'self', and 'freeze' stop same-faction
// damage; 'self' and 'freeze' redirect a friendly shell or blast to the shooter.
export type FriendlyFireMode = 'on' | 'off' | 'self' | 'freeze';

export interface RuleSettings {
  readonly friendlyFire: FriendlyFireMode;
  readonly easyMode: readonly [EasyModeSetting, EasyModeSetting];
}

export type HordePhase = 'intermission' | 'gate-telegraph' | 'spawning' | 'fighting';

export type GateSide = 'top' | 'bottom' | 'left' | 'right';

export interface Gate {
  readonly id: string;
  readonly side: GateSide;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly entryX: number;
  readonly entryY: number;
}

export interface HordeSpawn {
  readonly kind: EnemyKind;
  readonly gateId: string;
  delay: number;
}

export interface HordeStats {
  wavesReached: number;
  wavesCleared: number;
  enemiesDestroyed: number;
  playerDowns: number;
  waveRevives: number;
  time: number;
  killsByKind: Record<EnemyKind, number>;
  playerKills: [number, number];
  downsByPlayer: [number, number];
}

export interface HordeState {
  phase: HordePhase;
  wave: number;
  intermissionLeft: number;
  telegraphLeft: number;
  activeGates: string[];
  queue: HordeSpawn[];
  waveEnemyIds: string[];
  spawned: number;
  alive: number;
  destroyed: number;
  spawnWait: number;
  stats: HordeStats;
}

export type GameState =
  'menu' | 'playing' | 'paused' | 'cleared' | 'defeat' | 'completed' | 'error';

export type EffectType =
  | 'spark'
  | 'poof'
  | 'muzzle'
  | 'ricochet'
  | 'shell-cancel'
  | 'explosion-flash'
  | 'explosion'
  | 'explosion-debris'
  | 'explosion-smoke';

export type DecalType = 'scorch' | 'cork-crumbs';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface TraceTarget {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export type TraceSegment = {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
};

export interface BankSolution {
  readonly angle: number;
  readonly segments: TraceSegment[];
  readonly score: number;
}

export interface BankPlan {
  readonly solution: BankSolution;
  readonly time: number;
}

export interface EnemyAi {
  mode: 'patrol' | 'chase' | 'flee';
  path: Point[];
  wait: number;
  last: Point | null;
  lost: number;
  scan: number;
  plan: BankPlan | null;
  srch: number | null;
  stuck: number;
  mineEscape: number;
}

export interface TankDrive {
  readonly throttle: number;
  readonly steer: number;
}

export interface Command {
  readonly x: number;
  readonly y: number;
  readonly turn: number;
  readonly fire: boolean;
  readonly aim?: number;
  readonly alt?: boolean;
  readonly cancel?: boolean;
  // Explicit tank-scheme intent; when present the sim owns hull motion and
  // couples the turret's hull-relative angle. Absent keeps directional play.
  readonly drive?: TankDrive;
}

export interface Tank {
  readonly id: string;
  readonly faction: Faction;
  readonly kind: EnemyKind | null;
  readonly chassis: ChassisId | null;
  maxHp: number;
  x: number;
  y: number;
  readonly spawnX: number;
  readonly spawnY: number;
  r: number;
  angle: number;
  heading: number;
  hullAngle: number;
  hp: number;
  alive: boolean;
  invuln: number;
  // Easy-mode full invulnerability: hits show feedback but never lower HP.
  invulnerable: boolean;
  // Friendly-fire freeze duration in seconds; blocks movement and fire.
  freeze: number;
  cooldown: number;
  bumperCooldown: number;
  ammo: number;
  ammoRecharge: number;
  charge: number;
  hurt: number;
  groundLock: number;
  phase: number;
  vx: number;
  vy: number;
  mineCooldown: number;
  mines: number;
  altPrev: boolean;
  fireBlocked: boolean;
  fireHeld: number | null;
  firePrev: boolean;
  targetId: string | null;
  track: number;
  reviveProgress: number;
  aimLineShots: number;
  ai: EnemyAi;
}

export interface Shell {
  readonly id: number;
  readonly owner: string;
  readonly faction: Faction;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bounces: number;
  maxBounces: number;
  bumperBounces: number;
  age: number;
  dead: boolean;
}

export type MineState = 'arming' | 'armed' | 'warning' | 'detonated';

export interface Mine {
  readonly id: number;
  readonly ownerId: string;
  readonly x: number;
  readonly y: number;
  readonly faction: Faction;
  state: MineState;
  age: number;
  armLeft: number;
  fuseLeft: number | null;
  warnLeft: number;
  dead: boolean;
}

export type PomKind = 'pom' | 'arc';

export interface Pom {
  readonly id: number;
  readonly kind: PomKind;
  readonly faction: Faction;
  readonly ownerId: string;
  readonly sx: number;
  readonly sy: number;
  x: number;
  y: number;
  readonly tx: number;
  readonly ty: number;
  flight: number;
  readonly life: number;
  readonly blast: number;
  dead: boolean;
}

export interface Wall {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Bumper extends Wall {
  readonly id: string;
  flash: number;
}

export interface Cork extends Wall {
  readonly id: string;
  hitsRemaining: number;
  destroyed: boolean;
}

export interface Effect {
  readonly x: number;
  readonly y: number;
  readonly type: EffectType;
  age: number;
  readonly life: number;
  readonly seed: number;
  readonly angle?: number;
}

export interface Decal {
  readonly x: number;
  readonly y: number;
  readonly type: DecalType;
  readonly angle: number;
  readonly scale: number;
}

export interface World {
  room: number;
  mode: Mode;
  rules: RuleSettings;
  state: GameState;
  time: number;
  walls: Wall[];
  corks: Cork[];
  bumpers: Bumper[];
  players: Tank[];
  enemies: Tank[];
  shells: Shell[];
  mines: Mine[];
  poms: Pom[];
  effects: Effect[];
  decals: Decal[];
  events: string[];
  nextShell: number;
  nextMine: number;
  nextPom: number;
  shots: number;
  bounces: number;
  rngState: number;
  reviveUsed: boolean;
  runKind: RunKind;
  horde: HordeState | null;
  gates: Gate[];
}
