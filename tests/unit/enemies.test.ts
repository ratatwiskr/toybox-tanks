import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { solveBank } from '../../src/sim/ballistics';
import { hasLOS } from '../../src/sim/collision';
import { layMine } from '../../src/sim/combat';
import { staggeredReplanDelay, updateEnemy } from '../../src/sim/enemies';
import { ENEMY_NAV, KINDS, MINE } from '../../src/sim/kinds';
import { createEmptyWorld, createTank, stepWorld } from '../../src/sim/world';

function stepEnemy(
  world: ReturnType<typeof createEmptyWorld>,
  enemy: ReturnType<typeof createTank>,
  seconds: number,
  dt = 1 / 60,
): void {
  const steps = Math.round(seconds / dt);
  for (let step = 0; step < steps; step += 1) {
    updateEnemy(world, enemy, dt);
  }
}

describe('sentry behaviour', () => {
  it('sentries cannot shoot through cover', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('s0', 'enemy', 80, 100);
    world.enemies = [enemy];
    world.players = [createTank('p1', 'player', 200, 100)];
    world.walls = [{ x: 120, y: 0, w: 40, h: 200 }];

    stepEnemy(world, enemy, 3);

    expect(world.shells).toHaveLength(0);
    expect(enemy.charge).toBe(0);
    expect(enemy.targetId).toBeNull();
  });

  it('sentries telegraph before firing and reset the charge afterwards', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('s0', 'enemy', 80, 100);
    enemy.angle = 0;
    world.enemies = [enemy];
    world.players = [createTank('p1', 'player', 200, 100)];

    for (let step = 0; step < 4; step += 1) {
      updateEnemy(world, enemy, 0.1);
    }

    expect(enemy.charge).toBeCloseTo(0.4, 8);
    expect(world.shells).toHaveLength(0);

    updateEnemy(world, enemy, 0.1);

    expect(world.shells).toHaveLength(1);
    expect(world.shells[0]?.faction).toBe('enemy');
    expect(enemy.charge).toBe(0);
  });

  it('cancels a telegraph when the target is no longer visible', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('s0', 'enemy', 80, 100);
    enemy.angle = 0;
    world.enemies = [enemy];
    world.players = [createTank('p1', 'player', 200, 100)];

    for (let step = 0; step < 4; step += 1) {
      updateEnemy(world, enemy, 0.1);
    }
    expect(enemy.charge).toBeCloseTo(0.4, 8);

    world.walls = [{ x: 140, y: 0, w: 20, h: 200 }];
    updateEnemy(world, enemy, 0.1);

    expect(enemy.charge).toBe(0);
    expect(enemy.targetId).toBeNull();
    expect(world.shells).toHaveLength(0);
  });

  it('snaps a stale angle onto a newly acquired target and starts a fresh telegraph', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('s0', 'enemy', 80, 100);
    enemy.angle = Math.PI / 2;
    enemy.charge = 0.4; // stale charge from a previous target
    world.enemies = [enemy];
    world.players = [createTank('p1', 'player', 200, 100)];

    updateEnemy(world, enemy, 0.1);

    expect(enemy.angle).toBeCloseTo(0, 8);
    expect(enemy.charge).toBeCloseTo(0.1, 8); // reset on target acquisition, then charged this tick
    expect(world.shots).toBe(0);
  });

  it('targets the nearest visible player and resets on a target switch', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('s0', 'enemy', 80, 100);
    const near = createTank('p1', 'player', 200, 100);
    const far = createTank('p2', 'player', 320, 100);
    world.enemies = [enemy];
    world.players = [near, far];

    updateEnemy(world, enemy, 0.1);
    expect(enemy.targetId).toBe('p1');

    enemy.charge = 0.4;
    near.alive = false;
    updateEnemy(world, enemy, 0.1);

    expect(enemy.targetId).toBe('p2');
    expect(enemy.charge).toBe(0.1); // new target snapped and telegraph started fresh
    expect(enemy.angle).toBeCloseTo(0, 8);
  });

  it('snaps instantly to a visible target but still waits for the telegraph', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('s0', 'enemy', 80, 100);
    world.enemies = [enemy];
    world.players = [createTank('p1', 'player', 200, 100)];

    updateEnemy(world, enemy, 0.1);
    expect(enemy.angle).toBeCloseTo(0, 8);
    expect(enemy.charge).toBeCloseTo(0.1, 8);
    expect(world.shots).toBe(0);

    stepEnemy(world, enemy, CONFIG.enemyTelegraph - 0.12);
    expect(world.shots).toBe(0);
    stepEnemy(world, enemy, 0.03);
    expect(world.shots).toBe(1);
  });

  it('does nothing for a disabled sentry', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('s0', 'enemy', 80, 100);
    enemy.alive = false;
    world.enemies = [enemy];
    world.players = [createTank('p1', 'player', 200, 100)];

    updateEnemy(world, enemy, 1);

    expect(world.shells).toHaveLength(0);
    expect(enemy.charge).toBe(0);
  });
});

