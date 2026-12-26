import { ASSET_MANIFEST, type AssetDef } from './asset-manifest';
import { hasDirectLayer, svgViewBox, validateSvg, type SvgViewBox } from './svg-validation';

export const THEME_VERSION = 1;
export const DEFAULT_THEME_ID = 'default';
export const FLOOR_FILE = 'floor.svg';
export const FLOOR_THEME_PATH = 'svg/floor.svg';
export const DEFAULT_FLOOR_TILE_SIZE = 512;
export const THEME_COLOR_KEYS = ['player1', 'player2'] as const;

export type ThemeFloorSpec = {
  readonly file: typeof FLOOR_THEME_PATH;
  readonly tileSize: number;
};

export type ThemeDefinition = {
  readonly id: string;
  readonly label: string;
  /** Theme SVG overrides keyed by the default SVG filename. */
  readonly sources: Readonly<Record<string, string>>;
  readonly floor: { readonly tileSize: number; readonly source: string } | null;
  readonly colors: Readonly<Record<string, string>>;
};

export type ThemeFolderEntry = {
  readonly folder: string;
  readonly json: string | null;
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
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const TOP_LEVEL_FIELDS = new Set(['version', 'id', 'label', 'floor', 'colors']);
const FLOOR_FIELDS = new Set(['file', 'tileSize']);

const MANIFEST_BY_FILE: ReadonlyMap<string, AssetDef> = new Map(
  Object.values(ASSET_MANIFEST).map((definition) => [definition.file, definition] as const),
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sameViewBox(left: readonly number[], right: readonly number[]): boolean {
  return left.length === right.length && left.every((value, index) => right[index] === value);
}

function viewBoxText(box: SvgViewBox): string {
  return box.values.map((value) => String(value)).join(' ');
}

function themeError(folder: string, detail: string): string {
  return `Theme "${folder}" (theme.json): ${detail}`;
}

function fileError(folder: string, file: string, detail: string): string {
  return `Theme "${folder}" (svg/${file}): ${detail}`;
}

function validateFloorSvg(folder: string, source: string, errors: string[]): void {
  for (const issue of validateSvg(source)) {
    errors.push(fileError(folder, FLOOR_FILE, issue));
  }
  const viewBox = svgViewBox(source);
  if (viewBox === null) {
    errors.push(fileError(folder, FLOOR_FILE, 'floor SVG needs a viewBox'));
    return;
  }
  const width = viewBox.values[2] ?? 0;
  const height = viewBox.values[3] ?? 0;
  if (width <= 0 || height <= 0) {
    errors.push(
      fileError(folder, FLOOR_FILE, 'floor SVG viewBox width and height must be positive'),
    );
  } else if (width !== height) {
    errors.push(fileError(folder, FLOOR_FILE, 'floor SVG viewBox must be square'));
  }
}

function validateAssetSvg(
  folder: string,
  file: string,
  source: string,
  defaultSvgs: Readonly<Record<string, string>>,
  errors: string[],
): void {
  for (const issue of validateSvg(source)) {
    errors.push(fileError(folder, file, issue));
  }
  const definition = MANIFEST_BY_FILE.get(file);
  const themeBox = svgViewBox(source);
  const defaultSource = defaultSvgs[file];
  if (themeBox === null) {
    errors.push(fileError(folder, file, 'SVG needs a viewBox'));
  } else if (defaultSource !== undefined) {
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
    errors.push(fileError(folder, file, 'tank SVG needs a direct child <g id="turret"> layer'));
  }
}

function parseFloor(folder: string, value: unknown, errors: string[]): ThemeFloorSpec | null {
  if (!isRecord(value)) {
    errors.push(themeError(folder, '"floor" must be an object'));
    return null;
  }
  for (const key of Object.keys(value)) {
    if (!FLOOR_FIELDS.has(key)) {
      errors.push(themeError(folder, `unknown field "floor.${key}"`));
    }
  }
  const file = value.file;
  const tileSize = value.tileSize;
  let valid = true;
  if (file !== FLOOR_THEME_PATH) {
    errors.push(themeError(folder, `"floor.file" must be "${FLOOR_THEME_PATH}"`));
    valid = false;
  }
  if (typeof tileSize !== 'number' || !Number.isFinite(tileSize) || tileSize <= 0) {
    errors.push(themeError(folder, '"floor.tileSize" must be a positive number'));
    valid = false;
  }
  if (!valid || typeof tileSize !== 'number') {
    return null;
  }
  return { file: FLOOR_THEME_PATH, tileSize };
}

function parseColors(folder: string, value: unknown, errors: string[]): Record<string, string> {
  if (!isRecord(value)) {
    errors.push(themeError(folder, '"colors" must be an object'));
    return {};
  }
  const colors: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!(THEME_COLOR_KEYS as readonly string[]).includes(key)) {
      errors.push(themeError(folder, `unknown colour key "${key}"`));
      continue;
    }
    if (typeof entry !== 'string' || !COLOR_PATTERN.test(entry)) {
      errors.push(themeError(folder, `colour "${key}" must be written as #rrggbb`));
      continue;
    }
    colors[key] = entry;
  }
  return colors;
}

