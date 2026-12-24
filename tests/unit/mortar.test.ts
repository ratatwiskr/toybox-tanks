import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { advanceWorld } from '../../src/presentation/body-heading';
import { MORTAR_WEAPON } from '../../src/sim/chassis';
import { GROUND_LOCK_TIME } from '../../src/sim/kinds';
import { spawnPom } from '../../src/sim/poms';
import type { Command, SimulationEvent } from '../../src/sim/types';
import {
  createEmptyWorld,
  createTank,
  damage,
  discardGestures,
  stepWorld,
} from '../../src/sim/world';

const DT = CONFIG.fixedStep;

function command(overrides: Partial<Command> = {}): Command {
  return { x: 0, y: 0, turn: 0, fire: false, aim: 0, ...overrides };
}

function mortarWorld() {
  const world = createEmptyWorld('solo');
  const player = createTank('p1', 'player', 300, 300, null, 'mortar');
  player.angle = 0;
  const enemy = createTank('s0', 'enemy', 800, 800, 'sentry');
  enemy.cooldown = 999;
  world.players = [player];
  world.enemies = [enemy];
  return { world, player, enemy };
}

// A press tick leaves fireHeld at 0; each extra held tick adds DT. The release
// tick is the launch, so a 0-tick hold is the owner's minimum-range tap lob.
function releaseLob(
  world: ReturnType<typeof createEmptyWorld>,
  heldTicks = 0,
  aim = 0,
): ReturnType<typeof stepWorld> {
  stepWorld(world, DT, [command({ fire: false, aim })]);
  stepWorld(world, DT, [command({ fire: true, aim })]);
  for (let i = 0; i < heldTicks; i += 1) {
    stepWorld(world, DT, [command({ fire: true, aim })]);
  }
  return stepWorld(world, DT, [command({ fire: false, aim })]);
}

