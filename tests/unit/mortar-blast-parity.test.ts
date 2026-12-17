import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { arcLandingPoint, arcRange } from '../../src/sim/ballistics';
import { MORTAR_WEAPON } from '../../src/sim/chassis';
import { explodeBlast, launchArc } from '../../src/sim/combat';
import { KINDS, MINE } from '../../src/sim/kinds';
import { updatePoms } from '../../src/sim/poms';
import type { Pom, Tank, World } from '../../src/sim/types';
import { createEmptyWorld, createTank } from '../../src/sim/world';

function pomAt(kind: Pom['kind'], tx: number, ty: number, blast: number): Pom {
  return {
    id: 1,
    kind,
    faction: 'player',
    ownerId: 'p1',
    sx: tx,
    sy: ty,
    x: tx,
    y: ty,
    tx,
    ty,
    flight: CONFIG.fixedStep,
    life: 1,
    blast,
    dead: false,
  };
}

function armedMine(id: number, x: number, y: number): World['mines'][number] {
  return {
    id,
    ownerId: 'p1',
    x,
    y,
    faction: 'player',
    state: 'armed',
    age: 1,
    armLeft: 0,
    fuseLeft: 20,
    warnLeft: 0,
    dead: false,
  };
}

function blastWorld(): { world: World; target: Tank } {
  const world = createEmptyWorld('solo');
  const target = createTank('e1', 'enemy', 350, 300, 'sentry');
  world.enemies = [target];
  return { world, target };
}

describe('Mortar arc blast parity (PR4 slice 04b)', () => {
  it('player arcs use the mine blast radius; enemy poms keep r46', () => {
    const arc = blastWorld();
    arc.target.x = 370;
    arc.world.poms = [pomAt('arc', 300, 300, MORTAR_WEAPON.blast)];
    expect(MORTAR_WEAPON.blast).toBe(MINE.blast);
    updatePoms(arc.world, CONFIG.fixedStep, []);
    expect(arc.target.alive).toBe(false);

    const pom = blastWorld();
    pom.target.x = 370;
    pom.world.poms = [pomAt('pom', 300, 300, KINDS.lobber.blast)];
    updatePoms(pom.world, CONFIG.fixedStep, []);
    expect(pom.target.alive).toBe(true);
  });

  it('player arcs destroy close cork and chip edge cork like mines', () => {
    const close = blastWorld();
    close.target.alive = true;
    close.world.enemies = [];
    close.world.corks = [
      { id: 'near', x: 280, y: 280, w: 40, h: 40, hitsRemaining: 3, destroyed: false },
    ];
    close.world.poms = [pomAt('arc', 300, 300, MORTAR_WEAPON.blast)];
    updatePoms(close.world, CONFIG.fixedStep, []);
    expect(close.world.corks[0]?.hitsRemaining).toBe(0);
    expect(close.world.corks[0]?.destroyed).toBe(true);

    const edge = blastWorld();
    edge.world.enemies = [];
    edge.world.corks = [
      { id: 'edge', x: 355, y: 280, w: 40, h: 40, hitsRemaining: 3, destroyed: false },
    ];
    edge.world.poms = [pomAt('arc', 300, 300, MORTAR_WEAPON.blast)];
    updatePoms(edge.world, CONFIG.fixedStep, []);
    expect(edge.world.corks[0]?.hitsRemaining).toBe(2);
    expect(edge.world.corks[0]?.destroyed).toBe(false);
  });

  it('player arcs chain mines out to the full blast radius; enemy poms do not', () => {
    const arc = blastWorld();
    arc.world.enemies = [];
    arc.world.mines = [armedMine(1, 360, 300)];
    arc.world.poms = [pomAt('arc', 300, 300, MORTAR_WEAPON.blast)];
    updatePoms(arc.world, CONFIG.fixedStep, []);
    expect(arc.world.mines[0]?.fuseLeft).toBeLessThanOrEqual(0.12);

    const pom = blastWorld();
    pom.world.enemies = [];
    pom.world.mines = [armedMine(1, 360, 300)];
    pom.world.poms = [pomAt('pom', 300, 300, KINDS.lobber.blast)];
    updatePoms(pom.world, CONFIG.fixedStep, []);
    expect(pom.world.mines[0]?.fuseLeft).toBe(20);
  });

  it('player arc blasts are blocked by permanent walls like other ground blasts', () => {
    const { world, target } = blastWorld();
    target.x = 350;
    world.walls = [{ x: 320, y: 270, w: 10, h: 60 }];
    world.poms = [pomAt('arc', 300, 300, MORTAR_WEAPON.blast)];
    updatePoms(world, CONFIG.fixedStep, []);
    expect(target.alive).toBe(true);
  });

  it('mine and arc blast sources share radius, cork and chain behavior', () => {
    const make = (source: 'mine' | 'arc') => {
      const { world } = blastWorld();
      world.enemies = [];
      world.corks = [
        { id: 'near', x: 280, y: 280, w: 40, h: 40, hitsRemaining: 3, destroyed: false },
      ];
      world.mines = [armedMine(1, 360, 300)];
      explodeBlast(
        world,
        {
          x: 300,
          y: 300,
          radius: MINE.blast,
          corkRadius: MINE.blast * 0.8,
          faction: 'player',
          source,
          chainRadius: MINE.blast,
        },
        [],
      );
      return world;
    };

    const mine = make('mine');
    const arc = make('arc');
    expect(arc.corks.map((cork) => cork.hitsRemaining)).toEqual(
      mine.corks.map((cork) => cork.hitsRemaining),
    );
    expect(arc.mines.map((mineEntity) => mineEntity.fuseLeft)).toEqual(
      mine.mines.map((mineEntity) => mineEntity.fuseLeft),
    );
  });
});

