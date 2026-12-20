import { CONFIG } from '../config';
import { BULWARK_BUMPER, STRIKER } from './chassis';
import { canHit } from './collision';
import type { Shell, Tank } from './types';

export const INITIAL_HULL_ANGLE = -Math.PI / 2;

// A fixed step moves a full-speed tank by chassis speed * fixedStep (about
// 1.5 px). Striker is the fastest chassis, so its speed sets the threshold.
// Anything below a tenth of that is contact jitter (separation pushes are far
// smaller) or a fully blocked move, not a deliberate change of direction.
export const MIN_BODY_TURN_DISTANCE = STRIKER.speed * CONFIG.fixedStep * 0.1;

// Hull heading follows the distance actually travelled in one fixed step.
export function updateHullHeading(tank: Tank, dx: number, dy: number): void {
  if (Math.hypot(dx, dy) >= MIN_BODY_TURN_DISTANCE) {
    tank.hullAngle = Math.atan2(dy, dx);
  }
}

export function normalizeAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function bumperNormal(tank: Tank): { readonly x: number; readonly y: number } {
  return { x: Math.cos(tank.hullAngle), y: Math.sin(tank.hullAngle) };
}

export function inBumperArc(tank: Tank, hitX: number, hitY: number): boolean {
  const contact = Math.atan2(hitY - tank.y, hitX - tank.x);
  return Math.abs(normalizeAngle(contact - tank.hullAngle)) <= BULWARK_BUMPER.arc / 2 + 1e-9;
}

export function isBumperReady(tank: Tank): boolean {
  return tank.chassis === 'bulwark' && tank.alive && tank.bumperCooldown <= 1e-8;
}

// A qualifying direct shell is in front of the hull plate, moving into it,
// still unused (bounces === 0), and allowed to hit this tank by canHit.
// Requiring an inward normal component also guarantees the flat-plate
// reflection moves the shell away from the tank circle.
export function canDeflectShell(
  shell: Shell,
  tank: Tank,
  hitX: number,
  hitY: number,
  cfg: { readonly friendlyFire: boolean; readonly ownerGrace: number } = CONFIG,
): boolean {
  if (!isBumperReady(tank) || shell.bounces !== 0) {
    return false;
  }
  if (!canHit(shell, tank, cfg)) {
    return false;
  }
  if (!inBumperArc(tank, hitX, hitY)) {
    return false;
  }
  const normal = bumperNormal(tank);
  return shell.vx * normal.x + shell.vy * normal.y < 0;
}
