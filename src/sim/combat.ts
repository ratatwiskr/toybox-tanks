import { CONFIG } from '../config';
import { BULWARK_BUMPER, CHASSIS, MORTAR_WEAPON, STRIKER } from './chassis';
import { arcLandingPoint } from './ballistics';
import { canDeflectShell, resolveBumperDeflection } from './bulwark';
import {
  firstTerrain,
  rayCircle,
  reflect,
  shellContactEffect,
  shellRulesForWorld,
} from './collision';
import type { ShellTankEffect, TerrainHit, WallHit } from './collision';
import { addDecal, poof, record, spawnExplosion } from './feedback';
import { recordHordeDamage } from './horde';
import { KINDS, MINE } from './kinds';
import { cellOf, passable } from './nav';
import { freezeTank } from './rules';
import { firstShellContact } from './shell-contact';
import type { Faction, FriendlyFireMode, Mine, Shell, SimulationEvent, Tank, World } from './types';

// Owner / teammate / enemy contact matrix for current projectile and blast sources.
// - Player direct shell: hurts enemy + teammate after ownerGrace; hurts shooter after
//   ownerGrace (self-bank). Before ownerGrace it is inert to the shooter only.
// - Enemy direct shell (sentry/roamer/bruiser): hurts players and other enemies after
//   ownerGrace; hurts shooter after ownerGrace. Friendly fire is globally on.
// - Mine proximity trigger: any living tank regardless of faction triggers an armed
//   mine on contact, including its owner and allies; arming mines are inert.
// - Mine blast (player/prankster): hurts every living tank; blocked by solid
//   walls/cork line-of-sight. Mines do not use ownerGrace.
// - Player Mortar arc: mine-level radius/cork/chain blast (all factions, LOS-blocked, no grace).
// - Enemy Lobber pom: smaller r46 chip blast with the same faction/LOS rules.
// - Direct shells cancel any other direct shell on contact, regardless of faction.
// - Mines do not cancel shells except via explicit shot trigger handled in mine logic;
//   blasts are area damage, not shell entities.
const MINE_RECHARGE = 1.2;
const MINE_CHAIN_FUSE = 0.12;

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

export function activeShells(world: World, owner: string): number {
  return world.shells.filter((shell) => !shell.dead && shell.owner === owner).length;
}

function friendlyFireMode(value: boolean | FriendlyFireMode): FriendlyFireMode {
  return typeof value === 'string' ? value : value ? 'on' : 'off';
}

// Shared by mines and poms: blasts can hurt every living tank when friendly
// fire is on, and only the opposing faction otherwise.
export function blastCanHurt(
  tank: Tank,
  sourceFaction: Faction,
  cfg: { readonly friendlyFire: boolean | FriendlyFireMode } = CONFIG,
): boolean {
  const mode = friendlyFireMode(cfg.friendlyFire);
  return tank.alive && (mode === 'on' || tank.faction !== sourceFaction);
}

// One qualifying hit disables a tank in the default one-hit ruleset. Easy mode
// can raise HP for multiple hits or make the tank fully invulnerable; every hit
// still shows feedback. Only an active revive `invuln` timer blocks damage
// entirely.
export function damage(
  world: World,
  tank: Tank,
  events?: SimulationEvent[],
  source?: { readonly ownerId?: string | undefined },
): boolean {
  if (!tank.alive || tank.invuln > 0) {
    return false;
  }

  if (tank.invulnerable) {
    tank.hurt = 0.25;
    poof(world, tank.x, tank.y, 'spark');
    record(world, `Hit · ${tank.id} · blocked`);
    events?.push({ type: 'damage', faction: tank.faction, destroyed: false });
    return true;
  }

  if (tank.hp > 1) {
    tank.hp -= 1;
    tank.hurt = 0.25;
    poof(world, tank.x, tank.y, 'spark');
    record(world, `Hit · ${tank.id} · HP ${String(tank.hp)}`);
    events?.push({ type: 'damage', faction: tank.faction, destroyed: false });
    return true;
  }

  if (tank.chassis === 'mortar' && tank.fireHeld !== null) {
    events?.push({ type: 'arc', action: 'canceled', faction: tank.faction });
  }
  tank.hp = 0;
  tank.alive = false;
  tank.hurt = 0.25;
  tank.charge = 0;
  tank.fireHeld = null;
  tank.firePrev = true;
  recordHordeDamage(world, tank, source?.ownerId);
  spawnExplosion(world, tank.x, tank.y);
  record(world, `Hit · ${tank.id} · HP 0`);
  record(world, `Disabled · ${tank.id}`);

  events?.push({ type: 'damage', faction: tank.faction, destroyed: true });
  return true;
}

