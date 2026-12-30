import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { bodyHeading, updateBodyHeading } from '../../src/presentation/body-heading';
import { ASSET_MANIFEST } from '../../src/render/asset-manifest';
import { arcLandingPoint } from '../../src/sim/ballistics';
import { MORTAR_WEAPON } from '../../src/sim/chassis';
import { createRenderer, drawPickupGlow } from '../../src/render/renderer';
import { DEFAULT_VISUAL_OPTIONS } from '../../src/render/visual-options';
import type {
  CorkImages,
  RenderCanvas,
  RenderContext,
  TankImages,
} from '../../src/render/renderer';
import { KINDS, MINE } from '../../src/sim/kinds';
import { MAPS } from '../../src/sim/maps';
import type { Cork, EffectType, Mine, Pom, Tank, World } from '../../src/sim/types';
import { createHordeWorld, createTank, createWorld } from '../../src/sim/world';

function roomNamed(name: string): number {
  const index = MAPS.findIndex((map) => map.name === name);
  if (index < 0) {
    throw new Error(`Missing map: ${name}`);
  }
  return index;
}

const CORK_KEEP_ROOM = roomNamed('Cork Keep');

class StubContext implements RenderContext {
  globalAlpha = 1;
  fillStyle: string | CanvasGradient | CanvasPattern = '#000';
  strokeStyle: string | CanvasGradient | CanvasPattern = '#000';
  lineWidth = 1;
  font = '10px sans-serif';
  textAlign: CanvasTextAlign = 'left';

  save(): void {}
  restore(): void {}
  beginPath(): void {}
  closePath(): void {}
  fill(): void {}
  stroke(): void {}
  fillRect(_x: number, _y: number, _width: number, _height: number): void {}
  strokeRect(): void {}
  clearRect(): void {}
  moveTo(_x: number, _y: number): void {}
  lineTo(_x: number, _y: number): void {}
  bezierCurveTo(): void {}
  arc(_x: number, _y: number, _radius: number, _start: number, _end: number): void {}
  ellipse(): void {}
  roundRect(_x: number, _y: number, _w: number, _h: number, _r?: number): void {}
  translate(_x: number, _y: number): void {}
  rotate(_angle: number): void {}
  scale(_x: number, _y: number): void {}
  setTransform(): void {}
  setLineDash(): void {}
  createPattern(_image: CanvasImageSource, _repetition: string | null): CanvasPattern | null {
    return null;
  }
  drawImage(
    _image: CanvasImageSource,
    _dx: number,
    _dy: number,
    _dWidth?: number,
    _dHeight?: number,
  ): void {}
  fillText(_text: string, _x: number, _y: number): void {}
}

class StubCanvas implements RenderCanvas {
  width = 960;
  height = 540;
  private readonly context = new StubContext();

  getContext(_contextId: '2d'): RenderContext | null {
    return this.context;
  }

  getBoundingClientRect(): { readonly width: number; readonly height: number } {
    return { width: 960, height: 540 };
  }
}

interface RecordedRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface RecordedPath {
  readonly points: readonly { readonly x: number; readonly y: number }[];
  readonly rect: RecordedRect | null;
  readonly style: string;
  readonly lineWidth: number;
  readonly rotation: number;
}

interface RecordedText {
  readonly text: string;
  readonly rotation: number;
  readonly style: string;
}

interface RecordedFillRect extends RecordedRect {
  readonly style: string | CanvasGradient | CanvasPattern;
}

interface RecordedArc {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly start: number;
  readonly end: number;
  readonly style: string;
  readonly fillStyle: string;
  readonly lineWidth: number;
}

