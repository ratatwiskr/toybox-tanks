import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { resolveBumperDeflection } from '../../src/sim/bulwark';
import { BULWARK_BUMPER } from '../../src/sim/chassis';
import { advanceShell, explodeBlast, shoot } from '../../src/sim/combat';
import { reflect } from '../../src/sim/collision';
import { MINE } from '../../src/sim/kinds';
import type { Command, Shell, SimulationEvent } from '../../src/sim/types';
import { createEmptyWorld, createTank, stepWorld } from '../../src/sim/world';

const IDLE: Command = { x: 0, y: 0, turn: 0, fire: false };

function makeShell(overrides: Partial<Shell> = {}): Shell {
  return {
    id: 1,
    owner: 's0',
    faction: 'enemy',
    x: 360,
    y: 300,
    vx: -CONFIG.shellSpeed,
    vy: 0,
    bounces: 0,
    maxBounces: 1,
    bumperBounces: 0,
    age: 1,
    dead: false,
    ...overrides,
  };
}

function arena(hullAngle = 0) {
  const world = createEmptyWorld('coop');
  const p1 = createTank('p1', 'player', 300, 300, null, 'bulwark');
  p1.hullAngle = hullAngle;
  p1.angle = 0;
  const p2 = createTank('p2', 'player', 900, 500, null, 'striker');
  const sentry = createTank('s0', 'enemy', 900, 60, 'sentry');
  sentry.cooldown = 999;
  world.players = [p1, p2];
  world.enemies = [sentry];
  return { world, p1, p2, sentry };
}

// Aim a shell at the tank circle contact point for angle `theta` relative to
// the tank center, travelling 80 px so it passes through the contact point.
function aimedShell(tank: { x: number; y: number }, theta: number, overrides: Partial<Shell> = {}) {
  const radius = CONFIG.tankRadius + CONFIG.shellRadius;
  const px = tank.x + Math.cos(theta) * radius;
  const py = tank.y + Math.sin(theta) * radius;
  const dir = Math.atan2(tank.y - py, tank.x - px);
  const vx = Math.cos(dir) * CONFIG.shellSpeed;
  const vy = Math.sin(dir) * CONFIG.shellSpeed;
  return makeShell({
    x: px - Math.cos(dir) * 40,
    y: py - Math.sin(dir) * 40,
    vx,
    vy,
    ...overrides,
  });
}

