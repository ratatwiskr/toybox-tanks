import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const TANK_WITH_LAYERS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">' +
  '<defs><linearGradient id="paint"><stop stop-color="#fff"/></linearGradient></defs>' +
  '<g id="hull"><rect x="10" y="10" width="100" height="100" fill="url(#paint)"/></g>' +
  '<g id="turret"><circle cx="64" cy="64" r="20"/></g>' +
  '<g id="windup-key"><path d="M100 64h20"/></g>' +
  '</svg>';

const TANK_WITHOUT_OPTIONAL_LAYERS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">' +
  '<g id="hull"><rect x="10" y="10" width="100" height="100"/></g>' +
  '</svg>';

interface SvgLoaderModule {
  splitTank(source: string): {
    hull: string;
    turret: string | null;
    key: string | null;
    clamps: string | null;
  };
  isSplitSvgLayers(layers: unknown): boolean;
  createSvgAssetAdapter(): {
    prepare(id: string): Promise<unknown>;
  };
}

async function splitInBrowser(
  page: Page,
  source: string,
): Promise<{ hull: string; turret: string | null; key: string | null; clamps: string | null }> {
  return page.evaluate(async (svg) => {
    const moduleUrl = '/src/render/svg-loader.ts';
    const loader = (await import(/* @vite-ignore */ moduleUrl)) as SvgLoaderModule;
    return loader.splitTank(svg);
  }, source);
}