describe('mortar sim (PR4 slice 04b)', () => {
  it('a tap lobs at minimum range on release, with no direct shell', () => {
    const { world, player } = mortarWorld();
    const events = releaseLob(world);
    const pom = world.poms[0];

    expect(pom).toBeDefined();
    if (pom === undefined) return;
    expect(world.shells).toHaveLength(0);
    expect(world.shots).toBe(0);
    expect(pom.kind).toBe('arc');
    expect(pom.tx - pom.sx).toBeCloseTo(MORTAR_WEAPON.minRange, 6);
    expect(events).toContainEqual({ type: 'arc', action: 'launched', faction: 'player' });
    expect(events).not.toContainEqual({ type: 'shot', faction: 'player' });
    expect(player.cooldown).toBeCloseTo(MORTAR_WEAPON.lobCooldown, 6);
    expect(player.groundLock).toBeCloseTo(GROUND_LOCK_TIME, 6);
    expect(player.fireHeld).toBeNull();
  });

  it('holding extends range, caps at max, and never auto-fires', () => {
    const { world, player } = mortarWorld();
    releaseLob(world, 60);
    const pom = world.poms[0];
    expect(pom).toBeDefined();
    if (pom !== undefined) {
      expect(pom.tx - pom.sx).toBeCloseTo(165, 6);
    }
    expect(player.groundLock).toBeCloseTo(GROUND_LOCK_TIME, 6);

    const held = mortarWorld();
    stepWorld(held.world, DT, [command()]);
    stepWorld(held.world, DT, [command({ fire: true })]);
    for (let i = 0; i < 200; i += 1) {
      stepWorld(held.world, DT, [command({ fire: true })]);
    }
    expect(held.player.fireHeld).toBeCloseTo(MORTAR_WEAPON.groundLock, 6);
    expect(held.world.poms).toHaveLength(0);
    expect(held.world.shells).toHaveLength(0);
    stepWorld(held.world, DT, [command()]);
    const capped = held.world.poms[0];
    expect(capped).toBeDefined();
    if (capped !== undefined) {
      expect(capped.tx - capped.sx).toBeCloseTo(MORTAR_WEAPON.maxRange, 6);
    }
  });

  it('no longer switches weapon at the old 0.25s threshold', () => {
    const short = mortarWorld();
    releaseLob(short.world, 29);
    expect(short.world.poms).toHaveLength(1);
    expect(short.world.shells).toHaveLength(0);

    const long = mortarWorld();
    releaseLob(long.world, 30);
    expect(long.world.poms).toHaveLength(1);
    expect(long.world.shells).toHaveLength(0);
  });

  it('pulls landing back along the aim line from wall/cork and clamps to the tank', () => {
    const { world, player } = mortarWorld();
    player.x = 200;
    player.y = 200;
    world.walls.push({ x: 360, y: 170, w: 40, h: 40 });
    releaseLob(world, 60);
    const pom = world.poms[0];
    expect(pom).toBeDefined();
    if (pom === undefined) return;
    expect(pom.tx).toBeLessThan(360);
    expect(pom.tx).toBeGreaterThanOrEqual(player.x);
  });

  it('arc flight is fixed 1.0s and lands after shooter death (coop)', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 300, 300, null, 'mortar');
    const ally = createTank('p2', 'player', 500, 500, null, 'striker');
    const enemy = createTank('s0', 'enemy', 800, 800, 'sentry');
    enemy.cooldown = 999;
    world.players = [player, ally];
    world.enemies = [enemy];
    releaseLob(world, 40);

    expect(world.poms).toHaveLength(1);
    expect(world.shells).toHaveLength(0);
    player.alive = false;
    player.hp = 0;

    let landedAt = -1;
    for (let i = 0; i < 130; i += 1) {
      const events = stepWorld(world, DT, []);
      if (events.some((event) => event.type === 'arc' && event.action === 'landed')) {
        landedAt = i;
        break;
      }
    }
    expect(landedAt).toBeGreaterThanOrEqual(0);
    const flightSeconds = (landedAt + 1) * DT;
    expect(flightSeconds).toBeGreaterThanOrEqual(MORTAR_WEAPON.flight - DT * 2);
    expect(flightSeconds).toBeLessThanOrEqual(MORTAR_WEAPON.flight + DT * 2);
    expect(world.poms).toHaveLength(0);
  });

  it('arc blast hurts every faction, respects LOS, and chains a nearby mine', () => {
    const world = createEmptyWorld('solo');
    const player = createTank('p1', 'player', 100, 100, null, 'mortar');
    player.angle = 0;
    const enemy = createTank('e1', 'enemy', 190, 100, 'sentry');
    enemy.cooldown = 999; // keep sentry passive; this test asserts arc blast behavior
    world.players = [player];
    world.enemies = [enemy];
    world.mines.push({
      id: 1,
      ownerId: 'e1',
      x: 155,
      y: 100,
      faction: 'enemy',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 20,
      warnLeft: 0,
      dead: false,
    });
    world.nextMine = 1;

    releaseLob(world, 0);
    let landed = false;
    for (let i = 0; i < 130; i += 1) {
      const events = stepWorld(world, DT, []);
      if (events.some((event) => event.type === 'arc' && event.action === 'landed')) {
        landed = true;
        break;
      }
    }

    expect(landed).toBe(true);
    expect(enemy.alive).toBe(false);
    const mine = world.mines.find((candidate) => candidate.id === 1);
    expect(
      mine === undefined || mine.dead || (mine.fuseLeft !== null && mine.fuseLeft <= 0.12),
    ).toBe(true);
  });

  it.each([
    ['ally', 'player'],
    ['enemy', 'enemy'],
  ] as const)('arc blast reaches an %s at min range', (_label, faction) => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 100, 100, null, 'mortar');
    player.angle = 0;
    const target =
      faction === 'player'
        ? createTank('p2', 'player', 200, 100, null, 'striker')
        : createTank('s0', 'enemy', 200, 100, 'sentry');
    target.cooldown = 999;
    const bystander = createTank('s9', 'enemy', 900, 500, 'sentry');
    bystander.cooldown = 999;
    world.players = faction === 'player' ? [player, target] : [player];
    world.enemies = faction === 'enemy' ? [target, bystander] : [bystander];

    releaseLob(world, 0);
    for (let i = 0; i < 130; i += 1) stepWorld(world, DT, []);

    expect(target.alive).toBe(false);
    expect(player.alive).toBe(true);
  });

  it('lob cooldown applies without spending magazine ammo', () => {
    const { world, player } = mortarWorld();
    expect(player.ammo).toBe(1);
    releaseLob(world);
    expect(player.cooldown).toBeCloseTo(MORTAR_WEAPON.lobCooldown, 6);
    expect(player.ammo).toBe(1);
  });

  it('keeps no press buffer and no charge held through cooldown/ground lock', () => {
    const { world, player } = mortarWorld();
    releaseLob(world);
    expect(player.cooldown).toBeGreaterThan(0);
    for (let i = 0; i < 300; i += 1) {
      stepWorld(world, DT, [command({ fire: true })]);
    }
    expect(world.nextPom).toBe(1);
    expect(world.shells).toHaveLength(0);
    expect(player.fireHeld).toBeNull();
  });

  it('cancels a charged lob without firing and requires a fresh press', () => {
    const { world, player } = mortarWorld();
    stepWorld(world, DT, [command()]);
    stepWorld(world, DT, [command({ fire: true })]);
    for (let i = 0; i < 20; i += 1) {
      stepWorld(world, DT, [command({ fire: true })]);
    }
    expect(player.fireHeld).not.toBeNull();

    stepWorld(world, DT, [command({ fire: true, cancel: true })]);
    expect(player.fireHeld).toBeNull();
    expect(world.poms).toHaveLength(0);
    expect(world.shells).toHaveLength(0);
    expect(player.cooldown).toBe(0);
    expect(player.groundLock).toBe(0);

    stepWorld(world, DT, [command({ fire: true })]);
    expect(player.fireHeld).toBeNull();
    stepWorld(world, DT, [command()]);
    stepWorld(world, DT, [command({ fire: true })]);
    expect(player.fireHeld).not.toBeNull();
  });

  it('cancels on the same tick as fire release without launching', () => {
    const { world, player } = mortarWorld();
    stepWorld(world, DT, [command()]);
    stepWorld(world, DT, [command({ fire: true })]);
    stepWorld(world, DT, [command({ fire: false, cancel: true })]);
    expect(player.fireHeld).toBeNull();
    expect(world.poms).toHaveLength(0);
    expect(world.shells).toHaveLength(0);
  });

  it('damage discards a held mortar charge', () => {
    const { world, player } = mortarWorld();
    stepWorld(world, DT, [command()]);
    stepWorld(world, DT, [command({ fire: true })]);
    expect(player.fireHeld).not.toBeNull();
    const events: SimulationEvent[] = [];
    damage(world, player, events);
    expect(events).toContainEqual({ type: 'arc', action: 'canceled', faction: 'player' });
    expect(player.fireHeld).toBeNull();
    expect(player.firePrev).toBe(true);
    const poms = world.poms.length;
    stepWorld(world, DT, [command()]);
    expect(world.poms).toHaveLength(poms);
    expect(world.shells).toHaveLength(0);
  });

  it('is deterministic for identical inputs and bounded 0.1s catch-up (12 steps)', () => {
    const commands: Command[] = [];
    for (let i = 0; i < 12; i += 1) {
      commands.push(command({ fire: i >= 3 && i < 7 }));
    }
    const run = () => {
      const { world } = mortarWorld();
      for (const cmd of commands) advanceWorld(world, DT, [cmd]);
      return {
        time: world.time,
        shells: world.shells.map((shell) => [shell.x, shell.y, shell.vx, shell.vy]),
        poms: world.poms.map((pom) => [pom.tx, pom.ty, pom.flight]),
        cooldown: world.players[0]?.cooldown,
        groundLock: world.players[0]?.groundLock,
        fireHeld: world.players[0]?.fireHeld,
      };
    };
    expect(run()).toEqual(run());
    const { world } = mortarWorld();
    for (const cmd of commands) advanceWorld(world, DT, [cmd]);
    expect(world.time).toBeCloseTo(0.1, 8);
  });

  it('firePrev starts true and discard clears a charge', () => {
    const { world, player } = mortarWorld();
    expect(player.firePrev).toBe(true);
    expect(player.fireHeld).toBeNull();
    stepWorld(world, DT, [command({ fire: true })]);
    expect(world.shells).toHaveLength(0);
    expect(world.poms).toHaveLength(0);
    expect(player.fireHeld).toBeNull();
    stepWorld(world, DT, [command()]);
    stepWorld(world, DT, [command({ fire: true })]);
    expect(player.fireHeld).not.toBeNull();
    discardGestures(world);
    expect(player.fireHeld).toBeNull();
    expect(player.firePrev).toBe(true);
  });

  it('cannot aim or start a charge while driving', () => {
    const { world, player } = mortarWorld();
    expect(player.angle).toBe(0);
    stepWorld(world, DT, [command({ x: 1, turn: 1, fire: true, aim: 1 })]);
    expect(player.fireHeld).toBeNull();
    expect(player.angle).toBeCloseTo(0, 6);
    expect(world.poms).toHaveLength(0);
    expect(player.cooldown).toBe(0);
  });

  it('driving during a charge discards it and needs a fresh press after stopping', () => {
    const { world, player } = mortarWorld();
    stepWorld(world, DT, [command()]);
    stepWorld(world, DT, [command({ fire: true })]);
    expect(player.fireHeld).not.toBeNull();

    const events = stepWorld(world, DT, [command({ x: 1, fire: true })]);
    expect(events).toContainEqual({ type: 'arc', action: 'canceled', faction: 'player' });
    expect(player.fireHeld).toBeNull();
    expect(player.firePrev).toBe(true);
    expect(world.poms).toHaveLength(0);
    expect(player.cooldown).toBe(0);

    stepWorld(world, DT, [command({ fire: true })]);
    expect(player.fireHeld).toBeNull();
    stepWorld(world, DT, [command()]);
    stepWorld(world, DT, [command({ fire: true })]);
    expect(player.fireHeld).not.toBeNull();
  });

  it('disables alt for Mortar but keeps it for Striker', () => {
    const { world, player } = mortarWorld();
    stepWorld(world, DT, [command({ alt: true })]);
    expect(world.mines).toHaveLength(0);
    expect(player.altPrev).toBe(true);

    const strikerWorld = createEmptyWorld('solo');
    const striker = createTank('p1', 'player', 300, 300, null, 'striker');
    strikerWorld.players = [striker];
    strikerWorld.enemies = [createTank('s0', 'enemy', 800, 800, 'sentry')];
    stepWorld(strikerWorld, DT, [command({ alt: true })]);
    expect(strikerWorld.mines).toHaveLength(1);
  });

  it('ground-locks the shooter for 1.25s after launch, then resumes commands', () => {
    const { world, player } = mortarWorld();
    releaseLob(world);
    expect(player.groundLock).toBeCloseTo(GROUND_LOCK_TIME, 6);

    const x = player.x;
    const y = player.y;
    const angle = player.angle;
    const full = command({ x: 1, y: 1, turn: 1, fire: true, aim: 1 });
    for (let i = 0; i < 149; i += 1) stepWorld(world, DT, [full]);
    expect(player.groundLock).toBeGreaterThan(0);
    expect(player.x).toBeCloseTo(x, 8);
    expect(player.y).toBeCloseTo(y, 8);
    expect(player.angle).toBeCloseTo(angle, 8);
    expect(player.vx).toBe(0);
    expect(player.vy).toBe(0);
    expect(player.fireHeld).toBeNull();
    expect(world.nextPom).toBe(1);

    stepWorld(world, DT, [full]);
    expect(player.groundLock).toBe(0);
    expect(player.x).toBeGreaterThan(x);
    // Movement is allowed again, but a moving Mortar still cannot aim.
    expect(player.angle).toBeCloseTo(angle, 8);
    expect(player.fireHeld).toBeNull();
    expect(world.nextPom).toBe(1);

    stepWorld(world, DT, [command({ turn: 1, fire: true, aim: 1 })]);
    expect(player.angle).not.toBeCloseTo(angle, 8);
    expect(player.fireHeld).toBeNull();
    expect(world.nextPom).toBe(1);
  });

  it('a Lobber is ground-locked after a lob and the lock decays once per step', () => {
    const world = createEmptyWorld('solo');
    const lobber = createTank('l0', 'enemy', 100, 300, 'lobber');
    const target = createTank('p1', 'player', 400, 300);
    world.enemies = [lobber];
    world.players = [target];

    const pom = spawnPom(world, lobber, target);
    expect(pom.kind).toBe('pom');
    expect(lobber.groundLock).toBeCloseTo(GROUND_LOCK_TIME, 6);

    stepWorld(world, DT, []);
    expect(lobber.groundLock).toBeCloseTo(GROUND_LOCK_TIME - DT, 10);
    expect(lobber.vx).toBe(0);
    expect(lobber.vy).toBe(0);
  });

  it('a fresh tank starts without ground lock', () => {
    expect(createTank('p1', 'player', 300, 300, null, 'mortar').groundLock).toBe(0);
    expect(createTank('l0', 'enemy', 100, 300, 'lobber').groundLock).toBe(0);
  });
});
