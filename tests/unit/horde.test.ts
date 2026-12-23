import { describe, expect, it } from 'vitest';

import { soundForEvent } from '../../src/audio/events';
import { CONFIG } from '../../src/config';
import { hudDisabledStatus } from '../../src/presentation/hud-model';
import {
  hordeHudModel,
  hordeSummaryMarkup,
  sessionBestTransition,
  waveCompositionMarkup,
} from '../../src/presentation/horde-hud';
import { moveTank, separateTanks } from '../../src/sim/collision';
import { damage, explodeBlast, makeMine } from '../../src/sim/combat';
import { updatePoms } from '../../src/sim/poms';
import {
  advanceHordeDirector,
  gateCountForWave,
  HORDE,
  planHordeWave,
  waveComposition,
  type HordeSpawnFactory,
} from '../../src/sim/horde';
import { cellOf, passable } from '../../src/sim/nav';
import type { Command, SimulationEvent, Tank, World } from '../../src/sim/types';
import {
  createEmptyWorld,
  createHordeWorld,
  createTank,
  discardGestures,
  reviveCandidate,
  stepWorld,
} from '../../src/sim/world';

const STAY: Command = { x: 0, y: 0, turn: 0, fire: false };
const FIRE: Command = { x: 0, y: 0, turn: 0, fire: true };
const ALT: Command = { x: 0, y: 0, turn: 0, fire: false, alt: true };

function stay(world: World): Command[] {
  return world.players.map(() => ({ ...STAY }));
}

function stepUntil(
  world: World,
  done: (world: World) => boolean,
  maxTicks: number,
  commands?: (world: World) => readonly Command[],
): void {
  for (let tick = 0; tick < maxTicks && !done(world); tick += 1) {
    stepWorld(world, CONFIG.fixedStep, commands?.(world) ?? stay(world));
  }
}

function snapshotForCompare(world: World): string {
  return JSON.stringify({
    time: world.time,
    state: world.state,
    rngState: world.rngState,
    shots: world.shots,
    players: world.players.map((tank) => ({
      id: tank.id,
      x: tank.x,
      y: tank.y,
      alive: tank.alive,
      ammo: tank.ammo,
    })),
    enemies: world.enemies.map((tank) => ({ id: tank.id, x: tank.x, y: tank.y, kind: tank.kind })),
    horde: world.horde,
    corks: world.corks.map((cork) => ({
      id: cork.id,
      hitsRemaining: cork.hitsRemaining,
      destroyed: cork.destroyed,
    })),
  });
}