describe('Bulwark bumper deflection', () => {
  it('deflects a head-on direct shell with feedback, state and remaining travel', () => {
    const { world, p1 } = arena();
    const events: SimulationEvent[] = [];
    const shell = makeShell();

    advanceShell(world, shell, 100, events);

    expect(p1.alive).toBe(true);
    expect(p1.hp).toBe(CONFIG.playerHealth);
    expect(shell.dead).toBe(false);
    expect(shell.vx).toBeCloseTo(CONFIG.shellSpeed, 9);
    expect(shell.vy).toBeCloseTo(0, 9);
    expect(shell.bounces).toBe(1);
    expect(shell.maxBounces).toBe(1);
    expect(shell.owner).toBe('s0');
    expect(shell.faction).toBe('enemy');
    expect(shell.age).toBe(1);
    expect(p1.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown, 9);
    expect(world.bounces).toBe(0);
    expect(events).toContainEqual({ type: 'bumper', id: 'p1' });
    expect(events.some((event) => event.type === 'damage')).toBe(false);
    expect(world.events.some((entry) => entry.includes('Bumper · p1'))).toBe(true);
    expect(world.effects).toContainEqual(
      expect.objectContaining({ type: 'ricochet', x: 318, y: 300, angle: 0 }),
    );
    // Contact at x=318, plus separation, then the 58 px remaining travel.
    expect(shell.x).toBeCloseTo(318 + CONFIG.separationEpsilon + (100 - 42), 6);
  });

  it.each([0.1, 0.5, 2])(
    'deflects a front shell that already overlaps the contact circle by %s px without a same-step hit',
    (penetration) => {
      const { world, p1 } = arena();
      const events: SimulationEvent[] = [];
      const radius = CONFIG.tankRadius + CONFIG.shellRadius;
      const shell = makeShell({
        x: p1.x + radius - penetration,
        y: p1.y,
        vx: -CONFIG.shellSpeed,
        age: 1,
      });

      advanceShell(world, shell, 100, events);

      expect(p1.alive).toBe(true);
      expect(p1.hp).toBe(CONFIG.playerHealth);
      expect(p1.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown, 9);
      expect(shell.dead).toBe(false);
      expect(shell.bounces).toBe(1);
      expect(shell.vx).toBeCloseTo(CONFIG.shellSpeed, 9);
      expect(shell.vy).toBeCloseTo(0, 9);
      expect(events).toEqual([{ type: 'bumper', id: 'p1' }]);
      expect(Math.hypot(shell.x - p1.x, shell.y - p1.y)).toBeGreaterThanOrEqual(
        radius + CONFIG.separationEpsilon - 1e-9,
      );
      expect(shell.x).toBeCloseTo(p1.x + radius + CONFIG.separationEpsilon + 100, 6);
    },
  );

  it('deflects an oblique front shell without a same-step re-hit', () => {
    const { world, p1 } = arena();
    const radius = CONFIG.tankRadius + CONFIG.shellRadius;
    const contactTheta = 0.35;
    const contactX = p1.x + Math.cos(contactTheta) * radius;
    const contactY = p1.y + Math.sin(contactTheta) * radius;
    const incomingAngle = (255 * Math.PI) / 180;
    const unitX = Math.cos(incomingAngle);
    const unitY = Math.sin(incomingAngle);
    const shell = makeShell({
      x: contactX - unitX * 40,
      y: contactY - unitY * 40,
      vx: unitX * CONFIG.shellSpeed,
      vy: unitY * CONFIG.shellSpeed,
      age: 1,
    });
    const events: SimulationEvent[] = [];

    advanceShell(world, shell, 80, events);

    expect(p1.alive).toBe(true);
    expect(p1.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown, 9);
    expect(shell.bounces).toBe(1);
    expect(shell.dead).toBe(false);
    expect(events).toEqual([{ type: 'bumper', id: 'p1' }]);
    expect(Math.hypot(shell.vx, shell.vy)).toBeCloseTo(CONFIG.shellSpeed, 8);
    // Outgoing motion must clear the tank circle instead of returning into it.
    expect(
      (shell.vx * Math.cos(contactTheta) + shell.vy * Math.sin(contactTheta)) /
        Math.hypot(shell.vx, shell.vy),
    ).toBeGreaterThanOrEqual(0);
    expect(Math.hypot(shell.x - p1.x, shell.y - p1.y)).toBeGreaterThan(radius);
  });

  it('stops a deflected shell at a nearby wall instead of placing it inside the wall', () => {
    const { world, p1 } = arena(-(3 * Math.PI) / 4);
    p1.x = 95;
    p1.y = 300;
    world.walls = [{ x: 0, y: 0, w: 80, h: 540 }];
    const events: SimulationEvent[] = [];
    // Overlaps the contact circle by 2.4 px, clear of the expanded wall by 1 px.
    const shell = makeShell({ x: 84, y: 289, vx: -100, vy: 240, age: 1 });

    advanceShell(world, shell, 20, events);

    expect(p1.alive).toBe(true);
    expect(p1.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown, 9);
    expect(events).toEqual([
      { type: 'bumper', id: 'p1' },
      { type: 'terrain', kind: 'wall' },
    ]);
    expect(shell.dead).toBe(true);
    expect(shell.bounces).toBe(1);
  });

  it('keeps a moving Bulwark alive when its own movement carries it onto an incoming front shell', () => {
    const { world, p1 } = arena(0);
    const radius = CONFIG.tankRadius + CONFIG.shellRadius;
    world.shells = [makeShell({ x: p1.x + radius + 0.4, y: p1.y, vx: -CONFIG.shellSpeed, age: 1 })];

    const events = stepWorld(world, CONFIG.fixedStep, [{ x: 1, y: 0, turn: 0, fire: false }, IDLE]);

    expect(p1.alive).toBe(true);
    expect(p1.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown, 9);
    expect(events).toContainEqual({ type: 'bumper', id: 'p1' });
    expect(events.some((event) => event.type === 'damage')).toBe(false);
    const shell = world.shells[0];
    if (shell === undefined) {
      throw new Error('Expected deflected shell to survive the step');
    }
    expect(shell.bounces).toBe(1);
    expect(shell.vx).toBeCloseTo(CONFIG.shellSpeed, 9);
    expect(Math.hypot(shell.x - p1.x, shell.y - p1.y)).toBeGreaterThan(radius);
  });

  it('reflects an oblique front hit across the hull normal and preserves speed and identity', () => {
    const { world, p1 } = arena();
    const theta = 0.35;
    const radius = CONFIG.tankRadius + CONFIG.shellRadius;
    const px = p1.x + Math.cos(theta) * radius;
    const py = p1.y + Math.sin(theta) * radius;
    const dirAngle = theta + Math.PI + 0.2;
    const unitX = Math.cos(dirAngle);
    const unitY = Math.sin(dirAngle);
    const speed = CONFIG.shellSpeed;
    const incoming = { x: unitX * speed, y: unitY * speed };
    const shell = makeShell({
      id: 9,
      owner: 'p2',
      faction: 'player',
      x: px - unitX * 40,
      y: py - unitY * 40,
      vx: incoming.x,
      vy: incoming.y,
      bounces: 0,
      maxBounces: 1,
      age: 0.4,
    });

    advanceShell(world, shell, 80);

    const expected = reflect(incoming.x, incoming.y, 1, 0);
    expect(p1.alive).toBe(true);
    expect(shell.dead).toBe(false);
    expect(shell.bounces).toBe(1);
    expect(shell.maxBounces).toBe(1);
    expect(shell.vx).toBeCloseTo(expected.x, 8);
    expect(shell.vy).toBeCloseTo(expected.y, 8);
    expect(Math.hypot(shell.vx, shell.vy)).toBeCloseTo(speed, 8);
    expect(shell.id).toBe(9);
    expect(shell.owner).toBe('p2');
    expect(shell.faction).toBe('player');
    expect(shell.age).toBe(0.4);
    expect(world.bounces).toBe(0);
  });

  it.each([Math.PI / 4, -Math.PI / 4])(
    'includes the %s ball-width arc boundary as a deflection',
    (theta) => {
      const { world, p1 } = arena();
      const shell = aimedShell(p1, theta);

      advanceShell(world, shell, 80);

      expect(p1.alive).toBe(true);
      expect(shell.bounces).toBe(1);
      expect(p1.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown, 9);
    },
  );

  it.each([Math.PI / 4 + 0.05, -Math.PI / 4 - 0.05])(
    'treats a contact just outside the %s arc edge as a normal lethal hit',
    (theta) => {
      const { world, p1 } = arena();
      const events: SimulationEvent[] = [];
      const shell = aimedShell(p1, theta);

      advanceShell(world, shell, 80, events);

      expect(p1.alive).toBe(false);
      expect(shell.dead).toBe(true);
      expect(shell.bounces).toBe(0);
      expect(p1.bumperCooldown).toBe(0);
      expect(events.some((event) => event.type === 'bumper')).toBe(false);
    },
  );

  it('qualifies front contacts across the ±π angle wrap', () => {
    const { world, p1 } = arena(Math.PI);
    const shell = aimedShell(p1, -Math.PI + 0.25);

    advanceShell(world, shell, 80);

    expect(p1.alive).toBe(true);
    expect(shell.bounces).toBe(1);
    expect(shell.vx).toBeLessThan(0);
    expect(p1.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown, 9);
  });

  it('kills through a rear hit even when the turret points at the shell', () => {
    const { world, p1 } = arena();
    p1.angle = Math.PI;
    const shell = aimedShell(p1, Math.PI);

    advanceShell(world, shell, 80);

    expect(p1.alive).toBe(false);
    expect(shell.dead).toBe(true);
    expect(p1.bumperCooldown).toBe(0);
  });

  it('keeps the shield on hull facing when only the turret turns', () => {
    const { world, p1 } = arena();
    p1.angle = Math.PI;
    const shell = aimedShell(p1, 0);

    advanceShell(world, shell, 80);

    expect(p1.alive).toBe(true);
    expect(shell.bounces).toBe(1);
  });

  it('lets shells pass a dead wreck without deflecting or starting cooldown', () => {
    const { world, p1 } = arena();
    p1.alive = false;
    p1.hp = 0;
    const shell = makeShell();

    advanceShell(world, shell, 80);

    expect(shell.dead).toBe(false);
    expect(shell.x).toBeCloseTo(360 - 80, 8);
    expect(shell.bounces).toBe(0);
    expect(p1.bumperCooldown).toBe(0);
  });
});

