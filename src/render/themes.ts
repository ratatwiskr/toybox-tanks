/// <reference types="vite/client" />

import { ASSET_MANIFEST, type AssetDef } from './asset-manifest';
import {
  defaultSvgSource,
  defaultSvgSources,
  RAW_SVG_SOURCES,
  SVG_DIR,
  type SvgSourceMap,
} from './svg-sources';
import { validateFloorGeometry } from './svg-validation';
import {
  DEFAULT_THEME_ID,
  FLOOR_FILE,
  validateThemeSet,
  type ThemeDefinition,
  type ThemeFolderEntry,
} from './theme-validation';

const THEME_SVG_SOURCES = import.meta.glob<string>('/content/themes/*/svg/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const DEFAULT_THEME: ThemeDefinition = {
  id: DEFAULT_THEME_ID,
  label: 'Default',
  sources: {},
  floor: null,
};

function themeEntries(): ThemeFolderEntry[] {
  const folders = new Map<string, Record<string, string>>();
  for (const [path, raw] of Object.entries(THEME_SVG_SOURCES)) {
    const match = /^\/content\/themes\/([^/]+)\/svg\/([^/]+)$/.exec(path);
    if (match?.[1] === undefined || match[2] === undefined) {
      continue;
    }
    const folder = match[1];
    let svgs = folders.get(folder);
    if (svgs === undefined) {
      svgs = {};
      folders.set(folder, svgs);
    }
    svgs[match[2]] = raw;
  }

  return [...folders.entries()]
    .map(([folder, svgs]) => ({ folder, svgs }))
    .sort((left, right) => left.folder.localeCompare(right.folder));
}

const validation = validateThemeSet(themeEntries(), { defaultSvgs: defaultSvgSources() });
const CONFIG_ERRORS: readonly string[] = validation.errors;

/** Validation errors from the eager theme globs; app boot shows them as a readable error. */
export function themeConfigErrors(): readonly string[] {
  return CONFIG_ERRORS;
}

const ALL_THEMES: readonly ThemeDefinition[] = [DEFAULT_THEME, ...validation.themes];
let activeThemeId: string = DEFAULT_THEME_ID;

export function getThemes(): readonly ThemeDefinition[] {
  return ALL_THEMES;
}

export function getTheme(id: string): ThemeDefinition {
  const theme = ALL_THEMES.find((entry) => entry.id === id);
  if (theme === undefined) {
    throw new Error(`Unknown style "${id}".`);
  }
  return theme;
}

export function startingTheme(): ThemeDefinition {
  const id: string = __STARTING_THEME__;
  const theme = ALL_THEMES.find((entry) => entry.id === id);
  if (theme === undefined) {
    throw new Error(`Unknown starting style "${id}".`);
  }
  return theme;
}

export function getActiveThemeId(): string {
  return activeThemeId;
}

export function setActiveThemeId(id: string): void {
  getTheme(id);
  activeThemeId = id;
}

/** Raw SVG source for a manifest id (or file name) from the active style. */
const MANIFEST_BY_ID: Readonly<Record<string, AssetDef>> = ASSET_MANIFEST;

export function rawSvgSource(id: string): string | undefined {
  const definition = MANIFEST_BY_ID[id];
  const file = definition === undefined ? id : definition.file;
  const active = ALL_THEMES.find((entry) => entry.id === activeThemeId);
  const override = active?.sources[file];
  if (override !== undefined) {
    return override;
  }
  return defaultSvgSource(file);
}

/** Merged raw source map for an adapter: defaults plus this style's overrides. */
export function themeSvgSources(theme: ThemeDefinition): SvgSourceMap {
  const merged: Record<string, string> = { ...RAW_SVG_SOURCES };
  for (const [file, source] of Object.entries(theme.sources)) {
    merged[`${SVG_DIR}${file}`] = source;
  }
  return merged;
}

export function floorArtworkForTheme(theme: ThemeDefinition): {
  readonly source: string;
  readonly tileSize: number;
} {
  if (theme.floor !== null) {
    return theme.floor;
  }
  const source = defaultSvgSource(FLOOR_FILE);
  if (source === undefined) {
    throw new Error('The default floor.svg is missing.');
  }
  const geometry = validateFloorGeometry(source);
  if (geometry.tileSize === null) {
    throw new Error(`The default floor.svg is invalid:\n- ${geometry.issues.join('\n- ')}`);
  }
  return { source, tileSize: geometry.tileSize };
}