describe('horde wave director', () => {
  it('is deterministic and resets its RNG for the same arena', () => {
    const a = createHordeWorld(0, 'coop');
    const b = createHordeWorld(0, 'coop');
    expect(a.runKind).toBe('horde');
    expect(a.gates).toEqual(b.gates);
    expect(a.rngState).toBe(b.rngState);

    expect(planHordeWave(a, 6)).toEqual(planHordeWave(b, 6));
    expect(a.rngState).toBe(b.rngState);

    const ca = createHordeWorld(0, 'coop');
    const cb = createHordeWorld(0, 'coop');
    for (let tick = 0; tick < 720; tick += 1) {
      stepWorld(ca, CONFIG.fixedStep, stay(ca));
      stepWorld(cb, CONFIG.fixedStep, stay(cb));
    }
    expect(snapshotForCompare(ca)).toBe(snapshotForCompare(cb));
  });

  it('escalates counts, unlocks, gates, and mixed bursts without HP scaling', () => {
    expect(gateCountForWave(1)).toBe(2);
    expect(gateCountForWave(3)).toBe(2);
    expect(gateCountForWave(7)).toBe(3);
    expect(gateCountForWave(10)).toBe(4);

    const total = (wave: number): number =>
      waveComposition(wave).reduce((sum, group) => sum + group.count, 0);
    expect(total(1)).toBe(3);
    expect(total(10)).toBeGreaterThan(total(2));
    expect(waveComposition(1).map((group) => group.kind)).toEqual(['roamer']);
    expect(waveComposition(3).map((group) => group.kind)).toContain('sentry');
    expect(waveComposition(3).map((group) => group.kind)).toContain('bruiser');
    expect(waveComposition(5).map((group) => group.kind)).toContain('lobber');
    expect(waveComposition(7).map((group) => group.kind)).toContain('prankster');
    for (const wave of [1, 5, 10, 25, 100]) {
      expect(total(wave)).toBeLessThanOrEqual(HORDE.maxQueue);
    }

    const mixed = planHordeWave(createHordeWorld(0, 'coop'), 8);
    const uniqueKinds = new Set(mixed.queue.map((spawn) => spawn.kind));
    expect(uniqueKinds.size).toBeGreaterThan(2);
    expect(mixed.queue.some((spawn) => spawn.delay === 0.18)).toBe(true);
    expect(mixed.queue.every((spawn) => mixed.gates.includes(spawn.gateId))).toBe(true);
    expect(mixed.gates.length).toBeLessThanOrEqual(createHordeWorld(0, 'coop').gates.length);
    const gatesWorld = createHordeWorld(0, 'coop');
    const lateGateCounts = new Set<number>();
    for (const wave of [10, 11, 12, 13]) {
      lateGateCounts.add(planHordeWave(gatesWorld, wave).gates.length);
    }
    expect(lateGateCounts.has(3)).toBe(true);
    expect(lateGateCounts.has(4)).toBe(true);
  });

  it('walks intermission, gate telegraph, spawning, and fighting in order', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    if (horde === null) throw new Error('Missing horde state');

    expect(horde.phase).toBe('intermission');
    const events: SimulationEvent[] = [];
    advanceHordeDirector(world, HORDE.intermission, events);
    expect(horde.phase).toBe('gate-telegraph');
    expect(events).toContainEqual({ type: 'gate-warning', wave: 1 });
    expect(horde.activeGates).toHaveLength(2);
    expect(horde.queue).toHaveLength(3);
    expect(horde.telegraphLeft).toBe(HORDE.telegraph);

    stepUntil(world, (current) => current.horde?.phase === 'spawning', 400);
    expect(world.horde?.phase).toBe('spawning');
    const started = world.events.some((line) => line.includes('Wave 1 started'));
    expect(started).toBe(true);

    stepUntil(world, (current) => current.horde?.phase === 'fighting', 400);
    expect(world.horde?.phase).toBe('fighting');
    expect(world.enemies.length).toBe(3);
    for (const enemy of world.enemies) {
      expect(passable(world, cellOf(enemy.x, enemy.y))).toBe(true);
    }
  });

  it('keeps the active enemy cap and continues spawning when one dies', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    if (horde === null) throw new Error('Missing horde state');
    horde.phase = 'spawning';
    horde.activeGates = world.gates.map((gate) => gate.id);
    horde.queue = Array.from({ length: 20 }, (_, index) => ({
      kind: index % 2 === 0 ? 'roamer' : 'sentry',
      gateId: world.gates[index % world.gates.length]?.id ?? 'north',
      delay: 0,
    }));
    horde.waveEnemyIds = [];
    horde.spawned = 0;
    horde.alive = 0;
    horde.destroyed = 0;

    const factory: HordeSpawnFactory = (current, kind, gate, id) => {
      const enemy = createTank(id, 'enemy', gate.entryX, gate.entryY, kind);
      // Move spawned tanks away from gate entries so only the cap is under test.
      enemy.x = 420 + current.enemies.length * 12;
      enemy.y = 300;
      current.enemies.push(enemy);
      return enemy;
    };

    for (let tick = 0; tick < 60; tick += 1) {
      advanceHordeDirector(world, CONFIG.fixedStep, [], factory);
    }
    expect(world.enemies).toHaveLength(HORDE.activeCap);
    expect(horde.spawned).toBe(HORDE.activeCap);
    expect(horde.queue).toHaveLength(20 - HORDE.activeCap);

    const victim = world.enemies[0];
    if (victim === undefined) throw new Error('Missing enemy');
    victim.alive = false;
    advanceHordeDirector(world, CONFIG.fixedStep, [], factory);
    expect(world.enemies).toHaveLength(HORDE.activeCap + 1);
    expect(horde.spawned).toBe(HORDE.activeCap + 1);
  });

  it('waits for an occupied gate, then falls back without ever spawning in solid terrain', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const gate = world.gates[0];
    const blocker = world.players[0];
    if (horde === null || gate === undefined || blocker === undefined) {
      throw new Error('Missing horde fixture');
    }
    horde.phase = 'spawning';
    horde.activeGates = [gate.id];
    horde.queue = [{ kind: 'roamer', gateId: gate.id, delay: 0 }];
    horde.waveEnemyIds = [];
    horde.spawned = 0;
    horde.alive = 0;
    blocker.alive = true;
    blocker.x = gate.entryX;
    blocker.y = gate.entryY;

    let spawns = 0;
    const factory: HordeSpawnFactory = (current, kind, spawnGate, id) => {
      spawns += 1;
      const enemy = createTank(id, 'enemy', spawnGate.entryX, spawnGate.entryY, kind);
      current.enemies.push(enemy);
      return enemy;
    };

    advanceHordeDirector(world, 0.5, [], factory);
    expect(spawns).toBe(0);
    expect(horde.queue).toHaveLength(1);
    advanceHordeDirector(world, 0.5, [], factory);
    expect(spawns).toBe(0);
    advanceHordeDirector(world, HORDE.spawnWaitMax, [], factory);
    expect(spawns).toBe(1);
    expect(horde.queue).toHaveLength(0);

    const blocked = {
      ...gate,
      id: 'blocked',
      entryX: CONFIG.tile / 2,
      entryY: CONFIG.tile / 2,
    };
    const solidWorld = createHordeWorld(0, 'coop');
    const solidHorde = solidWorld.horde;
    if (solidHorde === null) throw new Error('Missing solid-world horde state');
    solidWorld.gates = [blocked];
    solidHorde.phase = 'spawning';
    solidHorde.activeGates = ['blocked'];
    solidHorde.queue = [{ kind: 'roamer', gateId: 'blocked', delay: 0 }];
    solidHorde.waveEnemyIds = [];
    solidHorde.spawned = 0;
    solidHorde.alive = 0;
    const solidEnemies: Tank[] = [];
    const solidFactory: HordeSpawnFactory = (current, kind, spawnGate, id) => {
      const enemy = createTank(id, 'enemy', spawnGate.entryX, spawnGate.entryY, kind);
      current.enemies.push(enemy);
      solidEnemies.push(enemy);
      return enemy;
    };
    for (let tick = 0; tick < 20; tick += 1) {
      advanceHordeDirector(solidWorld, CONFIG.fixedStep, [], solidFactory);
    }
    expect(solidEnemies).toHaveLength(0);
    expect(solidHorde.queue).toHaveLength(1);
  });
});