describe('Bulwark cooldown and eligibility', () => {
  it('resolves a front hit as lethal while the bumper is cooling down without refresh', () => {
    const { world, p1 } = arena();
    p1.bumperCooldown = 0.1;
    const events: SimulationEvent[] = [];
    const shell = makeShell();

    advanceShell(world, shell, 80, events);

    expect(p1.alive).toBe(false);
    expect(shell.dead).toBe(true);
    expect(shell.bounces).toBe(0);
    expect(p1.bumperCooldown).toBeCloseTo(0.1, 9);
    expect(events.some((event) => event.type === 'bumper')).toBe(false);
  });

  it('lets only the first shell deflect in one fixed step; the second is lethal', () => {
    const { world, p1 } = arena();
    world.shells = [
      makeShell({ id: 1, x: 319, y: 300, vx: -260, vy: 0 }),
      makeShell({ id: 2, x: 317, y: 292, vx: -260, vy: 0 }),
    ];

    stepWorld(world, CONFIG.fixedStep, [IDLE, IDLE]);

    expect(p1.alive).toBe(false);
    expect(p1.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown, 9);
    const first = world.shells.find((shell) => shell.id === 1);
    const second = world.shells.find((shell) => shell.id === 2);
    expect(first?.bounces).toBe(1);
    expect(first?.dead).toBe(false);
    expect(second).toBeUndefined();
  });

  it('returns to ready after exactly 3.5 s of fixed steps', () => {
    const { world, p1 } = arena();
    const shell = makeShell();
    advanceShell(world, shell, 80);
    expect(p1.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown, 9);

    const ticks = Math.round(BULWARK_BUMPER.cooldown / CONFIG.fixedStep);
    for (let tick = 0; tick < ticks - 1; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, [IDLE, IDLE]);
    }
    expect(p1.bumperCooldown).toBeGreaterThan(1e-8);

    stepWorld(world, CONFIG.fixedStep, [IDLE, IDLE]);
    expect(p1.bumperCooldown).toBeLessThanOrEqual(1e-8);
  });

  it('freezes the bumper timer while paused', () => {
    const { world, p1 } = arena();
    p1.bumperCooldown = 2;
    world.state = 'paused';

    stepWorld(world, CONFIG.fixedStep, [IDLE, IDLE]);

    expect(p1.bumperCooldown).toBe(2);
  });

  it('does not start cooldown for a miss or a blast', () => {
    const { world, p1 } = arena();
    const shell = makeShell({ x: 360, y: 200, vx: -260, vy: 0 });
    advanceShell(world, shell, 80);
    expect(p1.bumperCooldown).toBe(0);

    explodeBlast(world, {
      x: p1.x,
      y: p1.y,
      radius: 30,
      corkRadius: 20,
      faction: 'player',
      source: 'arc',
    });
    expect(p1.alive).toBe(false);
    expect(p1.bumperCooldown).toBe(0);
  });
});

