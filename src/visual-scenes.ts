import { CONFIG } from './config';
import { BULWARK_BUMPER, MORTAR_WEAPON } from './sim/chassis';
import { KINDS, MINE } from './sim/kinds';
import type { Cork, Effect, Tank, World } from './sim/types';
import { createHordeWorld, createTank, createWorld } from './sim/world';
import { createMotionWorld, isMotionScene, MOTION_SCENES } from './visual-motion-scenes';

export const SHELL_TRAIL_WARM_TICKS = 12;

// Curated test-build fixtures, never campaign rooms or a second renderer.
export const VISUAL_SCENES = [
  {
    id: 'svg-atlas',
    purpose:
      'Every game SVG on one dummy map: floor, walls, gates, corks, bumper, mines, tanks, shells, poms, effects, decals, and pickup glow.',
  },
  {
    id: 'cork-atlas',
    purpose: 'Left to right: 3, 2, 1, 0 hits; the last slot is intentionally empty.',
  },
  {
    id: 'cork-isolated',
    purpose: 'Isolated damaged tiles with floor around cracks, chips, and shadows.',
  },
  {
    id: 'cork-adjacent',
    purpose: 'Adjacent 3, 2, 1, 3 hit tiles; intact follows heavily damaged.',
  },
  {
    id: 'cork-reversed',
    purpose: 'Same spatial arrangement as cork-adjacent, reversed draw iteration.',
  },
  { id: 'cork-aim-blocked', purpose: 'Primary aim stops at intact cork.' },
  {
    id: 'cork-aim-cleared',
    purpose: 'Same placement as blocked aim, but destroyed cork is open floor.',
  },
  {
    id: 'cork-aim-reflected',
    purpose: 'Primary guide reaches wood; reflected guide stops at cork.',
  },
  {
    id: 'combat-feedback',
    purpose:
      'Frozen invulnerability, sentry telegraph, shell factions, bounced shell art, spark and poof.',
  },
  {
    id: 'effects-atlas',
    purpose:
      'Spark, poof, shell-cancel, muzzle-flash, ricochet, and each explosion layer at frozen ages for SVG art review.',
  },
  {
    id: 'tank-kill',
    purpose:
      'Lethal tank explosion with a nearby shell and disabled partner to check combat readability.',
  },
  {
    id: 'revive-progress',
    purpose: 'Half-filled co-op revive ring around a wreck with its living partner nearby.',
  },
  {
    id: 'revive-protected',
    purpose: 'Revived player with the short protection ring and spent revive charge.',
  },
  {
    id: 'mine-blast',
    purpose:
      'Mine detonation explosion over its scorch with a nearby shell and disabled tank readable.',
  },
  {
    id: 'decal-atlas',
    purpose: 'Scorch and shattered-cork floor decals with rotation and scale variation.',
  },
  {
    id: 'enemy-kinds',
    purpose:
      'Sentry, Roamer, Bruiser, Lobber, and Prankster art, colors, labels, HP pips, and bank telegraph.',
  },
  {
    id: 'bruiser',
    purpose: 'A Bruiser at the default 1 HP ruleset for silhouette/readability coverage.',
  },
  {
    id: 'mines-armed',
    purpose:
      'Unarmed, P1/P2 armed, chain-fused, and warning jack-in-the-box mines with owner rings.',
  },
  { id: 'wall-art', purpose: 'Wall SVG art on the border and on adjacent interior tiles.' },
  {
    id: 'lobber-pom',
    purpose: 'A lobbed pom in flight with its owner-colored landing ring above the floor.',
  },
  {
    id: 'mortar-charge-preview',
    purpose:
      'P1 Mortar charging with shared floor marker, dashed guide, blast ring, and max-range tick.',
  },
  {
    id: 'mortar-charge-p2-preview',
    purpose: 'P2 Mortar charging so the orange owner cue can be checked against P1 blue.',
  },
  {
    id: 'mortar-range-clamped',
    purpose: 'A max-range charge whose landing point backs off an intact cork.',
  },
  {
    id: 'mortar-aim-guide',
    purpose:
      'Idle Mortar aim guides at a permanent wall and a rubber bumper with no reflected bounce preview.',
  },
  {
    id: 'mortar-arc-in-flight',
    purpose: 'A player Mortar arc with ground shadow, lift zoom, and its pulsing landing marker.',
  },
  {
    id: 'bulwark-ready',
    purpose: 'P1/P2 Bulwark shield arcs on hull facing, distinct from the dashed turret guide.',
  },
  {
    id: 'bulwark-deflect',
    purpose: 'A deflected shell with bounced shell art, contact ricochet, and cooling bumper.',
  },
  {
    id: 'bulwark-cooldown',
    purpose: 'An inactive dim bumper arc with its recharge progress ring.',
  },
  {
    id: 'decoy-lure',
    purpose:
      'A turretless Decoy hull between two enemies that aim at it while a closer Striker sits aside.',
  },
  {
    id: 'horde-gates',
    purpose:
      'Horde arena gates, mixed wave defenders, floor cork, and a planted teammate for readability.',
  },
  ...MOTION_SCENES,
  {
    id: 'guide-halos',
    purpose:
      'P1 aim guide, Bruiser bank telegraph, and disabled P2 wreck label for guide-halo readability.',
  },
  {
    id: 'shell-trails',
    purpose:
      'Moving player and enemy shells with fading owner-colored trails and bounced shell art.',
    warmRenderTicks: SHELL_TRAIL_WARM_TICKS,
  },
] as const;