describe('horde spawn spread and vehicle collision', () => {
  it('spreads spawns across multiple gates in short bursts', () => {
    const world = createHordeWorld(0, 'coop');
    const early = planHordeWave(world, 1);
    expect(early.gates.length).toBe(2);
    expect(early.queue[0]?.gateId).not.toBe(early.queue[1]?.gateId);
    expect(early.queue[1]?.delay).toBeLessThanOrEqual(0.2);
    expect(new Set(early.queue.map((spawn) => spawn.gateId)).size).toBeGreaterThan(1);

    const mid = planHordeWave(world, 4);
    const counts = new Map<string, number>();
    for (const spawn of mid.queue) {
      counts.set(spawn.gateId, (counts.get(spawn.gateId) ?? 0) + 1);
    }
    expect(Math.max(...counts.values()) - Math.min(...counts.values())).toBeLessThanOrEqual(1);
  });

  it('pushes overlapping horde tanks apart without damage', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    if (horde === null) throw new Error('Missing horde state');
    horde.phase = 'fighting';
    horde.queue = [];
    const a = createTank('e1', 'enemy', 400, 270, 'sentry');
    const b = createTank('e2', 'enemy', 406, 270, 'sentry');
    a.cooldown = 999;
    b.cooldown = 999;
    world.enemies = [a, b];
    horde.waveEnemyIds = [a.id, b.id];

    separateTanks(world);

    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r - 1e-6);
    expect(a.x).toBeLessThan(400);
    expect(b.x).toBeGreaterThan(406);
    expect(a.alive && b.alive).toBe(true);
    expect(a.hp).toBe(a.maxHp);
    expect(b.hp).toBe(b.maxHp);
  });

  it('pushes a parked horde tank when a player drives into it', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const player = world.players[0];
    if (horde === null || player === undefined) throw new Error('Missing horde fixture');
    horde.phase = 'fighting';
    horde.queue = [];
    player.x = 400;
    player.y = 270;
    const enemy = createTank('e1', 'enemy', 430, 270, 'sentry');
    enemy.cooldown = 999;
    world.enemies = [enemy];
    horde.waveEnemyIds = [enemy.id];

    moveTank(world, player, 40, 0);

    expect(Math.hypot(player.x - enemy.x, player.y - enemy.y)).toBeGreaterThanOrEqual(
      player.r + enemy.r - 1e-6,
    );
    expect(player.x).toBeGreaterThan(400);
    expect(enemy.x).toBeGreaterThan(430);
    expect(player.alive && enemy.alive).toBe(true);
    expect(player.hp).toBe(player.maxHp);
    expect(enemy.hp).toBe(enemy.maxHp);
  });

  it('clears a horde sentry away from its gate entry', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const gate = world.gates[0];
    if (horde === null || gate === undefined) throw new Error('Missing horde fixture');
    horde.phase = 'fighting';
    horde.queue = [];
    const sentry = createTank('e1', 'enemy', gate.entryX, gate.entryY, 'sentry');
    sentry.cooldown = 999;
    world.enemies = [sentry];
    horde.waveEnemyIds = [sentry.id];

    for (let tick = 0; tick < 240; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, stay(world));
    }

    const dist = Math.hypot(sentry.x - gate.entryX, sentry.y - gate.entryY);
    expect(dist).toBeGreaterThan(HORDE.entryClearance + sentry.r);
    expect(sentry.alive).toBe(true);
  });

  it('holds campaign enemy fire while an ally blocks the line to the player', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 300, 270);
    player.cooldown = 999;
    const shooter = createTank('e1', 'enemy', 460, 270, 'sentry');
    const ally = createTank('e2', 'enemy', 380, 270, 'sentry');
    shooter.cooldown = 0;
    ally.cooldown = 999;
    world.players = [player];
    world.enemies = [shooter, ally];

    for (let tick = 0; tick < 120; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, stay(world));
    }
    expect(world.shots).toBe(0);
    expect(ally.alive).toBe(true);

    ally.y = 400;
    for (let tick = 0; tick < 180 && world.shots === 0; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, stay(world));
    }
    expect(world.shots).toBeGreaterThan(0);
  });

  it('holds enemy fire while an ally blocks the line to the player', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const player = world.players[0];
    if (horde === null || player === undefined) throw new Error('Missing horde fixture');
    horde.phase = 'fighting';
    horde.queue = [];
    player.x = 300;
    player.y = 270;
    const shooter = createTank('e1', 'enemy', 460, 270, 'sentry');
    const ally = createTank('e2', 'enemy', 380, 270, 'sentry');
    shooter.cooldown = 0;
    ally.cooldown = 999;
    world.enemies = [shooter, ally];
    horde.waveEnemyIds = [shooter.id, ally.id];

    for (let tick = 0; tick < 120; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, stay(world));
    }
    expect(world.shots).toBe(0);
    expect(ally.alive).toBe(true);

    ally.y = 400;
    for (let tick = 0; tick < 180 && world.shots === 0; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, stay(world));
    }
    expect(world.shots).toBeGreaterThan(0);
  });
});