describe('Bulwark shots and bounce budget', () => {
  it('gives Bulwark-fired shells zero wall bounces and keeps ordinary shells at one', () => {
    const world = createEmptyWorld('coop');
    const p1 = createTank('p1', 'player', 300, 300, null, 'bulwark');
    p1.angle = 0;
    const p2 = createTank('p2', 'player', 300, 400, null, 'striker');
    p2.angle = 0;
    const enemy = createTank('s0', 'enemy', 600, 200, 'sentry');
    enemy.angle = 0;
    enemy.cooldown = 0;
    world.players = [p1, p2];
    world.enemies = [enemy];

    expect(shoot(world, p1)).toBe(true);
    expect(shoot(world, p2)).toBe(true);
    expect(shoot(world, enemy)).toBe(true);

    expect(world.shells.find((shell) => shell.owner === 'p1')).toMatchObject({
      maxBounces: 0,
      bounces: 0,
    });
    expect(world.shells.find((shell) => shell.owner === 'p2')?.maxBounces).toBe(1);
    expect(world.shells.find((shell) => shell.owner === 's0')?.maxBounces).toBe(1);
  });

  it('removes a fresh Bulwark shell at the first wall without reflection or bounce count', () => {
    const { world, p1 } = arena();
    p1.angle = 0;
    world.walls = [{ x: 360, y: 200, w: 20, h: 200 }];
    expect(shoot(world, p1)).toBe(true);
    const shell = world.shells[0];
    if (shell === undefined) throw new Error('Expected Bulwark shell');
    expect(shell.maxBounces).toBe(0);
    expect(shell.bounces).toBe(0);
    const events: SimulationEvent[] = [];

    advanceShell(world, shell, 100, events);

    expect(shell.dead).toBe(true);
    expect(shell.bounces).toBe(0);
    expect(world.bounces).toBe(0);
    expect(events).toEqual([{ type: 'terrain', kind: 'wall' }]);
  });

  it('still lets a striker shell bounce once off a wall', () => {
    const world = createEmptyWorld('coop');
    const striker = createTank('p1', 'player', 60, 100, null, 'striker');
    striker.angle = 0;
    world.players = [striker];
    world.walls = [{ x: 140, y: 0, w: 10, h: 200 }];
    expect(shoot(world, striker)).toBe(true);
    const shell = world.shells[0];
    if (shell === undefined) throw new Error('Expected striker shell');
    const events: SimulationEvent[] = [];

    advanceShell(world, shell, 80, events);

    expect(shell.maxBounces).toBe(1);
    expect(shell.bounces).toBe(1);
    expect(world.bounces).toBe(1);
    expect(events).toEqual([{ type: 'terrain', kind: 'bounce' }]);
  });

  it('deflects a Bulwark-fired shell once from the front, then still kills it at a wall', () => {
    const { world, p1 } = arena();
    const shell = makeShell({
      owner: 'p2',
      faction: 'player',
      x: 360,
      y: 300,
      vx: -260,
      maxBounces: 0,
      bounces: 0,
      age: 1,
    });
    const events: SimulationEvent[] = [];

    advanceShell(world, shell, 80, events);

    expect(p1.alive).toBe(true);
    expect(shell.bounces).toBe(1);
    expect(shell.maxBounces).toBe(0);
    expect(shell.owner).toBe('p2');
    expect(shell.faction).toBe('player');
    expect(shell.vx).toBeGreaterThan(0);
    expect(events).toContainEqual({ type: 'bumper', id: 'p1' });

    world.walls = [{ x: 400, y: 200, w: 20, h: 200 }];
    const wallEvents: SimulationEvent[] = [];
    advanceShell(world, shell, 100, wallEvents);

    expect(shell.dead).toBe(true);
    expect(shell.bounces).toBe(1);
    expect(world.bounces).toBe(0);
    expect(wallEvents).toEqual([{ type: 'terrain', kind: 'wall' }]);
  });

  it('deflects an own shell only after the owner grace window', () => {
    const earlyArena = arena();
    const earlyShell = makeShell({
      owner: 'p1',
      faction: 'player',
      x: 340,
      y: 300,
      vx: -260,
      maxBounces: 0,
      age: CONFIG.ownerGrace - 0.001,
    });

    advanceShell(earlyArena.world, earlyShell, 80);

    expect(earlyArena.p1.alive).toBe(true);
    expect(earlyShell.dead).toBe(false);
    expect(earlyShell.bounces).toBe(0);
    expect(earlyArena.p1.bumperCooldown).toBe(0);

    const lateArena = arena();
    const lateShell = makeShell({
      owner: 'p1',
      faction: 'player',
      x: 340,
      y: 300,
      vx: -260,
      maxBounces: 0,
      age: CONFIG.ownerGrace,
    });

    advanceShell(lateArena.world, lateShell, 80);

    expect(lateArena.p1.alive).toBe(true);
    expect(lateShell.bounces).toBe(1);
    expect(lateShell.vx).toBeGreaterThan(0);
    expect(lateArena.p1.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown, 9);
  });

  it('treats a wall-bounced or deflected shell as a normal lethal front hit', () => {
    for (const overrides of [
      { bounces: 1, maxBounces: 1 },
      { bounces: 1, maxBounces: 0 },
    ]) {
      const { world, p1 } = arena();
      const events: SimulationEvent[] = [];
      const shell = makeShell(overrides);

      advanceShell(world, shell, 80, events);

      expect(p1.alive).toBe(false);
      expect(shell.dead).toBe(true);
      expect(p1.bumperCooldown).toBe(0);
      expect(events.some((event) => event.type === 'bumper')).toBe(false);
    }
  });

  it('removes a deflected ordinary shell at its next wall without a second bounce', () => {
    const { world, p1 } = arena();
    world.walls = [{ x: 400, y: 200, w: 20, h: 200 }];
    const events: SimulationEvent[] = [];
    const shell = makeShell({ maxBounces: 1, bounces: 0 });

    advanceShell(world, shell, 150, events);

    expect(p1.alive).toBe(true);
    expect(shell.dead).toBe(true);
    expect(shell.bounces).toBe(1);
    expect(world.bounces).toBe(0);
    expect(events).toEqual([
      { type: 'bumper', id: 'p1' },
      { type: 'terrain', kind: 'wall' },
    ]);
  });

  it('never re-deflects a deflected shell at a second Bulwark; it damages instead', () => {
    const { world, p1, p2 } = arena();
    const second = createTank('p2', 'player', 450, 300, null, 'bulwark');
    second.hullAngle = Math.PI;
    second.angle = Math.PI;
    world.players = [p1, second, p2];
    const shell = makeShell({
      owner: 'p2',
      faction: 'player',
      x: 360,
      y: 300,
      vx: -260,
      maxBounces: 0,
      bounces: 0,
      age: 1,
    });
    const events: SimulationEvent[] = [];

    advanceShell(world, shell, 200, events);

    expect(p1.alive).toBe(true);
    expect(second.alive).toBe(false);
    expect(shell.dead).toBe(true);
    expect(second.bumperCooldown).toBe(0);
    expect(events.filter((event) => event.type === 'bumper')).toEqual([
      { type: 'bumper', id: 'p1' },
    ]);
  });

  it('keeps ownership through deflection so a killed enemy stays enemy-owned', () => {
    const { world, p1 } = arena();
    const other = createTank('s1', 'enemy', 480, 300, 'roamer');
    world.enemies.push(other);
    const shell = makeShell({ owner: 's0', faction: 'enemy' });
    const events: SimulationEvent[] = [];

    advanceShell(world, shell, 250, events);

    expect(p1.alive).toBe(true);
    expect(other.alive).toBe(false);
    expect(shell.owner).toBe('s0');
    expect(shell.faction).toBe('enemy');
    expect(events).toContainEqual({ type: 'damage', faction: 'enemy', destroyed: true });
    expect(world.bounces).toBe(0);
  });
});

