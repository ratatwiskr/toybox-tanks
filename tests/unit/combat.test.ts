import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import {
  activeShells,
  advanceShell,
  altWeapon,
  boom,
  damage,
  shoot,
  updateMines,
} from '../../src/sim/combat';
import type { Mine, Shell, SimulationEvent } from '../../src/sim/types';
import { createEmptyWorld, createTank, createWorld, stepWorld } from '../../src/sim/world';

function makeShell(x = 60, y = 100, vx = 100, vy = 0, faction: Shell['faction'] = 'player'): Shell {
  return {
    id: 1,
    owner: faction === 'enemy' ? 's0' : 'p1',
    faction,
    x,
    y,
    vx,
    vy,
    bounces: 0,
    maxBounces: 1,
    bumperBounces: 0,
    age: 0,
    dead: false,
  };
}

describe('friendly fire and damage', () => {
  it('damages the partner (one-hit, no invulnerability)', () => {
    const world = createEmptyWorld('coop');
    const shooter = createTank('p1', 'player', 100, 100);
    const partner = createTank('p2', 'player', 200, 100);
    world.players = [shooter, partner];
    const shell = makeShell(100, 100, 100, 0);

    advanceShell(world, shell, 180);

    expect(shooter.hp).toBe(CONFIG.playerHealth);
    expect(partner.alive).toBe(false);
    expect(partner.hp).toBe(0);
    expect(shell.dead).toBe(true);
  });

  it('blocks damage while revive protection (invuln) is active', () => {
    const world = createEmptyWorld('coop');
    const target = createTank('p2', 'player', 200, 100);
    world.players = [target];
    target.invuln = 0.5;
    const events: SimulationEvent[] = [];

    expect(damage(world, target, events)).toBe(false);

    expect(target.alive).toBe(true);
    expect(target.hp).toBe(CONFIG.playerHealth);
    expect(target.invuln).toBe(0.5);
    expect(events).toEqual([]);
  });

  it('does not grant invulnerability from a normal hit', () => {
    const world = createEmptyWorld('coop');
    const target = createTank('p2', 'player', 200, 100);
    world.players = [target];

    expect(damage(world, target)).toBe(true);

    expect(target.invuln).toBe(0);
    expect(target.alive).toBe(false);
  });

  it('lets enemy shells damage another enemy with victim-side feedback', () => {
    const world = createEmptyWorld('coop');
    const shooter = createTank('s0', 'enemy', 100, 100);
    const ally = createTank('s1', 'enemy', 200, 100, 'roamer');
    world.enemies = [shooter, ally];
    const shell = makeShell(100, 100, 100, 0, 'enemy');
    const events: SimulationEvent[] = [];

    advanceShell(world, shell, 180, events);

    expect(ally.hp).toBe(0);
    expect(ally.alive).toBe(false);
    expect(events).toContainEqual({ type: 'damage', faction: 'enemy', destroyed: true });
    expect(shell.dead).toBe(true);
  });

  it('keeps the own shell inert for the first owner grace and hits after it', () => {
    const world = createEmptyWorld('coop');
    const shooter = createTank('p1', 'player', 100, 100);
    world.players = [shooter];

    const early = makeShell(80, 100, 100, 0);
    early.age = CONFIG.ownerGrace - 0.001;
    advanceShell(world, early, 40);
    expect(shooter.hp).toBe(CONFIG.playerHealth);
    expect(early.dead).toBe(false);

    const late = makeShell(80, 100, 100, 0);
    late.age = CONFIG.ownerGrace;
    advanceShell(world, late, 40);
    expect(shooter.alive).toBe(false);
    expect(late.dead).toBe(true);
  });

  it('bounces a fired shell back into its shooter after the grace window', () => {
    const world = createEmptyWorld('coop');
    const shooter = createTank('p1', 'player', 300, 200);
    shooter.angle = Math.PI;
    const enemy = createTank('s0', 'enemy', 900, 500);
    enemy.cooldown = 999;
    world.players = [shooter];
    world.enemies = [enemy];
    world.walls = [{ x: 227, y: 180, w: 10, h: 40 }];

    expect(shoot(world, shooter)).toBe(true);
    for (let tick = 0; tick < 40; tick += 1) {
      stepWorld(world, CONFIG.fixedStep);
    }

    expect(shooter.alive).toBe(false);
    expect(world.shells).toHaveLength(0);
  });

  it('one hit disables a tank (no multi-HP players)', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 50, 50);

    expect(damage(world, player)).toBe(true);
    expect(player.hp).toBe(0);
    expect(player.alive).toBe(false);
    expect(damage(world, player)).toBe(false);
  });

  it('removes a shell when it hits solid terrain after a bounce', () => {
    const world = createEmptyWorld('coop');
    world.walls = [
      { x: 140, y: 80, w: 20, h: 40 },
      { x: 220, y: 80, w: 20, h: 40 },
    ];
    const shell = makeShell(119, 100, 120, 0);
    shell.bounces = 1;

    advanceShell(world, shell, 160);

    expect(shell.dead).toBe(true);
    expect(shell.bounces).toBe(1);
  });

  it('clears player shells after the room outcome is committed', () => {
    const world = createWorld(0, 'coop');
    for (const enemy of world.enemies) {
      enemy.x = 900;
      enemy.y = 500;
    }

    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true }]);
    expect(activeShells(world, 'p1')).toBe(1);

    for (const enemy of world.enemies) {
      enemy.alive = false;
    }
    const liveShell = world.shells[0];
    if (!liveShell) throw new Error('expected shell');
    liveShell.x = 110;
    liveShell.y = 300;
    liveShell.vx = 100;
    liveShell.vy = 0;
    liveShell.age = 1;

    stepWorld(world, CONFIG.fixedStep);

    expect(world.state).toBe('cleared');
    expect(world.shells).toHaveLength(0);
  });
});