describe('shared Mortar landing helper (PR4 slice 04b)', () => {
  it('arcRange clamps to min/max and grows linearly with hold time', () => {
    expect(arcRange(0)).toBe(MORTAR_WEAPON.minRange);
    expect(arcRange(MORTAR_WEAPON.tapMax)).toBe(MORTAR_WEAPON.minRange);
    expect(arcRange(0.5)).toBeCloseTo(165, 8);
    expect(arcRange(10)).toBe(MORTAR_WEAPON.maxRange);
  });

  it('arcLandingPoint matches the landed pom for the same hold', () => {
    const { world, player } = (() => {
      const world = createEmptyWorld('solo');
      const player = createTank('p1', 'player', 200, 300, null, 'mortar');
      player.angle = 0;
      world.players = [player];
      world.corks = [
        { id: 'c1', x: 360, y: 290, w: 40, h: 40, hitsRemaining: 3, destroyed: false },
      ];
      return { world, player };
    })();

    const preview = arcLandingPoint(world, player, 0.5);
    launchArc(world, player, 0.5);
    const pom = world.poms[0];
    expect(pom).toBeDefined();
    if (pom !== undefined) {
      expect(pom.tx).toBeCloseTo(preview.x, 8);
      expect(pom.ty).toBeCloseTo(preview.y, 8);
    }
  });

  it('arcLandingPoint is pure and changes immediately when a blocking cork is destroyed', () => {
    const world = createEmptyWorld('solo');
    const player = createTank('p1', 'player', 200, 300, null, 'mortar');
    player.angle = 0;
    world.players = [player];
    world.corks = [{ id: 'c1', x: 360, y: 290, w: 40, h: 40, hitsRemaining: 3, destroyed: false }];

    const blocked = arcLandingPoint(world, player, 0.5);
    expect(blocked.x).toBeLessThan(360);
    expect(world.corks[0]?.hitsRemaining).toBe(3);

    const cork = world.corks[0];
    if (cork !== undefined) {
      world.corks[0] = { ...cork, destroyed: true, hitsRemaining: 0 };
    }
    const cleared = arcLandingPoint(world, player, 0.5);
    expect(cleared.x).toBeCloseTo(365, 8);
    expect(cleared.y).toBeCloseTo(300, 8);
  });
});
