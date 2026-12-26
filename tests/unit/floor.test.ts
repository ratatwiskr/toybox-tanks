import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { buildFloorSvg, prepareFloorImage, validateFloorSvg } from '../../src/render/floor';

const FLOOR_SVG = readFileSync(
  fileURLToPath(new URL('../../src/assets/svg/floor.svg', import.meta.url)),
  'utf8',
);

describe('floor artwork', () => {
  it('uses a square tile SVG that can be sized to another tileSize', () => {
    expect(validateFloorSvg(FLOOR_SVG, 512)).toEqual([]);

    const svg = buildFloorSvg(FLOOR_SVG, 512);
    expect(svg).toContain('width="512"');
    expect(svg).toContain('height="512"');
    expect(svg).toContain('viewBox="0 0 512 512"');
    expect(svg).toContain('fill="#d9bc91"');

    const resized = buildFloorSvg(FLOOR_SVG, 96);
    expect(resized).toContain('width="96"');
    expect(resized).toContain('height="96"');
    expect(resized).toContain('viewBox="0 0 512 512"');
  });

  it('decodes the tile once and returns the image', async () => {
    const sources: string[] = [];
    const image = {} as unknown as CanvasImageSource;

    const result = await prepareFloorImage(FLOOR_SVG, 512, (source) => {
      sources.push(source);
      return Promise.resolve(image);
    });

    expect(result).toBe(image);
    expect(sources).toHaveLength(1);
    expect(sources[0]).toContain('viewBox="0 0 512 512"');
    expect(sources[0]).toContain('fill="#d9bc91"');
  });

  it('reports decode failures without a procedural fallback message', async () => {
    await expect(
      prepareFloorImage(FLOOR_SVG, 512, () => Promise.reject(new Error('decode boom'))),
    ).rejects.toMatchObject({
      name: 'AssetLoadError',
      code: 'decode-failed',
      assetId: 'floor',
    });
    await expect(
      prepareFloorImage(FLOOR_SVG, 512, () => Promise.reject(new Error('decode boom'))),
    ).rejects.not.toThrow('Procedural artwork');
  });

  it('rejects malformed floor artwork before decoding', async () => {
    const cases: readonly (readonly [string, number])[] = [
      ['', 512],
      ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"></svg>', 512],
      ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 0 64"></svg>', 512],
      ['<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>', 512],
      [FLOOR_SVG, 0],
      ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><script/></svg>', 64],
    ];
    for (const [source, tileSize] of cases) {
      let calls = 0;
      await expect(
        prepareFloorImage(source, tileSize, () => {
          calls += 1;
          return Promise.resolve({} as unknown as CanvasImageSource);
        }),
      ).rejects.toMatchObject({ code: 'invalid-asset' });
      expect(calls, source.slice(0, 40)).toBe(0);
    }
  });
});
