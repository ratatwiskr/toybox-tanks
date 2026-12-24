import { describe, expect, it } from 'vitest';

import { AIM_LINE_SHOTS, CONFIG } from '../../src/config';
import { launchArc, layMine } from '../../src/sim/combat';
import { MAPS } from '../../src/sim/maps';
import {
  canTriggerSharedRetry,
  createEmptyWorld,
  createTank,
  createWorld,
  damage,
  evaluateOutcome,
  shoot,
  stepWorld,
} from '../../src/sim/world';

describe('world creation', () => {
  it('creates two players and sentries for co-op room one', () => {
    const world = createWorld(0, 'coop');

    expect(world.state).toBe('playing');
    expect(world.time).toBe(0);
    expect(world.room).toBe(0);
    expect(world.players.map((player) => player.id)).toEqual(['p1', 'p2']);
    expect(world.enemies).toHaveLength(MAPS[0]?.expectedEnemies ?? 0);
    expect(world.walls.length).toBeGreaterThan(0);
    expect(world.players.every((player) => player.hp === CONFIG.playerHealth)).toBe(true);
    expect(world.players.every((player) => player.ammo === CONFIG.magazineSize)).toBe(true);
    expect(world.players.every((player) => player.alive)).toBe(true);
    expect(world.effects).toEqual([]);
    expect(world.events).toHaveLength(1);
  });

  it('creates exactly one player in solo mode', () => {
    const world = createWorld(0, 'solo');

    expect(world.mode).toBe('solo');
    expect(world.players).toHaveLength(1);
    expect(world.players[0]?.id).toBe('p1');
  });

  it('defaults players to Striker with neutral gesture and mine state', () => {
    const world = createWorld(0, 'coop');

    expect(world.players.map((player) => player.chassis)).toEqual(['striker', 'striker']);
    expect(world.players.every((player) => player.mines === 1)).toBe(true);
    expect(world.players.every((player) => player.fireHeld === null)).toBe(true);
    expect(world.players.every((player) => player.firePrev)).toBe(true);
    expect(world.enemies.every((enemy) => enemy.chassis === null)).toBe(true);
  });

  it('assigns explicit loadouts by player slot and ignores the second in solo', () => {
    const coop = createWorld(0, 'coop', ['mortar', 'striker']);
    expect(coop.players.map((player) => player.chassis)).toEqual(['mortar', 'striker']);

    const solo = createWorld(0, 'solo', ['striker', 'mortar']);
    expect(solo.players.map((player) => player.chassis)).toEqual(['striker']);
  });

  it('rejects unknown rooms and exposes an empty error world helper', () => {
    const unknownRoom = MAPS.length;
    expect(() => createWorld(unknownRoom, 'coop')).toThrow(`Unknown room ${String(unknownRoom)}`);

    const empty = createEmptyWorld('solo');
    expect(empty.players).toEqual([]);
    expect(empty.enemies).toEqual([]);
    expect(empty.walls).toEqual([]);
    expect(empty.effects).toEqual([]);
    expect(empty.events).toEqual([]);
  });
});

