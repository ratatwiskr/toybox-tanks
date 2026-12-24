import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { formatHudStatus } from '../../src/presentation/hud-model';
import { altWeapon, boom, updateMines } from '../../src/sim/combat';
import { createEmptyWorld, createTank, stepWorld } from '../../src/sim/world';
import type { Mine, SimulationEvent } from '../../src/sim/types';

function armedMine(overrides: Partial<Mine> = {}): Mine {
  return {
    id: 1,
    ownerId: 'p1',
    x: 180,
    y: 200,
    faction: 'player',
    state: 'armed',
    age: 1,
    armLeft: 0,
    fuseLeft: 9,
    warnLeft: 0,
    dead: false,
    ...overrides,
  };
}

describe('PR4 mine rework', () => {
  it('places mine at the vehicle position', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 400, 300);
    player.angle = Math.PI / 3;
    world.players = [player];
    world.enemies = [createTank('s0', 'enemy', 800, 800, 'sentry')];

    expect(altWeapon(world, player)).toBe(true);
    const mine = world.mines[0];
    expect(mine?.x).toBe(400);
    expect(mine?.y).toBe(300);
  });

  it('tracks one active mine in stock and replenishes it after the cooldown', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 400, 400);
    player.angle = 0;
    world.players = [player];
    const enemy = createTank('s0', 'enemy', 800, 800, 'sentry');
    enemy.cooldown = 999;
    world.enemies = [enemy];

    expect(player.mines).toBe(1);
    expect(formatHudStatus(player).minePips).toEqual([true]);
    expect(altWeapon(world, player)).toBe(true); // lay
    expect(player.mines).toBe(0);
    expect(formatHudStatus(player).minePips).toEqual([false]);
    expect(world.mines).toHaveLength(1);
    const mine = world.mines[0];
    if (!mine) throw new Error('expected mine');
    expect(mine.dead).toBe(false);

    // move away so remote detonation doesn't kill the owner
    player.x = 500;
    player.y = 400;
    expect(altWeapon(world, player)).toBe(true); // remote detonate
    expect(mine.dead).toBe(true);
    expect(player.mineCooldown).toBeGreaterThan(0);
    expect(altWeapon(world, player)).toBe(false); // recharging

    for (let tick = 0; tick < Math.ceil(1.2 / CONFIG.fixedStep) + 2; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, []);
    }
    expect(player.mineCooldown).toBe(0);
    expect(player.mines).toBe(1);
    expect(formatHudStatus(player).minePips).toEqual([true]);
    expect(altWeapon(world, player)).toBe(true);
    expect(world.mines.filter((m) => !m.dead)).toHaveLength(1);
  });

  it('any armed mine can be triggered by owner shell (D4)', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 100, 200);
    player.angle = 0;
    world.players = [player];
    world.mines.push(armedMine({ ownerId: player.id, x: 140, y: 200, faction: 'player' }));
    world.shells.push({
      id: 1,
      owner: player.id,
      faction: 'player',
      x: 120,
      y: 200,
      vx: 200,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 1,
      dead: false,
    });
    stepWorld(world, 1 / 10); // 20px travel
    expect(world.mines.some((m) => m.id === 1)).toBe(false); // removed after detonation
    expect(world.effects.some((e) => e.type === 'explosion')).toBe(true);
  });
});