interface RecordedImage {
  readonly image: CanvasImageSource;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface RecordedImageTransform {
  readonly image: CanvasImageSource;
  readonly rotation: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

interface RecordedDrawPosition {
  readonly image: CanvasImageSource;
  readonly x: number;
  readonly y: number;
}

class RecordingContext extends StubContext {
  readonly strokes: RecordedPath[] = [];
  readonly fills: RecordedPath[] = [];
  readonly texts: RecordedText[] = [];
  readonly fillRects: RecordedFillRect[] = [];
  readonly arcs: RecordedArc[] = [];
  readonly drawImages: RecordedImage[] = [];
  readonly drawImageTransforms: RecordedImageTransform[] = [];
  readonly drawImageWorldPositions: RecordedDrawPosition[] = [];
  readonly createdPattern = {} as unknown as CanvasPattern;
  readonly operations: string[] = [];
  patternAvailable = true;
  private points: Array<{ x: number; y: number }> = [];
  private rect: RecordedRect | null = null;
  private rotation = 0;
  private currentScaleX = 1;
  private currentScaleY = 1;
  private translateX = 0;
  private translateY = 0;
  private readonly savedRotations: number[] = [];
  private readonly savedScales: Array<{ readonly x: number; readonly y: number }> = [];
  private readonly savedTranslations: Array<{ readonly x: number; readonly y: number }> = [];

  override fillRect(x: number, y: number, width: number, height: number): void {
    this.fillRects.push({ x, y, width, height, style: this.fillStyle });
  }

  override arc(x: number, y: number, radius: number, start: number, end: number): void {
    this.operations.push(`arc:${typeof this.fillStyle === 'string' ? this.fillStyle : ''}`);
    this.arcs.push({
      x,
      y,
      radius,
      start,
      end,
      style: typeof this.strokeStyle === 'string' ? this.strokeStyle : '',
      fillStyle: typeof this.fillStyle === 'string' ? this.fillStyle : '',
      lineWidth: this.lineWidth,
    });
  }

  override createPattern(
    _image: CanvasImageSource,
    _repetition: string | null,
  ): CanvasPattern | null {
    return this.patternAvailable ? this.createdPattern : null;
  }

  override drawImage(
    image: CanvasImageSource,
    dx: number,
    dy: number,
    dWidth?: number,
    dHeight?: number,
  ): void {
    this.operations.push('image');
    this.drawImages.push({
      image,
      x: dx,
      y: dy,
      width: dWidth ?? 0,
      height: dHeight ?? 0,
    });
    this.drawImageTransforms.push({
      image,
      rotation: this.rotation,
      scaleX: this.currentScaleX,
      scaleY: this.currentScaleY,
    });
    this.drawImageWorldPositions.push({
      image,
      x: this.translateX + dx,
      y: this.translateY + dy,
    });
  }

  override save(): void {
    this.savedRotations.push(this.rotation);
    this.savedScales.push({ x: this.currentScaleX, y: this.currentScaleY });
    this.savedTranslations.push({ x: this.translateX, y: this.translateY });
  }

  override restore(): void {
    this.rotation = this.savedRotations.pop() ?? 0;
    const scale = this.savedScales.pop();
    this.currentScaleX = scale?.x ?? 1;
    this.currentScaleY = scale?.y ?? 1;
    const translation = this.savedTranslations.pop();
    this.translateX = translation?.x ?? 0;
    this.translateY = translation?.y ?? 0;
  }

  override translate(x: number, y: number): void {
    this.translateX += x;
    this.translateY += y;
  }

  override rotate(angle: number): void {
    this.rotation += angle;
  }

  override scale(x: number, y: number): void {
    this.currentScaleX *= x;
    this.currentScaleY *= y;
  }

  override beginPath(): void {
    this.points = [];
    this.rect = null;
  }

  override moveTo(x: number, y: number): void {
    this.points.push({ x, y });
  }

  override lineTo(x: number, y: number): void {
    this.points.push({ x, y });
  }

  override roundRect(x: number, y: number, width: number, height: number): void {
    this.rect = { x, y, width, height };
  }

  override fillText(text: string): void {
    this.texts.push({
      text,
      rotation: this.rotation,
      style: typeof this.fillStyle === 'string' ? this.fillStyle : '',
    });
  }

  override stroke(): void {
    this.strokes.push({
      points: [...this.points],
      rect: this.rect,
      style: typeof this.strokeStyle === 'string' ? this.strokeStyle : '',
      lineWidth: this.lineWidth,
      rotation: this.rotation,
    });
  }

  override fill(): void {
    this.fills.push({
      points: [...this.points],
      rect: this.rect,
      style: typeof this.fillStyle === 'string' ? this.fillStyle : '',
      lineWidth: this.lineWidth,
      rotation: this.rotation,
    });
  }
}

class RecordingCanvas extends StubCanvas {
  readonly recording = new RecordingContext();

  override getContext(_contextId: '2d'): RenderContext | null {
    return this.recording;
  }
}

function snapshot(world: World): World {
  return {
    room: world.room,
    mode: world.mode,
    rules: structuredClone(world.rules),
    state: world.state,
    time: world.time,
    walls: world.walls.map((wall) => ({ ...wall })),
    corks: world.corks.map((cork) => ({ ...cork })),
    bumpers: world.bumpers.map((bumper) => ({ ...bumper })),
    players: world.players.map((tank) => ({ ...tank })),
    enemies: world.enemies.map((tank) => ({ ...tank })),
    shells: world.shells.map((shell) => ({ ...shell })),
    mines: world.mines.map((mine) => ({ ...mine })),
    poms: world.poms.map((pom) => ({ ...pom })),
    effects: world.effects.map((effect) => ({ ...effect })),
    decals: world.decals.map((decal) => ({ ...decal })),
    events: [...world.events],
    nextShell: world.nextShell,
    nextMine: world.nextMine,
    nextPom: world.nextPom,
    shots: world.shots,
    bounces: world.bounces,
    rngState: world.rngState,
    reviveUsed: world.reviveUsed,
    runKind: world.runKind,
    horde: world.horde === null ? null : structuredClone(world.horde),
    gates: world.gates.map((gate) => ({ ...gate })),
  };
}

function corkKeepCorks(states: readonly (1 | 2 | 3)[]): Cork[] {
  const world = createWorld(CORK_KEEP_ROOM, 'coop');
  return world.corks.slice(0, states.length).map((cork, index) => ({
    ...cork,
    hitsRemaining: states[index] ?? 3,
  }));
}

function renderCorks(
  corks: readonly Cork[],
  images?: CorkImages,
): {
  readonly context: RecordingContext;
  readonly corks: readonly Cork[];
} {
  const world = createWorld(CORK_KEEP_ROOM, 'coop');
  world.corks = corks.map((cork) => ({ ...cork }));

  const before = snapshot(world);
  const canvas = new RecordingCanvas();
  const renderer = createRenderer(canvas);
  if (images !== undefined) {
    renderer.setCorkImages(images);
  }
  renderer.render(world);

  expect(snapshot(world)).toEqual(before);

  return { context: canvas.recording, corks: world.corks };
}

function corkImages(): Record<'cork-3' | 'cork-2' | 'cork-1', CanvasImageSource> {
  return {
    'cork-3': {} as unknown as CanvasImageSource,
    'cork-2': {} as unknown as CanvasImageSource,
    'cork-1': {} as unknown as CanvasImageSource,
  };
}

const P1_BLUE = '#378ebb';
const WRECK: RecordedRect = { x: -17, y: -13, width: 34, height: 30 };

function firstPlayer(world: World): Tank {
  const tank = world.players[0];
  if (tank === undefined) {
    throw new Error('Player missing');
  }
  return tank;
}

// Sentries share the shadow rectangle and style with players, but players are
// drawn after them, so the last matching fill belongs to a player.
function fillOf(context: RecordingContext, rect: RecordedRect, style: string): RecordedPath {
  const matches = context.fills.filter(
    (path) =>
      path.style === style &&
      path.rect !== null &&
      path.rect.x === rect.x &&
      path.rect.y === rect.y &&
      path.rect.width === rect.width &&
      path.rect.height === rect.height,
  );
  const found = matches[matches.length - 1];
  if (found === undefined) {
    throw new Error(`Expected fill ${style} not recorded`);
  }
  return found;
}

function textOf(context: RecordingContext, text: string): RecordedText {
  const found = context.texts.find((entry) => entry.text === text);
  if (found === undefined) {
    throw new Error(`Expected text ${text} not recorded`);
  }
  return found;
}

function imageTransformOf(
  context: RecordingContext,
  image: CanvasImageSource,
): RecordedImageTransform {
  const found = context.drawImageTransforms.find((entry) => entry.image === image);
  if (found === undefined) {
    throw new Error('Expected image transform not recorded');
  }
  return found;
}

function renderRecorded(world: World): RecordingContext {
  const canvas = new RecordingCanvas();
  createRenderer(canvas).render(world);
  return canvas.recording;
}

describe('renderer contract', () => {
  it('reads world state without mutating it', () => {
    const world = createWorld(0, 'coop');
    world.corks.push({
      id: 'c-test',
      x: 400,
      y: 200,
      w: 40,
      h: 40,
      hitsRemaining: 2,
      destroyed: false,
    });
    world.shells.push({
      id: 7,
      owner: 'p1',
      faction: 'player',
      x: 200,
      y: 200,
      vx: 100,
      vy: 0,
      bounces: 1,
      maxBounces: 1,
      bumperBounces: 0,
      age: 0,
      dead: false,
    });
    world.effects.push({ x: 200, y: 200, type: 'spark', age: 0.1, life: 0.22, seed: 2.4 });

    const before = snapshot(world);
    const renderer = createRenderer(new StubCanvas());

    renderer.render(world, true);

    expect(snapshot(world)).toEqual(before);
  });

  it('renders an empty error world without mutating it', () => {
    const world = createWorld(0, 'solo');
    world.state = 'error';
    world.players = [];
    world.enemies = [];
    world.walls = [];

    const before = snapshot(world);
    const renderer = createRenderer(new StubCanvas());

    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
  });

  it('draws a supplied SVG wall image once per normal wall tile', () => {
    const world = createWorld(0, 'coop');
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const image = {} as unknown as CanvasImageSource;
    const before = snapshot(world);

    renderer.setWallImage(image);
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    expect(canvas.recording.drawImages).toHaveLength(world.walls.length);
    for (const wall of world.walls) {
      expect(canvas.recording.drawImages).toContainEqual({
        image,
        x: wall.x,
        y: wall.y,
        width: CONFIG.tile,
        height: CONFIG.tile,
      });
    }
  });

  it('tiles a supplied SVG wall image across a rectangular wall without stretching it', () => {
    const world = createWorld(0, 'coop');
    world.walls = [{ x: 340, y: 200, w: CONFIG.tile, h: CONFIG.tile * 4 }];
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const image = {} as unknown as CanvasImageSource;
    const before = snapshot(world);

    renderer.setWallImage(image);
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    expect(canvas.recording.drawImages).toEqual(
      Array.from({ length: 4 }, (_, index) => ({
        image,
        x: 340,
        y: 200 + index * CONFIG.tile,
        width: CONFIG.tile,
        height: CONFIG.tile,
      })),
    );
  });

  it('draws no wall art when no SVG image is supplied', () => {
    const world = createWorld(0, 'coop');
    const canvas = new RecordingCanvas();

    createRenderer(canvas).render(world);

    expect(canvas.recording.drawImages).toEqual([]);
    expect(canvas.recording.fills.some((path) => path.style === '#b88650')).toBe(false);
  });

  it('draws cork images by remaining hits at manifest tile size', () => {
    const world = createWorld(CORK_KEEP_ROOM, 'coop');
    world.corks = corkKeepCorks([3, 2, 1]);
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const images = {
      'cork-3': {} as unknown as CanvasImageSource,
      'cork-2': {} as unknown as CanvasImageSource,
      'cork-1': {} as unknown as CanvasImageSource,
    };
    const [intact, cracked, heavilyCracked] = world.corks;
    if (intact === undefined || cracked === undefined || heavilyCracked === undefined) {
      throw new Error('Expected three cork stages');
    }
    const before = snapshot(world);

    renderer.setCorkImages(images);
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    expect(canvas.recording.drawImages).toEqual([
      {
        image: images['cork-3'],
        x: intact.x,
        y: intact.y,
        width: CONFIG.tile,
        height: CONFIG.tile,
      },
      {
        image: images['cork-2'],
        x: cracked.x,
        y: cracked.y,
        width: CONFIG.tile,
        height: CONFIG.tile,
      },
      {
        image: images['cork-1'],
        x: heavilyCracked.x,
        y: heavilyCracked.y,
        width: CONFIG.tile,
        height: CONFIG.tile,
      },
    ]);
  });

  it('draws only supplied cork stages and skips stages without an image', () => {
    const world = createWorld(CORK_KEEP_ROOM, 'coop');
    world.corks = corkKeepCorks([3, 2, 1]);
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const intactImage = {} as unknown as CanvasImageSource;
    const intact = world.corks[0];
    if (intact === undefined) {
      throw new Error('Cork Keep cork missing');
    }
    const before = snapshot(world);

    renderer.setCorkImages({ 'cork-3': intactImage });
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    expect(canvas.recording.drawImages).toEqual([
      {
        image: intactImage,
        x: intact.x,
        y: intact.y,
        width: CONFIG.tile,
        height: CONFIG.tile,
      },
    ]);
    expect(canvas.recording.strokes.some((path) => path.style === '#705a40')).toBe(false);
    expect(canvas.recording.fills.some((path) => path.style === '#a2875e')).toBe(false);
  });

  it('leaves damaged cork faces to SVG art rather than procedural paths', () => {
    const { context } = renderCorks(corkKeepCorks([3, 2, 1]), corkImages());
    expect(context.strokes.some((path) => path.style === '#705a40')).toBe(false);
    expect(context.fills.some((path) => path.style === '#a2875e')).toBe(false);
    expect(context.strokes.some((path) => path.style === '#826c47')).toBe(false);
  });

  it('draws one cork image per tile in every damage state', () => {
    for (const hitsRemaining of [3, 2, 1] as const) {
      const images = corkImages();
      const { context, corks } = renderCorks(corkKeepCorks([hitsRemaining]), images);
      const cork = corks[0];
      if (cork === undefined) {
        throw new Error('Cork Keep cork missing');
      }
      expect(context.drawImages).toEqual([
        {
          image: images[`cork-${hitsRemaining}`],
          x: cork.x,
          y: cork.y,
          width: CONFIG.tile,
          height: CONFIG.tile,
        },
      ]);
    }
  });

  it('keeps each cork image independent of the preceding tile damage', () => {
    for (const targetHits of [3, 2, 1] as const) {
      const images = corkImages();
      for (const previousHits of [3, 2, 1] as const) {
        const { context, corks } = renderCorks(corkKeepCorks([previousHits, targetHits]), images);
        const target = corks[1];
        if (target === undefined) {
          throw new Error('Cork Keep target cork missing');
        }
        const drawn = context.drawImages.find(
          (entry) => entry.x === target.x && entry.y === target.y,
        );
        expect(drawn?.image).toBe(images[`cork-${targetHits}`]);
      }
    }
  });

  it('keeps each cork image independent of tile render order', () => {
    const images = corkImages();
    const corks = corkKeepCorks([3, 2, 1]);
    const forward = renderCorks(corks, images);
    const reversed = renderCorks([...corks].reverse(), images);

    const imageAt = (context: RecordingContext, cork: Cork): CanvasImageSource | undefined =>
      context.drawImages.find((entry) => entry.x === cork.x && entry.y === cork.y)?.image;
    for (const cork of reversed.corks) {
      expect(imageAt(reversed.context, cork)).toBe(imageAt(forward.context, cork));
    }
  });
});

describe('tank body and turret rendering', () => {
  it('draws a freshly spawned tank from its SVG layers without procedural body fills', () => {
    const world = createWorld(0, 'solo');
    const layers = {
      hull: {} as unknown as CanvasImageSource,
      turret: {} as unknown as CanvasImageSource,
      key: {} as unknown as CanvasImageSource,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages({ 'tank-p1': layers });
    renderer.render(world);

    expect(imageTransformOf(canvas.recording, layers.hull).rotation).toBeCloseTo(
      bodyHeading(firstPlayer(world)),
      9,
    );
    expect(canvas.recording.fills.some((path) => path.style === '#53422830')).toBe(false);
  });

  it('turns the body by its heading and the barrel by the aim angle only', () => {
    const world = createWorld(0, 'solo');
    const tank = firstPlayer(world);
    tank.angle = 1.2;
    updateBodyHeading(tank, 0, 1);
    const heading = bodyHeading(tank);
    const layers = {
      hull: {} as unknown as CanvasImageSource,
      turret: {} as unknown as CanvasImageSource,
      key: {} as unknown as CanvasImageSource,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages({ 'tank-p1': layers });
    renderer.render(world);

    expect(imageTransformOf(canvas.recording, layers.hull).rotation).toBeCloseTo(heading, 9);
    expect(imageTransformOf(canvas.recording, layers.key).rotation).toBeCloseTo(heading, 9);
    expect(imageTransformOf(canvas.recording, layers.turret).rotation).toBeCloseTo(1.2, 9);
  });

  it('draws a Decoy hull without a turret layer or aim guide', () => {
    const world = createWorld(0, 'solo');
    const tank = createTank('p1', 'player', 300, 300, null, 'decoy');
    tank.angle = 1.2;
    tank.aimLineShots = 3;
    updateBodyHeading(tank, 1, 0);
    world.players = [tank];
    world.enemies = [];
    world.corks = [];
    world.walls = [{ x: 400, y: 200, w: 40, h: 200 }];
    const layers = {
      hull: {} as unknown as CanvasImageSource,
      turret: {} as unknown as CanvasImageSource,
      key: {} as unknown as CanvasImageSource,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages({ 'tank-p1': layers });
    renderer.render(world);

    const drawn = canvas.recording.drawImages.map((entry) => entry.image);
    expect(drawn).toContain(layers.hull);
    expect(drawn).toContain(layers.key);
    expect(drawn).not.toContain(layers.turret);
    expect(
      canvas.recording.strokes.some(
        (stroke) =>
          (stroke.style === '#8fe6ff' || stroke.style === '#17688980') &&
          stroke.points.length === 2,
      ),
    ).toBe(false);
  });

  it('draws no identification label next to a living player even while the body is turned', () => {
    const world = createWorld(0, 'coop');
    updateBodyHeading(firstPlayer(world), 0, 1);

    const context = renderRecorded(world);

    expect(context.texts.some((entry) => entry.text === 'P1' || entry.text === 'P2')).toBe(false);
  });

  it('keeps a disabled player on its last heading with an upright Out label', () => {
    const world = createWorld(0, 'solo');
    const tank = firstPlayer(world);
    updateBodyHeading(tank, -1, 0);
    tank.alive = false;
    tank.hp = 0;

    const context = renderRecorded(world);

    expect(fillOf(context, WRECK, '#9a8e79').rotation).toBeCloseTo(Math.PI + Math.PI / 2, 9);
    expect(textOf(context, 'P1 Out').rotation).toBe(0);
  });

  it('draws a partial revive ring on a co-op wreck and none after the charge is spent', () => {
    const world = createWorld(0, 'coop');
    const p1 = world.players[0];
    const p2 = world.players[1];
    if (p1 === undefined || p2 === undefined) throw new Error('Players missing');
    p2.alive = false;
    p2.hp = 0;
    p2.reviveProgress = CONFIG.reviveHold / 2;
    p1.x = p2.x + 10;
    p1.y = p2.y;

    const active = renderRecorded(world);
    const range = active.arcs.find(
      (arc) => arc.style === '#378ebb33' && arc.radius === CONFIG.reviveRange,
    );
    expect(range?.start).toBe(0);
    expect(range?.end).toBeCloseTo(Math.PI * 2, 8);
    const ring = active.arcs.find((arc) => arc.style === '#378ebb' && arc.radius === 26);
    expect(ring?.start).toBeCloseTo(-Math.PI / 2, 8);
    expect(ring?.end).toBeCloseTo(Math.PI / 2, 8);

    world.reviveUsed = true;
    p2.reviveProgress = 0;
    const spent = renderRecorded(world);
    expect(spent.arcs.some((arc) => arc.radius === CONFIG.reviveRange)).toBe(false);
    expect(spent.arcs.some((arc) => arc.style === '#378ebb' && arc.radius === 26)).toBe(false);
    expect(textOf(spent, 'P2 Out').rotation).toBe(0);
  });

  it('draws rubber bumpers with a short squash and flash after impact', () => {
    const renderBumper = (flash: number, withImage: boolean): RecordingContext => {
      const world = createWorld(0, 'solo');
      world.bumpers = [{ id: 'o1', x: 300, y: 200, w: CONFIG.tile, h: CONFIG.tile, flash }];
      const canvas = new RecordingCanvas();
      const renderer = createRenderer(canvas);
      if (withImage) {
        renderer.setSpriteImages({ 'prop-bumper': {} as unknown as CanvasImageSource });
      }
      renderer.render(world);
      return canvas.recording;
    };

    const idle = renderBumper(0, true);
    const idleTransform = idle.drawImageTransforms.at(-1);
    expect(idleTransform?.scaleX).toBe(1);
    expect(idleTransform?.scaleY).toBe(1);

    const hit = renderBumper(CONFIG.bumperFlashTime, true);
    const squash = hit.drawImageTransforms.at(-1);
    expect(squash?.scaleX).toBeGreaterThan(1);
    expect(squash?.scaleY).toBeLessThan(1);
    expect(hit.arcs.some((arc) => arc.fillStyle === '#ffffff')).toBe(true);

    const missing = renderBumper(0, false);
    expect(missing.drawImages).toEqual([]);
    expect(missing.arcs.some((arc) => arc.fillStyle === '#ec4899')).toBe(false);
    expect(missing.arcs.some((arc) => arc.fillStyle === '#fde047')).toBe(false);
  });

  it('hides the aim guide after the aim-line shot budget is spent', () => {
    const renderAim = (shots: number): RecordingContext => {
      const world = createWorld(0, 'solo');
      const tank = createTank('p1', 'player', 300, 300, null, 'striker');
      tank.angle = 0;
      tank.aimLineShots = shots;
      world.players = [tank];
      world.enemies = [];
      world.corks = [];
      world.walls = [{ x: 400, y: 200, w: 40, h: 200 }];
      return renderRecorded(world);
    };
    const aimLines = (context: RecordingContext): readonly RecordedPath[] =>
      context.strokes.filter((stroke) => stroke.style === '#8fe6ff' && stroke.points.length === 2);

    expect(aimLines(renderAim(1))).toHaveLength(2);
    const spent = renderAim(0);
    expect(aimLines(spent)).toHaveLength(0);
    expect(spent.arcs.some((arc) => arc.radius === 3.5)).toBe(false);
  });

  it('omits the wall-bounce aim preview for a zero-bounce Bulwark but keeps it for Striker', () => {
    const renderAim = (chassis: 'striker' | 'bulwark'): RecordingContext => {
      const world = createWorld(0, 'solo');
      const tank = createTank('p1', 'player', 300, 300, null, chassis);
      tank.angle = 0;
      world.players = [tank];
      world.enemies = [];
      world.corks = [];
      world.walls = [{ x: 400, y: 200, w: 40, h: 200 }];
      return renderRecorded(world);
    };

    const aimLines = (context: RecordingContext): readonly RecordedPath[] =>
      context.strokes.filter((stroke) => stroke.style === '#8fe6ff' && stroke.points.length === 2);

    const striker = renderAim('striker');
    expect(aimLines(striker)).toHaveLength(2);
    expect(striker.arcs.some((arc) => arc.radius === 3.5)).toBe(true);

    const bulwark = renderAim('bulwark');
    expect(aimLines(bulwark)).toHaveLength(1);
    expect(bulwark.arcs.some((arc) => arc.radius === 3.5)).toBe(false);
  });

  it('omits the bounce aim preview for an idle Mortar at walls and rubber bumpers', () => {
    const renderMortar = (terrain: 'wall' | 'bumper'): RecordingContext => {
      const world = createWorld(0, 'solo');
      const tank = createTank('p1', 'player', 300, 300, null, 'mortar');
      tank.angle = 0;
      world.players = [tank];
      world.enemies = [];
      world.corks = [];
      world.walls = terrain === 'wall' ? [{ x: 400, y: 200, w: 40, h: 200 }] : [];
      world.bumpers =
        terrain === 'bumper'
          ? [{ id: 'o1', x: 400, y: 300, w: CONFIG.tile, h: CONFIG.tile, flash: 0 }]
          : [];
      return renderRecorded(world);
    };
    const aimLines = (context: RecordingContext): readonly RecordedPath[] =>
      context.strokes.filter(
        (stroke) =>
          (stroke.style === '#8fe6ff' || stroke.style === '#17688980') &&
          stroke.points.length === 2,
      );

    for (const terrain of ['wall', 'bumper'] as const) {
      const idle = renderMortar(terrain);
      expect(aimLines(idle)).toHaveLength(1);
      expect(idle.arcs.some((arc) => arc.radius === 3.5)).toBe(false);
    }
  });

  it('keeps the bumper reflection preview for Striker and Bulwark while Mortar has none', () => {
    const renderBumper = (chassis: 'striker' | 'mortar' | 'bulwark'): RecordingContext => {
      const world = createWorld(0, 'solo');
      const tank = createTank('p1', 'player', 300, 300, null, chassis);
      tank.angle = 0;
      world.players = [tank];
      world.enemies = [];
      world.corks = [];
      world.walls = [];
      world.bumpers = [{ id: 'o1', x: 400, y: 300, w: CONFIG.tile, h: CONFIG.tile, flash: 0 }];
      return renderRecorded(world);
    };
    const aimLines = (context: RecordingContext): readonly RecordedPath[] =>
      context.strokes.filter(
        (stroke) =>
          (stroke.style === '#8fe6ff' || stroke.style === '#17688980') &&
          stroke.points.length === 2,
      );

    expect(aimLines(renderBumper('striker'))).toHaveLength(2);
    expect(aimLines(renderBumper('bulwark'))).toHaveLength(2);
    const mortar = renderBumper('mortar');
    expect(aimLines(mortar)).toHaveLength(1);
    expect(mortar.arcs.some((arc) => arc.radius === 3.5)).toBe(false);
  });

  it('keeps the Mortar charge arc preview instead of an idle bounce preview', () => {
    const world = createWorld(0, 'solo');
    const tank = createTank('p1', 'player', 300, 300, null, 'mortar');
    tank.angle = 0;
    tank.fireHeld = 0.6;
    world.players = [tank];
    world.enemies = [];
    world.corks = [];
    world.walls = [{ x: 400, y: 200, w: 40, h: 200 }];

    const context = renderRecorded(world);
    expect(
      context.strokes.some(
        (stroke) =>
          (stroke.style === '#8fe6ff' || stroke.style === '#17688980') &&
          stroke.points.length === 2,
      ),
    ).toBe(false);
    expect(
      context.strokes.some((stroke) => stroke.style === '#378ebb99' && stroke.points.length === 2),
    ).toBe(true);
    expect(
      context.arcs.some((arc) => arc.radius === MORTAR_WEAPON.blast && arc.style === '#378ebbb3'),
    ).toBe(true);
    expect(context.arcs.some((arc) => arc.radius === 3.5)).toBe(false);
  });

  it('draws a ready Bulwark bumper arc on hull facing, not turret aim', () => {
    const world = createWorld(0, 'solo');
    const tank = createTank('p1', 'player', 300, 300, null, 'bulwark');
    tank.hullAngle = 0;
    tank.angle = Math.PI;
    world.players = [tank];
    world.enemies = [];

    const context = renderRecorded(world);
    const arc = context.arcs.find((entry) => entry.style === P1_BLUE && entry.radius === 23);
    expect(arc?.start).toBeCloseTo(-Math.PI / 4, 9);
    expect(arc?.end).toBeCloseTo(Math.PI / 4, 9);
    expect(arc?.lineWidth).toBe(4);
    expect(
      context.arcs.some((entry) => entry.style === `${P1_BLUE}55` && entry.radius === 19),
    ).toBe(true);
  });

  it('draws a dim Bulwark bumper arc with recharge progress while cooling down', () => {
    const world = createWorld(0, 'coop');
    const tank = createTank('p2', 'player', 300, 300, null, 'bulwark');
    tank.hullAngle = 0;
    tank.bumperCooldown = 1.75;
    world.players = [tank];
    world.enemies = [];

    const context = renderRecorded(world);
    expect(context.arcs.some((entry) => entry.style === '#ed9c4044' && entry.radius === 23)).toBe(
      true,
    );
    const progress = context.arcs.find((entry) => entry.style === '#ed9c40' && entry.radius === 23);
    expect(progress?.start).toBeCloseTo(-Math.PI / 4, 9);
    expect(progress?.end).toBeCloseTo(0, 9);
  });

  it('draws no Bulwark bumper on a disabled wreck', () => {
    const world = createWorld(0, 'solo');
    const tank = createTank('p1', 'player', 300, 300, null, 'bulwark');
    tank.alive = false;
    tank.hp = 0;
    world.players = [tank];
    world.enemies = [];

    const context = renderRecorded(world);

    expect(
      context.arcs.some(
        (entry) =>
          entry.radius === 23 && (entry.style === P1_BLUE || entry.style === `${P1_BLUE}44`),
      ),
    ).toBe(false);
  });

  it('draws Bulwark from its own SVG layers instead of Striker layers', () => {
    const world = createWorld(0, 'solo');
    const tank = createTank('p1', 'player', 300, 300, null, 'bulwark');
    world.players = [tank];
    world.enemies = [];
    const striker = {
      hull: {} as unknown as CanvasImageSource,
      turret: {} as unknown as CanvasImageSource,
      key: {} as unknown as CanvasImageSource,
    };
    const bulwark = {
      hull: {} as unknown as CanvasImageSource,
      turret: {} as unknown as CanvasImageSource,
      key: {} as unknown as CanvasImageSource,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages({ 'tank-p1': striker, 'tank-bulwark-p1': bulwark });

    renderer.render(world);

    const drawn = canvas.recording.drawImages.map((entry) => entry.image);
    expect(drawn).toContain(bulwark.hull);
    expect(drawn).toContain(bulwark.turret);
    expect(drawn).not.toContain(striker.hull);
    expect(
      canvas.recording.fills.some(
        (path) =>
          path.style === P1_BLUE &&
          path.rect !== null &&
          path.rect.x === -14 &&
          path.rect.y === -15,
      ),
    ).toBe(false);
  });

  it('does not change the body heading or the world when rendering repeatedly', () => {
    const world = createWorld(0, 'coop');
    const tank = firstPlayer(world);
    updateBodyHeading(tank, 0, -1);
    const heading = bodyHeading(tank);
    const before = snapshot(world);
    const renderer = createRenderer(new StubCanvas());

    for (let frame = 0; frame < 5; frame += 1) {
      renderer.render(world, frame % 2 === 0);
    }

    expect(bodyHeading(tank)).toBe(heading);
    expect(snapshot(world)).toEqual(before);
  });
});

describe('SVG tank layer rendering', () => {
  const layerSet = () => {
    const hull = {} as unknown as CanvasImageSource;
    const turret = {} as unknown as CanvasImageSource;
    const key = {} as unknown as CanvasImageSource;
    return { hull, turret, key };
  };

  it('draws hull, key and turret at manifest size with separate rotations', () => {
    const world = createWorld(0, 'solo');
    const tank = firstPlayer(world);
    tank.angle = 1.2;
    updateBodyHeading(tank, 1, 0);
    const layers = layerSet();
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setTankImages({ 'tank-p1': layers });
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    const size = ASSET_MANIFEST['tank-p1'].sizeTiles * CONFIG.tile;
    const half = size / 2;
    expect(canvas.recording.drawImages).toEqual([
      { image: layers.hull, x: -half, y: -half, width: size, height: size },
      { image: layers.key, x: -half, y: -half, width: size, height: size },
      { image: layers.turret, x: -half, y: -half, width: size, height: size },
    ]);
    expect(imageTransformOf(canvas.recording, layers.hull).rotation).toBeCloseTo(0, 9);
    expect(imageTransformOf(canvas.recording, layers.key).rotation).toBeCloseTo(0, 9);
    expect(imageTransformOf(canvas.recording, layers.turret).rotation).toBeCloseTo(1.2, 9);
  });

  it('keeps invulnerability and charge overlays with SVG art and no label', () => {
    const world = createWorld(0, 'solo');
    const tank = firstPlayer(world);
    tank.invuln = 1;
    tank.charge = 0.25;
    const layers = layerSet();
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages({ 'tank-p1': layers });

    renderer.render(world);

    expect(canvas.recording.texts.some((entry) => entry.text === 'P1')).toBe(false);
    expect(
      canvas.recording.arcs.some(
        (arc) => arc.style === '#fff9dd' && arc.radius === 21 && arc.lineWidth === 2.5,
      ),
    ).toBe(true);
    expect(canvas.recording.arcs.some((arc) => arc.style === '#fff0ad' && arc.radius > 19)).toBe(
      true,
    );
  });

  it('scales a windup key only while its tank is winding', () => {
    const windingWorld = createWorld(0, 'solo');
    windingWorld.time = 0.25;
    firstPlayer(windingWorld).cooldown = 0.4;
    const windingCanvas = new RecordingCanvas();
    const windingLayers = layerSet();
    const windingRenderer = createRenderer(windingCanvas);
    windingRenderer.setTankImages({ 'tank-p1': windingLayers });
    windingRenderer.render(windingWorld);

    const restingWorld = createWorld(0, 'solo');
    const restingCanvas = new RecordingCanvas();
    const restingLayers = layerSet();
    const restingRenderer = createRenderer(restingCanvas);
    restingRenderer.setTankImages({ 'tank-p1': restingLayers });
    restingRenderer.render(restingWorld);

    expect(imageTransformOf(windingCanvas.recording, windingLayers.key).scaleY).toBeCloseTo(
      Math.cos(0.25 * 22),
      9,
    );
    expect(imageTransformOf(restingCanvas.recording, restingLayers.key).scaleY).toBe(1);
  });

  it('does not draw a tank whose layer set has no turret', () => {
    const world = createWorld(0, 'solo');
    const layers = layerSet();
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);

    renderer.setTankImages({
      'tank-p1': { hull: layers.hull, turret: null, key: layers.key },
    });
    renderer.render(world);

    expect(canvas.recording.drawImages).toEqual([]);
    expect(canvas.recording.fills.some((path) => path.style === P1_BLUE)).toBe(false);
  });

  it('draws a Decoy with the Striker hull and skips the turret layer', () => {
    const world = createWorld(0, 'solo');
    const tank = createTank('p1', 'player', 300, 300, null, 'decoy');
    tank.angle = 1.2;
    updateBodyHeading(tank, 1, 0);
    world.players = [tank];
    world.enemies = [];
    const layers = layerSet();
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages({ 'tank-p1': layers });

    renderer.render(world);

    const drawn = canvas.recording.drawImages.map((draw) => draw.image);
    expect(drawn).toContain(layers.hull);
    expect(drawn).toContain(layers.key);
    expect(drawn).not.toContain(layers.turret);
    expect(imageTransformOf(canvas.recording, layers.hull).rotation).toBeCloseTo(0, 9);
  });

  it('selects art for player and enemy tank ids', () => {
    const world = createWorld(0, 'coop');
    world.enemies = (['sentry', 'roamer', 'bruiser', 'lobber', 'prankster'] as const).map(
      (kind, index) => createTank(`e${index}`, 'enemy', 200 + index * 80, 180, kind),
    );
    const allLayers: TankImages = {
      'tank-p1': layerSet(),
      'tank-p2': layerSet(),
      'tank-sentry': layerSet(),
      'tank-roamer': layerSet(),
      'tank-bruiser': layerSet(),
      'tank-lobber': layerSet(),
      'tank-prankster': layerSet(),
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages(allLayers);

    renderer.render(world);

    const layersList = Object.values(allLayers);
    for (const layers of layersList) {
      expect(canvas.recording.drawImages.some((draw) => draw.image === layers.hull)).toBe(true);
    }
    expect(
      canvas.recording.drawImages.filter((draw) =>
        layersList.some((layers) => layers.hull === draw.image),
      ),
    ).toHaveLength(7); /* 2 players + 5 enemies */
  });

  it('selects Bulwark art by player id while Strikers keep their player art', () => {
    const world = createWorld(0, 'coop');
    world.players = [
      createTank('p1', 'player', 300, 300, null, 'bulwark'),
      createTank('p2', 'player', 500, 300, null, 'striker'),
    ];
    const strikerP1 = layerSet();
    const strikerP2 = layerSet();
    const bulwarkP1 = layerSet();
    const bulwarkP2 = layerSet();
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages({
      'tank-p1': strikerP1,
      'tank-p2': strikerP2,
      'tank-bulwark-p1': bulwarkP1,
      'tank-bulwark-p2': bulwarkP2,
    });

    renderer.render(world);

    const drawn = canvas.recording.drawImages.map((image) => image.image);
    expect(drawn).toContain(bulwarkP1.hull);
    expect(drawn).toContain(strikerP2.hull);
    expect(drawn).not.toContain(strikerP1.hull);
    expect(drawn).not.toContain(bulwarkP2.hull);
  });

  it('selects Mortar art by player id while Strikers keep their player art', () => {
    const world = createWorld(0, 'coop');
    world.players = [
      createTank('p1', 'player', 300, 300, null, 'mortar'),
      createTank('p2', 'player', 500, 300, null, 'striker'),
    ];
    const strikerP1 = layerSet();
    const strikerP2 = layerSet();
    const mortarP1 = layerSet();
    const mortarP2 = layerSet();
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages({
      'tank-p1': strikerP1,
      'tank-p2': strikerP2,
      'tank-mortar-p1': mortarP1,
      'tank-mortar-p2': mortarP2,
    });

    renderer.render(world);

    const drawn = canvas.recording.drawImages.map((image) => image.image);
    expect(drawn).toContain(mortarP1.hull);
    expect(drawn).toContain(strikerP2.hull);
    expect(drawn).not.toContain(strikerP1.hull);
    expect(drawn).not.toContain(mortarP2.hull);
  });

  it('draws bruiser art (PR 3: 1 HP default, no damaged-bruiser state)', () => {
    const normal = layerSet();
    const world = createWorld(0, 'coop');
    world.players = [];
    const bruiser = createTank('b0', 'enemy', 300, 200, 'bruiser');
    expect(bruiser.maxHp).toBe(1);
    world.enemies = [bruiser];

    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages({ 'tank-bruiser': normal });
    renderer.render(world);
    expect(canvas.recording.drawImages.some((draw) => draw.image === normal.hull)).toBe(true);
  });
});

describe('sprite and effect art rendering', () => {
  it('selects shell and bounced shell art for P1, P2, and enemies without the old ring', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    world.shells = [
      {
        id: 1,
        owner: 'p1',
        faction: 'player',
        x: 300,
        y: 200,
        vx: 330,
        vy: 0,
        bounces: 0,
        maxBounces: 1,
        bumperBounces: 0,
        age: 0,
        dead: false,
      },
      {
        id: 2,
        owner: 'p1',
        faction: 'player',
        x: 420,
        y: 200,
        vx: 330,
        vy: 0,
        bounces: 1,
        maxBounces: 1,
        bumperBounces: 0,
        age: 0,
        dead: false,
      },
      {
        id: 3,
        owner: 'p2',
        faction: 'player',
        x: 560,
        y: 200,
        vx: 330,
        vy: 0,
        bounces: 1,
        maxBounces: 1,
        bumperBounces: 0,
        age: 0,
        dead: false,
      },
      {
        id: 4,
        owner: 'e1',
        faction: 'enemy',
        x: 700,
        y: 200,
        vx: -200,
        vy: 0,
        bounces: 1,
        maxBounces: 1,
        bumperBounces: 0,
        age: 0,
        dead: false,
      },
    ];
    const playerImage = {} as unknown as CanvasImageSource;
    const p1Bounced = {} as unknown as CanvasImageSource;
    const p2Bounced = {} as unknown as CanvasImageSource;
    const enemyBounced = {} as unknown as CanvasImageSource;
    const images = {
      'shell-player': playerImage,
      'shell-player-bounced': p1Bounced,
      'shell-p2-bounced': p2Bounced,
      'shell-enemy-bounced': enemyBounced,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages(images);
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    const half = (ASSET_MANIFEST['shell-player'].sizeTiles * CONFIG.tile) / 2;
    expect(canvas.recording.drawImageWorldPositions).toEqual([
      { image: playerImage, x: 300 - half, y: 200 - half },
      { image: p1Bounced, x: 420 - half, y: 200 - half },
      { image: p2Bounced, x: 560 - half, y: 200 - half },
      { image: enemyBounced, x: 700 - half, y: 200 - half },
    ]);
    expect(canvas.recording.drawImages).toEqual([
      { image: playerImage, x: -half, y: -half, width: half * 2, height: half * 2 },
      { image: p1Bounced, x: -half, y: -half, width: half * 2, height: half * 2 },
      { image: p2Bounced, x: -half, y: -half, width: half * 2, height: half * 2 },
      { image: enemyBounced, x: -half, y: -half, width: half * 2, height: half * 2 },
    ]);
    expect(imageTransformOf(canvas.recording, playerImage).rotation).toBeCloseTo(0, 9);
    expect(imageTransformOf(canvas.recording, p1Bounced).rotation).toBeCloseTo(0, 9);
    expect(imageTransformOf(canvas.recording, p2Bounced).rotation).toBeCloseTo(0, 9);
    expect(imageTransformOf(canvas.recording, enemyBounced).rotation).toBeCloseTo(Math.PI, 9);
    expect(canvas.recording.arcs.some((arc) => arc.style === '#fff' && arc.radius === 5)).toBe(
      false,
    );
  });

  it('draws owner-colored shell trails across frames without mutating the world', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    world.shells = [
      {
        id: 1,
        owner: 'p1',
        faction: 'player',
        x: 200,
        y: 150,
        vx: 330,
        vy: 0,
        bounces: 0,
        maxBounces: 1,
        bumperBounces: 0,
        age: 0,
        dead: false,
      },
      {
        id: 2,
        owner: 'p2',
        faction: 'player',
        x: 200,
        y: 270,
        vx: 330,
        vy: 0,
        bounces: 0,
        maxBounces: 1,
        bumperBounces: 0,
        age: 0,
        dead: false,
      },
      {
        id: 3,
        owner: 'e1',
        faction: 'enemy',
        x: 200,
        y: 390,
        vx: 200,
        vy: 0,
        bounces: 0,
        maxBounces: 1,
        bumperBounces: 0,
        age: 0,
        dead: false,
      },
    ];
    const images = {
      'shell-player': {} as unknown as CanvasImageSource,
      'shell-p2': {} as unknown as CanvasImageSource,
      'shell-enemy': {} as unknown as CanvasImageSource,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setSpriteImages(images);
    const before = snapshot(world);

    renderer.render(world);
    expect(snapshot(world)).toEqual(before);
    for (const shell of world.shells) {
      shell.x += 20;
    }
    renderer.render(world);
    for (const shell of world.shells) {
      shell.x += 20;
    }
    renderer.render(world);

    expect(canvas.recording.fills.some((path) => path.style === '#c5ceda')).toBe(true);
    for (const style of ['#3fd0ff', '#ffb02e', '#ff7a1f']) {
      expect(
        canvas.recording.strokes.some((path) => path.style === style && path.points.length === 2),
        style,
      ).toBe(true);
    }
    const beforeStatic = snapshot(world);
    renderer.render(world);
    expect(snapshot(world)).toEqual(beforeStatic);
  });

  it('caps shell trails and clears them when the Trails option is off', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    const shell = {
      id: 1,
      owner: 'p1',
      faction: 'player' as const,
      x: 100,
      y: 200,
      vx: 330,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 0,
      dead: false,
    };
    world.shells = [shell];
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setSpriteImages({ 'shell-player': {} as unknown as CanvasImageSource });
    const puffs = (): readonly RecordedArc[] =>
      canvas.recording.arcs.filter((arc) => arc.fillStyle === '#c5ceda');

    renderer.render(world);
    for (let step = 0; step < 24; step += 1) {
      shell.x += 10;
      renderer.render(world);
    }
    canvas.recording.arcs.length = 0;
    shell.x += 10;
    renderer.render(world);
    expect(puffs()).toHaveLength(16);

    renderer.setVisualOptions({ ...DEFAULT_VISUAL_OPTIONS, shellTrails: false });
    canvas.recording.arcs.length = 0;
    canvas.recording.strokes.length = 0;
    shell.x += 10;
    renderer.render(world);
    expect(puffs()).toHaveLength(0);
    expect(canvas.recording.strokes.some((path) => path.style === '#3fd0ff')).toBe(false);

    renderer.setVisualOptions({ ...DEFAULT_VISUAL_OPTIONS });
    canvas.recording.arcs.length = 0;
    shell.x += 10;
    renderer.render(world);
    expect(puffs()).toHaveLength(0);
    shell.x += 10;
    renderer.render(world);
    expect(puffs()).toHaveLength(2);
  });

  it('draws every shell trail beneath all shell sprites', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    world.shells = [
      {
        id: 1,
        owner: 'p1',
        faction: 'player',
        x: 200,
        y: 150,
        vx: 330,
        vy: 0,
        bounces: 0,
        maxBounces: 1,
        bumperBounces: 0,
        age: 0,
        dead: false,
      },
      {
        id: 2,
        owner: 'p2',
        faction: 'player',
        x: 200,
        y: 270,
        vx: 330,
        vy: 0,
        bounces: 0,
        maxBounces: 1,
        bumperBounces: 0,
        age: 0,
        dead: false,
      },
    ];
    const images = {
      'shell-player': {} as unknown as CanvasImageSource,
      'shell-p2': {} as unknown as CanvasImageSource,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setSpriteImages(images);
    renderer.render(world);
    for (const shell of world.shells) {
      shell.x += 20;
    }
    canvas.recording.operations.length = 0;
    renderer.render(world);

    const firstShell = canvas.recording.operations.indexOf('image');
    const lastTrail = canvas.recording.operations.lastIndexOf('arc:#c5ceda');
    expect(lastTrail).toBeGreaterThanOrEqual(0);
    expect(firstShell).toBeGreaterThan(lastTrail);
  });

  it('draws no trail when the shell art is missing', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    const shell = {
      id: 1,
      owner: 'p1',
      faction: 'player' as const,
      x: 200,
      y: 200,
      vx: 330,
      vy: 0,
      bounces: 0,
      maxBounces: 1,
      bumperBounces: 0,
      age: 0,
      dead: false,
    };
    world.shells = [shell];
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);

    renderer.render(world);
    shell.x += 20;
    renderer.render(world);

    expect(canvas.recording.drawImages).toEqual([]);
    expect(canvas.recording.fills.some((path) => path.style === '#c5ceda')).toBe(false);
    expect(canvas.recording.strokes.some((path) => path.style === '#3fd0ff')).toBe(false);
  });

  it('switches guide halos off to the legacy overlay colors', () => {
    const renderGuides = (haloGuides: boolean): RecordingContext => {
      const world = createWorld(0, 'coop');
      const p1 = createTank('p1', 'player', 300, 300);
      p1.aimLineShots = 3;
      p1.angle = 0;
      const p2 = createTank('p2', 'player', 700, 400);
      p2.alive = false;
      p2.hp = 0;
      const bruiser = createTank('b0', 'enemy', 200, 200, 'bruiser');
      bruiser.ai.plan = {
        solution: {
          angle: 0,
          score: 1,
          segments: [
            { x1: 215, y1: 200, x2: 400, y2: 200 },
            { x1: 400, y1: 200, x2: 520, y2: 300 },
          ],
        },
        time: KINDS.bruiser.teleBank / 2,
      };
      world.players = [p1, p2];
      world.enemies = [bruiser];
      world.corks = [];
      const canvas = new RecordingCanvas();
      const renderer = createRenderer(canvas);
      renderer.setVisualOptions({ ...DEFAULT_VISUAL_OPTIONS, haloGuides });
      renderer.render(world);
      return canvas.recording;
    };

    const halo = renderGuides(true);
    expect(
      halo.strokes.some((stroke) => stroke.style === '#8fe6ff' && stroke.points.length === 2),
    ).toBe(true);
    expect(halo.strokes.some((stroke) => stroke.style === '#ff7a86')).toBe(true);
    expect(textOf(halo, 'P2 Out').style).toBe('#e4ebf3');

    const plain = renderGuides(false);
    expect(
      plain.strokes.some((stroke) => stroke.style === '#17688980' && stroke.points.length === 2),
    ).toBe(true);
    expect(
      plain.strokes.some((stroke) => stroke.style === '#d61f3f' && stroke.points.length === 4),
    ).toBe(true);
    expect(textOf(plain, 'P2 Out').style).toBe('#514e46');
  });

  it('uses mortar-round art for arcs and lobbed poms, distinct from direct tank shells', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    world.poms = [
      {
        id: 1,
        kind: 'arc',
        faction: 'player',
        ownerId: 'p1',
        sx: 300,
        sy: 200,
        x: 350,
        y: 200,
        tx: 400,
        ty: 200,
        flight: 1,
        life: 1,
        blast: 72,
        dead: false,
      },
      {
        id: 2,
        kind: 'arc',
        faction: 'player',
        ownerId: 'p2',
        sx: 300,
        sy: 200,
        x: 400,
        y: 200,
        tx: 450,
        ty: 200,
        flight: 1,
        life: 1,
        blast: 72,
        dead: false,
      },
      {
        id: 3,
        kind: 'pom',
        faction: 'enemy',
        ownerId: 'e1',
        sx: 600,
        sy: 200,
        x: 550,
        y: 200,
        tx: 500,
        ty: 200,
        flight: 1,
        life: 1,
        blast: 46,
        dead: false,
      },
    ];
    const images = {
      'shell-mortar-p1': {} as unknown as CanvasImageSource,
      'shell-mortar-p2': {} as unknown as CanvasImageSource,
      pom: {} as unknown as CanvasImageSource,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages(images);
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    const half = (id: 'shell-mortar-p1' | 'shell-mortar-p2' | 'pom'): number =>
      (ASSET_MANIFEST[id].sizeTiles * CONFIG.tile) / 2;
    expect(canvas.recording.drawImageWorldPositions).toEqual([
      {
        image: images['shell-mortar-p1'],
        x: 350 - half('shell-mortar-p1'),
        y: 200 - half('shell-mortar-p1'),
      },
      {
        image: images['shell-mortar-p2'],
        x: 400 - half('shell-mortar-p2'),
        y: 200 - half('shell-mortar-p2'),
      },
      { image: images.pom, x: 550 - half('pom'), y: 200 - half('pom') },
    ]);
  });

  it('draws nothing for a shell or pom whose owner-color image is missing', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    world.shells = [
      {
        id: 1,
        owner: 'e1',
        faction: 'enemy',
        x: 500,
        y: 200,
        vx: -200,
        vy: 0,
        bounces: 0,
        maxBounces: 1,
        bumperBounces: 0,
        age: 0,
        dead: false,
      },
    ];
    world.poms = [
      {
        id: 2,
        kind: 'arc',
        faction: 'player',
        ownerId: 'p2',
        sx: 300,
        sy: 200,
        x: 350,
        y: 200,
        tx: 400,
        ty: 200,
        flight: 0.5,
        life: 1,
        blast: 72,
        dead: false,
      },
    ];
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);

    renderer.setSpriteImages({ 'shell-player': {} as unknown as CanvasImageSource });
    renderer.render(world);

    expect(canvas.recording.drawImages).toEqual([]);
    expect(canvas.recording.fills.some((path) => path.style === '#f589ac')).toBe(false);
    expect(canvas.recording.fills.some((path) => path.style === '#378ebb')).toBe(false);
  });

  it('draws armed and unarmed mine art while keeping their timed overlays', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    const owner = createTank('p1', 'player', 300, 200);
    const armed: Mine = {
      id: 0,
      ownerId: owner.id,
      x: 300,
      y: 200,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: MINE.fusePlayer,
      warnLeft: 0,
      dead: false,
    };
    const unarmed: Mine = {
      id: 1,
      ownerId: owner.id,
      x: 500,
      y: 200,
      faction: 'player',
      state: 'arming',
      age: 0,
      armLeft: MINE.armPlayer,
      fuseLeft: MINE.fusePlayer,
      warnLeft: 0,
      dead: false,
    };
    world.mines = [armed, unarmed];
    const images = {
      'mine-armed': {} as unknown as CanvasImageSource,
      'mine-unarmed': {} as unknown as CanvasImageSource,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages(images);
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    const half = (ASSET_MANIFEST['mine-armed'].sizeTiles * CONFIG.tile) / 2;
    expect(canvas.recording.drawImageWorldPositions).toEqual([
      { image: images['mine-armed'], x: 300 - half, y: 200 - half },
      { image: images['mine-unarmed'], x: 500 - half, y: 200 - half },
    ]);
    expect(canvas.recording.drawImages).toEqual([
      {
        image: images['mine-armed'],
        x: -half,
        y: -half,
        width: half * 2,
        height: half * 2,
      },
      {
        image: images['mine-unarmed'],
        x: -half,
        y: -half,
        width: half * 2,
        height: half * 2,
      },
    ]);
    expect(canvas.recording.arcs.some((arc) => arc.radius === 13 && arc.style === '#c43b3b')).toBe(
      true,
    );
    expect(canvas.recording.arcs.some((arc) => arc.radius === 12 && arc.style === '#fff4c4')).toBe(
      true,
    );
  });

  it('draws floor decals at manifest size with their stored rotation and scale', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    world.decals = [
      { x: 200, y: 300, type: 'scorch', angle: 0.4, scale: 1.35 },
      { x: 400, y: 300, type: 'cork-crumbs', angle: 1.2, scale: 0.8 },
    ];
    const images = {
      'decal-scorch': {} as unknown as CanvasImageSource,
      'decal-cork-crumbs': {} as unknown as CanvasImageSource,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages(images);
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    const scorchSize = ASSET_MANIFEST['decal-scorch'].sizeTiles * CONFIG.tile * 1.35;
    const crumbsSize = ASSET_MANIFEST['decal-cork-crumbs'].sizeTiles * CONFIG.tile * 0.8;
    expect(canvas.recording.drawImageWorldPositions).toEqual([
      {
        image: images['decal-scorch'],
        x: 200 - scorchSize / 2,
        y: 300 - scorchSize / 2,
      },
      {
        image: images['decal-cork-crumbs'],
        x: 400 - crumbsSize / 2,
        y: 300 - crumbsSize / 2,
      },
    ]);
    expect(canvas.recording.drawImages).toEqual([
      {
        image: images['decal-scorch'],
        x: -scorchSize / 2,
        y: -scorchSize / 2,
        width: scorchSize,
        height: scorchSize,
      },
      {
        image: images['decal-cork-crumbs'],
        x: -crumbsSize / 2,
        y: -crumbsSize / 2,
        width: crumbsSize,
        height: crumbsSize,
      },
    ]);
    expect(imageTransformOf(canvas.recording, images['decal-scorch']).rotation).toBeCloseTo(0.4, 9);
    expect(imageTransformOf(canvas.recording, images['decal-cork-crumbs']).rotation).toBeCloseTo(
      1.2,
      9,
    );
  });

  it('draws pom and landing-marker art from world state at manifest sizes', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    const pom: Pom = {
      id: 1,
      kind: 'pom',
      faction: 'enemy',
      ownerId: 'l0',
      sx: 300,
      sy: 200,
      x: 400,
      y: 260,
      tx: 500,
      ty: 300,
      flight: 0.6,
      life: 1.1,
      blast: 46,
      dead: false,
    };
    world.poms = [pom];
    const images = {
      pom: {} as unknown as CanvasImageSource,
      'pom-marker': {} as unknown as CanvasImageSource,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages(images);
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    const markerHalf = (ASSET_MANIFEST['pom-marker'].sizeTiles * CONFIG.tile) / 2;
    const pomHalf = (ASSET_MANIFEST.pom.sizeTiles * CONFIG.tile) / 2;
    const progress = 1 - pom.flight / pom.life;
    const lift = Math.sin(progress * Math.PI) * 18;
    expect(canvas.recording.drawImageWorldPositions).toEqual([
      { image: images['pom-marker'], x: 500 - markerHalf, y: 300 - markerHalf },
      { image: images.pom, x: 400 - pomHalf, y: 260 - lift - pomHalf },
    ]);
    expect(canvas.recording.drawImages).toEqual([
      {
        image: images['pom-marker'],
        x: -markerHalf,
        y: -markerHalf,
        width: markerHalf * 2,
        height: markerHalf * 2,
      },
      {
        image: images.pom,
        x: -pomHalf,
        y: -pomHalf,
        width: pomHalf * 2,
        height: pomHalf * 2,
      },
    ]);
  });

  it('draws each effect kind from its own SVG and rotates it by angle or seed', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    world.effects = [
      { x: 180, y: 300, type: 'spark', age: 0.08, life: 0.22, seed: 0.4 },
      { x: 300, y: 300, type: 'poof', age: 0.18, life: 0.52, seed: 1.1 },
      { x: 420, y: 300, type: 'shell-cancel', age: 0.08, life: 0.22, seed: 1.7 },
      { x: 540, y: 300, type: 'explosion-flash', age: 0.03, life: 0.16, seed: 2.2 },
      { x: 660, y: 300, type: 'explosion', age: 0.1, life: 0.38, seed: 2.8 },
      { x: 780, y: 300, type: 'explosion-debris', age: 0.14, life: 0.5, seed: 3.3 },
      { x: 900, y: 300, type: 'explosion-smoke', age: 0.2, life: 0.72, seed: 3.9 },
      { x: 300, y: 400, type: 'muzzle', age: 0.02, life: 0.14, seed: 4.4, angle: 0.7 },
      { x: 600, y: 400, type: 'ricochet', age: 0.05, life: 0.22, seed: 5.5, angle: -1.1 },
    ];
    const images = {
      'fx-spark': {} as unknown as CanvasImageSource,
      'fx-poof': {} as unknown as CanvasImageSource,
      'fx-shell-cancel': {} as unknown as CanvasImageSource,
      'fx-explosion-flash': {} as unknown as CanvasImageSource,
      'fx-explosion': {} as unknown as CanvasImageSource,
      'fx-explosion-debris': {} as unknown as CanvasImageSource,
      'fx-explosion-smoke': {} as unknown as CanvasImageSource,
      'fx-muzzle-flash': {} as unknown as CanvasImageSource,
      'fx-ricochet': {} as unknown as CanvasImageSource,
    };
    const artByType = {
      spark: 'fx-spark',
      poof: 'fx-poof',
      'shell-cancel': 'fx-shell-cancel',
      'explosion-flash': 'fx-explosion-flash',
      explosion: 'fx-explosion',
      'explosion-debris': 'fx-explosion-debris',
      'explosion-smoke': 'fx-explosion-smoke',
      muzzle: 'fx-muzzle-flash',
      ricochet: 'fx-ricochet',
    } as const satisfies Record<EffectType, keyof typeof images>;
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages(images);
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    expect(canvas.recording.drawImageWorldPositions).toEqual(
      world.effects.map((effect) => {
        const half = (ASSET_MANIFEST[artByType[effect.type]].sizeTiles * CONFIG.tile) / 2;
        return {
          image: images[artByType[effect.type]],
          x: effect.x - half,
          y: effect.y - half,
        };
      }),
    );
    expect(canvas.recording.drawImages).toEqual(
      world.effects.map((effect) => {
        const half = (ASSET_MANIFEST[artByType[effect.type]].sizeTiles * CONFIG.tile) / 2;
        return {
          image: images[artByType[effect.type]],
          x: -half,
          y: -half,
          width: half * 2,
          height: half * 2,
        };
      }),
    );
    for (const effect of world.effects) {
      expect(
        imageTransformOf(canvas.recording, images[artByType[effect.type]]).rotation,
      ).toBeCloseTo(effect.angle ?? effect.seed, 9);
    }
  });

  it('draws the pickup glow helper as a pulsing rotating sticker', () => {
    const context = new RecordingContext();
    const image = {} as unknown as CanvasImageSource;

    drawPickupGlow(context, image, 120, 160, 0.5);

    const size =
      ASSET_MANIFEST['fx-pickup-glow'].sizeTiles * CONFIG.tile * (0.92 + 0.1 * Math.sin(2));
    expect(context.drawImageWorldPositions).toEqual([
      { image, x: 120 - size / 2, y: 160 - size / 2 },
    ]);
    expect(imageTransformOf(context, image).rotation).toBeCloseTo(0.3, 9);
  });

  it('draws only effects that have art and nothing procedurally', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    world.effects = [
      { x: 220, y: 300, type: 'spark', age: 0.08, life: 0.22, seed: 0.4 },
      { x: 500, y: 300, type: 'explosion', age: 0.1, life: 0.38, seed: 2.2 },
    ];
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);

    renderer.setSpriteImages({ 'fx-spark': {} as unknown as CanvasImageSource });
    renderer.render(world);

    expect(canvas.recording.drawImages).toHaveLength(1);
    expect(canvas.recording.fills.some((fill) => fill.style === '#ea580c')).toBe(false);
    expect(canvas.recording.fills.some((fill) => fill.style === '#f59e0b')).toBe(false);
  });
});

