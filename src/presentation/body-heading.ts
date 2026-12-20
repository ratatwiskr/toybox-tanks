import { INITIAL_HULL_ANGLE, MIN_BODY_TURN_DISTANCE, updateHullHeading } from '../sim/bulwark';
import type { Command, SimulationEvent, Tank, World } from '../sim/types';
import { stepWorld } from '../sim/world';

// Hull heading is simulation state (`Tank.hullAngle`) so the drawn hull and the
// Bulwark bumper use the same facing as collision. Every new World starts
// facing up; stationary enemies keep that initial heading.
export const INITIAL_BODY_HEADING = INITIAL_HULL_ANGLE;

export { MIN_BODY_TURN_DISTANCE };

export function bodyHeading(tank: Tank): number {
  return tank.hullAngle;
}

export function updateBodyHeading(tank: Tank, dx: number, dy: number): void {
  updateHullHeading(tank, dx, dy);
}

// Single path for real-time play and manual test stepping: advance the
// simulation directly (stepWorld updates each moved player's hull heading) and
// return that step's structured events.
export function advanceWorld(
  world: World,
  dt: number,
  commands: readonly Command[] = [],
): SimulationEvent[] {
  return stepWorld(world, dt, commands);
}