export function makeMine(
  world: World,
  owner: Tank,
  x = owner.x,
  y = owner.y,
  options: { readonly fuseLeft: number | null; readonly armLeft?: number } = {
    fuseLeft: MINE.fusePlayer,
  },
  events?: SimulationEvent[],
): Mine {
  world.nextMine += 1;
  const armLeft = options.armLeft ?? (owner.faction === 'player' ? MINE.armPlayer : MINE.armEnemy);
  const mine: Mine = {
    id: world.nextMine,
    ownerId: owner.id,
    x,
    y,
    faction: owner.faction,
    state: armLeft > 0 ? 'arming' : 'armed',
    age: 0,
    armLeft,
    fuseLeft: options.fuseLeft,
    warnLeft: 0,
    dead: false,
  };
  world.mines.push(mine);
  events?.push({ type: 'mine', action: 'laid', faction: owner.faction });
  return mine;
}

export function layMine(
  world: World,
  owner: Tank,
  x = owner.x,
  y = owner.y,
  options?: { readonly fuseLeft?: number | null; readonly armLeft?: number },
  events?: SimulationEvent[],
): Mine | null {
  let mineX = x;
  let mineY = y;
  // A placement inside terrain falls back to the owner's current position.
  if (!passable(world, cellOf(mineX, mineY))) {
    mineX = owner.x;
    mineY = owner.y;
  }
  const fuseLeft =
    options?.fuseLeft !== undefined
      ? options.fuseLeft
      : owner.faction === 'player'
        ? MINE.fusePlayer
        : null;
  const mine = makeMine(
    world,
    owner,
    mineX,
    mineY,
    {
      fuseLeft,
      ...(options?.armLeft !== undefined ? { armLeft: options.armLeft } : {}),
    },
    events,
  );
  return mine;
}

interface BlastSource {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly corkRadius: number;
  readonly faction: Faction;
  readonly ownerId?: string;
  readonly source: 'mine' | 'pom' | 'arc';
  readonly chainRadius?: number;
}

function ownerFromId(world: World, ownerId: string | undefined): Tank | undefined {
  if (ownerId === undefined) return undefined;
  return [...world.players, ...world.enemies].find((tank) => tank.id === ownerId);
}