describe('enemy kind rendering', () => {
  const ENEMY_ART = {
    sentry: 'tank-sentry',
    roamer: 'tank-roamer',
    bruiser: 'tank-bruiser',
    lobber: 'tank-lobber',
    prankster: 'tank-prankster',
  } as const;

  for (const kind of ['sentry', 'roamer', 'bruiser', 'lobber', 'prankster'] as const) {
    it(`draws a ${kind} from its own SVG layers and no label`, () => {
      const world = createWorld(0, 'coop');
      world.players = [];
      world.enemies = [createTank('e0', 'enemy', 480, 200, kind)];
      const layers = {
        hull: {} as unknown as CanvasImageSource,
        turret: {} as unknown as CanvasImageSource,
        key: {} as unknown as CanvasImageSource,
      };
      const images: TankImages = {};
      images[ENEMY_ART[kind]] = layers;
      const canvas = new RecordingCanvas();
      const renderer = createRenderer(canvas);
      renderer.setTankImages(images);
      renderer.render(world);

      expect(canvas.recording.texts).toEqual([]);
      expect(canvas.recording.drawImages.some((entry) => entry.image === layers.hull)).toBe(true);
      expect(canvas.recording.drawImages.some((entry) => entry.image === layers.turret)).toBe(true);
      expect(canvas.recording.fills.some((path) => path.style === KINDS[kind].color)).toBe(false);
    });
  }

  it('draws no identification labels with SVG art for players or enemies', () => {
    const world = createWorld(0, 'coop');
    world.players = [createTank('p1', 'player', 300, 300, null, 'striker')];
    world.enemies = [createTank('e0', 'enemy', 480, 200, 'sentry')];
    const layers = {
      hull: {} as unknown as CanvasImageSource,
      turret: {} as unknown as CanvasImageSource,
      key: null,
    };
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    renderer.setTankImages({ 'tank-p1': layers, 'tank-sentry': layers });

    renderer.render(world);

    expect(canvas.recording.texts).toEqual([]);
  });

  it('omits HP pips for all enemy kinds (PR 3: 1 HP default)', () => {
    for (const kind of ['sentry', 'roamer', 'bruiser', 'lobber', 'prankster'] as const) {
      const world = createWorld(0, 'coop');
      world.players = [];
      world.enemies = [createTank('e0', 'enemy', 480, 200, kind)];
      const context = renderRecorded(world);
      expect(context.fillRects.filter((fill) => fill.y === -35)).toHaveLength(0);
    }
  });

  it('draws the full red Bruiser bank telegraph while a plan is active', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    const bruiser = createTank('b0', 'enemy', 200, 200, 'bruiser');
    bruiser.ai.plan = {
      solution: {
        angle: 0,
        score: 1,
        segments: [
          { x1: 215, y1: 200, x2: 400, y2: 200 },
          { x1: 400, y1: 200, x2: 520, y2: 300 },
        ],
      },
      time: KINDS.bruiser.teleBank / 2,
    };
    world.enemies = [bruiser];

    const context = renderRecorded(world);
    const telegraphs = context.strokes.filter(
      (path) => path.style === '#ff7a86' && path.points.length === 4,
    );

    expect(telegraphs).toHaveLength(1);
    expect(telegraphs[0]?.points).toEqual([
      { x: 215, y: 200 },
      { x: 400, y: 200 },
      { x: 400, y: 200 },
      { x: 520, y: 300 },
    ]);
  });
});

