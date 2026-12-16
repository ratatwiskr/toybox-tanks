import { CONFIG } from '../config';
import { CHASSIS, MORTAR_WEAPON, STRIKER } from './chassis';
import { canHit, firstTerrain, rayCircle, reflect } from './collision';
import type { TerrainHit, WallHit } from './collision';
import { addDecal, poof, record, spawnExplosion } from './feedback';
import { KINDS, MINE } from './kinds';
import { cellOf, passable } from './nav';
import { firstShellContact } from './shell-contact';
import type { Faction, Mine, Shell, SimulationEvent, Tank, World } from './types';

// Owner / teammate / enemy contact matrix for current projectile and blast sources.
// - Player direct shell: hurts enemy + teammate after ownerGrace; hurts shooter after
//   ownerGrace (self-bank). Before ownerGrace it is inert to the shooter only.
// - Enemy direct shell (sentry/roamer/bruiser): hurts players and other enemies after
//   ownerGrace; hurts shooter after ownerGrace. Friendly fire is globally on.
// - Mine blast (player/prankster): hurts every living tank except none; blocked by
//   solid walls/cork line-of-sight. Mines do not use ownerGrace.
// - Mortar/pom blast (lobber): same as mine blast (all factions, LOS-blocked, no grace).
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

// Shared by mines and poms: blasts can hurt every living tank when friendly
// fire is on, and only the opposing faction when it is off.
export function blastCanHurt(
  tank: Tank,
  sourceFaction: Faction,
  cfg: { readonly friendlyFire: boolean } = CONFIG,
): boolean {
  return tank.alive && (cfg.friendlyFire || tank.faction !== sourceFaction);
}

// PR 3: every tank has 1 HP, so one qualifying contact disables it. There is no
// post-hit invulnerability, non-lethal damage branch or multi-hit state.
export function damage(world: World, tank: Tank, events?: SimulationEvent[]): boolean {
  if (!tank.alive) {
    return false;
  }

  tank.hp = 0;
  tank.alive = false;
  tank.hurt = 0.25;
  tank.charge = 0;
  tank.fireHeld = null;
  tank.firePrev = true;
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
  readonly source: 'mine' | 'pom';
  readonly chainRadius?: number;
}

function ownerFromId(world: World, ownerId: string | undefined): Tank | undefined {
  if (ownerId === undefined) return undefined;
  return [...world.players, ...world.enemies].find((tank) => tank.id === ownerId);
}