export function explodeBlast(world: World, blast: BlastSource, events?: SimulationEvent[]): void {
  // Player Mortar arcs are ground blasts with mine-level behavior; enemy poms
  // keep the smaller r46 chip blast from the original Lobber.
  const mineLike = blast.source === 'mine' || blast.source === 'arc';
  spawnExplosion(world, blast.x, blast.y);
  addDecal(world, blast.x, blast.y, 'scorch', mineLike ? 1.35 : 1.2);

  if (blast.source === 'mine' && blast.ownerId !== undefined) {
    const owner = ownerFromId(world, blast.ownerId);
    if (owner?.faction === 'player') {
      owner.mineCooldown = MINE_RECHARGE;
    }
  }

  // Pre-blast terrain snapshot for LOS (D7): live corks at blast time block this blast,
  // and any cork destroyed by this blast still counts as blocking for this blast.
  const liveCorks = world.corks.filter((cork) => !cork.destroyed && cork.hitsRemaining > 0);
  const snapshotWorld: World = { ...world, corks: liveCorks };
  const blastBlocks = (ax: number, ay: number, bx: number, by: number): boolean =>
    firstTerrain(snapshotWorld, ax, ay, bx - ax, by - ay) !== null;

  const blastHits = (tank: Tank): boolean => {
    if (!tank.alive) {
      return false;
    }
    if (Math.hypot(tank.x - blast.x, tank.y - blast.y) >= blast.radius + tank.r * 0.4) {
      return false;
    }
    // The ground blast is blocked by permanent walls and solid corks present at blast time.
    return !blastBlocks(blast.x, blast.y, tank.x, tank.y);
  };
  const mode = world.rules.friendlyFire;
  const redirectsFriendly = mode === 'self' || mode === 'freeze';
  let friendlyTrigger = false;
  for (const tank of [...world.players, ...world.enemies]) {
    if (!tank.alive) {
      continue;
    }
    if (tank.faction === blast.faction && mode !== 'on') {
      if (!redirectsFriendly) {
        continue;
      }
      // The owner is resolved once after the loop so a blast cannot hurt the
      // same tank twice when both the owner and an ally stand in the radius.
      if (tank.id !== blast.ownerId && blastHits(tank)) {
        friendlyTrigger = true;
      }
      continue;
    }
    if (!blastHits(tank)) {
      continue;
    }
    damage(world, tank, events, { ownerId: blast.ownerId });
  }

  if (redirectsFriendly) {
    const owner = ownerFromId(world, blast.ownerId);
    if (owner !== undefined && owner.alive && owner.faction === blast.faction) {
      if (blastHits(owner) || friendlyTrigger) {
        if (mode === 'self') {
          damage(world, owner, events, { ownerId: blast.ownerId });
        } else {
          freezeTank(owner);
          record(world, `Frozen · ${owner.id}`);
        }
      }
    }
  }

  for (const cork of world.corks) {
    if (cork.destroyed || cork.hitsRemaining <= 0) {
      continue;
    }
    const qx = clamp(blast.x, cork.x, cork.x + cork.w);
    const qy = clamp(blast.y, cork.y, cork.y + cork.h);
    const dist = Math.hypot(blast.x - qx, blast.y - qy);
    if (dist >= blast.corkRadius) {
      continue;
    }
    // Mines and player Mortar arcs instantly destroy close cork but chip edge
    // hits. Enemy poms keep the ordinary one-hit chip.
    if (mineLike) {
      const inner = blast.corkRadius * 0.55;
      cork.hitsRemaining = dist <= inner ? 0 : Math.max(0, cork.hitsRemaining - 1);
    } else {
      cork.hitsRemaining = Math.max(0, cork.hitsRemaining - 1);
    }
    cork.destroyed = cork.hitsRemaining === 0;
    if (cork.destroyed) {
      addDecal(world, cork.x + cork.w / 2, cork.y + cork.h / 2, 'cork-crumbs', 1);
      events?.push({ type: 'terrain', kind: 'corkBreak' });
    }
  }

  const chainRadius = blast.chainRadius ?? 0;
  if (chainRadius > 0) {
    const candidates = world.mines
      .filter(
        (other) => !other.dead && Math.hypot(other.x - blast.x, other.y - blast.y) < chainRadius,
      )
      .filter((other) => !blastBlocks(blast.x, blast.y, other.x, other.y))
      .sort((a, b) => a.id - b.id);
    for (const other of candidates) {
      other.fuseLeft = Math.min(other.fuseLeft ?? MINE_CHAIN_FUSE, MINE_CHAIN_FUSE);
    }
  }
}

export function boom(world: World, mine: Mine, events?: SimulationEvent[]): void {
  if (mine.dead) {
    return;
  }

  mine.dead = true;
  mine.state = 'detonated';
  events?.push({ type: 'mine', action: 'detonated', faction: mine.faction });
  explodeBlast(
    world,
    {
      x: mine.x,
      y: mine.y,
      radius: MINE.blast,
      corkRadius: MINE.blast * 0.8,
      faction: mine.faction,
      ownerId: mine.ownerId,
      source: 'mine',
      chainRadius: MINE.blast,
    },
    events,
  );
}