function validateSingleTheme(
  entry: ThemeFolderEntry,
  context: ThemeValidationContext,
  errors: string[],
): ThemeDefinition | null {
  const { folder, json, svgs } = entry;
  if (!ID_PATTERN.test(folder)) {
    errors.push(themeError(folder, 'folder name must use lowercase letters, digits, and hyphens'));
  }
  if (json === null || json.trim() === '') {
    errors.push(themeError(folder, 'missing theme.json'));
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : 'invalid JSON';
    errors.push(themeError(folder, `invalid JSON (${detail})`));
    return null;
  }
  if (!isRecord(parsed)) {
    errors.push(themeError(folder, 'theme.json must contain a JSON object'));
    return null;
  }

  for (const key of Object.keys(parsed)) {
    if (!TOP_LEVEL_FIELDS.has(key)) {
      errors.push(themeError(folder, `unknown field "${key}"`));
    }
  }
  if (parsed.version !== THEME_VERSION) {
    errors.push(themeError(folder, `"version" must be ${String(THEME_VERSION)}`));
  }
  const id = parsed.id;
  let validId = true;
  if (typeof id !== 'string' || !ID_PATTERN.test(id) || id === DEFAULT_THEME_ID) {
    errors.push(
      themeError(folder, `"id" must be a lowercase folder name and not "${DEFAULT_THEME_ID}"`),
    );
    validId = false;
  } else if (id !== folder) {
    errors.push(themeError(folder, `"id" must equal the folder name "${folder}"`));
    validId = false;
  }
  const label = parsed.label;
  if (typeof label !== 'string' || label.trim() === '') {
    errors.push(themeError(folder, '"label" must be a non-empty string'));
  }

  let floor: ThemeFloorSpec | null = null;
  if (parsed.floor !== undefined) {
    floor = parseFloor(folder, parsed.floor, errors);
  }
  const colors = parsed.colors === undefined ? {} : parseColors(folder, parsed.colors, errors);

  const overrides: Record<string, string> = {};
  for (const [file, source] of Object.entries(svgs)) {
    if (file === FLOOR_FILE) {
      if (floor === null && parsed.floor === undefined) {
        errors.push(fileError(folder, file, 'file is present but theme.json has no "floor" entry'));
      }
      validateFloorSvg(folder, source, errors);
      overrides[file] = source;
      continue;
    }
    if (!MANIFEST_BY_FILE.has(file)) {
      errors.push(fileError(folder, file, 'filename matches no default asset'));
      continue;
    }
    validateAssetSvg(folder, file, source, context.defaultSvgs, errors);
    overrides[file] = source;
  }
  if (floor !== null && svgs[FLOOR_FILE] === undefined) {
    errors.push(fileError(folder, FLOOR_FILE, 'floor is declared but svg/floor.svg is missing'));
  }

  if (!validId || typeof label !== 'string' || label.trim() === '') {
    return null;
  }
  const floorSource = svgs[FLOOR_FILE];
  return {
    id: folder,
    label: label.trim(),
    sources: overrides,
    floor:
      floor !== null && floorSource !== undefined
        ? { tileSize: floor.tileSize, source: floorSource }
        : null,
    colors,
  };
}

/** Validates every theme folder and returns the valid themes plus all errors. */
export function validateThemeSet(
  entries: readonly ThemeFolderEntry[],
  context: ThemeValidationContext,
): ThemeSetValidation {
  const errors: string[] = [];
  const themes: ThemeDefinition[] = [];
  const seenIds = new Set<string>();

  for (const entry of entries) {
    const theme = validateSingleTheme(entry, context, errors);
    if (theme === null) {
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
