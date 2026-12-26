import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { advanceWorld } from '../../src/presentation/body-heading';
import { BULWARK_BUMPER, MORTAR_WEAPON } from '../../src/sim/chassis';
import { firstTerrain, reflect } from '../../src/sim/collision';
import { MAPS } from '../../src/sim/maps';
import { createWorld } from '../../src/sim/world';
import { snapshotWorld } from '../../src/test-bridge';
import { MOTION_SCENES } from '../../src/visual-motion-scenes';
import { createVisualWorld, SHELL_TRAIL_WARM_TICKS, VISUAL_SCENES } from '../../src/visual-scenes';
import { captureScenes, imageKinds } from '../visual/catalogue-support';

describe('curated visual fixtures', () => {
  it('recreates independent deterministic state without changing campaign data', () => {
    const maps = JSON.stringify(MAPS);
    for (const scene of VISUAL_SCENES) {
      const first = createVisualWorld(scene.id);
      const second = createVisualWorld(scene.id);
      expect(second).toEqual(first);
      expect(second).not.toBe(first);
      if (scene.id === 'svg-atlas') {
        expect(first.players.length).toBeGreaterThanOrEqual(2);
      } else if (scene.id === 'shell-trails') {
        expect(first.shells).toHaveLength(3);
      } else {
        expect(first.players).toHaveLength(2);
      }
      // Motion fixtures deliberately advance fixed ticks; static scenes stay at time zero.
      if (!MOTION_SCENES.some((motion) => motion.id === scene.id)) {
        expect(first.time).toBe(0);
      }
    }
    expect(JSON.stringify(MAPS)).toBe(maps);
    expect(createWorld(0, 'coop').events).not.toContain('Synthetic visual fixture');
  });

  it('stages every SVG asset on the dummy svg-atlas map', () => {
    const world = createVisualWorld('svg-atlas');

    expect(world.players.map((player) => player.chassis)).toEqual([
      'striker',
      'striker',
      'mortar',
      'mortar',
      'bulwark',
      'bulwark',
    ]);
    expect(world.enemies.map((enemy) => enemy.kind)).toEqual([
      'sentry',
      'roamer',
      'bruiser',
      'lobber',
      'prankster',
    ]);
    expect(world.corks.map((cell) => cell.hitsRemaining)).toEqual([3, 2, 1]);
    expect(world.bumpers).toHaveLength(1);
    expect(world.mines.map((mine) => mine.state)).toEqual(['arming', 'armed']);
    expect(world.gates.length).toBeGreaterThan(0);
    expect(world.poms.map((pom) => pom.kind)).toEqual(['arc', 'arc', 'pom']);
    expect(world.effects).toHaveLength(9);
    expect(world.decals).toHaveLength(2);
    expect(world.shells).toHaveLength(3);
    expect(world.horde?.phase).toBe('gate-telegraph');
  });

  it('covers all cork stages and reverses iteration without moving cells', () => {
    const atlas = createVisualWorld('cork-atlas');
    expect(atlas.corks.map((cell) => cell.hitsRemaining)).toEqual([3, 2, 1, 0]);
    expect(atlas.corks.map((cell) => cell.destroyed)).toEqual([false, false, false, true]);
    const forward = createVisualWorld('cork-adjacent');
    const reversed = createVisualWorld('cork-reversed');
    expect([...reversed.corks].reverse()).toEqual(forward.corks);
  });

  it('places primary and reflected aim targets on the production terrain queries', () => {
    const blocked = createVisualWorld('cork-aim-blocked');
    const cleared = createVisualWorld('cork-aim-cleared');
    expect(firstTerrain(blocked, 200, 270, 350, 0)?.kind).toBe('cork');
    expect(firstTerrain(cleared, 200, 270, 350, 0)).toBeNull();
    const world = createVisualWorld('cork-aim-reflected');
    const dx = Math.cos(Math.PI / 4);
    const dy = Math.sin(Math.PI / 4);
    const wall = firstTerrain(world, 300, 160, dx * 350, dy * 350);
    expect(wall?.kind).toBe('wall');
    if (wall === null) {
      throw new Error('Reflection wall missing');
    }
    expect(wall.ambiguous).toBe(false);
    const direction = reflect(dx, dy, wall.nx, wall.ny);
    const x = 300 + dx * 350 * wall.t + wall.nx * 0.05;
    const y = 160 + dy * 350 * wall.t + wall.ny * 0.05;
    expect(firstTerrain(world, x, y, direction.x * 130, direction.y * 130)?.kind).toBe('cork');
  });

  it('copies cork state into snapshots rather than exposing mutable cells', () => {
    const world = createVisualWorld('cork-atlas');
    const snapshot = snapshotWorld(world);
    const cell = world.corks[0];
    if (cell === undefined) {
      throw new Error('Atlas cork missing');
    }
    cell.hitsRemaining = 1;
    expect(snapshot.corks[0]?.hitsRemaining).toBe(3);
    expect(snapshot.corks).not.toBe(world.corks);
    expect(snapshot.time / CONFIG.fixedStep).toBe(0);
  });

  it('covers every enemy kind with its label and 1 HP default', () => {
    const world = createVisualWorld('enemy-kinds');

    expect(world.enemies.map((enemy) => enemy.kind)).toEqual([
      'sentry',
      'roamer',
      'bruiser',
      'lobber',
      'prankster',
    ]);
    expect(world.enemies.map((enemy) => enemy.id)).toEqual(['s0', 'r1', 'b2', 'l3', 'm4']);
    expect(world.enemies.find((enemy) => enemy.kind === 'bruiser')?.hp).toBe(1);
    expect(world.enemies.find((enemy) => enemy.kind === 'bruiser')?.ai.plan).not.toBeNull();
  });

  it('shows arming, armed, fused, and warning mines without changing their timers', () => {
    const world = createVisualWorld('mines-armed');

    expect(world.mines).toHaveLength(5);
    expect(world.mines.filter((mine) => mine.state === 'arming')).toHaveLength(1);
    expect(world.mines.filter((mine) => mine.ownerId === 'p2')).toHaveLength(1);
    expect(world.mines.filter((mine) => mine.faction === 'enemy')).toHaveLength(1);
    expect(
      world.mines.find((mine) => mine.fuseLeft !== null && mine.faction === 'enemy'),
    ).toBeDefined();
    expect(world.mines.some((mine) => mine.state === 'warning')).toBe(true);
    expect(world.nextMine).toBe(world.mines.length);
  });

  it('provides interior walls for the wall art fixture', () => {
    const world = createVisualWorld('wall-art');
    const interior = world.walls.filter(
      (wall) =>
        wall.x > 0 &&
        wall.x < CONFIG.width - CONFIG.tile &&
        wall.y > CONFIG.gridY &&
        wall.y < CONFIG.gridY + (CONFIG.rows - 1) * CONFIG.tile,
    );

    expect(interior).toHaveLength(3);
    expect(interior.map((wall) => wall.y)).toEqual([250, 250, 250]);
  });

  it('freezes every effect kind for the SVG effect atlas', () => {
    const world = createVisualWorld('effects-atlas');

    expect(world.effects.map((effect) => effect.type)).toEqual([
      'spark',
      'poof',
      'shell-cancel',
      'muzzle',
      'ricochet',
      'explosion-smoke',
      'explosion-debris',
      'explosion',
      'explosion-flash',
    ]);
    expect(world.effects.every((effect) => effect.age > 0 && effect.age < effect.life)).toBe(true);
    expect(
      world.effects.filter((effect) => effect.type === 'muzzle' || effect.type === 'ricochet'),
    ).toEqual([
      expect.objectContaining({ type: 'muzzle', angle: 0.7 }),
      expect.objectContaining({ type: 'ricochet', angle: -1.1 }),
    ]);
  });

  it('stages tank kill and mine blast explosions with readable nearby actors', () => {
    for (const id of ['tank-kill', 'mine-blast'] as const) {
      const world = createVisualWorld(id);

      expect(
        world.effects
          .filter((effect) => effect.type.startsWith('explosion'))
          .map((effect) => effect.type),
      ).toEqual(['explosion-smoke', 'explosion-debris', 'explosion', 'explosion-flash']);
      expect(world.decals).toEqual([expect.objectContaining({ type: 'scorch', scale: 1.35 })]);
      expect(world.shells).toHaveLength(1);
      expect(world.players.some((player) => !player.alive)).toBe(true);
    }

    expect(createVisualWorld('tank-kill').enemies.some((enemy) => !enemy.alive)).toBe(true);
    expect(createVisualWorld('mine-blast').mines).toEqual([
      expect.objectContaining({ dead: true, x: 470, y: 300 }),
    ]);
  });

  it('shows both floor decal kinds with distinct rotation and scale', () => {
    const world = createVisualWorld('decal-atlas');

    expect(world.decals).toEqual([
      { x: 300, y: 300, type: 'scorch', angle: 0.4, scale: 1.2 },
      { x: 520, y: 300, type: 'cork-crumbs', angle: -0.7, scale: 0.9 },
    ]);
  });

  it('shows a Bruiser for silhouette/readability coverage', () => {
    const world = createVisualWorld('bruiser');

    expect(world.enemies.map((enemy) => enemy.kind)).toEqual(['bruiser']);
    // PR 3: all tanks are 1 HP by default (no damaged-bruiser state).
    expect(world.enemies[0]?.hp).toBe(1);
    expect(world.enemies[0]?.maxHp).toBe(1);
  });

  it('stages Mortar charge, clamped landing, and player arc flight fixtures', () => {
    const charge = createVisualWorld('mortar-charge-preview');
    const p1 = charge.players[0];
    expect(p1).toMatchObject({ id: 'p1', chassis: 'mortar' });
    expect(p1?.fireHeld).toBeGreaterThan(0);

    const p2Charge = createVisualWorld('mortar-charge-p2-preview');
    expect(p2Charge.players[1]).toMatchObject({ id: 'p2', chassis: 'mortar' });
    expect(p2Charge.players[1]?.fireHeld).toBeGreaterThan(0);

    const clamped = createVisualWorld('mortar-range-clamped');
    expect(clamped.players[0]?.chassis).toBe('mortar');
    expect(clamped.players[0]?.fireHeld).toBe(MORTAR_WEAPON.groundLock);
    expect(clamped.corks.some((cell) => cell.x === 520 && cell.y === 200)).toBe(true);

    const guide = createVisualWorld('mortar-aim-guide');
    expect(guide.players.map((player) => player.chassis)).toEqual(['mortar', 'mortar']);
    expect(guide.players.every((player) => player.fireHeld === null)).toBe(true);
    expect(firstTerrain(guide, 300, 140, 350, 0)?.kind).toBe('wall');
    expect(firstTerrain(guide, 560, 300, 350, 0)?.kind).toBe('bumper');

    const flight = createVisualWorld('mortar-arc-in-flight');
    expect(flight.poms).toEqual([
      expect.objectContaining({
        kind: 'arc',
        faction: 'player',
        ownerId: 'p1',
        blast: MORTAR_WEAPON.blast,
      }),
    ]);
    expect(flight.poms[0]?.flight).toBeGreaterThan(0);
    expect(flight.poms[0]?.flight).toBeLessThan(MORTAR_WEAPON.flight);
  });

  it('stages Bulwark ready, deflect and cooldown fixtures', () => {
    const ready = createVisualWorld('bulwark-ready');
    expect(ready.players.map((player) => player.chassis)).toEqual(['bulwark', 'bulwark']);
    expect(ready.players[0]?.hullAngle).toBe(0);
    expect(ready.players[0]?.angle).toBeCloseTo(-Math.PI / 2, 9);
    expect(ready.players[1]?.hullAngle).toBeCloseTo(Math.PI, 9);

    const deflect = createVisualWorld('bulwark-deflect');
    expect(deflect.players[0]?.chassis).toBe('bulwark');
    expect(deflect.shells[0]).toMatchObject({ bounces: 1, maxBounces: 1 });
    expect(deflect.effects.some((effect) => effect.type === 'ricochet')).toBe(true);
    expect(deflect.players[0]?.bumperCooldown).toBeGreaterThan(0);

    const cooldown = createVisualWorld('bulwark-cooldown');
    expect(cooldown.players[0]?.chassis).toBe('bulwark');
    expect(cooldown.players[0]?.bumperCooldown).toBeCloseTo(BULWARK_BUMPER.cooldown / 2, 9);
  });

  it('stages a Decoy between enemies that aim at it instead of the closer partner', () => {
    const world = createVisualWorld('decoy-lure');

    expect(world.players.map((player) => player.chassis)).toEqual(['decoy', 'striker']);
    expect(world.enemies.length).toBeGreaterThanOrEqual(2);
    expect(world.enemies.every((enemy) => enemy.targetId === 'p1')).toBe(true);
    expect(world.players[0]?.alive).toBe(true);
  });

  it('stages an aim guide, a Bruiser bank telegraph, and a wreck label for guide halos', () => {
    const world = createVisualWorld('guide-halos');

    expect(world.players.map((player) => player.alive)).toEqual([true, false]);
    expect(world.enemies).toHaveLength(1);
    expect(world.enemies[0]?.kind).toBe('bruiser');
    expect(world.enemies[0]?.ai.plan?.solution.segments.length).toBeGreaterThan(1);
  });

  it('stages shell trails with player, bounced player, and enemy shells', () => {
    const world = createVisualWorld('shell-trails');

    expect(world.players.map((player) => player.chassis)).toEqual(['decoy', 'decoy']);
    expect(world.enemies.map((enemy) => enemy.kind)).toEqual(['sentry']);
    expect(world.shells.map((shell) => shell.owner)).toEqual(['p1', 'p2', 's0']);
    expect(world.shells.map((shell) => shell.bounces)).toEqual([0, 1, 0]);
    expect(createVisualWorld('shell-trails')).toEqual(world);

    const stepped = createVisualWorld('shell-trails');
    for (let tick = 0; tick < SHELL_TRAIL_WARM_TICKS; tick += 1) {
      advanceWorld(stepped, CONFIG.fixedStep, []);
    }
    expect(stepped.state).toBe('playing');
    expect(stepped.shells).toHaveLength(3);
  });

  it('shows a real lobber pom in flight with its landing point', () => {
    const world = createVisualWorld('lobber-pom');
    const pom = world.poms[0];

    expect(world.enemies.some((enemy) => enemy.kind === 'lobber')).toBe(true);
    expect(world.poms).toHaveLength(1);
    expect(pom?.tx).toBe(420);
    expect(pom?.ty).toBe(320);
    expect(pom?.flight).toBeGreaterThan(0);
    expect(pom?.x).not.toBe(pom?.tx);
  });

  it('registers every static and motion scene for the full/arena/detail views', () => {
    const scenes = captureScenes();

    for (const fixture of VISUAL_SCENES) {
      const scene = scenes.find((entry) => entry.id === fixture.id);
      if (scene === undefined) {
        throw new Error(`Unregistered fixture: ${fixture.id}`);
      }
      expect(scene.fixture).toBe(fixture.id);
      expect(imageKinds(scene)).toEqual(['full', 'arena', 'detail']);
    }
    expect(
      MOTION_SCENES.every((motion) => VISUAL_SCENES.some((scene) => scene.id === motion.id)),
    ).toBe(true);
  });
});
