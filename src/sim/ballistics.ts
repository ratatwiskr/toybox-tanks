import { CONFIG } from '../config';
import { MORTAR_WEAPON } from './chassis';
import { firstTerrain, rayCircle } from './collision';
import { reflect } from './collision';
import { cellOf, passable } from './nav';
import type { BankSolution, Point, Tank, TraceSegment, TraceTarget, World } from './types';

export function hasLineOfSight(
  world: World,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): boolean {
  return firstTerrain(world, ax, ay, bx - ax, by - ay, CONFIG.shellRadius) === null;
}

export function trace(
  world: World,
  x: number,
  y: number,
  angle: number,
  length: number,
  target?: TraceTarget,
): { segments: TraceSegment[]; hit: boolean } {
  let cx = x;
  let cy = y;
  let vx = Math.cos(angle);
  let vy = Math.sin(angle);
  let remaining = length;
  let bounces = 0;
  const segments: TraceSegment[] = [];
  for (let i = 0; i < 4 && remaining > 1e-6; i += 1) {
    const dx = vx * remaining;
    const dy = vy * remaining;
    const terrain = firstTerrain(world, cx, cy, dx, dy);
    let targetT = Infinity;
    if (target !== undefined) {
      const hit = rayCircle(cx, cy, dx, dy, target);
      if (hit !== null) targetT = hit;
    }
    if (terrain !== null && terrain.t < targetT - 1e-7) {
      const nx = cx + dx * terrain.t;
      const ny = cy + dy * terrain.t;
      segments.push({ x1: cx, y1: cy, x2: nx, y2: ny });
      if (terrain.kind !== 'wall' || terrain.ambiguous || bounces >= 1) {
        return { segments, hit: false };
      }
      const r = reflect(vx, vy, terrain.nx, terrain.ny);
      vx = r.x;
      vy = r.y;
      cx = nx + terrain.nx * CONFIG.separationEpsilon;
      cy = ny + terrain.ny * CONFIG.separationEpsilon;
      remaining *= 1 - terrain.t;
      bounces += 1;
      continue;
    }
    if (target !== undefined && targetT <= 1) {
      const nx = cx + dx * targetT;
      const ny = cy + dy * targetT;
      segments.push({ x1: cx, y1: cy, x2: nx, y2: ny });
      return { segments, hit: true };
    }
    segments.push({ x1: cx, y1: cy, x2: cx + dx, y2: cy + dy });
    remaining = 0;
  }
  return { segments, hit: false };
}

export function ghosts(_world: World, target: Point & { vx?: number; vy?: number }): Point[] {
  const lead = 0.35;
  const tx = target.x + (target.vx ?? 0) * lead;
  const ty = target.y + (target.vy ?? 0) * lead;
  return [{ x: tx, y: ty }];
}

export function solveBankAt(
  world: World,
  shooter: Tank,
  target: TraceTarget & { vx?: number; vy?: number },
  angle: number,
): BankSolution | null {
  const tr = trace(world, shooter.x, shooter.y, angle, 1200, target);
  if (!tr.hit || tr.segments.length !== 2) return null;
  return {
    angle,
    segments: tr.segments,
    score: tr.segments.reduce((s, seg) => s + Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1), 0),
  };
}

const TAU = Math.PI * 2;

function normalizeAngle(a: number): number {
  return ((a % TAU) + TAU) % TAU;
}

