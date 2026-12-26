import { ASSET_MANIFEST } from './asset-manifest';
import { decodeSvgImage } from './assets';
import { prepareFloorImage } from './floor';
import type {
  CorkImageId,
  CorkImages,
  SpriteArtId,
  SpriteImages,
  TankArtId,
  TankImages,
} from './renderer';
import { createSvgAssetAdapter, isSplitSvgLayers, type SvgDecoder } from './svg-loader';
import { floorArtworkForTheme, themeSvgSources } from './themes';
import type { ThemeDefinition } from './theme-validation';

const DEFINITIONS = Object.values(ASSET_MANIFEST);

const TANK_ART_IDS = DEFINITIONS.filter((definition) => definition.kind === 'tank').map(
  (definition) => definition.id,
) satisfies readonly TankArtId[];

const CORK_ART_IDS = DEFINITIONS.filter((definition) => definition.kind === 'cork').map(
  (definition) => definition.id,
) satisfies readonly CorkImageId[];

const SPRITE_ART_IDS = DEFINITIONS.filter(
  (definition) =>
    definition.kind === 'sprite' || definition.kind === 'fx' || definition.kind === 'decal',
).map((definition) => definition.id) satisfies readonly SpriteArtId[];

export type PreparedTheme = {
  readonly id: string;
  readonly label: string;
  readonly floorImage: CanvasImageSource;
  readonly wallImage: CanvasImageSource;
  readonly corkImages: CorkImages;
  readonly tankImages: TankImages;
  readonly spriteImages: SpriteImages;
};

export class ThemeLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ThemeLoadError';
  }
}

export type PrepareThemeOptions = {
  readonly decode?: SvgDecoder;
};

function detailOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** Loads the complete artwork set for one style before anything is shown. */
export async function prepareThemeArtwork(
  theme: ThemeDefinition,
  options: PrepareThemeOptions = {},
): Promise<PreparedTheme> {
  const decode = options.decode ?? decodeSvgImage;
  const floor = floorArtworkForTheme(theme);
  try {
    const floorImage = await prepareFloorImage(floor.source, floor.tileSize, decode, 'floor');
    const adapter = createSvgAssetAdapter({
      sources: themeSvgSources(theme),
      decode,
    });
    const report = await adapter.preload(Object.keys(ASSET_MANIFEST));
    if (report.failed.length > 0) {
      const details = report.failed.map((error) => `${error.assetId}: ${error.message}`).join('; ');
      throw new ThemeLoadError(`Could not load style "${theme.label}" (${theme.id}): ${details}`);
    }

    const wall = adapter.get('wall');
    if (wall === null || isSplitSvgLayers(wall)) {
      throw new ThemeLoadError(
        `Could not load style "${theme.label}" (${theme.id}): wall art is missing`,
      );
    }

    const corkImages: CorkImages = {};
    for (const id of CORK_ART_IDS) {
      const layers = adapter.get(id);
      if (layers === null || isSplitSvgLayers(layers)) {
        throw new ThemeLoadError(
          `Could not load style "${theme.label}" (${theme.id}): ${id} art is missing`,
        );
      }
      corkImages[id] = layers.full;
    }

    const tankImages: TankImages = {};
    for (const id of TANK_ART_IDS) {
      const layers = adapter.get(id);
      if (layers === null || !isSplitSvgLayers(layers)) {
        throw new ThemeLoadError(
          `Could not load style "${theme.label}" (${theme.id}): ${id} art is missing`,
        );
      }
      if (layers.turret === null) {
        throw new ThemeLoadError(
          `Could not load style "${theme.label}" (${theme.id}): ${id} has no turret layer`,
        );
      }
      tankImages[id] = {
        hull: layers.hull,
        turret: layers.turret,
        key: layers.key,
        clamps: layers.clamps,
      };
    }

    const spriteImages: SpriteImages = {};
    for (const id of SPRITE_ART_IDS) {
      const layers = adapter.get(id);
      if (layers === null || isSplitSvgLayers(layers)) {
        throw new ThemeLoadError(
          `Could not load style "${theme.label}" (${theme.id}): ${id} art is missing`,
        );
      }
      spriteImages[id] = layers.full;
    }

    return {
      id: theme.id,
      label: theme.label,
      floorImage,
      wallImage: wall.full,
      corkImages,
      tankImages,
      spriteImages,
    };
  } catch (cause) {
    if (cause instanceof ThemeLoadError) {
      throw cause;
    }
    throw new ThemeLoadError(
      `Could not load style "${theme.label}" (${theme.id}): ${detailOf(cause)}`,
    );
  }
}
