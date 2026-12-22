import { CONFIG } from '../config';
import { BULWARK_BUMPER, CHASSIS, CHASSIS_ORDER } from './chassis';
import { canHit, reflect } from './collision';
import type { Shell, Tank } from './types';

export const INITIAL_HULL_ANGLE = -Math.PI / 2;

// A fixed step moves a full-speed tank by chassis speed * fixedStep. The
// fastest chassis sets the threshold. Anything below a tenth of that is
// contact jitter (separation pushes are far smaller) or a fully blocked move,
// not a deliberate change of direction.
const FASTEST_CHASSIS_SPEED = Math.max(...CHASSIS_ORDER.map((id) => CHASSIS[id].speed));
export const MIN_BODY_TURN_DISTANCE = FASTEST_CHASSIS_SPEED * CONFIG.fixedStep * 0.1;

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
// An inward plate component does not guarantee that reflecting across the flat
// plate clears the tank circle for grazing contacts; resolveBumperDeflection
// picks the normal and placement that keep the shell outside that circle.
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

export interface BumperDeflection {
  readonly vx: number;
  readonly vy: number;
  readonly x: number;
  readonly y: number;
  readonly normal: { readonly x: number; readonly y: number };
}

// A deflected shell must leave the tank's shell-expanded contact circle in
// the same step, including when the tank moved or was pushed onto the shell.
// Use the flat plate normal when it sends the shell clear of the circle; for
// grazing arc contacts where that reflection points back into the circle,
// reflect across the contact radial normal instead. Place the shell just
// outside the contact circle along the contact radial direction.
export function resolveBumperDeflection(
  shell: Pick<Shell, 'vx' | 'vy'>,
  tank: Tank,
  hitX: number,
  hitY: number,
): BumperDeflection {
  const plate = bumperNormal(tank);
  const dx = hitX - tank.x;
  const dy = hitY - tank.y;
  const distance = Math.hypot(dx, dy);
  const radial = distance < 1e-8 ? plate : { x: dx / distance, y: dy / distance };
  const flat = reflect(shell.vx, shell.vy, plate.x, plate.y);
  const flatIsOutward = flat.x * radial.x + flat.y * radial.y >= 0;
  const normal = flatIsOutward ? plate : radial;
  const velocity = flatIsOutward ? flat : reflect(shell.vx, shell.vy, radial.x, radial.y);
  const clearance = tank.r + CONFIG.shellRadius + CONFIG.separationEpsilon;
  return {
    vx: velocity.x,
    vy: velocity.y,
    x: tank.x + radial.x * clearance,
    y: tank.y + radial.y * clearance,
    normal,
  };
}