export function explodeBlast(world: World, blast: BlastSource, events?: SimulationEvent[]): void {
  spawnExplosion(world, blast.x, blast.y);
  addDecal(world, blast.x, blast.y, 'scorch', blast.source === 'mine' ? 1.35 : 1.2);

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

  for (const tank of [...world.players, ...world.enemies]) {
    if (!blastCanHurt(tank, blast.faction)) {
      continue;
    }
    if (Math.hypot(tank.x - blast.x, tank.y - blast.y) >= blast.radius + tank.r * 0.4) {
      continue;
    }
    // The ground blast is blocked by permanent walls and solid corks present at blast time.
    if (blastBlocks(blast.x, blast.y, tank.x, tank.y)) {
      continue;
    }
    damage(world, tank, events);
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
    // Mines instantly destroy cork in close proximity, but only chip edge hits.
    // Other blasts (mortar) keep the normal one-hit chip.
    if (blast.source === 'mine') {
      const inner = blast.corkRadius * 0.55;
      cork.hitsRemaining = dist <= inner ? 0 : Math.max(0, cork.hitsRemaining - 1);
    } else {
      cork.hitsRemaining = Math.max(0, cork.hitsRemaining - 1);
    }
    cork.destroyed = cork.hitsRemaining === 0;
    if (cork.destroyed) {
      addDecal(world, cork.x + cork.w / 2, cork.y + cork.h / 2, 'cork-crumbs', 1);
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
      mine.fuseLeft = Math.max(0, mine.fuseLeft - dt);
      if (mine.fuseLeft <= 0) {
        mine.fuseLeft = null;
        boom(world, mine, events);
        continue;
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
      if (!tank.alive || tank.faction === mine.faction) {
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
  if (!player.alive) {
    return false;
  }

  const mine = world.mines.find((candidate) => candidate.ownerId === player.id && !candidate.dead);
  if (mine !== undefined) {
    boom(world, mine, events);
    return true;
  }

  if (player.mineCooldown > 0) {
    return false;
  }

  makeMine(world, player, player.x, player.y, { fuseLeft: MINE.fuse }, events);
  return true;
}

export function launchArc(
  world: World,
  tank: Tank,
  hold: number,
  events?: SimulationEvent[],
): boolean {
  if (!tank.alive || tank.cooldown > 1e-8) return false;
  const range = Math.min(
    MORTAR_WEAPON.maxRange,
    MORTAR_WEAPON.minRange + Math.max(0, hold - MORTAR_WEAPON.tapMax) * MORTAR_WEAPON.rangeRate,
  );
  const rawTx = tank.x + Math.cos(tank.angle) * range;
  const rawTy = tank.y + Math.sin(tank.angle) * range;
  // pullback: avoid walls/live corks by stepping back along aim line
  const minX = 24;
  const maxX = CONFIG.width - 24;
  const minY = CONFIG.gridY + 24;
  const maxY = CONFIG.gridY + CONFIG.rows * CONFIG.tile - 24;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  let tx = clamp(rawTx, minX, maxX);
  let ty = clamp(rawTy, minY, maxY);
  const isPassableCell = (x: number, y: number): boolean => {
    if (!passable(world, cellOf(x, y))) return false;
    for (const wall of world.walls) {
      if (x >= wall.x && x < wall.x + wall.w && y >= wall.y && y < wall.y + wall.h) return false;
    }
    for (const cork of world.corks) {
      if (cork.destroyed || cork.hitsRemaining <= 0) continue;
      if (x >= cork.x && x < cork.x + cork.w && y >= cork.y && y < cork.y + cork.h) return false;
    }
    return true;
  };
  if (!isPassableCell(tx, ty)) {
    const dx = tx - tank.x;
    const dy = ty - tank.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-6) {
      tx = tank.x;
      ty = tank.y;
    } else {
      const steps = Math.ceil(dist);
      let found = false;
      for (let i = steps - 1; i >= 0; i -= 1) {
        const t = i / steps;
        const px = clamp(tank.x + dx * t, minX, maxX);
        const py = clamp(tank.y + dy * t, minY, maxY);
        if (isPassableCell(px, py)) {
          tx = px;
          ty = py;
          found = true;
          break;
        }
      }
      if (!found) {
        tx = clamp(tank.x, minX, maxX);
        ty = clamp(tank.y, minY, maxY);
      }
    }
  }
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
  tank.cooldown = MORTAR_WEAPON.lobCooldown;
  tank.fireHeld = null;
  events?.push({ type: 'arc', action: 'launched', faction: tank.faction });
  return true;
}

export function fireMortarTap(world: World, tank: Tank, events?: SimulationEvent[]): boolean {
  if (!tank.alive || tank.cooldown > 1e-8) return false;
  // Direct round: shell with normal rules. Uses mortar direct shell speed/cooldown.
  world.nextShell += 1;
  const speed = MORTAR_WEAPON.directShellSpeed;
  const shell: Shell = {
    id: world.nextShell,
    owner: tank.id,
    faction: tank.faction,
    x: tank.x,
    y: tank.y,
    vx: Math.cos(tank.angle) * speed,
    vy: Math.sin(tank.angle) * speed,
    bounces: 0,
    age: 0,
    dead: false,
  };
  tank.cooldown = MORTAR_WEAPON.tapCooldown;
  // Muzzle sweep like normal shoot
  const nose = tank.r + CONFIG.shellRadius + 3;
  const muzzleDx = Math.cos(tank.angle) * nose;
  const muzzleDy = Math.sin(tank.angle) * nose;
  const muzzleTerrain = firstTerrain(world, tank.x, tank.y, muzzleDx, muzzleDy);
  let muzzleTankHit: Tank | null = null;
  let muzzleTankT = muzzleTerrain === null ? 1 : muzzleTerrain.t;
  for (const target of [...world.players, ...world.enemies]) {
    if (!canHit(shell, target, CONFIG)) continue;
    const hit = rayCircle(tank.x, tank.y, muzzleDx, muzzleDy, target);
    if (hit !== null && hit < muzzleTankT) {
      muzzleTankT = hit;
      muzzleTankHit = target;
    }
  }
  for (const mine of world.mines) {
    if (mine.dead || mine.state === 'arming') continue;
    const hit = rayCircle(tank.x, tank.y, muzzleDx, muzzleDy, { x: mine.x, y: mine.y, r: MINE.r });
    if (hit !== null && hit < muzzleTankT) {
      muzzleTankT = hit;
      muzzleTankHit = null; /* handled below */
    }
  }
  if (muzzleTankHit !== null) {
    world.nextShell -= 1;
    damage(world, muzzleTankHit, events);
    poof(world, tank.x + muzzleDx * muzzleTankT, tank.y + muzzleDy * muzzleTankT, 'spark');
    record(world, `Shot · ${tank.id}`);
    world.shots += 1;
    events?.push({ type: 'shot', faction: tank.faction });
    return true;
  }
  // mine at muzzle?
  let muzzleMine: Mine | null = null;
  let muzzleMineT = muzzleTerrain === null ? 1 : muzzleTerrain.t;
  for (const mine of world.mines) {
    if (mine.dead || mine.state === 'arming') continue;
    const hit = rayCircle(tank.x, tank.y, muzzleDx, muzzleDy, { x: mine.x, y: mine.y, r: MINE.r });
    if (hit !== null && hit < muzzleMineT) {
      muzzleMineT = hit;
      muzzleMine = mine;
    }
  }
  if (muzzleMine !== null && (muzzleTerrain === null || muzzleMineT < muzzleTerrain.t - 1e-7)) {
    world.nextShell -= 1;
    shell.dead = true;
    shell.x = tank.x + muzzleDx * muzzleMineT;
    shell.y = tank.y + muzzleDy * muzzleMineT;
    boom(world, muzzleMine, events);
    poof(world, shell.x, shell.y, 'spark');
    record(world, `Shot · ${tank.id}`);
    world.shots += 1;
    events?.push({ type: 'shot', faction: tank.faction });
    return true;
  }
  if (muzzleTerrain !== null) {
    world.nextShell -= 1;
    shell.dead = true;
    shell.x = tank.x + muzzleDx * muzzleTerrain.t;
    shell.y = tank.y + muzzleDy * muzzleTerrain.t;
    shellTerrainContact(world, shell, muzzleTerrain, events);
    record(world, `Shot · ${tank.id}`);
    world.shots += 1;
    events?.push({ type: 'shot', faction: tank.faction });
    return true;
  }
  shell.x = tank.x + muzzleDx;
  shell.y = tank.y + muzzleDy;
  world.shells.push(shell);
  world.shots += 1;
  record(world, `Shot · ${tank.id}`);
  events?.push({ type: 'shot', faction: tank.faction });
  return true;
}

export function shoot(world: World, tank: Tank, events?: SimulationEvent[]): boolean {
  if (!tank.alive || tank.cooldown > 1e-8) {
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
  const playerChassis = tank.faction === 'player' ? CHASSIS[tank.chassis ?? STRIKER.id] : null;
  const speed =
    playerChassis !== null
      ? playerChassis.shellSpeed
      : kind === 'sentry'
        ? CONFIG.shellSpeed * CONFIG.enemyShellSpeedFactor
        : CONFIG.shellSpeed * shellFactor;
  world.nextShell += 1;
  const shell: Shell = {
    id: world.nextShell,
    owner: tank.id,
    faction: tank.faction,
    x: tank.x,
    y: tank.y,
    vx: Math.cos(tank.angle) * speed,
    vy: Math.sin(tank.angle) * speed,
    bounces: 0,
    age: 0,
    dead: false,
  };

  world.shells.push(shell);
  if (tank.faction === 'player') {
    tank.ammo = Math.max(0, tank.ammo - 1);
    tank.cooldown = playerChassis?.firingCooldown ?? CONFIG.firingCooldown;
  } else {
    tank.cooldown = KINDS[kind ?? 'sentry'].cd;
  }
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

  const friendlyFireRules = CONFIG;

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
      if (!canHit(shell, tank, friendlyFireRules)) {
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
  if (hit.ambiguous || shell.bounces >= 1) {
    events?.push({ type: 'terrain', kind: 'wall' });
    shell.dead = true;
    poof(world, shell.x, shell.y, 'spark');
    return false;
  }

  const velocity = reflect(shell.vx, shell.vy, hit.nx, hit.ny);
  shell.vx = velocity.x;
  shell.vy = velocity.y;
  shell.bounces += 1;
  world.bounces += 1;
  events?.push({ type: 'terrain', kind: 'bounce' });
  shell.x += hit.nx * CONFIG.separationEpsilon;
  shell.y += hit.ny * CONFIG.separationEpsilon;
  poof(world, shell.x, shell.y, 'ricochet', Math.atan2(hit.ny, hit.nx));
  record(world, `Bounce · ${shell.owner}`);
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

  shell.dead = true;
  events?.push({ type: 'terrain', kind: 'cork' });
  if (!hit.ambiguous) {
    hit.cork.hitsRemaining = Math.max(0, hit.cork.hitsRemaining - 1);
    hit.cork.destroyed = hit.cork.hitsRemaining === 0;
    if (hit.cork.destroyed) {
      addDecal(world, hit.cork.x + hit.cork.w / 2, hit.cork.y + hit.cork.h / 2, 'cork-crumbs', 1);
    }
  }
  return false;
}

export function advanceShell(
  world: World,
  shell: Shell,
  distance: number,
  events?: SimulationEvent[],
): void {
  let remaining = distance;
  let contacts = 0;
  const friendlyFireRules = CONFIG;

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
    let tankHitT = Infinity;

    for (const tank of [...world.players, ...world.enemies]) {
      if (!canHit(shell, tank, friendlyFireRules)) {
        continue;
      }

      const hit = rayCircle(shell.x, shell.y, dx, dy, tank);
      if (hit !== null && hit < tankHitT) {
        tankHitT = hit;
        hitTank = tank;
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
      shell.x += dx * tankHitT;
      shell.y += dy * tankHitT;
      damage(world, hitTank, events);
      shell.dead = true;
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