describe('mortar and lobbed-shot visual cues', () => {
  it('draws the floor preview from the shared landing helper while a Mortar is charged', () => {
    const world = createWorld(0, 'coop');
    const mortar = createTank('p1', 'player', 300, 300, null, 'mortar');
    mortar.angle = 0;
    mortar.fireHeld = 0.6;
    world.players = [mortar];
    world.enemies = [];
    world.corks = [];
    const landing = arcLandingPoint(world, mortar, mortar.fireHeld);
    const marker = {} as unknown as CanvasImageSource;
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages({ 'pom-marker': marker });
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    const half = (ASSET_MANIFEST['pom-marker'].sizeTiles * CONFIG.tile) / 2;
    expect(canvas.recording.drawImageWorldPositions).toContainEqual({
      image: marker,
      x: landing.x - half,
      y: landing.y - half,
    });
    expect(
      canvas.recording.arcs.some(
        (arc) => arc.radius === MORTAR_WEAPON.blast && arc.style.includes('#378ebb'),
      ),
    ).toBe(true);
    expect(
      canvas.recording.strokes.some(
        (stroke) =>
          stroke.points.length === 2 &&
          Math.abs((stroke.points[0]?.x ?? 0) - (mortar.x + 27)) < 1e-6 &&
          Math.abs((stroke.points[1]?.x ?? 0) - landing.x) < 1e-6,
      ),
    ).toBe(true);
  });

  it('colors incoming landing markers by owner and keeps a blast ring for each shot', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    world.poms = [
      {
        id: 1,
        kind: 'arc',
        faction: 'player',
        ownerId: 'p1',
        sx: 300,
        sy: 200,
        x: 350,
        y: 200,
        tx: 400,
        ty: 200,
        flight: 0.3,
        life: 1,
        blast: 72,
        dead: false,
      },
      {
        id: 2,
        kind: 'pom',
        faction: 'enemy',
        ownerId: 'l0',
        sx: 600,
        sy: 200,
        x: 550,
        y: 200,
        tx: 500,
        ty: 200,
        flight: 0.3,
        life: 1,
        blast: 46,
        dead: false,
      },
    ];
    const marker = {} as unknown as CanvasImageSource;
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages({ 'pom-marker': marker });
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    expect(
      canvas.recording.arcs.some((arc) => arc.radius === 72 && arc.style.includes('#378ebb')),
    ).toBe(true);
    expect(
      canvas.recording.arcs.some((arc) => arc.radius === 46 && arc.style.includes('#b86280')),
    ).toBe(true);
  });

  it('adds a ground shadow and lift zoom to a shell in flight', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    const pom: Pom = {
      id: 1,
      kind: 'arc',
      faction: 'player',
      ownerId: 'p1',
      sx: 300,
      sy: 200,
      x: 400,
      y: 260,
      tx: 500,
      ty: 300,
      flight: 0.5,
      life: 1,
      blast: 72,
      dead: false,
    };
    world.poms = [pom];
    const shell = {} as unknown as CanvasImageSource;
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages({ 'shell-mortar-p1': shell });
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    expect(
      canvas.recording.arcs.some(
        (arc) => arc.x === pom.x && arc.y === pom.y && arc.fillStyle === '#1b141055',
      ),
    ).toBe(true);
    expect(imageTransformOf(canvas.recording, shell).scaleX).toBeCloseTo(1.07, 9);
  });

  it('draws a cooldown ring under a recently launched Mortar', () => {
    const world = createWorld(0, 'coop');
    const mortar = createTank('p1', 'player', 300, 300, null, 'mortar');
    mortar.cooldown = 0.9;
    mortar.groundLock = 1.25;
    world.players = [mortar];
    world.enemies = [];
    const context = renderRecorded(world);

    expect(context.arcs.some((arc) => arc.radius === 24 && arc.style.includes('#378ebb'))).toBe(
      true,
    );
  });

  it('adds owner-colored blast rings to armed and warning mines', () => {
    const world = createWorld(0, 'coop');
    world.players = [createTank('p1', 'player', 200, 300), createTank('p2', 'player', 800, 300)];
    world.enemies = [];
    const owner = world.players[0];
    const partner = world.players[1];
    if (owner === undefined || partner === undefined) {
      throw new Error('Mine owners missing');
    }
    world.mines = [
      {
        id: 1,
        ownerId: owner.id,
        x: 350,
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
        id: 2,
        ownerId: partner.id,
        x: 550,
        y: 300,
        faction: 'player',
        state: 'warning',
        age: 2,
        armLeft: 0,
        fuseLeft: null,
        warnLeft: MINE.warn / 2,
        dead: false,
      },
    ];
    const image = {} as unknown as CanvasImageSource;
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages({
      'mine-armed': image,
      'mine-unarmed': image,
    });
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    expect(
      canvas.recording.arcs.some(
        (arc) => arc.radius === MINE.blast && arc.style.includes('#378ebb'),
      ),
    ).toBe(true);
    expect(
      canvas.recording.arcs.some(
        (arc) => arc.radius === MINE.blast && arc.style.includes('#ed9c40'),
      ),
    ).toBe(true);
  });
});