describe('Bulwark immunity and contact priority', () => {
  it.each(['arc', 'pom', 'mine'] as const)('does not block %s blast damage', (source) => {
    const { world, p1 } = arena();

    explodeBlast(world, {
      x: p1.x,
      y: p1.y,
      radius: MINE.blast,
      corkRadius: MINE.blast * 0.8,
      faction: 'player',
      source,
    });

    expect(p1.alive).toBe(false);
    expect(p1.bumperCooldown).toBe(0);
  });

  it('cancels two touching shells before they reach the bumper', () => {
    const { world, p1 } = arena();
    world.shells = [
      makeShell({ id: 1, owner: 's0', faction: 'enemy', x: 320, y: 300, vx: -260, age: 1 }),
      makeShell({ id: 2, owner: 'p2', faction: 'player', x: 323, y: 300, vx: 260, age: 1 }),
    ];

    const events = stepWorld(world, CONFIG.fixedStep, [IDLE, IDLE]);

    expect(p1.alive).toBe(true);
    expect(p1.bumperCooldown).toBe(0);
    expect(world.shells).toEqual([]);
    expect(events).toContainEqual({ type: 'terrain', kind: 'shellCollision' });
    expect(events.some((event) => event.type === 'bumper')).toBe(false);
  });

  it('keeps terrain exact-tie priority over the bumper', () => {
    const { world, p1 } = arena();
    world.walls = [{ x: 300, y: 200, w: 15, h: 200 }];
    const events: SimulationEvent[] = [];
    const shell = makeShell({ x: 360, y: 300, vx: -260, age: 1 });

    advanceShell(world, shell, 100, events);

    expect(p1.alive).toBe(true);
    expect(p1.bumperCooldown).toBe(0);
    expect(shell.dead).toBe(false);
    expect(shell.vx).toBeGreaterThan(0);
    expect(shell.bounces).toBe(1);
    expect(world.bounces).toBe(1);
    expect(events).toEqual([{ type: 'terrain', kind: 'bounce' }]);
  });

  it('detonates a strictly earlier mine before the bumper resolves', () => {
    const { world, p1 } = arena();
    world.mines = [
      {
        id: 1,
        ownerId: 'p2',
        x: 330,
        y: 300,
        faction: 'player',
        state: 'armed',
        age: 1,
        armLeft: 0,
        fuseLeft: 9,
        warnLeft: 0,
        dead: false,
      },
    ];
    const events: SimulationEvent[] = [];
    const shell = makeShell({ x: 360, y: 300, vx: -260, age: 1 });

    advanceShell(world, shell, 80, events);

    expect(shell.dead).toBe(true);
    expect(p1.bumperCooldown).toBe(0);
    expect(events).toContainEqual({ type: 'mine', action: 'detonated', faction: 'player' });
    expect(events.some((event) => event.type === 'bumper')).toBe(false);
  });

  it('repeats the same deflection deterministically', () => {
    const run = () => {
      const { world, p1 } = arena();
      const shell = makeShell();
      const events: SimulationEvent[] = [];
      advanceShell(world, shell, 100, events);
      return {
        alive: p1.alive,
        cooldown: p1.bumperCooldown,
        bounces: shell.bounces,
        x: shell.x,
        y: shell.y,
        vx: shell.vx,
        vy: shell.vy,
        worldBounces: world.bounces,
        events,
        log: world.events,
      };
    };

    expect(run()).toEqual(run());
  });
});

