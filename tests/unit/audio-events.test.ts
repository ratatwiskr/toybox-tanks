import { describe, expect, it } from 'vitest';
import { soundForEvent } from '../../src/audio/events';
import { CONFIG } from '../../src/config';
import { advanceShell, altWeapon, damage, shoot, updateMines } from '../../src/sim/combat';
import { updateEnemy } from '../../src/sim/enemies';
import { KINDS } from '../../src/sim/kinds';
import { MAPS } from '../../src/sim/maps';
import { spawnPom, updatePoms } from '../../src/sim/poms';
import type { Shell, SimulationEvent } from '../../src/sim/types';
import { createEmptyWorld, createTank, evaluateOutcome, stepWorld } from '../../src/sim/world';

function shell(): Shell {
  return {
    id: 1,
    owner: 'p1',
    faction: 'player',
    x: 60,
    y: 100,
    vx: 100,
    vy: 0,
    bounces: 0,
    maxBounces: 1,
    bumperBounces: 0,
    age: 0,
    dead: false,
  };
}

function arena() {
  const world = createEmptyWorld('solo');
  const player = createTank('p1', 'player', 300, 300);
  const enemy = createTank('s0', 'enemy', 700, 100);
  enemy.cooldown = 100;
  world.players = [player];
  world.enemies = [enemy];
  return { world, player, enemy };
}

