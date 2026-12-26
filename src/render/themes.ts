/// <reference types="vite/client" />

import { ASSET_MANIFEST, type AssetDef } from './asset-manifest';
import {
  defaultSvgSource,
  defaultSvgSources,
  RAW_SVG_SOURCES,
  SVG_DIR,
  type SvgSourceMap,
} from './svg-sources';
import {
  DEFAULT_FLOOR_TILE_SIZE,
  DEFAULT_THEME_ID,
  FLOOR_FILE,
  validateThemeSet,
  type ThemeDefinition,
  type ThemeFolderEntry,
} from './theme-validation';

const THEME_JSON_SOURCES = import.meta.glob<string>('/content/themes/*/theme.json', {
  query: '?raw',
  import: 'default',
  eager: true,
});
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
  colors: {},
};

function themeEntries(): ThemeFolderEntry[] {
  const folders = new Map<string, { json: string | null; svgs: Record<string, string> }>();
  const ensure = (folder: string): { json: string | null; svgs: Record<string, string> } => {
    const existing = folders.get(folder);
    if (existing !== undefined) {
      return existing;
    }
    const created = { json: null, svgs: {} };
    folders.set(folder, created);
    return created;
  };

  for (const [path, raw] of Object.entries(THEME_JSON_SOURCES)) {
    const match = /^\/content\/themes\/([^/]+)\/theme\.json$/.exec(path);
    if (match?.[1] !== undefined) {
      ensure(match[1]).json = raw;
    }
  }
  for (const [path, raw] of Object.entries(THEME_SVG_SOURCES)) {
    const match = /^\/content\/themes\/([^/]+)\/svg\/([^/]+)$/.exec(path);
    if (match?.[1] !== undefined && match[2] !== undefined) {
      ensure(match[1]).svgs[match[2]] = raw;
    }
  }

  return [...folders.entries()]
    .map(([folder, entry]) => ({ folder, json: entry.json, svgs: entry.svgs }))
    .sort((left, right) => left.folder.localeCompare(right.folder));
}

const validation = validateThemeSet(themeEntries(), { defaultSvgs: defaultSvgSources() });
if (validation.errors.length > 0) {
  throw new Error(`Invalid theme configuration:\n- ${validation.errors.join('\n- ')}`);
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
  return { source, tileSize: DEFAULT_FLOOR_TILE_SIZE };
}
