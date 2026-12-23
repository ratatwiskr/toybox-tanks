import { CONFIG } from '../config';
import { explodeBlast } from './combat';
import { GROUND_LOCK_TIME, KINDS } from './kinds';
import { cellOf, passable } from './nav';
import type { Pom, SimulationEvent, Tank, World } from './types';

// The prototype leads the target's velocity by 60% of the flight time; walls
// do not stop the lob itself, only the landing blast.
const POM_LEAD = 0.6;
// Incoming whistle lead time before landing for co-op readability.
const WHISTLE_LEAD = 0.35;

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

export function spawnPom(world: World, enemy: Tank, target: Tank, events?: SimulationEvent[]): Pom {
  const spec = KINDS.lobber;
  const flight = spec.flight;
  let tx = target.x + target.vx * flight * POM_LEAD;
  let ty = target.y + target.vy * flight * POM_LEAD;

  // A landing inside terrain falls back to the target's current position.
  if (!passable(world, cellOf(tx, ty))) {
    tx = target.x;
    ty = target.y;
  }
  tx = clamp(tx, 24, CONFIG.width - 24);
  ty = clamp(ty, CONFIG.gridY + 24, CONFIG.gridY + CONFIG.rows * CONFIG.tile - 24);

  world.nextPom += 1;
  const pom: Pom = {
    id: world.nextPom,
    kind: 'pom',
    faction: enemy.faction,
    ownerId: enemy.id,
    sx: enemy.x,
    sy: enemy.y,
    x: enemy.x,
    y: enemy.y,
    tx,
    ty,
    flight,
    life: flight,
    blast: spec.blast,
    dead: false,
  };
  world.poms.push(pom);
  enemy.cooldown = spec.cd * (world.mode === 'coop' ? 0.85 : 1);
  enemy.groundLock = GROUND_LOCK_TIME;
  events?.push({ type: 'arc', action: 'launched', faction: enemy.faction });
  return pom;
}

function explode(world: World, pom: Pom, events?: SimulationEvent[]): void {
  const isArc = pom.kind === 'arc';
  events?.push({ type: 'arc', action: 'landed', faction: pom.faction });
  explodeBlast(
    world,
    {
      x: pom.tx,
      y: pom.ty,
      radius: pom.blast,
      // Arcs match mine cork behavior; enemy poms keep the plain chip radius.
      corkRadius: isArc ? pom.blast * 0.8 : pom.blast,
      faction: pom.faction,
      ownerId: pom.ownerId,
      source: isArc ? 'arc' : 'pom',
      chainRadius: isArc ? pom.blast : 0,
    },
    events,
  );
}

export function updatePoms(world: World, dt: number, events?: SimulationEvent[]): void {
  if (!Number.isFinite(dt) || dt <= 0) {
    return;
  }

  for (const pom of world.poms) {
    if (pom.dead) {
      continue;
    }

    const flightBefore = pom.flight;
    pom.flight = Math.max(0, pom.flight - dt);
    const progress = pom.life > 0 ? 1 - pom.flight / pom.life : 1;
    pom.x = pom.sx + (pom.tx - pom.sx) * progress;
    pom.y = pom.sy + (pom.ty - pom.sy) * progress;

    if (pom.flight > 0) {
      if (flightBefore > WHISTLE_LEAD && pom.flight <= WHISTLE_LEAD) {
        events?.push({ type: 'arc', action: 'whistle', faction: pom.faction });
      }
      continue;
    }

    pom.x = pom.tx;
    pom.y = pom.ty;
    pom.dead = true;
    explode(world, pom, events);
  }
}
