import { CONFIG } from '../config';
import type { Bumper, Cork, FriendlyFireMode, Shell, Tank, Wall, World } from './types';

// Geometry-only slice used by sight, aim, and map authoring checks.
export type Terrain = Pick<World, 'walls' | 'corks' | 'bumpers'>;

export interface RayHit {
  readonly t: number;
  readonly nx: number;
  readonly ny: number;
  ambiguous: boolean;
}

export interface WallHit extends RayHit {
  readonly wall: Wall;
}

export type TerrainHit =
  | (WallHit & { readonly kind: 'wall' })
  | (WallHit & { readonly kind: 'cork'; readonly cork: Cork })
  | (WallHit & { readonly kind: 'bumper'; readonly bumper: Bumper });

// Ray against a shell-radius-expanded AABB. Corner ties and origins already
// inside the expanded box are deliberately reported as ambiguous so the caller
// can remove the shell instead of choosing an unstable axis or tunnelling.
export function rayBox(
  x: number,
  y: number,
  dx: number,
  dy: number,
  box: Wall,
  radius = 0,
): RayHit | null {
  const loX = box.x - radius;
  const hiX = box.x + box.w + radius;
  const loY = box.y - radius;
  const hiY = box.y + box.h + radius;

  // A ray that starts inside the expanded box has no entry face to resolve.
  // Report an ambiguous contact at the origin so callers remove the shell
  // conservatively instead of letting it tunnel through the obstacle.
  if (x > loX && x < hiX && y > loY && y < hiY) {
    return { t: 0, nx: 0, ny: 0, ambiguous: true };
  }

  let near = -Infinity;
  let far = Infinity;
  let nx = 0;
  let ny = 0;
  let ambiguous = false;

  const testAxis = (p: number, d: number, lo: number, hi: number, axis: 0 | 1): boolean => {
    if (Math.abs(d) < 1e-10) {
      return p >= lo && p <= hi;
    }

    let a = (lo - p) / d;
    let b = (hi - p) / d;
    const normal = d > 0 ? -1 : 1;

    if (a > b) {
      [a, b] = [b, a];
    }

    if (a > near + 1e-7) {
      near = a;
      nx = axis === 0 ? normal : 0;
      ny = axis === 1 ? normal : 0;
      ambiguous = false;
    } else if (Math.abs(a - near) < 1e-7) {
      ambiguous = true;
    }

    far = Math.min(far, b);
    return near <= far + 1e-8;
  };

  if (!testAxis(x, dx, loX, hiX, 0) || !testAxis(y, dy, loY, hiY, 1)) {
    return null;
  }

  if (far < 0 || near > 1 || near < -1e-7) {
    return null;
  }

  return { t: Math.max(0, near), nx, ny, ambiguous };
}

export function firstWall(
  world: Terrain,
  x: number,
  y: number,
  dx: number,
  dy: number,
  radius: number = CONFIG.shellRadius,
): WallHit | null {
  let best: WallHit | null = null;

  for (const wall of world.walls) {
    const hit = rayBox(x, y, dx, dy, wall, radius);
    if (hit === null) {
      continue;
    }

    if (best === null || hit.t < best.t - 1e-7) {
      best = { ...hit, wall };
    } else if (Math.abs(hit.t - best.t) < 1e-7) {
      if (hit.ambiguous || hit.nx !== best.nx || hit.ny !== best.ny) {
        best.ambiguous = true;
      }
    }
  }

  return best;
}

export function isSolidCork(cork: Cork): boolean {
  return !cork.destroyed && cork.hitsRemaining > 0;
}

// Shared by combat, sight, and the aim guide. Do not cache terrain across
// queries: an earlier shell or muzzle sweep may clear cork in the same step.
export function firstTerrain(
  world: Terrain,
  x: number,
  y: number,
  dx: number,
  dy: number,
  radius: number = CONFIG.shellRadius,
): TerrainHit | null {
  const wall = firstWall(world, x, y, dx, dy, radius);
  let best: TerrainHit | null = wall === null ? null : { ...wall, kind: 'wall' };

  for (const cork of world.corks) {
    if (!isSolidCork(cork)) {
      continue;
    }
    const hit = rayBox(x, y, dx, dy, cork, radius);
    if (hit === null) {
      continue;
    }

    if (best === null || hit.t < best.t - 1e-7) {
      best = { ...hit, kind: 'cork', wall: cork, cork };
    } else if (Math.abs(hit.t - best.t) < 1e-7) {
      if (best.kind === 'wall') {
        // Mixed-material ties have no unique damage recipient. Resolve them
        // conservatively without reflecting, damaging cork, or cork feedback.
        best = { ...hit, kind: 'cork', wall: cork, cork, ambiguous: true };
      } else if (hit.ambiguous || hit.nx !== best.nx || hit.ny !== best.ny) {
        best.ambiguous = true;
      }
      // Coplanar cork/cork ties retain the first cell in stable world order,
      // matching the existing same-normal wall tie policy.
    }
  }

  for (const bumper of world.bumpers) {
    const hit = rayBox(x, y, dx, dy, bumper, radius);
    if (hit === null) {
      continue;
    }

    if (best === null || hit.t < best.t - 1e-7) {
      best = { ...hit, kind: 'bumper', wall: bumper, bumper };
    } else if (Math.abs(hit.t - best.t) < 1e-7) {
      const sameBumperFace =
        best.kind === 'bumper' &&
        !hit.ambiguous &&
        !best.ambiguous &&
        hit.nx === best.nx &&
        hit.ny === best.ny;
      if (!sameBumperFace) {
        best.ambiguous = true;
      }
    }
  }

  return best;
}