export function updateMines(world: World, dt: number, events?: SimulationEvent[]): void {
  if (!Number.isFinite(dt) || dt <= 0) {
    return;
  }

  const mines = world.mines.slice().sort((a, b) => a.id - b.id);
  for (const mine of mines) {
    if (mine.dead) continue;
    mine.age += dt;
    const wasWarning = mine.state === 'warning';

    if (mine.state === 'arming') {
      mine.armLeft = Math.max(0, mine.armLeft - dt);
      if (mine.armLeft <= 0) {
        mine.state = 'armed';
      }
    }

    // Fuse counts from lay, even while arming. Expiry detonates immediately (old behavior).
    if ((mine.state === 'arming' || mine.state === 'armed') && mine.fuseLeft !== null) {
      const fuseBefore = mine.fuseLeft;
      mine.fuseLeft = Math.max(0, mine.fuseLeft - dt);
      if (mine.fuseLeft <= 0) {
        mine.fuseLeft = null;
        boom(world, mine, events);
        continue;
      }
      if (mine.fuseLeft <= MINE.warn) {
        const beforeTick = Math.ceil(fuseBefore / MINE.warnTick - 1e-6);
        const afterTick = Math.ceil(mine.fuseLeft / MINE.warnTick - 1e-6);
        if (beforeTick > afterTick) {
          events?.push({ type: 'mine', action: 'warning', faction: mine.faction });
        }
      }
    }

    if (mine.state === 'warning') {
      if (wasWarning) {
        mine.warnLeft = Math.max(0, mine.warnLeft - dt);
        if (mine.warnLeft <= 0) {
          boom(world, mine, events);
        }
      }
      continue;
    }

    // Arming mines are inert to proximity/shells, but can be chain-scheduled (handled above).
    if (mine.state !== 'armed') {
      continue;
    }

    for (const tank of [...world.players, ...world.enemies]) {
      if (!tank.alive) {
        continue;
      }
      if (Math.hypot(tank.x - mine.x, tank.y - mine.y) < tank.r + MINE.r - 2) {
        boom(world, mine, events);
        break;
      }
    }
  }
}

export function altWeapon(world: World, player: Tank, events?: SimulationEvent[]): boolean {
  if (!player.alive || !CHASSIS[player.chassis ?? STRIKER.id].armed) {
    return false;
  }

  const mine = world.mines.find((candidate) => candidate.ownerId === player.id && !candidate.dead);
  if (mine !== undefined) {
    boom(world, mine, events);
    return true;
  }

  if (player.mineCooldown > 0 || player.mines < 1) {
    return false;
  }

  makeMine(world, player, player.x, player.y, { fuseLeft: MINE.fuse }, events);
  player.mines = Math.max(0, player.mines - 1);
  return true;
}

export function launchArc(
  world: World,
  tank: Tank,
  hold: number,
  events?: SimulationEvent[],
): boolean {
  if (!tank.alive || tank.cooldown > 1e-8) return false;
  // The floor preview calls the same pure helper, so the marker and the shell
  // always agree, including after a cork is destroyed.
  const { x: tx, y: ty } = arcLandingPoint(world, tank, hold);
  world.nextPom += 1;
  world.poms.push({
    id: world.nextPom,
    kind: 'arc',
    faction: tank.faction,
    ownerId: tank.id,
    sx: tank.x,
    sy: tank.y,
    x: tank.x,
    y: tank.y,
    tx,
    ty,
    flight: MORTAR_WEAPON.flight,
    life: MORTAR_WEAPON.flight,
    blast: MORTAR_WEAPON.blast,
    dead: false,
  });
  if (tank.faction === 'player') {
    tank.aimLineShots = Math.max(0, tank.aimLineShots - 1);
  }
  tank.cooldown = MORTAR_WEAPON.lobCooldown;
  tank.groundLock = MORTAR_WEAPON.groundLock;
  // Keep the muzzle poof, but not the direct shell's 23px barrel sweep.
  poof(
    world,
    tank.x + Math.cos(tank.angle) * 24,
    tank.y + Math.sin(tank.angle) * 24,
    'muzzle',
    tank.angle,
  );
  // Gesture state is cleared by updateMortarGesture before launch.
  events?.push({ type: 'arc', action: 'launched', faction: tank.faction });
  return true;
}

interface DirectShot {
  readonly speed: number;
  readonly cooldown: number;
  readonly consumeAmmo: boolean;
}