describe('horde wave clear, revival, and defeat', () => {
  it('clears only when the queue is empty and every wave enemy is dead', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    if (horde === null) throw new Error('Missing horde state');
    const gate = world.gates[0];
    if (gate === undefined) throw new Error('Missing gate');

    horde.phase = 'spawning';
    horde.queue = [{ kind: 'roamer', gateId: gate.id, delay: 99 }];
    horde.waveEnemyIds = [];
    stepWorld(world, CONFIG.fixedStep, stay(world));
    expect(world.state).toBe('playing');
    expect(world.horde?.wave).toBe(1);
    expect(world.horde?.phase).toBe('spawning');

    const enemy = createTank('e1', 'enemy', gate.entryX, gate.entryY, 'roamer');
    enemy.cooldown = 999;
    world.enemies = [enemy];
    horde.queue = [];
    horde.waveEnemyIds = ['e1'];
    stepWorld(world, CONFIG.fixedStep, stay(world));
    expect(world.horde?.phase).toBe('fighting');
    expect(world.horde?.wave).toBe(1);

    world.shells.push({
      id: 99,
      owner: 'p1',
      faction: 'player',
      x: 400,
      y: 300,
      vx: 0,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 0,
      dead: false,
    });
    enemy.alive = false;
    enemy.hp = 0;
    const events = stepWorld(world, CONFIG.fixedStep, stay(world));
    expect(events).toContainEqual({ type: 'wave-clear', wave: 1 });
    expect(world.state).toBe('playing');
    expect(world.horde?.phase).toBe('intermission');
    expect(world.horde?.wave).toBe(2);
    expect(world.horde?.stats.wavesCleared).toBe(1);
    expect(world.horde?.stats.wavesReached).toBe(2);
    expect(world.horde?.queue).toEqual([]);
    expect(world.horde?.waveEnemyIds).toEqual([]);
    expect(world.shells).toHaveLength(0);
    expect(world.enemies).toHaveLength(0);
    expect(world.horde?.intermissionLeft).toBeCloseTo(HORDE.intermission, 5);
  });

  it('lets same-step defeat win over a wave clear', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    if (horde === null) throw new Error('Missing horde state');
    const gate = world.gates[0];
    if (gate === undefined) throw new Error('Missing gate');
    horde.phase = 'fighting';
    horde.queue = [];
    horde.wave = 3;
    const enemy = createTank('e1', 'enemy', gate.entryX, gate.entryY, 'roamer');
    enemy.alive = false;
    enemy.hp = 0;
    world.enemies = [enemy];
    horde.waveEnemyIds = ['e1'];
    for (const player of world.players) {
      player.alive = false;
      player.hp = 0;
    }

    const events = stepWorld(world, CONFIG.fixedStep, stay(world));
    expect(world.state).toBe('defeat');
    expect(world.horde?.wave).toBe(3);
    expect(world.horde?.phase).toBe('fighting');
    expect(world.horde?.stats.wavesCleared).toBe(0);
    expect(events.some((event) => event.type === 'wave-clear')).toBe(false);
    expect(events.some((event) => event.type === 'outcome' && event.state === 'defeat')).toBe(true);
  });

  it('revives exactly one downed co-op teammate at wave clear, without spending campaign revive', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const [alive, dead] = world.players;
    if (horde === null || alive === undefined || dead === undefined) {
      throw new Error('Missing horde fixture');
    }
    dead.alive = false;
    dead.hp = 0;
    dead.ammo = 0;
    horde.phase = 'fighting';
    horde.queue = [];
    horde.waveEnemyIds = [];
    horde.stats.enemiesDestroyed = 4;
    horde.stats.playerDowns = 1;

    const events = stepWorld(world, CONFIG.fixedStep, stay(world));
    expect(world.state).toBe('playing');
    expect(dead.alive).toBe(true);
    expect(dead.hp).toBe(dead.maxHp);
    expect(dead.invuln).toBeGreaterThan(CONFIG.reviveProtection - 0.05);
    expect(dead.ammo).toBeGreaterThan(0);
    expect(world.reviveUsed).toBe(false);
    expect(world.horde?.stats.waveRevives).toBe(1);
    expect(world.horde?.wave).toBe(2);
    expect(world.horde?.phase).toBe('intermission');
    expect(events).toContainEqual({ type: 'wave-revive', id: 'p2' });
    expect(reviveCandidate(world)).toBeNull();
  });

  it('does not revive while combat is live, with both alive, in solo, or with both down', () => {
    // Proximity revive is campaign-only even when a partner camps the wreck.
    const camping = createHordeWorld(0, 'coop');
    const campHorde = camping.horde;
    const gate = camping.gates[0];
    const [camper, wreck] = camping.players;
    if (campHorde === null || gate === undefined || camper === undefined || wreck === undefined) {
      throw new Error('Missing horde fixture');
    }
    wreck.alive = false;
    wreck.hp = 0;
    camper.x = wreck.x + 10;
    camper.y = wreck.y;
    campHorde.phase = 'fighting';
    campHorde.queue = [{ kind: 'roamer', gateId: gate.id, delay: 999 }];
    const enemy = createTank('e1', 'enemy', gate.entryX, gate.entryY, 'roamer');
    enemy.cooldown = 999;
    enemy.ai.wait = 999;
    camping.enemies = [enemy];
    campHorde.waveEnemyIds = ['e1'];
    expect(reviveCandidate(camping)).toBeNull();
    for (let tick = 0; tick < 600; tick += 1) {
      stepWorld(camping, CONFIG.fixedStep, stay(camping));
    }
    expect(wreck.alive).toBe(false);
    expect(camping.reviveUsed).toBe(false);
    expect(campHorde.stats.waveRevives).toBe(0);

    // Both players alive: no revive needed.
    const bothAlive = createHordeWorld(0, 'coop');
    if (bothAlive.horde === null) throw new Error('Missing horde state');
    bothAlive.horde.phase = 'fighting';
    bothAlive.horde.queue = [];
    bothAlive.horde.waveEnemyIds = [];
    stepWorld(bothAlive, CONFIG.fixedStep, stay(bothAlive));
    expect(bothAlive.horde.stats.waveRevives).toBe(0);

    // Solo never revives even with a wave clear.
    const solo = createHordeWorld(0, 'solo');
    if (solo.horde === null) throw new Error('Missing horde state');
    solo.horde.phase = 'fighting';
    solo.horde.queue = [];
    solo.horde.waveEnemyIds = [];
    const soloEvents = stepWorld(solo, CONFIG.fixedStep, stay(solo));
    expect(solo.state).toBe('playing');
    expect(solo.horde.stats.waveRevives).toBe(0);
    expect(soloEvents.some((event) => event.type === 'wave-revive')).toBe(false);

    // Both down: defeat, never a revive.
    const bothDown = createHordeWorld(0, 'coop');
    if (bothDown.horde === null) throw new Error('Missing horde state');
    bothDown.horde.phase = 'fighting';
    bothDown.horde.queue = [];
    bothDown.horde.waveEnemyIds = [];
    for (const player of bothDown.players) {
      player.alive = false;
      player.hp = 0;
    }
    stepWorld(bothDown, CONFIG.fixedStep, stay(bothDown));
    expect(bothDown.state).toBe('defeat');
    expect(bothDown.horde.stats.waveRevives).toBe(0);
  });
});

