import { AssetLoadError, decodeSvgImage } from './assets';
import { sizeSvgRoot, svgViewBox, validateSvg } from './svg-validation';

export type FloorDecoder = (source: string) => Promise<CanvasImageSource>;

export function validateFloorSvg(source: string, tileSize: number): string[] {
  const issues = validateSvg(source);
  if (!Number.isFinite(tileSize) || tileSize <= 0) {
    issues.push('tileSize must be a positive number');
  }
  const viewBox = svgViewBox(source);
  if (viewBox === null) {
    issues.push('floor SVG needs a viewBox');
  } else {
    const width = viewBox.values[2] ?? 0;
    const height = viewBox.values[3] ?? 0;
    if (width <= 0 || height <= 0) {
      issues.push('floor SVG viewBox width and height must be positive');
    } else if (width !== height) {
      issues.push('floor SVG viewBox must be square');
    }
  }
  return issues;
}

/** Sizes the SVG root to the tile so the canvas pattern repeats at tileSize. */
export function buildFloorSvg(source: string, tileSize: number): string {
  return sizeSvgRoot(source, tileSize);
}

/**
 * Decodes the floor tile once for the active style. The caller turns it into a
 * repeating pattern on the renderer's own 2D context, so the pattern origin
 * stays at world 0,0.
 */
export async function prepareFloorImage(
  source: string,
  tileSize: number,
  decode: FloorDecoder = decodeSvgImage,
  id = 'floor',
): Promise<CanvasImageSource> {
  const issues = validateFloorSvg(source, tileSize);
  if (issues.length > 0) {
    throw new AssetLoadError('invalid-asset', id, issues.join('; '));
  }

  try {
    return await decode(buildFloorSvg(source, tileSize));
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : 'unknown error';
    throw new AssetLoadError('decode-failed', id, detail);
  }
}
