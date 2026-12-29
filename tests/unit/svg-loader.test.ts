import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { ASSET_MANIFEST } from '../../src/render/asset-manifest';
import {
  buildSvgFailureWarning,
  createSvgAssetAdapter,
  validateSvg,
} from '../../src/render/svg-loader';

const TANK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">' +
  '<defs><linearGradient id="paint"><stop stop-color="#fff"/></linearGradient></defs>' +
  '<g id="hull"><rect x="10" y="10" width="100" height="100" fill="url(#paint)"/></g>' +
  '<g id="turret"><circle cx="64" cy="64" r="20"/></g>' +
  '<g id="windup-key"><path d="M100 64h20"/></g>' +
  '</svg>';

const WALL_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">' +
  '<rect width="128" height="128" fill="#846247"/>' +
  '</svg>';

const WALL_ASSET = {
  id: 'wall',
  file: 'wall.svg',
  kind: 'tile',
  sizeTiles: 1,
} as const;

describe('svg loader', () => {
  it('keeps the manifest data-driven and sized from presentation rules', () => {
    expect(Object.keys(ASSET_MANIFEST)).toEqual(
      expect.arrayContaining([
        'tank-p1',
        'tank-mortar-p1',
        'tank-mortar-p2',
        'tank-bulwark-p1',
        'tank-bulwark-p2',
        'shell-p2',
        'shell-enemy',
        'shell-player-bounced',
        'shell-p2-bounced',
        'shell-enemy-bounced',
        'shell-mortar-p1',
        'shell-mortar-p2',
        'wall',
        'cork-3',
        'cork-2',
        'cork-1',
        'decal-scorch',
        'decal-cork-crumbs',
        'fx-muzzle-flash',
        'fx-ricochet',
        'fx-pickup-glow',
        'prop-bumper',
        'prop-horde-gate',
        'fx-explosion',
        'fx-explosion-flash',
        'fx-explosion-debris',
        'fx-explosion-smoke',
        'fx-shell-cancel',
      ]),
    );

    for (const [id, definition] of Object.entries(ASSET_MANIFEST)) {
      expect(definition.id, id).toBe(id);
      expect(definition.file, id).toMatch(/\.svg$/);
      expect(definition.sizeTiles, id).toBeGreaterThan(0);
    }
  });

  it('keeps cork SVGs valid at 128x128 viewBox', () => {
    for (const id of ['cork-3', 'cork-2', 'cork-1'] as const) {
      const svg = readFileSync(
        fileURLToPath(new URL(`../../src/assets/svg/${id}.svg`, import.meta.url)),
        'utf8',
      );

      expect(validateSvg(svg), id).toEqual([]);
      expect(svg.replace(/\s+/g, ' '), id).toContain('viewBox="0 0 128 128"');
    }
  });

  it('keeps the horde gate SVG valid at 64x64 viewBox', () => {
    const svg = readFileSync(
      fileURLToPath(new URL('../../src/assets/svg/prop-horde-gate.svg', import.meta.url)),
      'utf8',
    );

    expect(validateSvg(svg)).toEqual([]);
    expect(svg.replace(/\s+/g, ' ')).toContain('viewBox="0 0 64 64"');
    expect(ASSET_MANIFEST['prop-horde-gate']).toMatchObject({
      file: 'prop-horde-gate.svg',
      kind: 'sprite',
      sizeTiles: 1,
    });
  });

  it('keeps checked-in tank art in the documented split-layer contract', () => {
    const files = [
      ['tank-p1', 'tank-p1.svg'],
      ['tank-p2', 'tank-p2.svg'],
      ['tank-sentry', 'tank-sentry.svg'],
      ['tank-roamer', 'tank-roamer.svg'],
      ['tank-bruiser', 'tank-bruiser.svg'],
      ['tank-lobber', 'tank-lobber.svg'],
      ['tank-prankster', 'tank-prankster.svg'],
      ['tank-mortar-p1', 'tank-mortar.svg'],
      ['tank-mortar-p2', 'tank-mortar-p2.svg'],
      ['tank-bulwark-p1', 'tank-bulwark-p1.svg'],
      ['tank-bulwark-p2', 'tank-bulwark-p2.svg'],
    ] as const;

    for (const [id, file] of files) {
      const svg = readFileSync(
        fileURLToPath(new URL(`../../src/assets/svg/${file}`, import.meta.url)),
        'utf8',
      );
      expect(validateSvg(svg), id).toEqual([]);
      expect(svg.replace(/\s+/g, ' '), id).toContain('viewBox="0 0 128 128"');
      expect(svg, id).toContain('<g id="turret">');
      expect(svg, id).toContain('<g id="hull">');
      expect(svg.includes('<g id="windup-key">'), id).toBe(true);
    }
  });

  it('keeps the two Mortar tank variants in the P1 blue / P2 amber palettes', () => {
    const read = (file: string): string =>
      readFileSync(fileURLToPath(new URL(`../../src/assets/svg/${file}`, import.meta.url)), 'utf8');
    const p1 = read('tank-mortar.svg');
    const p2 = read('tank-mortar-p2.svg');

    expect(p1).toContain('#378ebb');
    expect(p1).toContain('#184760');
    expect(p2).toContain('#ed9c40');
    expect(p2).toContain('#7d4616');
    expect(p2).not.toContain('#378ebb');
    expect(p2).not.toContain('#184760');
    for (const svg of [p1, p2]) {
      expect(svg).toContain('id="clamps"');
    }
  });

  it('keeps direct tank shells as the bullet silhouette and mortar rounds/poms as the lob silhouette', () => {
    const read = (file: string): string =>
      readFileSync(fileURLToPath(new URL(`../../src/assets/svg/${file}`, import.meta.url)), 'utf8');
    const paletteFree = (svg: string): string =>
      svg
        .replace(/#[0-9a-fA-F]{3,8}\b/g, '#COLOR')
        .replace(/\s+/g, ' ')
        .trim();
    const bullets = ['shell-player.svg', 'shell-p2.svg', 'shell-enemy.svg'].map(read);
    const rounds = ['shell-mortar.svg', 'shell-mortar-p2.svg', 'pom.svg'].map(read);

    // Bullet shells share the straight-flying silhouette but carry owner/enemy accent colors.
    for (const svg of bullets) {
      expect(validateSvg(svg)).toEqual([]);
    }
    expect(paletteFree(read('shell-player.svg'))).not.toBe(paletteFree(read('shell-enemy.svg')));
    for (const svg of rounds) {
      expect(validateSvg(svg)).toEqual([]);
      expect(paletteFree(svg)).toBe(paletteFree(read('shell-mortar.svg')));
    }
    expect(paletteFree(read('shell-player.svg'))).not.toBe(paletteFree(read('shell-mortar.svg')));
    expect(read('shell-player.svg')).toContain('#fff5b1');
    expect(read('shell-p2.svg')).toContain('#ffd89c');
    expect(read('shell-enemy.svg')).toContain('#f589ac');
    for (const [base, bounced] of [
      ['shell-player.svg', 'shell-player-bounced.svg'],
      ['shell-p2.svg', 'shell-p2-bounced.svg'],
      ['shell-enemy.svg', 'shell-enemy-bounced.svg'],
    ] as const) {
      const bouncedSvg = read(bounced);
      expect(validateSvg(bouncedSvg), bounced).toEqual([]);
      expect(paletteFree(bouncedSvg), bounced).not.toBe(paletteFree(read(base)));
    }
    expect(read('shell-mortar.svg')).toContain('#378ebb');
    expect(read('shell-mortar-p2.svg')).toContain('#ed9c40');
    expect(read('pom.svg')).toContain('#b86280');
  });

  it('uses the rocket mortar-shell silhouette for all mortar rounds', () => {
    const read = (file: string): string =>
      readFileSync(fileURLToPath(new URL(`../../src/assets/svg/${file}`, import.meta.url)), 'utf8');

    for (const file of ['shell-mortar.svg', 'shell-mortar-p2.svg', 'pom.svg']) {
      const svg = read(file);
      expect(svg, file).toContain('id="sparkGlow"');
      expect(svg, file).toContain('id="bodyShade"');
      expect(svg, file).toContain('M23 9');
      expect(svg, file).toContain('transform="translate(0 16)"');
      expect(svg, file).not.toContain('M18 24');
    }
  });

  it('keeps the two Bulwark tank variants in the P1 blue / P2 amber palettes', () => {
    const read = (file: string): string =>
      readFileSync(fileURLToPath(new URL(`../../src/assets/svg/${file}`, import.meta.url)), 'utf8');
    const p1 = read('tank-bulwark-p1.svg');
    const p2 = read('tank-bulwark-p2.svg');

    expect(p1).toContain('#378ebb');
    expect(p1).toContain('#184760');
    expect(p2).toContain('#ed9c40');
    expect(p2).toContain('#7d4616');
    expect(p1).not.toContain('#ed9c40');
    expect(p1).not.toContain('#7d4616');
    expect(p2).not.toContain('#378ebb');
    expect(p2).not.toContain('#184760');
    for (const svg of [p1, p2]) {
      expect(svg).toContain('id="hull"');
      expect(svg).toContain('id="turret"');
      expect(svg).toContain('id="windup-key"');
    }
  });

  it('keeps the Lobber tank in the Mortar silhouette with enemy colors', () => {
    const read = (file: string): string =>
      readFileSync(fileURLToPath(new URL(`../../src/assets/svg/${file}`, import.meta.url)), 'utf8');
    const paletteFree = (svg: string): string =>
      svg
        .replace(/#[0-9a-fA-F]{3,8}\b/g, '#COLOR')
        .replace(/\s+/g, ' ')
        .trim();
    const lobber = read('tank-lobber.svg');

    expect(validateSvg(lobber)).toEqual([]);
    expect(paletteFree(lobber)).toBe(paletteFree(read('tank-mortar.svg')));
    expect(lobber).toContain('#b86280');
    expect(lobber).toContain('#78384e');
    expect(lobber).toContain('id="clamps"');
  });

  it('uses a neutral landing marker so the renderer can color it by owner', () => {
    const marker = readFileSync(
      fileURLToPath(new URL('../../src/assets/svg/pom-marker.svg', import.meta.url)),
      'utf8',
    );

    expect(validateSvg(marker)).toEqual([]);
    expect(marker).toContain('#f8fafc');
    expect(marker).not.toContain('#d61f3f');
  });

  it('keeps checked-in A4 and decal/FX art in the documented viewBox contract', () => {
    const viewBoxes = {
      'mine-armed': '0 0 64 64',
      'mine-unarmed': '0 0 64 64',
      pom: '0 0 64 64',
      'pom-marker': '0 0 100 100',
      'shell-player': '0 0 64 64',
      'shell-enemy': '0 0 64 64',
      'shell-p2': '0 0 64 64',
      'shell-player-bounced': '0 0 64 64',
      'shell-enemy-bounced': '0 0 64 64',
      'shell-p2-bounced': '0 0 64 64',
      'shell-mortar': '0 0 64 64',
      'shell-mortar-p2': '0 0 64 64',
      'fx-spark': '0 0 160 160',
      'fx-poof': '0 0 160 160',
      'fx-explosion': '0 0 160 160',
      'fx-explosion-flash': '0 0 160 160',
      'fx-explosion-debris': '0 0 160 160',
      'fx-explosion-smoke': '0 0 160 160',
      'fx-shell-cancel': '0 0 128 128',
      'fx-muzzle-flash': '0 0 128 128',
      'fx-ricochet': '0 0 128 128',
      'fx-pickup-glow': '0 0 128 128',
      'decal-scorch': '0 0 128 128',
      'decal-cork-crumbs': '0 0 128 128',
    } as const;

    for (const [id, viewBox] of Object.entries(viewBoxes)) {
      const svg = readFileSync(
        fileURLToPath(new URL(`../../src/assets/svg/${id}.svg`, import.meta.url)),
        'utf8',
      );
      expect(validateSvg(svg), id).toEqual([]);
      expect(svg.replace(/\s+/g, ' '), id).toContain(`viewBox="${viewBox}"`);
    }
  });

  it('accepts a valid sample SVG', () => {
    expect(validateSvg(TANK_SVG)).toEqual([]);
    expect(validateSvg(WALL_SVG)).toEqual([]);
  });

  it('rejects each forbidden construct', () => {
    expect(validateSvg('<svg><script>alert(1)</script></svg>')).toContain(
      'script elements are not allowed',
    );
    expect(validateSvg('<svg><foreignObject/></svg>')).toContain(
      'foreignObject elements are not allowed',
    );
    expect(validateSvg('<svg><image href="https://example.test/a.png"/></svg>')).toContain(
      'external href is not allowed: https://example.test/a.png',
    );
    expect(
      validateSvg(
        '<svg xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="data:image/png;base64,AA"/></svg>',
      ),
    ).toContain('external href is not allowed: data:image/png;base64,AA');
    expect(validateSvg('<svg onload="boom()"/>')).toContain(
      'event handler attributes are not allowed',
    );
    expect(validateSvg(WALL_SVG.replace('<rect', '<rect onClick="boom()"'))).toContain(
      'event handler attributes are not allowed',
    );
  });

  it('allows local fragment references', () => {
    expect(validateSvg('<svg><use href="#shape"/><use xlink:href="#other"/></svg>')).toEqual([]);
    expect(validateSvg('<svg><rect fill="url(#local-grad)"/></svg>')).toEqual([]);
    expect(validateSvg('<svg><use href=#ok /></svg>')).toEqual([]);
  });

  it('rejects external references in CSS url() and @import', () => {
    expect(validateSvg('<svg><rect style="fill:url(https://evil.com/a)"/></svg>')).toEqual([
      'external url reference is not allowed: https://evil.com/a',
    ]);
    expect(
      validateSvg('<svg><style>rect{fill:url(https://evil.com/a.svg#x)}</style></svg>'),
    ).toEqual(['external url reference is not allowed: https://evil.com/a.svg#x']);
    expect(validateSvg('<svg><style>@import url(https://evil.com/a.css);</style></svg>')).toContain(
      'css @import is not allowed',
    );
    expect(validateSvg('<svg><style>@import "https://evil.com/a.css";</style></svg>')).toContain(
      'css @import is not allowed',
    );
  });

  it('rejects style elements in tank SVGs with advice', async () => {
    const styledTank = TANK_SVG.replace('<defs>', '<style>.paint{fill:#fff}</style><defs>');
    const adapter = createSvgAssetAdapter({
      sources: { '/src/assets/svg/tank-p1.svg': styledTank },
      manifest: {
        'tank-p1': { id: 'tank-p1', file: 'tank-p1.svg', kind: 'tank', sizeTiles: 1 },
      },
      decode: () => Promise.resolve({} as unknown as CanvasImageSource),
    });

    const report = await adapter.preload();

    expect(report.failed).toHaveLength(1);
    expect(report.failed[0]?.message).toContain('style elements are not allowed in tank SVGs');
    expect(report.failed[0]?.message).toContain('presentation attributes or style attributes');
  });

  it('decodes a non-tank asset once and reuses the cached result', async () => {
    const image = {} as unknown as CanvasImageSource;
    const decoded: string[] = [];
    const adapter = createSvgAssetAdapter({
      sources: { '/src/assets/svg/wall.svg': WALL_SVG },
      manifest: { wall: WALL_ASSET },
      decode: (source) => {
        decoded.push(source);
        return Promise.resolve(image);
      },
    });

    const first = await adapter.prepare('wall');
    const second = await adapter.prepare('wall');

    expect(first).toEqual({ full: image });
    expect(second).toBe(first);
    expect(decoded).toEqual([WALL_SVG]);
    expect(adapter.get('wall')).toBe(first);
  });

  it('returns a failure report for a missing SVG file instead of throwing', async () => {
    let decodeCalls = 0;
    const adapter = createSvgAssetAdapter({
      sources: {},
      manifest: { wall: WALL_ASSET },
      decode: () => {
        decodeCalls += 1;
        return Promise.resolve({} as unknown as CanvasImageSource);
      },
    });

    const report = await adapter.preload();

    expect(report.loaded).toEqual([]);
    expect(report.failed).toHaveLength(1);
    expect(report.failed[0]).toMatchObject({ code: 'missing-source', assetId: 'wall' });
    expect(report.warning).toBe('Artwork unavailable for wall.');
    expect(decodeCalls).toBe(0);
    expect(adapter.get('wall')).toBeNull();
  });

  it('keeps decode failures isolated and reports one warning for the batch', async () => {
    const adapter = createSvgAssetAdapter({
      sources: { '/src/assets/svg/wall.svg': WALL_SVG },
      manifest: {
        wall: WALL_ASSET,
        missing: { id: 'missing', file: 'missing.svg', kind: 'sprite', sizeTiles: 1 },
      },
      decode: () => Promise.reject(new Error('decode boom')),
    });

    const report = await adapter.preload();

    expect(report.loaded).toEqual([]);
    expect(report.failed.map((error) => error.assetId).sort()).toEqual(['missing', 'wall']);
    expect(report.failed.every((error) => error instanceof Error)).toBe(true);
    expect(report.warning).toBe('Artwork unavailable for wall, missing.');
    expect(adapter.get('wall')).toBeNull();
  });

  it('does not warn when every asset loads', async () => {
    const image = {} as unknown as CanvasImageSource;
    const adapter = createSvgAssetAdapter({
      sources: { '/src/assets/svg/wall.svg': WALL_SVG },
      manifest: { wall: WALL_ASSET },
      decode: () => Promise.resolve(image),
    });

    const report = await adapter.preload(['wall']);

    expect(report.loaded).toEqual(['wall']);
    expect(report.failed).toEqual([]);
    expect(report.warning).toBeNull();
    expect(buildSvgFailureWarning([])).toBeNull();
  });

  it('drops cached results on reset', async () => {
    const image = {} as unknown as CanvasImageSource;
    let decodeCalls = 0;
    const adapter = createSvgAssetAdapter({
      sources: { '/src/assets/svg/wall.svg': WALL_SVG },
      manifest: { wall: WALL_ASSET },
      decode: () => {
        decodeCalls += 1;
        return Promise.resolve(image);
      },
    });

    await adapter.prepare('wall');
    adapter.reset();

    expect(adapter.get('wall')).toBeNull();
    await adapter.prepare('wall');
    expect(decodeCalls).toBe(2);
  });
});