describe('simulation', () => {
  it('moves a player with normalized input and preserves aim when turn is released', () => {
    const world = createWorld(0, 'coop');
    const player = world.players[0];
    if (player === undefined) {
      throw new Error('Player missing');
    }

    const startX = player.x;
    const startY = player.y;
    stepWorld(world, CONFIG.fixedStep, [{ x: 1, y: 0, turn: 0, fire: false }]);
    expect(player.x).toBeGreaterThan(startX);
    expect(player.y).toBeCloseTo(startY, 8);

    const angle = player.angle;
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 1, fire: false }]);
    expect(player.angle).toBeGreaterThan(angle);

    const turned = player.angle;
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false }]);
    expect(player.angle).toBeCloseTo(turned, 10);
  });

  it('snaps absolute aim commands instantly and keeps keyboard turn rate-limited', () => {
    const world = createWorld(0, 'coop');
    const player = world.players[0];
    if (player === undefined) {
      throw new Error('Player missing');
    }

    const turned = player.angle;
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 1, fire: false }]);
    expect(player.angle).toBeCloseTo(turned + CONFIG.turretRotationSpeed * CONFIG.fixedStep, 10);

    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim: Math.PI }]);
    expect(player.angle).toBe(Math.PI);

    // Release keeps the last actual angle.
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false }]);
    expect(player.angle).toBe(Math.PI);
  });

  it('blocks tanks at walls', () => {
    const world = createWorld(0, 'coop');
    const player = world.players[0];
    if (player === undefined) {
      throw new Error('Player missing');
    }

    for (let tick = 0; tick < 600; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, [{ x: -1, y: 0, turn: 0, fire: false }]);
    }

    expect(player.x).toBeGreaterThanOrEqual(CONFIG.tile + CONFIG.tankRadius - 0.01);
  });

  it('fires, respects cooldown, and uses magazine (no active-shell cap)', () => {
    const world = createWorld(0, 'coop');
    const player = world.players[0];
    if (player === undefined) {
      throw new Error('Player missing');
    }

    player.cooldown = 0;
    player.ammo = CONFIG.magazineSize;
    expect(shoot(world, player)).toBe(true);
    expect(player.ammo).toBe(CONFIG.magazineSize - 1);
    expect(shoot(world, player)).toBe(false); // cooldown

    player.cooldown = 0;
    expect(shoot(world, player)).toBe(true);
    expect(player.ammo).toBe(0);
    player.cooldown = 0;
    expect(shoot(world, player)).toBe(false); // empty magazine
  });

  it('spends one aim-guide shot per successful player shot and arc, then resets per room', () => {
    const world = createWorld(0, 'solo');
    const player = world.players[0];
    if (player === undefined) {
      throw new Error('Player missing');
    }
    expect(player.aimLineShots).toBe(AIM_LINE_SHOTS);
    player.ammo = CONFIG.magazineSize;
    player.cooldown = 0;
    expect(shoot(world, player)).toBe(true);
    expect(player.aimLineShots).toBe(AIM_LINE_SHOTS - 1);
    expect(shoot(world, player)).toBe(false);
    expect(player.aimLineShots).toBe(AIM_LINE_SHOTS - 1);
    player.cooldown = 0;
    expect(shoot(world, player)).toBe(true);
    expect(player.aimLineShots).toBe(AIM_LINE_SHOTS - 2);

    const mortarWorld = createEmptyWorld('solo');
    const mortar = createTank('p1', 'player', 200, 200, null, 'mortar');
    mortar.angle = 0;
    mortarWorld.players = [mortar];
    mortarWorld.enemies = [createTank('s0', 'enemy', 800, 800, 'sentry')];
    expect(launchArc(mortarWorld, mortar, 0.2)).toBe(true);
    expect(mortar.aimLineShots).toBe(AIM_LINE_SHOTS - 1);
    expect(createWorld(0, 'solo').players[0]?.aimLineShots).toBe(AIM_LINE_SHOTS);
  });

  it('recharges magazine per shell over time', () => {
    const world = createEmptyWorld('solo');
    const player = createTank('p1', 'player', 200, 200);
    const enemy = createTank('s0', 'enemy', 800, 800, 'sentry');
    enemy.cooldown = 999;
    player.ammo = 0;
    player.ammoRecharge = 0;
    world.players = [player];
    world.enemies = [enemy];

    stepWorld(world, CONFIG.shellRechargeTime - 0.01);
    expect(player.ammo).toBe(0);
    stepWorld(world, 0.02);
    expect(player.ammo).toBe(1);
    expect(player.ammoRecharge).toBeCloseTo(0.01, 5);

    stepWorld(world, CONFIG.shellRechargeTime);
    expect(player.ammo).toBe(CONFIG.magazineSize);
  });

  it('applies damage and death without granting post-hit invulnerability', () => {
    const world = createWorld(0, 'coop');
    const player = world.players[0];
    if (player === undefined) {
      throw new Error('Player missing');
    }

    expect(damage(world, player)).toBe(true);
    expect(player.hp).toBe(0);
    expect(player.alive).toBe(false);
    expect(player.invuln).toBe(0);
  });

  it('lets player shells damage the partner in the line of fire', () => {
    const world = createEmptyWorld('coop');
    const shooter = createTank('p1', 'player', 100, 300);
    const ally = createTank('p2', 'player', 220, 300);
    shooter.angle = 0;
    const enemy = createTank('s0', 'enemy', 900, 300);
    enemy.cooldown = 999;
    world.players = [shooter, ally];
    world.enemies = [enemy];

    expect(shoot(world, shooter)).toBe(true);
    for (let tick = 0; tick < 60; tick += 1) {
      stepWorld(world, CONFIG.fixedStep);
    }

    expect(ally.alive).toBe(false);
    expect(shooter.alive).toBe(true);
    expect(enemy.alive).toBe(true);
  });

  it('lets enemy shells damage another enemy in the line of fire', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 900, 300);
    const shooter = createTank('s0', 'enemy', 300, 300);
    shooter.angle = Math.PI;
    const ally = createTank('s1', 'enemy', 180, 300, 'bruiser');
    shooter.cooldown = 0;
    ally.cooldown = 999;
    world.players = [player];
    world.enemies = [shooter, ally];

    expect(shoot(world, shooter)).toBe(true);
    for (let tick = 0; tick < 60; tick += 1) {
      stepWorld(world, CONFIG.fixedStep);
    }

    expect(ally.alive).toBe(false);
    expect(player.alive).toBe(true);
  });

  it('commits defeat before victory in a simultaneous terminal state', () => {
    const world = createWorld(0, 'coop');
    for (const player of world.players) {
      player.alive = false;
    }
    for (const enemy of world.enemies) {
      enemy.alive = false;
    }
    world.shells.push({
      id: 1,
      owner: 'p1',
      faction: 'player',
      x: 100,
      y: 100,
      vx: 100,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 0,
      dead: false,
    });

    evaluateOutcome(world);
    expect(world.state).toBe('defeat');
    expect(world.shells).toHaveLength(0);
  });

  it('commits defeat priority through a real step as well', () => {
    const world = createWorld(0, 'coop');
    for (const player of world.players) {
      player.alive = false;
    }
    for (const enemy of world.enemies) {
      enemy.alive = false;
    }

    stepWorld(world, CONFIG.fixedStep);

    expect(world.state).toBe('defeat');
    expect(world.shells).toHaveLength(0);
  });

  it('freezes the final defeat state across later steps for review', () => {
    const world = createWorld(0, 'coop');
    const failingPlayer = world.players[1];
    if (failingPlayer === undefined) {
      throw new Error('Player missing');
    }
    failingPlayer.alive = false;
    failingPlayer.hp = 0;
    for (const player of world.players) {
      player.alive = false;
      player.hp = 0;
    }
    world.effects.push({ x: 300, y: 300, type: 'explosion', age: 0.12, life: 0.38, seed: 1.5 });
    evaluateOutcome(world);
    const before = JSON.stringify({
      time: world.time,
      state: world.state,
      players: world.players.map((player) => ({
        x: player.x,
        y: player.y,
        angle: player.angle,
        alive: player.alive,
      })),
      enemies: world.enemies.map((enemy) => ({ x: enemy.x, y: enemy.y, angle: enemy.angle })),
      effects: world.effects,
    });

    for (let tick = 0; tick < 30; tick += 1) {
      expect(stepWorld(world, CONFIG.fixedStep, [])).toEqual([]);
    }

    expect(world.state).toBe('defeat');
    expect(
      JSON.stringify({
        time: world.time,
        state: world.state,
        players: world.players.map((player) => ({
          x: player.x,
          y: player.y,
          angle: player.angle,
          alive: player.alive,
        })),
        enemies: world.enemies.map((enemy) => ({ x: enemy.x, y: enemy.y, angle: enemy.angle })),
        effects: world.effects,
      }),
    ).toBe(before);
  });

  it('lets one survivor clear and removes every combat shell', () => {
    const world = createWorld(0, 'coop');
    const survivor = world.players[0];
    if (survivor === undefined) {
      throw new Error('Player missing');
    }
    survivor.alive = false;
    survivor.hp = 0;
    for (const enemy of world.enemies) {
      enemy.alive = false;
    }
    world.shells.push({
      id: 1,
      owner: 'p2',
      faction: 'player',
      x: 100,
      y: 100,
      vx: 100,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 0,
      dead: false,
    });

    evaluateOutcome(world);

    expect(world.state).toBe('cleared');
    expect(world.shells).toHaveLength(0);
    expect(world.players[1]?.alive).toBe(true);
  });

  it('shared retry is allowed during play, defeat, and cleared', () => {
    expect(canTriggerSharedRetry({ state: 'playing' })).toBe(true);
    expect(canTriggerSharedRetry({ state: 'defeat' })).toBe(true);
    expect(canTriggerSharedRetry({ state: 'cleared' })).toBe(true);
    expect(canTriggerSharedRetry({ state: 'menu' })).toBe(false);
  });
});