// One path for every direct shell: create it, spend its cooldown/ammo, then let
// advanceShell sweep the barrel with the same terrain/tank/mine rules. Mortar
// arcs never use this path: their only weapon is the lobbed pom.
function fireDirectShell(
  world: World,
  tank: Tank,
  shot: DirectShot,
  events?: SimulationEvent[],
): void {
  world.nextShell += 1;
  const maxBounces =
    tank.faction === 'player' ? CHASSIS[tank.chassis ?? STRIKER.id].wallBounces : 1;
  const shell: Shell = {
    id: world.nextShell,
    owner: tank.id,
    faction: tank.faction,
    x: tank.x,
    y: tank.y,
    vx: Math.cos(tank.angle) * shot.speed,
    vy: Math.sin(tank.angle) * shot.speed,
    bounces: 0,
    maxBounces,
    bumperBounces: 0,
    age: 0,
    dead: false,
  };
  world.shells.push(shell);
  if (shot.consumeAmmo) {
    tank.ammo = Math.max(0, tank.ammo - 1);
  }
  if (tank.faction === 'player') {
    tank.aimLineShots = Math.max(0, tank.aimLineShots - 1);
  }
  tank.cooldown = shot.cooldown;
  world.shots += 1;
  events?.push({ type: 'shot', faction: tank.faction });
  poof(
    world,
    tank.x + Math.cos(tank.angle) * 24,
    tank.y + Math.sin(tank.angle) * 24,
    'muzzle',
    tank.angle,
  );
  // Sweep all the way out of the barrel, never spawn beyond nearby terrain.
  advanceShell(world, shell, 23, events);
}

export function shoot(world: World, tank: Tank, events?: SimulationEvent[]): boolean {
  if (!tank.alive || tank.cooldown > 1e-8) {
    return false;
  }

  const playerChassis = tank.faction === 'player' ? CHASSIS[tank.chassis ?? STRIKER.id] : null;
  if (playerChassis !== null && !playerChassis.armed) {
    return false;
  }

  if (tank.faction === 'player' && tank.ammo < 1) {
    return false;
  }

  const kind = tank.faction === 'enemy' ? (tank.kind ?? 'sentry') : null;
  const shellFactor = kind === null ? 1 : KINDS[kind].shell;
  if (kind !== null && shellFactor <= 0) {
    return false;
  }
  const speed =
    playerChassis !== null
      ? playerChassis.shellSpeed
      : kind === 'sentry'
        ? CONFIG.shellSpeed * CONFIG.enemyShellSpeedFactor
        : CONFIG.shellSpeed * shellFactor;
  const cooldown =
    tank.faction === 'player'
      ? (playerChassis?.firingCooldown ?? CONFIG.firingCooldown)
      : KINDS[kind ?? 'sentry'].cd;
  fireDirectShell(world, tank, { speed, cooldown, consumeAmmo: tank.faction === 'player' }, events);
  return true;
}

export function resolveShellCollisions(world: World, dt: number, events?: SimulationEvent[]): void {
  if (!Number.isFinite(dt) || dt <= 0) {
    return;
  }

  const live = world.shells.filter((shell) => !shell.dead).sort((a, b) => a.id - b.id);
  if (live.length < 2) {
    return;
  }

  const friendlyFireRules = shellRulesForWorld(world);
  const friendlyFireMode = friendlyFireRules.friendlyFireMode ?? 'on';

  // Terrain/tank fractions and pair fractions use the same normalized step.
  // Infinity distinguishes no obstacle from an obstacle exactly at step end.
  const limits = new Map<number, number>();
  for (const shell of live) {
    const dx = shell.vx * dt;
    const dy = shell.vy * dt;
    let limit = Infinity;
    const terrain = firstTerrain(world, shell.x, shell.y, dx, dy);
    if (terrain !== null) {
      limit = terrain.t;
    }
    for (const tank of [...world.players, ...world.enemies]) {
      if (
        shellContactEffect(shell, tank, friendlyFireMode, friendlyFireRules.ownerGrace) === 'none'
      ) {
        continue;
      }
      const hit = rayCircle(shell.x, shell.y, dx, dy, tank);
      if (hit !== null) {
        limit = Math.min(limit, hit);
      }
    }
    for (const mine of world.mines) {
      if (mine.dead || mine.state === 'arming') {
        continue;
      }
      const hit = rayCircle(shell.x, shell.y, dx, dy, { x: mine.x, y: mine.y, r: MINE.r });
      if (hit !== null) {
        limit = Math.min(limit, hit);
      }
    }
    limits.set(shell.id, limit);
  }

  interface Candidate {
    readonly a: Shell;
    readonly b: Shell;
    readonly t: number;
  }

  const candidates: Candidate[] = [];
  for (let i = 0; i < live.length; i += 1) {
    const a = live[i];
    if (a === undefined) {
      continue;
    }
    for (let j = i + 1; j < live.length; j += 1) {
      const b = live[j];
      if (b === undefined) {
        continue;
      }
      const t = firstShellContact(a, b, dt);
      const limit = Math.min(limits.get(a.id) ?? 0, limits.get(b.id) ?? 0);
      // Preserve conservative terrain/tank priority for nearly equal times.
      if (t !== null && t < limit - 1e-7) {
        candidates.push({ a, b, t });
      }
    }
  }

  candidates.sort(
    (left, right) => left.t - right.t || left.a.id - right.a.id || left.b.id - right.b.id,
  );

  for (const { a, b, t } of candidates) {
    if (a.dead || b.dead) {
      continue;
    }
    a.dead = true;
    b.dead = true;
    events?.push({ type: 'terrain', kind: 'shellCollision' });
    poof(
      world,
      (a.x + a.vx * dt * t + b.x + b.vx * dt * t) / 2,
      (a.y + a.vy * dt * t + b.y + b.vy * dt * t) / 2,
      'shell-cancel',
    );
    record(world, 'Shells collided');
  }
}

