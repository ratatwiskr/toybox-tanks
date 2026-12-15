import { describe, expect, it } from 'vitest';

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
  it('lays up to stock, respects active cap/gap/spacing, and does not detonate on second press', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 200, 200);
    player.angle = 0;
    world.players = [player];
    world.enemies = [createTank('s0', 'enemy', 800, 800, 'sentry')];

    expect(altWeapon(world, player)).toBe(true); // lay 1
    expect(world.mines).toHaveLength(1);
    expect(player.mines).toBe(1);

    const mine = world.mines[0];
    if (!mine) throw new Error('expected mine');
    expect(altWeapon(world, player)).toBe(false); // no detonate, gap refuses
    expect(mine.dead).toBe(false);
    expect(world.mines.filter((m) => !m.dead)).toHaveLength(1);

    player.mineCooldown = 0;
    player.x = 260;
    player.y = 200;
    expect(altWeapon(world, player)).toBe(true);
    expect(player.mines).toBe(0);
    expect(world.mines.filter((m) => !m.dead)).toHaveLength(2);

    player.mineCooldown = 0;
    player.x = 320;
    player.y = 200;
    expect(altWeapon(world, player)).toBe(false); // stock exhausted
    expect(world.mines.filter((m) => !m.dead)).toHaveLength(2);
  });

  it('refuses lay when another live mine is within 24px of lay point', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 200, 200);
    player.angle = 0;
    world.players = [player];
    expect(altWeapon(world, player)).toBe(true);
    player.mineCooldown = 0;
    player.x = 210;
    expect(altWeapon(world, player)).toBe(false);
    expect(player.mines).toBe(1);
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
      age: 1,
      dead: false,
    });
    stepWorld(world, 1 / 10); // 20px travel
    expect(world.mines.some((m) => m.id === 1)).toBe(false); // removed after detonation
    expect(world.effects.some((e) => e.type === 'explosion')).toBe(true);
  });
});

describe('mine timing and rules (D4-D7)', () => {
  it('unarmed mine is inert to shells but can be chain-scheduled', () => {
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
      fuseLeft: 9,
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
      fuseLeft: 9,
      warnLeft: 0,
      dead: false,
    });
    const chained = world.mines.find((mine) => mine.id === 2);
    if (chained === undefined) throw new Error('expected chained mine');
    boom(world, chained, events);
    expect(world.mines.find((mine) => mine.id === 1)?.state).toBe('warning');
  });

  it('player mine proximity triggers 0.35s warning (non-cancellable), enemy proximity is instant', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 400, 400);
    const enemy = createTank('s0', 'enemy', 120, 200, 'sentry');
    enemy.cooldown = 999;
    world.players = [player];
    world.enemies = [enemy];
    world.mines.push({
      id: 1,
      ownerId: player.id,
      x: 100,
      y: 200,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 9,
      warnLeft: 0,
      dead: false,
    });
    const events: SimulationEvent[] = [];
    updateMines(world, 1 / 60, events);
    expect(world.mines[0]?.state).toBe('warning');
    expect(world.mines[0]?.warnLeft).toBeCloseTo(0.35, 2);
    expect(world.mines[0]?.dead).toBe(false);
    updateMines(world, 0.34, events);
    expect(world.mines[0]?.dead).toBe(false);
    updateMines(world, 0.02, events);
    expect(world.mines[0]?.dead).toBe(true);

    // enemy mine: instant proximity
    const world2 = createEmptyWorld('coop');
    world2.players = [createTank('p1', 'player', 120, 200)];
    world2.enemies = [createTank('s0', 'enemy', 400, 400, 'prankster')];
    world2.mines.push({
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
    updateMines(world2, 1 / 60);
    expect(world2.mines.find((m) => m.id === 1)?.dead).toBe(true);
  });

  it('player mine fuse counts down from lay and enters warning then detonates (D6)', () => {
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
    updateMines(world, 0.1, events); // fuse expires -> warning
    expect(world.mines[0]?.state).toBe('warning');
    expect(world.mines[0]?.warnLeft).toBeCloseTo(0.35, 2);
    expect(events).toContainEqual({ type: 'mine', action: 'warning', faction: 'player' });
    updateMines(world, 0.35, events);
    expect(world.mines[0]?.dead).toBe(true);
    expect(events).toContainEqual({ type: 'mine', action: 'detonated', faction: 'player' });
  });

  it('chain respects LOS and uses deterministic id order (D7)', () => {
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
    expect(b.state).toBe('warning');
    expect(c.state).toBe('armed'); // LOS blocked by wall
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
      age: 1,
      dead: false,
    });
    stepWorld(world, 1 / 10);
    expect(world.mines.some((m) => m.id === 1)).toBe(false);
    expect(world.shells.length).toBe(0);
  });
});