export type VisualSceneId = (typeof VISUAL_SCENES)[number]['id'];

function cork(id: string, x: number, y: number, hitsRemaining: number): Cork {
  return {
    id,
    x,
    y,
    w: CONFIG.tile,
    h: CONFIG.tile,
    hitsRemaining,
    destroyed: hitsRemaining === 0,
  };
}

function stagedExplosion(x: number, y: number): Effect[] {
  return [
    { x, y, type: 'explosion-smoke', age: 0.16, life: 0.72, seed: 0.9 },
    { x, y, type: 'explosion-debris', age: 0.12, life: 0.5, seed: 1.7 },
    { x, y, type: 'explosion', age: 0.14, life: 0.38, seed: 2.5 },
    { x, y, type: 'explosion-flash', age: 0.05, life: 0.16, seed: 3.3 },
  ];
}

function createSvgAtlasFixture(): World {
  const world = createHordeWorld(0, 'coop');
  const horde = world.horde;
  if (horde === null) {
    throw new Error('Style atlas fixture missing horde state');
  }
  horde.phase = 'gate-telegraph';
  horde.wave = 1;
  horde.activeGates = world.gates.map((gate) => gate.id);
  world.enemies = [];

  const player = (
    id: string,
    x: number,
    chassis: 'striker' | 'mortar' | 'bulwark',
    angle: number,
  ): Tank => {
    const tank = createTank(id, 'player', x, 95, null, chassis);
    tank.angle = angle;
    tank.hullAngle = angle;
    return tank;
  };
  world.players = [
    player('p1', 80, 'striker', 0),
    player('p2', 150, 'striker', Math.PI / 2),
    player('p1', 220, 'mortar', 0),
    player('p2', 290, 'mortar', Math.PI),
    player('p1', 360, 'bulwark', 0),
    player('p2', 430, 'bulwark', Math.PI),
  ];

  const kinds = ['sentry', 'roamer', 'bruiser', 'lobber', 'prankster'] as const;
  world.enemies = kinds.map((kind, index) => {
    const enemy = createTank(
      `${kind[0] ?? 'e'}${String(index)}`,
      'enemy',
      550 + index * 74,
      95,
      kind,
    );
    enemy.angle = (index % 2 === 0 ? 0 : Math.PI) + index * 0.05;
    enemy.hullAngle = enemy.angle;
    return enemy;
  });

  world.corks = [
    cork('atlas-3', 80, 165, 3),
    cork('atlas-2', 120, 165, 2),
    cork('atlas-1', 160, 165, 1),
  ];
  world.bumpers = [
    { id: 'atlas-bumper', x: 220, y: 165, w: CONFIG.tile, h: CONFIG.tile, flash: 0.06 },
  ];
  world.mines = [
    {
      id: 1,
      ownerId: 'p1',
      x: 300,
      y: 185,
      faction: 'player',
      state: 'arming',
      age: 0.2,
      armLeft: MINE.arm / 2,
      fuseLeft: null,
      warnLeft: 0,
      dead: false,
    },
    {
      id: 2,
      ownerId: 'p2',
      x: 345,
      y: 185,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: null,
      warnLeft: 0,
      dead: false,
    },
  ];
  world.nextMine = 3;

  world.shells = [
    {
      id: 1,
      owner: 'p1',
      faction: 'player',
      x: 80,
      y: 245,
      vx: 260,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 0.2,
      dead: false,
    },
    {
      id: 2,
      owner: 'p2',
      faction: 'player',
      x: 125,
      y: 245,
      vx: 260,
      vy: 0,
      bounces: 1,
      maxBounces: 1,
      bumperBounces: 0,
      age: 0.3,
      dead: false,
    },
    {
      id: 3,
      owner: 's0',
      faction: 'enemy',
      x: 170,
      y: 245,
      vx: -230,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 0.4,
      dead: false,
    },
  ];
  world.nextShell = 4;
  world.shots = 3;

  world.poms = [
    {
      id: 1,
      kind: 'arc',
      faction: 'player',
      ownerId: 'p1',
      sx: 220,
      sy: 245,
      x: 260,
      y: 235,
      tx: 260,
      ty: 260,
      flight: 0.2,
      life: 0.6,
      blast: 40,
      dead: false,
    },
    {
      id: 2,
      kind: 'arc',
      faction: 'player',
      ownerId: 'p2',
      sx: 320,
      sy: 245,
      x: 350,
      y: 235,
      tx: 350,
      ty: 260,
      flight: 0.25,
      life: 0.6,
      blast: 40,
      dead: false,
    },
    {
      id: 3,
      kind: 'pom',
      faction: 'enemy',
      ownerId: 'l0',
      sx: 420,
      sy: 245,
      x: 450,
      y: 235,
      tx: 450,
      ty: 260,
      flight: 0.3,
      life: 0.6,
      blast: 40,
      dead: false,
    },
  ];
  world.nextPom = 4;

  world.decals = [
    { x: 540, y: 175, type: 'scorch', angle: 0.3, scale: 1 },
    { x: 610, y: 175, type: 'cork-crumbs', angle: -0.4, scale: 1 },
  ];

  const types = [
    'spark',
    'poof',
    'shell-cancel',
    'muzzle',
    'ricochet',
    'explosion-smoke',
    'explosion-debris',
    'explosion',
    'explosion-flash',
  ] as const;
  world.effects = types.map((type, index) => ({
    x: 90 + index * 72,
    y: 350,
    type,
    age: 0.1,
    life: 0.5,
    seed: 1.2 + index * 0.4,
    ...(type === 'muzzle' ? { angle: 0.6 } : {}),
    ...(type === 'ricochet' ? { angle: -0.9 } : {}),
  }));

  world.events = ['Synthetic visual fixture: svg-atlas'];
  return world;
}