export function shellWallContact(
  world: World,
  shell: Shell,
  hit: WallHit,
  events?: SimulationEvent[],
): boolean {
  if (hit.ambiguous || shell.bounces >= shell.maxBounces) {
    events?.push({ type: 'terrain', kind: 'wall' });
    shell.dead = true;
    poof(world, shell.x, shell.y, 'spark');
    return false;
  }

  const velocity = reflect(shell.vx, shell.vy, hit.nx, hit.ny);
  shell.vx = velocity.x;
  shell.vy = velocity.y;
  shell.bounces += 1;
  shell.bumperBounces = 0;
  world.bounces += 1;
  events?.push({ type: 'terrain', kind: 'bounce' });
  shell.x += hit.nx * CONFIG.separationEpsilon;
  shell.y += hit.ny * CONFIG.separationEpsilon;
  poof(world, shell.x, shell.y, 'ricochet', Math.atan2(hit.ny, hit.nx));
  record(world, `Bounce · ${shell.owner}`);
  return true;
}

function shellBumperContact(
  world: World,
  shell: Shell,
  hit: TerrainHit & { readonly kind: 'bumper' },
  events?: SimulationEvent[],
): boolean {
  if (hit.ambiguous || shell.bumperBounces >= CONFIG.bumperBounceLimit) {
    events?.push({ type: 'terrain', kind: 'wall' });
    shell.dead = true;
    poof(world, shell.x, shell.y, 'spark');
    return false;
  }

  const velocity = reflect(shell.vx, shell.vy, hit.nx, hit.ny);
  shell.vx = velocity.x;
  shell.vy = velocity.y;
  shell.bumperBounces += 1;
  hit.bumper.flash = CONFIG.bumperFlashTime;
  shell.x += hit.nx * CONFIG.separationEpsilon;
  shell.y += hit.ny * CONFIG.separationEpsilon;
  events?.push({ type: 'terrain', kind: 'bumper' });
  return true;
}

function shellTerrainContact(
  world: World,
  shell: Shell,
  hit: TerrainHit,
  events?: SimulationEvent[],
): boolean {
  if (hit.kind === 'wall') {
    return shellWallContact(world, shell, hit, events);
  }
  if (hit.kind === 'bumper') {
    return shellBumperContact(world, shell, hit, events);
  }

  shell.dead = true;
  events?.push({ type: 'terrain', kind: 'cork' });
  if (!hit.ambiguous) {
    hit.cork.hitsRemaining = Math.max(0, hit.cork.hitsRemaining - 1);
    hit.cork.destroyed = hit.cork.hitsRemaining === 0;
    if (hit.cork.destroyed) {
      addDecal(world, hit.cork.x + hit.cork.w / 2, hit.cork.y + hit.cork.h / 2, 'cork-crumbs', 1);
      events?.push({ type: 'terrain', kind: 'corkBreak' });
    }
  }
  return false;
}

function resolveShellTankContact(
  world: World,
  shell: Shell,
  tank: Tank,
  effect: ShellTankEffect,
  hitX: number,
  hitY: number,
  events?: SimulationEvent[],
): void {
  if (effect === 'damage') {
    damage(world, tank, events, { ownerId: shell.owner });
    return;
  }
  poof(world, hitX, hitY, 'spark');
  if (effect === 'self-damage') {
    const owner = ownerFromId(world, shell.owner);
    record(world, `Self-hit · ${shell.owner}`);
    if (owner !== undefined && owner.alive) {
      damage(world, owner, events, { ownerId: shell.owner });
    }
    return;
  }
  if (effect === 'freeze') {
    const owner = ownerFromId(world, shell.owner);
    record(world, `Frozen · ${shell.owner}`);
    if (owner !== undefined && owner.alive) {
      freezeTank(owner);
    }
  }
}