describe('Bulwark deflection geometry', () => {
  it('always sends an eligible front contact away from the tank circle at unchanged speed', () => {
    const { p1 } = arena();
    const radius = CONFIG.tankRadius + CONFIG.shellRadius;
    const speed = CONFIG.shellSpeed;
    for (let contactDeg = -44; contactDeg <= 44; contactDeg += 4) {
      const contact = (contactDeg * Math.PI) / 180;
      const hitX = p1.x + Math.cos(contact) * radius;
      const hitY = p1.y + Math.sin(contact) * radius;
      const radial = { x: Math.cos(contact), y: Math.sin(contact) };
      for (let incomingDeg = 0; incomingDeg < 360; incomingDeg += 4) {
        const incoming = (incomingDeg * Math.PI) / 180;
        const vx = Math.cos(incoming) * speed;
        const vy = Math.sin(incoming) * speed;
        if (vx >= 0) continue;

        const deflection = resolveBumperDeflection({ vx, vy }, p1, hitX, hitY);

        expect(Math.hypot(deflection.vx, deflection.vy)).toBeCloseTo(speed, 8);
        expect(deflection.vx * radial.x + deflection.vy * radial.y).toBeGreaterThanOrEqual(-1e-9);
        expect(Math.hypot(deflection.x - p1.x, deflection.y - p1.y)).toBeGreaterThanOrEqual(
          radius + CONFIG.separationEpsilon - 1e-9,
        );
      }
    }
  });
});