describe('simulation reset invariants', () => {
  it('restarting a room gives a fresh world (ids/timers/effects/mines)', () => {
    const world = createWorld(0, 'coop');
    const player = world.players[0];
    if (!player) throw new Error('missing');
    player.ammo = 0;
    player.ammoRecharge = 0.7;
    player.cooldown = 0.2;
    player.hurt = 0.1;
    player.track = 99;
    player.fireHeld = 0.4;
    player.firePrev = false;
    world.time = 12;
    world.shots = 5;
    world.bounces = 2;
    world.nextShell = 9;
    world.nextMine = 3;
    world.nextPom = 7;
    world.poms.push({
      id: 7,
      kind: 'arc',
      faction: 'player',
      ownerId: 'p1',
      sx: 10,
      sy: 10,
      x: 10,
      y: 10,
      tx: 100,
      ty: 100,
      flight: 1,
      life: 1,
      blast: 46,
      dead: false,
    });
    world.shells.push({
      id: 9,
      owner: 'p1',
      faction: 'player',
      x: 1,
      y: 1,
      vx: 1,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 0,
      dead: false,
    });
    layMine(world, player, 120, 120);
    world.effects.push({ x: 1, y: 1, type: 'spark', age: 0, life: 1, seed: 1 });

    const fresh = createWorld(0, 'coop');
    expect(fresh.time).toBe(0);
    expect(fresh.shots).toBe(0);
    expect(fresh.bounces).toBe(0);
    expect(fresh.nextShell).toBe(0);
    expect(fresh.nextMine).toBe(0);
    expect(fresh.nextPom).toBe(0);
    expect(fresh.shells).toEqual([]);
    expect(fresh.mines).toEqual([]);
    expect(fresh.poms).toEqual([]);
    expect(fresh.effects).toEqual([]);
    expect(fresh.players[0]?.ammo).toBe(CONFIG.magazineSize);
    expect(fresh.players[0]?.ammoRecharge).toBe(0);
    expect(fresh.players[0]?.cooldown).toBe(0);
    expect(fresh.players[0]?.hurt).toBe(0);
    expect(fresh.players[0]?.track).toBe(0);
    expect(fresh.players[0]?.fireHeld).toBeNull();
    expect(fresh.players[0]?.firePrev).toBe(true);
  });
});