describe('mine timing and rules (D4-D7)', () => {
  it('unarmed mine is inert to shells but can be chain-scheduled by short fuse', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 100, 200);
    world.players = [player];
    world.enemies = [createTank('s0', 'enemy', 800, 800, 'sentry')]; // keep world playing
    world.mines.push({
      id: 1,
      ownerId: player.id,
      x: 140,
      y: 200,
      faction: 'player',
      state: 'arming',
      age: 0,
      armLeft: 0.4,
      fuseLeft: 20,
      warnLeft: 0,
      dead: false,
    });
    world.shells.push({
      id: 1,
      owner: player.id,
      faction: 'player',
      x: 120,
      y: 200,
      vx: 200,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 1,
      dead: false,
    });
    stepWorld(world, 1 / 10);
    const m = world.mines.find((mine) => mine.id === 1);
    expect(m?.state).toBe('arming');
    expect(m?.dead).toBe(false);

    // chain can schedule it while arming
    const events: SimulationEvent[] = [];
    world.mines.push({
      id: 2,
      ownerId: 'p2',
      x: 150,
      y: 200,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 20,
      warnLeft: 0,
      dead: false,
    });
    const chained = world.mines.find((mine) => mine.id === 2);
    if (chained === undefined) throw new Error('expected chained mine');
    boom(world, chained, events);
    expect(world.mines.find((mine) => mine.id === 1)?.fuseLeft).toBeCloseTo(0.12, 5);
  });

  it('enemy proximity detonates an armed mine immediately (old behavior)', () => {
    const world = createEmptyWorld('coop');
    world.players = [createTank('p1', 'player', 120, 200)];
    world.enemies = [createTank('s0', 'enemy', 400, 400, 'prankster')];
    world.mines.push({
      id: 1,
      ownerId: 's0',
      x: 100,
      y: 200,
      faction: 'enemy',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: null,
      warnLeft: 0,
      dead: false,
    });
    updateMines(world, 1 / 60);
    expect(world.mines.find((m) => m.id === 1)?.dead).toBe(true);
  });

  it('player mine fuse counts down from lay and self-destructs at expiry (20s fuse)', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 400, 400);
    world.players = [player];
    world.mines.push({
      id: 1,
      ownerId: player.id,
      x: 100,
      y: 200,
      faction: 'player',
      state: 'arming',
      age: 0,
      armLeft: 0.1,
      fuseLeft: 0.2,
      warnLeft: 0,
      dead: false,
    });
    const events: SimulationEvent[] = [];
    updateMines(world, 0.1, events); // arms
    expect(world.mines[0]?.state).toBe('armed');
    updateMines(world, 0.1, events); // fuse expires -> detonates
    expect(world.mines[0]?.dead).toBe(true);
    expect(events).toContainEqual({ type: 'mine', action: 'detonated', faction: 'player' });
  });

  it('chain respects LOS and uses deterministic short fuse (D7)', () => {
    const world = createEmptyWorld('coop');
    world.players = [createTank('p1', 'player', 900, 900)];
    world.walls = [{ x: 118, y: 180, w: 4, h: 40 }]; // blocks LOS from a to c but not a-b
    const a: Mine = {
      id: 1,
      ownerId: 'p1',
      x: 100,
      y: 200,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 9,
      warnLeft: 0,
      dead: false,
    };
    const b: Mine = {
      id: 2,
      ownerId: 'p1',
      x: 110,
      y: 200,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 9,
      warnLeft: 0,
      dead: false,
    };
    const c: Mine = {
      id: 3,
      ownerId: 'p1',
      x: 140,
      y: 200,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 9,
      warnLeft: 0,
      dead: false,
    };
    world.mines = [a, b, c];
    boom(world, a);
    expect(b.fuseLeft).toBeCloseTo(0.12, 5);
    expect(c.fuseLeft).toBe(9); // LOS blocked by wall
  });

  it('an allied enemy triggers an armed enemy mine', () => {
    const world = createEmptyWorld('coop');
    world.players = [createTank('p1', 'player', 500, 500)];
    const ally = createTank('s0', 'enemy', 150, 200, 'sentry');
    const farAlly = createTank('s1', 'enemy', 400, 400, 'sentry');
    world.enemies = [ally, farAlly];
    world.mines.push(
      armedMine({ ownerId: 's0', x: 140, y: 200, faction: 'enemy', fuseLeft: null }),
    );

    updateMines(world, 1 / 60);

    expect(world.mines.find((m) => m.id === 1)?.dead).toBe(true);
    expect(ally.alive).toBe(false);
    expect(farAlly.alive).toBe(true);
  });

  it('a player teammate triggers an armed player mine', () => {
    const world = createEmptyWorld('coop');
    const owner = createTank('p1', 'player', 500, 500);
    const teammate = createTank('p2', 'player', 150, 200);
    world.players = [owner, teammate];
    world.enemies = [createTank('s0', 'enemy', 800, 800, 'sentry')];
    world.mines.push(armedMine({ ownerId: 'p1', x: 140, y: 200, faction: 'player' }));

    updateMines(world, 1 / 60);

    expect(world.mines.find((m) => m.id === 1)?.dead).toBe(true);
    expect(teammate.alive).toBe(false);
    expect(owner.alive).toBe(true);
  });

  it('a player owner triggers its own armed mine by proximity', () => {
    const world = createEmptyWorld('coop');
    const owner = createTank('p1', 'player', 150, 200);
    world.players = [owner];
    world.enemies = [createTank('s0', 'enemy', 800, 800, 'sentry')];
    world.mines.push(armedMine({ ownerId: 'p1', x: 140, y: 200, faction: 'player' }));

    updateMines(world, 1 / 60);

    expect(world.mines.find((m) => m.id === 1)?.dead).toBe(true);
    expect(owner.alive).toBe(false);
  });

  it('arming mines stay inert to same-faction proximity until they arm', () => {
    const world = createEmptyWorld('coop');
    world.players = [createTank('p1', 'player', 500, 500)];
    const ally = createTank('s0', 'enemy', 150, 200, 'sentry');
    world.enemies = [ally];
    world.mines.push(
      armedMine({
        ownerId: 's0',
        x: 140,
        y: 200,
        faction: 'enemy',
        state: 'arming',
        armLeft: 0.1,
        fuseLeft: null,
      }),
    );

    updateMines(world, 0.05);
    expect(world.mines.find((m) => m.id === 1)?.dead).toBe(false);
    expect(world.mines.find((m) => m.id === 1)?.state).toBe('arming');
    expect(ally.alive).toBe(true);

    updateMines(world, 0.06);
    expect(world.mines.find((m) => m.id === 1)?.state).toBe('detonated');
    expect(world.mines.find((m) => m.id === 1)?.dead).toBe(true);
    expect(ally.alive).toBe(false);
  });

  it('dead wrecks do not trigger an armed mine', () => {
    const world = createEmptyWorld('coop');
    const wreck = createTank('p1', 'player', 150, 200);
    wreck.alive = false;
    wreck.hp = 0;
    world.players = [wreck];
    world.enemies = [createTank('s0', 'enemy', 800, 800, 'sentry')];
    world.mines.push(armedMine({ ownerId: 'p1', x: 140, y: 200, faction: 'player' }));

    updateMines(world, 1 / 60);

    expect(world.mines.find((m) => m.id === 1)?.dead).toBe(false);
  });

  it('a moving planter clears the trigger radius before the mine arms', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 300, 300);
    const enemy = createTank('s0', 'enemy', 800, 800, 'sentry');
    enemy.cooldown = 999;
    world.players = [player];
    world.enemies = [enemy];
    expect(altWeapon(world, player)).toBe(true);
    const mine = world.mines[0];
    if (mine === undefined) throw new Error('expected mine');

    const steps = Math.ceil(0.5 / CONFIG.fixedStep);
    for (let tick = 0; tick < steps; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, [{ x: 1, y: 0, turn: 0, fire: false }]);
    }

    expect(mine.dead).toBe(false);
    expect(mine.state).toBe('armed');
    expect(player.alive).toBe(true);
  });

  it('armed mine can be shot by enemy shell (D4) and shell is consumed', () => {
    const world = createEmptyWorld('coop');
    world.players = [createTank('p1', 'player', 900, 900)];
    world.enemies = [createTank('s0', 'enemy', 100, 200, 'sentry')];
    world.mines.push({
      id: 1,
      ownerId: 'p1',
      x: 140,
      y: 200,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 9,
      warnLeft: 0,
      dead: false,
    });
    world.shells.push({
      id: 1,
      owner: 's0',
      faction: 'enemy',
      x: 120,
      y: 200,
      vx: 200,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 1,
      dead: false,
    });
    stepWorld(world, 1 / 10);
    expect(world.mines.some((m) => m.id === 1)).toBe(false);
    expect(world.shells.length).toBe(0);
  });
});