describe('mine explosions', () => {
  it('damages all tanks in blast radius when friendly fire is on, including owner', () => {
    const world = createEmptyWorld('coop');
    const owner = createTank('p1', 'player', 100, 100);
    const partner = createTank('p2', 'player', 130, 100);
    world.players = [owner, partner];
    world.mines.push({
      id: 1,
      ownerId: owner.id,
      x: 100,
      y: 100,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 9,
      warnLeft: 0,
      dead: false,
    });

    const mine = world.mines[0];
    if (mine === undefined) throw new Error('expected mine');
    boom(world, mine);

    expect(owner.alive).toBe(false);
    expect(partner.alive).toBe(false);
  });

  it('does not damage tanks blocked by a wall or out of radius', () => {
    const world = createEmptyWorld('coop');
    const owner = createTank('p1', 'player', 100, 100);
    const blocked = createTank('p2', 'player', 100, 160);
    const far = createTank('s0', 'enemy', 500, 500, 'sentry');
    world.players = [owner, blocked];
    world.enemies = [far];
    world.walls = [{ x: 90, y: 125, w: 20, h: 10 }];
    world.mines.push({
      id: 1,
      ownerId: owner.id,
      x: 100,
      y: 100,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 9,
      warnLeft: 0,
      dead: false,
    });

    const mine = world.mines[0];
    if (mine === undefined) throw new Error('expected mine');
    boom(world, mine);

    expect(owner.alive).toBe(false);
    expect(blocked.alive).toBe(true);
    expect(far.alive).toBe(true);
  });

  it('chains through nearby mines via a short fuse', () => {
    const world = createEmptyWorld('coop');
    const owner = createTank('p1', 'player', 400, 400);
    world.players = [owner];
    const a: Mine = {
      id: 1,
      ownerId: owner.id,
      x: 100,
      y: 100,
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
      ownerId: owner.id,
      x: 140,
      y: 100,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 9,
      warnLeft: 0,
      dead: false,
    };
    world.mines = [a, b];

    const events: SimulationEvent[] = [];
    boom(world, a, events);

    expect(a.dead).toBe(true);
    expect(b.dead).toBe(false);
    expect(b.fuseLeft).toBeCloseTo(0.12, 5);
    updateMines(world, 0.13, events);
    expect(b.dead).toBe(true);
  });

  it('lays and detonates a player mine via alt weapon (remote detonate)', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 200, 200);
    player.angle = 0;
    const victim = createTank('s0', 'enemy', 180, 200, 'sentry');
    world.players = [player];
    world.enemies = [victim];

    expect(altWeapon(world, player)).toBe(true); // lay
    expect(world.mines).toHaveLength(1);

    const laid = world.mines[0];
    if (!laid) throw new Error('expected mine');
    laid.state = 'armed';
    laid.armLeft = 0;
    laid.fuseLeft = 20;
    expect(altWeapon(world, player)).toBe(true); // remote detonate
    expect(laid.dead).toBe(true);
    expect(victim.alive).toBe(false);
  });
});

describe('explosion feedback', () => {
  it('shows a layered explosion and scorch on tank death (no confetti)', () => {
    const world = createEmptyWorld('coop');
    const tank = createTank('p1', 'player', 200, 200);
    world.players = [tank];

    expect(damage(world, tank)).toBe(true);

    const types = world.effects.map((e) => e.type);
    expect(types).toContain('explosion-flash');
    expect(types).toContain('explosion');
    expect(types).toContain('explosion-debris');
    expect(types).toContain('explosion-smoke');
    expect(types).not.toContain('spark');
    expect(types).not.toContain('poof');
    expect(world.decals.some((d) => d.type === 'scorch')).toBe(false); // tank death has no scorch decal
  });

  it('shell collision uses shell-cancel effect', () => {
    const world = createEmptyWorld('coop');
    world.players = [createTank('p1', 'player', 900, 900)];
    world.enemies = [createTank('s0', 'enemy', 800, 800, 'sentry')];
    world.shells = [
      { ...makeShell(100, 100, 100, 0, 'player'), id: 1 },
      { ...makeShell(120, 100, -100, 0, 'enemy'), id: 2, owner: 's0' },
    ];
    stepWorld(world, 0.1);
    expect(world.effects.some((e) => e.type === 'shell-cancel')).toBe(true);
  });
});