test.describe('svg loader DOM path', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('splits direct tank layers and keeps shared defs in each one', async ({ page }) => {
    const layers = await splitInBrowser(page, TANK_WITH_LAYERS);

    expect(layers.hull).toContain('id="hull"');
    expect(layers.hull).not.toContain('id="turret"');
    expect(layers.hull).not.toContain('id="windup-key"');
    expect(layers.turret).toContain('id="turret"');
    expect(layers.turret).not.toContain('id="hull"');
    expect(layers.turret).not.toContain('id="windup-key"');
    expect(layers.key).toContain('id="windup-key"');
    expect(layers.key).not.toContain('id="hull"');
    expect(layers.key).not.toContain('id="turret"');

    expect(layers.hull).toContain('<defs');
    expect(layers.turret).toContain('<defs');
    expect(layers.key).toContain('<defs');
  });

  test('returns null layers when the optional groups are absent', async ({ page }) => {
    const layers = await splitInBrowser(page, TANK_WITHOUT_OPTIONAL_LAYERS);

    expect(layers.hull).toContain('id="hull"');
    expect(layers.turret).toBeNull();
    expect(layers.key).toBeNull();
    expect(layers.clamps).toBeNull();
  });

  test('loads the checked-in wall SVG through the real raw glob', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const moduleUrl = '/src/render/svg-loader.ts';
      const loader = (await import(/* @vite-ignore */ moduleUrl)) as SvgLoaderModule;
      const layers = await loader.createSvgAssetAdapter().prepare('wall');
      const split = loader.isSplitSvgLayers(layers);
      const full =
        typeof layers === 'object' && layers !== null && 'full' in layers ? layers.full : null;
      return {
        split,
        isImage: full instanceof HTMLImageElement,
        naturalWidth: full instanceof HTMLImageElement ? full.naturalWidth : 0,
      };
    });

    expect(result.split).toBe(false);
    expect(result.isImage).toBe(true);
    expect(result.naturalWidth).toBe(128);
  });

  test('loads the checked-in cork SVGs through the real raw glob', async ({ page }) => {
    const results = await page.evaluate(async () => {
      const moduleUrl = '/src/render/svg-loader.ts';
      const loader = (await import(/* @vite-ignore */ moduleUrl)) as SvgLoaderModule;
      const assets = loader.createSvgAssetAdapter();
      const ids = ['cork-3', 'cork-2', 'cork-1'];
      return Promise.all(
        ids.map(async (id) => {
          const layers = await assets.prepare(id);
          const full =
            typeof layers === 'object' && layers !== null && 'full' in layers ? layers.full : null;
          return {
            id,
            split: loader.isSplitSvgLayers(layers),
            isImage: full instanceof HTMLImageElement,
            naturalWidth: full instanceof HTMLImageElement ? full.naturalWidth : 0,
          };
        }),
      );
    });

    expect(results).toEqual([
      { id: 'cork-3', split: false, isImage: true, naturalWidth: 128 },
      { id: 'cork-2', split: false, isImage: true, naturalWidth: 128 },
      { id: 'cork-1', split: false, isImage: true, naturalWidth: 128 },
    ]);
  });

  test('loads all checked-in tank SVGs through the real raw glob', async ({ page }) => {
    const results = await page.evaluate(async () => {
      const moduleUrl = '/src/render/svg-loader.ts';
      const loader = (await import(/* @vite-ignore */ moduleUrl)) as SvgLoaderModule;
      const assets = loader.createSvgAssetAdapter();
      const ids = [
        'tank-p1',
        'tank-p2',
        'tank-sentry',
        'tank-roamer',
        'tank-bruiser',
        'tank-lobber',
        'tank-prankster',
        'tank-mortar-p1',
        'tank-mortar-p2',
      ];
      const isDecoded = (value: unknown): boolean =>
        value instanceof HTMLImageElement && value.naturalWidth === 128;
      return Promise.all(
        ids.map(async (id) => {
          const layers = await assets.prepare(id);
          const split = loader.isSplitSvgLayers(layers);
          const splitLayers =
            split && typeof layers === 'object' && layers !== null ? layers : null;
          const hull = splitLayers !== null && 'hull' in splitLayers ? splitLayers.hull : null;
          const turret =
            splitLayers !== null && 'turret' in splitLayers ? splitLayers.turret : null;
          const key = splitLayers !== null && 'key' in splitLayers ? splitLayers.key : null;
          return {
            id,
            split,
            hull: isDecoded(hull),
            turret: isDecoded(turret),
            keyPresent: key !== null,
            keyDecoded: isDecoded(key),
          };
        }),
      );
    });

    expect(results.map((result) => [result.id, result.split, result.hull, result.turret])).toEqual([
      ['tank-p1', true, true, true],
      ['tank-p2', true, true, true],
      ['tank-sentry', true, true, true],
      ['tank-roamer', true, true, true],
      ['tank-bruiser', true, true, true],
      ['tank-lobber', true, true, true],
      ['tank-prankster', true, true, true],
      ['tank-mortar-p1', true, true, true],
      ['tank-mortar-p2', true, true, true],
    ]);
    expect(results.filter((result) => result.keyPresent).map((result) => result.id)).toEqual([
      'tank-p1',
      'tank-p2',
      'tank-sentry',
      'tank-roamer',
      'tank-bruiser',
      'tank-lobber',
      'tank-prankster',
      'tank-mortar-p1',
      'tank-mortar-p2',
    ]);
    expect(results.every((result) => !result.keyPresent || result.keyDecoded)).toBe(true);
  });

  test('loads all checked-in sprite SVGs through the real raw glob', async ({ page }) => {
    const results = await page.evaluate(async () => {
      const moduleUrl = '/src/render/svg-loader.ts';
      const loader = (await import(/* @vite-ignore */ moduleUrl)) as SvgLoaderModule;
      const assets = loader.createSvgAssetAdapter();
      const ids = [
        'mine-armed',
        'mine-unarmed',
        'pom',
        'pom-marker',
        'shell-player',
        'shell-enemy',
        'shell-p2',
        'shell-player-bounced',
        'shell-enemy-bounced',
        'shell-p2-bounced',
        'fx-spark',
        'fx-poof',
        'fx-explosion',
        'fx-explosion-flash',
        'fx-explosion-debris',
        'fx-explosion-smoke',
        'fx-shell-cancel',
        'fx-muzzle-flash',
        'fx-ricochet',
        'fx-pickup-glow',
        'prop-bumper',
        'prop-horde-gate',
        'decal-scorch',
        'decal-cork-crumbs',
      ];
      return Promise.all(
        ids.map(async (id) => {
          const layers = await assets.prepare(id);
          const full =
            typeof layers === 'object' && layers !== null && 'full' in layers ? layers.full : null;
          return {
            id,
            split: loader.isSplitSvgLayers(layers),
            isImage: full instanceof HTMLImageElement,
            naturalWidth: full instanceof HTMLImageElement ? full.naturalWidth : 0,
          };
        }),
      );
    });

    const expectedWidths: Readonly<Record<string, number>> = {
      'mine-armed': 64,
      'mine-unarmed': 64,
      pom: 64,
      'pom-marker': 100,
      'shell-player': 64,
      'shell-enemy': 64,
      'shell-p2': 64,
      'shell-player-bounced': 64,
      'shell-enemy-bounced': 64,
      'shell-p2-bounced': 64,
      'fx-spark': 160,
      'fx-poof': 160,
      'fx-explosion': 160,
      'fx-explosion-flash': 160,
      'fx-explosion-debris': 160,
      'fx-explosion-smoke': 160,
      'fx-shell-cancel': 128,
      'fx-muzzle-flash': 128,
      'fx-ricochet': 128,
      'fx-pickup-glow': 128,
      'prop-bumper': 64,
      'prop-horde-gate': 64,
      'decal-scorch': 128,
      'decal-cork-crumbs': 128,
    };
    expect(results).toEqual(
      Object.entries(expectedWidths).map(([id, naturalWidth]) => ({
        id,
        split: false,
        isImage: true,
        naturalWidth,
      })),
    );
  });
});