function createHordeGatesFixture(): World {
  const world = createHordeWorld(0, 'coop');
  const horde = world.horde;
  if (horde === null) {
    throw new Error('Horde visual fixture missing horde state');
  }
  horde.phase = 'fighting';
  horde.wave = 5;
  horde.activeGates = world.gates.map((gate) => gate.id);
  world.enemies = [];
  const kinds = ['roamer', 'sentry', 'bruiser', 'lobber', 'prankster'] as const;
  const spots: readonly (readonly [number, number])[] = [
    [340, 240],
    [440, 300],
    [540, 360],
    [360, 380],
    [480, 220],
  ];
  kinds.forEach((kind, index) => {
    const id = `h${String(index)}`;
    const spot = spots[index] ?? [400, 300];
    const enemy = createTank(id, 'enemy', spot[0], spot[1], kind);
    enemy.cooldown = 2 + index * 0.3;
    enemy.phase = index;
    world.enemies.push(enemy);
    horde.waveEnemyIds.push(id);
  });
  horde.spawned = kinds.length;
  horde.alive = world.enemies.length;
  const firstGate = world.gates[0]?.id ?? 'north';
  const secondGate = world.gates[1]?.id ?? 'south';
  const thirdGate = world.gates[2]?.id ?? 'west';
  horde.queue = [
    { kind: 'roamer', gateId: firstGate, delay: 0.4 },
    { kind: 'lobber', gateId: secondGate, delay: 0.8 },
    { kind: 'prankster', gateId: thirdGate, delay: 1.1 },
  ];
  horde.stats = {
    wavesReached: 5,
    wavesCleared: 4,
    enemiesDestroyed: 11,
    playerDowns: 0,
    waveRevives: 0,
    time: 48.2,
    killsByKind: { sentry: 2, roamer: 5, bruiser: 2, lobber: 1, prankster: 1 },
    playerKills: [7, 4],
    downsByPlayer: [0, 0],
  };
  const p1 = createTank('p1', 'player', 250, 420);
  p1.angle = -Math.PI / 2;
  const p2 = createTank('p2', 'player', 680, 420);
  p2.angle = Math.PI;
  world.players = [p1, p2];
  world.events = ['Synthetic visual fixture: horde-gates'];
  return world;
}