describe('horde intermission input suppression', () => {
  it('blocks Striker fire and alt gestures until release, and allows them after intermission', () => {
    const world = createHordeWorld(0, 'coop');
    const p1 = world.players[0];
    if (p1 === undefined) throw new Error('Missing P1');
    const initialMines = p1.mines;

    const events: SimulationEvent[] = [];
    stepWorld(world, CONFIG.fixedStep, [
      { ...STAY, fire: true, alt: true },
      { ...STAY, fire: true, alt: true },
    ]);
    expect(world.shots).toBe(0);
    expect(world.mines).toHaveLength(0);
    expect(p1.mines).toBe(initialMines);
    expect(p1.fireBlocked).toBe(true);

    // Keep holding fire through intermission and telegraph into spawning.
    stepUntil(
      world,
      (current) => current.state !== 'playing' || current.horde?.phase === 'spawning',
      720,
      () => [
        { ...STAY, fire: true, alt: true },
        { ...STAY, fire: true, alt: true },
      ],
    );
    expect(world.horde?.phase).toBe('spawning');
    expect(world.shots).toBe(0);
    expect(p1.fireBlocked).toBe(true);

    // Release clears the block; a fresh press fires.
    stepWorld(world, CONFIG.fixedStep, stay(world));
    expect(p1.fireBlocked).toBe(false);
    stepWorld(world, CONFIG.fixedStep, [
      { ...STAY, fire: true },
      { ...STAY, fire: false },
    ]);
    expect(world.shots).toBeGreaterThan(0);
    expect(events).toEqual([]);
  });

  it('lays a mine with alt only after intermission and a fresh press', () => {
    const world = createHordeWorld(0, 'coop');
    const p1 = world.players[0];
    if (p1 === undefined) throw new Error('Missing P1');
    const startMines = p1.mines;
    stepUntil(
      world,
      (current) => current.horde?.phase === 'spawning',
      720,
      () => [
        { ...STAY, fire: true, alt: true },
        { ...STAY, fire: true, alt: true },
      ],
    );
    expect(world.mines).toHaveLength(0);
    expect(p1.mines).toBe(startMines);

    stepWorld(world, CONFIG.fixedStep, stay(world));
    stepWorld(world, CONFIG.fixedStep, [ALT, STAY]);
    expect(world.mines).toHaveLength(1);
    expect(p1.mines).toBe(startMines - 1);
  });

  it('discards a Mortar charge gesture across intermission and only starts on a fresh press', () => {
    const world = createHordeWorld(0, 'coop', ['mortar', 'striker']);
    const mortar = world.players[0];
    if (mortar === undefined) throw new Error('Missing Mortar');
    const mortarCommand = (fire: boolean): Command => ({ x: 0, y: 0, turn: 0, fire });

    for (let tick = 0; tick < 30; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, [mortarCommand(true), STAY]);
    }
    expect(mortar.fireHeld).toBeNull();
    expect(mortar.charge).toBe(0);
    expect(world.poms).toHaveLength(0);

    stepUntil(
      world,
      (current) => current.horde?.phase === 'spawning',
      720,
      () => [mortarCommand(true), STAY],
    );
    expect(mortar.fireHeld).toBeNull();
    expect(world.poms).toHaveLength(0);

    stepWorld(world, CONFIG.fixedStep, [mortarCommand(false), STAY]);
    expect(mortar.fireHeld).toBeNull();
    stepWorld(world, CONFIG.fixedStep, [mortarCommand(true), STAY]);
    expect(mortar.fireHeld).not.toBeNull();
  });

  it('freezes intermission and telegraph timers while paused and clears gestures', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const p1 = world.players[0];
    if (horde === null || p1 === undefined) throw new Error('Missing horde fixture');
    p1.fireHeld = 0.7;
    p1.firePrev = false;
    p1.altPrev = true;
    discardGestures(world);
    expect(p1.fireHeld).toBeNull();
    expect(p1.firePrev).toBe(true);
    expect(p1.altPrev).toBe(false);

    stepWorld(world, CONFIG.fixedStep, [FIRE, STAY]);
    const time = world.time;
    const intermission = horde.intermissionLeft;
    world.state = 'paused';
    stepWorld(world, CONFIG.fixedStep, [FIRE, STAY]);
    expect(world.time).toBe(time);
    expect(horde.intermissionLeft).toBe(intermission);
    expect(horde.phase).toBe('intermission');
  });
});

