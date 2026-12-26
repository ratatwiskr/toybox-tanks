import { AssetLoadError, decodeSvgImage } from './assets';
import { sizeSvgRoot, validateFloorGeometry } from './svg-validation';

export type FloorDecoder = (source: string) => Promise<CanvasImageSource>;

export function validateFloorSvg(source: string, tileSize: number): string[] {
  const issues = [...validateFloorGeometry(source).issues];
  if (!Number.isFinite(tileSize) || tileSize <= 0) {
    issues.push('tileSize must be a positive number');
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
