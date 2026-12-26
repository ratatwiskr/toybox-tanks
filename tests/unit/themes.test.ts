import { afterEach, describe, expect, it } from 'vitest';

import {
  floorArtworkForTheme,
  getActiveThemeId,
  getTheme,
  getThemes,
  rawSvgSource,
  setActiveThemeId,
  startingTheme,
  themeSvgSources,
} from '../../src/render/themes';
import { ASSET_MANIFEST } from '../../src/render/asset-manifest';

describe('themes registry', () => {
  afterEach(() => {
    setActiveThemeId('default');
  });

  it('registers default first and the example theme with its label', () => {
    const themes = getThemes();
    expect(themes[0]?.id).toBe('default');
    expect(themes.find((theme) => theme.id === 'example')?.label).toBe('Example');
    expect(startingTheme().id).toBe('default');
    expect(getActiveThemeId()).toBe('default');
  });

  it('overrides only the example tank and wall SVGs and falls back to defaults', () => {
    const defaultTank = rawSvgSource('tank-p1');
    const defaultWall = rawSvgSource('wall');
    const defaultCork = rawSvgSource('cork-3');
    setActiveThemeId('example');

    expect(rawSvgSource('tank-p1')).not.toBe(defaultTank);
    expect(rawSvgSource('tank-p1')).toContain('turret');
    expect(rawSvgSource('wall')).not.toBe(defaultWall);
    expect(rawSvgSource('cork-3')).toBe(defaultCork);
    expect(getActiveThemeId()).toBe('example');
  });

  it('builds a merged SVG source map and default floor artwork', () => {
    const example = getTheme('example');
    const merged = themeSvgSources(example);
    expect(merged['/src/assets/svg/wall.svg']).toBe(example.sources['wall.svg']);
    expect(
      Object.keys(ASSET_MANIFEST).every((id) => {
        const definition = ASSET_MANIFEST[id as keyof typeof ASSET_MANIFEST];
        return merged[`/src/assets/svg/${definition.file}`] !== undefined;
      }),
    ).toBe(true);
    const floor = floorArtworkForTheme(getTheme('default'));
    expect(floor.tileSize).toBe(512);
    expect(floor.source).toContain('viewBox="0 0 512 512"');
  });

  it('rejects unknown style ids', () => {
    expect(() => getTheme('missing')).toThrow('Unknown style');
    expect(() => {
      setActiveThemeId('missing');
    }).toThrow('Unknown style');
  });
});