describe('Bulwark chassis policy', () => {
  it('ignores alt for Bulwark while Striker still lays a mine', () => {
    const world = createEmptyWorld('coop');
    const bulwark = createTank('p1', 'player', 200, 200, null, 'bulwark');
    const striker = createTank('p2', 'player', 400, 200, null, 'striker');
    const sentry = createTank('s0', 'enemy', 900, 500, 'sentry');
    sentry.cooldown = 999;
    world.players = [bulwark, striker];
    world.enemies = [sentry];

    stepWorld(world, CONFIG.fixedStep, [
      { x: 0, y: 0, turn: 0, fire: false, alt: true },
      { x: 0, y: 0, turn: 0, fire: false, alt: true },
    ]);

    expect(bulwark.mines).toBe(0);
    expect(world.mines).toHaveLength(1);
    expect(world.mines[0]?.ownerId).toBe('p2');
  });

  it('initializes new tanks with an up hull heading and a ready bumper', () => {
    const world = createEmptyWorld('solo');
    const bulwark = createTank('p1', 'player', 100, 100, null, 'bulwark');

    expect(bulwark.hullAngle).toBe(-Math.PI / 2);
    expect(bulwark.bumperCooldown).toBe(0);
    expect(bulwark.mines).toBe(0);

    world.players = [bulwark];
    stepWorld(world, CONFIG.fixedStep, [{ x: 1, y: 0, turn: 0, fire: false }]);
    expect(bulwark.hullAngle).toBeCloseTo(0, 9);
  });
});