describe('horde damage accounting and terrain interactions', () => {
  it('lets a mine planted on a gate kill a spawn, count it, and clear the wave', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const gate = world.gates[0];
    const p1 = world.players[0];
    if (horde === null || gate === undefined || p1 === undefined) {
      throw new Error('Missing horde fixture');
    }
    horde.phase = 'spawning';
    horde.activeGates = [gate.id];
    horde.queue = [{ kind: 'roamer', gateId: gate.id, delay: 0 }];
    horde.waveEnemyIds = [];
    horde.spawned = 0;
    horde.alive = 0;
    horde.destroyed = 0;

    const mine = makeMine(world, p1, gate.entryX, gate.entryY, {
      fuseLeft: null,
      armLeft: 0,
    });
    mine.state = 'armed';

    stepUntil(world, (current) => current.horde?.stats.wavesCleared === 1, 120);
    expect(horde.stats.wavesCleared).toBe(1);
    expect(horde.stats.enemiesDestroyed).toBe(1);
    expect(horde.phase).toBe('intermission');
    expect(world.horde?.wave).toBe(2);
    expect(world.enemies).toHaveLength(0);
    expect(p1.mineCooldown).toBeGreaterThan(0);
  });

  it('counts enemy friendly-fire blast deaths in horde stats', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    if (horde === null) throw new Error('Missing horde state');
    horde.phase = 'fighting';
    horde.queue = [];
    const a = createTank('e1', 'enemy', 760, 120, 'roamer');
    const b = createTank('e2', 'enemy', 790, 120, 'sentry');
    a.cooldown = 999;
    b.cooldown = 999;
    world.enemies = [a, b];
    horde.waveEnemyIds = ['e1', 'e2'];
    const events: SimulationEvent[] = [];
    explodeBlast(
      world,
      {
        x: 775,
        y: 120,
        radius: 70,
        corkRadius: 50,
        faction: 'enemy',
        source: 'pom',
        chainRadius: 0,
      },
      events,
    );
    expect(a.alive).toBe(false);
    expect(b.alive).toBe(false);
    expect(horde.stats.enemiesDestroyed).toBe(2);
    expect(horde.destroyed).toBe(2);
    expect(events.filter((event) => event.type === 'damage')).toHaveLength(2);
  });

  it('keeps cork destruction for the run and resets it on a fresh arena world', () => {
    const world = createHordeWorld(1, 'coop');
    const cork = world.corks[0];
    if (cork === undefined) throw new Error('Cork Ring cork missing');
    cork.hitsRemaining = 1;
    explodeBlast(world, {
      x: cork.x + cork.w / 2,
      y: cork.y + cork.h / 2,
      radius: 50,
      corkRadius: 30,
      faction: 'player',
      source: 'mine',
      ownerId: 'p1',
      chainRadius: 0,
    });
    expect(cork.destroyed).toBe(true);
    expect(cork.hitsRemaining).toBe(0);
    stepUntil(world, () => false, 30);
    expect(world.corks[0]?.destroyed).toBe(true);

    const retry = createHordeWorld(1, 'coop');
    expect(retry.corks.length).toBeGreaterThan(0);
    expect(retry.corks.every((tile) => !tile.destroyed && tile.hitsRemaining === 3)).toBe(true);
    expect(retry.rngState).toBe(1234 + 1);
    expect(retry.horde?.wave).toBe(1);
    expect(retry.horde?.stats.wavesCleared).toBe(0);
  });
});

