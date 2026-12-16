import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { MORTAR_WEAPON } from '../../src/sim/chassis';
import { advanceWorld } from '../../src/presentation/body-heading';
import {
  createEmptyWorld,
  createTank,
  damage,
  discardGestures,
  stepWorld,
} from '../../src/sim/world';

function mortarWorld() {
  const world = createEmptyWorld('solo');
  const player = createTank('p1', 'player', 300, 300, null, 'mortar');
  const enemy = createTank('s0', 'enemy', 800, 800, 'sentry');
  enemy.cooldown = 999;
  world.players = [player];
  world.enemies = [enemy];
  return { world, player, enemy };
}

describe('mortar sim (PR4 slice 03)', () => {
  it('tap fires a direct round on release, not on press', () => {
    const { world, player } = mortarWorld();
    const aim = 0;
    // press (held through start means firePrev true initially; simulate release first)
    const events1 = stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim }]);
    expect(events1).toEqual([]);
    // press edge
    const events2 = stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim }]);
    expect(world.shells).toHaveLength(0);
    expect(events2.some((e) => e.type === 'shot')).toBe(false);
    expect(player.fireHeld).not.toBeNull();
    // release -> tap
    const events3 = stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim }]);
    expect(world.shells).toHaveLength(1);
    expect(events3).toContainEqual({ type: 'shot', faction: 'player' });
    expect(player.cooldown).toBeCloseTo(MORTAR_WEAPON.tapCooldown, 5);
    expect(player.fireHeld).toBeNull();
  });

  it('0.25s boundary is a lob (arc), below is tap', () => {
    const { world } = mortarWorld();
    const aim = 0;
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim }]); // clear firePrev
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim }]); // press
    // hold for just under 0.25s total (press tick gave 0 hold then +dt per held step)
    for (let i = 0; i < 29; i += 1)
      stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim }]); // 0 + 29*1/120 = 0.2417
    const releaseTap = stepWorld(world, CONFIG.fixedStep, [
      { x: 0, y: 0, turn: 0, fire: false, aim },
    ]);
    expect(releaseTap.some((e) => e.type === 'shot' && world.shells.length > 0)).toBe(true);
    expect(world.poms).toHaveLength(0);

    // now lob case (boundary: >= 0.25s is lob)
    const w2 = mortarWorld();
    const p2 = w2.player;
    stepWorld(w2.world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim }]);
    stepWorld(w2.world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim }]); // press, fireHeld=0
    for (let i = 0; i < 30; i += 1)
      stepWorld(w2.world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim }]); // +0.25
    const releaseLob = stepWorld(w2.world, CONFIG.fixedStep, [
      { x: 0, y: 0, turn: 0, fire: false, aim },
    ]);
    expect(w2.world.poms).toHaveLength(1);
    expect(w2.world.shells).toHaveLength(0);
    expect(releaseLob).toContainEqual({ type: 'arc', action: 'launched', faction: 'player' });
    expect(p2.cooldown).toBeCloseTo(MORTAR_WEAPON.lobCooldown, 5);
  });

  it('range curve clamps at max and no auto-fire at 1.25s', () => {
    const { world, player } = mortarWorld();
    player.angle = 0;
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim: 0 }]);
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim: 0 }]);
    for (let i = 0; i < 200; i += 1)
      stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim: 0 }]);
    // still held, not fired
    expect(world.poms).toHaveLength(0);
    expect(player.fireHeld).toBeCloseTo(1.25, 5);
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim: 0 }]);
    const pom = world.poms[0];
    expect(pom).toBeDefined();
    if (!pom) return;
    expect(pom.tx - pom.sx).toBeCloseTo(MORTAR_WEAPON.maxRange, 0);
  });

  it('pulls landing back along aim line from wall/cork and clamps minimum to tank', () => {
    const { world, player } = mortarWorld();
    player.x = 200;
    player.y = 200;
    player.angle = 0;
    // wall directly in landing path (range will be 165px at 0.5s hold => landing 365, place wall there)
    world.walls.push({ x: 340, y: 180, w: 40, h: 40 });
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim: 0 }]);
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim: 0 }]);
    for (let i = 0; i < 60; i += 1)
      stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim: 0 }]);
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim: 0 }]);
    const pom = world.poms[0];
    expect(pom).toBeDefined();
    if (!pom) return;
    expect(pom.tx).toBeLessThan(340);
    expect(pom.tx).toBeGreaterThanOrEqual(player.x);
  });

  it('arc flight is fixed 1.0s, not a shell, and lands after shooter death (coop)', () => {
    const world = createEmptyWorld('coop');
    const player = createTank('p1', 'player', 300, 300, null, 'mortar');
    const ally = createTank('p2', 'player', 500, 500, null, 'striker');
    const enemy = createTank('s0', 'enemy', 800, 800, 'sentry');
    enemy.cooldown = 999;
    world.players = [player, ally];
    world.enemies = [enemy];
    player.angle = 0;
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim: 0 }]);
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim: 0 }]);
    for (let i = 0; i < 40; i += 1)
      stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim: 0 }]);
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim: 0 }]);
    expect(world.poms).toHaveLength(1);
    player.alive = false;
    player.hp = 0;
    // Launch tick advances poms once, so remaining 0.9917s lands after 119 more ticks.
    let landed = false;
    for (let i = 0; i < 120; i += 1) {
      const events = stepWorld(world, CONFIG.fixedStep, []);
      if (events.some((event) => event.type === 'arc' && event.action === 'landed')) {
        landed = true;
      }
    }
    expect(landed).toBe(true);
    expect(world.poms).toHaveLength(0);
  });

  it('arc blast hurts all, respects LOS, chips cork, and chains mines', () => {
    const { world, player } = mortarWorld();
    player.x = 100;
    player.y = 100;
    player.angle = 0;
    // Keep target far enough from blast center (250,100): blast radius 46 + tank r*0.4 = 52.
    const enemy = createTank('e1', 'enemy', 295, 100, 'sentry');
    world.enemies = [enemy];
    // mine in blast radius
    world.mines.push({
      id: 1,
      ownerId: 'e1',
      x: 255,
      y: 100,
      faction: 'enemy',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: 9,
      warnLeft: 0,
      dead: false,
    });
    world.nextMine = 1;
    // cork in blast radius
    world.corks.push({
      id: 'c1',
      x: 240,
      y: 120,
      w: 40,
      h: 40,
      hitsRemaining: 2,
      destroyed: false,
    });
    // place arc to land at 250,100
    world.poms.push({
      id: 1,
      kind: 'arc',
      faction: 'player',
      ownerId: player.id,
      sx: 100,
      sy: 100,
      x: 100,
      y: 100,
      tx: 250,
      ty: 100,
      flight: CONFIG.fixedStep,
      life: 1,
      blast: MORTAR_WEAPON.blast,
      dead: false,
    });
    world.nextPom = 1;
    stepWorld(world, CONFIG.fixedStep, []);
    expect(enemy.alive).toBe(false);
    const cork = world.corks[0];
    expect(cork?.hitsRemaining).toBe(1);
    // mine should be chain-scheduled (fuseLeft small) or detonated eventually; at least scheduled
    const mine = world.mines.find((m) => m.id === 1);
    expect(
      mine === undefined || mine.dead || (mine.fuseLeft !== null && mine.fuseLeft <= 0.12),
    ).toBe(true);
  });

  it('cooldowns and no-buffer/no-hold-through-cooldown', () => {
    const { world, player } = mortarWorld();
    const aim = 0;
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim }]);
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim }]);
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim }]); // tap fired
    expect(player.cooldown).toBeGreaterThan(0);
    // hold through cooldown end
    for (let i = 0; i < 200; i += 1)
      stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim }]);
    expect(world.shells).toHaveLength(1); // no second shot
    expect(player.fireHeld).toBeNull();
  });

  it('damage discards a held mortar gesture', () => {
    const { world, player } = mortarWorld();
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim: 0 }]);
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim: 0 }]);
    expect(player.fireHeld).not.toBeNull();
    // damage from another source clears gesture; release after does not fire
    damage(world, player);
    expect(player.fireHeld).toBeNull();
    expect(player.firePrev).toBe(true);
    const before = world.poms.length;
    const beforeShells = world.shells.length;
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim: 0 }]);
    expect(world.poms).toHaveLength(before);
    expect(world.shells).toHaveLength(beforeShells);
  });

  it('is deterministic for identical inputs and bounded 0.1s catch-up (12 steps)', () => {
    const commands: { x: number; y: number; turn: number; fire: boolean; aim: number }[] = [];
    for (let i = 0; i < 12; i += 1) {
      commands.push({ x: 0, y: 0, turn: 0, fire: i >= 3 && i < 7, aim: 0 });
    }
    const run = () => {
      const { world } = mortarWorld();
      for (const command of commands) {
        advanceWorld(world, CONFIG.fixedStep, [command]);
      }
      return {
        time: world.time,
        shells: world.shells.map((shell) => [shell.x, shell.y, shell.vx, shell.vy]),
        poms: world.poms.map((pom) => [pom.tx, pom.ty, pom.flight]),
        cooldown: world.players[0]?.cooldown,
        fireHeld: world.players[0]?.fireHeld,
      };
    };
    expect(run()).toEqual(run());
    const { world } = mortarWorld();
    for (const command of commands) advanceWorld(world, CONFIG.fixedStep, [command]);
    expect(world.time).toBeCloseTo(0.1, 8); // 12 * 1/120, bounded catch-up window
  });

  it('firePrev starts true and discard clears gesture', () => {
    const { world, player } = mortarWorld();
    expect(player.firePrev).toBe(true);
    expect(player.fireHeld).toBeNull();
    // held through start should not fire
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim: 0 }]);
    expect(world.shells).toHaveLength(0);
    expect(world.poms).toHaveLength(0);
    expect(player.fireHeld).toBeNull();
    // start gesture then discard
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: false, aim: 0 }]);
    stepWorld(world, CONFIG.fixedStep, [{ x: 0, y: 0, turn: 0, fire: true, aim: 0 }]);
    expect(player.fireHeld).not.toBeNull();
    discardGestures(world);
    expect(player.fireHeld).toBeNull();
    expect(player.firePrev).toBe(true);
  });
});
