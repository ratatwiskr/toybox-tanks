import { CHASSIS, type ChassisId } from '../sim/chassis';
import type { EnemyKind } from '../sim/types';
import { rawSvgSource } from '../render/themes';

// P1/P2 accents come from the CSS custom properties in styles.css so the
// palette has one owner.
export const PLAYER_COLORS = ['var(--blue)', 'var(--orange)'] as const;

const ENEMY_ICON_IDS: Record<EnemyKind, string> = {
  sentry: 'tank-sentry',
  roamer: 'tank-roamer',
  bruiser: 'tank-bruiser',
  lobber: 'tank-lobber',
  prankster: 'tank-prankster',
};

const ID_ATTRIBUTE = /(^|[\s<])id\s*=\s*(["'])([^"']+)\2/g;
const URL_REFERENCE = /url\(\s*(?:(["'])#([^"']+)\1|#([^\s)"']+))\s*\)/g;
const HREF_REFERENCE = /((?:^|[\s<])(?:xlink:)?href\s*=\s*)(["'])#([^"']+)\2/g;

function scopePrefix(scope: string): string {
  const safe = scope.replace(/[^A-Za-z0-9_-]+/g, '-');
  return `icon-${safe === '' ? 'svg' : safe}-`;
}

/**
 * Gives an inline icon a deterministic id scope so gradients and `<use>`
 * references in themed SVGs stay unique without depending on call order.
 */
export function scopeSvgIds(source: string, scope: string): string {
  const ids = new Set<string>();
  for (const match of source.matchAll(ID_ATTRIBUTE)) {
    const id = match[3];
    if (id !== undefined) {
      ids.add(id);
    }
  }
  if (ids.size === 0) {
    return source;
  }
  const prefix = scopePrefix(scope);
  const scopedIds = source.replace(
    ID_ATTRIBUTE,
    (_match, boundary: string, quote: string, id: string) =>
      `${boundary}id=${quote}${prefix}${id}${quote}`,
  );
  const scopedUrls = scopedIds.replace(
    URL_REFERENCE,
    (
      match,
      quote: string | undefined,
      quotedId: string | undefined,
      plainId: string | undefined,
    ) => {
      const id = quotedId ?? plainId;
      if (id === undefined || !ids.has(id)) {
        return match;
      }
      return quote === undefined ? `url(#${prefix}${id})` : `url(${quote}#${prefix}${id}${quote})`;
    },
  );
  return scopedUrls.replace(HREF_REFERENCE, (match, lead: string, quote: string, id: string) =>
    ids.has(id) ? `${lead}${quote}#${prefix}${id}${quote}` : match,
  );
}

/** Inline enemy vehicle SVG with a stable id scope for its rendered slot. */
export function enemyIconMarkup(kind: EnemyKind, scope: string = kind): string {
  const source = rawSvgSource(ENEMY_ICON_IDS[kind]);
  if (source === undefined) {
    return '';
  }
  return scopeSvgIds(source, scope).replace(/<svg\b[^>]*>/, (tag) =>
    tag
      .replace(/<svg\b/, '<svg class="enemy-icon" aria-hidden="true" focusable="false"')
      // Keep child geometry width/height; only the root icon is CSS-sized.
      .replace(/\s(width|height)\s*=\s*(?:"[^"]*"|'[^']*')/g, ''),
  );
}

/** Tiny inline chassis silhouette; decorative only. */
export function chassisSilhouette(
  id: ChassisId,
  color: string,
  className = 'tank-card__icon',
): string {
  const barrel = !CHASSIS[id].armed
    ? ''
    : id === 'mortar'
      ? `<rect x="17" y="5" width="6" height="10" rx="1.5" fill="${color}" stroke="#1f2937" stroke-width="1"/>`
      : `<rect x="18" y="2" width="4" height="13" rx="1" fill="${color}" stroke="#1f2937" stroke-width="1"/>`;
  const shield =
    id === 'bulwark'
      ? `<rect x="4" y="8" width="32" height="6" rx="3" fill="${color}" stroke="#1f2937" stroke-width="1.2"/>`
      : '';
  return `<svg class="${className}" viewBox="0 0 40 32" width="40" height="32" aria-hidden="true" focusable="false"><rect x="6" y="12" width="28" height="14" rx="5" fill="${color}" stroke="#1f2937" stroke-width="1.2"/><circle cx="20" cy="17" r="6" fill="${color}" stroke="#1f2937" stroke-width="1.2"/>${barrel}${shield}</svg>`;
}
