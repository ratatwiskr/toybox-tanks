import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { ASSET_MANIFEST } from '../../src/render/asset-manifest';
import {
  DEFAULT_THEME_ID,
  themeLabelForId,
  validateThemeSet,
  type ThemeFolderEntry,
} from '../../src/render/theme-validation';

const WALL_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128"/></svg>';
const TANK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128"/><g id="turret"><circle cx="64" cy="64" r="20"/></g></svg>';
const FLOOR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64"/></svg>';

const DEFAULTS: Readonly<Record<string, string>> = {
  'wall.svg': WALL_SVG,
  'tank-p1.svg': TANK_SVG,
  'floor.svg': FLOOR_SVG,
};

function folder(name: string, svgs: Record<string, string> = {}): ThemeFolderEntry {
  return { folder: name, svgs };
}

function validate(entries: readonly ThemeFolderEntry[]) {
  return validateThemeSet(entries, { defaultSvgs: DEFAULTS });
}

describe('theme validation', () => {
  it('derives a display label from the folder id', () => {
    expect(themeLabelForId('example')).toBe('Example');
    expect(themeLabelForId('my-theme')).toBe('My Theme');
    expect(themeLabelForId('p1-tank')).toBe('P1 Tank');
  });

  it('accepts overrides, derives id and label, and leaves omitted art to default', () => {
    const result = validate([
      folder('my-theme', {
        'wall.svg': WALL_SVG,
        'tank-p1.svg': TANK_SVG,
      }),
    ]);

    expect(result.errors).toEqual([]);
    expect(result.themes).toHaveLength(1);
    expect(result.themes[0]).toMatchObject({
      id: 'my-theme',
      label: 'My Theme',
      sources: { 'wall.svg': WALL_SVG, 'tank-p1.svg': TANK_SVG },
      floor: null,
    });
  });

  it('accepts optional floor art with a square viewBox and tile size from its width and height', () => {
    const floor =
      '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 32 32"><rect width="32" height="32"/></svg>';
    const result = validate([folder('floor-theme', { 'floor.svg': floor })]);

    expect(result.errors).toEqual([]);
    expect(result.themes[0]?.floor).toEqual({ tileSize: 96, source: floor });
  });

  it('allows tank art without hull, key, or clamps layers', () => {
    const result = validate([folder('lean', { 'tank-p1.svg': TANK_SVG })]);
    expect(result.errors).toEqual([]);
  });

  it('reports folder-name and empty-folder errors', () => {
    const badName = validate([folder('Bad_Folder', { 'wall.svg': WALL_SVG })]).errors.join('\n');
    expect(badName).toContain('folder name');

    const defaultName = validate([folder(DEFAULT_THEME_ID, { 'wall.svg': WALL_SVG })]).errors.join(
      '\n',
    );
    expect(defaultName).toContain('must not be "default"');

    const empty = validate([folder('empty')]).errors.join('\n');
    expect(empty).toContain('no SVG files found');

    const duplicate = validate([
      folder('same', { 'wall.svg': WALL_SVG }),
      folder('same', { 'tank-p1.svg': TANK_SVG }),
    ]).errors.join('\n');
    expect(duplicate).toContain('duplicate theme id "same"');
  });

  it('reports SVG filename, safety, viewBox, and tank-layer errors', () => {
    const unknownFile = validate([folder('files', { 'mystery.svg': WALL_SVG })]);
    expect(unknownFile.errors.join('\n')).toContain('filename matches no default asset');
    expect(unknownFile.errors.join('\n')).toContain('src/assets/svg/');

    const unsafe = validate([
      folder('unsafe', { 'wall.svg': '<svg viewBox="0 0 128 128"><script/></svg>' }),
    ]);
    expect(unsafe.errors.join('\n')).toContain('script elements are not allowed');

    const mismatch = validate([
      folder('box', {
        'wall.svg': '<svg viewBox="0 0 64 64"><rect width="64" height="64"/></svg>',
      }),
    ]);
    expect(mismatch.errors.join('\n')).toContain('viewBox differs from the default');

    const missingDefault = validateThemeSet([folder('orphan', { 'wall.svg': WALL_SVG })], {
      defaultSvgs: {},
    });
    expect(missingDefault.errors.join('\n')).toContain('default SVG source is missing');

    const noTurret = validate([folder('notank', { 'tank-p1.svg': WALL_SVG })]);
    expect(noTurret.errors.join('\n')).toContain('direct child <g id="turret">');

    const nestedTurret = validate([
      folder('nested', {
        'tank-p1.svg': '<svg viewBox="0 0 128 128"><g id="outer"><g id="turret"/></g></svg>',
      }),
    ]);
    expect(nestedTurret.errors.join('\n')).toContain('direct child <g id="turret">');

    const styledTank = validate([
      folder('styled-tank', {
        'tank-p1.svg':
          '<svg viewBox="0 0 128 128"><style>.paint{fill:#fff}</style><g id="turret"/></svg>',
      }),
    ]);
    expect(styledTank.errors.join('\n')).toContain('style elements are not allowed in tank SVGs');
    expect(styledTank.errors.join('\n')).toContain('presentation attributes or style attributes');
    expect(styledTank.themes).toEqual([]);

    const styledWall = validate([
      folder('styled-wall', {
        'wall.svg':
          '<svg viewBox="0 0 128 128"><style>.paint{fill:#fff}</style><rect class="paint" width="128" height="128"/></svg>',
      }),
    ]);
    expect(styledWall.errors).toEqual([]);
  });

  it('reports floor viewBox and root-size contract errors', () => {
    const noViewBox = validate([
      folder('no-viewbox', {
        'floor.svg': '<svg width="64" height="64"><rect width="64" height="64"/></svg>',
      }),
    ]);
    expect(noViewBox.errors.join('\n')).toContain('floor SVG needs a viewBox');

    const nonSquare = validate([
      folder('non-square', {
        'floor.svg':
          '<svg width="64" height="64" viewBox="0 0 64 32"><rect width="64" height="32"/></svg>',
      }),
    ]);
    expect(nonSquare.errors.join('\n')).toContain('floor SVG viewBox must be square');

    const noSize = validate([
      folder('no-size', {
        'floor.svg': '<svg viewBox="0 0 64 64"><rect width="64" height="64"/></svg>',
      }),
    ]);
    expect(noSize.errors.join('\n')).toContain('positive numeric width and height');

    const badSize = validate([
      folder('bad-size', {
        'floor.svg':
          '<svg width="64px" height="64px" viewBox="0 0 64 64"><rect width="64" height="64"/></svg>',
      }),
    ]);
    expect(badSize.errors.join('\n')).toContain('positive numeric width and height');

    const unequalSize = validate([
      folder('unequal-size', {
        'floor.svg':
          '<svg width="64" height="32" viewBox="0 0 64 64"><rect width="64" height="64"/></svg>',
      }),
    ]);
    expect(unequalSize.errors.join('\n')).toContain('floor SVG width and height must be equal');

    const zeroViewBox = validate([
      folder('zero-viewbox', {
        'floor.svg':
          '<svg width="64" height="64" viewBox="0 0 0 64"><rect width="64" height="64"/></svg>',
      }),
    ]);
    expect(zeroViewBox.errors.join('\n')).toContain(
      'floor SVG viewBox width and height must be positive',
    );
  });

  it('keeps the checked-in example theme valid against the default art', () => {
    const defaultDir = fileURLToPath(new URL('../../src/assets/svg/', import.meta.url));
    const defaults: Record<string, string> = {};
    for (const definition of Object.values(ASSET_MANIFEST)) {
      defaults[definition.file] = readFileSync(`${defaultDir}${definition.file}`, 'utf8');
    }
    const read = (path: string): string =>
      readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
    const entries: ThemeFolderEntry[] = [
      {
        folder: 'example',
        svgs: {
          'tank-p1.svg': read('../../content/themes/example/svg/tank-p1.svg'),
          'wall.svg': read('../../content/themes/example/svg/wall.svg'),
        },
      },
    ];
    const result = validateThemeSet(entries, { defaultSvgs: defaults });
    expect(result.errors).toEqual([]);
    expect(result.themes[0]).toMatchObject({
      id: 'example',
      label: 'Example',
      floor: null,
    });
    expect(Object.keys(result.themes[0]?.sources ?? {}).sort()).toEqual([
      'tank-p1.svg',
      'wall.svg',
    ]);
  });

  it('keeps the checked-in iron-curtain-steppe theme valid against the default art', () => {
    const defaultDir = fileURLToPath(new URL('../../src/assets/svg/', import.meta.url));
    const defaults: Record<string, string> = {};
    for (const definition of Object.values(ASSET_MANIFEST)) {
      defaults[definition.file] = readFileSync(`${defaultDir}${definition.file}`, 'utf8');
    }
    const themeDir = fileURLToPath(
      new URL('../../content/themes/iron-curtain-steppe/svg/', import.meta.url),
    );
    const svgs: Record<string, string> = {};
    for (const file of readdirSync(themeDir)) {
      if (file.endsWith('.svg')) {
        svgs[file] = readFileSync(`${themeDir}${file}`, 'utf8');
      }
    }
    const result = validateThemeSet([{ folder: 'iron-curtain-steppe', svgs }], {
      defaultSvgs: defaults,
    });
    expect(result.errors).toEqual([]);
    expect(result.themes).toHaveLength(1);
    const theme = result.themes[0];
    expect(theme).toMatchObject({
      id: 'iron-curtain-steppe',
      label: 'Iron Curtain Steppe',
      floor: null,
    });
    const files = Object.keys(theme?.sources ?? {}).sort();
    expect(files).toHaveLength(30);
    expect(files).toContain('tank-lobber.svg');
    expect(files).toContain('tank-mortar.svg');
    expect(files).toContain('tank-mortar-p2.svg');
    expect(files).not.toContain('wall.svg');
    expect(files).not.toContain('floor.svg');
    expect(files).not.toContain('tank-p1.svg');
    expect(svgs['fx-spark.svg']?.replace(/\s+/g, ' ')).toContain('viewBox="0 0 160 160"');
    expect(svgs['fx-poof.svg']?.replace(/\s+/g, ' ')).toContain('viewBox="0 0 160 160"');
  });

  it('keeps the checked-in night-workbench theme valid against the default art', () => {
    const defaultDir = fileURLToPath(new URL('../../src/assets/svg/', import.meta.url));
    const defaults: Record<string, string> = {};
    for (const definition of Object.values(ASSET_MANIFEST)) {
      defaults[definition.file] = readFileSync(`${defaultDir}${definition.file}`, 'utf8');
    }
    const themeDir = fileURLToPath(
      new URL('../../content/themes/night-workbench/svg/', import.meta.url),
    );
    const svgs: Record<string, string> = {};
    for (const file of readdirSync(themeDir)) {
      if (file.endsWith('.svg')) {
        svgs[file] = readFileSync(`${themeDir}${file}`, 'utf8');
      }
    }
    const result = validateThemeSet([{ folder: 'night-workbench', svgs }], {
      defaultSvgs: defaults,
    });
    expect(result.errors).toEqual([]);
    expect(result.themes).toHaveLength(1);
    const theme = result.themes[0];
    expect(theme).toMatchObject({
      id: 'night-workbench',
      label: 'Night Workbench',
      floor: { tileSize: 160 },
    });
    const files = Object.keys(theme?.sources ?? {});
    for (const definition of Object.values(ASSET_MANIFEST)) {
      expect(files, definition.file).toContain(definition.file);
    }
    expect(files).toContain('floor.svg');
    expect(files).toContain('shell-player-bounced.svg');
    expect(svgs['shell-player-bounced.svg']).not.toBe(svgs['shell-player.svg']);
    expect(svgs['shell-p2-bounced.svg']).not.toBe(svgs['shell-p2.svg']);
    expect(svgs['shell-enemy-bounced.svg']).not.toBe(svgs['shell-enemy.svg']);
    expect(svgs['tank-p1.svg'] ?? '').not.toContain('c2pa');
  });
});
