import { CONFIG } from '../config';
import { bodyHeading } from '../presentation/body-heading';
import { arcLandingPoint } from '../sim/ballistics';
import { firstTerrain, isSolidCork, reflect } from '../sim/collision';
import { BULWARK_BUMPER, CHASSIS, MORTAR_WEAPON, STRIKER } from '../sim/chassis';
import { ENEMY_REGISTRY, enemyEntryForKind } from '../sim/enemy-registry';
import { KINDS, MINE, type EnemyKindSpec } from '../sim/kinds';
import type {
  Bumper,
  Cork,
  Effect,
  EffectType,
  Faction,
  Shell,
  Tank,
  Wall,
  World,
} from '../sim/types';
import { reviveCandidate } from '../sim/world';
import { ASSET_MANIFEST } from './asset-manifest';
import { computeCanvasSize } from './canvas-size';

// Rendering only needs this narrow slice of the Canvas API. Keeping the surface
// explicit lets unit tests prove rendering is read-only without a DOM.
export type RenderContext = Pick<
  CanvasRenderingContext2D,
  | 'globalAlpha'
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'font'
  | 'textAlign'
  | 'save'
  | 'restore'
  | 'beginPath'
  | 'closePath'
  | 'fill'
  | 'stroke'
  | 'fillRect'
  | 'strokeRect'
  | 'clearRect'
  | 'moveTo'
  | 'lineTo'
  | 'bezierCurveTo'
  | 'arc'
  | 'ellipse'
  | 'roundRect'
  | 'translate'
  | 'rotate'
  | 'scale'
  | 'setTransform'
  | 'setLineDash'
  | 'createPattern'
  | 'drawImage'
  | 'fillText'
>;

export interface RenderCanvas {
  width: number;
  height: number;
  getContext(contextId: '2d'): RenderContext | null;
  getBoundingClientRect(): { readonly width: number; readonly height: number };
}

export type CorkImageId = 'cork-3' | 'cork-2' | 'cork-1';
export type CorkImages = Partial<Record<CorkImageId, CanvasImageSource>>;

export type TankArtId =
  | 'tank-p1'
  | 'tank-p2'
  | 'tank-mortar-p1'
  | 'tank-mortar-p2'
  | 'tank-bulwark-p1'
  | 'tank-bulwark-p2'
  | 'tank-sentry'
  | 'tank-roamer'
  | 'tank-bruiser'
  | 'tank-lobber'
  | 'tank-prankster';

export type TankLayers = {
  readonly hull: CanvasImageSource;
  readonly turret: CanvasImageSource | null;
  readonly key: CanvasImageSource | null;
  readonly clamps?: CanvasImageSource | null;
};

export type TankImages = Partial<Record<TankArtId, TankLayers>>;

export type SpriteArtId =
  | 'mine-armed'
  | 'tile-mine-armed'
  | 'mine-unarmed'
  | 'pom'
  | 'pom-marker'
  | 'shell-player'
  | 'shell-p2'
  | 'shell-enemy'
  | 'shell-mortar-p1'
  | 'shell-mortar-p2'
  | 'fx-spark'
  | 'fx-poof'
  | 'fx-explosion'
  | 'fx-explosion-flash'
  | 'fx-explosion-debris'
  | 'fx-explosion-smoke'
  | 'fx-shell-cancel'
  | 'fx-muzzle-flash'
  | 'fx-ricochet'
  | 'fx-pickup-glow'
  | 'prop-bumper'
  | 'prop-horde-gate'
  | 'decal-scorch'
  | 'decal-cork-crumbs';

export type SpriteImages = Partial<Record<SpriteArtId, CanvasImageSource>>;

export interface Renderer {
  resize(): void;
  render(world: World, debug?: boolean): void;
  /** Creates the world-anchored floor pattern; false keeps the procedural floor. */
  setFloorPattern(image: CanvasImageSource): boolean;
  /** Supplies the decoded wall SVG; rendering falls back to canvas walls until set. */
  setWallImage(image: CanvasImageSource): void;
  /** Supplies decoded cork SVGs; stages absent here keep procedural drawing. */
  setCorkImages(images: CorkImages): void;
  /** Supplies split tank SVGs; tanks without a full layer set keep procedural drawing. */
  setTankImages(images: TankImages): void;
  /** Supplies sprite/fx SVGs; each id without an image keeps procedural drawing. */
  setSpriteImages(images: SpriteImages): void;
}

const EFFECT_ART_IDS = {
  spark: 'fx-spark',
  poof: 'fx-poof',
  muzzle: 'fx-muzzle-flash',
  ricochet: 'fx-ricochet',
  'shell-cancel': 'fx-shell-cancel',
  'explosion-flash': 'fx-explosion-flash',
  explosion: 'fx-explosion',
  'explosion-debris': 'fx-explosion-debris',
  'explosion-smoke': 'fx-explosion-smoke',
} as const satisfies Record<EffectType, SpriteArtId>;

const ENEMY_ART_IDS = {
  sentry: 'tank-sentry',
  roamer: 'tank-roamer',
  bruiser: 'tank-bruiser',
  lobber: 'tank-lobber',
  prankster: 'tank-prankster',
} as const satisfies Record<Exclude<Tank['kind'], null>, TankArtId>;

function tankArtId(tank: Tank): TankArtId | null {
  if (tank.faction === 'player') {
    const blue = tank.id === 'p1';
    if (tank.chassis === 'mortar') {
      return blue ? 'tank-mortar-p1' : 'tank-mortar-p2';
    }
    if (tank.chassis === 'bulwark') {
      return blue ? 'tank-bulwark-p1' : 'tank-bulwark-p2';
    }
    return blue ? 'tank-p1' : 'tank-p2';
  }
  return tank.kind === null ? null : ENEMY_ART_IDS[tank.kind];
}