describe('mine and pom rendering', () => {
  it('draws armed and unarmed mines in different states', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    const owner = createTank('p1', 'player', 300, 200);
    const armed: Mine = {
      id: 0,
      ownerId: owner.id,
      x: 300,
      y: 200,
      faction: 'player',
      state: 'armed',
      age: 1,
      armLeft: 0,
      fuseLeft: MINE.fusePlayer,
      warnLeft: 0,
      dead: false,
    };
    const unarmed: Mine = {
      id: 1,
      ownerId: owner.id,
      x: 500,
      y: 200,
      faction: 'player',
      state: 'arming',
      age: 0,
      armLeft: MINE.armPlayer,
      fuseLeft: MINE.fusePlayer,
      warnLeft: 0,
      dead: false,
    };
    world.mines = [armed, unarmed];

    const context = renderRecorded(world);

    expect(context.fills.some((path) => path.style === '#e8b23a')).toBe(false);
    expect(context.fills.some((path) => path.style === '#8b8578')).toBe(false);
    expect(context.arcs.some((arc) => arc.radius === 13 && arc.style === '#c43b3b')).toBe(true);
    expect(context.arcs.some((arc) => arc.radius === 12 && arc.style === '#fff4c4')).toBe(true);
  });

  it('does not draw a procedural pom or landing marker when their art is missing', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    const pom: Pom = {
      id: 1,
      kind: 'pom',
      faction: 'enemy',
      ownerId: 'l0',
      sx: 300,
      sy: 200,
      x: 400,
      y: 260,
      tx: 500,
      ty: 300,
      flight: 0.6,
      life: 1.1,
      blast: 46,
      dead: false,
    };
    world.poms = [pom];

    const context = renderRecorded(world);

    expect(context.arcs.some((arc) => arc.style === '#d61f3f')).toBe(false);
    expect(context.arcs.some((arc) => arc.style === '#1d5a52')).toBe(false);
  });
});

