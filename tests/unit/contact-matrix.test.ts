import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { boom, shoot } from '../../src/sim/combat';
import { canHit } from '../../src/sim/collision';
import { spawnPom, updatePoms } from '../../src/sim/poms';
import { createEmptyWorld, createTank, stepWorld } from '../../src/sim/world';
import type { Shell } from '../../src/sim/types';

function shell(owner: string, faction: 'player' | 'enemy', age: number = CONFIG.ownerGrace): Shell {
  return {
    id: 1,
    owner,
    faction,
    x: 0,
    y: 0,
    vx: 1,
    vy: 0,
    bounces: 0,
    maxBounces: 1,
    bumperBounces: 0,
    age,
    dead: false,
  };
}

describe('owner/team/contact matrix (all current shell sources)', () => {
  it('player direct shell: enemy yes, teammate yes after grace, self only after grace', () => {
    const world = createEmptyWorld('coop');
    const shooter = createTank('p1', 'player', 100, 100);
    const teammate = createTank('p2', 'player', 200, 100);
    const enemy = createTank('s0', 'enemy', 300, 100, 'sentry');
    world.players = [shooter, teammate];
    world.enemies = [enemy];

    const fresh = shell('p1', 'player', 0);
    expect(canHit(fresh, enemy)).toBe(true);
    expect(canHit(fresh, teammate)).toBe(true);
    expect(canHit(fresh, shooter)).toBe(false);

    const banked = shell('p1', 'player', CONFIG.ownerGrace);
    expect(canHit(banked, shooter)).toBe(true);
  });

  it('enemy direct shell (sentry/roamer/bruiser): hits players and other enemies, self only after grace', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 100, 100);
    const shooter = createTank('s0', 'enemy', 200, 100, 'sentry');
    const otherEnemy = createTank('s1', 'enemy', 300, 100, 'roamer');
    world.players = [player];
    world.enemies = [shooter, otherEnemy];

    const fresh = shell('s0', 'enemy', 0);
    expect(canHit(fresh, player)).toBe(true);
    expect(canHit(fresh, otherEnemy)).toBe(true);
    expect(canHit(fresh, shooter)).toBe(false);
    expect(canHit({ ...fresh, age: CONFIG.ownerGrace }, shooter)).toBe(true);
  });

  it('shells cancel on contact regardless of faction', () => {
    const world = createEmptyWorld('coop');
    world.players = [createTank('p1', 'player', 900, 900)];
    world.enemies = [createTank('s0', 'enemy', 800, 800, 'sentry')];
    world.shells = [
      { ...shell('p1', 'player'), id: 1, x: 100, y: 100, vx: 100, vy: 0 },
      { ...shell('s0', 'enemy'), id: 2, x: 120, y: 100, vx: -100, vy: 0 },
    ];

    stepWorld(world, 0.1);

    expect(world.shells.every((s) => s.dead)).toBe(true);
    expect(world.players[0]?.hp).toBe(CONFIG.playerHealth);
    expect(world.enemies[0]?.hp).toBe(1);
  });

  it('mine blast (player/prankster source) hurts all factions including owner when in blast and LOS', () => {
    const world = createEmptyWorld('coop');
    const owner = createTank('p1', 'player', 100, 100);
    const teammate = createTank('p2', 'player', 120, 100);
    const enemy = createTank('s0', 'enemy', 100, 120, 'sentry');
    world.players = [owner, teammate];
    world.enemies = [enemy];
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

    expect(owner.hp).toBe(0);
    expect(teammate.hp).toBe(0);
    expect(enemy.hp).toBe(0);
  });

  it('mortar/pom blast (lobber) hurts all factions and is blocked by solid walls', () => {
    const open = createEmptyWorld('coop');
    const p = createTank('p1', 'player', 100, 100);
    const e = createTank('s0', 'enemy', 120, 100, 'lobber');
    open.players = [p];
    open.enemies = [e];
    const pom = spawnPom(open, e, p);
    (pom as { tx: number }).tx = 100;
    (pom as { ty: number }).ty = 100;
    (pom as { sx: number }).sx = 100;
    (pom as { sy: number }).sy = 100;
    pom.flight = 0;
    (pom as { life: number }).life = 1;
    updatePoms(open, 0.016);
    expect(p.hp).toBe(0);

    const blocked = createEmptyWorld('coop');
    const p2 = createTank('p1', 'player', 100, 160); // within blast, but wall blocks LOS from blast center
    const e2 = createTank('s0', 'enemy', 200, 200, 'lobber');
    blocked.players = [p2];
    blocked.enemies = [e2];
    blocked.walls = [{ x: 80, y: 120, w: 40, h: 10 }]; // between (100,100) blast and (100,160) player
    const pom2 = spawnPom(blocked, e2, p2);
    (pom2 as { tx: number }).tx = 100;
    (pom2 as { ty: number }).ty = 100;
    (pom2 as { sx: number }).sx = 100;
    (pom2 as { sy: number }).sy = 100;
    pom2.flight = 0;
    (pom2 as { life: number }).life = 1;
    updatePoms(blocked, 0.016);
    expect(p2.hp).toBe(CONFIG.playerHealth);
  });

  it('direct shell from player hurts lobber/prankster (all enemy kinds) and kills in one hit', () => {
    const world = createEmptyWorld('solo');
    const player = createTank('p1', 'player', 100, 100);
    player.angle = 0;
    const lobber = createTank('s0', 'enemy', 180, 100, 'lobber');
    const prankster = createTank('s1', 'enemy', 260, 100, 'prankster');
    world.players = [player];
    world.enemies = [lobber, prankster];

    expect(shoot(world, player)).toBe(true);
    for (let i = 0; i < 60; i++) stepWorld(world, CONFIG.fixedStep);
    expect(lobber.hp).toBe(0);

    // second shot at prankster (needs more travel distance)
    player.cooldown = 0;
    player.ammo = 2;
    player.angle = 0;
    player.x = 180;
    player.y = 100;
    expect(shoot(world, player)).toBe(true);
    for (let i = 0; i < 60; i++) stepWorld(world, CONFIG.fixedStep);
    expect(prankster.hp).toBe(0);
  });
});
