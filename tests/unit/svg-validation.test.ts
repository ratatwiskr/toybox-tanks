import { describe, expect, it } from 'vitest';

import {
  directChildElements,
  hasDirectLayer,
  sizeSvgRoot,
  svgRootDimensions,
  svgViewBox,
} from '../../src/render/svg-validation';

const NESTED_TURRET =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
  '<g id="outer"><g id="turret"><rect width="10" height="10"/></g></g>' +
  '</svg>';

const DIRECT_TURRET =
  '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">' +
  '<defs><linearGradient id="paint"/></defs>' +
  '<rect id="body" width="10" height="10"/>' +
  '<g id="turret"><circle cx="4" cy="4" r="2"/></g>' +
  '</svg>';

describe('svg geometry helpers', () => {
  it('reads the root viewBox and rejects malformed values', () => {
    expect(svgViewBox(DIRECT_TURRET)).toEqual({ raw: '0 0 128 128', values: [0, 0, 128, 128] });
    expect(svgViewBox('<svg viewBox="0 0 128"></svg>')).toBeNull();
    expect(svgViewBox('<svg viewBox="0 0 nope 128"></svg>')).toBeNull();
    expect(svgViewBox('<svg></svg>')).toBeNull();
  });

  it('reads positive concrete root width and height values', () => {
    expect(svgRootDimensions(DIRECT_TURRET)).toEqual({ width: 128, height: 128 });
    expect(svgRootDimensions('<svg width="96" height="48" viewBox="0 0 48 48"/>')).toEqual({
      width: 96,
      height: 48,
    });
    expect(svgRootDimensions('<svg viewBox="0 0 128 128"/>')).toBeNull();
    expect(svgRootDimensions('<svg width="64px" height="64"/>')).toBeNull();
    expect(svgRootDimensions('<svg width="0" height="64"/>')).toBeNull();
  });

  it('requires the turret layer to be a direct child group', () => {
    expect(hasDirectLayer(DIRECT_TURRET, 'turret')).toBe(true);
    expect(hasDirectLayer(NESTED_TURRET, 'turret')).toBe(false);
    expect(hasDirectLayer(DIRECT_TURRET, 'hull')).toBe(false);
    expect(directChildElements(DIRECT_TURRET).map((child) => child.id)).toEqual([
      null,
      'body',
      'turret',
    ]);
  });

  it('sizes the root to a square pixel size while keeping the viewBox', () => {
    const sized = sizeSvgRoot(DIRECT_TURRET, 96);
    const root = /^<svg\b[^>]*>/.exec(sized)?.[0] ?? '';
    expect(root).toContain('width="96"');
    expect(root).toContain('height="96"');
    expect(root).toContain('viewBox="0 0 128 128"');
    expect(root).not.toContain('width="128"');
    expect(sized).toContain('<circle cx="4" cy="4" r="2"/>');
  });
});