describe('explosion effect rendering', () => {
  it('draws nothing for explosion layers without images', () => {
    const world = createWorld(0, 'coop');
    world.players = [];
    world.enemies = [];
    world.effects = [
      { x: 300, y: 200, type: 'explosion-smoke', age: 0.1, life: 0.72, seed: 1.2 },
      { x: 420, y: 200, type: 'explosion-debris', age: 0.1, life: 0.5, seed: 1.6 },
      { x: 540, y: 200, type: 'explosion', age: 0.1, life: 0.38, seed: 2.4 },
      { x: 660, y: 200, type: 'explosion-flash', age: 0.03, life: 0.16, seed: 3.1 },
    ];

    const context = renderRecorded(world);

    expect(context.drawImages).toEqual([]);
    expect(context.fills.some((fill) => fill.style === '#786c63')).toBe(false);
    expect(context.fillRects.some((fill) => fill.style === '#4b423b')).toBe(false);
    expect(context.fills.some((fill) => fill.style === '#ea580c')).toBe(false);
    expect(context.fills.some((fill) => fill.style === '#f59e0b')).toBe(false);
    expect(context.fills.some((fill) => fill.style === '#fffdf0')).toBe(false);
  });
});

describe('floor pattern rendering', () => {
  it('fills the arena with the world-anchored pattern and keeps spawn rings', () => {
    const world = createWorld(0, 'coop');
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const image = {} as CanvasImageSource;

    expect(renderer.setFloorPattern(image)).toBe(true);

    const before = snapshot(world);
    renderer.render(world);
    expect(snapshot(world)).toEqual(before);

    const floorFill = canvas.recording.fillRects.find(
      (fill) => fill.style === canvas.recording.createdPattern,
    );
    expect(floorFill).toEqual({
      x: 0,
      y: 0,
      width: CONFIG.width,
      height: CONFIG.height,
      style: canvas.recording.createdPattern,
    });
    expect(canvas.recording.fillRects.some((fill) => fill.style === '#e6d3ac')).toBe(false);
    expect(canvas.recording.texts.some((entry) => entry.text === 'TOYBOX')).toBe(false);
    expect(canvas.recording.arcs.filter((arc) => arc.radius === 23)).toHaveLength(
      world.players.length,
    );
  });

  it('keeps the previous floor pattern when a new pattern cannot be created', () => {
    const world = createWorld(0, 'coop');
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const firstImage = {} as CanvasImageSource;

    expect(renderer.setFloorPattern(firstImage)).toBe(true);
    canvas.recording.patternAvailable = false;
    expect(renderer.setFloorPattern({} as CanvasImageSource)).toBe(false);

    renderer.render(world);

    expect(
      canvas.recording.fillRects.some((fill) => fill.style === canvas.recording.createdPattern),
    ).toBe(true);
    expect(canvas.recording.fillRects.some((fill) => fill.style === '#e6d3ac')).toBe(false);
    expect(canvas.recording.arcs.filter((arc) => arc.radius === 23)).toHaveLength(
      world.players.length,
    );
  });
});