function enemyLabel(kind: Tank['kind']): string {
  return kind === null ? 'S' : (enemyEntryForKind(ENEMY_REGISTRY, kind)?.label ?? 'S');
}

function enemyLight(kind: Tank['kind']): string {
  return kind === null
    ? '#e4a2b9'
    : (enemyEntryForKind(ENEMY_REGISTRY, kind)?.lightColor ?? '#e4a2b9');
}

function ownerColor(faction: Faction, ownerId: string): string {
  if (faction === 'enemy') {
    return KINDS.lobber.color;
  }
  return ownerId === 'p2' ? '#ed9c40' : '#378ebb';
}

/** Draws the pulsing sticker-halo underlay for tabletop pickups. */
export function drawPickupGlow(
  ctx: RenderContext,
  image: CanvasImageSource,
  x: number,
  y: number,
  time: number,
): void {
  const size =
    ASSET_MANIFEST['fx-pickup-glow'].sizeTiles * CONFIG.tile * (0.92 + 0.1 * Math.sin(time * 4));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.6);
  ctx.drawImage(image, -size / 2, -size / 2, size, size);
  ctx.restore();
}

export function createRenderer(canvas: RenderCanvas): Renderer {
  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('Canvas 2D context is unavailable');
  }

  const ctx = context;
  let scaleX = 1;
  let scaleY = 1;
  let floorPattern: CanvasPattern | null = null;
  let wallImage: CanvasImageSource | null = null;
  let corkImages: CorkImages = {};
  let tankImages: TankImages = {};
  let spriteImages: SpriteImages = {};

  const spriteSize = (id: SpriteArtId): number => ASSET_MANIFEST[id].sizeTiles * CONFIG.tile;

  const rounded = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill?: string,
    stroke?: string,
  ): void => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill !== undefined) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke !== undefined) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  };

  const drawFloor = (world: World): void => {
    if (floorPattern !== null) {
      ctx.save();
      ctx.fillStyle = floorPattern;
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
      ctx.restore();
    } else {
      ctx.fillStyle = '#e6d3ac';
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

      for (let y = 0; y < CONFIG.height; y += 45) {
        ctx.fillStyle = (y / 45) % 2 ? '#e4cea5' : '#ead8b6';
        ctx.fillRect(0, y, CONFIG.width, 44);
        ctx.strokeStyle = '#c3a16d25';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(CONFIG.width, y + 0.5);
        ctx.stroke();
      }

      ctx.strokeStyle = '#ab89552c';
      ctx.lineWidth = 0.7;
      for (let i = 0; i < 38; i += 1) {
        const x = (i * 151 + 37) % CONFIG.width;
        const y = (i * 83 + 19) % CONFIG.height;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + 20, y - 3, x + 50, y + 4, x + 85, y);
        ctx.stroke();
      }
    }

    for (const player of world.players) {
      ctx.strokeStyle = player.id === 'p1' ? '#297fa43b' : '#be6b303b';
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(player.spawnX, player.spawnY, 23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  };

  const drawDecals = (world: World): void => {
    for (const decal of world.decals) {
      const artId: SpriteArtId = decal.type === 'scorch' ? 'decal-scorch' : 'decal-cork-crumbs';
      const image = spriteImages[artId];
      if (image === undefined) {
        continue;
      }
      const size = spriteSize(artId) * decal.scale;
      ctx.save();
      ctx.translate(decal.x, decal.y);
      ctx.rotate(decal.angle);
      ctx.drawImage(image, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  };

  const drawWall = (wall: Wall): void => {
    // The SVG is decoded once by the loader; the existing canvas transform
    // scales it to the backing store. Tiling keeps one manifest-sized face per
    // cell even when a fixture supplies a rectangular wall. No per-wall cache
    // is built in A2.
    if (wallImage !== null) {
      const size = ASSET_MANIFEST.wall.sizeTiles * CONFIG.tile;
      const columns = Math.ceil(wall.w / size);
      const rows = Math.ceil(wall.h / size);
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          ctx.drawImage(wallImage, wall.x + column * size, wall.y + row * size, size, size);
        }
      }
      return;
    }

    rounded(wall.x + 2, wall.y + 5, 37, 37, 5, '#6548262a');
    rounded(wall.x + 1, wall.y + 1, 38, 37, 5, '#b88650', '#9a6d3c');
    rounded(wall.x + 3, wall.y + 2, 34, 31, 4, '#d4aa70');
    ctx.strokeStyle = '#eccb92';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(wall.x + 7, wall.y + 5);
    ctx.lineTo(wall.x + 32, wall.y + 5);
    ctx.stroke();

    ctx.strokeStyle = '#b4864e66';
    ctx.lineWidth = 0.8;
    for (let j = 0; j < 3; j += 1) {
      const y = wall.y + 12 + j * 7;
      ctx.beginPath();
      ctx.moveTo(wall.x + 6, y);
      ctx.bezierCurveTo(wall.x + 15, y - 3, wall.x + 23, y + 3, wall.x + 33, y - 1);
      ctx.stroke();
    }

    ctx.fillStyle = '#aa7b4955';
    ctx.beginPath();
    ctx.ellipse(wall.x + 25, wall.y + 22, 4, 2, 0, 0, 7);
    ctx.fill();
  };

  const drawBumperProp = (bumper: Bumper): void => {
    const flash = Math.max(0, Math.min(1, bumper.flash / CONFIG.bumperFlashTime));
    const centerX = bumper.x + bumper.w / 2;
    const centerY = bumper.y + bumper.h / 2;
    const size = spriteSize('prop-bumper');
    const image = spriteImages['prop-bumper'];
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(1 + 0.08 * flash, 1 - 0.12 * flash);
    if (image !== undefined) {
      ctx.drawImage(image, -size / 2, -size / 2, size, size);
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.beginPath();
      ctx.arc(0, size * 0.03, size * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ec4899';
      ctx.strokeStyle = '#831843';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f472b6';
      ctx.strokeStyle = '#fbcfe8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.27, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.23, Math.PI * 1.1, Math.PI * 1.6);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-size * 0.05, -size * 0.05, size * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
    if (flash > 0) {
      ctx.globalAlpha = 0.25 * flash;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const drawGates = (world: World): void => {
    if (world.gates.length === 0) return;
    const horde = world.horde;
    const warning = world.runKind === 'horde' && horde !== null && horde.phase === 'gate-telegraph';
    const active = new Set(horde?.activeGates ?? []);
    const gateImage = spriteImages['prop-horde-gate'];
    const glowImage = spriteImages['fx-pickup-glow'];
    const size = spriteSize('prop-horde-gate');

    for (const gate of world.gates) {
      const isWarning = warning && active.has(gate.id);
      ctx.save();
      ctx.translate(gate.x, gate.y);
      if (isWarning) {
        if (glowImage !== undefined) {
          drawPickupGlow(ctx, glowImage, 0, 0, world.time * 1.8);
        } else {
          ctx.globalAlpha = 0.35 + 0.25 * Math.abs(Math.sin(world.time * 6));
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(0, 0, size * 0.62, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      ctx.rotate(gate.angle);
      if (gateImage !== undefined) {
        ctx.drawImage(gateImage, -size / 2, -size / 2, size, size);
        ctx.restore();
        continue;
      }
      rounded(
        -size * 0.42,
        -size * 0.36,
        size * 0.84,
        size * 0.72,
        size * 0.14,
        '#d4aa70',
        '#9a6d3c',
      );
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-size * 0.22, -size * 0.2);
      ctx.lineTo(size * 0.02, 0);
      ctx.lineTo(-size * 0.22, size * 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(size * 0.02, -size * 0.2);
      ctx.lineTo(size * 0.26, 0);
      ctx.lineTo(size * 0.02, size * 0.2);
      ctx.stroke();
      ctx.restore();
    }
  };

  const drawCork = (cork: Cork): void => {
    const damage = cork.hitsRemaining >= 3 ? 0 : cork.hitsRemaining === 2 ? 1 : 2;
    const imageId: CorkImageId = damage === 0 ? 'cork-3' : damage === 1 ? 'cork-2' : 'cork-1';
    const image = corkImages[imageId];

    if (image !== undefined) {
      const size = ASSET_MANIFEST[imageId].sizeTiles * CONFIG.tile;
      ctx.drawImage(image, cork.x, cork.y, size, size);
      return;
    }

    // Cork outlines must not inherit the previous tile's crack stroke width.
    ctx.lineWidth = 1;
    rounded(cork.x + 2, cork.y + 5, 37, 37, 5, '#826c472a');
    rounded(cork.x + 1, cork.y + 1, 38, 37, 5, '#bea374', '#826c47');
    rounded(cork.x + 3, cork.y + 2, 34, 31, 4, undefined, '#e2cca0');

    ctx.strokeStyle = '#a8845580';
    ctx.lineWidth = 1.3;
    for (let index = 0; index < 3; index += 1) {
      const y = cork.y + 12 + index * 7;
      ctx.beginPath();
      ctx.moveTo(cork.x + 8, y);
      ctx.lineTo(cork.x + 32, y);
      ctx.stroke();
    }

    // Damage paths use tile-local 0..1 coordinates so they scale with the cork
    // cell. Values stay at least half the crack stroke inside the 38x37 face.
    const tilePoint = (x: number, y: number): readonly [number, number] => [
      cork.x + x * cork.w,
      cork.y + y * cork.h,
    ];

    const trace = (points: readonly (readonly [number, number])[]): void => {
      const first = points[0];
      if (first === undefined) {
        return;
      }
      ctx.beginPath();
      const start = tilePoint(first[0], first[1]);
      ctx.moveTo(start[0], start[1]);
      for (let index = 1; index < points.length; index += 1) {
        const point = points[index];
        if (point === undefined) {
          continue;
        }
        const [x, y] = tilePoint(point[0], point[1]);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    const fillChip = (points: readonly (readonly [number, number])[]): void => {
      const first = points[0];
      if (first === undefined) {
        return;
      }
      ctx.beginPath();
      const start = tilePoint(first[0], first[1]);
      ctx.moveTo(start[0], start[1]);
      for (let index = 1; index < points.length; index += 1) {
        const point = points[index];
        if (point === undefined) {
          continue;
        }
        const [x, y] = tilePoint(point[0], point[1]);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    };

    if (damage >= 1) {
      ctx.strokeStyle = '#705a40';
      ctx.lineWidth = 3;
      trace([
        [0.74, 0.28],
        [0.86, 0.54],
        [0.68, 0.68],
        [0.8, 0.84],
        [0.72, 0.88],
      ]);
      trace([
        [0.86, 0.54],
        [0.92, 0.34],
      ]);
      trace([
        [0.68, 0.68],
        [0.42, 0.74],
      ]);
    }

    if (damage >= 2) {
      trace([
        [0.9, 0.26],
        [0.82, 0.52],
        [0.9, 0.68],
        [0.78, 0.82],
        [0.88, 0.88],
      ]);
      trace([
        [0.22, 0.64],
        [0.44, 0.76],
        [0.34, 0.86],
      ]);
      trace([
        [0.9, 0.24],
        [0.86, 0.4],
        [0.92, 0.48],
      ]);

      ctx.fillStyle = '#a2875e';
      fillChip([
        [0.4, 0.74],
        [0.54, 0.8],
        [0.44, 0.86],
      ]);
      fillChip([
        [0.74, 0.58],
        [0.86, 0.62],
        [0.78, 0.72],
      ]);
    }
  };

  const drawArcPreview = (world: World, player: Tank): void => {
    const hold = player.fireHeld ?? MORTAR_WEAPON.tapMax;
    const landing = arcLandingPoint(world, player, hold);
    const color = ownerColor(player.faction, player.id);
    const dx = Math.cos(player.angle);
    const dy = Math.sin(player.angle);
    const markerSize = spriteSize('pom-marker');

    ctx.save();
    ctx.strokeStyle = `${color}99`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(player.x + dx * 27, player.y + dy * 27);
    ctx.lineTo(landing.x, landing.y);
    ctx.stroke();

    const maxX = player.x + dx * MORTAR_WEAPON.maxRange;
    const maxY = player.y + dy * MORTAR_WEAPON.maxRange;
    ctx.strokeStyle = `${color}66`;
    ctx.beginPath();
    ctx.moveTo(maxX - dy * 6, maxY + dx * 6);
    ctx.lineTo(maxX + dy * 6, maxY - dx * 6);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = `${color}1f`;
    ctx.strokeStyle = `${color}b3`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(landing.x, landing.y, MORTAR_WEAPON.blast, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const image = spriteImages['pom-marker'];
    if (image !== undefined) {
      ctx.drawImage(
        image,
        landing.x - markerSize / 2,
        landing.y - markerSize / 2,
        markerSize,
        markerSize,
      );
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(landing.x, landing.y, markerSize / 2 - 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(landing.x - 7, landing.y);
    ctx.lineTo(landing.x + 7, landing.y);
    ctx.moveTo(landing.x, landing.y - 7);
    ctx.lineTo(landing.x, landing.y + 7);
    ctx.stroke();
    ctx.restore();
  };

  const drawAim = (world: World, player: Tank): void => {
    if (!player.alive) {
      return;
    }
    if (player.chassis === 'mortar' && player.fireHeld !== null) {
      drawArcPreview(world, player);
      return;
    }
    if (player.aimLineShots <= 0) {
      return;
    }

    const dx = Math.cos(player.angle);
    const dy = Math.sin(player.angle);
    const spec = CHASSIS[player.chassis ?? STRIKER.id];
    const hit = firstTerrain(world, player.x, player.y, dx * 350, dy * 350);
    const length = hit === null ? 110 : 350 * hit.t;

    ctx.strokeStyle = player.id === 'p1' ? '#17688980' : '#ae572980';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(player.x + dx * 27, player.y + dy * 27);
    ctx.lineTo(player.x + dx * length, player.y + dy * length);
    ctx.stroke();

    if (
      hit !== null &&
      !hit.ambiguous &&
      ((hit.kind === 'wall' && spec.wallBounces > 0) || hit.kind === 'bumper')
    ) {
      const reflected = reflect(dx, dy, hit.nx, hit.ny);
      const x = player.x + dx * length + hit.nx * 0.05;
      const y = player.y + dy * length + hit.ny * 0.05;
      const second = firstTerrain(world, x, y, reflected.x * 130, reflected.y * 130);
      const secondLength = second === null ? 130 : 130 * second.t;

      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + reflected.x * secondLength, y + reflected.y * secondLength);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.setLineDash([]);
  };

  const drawSvgTank = (
    tank: Tank,
    world: World,
    hull: CanvasImageSource,
    turret: CanvasImageSource,
    key: CanvasImageSource | null,
    clamps: CanvasImageSource | null,
    headingAngle: number,
    dark: string,
    light: string,
    spec: EnemyKindSpec | null,
  ): void => {
    const artId = tankArtId(tank);
    if (artId === null) {
      return;
    }
    const size = ASSET_MANIFEST[artId].sizeTiles * CONFIG.tile;
    const half = size / 2;
    const isPlayer = tank.faction === 'player';

    ctx.save();
    ctx.rotate(headingAngle);
    ctx.drawImage(hull, -half, -half, size, size);
    if (clamps !== null) {
      const locked = isPlayer
        ? tank.groundLock > 0 || tank.fireHeld !== null
        : tank.groundLock > 0 || tank.charge > 0;
      if (locked) {
        ctx.drawImage(clamps, -half, -half, size, size);
      }
    }
    if (key !== null) {
      ctx.save();
      const winding = isPlayer
        ? tank.cooldown > 0
        : tank.charge > 0 || (tank.kind === 'bruiser' && tank.ai.plan !== null);
      ctx.scale(1, winding ? Math.cos(world.time * 22) : 1);
      ctx.drawImage(key, -half, -half, size, size);
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(tank.angle);
    ctx.drawImage(turret, -half, -half, size, size);
    ctx.restore();

    if (tank.charge > 0) {
      const telegraph = spec === null || spec.tele <= 0 ? CONFIG.enemyTelegraph : spec.tele;
      const charge = tank.charge / telegraph;
      ctx.save();
      ctx.rotate(tank.angle);
      ctx.fillStyle = `rgba(255, 238, 138, ${String(0.35 + charge * 0.65)})`;
      ctx.beginPath();
      ctx.arc(25, 0, 5 + charge * 7, 0, 7);
      ctx.fill();
      ctx.strokeStyle = '#fff0ad';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 19 + charge * 3, 0, 7);
      ctx.stroke();
      ctx.restore();
    }

    if (!isPlayer && tank.maxHp > 1) {
      const pipWidth = 4;
      const pipGap = 1.5;
      const totalWidth = tank.maxHp * pipWidth + (tank.maxHp - 1) * pipGap;
      const start = -totalWidth / 2;
      for (let index = 0; index < tank.maxHp; index += 1) {
        ctx.fillStyle = index < tank.hp ? light : dark;
        ctx.fillRect(start + index * (pipWidth + pipGap), -35, pipWidth, 2.5);
      }
    }

    ctx.fillStyle = isPlayer ? '#263d46' : dark;
    ctx.font = '800 9px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(isPlayer ? tank.id.toUpperCase() : enemyLabel(tank.kind), 0, -23);
  };

  const drawReviveRing = (tank: Tank, world: World): void => {
    const candidate = reviveCandidate(world);
    if (candidate === null || candidate.dead.id !== tank.id) return;

    const color = ownerColor(candidate.alive.faction, candidate.alive.id);
    const progress = Math.max(0, Math.min(1, tank.reviveProgress / CONFIG.reviveHold));
    ctx.save();
    ctx.strokeStyle = `${color}33`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, CONFIG.reviveRange, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = `${color}44`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
    if (progress > 0) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawBumper = (tank: Tank): void => {
    const color = ownerColor(tank.faction, tank.id);
    const { arc, cooldown } = BULWARK_BUMPER;
    const start = tank.hullAngle - arc / 2;
    const end = tank.hullAngle + arc / 2;
    const remaining = Math.max(0, tank.bumperCooldown);
    ctx.save();
    if (remaining <= 1e-8) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 23, start, end);
      ctx.stroke();
      ctx.strokeStyle = `${color}55`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 19, start, end);
      ctx.stroke();
    } else {
      const progress = 1 - Math.max(0, Math.min(1, remaining / cooldown));
      ctx.strokeStyle = `${color}44`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 23, start, end);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 23, start, start + arc * progress);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawTank = (tank: Tank, world: World): void => {
    if (!tank.alive && tank.faction === 'enemy') {
      return;
    }

    const isPlayer = tank.faction === 'player';
    const blue = tank.id === 'p1';
    const spec = tank.kind === null ? null : KINDS[tank.kind];
    const main = isPlayer ? (blue ? '#378ebb' : '#ed9c40') : (spec?.color ?? '#b86280');
    const dark = isPlayer ? (blue ? '#226080' : '#9d5e27') : (spec?.dark ?? '#78384e');
    const light = isPlayer
      ? blue
        ? '#8bd5ec'
        : '#ffd18b'
      : tank.kind === null
        ? '#e4a2b9'
        : enemyLight(tank.kind);

    // Procedural body art points up, while the heading is a direction angle (0 = east).
    // Body and turret use separate absolute angles around the same center.
    const heading = bodyHeading(tank);
    const bodyAngle = heading + Math.PI / 2;

    ctx.save();
    ctx.translate(tank.x, tank.y);

    if (!tank.alive) {
      ctx.globalAlpha = 0.8;
      ctx.save();
      ctx.rotate(bodyAngle);
      rounded(-17, -13, 34, 30, 7, '#9a8e79');
      rounded(-12, -12, 24, 24, 5, '#b1a38b', '#7e7769');
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#665f50';
      ctx.beginPath();
      ctx.moveTo(-6, -6);
      ctx.lineTo(6, 6);
      ctx.moveTo(6, -6);
      ctx.lineTo(-6, 6);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#514e46';
      ctx.font = 'bold 9px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(`${tank.id.toUpperCase()} OUT`, 0, 29);
      if (world.runKind === 'horde' && world.mode === 'coop') {
        ctx.fillStyle = '#514e46cc';
        ctx.font = 'bold 7px system-ui';
        ctx.fillText('Returns at wave clear', 0, 39);
        ctx.font = 'bold 9px system-ui';
      }
      drawReviveRing(tank, world);
      ctx.restore();
      return;
    }

    if (tank.invuln > 0) {
      ctx.globalAlpha = 0.58 + 0.42 * Math.abs(Math.sin(world.time * 20));
      ctx.strokeStyle = '#fff9dd';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, 7);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (tank.chassis === 'mortar' && (tank.cooldown > 0 || tank.groundLock > 0)) {
      const color = ownerColor(tank.faction, tank.id);
      const remaining = Math.max(tank.cooldown, tank.groundLock);
      const duration = Math.max(MORTAR_WEAPON.lobCooldown, MORTAR_WEAPON.groundLock);
      const progress = 1 - Math.max(0, Math.min(1, remaining / duration));
      ctx.save();
      ctx.fillStyle = `${color}12`;
      ctx.strokeStyle = `${color}66`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (tank.faction === 'player' && tank.chassis === 'bulwark') {
      drawBumper(tank);
    }

    const artId = tankArtId(tank);
    const layers = artId === null ? undefined : tankImages[artId];
    if (layers !== undefined && layers.turret !== null) {
      drawSvgTank(
        tank,
        world,
        layers.hull,
        layers.turret,
        layers.key,
        layers.clamps ?? null,
        heading,
        dark,
        light,
        spec,
      );
      ctx.restore();
      return;
    }

    // The shadow keeps its world-space offset while its footprint turns.
    ctx.save();
    ctx.translate(0, 6);
    ctx.rotate(bodyAngle);
    rounded(-17, -13, 34, 27, 7, '#53422830');
    ctx.restore();

    ctx.save();
    ctx.rotate(bodyAngle);
    rounded(-17, -13, 9, 27, 4, '#454e50');
    rounded(8, -13, 9, 27, 4, '#454e50');
    ctx.strokeStyle = '#87918a';
    ctx.lineWidth = 1.5;
    for (let j = -9; j < 12; j += 5) {
      const offset = tank.track % 5;
      ctx.beginPath();
      ctx.moveTo(-15, j + offset - 2);
      ctx.lineTo(-10, j + offset - 2);
      ctx.moveTo(10, j + offset - 2);
      ctx.lineTo(15, j + offset - 2);
      ctx.stroke();
    }

    if (isPlayer && tank.chassis === 'bulwark') {
      rounded(-14, -15, 28, 30, 7, main, dark);
      rounded(-11, -17, 22, 5, 2, light, dark);
    } else if (isPlayer) {
      rounded(-12, -14, 24, 28, 6, main, dark);
    } else if (tank.kind === 'roamer') {
      rounded(-13, -13, 26, 26, 7, main, dark);
      rounded(-8, 2, 16, 6, 3, '#00000022');
    } else if (tank.kind === 'bruiser') {
      ctx.fillStyle = main;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(16, -7);
      ctx.lineTo(15, 14);
      ctx.lineTo(0, 16);
      ctx.lineTo(-15, 14);
      ctx.lineTo(-16, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      rounded(-13, -10, 6, 18, 2, dark);
      rounded(7, -10, 6, 18, 2, dark);
    } else if (tank.kind === 'lobber') {
      rounded(-12, -13, 24, 26, 9, main, dark);
      ctx.fillStyle = '#ffffff55';
      ctx.beginPath();
      ctx.ellipse(0, -4, 7, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (tank.kind === 'prankster') {
      ctx.fillStyle = main;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(14, 0);
      ctx.lineTo(0, 15);
      ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = main;
      ctx.strokeStyle = dark;
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(14, -5);
      ctx.lineTo(12, 13);
      ctx.lineTo(-12, 13);
      ctx.lineTo(-14, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.strokeStyle = light;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -10);
    ctx.lineTo(7, -10);
    ctx.stroke();

    ctx.fillStyle = dark;
    if (isPlayer && blue) {
      ctx.beginPath();
      ctx.arc(-7, 8, 2.5, 0, 7);
      ctx.fill();
    } else {
      ctx.fillRect(-9, 6, 5, 5);
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(tank.angle);
    rounded(2, -4.5, 21, 9, 3, dark);
    rounded(7, -3, 17, 6, 2, main);
    rounded(20, -5, 5, 10, 2, dark);
    ctx.fillStyle = '#fff4c4';
    ctx.fillRect(23, -2, 2, 4);

    if (tank.charge > 0) {
      const telegraph = spec === null || spec.tele <= 0 ? CONFIG.enemyTelegraph : spec.tele;
      const charge = tank.charge / telegraph;
      ctx.fillStyle = `rgba(255, 238, 138, ${String(0.35 + charge * 0.65)})`;
      ctx.beginPath();
      ctx.arc(25, 0, 5 + charge * 7, 0, 7);
      ctx.fill();
      ctx.strokeStyle = '#fff0ad';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 19 + charge * 3, 0, 7);
      ctx.stroke();
    }

    ctx.restore();

    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, 7);
    ctx.fill();
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.arc(0, -1, 8, 0, 7);
    ctx.fill();

    ctx.save();
    ctx.rotate(tank.angle);
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(2, -3);
    ctx.lineTo(2, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (!isPlayer && tank.maxHp > 1) {
      const pipWidth = 4;
      const pipGap = 1.5;
      const totalWidth = tank.maxHp * pipWidth + (tank.maxHp - 1) * pipGap;
      const start = -totalWidth / 2;
      for (let index = 0; index < tank.maxHp; index += 1) {
        ctx.fillStyle = index < tank.hp ? light : dark;
        ctx.fillRect(start + index * (pipWidth + pipGap), -35, pipWidth, 2.5);
      }
    }

    ctx.fillStyle = isPlayer ? '#263d46' : dark;
    ctx.font = '800 9px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(isPlayer ? tank.id.toUpperCase() : enemyLabel(tank.kind), 0, -23);
    ctx.restore();
  };

  const drawTelegraphs = (world: World): void => {
    for (const enemy of world.enemies) {
      if (!enemy.alive || enemy.ai.plan === null) {
        continue;
      }
      const segments = enemy.ai.plan.solution.segments;
      if (segments.length === 0) {
        continue;
      }

      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = '#d61f3f';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      for (const segment of segments) {
        ctx.moveTo(segment.x1, segment.y1);
        ctx.lineTo(segment.x2, segment.y2);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      const last = segments[segments.length - 1];
      if (last !== undefined) {
        ctx.beginPath();
        ctx.arc(last.x2, last.y2, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  const drawMines = (world: World): void => {
    for (const mine of world.mines) {
      if (mine.dead) {
        continue;
      }
      const armed = mine.state !== 'arming';
      const warning = mine.state === 'warning';
      const artId: SpriteArtId = armed
        ? spriteImages['tile-mine-armed'] !== undefined
          ? 'tile-mine-armed'
          : 'mine-armed'
        : 'mine-unarmed';
      const image = spriteImages[artId];

      ctx.save();
      ctx.translate(mine.x, mine.y);
      if (image !== undefined) {
        const size = spriteSize(artId);
        ctx.drawImage(image, -size / 2, -size / 2, size, size);
      } else {
        ctx.fillStyle = '#3f322a44';
        ctx.beginPath();
        ctx.ellipse(0, 5, 12, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        rounded(
          -9,
          -9,
          18,
          18,
          4,
          warning ? '#ff8a3a' : armed ? '#e8b23a' : '#8b8578',
          armed ? '#7c4b0a' : '#5c584e',
        );
        rounded(-10, -11, 20, 5, 2, warning ? '#d94a2b' : armed ? '#c43b3b' : '#6f6a5e', '#4d3a24');
      }

      if (armed) {
        if (mine.faction === 'player') {
          const color = ownerColor(mine.faction, mine.ownerId);
          ctx.save();
          ctx.globalAlpha = warning ? 0.5 : 0.18;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.setLineDash(warning ? [] : [6, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, MINE.blast, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(world.time * 7));
        ctx.fillStyle = warning ? '#ffd0a0' : '#ffe36e';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = warning ? '#ff5a2a' : '#c43b3b';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = '#fff4c4';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();

      if (warning) {
        ctx.save();
        ctx.globalAlpha = 0.4 + 0.4 * Math.abs(Math.sin(world.time * 10));
        ctx.strokeStyle = '#ff8a3a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 10 + (1 - mine.warnLeft / MINE.warn) * 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  };

  const drawPomMarkers = (world: World): void => {
    for (const pom of world.poms) {
      if (pom.dead) {
        continue;
      }
      const progress = pom.life > 0 ? 1 - pom.flight / pom.life : 1;
      const remaining = Math.max(0, pom.life - pom.flight);
      const pulse = remaining <= 0.3 ? 0.55 + 0.45 * Math.abs(Math.sin(world.time * 24)) : 1;
      const color = ownerColor(pom.faction, pom.ownerId);
      const image = spriteImages['pom-marker'];
      const size = spriteSize('pom-marker');

      ctx.save();
      ctx.translate(pom.tx, pom.ty);
      ctx.globalAlpha = (0.45 + 0.55 * progress) * pulse;
      if (image !== undefined) {
        ctx.drawImage(image, -size / 2, -size / 2, size, size);
      }
      ctx.fillStyle = `${color}1f`;
      ctx.strokeStyle = `${color}cc`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, pom.blast, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, size / 2 - 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      ctx.moveTo(0, -7);
      ctx.lineTo(0, 7);
      ctx.stroke();
      ctx.restore();
    }
  };

  const drawPoms = (world: World): void => {
    for (const pom of world.poms) {
      if (pom.dead) {
        continue;
      }
      const progress = pom.life > 0 ? 1 - pom.flight / pom.life : 1;
      const lift = Math.sin(progress * Math.PI) * 18;
      const zoom = 1 + (pom.life > 0 ? Math.min(pom.flight / pom.life, 1) : 1) * 0.14;
      const artId: SpriteArtId =
        pom.kind === 'arc' ? (pom.ownerId === 'p2' ? 'shell-mortar-p2' : 'shell-mortar-p1') : 'pom';
      const image = spriteImages[artId];

      ctx.save();
      ctx.fillStyle = '#1b141055';
      ctx.beginPath();
      ctx.arc(pom.x, pom.y, 8 + progress * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(pom.x, pom.y - lift);
      ctx.scale(zoom, zoom);
      // One shell silhouette for Mortar arcs and Lobber poms; color carries ownership.
      ctx.rotate(Math.atan2(pom.ty - pom.sy, pom.tx - pom.sx));
      if (image !== undefined) {
        const size = spriteSize(artId);
        ctx.drawImage(image, -size / 2, -size / 2, size, size);
      }
      ctx.restore();
    }
  };

  const drawShell = (shell: Shell): void => {
    const artId: SpriteArtId =
      shell.faction === 'enemy'
        ? 'shell-enemy'
        : shell.owner === 'p2'
          ? 'shell-p2'
          : 'shell-player';
    const image = spriteImages[artId];
    ctx.save();
    ctx.translate(shell.x, shell.y);
    ctx.rotate(Math.atan2(shell.vy, shell.vx));
    if (image !== undefined) {
      const size = spriteSize(artId);
      ctx.drawImage(image, -size / 2, -size / 2, size, size);
    }
    if (shell.bounces > 0) {
      ctx.strokeStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, 7);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawEffect = (effect: Effect): void => {
    const progress = effect.age / effect.life;
    const artId = EFFECT_ART_IDS[effect.type];
    const image = spriteImages[artId];
    if (image !== undefined) {
      const size = spriteSize(artId);
      ctx.save();
      ctx.globalAlpha = 1 - progress;
      ctx.translate(effect.x, effect.y);
      ctx.rotate(effect.angle ?? effect.seed);
      ctx.drawImage(image, -size / 2, -size / 2, size, size);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.globalAlpha = 1 - progress;

    if (
      effect.type === 'spark' ||
      effect.type === 'ricochet' ||
      effect.type === 'muzzle' ||
      effect.type === 'shell-cancel'
    ) {
      ctx.strokeStyle = '#fff6b7';
      ctx.lineWidth = 2;
      for (let index = 0; index < 5; index += 1) {
        const angle = index * 1.256 + effect.seed;
        const radius = 3 + progress * 12;
        ctx.beginPath();
        ctx.moveTo(
          effect.x + Math.cos(angle) * radius * 0.4,
          effect.y + Math.sin(angle) * radius * 0.4,
        );
        ctx.lineTo(effect.x + Math.cos(angle) * radius, effect.y + Math.sin(angle) * radius);
        ctx.stroke();
      }
    } else if (effect.type === 'explosion-flash') {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, 8 + progress * 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffdf0';
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, 4 + progress * 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (effect.type === 'explosion') {
      const colors = ['#ea580c', '#f59e0b', '#fde047'];
      for (let index = 0; index < 6; index += 1) {
        const angle = (index * Math.PI) / 3 + effect.seed;
        const distance = progress * 12;
        ctx.fillStyle = colors[index % colors.length] ?? '#ea580c';
        ctx.beginPath();
        ctx.arc(
          effect.x + Math.cos(angle) * distance,
          effect.y + Math.sin(angle) * distance,
          6 + (1 - progress) * 10,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    } else if (effect.type === 'explosion-debris') {
      ctx.fillStyle = '#4b423b';
      for (let index = 0; index < 8; index += 1) {
        const angle = (index * Math.PI) / 4 + effect.seed;
        const distance = 4 + progress * 26;
        ctx.fillRect(
          effect.x + Math.cos(angle) * distance - 2,
          effect.y + Math.sin(angle) * distance - 1.5,
          4,
          3,
        );
      }
    } else if (effect.type === 'explosion-smoke') {
      ctx.fillStyle = '#786c63';
      for (let index = 0; index < 5; index += 1) {
        const angle = (index * Math.PI) / 2.5 + effect.seed;
        ctx.beginPath();
        ctx.arc(
          effect.x + Math.cos(angle) * progress * 10,
          effect.y + Math.sin(angle) * progress * 10 - progress * 6,
          6 + progress * 8,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#fff6df';
      for (let index = 0; index < 6; index += 1) {
        const angle = (index * Math.PI) / 3 + effect.seed;
        ctx.beginPath();
        ctx.arc(
          effect.x + Math.cos(angle) * progress * 22,
          effect.y + Math.sin(angle) * progress * 22,
          3 + (1 - progress) * 5,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }

    ctx.restore();
  };

  const drawGeometry = (world: World): void => {
    ctx.save();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = '#00eac177';
    for (const wall of world.walls) {
      ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
    }
    for (const cork of world.corks) {
      if (isSolidCork(cork)) {
        ctx.strokeRect(cork.x, cork.y, cork.w, cork.h);
      }
    }
    for (const bumper of world.bumpers) {
      ctx.strokeRect(bumper.x, bumper.y, bumper.w, bumper.h);
    }
    for (const tank of [...world.players, ...world.enemies]) {
      ctx.strokeStyle = tank.alive ? '#003eff' : '#777';
      ctx.beginPath();
      ctx.arc(tank.x, tank.y, tank.r, 0, 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tank.x, tank.y);
      ctx.lineTo(tank.x + Math.cos(tank.angle) * 27, tank.y + Math.sin(tank.angle) * 27);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f000ee';
    for (const shell of world.shells) {
      ctx.beginPath();
      ctx.arc(shell.x, shell.y, CONFIG.shellRadius, 0, 7);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffb000';
    for (const mine of world.mines) {
      if (!mine.dead) {
        ctx.beginPath();
        ctx.arc(mine.x, mine.y, MINE.r, 0, 7);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = '#00b3ff';
    for (const pom of world.poms) {
      if (!pom.dead) {
        ctx.beginPath();
        ctx.arc(pom.tx, pom.ty, pom.blast, 0, 7);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  return {
    resize(): void {
      const rect = canvas.getBoundingClientRect();
      const { width, height } = computeCanvasSize(
        rect.width,
        rect.height,
        window.devicePixelRatio || 1,
      );

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      scaleX = width / CONFIG.width;
      scaleY = height / CONFIG.height;
    },

    setFloorPattern(image: CanvasImageSource): boolean {
      const pattern = ctx.createPattern(image, 'repeat');
      if (pattern === null) {
        return false;
      }
      floorPattern = pattern;
      return true;
    },

    setWallImage(image: CanvasImageSource): void {
      wallImage = image;
    },

    setCorkImages(images: CorkImages): void {
      corkImages = { ...images };
    },

    setTankImages(images: TankImages): void {
      tankImages = { ...images };
    },

    setSpriteImages(images: SpriteImages): void {
      spriteImages = { ...images };
    },

    render(world: World, debug = false): void {
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      ctx.clearRect(0, 0, CONFIG.width, CONFIG.height);
      drawFloor(world);
      drawDecals(world);
      for (const player of world.players) {
        if (!player.alive) {
          drawTank(player, world);
        }
      }
      drawMines(world);

      for (const player of world.players) {
        if (player.alive) {
          drawAim(world, player);
        }
      }
      for (const wall of world.walls) {
        drawWall(wall);
      }
      for (const cork of world.corks) {
        if (isSolidCork(cork)) {
          drawCork(cork);
        }
      }
      for (const bumper of world.bumpers) {
        drawBumperProp(bumper);
      }
      drawGates(world);
      drawTelegraphs(world);
      drawPomMarkers(world);
      for (const enemy of world.enemies) {
        drawTank(enemy, world);
      }
      for (const player of world.players) {
        if (player.alive) {
          drawTank(player, world);
        }
      }
      for (const shell of world.shells) {
        drawShell(shell);
      }
      drawPoms(world);
      for (const effect of world.effects) {
        drawEffect(effect);
      }
      if (debug) {
        drawGeometry(world);
      }
    },
  };
}