describe('horde kill attribution', () => {
  it('credits player kills only from that player attack and counts enemy-only kills by kind', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    if (horde === null) throw new Error('Missing horde state');
    horde.phase = 'fighting';
    horde.queue = [];
    const enemy = createTank('e1', 'enemy', 760, 120, 'roamer');
    const ally = createTank('e2', 'enemy', 790, 120, 'sentry');
    enemy.cooldown = 999;
    ally.cooldown = 999;
    world.enemies = [enemy, ally];
    horde.waveEnemyIds = ['e1', 'e2'];

    damage(world, enemy, undefined, { ownerId: 'p1' });
    damage(world, ally, undefined, { ownerId: 'e1' });

    expect(horde.stats.enemiesDestroyed).toBe(2);
    expect(horde.stats.killsByKind.roamer).toBe(1);
    expect(horde.stats.killsByKind.sentry).toBe(1);
    expect(horde.stats.playerKills).toEqual([1, 0]);

    const p2 = world.players[1];
    if (p2 === undefined) throw new Error('Missing P2');
    damage(world, p2, undefined, { ownerId: 'p1' });
    expect(horde.stats.playerDowns).toBe(1);
    expect(horde.stats.downsByPlayer).toEqual([0, 1]);
    expect(horde.stats.playerKills).toEqual([1, 0]);
  });

  it('credits mine blast kills to the mine owner and Mortar arc kills to the arc owner', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    if (horde === null) throw new Error('Missing horde state');
    horde.phase = 'fighting';
    horde.queue = [];
    const enemy = createTank('e1', 'enemy', 760, 120, 'bruiser');
    enemy.cooldown = 999;
    world.enemies = [enemy];
    horde.waveEnemyIds = ['e1'];
    explodeBlast(
      world,
      {
        x: 760,
        y: 120,
        radius: 60,
        corkRadius: 40,
        faction: 'player',
        ownerId: 'p1',
        source: 'mine',
        chainRadius: 0,
      },
      [],
    );
    expect(horde.stats.killsByKind.bruiser).toBe(1);
    expect(horde.stats.playerKills).toEqual([1, 0]);

    const target = createTank('e2', 'enemy', 760, 120, 'lobber');
    target.cooldown = 999;
    world.enemies = [target];
    horde.waveEnemyIds = ['e2'];
    world.poms = [
      {
        id: 1,
        kind: 'arc',
        faction: 'player',
        ownerId: 'p2',
        sx: 700,
        sy: 120,
        x: 760,
        y: 120,
        tx: 760,
        ty: 120,
        flight: 0,
        life: 0.6,
        blast: 60,
        dead: false,
      },
    ];
    updatePoms(world, 0.016);
    expect(target.alive).toBe(false);
    expect(horde.stats.killsByKind.lobber).toBe(1);
    expect(horde.stats.playerKills).toEqual([1, 1]);
    expect(horde.destroyed).toBe(2);
  });

  it('credits a real player shell kill through the command and step path', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const player = world.players[0];
    const gate = world.gates[0];
    if (horde === null || player === undefined || gate === undefined) {
      throw new Error('Missing horde fixture');
    }
    horde.phase = 'spawning';
    horde.queue = [{ kind: 'roamer', gateId: gate.id, delay: 999 }];
    horde.activeGates = [gate.id];
    horde.waveEnemyIds = ['e1'];
    player.x = 400;
    player.y = 270;
    player.angle = 0;
    const enemy = createTank('e1', 'enemy', 560, 270, 'sentry');
    enemy.cooldown = 999;
    world.enemies = [enemy];

    stepUntil(
      world,
      () => !enemy.alive,
      240,
      () => [FIRE, STAY],
    );

    expect(enemy.alive).toBe(false);
    expect(horde.stats.killsByKind.sentry).toBe(1);
    expect(horde.stats.playerKills).toEqual([1, 0]);
    expect(horde.stats.enemiesDestroyed).toBe(1);
  });

  it('credits an enemy shell kill by kind without adding player kills', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const gate = world.gates[0];
    if (horde === null || gate === undefined) throw new Error('Missing horde fixture');
    horde.phase = 'spawning';
    horde.queue = [{ kind: 'roamer', gateId: gate.id, delay: 999 }];
    horde.activeGates = [gate.id];
    horde.waveEnemyIds = ['e1', 'e2'];
    const shooter = createTank('e1', 'enemy', 300, 270, 'sentry');
    const victim = createTank('e2', 'enemy', 500, 270, 'roamer');
    shooter.cooldown = 999;
    victim.cooldown = 999;
    world.enemies = [shooter, victim];
    world.shells.push({
      id: 1,
      owner: 'e1',
      faction: 'enemy',
      x: 450,
      y: 270,
      vx: CONFIG.shellSpeed,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: CONFIG.ownerGrace,
      dead: false,
    });

    stepUntil(world, () => !victim.alive, 60);

    expect(victim.alive).toBe(false);
    expect(horde.stats.killsByKind.roamer).toBe(1);
    expect(horde.stats.playerKills).toEqual([0, 0]);
    expect(horde.stats.enemiesDestroyed).toBe(1);
  });

  it('credits a real mine detonation through the alt command path to its owner', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const player = world.players[0];
    const gate = world.gates[0];
    if (horde === null || player === undefined || gate === undefined) {
      throw new Error('Missing horde fixture');
    }
    horde.phase = 'spawning';
    horde.queue = [{ kind: 'roamer', gateId: gate.id, delay: 999 }];
    horde.activeGates = [gate.id];
    horde.waveEnemyIds = ['e1'];
    player.x = 400;
    player.y = 270;
    const enemy = createTank('e1', 'enemy', 450, 270, 'sentry');
    enemy.cooldown = 999;
    world.enemies = [enemy];

    stepWorld(world, CONFIG.fixedStep, [ALT, STAY]);
    expect(world.mines).toHaveLength(1);
    player.x = 300;
    stepWorld(world, CONFIG.fixedStep, [STAY, STAY]);
    stepWorld(world, CONFIG.fixedStep, [ALT, STAY]);

    expect(enemy.alive).toBe(false);
    expect(player.alive).toBe(true);
    expect(horde.stats.killsByKind.sentry).toBe(1);
    expect(horde.stats.playerKills).toEqual([1, 0]);
    expect(horde.stats.enemiesDestroyed).toBe(1);
  });
});

