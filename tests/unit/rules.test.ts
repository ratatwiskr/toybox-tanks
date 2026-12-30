import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { advanceShell, damage, explodeBlast } from '../../src/sim/combat';
import {
  DEFAULT_RULES,
  EASY_MODE_ORDER,
  FRIENDLY_FIRE_ORDER,
  FRIENDLY_FREEZE_TIME,
  applyEasyMode,
  applyRulesToWorld,
  easyModeHp,
  nextEasyModeSetting,
  nextFriendlyFireMode,
} from '../../src/sim/rules';
import type { FriendlyFireMode, RuleSettings, Shell, SimulationEvent } from '../../src/sim/types';
import {
  createEmptyWorld,
  createHordeWorld,
  createTank,
  createWorld,
  stepWorld,
} from '../../src/sim/world';

const IDLE = { x: 0, y: 0, turn: 0, fire: false } as const;

function rules(friendlyFire: FriendlyFireMode): RuleSettings {
  return { friendlyFire, easyMode: ['off', 'off'] };
}

function makeShell(owner = 'p1', age = CONFIG.ownerGrace): Shell {
  return {
    id: 1,
    owner,
    faction: 'player',
    x: 80,
    y: 100,
    vx: 100,
    vy: 0,
    bounces: 0,
    maxBounces: 1,
    bumperBounces: 0,
    age,
    dead: false,
  };
}

describe('session rule options', () => {
  it('cycles friendly-fire modes and per-player easy modes from the defaults', () => {
    expect(DEFAULT_RULES).toEqual({ friendlyFire: 'on', easyMode: ['off', 'off'] });
    expect(FRIENDLY_FIRE_ORDER).toEqual(['on', 'off', 'self', 'freeze']);
    expect(EASY_MODE_ORDER).toEqual(['off', '2', '3', 'invulnerable']);

    expect(nextFriendlyFireMode('on')).toBe('off');
    expect(nextFriendlyFireMode('off')).toBe('self');
    expect(nextFriendlyFireMode('self')).toBe('freeze');
    expect(nextFriendlyFireMode('freeze')).toBe('on');

    expect(nextEasyModeSetting('off')).toBe('2');
    expect(nextEasyModeSetting('2')).toBe('3');
    expect(nextEasyModeSetting('3')).toBe('invulnerable');
    expect(nextEasyModeSetting('invulnerable')).toBe('off');

    expect(easyModeHp('off')).toBe(CONFIG.playerHealth);
    expect(easyModeHp('2')).toBe(2);
    expect(easyModeHp('3')).toBe(3);
    expect(easyModeHp('invulnerable')).toBe(CONFIG.playerHealth);
  });

  it('applies per-player easy modes on world creation', () => {
    const world = createWorld(0, 'coop', ['striker', 'striker'], {
      friendlyFire: 'on',
      easyMode: ['3', 'invulnerable'],
    });

    expect(world.players.map((player) => player.maxHp)).toEqual([3, CONFIG.playerHealth]);
    expect(world.players.map((player) => player.hp)).toEqual([3, CONFIG.playerHealth]);
    expect(world.players.map((player) => player.invulnerable)).toEqual([false, true]);
    expect(world.rules.easyMode).toEqual(['3', 'invulnerable']);
  });

  it('lets a multi-hit player survive hits with feedback and lose on the last hit', () => {
    const world = createEmptyWorld('coop');
    const tank = createTank('p1', 'player', 200, 200);
    world.players = [tank];
    applyEasyMode(tank, '3');
    const events: SimulationEvent[] = [];

    expect(tank.maxHp).toBe(3);
    expect(tank.hp).toBe(3);

    expect(damage(world, tank, events)).toBe(true);
    expect(tank.alive).toBe(true);
    expect(tank.hp).toBe(2);
    expect(tank.invuln).toBe(0);
    expect(tank.hurt).toBeGreaterThan(0);
    expect(world.effects.some((effect) => effect.type === 'spark')).toBe(true);
    expect(events).toEqual([{ type: 'damage', faction: 'player', destroyed: false }]);
    expect(world.events.some((entry) => entry.includes('HP 2'))).toBe(true);

    expect(damage(world, tank)).toBe(true);
    expect(tank.alive).toBe(true);
    expect(tank.hp).toBe(1);

    expect(damage(world, tank)).toBe(true);
    expect(tank.alive).toBe(false);
    expect(tank.hp).toBe(0);
  });

  it('keeps an invulnerable player alive with hit effects', () => {
    const world = createEmptyWorld('coop');
    const tank = createTank('p1', 'player', 200, 200);
    world.players = [tank];
    applyEasyMode(tank, 'invulnerable');
    const events: SimulationEvent[] = [];

    expect(damage(world, tank, events)).toBe(true);
    expect(damage(world, tank, events)).toBe(true);

    expect(tank.alive).toBe(true);
    expect(tank.hp).toBe(CONFIG.playerHealth);
    expect(tank.hurt).toBeGreaterThan(0);
    expect(world.effects.filter((effect) => effect.type === 'spark')).toHaveLength(2);
    expect(world.events.some((entry) => entry.includes('blocked'))).toBe(true);
    expect(events.every((event) => event.type === 'damage' && !event.destroyed)).toBe(true);
  });

  it('does not count a non-lethal hit as a horde down', () => {
    const world = createHordeWorld(0, 'coop', ['striker', 'striker'], {
      friendlyFire: 'on',
      easyMode: ['2', 'off'],
    });
    const player = world.players[0];
    if (player === undefined || world.horde === null) throw new Error('horde setup missing');

    expect(damage(world, player)).toBe(true);
    expect(player.alive).toBe(true);
    expect(world.horde.stats.playerDowns).toBe(0);

    expect(damage(world, player)).toBe(true);
    expect(player.alive).toBe(false);
    expect(world.horde.stats.playerDowns).toBe(1);
  });

  it('updates live players when Options changes rules in place', () => {
    const world = createEmptyWorld('coop');
    const p1 = createTank('p1', 'player', 100, 100);
    const p2 = createTank('p2', 'player', 200, 100);
    world.players = [p1, p2];
    applyEasyMode(p1, '3');
    p1.hp = 2;

    applyRulesToWorld(world, { friendlyFire: 'off', easyMode: ['2', 'invulnerable'] });

    expect(world.rules).toEqual({ friendlyFire: 'off', easyMode: ['2', 'invulnerable'] });
    expect(p1.maxHp).toBe(2);
    expect(p1.hp).toBe(2);
    expect(p1.alive).toBe(true);
    expect(p1.invulnerable).toBe(false);
    expect(p2.maxHp).toBe(CONFIG.playerHealth);
    expect(p2.hp).toBe(CONFIG.playerHealth);
    expect(p2.invulnerable).toBe(true);
  });
});

