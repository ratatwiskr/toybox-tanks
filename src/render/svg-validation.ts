const SCRIPT_ELEMENT = /<script\b/i;
const FOREIGN_OBJECT = /<foreignObject\b/i;
const HREF_ATTRIBUTE = /(?:\s|^)(?:xlink:)?href\s*=\s*(?:(["'])(.*?)\1|([^\s>"']+))/gis;
const CSS_URL = /url\(\s*(?:(["'])(.*?)\1|([^\s)"']+))\s*\)/gis;
const CSS_IMPORT = /@import\b/i;
const EVENT_HANDLER_ATTRIBUTE = /\son[a-z]+\s*=/i;
const SVG_ROOT = /<svg\b[^>]*>/i;
const STYLE_ELEMENT = /<style\b/i;
const SVG_TAG = /<(\/?)([a-zA-Z][\w:.-]*)([^>]*)>/g;
const ATTRIBUTE = /([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function isAllowedReference(value: string): boolean {
  return value.trimStart().startsWith('#');
}

/** Returns string-level problems that would make an SVG unsafe to decode. */
export function validateSvg(src: string): string[] {
  const issues: string[] = [];

  if (src.trim() === '') {
    issues.push('svg source must not be empty');
  }
  if (SCRIPT_ELEMENT.test(src)) {
    issues.push('script elements are not allowed');
  }
  if (FOREIGN_OBJECT.test(src)) {
    issues.push('foreignObject elements are not allowed');
  }
  for (const match of src.matchAll(HREF_ATTRIBUTE)) {
    const value = match[2] ?? match[3] ?? '';
    if (!isAllowedReference(value)) {
      issues.push(`external href is not allowed: ${value}`);
    }
  }
  for (const match of src.matchAll(CSS_URL)) {
    const value = match[2] ?? match[3] ?? '';
    if (!isAllowedReference(value)) {
      issues.push(`external url reference is not allowed: ${value}`);
    }
  }
  if (CSS_IMPORT.test(src)) {
    issues.push('css @import is not allowed');
  }
  if (EVENT_HANDLER_ATTRIBUTE.test(src)) {
    issues.push('event handler attributes are not allowed');
  }

  return issues;
}

/**
 * Safety validation plus tank-only rules. Tank SVGs are split and also inlined
 * as menu/HUD icons, where a `<style>` sheet would affect the whole page.
 */
export function validateTankSvg(src: string): string[] {
  const issues = validateSvg(src);
  if (STYLE_ELEMENT.test(src)) {
    issues.push(
      'style elements are not allowed in tank SVGs; use presentation attributes or style attributes instead',
    );
  }
  return issues;
}

export function rootSvgTag(src: string): string | null {
  return SVG_ROOT.exec(src)?.[0] ?? null;
}

function attributesOf(tag: string): ReadonlyMap<string, string> {
  const attributes = new Map<string, string>();
  for (const match of tag.matchAll(ATTRIBUTE)) {
    const name = (match[1] ?? '').toLowerCase();
    if (name !== '') {
      attributes.set(name, match[2] ?? match[3] ?? '');
    }
  }
  return attributes;
}

export type SvgViewBox = {
  readonly raw: string;
  readonly values: readonly number[];
};

export type SvgRootDimensions = {
  readonly width: number;
  readonly height: number;
};

/** Reads the opening `<svg>` tag's positive numeric width and height. */
export function svgRootDimensions(src: string): SvgRootDimensions | null {
  const tag = rootSvgTag(src);
  if (tag === null) {
    return null;
  }
  const attributes = attributesOf(tag);
  const positive = (name: 'width' | 'height'): number | null => {
    const raw = attributes.get(name);
    if (raw === undefined) {
      return null;
    }
    const value = Number(raw.trim());
    return Number.isFinite(value) && value > 0 ? value : null;
  };
  const width = positive('width');
  const height = positive('height');
  if (width === null || height === null) {
    return null;
  }
  return { width, height };
}

/** Reads the opening `<svg>` tag's `viewBox` attribute. */
export function svgViewBox(src: string): SvgViewBox | null {
  const tag = rootSvgTag(src);
  if (tag === null) {
    return null;
  }
  const raw = attributesOf(tag).get('viewbox');
  if (raw === undefined) {
    return null;
  }
  const parts = raw
    .trim()
    .split(/[\s,]+/)
    .filter((part) => part !== '');
  const values = parts.map((part) => Number(part));
  if (values.length !== 4 || values.some((value) => !Number.isFinite(value))) {
    return null;
  }
  return { raw: raw.trim(), values };
}

export type FloorGeometry = {
  readonly issues: readonly string[];
  readonly tileSize: number | null;
};

/**
 * Shared floor tile contract: safe SVG, positive square `viewBox`, and equal
 * positive root `width`/`height` that set the repeat tile size.
 */
export function validateFloorGeometry(src: string): FloorGeometry {
  const issues = [...validateSvg(src)];
  const viewBox = svgViewBox(src);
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

  const dimensions = svgRootDimensions(src);
  if (dimensions === null) {
    issues.push(
      'floor SVG needs positive numeric width and height attributes (they set the tile size)',
    );
  } else if (dimensions.width !== dimensions.height) {
    issues.push('floor SVG width and height must be equal (they set the tile size)');
  }

  return {
    issues,
    tileSize: issues.length === 0 && dimensions !== null ? dimensions.width : null,
  };
}

export type SvgLayerElement = {
  readonly tag: string;
  readonly id: string | null;
};

/**
 * Lists direct child elements of the root `<svg>` with their `id` attributes.
 * Tank layers are only split from direct children, so this is the same shape
 * the browser splitter sees without needing a DOM parser at build time.
 */
export function directChildElements(src: string): SvgLayerElement[] {
  const root = SVG_ROOT.exec(src);
  if (root === null) {
    return [];
  }
  const start = root.index + root[0].length;
  const body = src
    .slice(start)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '');
  const children: SvgLayerElement[] = [];
  let depth = 1;

  for (const match of body.matchAll(SVG_TAG)) {
    const closing = match[1] === '/';
    const tag = (match[2] ?? '').toLowerCase();
    const tail = match[3] ?? '';
    if (closing) {
      depth -= 1;
      if (depth <= 0) {
        break;
      }
      continue;
    }
    const selfClosing = /\/\s*$/.test(tail);
    if (depth === 1) {
      children.push({ tag, id: attributesOf(tail).get('id') ?? null });
    }
    if (!selfClosing) {
      depth += 1;
    }
  }

  return children;
}

export function hasDirectLayer(src: string, id: string): boolean {
  return directChildElements(src).some((child) => child.tag === 'g' && child.id === id);
}

/** Sets the opening SVG tag's width and height to a square pixel size. */
export function sizeSvgRoot(src: string, size: number): string {
  const root = SVG_ROOT.exec(src);
  if (root === null) {
    return src;
  }
  const tag = root[0];
  const stripped = tag.replace(/\s(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
  const sized = stripped.replace(/\s*\/?>$/, (end) => {
    const closing = end.includes('/') ? '/>' : '>';
    return ` width="${String(size)}" height="${String(size)}"${closing}`;
  });
  return `${src.slice(0, root.index)}${sized}${src.slice(root.index + tag.length)}`;
}