describe('horde presentation helpers and audio mapping', () => {
  it('maps horde simulation events to sound cues', () => {
    expect(soundForEvent({ type: 'gate-warning', wave: 1 })).toBeNull();
    expect(soundForEvent({ type: 'wave-start', wave: 1 })).toBeNull();
    expect(soundForEvent({ type: 'wave-clear', wave: 1 })).toBe('waveClear');
    expect(soundForEvent({ type: 'wave-revive', id: 'p2' })).toBe('waveRevive');
  });

  it('shows a wave-clear hint for downed co-op players and a run-over hint in solo', () => {
    const coop = createHordeWorld(0, 'coop');
    const dead = coop.players[1];
    if (dead === undefined) throw new Error('Missing P2');
    expect(hudDisabledStatus(dead, coop)).toEqual({
      label: 'OUT',
      hint: 'Returns at wave clear',
      progress: null,
    });
    const solo = createHordeWorld(0, 'solo');
    const soloPlayer = solo.players[0];
    if (soloPlayer === undefined) throw new Error('Missing solo player');
    expect(hudDisabledStatus(soloPlayer, solo).hint).toBe('Run over');
  });

  it('builds intermission, telegraph, and fighting HUD models with preview icons', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    if (horde === null) throw new Error('Missing horde state');
    const intermission = hordeHudModel(world);
    expect(intermission?.banner?.title).toContain('Wave 1');
    expect(intermission?.banner?.note).toContain('Roamer ×3');
    expect(intermission?.icons).toContain('wave-icon');
    expect(intermission?.icons).toContain('data-kind="roamer"');
    expect(intermission?.icons).toContain('enemy-icon');
    expect(intermission?.countsText).toContain('0 alive');
    expect(intermission?.queued).toBe(0);
    expect(hordeHudModel(world)?.banner?.progress).toBe(0);

    horde.phase = 'gate-telegraph';
    horde.wave = 3;
    horde.activeGates = ['north'];
    horde.telegraphLeft = HORDE.telegraph;
    const telegraph = hordeHudModel(world);
    expect(telegraph?.banner?.title).toBe('Wave 3 incoming');
    expect(telegraph?.banner?.note).toContain('incoming');
    expect(telegraph?.icons).toContain('data-kind="sentry"');
    expect(telegraph?.icons).toContain('data-kind="bruiser"');

    horde.phase = 'fighting';
    horde.queue = [{ kind: 'roamer', gateId: 'north', delay: 1 }];
    const fighting = hordeHudModel(world);
    expect(fighting?.banner).toBeNull();
    expect(fighting?.queued).toBe(1);

    horde.phase = 'intermission';
    horde.wave = 4;
    horde.intermissionLeft = 1.5;
    expect(hordeHudModel(world)?.banner?.title).toBe('Wave 3 cleared');
    expect(waveCompositionMarkup(waveComposition(3))).toContain('data-kind="sentry"');
  });

  it('builds a structured defeat summary with stats, kills by kind, and player panels', () => {
    const stats = {
      wavesReached: 4,
      wavesCleared: 3,
      enemiesDestroyed: 8,
      playerDowns: 2,
      waveRevives: 1,
      time: 65.4,
      killsByKind: { sentry: 1, roamer: 4, bruiser: 1, lobber: 2, prankster: 0 },
      playerKills: [5, 3] as [number, number],
      downsByPlayer: [1, 1] as [number, number],
    };
    const markup = hordeSummaryMarkup(stats, {
      bestWave: 4,
      newBest: true,
      mode: 'coop',
      loadout: ['striker', 'mortar'],
    });
    expect(markup).toContain('Wave reached');
    expect(markup).toContain('>4<');
    expect(markup).toContain('waves cleared 3');
    expect(markup).toContain('Eliminations');
    expect(markup).toContain('8');
    expect(markup).toContain('01:05');
    expect(markup).toContain('Best this session');
    expect(markup).toContain('New session best');
    expect(markup).toContain('Sentry');
    expect(markup).toContain('Roamer');
    expect(markup).toContain('Prankster');
    expect(markup).toContain('enemy-icon');
    expect(markup).toContain('--kind-accent:#f87171');
    expect(markup).toContain('--kind-accent:#a985e8');
    expect(markup).toContain('horde-kill--zero');
    expect(markup).toContain('P1 · Striker');
    expect(markup).toContain('P2 · Mortar');
    expect(markup).toContain('5 kills · 1 down');
    expect(markup).toContain('3 kills · 1 down');
    expect(markup).toContain('chassis-icon');

    const solo = hordeSummaryMarkup(stats, {
      bestWave: 6,
      newBest: false,
      mode: 'solo',
      loadout: ['striker', 'mortar'],
    });
    expect(solo).not.toContain('New session best');
    expect(solo).toContain('P1 · Striker');
    expect(solo).not.toContain('P2 · Mortar');
  });

  it('only marks a new session best when an earlier best was beaten', () => {
    expect(sessionBestTransition(null, 3)).toEqual({ bestWave: 3, newBest: false });
    expect(sessionBestTransition(3, 4)).toEqual({ bestWave: 4, newBest: true });
    expect(sessionBestTransition(4, 4)).toEqual({ bestWave: 4, newBest: false });
    expect(sessionBestTransition(4, 2)).toEqual({ bestWave: 4, newBest: false });
  });
});