export function createVisualWorld(name: VisualSceneId): World {
  if (!VISUAL_SCENES.some((scene) => scene.id === name)) {
    throw new Error(`Unknown visual scene: ${name}`);
  }
  if (isMotionScene(name)) {
    return createMotionWorld(name);
  }
  if (name === 'svg-atlas') {
    return createSvgAtlasFixture();
  }
  if (name === 'horde-gates') {
    return createHordeGatesFixture();
  }

  const world = createWorld(0, 'coop');
  world.walls = world.walls.filter(
    (wall) =>
      wall.x === 0 ||
      wall.x === CONFIG.width - CONFIG.tile ||
      wall.y === CONFIG.gridY ||
      wall.y === CONFIG.gridY + (CONFIG.rows - 1) * CONFIG.tile,
  );
  world.players = [createTank('p1', 'player', 200, 270), createTank('p2', 'player', 800, 450)];
  world.enemies = [createTank('s0', 'enemy', 800, 130)];
  world.corks = [];
  world.events = [`Synthetic visual fixture: ${name}`];

  const first = world.players[0];
  const enemy = world.enemies[0];
  if (first === undefined || enemy === undefined) {
    throw new Error('Visual fixture entities missing');
  }
  first.angle = 0;

  switch (name) {
    case 'cork-atlas':
      world.corks = [3, 2, 1, 0].map((hits, index) =>
        cork(`atlas-${String(index)}`, 240 + index * 80, 210, hits),
      );
      break;
    case 'cork-isolated':
      world.corks = [cork('isolated-2', 320, 250, 2), cork('isolated-1', 480, 250, 1)];
      break;
    case 'cork-adjacent':
    case 'cork-reversed':
      world.corks = [3, 2, 1, 3].map((hits, index) =>
        cork(`adjacent-${String(index)}`, 320 + index * 40, 250, hits),
      );
      if (name === 'cork-reversed') {
        world.corks.reverse();
      }
      break;
    case 'cork-aim-blocked':
    case 'cork-aim-cleared':
      world.corks = [cork('aim-target', 320, 250, name === 'cork-aim-cleared' ? 0 : 3)];
      break;
    case 'cork-aim-reflected':
      first.x = 300;
      first.y = 160;
      first.angle = Math.PI / 4;
      world.walls.push({ x: 400, y: 250, w: CONFIG.tile, h: CONFIG.tile });
      world.corks = [cork('reflection-target', 320, 330, 3)];
      break;
    case 'shell-trails': {
      const sentry = createTank('s0', 'enemy', 840, 430, 'sentry');
      sentry.cooldown = 999;
      world.players = [
        createTank('p1', 'player', 140, 430, null, 'decoy'),
        createTank('p2', 'player', 240, 430, null, 'decoy'),
      ];
      world.enemies = [sentry];
      world.corks = [];
      world.gates = [];
      world.bumpers = [];
      world.mines = [];
      world.poms = [];
      world.effects = [];
      world.decals = [];
      world.shells = [
        {
          id: 1,
          owner: 'p1',
          faction: 'player',
          x: 220,
          y: 170,
          vx: 330,
          vy: 0,
          bounces: 0,
          maxBounces: 1,
          bumperBounces: 0,
          age: 0.3,
          dead: false,
        },
        {
          id: 2,
          owner: 'p2',
          faction: 'player',
          x: 300,
          y: 270,
          vx: 330,
          vy: 0,
          bounces: 1,
          maxBounces: 1,
          bumperBounces: 0,
          age: 0.4,
          dead: false,
        },
        {
          id: 3,
          owner: 's0',
          faction: 'enemy',
          x: 380,
          y: 370,
          vx: 200,
          vy: 0,
          bounces: 0,
          maxBounces: 1,
          bumperBounces: 0,
          age: 0.5,
          dead: false,
        },
      ];
      world.nextShell = 4;
      world.shots = 3;
      break;
    }
    case 'guide-halos': {
      const dead = world.players[1];
      if (dead === undefined) {
        throw new Error('Guide halo fixture player missing');
      }
      dead.alive = false;
      dead.hp = 0;
      const bruiser = createTank('b0', 'enemy', 760, 200, 'bruiser');
      bruiser.ai.plan = {
        solution: {
          angle: Math.PI,
          score: 1,
          segments: [
            { x1: 775, y1: 200, x2: 560, y2: 200 },
            { x1: 560, y1: 200, x2: 460, y2: 120 },
          ],
        },
        time: KINDS.bruiser.teleBank / 2,
      };
      world.enemies = [bruiser];
      break;
    }
    case 'combat-feedback':
      first.invuln = 0.6;
      enemy.charge = CONFIG.enemyTelegraph / 2;
      world.shells = [
        {
          id: 0,
          owner: 'p1',
          faction: 'player',
          x: 360,
          y: 200,
          vx: 330,
          vy: 0,
          bounces: 0,
          maxBounces: 1,
          bumperBounces: 0,
          age: 0.3,
          dead: false,
        },
        {
          id: 1,
          owner: 'p2',
          faction: 'player',
          x: 440,
          y: 200,
          vx: 0,
          vy: -330,
          bounces: 1,
          maxBounces: 1,
          bumperBounces: 0,
          age: 0.5,
          dead: false,
        },
        {
          id: 2,
          owner: 's0',
          faction: 'enemy',
          x: 520,
          y: 200,
          vx: -200,
          vy: 0,
          bounces: 0,
          maxBounces: 1,
          bumperBounces: 0,
          age: 0.8,
          dead: false,
        },
      ];
      world.nextShell = 3;
      world.shots = 3;
      world.effects = [
        { x: 400, y: 330, type: 'spark', age: 0.08, life: 0.22, seed: 2.4 },
        { x: 520, y: 330, type: 'poof', age: 0.1, life: 0.4, seed: 1.2 },
      ];
      break;
    case 'effects-atlas':
      world.effects = [
        { x: 220, y: 260, type: 'spark', age: 0.08, life: 0.22, seed: 0.4 },
        { x: 380, y: 260, type: 'poof', age: 0.18, life: 0.52, seed: 1.1 },
        { x: 540, y: 260, type: 'shell-cancel', age: 0.08, life: 0.22, seed: 2.2 },
        { x: 700, y: 260, type: 'muzzle', age: 0.03, life: 0.14, seed: 4.4, angle: 0.7 },
        { x: 860, y: 260, type: 'ricochet', age: 0.05, life: 0.22, seed: 5.5, angle: -1.1 },
        { x: 360, y: 400, type: 'explosion-smoke', age: 0.16, life: 0.72, seed: 0.9 },
        { x: 500, y: 400, type: 'explosion-debris', age: 0.12, life: 0.5, seed: 1.7 },
        { x: 640, y: 400, type: 'explosion', age: 0.14, life: 0.38, seed: 2.5 },
        { x: 780, y: 400, type: 'explosion-flash', age: 0.05, life: 0.16, seed: 3.3 },
      ];
      break;
    case 'tank-kill': {
      const victim = createTank('s0', 'enemy', 470, 300, 'roamer');
      victim.alive = false;
      victim.hp = 0;
      const disabled = createTank('p2', 'player', 330, 410);
      disabled.alive = false;
      disabled.hp = 0;
      world.players = [createTank('p1', 'player', 190, 300), disabled];
      world.enemies = [victim];
      world.shells = [
        {
          id: 3,
          owner: 'p1',
          faction: 'player',
          x: 620,
          y: 210,
          vx: 330,
          vy: 0,
          bounces: 1,
          maxBounces: 1,
          bumperBounces: 0,
          age: 0.4,
          dead: false,
        },
      ];
      world.effects = stagedExplosion(470, 300);
      world.decals = [{ x: 470, y: 300, type: 'scorch', angle: 0.4, scale: 1.35 }];
      break;
    }
    case 'revive-progress': {
      const [alive, dead] = world.players;
      if (alive === undefined || dead === undefined) {
        throw new Error('Revive fixture players missing');
      }
      dead.alive = false;
      dead.hp = 0;
      dead.reviveProgress = CONFIG.reviveHold / 2;
      alive.x = dead.x + CONFIG.reviveRange / 2;
      alive.y = dead.y;
      break;
    }
    case 'revive-protected': {
      const revived = world.players[1];
      if (revived === undefined) {
        throw new Error('Revive protection fixture player missing');
      }
      revived.invuln = CONFIG.reviveProtection;
      world.reviveUsed = true;
      break;
    }
    case 'mine-blast': {
      const owner = createTank('p1', 'player', 190, 300);
      const disabled = createTank('p2', 'player', 330, 410);
      disabled.alive = false;
      disabled.hp = 0;
      world.players = [owner, disabled];
      world.mines = [
        {
          id: 1,
          ownerId: owner.id,
          x: 470,
          y: 300,
          faction: 'player',
          state: 'warning',
          age: 1,
          armLeft: 0,
          fuseLeft: MINE.fusePlayer,
          warnLeft: MINE.warn / 2,
          dead: true,
        },
      ];
      world.shells = [
        {
          id: 3,
          owner: 'p1',
          faction: 'player',
          x: 620,
          y: 210,
          vx: 330,
          vy: 0,
          bounces: 1,
          maxBounces: 1,
          bumperBounces: 0,
          age: 0.4,
          dead: false,
        },
      ];
      world.effects = stagedExplosion(470, 300);
      world.decals = [{ x: 470, y: 300, type: 'scorch', angle: 0.2, scale: 1.35 }];
      break;
    }
    case 'decal-atlas':
      world.decals = [
        { x: 300, y: 300, type: 'scorch', angle: 0.4, scale: 1.2 },
        { x: 520, y: 300, type: 'cork-crumbs', angle: -0.7, scale: 0.9 },
      ];
      break;
    case 'enemy-kinds': {
      const kinds = ['sentry', 'roamer', 'bruiser', 'lobber', 'prankster'] as const;
      const ids = ['s0', 'r1', 'b2', 'l3', 'm4'];
      world.enemies = kinds.map((kind, index) =>
        createTank(ids[index] ?? `e${String(index)}`, 'enemy', 340 + index * 120, 270, kind),
      );
      const bruiser = world.enemies[2];
      if (bruiser !== undefined) {
        bruiser.charge = 0.5;
        bruiser.ai.plan = {
          solution: { angle: -Math.PI / 4, segments: [], score: 0.5 },
          time: 0.4,
        };
      }
      break;
    }
    case 'bruiser': {
      // PR 3 makes all tanks 1 HP; keep the bruiser silhouette/readability coverage.
      world.enemies = [createTank('b1', 'enemy', 480, 280, 'bruiser')];
      break;
    }
    case 'mines-armed': {
      const owner = world.players[0];
      if (owner === undefined) {
        throw new Error('Missing player for mine scene');
      }
      const enemy = world.enemies[0];
      if (enemy === undefined) {
        throw new Error('Missing enemy for mine scene');
      }
      world.nextMine = 5;
      world.mines = [
        {
          id: 1,
          ownerId: owner.id,
          x: 420,
          y: 300,
          faction: 'player',
          state: 'arming',
          age: 0,
          armLeft: MINE.armPlayer,
          fuseLeft: MINE.fusePlayer,
          warnLeft: 0,
          dead: false,
        },
        {
          id: 2,
          ownerId: owner.id,
          x: 520,
          y: 300,
          faction: 'player',
          state: 'armed',
          age: 1,
          armLeft: 0,
          fuseLeft: MINE.fusePlayer,
          warnLeft: 0,
          dead: false,
        },
        {
          id: 3,
          ownerId: enemy.id,
          x: 620,
          y: 300,
          faction: 'enemy',
          state: 'armed',
          age: 1,
          armLeft: 0,
          fuseLeft: MINE.chainDelay,
          warnLeft: 0,
          dead: false,
        },
        {
          id: 4,
          ownerId: owner.id,
          x: 720,
          y: 300,
          faction: 'player',
          state: 'warning',
          age: 2,
          armLeft: 0,
          fuseLeft: null,
          warnLeft: MINE.warn / 2,
          dead: false,
        },
        {
          id: 5,
          ownerId: 'p2',
          x: 820,
          y: 300,
          faction: 'player',
          state: 'armed',
          age: 1,
          armLeft: 0,
          fuseLeft: MINE.fusePlayer,
          warnLeft: 0,
          dead: false,
        },
      ];
      break;
    }
    case 'wall-art':
      world.walls = [
        { x: 0, y: CONFIG.gridY, w: CONFIG.tile, h: CONFIG.tile },
        { x: CONFIG.tile, y: CONFIG.gridY, w: CONFIG.tile, h: CONFIG.tile },
        { x: 360, y: 250, w: CONFIG.tile, h: CONFIG.tile },
        { x: 400, y: 250, w: CONFIG.tile, h: CONFIG.tile },
        { x: 440, y: 250, w: CONFIG.tile, h: CONFIG.tile },
      ];
      break;
    case 'mortar-charge-preview': {
      world.players = [
        createTank('p1', 'player', 260, 300, null, 'mortar'),
        createTank('p2', 'player', 800, 450),
      ];
      const mortar = world.players[0];
      if (mortar === undefined) {
        throw new Error('Mortar fixture player missing');
      }
      mortar.angle = 0;
      mortar.fireHeld = 0.6;
      break;
    }
    case 'mortar-charge-p2-preview': {
      world.players = [
        createTank('p1', 'player', 200, 180),
        createTank('p2', 'player', 800, 450, null, 'mortar'),
      ];
      const mortar = world.players[1];
      if (mortar === undefined) {
        throw new Error('Mortar fixture player missing');
      }
      mortar.angle = Math.PI;
      mortar.fireHeld = 0.8;
      break;
    }
    case 'mortar-range-clamped': {
      world.players = [
        createTank('p1', 'player', 200, 200, null, 'mortar'),
        createTank('p2', 'player', 800, 450),
      ];
      const mortar = world.players[0];
      if (mortar === undefined) {
        throw new Error('Mortar fixture player missing');
      }
      mortar.angle = 0;
      mortar.fireHeld = MORTAR_WEAPON.groundLock;
      world.corks = [cork('range-clamp', 520, 200, 3)];
      break;
    }
    case 'mortar-aim-guide': {
      const wallMortar = createTank('p1', 'player', 300, 140, null, 'mortar');
      wallMortar.angle = 0;
      const bumperMortar = createTank('p2', 'player', 560, 300, null, 'mortar');
      bumperMortar.angle = 0;
      world.players = [wallMortar, bumperMortar];
      world.enemies = [];
      world.walls = world.walls.filter(
        (wall) =>
          wall.x === 0 ||
          wall.x === CONFIG.width - CONFIG.tile ||
          wall.y === CONFIG.gridY ||
          wall.y === CONFIG.gridY + (CONFIG.rows - 1) * CONFIG.tile,
      );
      world.walls.push({ x: 400, y: 120, w: CONFIG.tile, h: CONFIG.tile * 2 });
      world.bumpers = [{ id: 'o1', x: 680, y: 300, w: CONFIG.tile, h: CONFIG.tile, flash: 0 }];
      break;
    }
    case 'mortar-arc-in-flight': {
      world.players = [
        createTank('p1', 'player', 260, 300, null, 'mortar'),
        createTank('p2', 'player', 800, 450),
      ];
      world.nextPom = 1;
      world.poms = [
        {
          id: 1,
          kind: 'arc',
          faction: 'player',
          ownerId: 'p1',
          sx: 260,
          sy: 300,
          x: 420,
          y: 250,
          tx: 520,
          ty: 300,
          flight: MORTAR_WEAPON.flight * 0.45,
          life: MORTAR_WEAPON.flight,
          blast: MORTAR_WEAPON.blast,
          dead: false,
        },
      ];
      break;
    }
    case 'bulwark-ready': {
      const p1 = createTank('p1', 'player', 300, 270, null, 'bulwark');
      p1.hullAngle = 0;
      p1.angle = -Math.PI / 2;
      const p2 = createTank('p2', 'player', 680, 300, null, 'bulwark');
      p2.hullAngle = Math.PI;
      p2.angle = 0;
      world.players = [p1, p2];
      world.enemies = [];
      break;
    }
    case 'bulwark-deflect': {
      const p1 = createTank('p1', 'player', 300, 270, null, 'bulwark');
      p1.hullAngle = 0;
      p1.angle = 0;
      p1.bumperCooldown = BULWARK_BUMPER.cooldown - 0.4;
      world.players = [p1, createTank('p2', 'player', 760, 450, null, 'striker')];
      world.enemies = [];
      world.nextShell = 1;
      world.shots = 1;
      world.shells = [
        {
          id: 1,
          owner: 's0',
          faction: 'enemy',
          x: 350,
          y: 270,
          vx: CONFIG.shellSpeed,
          vy: 0,
          bounces: 1,
          maxBounces: 1,
          bumperBounces: 0,
          age: 0.3,
          dead: false,
        },
      ];
      world.effects = [
        { x: 318, y: 270, type: 'ricochet', age: 0.05, life: 0.22, seed: 1.5, angle: 0 },
      ];
      break;
    }
    case 'bulwark-cooldown': {
      const p1 = createTank('p1', 'player', 300, 270, null, 'bulwark');
      p1.hullAngle = 0;
      p1.angle = 0;
      p1.bumperCooldown = BULWARK_BUMPER.cooldown / 2;
      world.players = [p1, createTank('p2', 'player', 760, 450, null, 'striker')];
      world.enemies = [];
      break;
    }
    case 'decoy-lure': {
      const decoy = createTank('p1', 'player', 340, 270, null, 'decoy');
      decoy.angle = 0;
      const partner = createTank('p2', 'player', 230, 200, null, 'striker');
      partner.angle = Math.PI / 2;
      const left = createTank('s0', 'enemy', 160, 270, 'sentry');
      left.angle = 0;
      left.cooldown = 999;
      left.charge = CONFIG.enemyTelegraph / 2;
      left.targetId = 'p1';
      const right = createTank('r1', 'enemy', 560, 270, 'roamer');
      right.angle = Math.PI;
      right.cooldown = 999;
      right.charge = KINDS.roamer.tele / 2;
      right.targetId = 'p1';
      world.players = [decoy, partner];
      world.enemies = [left, right];
      break;
    }
    case 'lobber-pom':
      world.enemies = [createTank('l0', 'enemy', 300, 360, 'lobber')];
      world.nextPom = 1;
      world.poms = [
        {
          id: 1,
          kind: 'pom',
          faction: 'enemy',
          ownerId: 'l0',
          sx: 300,
          sy: 360,
          x: 360,
          y: 260,
          tx: 420,
          ty: 320,
          flight: KINDS.lobber.flight * 0.4,
          life: KINDS.lobber.flight,
          blast: KINDS.lobber.blast,
          dead: false,
        },
      ];
      break;
  }

  return world;
}
