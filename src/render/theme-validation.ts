import { ASSET_MANIFEST, type AssetDef } from './asset-manifest.ts';
import {
  hasDirectLayer,
  svgViewBox,
  validateFloorGeometry,
  validateSvg,
  validateTankSvg,
  type SvgViewBox,
} from './svg-validation.ts';

export const DEFAULT_THEME_ID = 'default';
export const FLOOR_FILE = 'floor.svg';

export type ThemeDefinition = {
  readonly id: string;
  readonly label: string;
  /** Theme SVG overrides keyed by the default SVG filename. */
  readonly sources: Readonly<Record<string, string>>;
  readonly floor: { readonly tileSize: number; readonly source: string } | null;
};

export type ThemeFolderEntry = {
  readonly folder: string;
  readonly svgs: Readonly<Record<string, string>>;
};

export type ThemeValidationContext = {
  readonly defaultSvgs: Readonly<Record<string, string>>;
};

export type ThemeSetValidation = {
  readonly themes: readonly ThemeDefinition[];
  readonly errors: readonly string[];
};

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const MANIFEST_BY_FILE: ReadonlyMap<string, AssetDef> = new Map(
  Object.values(ASSET_MANIFEST).map((definition) => [definition.file, definition] as const),
);

function sameViewBox(left: readonly number[], right: readonly number[]): boolean {
  return left.length === right.length && left.every((value, index) => right[index] === value);
}

function viewBoxText(box: SvgViewBox): string {
  return box.values.map((value) => String(value)).join(' ');
}

function themeError(folder: string, detail: string): string {
  return `Theme "${folder}": ${detail}`;
}

function fileError(folder: string, file: string, detail: string): string {
  return `Theme "${folder}" (svg/${file}): ${detail}`;
}

/** Folder id to Options label: `my-theme` becomes `My Theme`. */
export function themeLabelForId(id: string): string {
  return id
    .split('-')
    .filter((part) => part !== '')
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(' ');
}

function validateThemeFloor(
  folder: string,
  source: string,
  errors: string[],
): { readonly tileSize: number; readonly source: string } | null {
  const geometry = validateFloorGeometry(source);
  for (const issue of geometry.issues) {
    errors.push(fileError(folder, FLOOR_FILE, issue));
  }
  return geometry.tileSize === null ? null : { tileSize: geometry.tileSize, source };
}

function validateAssetSvg(
  folder: string,
  file: string,
  source: string,
  defaultSvgs: Readonly<Record<string, string>>,
  errors: string[],
): void {
  const definition = MANIFEST_BY_FILE.get(file);
  const issues = definition?.kind === 'tank' ? validateTankSvg(source) : validateSvg(source);
  for (const issue of issues) {
    errors.push(fileError(folder, file, issue));
  }
  const themeBox = svgViewBox(source);
  const defaultSource = defaultSvgs[file];
  if (themeBox === null) {
    errors.push(fileError(folder, file, 'SVG needs a viewBox'));
  } else if (defaultSource === undefined) {
    errors.push(fileError(folder, file, 'default SVG source is missing'));
  } else {
    const defaultBox = svgViewBox(defaultSource);
    if (defaultBox === null) {
      errors.push(fileError(folder, file, 'default SVG has no readable viewBox'));
    } else if (!sameViewBox(themeBox.values, defaultBox.values)) {
      errors.push(
        fileError(
          folder,
          file,
          `viewBox differs from the default ("${viewBoxText(defaultBox)}" expected, "${themeBox.raw}" found)`,
        ),
      );
    }
  }
  if (definition?.kind === 'tank' && !hasDirectLayer(source, 'turret')) {
    errors.push(
      fileError(
        folder,
        file,
        'tank SVG needs a direct child <g id="turret"> layer directly under <svg>',
      ),
    );
  }
}

function validateSingleTheme(
  entry: ThemeFolderEntry,
  context: ThemeValidationContext,
  errors: string[],
): ThemeDefinition | null {
  const { folder, svgs } = entry;
  if (!ID_PATTERN.test(folder) || folder === DEFAULT_THEME_ID) {
    errors.push(
      themeError(
        folder,
        `folder name must use lowercase letters, digits, and hyphens and must not be "${DEFAULT_THEME_ID}"`,
      ),
    );
    return null;
  }

  const files = Object.entries(svgs);
  if (files.length === 0) {
    errors.push(
      themeError(
        folder,
        'no SVG files found; add at least one file under svg/ to override default art',
      ),
    );
    return null;
  }

  const overrides: Record<string, string> = {};
  let floor: { readonly tileSize: number; readonly source: string } | null = null;
  for (const [file, source] of files) {
    if (file === FLOOR_FILE) {
      const themeFloor = validateThemeFloor(folder, source, errors);
      overrides[file] = source;
      if (themeFloor !== null) {
        floor = themeFloor;
      }
      continue;
    }
    if (!MANIFEST_BY_FILE.has(file)) {
      errors.push(
        fileError(
          folder,
          file,
          'filename matches no default asset; use a built-in filename from src/assets/svg/',
        ),
      );
      continue;
    }
    validateAssetSvg(folder, file, source, context.defaultSvgs, errors);
    overrides[file] = source;
  }

  return {
    id: folder,
    label: themeLabelForId(folder),
    sources: overrides,
    floor,
  };
}

/** Validates every discovered theme folder and returns the valid themes plus all errors. */
export function validateThemeSet(
  entries: readonly ThemeFolderEntry[],
  context: ThemeValidationContext,
): ThemeSetValidation {
  const errors: string[] = [];
  const themes: ThemeDefinition[] = [];
  const seenIds = new Set<string>();

  for (const entry of entries) {
    const errorCount = errors.length;
    const theme = validateSingleTheme(entry, context, errors);
    if (theme === null || errors.length > errorCount) {
      continue;
    }
    if (seenIds.has(theme.id)) {
      errors.push(themeError(entry.folder, `duplicate theme id "${theme.id}"`));
      continue;
    }
    seenIds.add(theme.id);
    themes.push(theme);
  }

  return { themes, errors };
}