describe('roamer behaviour', () => {
  it('chases within vision, fires on LOS, and uses hunt lead', () => {
    const world = createEmptyWorld('coop');
    world.walls = [
      { x: 0, y: 0, w: 960, h: 40 },
      { x: 0, y: 500, w: 960, h: 40 },
      { x: 0, y: 0, w: 40, h: 540 },
      { x: 920, y: 0, w: 40, h: 540 },
    ];
    const enemy = createTank('r0', 'enemy', 200, 200, 'roamer');
    enemy.cooldown = 0;
    const player = createTank('p1', 'player', 320, 200);
    player.vx = 80;
    player.vy = 0;
    world.enemies = [enemy];
    world.players = [player];

    stepEnemy(world, enemy, 3);
    expect(world.shots).toBeGreaterThan(0);
    const shell = world.shells[0];
    expect(shell?.faction).toBe('enemy');
    // hunt lead aims ahead of the player's current position
    expect(enemy.angle).toBeGreaterThan(-0.2);
  });

  it('patrols via planPatrol when idle', () => {
    const world = createEmptyWorld('coop');
    world.walls = [
      { x: 0, y: 0, w: 960, h: 40 },
      { x: 0, y: 500, w: 960, h: 40 },
      { x: 0, y: 0, w: 40, h: 540 },
      { x: 920, y: 0, w: 40, h: 540 },
    ];
    const enemy = createTank('r0', 'enemy', 200, 200, 'roamer');
    world.enemies = [enemy];
    world.players = [];

    // no visible players: should enter patrol and plan a path
    for (let i = 0; i < 120; i += 1) {
      updateEnemy(world, enemy, 1 / 60);
    }
    expect(enemy.ai.mode).toBe('patrol');
    expect(enemy.ai.path.length > 0 || enemy.ai.wait >= 0).toBe(true);
  });

  it('snaps aim instantly while moving and still waits for telegraph', () => {
    const world = createEmptyWorld('coop');
    world.walls = [
      { x: 0, y: 0, w: 960, h: 40 },
      { x: 0, y: 500, w: 960, h: 40 },
      { x: 0, y: 0, w: 40, h: 540 },
      { x: 920, y: 0, w: 40, h: 540 },
    ];
    const enemy = createTank('r0', 'enemy', 200, 260, 'roamer');
    const player = createTank('p1', 'player', 420, 260);
    world.enemies = [enemy];
    world.players = [player];
    enemy.angle = Math.PI / 2;
    enemy.ai.path = [{ x: 240, y: 260 }];

    updateEnemy(world, enemy, 0.1);

    expect(enemy.angle).toBeCloseTo(0, 8);
    expect(enemy.charge).toBeCloseTo(0.1, 8);
    expect(world.shots).toBe(0);
    stepEnemy(world, enemy, KINDS.roamer.tele - 0.12);
    expect(world.shots).toBe(0);
    stepEnemy(world, enemy, 0.03);
    expect(world.shots).toBe(1);
  });

  it('follows a reused chase path across tile centres', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('r0', 'enemy', 220, 190, 'roamer');
    const player = createTank('p1', 'player', 500, 190);
    world.enemies = [enemy];
    world.players = [player];

    for (let step = 0; step < 120; step += 1) {
      updateEnemy(world, enemy, 1 / 120);
    }

    expect(enemy.x).toBeGreaterThan(240);
  });

  it('reuses a chase path until the target changes cell or the timer expires', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('r0', 'enemy', 200, 200, 'roamer');
    const player = createTank('p1', 'player', 400, 200);
    world.enemies = [enemy];
    world.players = [player];

    updateEnemy(world, enemy, 1 / 120);
    const first = enemy.ai.path;
    expect(first.length).toBeGreaterThan(0);

    updateEnemy(world, enemy, 1 / 120);
    expect(enemy.ai.path).toBe(first);

    player.x = 520;
    updateEnemy(world, enemy, 1 / 120);
    expect(enemy.ai.path).not.toBe(first);
    const second = enemy.ai.path;

    for (let step = 0; step < 36; step += 1) {
      updateEnemy(world, enemy, 1 / 120);
    }
    expect(enemy.ai.path).not.toBe(second);
  });

  it('staggers timed replan delays by enemy index', () => {
    const delays = [0, 1, 2, 3].map((index) => staggeredReplanDelay(index));
    expect(new Set(delays).size).toBe(delays.length);
    for (const delay of delays) {
      expect(delay).toBeGreaterThan(0);
      expect(delay).toBeLessThanOrEqual(ENEMY_NAV.replanInterval);
    }
  });
});