export function rayCircle(
  x: number,
  y: number,
  dx: number,
  dy: number,
  target: { readonly x: number; readonly y: number; readonly r: number },
): number | null {
  const ox = x - target.x;
  const oy = y - target.y;
  const radius = target.r + CONFIG.shellRadius;
  const c = ox * ox + oy * oy - radius * radius;
  if (c <= 0) {
    return 0;
  }

  const a = dx * dx + dy * dy;
  if (a < 1e-12) {
    return null;
  }

  const b = ox * dx + oy * dy;
  const discriminant = b * b - a * c;
  if (discriminant < 0) {
    return null;
  }

  const hit = (-b - Math.sqrt(discriminant)) / a;
  return hit >= 0 && hit <= 1 ? hit : null;
}

export interface FriendlyFireRules {
  readonly friendlyFire: boolean;
  readonly ownerGrace: number;
  readonly friendlyFireMode?: FriendlyFireMode;
}

export type ShellTankEffect = 'none' | 'damage' | 'self-damage' | 'freeze';

// Contact outcome for one shell/tank pair under the active friendly-fire mode.
// Opposing-faction contact always damages the target. 'self' and 'freeze' keep
// the ally safe and apply the consequence to the shooter instead; the owner
// grace still protects the shooter from its fresh shell in every mode.
export function shellContactEffect(
  shell: Pick<Shell, 'owner' | 'faction' | 'age'>,
  tank: Pick<Tank, 'id' | 'faction' | 'alive'>,
  mode: FriendlyFireMode,
  ownerGrace: number = CONFIG.ownerGrace,
): ShellTankEffect {
  if (!tank.alive) {
    return 'none';
  }
  if (tank.faction !== shell.faction) {
    return 'damage';
  }
  const isOwner = tank.id === shell.owner;
  if (mode === 'on') {
    if (isOwner) {
      return shell.age >= ownerGrace ? 'damage' : 'none';
    }
    return 'damage';
  }
  if (mode === 'off') {
    return 'none';
  }
  if (isOwner && shell.age < ownerGrace) {
    return 'none';
  }
  return mode === 'self' ? 'self-damage' : 'freeze';
}

export function shellRulesForWorld(world: Pick<World, 'rules'>): FriendlyFireRules {
  return {
    friendlyFire: world.rules.friendlyFire === 'on',
    ownerGrace: CONFIG.ownerGrace,
    friendlyFireMode: world.rules.friendlyFire,
  };
}

// Damage eligibility is shared by shell sweeps and shell/shell priority checks.
// The shooter's own shell is inert until its owner grace has elapsed; every
// other living tank is a valid target when friendly fire is enabled.
export function canHit(shell: Shell, tank: Tank, cfg: FriendlyFireRules = CONFIG): boolean {
  const mode = cfg.friendlyFireMode ?? (cfg.friendlyFire ? 'on' : 'off');
  return shellContactEffect(shell, tank, mode, cfg.ownerGrace) === 'damage';
}

export function reflect(
  vx: number,
  vy: number,
  nx: number,
  ny: number,
): { readonly x: number; readonly y: number } {
  const dot = vx * nx + vy * ny;
  return { x: vx - 2 * dot * nx, y: vy - 2 * dot * ny };
}

type Obstacle = Wall | Bumper | Cork;