// Scan a full circle for one-bounce paths that reach the target, group adjacent
// firing angles, and aim at the centre of the widest group (shortest path wins
// ties). This is the prototype's bank search, re-expressed over the sim's
// structural terrain queries.
export function solveBank(world: World, shooter: Tank, target: Tank): BankSolution | null {
  const leadTarget = { x: target.x, y: target.y, r: target.r, vx: target.vx, vy: target.vy };
  const candidates: BankSolution[] = [];
  for (const g of ghosts(world, leadTarget)) {
    const t = { ...leadTarget, x: g.x, y: g.y };
    for (let i = 0; i < 360; i += 1) {
      const angle = (i / 360) * TAU;
      const sol = solveBankAt(world, shooter, t, angle);
      if (sol !== null) candidates.push(sol);
    }
  }
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => normalizeAngle(a.angle) - normalizeAngle(b.angle));
  const gap = (TAU / 180) * 2.5;
  const groups: BankSolution[][] = [];
  let group: BankSolution[] = [];
  for (const sol of candidates) {
    const prev = group[group.length - 1];
    if (prev !== undefined && normalizeAngle(sol.angle) - normalizeAngle(prev.angle) > gap) {
      groups.push(group);
      group = [];
    }
    group.push(sol);
  }
  if (group.length > 0) groups.push(group);

  // Merge the first and last groups when the scan wraps past 2*pi.
  const firstGroup = groups[0];
  const lastGroup = groups[groups.length - 1];
  if (firstGroup !== undefined && lastGroup !== undefined && firstGroup !== lastGroup) {
    const firstAngle = firstGroup[0]?.angle;
    const lastAngle = lastGroup[lastGroup.length - 1]?.angle;
    if (firstAngle !== undefined && lastAngle !== undefined) {
      const wrapDiff = normalizeAngle(firstAngle) + TAU - normalizeAngle(lastAngle);
      if (wrapDiff <= gap) {
        groups[0] = [...lastGroup, ...firstGroup];
        groups.pop();
      }
    }
  }

  let bestGroup: BankSolution[] | null = null;
  let bestWidth = -Infinity;
  let bestScore = Infinity;
  for (const g of groups) {
    const angles = g.map((s) => normalizeAngle(s.angle)).sort((a, b) => a - b);
    const lo = angles[0];
    const hi = angles[angles.length - 1];
    if (lo === undefined || hi === undefined) continue;
    let width = hi - lo;
    if (g.length > 1 && width < 0) width += TAU;
    const score = Math.min(...g.map((s) => s.score));
    if (width > bestWidth + 1e-9 || (Math.abs(width - bestWidth) <= 1e-9 && score < bestScore)) {
      bestWidth = width;
      bestScore = score;
      bestGroup = g;
    }
  }
  if (bestGroup === null) return null;

  // Aim at the middle of the group's angular span.
  const sorted = [...bestGroup].sort((a, b) => normalizeAngle(a.angle) - normalizeAngle(b.angle));
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? null;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

// Pure range curve for the Mortar hold gesture. A tap starts at minRange and a
// held button extends linearly to maxRange; launch and the floor preview share
// this one implementation.
export function arcRange(hold: number): number {
  const elapsed = Math.max(0, hold - MORTAR_WEAPON.tapMax);
  return Math.min(
    MORTAR_WEAPON.maxRange,
    MORTAR_WEAPON.minRange + elapsed * MORTAR_WEAPON.rangeRate,
  );
}

// Pure landing point: clamp to the arena, then walk back along the aim line to
// the last passable cell. Uses the same cell test as movement and enemy lobs,
// so a destroyed cork changes the preview immediately. No mutation or events.
export function arcLandingPoint(world: World, tank: Tank, hold: number): Point {
  const range = arcRange(hold);
  const rawTx = tank.x + Math.cos(tank.angle) * range;
  const rawTy = tank.y + Math.sin(tank.angle) * range;
  const minX = 24;
  const maxX = CONFIG.width - 24;
  const minY = CONFIG.gridY + 24;
  const maxY = CONFIG.gridY + CONFIG.rows * CONFIG.tile - 24;
  const isPassableCell = (x: number, y: number): boolean => passable(world, cellOf(x, y));

  const tx = clamp(rawTx, minX, maxX);
  const ty = clamp(rawTy, minY, maxY);
  if (isPassableCell(tx, ty)) {
    return { x: tx, y: ty };
  }

  const dx = tx - tank.x;
  const dy = ty - tank.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) {
    return { x: tank.x, y: tank.y };
  }
  const steps = Math.ceil(dist);
  for (let i = steps - 1; i >= 0; i -= 1) {
    const t = i / steps;
    const px = clamp(tank.x + dx * t, minX, maxX);
    const py = clamp(tank.y + dy * t, minY, maxY);
    if (isPassableCell(px, py)) {
      return { x: px, y: py };
    }
  }
  return {
    x: clamp(tank.x, minX, maxX),
    y: clamp(tank.y, minY, maxY),
  };
}