describe('bruiser behaviour', () => {
  function bankArena() {
    const world = createEmptyWorld('coop');
    world.walls = [
      { x: 40, y: 40, w: 880, h: 40 }, // top
      { x: 40, y: 460, w: 880, h: 40 }, // bottom
      { x: 40, y: 40, w: 40, h: 460 }, // left
      { x: 880, y: 40, w: 40, h: 460 }, // right
      { x: 400, y: 40, w: 40, h: 260 }, // divider with a gap at the bottom
    ];
    const enemy = createTank('b0', 'enemy', 300, 200, 'bruiser');
    const player = createTank('p1', 'player', 520, 200);
    world.enemies = [enemy];
    world.players = [player];
    return { world, enemy, player };
  }

  it('finds a one-bounce bank solution around a corner', () => {
    const { world, enemy, player } = bankArena();

    // No straight line of sight: the divider blocks it.
    expect(hasLOS(world, enemy, player)).toBe(false);

    const solution = solveBank(world, enemy, player);
    expect(solution).not.toBeNull();
    expect(solution?.segments).toHaveLength(2);
  });

  it('telegraphs the bank and fires the banked shot', () => {
    const { world, enemy } = bankArena();
    enemy.cooldown = 0;

    // step until the plan forms and fires
    let fired = false;
    for (let step = 0; step < 400; step += 1) {
      updateEnemy(world, enemy, 1 / 60);
      if (world.shots > 0) {
        fired = true;
        break;
      }
    }
    expect(fired).toBe(true);
    expect(enemy.ai.plan).toBeNull();
    expect(world.shells[0]?.faction).toBe('enemy');
  });

  it('does not fire when there is neither a bank solution nor line of sight', () => {
    const world = createEmptyWorld('coop');
    // Fully enclose the player in a sealed box.
    world.walls = [
      { x: 500, y: 100, w: 20, h: 120 },
      { x: 620, y: 100, w: 20, h: 120 },
      { x: 500, y: 100, w: 140, h: 20 },
      { x: 500, y: 200, w: 140, h: 20 },
    ];
    const enemy = createTank('b0', 'enemy', 200, 300, 'bruiser');
    const player = createTank('p1', 'player', 560, 160);
    world.enemies = [enemy];
    world.players = [player];

    stepEnemy(world, enemy, 5);

    expect(world.shots).toBe(0);
  });

  it('uses its configured cadence (PR 3: no HP-rage branch, 1 HP)', () => {
    const world = createEmptyWorld('coop');
    world.walls = [
      { x: 40, y: 40, w: 880, h: 40 },
      { x: 40, y: 460, w: 880, h: 40 },
      { x: 40, y: 40, w: 40, h: 460 },
      { x: 880, y: 40, w: 40, h: 460 },
    ];
    const enemy = createTank('b0', 'enemy', 200, 250, 'bruiser');
    expect(enemy.hp).toBe(1);
    enemy.cooldown = 0;
    // Keep a live target so AI keeps aiming; damage is lethal in PR 3.
    const player = createTank('p1', 'player', 700, 250);
    world.enemies = [enemy];
    world.players = [player];

    const dt = 1 / 60;
    let shots = 0;
    let cooldownAfterShot = 0;
    for (let step = 0; step < 1200; step += 1) {
      const before = world.shots;
      stepWorld(world, dt);
      if (world.shots > before) {
        shots += 1;
        cooldownAfterShot = enemy.cooldown;
        // Restore target so the bruiser can line up another shot.
        player.alive = true;
        player.hp = 1;
      }
      if (shots >= 2) break;
    }
    expect(shots).toBeGreaterThanOrEqual(2);
    // Coop bruiser cadence is spec.cd * 0.85 (1.7 * 0.85 = 1.445).
    expect(cooldownAfterShot).toBeGreaterThan(1.2);
    expect(cooldownAfterShot).toBeLessThan(1.8);
  });

  it('snaps direct aim instantly and still waits for the direct telegraph', () => {
    const world = createEmptyWorld('coop');
    // No walls => no bank solution; direct LOS is clear.
    const enemy = createTank('b0', 'enemy', 200, 250, 'bruiser');
    const player = createTank('p1', 'player', 700, 250);
    enemy.angle = Math.PI / 2;
    enemy.cooldown = 0;
    world.enemies = [enemy];
    world.players = [player];

    updateEnemy(world, enemy, 0.1);

    expect(enemy.ai.plan).toBeNull();
    const aim = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    expect(enemy.angle).toBeCloseTo(aim, 8);
    expect(enemy.charge).toBeCloseTo(0.1, 8);
    expect(world.shots).toBe(0);

    stepEnemy(world, enemy, KINDS.bruiser.tele - 0.12);
    expect(world.shots).toBe(0);
    stepEnemy(world, enemy, 0.03);
    expect(world.shots).toBe(1);
  });

  it('snaps to a bank solution immediately and waits for the bank telegraph', () => {
    const { world, enemy } = bankArena();
    enemy.cooldown = 0;
    enemy.angle = Math.PI / 2;

    updateEnemy(world, enemy, 1 / 60);

    expect(enemy.ai.plan).not.toBeNull();
    expect(enemy.angle).toBeCloseTo(enemy.ai.plan?.solution.angle ?? NaN, 8);
    expect(world.shots).toBe(0);

    stepEnemy(world, enemy, KINDS.bruiser.teleBank - 0.02);
    expect(world.shots).toBe(0);
    stepEnemy(world, enemy, 0.03);
    expect(world.shots).toBe(1);
  });
});

