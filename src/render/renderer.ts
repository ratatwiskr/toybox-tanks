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
import { DEFAULT_VISUAL_OPTIONS, type VisualOptions } from './visual-options';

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
  | 'mine-unarmed'
  | 'pom'
  | 'pom-marker'
  | 'shell-player'
  | 'shell-p2'
  | 'shell-enemy'
  | 'shell-player-bounced'
  | 'shell-p2-bounced'
  | 'shell-enemy-bounced'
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
  /** Creates the world-anchored floor pattern; false leaves the previous pattern. */
  setFloorPattern(image: CanvasImageSource): boolean;
  /** Supplies the decoded wall SVG. */
  setWallImage(image: CanvasImageSource): void;
  /** Supplies decoded cork SVGs. */
  setCorkImages(images: CorkImages): void;
  /** Supplies split tank SVGs. */
  setTankImages(images: TankImages): void;
  /** Supplies sprite/fx SVGs. */
  setSpriteImages(images: SpriteImages): void;
  /** Switches presentation-only effects without touching world state. */
  setVisualOptions(options: VisualOptions): void;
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
    // Striker and Decoy share the Striker hull; Decoy skips the turret layer.
    return blue ? 'tank-p1' : 'tank-p2';
  }
  return tank.kind === null ? null : ENEMY_ART_IDS[tank.kind];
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
  let visualOptions: VisualOptions = DEFAULT_VISUAL_OPTIONS;
  let trails = new WeakMap<Shell, { x: number; y: number }[]>();

  const TRAIL_MAX_POINTS = 16;
  const TRAIL_MIN_STEP = 3;
  const TRAIL_PUFF_COLOR = '#c5ceda';
  const TRAIL_FIRE_COLORS = {
    p1: '#3fd0ff',
    p2: '#ffb02e',
    enemy: '#ff7a1f',
  } as const;
  const TRAIL_PUFF_ALPHA = 0.22;
  const TRAIL_LINE_ALPHA = 0.85;
  const TRAIL_PUFF_RADIUS = 2;
  const TRAIL_PUFF_RADIUS_SPREAD = 4;
  const TRAIL_LINE_WIDTH = 1;
  const TRAIL_LINE_WIDTH_SPREAD = 4;
  const HALO_UNDERLAY = '#0b0f15';
  const AIM_GUIDE_P1 = { halo: '#8fe6ff', plain: '#17688980' } as const;
  const AIM_GUIDE_P2 = { halo: '#ffd58a', plain: '#ae572980' } as const;
  const TELEGRAPH_PLAIN = '#d61f3f';
  const TELEGRAPH_HALO = '#ff7a86';
  const WRECK_LABEL_PLAIN = '#514e46';
  const WRECK_LABEL_HALO = '#e4ebf3';
  const WRECK_HINT_PLAIN = '#514e46cc';
  const WRECK_HINT_HALO = '#e4ebf3cc';

  // Dark underlay keeps thin overlays readable on light and dark floors.
  const haloStroke = (color: string, width: number): void => {
    ctx.strokeStyle = HALO_UNDERLAY;
    ctx.lineWidth = width + 2.5;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };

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
    }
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
      if (isWarning && glowImage !== undefined) {
        drawPickupGlow(ctx, glowImage, 0, 0, world.time * 1.8);
      }
      ctx.rotate(gate.angle);
      if (gateImage !== undefined) {
        ctx.drawImage(gateImage, -size / 2, -size / 2, size, size);
      }
      ctx.restore();
    }
  };

  const drawCork = (cork: Cork): void => {
    const damage = cork.hitsRemaining >= 3 ? 0 : cork.hitsRemaining === 2 ? 1 : 2;
    const imageId: CorkImageId = damage === 0 ? 'cork-3' : damage === 1 ? 'cork-2' : 'cork-1';
    const image = corkImages[imageId];
    if (image === undefined) {
      return;
    }
    const size = ASSET_MANIFEST[imageId].sizeTiles * CONFIG.tile;
    ctx.drawImage(image, cork.x, cork.y, size, size);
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
    const spec = CHASSIS[player.chassis ?? STRIKER.id];
    if (!spec.armed || player.aimLineShots <= 0) {
      return;
    }

    const dx = Math.cos(player.angle);
    const dy = Math.sin(player.angle);
    const hit = firstTerrain(world, player.x, player.y, dx * 350, dy * 350);
    const length = hit === null ? 110 : 350 * hit.t;

    const aimStyle = player.id === 'p1' ? AIM_GUIDE_P1 : AIM_GUIDE_P2;
    const strokeAim = (): void => {
      if (visualOptions.haloGuides) {
        haloStroke(aimStyle.halo, 1.5);
      } else {
        ctx.strokeStyle = aimStyle.plain;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    };
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(player.x + dx * 27, player.y + dy * 27);
    ctx.lineTo(player.x + dx * length, player.y + dy * length);
    strokeAim();

    // Mortar only lobs arcs, which never bounce off walls or bumpers, so its
    // primary guide never shows reflected bounce help.
    if (
      hit !== null &&
      !hit.ambiguous &&
      spec.id !== 'mortar' &&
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
      strokeAim();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      strokeAim();
    }

    ctx.setLineDash([]);
  };

  const drawSvgTank = (
    tank: Tank,
    world: World,
    hull: CanvasImageSource,
    turret: CanvasImageSource | null,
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

    if (turret !== null) {
      ctx.save();
      ctx.rotate(tank.angle);
      ctx.drawImage(turret, -half, -half, size, size);
      ctx.restore();
    }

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

    if (tank.maxHp > 1) {
      const pipWidth = 4;
      const pipGap = 1.5;
      const totalWidth = tank.maxHp * pipWidth + (tank.maxHp - 1) * pipGap;
      const start = -totalWidth / 2;
      for (let index = 0; index < tank.maxHp; index += 1) {
        ctx.fillStyle = index < tank.hp ? light : dark;
        ctx.fillRect(start + index * (pipWidth + pipGap), -35, pipWidth, 2.5);
      }
    }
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
      ctx.fillStyle = visualOptions.haloGuides ? WRECK_LABEL_HALO : WRECK_LABEL_PLAIN;
      ctx.font = 'bold 9px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(`${tank.id.toUpperCase()} Out`, 0, 29);
      if (world.runKind === 'horde' && world.mode === 'coop') {
        ctx.fillStyle = visualOptions.haloGuides ? WRECK_HINT_HALO : WRECK_HINT_PLAIN;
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

    if (tank.invulnerable) {
      ctx.strokeStyle = '#ffe58a';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (tank.freeze > 0) {
      ctx.strokeStyle = '#bfe9ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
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

    const armed = !isPlayer || CHASSIS[tank.chassis ?? STRIKER.id].armed;
    const artId = tankArtId(tank);
    const layers = artId === null ? undefined : tankImages[artId];
    if (layers !== undefined && layers.turret !== null) {
      drawSvgTank(
        tank,
        world,
        layers.hull,
        armed ? layers.turret : null,
        layers.key,
        layers.clamps ?? null,
        heading,
        dark,
        light,
        spec,
      );
    }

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

      const strokeTelegraph = (): void => {
        if (visualOptions.haloGuides) {
          haloStroke(TELEGRAPH_HALO, 2.5);
        } else {
          ctx.strokeStyle = TELEGRAPH_PLAIN;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      };

      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      for (const segment of segments) {
        ctx.moveTo(segment.x1, segment.y1);
        ctx.lineTo(segment.x2, segment.y2);
      }
      strokeTelegraph();
      ctx.setLineDash([]);

      const last = segments[segments.length - 1];
      if (last !== undefined) {
        ctx.beginPath();
        ctx.arc(last.x2, last.y2, 6, 0, Math.PI * 2);
        strokeTelegraph();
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
      const artId: SpriteArtId = armed ? 'mine-armed' : 'mine-unarmed';
      const image = spriteImages[artId];

      ctx.save();
      ctx.translate(mine.x, mine.y);
      if (image !== undefined) {
        const size = spriteSize(artId);
        ctx.drawImage(image, -size / 2, -size / 2, size, size);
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

  const shellArtId = (shell: Shell): SpriteArtId => {
    const base =
      shell.faction === 'enemy'
        ? 'shell-enemy'
        : shell.owner === 'p2'
          ? 'shell-p2'
          : 'shell-player';
    if (shell.bounces <= 0) {
      return base;
    }
    return `${base}-bounced`;
  };

  const shellFireColor = (shell: Shell): string => {
    if (shell.faction === 'enemy') {
      return TRAIL_FIRE_COLORS.enemy;
    }
    return shell.owner === 'p2' ? TRAIL_FIRE_COLORS.p2 : TRAIL_FIRE_COLORS.p1;
  };

  const drawShellTrail = (shell: Shell): void => {
    let trail = trails.get(shell);
    if (trail === undefined) {
      trail = [];
      trails.set(shell, trail);
    }
    const last = trail[trail.length - 1];
    if (last === undefined || Math.hypot(last.x - shell.x, last.y - shell.y) > TRAIL_MIN_STEP) {
      trail.push({ x: shell.x, y: shell.y });
      if (trail.length > TRAIL_MAX_POINTS) {
        trail.shift();
      }
    }
    if (trail.length < 2) {
      return;
    }
    const fire = shellFireColor(shell);
    const lastIndex = trail.length - 1;
    ctx.save();
    trail.forEach((point, index) => {
      const freshness = index / lastIndex;
      ctx.globalAlpha = TRAIL_PUFF_ALPHA * freshness;
      ctx.fillStyle = TRAIL_PUFF_COLOR;
      ctx.beginPath();
      ctx.arc(
        point.x,
        point.y,
        TRAIL_PUFF_RADIUS + (1 - freshness) * TRAIL_PUFF_RADIUS_SPREAD,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      const next = trail[index + 1];
      if (next === undefined) {
        return;
      }
      ctx.globalAlpha = TRAIL_LINE_ALPHA * freshness;
      ctx.strokeStyle = fire;
      ctx.lineWidth = TRAIL_LINE_WIDTH + freshness * TRAIL_LINE_WIDTH_SPREAD;
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
    });
    ctx.restore();
  };

  const drawShellTrails = (world: World): void => {
    if (!visualOptions.shellTrails) {
      return;
    }
    for (const shell of world.shells) {
      if (spriteImages[shellArtId(shell)] !== undefined) {
        drawShellTrail(shell);
      }
    }
  };

  const drawShell = (shell: Shell): void => {
    const artId = shellArtId(shell);
    const image = spriteImages[artId];
    if (image === undefined) {
      return;
    }
    ctx.save();
    ctx.translate(shell.x, shell.y);
    ctx.rotate(Math.atan2(shell.vy, shell.vx));
    const size = spriteSize(artId);
    ctx.drawImage(image, -size / 2, -size / 2, size, size);
    ctx.restore();
  };

  const drawEffect = (effect: Effect): void => {
    const progress = effect.age / effect.life;
    const artId = EFFECT_ART_IDS[effect.type];
    const image = spriteImages[artId];
    if (image === undefined) {
      return;
    }
    const size = spriteSize(artId);
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.translate(effect.x, effect.y);
    ctx.rotate(effect.angle ?? effect.seed);
    ctx.drawImage(image, -size / 2, -size / 2, size, size);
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

    setVisualOptions(options: VisualOptions): void {
      visualOptions = options;
      if (!options.shellTrails) {
        trails = new WeakMap();
      }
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
      drawShellTrails(world);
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
