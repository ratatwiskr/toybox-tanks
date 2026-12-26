import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { ASSET_MANIFEST } from '../../src/render/asset-manifest';
import {
  DEFAULT_THEME_ID,
  validateThemeSet,
  type ThemeFolderEntry,
} from '../../src/render/theme-validation';

const WALL_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128"/></svg>';
const TANK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128"/><g id="turret"><circle cx="64" cy="64" r="20"/></g></svg>';
const FLOOR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64"/></svg>';

const DEFAULTS: Readonly<Record<string, string>> = {
  'wall.svg': WALL_SVG,
  'tank-p1.svg': TANK_SVG,
  'floor.svg': FLOOR_SVG,
};

function themeJson(value: unknown): string {
  return JSON.stringify(value);
}

function folder(
  name: string,
  json: string | null,
  svgs: Record<string, string> = {},
): ThemeFolderEntry {
  return { folder: name, json, svgs };
}

function validate(entries: readonly ThemeFolderEntry[]) {
  return validateThemeSet(entries, { defaultSvgs: DEFAULTS });
}

describe('theme validation', () => {
  it('accepts overrides and leaves omitted artwork to the default theme', () => {
    const result = validate([
      folder('my-theme', themeJson({ version: 1, id: 'my-theme', label: 'My Theme' }), {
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
      colors: {},
    });
  });

  it('accepts optional floor artwork with any square viewBox and tileSize', () => {
    const result = validate([
      folder(
        'floor-theme',
        themeJson({
          version: 1,
          id: 'floor-theme',
          label: 'Floor Theme',
          floor: { file: 'svg/floor.svg', tileSize: 96 },
          colors: { player1: '#378ebb', player2: '#ed9c40' },
        }),
        { 'floor.svg': FLOOR_SVG },
      ),
    ]);

    expect(result.errors).toEqual([]);
    expect(result.themes[0]?.floor).toEqual({ tileSize: 96, source: FLOOR_SVG });
    expect(result.themes[0]?.colors).toEqual({ player1: '#378ebb', player2: '#ed9c40' });
  });

  it('allows tank art without hull, key, or clamps layers', () => {
    const result = validate([
      folder('lean', themeJson({ version: 1, id: 'lean', label: 'Lean' }), {
        'tank-p1.svg': TANK_SVG,
      }),
    ]);
    expect(result.errors).toEqual([]);
  });

  it('reports malformed theme.json and metadata errors', () => {
    expect(validate([folder('broken', '{')]).errors.join('\n')).toContain('invalid JSON');
    expect(validate([folder('empty', null)]).errors.join('\n')).toContain('missing theme.json');
    expect(validate([folder('not-object', '[]')]).errors.join('\n')).toContain('JSON object');
    expect(
      validate([
        folder('Bad_Folder', themeJson({ version: 1, id: 'Bad_Folder', label: 'Bad' })),
      ]).errors.join('\n'),
    ).toContain('folder name');
    expect(
      validate([folder('v2', themeJson({ version: 2, id: 'v2', label: 'V2' }))]).errors.join('\n'),
    ).toContain('"version" must be 1');
    expect(
      validate([
        folder(DEFAULT_THEME_ID, themeJson({ version: 1, id: 'default', label: 'X' })),
      ]).errors.join('\n'),
    ).toContain('not "default"');
    expect(
      validate([
        folder('mismatch', themeJson({ version: 1, id: 'other', label: 'X' })),
      ]).errors.join('\n'),
    ).toContain('must equal the folder name');
    expect(
      validate([folder('blank', themeJson({ version: 1, id: 'blank', label: ' ' }))]).errors.join(
        '\n',
      ),
    ).toContain('"label" must be a non-empty string');
    expect(
      validate([
        folder('extra', themeJson({ version: 1, id: 'extra', label: 'X', surprise: true })),
      ]).errors.join('\n'),
    ).toContain('unknown field "surprise"');
  });

  it('reports SVG filename, safety, viewBox, and tank-layer errors', () => {
    const unknownFile = validate([
      folder('files', themeJson({ version: 1, id: 'files', label: 'Files' }), {
        'mystery.svg': WALL_SVG,
      }),
    ]);
    expect(unknownFile.errors.join('\n')).toContain('filename matches no default asset');

    const unsafe = validate([
      folder('unsafe', themeJson({ version: 1, id: 'unsafe', label: 'Unsafe' }), {
        'wall.svg': '<svg viewBox="0 0 128 128"><script/></svg>',
      }),
    ]);
    expect(unsafe.errors.join('\n')).toContain('script elements are not allowed');

    const mismatch = validate([
      folder('box', themeJson({ version: 1, id: 'box', label: 'Box' }), {
        'wall.svg': '<svg viewBox="0 0 64 64"><rect width="64" height="64"/></svg>',
      }),
    ]);
    expect(mismatch.errors.join('\n')).toContain('viewBox differs from the default');

    const noTurret = validate([
      folder('notank', themeJson({ version: 1, id: 'notank', label: 'No tank' }), {
        'tank-p1.svg': WALL_SVG,
      }),
    ]);
    expect(noTurret.errors.join('\n')).toContain('direct child <g id="turret">');

    const nestedTurret = validate([
      folder('nested', themeJson({ version: 1, id: 'nested', label: 'Nested' }), {
        'tank-p1.svg': '<svg viewBox="0 0 128 128"><g id="outer"><g id="turret"/></g></svg>',
      }),
    ]);
    expect(nestedTurret.errors.join('\n')).toContain('direct child <g id="turret">');
  });

  it('reports floor and colour contract errors', () => {
    const floorSpecs: readonly unknown[] = [
      null,
      {},
      { file: 'svg/other.svg', tileSize: 64 },
      { file: 'svg/floor.svg', tileSize: 0 },
      { file: 'svg/floor.svg', tileSize: 64, extra: true },
    ];
    for (const floor of floorSpecs) {
      const result = validate([
        folder('floors', themeJson({ version: 1, id: 'floors', label: 'Floors', floor }), {
          'floor.svg': FLOOR_SVG,
        }),
      ]);
      expect(result.errors.length, JSON.stringify(floor)).toBeGreaterThan(0);
    }

    const declaredWithoutFile = validate([
      folder(
        'missing-floor',
        themeJson({
          version: 1,
          id: 'missing-floor',
          label: 'Missing floor',
          floor: { file: 'svg/floor.svg', tileSize: 64 },
        }),
      ),
    ]);
    expect(declaredWithoutFile.errors.join('\n')).toContain('svg/floor.svg is missing');

    const fileWithoutDeclaration = validate([
      folder('stray-floor', themeJson({ version: 1, id: 'stray-floor', label: 'Stray' }), {
        'floor.svg': FLOOR_SVG,
      }),
    ]);
    expect(fileWithoutDeclaration.errors.join('\n')).toContain('no "floor" entry');

    const badFloorSvg = validate([
      folder(
        'bad-floor',
        themeJson({
          version: 1,
          id: 'bad-floor',
          label: 'Bad floor',
          floor: { file: 'svg/floor.svg', tileSize: 64 },
        }),
        {
          'floor.svg': '<svg viewBox="0 0 64 32"><rect width="64" height="32"/></svg>',
        },
      ),
    ]);
    expect(badFloorSvg.errors.join('\n')).toContain('floor SVG viewBox must be square');

    const colors = validate([
      folder(
        'colors',
        themeJson({
          version: 1,
          id: 'colors',
          label: 'Colors',
          colors: { player1: 'blue', other: '#ffffff', player2: '#abc' },
        }),
      ),
    ]);
    const colorErrors = colors.errors.join('\n');
    expect(colorErrors).toContain('unknown colour key "other"');
    expect(colorErrors).toContain('colour "player1" must be written as #rrggbb');
    expect(colorErrors).toContain('colour "player2" must be written as #rrggbb');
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
        json: read('../../content/themes/example/theme.json'),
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
});
