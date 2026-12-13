import { CONFIG } from './config';
import { KINDS, MINE } from './sim/kinds';
import type { Cork, Effect, Mine, Pom, World } from './sim/types';
import { createTank, createWorld } from './sim/world';
import { createMotionWorld, isMotionScene, MOTION_SCENES } from './visual-motion-scenes';

// Curated test-build fixtures, never campaign rooms or a second renderer.
export const VISUAL_SCENES = [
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
      'Frozen invulnerability, sentry telegraph, shell factions, bounce ring, spark and poof.',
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
    id: 'bruiser-cracked',
    purpose: 'Healthy and cracked Bruiser art side by side for low-HP damage readability.',
  },
  {
    id: 'mines-armed',
    purpose: 'Unarmed, armed, and chain-fused jack-in-the-box mines on the floor.',
  },
  { id: 'wall-art', purpose: 'Wall SVG art on the border and on adjacent interior tiles.' },
  {
    id: 'lobber-pom',
    purpose: 'A lobbed pom in flight with its red landing ring above the floor.',
  },
  ...MOTION_SCENES,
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

export function createVisualWorld(name: VisualSceneId): World {
  if (!VISUAL_SCENES.some((scene) => scene.id === name)) {
    throw new Error(`Unknown visual scene: ${name}`);
  }
  if (isMotionScene(name)) {
    return createMotionWorld(name);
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
    case 'combat-feedback':
      first.invuln = CONFIG.postHitInvulnerability;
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
          age: 0.4,
          dead: false,
        },
      ];
      world.effects = stagedExplosion(470, 300);
      world.decals = [{ x: 470, y: 300, type: 'scorch', angle: 0.4, scale: 1.35 }];
      break;
    }
    case 'mine-blast': {
      const owner = createTank('p1', 'player', 190, 300);
      const disabled = createTank('p2', 'player', 330, 410);
      disabled.alive = false;
      disabled.hp = 0;
      world.players = [owner, disabled];
      world.mines = [{ id: 1, owner, x: 470, y: 300, faction: 'player', armed: 1, dead: true }];
      world.shells = [
        {
          id: 3,
          owner: 'p1',
          faction: 'player',
          x: 620,
          y: 210,
          vx: 330,
          vy: 0,
          bounces: 0,
          age: 0.4,
          dead: false,
        },
      ];
      world.effects = stagedExplosion(470, 300);
      world.decals = [{ x: 470, y: 300, type: 'scorch', angle: 0.9, scale: 1.35 }];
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
      const symbols = {
        sentry: 's',
        roamer: 'r',
        bruiser: 'b',
        lobber: 'l',
        prankster: 'm',
      } as const;
      world.enemies = kinds.map((kind, index) => {
        const positioned = createTank(
          `${symbols[kind]}${String(index)}`,
          'enemy',
          240 + index * 155,
          150,
          kind,
        );
        positioned.angle = -Math.PI / 2 + (index - 2) * 0.4;
        return positioned;
      });
      const bruiser = world.enemies[2];
      if (bruiser !== undefined) {
        bruiser.hp = 3;
        bruiser.ai.plan = {
          solution: {
            angle: 0,
            score: 1,
            segments: [
              { x1: bruiser.x + 18, y1: bruiser.y, x2: bruiser.x + 150, y2: bruiser.y - 40 },
              { x1: bruiser.x + 150, y1: bruiser.y - 40, x2: bruiser.x + 210, y2: bruiser.y + 70 },
            ],
          },
          time: KINDS.bruiser.teleBank / 2,
        };
      }
      break;
    }
    case 'bruiser-cracked': {
      const healthy = createTank('b0', 'enemy', 360, 210, 'bruiser');
      const cracked = createTank('b1', 'enemy', 620, 330, 'bruiser');
      healthy.angle = 0;
      cracked.angle = Math.PI / 3;
      cracked.hp = 2;
      world.enemies = [healthy, cracked];
      break;
    }
    case 'mines-armed': {
      const p1 = world.players[0];
      const p2 = world.players[1];
      if (p1 === undefined || p2 === undefined) {
        throw new Error('Mine fixture players missing');
      }
      const prankster = createTank('m0', 'enemy', 760, 210, 'prankster');
      world.enemies.push(prankster);
      const mines: Mine[] = [
        { id: 0, owner: p1, x: 320, y: 300, faction: 'player', armed: 0, dead: false },
        {
          id: 1,
          owner: p1,
          x: 520,
          y: 300,
          faction: 'player',
          armed: MINE.armPlayer,
          dead: false,
        },
        {
          id: 2,
          owner: prankster,
          x: 700,
          y: 300,
          faction: 'enemy',
          armed: MINE.arm,
          dead: false,
          fuse: 0.12,
        },
        { id: 3, owner: p2, x: 420, y: 410, faction: 'player', armed: MINE.armPlayer, dead: false },
      ];
      world.mines = mines;
      world.nextMine = mines.length;
      break;
    }
    case 'wall-art':
      world.walls.push(
        { x: 360, y: 250, w: CONFIG.tile, h: CONFIG.tile },
        { x: 400, y: 250, w: CONFIG.tile, h: CONFIG.tile },
        { x: 440, y: 250, w: CONFIG.tile, h: CONFIG.tile },
      );
      break;
    case 'lobber-pom': {
      const lobber = createTank('l0', 'enemy', 760, 150, 'lobber');
      lobber.angle = Math.PI * 0.75;
      world.enemies.push(lobber);
      const pom: Pom = {
        id: 1,
        faction: 'enemy',
        sx: lobber.x,
        sy: lobber.y,
        x: 560,
        y: 240,
        tx: 420,
        ty: 320,
        flight: KINDS.lobber.flight / 2,
        life: KINDS.lobber.flight,
        blast: KINDS.lobber.blast,
        dead: false,
      };
      world.poms = [pom];
      break;
    }
  }

  return world;
}
