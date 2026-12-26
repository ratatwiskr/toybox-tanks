import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

import {
  DEFAULT_THEME_ID,
  validateThemeSet,
  type ThemeFolderEntry,
} from './src/render/theme-validation';

const THEMES_DIR = fileURLToPath(new URL('./content/themes', import.meta.url));
const DEFAULT_SVG_DIR = fileURLToPath(new URL('./src/assets/svg', import.meta.url));

function readDefaultSvgs(): Record<string, string> {
  const svgs: Record<string, string> = {};
  for (const entry of readdirSync(DEFAULT_SVG_DIR, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.svg')) {
      svgs[entry.name] = readFileSync(join(DEFAULT_SVG_DIR, entry.name), 'utf8');
    }
  }
  return svgs;
}

function readThemeEntries(): ThemeFolderEntry[] {
  if (!existsSync(THEMES_DIR)) {
    return [];
  }
  return readdirSync(THEMES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const folder = entry.name;
      const root = join(THEMES_DIR, folder);
      const jsonPath = join(root, 'theme.json');
      const svgDir = join(root, 'svg');
      const svgs: Record<string, string> = {};
      if (existsSync(svgDir) && statSync(svgDir).isDirectory()) {
        for (const file of readdirSync(svgDir, { withFileTypes: true })) {
          if (file.isFile() && file.name.endsWith('.svg')) {
            svgs[file.name] = readFileSync(join(svgDir, file.name), 'utf8');
          }
        }
      }
      return {
        folder,
        json: existsSync(jsonPath) ? readFileSync(jsonPath, 'utf8') : null,
        svgs,
      };
    })
    .sort((left, right) => left.folder.localeCompare(right.folder));
}

function resolveStartingTheme(availableIds: readonly string[]): string {
  const requested = (process.env.VITE_STARTING_THEME ?? '').trim() || DEFAULT_THEME_ID;
  if (!availableIds.includes(requested)) {
    throw new Error(
      `Unknown VITE_STARTING_THEME "${requested}". Available styles: ${availableIds.join(', ')}.`,
    );
  }
  return requested;
}

export default defineConfig(({ mode }) => {
  const context = mode === 'context';
  const single = mode === 'single' || context;

  const validation = validateThemeSet(readThemeEntries(), { defaultSvgs: readDefaultSvgs() });
  if (validation.errors.length > 0) {
    throw new Error(`Invalid theme configuration:\n- ${validation.errors.join('\n- ')}`);
  }
  const availableThemeIds = [DEFAULT_THEME_ID, ...validation.themes.map((theme) => theme.id)];
  const startingTheme = resolveStartingTheme(availableThemeIds);

  return {
    base: './',
    resolve: {
      alias: context
        ? [
            {
              find: /^\.\/audio\/browser$/,
              replacement: fileURLToPath(new URL('./src/audio/silent.ts', import.meta.url)),
            },
          ]
        : [],
    },
    define: {
      __TEST_BUILD__: JSON.stringify(mode === 'test'),
      __REVIEW_BUILD__: JSON.stringify(context),
      __BUILD_COMMIT__: JSON.stringify(process.env.GITHUB_SHA ?? 'local'),
      __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
      __BUILD_MODE__: JSON.stringify(mode),
      __STARTING_THEME__: JSON.stringify(startingTheme),
    },
    build: {
      outDir: context
        ? 'dist-context'
        : single
          ? 'dist-single'
          : mode === 'test'
            ? 'dist-test'
            : 'dist',
      emptyOutDir: true,
      target: 'es2022',
      sourcemap: false,
      ...(context ? { minify: false, cssMinify: false } : {}),
      assetsInlineLimit: single ? 100_000_000 : 4096,
    },
    plugins: single ? [viteSingleFile()] : [],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
    },
    preview: {
      host: '127.0.0.1',
      port: 4173,
      strictPort: true,
    },
  };
});