describe('lobber behaviour', () => {
  it('lobs a pom at a stationary target outside minimum range', () => {
    const world = createEmptyWorld('solo');
    const enemy = createTank('l0', 'enemy', 100, 260, 'lobber');
    enemy.cooldown = 0;
    const player = createTank('p1', 'player', 500, 260);
    world.enemies = [enemy];
    world.players = [player];

    stepEnemy(world, enemy, 3);

    expect(world.poms).toHaveLength(1);
    expect(world.shots).toBe(0);
    expect(world.poms[0]?.faction).toBe('enemy');
    expect(world.poms[0]?.tx).toBeCloseTo(500, 6);
    expect(world.poms[0]?.ty).toBeCloseTo(260, 6);
  });

  it('never fires while the target is inside minimum range, even with no escape path', () => {
    const world = createEmptyWorld('coop');
    world.walls = [
      { x: 150, y: 200, w: 200, h: 20 },
      { x: 150, y: 340, w: 200, h: 20 },
      { x: 150, y: 200, w: 20, h: 160 },
      { x: 330, y: 200, w: 20, h: 160 },
    ];
    const enemy = createTank('l0', 'enemy', 200, 270, 'lobber');
    enemy.cooldown = 0;
    const player = createTank('p1', 'player', 280, 270);
    world.enemies = [enemy];
    world.players = [player];

    stepEnemy(world, enemy, 5);

    expect(Math.hypot(player.x - enemy.x, player.y - enemy.y)).toBeLessThan(KINDS.lobber.minRange);
    expect(world.poms).toHaveLength(0);
    expect(enemy.charge).toBe(0);
  });

  it('snaps aim instantly and still waits for telegraph before lobbing', () => {
    const world = createEmptyWorld('solo');
    const enemy = createTank('l0', 'enemy', 100, 260, 'lobber');
    enemy.cooldown = 0;
    enemy.angle = Math.PI / 2;
    const player = createTank('p1', 'player', 500, 260);
    world.enemies = [enemy];
    world.players = [player];

    updateEnemy(world, enemy, 0.1);
    expect(enemy.angle).toBeCloseTo(0, 8);
    expect(enemy.charge).toBeCloseTo(0.1, 8);
    expect(world.poms).toHaveLength(0);

    stepEnemy(world, enemy, KINDS.lobber.tele - 0.12);
    expect(world.poms).toHaveLength(0);
    stepEnemy(world, enemy, 0.03);
    expect(world.poms).toHaveLength(1);
  });

  it.each(['solo', 'coop'] as const)('sets the %s cooldown after lobbing', (mode) => {
    const world = createEmptyWorld(mode);
    const enemy = createTank('l0', 'enemy', 100, 260, 'lobber');
    enemy.cooldown = 0;
    const player = createTank('p1', 'player', 500, 260);
    world.enemies = [enemy];
    world.players = [player];

    stepEnemy(world, enemy, 3);

    expect(world.poms).toHaveLength(1);
    const expected = KINDS.lobber.cd * (mode === 'coop' ? 0.85 : 1);
    expect(enemy.cooldown).toBeCloseTo(expected, 8);
  });
});