describe('horde gate rendering', () => {
  it('draws gate images at border markers with inward rotation and no mutation', () => {
    const world = createHordeWorld(0, 'coop');
    const image = {} as unknown as CanvasImageSource;
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages({ 'prop-horde-gate': image });
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    const half = (ASSET_MANIFEST['prop-horde-gate'].sizeTiles * CONFIG.tile) / 2;
    expect(canvas.recording.drawImageWorldPositions.filter((draw) => draw.image === image)).toEqual(
      world.gates.map((gate) => ({ image, x: gate.x - half, y: gate.y - half })),
    );
    const rotations = canvas.recording.drawImageTransforms
      .filter((draw) => draw.image === image)
      .map((draw) => draw.rotation);
    expect(rotations).toHaveLength(world.gates.length);
    rotations.forEach((rotation, index) => {
      expect(rotation).toBeCloseTo(world.gates[index]?.angle ?? 0, 9);
    });
  });

  it('draws nothing for gate art when the gate image is missing', () => {
    const world = createHordeWorld(0, 'coop');
    world.enemies = [];
    world.players = [];
    const canvas = new RecordingCanvas();
    const before = snapshot(world);

    createRenderer(canvas).render(world);

    expect(snapshot(world)).toEqual(before);
    expect(canvas.recording.drawImages).toEqual([]);
    expect(
      canvas.recording.strokes.some((path) => path.style === '#f59e0b' && path.points.length >= 3),
    ).toBe(false);
  });

  it('pulses a glow behind active gates only during gate telegraph', () => {
    const world = createHordeWorld(0, 'coop');
    const horde = world.horde;
    const activeGate = world.gates[0];
    if (horde === null || activeGate === undefined) throw new Error('Missing horde fixture');
    horde.phase = 'gate-telegraph';
    horde.activeGates = [activeGate.id];
    const gateImage = {} as unknown as CanvasImageSource;
    const glowImage = {} as unknown as CanvasImageSource;
    const canvas = new RecordingCanvas();
    const renderer = createRenderer(canvas);
    const before = snapshot(world);

    renderer.setSpriteImages({
      'prop-horde-gate': gateImage,
      'fx-pickup-glow': glowImage,
    });
    renderer.render(world);

    expect(snapshot(world)).toEqual(before);
    expect(
      canvas.recording.drawImageWorldPositions.filter((draw) => draw.image === glowImage),
    ).toHaveLength(1);

    const noGlowCanvas = new RecordingCanvas();
    const noGlowRenderer = createRenderer(noGlowCanvas);
    noGlowRenderer.setSpriteImages({ 'prop-horde-gate': gateImage });
    noGlowRenderer.render(world);
    expect(noGlowCanvas.recording.arcs.some((arc) => arc.fillStyle === '#fef08a')).toBe(false);

    horde.phase = 'fighting';
    const idleCanvas = new RecordingCanvas();
    const idleRenderer = createRenderer(idleCanvas);
    idleRenderer.setSpriteImages({
      'prop-horde-gate': gateImage,
      'fx-pickup-glow': glowImage,
    });
    idleRenderer.render(world);
    expect(
      idleCanvas.recording.drawImageWorldPositions.filter((draw) => draw.image === glowImage),
    ).toHaveLength(0);
  });

  it('labels a downed horde partner with the wave-clear return hint and no revive ring', () => {
    const world = createHordeWorld(0, 'coop');
    const p2 = world.players[1];
    if (p2 === undefined) throw new Error('Missing P2');
    p2.alive = false;
    p2.hp = 0;
    p2.reviveProgress = CONFIG.reviveHold / 2;
    const hordeContext = renderRecorded(world);

    expect(textOf(hordeContext, 'P2 Out').rotation).toBe(0);
    expect(textOf(hordeContext, 'P2 Out').style).toBe('#e4ebf3');
    expect(textOf(hordeContext, 'Returns at wave clear').style).toBe('#e4ebf3cc');
    expect(hordeContext.arcs.some((arc) => arc.radius === 26)).toBe(false);

    const campaign = createWorld(0, 'coop');
    const campaignP2 = campaign.players[1];
    if (campaignP2 === undefined) throw new Error('Missing campaign P2');
    campaignP2.alive = false;
    campaignP2.hp = 0;
    const campaignContext = renderRecorded(campaign);
    expect(campaignContext.texts.some((entry) => entry.text === 'Returns at wave clear')).toBe(
      false,
    );
  });
});