export function advanceShell(
  world: World,
  shell: Shell,
  distance: number,
  events?: SimulationEvent[],
): void {
  let remaining = distance;
  let contacts = 0;
  const friendlyFireRules = shellRulesForWorld(world);
  const friendlyFireMode = friendlyFireRules.friendlyFireMode ?? 'on';

  while (remaining > 1e-7 && !shell.dead && contacts < CONFIG.maxProjectileContacts) {
    contacts += 1;

    const speed = Math.hypot(shell.vx, shell.vy);
    if (speed < 1e-7) {
      shell.dead = true;
      break;
    }

    const dx = (shell.vx / speed) * remaining;
    const dy = (shell.vy / speed) * remaining;
    const terrain = firstTerrain(world, shell.x, shell.y, dx, dy);

    let hitTank: Tank | null = null;
    let hitEffect: ShellTankEffect = 'none';
    let tankHitT = Infinity;

    for (const tank of [...world.players, ...world.enemies]) {
      const effect = shellContactEffect(
        shell,
        tank,
        friendlyFireMode,
        friendlyFireRules.ownerGrace,
      );
      if (effect === 'none') {
        continue;
      }

      const hit = rayCircle(shell.x, shell.y, dx, dy, tank);
      if (hit !== null && hit < tankHitT) {
        tankHitT = hit;
        hitTank = tank;
        hitEffect = effect;
      }
    }

    let hitMine: Mine | null = null;
    let mineHitT = Infinity;
    for (const mine of world.mines) {
      if (mine.dead || mine.state === 'arming') {
        continue;
      }
      const hit = rayCircle(shell.x, shell.y, dx, dy, { x: mine.x, y: mine.y, r: MINE.r });
      if (hit !== null && hit < mineHitT) {
        mineHitT = hit;
        hitMine = mine;
      }
    }

    if (
      hitMine !== null &&
      mineHitT < tankHitT - 1e-7 &&
      (terrain === null || mineHitT < terrain.t - 1e-7)
    ) {
      shell.x += dx * mineHitT;
      shell.y += dy * mineHitT;
      shell.dead = true;
      boom(world, hitMine, events);
      break;
    }

    if (hitTank !== null && (terrain === null || tankHitT < terrain.t - 1e-7)) {
      const hitX = shell.x + dx * tankHitT;
      const hitY = shell.y + dy * tankHitT;
      if (canDeflectShell(shell, hitTank, hitX, hitY, friendlyFireRules)) {
        const deflection = resolveBumperDeflection(shell, hitTank, hitX, hitY);
        shell.vx = deflection.vx;
        shell.vy = deflection.vy;
        shell.bounces += 1;
        hitTank.bumperCooldown = BULWARK_BUMPER.cooldown;
        shell.x = deflection.x;
        shell.y = deflection.y;
        remaining *= 1 - tankHitT;
        poof(world, hitX, hitY, 'ricochet', Math.atan2(deflection.normal.y, deflection.normal.x));
        record(world, `Bumper · ${hitTank.id}`);
        events?.push({ type: 'bumper', id: hitTank.id });
        continue;
      }
      shell.x = hitX;
      shell.y = hitY;
      shell.dead = true;
      resolveShellTankContact(world, shell, hitTank, hitEffect, hitX, hitY, events);
      break;
    }

    if (terrain === null) {
      shell.x += dx;
      shell.y += dy;
      remaining = 0;
      break;
    }

    shell.x += dx * terrain.t;
    shell.y += dy * terrain.t;
    remaining *= 1 - terrain.t;

    if (!shellTerrainContact(world, shell, terrain, events)) {
      break;
    }
  }

  if (remaining > 1e-7 && !shell.dead) {
    shell.dead = true;
  }

  if (shell.x < 0 || shell.x > CONFIG.width || shell.y < 0 || shell.y > CONFIG.height) {
    shell.dead = true;
  }
}