describe('prankster behaviour', () => {
  it('stops laying once it owns maxMines live mines', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('m0', 'enemy', 200, 300, 'prankster');
    enemy.mineCooldown = 0;
    world.enemies = [enemy];
    for (let index = 0; index < KINDS.prankster.maxMines; index += 1) {
      layMine(world, enemy, 400 + index * 100, 100);
    }
    expect(world.mines).toHaveLength(KINDS.prankster.maxMines);

    stepEnemy(world, enemy, 4);

    expect(world.mines.filter((mine) => mine.ownerId === enemy.id && !mine.dead)).toHaveLength(
      KINDS.prankster.maxMines,
    );
  });

  it('does not lay a mine while a player is within 80 px', () => {
    function minesLaid(playerDistance: number): number {
      const world = createEmptyWorld('coop');
      const enemy = createTank('m0', 'enemy', 200, 300, 'prankster');
      enemy.mineCooldown = 0;
      const player = createTank('p1', 'player', 200 + playerDistance, 300);
      world.enemies = [enemy];
      world.players = [player];

      updateEnemy(world, enemy, 1 / 120);

      return world.mines.length;
    }

    expect(minesLaid(79)).toBe(0);
    expect(minesLaid(81)).toBe(1);
  });

  it.each([
    ['patrol', 800, 800],
    ['flee', 400, 300],
  ] as const)('clears its own mine after laying while in %s mode', (_label, playerX, playerY) => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('m0', 'enemy', 200, 300, 'prankster');
    enemy.mineCooldown = 0;
    const player = createTank('p1', 'player', playerX, playerY);
    world.enemies = [enemy];
    world.players = [player];
    const command = { x: 0, y: 0, turn: 0, fire: false };

    for (let tick = 0; tick < 120; tick += 1) {
      stepWorld(world, CONFIG.fixedStep, [command]);
    }

    expect(enemy.alive).toBe(true);
    const mine = world.mines.find((candidate) => candidate.ownerId === enemy.id);
    expect(mine).toBeDefined();
    if (mine === undefined) return;
    expect(mine.state).toBe('armed');
    expect(Math.hypot(enemy.x - mine.x, enemy.y - mine.y)).toBeGreaterThanOrEqual(
      enemy.r + MINE.r - 2,
    );
  });

  it('flees from a seen player without carrying a gun', () => {
    const world = createEmptyWorld('coop');
    const enemy = createTank('m0', 'enemy', 200, 300, 'prankster');
    const player = createTank('p1', 'player', 500, 300);
    world.enemies = [enemy];
    world.players = [player];

    updateEnemy(world, enemy, 1 / 60);

    expect(enemy.ai.mode).toBe('flee');
    expect(world.shells).toHaveLength(0);
    expect(world.shots).toBe(0);
  });
});