describe('authoritative simulation audio events', () => {
  it('emits only for real shots, not cooldown or empty-magazine rejection', () => {
    const { world, player } = arena();
    const events: SimulationEvent[] = [];
    for (let n = 0; n < CONFIG.magazineSize; n += 1) {
      player.cooldown = 0;
      expect(shoot(world, player, events)).toBe(true);
      expect(shoot(world, player, events)).toBe(false);
    }
    player.cooldown = 0;
    expect(shoot(world, player, events)).toBe(false);
    expect(events).toEqual(
      Array.from({ length: CONFIG.magazineSize }, () => ({ type: 'shot', faction: 'player' })),
    );
  });

  it('emits applied damage once (one-hit)', () => {
    const { world, player } = arena();
    const events: SimulationEvent[] = [];
    expect(damage(world, player, events)).toBe(true);
    expect(damage(world, player, events)).toBe(false);
    expect(events).toEqual([{ type: 'damage', faction: 'player', destroyed: true }]);
    expect(world.events[0]).toContain('Disabled · p1');
  });

  it('distinguishes first bounce from second-wall removal', () => {
    const world = createEmptyWorld('solo');
    world.walls = [
      { x: 100, y: 0, w: 40, h: 200 },
      { x: 0, y: 0, w: 20, h: 200 },
    ];
    const projectile = shell();
    const events: SimulationEvent[] = [];
    advanceShell(world, projectile, 200, events);
    expect(projectile.dead).toBe(true);
    expect(events).toEqual([
      { type: 'terrain', kind: 'bounce' },
      { type: 'terrain', kind: 'wall' },
    ]);
  });

  it('emits cork contact without a bounce', () => {
    const world = createEmptyWorld('solo');
    world.corks = [{ id: 'c1', x: 100, y: 0, w: 40, h: 200, hitsRemaining: 3, destroyed: false }];
    const events: SimulationEvent[] = [];
    advanceShell(world, shell(), 100, events);
    expect(events).toEqual([{ type: 'terrain', kind: 'cork' }]);
    expect(world.corks[0]?.hitsRemaining).toBe(2);
  });

  it('returns a fresh batch per fixed step and never replays history', () => {
    const { world } = arena();
    const first = stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true }]);
    const second = stepWorld(world, CONFIG.fixedStep);
    expect(first).toEqual([{ type: 'shot', faction: 'player' }]);
    expect(second).toEqual([]);
    expect(second).not.toBe(first);
    world.state = 'paused';
    expect(stepWorld(world, CONFIG.fixedStep)).toEqual([]);
  });

  it('maps terrain contacts to distinct cues', () => {
    expect(soundForEvent({ type: 'terrain', kind: 'bounce' })).toBe('wallRicochet');
    expect(soundForEvent({ type: 'terrain', kind: 'wall' })).toBe('wallHitHard');
    expect(soundForEvent({ type: 'terrain', kind: 'bumper' })).toBe('bumperBoing');
    expect(soundForEvent({ type: 'terrain', kind: 'cork' })).toBe('corkBounce');
    expect(soundForEvent({ type: 'terrain', kind: 'corkBreak' })).toBe('corkBreak');
    expect(soundForEvent({ type: 'terrain', kind: 'shellCollision' })).toBe('shellCollision');
  });

  it('maps a Bulwark deflection onto its own cue', () => {
    expect(soundForEvent({ type: 'bumper', id: 'p1' })).toBe('bulwarkDeflect');
  });

  it('emits cork-break when the third hit destroys cork', () => {
    const world = createEmptyWorld('solo');
    world.corks = [{ id: 'c1', x: 100, y: 0, w: 40, h: 200, hitsRemaining: 1, destroyed: false }];
    const events: SimulationEvent[] = [];
    advanceShell(world, shell(), 100, events);
    expect(events).toEqual([
      { type: 'terrain', kind: 'cork' },
      { type: 'terrain', kind: 'corkBreak' },
    ]);
  });

  it('emits mine place, fuse warning and detonation events', () => {
    const { world, player } = arena();
    const placed: SimulationEvent[] = [];
    expect(altWeapon(world, player, placed)).toBe(true);
    expect(placed).toEqual([{ type: 'mine', action: 'laid', faction: 'player' }]);
    const mine = world.mines[0];
    if (mine === undefined) throw new Error('expected mine');
    mine.state = 'armed';
    mine.fuseLeft = 0.4;
    // Move the planter clear so proximity does not detonate the mine on this tick.
    player.x = 600;
    player.y = 300;
    const warning: SimulationEvent[] = [];
    updateMines(world, 0.1, warning);
    expect(warning).toContainEqual({ type: 'mine', action: 'warning', faction: 'player' });
  });

  it('emits one warning per tick interval while the fuse is in the warning window', () => {
    const { world } = arena();
    world.mines.push({
      id: 1,
      ownerId: 'p1',
      x: 120,
      y: 120,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 0.35,
      warnLeft: 0,
      dead: false,
    });
    const events: SimulationEvent[] = [];
    for (let tick = 0; tick < 6; tick += 1) {
      updateMines(world, 0.05, events);
    }
    const warnings = events.filter((event) => event.type === 'mine' && event.action === 'warning');
    expect(warnings).toHaveLength(3);
  });

  it('emits a laid event when a Prankster places a mine', () => {
    const world = createEmptyWorld('solo');
    const player = createTank('p1', 'player', 300, 300);
    const prankster = createTank('s0', 'enemy', 600, 300, 'prankster');
    prankster.mineCooldown = 0;
    prankster.ai.wait = 1;
    world.players = [player];
    world.enemies = [prankster];
    const events: SimulationEvent[] = [];

    updateEnemy(world, prankster, CONFIG.fixedStep, events);

    expect(world.mines).toHaveLength(1);
    expect(events).toContainEqual({ type: 'mine', action: 'laid', faction: 'enemy' });
  });

  it('emits an enemy telegraph when a sentry starts charging', () => {
    const world = createEmptyWorld('solo');
    const player = createTank('p1', 'player', 300, 300);
    const enemy = createTank('s0', 'enemy', 400, 300, 'sentry');
    world.players = [player];
    world.enemies = [enemy];
    const events: SimulationEvent[] = [];
    updateEnemy(world, enemy, CONFIG.fixedStep, events);
    expect(events).toEqual([{ type: 'enemy-telegraph', id: 's0' }]);
  });

  it('emits Mortar charging and cancel events', () => {
    const world = createEmptyWorld('solo');
    const player = createTank('p1', 'player', 300, 300, null, 'mortar');
    const enemy = createTank('s0', 'enemy', 800, 800, 'sentry');
    enemy.cooldown = 999;
    world.players = [player];
    world.enemies = [enemy];
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false }]);
    const press = stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true }]);
    expect(press).toContainEqual({ type: 'arc', action: 'charging', faction: 'player' });
    const cancel = stepWorld(world, CONFIG.fixedStep, [
      { x: 0, y: 0, turn: 0, fire: true, cancel: true },
    ]);
    expect(cancel).toContainEqual({ type: 'arc', action: 'canceled', faction: 'player' });
  });

  it('emits lob launch, incoming whistle and landing events', () => {
    const world = createEmptyWorld('solo');
    const enemy = createTank('l0', 'enemy', 100, 300, 'lobber');
    const target = createTank('p1', 'player', 400, 300);
    world.enemies = [enemy];
    world.players = [target];
    const launch: SimulationEvent[] = [];
    spawnPom(world, enemy, target, launch);
    expect(launch).toEqual([{ type: 'arc', action: 'launched', faction: 'enemy' }]);
    const flight: SimulationEvent[] = [];
    updatePoms(world, KINDS.lobber.flight - 0.3, flight);
    expect(flight).toContainEqual({ type: 'arc', action: 'whistle', faction: 'enemy' });
    const landing: SimulationEvent[] = [];
    updatePoms(world, 0.5, landing);
    expect(landing).toContainEqual({ type: 'arc', action: 'landed', faction: 'enemy' });
  });

  it('emits revive progress ticks and one completion event', () => {
    const world = createEmptyWorld('coop');
    const p1 = createTank('p1', 'player', 100, 100, null, 'striker');
    const p2 = createTank('p2', 'player', 130, 100, null, 'striker');
    const enemy = createTank('s0', 'enemy', 800, 800, 'sentry');
    enemy.cooldown = 999;
    p2.alive = false;
    p2.hp = 0;
    world.players = [p1, p2];
    world.enemies = [enemy];
    const events: SimulationEvent[] = [];
    const steps = Math.ceil(CONFIG.reviveHold / CONFIG.fixedStep) + 2;
    for (let i = 0; i < steps; i += 1) {
      events.push(...stepWorld(world, CONFIG.fixedStep, []));
    }
    const revives = events.filter((event) => event.type === 'revive');
    expect(revives.filter((event) => event.action === 'tick').length).toBeGreaterThan(0);
    expect(revives.filter((event) => event.action === 'complete')).toEqual([
      { type: 'revive', id: 'p2', action: 'complete' },
    ]);
  });

  it('commits defeat once when the last player and enemy die together', () => {
    const { world, player, enemy } = arena();
    player.alive = false;
    enemy.alive = false;
    const events: SimulationEvent[] = [];
    evaluateOutcome(world, events);
    evaluateOutcome(world, events);
    expect(events).toEqual([{ type: 'outcome', state: 'defeat' }]);
  });

  it('commits final completion without an additional room-clear event', () => {
    const { world, enemy } = arena();
    world.room = MAPS.length - 1;
    enemy.alive = false;
    const events: SimulationEvent[] = [];
    evaluateOutcome(world, events);
    expect(events).toEqual([{ type: 'outcome', state: 'completed' }]);
  });
});