function pushOutOfObstacles(tank: Tank, obstacles: readonly Obstacle[]): void {
  for (let iteration = 0; iteration < 3; iteration += 1) {
    let adjusted = false;
    for (const wall of obstacles) {
      const qx = Math.max(wall.x, Math.min(tank.x, wall.x + wall.w));
      const qy = Math.max(wall.y, Math.min(tank.y, wall.y + wall.h));
      const ox = tank.x - qx;
      const oy = tank.y - qy;
      const distance = Math.hypot(ox, oy);
      if (distance >= tank.r - 1e-8) continue;
      if (distance > 1e-8) {
        const push = tank.r - distance;
        tank.x += (ox / distance) * push;
        tank.y += (oy / distance) * push;
      } else {
        const left = tank.x - wall.x;
        const right = wall.x + wall.w - tank.x;
        const top = tank.y - wall.y;
        const bottom = wall.y + wall.h - tank.y;
        const nearest = Math.min(left, right, top, bottom);
        if (nearest === left) tank.x = wall.x - tank.r;
        else if (nearest === right) tank.x = wall.x + wall.w + tank.r;
        else if (nearest === top) tank.y = wall.y - tank.r;
        else tank.y = wall.y + wall.h + tank.r;
      }
      adjusted = true;
    }
    if (!adjusted) break;
  }
}

function separatePair(a: Tank, b: Tank): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const min = a.r + b.r;
  const distance = Math.hypot(dx, dy);
  if (distance >= min - 1e-8) return false;
  let nx: number;
  let ny: number;
  if (distance > 1e-8) {
    nx = dx / distance;
    ny = dy / distance;
  } else {
    nx = Math.cos(a.angle);
    ny = Math.sin(a.angle);
    if (Math.abs(nx) + Math.abs(ny) < 1e-6) {
      nx = 1;
      ny = 0;
    }
  }
  const push = (min - distance) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  return true;
}

// Vehicles are solid in every mode: alive tanks cannot overlap and push each
// other apart without collision damage.
export function separateTanks(world: World): void {
  const tanks = [...world.players, ...world.enemies].filter((tank) => tank.alive);
  if (tanks.length < 2) return;
  const obstacles = [...world.walls, ...world.bumpers, ...world.corks.filter(isSolidCork)];
  for (let iteration = 0; iteration < 4; iteration += 1) {
    let moved = false;
    for (let i = 0; i < tanks.length; i += 1) {
      const a = tanks[i];
      if (a === undefined) continue;
      for (let j = i + 1; j < tanks.length; j += 1) {
        const b = tanks[j];
        if (b === undefined || !separatePair(a, b)) continue;
        moved = true;
        pushOutOfObstacles(a, obstacles);
        pushOutOfObstacles(b, obstacles);
      }
    }
    if (!moved) break;
  }
}

// Tanks use a circular collision shape; axis-separated movement slides along
// walls, and alive tanks push each other apart without damage. Small fixed-time
// substeps keep overlap correction stable.
export function moveTank(world: World, tank: Tank, dx: number, dy: number): void {
  const pieces = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 5));
  const obstacles = [...world.walls, ...world.bumpers, ...world.corks.filter(isSolidCork)];
  const others = [...world.players, ...world.enemies].filter(
    (other) => other.alive && other.id !== tank.id,
  );

  for (let piece = 0; piece < pieces; piece += 1) {
    for (const axis of ['x', 'y'] as const) {
      const amount = (axis === 'x' ? dx : dy) / pieces;
      tank[axis] += amount;

      for (let iteration = 0; iteration < 3; iteration += 1) {
        let adjusted = false;

        for (const wall of obstacles) {
          const qx = Math.max(wall.x, Math.min(tank.x, wall.x + wall.w));
          const qy = Math.max(wall.y, Math.min(tank.y, wall.y + wall.h));
          const ox = tank.x - qx;
          const oy = tank.y - qy;
          const distance = Math.hypot(ox, oy);

          if (distance < tank.r - 1e-8) {
            if (distance > 1e-8) {
              const push = tank.r - distance;
              tank.x += (ox / distance) * push;
              tank.y += (oy / distance) * push;
            } else {
              tank[axis] -= amount;
            }
            adjusted = true;
          }
        }

        for (const other of others) {
          if (!other.alive) continue;
          const ox = tank.x - other.x;
          const oy = tank.y - other.y;
          const min = tank.r + other.r;
          const distance = Math.hypot(ox, oy);
          if (distance >= min - 1e-8) continue;
          if (distance > 1e-8) {
            const push = (min - distance) / 2;
            tank.x += (ox / distance) * push;
            tank.y += (oy / distance) * push;
            other.x -= (ox / distance) * push;
            other.y -= (oy / distance) * push;
            pushOutOfObstacles(other, obstacles);
          } else {
            tank[axis] -= amount;
          }
          adjusted = true;
        }

        if (!adjusted) {
          break;
        }
      }
    }
  }
}

export function hasLineOfSight(
  world: Terrain,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): boolean {
  return firstTerrain(world, ax, ay, bx - ax, by - ay, CONFIG.shellRadius) === null;
}

export function hasLOS(world: World, a: Tank, b: Tank): boolean {
  return hasLineOfSight(world, a.x, a.y, b.x, b.y);
}