describe('friendly-fire options', () => {
  it('lets a player shell pass through the teammate when friendly fire is off', () => {
    const world = createEmptyWorld('coop', rules('off'));
    const shooter = createTank('p1', 'player', 100, 60);
    const partner = createTank('p2', 'player', 200, 100);
    world.players = [shooter, partner];
    const shell = makeShell('p1');

    advanceShell(world, shell, 180);

    expect(partner.alive).toBe(true);
    expect(partner.hp).toBe(CONFIG.playerHealth);
    expect(shooter.alive).toBe(true);
    expect(shell.dead).toBe(false);
  });

  it('lets a player own bounced shell pass through the shooter when friendly fire is off', () => {
    const world = createEmptyWorld('coop', rules('off'));
    const shooter = createTank('p1', 'player', 100, 100);
    world.players = [shooter];
    const shell = makeShell('p1');

    advanceShell(world, shell, 40);

    expect(shooter.alive).toBe(true);
    expect(shooter.hp).toBe(CONFIG.playerHealth);
  });

  it('redirects a teammate hit to the shooter in self-hit mode', () => {
    const world = createEmptyWorld('coop', rules('self'));
    const shooter = createTank('p1', 'player', 100, 60);
    const partner = createTank('p2', 'player', 200, 100);
    world.players = [shooter, partner];
    const shell = makeShell('p1');

    advanceShell(world, shell, 180);

    expect(partner.alive).toBe(true);
    expect(partner.hp).toBe(CONFIG.playerHealth);
    expect(shooter.alive).toBe(false);
    expect(shell.dead).toBe(true);
    expect(world.effects.some((effect) => effect.type === 'spark')).toBe(true);
  });

  it('redirects a teammate hit to a shooter freeze that blocks movement and fire', () => {
    const world = createEmptyWorld('coop', rules('freeze'));
    const shooter = createTank('p1', 'player', 100, 60);
    const partner = createTank('p2', 'player', 200, 100);
    const enemy = createTank('s0', 'enemy', 800, 400, 'sentry');
    enemy.cooldown = 999;
    world.players = [shooter, partner];
    world.enemies = [enemy];
    const shell = makeShell('p1');

    advanceShell(world, shell, 180);

    expect(partner.alive).toBe(true);
    expect(shooter.alive).toBe(true);
    expect(shooter.freeze).toBeCloseTo(FRIENDLY_FREEZE_TIME, 9);
    expect(shell.dead).toBe(true);

    const startX = shooter.x;
    stepWorld(world, CONFIG.fixedStep, [{ x: 1, y: 0, turn: 0, fire: true }, IDLE]);

    expect(shooter.x).toBe(startX);
    expect(world.shots).toBe(0);
    expect(shooter.freeze).toBeLessThan(FRIENDLY_FREEZE_TIME);

    for (let tick = 0; tick < Math.ceil(FRIENDLY_FREEZE_TIME / CONFIG.fixedStep) + 1; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, [IDLE, IDLE]);
    }
    expect(shooter.freeze).toBe(0);
    stepWorld(world, CONFIG.fixedStep, [{ x: 1, y: 0, turn: 0, fire: false }, IDLE]);
    expect(shooter.x).toBeGreaterThan(startX);
  });

  it('protects teammates from blasts when friendly fire is off but still hurts enemies', () => {
    const world = createEmptyWorld('coop', rules('off'));
    const owner = createTank('p1', 'player', 100, 100);
    const partner = createTank('p2', 'player', 120, 100);
    const enemy = createTank('s0', 'enemy', 100, 120, 'sentry');
    world.players = [owner, partner];
    world.enemies = [enemy];

    explodeBlast(world, {
      x: 100,
      y: 100,
      radius: 50,
      corkRadius: 40,
      faction: 'player',
      ownerId: owner.id,
      source: 'mine',
    });

    expect(owner.alive).toBe(true);
    expect(partner.alive).toBe(true);
    expect(enemy.alive).toBe(false);
  });

  it('redirects a friendly blast to the owner in self-hit mode', () => {
    const world = createEmptyWorld('coop', rules('self'));
    const owner = createTank('p1', 'player', 400, 400);
    const partner = createTank('p2', 'player', 120, 100);
    const enemy = createTank('s0', 'enemy', 500, 500, 'sentry');
    world.players = [owner, partner];
    world.enemies = [enemy];

    explodeBlast(world, {
      x: 100,
      y: 100,
      radius: 50,
      corkRadius: 40,
      faction: 'player',
      ownerId: owner.id,
      source: 'mine',
    });

    expect(partner.alive).toBe(true);
    expect(owner.alive).toBe(false);
    expect(enemy.alive).toBe(true);
  });

  it('redirects a friendly blast to a shooter freeze in freeze mode', () => {
    const world = createEmptyWorld('coop', rules('freeze'));
    const owner = createTank('p1', 'player', 400, 400);
    const partner = createTank('p2', 'player', 120, 100);
    const enemy = createTank('s0', 'enemy', 500, 500, 'sentry');
    world.players = [owner, partner];
    world.enemies = [enemy];

    explodeBlast(world, {
      x: 100,
      y: 100,
      radius: 50,
      corkRadius: 40,
      faction: 'player',
      ownerId: owner.id,
      source: 'mine',
    });

    expect(partner.alive).toBe(true);
    expect(owner.alive).toBe(true);
    expect(owner.freeze).toBeCloseTo(FRIENDLY_FREEZE_TIME, 9);
    expect(enemy.alive).toBe(true);
  });

  it('keeps the default friendly-fire behavior lethal to partners', () => {
    const world = createEmptyWorld('coop');
    const shooter = createTank('p1', 'player', 100, 60);
    const partner = createTank('p2', 'player', 200, 100);
    world.players = [shooter, partner];

    advanceShell(world, makeShell('p1'), 180);

    expect(partner.alive).toBe(false);
    expect(shooter.alive).toBe(true);
  });
});
